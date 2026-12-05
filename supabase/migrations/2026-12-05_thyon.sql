-- أثر | ATHAR — ثيون (مساعد الموقع) وصورة فريق أثر في المحادثات

-- حصة مساعد ثيون: نوع جديد في عدّاد الاستخدام للمسجّلين
alter table public.ai_usage drop constraint if exists ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check check (kind in ('extract', 'gen', 'chat', 'help'));

-- حصة الزوار (بدون حساب): مفتاح مُجزّأ من عنوان الشبكة، يُحسب من الخادم فقط
create table if not exists public.help_usage (
  key text not null,
  day date not null default (now() at time zone 'Asia/Riyadh')::date,
  count int not null default 0,
  primary key (key, day)
);
alter table public.help_usage enable row level security;

create or replace function public.help_bump(p_key text, p_limit int) returns int
language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Riyadh')::date; n int;
begin
  if p_key is null or char_length(p_key) < 16 then return null; end if;
  delete from public.help_usage where day < d - 2;
  insert into public.help_usage (key, day, count) values (p_key, d, 1)
  on conflict (key, day) do update set count = help_usage.count + 1 where help_usage.count < p_limit
  returning count into n;
  return n;
end $$;
revoke execute on function public.help_bump(text, int) from public;
grant execute on function public.help_bump(text, int) to anon, authenticated;

-- إعدادات عامة بسيطة (رابط صورة فريق أثر ورقم نسختها)
create table if not exists public.app_settings (key text primary key, value text, updated_at timestamptz not null default now());
alter table public.app_settings enable row level security;
drop policy if exists "public read settings" on public.app_settings;
create policy "public read settings" on public.app_settings for select to anon, authenticated using (true);

create or replace function public.admin_set_setting(p_key text, p_value text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.admin_guard();
  insert into public.app_settings (key, value) values (p_key, p_value)
    on conflict (key) do update set value = excluded.value, updated_at = now();
end $$;
revoke execute on function public.admin_set_setting(text, text) from public, anon;
grant execute on function public.admin_set_setting(text, text) to authenticated;

-- مخزن عام لصورة فريق أثر فقط (صور المستخدمين تبقى خاصة في uploads)
insert into storage.buckets (id, name, public) values ('public', 'public', true) on conflict (id) do nothing;
drop policy if exists "admin public write" on storage.objects;
create policy "admin public write" on storage.objects for insert to authenticated with check (bucket_id = 'public' and (select public.is_admin()));
drop policy if exists "admin public update" on storage.objects;
create policy "admin public update" on storage.objects for update to authenticated using (bucket_id = 'public' and (select public.is_admin()));
drop policy if exists "admin public delete" on storage.objects;
create policy "admin public delete" on storage.objects for delete to authenticated using (bucket_id = 'public' and (select public.is_admin()));

-- المحادثة: مسار صورة صاحبها (إن كان مسجّلاً) لعرضها لصاحبها وللإدارة
create or replace function public.thread_json(t public.threads, full_email boolean default false) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', t.id, 'token', t.token, 'name', t.name, 'kind', t.kind, 'status', t.status,
    'email', case when full_email then t.email else public.mask_email(t.email) end,
    'registered', t.user_id is not null,
    'user_avatar', (select p.avatar_path from public.profiles p where p.id = t.user_id and p.avatar_path not like 'data:%'),
    'created_at', t.created_at, 'last_message_at', t.last_message_at,
    'expires_at', case when t.user_id is null then t.last_message_at + interval '30 days' end,
    'admin_unread', t.admin_unread, 'user_unread', t.user_unread,
    'user_read_at', t.user_read_at, 'admin_read_at', t.admin_read_at,
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'sender', m.sender, 'body', m.body, 'at', m.created_at,
                                                              'react_user', m.react_user, 'react_admin', m.react_admin) order by m.created_at)
                          from public.thread_messages m where m.thread_id = t.id), '[]'::jsonb)
  );
$$;
revoke execute on function public.thread_json(public.threads, boolean) from public, anon, authenticated;
