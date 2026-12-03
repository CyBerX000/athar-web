-- أثر | ATHAR — قاعدة البيانات
-- شغّل هذا الملف مرة واحدة من Supabase ← SQL Editor

-- ملف المستخدم: بياناته المحفوظة بالعربية والإنجليزية، تُعاد في كل سيرة جديدة
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  cv jsonb,
  theme text check (theme in ('dark', 'light')),
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- كل نسخة (سيرة + رسالة لوظيفة) تُحفظ هنا
create table if not exists public.packages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entry text not null check (entry in ('ad', 'cv')),
  job_ad jsonb,
  src_lang text not null default 'ar' check (src_lang in ('ar', 'en')),
  source_path text,
  cv jsonb not null default '{}'::jsonb,
  review jsonb not null default '{"ok":{},"skipped":{},"trOk":false,"flags":{}}'::jsonb,
  docs jsonb,
  template text not null default 'modern',
  accent text not null default '#C9A24B',
  ats int,
  chats jsonb not null default '{"cv":[],"letter":[]}'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'review', 'ready')),
  downloaded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists packages_user_idx on public.packages (user_id, updated_at desc);

-- تحديث updated_at تلقائياً
create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
drop trigger if exists packages_touch on public.packages;
create trigger packages_touch before update on public.packages for each row execute function public.touch_updated_at();

-- إنشاء ملف المستخدم عند التسجيل
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name) values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- الصلاحيات: كل مستخدم يرى ويعدّل بياناته فقط
alter table public.profiles enable row level security;
alter table public.packages enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for all using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

drop policy if exists "own packages" on public.packages;
create policy "own packages" on public.packages for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- الملفات المرفوعة (السير، صور الإعلانات، ملفات المشاريع): مجلد لكل مستخدم
insert into storage.buckets (id, name, public) values ('uploads', 'uploads', false) on conflict (id) do nothing;

drop policy if exists "own uploads read" on storage.objects;
create policy "own uploads read" on storage.objects for select using (bucket_id = 'uploads' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "own uploads write" on storage.objects;
create policy "own uploads write" on storage.objects for insert with check (bucket_id = 'uploads' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "own uploads delete" on storage.objects;
create policy "own uploads delete" on storage.objects for delete using (bucket_id = 'uploads' and (storage.foldername(name))[1] = auth.uid()::text);

-- إضافة لاحقة: صورة الملف الشخصي (للمشاريع المنشأة قبلها)
alter table public.profiles add column if not exists avatar_path text;

-- حدود الاستخدام اليومية للذكاء الاصطناعي (لحماية الحصة المجانية)
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default (now() at time zone 'Asia/Riyadh')::date,
  kind text not null check (kind in ('extract', 'gen', 'chat')),
  count int not null default 0,
  primary key (user_id, day, kind)
);
alter table public.ai_usage enable row level security;
drop policy if exists "own usage read" on public.ai_usage;
create policy "own usage read" on public.ai_usage for select using ((select auth.uid()) = user_id);
create or replace function public.ai_bump(p_kind text, p_limit int) returns int
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); d date := (now() at time zone 'Asia/Riyadh')::date; n int;
begin
  if uid is null then return null; end if;
  insert into public.ai_usage (user_id, day, kind, count) values (uid, d, p_kind, 1)
  on conflict (user_id, day, kind) do update set count = ai_usage.count + 1 where ai_usage.count < p_limit
  returning count into n;
  return n;
end $$;
revoke execute on function public.ai_bump(text, int) from public, anon;
grant execute on function public.ai_bump(text, int) to authenticated;
