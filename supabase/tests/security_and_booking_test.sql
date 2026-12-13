-- ==============================================================================
-- تست امنیت و رزرو سالن‌یار — فقط روی پایگاه‌داده‌ی آزمایشی محلی اجرا شود،
-- هرگز روی سرور واقعی! (داده‌ی ساختگی می‌سازد)
-- اجرا: psql -v ON_ERROR_STOP=1 -f supabase/tests/security_and_booking_test.sql
-- ==============================================================================
\set ON_ERROR_STOP 1

create or replace function pg_temp.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), false);
  if uid is null then execute 'set role anon'; else execute 'set role authenticated'; end if;
end $$;

create or replace function pg_temp.expect_error(stmt text, expected text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    if sqlerrm not like '%' || expected || '%' then
      raise exception 'WRONG ERROR for [%]: got [%], expected [%]', stmt, sqlerrm, expected;
    end if;
    raise notice 'ok (rejected): %', left(stmt, 70);
    return;
  end;
  raise exception 'EXPECTED FAILURE but succeeded: %', stmt;
end $$;

create or replace function pg_temp.check(cond boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(cond, false) then raise exception 'CHECK FAILED: %', label; end if;
  raise notice 'ok: %', label;
end $$;

-- تاریخ آزمایشی: دوشنبه‌ی آینده (روز کاری پیش‌فرض)
create temp table t_vars as
select (d + ((1 - extract(dow from d)::int + 7) % 7))::date as monday
from (select (now() at time zone 'Asia/Tehran')::date + 3 as d) x;
grant select on t_vars to anon, authenticated;

-- ۱) ساخت مدیر کل فقط یک بار
select public.bootstrap_super_admin('۰۹۱۲۰۰۰۰۰۰۰', 'super-secret', 'سپهر');
select pg_temp.expect_error($$select public.bootstrap_super_admin('09129999999', 'xxxxxxx', 'x')$$, 'از قبل وجود دارد');
create temp table t_ids as select
  (select id from public.profiles where role = 'super_admin') as super_id;
grant select, update on t_ids to anon, authenticated;
alter table t_ids add column salon_a uuid, add column admin_a uuid, add column salon_b uuid, add column admin_b uuid, add column service_a uuid;

-- مهمان نمی‌تواند تابع bootstrap یا توابع مدیر را صدا بزند
select pg_temp.as_user(null);
select pg_temp.expect_error($$select public.bootstrap_super_admin('09129999999', 'xxxxxxx', 'x')$$, 'permission denied');
select pg_temp.expect_error($$select public.admin_platform_overview()$$, 'permission denied');
select pg_temp.expect_error($$select * from public.salons$$, 'permission denied');
select pg_temp.expect_error($$select * from public.appointments$$, 'permission denied');
reset role;

-- ۲) مدیر کل دو سالن می‌سازد
select pg_temp.as_user((select super_id from t_ids));
update t_ids set salon_a = (public.admin_create_salon('سالن رز', 'rose', '09121111111', 'rose-pass', 'مدیر رز', 'pro',
  '{"online_booking":true,"customer_directory":true,"portfolio":true}', '{"maxMonthlyBookings":3,"maxStaff":2,"maxMonthlySms":0}', '#9F1239') ->> 'salonId')::uuid;
update t_ids set salon_b = (public.admin_create_salon('سالن نیلوفر', 'niloofar', '09122222222', 'nil-pass', 'مدیر نیلوفر', 'starter',
  '{"online_booking":false}', '{"maxMonthlyBookings":100,"maxStaff":2}', '#065F46') ->> 'salonId')::uuid;
select pg_temp.expect_error($$select public.admin_create_salon('x', 'rose', '09123333333', 'abcdefg', 'x', 'starter', '{}', '{}', '#000000')$$, 'قبلاً ثبت شده');
select pg_temp.expect_error($$select public.admin_create_salon('x', 'other', '09121111111', 'abcdefg', 'x', 'starter', '{}', '{}', '#000000')$$, 'قبلاً برای یک حساب');
select pg_temp.expect_error($$select public.admin_create_salon('x', 'short', '09124444444', '123', 'x', 'starter', '{}', '{}', '#000000')$$, 'حداقل ۶');
select pg_temp.check(jsonb_array_length(public.admin_platform_overview()) = 2, 'super admin sees 2 salons');
reset role;
update t_ids set admin_a = (select id from public.profiles where phone = '09121111111'),
                 admin_b = (select id from public.profiles where phone = '09122222222');
