// Locks /manage behind a username and password, checked on Netlify's servers
// before the page is sent. Set ADMIN_USER and ADMIN_PASSWORD in
// Netlify: Site configuration > Environment variables. Nothing secret lives in this file.

const enc = new TextEncoder();
const same = (a, b) => {               // compare without leaking timing
  const x = enc.encode(a), y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
};

export default async (request, context) => {
  const user = Netlify.env.get("ADMIN_USER") || "yuadmin";
  const pass = Netlify.env.get("ADMIN_PASSWORD");
  if (!pass) {
    return new Response("The staff area is not set up yet. Add ADMIN_PASSWORD in Netlify's environment variables.", { status: 503 });
  }
  const header = request.headers.get("authorization") || "";
  const [scheme, encoded] = header.split(" ");
  if (scheme === "Basic" && encoded) {
    let decoded = "";
    try { decoded = atob(encoded); } catch { decoded = ""; }
    const i = decoded.indexOf(":");
    if (i > -1 && same(decoded.slice(0, i), user) && same(decoded.slice(i + 1), pass)) {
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

export const config = { path: ["/manage", "/manage/*"] };
