-- ==============================================================================
-- سالن‌یار | راه‌اندازی کامل (همه‌ی مایگریشن‌ها پشت سر هم)
-- این فایل خودکار ساخته می‌شود (npm run sql:bundle) — مستقیم ویرایش نکنید.
-- شامل: 001_core_tables.sql، 002_security_rls.sql، 003_public_booking_functions.sql، 004_admin_functions.sql، 005_storage_realtime_errors.sql، 006_password_digits.sql، 007_jalali_month_quota.sql، 008_restore_guard.sql
-- اجرای دوباره‌اش بی‌خطر است و هیچ داده‌ای را پاک نمی‌کند.
-- ==============================================================================

-- >>>>>>>>>> 001_core_tables.sql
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


-- >>>>>>>>>> 002_security_rls.sql
-- ==============================================================================
-- سالن‌یار | مایگریشن ۰۰۲: قوانین دسترسی (RLS) و نگهبان‌های سرور
--
-- چرا: برنامه روی گوشی/مرورگر اجرا می‌شود و قابل اعتماد نیست. پس هر قانون
-- دسترسی باید روی خود سرور هم باشد:
--   • مدیر کل همه‌چیز را می‌بیند.
--   • مدیر سالن فقط سالن خودش را می‌بیند و فقط اطلاعات ظاهری سالن را عوض می‌کند
--     (پلن، اکستنشن، سهمیه و فعال‌بودن فقط دست مدیر کل است).
--   • مهمان (مشتری بدون ورود) هیچ جدولی را مستقیم نمی‌بیند؛ فقط از طریق
--     توابع امن مایگریشن ۰۰۳ نوبت می‌گیرد.
--
-- ایمنی: هیچ داده‌ای تغییر نمی‌کند. چندبار اجرا شدنش بی‌ضرر است.
-- پیش‌نیاز: ۰۰۱
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- توابع کمکی نقش (security definer تا داخل RLS حلقه‌ی بی‌پایان نسازند)
-- ------------------------------------------------------------------------------
create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'super_admin' and p.active
  );
$$;

-- سالنِ کاربر فعلی (فقط اگر مدیر سالنِ فعال باشد)
create or replace function public.my_salon_id()
returns uuid language sql stable security definer set search_path = public as $$
  select p.salon_id from public.profiles p
  where p.id = auth.uid() and p.role = 'salon_admin' and p.active
  limit 1;
$$;

create or replace function public.can_manage_salon(target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  -- coalesce: برای مهمان، my_salon_id() تهی است و بدون آن نتیجه NULL می‌شد (نه false)
  select coalesce(target is not null and (public.is_super_admin() or public.my_salon_id() = target), false);
$$;

create or replace function public.salon_has_extension(target uuid, ext text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select (s.extensions ->> ext)::boolean from public.salons s where s.id = target), false);
$$;

-- تاریخ و ساعت ایران (سرور Supabase به وقت UTC است)
create or replace function public.tehran_now()
returns timestamp language sql stable as $$
  select (now() at time zone 'Asia/Tehran');
$$;

revoke all on function public.is_super_admin() from public;
revoke all on function public.my_salon_id() from public;
revoke all on function public.can_manage_salon(uuid) from public;
revoke all on function public.salon_has_extension(uuid, text) from public;
grant execute on function public.is_super_admin() to anon, authenticated;
grant execute on function public.my_salon_id() to anon, authenticated;
grant execute on function public.can_manage_salon(uuid) to anon, authenticated;
grant execute on function public.salon_has_extension(uuid, text) to anon, authenticated;
grant execute on function public.tehran_now() to anon, authenticated;

-- ------------------------------------------------------------------------------
-- نگهبان: مدیر سالن فقط فیلدهای ظاهری سالن را تغییر می‌دهد
-- ------------------------------------------------------------------------------
create or replace function public.guard_salon_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_super_admin() or auth.uid() is null then
    return new; -- مدیر کل یا اجرای مستقیم در SQL Editor
  end if;
  if new.id <> old.id or new.slug <> old.slug or new.owner_phone <> old.owner_phone
     or new.plan_id <> old.plan_id or new.active <> old.active
     or new.extensions <> old.extensions or new.quota <> old.quota
     or new.created_at <> old.created_at then
    raise exception 'تغییر پلن، اکستنشن، سهمیه یا آدرس سالن فقط با مدیر کل پلتفرم است.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists salons_guard_update on public.salons;
create trigger salons_guard_update before update on public.salons
  for each row execute function public.guard_salon_update();

-- ------------------------------------------------------------------------------
-- نگهبان: سقف تعداد متخصصین فعال طبق پلن
-- ------------------------------------------------------------------------------
create or replace function public.guard_staff_quota()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  max_staff integer;
  active_count integer;
begin
  if tg_op = 'UPDATE' and new.salon_id <> old.salon_id then
    raise exception 'جابجایی متخصص بین سالن‌ها مجاز نیست.' using errcode = '42501';
  end if;
  if not new.active or (tg_op = 'UPDATE' and old.active) then
    return new;
  end if;
  select coalesce((quota ->> 'maxStaff')::integer, 0) into max_staff
    from public.salons where id = new.salon_id;
  if max_staff > 0 then
    perform pg_advisory_xact_lock(hashtext('staff:' || new.salon_id::text));
    select count(*) into active_count from public.staff
      where salon_id = new.salon_id and active and id <> new.id;
    if active_count >= max_staff then
      raise exception 'سقف تعداد متخصصین پلن شما (% نفر) تکمیل شده است. برای افزودن متخصص جدید پلن خود را ارتقا دهید.', max_staff
        using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists staff_guard_quota on public.staff;
create trigger staff_guard_quota before insert or update on public.staff
  for each row execute function public.guard_staff_quota();

-- ------------------------------------------------------------------------------
-- نگهبان: متخصصین یک خدمت باید از همان سالن باشند
-- ------------------------------------------------------------------------------
create or replace function public.guard_service_staff()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.salon_id <> old.salon_id then
    raise exception 'جابجایی خدمت بین سالن‌ها مجاز نیست.' using errcode = '42501';
  end if;
  if exists (
    select 1 from unnest(new.staff_ids) sid
    where not exists (select 1 from public.staff st where st.id = sid and st.salon_id = new.salon_id)
  ) then
    raise exception 'متخصص انتخاب‌شده متعلق به این سالن نیست.' using errcode = '22023';
  end if;
  return new;
end;
$$;
drop trigger if exists services_guard_staff on public.services;
create trigger services_guard_staff before insert or update on public.services
  for each row execute function public.guard_service_staff();

-- وقتی متخصص حذف می‌شود، از فهرست خدمات هم برداشته شود
create or replace function public.cleanup_deleted_staff()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.services set staff_ids = array_remove(staff_ids, old.id)
    where salon_id = old.salon_id and old.id = any (staff_ids);
  return old;
end;
$$;
drop trigger if exists staff_cleanup_delete on public.staff;
create trigger staff_cleanup_delete after delete on public.staff
  for each row execute function public.cleanup_deleted_staff();

-- ------------------------------------------------------------------------------
-- نگهبان: مدیر سالن در نوبت فقط «وضعیت» و «یادداشت» را عوض می‌کند
-- ------------------------------------------------------------------------------
create or replace function public.guard_appointment_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_super_admin() or auth.uid() is null then
    return new;
  end if;
  if new.salon_id <> old.salon_id or new.tracking_code <> old.tracking_code
     or new.customer_phone <> old.customer_phone or new.service_id is distinct from old.service_id
     or new.staff_id is distinct from old.staff_id or new.appt_date <> old.appt_date
     or new.appt_time <> old.appt_time or new.duration_minutes <> old.duration_minutes
     or new.price_snapshot <> old.price_snapshot or new.source <> old.source
     or new.created_at <> old.created_at then
    raise exception 'در نوبت ثبت‌شده فقط وضعیت و یادداشت قابل تغییر است.' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists appointments_guard_update on public.appointments;
create trigger appointments_guard_update before update on public.appointments
  for each row execute function public.guard_appointment_update();

-- ------------------------------------------------------------------------------
-- نگهبان: بانک مشتریان و گالری فقط وقتی اکستنشن‌شان فعال است
-- ------------------------------------------------------------------------------
create or replace function public.guard_extension_table()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  ext text := tg_argv[0];
begin
  if tg_op = 'UPDATE' and new.salon_id <> old.salon_id then
    raise exception 'جابجایی بین سالن‌ها مجاز نیست.' using errcode = '42501';
  end if;
  if not public.salon_has_extension(new.salon_id, ext) then
    raise exception 'این امکان (اکستنشن %) برای سالن شما فعال نیست.', ext using errcode = '42501';
  end if;
  new.updated_at := now();  -- فقط برای customers استفاده می‌شود
  return new;
end;
$$;

-- portfolio ستون updated_at ندارد؛ نسخه‌ی جدا بدون آن
create or replace function public.guard_portfolio_extension()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.salon_id <> old.salon_id then
    raise exception 'جابجایی بین سالن‌ها مجاز نیست.' using errcode = '42501';
  end if;
  if not public.salon_has_extension(new.salon_id, 'portfolio') then
    raise exception 'گالری نمونه‌کار برای سالن شما فعال نیست.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists customers_guard_extension on public.customers;
create trigger customers_guard_extension before insert or update on public.customers
  for each row execute function public.guard_extension_table('customer_directory');
drop trigger if exists portfolio_guard_extension on public.portfolio;
create trigger portfolio_guard_extension before insert or update on public.portfolio
  for each row execute function public.guard_portfolio_extension();

