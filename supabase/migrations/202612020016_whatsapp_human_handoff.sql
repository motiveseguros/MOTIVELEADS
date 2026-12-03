-- Per-conversation human handoff. No provider, onboarding, backfill or transport activation.
-- Missing state means AUTOMATION/revision 0, preserving the existing behavior.
create table public.whatsapp_conversation_automation (
 conversation_id uuid primary key references public.conversations(id) on delete cascade,
 mode text not null check(mode in ('AUTOMATION','HUMAN')),
 revision integer not null check(revision>0),
 draft_boundary bigint not null check(draft_boundary>=0),
 resume_pending boolean not null default false,
 changed_by uuid not null references public.profiles(id),
 changed_at timestamptz not null default clock_timestamp(),
 check(mode='AUTOMATION' or not resume_pending)
);
create table public.whatsapp_automation_events (
 id uuid primary key default gen_random_uuid(),
 conversation_id uuid not null references public.conversations(id) on delete cascade,
 actor_id uuid not null references public.profiles(id),
 action text not null check(action in ('PAUSED','RESUMED')),
 revision integer not null check(revision>0),
 draft_boundary bigint not null check(draft_boundary>=0),
 created_at timestamptz not null default clock_timestamp(),
 unique(conversation_id,revision)
);
alter table public.whatsapp_conversation_automation enable row level security;
alter table public.whatsapp_automation_events enable row level security;
revoke all on public.whatsapp_conversation_automation,public.whatsapp_automation_events from public,anon,authenticated,service_role;
grant select on public.whatsapp_conversation_automation,public.whatsapp_automation_events to authenticated;
create policy automation_admin_read on public.whatsapp_conversation_automation for select to authenticated
 using(app_private.current_role()='ADMIN');
create policy automation_events_admin_read on public.whatsapp_automation_events for select to authenticated
 using(app_private.current_role()='ADMIN');

alter table public.whatsapp_outbound_jobs drop constraint whatsapp_outbound_jobs_cancellation_reason_check;
alter table public.whatsapp_outbound_jobs add constraint whatsapp_outbound_jobs_cancellation_reason_check
 check(cancellation_reason in ('PROMPT_SUPERSEDED','CONVERSATION_CONVERTED','CONVERSATION_CLOSED',
 'ADMIN_CANCELLED','CUSTOMER_SERVICE_WINDOW_EXPIRED','HUMAN_HANDOFF'));

create function public.set_whatsapp_conversation_automation(
 p_conversation_id uuid,p_mode text,p_expected_revision integer
) returns public.whatsapp_conversation_automation
language plpgsql security definer set search_path='' as $$
declare c public.conversations; state public.whatsapp_conversation_automation;
 boundary bigint; current_revision integer; current_mode text; j public.whatsapp_outbound_jobs;
