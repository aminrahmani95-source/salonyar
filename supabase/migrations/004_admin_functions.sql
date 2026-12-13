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