-- ------------------------------------------------------------------------------
-- فعال‌سازی RLS
-- ------------------------------------------------------------------------------
alter table public.platform_settings enable row level security;
alter table public.salons enable row level security;
alter table public.profiles enable row level security;
alter table public.staff enable row level security;
alter table public.services enable row level security;
alter table public.appointments enable row level security;
alter table public.customers enable row level security;
alter table public.portfolio enable row level security;
alter table public.orders enable row level security;

-- تنظیمات پلتفرم: همه می‌خوانند (شماره کارت برای واریز لازم است)، فقط مدیر کل تغییر می‌دهد
drop policy if exists "settings readable by everyone" on public.platform_settings;
create policy "settings readable by everyone" on public.platform_settings
  for select to anon, authenticated using (true);
drop policy if exists "settings updated by super admin" on public.platform_settings;
create policy "settings updated by super admin" on public.platform_settings
  for update to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

-- سالن‌ها
drop policy if exists "salons visible to managers" on public.salons;
create policy "salons visible to managers" on public.salons
  for select to authenticated using (public.can_manage_salon(id));
drop policy if exists "salons updated by managers" on public.salons;
create policy "salons updated by managers" on public.salons
  for update to authenticated using (public.can_manage_salon(id)) with check (public.can_manage_salon(id));
-- ساخت و حذف سالن فقط با توابع مدیر کل (مایگریشن ۰۰۴)

-- پروفایل‌ها: هر کس پروفایل خودش؛ مدیر کل همه. نوشتن فقط با توابع مدیر کل.
drop policy if exists "profiles readable" on public.profiles;
create policy "profiles readable" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_super_admin());

-- متخصصین، خدمات، مشتریان، گالری: مدیرِ همان سالن یا مدیر کل
do $$
declare t text;
begin
  foreach t in array array['staff', 'services', 'customers', 'portfolio'] loop
    execute format('drop policy if exists "%1$s select" on public.%1$I', t);
    execute format('create policy "%1$s select" on public.%1$I for select to authenticated using (public.can_manage_salon(salon_id))', t);
    execute format('drop policy if exists "%1$s insert" on public.%1$I', t);
    execute format('create policy "%1$s insert" on public.%1$I for insert to authenticated with check (public.can_manage_salon(salon_id))', t);
    execute format('drop policy if exists "%1$s update" on public.%1$I', t);
    execute format('create policy "%1$s update" on public.%1$I for update to authenticated using (public.can_manage_salon(salon_id)) with check (public.can_manage_salon(salon_id))', t);
    execute format('drop policy if exists "%1$s delete" on public.%1$I', t);
    execute format('create policy "%1$s delete" on public.%1$I for delete to authenticated using (public.can_manage_salon(salon_id))', t);
  end loop;
end $$;

-- نوبت‌ها: دیدن و تغییر وضعیت توسط مدیر سالن؛ ثبت فقط با تابع book_appointment
drop policy if exists "appointments select" on public.appointments;
create policy "appointments select" on public.appointments
  for select to authenticated using (public.can_manage_salon(salon_id));
drop policy if exists "appointments update" on public.appointments;
create policy "appointments update" on public.appointments
  for update to authenticated using (public.can_manage_salon(salon_id)) with check (public.can_manage_salon(salon_id));

-- سفارش‌ها: فقط مدیر کل می‌بیند؛ ثبت و بررسی با توابع
drop policy if exists "orders select" on public.orders;
create policy "orders select" on public.orders
  for select to authenticated using (public.is_super_admin());

-- ------------------------------------------------------------------------------
-- مجوزهای جدول (RLS بالا محدودشان می‌کند)
-- ------------------------------------------------------------------------------
revoke all on public.platform_settings, public.salons, public.profiles, public.staff,
  public.services, public.appointments, public.customers, public.portfolio, public.orders
  from anon, authenticated;
grant select on public.platform_settings to anon, authenticated;
grant update (usd_to_toman_rate, payment_card_number, payment_card_holder, payment_bank_name, updated_at)
  on public.platform_settings to authenticated;
grant select, update on public.salons to authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.staff, public.services, public.customers, public.portfolio to authenticated;
grant select on public.appointments to authenticated;
grant update (status, notes) on public.appointments to authenticated;
grant select on public.orders to authenticated;


-- >>>>>>>>>> 003_public_booking_functions.sql
-- ==============================================================================
-- سالن‌یار | مایگریشن ۰۰۳: توابع امن رزرو و خرید (برای مشتری بدون ورود)
--
-- چه می‌کند:
--   • get_public_salon      ← صفحه‌ی رزرو: اطلاعات عمومی سالن + ساعت‌های پر
--                             (بدون نام و موبایل مشتری‌های دیگر)
--   • book_appointment      ← ثبت نوبت با همه‌ی کنترل‌ها روی سرور
--                             (ساعت کاری، تداخل، سقف ماهانه، اکستنشن رزرو آنلاین)
--   • track_appointments / cancel_appointment_public
--                           ← پیگیری و لغو فقط با «کد رهگیری + موبایل» با هم
--   • create_order / track_order ← ثبت و پیگیری سفارش خرید اشتراک
--   • calc_order_price_usd  ← قیمت را خود سرور حساب می‌کند (قابل دستکاری نیست)
--
-- ایمنی: فقط تابع می‌سازد/جایگزین می‌کند. هیچ داده‌ای تغییر نمی‌کند.
-- چندبار اجرا شدنش بی‌ضرر است. پیش‌نیاز: ۰۰۱ و ۰۰۲
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- ابزارها
-- ------------------------------------------------------------------------------
create or replace function public.normalize_iran_phone(raw text)
returns text language sql immutable as $$
  select case
    when d like '98%' and length(d) = 12 then '0' || substr(d, 3)
    when d like '9%' and length(d) = 10 then '0' || d
    else d
  end
  from (
    select regexp_replace(
      translate(coalesce(raw, ''), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'),
      '[^0-9]', '', 'g'
    ) as d
  ) x;
$$;

create or replace function public.appointment_json(a public.appointments)
returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', a.id,
    'salonId', a.salon_id,
    'trackingCode', a.tracking_code,
    'customerName', a.customer_name,
    'customerPhone', a.customer_phone,
    'serviceId', a.service_id,
    'staffId', a.staff_id,
    'date', to_char(a.appt_date, 'YYYY-MM-DD'),
    'time', to_char(a.appt_time, 'HH24:MI'),
    'durationMinutes', a.duration_minutes,
    'priceSnapshot', a.price_snapshot,
    'source', a.source,
    'status', a.status,
    'notes', a.notes,
    'createdAt', a.created_at
  );
$$;

-- قیمت ماهانه (دلار) — باید با calculateOrderPriceUsd در src/lib/extensions.ts یکی باشد
create or replace function public.calc_order_price_usd(p_plan text, p_ext jsonb, p_quota jsonb)
returns integer language plpgsql immutable as $$
declare
  usd integer := 8;
  bookings integer := coalesce((p_quota ->> 'maxMonthlyBookings')::integer, 100);
  sms integer := coalesce((p_quota ->> 'maxMonthlySms')::integer, 0);
begin
  if p_plan = 'starter' then return 8; end if;
  if p_plan = 'growth' then return 15; end if;
  if p_plan = 'pro' then return 25; end if;
  -- پلن اختصاصی
  if coalesce((p_ext ->> 'online_booking')::boolean, false) then usd := usd + 5; end if;
  if coalesce((p_ext ->> 'quota_boost')::boolean, false) then usd := usd + 3; end if;
  if coalesce((p_ext ->> 'customer_directory')::boolean, false) then usd := usd + 4; end if;
  if coalesce((p_ext ->> 'smart_retention')::boolean, false) then usd := usd + 5; end if;
  if coalesce((p_ext ->> 'reminders')::boolean, false) then usd := usd + 3; end if;
  if coalesce((p_ext ->> 'portfolio')::boolean, false) then usd := usd + 2; end if;
  usd := usd + case
    when bookings = 200 then 3
    when bookings = 300 then 5
    when bookings in (500, 600) then 8
    when bookings = 0 then 14
    else 0 end;
  usd := usd + case
    when sms = 300 then 3
    when sms = 600 then 5
    when sms >= 1000 then 8
    else 0 end;
  return usd;
end;
$$;

-- ------------------------------------------------------------------------------
-- صفحه‌ی عمومی سالن
-- ------------------------------------------------------------------------------
create or replace function public.get_public_salon(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  s public.salons;
  today date := public.tehran_now()::date;
begin
  select * into s from public.salons where slug = lower(trim(p_slug));
  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'salon', jsonb_build_object(
      'id', s.id, 'slug', s.slug, 'name', s.name, 'tagline', s.tagline,
      'address', s.address, 'phone', s.phone, 'instagram', s.instagram,
      'ownerPhone', '', 'planId', s.plan_id, 'active', s.active,
      'branding', jsonb_build_object('logoUrl', s.logo_url, 'accentColor', s.accent_color),
      'extensions', s.extensions, 'quota', s.quota,
      'slotIntervalMinutes', s.slot_interval_minutes, 'createdAt', s.created_at
    ),
    'services', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', v.id, 'salonId', v.salon_id, 'name', v.name, 'category', v.category,
        'durationMinutes', v.duration_minutes, 'price', v.price, 'description', v.description,
        'staffIds', to_jsonb(v.staff_ids), 'repeatCycleDays', v.repeat_cycle_days, 'active', v.active
      ) order by v.created_at)
      from public.services v where v.salon_id = s.id and v.active), '[]'::jsonb),
    'staff', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'salonId', t.salon_id, 'name', t.name, 'specialty', t.specialty, 'bio', t.bio,
        'schedule', jsonb_build_object(
          'workDays', to_jsonb(t.work_days),
          'startTime', to_char(t.start_time, 'HH24:MI'),
          'endTime', to_char(t.end_time, 'HH24:MI')),
        'active', t.active
      ) order by t.created_at)
      from public.staff t where t.salon_id = s.id and t.active), '[]'::jsonb),
    'portfolio', case when coalesce((s.extensions ->> 'portfolio')::boolean, false) then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'salonId', p.salon_id, 'title', p.title, 'category', p.category,
        'imageUrl', p.image_url, 'createdAt', p.created_at
      ) order by p.created_at desc)
      from public.portfolio p where p.salon_id = s.id), '[]'::jsonb) else '[]'::jsonb end,
    -- فقط زمان‌های پر؛ بدون هیچ اطلاعات شخصی
    'busy', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', 'busy-' || row_number, 'salonId', s.id, 'trackingCode', '', 'customerName', '',
        'customerPhone', '', 'serviceId', service_id, 'staffId', staff_id,
        'date', to_char(appt_date, 'YYYY-MM-DD'), 'time', to_char(appt_time, 'HH24:MI'),
        'durationMinutes', duration_minutes, 'priceSnapshot', 0, 'source', 'online',
        'status', status, 'notes', '', 'createdAt', created_at))
      from (
        select a.*, row_number() over (order by a.appt_date, a.appt_time) as row_number
        from public.appointments a
        where a.salon_id = s.id and a.status <> 'cancelled'
          and a.appt_date between today - 1 and today + 62
      ) b), '[]'::jsonb)
  );
