"use client";
import { sfx } from "@/lib/sound";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Icon, Lockup, ThemeToggle, Toast } from "./ui";
import { CvDoc, CvThumb, LetterDoc } from "./Docs";
import { Bubbles, ReplyBox } from "./ThreadPage";
import { createClient } from "@/lib/supabase/client";
import { teamAvatarUrl } from "@/lib/db";
import { ADMIN_CH, ping, threadCh, useLive, whenVisible } from "@/lib/live";
import { KIND_LABEL, STATUS_LABEL, onDay, when, type Kind, type Thread } from "@/lib/threads";
import type { CvData, Lang, Pkg } from "@/lib/types";

type Tab = "msgs" | "users" | "bans" | "stats";
type Row = { id: string; name: string; email: string; kind: Kind; status: Thread["status"]; registered: boolean; admin_unread: boolean; last_message_at: string; last: string; last_sender: "user" | "admin"; count: number };
type UserRow = { id: string; email: string; name: string | null; created_at: string; last_sign_in_at: string | null; confirmed: boolean; provider: string | null; files: number };
type UserFull = {
  id: string; email: string; created_at: string; last_sign_in_at: string | null; provider: string | null; is_admin: boolean;
  profile: { full_name: string | null; cv: CvData | null; avatar_path: string | null } | null;
  packages: Pkg[]; threads: { id: string; kind: Kind; status: Thread["status"]; last_message_at: string }[];
};
type Ban = { email: string; reason: string | null; banned_at: string };
type Stats = { users: number; users_7d: number; files: number; files_today: number; downloaded: number; threads_open: number; threads_unread: number; banned: number; ai_today: Record<string, number>; signups_14d: { day: string; n: number }[] };

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "msgs", label: "الرسائل", icon: "chat" },
  { id: "users", label: "المستخدمون", icon: "user" },
  { id: "bans", label: "الحظر", icon: "lock" },
  { id: "stats", label: "الإحصائيات", icon: "ats" },
];

export default function Admin({ email }: { email: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const sb = useMemo(() => createClient(), []);
  const [tab, setTab] = useState<Tab>((sp.get("tab") as Tab) || "msgs");
  const [toast, setToast] = useState("");
  const [unread, setUnread] = useState(0);

  const go = (t: Tab, extra = "") => { setTab(t); router.replace(`/admin?tab=${t}${extra}`); };

  const countUnread = useCallback(() => sb.rpc("admin_stats").then(({ data }) => setUnread((data as Stats | null)?.threads_unread || 0)), [sb]);
  useEffect(() => { countUnread(); }, [countUnread, tab]);
  useEffect(() => { addEventListener("athar-admin", countUnread); return () => removeEventListener("athar-admin", countUnread); }, [countUnread]);

  return (
    <>
      <header className="top">
        <div className="wrap">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}><Lockup /><span className="chip dsk" style={{ background: "rgba(201,162,75,.16)", color: "#C9A24B" }}>لوحة التحكم</span></div>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <small className="mut dsk ltr-auto"><bdi dir="ltr">{email}</bdi></small>
            <ThemeToggle />
            <Link className="bt ib" href="/" aria-label="الموقع"><Icon name="home" size={20} /></Link>
          </div>
        </div>
      </header>
      <main className="wrap" style={{ padding: "26px 32px calc(var(--tabh, 0px) + 60px)", display: "flex", flexDirection: "column", gap: 18 }}>
        <div className="seg dsk" role="tablist" aria-label="أقسام لوحة التحكم" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))", maxWidth: 620 }}>
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => go(t.id)}>
              {t.label}{t.id === "msgs" && unread > 0 && <span className="chip" style={{ marginInlineStart: 6, padding: "1px 8px", background: "#C9A24B", color: "#0A1A33" }}>{unread}</span>}
            </button>
          ))}
        </div>
        {tab === "msgs" && <Messages sb={sb} toast={setToast} onUnread={setUnread} />}
        {tab === "users" && <Users sb={sb} toast={setToast} openThread={(id) => go("msgs", `&t=${id}`)} />}
        {tab === "bans" && <Bans sb={sb} toast={setToast} />}
        {tab === "stats" && <StatsView sb={sb} />}
      </main>
      <nav className="tabbar" aria-label="أقسام لوحة التحكم">
        {TABS.map((t) => {
          const on = tab === t.id;
          return (
            <button key={t.id} type="button" onClick={() => go(t.id)} aria-current={on ? "page" : undefined}
              style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3, padding: "6px 0", minHeight: 52, color: on ? "var(--fg)" : "var(--mut)", fontSize: 11.5, fontWeight: on ? 600 : 500, background: "none", border: 0, font: "inherit", cursor: "pointer", position: "relative" }}>
              <span style={{ width: 52, height: 30, borderRadius: 99, display: "grid", placeItems: "center", background: on ? "var(--seg)" : "transparent" }}><Icon name={t.icon} /></span>
              {t.label}
              {t.id === "msgs" && unread > 0 && <span style={{ position: "absolute", top: 2, insetInlineStart: "calc(50% + 8px)", minWidth: 18, height: 18, borderRadius: 9, background: "#C9A24B", color: "#0A1A33", fontSize: 11, fontWeight: 700, display: "grid", placeItems: "center", padding: "0 5px" }}>{unread}</span>}
            </button>
          );
        })}
      </nav>
      {toast && <Toast msg={toast} onDone={() => setToast("")} />}
    </>
  );
}