select pg_temp.check((select encrypted_password = crypt('rose-pass', encrypted_password) from auth.users where email = '09121111111@salonyar.ir'), 'owner password hashed correctly');
-- رمز با اعداد فارسی همان رمز با اعداد انگلیسی است (برنامه هنگام ورود تبدیل می‌کند)
select public.owner_reset_password('09121111111', 'رز۱۲۳۴۵۶');
select pg_temp.check((select encrypted_password = crypt('رز123456', encrypted_password) from auth.users where email = '09121111111@salonyar.ir'), 'Persian digits in password normalized');
select public.owner_reset_password('09121111111', 'rose-pass');
select pg_temp.as_user(null);
select pg_temp.expect_error($$select public.owner_reset_password('09121111111', 'hacked12')$$, 'permission denied');
reset role;

-- ۳) مدیر سالن A: متخصص، خدمت، سقف‌ها
select pg_temp.as_user((select admin_a from t_ids));
select pg_temp.check((select count(*) from public.salons) = 1, 'salon admin sees only own salon');
insert into public.staff (salon_id, name) select salon_a, 'سارا' from t_ids;
insert into public.staff (salon_id, name) select salon_a, 'مریم' from t_ids;
select pg_temp.expect_error($$insert into public.staff (salon_id, name) select salon_a, 'سوم' from t_ids$$, 'سقف تعداد متخصصین');
select pg_temp.expect_error($$insert into public.staff (salon_id, name) select salon_b, 'نفوذی' from t_ids$$, 'row-level security');
insert into public.services (salon_id, name, duration_minutes, price, staff_ids)
  select salon_a, 'کوتاهی', 60, 500000, array(select id from public.staff where salon_id = t_ids.salon_a order by created_at) from t_ids;
select pg_temp.expect_error($$update public.salons set plan_id = 'custom'$$, 'فقط با مدیر کل');
select pg_temp.expect_error($$update public.salons set quota = '{"maxMonthlyBookings":0}'$$, 'فقط با مدیر کل');
update public.salons set tagline = 'شعار جدید';
select pg_temp.check((select tagline from public.salons) = 'شعار جدید', 'salon admin can edit branding');
select pg_temp.expect_error($$select public.admin_update_salon_plan((select salon_a from t_ids), 'custom')$$, 'فقط مدیر کل');
select pg_temp.expect_error($$select public.admin_set_user_password((select admin_b from t_ids), 'hacked1')$$, 'فقط مدیر کل');
select pg_temp.expect_error($$select public.admin_review_order(gen_random_uuid(), 'approve', 'xxxxxx')$$, 'فقط مدیر کل');
select pg_temp.check((select count(*) from public.profiles) = 1, 'salon admin sees only own profile');
select pg_temp.check((select count(*) from public.orders) = 0, 'salon admin sees no orders');
reset role;
update t_ids set service_a = (select id from public.services where salon_id = t_ids.salon_a limit 1);

-- مدیر سالن B نمی‌تواند داده‌ی سالن A را ببیند یا عوض کند
select pg_temp.as_user((select admin_b from t_ids));
select pg_temp.check((select count(*) from public.staff) = 0, 'salon B sees no staff of A');
select pg_temp.expect_error($$insert into public.services (salon_id, name, staff_ids) select salon_b, 'x', array(select gen_random_uuid()) from t_ids$$, 'متعلق به این سالن نیست');
reset role;

-- ۴) رزرو آنلاین توسط مهمان
select pg_temp.as_user(null);
select pg_temp.check((public.get_public_salon('rose') -> 'salon' ->> 'ownerPhone') = '', 'public salon hides owner phone');
select pg_temp.check(public.get_public_salon('nope') is null, 'unknown slug returns null');
create temp table t_book as
select public.book_appointment('rose', 'مهسا', '۰۹۳۵۱۱۱۲۲۳۳',
  (select service_a from t_ids), 'any', (select monday from t_vars), '10:00', 'یادداشت', 'online') as j;
select pg_temp.check((select j ->> 'status' from t_book) = 'pending', 'online booking is pending');
select pg_temp.check((select j ->> 'customerPhone' from t_book) = '09351112233', 'phone normalized from Persian digits');
-- همان ساعت با «هر متخصص» به متخصص دوم می‌رود
create temp table t_book2 as
select public.book_appointment('rose', 'نگار', '09129876543',
  (select (j ->> 'serviceId')::uuid from t_book), 'any', (select monday from t_vars), '10:30', '', 'online') as j;