end;
$$;

-- ------------------------------------------------------------------------------
-- ثبت نوبت (هم مشتری آنلاین، هم دفتر نوبت سالن)
-- ------------------------------------------------------------------------------
create or replace function public.book_appointment(
  p_slug text,
  p_customer_name text,
  p_customer_phone text,
  p_service_id uuid,
  p_staff_id text,           -- شناسه‌ی متخصص یا 'any'
  p_date date,
  p_time time,
  p_notes text default '',
  p_source text default 'online'
)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  s public.salons;
  v public.services;
  v_phone text := public.normalize_iran_phone(p_customer_phone);
  cust_name text := left(trim(coalesce(p_customer_name, '')), 80);
  max_monthly integer;
  used_monthly integer;
  chosen uuid;
  cand record;
  v_code text;
  a public.appointments;
  start_ts timestamp := p_date + p_time;
  end_ts timestamp;
  active_online integer;
begin
  if p_source not in ('online', 'notebook') then
    raise exception 'منبع نوبت نامعتبر است.' using errcode = '22023';
  end if;

  select * into s from public.salons where slug = lower(trim(p_slug));
  if not found or not s.active then
    raise exception 'این سالن فعال نیست.' using errcode = 'P0002';
  end if;

  if p_source = 'notebook' then
    if not public.can_manage_salon(s.id) then
      raise exception 'فقط مدیر همین سالن می‌تواند در دفتر نوبت ثبت کند.' using errcode = '42501';
    end if;
  else
    if not coalesce((s.extensions ->> 'online_booking')::boolean, false) then
      raise exception 'رزرو آنلاین برای این سالن فعال نیست.' using errcode = '42501';
    end if;
    if start_ts <= public.tehran_now() + interval '15 minutes' then
      raise exception 'این ساعت گذشته است؛ لطفاً ساعت دیگری انتخاب کنید.' using errcode = '22023';
    end if;
    if p_date > public.tehran_now()::date + 62 then
      raise exception 'رزرو فقط تا دو ماه آینده ممکن است.' using errcode = '22023';
    end if;
  end if;

  if cust_name = '' or p_service_id is null or p_date is null or p_time is null then
    raise exception 'لطفاً تمام فیلدهای ضروری را تکمیل کنید.' using errcode = '22023';
  end if;
  if v_phone !~ '^09[0-9]{9}$' then
    raise exception 'شماره موبایل معتبر نیست (مثال: 09123456789).' using errcode = '22023';
  end if;

  select * into v from public.services where id = p_service_id and salon_id = s.id and active;
  if not found then
    raise exception 'خدمت انتخاب‌شده معتبر نیست.' using errcode = '22023';
  end if;
  end_ts := start_ts + make_interval(mins => v.duration_minutes);

  -- از اینجا به بعد ثبت‌های هم‌زمان همین سالن پشت سر هم اجرا می‌شوند
  perform pg_advisory_xact_lock(hashtext('book:' || s.id::text));

  -- سقف ماهانه‌ی نوبت (ماه میلادی تاریخ نوبت، مثل نسخه‌ی قبلی)
  max_monthly := coalesce((s.quota ->> 'maxMonthlyBookings')::integer, 0);
  if max_monthly > 0 then
    select count(*) into used_monthly from public.appointments
      where salon_id = s.id and status <> 'cancelled'
        and date_trunc('month', appt_date) = date_trunc('month', p_date);
    if used_monthly >= max_monthly then
      raise exception 'سقف نوبت ماهانه این سالن (% نوبت) تکمیل شده است. برای ثبت نوبت بیشتر، سهمیه باید از سیستم مادر افزایش یابد.', max_monthly
        using errcode = 'P0001';
    end if;
  end if;

  -- جلوگیری از رزرو انبوه با یک شماره
  if p_source = 'online' then
    select count(*) into active_online from public.appointments
      where salon_id = s.id and customer_phone = v_phone and source = 'online'
        and status in ('pending', 'confirmed') and appt_date >= public.tehran_now()::date;
    if active_online >= 3 then
      raise exception 'با این شماره ۳ نوبت فعال در این سالن دارید. برای نوبت بیشتر با سالن تماس بگیرید.' using errcode = 'P0001';
    end if;
  end if;

  -- انتخاب متخصص: مشخص یا اولین متخصص آزاد
  for cand in
    select t.id from public.staff t
    where t.salon_id = s.id and t.active and t.id = any (v.staff_ids)
      and (p_staff_id = 'any' or t.id::text = p_staff_id)
    order by t.created_at
  loop
    if exists (
      select 1 from public.staff t where t.id = cand.id
        and extract(dow from p_date)::smallint = any (t.work_days)
        and p_time >= t.start_time
        and p_time + make_interval(mins => v.duration_minutes) <= t.end_time
        and p_time + make_interval(mins => v.duration_minutes) > p_time
    ) and not exists (
      select 1 from public.appointments x
      where x.staff_id = cand.id and x.status <> 'cancelled'
        and tsrange(x.appt_date + x.appt_time, x.appt_date + x.appt_time + make_interval(mins => x.duration_minutes))
            && tsrange(start_ts, end_ts)
    ) then
      chosen := cand.id;
      exit;
    end if;
  end loop;

  if chosen is null then
    if not exists (
      select 1 from public.staff t where t.salon_id = s.id and t.active and t.id = any (v.staff_ids)
        and (p_staff_id = 'any' or t.id::text = p_staff_id)
    ) then
      raise exception 'این متخصص برای انجام خدمت انتخاب‌شده تعریف نشده است.' using errcode = '22023';
    end if;
    raise exception 'این ساعت خارج از ساعت کاری یا قبلاً رزرو شده است؛ لطفاً ساعت دیگری انتخاب کنید.' using errcode = 'P0001';
  end if;

  loop
    v_code := 'SN-' || lpad((floor(random() * 1000000))::integer::text, 6, '0');
    exit when not exists (select 1 from public.appointments where tracking_code = v_code);
  end loop;

  insert into public.appointments (
    salon_id, tracking_code, customer_name, customer_phone, service_id, staff_id,
    appt_date, appt_time, duration_minutes, price_snapshot, source, status, notes
  ) values (
    s.id, v_code, cust_name, v_phone, v.id, chosen,
    p_date, p_time, v.duration_minutes, v.price, p_source,
    case when p_source = 'notebook' then 'confirmed' else 'pending' end,
    left(trim(coalesce(p_notes, '')), 500)
  ) returning * into a;

  if coalesce((s.extensions ->> 'customer_directory')::boolean, false) then
    insert into public.customers (salon_id, name, phone)
    values (s.id, cust_name, v_phone)
    on conflict (salon_id, phone) do update set name = excluded.name, updated_at = now();
  end if;

  return public.appointment_json(a);
end;
$$;

-- ------------------------------------------------------------------------------
-- پیگیری و لغو نوبت توسط مشتری (کد رهگیری + موبایل، هر دو لازم)
-- ------------------------------------------------------------------------------
create or replace function public.track_appointments(p_slug text, p_code text, p_phone text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  s_id uuid;
  v_phone text := public.normalize_iran_phone(p_phone);
  v_code text := upper(trim(translate(coalesce(p_code, ''), '۰۱۲۳۴۵۶۷۸۹', '0123456789')));
begin
  select id into s_id from public.salons where slug = lower(trim(p_slug));
  if s_id is null then return '[]'::jsonb; end if;
  -- کد باید متعلق به همین موبایل باشد؛ آن‌وقت همه‌ی نوبت‌های همین موبایل در این سالن را نشان بده
  if not exists (
    select 1 from public.appointments
    where salon_id = s_id and tracking_code = v_code and customer_phone = v_phone
  ) then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(public.appointment_json(a) order by a.appt_date desc, a.appt_time desc)
    from public.appointments a
    where a.salon_id = s_id and a.customer_phone = v_phone
  ), '[]'::jsonb);
end;
$$;

