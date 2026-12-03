-- P1: read routing identity WITHOUT a row lock, then account SHARE before children.
-- FK checks on outbound_events also lock account/job/profile; do not treat INSERT as lock-free.
create function app_private.lock_whatsapp_conversation(p_conversation_id uuid)
 returns public.conversations language plpgsql security definer set search_path='' as $$
declare aid uuid; c public.conversations;
begin
 select whatsapp_account_id into aid from public.conversations where id=p_conversation_id;
 if not found then return null; end if;
 perform 1 from public.whatsapp_accounts where id=aid for share;
 if not found then return null; end if;
 select * into c from public.conversations where id=p_conversation_id for update;
 if not found then return null; end if;
 if c.whatsapp_account_id is distinct from aid then
  raise exception 'Identidade da conversa alterada.' using errcode='40001';
 end if;
 return c;
end;
$$;
create function app_private.lock_whatsapp_job(p_job_id uuid)
 returns public.whatsapp_outbound_jobs language plpgsql security definer set search_path='' as $$
declare hint public.whatsapp_outbound_jobs; j public.whatsapp_outbound_jobs; c public.conversations;
begin
 select * into hint from public.whatsapp_outbound_jobs where id=p_job_id;
 if not found then return null; end if;
 c:=app_private.lock_whatsapp_conversation(hint.conversation_id);
 if c.id is null then return null; end if;
 select * into j from public.whatsapp_outbound_jobs where id=p_job_id for update;
 if not found then return null; end if;
 if j.whatsapp_account_id is distinct from hint.whatsapp_account_id
 or j.conversation_id is distinct from hint.conversation_id
 or j.contact_id is distinct from hint.contact_id or j.draft_id is distinct from hint.draft_id
 or j.whatsapp_account_id is distinct from c.whatsapp_account_id or j.contact_id is distinct from c.contact_id then
  raise exception 'Identidade do job alterada.' using errcode='40001';
 end if;
 return j;
end;
$$;
revoke all on function app_private.lock_whatsapp_conversation(uuid),app_private.lock_whatsapp_job(uuid)
 from public,anon,authenticated,service_role;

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
 -- Includes the parent lock required later by outbound_events FK checks.
 c:=app_private.lock_whatsapp_conversation(p_conversation_id);
 if c.id is null then raise exception 'Conversa não encontrada.' using errcode='22023'; end if;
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
 -- Ingestion already holds the account gate; conversion also takes account before conversation.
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

-- Existing mutation paths must use the same account -> conversation -> job order.
create or replace function public.accept_fake_whatsapp_outbound(p_job_id uuid,p_claim_token uuid,p_receipt uuid) returns void
 language plpgsql security definer set search_path='' as $$
declare j public.whatsapp_outbound_jobs;
begin
 if p_receipt is null then raise exception 'Recibo de teste obrigatório.' using errcode='22023'; end if;
 j:=app_private.lock_whatsapp_job(p_job_id);
 if j.id is null or j.claim_token is distinct from p_claim_token then raise exception 'Claim inválido.' using errcode='40001'; end if;
 if j.status='ACCEPTED' and j.provider_message_id='fake:'||p_receipt::text then return; end if;
 if j.status<>'PROCESSING' or j.dispatch_started_at is null or j.lease_expires_at<=clock_timestamp()
 then raise exception 'Tentativa não pode ser confirmada.' using errcode='40001'; end if;
 update public.whatsapp_outbound_jobs set status='ACCEPTED',provider_kind='FAKE',provider_message_id='fake:'||p_receipt::text,
 locked_at=null,lease_expires_at=null,last_error_code=null,updated_at=clock_timestamp() where id=j.id;
 insert into public.whatsapp_outbound_events(whatsapp_account_id,job_id,action,generation,attempt)
 values(j.whatsapp_account_id,j.id,'ACCEPTED_FAKE',j.activation_generation,j.attempts);
end;
$$;

