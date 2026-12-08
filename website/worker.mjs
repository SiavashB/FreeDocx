import { pageView, download } from "./product-analytics.mjs";

const host = "freedocx.thirdeyeds.com";
const pages = new Set(["/", "/guides/edit-word-document-on-mac/", "/privacy/"]);
const archive = /^\/downloads\/(FreeDocx-[A-Za-z0-9._-]+\.(?:dmg|zip))$/;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const production = url.hostname === host && url.protocol === "https:";
    if (url.pathname === "/_analytics/view") {
      return production ? pageView(request, env, ctx, "freedocx", pages) : new Response(null, { status: 404 });
    }
    const response = await env.ASSETS.fetch(request);
    const file = archive.exec(url.pathname);
    if (!file || !response.ok) return response;
    if (production) download(request, response, env, ctx, "freedocx", url.pathname, file[1]);
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", "private, no-store");
    headers.set("Content-Disposition", 'attachment; filename="' + file[1] + '"');
    return new Response(response.body, { status: response.status, headers });
  },
};
