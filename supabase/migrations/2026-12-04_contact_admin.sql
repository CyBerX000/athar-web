-- أثر | ATHAR — التواصل ولوحة التحكم والحظر
-- كل الوصول يمر عبر دوال تتحقق من الصلاحية؛ الجداول مقفلة (RLS بدون سياسات مفتوحة)

-- ───────── الأدمن ─────────
create table if not exists public.app_admins (email text primary key);
alter table public.app_admins enable row level security;
insert into public.app_admins (email) values ('studionoreplay00@gmail.com') on conflict do nothing;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_admins a where a.email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ───────── الحظر ─────────
create table if not exists public.banned_emails (
  email text primary key,
  reason text,
  banned_at timestamptz not null default now()
);
alter table public.banned_emails enable row level security;

-- يمنع التسجيل (بكلمة مرور أو Google) أو تغيير البريد إلى بريد محظور
create or replace function public.block_banned_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.email is not null and exists (select 1 from public.banned_emails b where b.email = lower(new.email)) then
    raise exception 'banned_email' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.block_banned_email() from public, anon, authenticated;
drop trigger if exists block_banned_signup on auth.users;
create trigger block_banned_signup before insert or update of email on auth.users
  for each row execute function public.block_banned_email();

create or replace function public.is_email_banned(p_email text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.banned_emails b where b.email = lower(trim(p_email)));
$$;
revoke execute on function public.is_email_banned(text) from public;
grant execute on function public.is_email_banned(text) to anon, authenticated;

-- ───────── المحادثات ─────────
create table if not exists public.threads (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  user_id uuid references auth.users (id) on delete set null,
  email text not null,
  name text not null,
  kind text not null check (kind in ('question', 'problem', 'suggestion', 'other')),
  status text not null default 'open' check (status in ('open', 'closed', 'archived')),
  admin_unread boolean not null default true,
  user_unread boolean not null default false,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);
create index if not exists threads_user_idx on public.threads (user_id, last_message_at desc);
create index if not exists threads_email_idx on public.threads (lower(email), created_at desc);
create index if not exists threads_admin_idx on public.threads (status, last_message_at desc);
alter table public.threads enable row level security;

create table if not exists public.thread_messages (
  id bigint generated always as identity primary key,
  thread_id uuid not null references public.threads (id) on delete cascade,
  sender text not null check (sender in ('user', 'admin')),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists thread_messages_idx on public.thread_messages (thread_id, created_at);
alter table public.thread_messages enable row level security;

-- إخفاء البريد: s****@gmail.com
create or replace function public.mask_email(e text) returns text
language sql immutable set search_path = '' as $$
  select left(split_part(e, '@', 1), 1) || '****@' || split_part(e, '@', 2);
$$;

-- رسائل المحادثة بصيغة JSON
create or replace function public.thread_json(t public.threads, full_email boolean default false) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', t.id, 'token', t.token, 'name', t.name, 'kind', t.kind, 'status', t.status,
    'email', case when full_email then t.email else public.mask_email(t.email) end,
    'registered', t.user_id is not null,
    'created_at', t.created_at, 'last_message_at', t.last_message_at,
    'expires_at', case when t.user_id is null then t.last_message_at + interval '30 days' end,
    'admin_unread', t.admin_unread, 'user_unread', t.user_unread,
    'messages', coalesce((select jsonb_agg(jsonb_build_object('sender', m.sender, 'body', m.body, 'at', m.created_at) order by m.created_at)
                          from public.thread_messages m where m.thread_id = t.id), '[]'::jsonb)
  );
$$;
revoke execute on function public.thread_json(public.threads, boolean) from public, anon, authenticated;