create or replace function public.recover_whatsapp_outbound_job(p_job_id uuid) returns public.whatsapp_job_status
 language plpgsql security definer set search_path='' as $$
declare j public.whatsapp_outbound_jobs; next_status public.whatsapp_job_status; action_name text; code public.whatsapp_transport_failure;
begin
 j:=app_private.lock_whatsapp_job(p_job_id);
 if j.id is null then raise exception 'Job inexistente.' using errcode='22023'; end if;
 if j.status<>'PROCESSING' or j.lease_expires_at>clock_timestamp() then return j.status; end if;
 if j.dispatch_started_at is not null then next_status:='RECONCILIATION_REQUIRED'; action_name:='UNCERTAIN'; code:='LEASE_EXPIRED';
 elsif j.attempts>=5 then next_status:='FAILED'; action_name:='FAILED'; code:='ATTEMPTS_EXHAUSTED';
 else next_status:='QUEUED'; action_name:='RECOVERED_BEFORE_DISPATCH'; code:='LEASE_EXPIRED'; end if;
 update public.whatsapp_outbound_jobs set status=next_status,locked_at=null,lease_expires_at=null,last_error_code=code,
 available_at=clock_timestamp()+make_interval(secs=>least(300,30*(2^(j.attempts-1))::integer)),updated_at=clock_timestamp() where id=j.id;
 insert into public.whatsapp_outbound_events(whatsapp_account_id,job_id,action,generation,attempt,error_code)
 values(j.whatsapp_account_id,j.id,action_name,j.activation_generation,j.attempts,code);
 return next_status;
end;
$$;

create or replace function public.fail_whatsapp_outbound_job(p_job_id uuid,p_claim_token uuid,p_failure public.whatsapp_transport_failure) returns void
 language plpgsql security definer set search_path='' as $$
declare j public.whatsapp_outbound_jobs; next_status public.whatsapp_job_status; action_name text;
begin
 if p_failure is null or p_failure not in ('RATE_LIMITED','TEMPORARY_UNAVAILABLE','PERMANENT_REJECTION','NETWORK_UNCERTAIN','PROVIDER_EXCEPTION')
 then raise exception 'Categoria de falha inválida.' using errcode='22023'; end if;
 j:=app_private.lock_whatsapp_job(p_job_id);
 if j.id is null or j.status<>'PROCESSING' or j.claim_token is distinct from p_claim_token
 or j.dispatch_started_at is null or j.lease_expires_at<=clock_timestamp()
 then raise exception 'Tentativa inválida.' using errcode='40001'; end if;
 if p_failure in ('NETWORK_UNCERTAIN','PROVIDER_EXCEPTION') then next_status:='RECONCILIATION_REQUIRED'; action_name:='UNCERTAIN';
 else next_status:='FAILED'; action_name:='FAILED'; end if;
 update public.whatsapp_outbound_jobs set status=next_status,locked_at=null,lease_expires_at=null,
 last_error_code=p_failure,updated_at=clock_timestamp() where id=j.id;
 insert into public.whatsapp_outbound_events(whatsapp_account_id,job_id,action,generation,attempt,error_code)
 values(j.whatsapp_account_id,j.id,action_name,j.activation_generation,j.attempts,p_failure);
end;
$$;

create or replace function public.cancel_whatsapp_outbound_job(p_job_id uuid) returns void
 language plpgsql security definer set search_path='' as $$
declare j public.whatsapp_outbound_jobs;
begin
 perform app_private.require_admin();
 j:=app_private.lock_whatsapp_job(p_job_id);
 if j.id is null then raise exception 'Job inexistente.' using errcode='22023'; end if;
 if j.status='CANCELLED' then return; end if;
 if j.status not in ('QUEUED','FAILED') or (j.status='QUEUED' and j.dispatch_started_at is not null)
 then raise exception 'Job exige conclusão ou reconciliação.' using errcode='22023'; end if;
 update public.whatsapp_outbound_jobs set status='CANCELLED',cancellation_reason='ADMIN_CANCELLED',
 claim_token=null,updated_at=clock_timestamp() where id=j.id;
 insert into public.whatsapp_outbound_events(whatsapp_account_id,job_id,actor_id,action,generation,attempt)
 values(j.whatsapp_account_id,j.id,auth.uid(),'CANCELLED',j.activation_generation,j.attempts);
