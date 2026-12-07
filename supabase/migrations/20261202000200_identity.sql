-- Annai Fish World · Identity
-- Profiles, customer addresses, role resolution helpers, and the JWT claims hook.
--
-- Role integrity rule: a profile row is ALWAYS created as 'customer'. Nothing a user
-- controls (signup metadata, API payloads) can set or change a role. Elevation happens
-- only through admin_set_role(), which requires an existing admin or a privileged
-- connection. See the role_guard trigger below.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null default 'customer',
  full_name text,
  -- Delivery contact number. Unverified by design: no paid SMS OTP in any phase,
  -- so this is contact data and never an authentication factor.
  phone text,
  -- Soft deactivation. Admin can disable a rider or customer without losing history.
  is_active boolean not null default true,
  deactivated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint profiles_phone_format check (phone is null or phone ~ '^\+?[0-9]{10,15}$'),
  constraint profiles_deactivated_consistent check (is_active or deactivated_at is not null)
);

comment on table public.profiles is
  'One row per auth user. Role and activation state are admin-controlled only.';

create index profiles_role_active_idx on public.profiles (role, is_active);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create table public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  label text not null default 'Home',
  recipient_name text not null,
  recipient_phone text not null,
  line1 text not null,
  line2 text,
  landmark text,
  city text not null default 'Chennai',
  pincode text not null,
  -- Set from browser geolocation or manual pin drop. Serviceability is resolved
  -- against this point, independent of any map provider.
  location extensions.geography(Point, 4326),
  is_default boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint customer_addresses_pincode_format check (pincode ~ '^[1-9][0-9]{5}$'),
  constraint customer_addresses_phone_format check (recipient_phone ~ '^\+?[0-9]{10,15}$')
);

comment on column public.customer_addresses.location is
  'WGS84 point used for PostGIS zone serviceability checks.';

create index customer_addresses_profile_idx
  on public.customer_addresses (profile_id)
  where is_active;

-- At most one default address per customer.
create unique index customer_addresses_one_default_idx
  on public.customer_addresses (profile_id)
  where is_default and is_active;

create index customer_addresses_location_idx
  on public.customer_addresses using gist (location);

create trigger customer_addresses_set_updated_at
  before update on public.customer_addresses
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Role resolution helpers
--
-- SECURITY DEFINER so they can read profiles without tripping the RLS policies
-- that are themselves defined in terms of these functions.
-- ---------------------------------------------------------------------------

