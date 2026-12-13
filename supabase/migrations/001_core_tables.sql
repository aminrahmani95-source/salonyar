-- ==============================================================================
-- سالن‌یار | مایگریشن ۰۰۱: جدول‌های اصلی
--
-- چه می‌کند: جدول‌های سالن‌ها، کاربران (پروفایل)، خدمات، متخصصین، نوبت‌ها،
-- مشتریان، نمونه‌کارها، سفارش‌های خرید اشتراک و تنظیمات پلتفرم را می‌سازد.
--
-- ایمنی: فقط «اگر وجود ندارد بساز» است. هیچ داده‌ای پاک یا عوض نمی‌شود.
-- چندبار اجرا شدنش بی‌ضرر است.
-- در Supabase → SQL Editor کل فایل را یک‌جا اجرا کنید.
-- ==============================================================================

create extension if not exists pgcrypto;
create extension if not exists btree_gist;

-- ------------------------------------------------------------------------------
-- تنظیمات پلتفرم (فقط یک ردیف)
-- ------------------------------------------------------------------------------
create table if not exists public.platform_settings (
  id smallint primary key default 1,
  usd_to_toman_rate integer not null default 300000,
  payment_card_number text not null default '',
  payment_card_holder text not null default '',
  payment_bank_name text not null default '',
  updated_at timestamptz not null default now(),
  constraint platform_settings_single_row check (id = 1),
  constraint platform_settings_rate_check check (usd_to_toman_rate >= 1000)
);
insert into public.platform_settings (id) values (1) on conflict (id) do nothing;

-- ------------------------------------------------------------------------------
-- سالن‌ها
-- ------------------------------------------------------------------------------
create table if not exists public.salons (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  tagline text not null default '',
  address text not null default '',
  phone text not null default '',
  instagram text not null default '',
  owner_phone text not null,
  plan_id text not null default 'starter',
  active boolean not null default true,
  logo_url text not null default '',
  accent_color text not null default '#18181B',
  extensions jsonb not null default '{}'::jsonb,
  quota jsonb not null default '{"maxMonthlyBookings":100,"maxStaff":2,"maxMonthlySms":0}'::jsonb,
  slot_interval_minutes integer not null default 30,
  created_at timestamptz not null default now(),
  constraint salons_slug_format check (slug ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  constraint salons_name_len check (char_length(name) between 1 and 120),
  constraint salons_plan_check check (plan_id in ('starter', 'growth', 'pro', 'custom')),
  constraint salons_accent_check check (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  constraint salons_interval_check check (slot_interval_minutes between 15 and 120),
  constraint salons_logo_len check (char_length(logo_url) <= 1000)
);

-- ------------------------------------------------------------------------------
-- پروفایل کاربران (هر کاربر = یک حساب ورود Supabase)
-- super_admin = مدیر کل پلتفرم ، salon_admin = مدیر یک سالن
-- ------------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null,
  salon_id uuid references public.salons (id) on delete cascade,
  full_name text not null default '',
  phone text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint profiles_role_check check (role in ('super_admin', 'salon_admin')),
  constraint profiles_salon_for_salon_admin check ((role = 'salon_admin') = (salon_id is not null)),
  constraint profiles_phone_format check (phone ~ '^09[0-9]{9}$')
);
create index if not exists profiles_salon_idx on public.profiles (salon_id);

-- ------------------------------------------------------------------------------
-- متخصصین سالن (حساب ورود ندارند)
-- work_days مثل JavaScript: ۰=یکشنبه … ۶=شنبه
-- ------------------------------------------------------------------------------
create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons (id) on delete cascade,
  name text not null,
  specialty text not null default '',
  bio text not null default '',
  work_days smallint[] not null default '{6,0,1,2,3,4}',
  start_time time not null default '09:00',
  end_time time not null default '19:00',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint staff_name_len check (char_length(name) between 1 and 80),
  constraint staff_hours_check check (end_time > start_time),
  constraint staff_days_check check (work_days <@ '{0,1,2,3,4,5,6}'::smallint[])
);
create index if not exists staff_salon_idx on public.staff (salon_id);