create or replace function public.cancel_appointment_public(p_slug text, p_code text, p_phone text, p_appointment_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  s_id uuid;
  v_phone text := public.normalize_iran_phone(p_phone);
  v_code text := upper(trim(translate(coalesce(p_code, ''), '۰۱۲۳۴۵۶۷۸۹', '0123456789')));
  a public.appointments;
begin
  select id into s_id from public.salons where slug = lower(trim(p_slug));
  if s_id is null or not exists (
    select 1 from public.appointments where salon_id = s_id and tracking_code = v_code and customer_phone = v_phone
  ) then
    raise exception 'کد رهگیری یا شماره موبایل درست نیست.' using errcode = '42501';
  end if;

  select * into a from public.appointments
    where id = p_appointment_id and salon_id = s_id and customer_phone = v_phone for update;
  if not found then
    raise exception 'نوبت یافت نشد.' using errcode = 'P0002';
  end if;
  if a.status not in ('pending', 'confirmed') then
    raise exception 'این نوبت قابل لغو نیست.' using errcode = 'P0001';
  end if;
  if a.appt_date + a.appt_time <= public.tehran_now() then
    raise exception 'زمان این نوبت گذشته است و قابل لغو نیست.' using errcode = 'P0001';
  end if;

  update public.appointments set status = 'cancelled' where id = a.id returning * into a;
  return public.appointment_json(a);
end;
$$;

-- ------------------------------------------------------------------------------
-- سفارش خرید اشتراک
-- ------------------------------------------------------------------------------
create or replace function public.order_json(o public.orders)
returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', o.id, 'orderCode', o.order_code, 'salonName', o.salon_name, 'salonSlug', o.salon_slug,
    'ownerPhone', o.owner_phone, 'accentColor', o.accent_color, 'planId', o.plan_id,
    'extensions', o.extensions, 'quota', o.quota, 'amountToman', o.amount_toman,
    'amountUsdSnapshot', o.amount_usd_snapshot, 'paymentRef', o.payment_ref,
    'payerCardLast4', o.payer_card_last4, 'status', o.status, 'salonId', o.salon_id,
    'createdAt', o.created_at, 'reviewedAt', o.reviewed_at
  );
$$;

create or replace function public.create_order(
  p_salon_name text,
  p_salon_slug text,
  p_owner_phone text,
  p_accent_color text,
  p_plan_id text,
  p_extensions jsonb,
  p_quota jsonb,
  p_payment_ref text,
  p_payer_card_last4 text
)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_phone text := public.normalize_iran_phone(p_owner_phone);
  v_slug text := regexp_replace(lower(trim(coalesce(p_salon_slug, ''))), '[^a-z0-9-]', '-', 'g');
  ref text := regexp_replace(translate(coalesce(p_payment_ref, ''), '۰۱۲۳۴۵۶۷۸۹', '0123456789'), '\s', '', 'g');
  last4 text := left(regexp_replace(translate(coalesce(p_payer_card_last4, ''), '۰۱۲۳۴۵۶۷۸۹', '0123456789'), '[^0-9]', '', 'g'), 4);
  ext jsonb;
  quota jsonb;
  usd integer;
  rate integer;
  v_code text;
  o public.orders;
begin
  if trim(coalesce(p_salon_name, '')) = '' or v_slug = '' or v_phone = '' then
    raise exception 'لطفاً نام سالن، آدرس اختصاصی و موبایل را تکمیل کنید.' using errcode = '22023';
  end if;
  if v_slug !~ '^[a-z0-9][a-z0-9-]{1,39}$' then
    raise exception 'آدرس اختصاصی فقط حروف انگلیسی کوچک، عدد و خط تیره (۲ تا ۴۰ حرف).' using errcode = '22023';
  end if;
  if v_phone !~ '^09[0-9]{9}$' then
    raise exception 'شماره موبایل معتبر نیست (مثال: 09123456789).' using errcode = '22023';
  end if;
  if length(ref) < 4 or length(ref) > 40 then
    raise exception 'برای ثبت سفارش، شماره پیگیری تراکنش واریزی الزامی است.' using errcode = '22023';
  end if;
  if p_plan_id not in ('starter', 'growth', 'pro', 'custom') then
    raise exception 'پلن انتخاب‌شده معتبر نیست.' using errcode = '22023';
  end if;
  if p_accent_color is not null and p_accent_color !~ '^#[0-9A-Fa-f]{6}$' then
    p_accent_color := '#18181B';
  end if;

  perform pg_advisory_xact_lock(hashtext('order-slug:' || v_slug));
  if exists (select 1 from public.salons where salons.slug = v_slug)
     or exists (select 1 from public.orders where salon_slug = v_slug and status = 'pending') then
    raise exception 'این آدرس اختصاصی قبلاً ثبت یا رزرو شده است.' using errcode = '23505';
  end if;
  if (select count(*) from public.orders where owner_phone = v_phone and status = 'pending') >= 3 then
    raise exception 'با این شماره ۳ سفارش در انتظار بررسی دارید. لطفاً منتظر تایید بمانید.' using errcode = 'P0001';
  end if;

  -- فقط کلیدهای شناخته‌شده
  ext := jsonb_build_object(
    'online_booking', coalesce((p_extensions ->> 'online_booking')::boolean, false),
    'quota_boost', coalesce((p_extensions ->> 'quota_boost')::boolean, false),
    'customer_directory', coalesce((p_extensions ->> 'customer_directory')::boolean, false),
    'smart_retention', coalesce((p_extensions ->> 'smart_retention')::boolean, false),
    'reminders', coalesce((p_extensions ->> 'reminders')::boolean, false),
    'portfolio', coalesce((p_extensions ->> 'portfolio')::boolean, false)
  );
  quota := jsonb_build_object(
    'maxMonthlyBookings', greatest(0, coalesce((p_quota ->> 'maxMonthlyBookings')::integer, 100)),
    'maxStaff', greatest(0, coalesce((p_quota ->> 'maxStaff')::integer, 2)),
    'maxMonthlySms', greatest(0, coalesce((p_quota ->> 'maxMonthlySms')::integer, 0))
  );
  usd := public.calc_order_price_usd(p_plan_id, ext, quota);
  select usd_to_toman_rate into rate from public.platform_settings where id = 1;

  loop
    v_code := 'ORD-' || lpad((floor(random() * 1000000))::integer::text, 6, '0');
    exit when not exists (select 1 from public.orders where order_code = v_code);
  end loop;

  insert into public.orders (
    order_code, salon_name, salon_slug, owner_phone, accent_color, plan_id, extensions, quota,
    amount_toman, amount_usd_snapshot, payment_ref, payer_card_last4
  ) values (
    v_code, left(trim(p_salon_name), 120), v_slug, v_phone, coalesce(p_accent_color, '#18181B'), p_plan_id, ext, quota,
    usd::bigint * coalesce(rate, 300000), usd, ref, coalesce(last4, '')
  ) returning * into o;

  return public.order_json(o);
end;
$$;

create or replace function public.track_order(p_code text, p_phone text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_phone text := public.normalize_iran_phone(p_phone);
  v_code text := upper(trim(translate(coalesce(p_code, ''), '۰۱۲۳۴۵۶۷۸۹', '0123456789')));
begin
  return coalesce((
    select jsonb_agg(public.order_json(o) order by o.created_at desc)
    from public.orders o where o.order_code = v_code and o.owner_phone = v_phone
  ), '[]'::jsonb);
end;
$$;

-- ------------------------------------------------------------------------------
-- مجوزها: مهمان فقط همین توابع را دارد
-- ------------------------------------------------------------------------------
revoke all on function public.get_public_salon(text) from public;
revoke all on function public.book_appointment(text, text, text, uuid, text, date, time, text, text) from public;
revoke all on function public.track_appointments(text, text, text) from public;
revoke all on function public.cancel_appointment_public(text, text, text, uuid) from public;
revoke all on function public.create_order(text, text, text, text, text, jsonb, jsonb, text, text) from public;
revoke all on function public.track_order(text, text) from public;

grant execute on function public.get_public_salon(text) to anon, authenticated;
grant execute on function public.book_appointment(text, text, text, uuid, text, date, time, text, text) to anon, authenticated;
grant execute on function public.track_appointments(text, text, text) to anon, authenticated;
grant execute on function public.cancel_appointment_public(text, text, text, uuid) to anon, authenticated;
grant execute on function public.create_order(text, text, text, text, text, jsonb, jsonb, text, text) to anon, authenticated;
grant execute on function public.track_order(text, text) to anon, authenticated;
grant execute on function public.calc_order_price_usd(text, jsonb, jsonb) to anon, authenticated;
grant execute on function public.normalize_iran_phone(text) to anon, authenticated;


-- >>>>>>>>>> 004_admin_functions.sql
-- ==============================================================================
-- سالن‌یار | مایگریشن ۰۰۴: توابع مدیر کل (کاربران، سالن‌ها، سفارش‌ها، پشتیبان)
--
-- چه می‌کند:
--   • bootstrap_super_admin  ← فقط یک بار، برای ساختن حساب خود شما (مدیر کل)
--   • admin_create_salon     ← ساخت سالن + حساب ورود مدیر سالن
--   • admin_review_order     ← تایید سفارش (ساخت سالن و حساب) یا رد آن
--   • admin_set_user_password / admin_set_user_active ← تغییر رمز و فعال/غیرفعال
--   • admin_update_salon_plan ← پلن، اکستنشن، سهمیه و فعال‌بودن سالن
--   • admin_delete_salon     ← حذف کامل سالن و حساب‌هایش (غیرقابل برگشت)
--   • admin_platform_overview ← فهرست سالن‌ها با آمار
--   • export_backup          ← خروجی پشتیبان (مدیر کل: همه؛ مدیر سالن: سالن خودش)
--
-- فقط مدیر کل می‌تواند کاربر بسازد. هیچ‌کس خودش ثبت‌نام نمی‌کند.
-- ایمنی: فقط تابع می‌سازد/جایگزین می‌کند. هیچ داده‌ای تغییر نمی‌کند.
-- چندبار اجرا شدنش بی‌ضرر است. پیش‌نیاز: ۰۰۱ تا ۰۰۳
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- ساخت حساب ورود (داخلی). ایمیل داخلی = موبایل@salonyar.ir
-- ------------------------------------------------------------------------------
create or replace function public._create_login_user(p_phone text, p_password text)
returns uuid language plpgsql volatile security definer set search_path = public, auth, extensions as $$
declare
  v_phone text := public.normalize_iran_phone(p_phone);
  email_addr text;
  uid uuid := gen_random_uuid();
begin
  if v_phone !~ '^09[0-9]{9}$' then
    raise exception 'شماره موبایل معتبر نیست (مثال: 09123456789).' using errcode = '22023';
  end if;
  if length(coalesce(p_password, '')) < 6 then
    raise exception 'رمز عبور باید حداقل ۶ کاراکتر باشد.' using errcode = '22023';
  end if;
  email_addr := v_phone || '@salonyar.ir';
  if exists (select 1 from auth.users where email = email_addr)
     or exists (select 1 from public.profiles where profiles.phone = v_phone) then
    raise exception 'این شماره موبایل قبلاً برای یک حساب ثبت شده است.' using errcode = '23505';
  end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    raw_app_meta_data, raw_user_meta_data, is_super_admin, created_at, updated_at
  ) values (
    '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', email_addr,
    crypt(p_password, gen_salt('bf')), now(), '', '', '', '',
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, false, now(), now()
  );
  insert into auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
  values (
    gen_random_uuid(), uid,
    jsonb_build_object('sub', uid::text, 'email', email_addr, 'email_verified', true),
    'email', uid::text, now(), now(), now()
  );
  return uid;
