-- The current lead owner determines access. No copied assignment or scheduled sender.
create table public.lead_followups (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default clock_timestamp(),
  due_at timestamptz not null check (isfinite(due_at)),
  purpose text not null check (length(purpose) between 1 and 500),
  revision integer not null default 0 check (revision>=0),
  status text not null default 'PENDING' check (status in ('PENDING','COMPLETED','CANCELLED')),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles(id),
  constraint followup_resolution check (
    (status='PENDING' and resolved_at is null and resolved_by is null) or
    (status<>'PENDING' and resolved_at is not null and resolved_by is not null)
  )
);
create unique index lead_next_followup on public.lead_followups(lead_id) where status='PENDING';
create index followup_due on public.lead_followups(due_at,id) where status='PENDING';
alter table public.lead_followups enable row level security;
create policy followups_read on public.lead_followups for select to authenticated
 using (exists(select 1 from public.leads l where l.id=lead_id));
revoke all on public.lead_followups from public,anon,authenticated,service_role;
grant select on public.lead_followups to authenticated;

create view public.followup_agenda with (security_invoker=true) as
 select f.id,f.lead_id,f.purpose,f.due_at,f.revision,l.name as lead_name,
        e.name as owner_name,
        case when f.due_at<=statement_timestamp() then 'OVERDUE'
          when (f.due_at at time zone 'America/Sao_Paulo')::date =
               (statement_timestamp() at time zone 'America/Sao_Paulo')::date then 'TODAY'
          else 'UPCOMING' end as bucket
 from public.lead_followups f join public.leads l on l.id=f.lead_id
 left join public.employees e on e.id=l.assigned_employee_id
 where f.status='PENDING';
revoke all on public.followup_agenda from public,anon,authenticated,service_role;
grant select on public.followup_agenda to authenticated;

-- Closure and every activity serialize on the same lead before touching a return.
create function app_private.check_pending_followup() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from public.lead_followups where lead_id=new.id and status='PENDING') then
    raise exception 'Conclua ou cancele o retorno pendente antes de encerrar o lead.';
  end if;
  return new;
end;
$$;
revoke all on function app_private.check_pending_followup() from public,anon,authenticated,service_role;
create trigger check_pending_followup before update of status on public.leads
 for each row when (new.status in ('CLOSED_WON','CLOSED_LOST'))
 execute function app_private.check_pending_followup();

create unique index lead_activity_request on public.lead_events
 (lead_id,actor_id,(data->>'activity_request')) where data ? 'activity_request';

create function public.record_lead_activity(
  p_lead_id uuid,p_request_id uuid,p_action text,p_note text,
  p_due_local text,p_followup_id uuid,p_expected_revision integer
) returns void language plpgsql security definer set search_path='' as $$
declare
  target public.leads;
  pending public.lead_followups;
  previous public.lead_events;
  due timestamptz;
  local_time timestamp;
  followup uuid;
  details jsonb;
  actor uuid:=auth.uid();
begin
  if app_private.current_role() is null then
    raise exception 'Acesso negado.' using errcode='42501';
  end if;
  select * into target from public.leads where id=p_lead_id for update;
  if not found or (app_private.current_role() is distinct from 'ADMIN' and
    (target.assigned_employee_id is null or target.assigned_employee_id is distinct from app_private.current_employee_id())) then
    raise exception 'Lead não encontrado ou acesso negado.' using errcode='42501';
  end if;
  p_note:=regexp_replace(coalesce(p_note,''),'^[[:space:]]+|[[:space:]]+$','','g');
  if p_request_id is null or p_action is null or p_action not in
    ('INTERACTION','SCHEDULE','RESCHEDULE','COMPLETE','CANCEL')
    or length(p_note) not between 1 and 500 then
    raise exception 'Informe uma ação válida e um registro de até 500 caracteres.';
  end if;
  if p_action in ('SCHEDULE','RESCHEDULE') then
    if p_due_local is null or p_due_local !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$' then
      raise exception 'Informe data e hora válidas.';
    end if;
    begin
      local_time:=p_due_local::timestamp;
      due:=local_time at time zone 'America/Sao_Paulo';
    exception when invalid_datetime_format or datetime_field_overflow then
      raise exception 'Informe data e hora válidas.';
    end;
    if to_char(due at time zone 'America/Sao_Paulo','YYYY-MM-DD"T"HH24:MI')<>p_due_local then
      raise exception 'Informe data e hora válidas.';
    end if;
  elsif p_due_local is not null then raise exception 'Data inesperada.';
  end if;
  if p_action in ('INTERACTION','SCHEDULE') and (p_followup_id is not null or p_expected_revision is not null) then
    raise exception 'Identificador de retorno inesperado.';
  end if;
  select * into previous from public.lead_events
    where lead_id=p_lead_id and actor_id=actor and data ? 'activity_request'
    and data->>'activity_request'=p_request_id::text;
  if found then
    if previous.action=p_action and previous.data->>'note'=p_note
       and (previous.data->>'due_local') is not distinct from p_due_local
       and (previous.data->>'expected_revision') is not distinct from p_expected_revision::text
       and (p_action='SCHEDULE' or (previous.data->>'followup_id') is not distinct from p_followup_id::text)
    then return; end if;
    raise exception using errcode='PT409',message='Operação já utilizada.';
  end if;

  if target.status in ('CLOSED_WON','CLOSED_LOST') then raise exception 'Lead encerrado.'; end if;
  if due<=clock_timestamp() then raise exception 'Escolha um horário futuro, no horário de Brasília.'; end if;
  details:=jsonb_build_object('actor_name',(select name from public.employees where profile_id=actor),
    'activity_request',p_request_id,'note',p_note,'due_local',p_due_local,'due_at',due,
    'expected_revision',p_expected_revision);
  if p_action<>'INTERACTION' then
    select * into pending from public.lead_followups where lead_id=p_lead_id and status='PENDING' for update;
    if p_action='SCHEDULE' then
      if found then raise exception using errcode='PT409',message='Já existe um retorno pendente.'; end if;
      insert into public.lead_followups(lead_id,created_by,due_at,purpose)
        values(p_lead_id,actor,due,p_note) returning id into followup;
    else
      if not found or pending.id is distinct from p_followup_id or pending.revision is distinct from p_expected_revision then
        raise exception using errcode='PT409',message='Retorno desatualizado.';
      end if;
      followup:=pending.id;
      details:=details||jsonb_build_object('previous_due_at',pending.due_at);
      if p_action='RESCHEDULE' then
        if due=pending.due_at and p_note=pending.purpose then raise exception 'Altere a data ou o objetivo.'; end if;
        update public.lead_followups set due_at=due,purpose=p_note,revision=revision+1 where id=followup;
      else
        update public.lead_followups set status=case when p_action='COMPLETE' then 'COMPLETED' else 'CANCELLED' end,
          resolved_at=clock_timestamp(),resolved_by=actor,revision=revision+1 where id=followup;
      end if;
    end if;
    details:=details||jsonb_build_object('followup_id',followup);
  end if;
  insert into public.lead_events(lead_id,actor_id,action,data,created_at)
    values(p_lead_id,actor,p_action,jsonb_strip_nulls(details),clock_timestamp());
end;
$$;
revoke all on function public.record_lead_activity(uuid,uuid,text,text,text,uuid,integer)
 from public,anon,authenticated,service_role;
grant execute on function public.record_lead_activity(uuid,uuid,text,text,text,uuid,integer) to authenticated;
