// Receives every form on the public website, saves it in Netlify Blobs (read by /manage),
// then passes a copy to Netlify Forms so email alerts and CSV downloads keep working.
import { getStore } from "@netlify/blobs";

const KINDS = ["registration", "volunteer", "partnership", "support", "contact", "newsletter"];
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export default async (request) => {
  if (request.method !== "POST") return json({ error: "Use POST" }, 405);
  const raw = await request.text();
  if (raw.length > 120000) return json({ error: "Too large" }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: "Bad request" }, 400); }
  const { kind, data, trap } = body || {};
  if (!KINDS.includes(kind) || !data || typeof data !== "object" || Array.isArray(data)) return json({ error: "Bad request" }, 400);
  if (trap) return json({ ok: true });            // a bot filled the hidden field: pretend it worked

  const clean = {};
  for (const [k, v] of Object.entries(data).slice(0, 60)) {
    if (!/^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(k)) continue;
    clean[k] = (Array.isArray(v) ? v.join(", ") : String(v ?? "")).slice(0, 6000);
  }
  const submittedAt = new Date().toISOString();
  const key = `${kind}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  await getStore("submissions").setJSON(key, { kind, data: clean, submittedAt });

  try {                                             // copy to Netlify Forms; never fails the visitor
    await fetch(new URL("/", request.url), {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ "form-name": kind, ...clean }).toString(),
      signal: AbortSignal.timeout(5000),
    });
  } catch { /* saved already */ }
  return json({ ok: true });
};

export const config = { path: "/api/submit" };