end;
$$;
revoke all on function public._create_login_user(text, text) from public, anon, authenticated;

-- ------------------------------------------------------------------------------
-- اولین مدیر کل (شما). فقط وقتی هنوز هیچ مدیر کلی وجود ندارد کار می‌کند.
-- اجرا در SQL Editor:  select public.bootstrap_super_admin('09...', 'رمز-شما', 'نام شما');
-- ------------------------------------------------------------------------------
create or replace function public.bootstrap_super_admin(p_phone text, p_password text, p_name text)
returns text language plpgsql volatile security definer set search_path = public as $$
declare
  uid uuid;
begin
  if exists (select 1 from public.profiles where role = 'super_admin') then
    raise exception 'مدیر کل از قبل وجود دارد. برای حساب‌های بعدی از داخل برنامه استفاده کنید.';
  end if;
  uid := public._create_login_user(p_phone, p_password);
  insert into public.profiles (id, role, salon_id, full_name, phone, active)
  values (uid, 'super_admin', null, coalesce(p_name, ''), public.normalize_iran_phone(p_phone), true);
  return 'حساب مدیر کل ساخته شد. حالا با همین موبایل و رمز وارد برنامه شوید.';
end;
$$;
-- فقط از SQL Editor (نقش postgres) قابل اجراست، نه از برنامه
revoke all on function public.bootstrap_super_admin(text, text, text) from public, anon, authenticated;

-- ------------------------------------------------------------------------------
-- ساخت سالن + حساب مدیر سالن
-- ------------------------------------------------------------------------------
create or replace function public._insert_salon(
  p_name text, p_slug text, p_owner_phone text, p_plan_id text, p_extensions jsonb,
  p_quota jsonb, p_accent_color text, p_logo_url text, p_tagline text, p_address text,
  p_phone text, p_instagram text
)
returns public.salons language plpgsql volatile security definer set search_path = public as $$
declare
  v_slug text := regexp_replace(lower(trim(coalesce(p_slug, ''))), '[^a-z0-9-]', '-', 'g');
  s public.salons;
begin
  if trim(coalesce(p_name, '')) = '' or v_slug = '' then
    raise exception 'نام سالن و آدرس اختصاصی (slug) الزامی است.' using errcode = '22023';
  end if;
  if v_slug !~ '^[a-z0-9][a-z0-9-]{1,39}$' then
    raise exception 'آدرس اختصاصی فقط حروف انگلیسی کوچک، عدد و خط تیره (۲ تا ۴۰ حرف).' using errcode = '22023';
  end if;
  if exists (select 1 from public.salons where salons.slug = v_slug) then
    raise exception 'این آدرس اختصاصی (slug) قبلاً ثبت شده است.' using errcode = '23505';
  end if;
  insert into public.salons (
    slug, name, tagline, address, phone, instagram, owner_phone, plan_id, active,
    logo_url, accent_color, extensions, quota
  ) values (
    v_slug, left(trim(p_name), 120), coalesce(nullif(trim(p_tagline), ''), 'زیبایی و نظم در کنار هم'),
    coalesce(trim(p_address), ''), coalesce(nullif(trim(p_phone), ''), public.normalize_iran_phone(p_owner_phone)),
    regexp_replace(coalesce(trim(p_instagram), ''), '^@', ''),
    public.normalize_iran_phone(p_owner_phone), coalesce(p_plan_id, 'starter'), true,
    coalesce(p_logo_url, ''),
    case when p_accent_color ~ '^#[0-9A-Fa-f]{6}$' then p_accent_color else '#18181B' end,
    coalesce(p_extensions, '{}'::jsonb), coalesce(p_quota, '{}'::jsonb)
  ) returning * into s;
  return s;
end;
$$;
revoke all on function public._insert_salon(text, text, text, text, jsonb, jsonb, text, text, text, text, text, text) from public, anon, authenticated;

create or replace function public.admin_create_salon(
  p_name text, p_slug text, p_owner_phone text, p_owner_password text, p_owner_name text,
  p_plan_id text, p_extensions jsonb, p_quota jsonb, p_accent_color text, p_logo_url text default ''
)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  s public.salons;
  uid uuid;
begin
  if not public.is_super_admin() then
    raise exception 'فقط مدیر کل می‌تواند سالن بسازد.' using errcode = '42501';
  end if;
  s := public._insert_salon(p_name, p_slug, p_owner_phone, p_plan_id, p_extensions, p_quota,
                            p_accent_color, p_logo_url, null, null, null, null);
  uid := public._create_login_user(p_owner_phone, p_owner_password);
  insert into public.profiles (id, role, salon_id, full_name, phone, active)
  values (uid, 'salon_admin', s.id, coalesce(nullif(trim(p_owner_name), ''), 'مدیر ' || s.name),
          public.normalize_iran_phone(p_owner_phone), true);
  return jsonb_build_object('salonId', s.id, 'slug', s.slug, 'ownerUserId', uid);
end;
$$;

-- ------------------------------------------------------------------------------
-- بررسی سفارش
-- ------------------------------------------------------------------------------
create or replace function public.admin_review_order(p_order_id uuid, p_action text, p_owner_password text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  o public.orders;
  s public.salons;
  uid uuid;
begin
  if not public.is_super_admin() then
    raise exception 'فقط مدیر کل سفارش‌ها را بررسی می‌کند.' using errcode = '42501';
  end if;
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'سفارش یافت نشد.' using errcode = 'P0002';
  end if;
  if o.status <> 'pending' then
    raise exception 'این سفارش قبلاً بررسی شده است.' using errcode = 'P0001';
  end if;

  if p_action = 'reject' then
    update public.orders set status = 'rejected', reviewed_at = now(), reviewed_by = auth.uid()
      where id = o.id returning * into o;
    return public.order_json(o);
  elsif p_action = 'approve' then
    s := public._insert_salon(o.salon_name, o.salon_slug, o.owner_phone, o.plan_id, o.extensions,
                              o.quota, o.accent_color, '', null, null, null, null);
    uid := public._create_login_user(o.owner_phone, p_owner_password);
    insert into public.profiles (id, role, salon_id, full_name, phone, active)
    values (uid, 'salon_admin', s.id, 'مدیر ' || s.name, o.owner_phone, true);
    update public.orders set status = 'approved', reviewed_at = now(), reviewed_by = auth.uid(), salon_id = s.id
      where id = o.id returning * into o;
    return public.order_json(o);
  end if;
  raise exception 'عملیات نامعتبر است.' using errcode = '22023';
end;
$$;

-- ------------------------------------------------------------------------------
-- مدیریت کاربران
-- ------------------------------------------------------------------------------
create or replace function public.admin_set_user_password(p_user_id uuid, p_password text)
returns void language plpgsql volatile security definer set search_path = public, auth, extensions as $$
begin
  if not public.is_super_admin() then
    raise exception 'فقط مدیر کل می‌تواند رمز را تغییر دهد.' using errcode = '42501';
  end if;
  if length(coalesce(p_password, '')) < 6 then
    raise exception 'رمز عبور باید حداقل ۶ کاراکتر باشد.' using errcode = '22023';
  end if;
  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf')), updated_at = now()
    where id = p_user_id;
  if not found then
    raise exception 'کاربر یافت نشد.' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.admin_set_user_active(p_user_id uuid, p_active boolean)
returns void language plpgsql volatile security definer set search_path = public, auth as $$
begin
  if not public.is_super_admin() then
    raise exception 'فقط مدیر کل می‌تواند کاربر را فعال/غیرفعال کند.' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() and not p_active then
    raise exception 'نمی‌توانید حساب خودتان را غیرفعال کنید.' using errcode = 'P0001';
  end if;
  update public.profiles set active = p_active where id = p_user_id;
  if not found then
    raise exception 'کاربر یافت نشد.' using errcode = 'P0002';
  end if;
  -- کاربر غیرفعال حتی با رمز درست هم نمی‌تواند وارد شود
  update auth.users set banned_until = case when p_active then null else 'infinity'::timestamptz end
    where id = p_user_id;
end;
$$;

-- ------------------------------------------------------------------------------
-- پلن / اکستنشن / سهمیه / فعال‌بودن سالن
-- ------------------------------------------------------------------------------
create or replace function public.admin_update_salon_plan(
  p_salon_id uuid, p_plan_id text default null, p_extensions jsonb default null,
  p_quota jsonb default null, p_active boolean default null
)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.is_super_admin() then
    raise exception 'فقط مدیر کل می‌تواند پلن سالن را تغییر دهد.' using errcode = '42501';
  end if;
  update public.salons set
    plan_id = coalesce(p_plan_id, plan_id),
    extensions = case when p_extensions is null then extensions else extensions || p_extensions end,
    quota = case when p_quota is null then quota else quota || p_quota end,
    active = coalesce(p_active, active)
  where id = p_salon_id;
  if not found then
    raise exception 'سالن یافت نشد.' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.admin_delete_salon(p_salon_id uuid)
returns void language plpgsql volatile security definer set search_path = public, auth as $$
declare
  owner_ids uuid[];
begin
  if not public.is_super_admin() then
    raise exception 'فقط مدیر کل می‌تواند سالن را حذف کند.' using errcode = '42501';
  end if;
  select coalesce(array_agg(id), '{}') into owner_ids from public.profiles where salon_id = p_salon_id;
  delete from public.salons where id = p_salon_id;  -- نوبت‌ها، خدمات، ... هم پاک می‌شوند
  delete from auth.users where id = any (owner_ids);
end;
$$;

-- ------------------------------------------------------------------------------
-- نمای کلی مدیر کل
-- ------------------------------------------------------------------------------
create or replace function public.admin_platform_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  month_start date := date_trunc('month', public.tehran_now())::date;
begin
  if not public.is_super_admin() then
    raise exception 'دسترسی ندارید.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id, 'slug', s.slug, 'name', s.name, 'tagline', s.tagline, 'address', s.address,
      'phone', s.phone, 'instagram', s.instagram, 'ownerPhone', s.owner_phone, 'planId', s.plan_id,
      'active', s.active,
      'branding', jsonb_build_object('logoUrl', s.logo_url, 'accentColor', s.accent_color),
      'extensions', s.extensions, 'quota', s.quota, 'slotIntervalMinutes', s.slot_interval_minutes,
      'createdAt', s.created_at,
      'owner', (select jsonb_build_object('userId', p.id, 'name', p.full_name, 'phone', p.phone, 'active', p.active)
                from public.profiles p where p.salon_id = s.id order by p.created_at limit 1),
      'stats', jsonb_build_object(
        'usedThisMonth', (select count(*) from public.appointments a
                          where a.salon_id = s.id and a.status <> 'cancelled'
                            and a.appt_date >= month_start and a.appt_date < month_start + interval '1 month'),
        'staffCount', (select count(*) from public.staff t where t.salon_id = s.id and t.active),
        'serviceCount', (select count(*) from public.services v where v.salon_id = s.id and v.active)
      )
    ) order by s.created_at desc)
    from public.salons s
  ), '[]'::jsonb);
