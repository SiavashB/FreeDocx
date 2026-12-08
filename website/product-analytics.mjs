const eventsUrl = "https://gesxgjsjrdwjpxebzqul.supabase.co/functions/v1/product-analytics";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function consentedVisitor(request) {
  const cookies = (request.headers.get("Cookie") || "").split(/;\s*/);
  const read = name => cookies.find(value => value.startsWith(name + "="))?.slice(name.length + 1) || "";
  if (!/^v1\.1[01]\.\d{4}-\d{2}-\d{2}$/.test(read("__Host-site_choices")) || read("nano_md_analytics_excluded") === "true" ||
      request.headers.get("Sec-GPC") === "1" || request.headers.get("DNT") === "1") return null;
  const purpose = [request.headers.get("Purpose"), request.headers.get("Sec-Purpose")].join(" ");
  if (/prefetch|prerender/i.test(purpose) || /bot|crawler|spider|headless|lighthouse|curl|wget/i.test(request.headers.get("User-Agent") || "")) return null;
  const visitor = read("__Host-site_visitor");
  return uuid.test(visitor) ? visitor : null;
}

function hostname(value) {
  return /^[a-z0-9.-]{1,253}$/i.test(value || "") ? value.toLowerCase() : null;
}

async function insertEvent(key, event) {
  let failure = "network";
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise(resolve => setTimeout(resolve, 250 * attempt));
    try {
      const response = await fetch(eventsUrl, {
        method: "POST", redirect: "manual", signal: AbortSignal.timeout(3000),
        headers: { "X-Analytics-Key": key, "Content-Type": "application/json" },
        body: JSON.stringify(event),
      });
      await response.body?.cancel();
      if (response.ok || (attempt > 0 && response.status === 409)) return;
      failure = response.status;
      if (response.status !== 408 && response.status !== 429 && response.status < 500) break;
    } catch { /* Retry using the original event ID. */ }
  }
  console.error(JSON.stringify({ event: "analytics_write_failed", site: event.site, type: event.event_type, reason: failure }));
}

function record(request, env, ctx, site, fields) {
  const visitor = consentedVisitor(request);
  if (!visitor || !env.ANALYTICS_WRITE_KEY || env.DISABLE_DOWNLOAD_ANALYTICS === "true") return;
  ctx.waitUntil(insertEvent(env.ANALYTICS_WRITE_KEY, { id: crypto.randomUUID(), site, visitor_id: visitor, ...fields }));
}

export function pageView(request, env, ctx, site, pages) {
  const headers = { "Cache-Control": "no-store" };
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { ...headers, Allow: "POST" } });
  const path = request.headers.get("X-Page-Path");
  if (request.headers.get("Origin") !== new URL(request.url).origin || !pages.has(path)) {
    return new Response(null, { status: 400, headers });
  }
  record(request, env, ctx, site, { event_type: "page_view", path, referrer: hostname(request.headers.get("X-Referrer-Host")) });
  return new Response(null, { status: 204, headers });
}

export function download(request, response, env, ctx, site, path, fileName) {
  if (request.method !== "GET" || (response.status !== 200 && response.status !== 206)) return;
  if (response.status === 206 && !/^bytes 0-/.test(response.headers.get("Content-Range") || "")) return;
  let referrer = null;
  try { referrer = hostname(new URL(request.headers.get("Referer")).hostname); } catch { /* Direct download. */ }
  record(request, env, ctx, site, { event_type: "download", path, file_name: fileName, referrer });
}
