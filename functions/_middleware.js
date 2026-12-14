// Site-wide: keep the Cloudflare test address (*.workers.dev, *.pages.dev) out of search engines,
// so it never competes with toponepercentile.com. Everything else passes through unchanged.
export async function onRequest({ request, next }) {
  const res = await next();
  const host = new URL(request.url).hostname;
  if (!host.endsWith(".workers.dev") && !host.endsWith(".pages.dev")) return res;
  const out = new Response(res.body, res);
  out.headers.set("X-Robots-Tag", "noindex, nofollow");
  return out;
}
