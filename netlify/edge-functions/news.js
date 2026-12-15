// Public list of news posts published from /manage, plus their photos.
import { getStore } from "@netlify/blobs";

export default async (request) => {
  const store = getStore("news");
  const img = new URL(request.url).searchParams.get("img");
  if (img) {
    const d = await store.get(`img/${img.replace(/[^\w-]/g, "")}`);
    const m = d && /^data:(image\/[\w+.-]+);base64,(.+)$/.exec(d);
    if (!m) return new Response("Not found", { status: 404 });
    const bytes = Uint8Array.from(atob(m[2]), c => c.charCodeAt(0));
    return new Response(bytes, { headers: { "Content-Type": m[1], "Cache-Control": "public, max-age=86400" } });
  }
  const { blobs } = await store.list({ prefix: "post/" });
  const posts = (await Promise.all(blobs.map(b => store.get(b.key, { type: "json" })))).filter(Boolean);
  posts.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return new Response(JSON.stringify(posts), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=30" } });
};

export const config = { path: "/api/news" };
