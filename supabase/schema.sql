-- ============================================================================
-- Boxwood Learning Center — Asset Management System
-- Supabase Postgres Schema + Row-Level Security (RLS)
-- Supports Unlimited Assets & Unlimited Users
-- ============================================================================

-- Enable UUID extension
create extension if not exists "pgcrypto";

-- ============================================================================
-- 1. PROFILES (Unlimited Users + Role-Based Access Control)
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  role text not null default 'staff' check (role in ('admin', 'staff')),
  department text not null default 'General',
  phone text default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_profiles_email on public.profiles(email);

alter table public.profiles enable row level security;

-- Authenticated active users can view all user profiles (for asset assignment)
create policy "profiles_select_authenticated"
  on public.profiles for select
  to authenticated
  using (true);

-- Users can update their own non-privileged fields; admins can update any profile
create policy "profiles_update_self_or_admin"
  on public.profiles for update
  to authenticated
  using (
    (select auth.uid()) = id
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin' and p.is_active = true
    )
  )
  with check (
    (
      (select auth.uid()) = id
      and role = (select p.role from public.profiles p where p.id = (select auth.uid()))
    )
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin' and p.is_active = true
    )
  );

-- Admins can insert profiles manually if needed
create policy "profiles_insert_admin"
  on public.profiles for insert
  to authenticated
  with check (
    (select auth.uid()) = id
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin' and p.is_active = true
    )
  );

-- Trigger to auto-create profile on signup; first user becomes active admin,
-- subsequent signups start with is_active = false until an admin approves them.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  user_count integer;
  assigned_role text;
  initial_active boolean;
begin
  select count(*) into user_count from public.profiles;
  if user_count = 0 then
    assigned_role := 'admin';
    initial_active := true;
  else
    assigned_role := 'staff';
    initial_active := false;
  end if;

  insert into public.profiles (id, email, full_name, role, is_active)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, 'User'), '@', 1)),
    assigned_role,
    initial_active
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- 2. LOOKUP TABLES: CATEGORIES, LOCATIONS, DEPARTMENTS, VENDORS
-- ============================================================================
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text not null default 'GEN',
  default_useful_life_years integer not null default 5,
  description text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.locations (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  building text default '',
  room text default '',
  notes text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  head_name text default '',
  created_at timestamptz not null default now()
);

alter table public.categories enable row level security;
alter table public.locations enable row level security;
alter table public.departments enable row level security;

create policy "categories_select_auth" on public.categories for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active = true));
create policy "categories_write_staff" on public.categories for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin', 'staff') and p.is_active))
  with check (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin', 'staff') and p.is_active));

create policy "locations_select_auth" on public.locations for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active = true));
create policy "locations_write_staff" on public.locations for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin', 'staff') and p.is_active))
  with check (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin', 'staff') and p.is_active));

create policy "departments_select_auth" on public.departments for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active = true));
create policy "departments_write_staff" on public.departments for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin', 'staff') and p.is_active))
  with check (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin', 'staff') and p.is_active));

-- ============================================================================
-- 3. ASSETS (Unlimited Assets)
-- ============================================================================
create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  asset_tag text not null unique,
  name text not null,
  category text not null default 'IT & Computers',
  location text not null default 'Main Campus',
  department text not null default 'Instruction',
  brand text default '',
  model text default '',
  serial_number text default '',
  status text not null default 'available'
    check (status in ('available', 'checked_out', 'maintenance', 'retired', 'lost')),
  assigned_to text default '',
  assigned_user_id uuid references public.profiles(id) on delete set null,
  checkout_date date,
  due_date date,
  purchase_date date,
  purchase_cost numeric(12, 2) not null default 0,
  salvage_value numeric(12, 2) not null default 0,
  useful_life_years integer not null default 5,
  depreciation_method text not null default 'straight_line'
    check (depreciation_method in ('straight_line', 'declining_balance', 'none')),
  warranty_expiry date,
  vendor text default '',
  notes text default '',
  image_url text default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_assets_tag on public.assets(asset_tag);
create index if not exists idx_assets_status on public.assets(status);
create index if not exists idx_assets_category on public.assets(category);
create index if not exists idx_assets_location on public.assets(location);
create index if not exists idx_assets_warranty on public.assets(warranty_expiry);
create index if not exists idx_assets_created_at on public.assets(created_at desc);

alter table public.assets enable row level security;

create policy "assets_select_auth"
  on public.assets for select
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.is_active = true
    )
  );

create policy "assets_insert_admin"
  on public.assets for insert
  to authenticated
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin' and p.is_active = true
    )
  );

create policy "assets_update_staff"
  on public.assets for update
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role in ('admin', 'staff') and p.is_active = true
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role in ('admin', 'staff') and p.is_active = true
    )
  );

-- Prevent non-admin staff from editing core asset fields (staff may only check-in/out & update maintenance status)
create or replace function public.enforce_staff_asset_update()
returns trigger
language plpgsql
security invoker
as $$
declare
  caller_role text;
