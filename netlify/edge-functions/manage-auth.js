// Locks /manage behind a username and password, checked on Netlify's servers
// before the page is sent, and serves the staff data under /manage/api/. Set ADMIN_USER and ADMIN_PASSWORD in
// Netlify: Site configuration > Environment variables. Nothing secret lives in this file.

import { getStore } from "@netlify/blobs";

const enc = new TextEncoder();
const same = (a, b) => {               // compare without leaking timing
  const x = enc.encode(a), y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
};

export default async (request, context) => {
  const user = Netlify.env.get("ADMIN_USER");
  const pass = Netlify.env.get("ADMIN_PASSWORD");
  if (!user || !pass) {
    return new Response("The staff area is not set up yet. Add ADMIN_USER and ADMIN_PASSWORD in Netlify's environment variables.", { status: 503 });
  }
  const header = request.headers.get("authorization") || "";
  const [scheme, encoded] = header.split(" ");
  if (scheme === "Basic" && encoded) {
    let decoded = "";
    try { decoded = atob(encoded); } catch { decoded = ""; }
    const i = decoded.indexOf(":");
    if (i > -1 && same(decoded.slice(0, i), user) && same(decoded.slice(i + 1), pass)) {
      if (new URL(request.url).pathname.startsWith("/manage/api/")) return api(request);
      const res = await context.next();
      res.headers.set("Cache-Control", "no-store");
      res.headers.set("X-Robots-Tag", "noindex, nofollow");
      return res;
    }
  }
  return new Response("Staff sign-in required.", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="YU Initiative staff", charset="UTF-8"', "Cache-Control": "no-store" },
  });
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