begin
 perform app_private.require_admin();
 if p_mode is null or p_mode not in ('AUTOMATION','HUMAN')
 or p_expected_revision is null or p_expected_revision<0 then
  raise exception 'Controle de atendimento inválido.' using errcode='22023';
 end if;
 -- Conversation -> automation state -> jobs. Never acquire account after conversation.
 select * into c from public.conversations where id=p_conversation_id for update;
 if not found then raise exception 'Conversa não encontrada.' using errcode='22023'; end if;
 select * into state from public.whatsapp_conversation_automation where conversation_id=c.id for update;
 current_revision:=coalesce(state.revision,0);
 current_mode:=coalesce(state.mode,'AUTOMATION');
 -- Idempotent retry only for the same transition (revision N -> N+1), or current state.
 if current_mode=p_mode and state.conversation_id is not null
 and p_expected_revision in (current_revision,current_revision-1) then return state; end if;
 if p_expected_revision<>current_revision then
  raise exception 'Atendimento alterado. Atualize a conversa.' using errcode='40001';
 end if;
 if c.status<>'OPEN' then raise exception 'Conversa encerrada.' using errcode='22023'; end if;
 if current_mode=p_mode then raise exception 'Nenhuma retomada pendente.' using errcode='22023'; end if;
 if p_mode='AUTOMATION' then
  if c.lead_id is not null or exists(select 1 from public.whatsapp_intake_sessions
    where conversation_id=c.id and status<>'ACTIVE') then
   raise exception 'Esta conversa não pode retomar a coleta.' using errcode='22023';
  end if;
  if exists(select 1 from public.whatsapp_outbound_jobs where conversation_id=c.id
    and status in ('PROCESSING','RECONCILIATION_REQUIRED')) then
   raise exception 'Resolva a tentativa em andamento antes de retomar.' using errcode='22023';
  end if;
 end if;
 select coalesce(max(d.sequence),0) into boundary from public.whatsapp_outbound_drafts d
 join public.whatsapp_intake_sessions s on s.id=d.session_id where s.conversation_id=c.id;
 boundary:=greatest(boundary,coalesce(state.draft_boundary,0));
 insert into public.whatsapp_conversation_automation
 (conversation_id,mode,revision,draft_boundary,resume_pending,changed_by)
 values(c.id,p_mode,current_revision+1,boundary,p_mode='AUTOMATION',auth.uid())
 on conflict(conversation_id) do update set mode=excluded.mode,revision=excluded.revision,
 draft_boundary=excluded.draft_boundary,resume_pending=excluded.resume_pending,
 changed_by=excluded.changed_by,changed_at=clock_timestamp() returning * into state;
 if p_mode='HUMAN' then
  for j in select * from public.whatsapp_outbound_jobs where conversation_id=c.id
   and status in ('QUEUED','PROCESSING') and dispatch_started_at is null
   order by draft_sequence for update loop
   update public.whatsapp_outbound_jobs set status='CANCELLED',cancellation_reason='HUMAN_HANDOFF',
    claim_token=null,locked_at=null,lease_expires_at=null,updated_at=clock_timestamp() where id=j.id;
   insert into public.whatsapp_outbound_events(whatsapp_account_id,job_id,actor_id,action,generation,attempt)
    values(j.whatsapp_account_id,j.id,auth.uid(),'CANCELLED',j.activation_generation,j.attempts);
  end loop;
 end if;
 insert into public.whatsapp_automation_events(conversation_id,actor_id,action,revision,draft_boundary)
 values(c.id,auth.uid(),case p_mode when 'HUMAN' then 'PAUSED' else 'RESUMED' end,state.revision,boundary);
 return state;
