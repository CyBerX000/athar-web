-- أثر | ATHAR — تأكيد البريد لفتح المحادثة، القراءة، وتفاعلات الإيموجي

alter table public.threads
  add column if not exists user_read_at timestamptz,
  add column if not exists admin_read_at timestamptz,
  add column if not exists failed_attempts int not null default 0,
  add column if not exists locked_until timestamptz;

alter table public.thread_messages
  add column if not exists react_user text,
  add column if not exists react_admin text;

-- الإيموجي المسموحة للتفاعل
create or replace function public.allowed_reactions() returns text[]
language sql immutable set search_path = '' as $$
  select array['❤️','😂','😮','🙃','🙂','🥺','😔','😐','☹️','💀','😍','👍🏻','👎🏻','👌🏻','🤲🏻','👇🏻','👆🏻','👉🏻','👈🏻','💪🏻','🌷','🌸'];
$$;

-- المحادثة بصيغة JSON (مع معرّف الرسائل والتفاعلات ووقت القراءة)
create or replace function public.thread_json(t public.threads, full_email boolean default false) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', t.id, 'token', t.token, 'name', t.name, 'kind', t.kind, 'status', t.status,
    'email', case when full_email then t.email else public.mask_email(t.email) end,
    'registered', t.user_id is not null,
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

-- التحقق من الزائر: الرابط السري + (صاحب الحساب المسجّل، أو البريد الكامل صحيح).
-- يرجع المحادثة، أو سبب الرفض. 5 محاولات خاطئة = قفل ساعة. (بدون raise عشان تنحفظ المحاولة الخاطئة)
create or replace function public.thread_auth(p_token text, p_email text, out t public.threads, out err text, out tries_left int)
language plpgsql security definer set search_path = public as $$
begin
  select * into t from public.threads where token = p_token;
  if t.id is null then err := 'not_found'; return; end if;
  if auth.uid() is not null and (t.user_id = auth.uid() or lower(t.email) = lower(coalesce(auth.jwt() ->> 'email', '-'))) then return; end if;
  if t.locked_until is not null and t.locked_until > now() then err := 'locked'; t := null; return; end if;
  if coalesce(p_email, '') = '' then err := 'need_email'; t := null; return; end if;
  if lower(trim(p_email)) <> lower(t.email) then
    update public.threads set
      failed_attempts = case when failed_attempts + 1 >= 5 then 0 else failed_attempts + 1 end,
      locked_until = case when failed_attempts + 1 >= 5 then now() + interval '1 hour' else locked_until end
      where id = t.id returning * into t;
    err := case when t.locked_until is not null and t.locked_until > now() then 'locked' else 'wrong_email' end;
    tries_left := case when err = 'locked' then 0 else 5 - t.failed_attempts end;
    t := null; return;
  end if;
  if t.failed_attempts > 0 then update public.threads set failed_attempts = 0 where id = t.id; end if;
end $$;
revoke execute on function public.thread_auth(text, text) from public, anon, authenticated;

