-- ============================================================================
-- MediPack — Supabase PostgreSQL schema
-- ============================================================================
-- Run this file once in the Supabase SQL Editor (or with `supabase db push`).
--
-- This schema is for a Supabase deployment. It uses:
--   * Supabase Auth  — public.users is a profile table linked to auth.users
--   * PostgreSQL     — UUID keys, timestamptz audit fields, foreign keys,
--                      check constraints and indexes
--   * RLS            — row level security for every application table
--   * Storage        — private buckets `prescriptions` and `pharmacy-licences`
--   * Realtime       — orders, daily_packets, deliveries, notifications
--
-- NOTE: The live MediPack demo at https://medipack-w5p16x.freebuff.site runs
-- on Cloudflare Workers with D1 + R2 and cookie sessions (see README.md).
-- The application data layer in src/lib targets D1. This file is the complete
-- Supabase equivalent for a Supabase-backed deployment; switching the app to
-- Supabase requires replacing the D1 data layer with Supabase client calls.
--
-- Medical safety rules enforced by the application layer:
--   * A prescription must be verified by an approved pharmacy before packets
--     can be generated or medicine dispensed.
--   * Batch expiry must be on or after the plan end date.
--   * Medicine schedules must cover every day of the plan.
--   * No extra-dose advice is generated; missed-dose messages are neutral.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Core identity and patient tables
-- ----------------------------------------------------------------------------

create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  role text not null default 'customer' check (role in ('customer', 'caregiver', 'pharmacy', 'admin')),
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
comment on table public.users is 'Application profile for each Supabase Auth user. password hashes are managed by Supabase Auth in auth.users.';

create table if not exists public.patient_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.users(id) on delete cascade,
  age integer check (age is null or (age >= 1 and age <= 120)),
  contact_number text,
  address_line text,
  city text,
  state text,
  pincode text check (pincode is null or pincode ~ '^[0-9]{6}$'),
  emergency_contact_name text,
  emergency_contact_phone text,
  caregiver_code text not null unique,
  accessibility_prefs jsonb not null default '{"largeText": false, "highContrast": false}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.caregiver_connections (
  id uuid primary key default gen_random_uuid(),
  caregiver_user_id uuid not null references public.users(id) on delete cascade,
  patient_user_id uuid not null references public.users(id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'revoked')),
  created_at timestamptz not null default now(),
  unique (caregiver_user_id, patient_user_id),
  check (caregiver_user_id <> patient_user_id)
);

-- ----------------------------------------------------------------------------
-- 2. Pharmacy, prescriptions and medicines
-- ----------------------------------------------------------------------------

create table if not exists public.pharmacies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.users(id) on delete cascade,
  name text not null,
  licence_number text not null unique,
  licence_document_key text,
  licence_file_name text,
  address text,
  city text,
  state text,
  pincode text check (pincode is null or pincode ~ '^[0-9]{6}$'),
  contact_phone text,
  contact_email text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  rejection_reason text,
  created_at timestamptz not null default now()
);

create table if not exists public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  patient_user_id uuid not null references public.users(id) on delete cascade,
  file_key text not null,
  file_name text not null,
  file_type text not null,
  notes text,
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  verified_by uuid references public.users(id) on delete set null,
  verified_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now()
);

