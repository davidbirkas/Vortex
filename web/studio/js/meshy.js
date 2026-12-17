// Meshy API v2 straight from the browser (Meshy's API allows cross-origin calls).
// Docs: https://docs.meshy.ai/api/text-to-3d, https://docs.meshy.ai/api/image-to-3d
// The key is kept in this browser's localStorage on this computer only.

const API = "https://api.meshy.ai", KEY = "vortex-meshy-key";
// Meshy's file server sends no CORS headers, so finished models are fetched through our relay
// (relay/meshy-relay.js, a Cloudflare Worker). Empty = no relay: the page offers the link instead.
const RELAY = "https://vortex-meshy-relay.davidbirkas.workers.dev/";
export function getKey() { try { return localStorage.getItem(KEY) || ""; } catch { return ""; } }
export function setKey(k) { localStorage.setItem(KEY, k.trim()); }
export function forgetKey() { try { localStorage.removeItem(KEY); } catch {} }

async function call(method, path, body) {
  const key = getKey(); if (!key) throw new Error("Save your Meshy API key first.");
  let r;
  try {
    r = await fetch(API + path, { method, headers: { Authorization: `Bearer ${key}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined });
  } catch (e) { throw new Error(`Couldn't reach Meshy (${e.message}).`); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(r.status === 401 ? "Meshy rejected the API key." : `Meshy: ${j.message || "HTTP " + r.status}`);
  return j;
}

// Meshy makes whatever the text describes, so the user's words become only the theme of a blade:
// the rest steers it to a flat, round, top-only disc the converter can turn into a VORTEX blade.
// Meshy accepts at most 800 characters; the template is ~430, the theme is capped at THEME_MAX.
export const THEME_MAX = 350;
export function bladePrompt(theme) {
  const t = theme.trim().replace(/\s+/g, " ").replace(/[.\s]+$/, "").slice(0, THEME_MAX);
  return "Top-down concept of only the flat top blade layer of a battle top (Beyblade style): " +
    "a flat circular disc with no tip, no driver, no cone and no shaft underneath. " +
    `Theme: ${t}. ` +
    "Aggressive contact wings and attack points around the circular rim, a central emblem of the theme, " +
    "rotationally symmetric, shallow profile, flat underside, isolated single object on a plain white background, " +
    "high-quality 3D asset.";
}

/**
 * Text or image to 3D, without texture, as STL. onProgress(message, fraction).
 * Resolves {bytes} or, when Meshy's file server blocks the browser download, {url} to download by hand.
 */
export async function generate({ mode, prompt, imageDataUri }, onProgress = () => {}) {
  const body = { should_texture: false, target_formats: ["stl"] };
  let path;
  if (mode === "image") { path = "/openapi/v2/image-to-3d"; body.image_url = imageDataUri; }
  else { path = "/openapi/v2/text-to-3d"; body.prompt = bladePrompt(prompt).slice(0, 800); }
  onProgress("Sending the request to Meshy", 0.02);
  const task = await call("POST", path, body);
  const id = task.id || task.result;
  if (!id) throw new Error("Meshy didn't return a task id.");
  for (let i = 0; i < 360; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const t = await call("GET", `/openapi/v2/tasks/${encodeURIComponent(id)}`);
    if (t.status === "SUCCEEDED") {
      const url = t.output?.model_urls?.stl;
      if (!url) throw new Error("Meshy finished but gave no STL link.");
      onProgress("Downloading the model", 0.97);
      // directly first (in case Meshy ever allows it), then through the relay, else hand back the link
      for (const src of [url, RELAY && `${RELAY}?url=${encodeURIComponent(url)}`].filter(Boolean)) {
        try {
          const r = await fetch(src);
          if (r.ok) return { bytes: new Uint8Array(await r.arrayBuffer()), id };
        } catch {}
      }
      return { url, id };
    }
    if (t.status === "FAILED" || t.status === "CANCELED") throw new Error(`Meshy task failed: ${t.task_error?.message || t.status}`);
    onProgress(t.status === "PENDING" ? "Waiting in Meshy's queue" : `Meshy is generating (${t.progress ?? 0}%)`, 0.05 + 0.9 * (t.progress || 0) / 100);
  }
  throw new Error("Meshy took longer than 30 minutes; check the task on meshy.ai.");
}