-- إنشاء محادثة من نموذج «تواصل معنا» (زائر أو مستخدم)
create or replace function public.contact_create(p_name text, p_email text, p_kind text, p_body text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e text := lower(trim(p_email)); n text := trim(p_name); b text := trim(p_body); t public.threads;
begin
  if char_length(n) < 2 or char_length(n) > 80 then raise exception 'bad_name'; end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(e) > 200 then raise exception 'bad_email'; end if;
  if p_kind not in ('question', 'problem', 'suggestion', 'other') then raise exception 'bad_kind'; end if;
  if char_length(b) < 5 or char_length(b) > 4000 then raise exception 'bad_body'; end if;
  -- حد يومي: 3 محادثات جديدة لكل بريد
  if (select count(*) from public.threads x where lower(x.email) = e and x.created_at > now() - interval '24 hours') >= 3 then
    raise exception 'rate_limited';
  end if;
  -- حد عام: 60 محادثة جديدة بالساعة لكل الموقع
  if (select count(*) from public.threads x where x.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'busy';
  end if;
  insert into public.threads (user_id, email, name, kind) values (auth.uid(), e, n, p_kind) returning * into t;
  insert into public.thread_messages (thread_id, sender, body) values (t.id, 'user', b);
  return jsonb_build_object('id', t.id, 'token', t.token, 'registered', t.user_id is not null);
end $$;
revoke execute on function public.contact_create(text, text, text, text) from public;
grant execute on function public.contact_create(text, text, text, text) to anon, authenticated;

-- معاينة قبل الفتح: البريد مخفي فقط
create or replace function public.thread_peek(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('email', public.mask_email(t.email), 'name', t.name)
  from public.threads t where t.token = p_token;
$$;
revoke execute on function public.thread_peek(text) from public;
grant execute on function public.thread_peek(text) to anon, authenticated;

-- فتح المحادثة بالرابط السري
create or replace function public.thread_open(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.threads;
begin
  update public.threads set user_unread = false where token = p_token returning * into t;
  if t.id is null then return null; end if;
  return public.thread_json(t);
end $$;
revoke execute on function public.thread_open(text) from public;
grant execute on function public.thread_open(text) to anon, authenticated;

-- رد المستخدم أو الزائر داخل المحادثة
create or replace function public.thread_user_reply(p_token text, p_body text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.threads; b text := trim(p_body);
begin
  select * into t from public.threads where token = p_token;
  if t.id is null then raise exception 'not_found'; end if;
  if t.status = 'closed' then raise exception 'closed'; end if;
  if char_length(b) < 1 or char_length(b) > 4000 then raise exception 'bad_body'; end if;
  if (select count(*) from public.thread_messages m where m.thread_id = t.id and m.sender = 'user' and m.created_at > now() - interval '24 hours') >= 20 then
    raise exception 'rate_limited';
  end if;
  insert into public.thread_messages (thread_id, sender, body) values (t.id, 'user', b);
  update public.threads set admin_unread = true, status = case when status = 'archived' then 'open' else status end, last_message_at = now()
    where id = t.id returning * into t;
  return jsonb_build_object('id', t.id, 'name', t.name, 'email', t.email, 'kind', t.kind, 'thread', public.thread_json(t));
end $$;
revoke execute on function public.thread_user_reply(text, text) from public;
grant execute on function public.thread_user_reply(text, text) to anon, authenticated;

-- «رسائلي» للمستخدم المسجّل: محادثاته، أو المرسلة ببريده المؤكَّد
create or replace function public.my_threads() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'token', t.token, 'kind', t.kind, 'status', t.status, 'user_unread', t.user_unread, 'last_message_at', t.last_message_at,
      'last', (select left(m.body, 140) from public.thread_messages m where m.thread_id = t.id order by m.created_at desc limit 1),
      'last_sender', (select m.sender from public.thread_messages m where m.thread_id = t.id order by m.created_at desc limit 1)
    ) order by t.last_message_at desc), '[]'::jsonb)
  from public.threads t
  where auth.uid() is not null and (t.user_id = auth.uid() or lower(t.email) = lower(coalesce(auth.jwt() ->> 'email', '-')));
$$;
revoke execute on function public.my_threads() from public, anon;
grant execute on function public.my_threads() to authenticated;

-- ───────── دوال الأدمن ─────────
create or replace function public.admin_guard() returns void
language plpgsql stable security definer set search_path = public as $$
begin if not public.is_admin() then raise exception 'forbidden'; end if; end $$;
revoke execute on function public.admin_guard() from public, anon, authenticated;

create or replace function public.admin_threads(p_status text default 'open') returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', t.id, 'name', t.name, 'email', t.email, 'kind', t.kind, 'status', t.status, 'registered', t.user_id is not null,
      'admin_unread', t.admin_unread, 'last_message_at', t.last_message_at, 'created_at', t.created_at,
      'last', (select left(m.body, 160) from public.thread_messages m where m.thread_id = t.id order by m.created_at desc limit 1),
      'last_sender', (select m.sender from public.thread_messages m where m.thread_id = t.id order by m.created_at desc limit 1),
      'count', (select count(*) from public.thread_messages m where m.thread_id = t.id)
    ) order by t.admin_unread desc, t.last_message_at desc)
    from public.threads t where p_status = 'all' or t.status = p_status), '[]'::jsonb);
