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