begin
  select p.role into caller_role from public.profiles p where p.id = auth.uid();
  if caller_role = 'staff' then
    if new.asset_tag is distinct from old.asset_tag
      or new.name is distinct from old.name
      or new.category is distinct from old.category
      or new.department is distinct from old.department
      or new.brand is distinct from old.brand
      or new.model is distinct from old.model
      or new.serial_number is distinct from old.serial_number
      or new.purchase_date is distinct from old.purchase_date
      or new.purchase_cost is distinct from old.purchase_cost
      or new.salvage_value is distinct from old.salvage_value
      or new.useful_life_years is distinct from old.useful_life_years
      or new.depreciation_method is distinct from old.depreciation_method
      or new.warranty_expiry is distinct from old.warranty_expiry
      or new.vendor is distinct from old.vendor
      or new.notes is distinct from old.notes
    then
      raise exception 'Staff members can only check in/out assets and submit tech tickets, not edit asset details.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_staff_asset_update on public.assets;
create trigger trg_enforce_staff_asset_update
  before update on public.assets
  for each row execute function public.enforce_staff_asset_update();

create policy "assets_delete_admin"
  on public.assets for delete
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin' and p.is_active = true
    )
  );

-- ============================================================================
-- 4. MAINTENANCE LOGS
-- ============================================================================
create table if not exists public.maintenance_logs (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.assets(id) on delete cascade,
  asset_tag text not null default '',
  asset_name text not null default '',
  title text not null,
  maintenance_type text not null default 'repair'
    check (maintenance_type in ('preventive', 'repair', 'inspection', 'calibration', 'upgrade')),
  priority text not null default 'medium'
    check (priority in ('low', 'medium', 'high', 'critical')),
  status text not null default 'scheduled'
    check (status in ('scheduled', 'in_progress', 'completed', 'cancelled')),
  scheduled_date date,
  completed_date date,
  cost numeric(12, 2) not null default 0,
  vendor text default '',
  performed_by text default '',
  notes text default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_maintenance_asset_id on public.maintenance_logs(asset_id);
create index if not exists idx_maintenance_status on public.maintenance_logs(status);
create index if not exists idx_maintenance_scheduled on public.maintenance_logs(scheduled_date);

alter table public.maintenance_logs enable row level security;

create policy "maintenance_select_auth" on public.maintenance_logs for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active = true));
create policy "maintenance_write_staff" on public.maintenance_logs for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin', 'staff') and p.is_active))
  with check (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin', 'staff') and p.is_active));

-- ============================================================================
-- 5. CHECK-IN / CHECK-OUT & AUDIT TRANSACTIONS
-- ============================================================================
create table if not exists public.asset_transactions (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid references public.assets(id) on delete cascade,
  asset_tag text not null default '',
  asset_name text not null default '',
  action text not null check (action in ('check_out', 'check_in', 'created', 'updated', 'maintenance', 'retired', 'deleted')),
  actor_name text not null default 'System',
  actor_id uuid references public.profiles(id) on delete set null,
  target_person text default '',
  due_date date,
  notes text default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_transactions_asset_id on public.asset_transactions(asset_id);
create index if not exists idx_transactions_created_at on public.asset_transactions(created_at desc);

alter table public.asset_transactions enable row level security;

create policy "transactions_select_auth" on public.asset_transactions for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_active = true));
create policy "transactions_insert_staff" on public.asset_transactions for insert to authenticated
  with check (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('admin', 'staff') and p.is_active));

-- ============================================================================
-- 6. GRANT TABLE ACCESS TO AUTHENTICATED ROLE (RLS enforces row-level rules)
-- ============================================================================
grant usage on schema public to authenticated;
grant select, insert, update, delete on table
  public.profiles,
  public.categories,
  public.locations,
  public.departments,
  public.assets,
  public.maintenance_logs,
  public.asset_transactions
to authenticated;

-- ============================================================================
-- 7. SEED DEFAULT CATEGORIES, LOCATIONS & DEPARTMENTS
-- ============================================================================
insert into public.categories (name, code, default_useful_life_years, description) values
  ('IT & Computers', 'IT', 4, 'Laptops, Chromebooks, desktops, tablets, and servers'),
  ('Classroom AV', 'AV', 5, 'Smartboards, projectors, document cameras, and audio systems'),
  ('Lab & STEM Equipment', 'STEM', 7, 'Microscopes, robotics kits, 3D printers, and science instruments'),
  ('Furniture & Fixtures', 'FURN', 10, 'Desks, ergonomic chairs, whiteboards, and storage cabinets'),
  ('Library & Media', 'LIB', 5, 'E-readers, media carts, and reference equipment'),
  ('Facilities & Safety', 'FAC', 8, 'HVAC units, AEDs, security cameras, and maintenance tools')
on conflict (name) do nothing;

insert into public.locations (name, building, room, notes) values
  ('Main Campus - Room 101', 'Main Building', '101', 'Primary Elementary Classroom'),
  ('Main Campus - Room 204', 'Main Building', '204', 'Middle School Science Lab'),
  ('STEM Innovation Lab', 'Annex Building', '105', 'Robotics and 3D Printing'),
  ('Media Center & Library', 'Main Building', '110', 'Shared Chromebook & Tablet Carts'),
  ('Admin & Front Office', 'Main Building', '100', 'Administrative workstations'),
  ('IT Storage Vault', 'Main Building', 'B12', 'Spare hardware and staging')
on conflict (name) do nothing;

insert into public.departments (name, head_name) values
  ('Instruction', 'Academic Dean'),
  ('STEM & Science', 'STEM Coordinator'),
  ('Information Technology', 'IT Director'),
  ('Administration', 'Center Director'),
  ('Facilities', 'Operations Manager')
on conflict (name) do nothing;
