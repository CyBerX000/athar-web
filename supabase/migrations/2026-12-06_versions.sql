-- نسخ التراجع: آخر 15 نسخة من كل ملف (السيرة والرسالة والثيم) قبل كل تعديل
alter table public.packages add column if not exists versions jsonb not null default '[]'::jsonb;