create table if not exists public.medicines (
  id uuid primary key default gen_random_uuid(),
  patient_user_id uuid not null references public.users(id) on delete cascade,
  name text not null,
  strength text not null,
  dose_quantity integer not null check (dose_quantity > 0 and dose_quantity <= 20),
  morning integer not null default 0 check (morning in (0, 1)),
  afternoon integer not null default 0 check (afternoon in (0, 1)),
  night integer not null default 0 check (night in (0, 1)),
  exact_time time not null,
  food_relation text not null check (food_relation in ('before', 'after')),
  start_date date not null,
  end_date date not null,
  doctor_name text not null,
  special_instructions text,
  prescription_id uuid references public.prescriptions(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create table if not exists public.medicine_schedules (
  id uuid primary key default gen_random_uuid(),
  medicine_id uuid not null references public.medicines(id) on delete cascade,
  patient_user_id uuid not null references public.users(id) on delete cascade,
  slot text not null check (slot in ('morning', 'afternoon', 'night')),
  exact_time time not null,
  dose_quantity integer not null check (dose_quantity > 0 and dose_quantity <= 20),
  food_relation text not null check (food_relation in ('before', 'after')),
  start_date date not null,
  end_date date not null,
  is_active boolean not null default true,
  unique (medicine_id, slot),
  check (end_date >= start_date)
);

-- ----------------------------------------------------------------------------
-- 3. Plans, orders, packets, batches and deliveries
-- ----------------------------------------------------------------------------

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  patient_user_id uuid not null references public.users(id) on delete cascade,
  plan_days integer not null check (plan_days in (30, 60, 90)),
  status text not null default 'pending' check (status in ('pending', 'active', 'expired', 'cancelled')),
  start_date date not null,
  end_date date not null,
  packaging_fee numeric(10, 2) not null default 0 check (packaging_fee >= 0),
  delivery_fee numeric(10, 2) not null default 0 check (delivery_fee >= 0),
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  patient_user_id uuid not null references public.users(id) on delete cascade,
  pharmacy_id uuid references public.pharmacies(id) on delete set null,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  prescription_id uuid references public.prescriptions(id) on delete set null,
  status text not null default 'order_received' check (status in (
    'order_received', 'prescription_verification_pending', 'prescription_verified',
    'packaging_in_progress', 'ready_for_dispatch', 'out_for_delivery', 'delivered'
  )),
  delivery_address text not null,
  delivery_city text,
  delivery_state text,
  delivery_pincode text check (delivery_pincode is null or delivery_pincode ~ '^[0-9]{6}$'),
  medicine_charges numeric(10, 2) not null default 0 check (medicine_charges >= 0),
  packaging_charges numeric(10, 2) not null default 0 check (packaging_charges >= 0),
  delivery_charges numeric(10, 2) not null default 0 check (delivery_charges >= 0),
  total_amount numeric(10, 2) not null default 0 check (total_amount >= 0),
  payment_status text not null default 'pending' check (payment_status in ('pending', 'paid', 'failed', 'refunded')),
  invoice_number text,
  packaging_status text,
  delivery_partner_name text,
  delivery_partner_phone text,
  tracking_number text,
  estimated_delivery_date date,
  delivered_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.daily_packets (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  patient_user_id uuid not null references public.users(id) on delete cascade,
  packet_date date not null,
  day_number integer not null check (day_number >= 1),
  slot text not null check (slot in ('morning', 'afternoon', 'night')),
  packet_number text not null,
  scheduled_time time not null,
  qr_token text not null unique,
  status text not null default 'pending' check (status in ('pending', 'taken', 'missed')),
  taken_at timestamptz,
  expiry_date date not null,
  verified_snapshot boolean not null default true,
  created_at timestamptz not null default now(),
  unique (order_id, packet_date, slot),
  unique (order_id, packet_number)
);

create table if not exists public.packet_items (
  id uuid primary key default gen_random_uuid(),
  packet_id uuid not null references public.daily_packets(id) on delete cascade,
  medicine_id uuid references public.medicines(id) on delete set null,
  medicine_name text not null,
  strength text,
  quantity integer not null check (quantity > 0),
  food_relation text not null check (food_relation in ('before', 'after')),
  special_instructions text
);

create table if not exists public.medicine_batches (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  medicine_id uuid not null references public.medicines(id) on delete restrict,
  medicine_name text not null,
  batch_number text not null,
  expiry_date date not null,
  quantity_available integer not null default 0 check (quantity_available >= 0),
  verified_by uuid references public.users(id) on delete set null,
  verified_at timestamptz,
  unique (order_id, batch_number)
);

create table if not exists public.deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  delivery_partner_name text,
  delivery_partner_phone text,
  tracking_number text,
  status text not null default 'pending',
  estimated_delivery_date date,
  delivered_at timestamptz,
  proof_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 4. Notifications, payments, audit, support and settings
-- ----------------------------------------------------------------------------

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  title text not null,
  message text not null,
  type text not null default 'general',
  is_read boolean not null default false,
  link text,
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  amount numeric(10, 2) not null check (amount >= 0),
  method text not null default 'demo',
  gateway_order_id text,
  gateway_payment_id text,
  status text not null default 'created' check (status in ('created', 'paid', 'failed', 'refunded')),
  invoice_number text,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references public.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  details text,
  created_at timestamptz not null default now()
);

create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete set null,
  order_id uuid references public.orders(id) on delete set null,
  subject text not null,
  message text not null,
  status text not null default 'open' check (status in ('open', 'in_review', 'resolved')),
  admin_response text,
  guest_name text,
  guest_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.platform_settings (
  key text primary key,
  value text not null
);

-- ----------------------------------------------------------------------------
-- 5. Custom-auth parity tables (service-role only; Supabase Auth replaces these)
-- ----------------------------------------------------------------------------

create table if not exists public.password_resets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.app_meta (
  key text primary key,
  value text not null
);

-- ----------------------------------------------------------------------------
-- 6. Indexes
-- ----------------------------------------------------------------------------

create index if not exists idx_profiles_user on public.patient_profiles(user_id);
create index if not exists idx_caregiver_links_caregiver on public.caregiver_connections(caregiver_user_id);
create index if not exists idx_caregiver_links_patient on public.caregiver_connections(patient_user_id);
create index if not exists idx_pharmacies_status on public.pharmacies(status);
create index if not exists idx_medicines_patient on public.medicines(patient_user_id, is_active);
create index if not exists idx_schedules_patient on public.medicine_schedules(patient_user_id, is_active);
create index if not exists idx_schedules_medicine on public.medicine_schedules(medicine_id);
create index if not exists idx_prescriptions_patient on public.prescriptions(patient_user_id);
create index if not exists idx_prescriptions_file_key on public.prescriptions(file_key);
create index if not exists idx_subscriptions_patient on public.subscriptions(patient_user_id);
create index if not exists idx_subscriptions_status on public.subscriptions(status, end_date);
create index if not exists idx_orders_patient on public.orders(patient_user_id, created_at);
create index if not exists idx_orders_pharmacy on public.orders(pharmacy_id, status);
create index if not exists idx_orders_status on public.orders(status);
create index if not exists idx_packets_order on public.daily_packets(order_id, packet_date);
create index if not exists idx_packets_patient_date on public.daily_packets(patient_user_id, packet_date);
create index if not exists idx_packets_token on public.daily_packets(qr_token);
create index if not exists idx_packets_status on public.daily_packets(status, packet_date);
create index if not exists idx_packet_items_packet on public.packet_items(packet_id);
create index if not exists idx_batches_order on public.medicine_batches(order_id);
create index if not exists idx_deliveries_order on public.deliveries(order_id);
create index if not exists idx_notifications_user on public.notifications(user_id, is_read, created_at);
create index if not exists idx_payments_order on public.payments(order_id);
create index if not exists idx_audit_created on public.audit_logs(created_at);
create index if not exists idx_complaints_user on public.complaints(user_id);
create index if not exists idx_sessions_token on public.sessions(token_hash);
create index if not exists idx_password_resets_token on public.password_resets(token_hash);

-- ----------------------------------------------------------------------------
-- 7. updated_at triggers
-- ----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.patient_profiles;
create trigger trg_profiles_updated_at before update on public.patient_profiles for each row execute function public.set_updated_at();

drop trigger if exists trg_orders_updated_at on public.orders;
create trigger trg_orders_updated_at before update on public.orders for each row execute function public.set_updated_at();

drop trigger if exists trg_deliveries_updated_at on public.deliveries;
create trigger trg_deliveries_updated_at before update on public.deliveries for each row execute function public.set_updated_at();

drop trigger if exists trg_complaints_updated_at on public.complaints;
create trigger trg_complaints_updated_at before update on public.complaints for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 8. Supabase Auth bridge: create an application profile on signup
-- ----------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_role text;
  safe_role text;
  display_name text;
  phone_number text;
begin
  requested_role := coalesce(new.raw_user_meta_data ->> 'role', 'customer');
  -- Admin accounts are never self-assigned from signup metadata.
  if requested_role in ('customer', 'caregiver', 'pharmacy') then
    safe_role := requested_role;
  else
    safe_role := 'customer';
  end if;

  display_name := coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, 'user'), '@', 1));
  phone_number := nullif(trim(new.raw_user_meta_data ->> 'phone'), '');

  insert into public.users (id, email, full_name, role, phone)
  values (new.id, lower(new.email), display_name, safe_role, phone_number)
  on conflict (id) do nothing;

  if safe_role = 'customer' then
    insert into public.patient_profiles (user_id, contact_number, caregiver_code)
    values (new.id, phone_number, 'CARE-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)))
    on conflict (user_id) do nothing;
  end if;

  -- Pharmacy rows must be created by a trusted server/onboarding flow after
  -- licence validation; do not create an auto-approved pharmacy here.
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 9. Row Level Security helper functions
-- ----------------------------------------------------------------------------
-- These are SECURITY DEFINER so RLS policies can inspect relationships without
-- recursively evaluating the RLS policies of other tables. They return booleans
-- or the caller's own role only.

create or replace function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.users where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_app_role() = 'admin', false);
$$;

