-- Revision covers assignment and status changes as well as edits. Existing
-- rows start at zero without rewriting their business data or event history.
alter table public.leads add column revision integer not null default 0 check (revision >= 0);

create function app_private.bump_lead_revision() returns trigger
language plpgsql set search_path='' as $$
begin
  new.revision := old.revision + 1;
  return new;
end;
$$;
revoke all on function app_private.bump_lead_revision() from public,anon,authenticated,service_role;
create trigger bump_lead_revision before update on public.leads
  for each row execute function app_private.bump_lead_revision();

create function public.edit_lead(
  p_lead_id uuid,p_expected_revision integer,p_name text,p_phone text,p_email text,
  p_city text,p_state text,p_product_id uuid,p_notes text
) returns boolean language plpgsql security definer set search_path='' as $$
declare
  current_lead public.leads;
  changed text[];
  product_change jsonb := '{}'::jsonb;
begin
  perform app_private.require_admin();
  select * into current_lead from public.leads where id=p_lead_id for update;
  if not found then raise exception 'Lead não encontrado.'; end if;
  if current_lead.revision is distinct from p_expected_revision then
    raise exception using errcode = 'PT409', message = 'Ficha desatualizada.';
  end if;
  if current_lead.status in ('CLOSED_WON','CLOSED_LOST') then
    raise exception 'Lead encerrado não pode ser editado.';
  end if;
  p_name := btrim(p_name);
  p_phone := btrim(p_phone);
  p_email := nullif(btrim(p_email),'');
  p_city := nullif(btrim(p_city),'');
  p_state := nullif(upper(btrim(p_state)),'');
  p_notes := coalesce(p_notes,'');
  if p_name is null or length(regexp_replace(p_name,'[[:space:]]','','g'))=0
     or p_phone is null or length(regexp_replace(p_phone,'[^0-9]','','g')) not between 8 and 15
     or (p_email is not null and p_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$') then
    raise exception 'Verifique nome, telefone e e-mail.';
  end if;

  -- Same lock order as assignment. Keep the current product even if retired
  -- when only correcting contact fields.
  if p_product_id is distinct from current_lead.product_id then
    if current_lead.assigned_employee_id is not null then
      perform 1 from public.employees where id=current_lead.assigned_employee_id and active for share;
      if not found or not exists(
        select 1 from public.employee_products
        where employee_id=current_lead.assigned_employee_id and product_id=p_product_id
      ) then
        raise exception 'O responsável atual não atende esse produto. Revise a atribuição antes da troca.';
      end if;
    end if;
    perform 1 from public.products where id=p_product_id and active for share;
    if not found then raise exception 'Produto indisponível.'; end if;
    product_change := jsonb_build_object(
      'previous_product_name',(select name from public.products where id=current_lead.product_id),
      'product_name',(select name from public.products where id=p_product_id));
  end if;

  select array_agg(field order by field) into changed from (values
    ('name',current_lead.name is distinct from p_name),
    ('phone',current_lead.phone is distinct from p_phone),
    ('email',current_lead.email is distinct from p_email),
    ('city',current_lead.city is distinct from p_city),
    ('state',current_lead.state is distinct from p_state),
    ('notes',current_lead.notes is distinct from p_notes),
    ('product_id',current_lead.product_id is distinct from p_product_id)
  ) as fields(field,modified) where modified;
  if changed is null then return false; end if;
  update public.leads set name=p_name,phone=p_phone,email=p_email,city=p_city,
    state=p_state,product_id=p_product_id,notes=p_notes,updated_at=clock_timestamp()
    where id=p_lead_id;
  -- Do not replicate old phone numbers, email addresses or notes in the timeline.
  insert into public.lead_events(lead_id,actor_id,action,data,created_at)
    values(p_lead_id,auth.uid(),'EDITED',jsonb_build_object(
      'actor_name',(select name from public.employees where profile_id=auth.uid()),
      'changed_fields',changed,'revision',current_lead.revision+1
    ) || product_change,clock_timestamp());
  return true;
end;
$$;
revoke all on function public.edit_lead(uuid,integer,text,text,text,text,text,uuid,text)
  from public,anon,authenticated,service_role;
grant execute on function public.edit_lead(uuid,integer,text,text,text,text,text,uuid,text) to authenticated;
