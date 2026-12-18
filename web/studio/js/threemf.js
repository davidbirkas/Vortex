// 3MF writer for PreForm's preform://open links: the whole kit as ONE object (one mesh holding every
// part as its own closed body), so PreForm imports it as a single model without asking whether to keep
// the parts separate. The page then splits it into its bodies through the local API and names each body
// after the part placed there. Parts are laid out in rows, 6 mm apart, so no two bodies touch.
// Units: millimetres; each part keeps its own orientation (only moved).
import { readSTL, weld } from "./mesh.js";
import { zipDeflated } from "./zip.js";

const num = (v) => { const s = v.toFixed(4); return s.includes(".") ? s.replace(/\.?0+$/, "") : s; };
const GAP = 6, ROW = 420;   // mm between parts; row length before starting a new row

/**
 * parts: [{name, stl: Uint8Array (binary STL), count}] →
 * {blob (model/3mf), placed: [{part, x, y}]}: the X/Y centre of every copy, for matching the split bodies.
 */
export async function make3mf(parts, objectName = "VORTEX kit") {
  const meshes = parts.map((p) => {
    const { pos, idx } = weld(readSTL(p.stl));
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity;
    for (let k = 0; k < pos.length; k += 3) {
      x0 = Math.min(x0, pos[k]); x1 = Math.max(x1, pos[k]); y0 = Math.min(y0, pos[k + 1]); y1 = Math.max(y1, pos[k + 1]); z0 = Math.min(z0, pos[k + 2]);
    }
    return { ...p, pos, idx, x0, y0, z0, w: x1 - x0, d: y1 - y0 };
  });
  // shelf layout, biggest footprints first so rows stay even
  const copies = meshes.flatMap((m) => Array(m.count).fill(m)).sort((a, b) => b.d - a.d || b.w - a.w);
  const v = [], t = [], placed = [];
  let x = 0, y = 0, rowDepth = 0, base = 0;
  for (const m of copies) {
    if (x > 0 && x + m.w > ROW) { x = 0; y += rowDepth + GAP; rowDepth = 0; }
    const dx = x - m.x0, dy = y - m.y0, dz = -m.z0;   // part's lower-left corner to (x, y), sitting on z = 0
    for (let k = 0; k < m.pos.length; k += 3) v.push(`<vertex x="${num(m.pos[k] + dx)}" y="${num(m.pos[k + 1] + dy)}" z="${num(m.pos[k + 2] + dz)}"/>`);
    for (let k = 0; k < m.idx.length; k += 3) t.push(`<triangle v1="${m.idx[k] + base}" v2="${m.idx[k + 1] + base}" v3="${m.idx[k + 2] + base}"/>`);
    base += m.pos.length / 3;
    placed.push({ part: m.name, x: x + m.w / 2, y: y + m.d / 2 });
    x += m.w + GAP; rowDepth = Math.max(rowDepth, m.d);
  }
  const model = `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">` +
    `<metadata name="Application">VORTEX Studio</metadata><resources><object id="1" name="${objectName}" type="model"><mesh><vertices>${v.join("")}</vertices>` +
    `<triangles>${t.join("")}</triangles></mesh></object></resources><build><item objectid="1"/></build></model>`;
  const blob = await zipDeflated([
    { name: "[Content_Types].xml", data: `<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>` },
    { name: "_rels/.rels", data: `<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>` },
    { name: "3D/3dmodel.model", data: model },
  ], "model/3mf");
  return { blob, placed };
}
