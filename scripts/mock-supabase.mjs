// خادم Supabase وهمي للاختبار فقط: auth + rest + storage في الذاكرة
import http from "node:http";
import { randomUUID } from "node:crypto";
const users = new Map(); const tokens = new Map(); const db = { profiles: [], packages: [] }; const files = new Map();
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = (u) => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: u.id, email: u.email, role: "authenticated", aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600, iat: Math.floor(Date.now() / 1000) })}.sig`;
const session = (u) => { const t = jwt(u), r = randomUUID(); tokens.set(t, u.id); tokens.set("r:" + r, u.id); return { access_token: t, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: r, user: pub(u) }; };
const pub = (u) => ({ id: u.id, aud: "authenticated", role: "authenticated", email: u.email, email_confirmed_at: new Date().toISOString(), user_metadata: u.meta, app_metadata: { provider: "email" }, created_at: u.created });
const send = (res, code, body, h = {}) => { res.writeHead(code, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "*", "Access-Control-Expose-Headers": "*", ...h }); res.end(body === undefined ? "" : JSON.stringify(body)); };
const who = (req) => tokens.get((req.headers.authorization || "").replace(/^Bearer /i, ""));
const read = (req) => new Promise((ok) => { const c = []; req.on("data", (d) => c.push(d)); req.on("end", () => ok(Buffer.concat(c))); });
http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") return send(res, 204);
  const u = new URL(req.url, "http://x"); const p = u.pathname; const raw = await read(req);
  const body = () => { try { return JSON.parse(raw.toString() || "{}"); } catch { return {}; } };
  // auth
  if (p === "/auth/v1/signup") { const b = body(); if ([...users.values()].some((x) => x.email === b.email)) return send(res, 422, { code: 422, error_code: "user_already_exists", msg: "User already registered" }); const usr = { id: randomUUID(), email: b.email, pass: b.password, meta: b.data || {}, created: new Date().toISOString() }; users.set(usr.id, usr); db.profiles.push({ id: usr.id, full_name: usr.meta.full_name || null, cv: null, theme: null, created_at: usr.created, updated_at: usr.created }); return send(res, 200, session(usr)); }
  if (p === "/auth/v1/token") { const b = body(); const g = u.searchParams.get("grant_type"); if (g === "password") { const usr = [...users.values()].find((x) => x.email === b.email && x.pass === b.password); return usr ? send(res, 200, session(usr)) : send(res, 400, { error: "invalid_grant", error_description: "Invalid login credentials", error_code: "invalid_credentials", msg: "Invalid login credentials" }); } if (g === "refresh_token") { const id = tokens.get("r:" + b.refresh_token); return id ? send(res, 200, session(users.get(id))) : send(res, 400, { error: "invalid_grant" }); } }
  if (p === "/auth/v1/user") { const id = who(req); if (!id) return send(res, 401, { msg: "invalid JWT", code: 401, error_code: "bad_jwt" }); const usr = users.get(id); if (req.method === "PUT") { const b = body(); if (b.password) usr.pass = b.password; } return send(res, 200, pub(usr)); }
  if (p === "/auth/v1/logout") return send(res, 204);
  // storage
  if (p.startsWith("/storage/v1/object/list/")) { const b = body(); return send(res, 200, [...files.keys()].filter((k) => k.startsWith(`uploads/${b.prefix}/`)).map((k) => ({ name: k.split("/").pop() }))); }
  if (p.startsWith("/storage/v1/object/sign/")) return send(res, 200, { signedURL: "/x" });
  if (p.startsWith("/storage/v1/object/")) { const key = p.replace("/storage/v1/object/", ""); if (req.method === "DELETE") { body().prefixes?.forEach((k) => files.delete("uploads/" + k)); return send(res, 200, []); } const id = who(req); if (!id || key.split("/")[1] !== id) return send(res, 403, { statusCode: "403", error: "Unauthorized", message: "new row violates row-level security policy" }); files.set(key, raw); return send(res, 200, { Key: key, Id: randomUUID() }); }
  // rest
  const m = p.match(/^\/rest\/v1\/(\w+)$/);
  if (m) {
    const id = who(req); const t = db[m[1]]; if (!t) return send(res, 404, {});
    const own = (r) => id && (m[1] === "profiles" ? r.id === id : r.user_id === id);
    const filt = [...u.searchParams.entries()].filter(([k]) => !["select", "order", "limit", "columns"].includes(k));
    const match = (r) => own(r) && filt.every(([k, v]) => { const [op, val] = [v.slice(0, v.indexOf(".")), v.slice(v.indexOf(".") + 1)]; return op === "eq" ? String(r[k]) === val : op === "neq" ? String(r[k]) !== val : true; });
    const single = (req.headers.accept || "").includes("vnd.pgrst.object");
    const out = (rows) => single ? (rows.length ? send(res, 200, rows[0]) : send(res, 406, { code: "PGRST116", message: "no rows" })) : send(res, 200, rows);
    if (req.method === "GET") { let rows = t.filter(match); const o = u.searchParams.get("order"); if (o) { const [col, dir] = o.split("."); rows = [...rows].sort((a, b) => (a[col] < b[col] ? -1 : 1) * (dir === "desc" ? -1 : 1)); } const l = +u.searchParams.get("limit"); if (l) rows = rows.slice(0, l); return out(rows); }
    if (req.method === "POST") { const b = body(); const list = Array.isArray(b) ? b : [b]; const now = new Date().toISOString(); const made = list.map((r) => ({ id: randomUUID(), entry: "cv", job_ad: null, src_lang: "ar", source_path: null, cv: {}, review: { ok: {}, skipped: {}, trOk: false, flags: {} }, docs: null, template: "modern", accent: "#C9A24B", ats: null, chats: { cv: [], letter: [] }, status: "draft", downloaded: false, created_at: now, updated_at: now, ...r })); if (made.some((r) => !own(r))) return send(res, 403, { message: "rls" }); t.push(...made); return out(made); }
    if (req.method === "PATCH") { const b = body(); const rows = t.filter(match); rows.forEach((r) => Object.assign(r, b, { updated_at: new Date().toISOString() })); return out(rows); }
    if (req.method === "DELETE") { const rows = t.filter(match); db[m[1]] = t.filter((r) => !rows.includes(r)); return out(rows); }
  }
  send(res, 404, { p });
}).listen(54321, () => console.log("mock supabase :54321"));