select pg_temp.check((select j ->> 'staffId' from t_book2) <> (select j ->> 'staffId' from t_book), 'second overlapping booking goes to other staff');
-- هر دو متخصص پر هستند
select pg_temp.expect_error($$select public.book_appointment('rose', 'x', '09120000011', (select (j ->> 'serviceId')::uuid from t_book), 'any', (select monday from t_vars), '10:15', '', 'online')$$, 'قبلاً رزرو شده');
-- خارج از ساعت کاری
select pg_temp.expect_error($$select public.book_appointment('rose', 'x', '09120000011', (select (j ->> 'serviceId')::uuid from t_book), 'any', (select monday from t_vars), '18:30', '', 'online')$$, 'خارج از ساعت کاری');
-- جمعه تعطیل است
select pg_temp.expect_error($$select public.book_appointment('rose', 'x', '09120000011', (select (j ->> 'serviceId')::uuid from t_book), 'any', (select monday from t_vars) + 4, '10:00', '', 'online')$$, 'خارج از ساعت کاری');
-- گذشته
select pg_temp.expect_error($$select public.book_appointment('rose', 'x', '09120000011', (select (j ->> 'serviceId')::uuid from t_book), 'any', (now() at time zone 'Asia/Tehran')::date - 1, '10:00', '', 'online')$$, 'گذشته');
-- مهمان نمی‌تواند در دفتر نوبت ثبت کند
select pg_temp.expect_error($$select public.book_appointment('rose', 'x', '09120000011', (select (j ->> 'serviceId')::uuid from t_book), 'any', (select monday from t_vars), '12:00', '', 'notebook')$$, 'فقط مدیر همین سالن');
-- سالن بدون رزرو آنلاین
select pg_temp.expect_error($$select public.book_appointment('niloofar', 'x', '09120000011', gen_random_uuid(), 'any', (select monday from t_vars), '12:00', '', 'online')$$, 'رزرو آنلاین برای این سالن فعال نیست');
-- شماره‌ی نامعتبر
select pg_temp.expect_error($$select public.book_appointment('rose', 'x', '0212222', (select (j ->> 'serviceId')::uuid from t_book), 'any', (select monday from t_vars), '12:00', '', 'online')$$, 'موبایل معتبر نیست');
-- اطلاعات شخصی در فهرست ساعت‌های پر نیست
select pg_temp.check(not (public.get_public_salon('rose')::text like '%09351112233%'), 'busy list has no phone numbers');
select pg_temp.check(jsonb_array_length(public.get_public_salon('rose') -> 'busy') = 2, 'busy list has 2 entries');
-- پیگیری فقط با کد + موبایل درست
select pg_temp.check(jsonb_array_length(public.track_appointments('rose', (select j ->> 'trackingCode' from t_book), '09129876543')) = 0, 'track with wrong phone returns nothing');
select pg_temp.check(jsonb_array_length(public.track_appointments('rose', (select j ->> 'trackingCode' from t_book), '09351112233')) = 1, 'track with code+phone works');
select pg_temp.expect_error($$select public.cancel_appointment_public('rose', (select j ->> 'trackingCode' from t_book), '09129876543', (select (j ->> 'id')::uuid from t_book))$$, 'درست نیست');
select pg_temp.expect_error($$select public.cancel_appointment_public('rose', (select j ->> 'trackingCode' from t_book), '09351112233', (select (j ->> 'id')::uuid from t_book2))$$, 'یافت نشد');
select pg_temp.check((public.cancel_appointment_public('rose', (select j ->> 'trackingCode' from t_book), '09351112233', (select (j ->> 'id')::uuid from t_book)) ->> 'status') = 'cancelled', 'customer cancels own booking');
reset role;