-- ------------------------------------------------------------------------------
-- خدمات
-- ------------------------------------------------------------------------------
create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons (id) on delete cascade,
  name text not null,
  category text not null default 'عمومی',
  duration_minutes integer not null default 60,
  price bigint not null default 0,
  description text not null default '',
  staff_ids uuid[] not null default '{}',
  repeat_cycle_days integer,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint services_name_len check (char_length(name) between 1 and 120),
  constraint services_duration_check check (duration_minutes between 15 and 600),
  constraint services_price_check check (price >= 0),
  constraint services_cycle_check check (repeat_cycle_days is null or repeat_cycle_days between 1 and 365)
);
create index if not exists services_salon_idx on public.services (salon_id);

-- ------------------------------------------------------------------------------
-- نوبت‌ها
-- ------------------------------------------------------------------------------
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons (id) on delete cascade,
  tracking_code text not null unique,
  customer_name text not null,
  customer_phone text not null,
  service_id uuid,
  staff_id uuid,
  appt_date date not null,
  appt_time time not null,
  duration_minutes integer not null,
  price_snapshot bigint not null default 0,
  source text not null default 'online',
  status text not null default 'pending',
  notes text not null default '',
  created_at timestamptz not null default now(),
  constraint appointments_name_len check (char_length(customer_name) between 1 and 80),
  constraint appointments_phone_format check (customer_phone ~ '^09[0-9]{9}$'),
  constraint appointments_source_check check (source in ('notebook', 'online')),
  constraint appointments_status_check check (status in ('pending', 'confirmed', 'completed', 'cancelled')),
  constraint appointments_duration_check check (duration_minutes between 15 and 600),
  constraint appointments_notes_len check (char_length(notes) <= 500)
);
create index if not exists appointments_salon_date_idx on public.appointments (salon_id, appt_date);
create index if not exists appointments_phone_idx on public.appointments (salon_id, customer_phone);

-- دو نوبت هم‌زمان برای یک متخصص، حتی اگر دقیقاً در یک لحظه ثبت شوند، ممکن نیست.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'appointments_no_staff_overlap') then
    alter table public.appointments
      add constraint appointments_no_staff_overlap
      exclude using gist (
        staff_id with =,
        tsrange(appt_date + appt_time, appt_date + appt_time + make_interval(mins => duration_minutes)) with &&
      ) where (status <> 'cancelled' and staff_id is not null);
  end if;
end $$;

-- ------------------------------------------------------------------------------
-- بانک مشتریان
-- ------------------------------------------------------------------------------
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons (id) on delete cascade,
  name text not null,
  phone text not null,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customers_unique_phone unique (salon_id, phone),
  constraint customers_notes_len check (char_length(notes) <= 2000)
);

-- ------------------------------------------------------------------------------
-- گالری نمونه‌کار
-- ------------------------------------------------------------------------------
create table if not exists public.portfolio (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.salons (id) on delete cascade,
  title text not null,
  category text not null default 'عمومی',
  image_url text not null,
  created_at timestamptz not null default now(),
  constraint portfolio_title_len check (char_length(title) between 1 and 120),
  constraint portfolio_url_len check (char_length(image_url) <= 1000)
);
create index if not exists portfolio_salon_idx on public.portfolio (salon_id);

-- ------------------------------------------------------------------------------
-- سفارش‌های خرید اشتراک (کارت‌به‌کارت)
-- ------------------------------------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique,
  salon_name text not null,
  salon_slug text not null,
  owner_phone text not null,
  accent_color text not null default '#18181B',
  plan_id text not null,
  extensions jsonb not null default '{}'::jsonb,
  quota jsonb not null default '{}'::jsonb,
  amount_toman bigint not null,
  amount_usd_snapshot integer not null,
  payment_ref text not null,
  payer_card_last4 text not null default '',
  status text not null default 'pending',
  salon_id uuid references public.salons (id) on delete set null,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid,
  constraint orders_status_check check (status in ('pending', 'approved', 'rejected')),
  constraint orders_plan_check check (plan_id in ('starter', 'growth', 'pro', 'custom')),
  constraint orders_phone_format check (owner_phone ~ '^09[0-9]{9}$'),
  constraint orders_ref_len check (char_length(payment_ref) between 4 and 40)
);
create index if not exists orders_created_idx on public.orders (created_at desc);
