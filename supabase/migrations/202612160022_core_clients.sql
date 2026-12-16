-- Independent CRM records. Existing leads stay unlinked until ADMIN review.
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null check(length(name) between 2 and 120 and name ~ '[^[:space:]]'),
  phone text not null check(phone ~ '^\+?[0-9 ()-]{8,25}$'),
  phone_digits text generated always as (regexp_replace(phone,'[^0-9]','','g')) stored
    check(length(phone_digits) between 8 and 15),
  email text check(length(email)<=254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
  city text check(length(city)<=120),
  state text check(state ~ '^[A-Z]{2}$'),
  revision integer not null default 0 check(revision>=0),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
create index clients_phone_idx on public.clients(phone_digits);
create index clients_email_idx on public.clients(lower(email));
create index clients_name_idx on public.clients(name,id);
alter table public.leads add column client_id uuid references public.clients(id);
create index leads_client_idx on public.leads(client_id,created_at desc,id desc) where client_id is not null;

create table public.client_events (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id),
  actor_id uuid not null references public.profiles(id),
  action text not null check(action in ('CREATED','EDITED','LINKED','UNLINKED')),
  lead_id uuid references public.leads(id),
  shared_contact_confirmed boolean not null default false,
  created_at timestamptz not null default clock_timestamp()
);
create index client_history_idx on public.client_events(client_id,created_at desc,id desc);
alter table public.clients enable row level security;
alter table public.client_events enable row level security;
create policy client_read on public.clients for select to authenticated using (
  app_private.current_role()='ADMIN' or exists(select 1 from public.leads l where l.client_id=clients.id)
);
-- An agent must never infer other assignments from customer-level events.
create policy client_audit_read on public.client_events for select to authenticated
  using (app_private.current_role()='ADMIN');
revoke all on public.clients,public.client_events from public,anon,authenticated,service_role;
grant select on public.clients,public.client_events to authenticated;

create table app_private.client_requests (
  actor_id uuid not null references public.profiles(id),
  request_id uuid not null,
  fingerprint bytea not null,
  client_id uuid not null references public.clients(id),
  primary key(actor_id,request_id)
);
alter table app_private.client_requests enable row level security;
revoke all on app_private.client_requests from public,anon,authenticated,service_role;

create function public.save_client(
  p_request_id uuid,p_client_id uuid,p_expected_revision integer,
  p_name text,p_phone text,p_email text,p_city text,p_state text,p_confirm_shared boolean
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  existing public.clients;
  prior app_private.client_requests;
  fingerprint_value bytea;
  result_id uuid;
  digits text;
  duplicate boolean;
begin
  perform app_private.require_admin();
  if p_request_id is null or (p_client_id is null)<>(p_expected_revision is null) then
    raise exception 'Reabra o cadastro.';
  end if;
  p_name:=trim(p_name);
  p_phone:=trim(p_phone);
  p_email:=nullif(lower(trim(p_email)),'');
  p_city:=nullif(trim(p_city),'');
  p_state:=nullif(upper(trim(p_state)),'');
  digits:=regexp_replace(p_phone,'[^0-9]','','g');
  fingerprint_value:=sha256(convert_to(jsonb_build_array(
    p_client_id,p_expected_revision,p_name,p_phone,p_email,p_city,p_state,p_confirm_shared
  )::text,'UTF8'));
  -- Distinct namespaces, always request -> client -> phone -> email.
  perform pg_advisory_xact_lock(2201,hashtext(actor::text||p_request_id::text));
  select * into prior from app_private.client_requests where actor_id=actor and request_id=p_request_id;
  if found then
    if prior.fingerprint<>fingerprint_value then
      raise exception using errcode='PT409',message='Operação já utilizada.';
    end if;
    return prior.client_id;
  end if;
  if p_client_id is not null then
    select * into existing from public.clients where id=p_client_id for update;
    if not found or existing.revision is distinct from p_expected_revision then
      raise exception using errcode='PT409',message='Ficha desatualizada.';
    end if;
    if row(existing.name,existing.phone,existing.email,existing.city,existing.state)
       is not distinct from row(p_name,p_phone,p_email,p_city,p_state) then
      raise exception 'Nenhuma alteração para salvar.';
    end if;
  end if;
  perform pg_advisory_xact_lock(2202,hashtext(digits));
  if p_email is not null then perform pg_advisory_xact_lock(2203,hashtext(p_email)); end if;
  select exists(select 1 from public.clients c where c.id is distinct from p_client_id
    and (c.phone_digits=digits or lower(c.email)=p_email)) into duplicate;
  if duplicate and p_confirm_shared is not true then
    raise exception 'Telefone ou e-mail já cadastrado. Confira os clientes existentes antes de confirmar um contato compartilhado.';
  end if;
  if p_client_id is null then
    insert into public.clients(name,phone,email,city,state) values(p_name,p_phone,p_email,p_city,p_state)
      returning id into result_id;
  else
    update public.clients set name=p_name,phone=p_phone,email=p_email,city=p_city,state=p_state,
      revision=revision+1,updated_at=clock_timestamp() where id=p_client_id returning id into result_id;
  end if;
  insert into public.client_events(client_id,actor_id,action,shared_contact_confirmed)
    values(result_id,actor,case when p_client_id is null then 'CREATED' else 'EDITED' end,duplicate);
  insert into app_private.client_requests(actor_id,request_id,fingerprint,client_id)
    values(actor,p_request_id,fingerprint_value,result_id);
  return result_id;
end;
$$;

-- No silent replacement. Detach explicitly before choosing another client.
create function public.set_lead_client(
  p_lead_id uuid,p_expected_revision integer,p_client_id uuid,p_client_revision integer,p_link boolean
) returns void language plpgsql security definer set search_path='' as $$
declare
  target public.leads;
  event_name text;
begin
  perform app_private.require_admin();
  select * into target from public.leads where id=p_lead_id for update;
  if not found or target.revision is distinct from p_expected_revision or p_link is null
    or (p_link and target.client_id is not null)
    or (not p_link and target.client_id is distinct from p_client_id) then
    raise exception using errcode='PT409',message='Oportunidade desatualizada.';
  end if;
  perform 1 from public.clients where id=p_client_id and revision=p_client_revision for share;
  if not found then raise exception using errcode='PT409',message='Revise o cliente selecionado.'; end if;
  -- CORE-03 increments the lead revision. Preserve close time and all commercial fields.
  update public.leads set client_id=case when p_link then p_client_id else null end where id=p_lead_id;
  event_name:=case when p_link then 'LINKED' else 'UNLINKED' end;
  insert into public.client_events(client_id,actor_id,lead_id,action)
    values(p_client_id,auth.uid(),p_lead_id,event_name);
  insert into public.lead_events(lead_id,actor_id,action,data,created_at)
    values(p_lead_id,auth.uid(),'CLIENT_'||event_name,
      jsonb_build_object('actor_name',(select name from public.employees where profile_id=auth.uid())),clock_timestamp());
end;
$$;
revoke all on function public.save_client(uuid,uuid,integer,text,text,text,text,text,boolean),
 public.set_lead_client(uuid,integer,uuid,integer,boolean) from public,anon,authenticated,service_role;
grant execute on function public.save_client(uuid,uuid,integer,text,text,text,text,text,boolean),
 public.set_lead_client(uuid,integer,uuid,integer,boolean) to authenticated;
