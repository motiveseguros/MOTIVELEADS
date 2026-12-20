-- CORE-09. Availability is independent of administrative edits.
alter table public.employees add column revision integer not null default 0 check (revision>=0);

-- Retire the unversioned write path, including for older PostgREST clients.
drop function public.update_employee(uuid,text,text,boolean,uuid[]);
create function public.update_employee(
  p_id uuid,p_name text,p_phone text,p_active boolean,p_products uuid[],
  p_expected_revision integer,p_confirm_reactivation boolean
) returns void language plpgsql security definer set search_path='' as $$
declare employee public.employees;
begin
  perform app_private.require_admin();
  if p_active is false then
    -- Opposite deactivations must lock the same pair in the same order.
    -- The revalidated actor stays active until commit and cannot target self.
    perform e.id from public.employees e
      where e.id=p_id or e.profile_id=auth.uid()
      order by e.id for update;
    perform app_private.require_admin();
  end if;
  select * into employee from public.employees where id=p_id for update;
  if not found then raise exception 'Funcionário não encontrado.'; end if;
  if employee.revision is distinct from p_expected_revision then
    raise exception using errcode='PT409',message='Cadastro de funcionário desatualizado.';
  end if;
  if p_products is null or cardinality(p_products)=0 or p_active is null then
    raise exception 'Informe acesso e especialidades.';
  end if;
  if not employee.active and p_active and p_confirm_reactivation is not true then
    raise exception 'Confirme a reativação do acesso.';
  end if;
  if not p_active and employee.profile_id=auth.uid() then
    raise exception 'Não é possível desativar seu próprio acesso.';
  end if;
  if exists(select 1 from public.leads where assigned_employee_id=p_id and status in ('ASSIGNED','IN_PROGRESS')
    and (not p_active or not (product_id=any(p_products)))) then
    raise exception 'Transfira os leads abertos antes de desativar ou remover a especialidade.';
  end if;
  if (select count(*) from public.products where id=any(p_products))<>cardinality(p_products) then
    raise exception 'Confira os produtos selecionados.';
  end if;
  update public.employees set name=trim(p_name),phone=p_phone,active=p_active,
    availability=case when p_active then availability else 'OFFLINE' end,
    revision=revision+1,updated_at=clock_timestamp() where id=p_id;
  delete from public.employee_products where employee_id=p_id;
  insert into public.employee_products select p_id,x from unnest(p_products) x;
end;
$$;
revoke all on function public.update_employee(uuid,text,text,boolean,uuid[],integer,boolean)
  from public,anon,authenticated,service_role;
grant execute on function public.update_employee(uuid,text,text,boolean,uuid[],integer,boolean) to authenticated;

-- assign_lead / edit_lead take a SHARE lock on the target product. Wait for
-- those writes before checking the portfolio. Never lock leads in reverse order.
create or replace function public.save_product(p_id uuid,p_name text,p_active boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
  perform app_private.require_admin();
  if p_id is null then
    insert into public.products(name,active) values(trim(p_name),p_active) returning id into result;
  else
    perform 1 from public.products where id=p_id for no key update;
    if not found then raise exception 'Produto não encontrado.'; end if;
    if not p_active and exists(
      select 1 from public.leads where product_id=p_id and status in ('ASSIGNED','IN_PROGRESS')
    ) then
      raise exception 'Há leads distribuídos ou em atendimento neste produto. Encerre-os ou revise o produto das fichas antes de desativá-lo.';
    end if;
    update public.products set name=trim(p_name),active=p_active where id=p_id returning id into result;
  end if;
  return result;
end;
$$;

-- Same syntax as the installed Zod email validator. Only manual creation
-- and email edits are checked. Existing rows and automated intake stay intact.
create function app_private.validate_lead_email() returns trigger
language plpgsql set search_path='' as $body$
begin
  if new.email is not null and new.email collate "C" !~
    $pattern$^([A-Za-z0-9_'+-]+\.)*[A-Za-z0-9_'+-]*[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$$pattern$ then
    raise exception 'Informe um e-mail válido.';
  end if;
  return new;
end;
$body$;
revoke all on function app_private.validate_lead_email() from public,anon,authenticated,service_role;
create trigger validate_manual_lead_email before insert on public.leads
  for each row when (new.creation_source='MANUAL') execute function app_private.validate_lead_email();
create trigger validate_edited_lead_email before update of email on public.leads
  for each row when (new.email is distinct from old.email) execute function app_private.validate_lead_email();
