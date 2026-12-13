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
