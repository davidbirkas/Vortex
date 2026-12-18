// 3MF writer for PreForm's preform://open links: the whole kit as ONE object (one mesh holding every
// part as its own closed body), so PreForm imports it as a single model without asking whether to keep
// the parts separate. The page then splits it into its bodies through the local API and names each body
// after the part placed there.
// The kit is packed to fit inside `volume` (the smallest open build), or PreForm asks what to do with a
// model too big for it: parts go in rows on the plate, 6 mm apart, then in layers stacked upward. A part
// too big as it lies is turned (90° flat, or stood on end); `placed` records that turn so the page can
// undo it when it orients the part. Units: millimetres.
import { readSTL, weld } from "./mesh.js";
import { zipDeflated } from "./zip.js";

const num = (v) => { const s = v.toFixed(4); return s.includes(".") ? s.replace(/\.?0+$/, "") : s; };
const GAP = 6;
// turns tried, in order, for a part that doesn't fit as it lies (3×3, rows; v' = M·v)
const TURNS = [
  null,
  [[0, -1, 0], [1, 0, 0], [0, 0, 1]],    // 90° about Z (lying flat)
  [[0, 0, -1], [0, 1, 0], [1, 0, 0]],    // stood on end: its X becomes Z
  [[1, 0, 0], [0, 0, -1], [0, 1, 0]],    // stood on end: its Y becomes Z
  [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],   // X up, then turned flat
];
const apply = (M, x, y, z) => M ? [M[0][0] * x + M[0][1] * y + M[0][2] * z, M[1][0] * x + M[1][1] * y + M[1][2] * z, M[2][0] * x + M[2][1] * y + M[2][2] * z] : [x, y, z];

/**
 * parts: [{name, stl: Uint8Array (binary STL), count}], volume: {x, y, z} to fit in (mm) →
 * {blob (model/3mf), placed: [{part, x, y, w, d, turn}], fits}: every copy's X/Y centre and footprint, and the
 * turn (3×3) it was given, for matching the split bodies and undoing the turn; fits: false when the kit
 * couldn't be packed into the volume (PreForm will then ask about models outside the build volume).
 */
export async function make3mf(parts, objectName = "VORTEX kit", volume = { x: 200, y: 125, z: 210 }) {
  const meshes = parts.map((p) => {
    const { pos, idx } = weld(readSTL(p.stl));
    // first turn that makes the part fit the volume (else none: PreForm will say it's too big)
    let pick = null;
    for (const T of TURNS) {
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let k = 0; k < pos.length; k += 3) {
        const q = apply(T, pos[k], pos[k + 1], pos[k + 2]);
        for (let a = 0; a < 3; a++) { if (q[a] < lo[a]) lo[a] = q[a]; if (q[a] > hi[a]) hi[a] = q[a]; }
      }
      const c = { turn: T, lo, w: hi[0] - lo[0], d: hi[1] - lo[1], h: hi[2] - lo[2] };
      if (!pick) pick = c;
      if (c.w <= volume.x && c.d <= volume.y && c.h <= volume.z) { pick = c; break; }
    }
    return { ...p, pos, idx, ...pick };
  });
  // Tall parts first, then by footprint: each takes a spot on the plate (rows, 6 mm apart); when the plate
  // is full, a part goes on top of the lowest stack whose spot holds its footprint and still has the height
  // for it. Stacked parts never touch (6 mm between them) and nothing leaves the volume when it can fit.
  const copies = meshes.flatMap((m) => Array(m.count).fill(m))
    .sort((a, b) => (b.h > volume.z / 2) - (a.h > volume.z / 2) || b.w * b.d - a.w * a.d);
  const v = [], t = [], placed = [], spots = [], at = [];
  let x = 0, y = 0, rowDepth = 0, base = 0, fits = true;
  for (const m of copies) {
    let a = null;
    if (x > 0 && x + m.w > volume.x) { x = 0; y += rowDepth + GAP; rowDepth = 0; }
    if (x + m.w <= volume.x && y + m.d <= volume.y) {   // a new spot on the plate
      a = { x, y, z: 0 }; spots.push({ x, y, w: m.w, d: m.d, top: m.h });
      x += m.w + GAP; rowDepth = Math.max(rowDepth, m.d);
    } else {                                           // on top of a stack
      const s = spots.filter((s) => m.w <= s.w && m.d <= s.d && s.top + GAP + m.h <= volume.z).sort((a, b) => a.top - b.top)[0];
      if (s) { a = { x: s.x, y: s.y, z: s.top + GAP }; s.top = a.z + m.h; }
      else { a = { x, y: Math.max(y, volume.y + GAP), z: 0 }; x += m.w + GAP; fits = false; }   // doesn't fit anywhere: PreForm will say so
    }
    at.push({ m, ...a });
  }
  // centre the kit on (0, 0): PreForm's build volume is centred there, and the kit should land inside it
  const cx = Math.max(...at.map((a) => a.x + a.m.w)) / 2, cy = Math.max(...at.map((a) => a.y + a.m.d)) / 2;
  for (const { m, x: ax, y: ay, z: az } of at) {
    const dx = ax - cx - m.lo[0], dy = ay - cy - m.lo[1], dz = az - m.lo[2];
    for (let k = 0; k < m.pos.length; k += 3) {
      const q = apply(m.turn, m.pos[k], m.pos[k + 1], m.pos[k + 2]);
      v.push(`<vertex x="${num(q[0] + dx)}" y="${num(q[1] + dy)}" z="${num(q[2] + dz)}"/>`);
    }
    for (let k = 0; k < m.idx.length; k += 3) t.push(`<triangle v1="${m.idx[k] + base}" v2="${m.idx[k + 1] + base}" v3="${m.idx[k + 2] + base}"/>`);
    base += m.pos.length / 3;
    placed.push({ part: m.name, x: ax - cx + m.w / 2, y: ay - cy + m.d / 2, w: m.w, d: m.d, turn: m.turn });
  }
  const model = `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">` +
    `<metadata name="Application">VORTEX Studio</metadata><resources><object id="1" name="${objectName}" type="model"><mesh><vertices>${v.join("")}</vertices>` +
    `<triangles>${t.join("")}</triangles></mesh></object></resources><build><item objectid="1"/></build></model>`;
  const blob = await zipDeflated([
    { name: "[Content_Types].xml", data: `<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>` },
    { name: "_rels/.rels", data: `<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>` },
    { name: "3D/3dmodel.model", data: model },
  ], "model/3mf");
  return { blob, placed, fits: fits && meshes.every((m) => m.w <= volume.x && m.d <= volume.y && m.h <= volume.z) };
}
