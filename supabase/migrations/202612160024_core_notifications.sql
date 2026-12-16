-- Distinguish a new assignment even when a lead returns to a previous owner.
-- No change to existing commercial fields, revision or audit events.
alter table public.leads add column assignment_revision integer not null default 0
  check(assignment_revision>=0);
create function app_private.bump_assignment_revision() returns trigger
language plpgsql set search_path='' as $$
begin
  new.assignment_revision:=old.assignment_revision+1;
  return new;
end;
$$;
revoke all on function app_private.bump_assignment_revision() from public,anon,authenticated,service_role;
create trigger bump_assignment_revision before update of assigned_employee_id on public.leads
  for each row when (new.assigned_employee_id is distinct from old.assigned_employee_id)
  execute function app_private.bump_assignment_revision();

-- Store only acknowledgments. Never copy a name, contact or purpose.
create table app_private.notification_reads (
  profile_id uuid not null references public.profiles(id),
  lead_id uuid not null references public.leads(id),
  notice_key text not null,
  read_at timestamptz not null default clock_timestamp(),
  primary key(profile_id,lead_id,notice_key)
);
alter table app_private.notification_reads enable row level security;
revoke all on app_private.notification_reads from public,anon,authenticated,service_role;
grant select on app_private.notification_reads to authenticated;
create policy own_visible_receipts on app_private.notification_reads for select to authenticated
  using(profile_id=auth.uid() and exists(
    select 1 from public.leads l where l.id=notification_reads.lead_id
      and (l.assigned_employee_id=app_private.current_employee_id()
        or (l.assigned_employee_id is null and app_private.current_role()='ADMIN'))
  ));

-- Explicit recipient conditions also apply when read from the privileged RPC.
create view public.commercial_notifications with (security_invoker=true) as
with recipients as (
  select l.id,l.name,l.assigned_at,l.assignment_revision,l.status
  from public.leads l
  where l.status in ('NEW','ASSIGNED','IN_PROGRESS')
    and (l.assigned_employee_id=app_private.current_employee_id()
      or (l.assigned_employee_id is null and app_private.current_role()='ADMIN'))
), notices as (
  select r.id as lead_id,r.name as lead_name,'ASSIGNMENT'::text as kind,
         'A:'||r.assignment_revision as notice_key,r.assigned_at as event_at
  from recipients r where r.status='ASSIGNED'
  union all
  select r.id,r.name,'FOLLOWUP',
         'F:'||r.assignment_revision||':'||f.id||':'||f.revision,f.due_at
  from recipients r join public.lead_followups f on f.lead_id=r.id
  where f.status='PENDING' and f.due_at <
    (((statement_timestamp() at time zone 'America/Sao_Paulo')::date+1)::timestamp at time zone 'America/Sao_Paulo')
)
select n.*, ack.read_at,
       (n.kind='FOLLOWUP' and n.event_at<=statement_timestamp()) as overdue
from notices n left join app_private.notification_reads ack
  on ack.profile_id=auth.uid() and ack.lead_id=n.lead_id and ack.notice_key=n.notice_key;

revoke all on public.commercial_notifications from public,anon,authenticated,service_role;
grant select on public.commercial_notifications to authenticated;

create function public.mark_notification_read(p_lead_id uuid,p_notice_key text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if app_private.current_role() is null then
    raise exception 'Acesso negado.' using errcode='42501';
  end if;
  -- Same first lock as assignment and follow-up mutations. Check current
  -- identity again after waiting, before recording the acknowledgment.
  perform 1 from public.leads l where l.id=p_lead_id
    and (l.assigned_employee_id=app_private.current_employee_id()
      or (l.assigned_employee_id is null and app_private.current_role()='ADMIN'))
    for update;
  if not found or not exists (
    select 1 from public.commercial_notifications n
     where n.lead_id=p_lead_id and n.notice_key=p_notice_key
  ) then
    raise exception using errcode='PT409',message='Aviso indisponível.';
  end if;
  insert into app_private.notification_reads(profile_id,lead_id,notice_key)
    values(auth.uid(),p_lead_id,p_notice_key)
    on conflict (profile_id,lead_id,notice_key) do nothing;
end;
$$;
revoke all on function public.mark_notification_read(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.mark_notification_read(uuid,text) to authenticated;