end $$;

create or replace function public.admin_thread(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.threads;
begin
  perform public.admin_guard();
  update public.threads set admin_unread = false where id = p_id returning * into t;
  if t.id is null then return null; end if;
  return public.thread_json(t, true) || jsonb_build_object('user_id', t.user_id);
end $$;

create or replace function public.admin_reply(p_id uuid, p_body text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.threads; b text := trim(p_body);
begin
  perform public.admin_guard();
  if char_length(b) < 1 or char_length(b) > 4000 then raise exception 'bad_body'; end if;
  insert into public.thread_messages (thread_id, sender, body) values (p_id, 'admin', b);
  update public.threads set user_unread = true, admin_unread = false, last_message_at = now(),
    status = case when status = 'archived' then 'open' else status end
    where id = p_id returning * into t;
  if t.id is null then raise exception 'not_found'; end if;
  return jsonb_build_object('email', t.email, 'name', t.name, 'token', t.token, 'registered', t.user_id is not null, 'thread', public.thread_json(t, true));
end $$;

create or replace function public.admin_thread_set(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.admin_guard();
  if p_status = 'delete' then delete from public.threads where id = p_id; return; end if;
  if p_status = 'unread' then update public.threads set admin_unread = true where id = p_id; return; end if;
  if p_status not in ('open', 'closed', 'archived') then raise exception 'bad_status'; end if;
  update public.threads set status = p_status where id = p_id;
end $$;

create or replace function public.admin_users(p_q text default '', p_limit int default 50, p_offset int default 0) returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform public.admin_guard();
  return jsonb_build_object(
    'total', (select count(*) from auth.users u where p_q = '' or u.email ilike '%' || p_q || '%' or exists (select 1 from public.profiles p where p.id = u.id and p.full_name ilike '%' || p_q || '%')),
    'rows', coalesce((select jsonb_agg(r order by (r ->> 'created_at') desc) from (
      select jsonb_build_object(
        'id', u.id, 'email', u.email, 'name', coalesce(p.full_name, p.cv #>> '{personal,name,ar}', p.cv #>> '{personal,name,en}'),
        'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at, 'confirmed', u.email_confirmed_at is not null,
        'provider', u.raw_app_meta_data ->> 'provider',
        'files', (select count(*) from public.packages k where k.user_id = u.id)
      ) as r
      from auth.users u left join public.profiles p on p.id = u.id
      where p_q = '' or u.email ilike '%' || p_q || '%' or p.full_name ilike '%' || p_q || '%'
      order by u.created_at desc limit least(p_limit, 200) offset p_offset
    ) s), '[]'::jsonb));
end $$;

create or replace function public.admin_user(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform public.admin_guard();
  return (select jsonb_build_object(
    'id', u.id, 'email', u.email, 'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at,
    'provider', u.raw_app_meta_data ->> 'provider', 'is_admin', exists (select 1 from public.app_admins a where a.email = lower(u.email)),
    'profile', (select to_jsonb(p) - 'id' from public.profiles p where p.id = u.id),
    'packages', coalesce((select jsonb_agg(to_jsonb(k) - 'chats' order by k.updated_at desc) from public.packages k where k.user_id = u.id), '[]'::jsonb),
    'threads', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'kind', t.kind, 'status', t.status, 'last_message_at', t.last_message_at) order by t.last_message_at desc)
                         from public.threads t where t.user_id = u.id or lower(t.email) = lower(u.email)), '[]'::jsonb)
  ) from auth.users u where u.id = p_id);
end $$;

-- حذف حساب مخالف: يحظر البريد ثم يحذف الحساب (الملفات والبيانات تُحذف معه)
create or replace function public.admin_delete_user(p_id uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare u record;
begin
  perform public.admin_guard();
  select id, email, raw_user_meta_data from auth.users where id = p_id into u;
  if u.id is null then raise exception 'not_found'; end if;
  if exists (select 1 from public.app_admins a where a.email = lower(u.email)) then raise exception 'cannot_delete_admin'; end if;
  insert into public.banned_emails (email, reason) values (lower(u.email), p_reason)
    on conflict (email) do update set reason = excluded.reason, banned_at = now();
  delete from auth.users where id = p_id;
  return jsonb_build_object('email', u.email, 'name', coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'));
end $$;

create or replace function public.admin_bans() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return coalesce((select jsonb_agg(to_jsonb(b) order by b.banned_at desc) from public.banned_emails b), '[]'::jsonb);
end $$;

create or replace function public.admin_ban(p_email text, p_reason text, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.admin_guard();
  if p_on then
    if exists (select 1 from public.app_admins a where a.email = lower(trim(p_email))) then raise exception 'cannot_ban_admin'; end if;
    insert into public.banned_emails (email, reason) values (lower(trim(p_email)), p_reason)
      on conflict (email) do update set reason = excluded.reason, banned_at = now();
  else
    delete from public.banned_emails where email = lower(trim(p_email));
  end if;
end $$;

create or replace function public.admin_stats() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare d date := (now() at time zone 'Asia/Riyadh')::date;
begin
  perform public.admin_guard();
  return jsonb_build_object(
    'users', (select count(*) from auth.users),
    'users_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'files', (select count(*) from public.packages),
    'files_today', (select count(*) from public.packages where (created_at at time zone 'Asia/Riyadh')::date = d),
    'downloaded', (select count(*) from public.packages where downloaded),
    'threads_open', (select count(*) from public.threads where status = 'open'),
    'threads_unread', (select count(*) from public.threads where admin_unread),
    'banned', (select count(*) from public.banned_emails),
    'ai_today', coalesce((select jsonb_object_agg(kind, s) from (select kind, sum(count) s from public.ai_usage where day = d group by kind) x), '{}'::jsonb),
    'signups_14d', coalesce((select jsonb_agg(jsonb_build_object('day', g::date, 'n', (select count(*) from auth.users u where (u.created_at at time zone 'Asia/Riyadh')::date = g::date)) order by g)
                    from generate_series(d - 13, d, interval '1 day') g), '[]'::jsonb)
  );
end $$;

do $$ declare f text; begin
  foreach f in array array['admin_threads(text)', 'admin_thread(uuid)', 'admin_reply(uuid,text)', 'admin_thread_set(uuid,text)',
    'admin_users(text,int,int)', 'admin_user(uuid)', 'admin_delete_user(uuid,text)', 'admin_bans()', 'admin_ban(text,text,boolean)', 'admin_stats()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- الأدمن يقدر يشوف ويحذف ملفات أي مستخدم في مخزن الملفات (للمراجعة والحذف عند المخالفة)
drop policy if exists "admin uploads read" on storage.objects;
create policy "admin uploads read" on storage.objects for select to authenticated using (bucket_id = 'uploads' and (select public.is_admin()));
drop policy if exists "admin uploads delete" on storage.objects;
create policy "admin uploads delete" on storage.objects for delete to authenticated using (bucket_id = 'uploads' and (select public.is_admin()));

-- ───────── الحذف التلقائي لمحادثات الزوار بعد 30 يوماً من آخر رسالة ─────────
create extension if not exists pg_cron;
select cron.schedule('athar-clean-visitor-threads', '15 0 * * *',
  $$delete from public.threads where user_id is null and last_message_at < now() - interval '30 days'$$);
