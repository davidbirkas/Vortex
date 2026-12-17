// VORTEX Meshy relay (Cloudflare Worker).
// Meshy's file server (assets.meshy.ai) sends no CORS headers, so the VORTEX Studio page can't read
// a finished model from it. This worker fetches the file and passes it on with CORS headers.
// It only fetches assets.meshy.ai links (already signed by Meshy) and only answers the VORTEX Studio
// page, so it isn't a general proxy. The Meshy API key never passes through it.
//   GET /?url=<https://assets.meshy.ai/...>
// Publish: cd relay && npx wrangler deploy

const ALLOWED_ORIGINS = new Set([
  "https://davidbirkas.github.io",
  "http://localhost:8765",
  "http://127.0.0.1:8765",
]);
const ALLOWED_HOST = "assets.meshy.ai";

export default {
  async fetch(request) {
    const origin = request.headers.get("Origin") || "";
    const allowed = ALLOWED_ORIGINS.has(origin);
    const cors = { Vary: "Origin", ...(allowed ? { "Access-Control-Allow-Origin": origin } : {}) };
    const reply = (status, text) => new Response(text, { status, headers: { ...cors, "Content-Type": "text/plain" } });

    if (request.method === "OPTIONS") {
      return new Response(null, { status: allowed ? 204 : 403,
        headers: { ...cors, "Access-Control-Allow-Methods": "GET", "Access-Control-Max-Age": "86400" } });
    }
    if (request.method !== "GET") return reply(405, "Only GET is supported.");
    if (!allowed) return reply(403, "This relay only serves the VORTEX Studio page.");

    let target;
    try { target = new URL(new URL(request.url).searchParams.get("url") || ""); }
    catch { return reply(400, "Pass the Meshy file link as ?url=..."); }
    if (target.protocol !== "https:" || target.hostname !== ALLOWED_HOST) return reply(400, "Only Meshy file links (https://assets.meshy.ai/...) are relayed.");

    // no redirects: a redirect could lead away from assets.meshy.ai
    const upstream = await fetch(target.toString(), { redirect: "manual" });
    if (upstream.status >= 300 && upstream.status < 400) return reply(502, "Meshy's file server answered with a redirect.");
    const headers = { ...cors, "Cache-Control": "no-store",
      "Content-Type": upstream.headers.get("Content-Type") || "application/octet-stream" };
    const length = upstream.headers.get("Content-Length");
    if (length) headers["Content-Length"] = length;
    return new Response(upstream.body, { status: upstream.status, headers });   // streamed, not buffered
  },
};
