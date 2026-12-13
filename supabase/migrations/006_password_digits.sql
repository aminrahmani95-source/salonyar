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