-- current_user is NOT safe here: every admin RPC in this codebase is itself
-- SECURITY DEFINER, and inside a SECURITY DEFINER function current_user is the
-- function's OWNER (postgres, since migrations run as postgres) regardless of
-- who actually called it — so `current_user in ('postgres', ...)` was always
-- true from the moment is_admin() was called from inside any such function,
-- silently granting every authenticated caller admin rights to admin_set_role,
-- admin_upsert_delivery_zone, cancel_order, and everything else that gates on
-- is_admin(). This is a real, previously-undetected privilege-escalation bug —
-- caught only because Phase 2 added a test that called an admin-only RPC as a
-- plain customer and got success instead of 42501.
--
-- session_user is immune to this: PostgREST always connects as `authenticator`
-- and does a role switch per request, so session_user stays `authenticator` for
-- every PostgREST-proxied call (customer, admin, rider, and the service-role
-- key alike) and is never altered by SECURITY DEFINER. A genuine direct
-- Postgres connection (migrations, seed.sql, scripts/provision-account.ts's
-- admin API — anything that isn't going through PostgREST) is the only case
-- where session_user is actually 'postgres'/'supabase_admin'.
--
-- The service-role key still needs detecting, and auth.role() is the correct
-- tool for that: it reads a per-request GUC PostgREST sets once up front
-- (the same mechanism auth.uid() uses, which is why auth.uid() was never
-- affected by this bug), not current_user — so it survives SECURITY DEFINER too.
create or replace function public.is_privileged_connection()
returns boolean
language sql
stable
set search_path = pg_catalog, public, auth
as $$
  select session_user in ('postgres', 'supabase_admin')
      or coalesce(auth.role(), '') = 'service_role';
$$;

comment on function public.is_privileged_connection() is
  'True for service-role / superuser connections (server-side provisioning, migrations). '
  'Deliberately uses session_user + auth.role(), never current_user — see the inline comment.';

create or replace function public.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid()
    and p.is_active;
$$;

comment on function public.current_app_role() is
  'Role of the calling user, or NULL when unauthenticated or deactivated. '
  'Read from the table rather than the JWT so deactivation takes effect immediately.';

create or replace function public.is_admin()
returns boolean
language sql
stable
set search_path = pg_catalog, public
as $$
  select public.is_privileged_connection()
      or public.current_app_role() = 'admin';
$$;

create or replace function public.is_delivery()
returns boolean
language sql
stable
set search_path = pg_catalog, public
as $$
  select public.current_app_role() = 'delivery';
$$;

-- ---------------------------------------------------------------------------
-- Profile provisioning
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  -- Role is hardcoded: signup metadata must never be able to grant privileges.
  insert into public.profiles (id, role, full_name)
  values (
    new.id,
    'customer',
    nullif(trim(coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      ''
    )), '')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Blocks privilege escalation at the table level, so it holds even if an RLS policy
-- is later written too loosely.
create or replace function public.profiles_role_guard()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if new.role is distinct from old.role and not public.is_admin() then
    raise exception 'Role changes require an administrator'
      using errcode = '42501';
  end if;

  if new.is_active is distinct from old.is_active and not public.is_admin() then
    raise exception 'Account activation changes require an administrator'
      using errcode = '42501';
  end if;

  if new.id is distinct from old.id then
    raise exception 'Profile id is immutable' using errcode = '42501';
  end if;

  new.deactivated_at = case
    when new.is_active then null
    when old.is_active then now()
    else old.deactivated_at
  end;

  return new;
end;
$$;

create trigger profiles_role_guard
  before update on public.profiles
  for each row execute function public.profiles_role_guard();

create or replace function public.admin_set_role(
  p_profile_id uuid,
  p_role public.app_role
)
returns public.profiles
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_row public.profiles;
begin
  if not public.is_admin() then
    raise exception 'Only administrators may assign roles' using errcode = '42501';
  end if;

  -- An admin must not strip their own admin role: it can lock the business out.
  if p_profile_id = auth.uid() and p_role <> 'admin' then
    raise exception 'You cannot change your own role' using errcode = '42501';
  end if;

  update public.profiles
     set role = p_role
   where id = p_profile_id
  returning * into v_row;

  if v_row.id is null then
    raise exception 'Profile % not found', p_profile_id using errcode = 'P0002';
  end if;

  return v_row;
end;
$$;

revoke all on function public.admin_set_role(uuid, public.app_role) from public;
grant execute on function public.admin_set_role(uuid, public.app_role) to authenticated;

-- ---------------------------------------------------------------------------
-- Custom access token hook
--
-- Mirrors role + activation into the JWT so Next.js Proxy can do optimistic
-- redirects without a per-request database query. Authorization itself always
-- re-checks the table (see current_app_role) — these claims are a routing hint.
-- ---------------------------------------------------------------------------

-- security definer is required here, not optional: GoTrue calls this as
-- supabase_auth_admin, which is subject to RLS like any other role (it is not
-- a superuser and has no RLS bypass). Without security definer, the SELECT
-- below is silently filtered to zero rows by profiles_select_self_or_admin —
-- auth.uid() has no meaning on GoTrue's raw connection — and every session
-- would quietly get the 'customer' default regardless of its real role.
create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_claims jsonb;
  v_role public.app_role;
  v_active boolean;
begin
  select p.role, p.is_active
    into v_role, v_active
  from public.profiles p
  where p.id = (event ->> 'user_id')::uuid;

  v_claims = coalesce(event -> 'claims', '{}'::jsonb);

  v_claims = jsonb_set(
    v_claims,
    '{app_role}',
    to_jsonb(coalesce(v_role::text, 'customer'))
  );
  v_claims = jsonb_set(
    v_claims,
    '{account_active}',
    to_jsonb(coalesce(v_active, true))
  );

  return jsonb_set(event, '{claims}', v_claims);
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook(jsonb) from authenticated, anon, public;
grant select on public.profiles to supabase_auth_admin;