create or replace function public.is_pharmacy_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_app_role() = 'pharmacy', false);
$$;

create or replace function public.pharmacy_id_for_current_user()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.pharmacies where user_id = auth.uid() limit 1;
$$;

create or replace function public.is_caregiver_for(p_patient uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.caregiver_connections
    where caregiver_user_id = auth.uid()
      and patient_user_id = p_patient
      and status = 'active'
  );
$$;

create or replace function public.is_pharmacy_for_patient(p_patient uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.orders o
    join public.pharmacies ph on ph.id = o.pharmacy_id
    where o.patient_user_id = p_patient
      and ph.user_id = auth.uid()
      and ph.status = 'approved'
  );
$$;

create or replace function public.is_pharmacy_for_order(p_order uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.orders o
    join public.pharmacies ph on ph.id = o.pharmacy_id
    where o.id = p_order
      and ph.user_id = auth.uid()
      and ph.status = 'approved'
  );
$$;

create or replace function public.can_view_patient(p_patient uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and (
      p_patient = auth.uid()
      or public.is_admin()
      or public.is_caregiver_for(p_patient)
      or public.is_pharmacy_for_patient(p_patient)
    );
$$;

create or replace function public.can_view_order(p_order uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and exists (
      select 1 from public.orders o
      where o.id = p_order
        and (
          o.patient_user_id = auth.uid()
          or public.is_admin()
          or public.is_pharmacy_for_order(o.id)
          or public.is_caregiver_for(o.patient_user_id)
        )
    );
$$;

create or replace function public.is_pharmacy_for_subscription(p_subscription uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.orders o
    where o.subscription_id = p_subscription
      and public.is_pharmacy_for_order(o.id)
  );
$$;

create or replace function public.can_access_prescription_file(p_key text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.prescriptions rx
    where rx.file_key = p_key
      and (
        rx.patient_user_id = auth.uid()
        or public.is_admin()
        or public.is_caregiver_for(rx.patient_user_id)
        or exists (
          select 1 from public.orders o
          where o.prescription_id = rx.id
            and public.is_pharmacy_for_order(o.id)
        )
      )
  );
$$;

create or replace function public.can_access_licence_file(p_key text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin()
    or exists (
      select 1 from public.pharmacies ph
      where ph.licence_document_key = p_key
        and ph.user_id = auth.uid()
    );
$$;

-- ----------------------------------------------------------------------------
-- 10. Enable Row Level Security
-- ----------------------------------------------------------------------------

alter table public.users enable row level security;
alter table public.patient_profiles enable row level security;
alter table public.caregiver_connections enable row level security;
alter table public.pharmacies enable row level security;
alter table public.prescriptions enable row level security;
alter table public.medicines enable row level security;
alter table public.medicine_schedules enable row level security;
alter table public.subscriptions enable row level security;
alter table public.orders enable row level security;
alter table public.daily_packets enable row level security;
alter table public.packet_items enable row level security;
alter table public.medicine_batches enable row level security;
alter table public.deliveries enable row level security;
alter table public.notifications enable row level security;
alter table public.payments enable row level security;
alter table public.audit_logs enable row level security;
alter table public.complaints enable row level security;
alter table public.platform_settings enable row level security;
alter table public.password_resets enable row level security;
alter table public.sessions enable row level security;
alter table public.app_meta enable row level security;

-- ----------------------------------------------------------------------------
-- 11. RLS policies — users and patient data
-- ----------------------------------------------------------------------------

drop policy if exists users_select on public.users;
create policy users_select on public.users
  for select to authenticated
  using (
    id = auth.uid()
    or public.is_admin()
    or public.is_caregiver_for(id)
    or public.is_pharmacy_for_patient(id)
  );

-- Authenticated users may edit only their own name and phone. Role, email,
-- is_active and admin actions are handled with the service role.
drop policy if exists users_update_self on public.users;
create policy users_update_self on public.users
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists profiles_select on public.patient_profiles;
create policy profiles_select on public.patient_profiles
  for select to authenticated
  using (public.can_view_patient(user_id));

drop policy if exists profiles_insert_self on public.patient_profiles;
create policy profiles_insert_self on public.patient_profiles
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists profiles_update_self_or_admin on public.patient_profiles;
create policy profiles_update_self_or_admin on public.patient_profiles
  for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

drop policy if exists caregiver_links_select on public.caregiver_connections;
create policy caregiver_links_select on public.caregiver_connections
  for select to authenticated
  using (caregiver_user_id = auth.uid() or patient_user_id = auth.uid() or public.is_admin());

drop policy if exists caregiver_links_insert on public.caregiver_connections;
create policy caregiver_links_insert on public.caregiver_connections
  for insert to authenticated
  with check (caregiver_user_id = auth.uid() and patient_user_id <> auth.uid() and public.current_app_role() = 'caregiver');

drop policy if exists caregiver_links_update on public.caregiver_connections;
create policy caregiver_links_update on public.caregiver_connections
  for update to authenticated
  using (caregiver_user_id = auth.uid() or patient_user_id = auth.uid() or public.is_admin())
  with check (caregiver_user_id = auth.uid() or patient_user_id = auth.uid() or public.is_admin());

drop policy if exists caregiver_links_delete on public.caregiver_connections;
create policy caregiver_links_delete on public.caregiver_connections
  for delete to authenticated
  using (caregiver_user_id = auth.uid() or patient_user_id = auth.uid() or public.is_admin());

-- ----------------------------------------------------------------------------
-- 12. RLS policies — pharmacy, prescriptions and medicines
-- ----------------------------------------------------------------------------

drop policy if exists pharmacies_select on public.pharmacies;
create policy pharmacies_select on public.pharmacies
  for select to anon, authenticated
  using (status = 'approved' or (auth.uid() is not null and (user_id = auth.uid() or public.is_admin())));

drop policy if exists pharmacies_insert_self on public.pharmacies;
create policy pharmacies_insert_self on public.pharmacies
  for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending');

drop policy if exists pharmacies_update_self_or_admin on public.pharmacies;
create policy pharmacies_update_self_or_admin on public.pharmacies
  for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

drop policy if exists prescriptions_select on public.prescriptions;
create policy prescriptions_select on public.prescriptions
  for select to authenticated
  using (public.can_view_patient(patient_user_id));

drop policy if exists prescriptions_insert_own on public.prescriptions;
create policy prescriptions_insert_own on public.prescriptions
  for insert to authenticated
  with check (patient_user_id = auth.uid() and status = 'pending' and verified_by is null and verified_at is null);

drop policy if exists prescriptions_update on public.prescriptions;
create policy prescriptions_update on public.prescriptions
  for update to authenticated
  using (public.is_pharmacy_for_patient(patient_user_id) or public.is_admin())
  with check (public.is_pharmacy_for_patient(patient_user_id) or public.is_admin());

drop policy if exists medicines_select on public.medicines;
create policy medicines_select on public.medicines
  for select to authenticated
  using (public.can_view_patient(patient_user_id));

drop policy if exists medicines_insert_own on public.medicines;
create policy medicines_insert_own on public.medicines
  for insert to authenticated
  with check (patient_user_id = auth.uid());

drop policy if exists medicines_update_own_or_admin on public.medicines;
create policy medicines_update_own_or_admin on public.medicines
  for update to authenticated
  using (patient_user_id = auth.uid() or public.is_admin())
  with check (patient_user_id = auth.uid() or public.is_admin());

drop policy if exists medicines_delete_own_or_admin on public.medicines;
create policy medicines_delete_own_or_admin on public.medicines
  for delete to authenticated
  using (patient_user_id = auth.uid() or public.is_admin());

drop policy if exists schedules_select on public.medicine_schedules;
create policy schedules_select on public.medicine_schedules
  for select to authenticated
  using (public.can_view_patient(patient_user_id));

drop policy if exists schedules_insert_own on public.medicine_schedules;
create policy schedules_insert_own on public.medicine_schedules
  for insert to authenticated
  with check (patient_user_id = auth.uid());

drop policy if exists schedules_update_own_or_admin on public.medicine_schedules;
create policy schedules_update_own_or_admin on public.medicine_schedules
  for update to authenticated
  using (patient_user_id = auth.uid() or public.is_admin())
  with check (patient_user_id = auth.uid() or public.is_admin());

drop policy if exists schedules_delete_own_or_admin on public.medicine_schedules;
create policy schedules_delete_own_or_admin on public.medicine_schedules
  for delete to authenticated
  using (patient_user_id = auth.uid() or public.is_admin());

-- ----------------------------------------------------------------------------
-- 13. RLS policies — subscriptions, orders, packets, batches, deliveries
-- ----------------------------------------------------------------------------

drop policy if exists subscriptions_select on public.subscriptions;
create policy subscriptions_select on public.subscriptions
  for select to authenticated
  using (public.can_view_patient(patient_user_id));

drop policy if exists subscriptions_insert_own on public.subscriptions;
create policy subscriptions_insert_own on public.subscriptions
  for insert to authenticated
  with check (patient_user_id = auth.uid() and status = 'pending');

drop policy if exists subscriptions_update on public.subscriptions;
create policy subscriptions_update on public.subscriptions
  for update to authenticated
  using (public.is_admin() or public.is_pharmacy_for_subscription(id))
  with check (public.is_admin() or public.is_pharmacy_for_subscription(id));

drop policy if exists orders_select on public.orders;
create policy orders_select on public.orders
  for select to authenticated
  using (public.can_view_order(id));

drop policy if exists orders_insert_own on public.orders;
create policy orders_insert_own on public.orders
  for insert to authenticated
  with check (patient_user_id = auth.uid() and payment_status = 'pending' and status = 'order_received');

drop policy if exists orders_update on public.orders;
create policy orders_update on public.orders
  for update to authenticated
  using (public.is_pharmacy_for_order(id) or public.is_admin())
  with check (public.is_pharmacy_for_order(id) or public.is_admin());

drop policy if exists orders_delete_admin on public.orders;
create policy orders_delete_admin on public.orders
  for delete to authenticated
  using (public.is_admin());

drop policy if exists packets_select on public.daily_packets;
create policy packets_select on public.daily_packets
  for select to authenticated
  using (public.can_view_order(order_id));

drop policy if exists packets_insert_pharmacy on public.daily_packets;
create policy packets_insert_pharmacy on public.daily_packets
  for insert to authenticated
  with check (public.is_pharmacy_for_order(order_id) or public.is_admin());

drop policy if exists packets_update on public.daily_packets;
create policy packets_update on public.daily_packets
  for update to authenticated
  using (patient_user_id = auth.uid() or public.is_pharmacy_for_order(order_id) or public.is_admin())
  with check (patient_user_id = auth.uid() or public.is_pharmacy_for_order(order_id) or public.is_admin());

drop policy if exists packets_delete_admin on public.daily_packets;
create policy packets_delete_admin on public.daily_packets
  for delete to authenticated
  using (public.is_admin());

drop policy if exists packet_items_select on public.packet_items;
create policy packet_items_select on public.packet_items
  for select to authenticated
  using (
    exists (
      select 1 from public.daily_packets dp
      where dp.id = packet_id and public.can_view_order(dp.order_id)
    )
  );

drop policy if exists packet_items_write_pharmacy on public.packet_items;
create policy packet_items_write_pharmacy on public.packet_items
  for all to authenticated
  using (
    exists (
      select 1 from public.daily_packets dp
      where dp.id = packet_id and (public.is_pharmacy_for_order(dp.order_id) or public.is_admin())
    )
  )
  with check (
    exists (
      select 1 from public.daily_packets dp
      where dp.id = packet_id and (public.is_pharmacy_for_order(dp.order_id) or public.is_admin())
    )
  );

drop policy if exists batches_select on public.medicine_batches;
create policy batches_select on public.medicine_batches
  for select to authenticated
  using (public.can_view_order(order_id));

drop policy if exists batches_insert_pharmacy on public.medicine_batches;
create policy batches_insert_pharmacy on public.medicine_batches
  for insert to authenticated
  with check (public.is_pharmacy_for_order(order_id) or public.is_admin());

drop policy if exists batches_update_pharmacy on public.medicine_batches;
create policy batches_update_pharmacy on public.medicine_batches
  for update to authenticated
  using (public.is_pharmacy_for_order(order_id) or public.is_admin())
  with check (public.is_pharmacy_for_order(order_id) or public.is_admin());

drop policy if exists deliveries_select on public.deliveries;
create policy deliveries_select on public.deliveries
  for select to authenticated
  using (public.can_view_order(order_id));

drop policy if exists deliveries_insert_pharmacy on public.deliveries;
create policy deliveries_insert_pharmacy on public.deliveries
  for insert to authenticated
  with check (public.is_pharmacy_for_order(order_id) or public.is_admin());

drop policy if exists deliveries_update_pharmacy on public.deliveries;
create policy deliveries_update_pharmacy on public.deliveries
  for update to authenticated
  using (public.is_pharmacy_for_order(order_id) or public.is_admin())
  with check (public.is_pharmacy_for_order(order_id) or public.is_admin());

-- ----------------------------------------------------------------------------
-- 14. RLS policies — notifications, payments, audit, complaints, settings
-- ----------------------------------------------------------------------------

drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own on public.notifications
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists notifications_insert_own on public.notifications;
create policy notifications_insert_own on public.notifications
  for insert to authenticated
  with check (user_id = auth.uid() or public.is_admin());

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own on public.notifications
  for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

drop policy if exists payments_select on public.payments;
create policy payments_select on public.payments
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin() or public.is_pharmacy_for_order(order_id));

drop policy if exists payments_insert_own on public.payments;
create policy payments_insert_own on public.payments
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists audit_logs_select_admin on public.audit_logs;
create policy audit_logs_select_admin on public.audit_logs
  for select to authenticated
  using (public.is_admin());

drop policy if exists audit_logs_insert on public.audit_logs;
create policy audit_logs_insert on public.audit_logs
  for insert to authenticated
  with check (actor_user_id = auth.uid() or actor_user_id is null or public.is_admin());

drop policy if exists complaints_select on public.complaints;
create policy complaints_select on public.complaints
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists complaints_insert on public.complaints;
create policy complaints_insert on public.complaints
  for insert to authenticated
  with check (user_id = auth.uid() or user_id is null);

drop policy if exists complaints_update_admin on public.complaints;
create policy complaints_update_admin on public.complaints
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists settings_select_public on public.platform_settings;
create policy settings_select_public on public.platform_settings
  for select to anon, authenticated
  using (true);

drop policy if exists settings_write_admin on public.platform_settings;
create policy settings_write_admin on public.platform_settings
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- password_resets, sessions and app_meta intentionally have RLS enabled with
-- no policies: only the service role can read or write them.

-- ----------------------------------------------------------------------------
-- 15. Privileges
-- ----------------------------------------------------------------------------
-- Supabase grants table privileges by default; these statements make the
-- intended surface explicit and prevent self-service role/status escalation.

grant usage on schema public to anon, authenticated;

grant select on public.platform_settings, public.pharmacies to anon;
grant select on all tables in schema public to authenticated;
grant insert, update, delete on all tables in schema public to authenticated;

revoke all on public.password_resets, public.sessions, public.app_meta from anon, authenticated;

-- Users may change only their own display name and phone through the API.
revoke update on public.users from authenticated;
grant update (full_name, phone) on public.users to authenticated;

-- Pharmacy owners may edit profile fields, but cannot approve themselves.
revoke update on public.pharmacies from authenticated;
grant update (name, licence_number, licence_document_key, licence_file_name, address, city, state, pincode, contact_phone, contact_email)
  on public.pharmacies to authenticated;

-- Patients can confirm a dose, but cannot rewrite packet timing or contents.
revoke update on public.daily_packets from authenticated;
grant update (status, taken_at) on public.daily_packets to authenticated;

-- Payments, audit records and complaints are written by trusted server code.
revoke update, delete on public.payments from authenticated;
revoke update, delete on public.audit_logs from authenticated;
revoke delete on public.complaints from authenticated;

-- ----------------------------------------------------------------------------
-- 16. Supabase Storage buckets and policies
-- ----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('prescriptions', 'prescriptions', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('pharmacy-licences', 'pharmacy-licences', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "MediPack prescription files read" on storage.objects;
create policy "MediPack prescription files read" on storage.objects
  for select to authenticated
  using (bucket_id = 'prescriptions' and public.can_access_prescription_file(name));

drop policy if exists "MediPack prescription files upload" on storage.objects;
create policy "MediPack prescription files upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'prescriptions'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.current_app_role() = 'customer'
  );

drop policy if exists "MediPack licence files read" on storage.objects;
create policy "MediPack licence files read" on storage.objects
  for select to authenticated
  using (bucket_id = 'pharmacy-licences' and public.can_access_licence_file(name));

drop policy if exists "MediPack licence files upload" on storage.objects;
create policy "MediPack licence files upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'pharmacy-licences'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.current_app_role() = 'pharmacy'
  );

-- Object keys used by the app:
--   prescriptions/{auth.uid()}/{uuid}.{jpg|png|webp|pdf}
--   pharmacy-licences/{auth.uid()}/{uuid}.{jpg|png|webp|pdf}

-- ----------------------------------------------------------------------------
-- 17. Realtime publication
-- ----------------------------------------------------------------------------
-- Supabase Realtime respects the RLS policies above, so each user receives
-- only the order, packet, delivery and notification rows they can view.

do $$
declare
  tbl text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach tbl in array array['orders', 'daily_packets', 'deliveries', 'notifications', 'prescriptions'] loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = tbl
      ) then
        execute format('alter publication supabase_realtime add table public.%I', tbl);
      end if;
    end loop;
  end if;
end;
$$;

alter table public.orders replica identity full;
alter table public.daily_packets replica identity full;
alter table public.deliveries replica identity full;
alter table public.notifications replica identity full;

-- ----------------------------------------------------------------------------
-- 18. Default platform settings (optional seed; matched by the application)
-- ----------------------------------------------------------------------------

insert into public.platform_settings (key, value) values
  ('platform_name', 'MediPack'),
  ('support_phone', '+91 1800 123 4567'),
  ('support_email', 'support@medipack.in'),
  ('support_hours', 'Mon–Sat, 8:00 AM – 8:00 PM IST'),
  ('packaging_fee_per_30_days', '49'),
  ('delivery_fee', '40'),
  ('free_delivery_from_days', '60'),
  ('tablet_rate', '3'),
  ('refill_reminder_days', '7')
on conflict (key) do nothing;

-- ============================================================================
-- End of MediPack Supabase schema
-- ============================================================================
