-- تسريع صلاحيات RLS: auth.uid() تُحسب مرة وحدة للاستعلام بدل كل صف (نفس المعنى تماماً)
-- التطبيق: Supabase ← SQL Editor ← الصق وشغّل
begin;
drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for all using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
drop policy if exists "own packages" on public.packages;
create policy "own packages" on public.packages for all using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "own usage read" on public.ai_usage;
create policy "own usage read" on public.ai_usage for select using ((select auth.uid()) = user_id);
commit;