end;
$$;

create or replace function public.fail_meta_whatsapp_outbound_job(p_job_id uuid,p_claim_token uuid,p_failure public.whatsapp_transport_failure,
 p_http_status integer default null,p_error_code integer default null,p_error_subcode integer default null) returns void
 language plpgsql security definer set search_path='' as $$
declare j public.whatsapp_outbound_jobs; uncertain boolean;
begin
 if p_failure is null or p_failure not in ('RATE_LIMITED','TEMPORARY_UNAVAILABLE','PERMANENT_REJECTION','NETWORK_UNCERTAIN','PROVIDER_EXCEPTION')
 or (p_http_status is not null and p_http_status not between 100 and 599) or p_error_code<0 or p_error_subcode<0 then
 raise exception 'Categoria/evidência inválida.' using errcode='22023'; end if;
 j:=app_private.lock_whatsapp_job(p_job_id);
 if j.id is null or p_claim_token is null or j.claim_token is distinct from p_claim_token or j.status<>'PROCESSING'
 or j.validity_version<>1 or j.dispatch_started_at is null or j.lease_expires_at<=clock_timestamp() then
 raise exception 'Tentativa exige reconciliação.' using errcode='40001'; end if;
 uncertain:=p_failure in ('NETWORK_UNCERTAIN','PROVIDER_EXCEPTION');
 update public.whatsapp_outbound_jobs set status=case when uncertain then 'RECONCILIATION_REQUIRED'::public.whatsapp_job_status else 'FAILED'::public.whatsapp_job_status end,
 locked_at=null,lease_expires_at=null,last_error_code=p_failure,provider_http_status=p_http_status,provider_error_code=p_error_code,provider_error_subcode=p_error_subcode,updated_at=clock_timestamp() where id=j.id;
 insert into public.whatsapp_outbound_events(whatsapp_account_id,job_id,action,generation,attempt,error_code)
 values(j.whatsapp_account_id,j.id,case when uncertain then 'META_UNCERTAIN' else 'META_REJECTED' end,j.activation_generation,j.attempts,p_failure);
end;
$$;

create or replace function public.accept_meta_whatsapp_outbound(p_job_id uuid,p_claim_token uuid,p_external_message_id text) returns uuid
 language plpgsql security definer set search_path='' as $$