end;
$$;

-- ------------------------------------------------------------------------------
-- خروجی پشتیبان (JSON)
-- ------------------------------------------------------------------------------
create or replace function public.export_backup()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  scope uuid;
  everything boolean := public.is_super_admin();
begin
  scope := public.my_salon_id();
  if not everything and scope is null then
    raise exception 'دسترسی ندارید.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'app', 'salonyar',
    'exportedAt', now(),
    'scope', case when everything then 'platform' else 'salon' end,
    'salons', coalesce((select jsonb_agg(to_jsonb(x)) from public.salons x where everything or x.id = scope), '[]'),
    'staff', coalesce((select jsonb_agg(to_jsonb(x)) from public.staff x where everything or x.salon_id = scope), '[]'),
    'services', coalesce((select jsonb_agg(to_jsonb(x)) from public.services x where everything or x.salon_id = scope), '[]'),
    'appointments', coalesce((select jsonb_agg(to_jsonb(x)) from public.appointments x where everything or x.salon_id = scope), '[]'),
    'customers', coalesce((select jsonb_agg(to_jsonb(x)) from public.customers x where everything or x.salon_id = scope), '[]'),
    'portfolio', coalesce((select jsonb_agg(to_jsonb(x)) from public.portfolio x where everything or x.salon_id = scope), '[]'),
    'profiles', coalesce((select jsonb_agg(to_jsonb(x)) from public.profiles x where everything or x.salon_id = scope), '[]'),
    'orders', case when everything then coalesce((select jsonb_agg(to_jsonb(x)) from public.orders x), '[]') else '[]'::jsonb end,
    'platformSettings', case when everything then (select to_jsonb(x) from public.platform_settings x where id = 1) else null end
  );
end;
$$;

-- ------------------------------------------------------------------------------
-- مجوزها
-- ------------------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'public.admin_create_salon(text, text, text, text, text, text, jsonb, jsonb, text, text)',
    'public.admin_review_order(uuid, text, text)',
    'public.admin_set_user_password(uuid, text)',
    'public.admin_set_user_active(uuid, boolean)',
    'public.admin_update_salon_plan(uuid, text, jsonb, jsonb, boolean)',
    'public.admin_delete_salon(uuid)',
    'public.admin_platform_overview()',
    'public.export_backup()'
  ] loop
    execute 'revoke all on function ' || f || ' from public, anon';
    execute 'grant execute on function ' || f || ' to authenticated';
  end loop;
end $$;


-- >>>>>>>>>> 005_storage_realtime_errors.sql
-- ==============================================================================
-- سالن‌یار | مایگریشن ۰۰۵: عکس‌ها، همگام‌سازی زنده، گزارش خطا و نسخه‌ی سرور
--
-- چه می‌کند:
--   • سطل عکس «salon-media»: همه می‌بینند؛ هر سالن فقط در پوشه‌ی خودش آپلود/حذف
--     می‌کند؛ حداکثر ۲ مگابایت؛ فقط عکس.
--   • همگام‌سازی زنده (Realtime) برای نوبت‌ها و سفارش‌ها
--   • جدول client_error_reports برای گزارش خودکار خطاهای برنامه
--   • تابع salonyar_schema_version تا برنامه بفهمد کدام فایل SQL اجرا نشده
--
-- ایمنی: هیچ داده‌ای پاک یا عوض نمی‌شود. چندبار اجرا شدنش بی‌ضرر است.
-- پیش‌نیاز: ۰۰۱ تا ۰۰۴
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- سطل عکس
-- ------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('salon-media', 'salon-media', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- مسیر فایل‌ها: <شناسه‌ی سالن>/<نام فایل>
drop policy if exists "salon media public read" on storage.objects;
create policy "salon media public read" on storage.objects
  for select to anon, authenticated using (bucket_id = 'salon-media');

drop policy if exists "salon media upload own folder" on storage.objects;
create policy "salon media upload own folder" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'salon-media'
    and (public.is_super_admin() or (storage.foldername(name))[1] = public.my_salon_id()::text)
  );

drop policy if exists "salon media update own folder" on storage.objects;
create policy "salon media update own folder" on storage.objects
  for update to authenticated using (
    bucket_id = 'salon-media'
    and (public.is_super_admin() or (storage.foldername(name))[1] = public.my_salon_id()::text)
  );

drop policy if exists "salon media delete own folder" on storage.objects;
create policy "salon media delete own folder" on storage.objects
  for delete to authenticated using (
    bucket_id = 'salon-media'
    and (public.is_super_admin() or (storage.foldername(name))[1] = public.my_salon_id()::text)
  );

-- ------------------------------------------------------------------------------
-- همگام‌سازی زنده
-- ------------------------------------------------------------------------------
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['appointments', 'orders', 'salons', 'services', 'staff'] loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

-- ------------------------------------------------------------------------------
-- گزارش خطاهای برنامه
-- ------------------------------------------------------------------------------
create table if not exists public.client_error_reports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid(),
  salon_slug text,
  context text not null,
  message text not null,
  details jsonb not null default '{}'::jsonb,
  app_version text,
  user_agent text,
  page text,
  constraint client_error_reports_context_len check (char_length(context) <= 80),
  constraint client_error_reports_message_len check (char_length(message) <= 2000),
  constraint client_error_reports_details_size check (pg_column_size(details) <= 8000),
  constraint client_error_reports_ua_len check (user_agent is null or char_length(user_agent) <= 400),
  constraint client_error_reports_page_len check (page is null or char_length(page) <= 300),
  constraint client_error_reports_slug_len check (salon_slug is null or char_length(salon_slug) <= 60)
);
create index if not exists client_error_reports_created_idx on public.client_error_reports (created_at desc);
alter table public.client_error_reports enable row level security;

-- ثبت گزارش از طریق تابع (حتی برای مشتری بدون ورود) با محدودیت تعداد
create or replace function public.report_client_error(
  p_context text, p_message text, p_details jsonb default '{}'::jsonb,
  p_app_version text default null, p_user_agent text default null, p_page text default null,
  p_salon_slug text default null
)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  -- جلوگیری از سیل گزارش: حداکثر ۵۰۰ گزارش در ساعت برای کل پلتفرم
  if (select count(*) from public.client_error_reports where created_at > now() - interval '1 hour') >= 500 then
    return;
  end if;
  insert into public.client_error_reports (context, message, details, app_version, user_agent, page, salon_slug)
  values (
    left(coalesce(p_context, 'unknown'), 80), left(coalesce(p_message, ''), 2000),
    case when pg_column_size(coalesce(p_details, '{}'::jsonb)) <= 8000 then coalesce(p_details, '{}'::jsonb) else '{}'::jsonb end,
    left(p_app_version, 40), left(p_user_agent, 400), left(p_page, 300), left(p_salon_slug, 60)
  );
end;
$$;
revoke all on function public.report_client_error(text, text, jsonb, text, text, text, text) from public;
grant execute on function public.report_client_error(text, text, jsonb, text, text, text, text) to anon, authenticated;

drop policy if exists "super admin reads error reports" on public.client_error_reports;
create policy "super admin reads error reports" on public.client_error_reports
  for select to authenticated using (public.is_super_admin());
drop policy if exists "super admin deletes error reports" on public.client_error_reports;
create policy "super admin deletes error reports" on public.client_error_reports
  for delete to authenticated using (public.is_super_admin());
