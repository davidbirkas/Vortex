// VORTEX relay (Cloudflare Worker). Two jobs:
//
// 1. Meshy downloads: Meshy's file server (assets.meshy.ai) sends no CORS headers, so the VORTEX
//    Studio page can't read a finished model from it. This fetches the file and passes it on.
//    Only assets.meshy.ai links (already signed by Meshy), only for the VORTEX Studio page.
//      GET /?url=<https://assets.meshy.ai/...>
//
// 2. Hand-off to PreForm: the page uploads a kit as one 3MF, gets an HTTPS link back, and opens
//    preform://open?file=<link>. PreForm downloads the file from here (no cookies, User-Agent
//    PreForm/<version>). Files live in Workers KV for an hour, at a random, unguessable address.
//      POST /files          body: the file (≤ 25 MB), header X-File-Name: kit.3mf   (page only)
//      GET  /files/<id>/<name>                                                        (anyone with the link)
//
// The Meshy API key never passes through here. Publish: cd relay && npx wrangler deploy

const ALLOWED_ORIGINS = new Set([
  "https://davidbirkas.github.io",
  "http://localhost:8765",
  "http://127.0.0.1:8765",
]);
const MESHY_HOST = "assets.meshy.ai";
const FILE_TTL = 3600;                    // seconds a hand-off file is kept
const MAX_FILE = 25 * 1024 * 1024;        // Workers KV's limit for one value
const FILE_NAME = /^[A-Za-z0-9_.-]{1,80}\.(3mf|stl)$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    const allowed = ALLOWED_ORIGINS.has(origin);
    const cors = { Vary: "Origin", ...(allowed ? { "Access-Control-Allow-Origin": origin } : {}) };
    const reply = (status, text) => new Response(text, { status, headers: { ...cors, "Content-Type": "text/plain" } });

    if (request.method === "OPTIONS") {
      return new Response(null, { status: allowed ? 204 : 403, headers: { ...cors,
        "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Headers": "Content-Type, X-File-Name",
        "Access-Control-Max-Age": "86400" } });
    }

    // --- hand-off files for PreForm
    if (url.pathname === "/files" && request.method === "POST") {
      if (!allowed) return reply(403, "Uploads are only accepted from the VORTEX Studio page.");
      const name = request.headers.get("X-File-Name") || "";
      if (!FILE_NAME.test(name)) return reply(400, "Name the file with X-File-Name, ending in .3mf or .stl.");
      const length = +(request.headers.get("Content-Length") || 0);
      if (length > MAX_FILE) return reply(413, "The file is larger than 25 MB.");
      const body = await request.arrayBuffer();
      if (!body.byteLength) return reply(400, "The file is empty.");
      if (body.byteLength > MAX_FILE) return reply(413, "The file is larger than 25 MB.");
      const id = crypto.randomUUID().replace(/-/g, "");
      await env.FILES.put(id, body, { expirationTtl: FILE_TTL, metadata: { name, size: body.byteLength } });
      const link = `${url.origin}/files/${id}/${name}`;
      return new Response(JSON.stringify({ url: link, expiresIn: FILE_TTL, size: body.byteLength }),
        { status: 201, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
    }
    const m = url.pathname.match(/^\/files\/([0-9a-f]{32})\/([^/]+)$/);
    if (m && request.method === "GET") {
      const { value, metadata } = await env.FILES.getWithMetadata(m[1], "arrayBuffer");
      if (!value || metadata?.name !== decodeURIComponent(m[2])) return reply(404, "This file has expired or doesn't exist.");
      return new Response(value, { status: 200, headers: { ...cors, "Cache-Control": "no-store",
        "Content-Type": m[2].endsWith(".3mf") ? "model/3mf" : "model/stl",
        "Content-Disposition": `attachment; filename="${metadata.name}"`, "Content-Length": String(value.byteLength) } });
    }

    // --- Meshy downloads
    if (request.method !== "GET") return reply(405, "Only GET is supported here.");
    if (!allowed) return reply(403, "This relay only serves the VORTEX Studio page.");
    let target;
    try { target = new URL(url.searchParams.get("url") || ""); }
    catch { return reply(400, "Pass the Meshy file link as ?url=..."); }
    if (target.protocol !== "https:" || target.hostname !== MESHY_HOST) return reply(400, "Only Meshy file links (https://assets.meshy.ai/...) are relayed.");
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
