# أثر | ATHAR — الموقع (المرحلة 1)

Next.js 15 + Supabase + Vercel. الواجهة كاملة (الشاشات السبع)، الدخول، وحفظ البيانات.

## التشغيل محلياً
```bash
npm install
cp .env.example .env.local   # ضع مفاتيح Supabase
npm run dev                  # http://localhost:3000
```
للتجربة بدون Supabase: `node scripts/mock-supabase.mjs` ثم ضع في `.env.local`:
`NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321` و `NEXT_PUBLIC_SUPABASE_ANON_KEY=test`.

## إعداد Supabase (مرة واحدة)
1. أنشئ مشروعاً في supabase.com.
2. SQL Editor ← الصق محتوى `supabase/schema.sql` وشغّله (الجداول، الصلاحيات RLS، مخزن الملفات `uploads`).
3. Authentication ← Providers: فعّل Email. وللدخول بـ Google/Apple أضف مفاتيحهما.
4. Authentication ← URL Configuration: Site URL = رابط موقعك، وأضف `https://رابطك/auth/callback` في Redirect URLs.
5. Authentication ← Email Templates: لاستخدام رمز التحقق أضف `{{ .Token }}` في رسالتي Confirm signup و Reset password.
6. Project Settings ← API: انسخ URL و anon key.

## النشر على Vercel
1. ارفع المجلد إلى GitHub.
2. vercel.com ← New Project ← اختر المستودع.
3. Environment Variables: `NEXT_PUBLIC_SUPABASE_URL` و `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Deploy.

## الهيكل
- `src/app` الصفحات: `/` الرئيسية والعائدين · `/auth` · `/start/[ad|cv]` · `/review/[id]` · `/result/[id]` · `/profile`
- `src/components` الشاشات ومكوّنات الهوية · `Docs.tsx` قوالب السيرة والرسالة (عمود واحد، متوافقة مع ATS)
- `src/lib/ai/mock.ts` محرك تجريبي (تحليل الإعلان، الملخص والرسالة، أوامر المحادثة) بنفس واجهة الذكاء الاصطناعي
- `src/app/api/{extract,generate,chat}` نقاط الذكاء الاصطناعي
- `public/manifest.webmanifest` + `sw.js` + `icons/` لتثبيت التطبيق

## المراحل القادمة
- **2. الذكاء الاصطناعي:** استبدال `lib/ai/mock.ts` باستدعاء Claude (قراءة PDF/Word وصورة الإعلان، ترجمة مهنية، تعديل حر بالمحادثة) عبر `ANTHROPIC_API_KEY`.
- **3. التصدير:** PDF و docx حقيقيان من الخادم (حالياً PDF عبر نافذة الطباعة، و Word بصيغة .doc يفتحها Word).