-- ۵) مدیر سالن: دفتر نوبت، تغییر وضعیت، سقف ماهانه
select pg_temp.as_user((select admin_a from t_ids));
select pg_temp.check(jsonb_typeof(public.book_appointment('rose', 'حضوری', '09127777777', (select service_a from t_ids), 'any', (select monday from t_vars), '14:00', '', 'notebook')) = 'object', 'salon admin notebook booking');
select pg_temp.check((select count(*) from public.customers) = 3, 'customer directory filled automatically');
select pg_temp.expect_error($$update public.appointments set appt_time = '15:00' where customer_name = 'حضوری'$$, 'permission denied');
update public.appointments set status = 'completed' where customer_name = 'حضوری';
select pg_temp.check((select status from public.appointments where customer_name = 'حضوری') = 'completed', 'salon admin changes status');
-- سقف ماهانه = ۳ نوبت غیرلغوشده (الان ۲ تا)
select public.book_appointment('rose', 'چهارم', '09127777778', (select service_a from t_ids), 'any', (select monday from t_vars), '16:00', '', 'notebook');
select pg_temp.expect_error($$select public.book_appointment('rose', 'پنجم', '09127777779', (select service_a from t_ids), 'any', (select monday from t_vars), '17:00', '', 'notebook')$$, 'سقف نوبت ماهانه');
select pg_temp.check((public.export_backup() ->> 'scope') = 'salon', 'salon admin backup is salon-scoped');
select pg_temp.check(jsonb_array_length(public.export_backup() -> 'salons') = 1, 'salon backup has only own salon');
select pg_temp.check(jsonb_array_length(public.export_backup() -> 'orders') = 0, 'salon backup excludes orders');
-- عکس فقط در پوشه‌ی خود سالن
insert into storage.objects (bucket_id, name) select 'salon-media', salon_a::text || '/logo.webp' from t_ids;
select pg_temp.expect_error($$insert into storage.objects (bucket_id, name) select 'salon-media', salon_b::text || '/x.webp' from t_ids$$, 'row-level security');
reset role;

-- مدیر سالن B نوبت‌های A را نمی‌بیند و نمی‌تواند عوض کند
select pg_temp.as_user((select admin_b from t_ids));
select pg_temp.check((select count(*) from public.appointments) = 0, 'salon B sees no appointments of A');
update public.appointments set status = 'cancelled';
reset role;
select pg_temp.check((select count(*) from public.appointments where status = 'cancelled') = 1, 'salon B update affected nothing');

-- ۶) سفارش خرید و تایید
select pg_temp.as_user(null);
create temp table t_order as select public.create_order('سالن مهتاب', 'Mahtab', '09125555555', '#6B21A8', 'growth',
  '{"online_booking":true,"hacker":true}', '{"maxMonthlyBookings":300}', '۱۲۳۴۵۶', '4321') as j;
grant select on t_order to authenticated;
select pg_temp.check((select (j ->> 'amountUsdSnapshot')::int from t_order) = 15, 'server computes growth price = 15 USD');
select pg_temp.check((select (j -> 'extensions') ? 'hacker' from t_order) = false, 'unknown extension keys dropped');
select pg_temp.check((select j ->> 'salonSlug' from t_order) = 'mahtab', 'slug lowercased');
select pg_temp.expect_error($$select public.create_order('x', 'mahtab', '09125555556', '#000000', 'starter', '{}', '{}', '99999', '')$$, 'قبلاً ثبت یا رزرو');
select pg_temp.expect_error($$select public.create_order('x', 'rose', '09125555556', '#000000', 'starter', '{}', '{}', '99999', '')$$, 'قبلاً ثبت یا رزرو');
select pg_temp.check(jsonb_array_length(public.track_order((select j ->> 'orderCode' from t_order), '09120000000')) = 0, 'order tracking needs right phone');
select pg_temp.check(jsonb_array_length(public.track_order((select j ->> 'orderCode' from t_order), '09125555555')) = 1, 'order tracking works');
select pg_temp.check(public.calc_order_price_usd('custom', '{"online_booking":true,"portfolio":true}', '{"maxMonthlyBookings":300,"maxMonthlySms":300}') = 8 + 5 + 2 + 5 + 3, 'custom price formula');
reset role;
select pg_temp.as_user((select super_id from t_ids));
select pg_temp.expect_error($$select public.admin_review_order((select (j ->> 'id')::uuid from t_order), 'approve', '12')$$, 'حداقل ۶');
select pg_temp.check((public.admin_review_order((select (j ->> 'id')::uuid from t_order), 'approve', 'mahtab-pass') ->> 'status') = 'approved', 'order approved');
select pg_temp.check(exists (select 1 from public.salons where slug = 'mahtab' and plan_id = 'growth'), 'salon created from order');
select pg_temp.check(exists (select 1 from public.profiles where phone = '09125555555' and role = 'salon_admin'), 'owner account created from order');
select pg_temp.expect_error($$select public.admin_review_order((select (j ->> 'id')::uuid from t_order), 'reject')$$, 'قبلاً بررسی');
-- غیرفعال کردن کاربر
select public.admin_set_user_active((select admin_b from t_ids), false);
select pg_temp.expect_error($$select public.admin_set_user_active((select super_id from t_ids), false)$$, 'حساب خودتان');
select public.admin_set_user_password((select admin_a from t_ids), 'new-rose-pass');
update public.platform_settings set usd_to_toman_rate = 400000;
select pg_temp.check((public.export_backup() ->> 'scope') = 'platform', 'super admin backup is full');
reset role;
select pg_temp.check((select banned_until is not null from auth.users where id = (select admin_b from t_ids)), 'deactivated user is banned from login');