-- معاينة: البريد مخفي + هل المتصل صاحبها (فيدخل بدون كتابة البريد)
drop function if exists public.thread_peek(text);
create or replace function public.thread_peek(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('email', public.mask_email(t.email), 'name', t.name,
    'owner', auth.uid() is not null and (t.user_id = auth.uid() or lower(t.email) = lower(coalesce(auth.jwt() ->> 'email', '-'))),
    'locked', t.locked_until is not null and t.locked_until > now())
  from public.threads t where t.token = p_token;
$$;
revoke execute on function public.thread_peek(text) from public;
grant execute on function public.thread_peek(text) to anon, authenticated;

-- فتح/تحديث المحادثة من طرف المستخدم: يعلّمها مقروءة. changed = صار فيه رد جديد تمت قراءته الحين
drop function if exists public.thread_open(text);
create or replace function public.thread_open(p_token text, p_email text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a record; t public.threads; was boolean;
begin
  select * into a from public.thread_auth(p_token, p_email);
  if a.err is not null then return jsonb_build_object('error', a.err, 'tries_left', a.tries_left); end if;
  t := a.t;
  was := t.user_unread;
  update public.threads set user_unread = false, user_read_at = case when was or user_read_at is null then now() else user_read_at end
    where id = t.id returning * into t;
  return public.thread_json(t) || jsonb_build_object('changed', was);
end $$;
revoke execute on function public.thread_open(text, text) from public;
grant execute on function public.thread_open(text, text) to anon, authenticated;

-- رد المستخدم
drop function if exists public.thread_user_reply(text, text);
create or replace function public.thread_user_reply(p_token text, p_body text, p_email text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a record; t public.threads; b text := trim(p_body);
begin
  select * into a from public.thread_auth(p_token, p_email);
  if a.err is not null then return jsonb_build_object('error', a.err, 'tries_left', a.tries_left); end if;
  t := a.t;
  if t.status = 'closed' then return jsonb_build_object('error', 'closed'); end if;
  if char_length(b) < 1 or char_length(b) > 4000 then return jsonb_build_object('error', 'bad_body'); end if;
  if (select count(*) from public.thread_messages m where m.thread_id = t.id and m.sender = 'user' and m.created_at > now() - interval '24 hours') >= 20 then
    return jsonb_build_object('error', 'rate_limited');
  end if;
  insert into public.thread_messages (thread_id, sender, body) values (t.id, 'user', b);
  update public.threads set admin_unread = true, user_unread = false, user_read_at = now(),
    status = case when status = 'archived' then 'open' else status end, last_message_at = now()
    where id = t.id returning * into t;
  return jsonb_build_object('id', t.id, 'name', t.name, 'email', t.email, 'kind', t.kind, 'thread', public.thread_json(t));
end $$;
revoke execute on function public.thread_user_reply(text, text, text) from public;
grant execute on function public.thread_user_reply(text, text, text) to anon, authenticated;

-- تفاعل المستخدم بإيموجي (نفس الإيموجي مرة ثانية = إزالة)
create or replace function public.thread_user_react(p_token text, p_msg bigint, p_emoji text, p_email text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a record; t public.threads;
begin
  select * into a from public.thread_auth(p_token, p_email);
  if a.err is not null then return jsonb_build_object('error', a.err, 'tries_left', a.tries_left); end if;
  t := a.t;
  if p_emoji is not null and not (p_emoji = any (public.allowed_reactions())) then return jsonb_build_object('error', 'bad_emoji'); end if;
  update public.thread_messages set react_user = case when react_user = p_emoji then null else p_emoji end
    where id = p_msg and thread_id = t.id;
  return public.thread_json(t);
end $$;
revoke execute on function public.thread_user_react(text, bigint, text, text) from public;
grant execute on function public.thread_user_react(text, bigint, text, text) to anon, authenticated;

-- «رسائلي»: نفس السابق
-- الأدمن: فتح المحادثة يعلّمها مقروءة. changed = فيه رسالة جديدة تمت قراءتها الحين
create or replace function public.admin_thread(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.threads; was boolean;
begin
  perform public.admin_guard();
  select admin_unread into was from public.threads where id = p_id;
  update public.threads set admin_unread = false, admin_read_at = case when was or admin_read_at is null then now() else admin_read_at end
    where id = p_id returning * into t;
  if t.id is null then return null; end if;
  return public.thread_json(t, true) || jsonb_build_object('user_id', t.user_id, 'changed', coalesce(was, false));
end $$;

create or replace function public.admin_reply(p_id uuid, p_body text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.threads; b text := trim(p_body);
begin
  perform public.admin_guard();
  if char_length(b) < 1 or char_length(b) > 4000 then raise exception 'bad_body'; end if;
  insert into public.thread_messages (thread_id, sender, body) values (p_id, 'admin', b);
  update public.threads set user_unread = true, admin_unread = false, admin_read_at = now(), last_message_at = now(),
    status = case when status = 'archived' then 'open' else status end
    where id = p_id returning * into t;
  if t.id is null then raise exception 'not_found'; end if;
  return jsonb_build_object('email', t.email, 'name', t.name, 'token', t.token, 'registered', t.user_id is not null,
                            'thread', public.thread_json(t, true) || jsonb_build_object('user_id', t.user_id));
end $$;

create or replace function public.admin_react(p_msg bigint, p_emoji text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.threads;
begin
  perform public.admin_guard();
  if p_emoji is not null and not (p_emoji = any (public.allowed_reactions())) then raise exception 'bad_emoji'; end if;
  update public.thread_messages set react_admin = case when react_admin = p_emoji then null else p_emoji end where id = p_msg;
  select x.* into t from public.threads x join public.thread_messages m on m.thread_id = x.id where m.id = p_msg;
  return public.thread_json(t, true) || jsonb_build_object('user_id', t.user_id);
end $$;
revoke execute on function public.admin_react(bigint, text) from public, anon;
grant execute on function public.admin_react(bigint, text) to authenticated;

-- «رسائلي»: نضيف عدد غير المقروء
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
