-- Read-only. All source tables retain the caller's grants and row policies.
create function public.commercial_report(
  p_start date, p_end date, p_employee_id uuid, p_product_id uuid
) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
  role_name public.app_role := app_private.current_role();
  first_instant timestamptz;
  after_period timestamptz;
  result jsonb;
begin
  if role_name is null or (role_name='AGENT' and p_employee_id is not null
      and p_employee_id is distinct from app_private.current_employee_id()) then
    raise exception 'Acesso negado.' using errcode='42501';
  end if;
  if p_start is null or p_end is null or not isfinite(p_start) or not isfinite(p_end)
     or p_start>p_end or p_start<date '0001-01-01' or p_end>date '9999-12-31' then
    raise exception 'Período inválido.' using errcode='22023';
  end if;
  first_instant := p_start::timestamp at time zone 'America/Sao_Paulo';
  after_period := (p_end+1)::timestamp at time zone 'America/Sao_Paulo';

  -- Independent facts avoid multiplying sales by contacts or follow-ups.
  -- The product is the current lead product. Closed leads cannot change product.
  with facts as (
    select l.assigned_employee_id as employee_id, l.product_id, l.status::text as kind,
           f.due_at <= statement_timestamp() as overdue
    from public.leads l
    left join public.lead_followups f on f.lead_id=l.id and f.status='PENDING'
    where l.status in ('NEW','ASSIGNED','IN_PROGRESS')
      and (p_product_id is null or l.product_id=p_product_id)
    union all
    select case when ev.action='FINISHED' then (ev.data->>'employee_id')::uuid
                else author.id end, l.product_id,
           case when ev.action='FINISHED' then ev.data->>'status' else ev.action end, false
    from public.lead_events ev
    join public.leads l on l.id=ev.lead_id
    left join public.employees author on author.profile_id=ev.actor_id
    where ev.created_at>=first_instant and ev.created_at<after_period
      and (p_product_id is null or l.product_id=p_product_id)
      and ((ev.action='FINISHED' and ev.data->>'status' in ('CLOSED_WON','CLOSED_LOST'))
           or (ev.action in ('COMPLETE','INTERACTION') and author.id is not null))
  ), totals as (
    select employee_id, product_id,
      count(*) filter(where kind='NEW') as unassigned,
      count(*) filter(where kind='ASSIGNED') as assigned,
      count(*) filter(where kind='IN_PROGRESS') as in_progress,
      count(*) filter(where overdue) as overdue,
      count(*) filter(where kind='CLOSED_WON') as won,
      count(*) filter(where kind='CLOSED_LOST') as lost,
      count(*) filter(where kind='INTERACTION') as interactions,
      count(*) filter(where kind='COMPLETE') as completed
    from facts
    where (p_employee_id is null or employee_id=p_employee_id)
      and (role_name='ADMIN' or employee_id=app_private.current_employee_id())
    group by employee_id,product_id
  ), report_rows as (
    select t.*,e.name as employee_name,p.name as product_name
    from totals t join public.products p on p.id=t.product_id
    left join public.employees e on e.id=t.employee_id
  )
  select coalesce(jsonb_agg(r order by r.employee_name nulls last,r.employee_id,r.product_name,r.product_id),'[]'::jsonb)
    into result from report_rows r;
  return result;
end;
$$;
revoke all on function public.commercial_report(date,date,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.commercial_report(date,date,uuid,uuid) to authenticated;