revoke all on public.client_error_reports from anon, authenticated;
grant select, delete on public.client_error_reports to authenticated;

-- ------------------------------------------------------------------------------
-- نسخه‌ی سرور. هر مایگریشن جدید این عدد را بالا می‌برد و در
-- src/lib/backend/schemaVersion.ts هم همان عدد ثبت می‌شود.
-- ------------------------------------------------------------------------------
create or replace function public.salonyar_schema_version()
returns integer language sql immutable as $$ select 5 $$;
grant execute on function public.salonyar_schema_version() to anon, authenticated;


-- >>>>>>>>>> 006_password_digits.sql
-- ==============================================================================
-- سالن‌یار | مایگریشن ۰۰۶: یکسان‌سازی اعداد فارسی در رمز عبور
--
-- چرا: برنامه هنگام ورود، اعداد فارسی رمز (۱۲۳) را به انگلیسی (123) تبدیل
-- می‌کند، ولی هنگام ساختن حساب در SQL این تبدیل انجام نمی‌شد. پس اگر رمز با
-- صفحه‌کلید فارسی تایپ شده بود، ورود «رمز اشتباه» می‌داد. از این به بعد هر جا رمز
-- ساخته یا عوض می‌شود، اعداد فارسی/عربی به انگلیسی تبدیل می‌شوند.
--
-- و: تابع owner_reset_password برای وقتی که رمز مدیر کل فراموش شده یا کار
-- نمی‌کند. فقط از SQL Editor (صاحب پروژه) قابل اجراست، نه از برنامه:
--   select public.owner_reset_password('09xxxxxxxxx', 'رمز-جدید');
--
-- ایمنی: فقط تابع می‌سازد/جایگزین می‌کند. هیچ داده‌ای پاک نمی‌شود.
-- چندبار اجرا شدنش بی‌ضرر است. پیش‌نیاز: ۰۰۱ تا ۰۰۵
-- ==============================================================================

create or replace function public.normalize_digits(raw text)
returns text language sql immutable as $$
  select translate(coalesce(raw, ''), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789');
$$;

create or replace function public._create_login_user(p_phone text, p_password text)
returns uuid language plpgsql volatile security definer set search_path = public, auth, extensions as $$
declare
  v_phone text := public.normalize_iran_phone(p_phone);
  v_password text := public.normalize_digits(p_password);
  email_addr text;
  uid uuid := gen_random_uuid();
begin
  if v_phone !~ '^09[0-9]{9}$' then
    raise exception 'شماره موبایل معتبر نیست (مثال: 09123456789).' using errcode = '22023';
  end if;
  if length(v_password) < 6 then
    raise exception 'رمز عبور باید حداقل ۶ کاراکتر باشد.' using errcode = '22023';
  end if;
  email_addr := v_phone || '@salonyar.ir';
  if exists (select 1 from auth.users where email = email_addr)
     or exists (select 1 from public.profiles where profiles.phone = v_phone) then
    raise exception 'این شماره موبایل قبلاً برای یک حساب ثبت شده است.' using errcode = '23505';
  end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    raw_app_meta_data, raw_user_meta_data, is_super_admin, created_at, updated_at
  ) values (
    '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', email_addr,
    crypt(v_password, gen_salt('bf')), now(), '', '', '', '',
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, false, now(), now()
  );
  insert into auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
  values (
    gen_random_uuid(), uid,
    jsonb_build_object('sub', uid::text, 'email', email_addr, 'email_verified', true),
    'email', uid::text, now(), now(), now()
  );
  return uid;
end;
$$;
revoke all on function public._create_login_user(text, text) from public, anon, authenticated;

create or replace function public.admin_set_user_password(p_user_id uuid, p_password text)
returns void language plpgsql volatile security definer set search_path = public, auth, extensions as $$
declare
  v_password text := public.normalize_digits(p_password);
begin
  if not public.is_super_admin() then
    raise exception 'فقط مدیر کل می‌تواند رمز را تغییر دهد.' using errcode = '42501';
  end if;
  if length(v_password) < 6 then
    raise exception 'رمز عبور باید حداقل ۶ کاراکتر باشد.' using errcode = '22023';
  end if;
  update auth.users set encrypted_password = crypt(v_password, gen_salt('bf')), updated_at = now()
    where id = p_user_id;
  if not found then
    raise exception 'کاربر یافت نشد.' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.admin_set_user_password(uuid, text) from public, anon;
grant execute on function public.admin_set_user_password(uuid, text) to authenticated;

-- تغییر رمز هر حسابی با شماره موبایل — فقط از SQL Editor
create or replace function public.owner_reset_password(p_phone text, p_password text)
returns text language plpgsql volatile security definer set search_path = public, auth, extensions as $$
declare
  v_phone text := public.normalize_iran_phone(p_phone);
  v_password text := public.normalize_digits(p_password);
begin
  if length(v_password) < 6 then
    raise exception 'رمز عبور باید حداقل ۶ کاراکتر باشد.';
  end if;
  update auth.users set encrypted_password = crypt(v_password, gen_salt('bf')), updated_at = now(),
                        banned_until = null
    where email = v_phone || '@salonyar.ir';
  if not found then
    raise exception 'حسابی با این شماره پیدا نشد.';
  end if;
  update public.profiles set active = true where phone = v_phone;
  return 'رمز عوض شد. حالا با همین موبایل و رمز جدید وارد برنامه شوید.';
end;
$$;
revoke all on function public.owner_reset_password(text, text) from public, anon, authenticated;

create or replace function public.salonyar_schema_version()
returns integer language sql immutable as $$ select 6 $$;
grant execute on function public.salonyar_schema_version() to anon, authenticated;


-- >>>>>>>>>> 007_jalali_month_quota.sql
-- ==============================================================================
-- سالن‌یار — مایگریشن ۷: سهمیه‌ی ماهانه بر اساس ماه شمسی
-- قبلاً «نوبت‌های این ماه» با ماه میلادی شمرده می‌شد؛ حالا با ماه شمسی (فروردین، اردیبهشت، …).
-- این فایل را می‌شود چند بار اجرا کرد (به داده‌ها دست نمی‌زند، فقط تابع‌ها را به‌روز می‌کند).
-- ==============================================================================