type SB = ReturnType<typeof createClient>;

/* ───────── الرسائل ───────── */
function Messages({ sb, toast, onUnread }: { sb: SB; toast: (m: string) => void; onUnread: (n: number) => void }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [filter, setFilter] = useState<"open" | "archived" | "closed" | "all">("open");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [sel, setSel] = useState<string | null>(sp.get("t"));
  const [th, setTh] = useState<(Thread & { user_id: string | null }) | null>(null);
  const [team, setTeam] = useState<string | null>(null);
  const [uAv, setUAv] = useState<Record<string, string | null>>({});
  useEffect(() => { teamAvatarUrl().then(setTeam).catch(() => {}); }, []);
  useEffect(() => {
    const p = th?.user_avatar;
    if (!p || p in uAv) return;
    sb.storage.from("uploads").createSignedUrl(p, 3600).then(({ data }) => setUAv((m) => ({ ...m, [p]: data?.signedUrl || null })));
  }, [sb, th?.user_avatar, uAv]);

  const load = useCallback(async () => {
    const { data, error } = await sb.rpc("admin_threads", { p_status: filter });
    if (error) toast("تعذّر تحميل الرسائل.");
    const list = (data as Row[]) || [];
    setRows(list);
    onUnread(list.filter((r) => r.admin_unread).length);
  }, [sb, filter, toast, onUnread]);
  useEffect(() => { load(); }, [load]);

  /** فتح/تحديث المحادثة المختارة؛ لو فيه رسالة جديدة انقرأت الحين نبلّغ المستخدم («قُرئت») */
  const openThread = useCallback(async (id: string) => {
    const { data } = await sb.rpc("admin_thread", { p_id: id });
    const d = data as (Thread & { user_id: string | null }) | null;
    setTh(d);
    if (d?.changed) ping([threadCh(d.token)], { kind: "read" });
    setRows((l) => l?.map((r) => (r.id === id ? { ...r, admin_unread: false } : r)) || l);
    if (d?.changed) window.dispatchEvent(new Event("athar-admin")); // تحديث النقطة الذهبية على صورة الحساب
  }, [sb]);
  useEffect(() => { if (!sel) setTh(null); else openThread(sel); }, [sel, openThread]);

  // تحديث فوري: رسالة جديدة، رد، قراءة، أو تفاعل من المستخدم
  useLive([ADMIN_CH], (_t, p) => {
    load();
    if (p.id && p.id === sel) { if (p.kind === "reply") sfx.recv(); whenVisible(() => openThread(p.id!)); }
    else if (p.kind === "new" || p.kind === "reply") { sfx.notify(); toast(p.kind === "new" ? "وصلتك رسالة جديدة" : "وصلك رد جديد"); }
  });

  const pick = (id: string | null) => { setSel(id); router.replace(id ? `/admin?tab=msgs&t=${id}` : "/admin?tab=msgs"); };

  async function reply(text: string) {
    if (!th) return false;
    const r = await fetch("/api/admin/reply", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: th.id, body: text }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { toast(j.error || "تعذّر الإرسال."); return false; }
    setTh({ ...j.thread, user_id: th.user_id });
    sfx.send();
    ping([threadCh(th.token)], { kind: "reply" });
    toast(j.mailed ? "أُرسل الرد، ووصله تنبيه على بريده." : "حُفظ الرد، لكن تعذّر إرسال الإيميل.");
    load();
    return true;
  }

  async function react(id: number, emoji: string) {
    if (!th) return;
    const { data, error } = await sb.rpc("admin_react", { p_msg: id, p_emoji: emoji });
    if (error) return toast("تعذّر التفاعل.");
    setTh(data as Thread & { user_id: string | null });
    ping([threadCh(th.token)], { kind: "react" });
  }

  async function setStatus(s: "open" | "closed" | "archived" | "delete" | "unread") {
    if (!th) return;
    if (s === "delete" && !confirm("حذف المحادثة نهائياً؟ ما تقدر ترجعها.")) return;
    const { error } = await sb.rpc("admin_thread_set", { p_id: th.id, p_status: s });
    if (error) return toast("تعذّر التحديث.");
    toast({ open: "أُعيد فتح المحادثة.", closed: "أُغلقت المحادثة.", archived: "أُرشفت المحادثة.", delete: "حُذفت المحادثة.", unread: "تعلّمت كغير مقروءة." }[s]);
    if (s === "delete" || s === "unread" || s === "archived") pick(null); else setTh({ ...th, status: s });
    load();
  }

  return (
    <div className="adm-split" data-open={!!sel}>
      <section className="vc cd adm-side" style={{ overflow: "hidden" }}>
        <div style={{ padding: 12, display: "flex", gap: 6, flexWrap: "wrap" }}>
          {(["open", "archived", "closed", "all"] as const).map((f) => (
            <button key={f} className={`bt sg ${filter === f ? "b1" : "b3"}`} style={{ minHeight: 36, fontSize: 13.5 }} onClick={() => setFilter(f)}>{f === "all" ? "الكل" : STATUS_LABEL[f]}</button>
          ))}
        </div>
        <div className="adm-list">
          {rows === null ? <p className="mut" style={{ padding: 16 }}>لحظة…</p> : rows.length === 0 ? <p className="mut" style={{ padding: 16 }}>ما فيه رسائل هنا.</p> : rows.map((r) => (
            <button key={r.id} className="adm-row" aria-current={sel === r.id} onClick={() => pick(r.id)}>
              {r.admin_unread ? <span className="adm-dot" aria-label="جديدة" /> : <span style={{ width: 9, flex: "none" }} />}
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "flex", gap: 8, alignItems: "baseline" }}>
                  <b style={{ fontWeight: r.admin_unread ? 700 : 600, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.name}</b>
                  <small className="mut" style={{ flex: "none", fontSize: 12 }}>{when(r.last_message_at)}</small>
                </span>
                <span style={{ display: "flex", gap: 6, margin: "3px 0" }}>
                  <span className="chip" style={{ fontSize: 11.5, padding: "1px 9px" }}>{KIND_LABEL[r.kind]}</span>
                  {r.registered && <span className="chip" style={{ fontSize: 11.5, padding: "1px 9px" }}>مسجّل</span>}
                  {filter === "all" && r.status !== "open" && <span className="chip" style={{ fontSize: 11.5, padding: "1px 9px" }}>{STATUS_LABEL[r.status]}</span>}
                </span>
                <span className="mut" style={{ display: "block", fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.last_sender === "admin" ? "أنت: " : ""}{r.last}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="vc cd adm-main" style={{ minHeight: 420, display: "flex", flexDirection: "column", overflow: "hidden" }}>
        {!th ? (
          <div style={{ flex: 1, display: "grid", placeItems: "center", padding: 40, textAlign: "center" }}>
            <div className="mut"><Icon name="chat" size={34} /><p>{sel ? "لحظة…" : "اختر محادثة من القائمة."}</p></div>
          </div>
        ) : (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "16px 20px", borderBottom: "1px solid var(--line)", flexWrap: "wrap" }}>
              <button className="bt ib mob" aria-label="رجوع" onClick={() => pick(null)}><Icon name="back" size={20} /></button>
              <div style={{ flex: 1, minWidth: 180 }}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>{th.name}</h2>
                <small className="mut"><bdi dir="ltr">{th.email}</bdi> · {KIND_LABEL[th.kind]} · {th.registered ? "مسجّل" : `زائر · تُحذف ${onDay(th.expires_at!)}`}</small>
              </div>
              <span className="chip">{STATUS_LABEL[th.status]}</span>
              {th.status !== "archived" && <button className="bt b3 sg" onClick={() => setStatus("archived")}>أرشفة</button>}
              {th.status === "closed" ? <button className="bt b3 sg" onClick={() => setStatus("open")}>إعادة فتح</button> : <button className="bt b3 sg" onClick={() => setStatus("closed")}>إغلاق</button>}
              <button className="bt b3 sg" onClick={() => setStatus("unread")} title="تعليم كغير مقروءة">غير مقروءة</button>
              <button className="bt b3 sg" style={{ color: "#E5867A" }} onClick={() => setStatus("delete")} aria-label="حذف المحادثة"><Icon name="trash" size={18} /></button>
            </div>
            <div data-scroll style={{ flex: 1, overflowY: "auto", padding: "18px 20px", maxHeight: "calc(100dvh - 380px)", minHeight: 300 }}>
              <Bubbles messages={th.messages} me="admin" adminName="أنت" userName={th.name} readAt={th.user_read_at} onReact={react} teamAvatar={team} userAvatar={th.user_avatar ? uAv[th.user_avatar] : null} />
            </div>
            <div style={{ padding: "12px 20px 16px", borderTop: "1px solid var(--line)", display: "flex", flexDirection: "column", gap: 6 }}>
              <ReplyBox onSend={reply} placeholder={`ردّك على ${th.name}… (Ctrl+Enter للإرسال)`} />
              <small className="mut">الرد يوصل على بريده مع رابط المحادثة{th.status === "closed" ? "، والمحادثة مغلقة فما يقدر يرد عليك" : ""}.</small>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

/* ───────── المستخدمون ───────── */
const REASONS = ["محتوى خادش للحياء", "محتوى مسيء أو يحرّض على الكراهية", "انتحال شخصية أو بيانات مزوّرة", "إساءة استخدام الموقع أو محاولة تعطيله"];

function Users({ sb, toast, openThread }: { sb: SB; toast: (m: string) => void; openThread: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [data, setData] = useState<{ total: number; rows: UserRow[] } | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async (s: string) => {
    const { data: d, error } = await sb.rpc("admin_users", { p_q: s.trim(), p_limit: 100, p_offset: 0 });
    if (error) toast("تعذّر تحميل المستخدمين.");
    setData((d as { total: number; rows: UserRow[] }) || { total: 0, rows: [] });
  }, [sb, toast]);
  useEffect(() => { const t = setTimeout(() => load(q), 300); return () => clearTimeout(t); }, [q, load]);

  return (
    <section className="vc cd" style={{ overflow: "hidden" }}>
      <div style={{ padding: 14, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <input className="fd" style={{ flex: 1, minWidth: 220 }} placeholder="ابحث بالاسم أو البريد…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="بحث" />
        <span className="mut">{data ? `${data.total} مستخدم` : ""}</span>
      </div>
      {data === null ? <p className="mut" style={{ padding: 16 }}>لحظة…</p> : data.rows.length === 0 ? <p className="mut" style={{ padding: 16 }}>ما فيه نتائج.</p> : data.rows.map((u) => (
        <button key={u.id} className="adm-row" onClick={() => setOpen(u.id)} style={{ alignItems: "center" }}>
          <span className="icn" style={{ width: 40, height: 40, fontWeight: 600 }}>{(u.name || u.email).slice(0, 1).toUpperCase()}</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <b style={{ fontWeight: 600, display: "block" }}>{u.name || "بدون اسم"}</b>
            <small className="mut"><bdi dir="ltr">{u.email}</bdi>{!u.confirmed && " · غير مؤكَّد"}{u.provider === "google" && " · Google"}</small>
          </span>
          <span className="chip">{u.files} ملف</span>
          <small className="mut dsk" style={{ minWidth: 110, textAlign: "end" }}>انضم {onDay(u.created_at)}</small>
        </button>
      ))}
      {open && <UserModal id={open} sb={sb} toast={toast} onClose={() => setOpen(null)} onDeleted={() => { setOpen(null); load(q); }} openThread={openThread} />}
    </section>
  );
}

function UserModal({ id, sb, toast, onClose, onDeleted, openThread }: { id: string; sb: SB; toast: (m: string) => void; onClose: () => void; onDeleted: () => void; openThread: (id: string) => void }) {
  const [u, setU] = useState<UserFull | null>(null);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [view, setView] = useState<Pkg | null>(null);
  const [del, setDel] = useState(false);

  useEffect(() => {
    sb.rpc("admin_user", { p_id: id }).then(async ({ data }) => {
      const x = data as UserFull;
      setU(x);
      const ap = x?.profile?.avatar_path;
      if (ap && !ap.startsWith("data:")) setAvatar((await sb.storage.from("uploads").createSignedUrl(ap, 600)).data?.signedUrl || null);
    });
  }, [sb, id]);

  const P = u?.profile?.cv?.personal;
  const name = P?.name?.ar || P?.name?.en || u?.profile?.full_name || "";
  const links = u?.profile?.cv?.links || [];

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="ملف المستخدم" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ width: 860 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 21, fontWeight: 600, flex: 1 }}>ملف المستخدم</h2>
          <button className="bt ib" aria-label="إغلاق" onClick={onClose}><Icon name="x" size={20} /></button>
        </div>
        {!u ? <p className="mut">لحظة…</p> : (
          <>
            <div className="vel cd" style={{ padding: 20, display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap", borderRadius: 22 }}>
              <span className="avbtn" style={{ cursor: "default" }}>{avatar ? <img src={avatar} alt="" /> : <span>{(name || u.email).slice(0, 1)}</span>}</span>
              <div style={{ flex: 1, minWidth: 200 }}>
                <b style={{ fontSize: 19, fontWeight: 600 }}>{name || "بدون اسم"}</b>
                <div style={{ opacity: 0.8, fontSize: 14 }}>{[P?.title?.ar || P?.title?.en, P?.city?.ar || P?.city?.en].filter(Boolean).join(" · ")}</div>
                <small style={{ opacity: 0.75 }}><bdi dir="ltr">{u.email}</bdi> · انضم {onDay(u.created_at)}{u.last_sign_in_at ? ` · آخر دخول ${when(u.last_sign_in_at)}` : ""}{u.provider ? ` · ${u.provider}` : ""}</small>
              </div>
              {u.is_admin && <span className="chip">حساب الإدارة</span>}
            </div>

            {(P?.linkedin || links.length > 0) && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {P?.linkedin && <a className="bt b3 sg" href={P.linkedin} target="_blank" rel="noreferrer noopener"><Icon name="ext" size={16} />LinkedIn</a>}
                {links.map((l, i) => <a key={i} className="bt b3 sg" href={l.url} target="_blank" rel="noreferrer noopener"><Icon name="ext" size={16} />{l.name}</a>)}
              </div>
            )}

            <h3 style={{ margin: "6px 0 0", fontSize: 16, fontWeight: 600 }}>الملفات ({u.packages.length})</h3>
            {u.packages.length === 0 ? <p className="mut" style={{ margin: 0 }}>ما عنده ملفات.</p> : (
              <div className="g2">
                {u.packages.map((p) => (
                  <button key={p.id} className="vc cd hov" onClick={() => setView({ ...p, chats: { cv: [], letter: [] } })} style={{ display: "flex", gap: 14, padding: 14, border: 0, color: "inherit", font: "inherit", textAlign: "start", cursor: "pointer", alignItems: "center" }}>
                    <CvThumb pkg={{ ...p, chats: { cv: [], letter: [] } }} w={64} />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <b style={{ fontWeight: 600, display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{[p.job_ad?.title, p.job_ad?.org].filter(Boolean).join(" · ") || "سيرة عامة"}</b>
                      <small className="mut">{p.status === "ready" ? "جاهز" : "مسودة"}{p.ats != null ? ` · ATS ${p.ats}%` : ""} · {onDay(p.created_at)}</small>
                    </span>
                  </button>
                ))}
              </div>
            )}

            {u.threads.length > 0 && (
              <>
                <h3 style={{ margin: "6px 0 0", fontSize: 16, fontWeight: 600 }}>محادثاته</h3>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {u.threads.map((t) => <button key={t.id} className="bt b3 sg" onClick={() => { onClose(); openThread(t.id); }}><Icon name="chat" size={16} />{KIND_LABEL[t.kind]} · {when(t.last_message_at)}</button>)}
                </div>
              </>
            )}

            <div style={{ borderTop: "1px solid var(--line)", paddingTop: 14, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <small className="mut">البورتفوليو بيظهر هنا بعد إضافته للموقع.</small>
              {!u.is_admin && <button className="bt sg" style={{ background: "rgba(229,134,122,.14)", color: "#E5867A" }} onClick={() => setDel(true)}><Icon name="trash" size={17} />حذف الحساب وحظر البريد</button>}
            </div>
          </>
        )}
      </div>
      {view && <DocModal pkg={view} onClose={() => setView(null)} />}
      {del && u && <DeleteModal user={u} name={name} toast={toast} onClose={() => setDel(false)} onDone={onDeleted} />}
    </div>
  );
}

function DocModal({ pkg, onClose }: { pkg: Pkg; onClose: () => void }) {
  const [doc, setDoc] = useState<"cv" | "letter">("cv");
  const [lang, setLang] = useState<Lang>(pkg.src_lang);
  const hasLetter = !!pkg.docs?.letter;
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="عرض الملف" onClick={(e) => e.target === e.currentTarget && onClose()} style={{ zIndex: 55 }}>
      <div className="modal" style={{ width: 820 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          {hasLetter && <div className="seg" role="tablist" style={{ minWidth: 200 }}><button role="tab" aria-selected={doc === "cv"} onClick={() => setDoc("cv")}>السيرة</button><button role="tab" aria-selected={doc === "letter"} onClick={() => setDoc("letter")}>الرسالة</button></div>}
          <div className="seg" role="tablist" style={{ minWidth: 150 }}><button role="tab" aria-selected={lang === "ar"} onClick={() => setLang("ar")}>عربي</button><button role="tab" aria-selected={lang === "en"} onClick={() => setLang("en")}>English</button></div>
          <span style={{ flex: 1 }} />
          <button className="bt ib" aria-label="إغلاق" onClick={onClose}><Icon name="x" size={20} /></button>
        </div>
        <div className="paper" style={{ maxWidth: "100%" }}>
          {doc === "cv"
            ? <CvDoc cv={pkg.cv} docs={pkg.docs} lang={lang} template={pkg.template} accent={pkg.accent} />
            : <LetterDoc cv={pkg.cv} docs={pkg.docs} lang={lang} template={pkg.template} accent={pkg.accent} ad={pkg.job_ad} />}
        </div>
      </div>
    </div>
  );
}

function DeleteModal({ user, name, toast, onClose, onDone }: { user: UserFull; name: string; toast: (m: string) => void; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    const r = await fetch("/api/admin/delete-user", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: user.id, reason }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return toast(j.error || "تعذّر الحذف.");
    toast(j.mailed ? "حُذف الحساب وحُظر البريد، ووصله إيميل بالسبب." : "حُذف الحساب وحُظر البريد، لكن تعذّر إرسال الإيميل.");
    onDone();
  }
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="حذف الحساب" onClick={(e) => e.target === e.currentTarget && onClose()} style={{ zIndex: 55 }}>
      <div className="modal">
        <h2 style={{ margin: 0, fontSize: 21, fontWeight: 600 }}>حذف حساب {name || "المستخدم"}</h2>
        <p className="mut" style={{ margin: 0, lineHeight: 1.8 }}>بيتم حذف الحساب وكل ملفاته وبياناته نهائياً، وحظر <bdi dir="ltr">{user.email}</bdi> من التسجيل مجدداً، ويوصله إيميل فيه السبب.</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {REASONS.map((x) => <button key={x} className={`bt sg ${reason === x ? "b1" : "b3"}`} style={{ fontSize: 13.5 }} onClick={() => setReason(x)}>{x}</button>)}
        </div>
        <label className="lb">السبب (يظهر للمستخدم في الإيميل)<textarea className="fd" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} style={{ resize: "vertical", paddingTop: 10, lineHeight: 1.7 }} /></label>
        <label style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 14.5 }}>
          <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} style={{ width: 20, height: 20, accentColor: "#E5867A" }} />أفهم إن الحذف نهائي وما يمكن التراجع عنه
        </label>
        <div style={{ display: "flex", gap: 10 }}>
          <button className="bt" style={{ flex: 1, background: "#C0574A", color: "#fff" }} disabled={!sure || reason.trim().length < 5 || busy} onClick={go}>{busy ? "يحذف…" : "حذف وحظر"}</button>
          <button className="bt b3" style={{ flex: 1 }} onClick={onClose}>إلغاء</button>
        </div>
      </div>
    </div>
  );
}

/* ───────── الحظر ───────── */
function Bans({ sb, toast }: { sb: SB; toast: (m: string) => void }) {
  const [list, setList] = useState<Ban[] | null>(null);
  const [em, setEm] = useState("");
  const [why, setWhy] = useState("");
  const load = useCallback(() => sb.rpc("admin_bans").then(({ data }) => setList((data as Ban[]) || [])), [sb]);
  useEffect(() => { load(); }, [load]);

  async function ban(e: React.FormEvent) {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em.trim())) return toast("اكتب بريداً صحيحاً.");
    const { error } = await sb.rpc("admin_ban", { p_email: em, p_reason: why || null, p_on: true });
    if (error) return toast(error.message.includes("cannot_ban_admin") ? "ما تقدر تحظر بريد الإدارة." : "تعذّر الحظر.");
    setEm(""); setWhy(""); toast("حُظر البريد."); load();
  }
  async function unban(b: Ban) {
    if (!confirm(`رفع الحظر عن ${b.email}؟ بيقدر يسجّل من جديد.`)) return;
    await sb.rpc("admin_ban", { p_email: b.email, p_reason: null, p_on: false });
    toast("رُفع الحظر."); load();
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <form className="vc cd" onSubmit={ban} style={{ padding: 18, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
        <label className="lb" style={{ flex: 1, minWidth: 220 }}>حظر بريد يدوياً<input className="fd ltr" type="email" value={em} onChange={(e) => setEm(e.target.value)} placeholder="name@example.com" /></label>
        <label className="lb" style={{ flex: 1, minWidth: 220 }}>السبب <small className="mut">اختياري</small><input className="fd" value={why} onChange={(e) => setWhy(e.target.value)} /></label>
        <button className="bt b1">حظر</button>
      </form>
      <section className="vc cd" style={{ overflow: "hidden" }}>
        <div style={{ padding: "14px 18px" }}><b style={{ fontWeight: 600 }}>الإيميلات المحظورة</b> <span className="mut">· {list?.length ?? "…"}</span></div>
        {list === null ? <p className="mut" style={{ padding: 16 }}>لحظة…</p> : list.length === 0 ? <p className="mut" style={{ padding: "0 18px 18px" }}>ما فيه إيميلات محظورة.</p> : list.map((b) => (
          <div key={b.email} style={{ display: "flex", gap: 12, alignItems: "center", padding: "12px 18px", borderTop: "1px solid var(--line)", flexWrap: "wrap" }}>
            <span style={{ flex: 1, minWidth: 200 }}><bdi dir="ltr" style={{ fontWeight: 600 }}>{b.email}</bdi><br /><small className="mut">{b.reason || "بدون سبب"} · {onDay(b.banned_at)}</small></span>
            <button className="bt b3 sg" onClick={() => unban(b)}>رفع الحظر</button>
          </div>
        ))}
      </section>
    </div>
  );
}

/* ───────── الإحصائيات ───────── */
function StatsView({ sb }: { sb: SB }) {
  const [s, setS] = useState<Stats | null>(null);
  const [ai, setAi] = useState<{ gemini?: boolean; groq?: boolean; waiting?: Record<string, string> } | null>(null);
  useEffect(() => {
    sb.rpc("admin_stats").then(({ data }) => setS(data as Stats));
    fetch("/api/ai/health").then((r) => r.json()).then((j) => setAi({ gemini: j.providers?.gemini?.ok, groq: j.providers?.groq?.ok, waiting: j.renewal?.waiting })).catch(() => setAi({}));
  }, [sb]);
  if (!s) return <p className="mut">لحظة…</p>;
  const max = Math.max(1, ...s.signups_14d.map((d) => d.n));
  const tiles: [string, number | string, string?][] = [
    ["المستخدمون", s.users, `+${s.users_7d} هالأسبوع`],
    ["الملفات", s.files, `${s.files_today} اليوم`],
    ["ملفات حُمّلت", s.downloaded],
    ["رسائل مفتوحة", s.threads_open, `${s.threads_unread} غير مقروءة`],
    ["إيميلات محظورة", s.banned],
  ];
  const AI: Record<string, string> = { extract: "قراءة ملفات", gen: "إنشاء", chat: "محادثة" };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="g3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 14 }}>
        {tiles.map(([t, n, sub]) => <div key={t} className="vc cd adm-tile"><span className="mut" style={{ fontSize: 14 }}>{t}</span><b>{n}</b>{sub && <small className="mut">{sub}</small>}</div>)}
      </div>
      <div className="g2" style={{ gap: 16 }}>
        <section className="vc cd" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 12 }}>
          <b style={{ fontWeight: 600 }}>التسجيلات آخر 14 يوم</b>
          <div className="adm-bars" aria-label="رسم التسجيلات اليومية">
            {s.signups_14d.map((d) => <span key={d.day} title={`${onDay(d.day)}: ${d.n}`} style={{ height: `${(d.n / max) * 100}%` }} />)}
          </div>
          <small className="mut" style={{ display: "flex", justifyContent: "space-between" }}><span>{onDay(s.signups_14d[0].day)}</span><span>اليوم</span></small>
        </section>
        <section className="vc cd" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 10 }}>
          <b style={{ fontWeight: 600 }}>الذكاء الاصطناعي</b>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {(["gemini", "groq"] as const).map((p) => (
              <span key={p} className="chip" style={{ fontSize: 13.5, padding: "5px 14px", background: ai?.[p] ? "rgba(79,179,246,.16)" : "rgba(229,134,122,.16)", color: ai?.[p] ? "#4FB3F6" : "#E5867A" }}>
                {p === "gemini" ? "Gemini" : "Groq"} · {ai === null ? "…" : ai[p] ? "شغّال" : "متوقف"}
              </span>
            ))}
          </div>
          {ai?.waiting && Object.keys(ai.waiting).length > 0 && <small className="mut">نماذج تنتظر التجديد: {Object.keys(ai.waiting).length}</small>}
          <b style={{ fontWeight: 600, marginTop: 6 }}>استخدام اليوم</b>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {Object.keys(AI).map((k) => <span key={k} className="chip" style={{ fontSize: 13.5, padding: "5px 14px" }}>{AI[k]} · {s.ai_today[k] || 0}</span>)}
          </div>
        </section>
      </div>
    </div>
  );
}
