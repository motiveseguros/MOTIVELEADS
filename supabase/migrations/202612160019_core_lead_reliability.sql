-- CORE-02. Keep legacy callers and existing rows intact. Automatic intake has
-- its own INSERT and validation. Only the manual creation path changes here.
create or replace function public.create_lead(
  p_name text,p_phone text,p_email text,p_city text,p_state text,p_product_id uuid,p_notes text
) returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
  perform app_private.require_admin();
  if p_phone is null or length(regexp_replace(p_phone,'[^0-9]','','g')) not between 8 and 15 then
    raise exception 'Informe um telefone com 8 a 15 dígitos.';
  end if;
  perform 1 from public.products where id=p_product_id and active for share;
  if not found then raise exception 'Produto indisponível.'; end if;
  insert into public.leads(name,phone,email,city,state,product_id,notes)
  values(trim(p_name),trim(p_phone),nullif(trim(p_email),''),nullif(trim(p_city),''),
         nullif(upper(trim(p_state)),''),p_product_id,coalesce(p_notes,'')) returning id into result;
  return result;
end;
$$;

create table app_private.lead_requests (
  actor_id uuid not null references public.profiles(id),
  request_id uuid not null,
  fingerprint bytea not null,
  lead_id uuid not null unique references public.leads(id),
  primary key (actor_id,request_id)
);
revoke all on app_private.lead_requests from public,anon,authenticated,service_role;
alter table app_private.lead_requests enable row level security;

create function public.create_lead_once(
  p_request_id uuid,p_name text,p_phone text,p_email text,p_city text,p_state text,p_product_id uuid,p_notes text
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  payload_hash bytea;
  previous app_private.lead_requests;
  created_id uuid;
begin
  perform app_private.require_admin();
  if p_request_id is null then raise exception 'Identificador de cadastro obrigatório.'; end if;
  payload_hash := sha256(convert_to(jsonb_build_array(
    trim(p_name),trim(p_phone),nullif(trim(p_email),''),nullif(trim(p_city),''),
    nullif(upper(trim(p_state)),''),p_product_id,coalesce(p_notes,'')
  )::text,'UTF8'));
  -- Serialize retries before creating either the lead or its CREATED event.
  perform pg_advisory_xact_lock(hashtextextended(actor::text || p_request_id::text,0));
  select * into previous from app_private.lead_requests
    where actor_id=actor and request_id=p_request_id;
  if found then
    if previous.fingerprint <> payload_hash then
      raise exception using errcode = 'PT409', message = 'Cadastro já concluído com outros dados.';
    end if;
    return previous.lead_id;
  end if;
  created_id := public.create_lead(p_name,p_phone,p_email,p_city,p_state,p_product_id,p_notes);
  insert into app_private.lead_requests(actor_id,request_id,fingerprint,lead_id)
    values(actor,p_request_id,payload_hash,created_id);
  return created_id;
end;
$$;
revoke all on function public.create_lead_once(uuid,text,text,text,text,text,uuid,text)
  from public,anon,authenticated,service_role;
grant execute on function public.create_lead_once(uuid,text,text,text,text,text,uuid,text) to authenticated;
