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