end;
$$;
revoke all on function public.set_whatsapp_conversation_automation(uuid,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.set_whatsapp_conversation_automation(uuid,text,integer) to authenticated;

-- Replace the intake entry/completion and shared validity predicate.
-- Existing 014 claim/begin call this predicate under the conversation lock.
create or replace function app_private.process_whatsapp_intake(p_message_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare
 new public.messages; c public.conversations; s public.whatsapp_intake_sessions; ct public.contacts;
 value text; parts text[]; product_value uuid; reply text; outcome_value text:='ACCEPTED';
 before_step public.whatsapp_intake_step; started boolean:=false; control public.whatsapp_conversation_automation;
begin
 select * into strict new from public.messages where id=p_message_id;
 if new.direction<>'INBOUND' or new.type<>'text' then return; end if;
 -- Same first lock as manual conversion. First conversion to commit wins.
 select * into strict c from public.conversations where id=new.conversation_id for update;
 if c.status<>'OPEN' or c.lead_id is not null then return; end if;
 select * into control from public.whatsapp_conversation_automation where conversation_id=c.id for update;
 if control.mode='HUMAN' then return; end if;
 select * into s from public.whatsapp_intake_sessions where conversation_id=c.id for update;
 if not found then
  insert into public.whatsapp_intake_sessions(conversation_id) values(c.id) returning * into s;
  started:=true;
 end if;
 if s.status<>'ACTIVE' then return; end if;
 before_step:=s.current_step;
 -- Persisted message UUID is derived by ingestion; never supplied by external payload.
 insert into public.whatsapp_intake_turns(message_id,session_id,step_before,step_after,outcome)
 values(new.id,s.id,before_step,before_step,'STARTED') on conflict(message_id) do nothing;
 if not found then return; end if;
 -- Only an unseen live inbound consumes this flag; paused messages are never replayed.
 if control.resume_pending then
  started:=true;
  update public.whatsapp_conversation_automation set resume_pending=false where conversation_id=c.id;
 end if;
 value:=app_private.intake_trim(new.text_body);
 if started then
  outcome_value:='STARTED'; -- Greeting opens the flow; do not mistake it for a name.
 elsif s.current_step='NAME' then
  if value is null or length(value) not between 2 and 120 or value ~ '[[:cntrl:]]' then
   outcome_value:='INVALID'; reply:='Informe um nome com 2 a 120 caracteres.';
  else update public.whatsapp_intake_sessions set name=value,current_step='PRODUCT' where id=s.id; end if;
 elsif s.current_step='PRODUCT' then
  product_value:=app_private.intake_product(value);
  if product_value is null then
   outcome_value:='INVALID'; reply:='Produto não reconhecido ou indisponível. Informe Seguro Auto ou Consórcio.';
  else update public.whatsapp_intake_sessions set product_id=product_value,current_step='LOCATION' where id=s.id; end if;
 elsif s.current_step='LOCATION' then
  parts:=regexp_match(value,'^(.+)[/,-][[:space:]]*([a-zA-Z]{2})$');
  if parts is null or app_private.intake_trim(parts[1]) is null
   or length(app_private.intake_trim(parts[1])) not between 2 and 120
   or parts[1] ~ '[[:cntrl:]]'
   or upper(parts[2])<>all(array['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO']) then
   outcome_value:='INVALID'; reply:='Informe cidade e UF brasileira válida. Ex.: Vitória/ES.';
  else update public.whatsapp_intake_sessions set city=app_private.intake_trim(parts[1]),state=upper(parts[2]),current_step='EMAIL' where id=s.id; end if;
 elsif s.current_step='EMAIL' then
  if value is null or length(value)>254 or length(split_part(value,'@',1))>64
   or value !~ '^[A-Za-z0-9_%+.-]+@[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,63}$'
   or value like '%..%' or value like '.%' or value like '%.@%' then
   outcome_value:='INVALID'; reply:='Informe um e-mail válido. Ex.: nome@exemplo.com.';
  else update public.whatsapp_intake_sessions set email=value,current_step='SUPPLEMENTAL' where id=s.id; end if;
 elsif s.current_step='SUPPLEMENTAL' then
  if value is null or length(value)>5000 then
   outcome_value:='INVALID'; reply:='Use até 5000 caracteres ou responda ''não'' se não houver informações adicionais.';
  else
   update public.whatsapp_intake_sessions set supplemental_notes=case when app_private.intake_key(value) in ('nao','nenhuma','nada') then null else value end where id=s.id;
   -- Expected catalog/phone problems retain the inbound message and a correction draft.
   perform 1 from public.products where id=s.product_id and active for share;
   if not found then
    update public.whatsapp_intake_sessions set product_id=null,current_step='PRODUCT' where id=s.id;
    outcome_value:='BLOCKED'; reply:='O produto selecionado ficou indisponível. Informe outro produto ativo.';
   else
    select * into strict ct from public.contacts where id=c.contact_id;
    if coalesce(ct.phone ~ '^\+?[0-9 ()-]{8,25}$',false) or ct.wa_id ~ '^[0-9]{8,15}$' then
     perform app_private.complete_whatsapp_intake(c.id); outcome_value:='COMPLETE';
    else
     outcome_value:='BLOCKED'; reply:='Precisamos de revisão da equipe para concluir seu cadastro. Aguarde o atendimento da Motive.';
    end if;
   end if;
  end if;
 end if;
 select * into strict s from public.whatsapp_intake_sessions where id=s.id;
 update public.whatsapp_intake_turns set step_after=s.current_step,outcome=outcome_value where message_id=new.id;
 insert into public.whatsapp_outbound_drafts(session_id,in_reply_to_message_id,text_body)
 values(s.id,new.id,coalesce(reply,app_private.intake_prompt(s.current_step,s.name)));
 return;
end;
$$;

create or replace function app_private.complete_whatsapp_intake(p_conversation_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare c public.conversations; s public.whatsapp_intake_sessions; ct public.contacts; phone_value text; result uuid;
begin
 select * into strict c from public.conversations where id=p_conversation_id for update;
 if c.lead_id is not null then return c.lead_id; end if;
 select * into strict s from public.whatsapp_intake_sessions where conversation_id=c.id for update;
 if exists(select 1 from public.whatsapp_conversation_automation where conversation_id=c.id and mode='HUMAN')
  or c.status<>'OPEN' or s.status<>'ACTIVE' or s.current_step<>'SUPPLEMENTAL'
  or s.name is null or s.product_id is null or s.city is null or s.state is null or s.email is null then
  raise exception 'Coleta incompleta.' using errcode='22023';
 end if;
 perform 1 from public.products where id=s.product_id and active for share;
 if not found then raise exception 'Produto indisponível.' using errcode='22023'; end if;
 select * into strict ct from public.contacts where id=c.contact_id;
 phone_value:=case when ct.phone ~ '^\+?[0-9 ()-]{8,25}$' then ct.phone
  when ct.wa_id ~ '^[0-9]{8,15}$' then '+' || ct.wa_id end;
 if phone_value is null then raise exception 'Telefone WhatsApp indisponível.' using errcode='22023'; end if;
 insert into public.leads(name,phone,email,city,state,product_id,notes,creation_source)
 values(s.name,phone_value,s.email,s.city,s.state,s.product_id,coalesce(s.supplemental_notes,''),'WHATSAPP_INTAKE') returning id into result;
 update public.conversations set lead_id=result where id=c.id;
 insert into public.lead_events(lead_id,actor_id,action,data) values(result,null,'CONVERTED_FROM_WHATSAPP_INTAKE',
  jsonb_build_object('source','WHATSAPP_INTAKE','actor_name','Coleta automática WhatsApp',
  'conversation_id',c.id,'intake_session_id',s.id,'status','NEW'));
 update public.whatsapp_intake_sessions set status='COMPLETE',current_step='COMPLETE',completed_at=now() where id=s.id;
 return result;
end;
$$;

create or replace function app_private.whatsapp_job_is_current(p_job_id uuid) returns boolean
 language sql stable security definer set search_path='' as $$
 select exists(
 select 1 from public.whatsapp_outbound_jobs j
 join public.whatsapp_outbound_drafts d on d.id=j.draft_id and d.sequence=j.draft_sequence
 join public.whatsapp_intake_sessions s on s.id=d.session_id and s.conversation_id=j.conversation_id
 join public.whatsapp_intake_turns t on t.message_id=d.in_reply_to_message_id and t.session_id=s.id
 join public.conversations c on c.id=j.conversation_id
 where j.id=p_job_id and j.validity_version=1 and j.cancellation_reason is null and c.status='OPEN'
 and ((c.lead_id is null and s.status='ACTIVE' and t.step_after=s.current_step)
 or (c.lead_id is not null and s.status='COMPLETE' and t.outcome='COMPLETE' and t.step_after='COMPLETE'))
 and not exists(select 1 from public.whatsapp_conversation_automation control
 where control.conversation_id=c.id and (control.mode='HUMAN' or control.resume_pending or j.draft_sequence<=control.draft_boundary))
 and not exists(select 1 from public.whatsapp_outbound_drafts newer
 where newer.session_id=s.id and newer.sequence>d.sequence));
$$;

create or replace function app_private.enqueue_new_whatsapp_draft() returns trigger
 language plpgsql security definer set search_path='' as $$
declare c public.conversations; cfg public.whatsapp_outbound_transport_config; jid uuid;
begin
 -- Ingestion already holds account -> conversation. No lock inversion with manual conversion.
 select co.* into strict c from public.conversations co
 join public.whatsapp_intake_sessions s on s.conversation_id=co.id where s.id=new.session_id for update of co;
 perform app_private.invalidate_whatsapp_prompts(c.id,'PROMPT_SUPERSEDED',new.sequence);
 if c.status<>'OPEN' then return new; end if;
 if exists(select 1 from public.whatsapp_conversation_automation where conversation_id=c.id
 and (mode='HUMAN' or resume_pending or new.sequence<=draft_boundary)) then return new; end if;
 if not exists(select 1 from public.whatsapp_accounts where id=c.whatsapp_account_id and active) then return new; end if;
 select * into cfg from public.whatsapp_outbound_transport_config where whatsapp_account_id=c.whatsapp_account_id for share;
 if not found or cfg.mode<>'LIVE' or new.sequence<=cfg.activation_draft_sequence then return new; end if;
 insert into public.whatsapp_outbound_jobs(draft_id,draft_sequence,whatsapp_account_id,conversation_id,contact_id,activation_generation)
 values(new.id,new.sequence,c.whatsapp_account_id,c.id,c.contact_id,cfg.generation) returning id into jid;
 if not app_private.whatsapp_job_is_current(jid) then
  raise exception 'Draft incompatível com estado da coleta.' using errcode='22023';
 end if;
 insert into public.whatsapp_outbound_events(whatsapp_account_id,job_id,action,generation,attempt)
 values(c.whatsapp_account_id,jid,'ENQUEUED',cfg.generation,0);
 return new;
end;
$$;

revoke all on function app_private.process_whatsapp_intake(uuid),app_private.complete_whatsapp_intake(uuid),
 app_private.whatsapp_job_is_current(uuid),app_private.enqueue_new_whatsapp_draft() from public,anon,authenticated,service_role;