declare j public.whatsapp_outbound_jobs; aid uuid; cid uuid; mid uuid; message_time timestamptz; body text; wa text; pending public.whatsapp_pending_statuses;
begin
 if p_external_message_id is null or p_external_message_id !~ '^wamid\.[A-Za-z0-9+/=_-]+$' or length(p_external_message_id)>256 then
  raise exception 'ID de mensagem inválido.' using errcode='22023'; end if;
 j:=app_private.lock_whatsapp_job(p_job_id);
 if j.id is null then raise exception 'Job inexistente.' using errcode='22023'; end if;
 aid:=j.whatsapp_account_id; cid:=j.conversation_id;
 if p_claim_token is null or j.claim_token is distinct from p_claim_token then raise exception 'Claim inválido.' using errcode='40001'; end if;
 if j.status='ACCEPTED' then
  if j.provider_kind='META' and j.provider_message_id=p_external_message_id then return j.outbound_message_id; end if;
  raise exception 'Aceitação divergente.' using errcode='22023';
 end if;
 if j.status<>'PROCESSING' or j.validity_version<>1 or j.dispatch_started_at is null or j.lease_expires_at<=clock_timestamp() then
  raise exception 'Tentativa exige reconciliação.' using errcode='40001'; end if;
 select text_body into strict body from public.whatsapp_outbound_drafts where id=j.draft_id;
 select wa_id into strict wa from public.contacts where id=j.contact_id;
 if exists(select 1 from public.whatsapp_pending_statuses where whatsapp_account_id=aid and external_message_id=p_external_message_id and wa_id<>wa) then
  raise exception 'Status incompatível com contato.' using errcode='22023'; end if;
 message_time:=clock_timestamp();
 insert into public.messages(conversation_id,external_message_id,direction,type,text_body,status,sent_by_profile_id,provider_timestamp,created_at)
 values(cid,p_external_message_id,'OUTBOUND','text',body,'PENDING',null,null,message_time) returning id into mid;
 update public.whatsapp_outbound_jobs set status='ACCEPTED',provider_kind='META',provider_message_id=p_external_message_id,outbound_message_id=mid,
 locked_at=null,lease_expires_at=null,last_error_code=null,updated_at=clock_timestamp() where id=j.id;
 insert into public.whatsapp_outbound_events(whatsapp_account_id,job_id,action,generation,attempt)
 values(aid,j.id,'ACCEPTED_META',j.activation_generation,j.attempts);
 update public.conversations set last_message_at=greatest(last_message_at,message_time) where id=cid;
 -- Real webhook evidence may already exist. Never regress status; never fabricate provider time.
 for pending in select * from public.whatsapp_pending_statuses where whatsapp_account_id=aid and external_message_id=p_external_message_id and wa_id=wa and resolved_message_id is null loop
  update public.messages set status=pending.status where id=mid and
   (case pending.status when 'SENT' then 1 when 'FAILED' then 2 when 'DELIVERED' then 3 when 'READ' then 4 else 0 end)>
   (case status when 'SENT' then 1 when 'FAILED' then 2 when 'DELIVERED' then 3 when 'READ' then 4 else 0 end);
  update public.whatsapp_pending_statuses set resolved_message_id=mid where event_id=pending.event_id;
  update public.webhook_events set processed_at=clock_timestamp() where id=pending.event_id;
 end loop;
 return mid;
end;
$$;

create or replace function public.convert_conversation_to_lead(
 p_conversation_id uuid,
 p_name text,
 p_phone text,
 p_email text,
 p_city text,
 p_state text,
 p_product_id uuid,
 p_notes text
) returns uuid
language plpgsql security definer set search_path='' as $$
declare
 target public.conversations;
 result uuid;
begin
 perform app_private.require_admin();
 target:=app_private.lock_whatsapp_conversation(p_conversation_id);
 if target.id is null then raise exception 'Conversa não encontrada.'; end if;

 -- A retry never changes the original lead, even if the submitted fields differ.
 if target.lead_id is not null then return target.lead_id; end if;
 if target.status <> 'OPEN' then raise exception 'Somente conversas abertas podem ser convertidas.'; end if;

 result := public.create_lead(p_name,p_phone,p_email,p_city,p_state,p_product_id,p_notes);
 update public.conversations set lead_id=result where id=target.id;
 insert into public.lead_events(lead_id,actor_id,action,data)
 values(result,auth.uid(),'CONVERTED_FROM_CONVERSATION',
  jsonb_build_object('conversation_id',target.id,'actor_name',
   (select name from public.employees where profile_id=auth.uid()),'status','NEW'));
 return result;
end;
$$;

