-- Business/fencing conflicts must not ask PostgREST to retry a transaction.
-- PT409 returns HTTP 409. PostgreSQL-generated serialization failures are untouched.
-- Only explicit error codes change: preserve locks, identity, ACLs and audit behavior.
-- Includes the handoff revision conflict and the technical/helper conflicts audited in 016.

create or replace function app_private.lock_whatsapp_conversation(p_conversation_id uuid)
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
  raise exception 'Identidade da conversa alterada.' using errcode='PT409';
 end if;
 return c;
end;
$$;

create or replace function app_private.lock_whatsapp_job(p_job_id uuid)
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
  raise exception 'Identidade do job alterada.' using errcode='PT409';
 end if;
 return j;
end;
$$;

create or replace function public.set_whatsapp_conversation_automation(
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
  raise exception 'Atendimento alterado. Atualize a conversa.' using errcode='PT409';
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

create or replace function public.accept_fake_whatsapp_outbound(p_job_id uuid,p_claim_token uuid,p_receipt uuid) returns void
 language plpgsql security definer set search_path='' as $$
declare j public.whatsapp_outbound_jobs;
begin
 if p_receipt is null then raise exception 'Recibo de teste obrigatório.' using errcode='22023'; end if;
 j:=app_private.lock_whatsapp_job(p_job_id);
 if j.id is null or j.claim_token is distinct from p_claim_token then raise exception 'Claim inválido.' using errcode='PT409'; end if;
 if j.status='ACCEPTED' and j.provider_message_id='fake:'||p_receipt::text then return; end if;
 if j.status<>'PROCESSING' or j.dispatch_started_at is null or j.lease_expires_at<=clock_timestamp()
 then raise exception 'Tentativa não pode ser confirmada.' using errcode='PT409'; end if;
 update public.whatsapp_outbound_jobs set status='ACCEPTED',provider_kind='FAKE',provider_message_id='fake:'||p_receipt::text,
 locked_at=null,lease_expires_at=null,last_error_code=null,updated_at=clock_timestamp() where id=j.id;
 insert into public.whatsapp_outbound_events(whatsapp_account_id,job_id,action,generation,attempt)
 values(j.whatsapp_account_id,j.id,'ACCEPTED_FAKE',j.activation_generation,j.attempts);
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
 then raise exception 'Tentativa inválida.' using errcode='PT409'; end if;
 if p_failure in ('NETWORK_UNCERTAIN','PROVIDER_EXCEPTION') then next_status:='RECONCILIATION_REQUIRED'; action_name:='UNCERTAIN';
 else next_status:='FAILED'; action_name:='FAILED'; end if;
 update public.whatsapp_outbound_jobs set status=next_status,locked_at=null,lease_expires_at=null,
 last_error_code=p_failure,updated_at=clock_timestamp() where id=j.id;
 insert into public.whatsapp_outbound_events(whatsapp_account_id,job_id,action,generation,attempt,error_code)
 values(j.whatsapp_account_id,j.id,action_name,j.activation_generation,j.attempts,p_failure);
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
 raise exception 'Tentativa exige reconciliação.' using errcode='PT409'; end if;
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
 if p_claim_token is null or j.claim_token is distinct from p_claim_token then raise exception 'Claim inválido.' using errcode='PT409'; end if;
 if j.status='ACCEPTED' then
  if j.provider_kind='META' and j.provider_message_id=p_external_message_id then return j.outbound_message_id; end if;
  raise exception 'Aceitação divergente.' using errcode='22023';
 end if;
 if j.status<>'PROCESSING' or j.validity_version<>1 or j.dispatch_started_at is null or j.lease_expires_at<=clock_timestamp() then
  raise exception 'Tentativa exige reconciliação.' using errcode='PT409'; end if;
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
 if not found then raise exception 'Identidade da conversa alterada.' using errcode='PT409'; end if;
 select * into cfg from public.whatsapp_outbound_transport_config where whatsapp_account_id=aid for share;
 if not found or cfg.mode<>'LIVE' then return null; end if;
 select * into j from public.whatsapp_outbound_jobs where id=p_job_id for update;
 if not found or j.whatsapp_account_id is distinct from aid or j.conversation_id is distinct from cid then
  raise exception 'Identidade do job alterada.' using errcode='PT409';
 end if;
 if j.status<>'PROCESSING' or j.claim_token is distinct from p_claim_token or j.lease_expires_at<=clock_timestamp()
 then raise exception 'Claim expirado ou inválido.' using errcode='PT409'; end if;
 if j.activation_generation<>cfg.generation or not app_private.whatsapp_job_is_current(j.id) then return null; end if;
 if exists(select 1 from public.whatsapp_outbound_jobs prev where prev.conversation_id=cid
 and prev.draft_sequence<j.draft_sequence and prev.status not in ('ACCEPTED','FAILED','CANCELLED')) then return null; end if;
 if j.dispatch_started_at is not null then raise exception 'Tentativa já iniciada.' using errcode='PT409'; end if;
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