-- اولین روز ماه شمسی‌ای که تاریخ d در آن است (به‌صورت تاریخ میلادی)
-- همان الگوریتم src/lib/jalali.ts
create or replace function public.jalali_month_start(d date)
returns date language plpgsql immutable set search_path = public as $$
declare
  gy integer := extract(year from d)::integer;
  gm integer := extract(month from d)::integer;
  gd integer := extract(day from d)::integer;
  g_d_m integer[] := array[0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  gy2 integer;
  days integer;
  jd integer;
begin
  if d is null then
    return null;
  end if;
  gy2 := case when gm > 2 then gy + 1 else gy end;
  days := 355666 + 365 * gy + (gy2 + 3) / 4 - (gy2 + 99) / 100 + (gy2 + 399) / 400 + gd + g_d_m[gm];
  days := days % 12053;
  days := days % 1461;
  if days > 365 then
    days := (days - 1) % 365;
  end if;
  if days < 186 then
    jd := 1 + days % 31;
  else
    jd := 1 + (days - 186) % 30;
  end if;
  return d - (jd - 1);
end;
$$;
grant execute on function public.jalali_month_start(date) to anon, authenticated;

-- ثبت نوبت: سقف ماهانه با ماه شمسی
create or replace function public.book_appointment(
  p_slug text,
  p_customer_name text,
  p_customer_phone text,
  p_service_id uuid,
  p_staff_id text,           -- شناسه‌ی متخصص یا 'any'
  p_date date,
  p_time time,
  p_notes text default '',
  p_source text default 'online'
)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  s public.salons;
  v public.services;
  v_phone text := public.normalize_iran_phone(p_customer_phone);
  cust_name text := left(trim(coalesce(p_customer_name, '')), 80);
  max_monthly integer;
  used_monthly integer;
  chosen uuid;
  cand record;
  v_code text;
  a public.appointments;
  start_ts timestamp := p_date + p_time;
  end_ts timestamp;
  active_online integer;
begin
  if p_source not in ('online', 'notebook') then
    raise exception 'منبع نوبت نامعتبر است.' using errcode = '22023';
  end if;

  select * into s from public.salons where slug = lower(trim(p_slug));
  if not found or not s.active then
    raise exception 'این سالن فعال نیست.' using errcode = 'P0002';
  end if;

  if p_source = 'notebook' then
    if not public.can_manage_salon(s.id) then
      raise exception 'فقط مدیر همین سالن می‌تواند در دفتر نوبت ثبت کند.' using errcode = '42501';
    end if;
  else
    if not coalesce((s.extensions ->> 'online_booking')::boolean, false) then
      raise exception 'رزرو آنلاین برای این سالن فعال نیست.' using errcode = '42501';
    end if;
    if start_ts <= public.tehran_now() + interval '15 minutes' then
      raise exception 'این ساعت گذشته است؛ لطفاً ساعت دیگری انتخاب کنید.' using errcode = '22023';
    end if;
    if p_date > public.tehran_now()::date + 62 then
      raise exception 'رزرو فقط تا دو ماه آینده ممکن است.' using errcode = '22023';
    end if;
  end if;

  if cust_name = '' or p_service_id is null or p_date is null or p_time is null then
    raise exception 'لطفاً تمام فیلدهای ضروری را تکمیل کنید.' using errcode = '22023';
  end if;
  if v_phone !~ '^09[0-9]{9}$' then
    raise exception 'شماره موبایل معتبر نیست (مثال: 09123456789).' using errcode = '22023';
  end if;

  select * into v from public.services where id = p_service_id and salon_id = s.id and active;
  if not found then
    raise exception 'خدمت انتخاب‌شده معتبر نیست.' using errcode = '22023';
  end if;
  end_ts := start_ts + make_interval(mins => v.duration_minutes);

  -- از اینجا به بعد ثبت‌های هم‌زمان همین سالن پشت سر هم اجرا می‌شوند
  perform pg_advisory_xact_lock(hashtext('book:' || s.id::text));

  -- سقف ماهانه‌ی نوبت (ماه شمسیِ تاریخ نوبت)
  max_monthly := coalesce((s.quota ->> 'maxMonthlyBookings')::integer, 0);
  if max_monthly > 0 then
    select count(*) into used_monthly from public.appointments
      where salon_id = s.id and status <> 'cancelled'
        and appt_date >= public.jalali_month_start(p_date)
        and appt_date < public.jalali_month_start(public.jalali_month_start(p_date) + 31);
    if used_monthly >= max_monthly then
      raise exception 'سقف نوبت ماهانه این سالن (% نوبت) تکمیل شده است. برای ثبت نوبت بیشتر، سهمیه باید از سیستم مادر افزایش یابد.', max_monthly
        using errcode = 'P0001';
    end if;
  end if;

  -- جلوگیری از رزرو انبوه با یک شماره
  if p_source = 'online' then
    select count(*) into active_online from public.appointments
      where salon_id = s.id and customer_phone = v_phone and source = 'online'
        and status in ('pending', 'confirmed') and appt_date >= public.tehran_now()::date;
    if active_online >= 3 then
      raise exception 'با این شماره ۳ نوبت فعال در این سالن دارید. برای نوبت بیشتر با سالن تماس بگیرید.' using errcode = 'P0001';
    end if;
  end if;

  -- انتخاب متخصص: مشخص یا اولین متخصص آزاد
  for cand in
    select t.id from public.staff t
    where t.salon_id = s.id and t.active and t.id = any (v.staff_ids)
      and (p_staff_id = 'any' or t.id::text = p_staff_id)
    order by t.created_at
  loop
    if exists (
      select 1 from public.staff t where t.id = cand.id
        and extract(dow from p_date)::smallint = any (t.work_days)
        and p_time >= t.start_time
        and p_time + make_interval(mins => v.duration_minutes) <= t.end_time
        and p_time + make_interval(mins => v.duration_minutes) > p_time
    ) and not exists (
      select 1 from public.appointments x
      where x.staff_id = cand.id and x.status <> 'cancelled'
        and tsrange(x.appt_date + x.appt_time, x.appt_date + x.appt_time + make_interval(mins => x.duration_minutes))
            && tsrange(start_ts, end_ts)
    ) then
      chosen := cand.id;
      exit;
    end if;
  end loop;

  if chosen is null then
    if not exists (
      select 1 from public.staff t where t.salon_id = s.id and t.active and t.id = any (v.staff_ids)
        and (p_staff_id = 'any' or t.id::text = p_staff_id)
    ) then
      raise exception 'این متخصص برای انجام خدمت انتخاب‌شده تعریف نشده است.' using errcode = '22023';
    end if;
    raise exception 'این ساعت خارج از ساعت کاری یا قبلاً رزرو شده است؛ لطفاً ساعت دیگری انتخاب کنید.' using errcode = 'P0001';
  end if;

  loop
    v_code := 'SN-' || lpad((floor(random() * 1000000))::integer::text, 6, '0');
    exit when not exists (select 1 from public.appointments where tracking_code = v_code);
  end loop;

  insert into public.appointments (
    salon_id, tracking_code, customer_name, customer_phone, service_id, staff_id,
    appt_date, appt_time, duration_minutes, price_snapshot, source, status, notes
  ) values (
    s.id, v_code, cust_name, v_phone, v.id, chosen,
    p_date, p_time, v.duration_minutes, v.price, p_source,
    case when p_source = 'notebook' then 'confirmed' else 'pending' end,
    left(trim(coalesce(p_notes, '')), 500)
  ) returning * into a;

  if coalesce((s.extensions ->> 'customer_directory')::boolean, false) then
    insert into public.customers (salon_id, name, phone)
    values (s.id, cust_name, v_phone)
    on conflict (salon_id, phone) do update set name = excluded.name, updated_at = now();
  end if;

  return public.appointment_json(a);
end;
$$;

-- نمای کلی مدیر کل: «نوبت‌های این ماه» با ماه شمسی
create or replace function public.admin_platform_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  month_start date := public.jalali_month_start(public.tehran_now()::date);  -- اول ماه شمسی جاری
  next_month date := public.jalali_month_start(public.jalali_month_start(public.tehran_now()::date) + 31);
begin
  if not public.is_super_admin() then
    raise exception 'دسترسی ندارید.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id, 'slug', s.slug, 'name', s.name, 'tagline', s.tagline, 'address', s.address,
      'phone', s.phone, 'instagram', s.instagram, 'ownerPhone', s.owner_phone, 'planId', s.plan_id,
      'active', s.active,
      'branding', jsonb_build_object('logoUrl', s.logo_url, 'accentColor', s.accent_color),
      'extensions', s.extensions, 'quota', s.quota, 'slotIntervalMinutes', s.slot_interval_minutes,
      'createdAt', s.created_at,
      'owner', (select jsonb_build_object('userId', p.id, 'name', p.full_name, 'phone', p.phone, 'active', p.active)
                from public.profiles p where p.salon_id = s.id order by p.created_at limit 1),
      'stats', jsonb_build_object(
        'usedThisMonth', (select count(*) from public.appointments a
                          where a.salon_id = s.id and a.status <> 'cancelled'
                            and a.appt_date >= month_start and a.appt_date < next_month),
        'staffCount', (select count(*) from public.staff t where t.salon_id = s.id and t.active),
        'serviceCount', (select count(*) from public.services v where v.salon_id = s.id and v.active)
      )
    ) order by s.created_at desc)
    from public.salons s
  ), '[]'::jsonb);
end;
$$;

create or replace function public.salonyar_schema_version()
returns integer language sql immutable as $$ select 7 $$;
grant execute on function public.salonyar_schema_version() to anon, authenticated;


-- >>>>>>>>>> 008_restore_guard.sql
-- ==============================================================================
-- سالن‌یار | مایگریشن ۰۰۸: برگرداندن نوبت لغوشده بدون تداخل
--
-- مشکل: مدیر سالن می‌توانست نوبتی را که لغو شده بود «برگرداند»، حتی اگر در این
-- فاصله همان ساعتِ همان متخصص به مشتری دیگری داده شده بود (دو نوبت روی هم) یا
-- سقف نوبت ماهانه‌ی سالن پر شده بود.
--
-- چه می‌کند: فقط تابع نگهبانِ «ویرایش نوبت» را جایگزین می‌کند. وقتی نوبتی از
-- «لغو شده» به وضعیت دیگری برمی‌گردد، اول بررسی می‌کند که با نوبت دیگری تداخل
-- نداشته باشد و سقف ماهانه پر نباشد.
--
-- ایمنی: هیچ جدول یا داده‌ای عوض یا پاک نمی‌شود. چندبار اجرا شدنش بی‌ضرر است.
-- در Supabase → SQL Editor کل فایل را یک‌جا اجرا کنید.
-- ==============================================================================

create or replace function public.guard_appointment_update()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  s public.salons;
  max_monthly integer;
  used_monthly integer;
begin
  -- برگرداندن نوبت لغوشده: نباید با نوبت دیگری روی هم بیفتد یا از سقف ماهانه رد شود
  if old.status = 'cancelled' and new.status <> 'cancelled' then
    perform pg_advisory_xact_lock(hashtext('book:' || new.salon_id::text));
    if new.staff_id is not null and exists (
      select 1 from public.appointments x
      where x.id <> new.id and x.staff_id = new.staff_id and x.status <> 'cancelled'
        and tsrange(x.appt_date + x.appt_time, x.appt_date + x.appt_time + make_interval(mins => x.duration_minutes))
            && tsrange(new.appt_date + new.appt_time, new.appt_date + new.appt_time + make_interval(mins => new.duration_minutes))
    ) then
      raise exception 'این ساعت در این فاصله به نوبت دیگری داده شده؛ نوبت لغوشده را نمی‌شود برگرداند.' using errcode = 'P0001';
    end if;
    select * into s from public.salons where id = new.salon_id;
    max_monthly := coalesce((s.quota ->> 'maxMonthlyBookings')::integer, 0);
    if max_monthly > 0 then
      select count(*) into used_monthly from public.appointments
        where salon_id = new.salon_id and status <> 'cancelled' and id <> new.id
          and appt_date >= public.jalali_month_start(new.appt_date)
          and appt_date < public.jalali_month_start(public.jalali_month_start(new.appt_date) + 31);
      if used_monthly >= max_monthly then
        raise exception 'سقف نوبت ماهانه این سالن (% نوبت) پر است؛ نوبت لغوشده را نمی‌شود برگرداند.', max_monthly
          using errcode = 'P0001';
      end if;
    end if;
  end if;

  if public.is_super_admin() or auth.uid() is null then
    return new;
  end if;
  if new.salon_id <> old.salon_id or new.tracking_code <> old.tracking_code
     or new.customer_phone <> old.customer_phone or new.service_id is distinct from old.service_id
     or new.staff_id is distinct from old.staff_id or new.appt_date <> old.appt_date
     or new.appt_time <> old.appt_time or new.duration_minutes <> old.duration_minutes
     or new.price_snapshot <> old.price_snapshot or new.source <> old.source
     or new.created_at <> old.created_at then
    raise exception 'در نوبت ثبت‌شده فقط وضعیت و یادداشت قابل تغییر است.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.salonyar_schema_version()
returns integer language sql immutable as $$ select 8 $$;
grant execute on function public.salonyar_schema_version() to anon, authenticated;