-- Parent gate: NO KEY UPDATE conflicts with SHARE and with itself, but NOT with
-- FK KEY SHARE. This closes the direct-close trigger inversion without disabling FKs,
-- adding retries, broad statement locks, or locking unrelated accounts.
create or replace function public.ingest_whatsapp_events(p_events jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 e jsonb; k text; account public.whatsapp_accounts; contact_id_value uuid;
 conversation_id_value uuid; event_id_value uuid; message_row public.messages;
 intake_message_id uuid; intake_message_ids uuid[]:=array[]::uuid[];
 event_key_value text; event_time timestamptz; target_status public.message_status;
 normalized_display_name text;
 name_whitespace constant text := U&'\0009\000A\000B\000C\000D\0020\0085\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000';
 inserted_count integer:=0; duplicate_count integer:=0; status_count integer:=0;
begin
 if jsonb_typeof(p_events) is distinct from 'array' then
  raise exception 'Lote de webhook inválido.' using errcode='22023';
 end if;
 if jsonb_array_length(p_events) not between 1 and 100 then
  raise exception 'Tamanho do lote inválido.' using errcode='22023';
 end if;
 -- Lock all accounts in fixed order before processing any conversation.
 perform a.id from public.whatsapp_accounts a
  where a.phone_number_id in (select value->>'phone_number_id' from jsonb_array_elements(p_events))
  order by a.phone_number_id for no key update;
 -- Preserve the established A01/A02 first-processed contact metadata policy.
 for e in select value from jsonb_array_elements(p_events) order by value->>'phone_number_id',value->>'external_message_id',value->>'kind' loop
  if jsonb_typeof(e) is distinct from 'object' or not (e ?& array['kind','waba_id','phone_number_id','external_message_id','provider_timestamp']) then
   raise exception 'Evento inválido.' using errcode='22023';
  end if;
  foreach k in array array['kind','waba_id','phone_number_id','external_message_id','provider_timestamp'] loop
   if jsonb_typeof(e->k) is distinct from 'string' then raise exception 'Campo de evento inválido.' using errcode='22023'; end if;
  end loop;
  if e->>'kind' not in ('inbound','status')
   or (e->>'waba_id') !~ '^[0-9]{1,64}$' or (e->>'phone_number_id') !~ '^[0-9]{1,64}$'
   or length(e->>'external_message_id') not between 1 and 256
   or (e->>'provider_timestamp') !~ '^[0-9]{1,12}$' then
   raise exception 'Evento inválido.' using errcode='22023';
  end if;
  if (e->>'provider_timestamp')::bigint > 253402300799 then raise exception 'Timestamp inválido.' using errcode='22023'; end if;
  event_time:=to_timestamp((e->>'provider_timestamp')::double precision);
  if e->>'kind'='inbound' then
   if not (e ?& array['wa_id','type','text_body'])
    or exists(select 1 from jsonb_object_keys(e) j(key) where key<>all(array['kind','waba_id','phone_number_id','external_message_id','provider_timestamp','wa_id','display_name','type','text_body']))
    or jsonb_typeof(e->'wa_id') is distinct from 'string' or length(e->>'wa_id') not between 1 and 128
    or jsonb_typeof(e->'type') is distinct from 'string' or e->>'type'<>'text'
    or jsonb_typeof(e->'text_body') is distinct from 'string' or length(e->>'text_body') not between 1 and 10000
    or (e ? 'display_name' and (jsonb_typeof(e->'display_name') not in ('string','null') or length(e->>'display_name')>120)) then
     raise exception 'Mensagem de entrada inválida ou não suportada.' using errcode='22023';
   end if;
   -- Normalize contact metadata once, before duplicate/new-message decisions.
   -- Keep e unchanged: original event payload and immutable identity are preserved.
   normalized_display_name:=nullif(btrim(e->>'display_name',name_whitespace),'');
  else
   if not (e ?& array['status','wa_id'])
    or exists(select 1 from jsonb_object_keys(e) j(key) where key<>all(array['kind','waba_id','phone_number_id','external_message_id','provider_timestamp','status','wa_id','provider_error_codes']))
    or jsonb_typeof(e->'status') is distinct from 'string' or e->>'status' not in ('SENT','DELIVERED','READ','FAILED')
    or jsonb_typeof(e->'wa_id') is distinct from 'string' or length(e->>'wa_id') not between 1 and 128 then
     raise exception 'Status de mensagem inválido.' using errcode='22023';
   end if;
   -- Bounded numeric diagnostics only. Never accept provider text/details or secrets.
   if e ? 'provider_error_codes' then
    if e->>'status'<>'FAILED' or jsonb_typeof(e->'provider_error_codes') is distinct from 'array' then
     raise exception 'Diagnóstico de status inválido.' using errcode='22023';
    end if;
    if jsonb_array_length(e->'provider_error_codes') not between 1 and 10 then
     raise exception 'Diagnóstico de status inválido.' using errcode='22023';
    end if;
    if exists(select 1 from jsonb_array_elements(e->'provider_error_codes') c(value)
      where jsonb_typeof(c.value) is distinct from 'number' or c.value::text !~ '^[0-9]{1,10}$') then
     raise exception 'Diagnóstico de status inválido.' using errcode='22023';
    end if;
    if exists(select 1 from jsonb_array_elements(e->'provider_error_codes') c(value)
      where c.value::text::bigint>2147483647) then
     raise exception 'Diagnóstico de status inválido.' using errcode='22023';
    end if;
   end if;
  end if;
  select * into account from public.whatsapp_accounts where phone_number_id=e->>'phone_number_id' and waba_id=e->>'waba_id' and active for no key update;
  if not found then raise exception 'Conta WhatsApp desconhecida ou inativa.' using errcode='22023'; end if;
  event_key_value:=case when e->>'kind'='inbound' then 'message:' else 'status:' end || account.id::text || ':' || (e->>'external_message_id');
  if e->>'kind'='status' then event_key_value:=event_key_value || ':' || (e->>'status') || ':' || (e->>'provider_timestamp'); end if;
  event_id_value:=null;
  insert into public.webhook_events(provider,event_key,payload) values('WHATSAPP',event_key_value,e)
   on conflict(provider,event_key) do nothing returning id into event_id_value;
  if event_id_value is null then
   if exists(select 1 from public.webhook_events where provider='WHATSAPP' and event_key=event_key_value and (case when e->>'kind'='inbound' then payload - 'display_name' else payload - 'provider_error_codes' end)
      is distinct from (case when e->>'kind'='inbound' then e - 'display_name' else e - 'provider_error_codes' end)) then
    raise exception 'Identificador externo reutilizado com conteúdo divergente.' using errcode='22023';
   end if;
   if e->>'kind'='inbound' then
    -- Metadata-only enrichment; preserve original event/message and closed conversation.
    update public.contacts set display_name=normalized_display_name
     where whatsapp_account_id=account.id and wa_id=e->>'wa_id' and display_name is null
      and normalized_display_name is not null;
   end if;
   duplicate_count:=duplicate_count+1;
   continue;
  end if;
  if e->>'kind'='inbound' then
   -- Check before touching contacts: an external ID cannot change account/owner.
   if exists(select 1 from public.messages where external_message_id=e->>'external_message_id') then
    raise exception 'Identificador de mensagem já utilizado.' using errcode='22023';
   end if;
   insert into public.contacts(whatsapp_account_id,wa_id,phone,display_name)
    values(account.id,e->>'wa_id',case when (e->>'wa_id') ~ '^[0-9]{8,15}$' then '+' || (e->>'wa_id') else null end,normalized_display_name)
    on conflict(whatsapp_account_id,wa_id) do update set display_name=coalesce(public.contacts.display_name,excluded.display_name)
    returning id into contact_id_value;
   -- Lock/recheck an OPEN row before deciding to create. A concurrent privileged
   -- close may commit while we wait; READ COMMITTED then excludes the closed row.
   -- The account gate serializes all ingestion creators; no retry/backfill is needed.
   select id into conversation_id_value from public.conversations
    where whatsapp_account_id=account.id and contact_id=contact_id_value and status='OPEN' for update;
   if not found then
    insert into public.conversations(whatsapp_account_id,contact_id)
     values(account.id,contact_id_value) returning id into conversation_id_value;
   end if;
   insert into public.messages(conversation_id,external_message_id,direction,type,text_body,status,provider_timestamp)
    values(conversation_id_value,e->>'external_message_id','INBOUND','text',e->>'text_body','RECEIVED',event_time) returning id into intake_message_id;
   intake_message_ids:=array_append(intake_message_ids,intake_message_id);
   update public.conversations set last_message_at=greatest(last_message_at,event_time) where id=conversation_id_value;
   inserted_count:=inserted_count+1;
  else
   select m.* into message_row from public.messages m
    join public.conversations c on c.id=m.conversation_id
    join public.contacts ct on ct.id=c.contact_id
    where m.external_message_id=e->>'external_message_id' and c.whatsapp_account_id=account.id
     and ct.wa_id=e->>'wa_id' and m.direction='OUTBOUND' for update of m;
   if not found then
    -- Refuse known IDs with a mismatching direction/account/contact. Unknown IDs are durable,
    -- bounded, and associated only with a contact already known to this verified account.
    if exists(select 1 from public.messages where external_message_id=e->>'external_message_id')
     or not exists(select 1 from public.contacts where whatsapp_account_id=account.id and wa_id=e->>'wa_id') then
     raise exception 'Mensagem de saída desconhecida para esta conta/contato.' using errcode='22023'; end if;
    if (select count(*) from public.whatsapp_pending_statuses where whatsapp_account_id=account.id and resolved_message_id is null)>=1000 then
     raise exception 'Status pendentes exigem revisão.' using errcode='54000'; end if;
    insert into public.whatsapp_pending_statuses(event_id,whatsapp_account_id,external_message_id,wa_id,status,provider_timestamp)
    values(event_id_value,account.id,e->>'external_message_id',e->>'wa_id',(e->>'status')::public.message_status,event_time);
    status_count:=status_count+1;
    continue; -- processed_at stays NULL until matching acceptance; duplicate delivery is safe.
   end if;
   target_status:=(e->>'status')::public.message_status;
   -- Monotonic evidence, independent of callback arrival order: delivered/read beat failure.
   if (case target_status when 'SENT' then 1 when 'FAILED' then 2 when 'DELIVERED' then 3 when 'READ' then 4 else 0 end)
     > (case message_row.status when 'SENT' then 1 when 'FAILED' then 2 when 'DELIVERED' then 3 when 'READ' then 4 else 0 end) then
    update public.messages set status=target_status where id=message_row.id;
   end if;
   status_count:=status_count+1;
  end if;
  update public.webhook_events set processed_at=now() where id=event_id_value;
 end loop;
 -- Only genuinely new inbound messages enter intake. Duplicate legacy events never start it.
 -- Provider time then original order within this batch; transaction order across deliveries.
 for intake_message_id in
  select m.id from jsonb_array_elements(p_events) with ordinality e(value,position)
   join public.messages m on m.external_message_id=e.value->>'external_message_id'
  where m.id=any(intake_message_ids) and e.value->>'kind'='inbound'
  order by m.provider_timestamp,e.position
 loop
  perform app_private.process_whatsapp_intake(intake_message_id);
 end loop;
 return jsonb_build_object('inserted',inserted_count,'duplicates',duplicate_count,'statuses',status_count);
end;
$$;

create or replace function public.set_whatsapp_outbound_transport(p_account_id uuid,p_mode public.whatsapp_transport_mode)
 returns public.whatsapp_outbound_transport_config language plpgsql security definer set search_path='' as $$
declare cfg public.whatsapp_outbound_transport_config; boundary bigint;
begin
 perform app_private.require_admin();
 if p_mode is null then raise exception 'Modo obrigatório.' using errcode='22023'; end if;
 perform 1 from public.whatsapp_accounts where id=p_account_id and (active or p_mode='DISABLED') for no key update;
 if not found then raise exception 'Conta ausente ou inativa.' using errcode='22023'; end if;
 insert into public.whatsapp_outbound_transport_config(whatsapp_account_id) values(p_account_id) on conflict do nothing;
 select * into cfg from public.whatsapp_outbound_transport_config where whatsapp_account_id=p_account_id for update;
 if cfg.mode=p_mode then return cfg; end if;
 if p_mode='LIVE' then
  select coalesce(max(d.sequence),0) into boundary from public.whatsapp_outbound_drafts d
  join public.whatsapp_intake_sessions s on s.id=d.session_id
  join public.conversations c on c.id=s.conversation_id where c.whatsapp_account_id=p_account_id;
  update public.whatsapp_outbound_transport_config set mode=p_mode,generation=generation+1,
   activated_at=clock_timestamp(),activation_draft_sequence=boundary,updated_at=clock_timestamp()
   where whatsapp_account_id=p_account_id returning * into cfg;
 else
  update public.whatsapp_outbound_transport_config set mode=p_mode,updated_at=clock_timestamp()
   where whatsapp_account_id=p_account_id returning * into cfg;
 end if;
 insert into public.whatsapp_outbound_events(whatsapp_account_id,actor_id,action,generation,draft_boundary)
 values(p_account_id,auth.uid(),case when p_mode='LIVE' then 'ACTIVATED' else 'DISABLED' end,cfg.generation,cfg.activation_draft_sequence);
 return cfg;
end;
$$;

create or replace function public.begin_whatsapp_outbound_dispatch(p_job_id uuid,p_claim_token uuid) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare j public.whatsapp_outbound_jobs; cfg public.whatsapp_outbound_transport_config;
 aid uuid; cid uuid; body text; recipient text;
begin
 select whatsapp_account_id,conversation_id into aid,cid from public.whatsapp_outbound_jobs where id=p_job_id;
 if not found then return null; end if;
 perform 1 from public.whatsapp_accounts where id=aid and active for share;
 if not found then return null; end if;
 perform 1 from public.conversations where id=cid and whatsapp_account_id=aid for update;
 if not found then raise exception 'Identidade da conversa alterada.' using errcode='40001'; end if;
 select * into cfg from public.whatsapp_outbound_transport_config where whatsapp_account_id=aid for share;
 if not found or cfg.mode<>'LIVE' then return null; end if;
 select * into j from public.whatsapp_outbound_jobs where id=p_job_id for update;
 if not found or j.whatsapp_account_id is distinct from aid or j.conversation_id is distinct from cid then
  raise exception 'Identidade do job alterada.' using errcode='40001';
 end if;
 if j.status<>'PROCESSING' or j.claim_token is distinct from p_claim_token or j.lease_expires_at<=clock_timestamp()
 then raise exception 'Claim expirado ou inválido.' using errcode='40001'; end if;
 if j.activation_generation<>cfg.generation or not app_private.whatsapp_job_is_current(j.id) then return null; end if;
 if exists(select 1 from public.whatsapp_outbound_jobs prev where prev.conversation_id=cid
 and prev.draft_sequence<j.draft_sequence and prev.status not in ('ACCEPTED','FAILED','CANCELLED')) then return null; end if;
 if j.dispatch_started_at is not null then raise exception 'Tentativa já iniciada.' using errcode='40001'; end if;
 if not app_private.whatsapp_service_window_open(cid) then
  perform app_private.expire_whatsapp_service_prompt(j.id); return null;
 end if;
 select text_body into body from public.whatsapp_outbound_drafts where id=j.draft_id;
 select wa_id into recipient from public.contacts where id=j.contact_id;
 update public.whatsapp_outbound_jobs set dispatch_started_at=clock_timestamp(),updated_at=clock_timestamp() where id=j.id;
 insert into public.whatsapp_outbound_events(whatsapp_account_id,job_id,action,generation,attempt)
 values(aid,j.id,'DISPATCH_STARTED',j.activation_generation,j.attempts);
 return jsonb_build_object('id',j.id,'text_body',body,'recipient',recipient,'phone_number_id',(select phone_number_id from public.whatsapp_accounts where id=aid));
end;
$$;

-- CREATE OR REPLACE preserves existing owners/ACLs; no public grants changed.
