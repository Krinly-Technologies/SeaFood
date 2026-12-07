-- Annai Fish World · Foundation
-- Extensions, domain enums, and helpers shared by every later migration.

create extension if not exists postgis with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Domain enums
-- ---------------------------------------------------------------------------

create type public.app_role as enum ('admin', 'customer', 'delivery');

create type public.order_source as enum ('online', 'manual');

create type public.order_status as enum (
  'pending_payment',
  'confirmed',
  'preparing',
  'ready_for_dispatch',
  'dispatched',
  'delivered',
  'cancelled'
);

create type public.payment_status as enum (
  'unpaid',
  'paid',
  'failed',
  'refunded',
  'partially_refunded'
);

create type public.payment_state as enum (
  'created',
  'authorized',
  'captured',
  'failed'
);

create type public.refund_status as enum ('pending', 'processed', 'failed');

create type public.reservation_status as enum (
  'active',
  'confirmed',
  'released',
  'expired'
);

-- Every row in stock_movements is one of these. Signed qty_g carries the direction.
create type public.stock_movement_type as enum (
  'receipt',
  'reservation',
  'reservation_release',
  'sale_online',
  'sale_offline',
  'wastage',
  'adjustment'
);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

comment on function public.set_updated_at() is
  'BEFORE UPDATE trigger that stamps updated_at.';

-- Business timezone. Slot cut-offs and "today's catch" are reckoned in IST while
-- every stored timestamp stays UTC.
create or replace function public.business_now()
returns timestamptz
language sql
stable
set search_path = pg_catalog, public
as $$
  select now();
$$;

create or replace function public.business_today()
returns date
language sql
stable
set search_path = pg_catalog, public
as $$
  select (now() at time zone 'Asia/Kolkata')::date;
$$;

comment on function public.business_today() is
  'Current calendar date in Asia/Kolkata — the store''s business date.';

-- Combines a business-local date + time into a UTC instant.
create or replace function public.business_instant(p_date date, p_time time)
returns timestamptz
language sql
immutable
set search_path = pg_catalog, public
as $$
  select ((p_date + p_time) at time zone 'Asia/Kolkata');
$$;
