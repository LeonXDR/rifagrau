-- RifasGrau: esquema inicial. Ejecutar en Supabase SQL Editor.
create extension if not exists pgcrypto;

create type public.app_role as enum ('user','admin');
create type public.raffle_status as enum ('draft','active','paused','sold_out','finished','cancelled');
create type public.payment_status as enum ('pending','approved','rejected','more_info');
create type public.ticket_status as enum ('reserved','pending_payment','confirmed','released');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null default '',
  last_name text not null default '',
  country_code text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role public.app_role not null default 'user'
);

create table public.raffles (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  prize text not null default '',
  image_url text,
  price numeric(18,2) not null check (price >= 0),
  currency char(3) not null default 'USD',
  capacity bigint check (capacity is null or capacity > 0),
  target bigint check (target is null or target > 0),
  number_start bigint not null default 1 check (number_start >= 0),
  number_end bigint,
  number_digits smallint not null default 5 check (number_digits between 1 and 18),
  number_prefix text not null default '',
  max_per_user integer,
  reservation_minutes integer not null default 15 check (reservation_minutes between 1 and 1440),
  draw_at timestamptz,
  status public.raffle_status not null default 'draft',
  sold bigint not null default 0 check (sold >= 0),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (number_end is null or number_end >= number_start)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  raffle_id uuid not null references public.raffles(id),
  currency char(3) not null,
  subtotal numeric(18,2) not null check (subtotal >= 0),
  status public.payment_status not null default 'pending',
  payment_method_id uuid,
  payment_reference text,
  proof_path text,
  admin_note text,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.raffle_numbers (
  id uuid primary key default gen_random_uuid(),
  raffle_id uuid not null references public.raffles(id) on delete cascade,
  number_value bigint not null,
  status public.ticket_status not null default 'reserved',
  order_id uuid references public.orders(id),
  user_id uuid references auth.users(id),
  reserved_until timestamptz,
  created_at timestamptz not null default now(),
  unique (raffle_id, number_value)
);
create index raffle_numbers_available_idx on public.raffle_numbers(raffle_id, number_value) where status = 'released';
create index raffle_numbers_user_idx on public.raffle_numbers(user_id, created_at desc);
create index orders_user_idx on public.orders(user_id, created_at desc);
create index orders_review_idx on public.orders(status, created_at);

create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  country_code char(2) not null,
  country_name text not null,
  name text not null,
  currency char(3) not null,
  instructions text not null default '',
  account_holder text,
  account_details jsonb not null default '{}'::jsonb,
  is_active boolean not null default false,
  payment_type text not null default 'manual_transfer',
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id),
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists(select 1 from public.user_roles where user_id = auth.uid() and role = 'admin'); $$;

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.raffles enable row level security;
alter table public.orders enable row level security;
alter table public.raffle_numbers enable row level security;
alter table public.payment_methods enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

create policy "profiles read own or admin" on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "profiles update own" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy "roles readable by owner" on public.user_roles for select using (user_id = auth.uid() or public.is_admin());
create policy "active raffles public" on public.raffles for select using (status = 'active' or public.is_admin());
create policy "admins manage raffles" on public.raffles for all using (public.is_admin()) with check (public.is_admin());
create policy "orders own or admin" on public.orders for select using (user_id = auth.uid() or public.is_admin());
create policy "users create own pending orders" on public.orders for insert with check (user_id = auth.uid() and status = 'pending');
create policy "admins update orders" on public.orders for update using (public.is_admin()) with check (public.is_admin());
create policy "numbers visible to owner or admin" on public.raffle_numbers for select using (user_id = auth.uid() or public.is_admin());
create policy "active payment methods visible" on public.payment_methods for select using (is_active = true or public.is_admin());
create policy "admins manage payment methods" on public.payment_methods for all using (public.is_admin()) with check (public.is_admin());
create policy "notifications own" on public.notifications for select using (user_id = auth.uid());
create policy "notifications update own" on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "audit admins read" on public.audit_logs for select using (public.is_admin());

-- Realtime: habilitar la tabla raffles desde Database > Replication si no aparece activa.
-- IMPORTANTE:
-- 1) Nunca aceptar aprobaciones desde el cliente. Crear funciones RPC SECURITY DEFINER
--    para reservar/liberar números y aprobar pagos con transacciones atómicas.
-- 2) Crear el primer administrador manualmente desde SQL tras registrar su cuenta:
--    insert into public.user_roles(user_id, role) values ('UUID_AUTH_USER', 'admin');
-- 3) No exponer service_role key en NEXT_PUBLIC_*.
-- 4) Configurar Storage bucket privado "payment-proofs" y políticas de acceso por usuario/admin.
