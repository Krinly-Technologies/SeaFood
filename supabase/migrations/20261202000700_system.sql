-- Annai Fish World · System
-- Business settings and the critical-change audit trail.

create table public.business_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),

  constraint business_settings_key_format check (key ~ '^[a-z0-9]+(_[a-z0-9]+)*$')
);

create trigger business_settings_set_updated_at
  before update on public.business_settings
  for each row execute function public.set_updated_at();

-- Deliberately narrow: administrative changes that affect money, privilege, or
-- stock truth. Not a general request log — retention has to stay bounded on the
-- free tier.
create table public.audit_events (
  id bigserial primary key,
  actor_profile_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now(),

  constraint audit_events_action_not_blank check (length(trim(action)) > 0)
);

create index audit_events_time_idx on public.audit_events (created_at desc);
create index audit_events_entity_idx on public.audit_events (entity_type, entity_id, created_at desc);
create index audit_events_actor_idx on public.audit_events (actor_profile_id, created_at desc);

create or replace function public.log_audit_event(
  p_action text,
  p_entity_type text,
  p_entity_id text,
  p_before jsonb default null,
  p_after jsonb default null
)
returns void
language sql
security definer
set search_path = pg_catalog, public
as $$
  insert into public.audit_events
    (actor_profile_id, action, entity_type, entity_id, before_data, after_data)
  values (auth.uid(), p_action, p_entity_type, p_entity_id, p_before, p_after);
$$;

revoke all on function public.log_audit_event(text, text, text, jsonb, jsonb) from public;

-- Generic row auditor, attached only to the tables where it is warranted.
create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_new jsonb := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  v_old jsonb := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  v_entity_id text;
begin
  -- Identify the row through jsonb rather than a direct field reference: plpgsql
  -- resolves `new.<field>` against the triggering table even inside an untaken
  -- CASE branch, so naming a column that only some audited tables have fails.
  v_entity_id := coalesce(
    v_new ->> 'id',  v_old ->> 'id',
    v_new ->> 'key', v_old ->> 'key'
  );

  insert into public.audit_events
    (actor_profile_id, action, entity_type, entity_id, before_data, after_data)
  values (
    auth.uid(), lower(tg_op), tg_table_name, v_entity_id, v_old, v_new
  );

  return coalesce(new, old);
end;
$$;

create trigger business_settings_audit
  after insert or update or delete on public.business_settings
  for each row execute function public.audit_row_change();

create trigger delivery_zones_audit
  after insert or update or delete on public.delivery_zones
  for each row execute function public.audit_row_change();

-- Privilege and activation changes are the highest-value audit target.
create or replace function public.audit_profile_privilege_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.role is distinct from old.role
     or new.is_active is distinct from old.is_active then
    insert into public.audit_events
      (actor_profile_id, action, entity_type, entity_id, before_data, after_data)
    values (
      auth.uid(),
      'privilege_change',
      'profiles',
      new.id::text,
      jsonb_build_object('role', old.role, 'is_active', old.is_active),
      jsonb_build_object('role', new.role, 'is_active', new.is_active)
    );
  end if;

  return new;
end;
$$;

create trigger profiles_audit_privilege
  after update on public.profiles
  for each row execute function public.audit_profile_privilege_change();

-- Price changes, because they affect money and are easy to fat-finger.
create or replace function public.audit_variant_price_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.price_paise is distinct from old.price_paise
     or new.cleaning_charge_paise is distinct from old.cleaning_charge_paise then
    insert into public.audit_events
      (actor_profile_id, action, entity_type, entity_id, before_data, after_data)
    values (
      auth.uid(),
      'price_change',
      'product_variants',
      new.id::text,
      jsonb_build_object(
        'price_paise', old.price_paise,
        'cleaning_charge_paise', old.cleaning_charge_paise
      ),
      jsonb_build_object(
        'price_paise', new.price_paise,
        'cleaning_charge_paise', new.cleaning_charge_paise
      )
    );
  end if;

  return new;
end;
$$;

create trigger product_variants_audit_price
  after update on public.product_variants
  for each row execute function public.audit_variant_price_change();
