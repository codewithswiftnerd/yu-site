// Locks /manage behind the staff sign-in page (/manage/login). The username and password
// are checked on Netlify's servers, then a signed, HttpOnly cookie keeps the session.
// Also serves the staff data under /manage/api/.
// Set ADMIN_USER and ADMIN_PASSWORD in Netlify: Site configuration > Environment variables.
// Nothing secret lives in this file.
import { getStore } from "@netlify/blobs";

const enc = new TextEncoder();
const same = (a, b) => {               // compare without leaking timing
  const x = enc.encode(a), y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
};
const COOKIE = "yu_staff";
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
const sign = async (secret, msg) => {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(msg)));
};
// a session is "expiry.signature"; changing ADMIN_PASSWORD signs everyone out
const secretOf = (user, pass) => `yu-staff|${user}|${pass}`;
const makeToken = async (user, pass, days) => { const exp = String(Date.now() + days * 864e5); return `${exp}.${await sign(secretOf(user, pass), exp)}`; };
const validToken = async (tok, user, pass) => {
  const [exp, sig] = String(tok || "").split(".");
  if (!exp || !sig || !(+exp > Date.now())) return false;
  return same(sig, await sign(secretOf(user, pass), exp));
};
const cookieOf = req => {
  for (const c of (req.headers.get("cookie") || "").split(/;\s*/)) { const i = c.indexOf("="); if (i > 0 && c.slice(0, i) === COOKIE) return decodeURIComponent(c.slice(i + 1)); }
  return "";
};
const sessionCookie = (val, maxAge) => `${COOKIE}=${encodeURIComponent(val)}; Path=/manage; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
const withHeaders = res => {
  const r = new Response(res.body, res);
  r.headers.set("Cache-Control", "no-store"); r.headers.set("X-Robots-Tag", "noindex, nofollow");
  r.headers.set("X-Frame-Options", "DENY"); r.headers.set("Referrer-Policy", "no-referrer");
  return r;
};

// slow down guessing: 6 wrong tries from one address locks sign-in for 15 minutes
const LIMIT = 6, LOCK_MS = 15 * 60 * 1000;
const ipOf = (req, context) => String(context?.ip || req.headers.get("x-nf-client-connection-ip") || "unknown").replace(/[^\w.:-]/g, "");

async function login(request, context, user, pass) {
  const tries = getStore("staff-signin"), ip = ipOf(request, context);
  const rec = (await tries.get(ip, { type: "json" }).catch(() => null)) || { n: 0, t: 0 };
  if (rec.n >= LIMIT && Date.now() - rec.t < LOCK_MS) {
    const mins = Math.ceil((LOCK_MS - (Date.now() - rec.t)) / 60000);
    return out({ error: `Too many wrong attempts. Try again in ${mins} minute${mins > 1 ? "s" : ""}.` }, 429);
  }
  let body = {};
  try { body = await request.json(); } catch { /* empty */ }
  const ok = same(String(body.username || "").trim(), user) && same(String(body.password || ""), pass);
  if (!ok) {
    const n = Date.now() - rec.t > LOCK_MS ? 1 : rec.n + 1;
    await tries.setJSON(ip, { n, t: Date.now() });
    await new Promise(r => setTimeout(r, 700));
    const left = LIMIT - n;
    return out({ error: left > 0 ? `That username or password is not right. ${left} ${left === 1 ? "try" : "tries"} left.` : "Too many wrong attempts. Try again in 15 minutes." }, 401);
  }
  await tries.delete(ip).catch(() => {});
  const days = body.remember ? 30 : 0.5;
  const res = out({ ok: true });
  res.headers.append("Set-Cookie", sessionCookie(await makeToken(user, pass, days), Math.round(days * 86400)));
  return res;
}

export default async (request, context) => {
  const user = Netlify.env.get("ADMIN_USER");
  const pass = Netlify.env.get("ADMIN_PASSWORD");
  const path = new URL(request.url).pathname.replace(/\/+$/, "") || "/";
  const isLogin = path === "/manage/login";
  if (!user || !pass) {
    if (isLogin) return withHeaders(await context.next());
    return new Response("The staff area is not set up yet. Add ADMIN_USER and ADMIN_PASSWORD in Netlify's environment variables.", { status: 503 });
  }
  if (path === "/manage/api/login" && request.method === "POST") return login(request, context, user, pass);
  if (path === "/manage/api/logout") { const res = out({ ok: true }); res.headers.append("Set-Cookie", sessionCookie("", 0)); return res; }
  const signedIn = await validToken(cookieOf(request), user, pass);
  if (isLogin) {
    if (signedIn) return new Response(null, { status: 302, headers: { Location: "/manage/", "Cache-Control": "no-store" } });
    return withHeaders(await context.next());
  }
  if (!signedIn) {
    if (path.startsWith("/manage/api/")) return out({ error: "Signed out", signedOut: true }, 401);
    return new Response(null, { status: 302, headers: { Location: "/manage/login/", "Cache-Control": "no-store" } });
  }
  if (path.startsWith("/manage/api/")) return api(request);
  return withHeaders(await context.next());
};

const out = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
});
const KINDS = ["registration", "volunteer", "partnership", "support", "contact", "newsletter"];
const readAll = async (store, prefix) => {
  const { blobs } = await store.list(prefix ? { prefix } : {});
  const items = [];
  for (let i = 0; i < blobs.length; i += 25) {
    const part = await Promise.all(blobs.slice(i, i + 25).map(async b => ({ key: b.key, ...(await store.get(b.key, { type: "json" })) })));
    items.push(...part);
  }
  return items;
};

async function api(request) {
  const url = new URL(request.url), route = url.pathname.replace("/manage/api/", ""), m = request.method;
  try {
    if (route === "submissions") {
      const subs = getStore("submissions");
      if (m === "GET") {
        const items = (await readAll(subs)).filter(x => x.kind);
        items.sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)));
        return out({ items });
      }
      if (m === "DELETE") {
        const kind = url.searchParams.get("kind"), key = url.searchParams.get("key");
        if (key) { await subs.delete(key); return out({ ok: true, removed: 1 }); }
        if (!KINDS.includes(kind)) return out({ error: "Unknown list" }, 400);
        const { blobs } = await subs.list({ prefix: kind + "/" });
        for (const b of blobs) await subs.delete(b.key);
        return out({ ok: true, removed: blobs.length });
      }
    }
    if (route === "news") {
      const news = getStore("news");
      if (m === "GET") {
        const posts = await readAll(news, "post/");
        posts.sort((a, b) => String(b.date).localeCompare(String(a.date)));
        return out({ posts });
      }
      if (m === "POST") {
        const raw = await request.text();
        if (raw.length > 4_000_000) return out({ error: "The photo is too large." }, 413);
        const p = JSON.parse(raw), str = (v, n) => String(v ?? "").trim().slice(0, n);
        const title = str(p.title, 200), body = str(p.body, 20000);
        if (!title || !body) return out({ error: "Add a headline and the article text." }, 400);
        const id = "n" + Date.now();
        const date = /^\d{4}-\d{2}-\d{2}$/.test(p.date) ? p.date : new Date().toISOString().slice(0, 10);
        let img = "";
        if (typeof p.img === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(p.img)) {
          await news.set(`img/${id}`, p.img);
          img = `/api/news?img=${id}`;
        }
        const post = { id, title, cat: str(p.cat, 60) || "YU News", date, body, img };
        await news.setJSON(`post/${id}`, post);
        return out({ ok: true, post });
      }
      if (m === "DELETE") {
        const id = (url.searchParams.get("id") || "").replace(/[^\w-]/g, "");
        await news.delete(`post/${id}`); await news.delete(`img/${id}`);
        return out({ ok: true });
      }
    }
    return out({ error: "Not found" }, 404);
  } catch (e) {
    return out({ error: "Something went wrong: " + (e && e.message || e) }, 500);
  }
}

export const config = { path: ["/manage", "/manage/*"] };
