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
