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
