// Meshes ship as <name>.stl.txt: base64 of the deflated STL (the artifact host serves no .stl).
const B64 = new Uint8Array(128); "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".split("").forEach((c, i) => { B64[c.charCodeAt(0)] = i; });
function b64(txt) {
  txt = txt.replace(/[^A-Za-z0-9+/]/g, "");
  const n = Math.floor(txt.length * 3 / 4), out = new Uint8Array(n); let o = 0;
  for (let i = 0; i < txt.length; i += 4) {
    const a = B64[txt.charCodeAt(i)], b = B64[txt.charCodeAt(i + 1)], c = B64[txt.charCodeAt(i + 2)] || 0, d = B64[txt.charCodeAt(i + 3)] || 0;
    const v = (a << 18) | (b << 12) | (c << 6) | d;
    if (o < n) out[o++] = v >> 16; if (o < n) out[o++] = (v >> 8) & 255; if (o < n) out[o++] = v & 255;
  }
  return out;
}
/** url of the mesh without ".txt", e.g. new URL("assets/parts/ring_round.stl", base) */
export async function fetchMesh(url) {
  const r = await fetch(url + ".txt");
  if (!r.ok) throw new Error(`Couldn't load ${url} (${r.status})`);
  const packed = b64(await r.text());
  const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