select pg_temp.as_user((select admin_b from t_ids));
select pg_temp.check((select count(*) from public.salons) = 0, 'deactivated salon admin sees nothing');
update public.platform_settings set usd_to_toman_rate = 5000;
select pg_temp.check((select usd_to_toman_rate from public.platform_settings) = 400000, 'non-super-admin cannot change dollar rate');
reset role;

-- ۷) گزارش خطا: همه ثبت می‌کنند، فقط مدیر کل می‌خواند
select pg_temp.as_user(null);
select public.report_client_error('test', 'خطای آزمایشی', '{"a":1}', '1.0', 'UA', '/s/rose', 'rose');
select pg_temp.expect_error($$select * from public.client_error_reports$$, 'permission denied');
reset role;
select pg_temp.as_user((select super_id from t_ids));
select pg_temp.check((select count(*) from public.client_error_reports) = 1, 'super admin reads error reports');
select pg_temp.check(public.salonyar_schema_version() = 8, 'schema version 8');
-- حذف سالن، حساب مدیرش را هم پاک می‌کند
select public.admin_delete_salon((select salon_b from t_ids));
reset role;
select pg_temp.check(not exists (select 1 from auth.users where email = '09122222222@salonyar.ir'), 'deleted salon owner login removed');

-- ۸) قید پایگاه‌داده: حتی درج مستقیم هم نمی‌تواند تداخل بسازد
select pg_temp.expect_error($$insert into public.appointments (salon_id, tracking_code, customer_name, customer_phone, staff_id, appt_date, appt_time, duration_minutes, status)
  select salon_id, 'X-1', 'x', '09120000000', staff_id, appt_date, appt_time + interval '10 minutes', 30, 'confirmed'
  from public.appointments where status = 'pending' limit 1$$, 'appointments_no_staff_overlap');

-- ۹) ماه شمسی برای سهمیه (مایگریشن ۷)
select pg_temp.check(public.jalali_month_start('2026-12-13') = '2026-11-22', 'jalali: azar 1405 starts 2026-11-22');
select pg_temp.check(public.jalali_month_start('2025-03-21') = '2025-03-21', 'jalali: nowruz 1404');
select pg_temp.check(public.jalali_month_start('2025-03-20') = '2025-02-19', 'jalali: esfand 1403');
select pg_temp.check(public.jalali_month_start(date '2025-02-19' + 31) = '2025-03-21', 'jalali: leap esfand has 30 days');
select pg_temp.check(public.jalali_month_start(date '2026-02-20' + 31) = '2026-03-21', 'jalali: normal esfand has 29 days');

-- ۱۰) برگرداندن نوبت لغوشده (مایگریشن ۸)
reset role;
update public.salons set quota = jsonb_set(quota, '{maxMonthlyBookings}', '0') where id = (select salon_a from t_ids);
create temp table t_restore as select id, salon_id, staff_id, appt_date, appt_time, duration_minutes
  from public.appointments where salon_id = (select salon_a from t_ids) and status <> 'cancelled' and staff_id is not null limit 1;
update public.appointments set status = 'cancelled' where id = (select id from t_restore);
insert into public.appointments (salon_id, tracking_code, customer_name, customer_phone, staff_id, appt_date, appt_time, duration_minutes, status)
  select salon_id, 'X-RESTORE', 'جایگزین', '09120000001', staff_id, appt_date, appt_time, duration_minutes, 'confirmed' from t_restore;
select pg_temp.expect_error($$update public.appointments set status = 'confirmed' where id = (select id from t_restore)$$, 'نمی‌شود برگرداند');
delete from public.appointments where tracking_code = 'X-RESTORE';
update public.appointments set status = 'confirmed' where id = (select id from t_restore);
select pg_temp.check((select status from public.appointments where id = (select id from t_restore)) = 'confirmed', 'cancelled appointment restored when slot is free');
update public.salons set quota = jsonb_set(quota, '{maxMonthlyBookings}', '1') where id = (select salon_a from t_ids);
update public.appointments set status = 'cancelled' where id = (select id from t_restore);
select pg_temp.expect_error($$update public.appointments set status = 'confirmed' where id = (select id from t_restore)$$, 'سقف نوبت ماهانه');

\echo ALL TESTS PASSED
