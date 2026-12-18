// 3MF writer: one file holding every part of a kit, for PreForm's preform://open links.
// Each distinct part is stored once as a mesh object (named after the part) and placed once per copy,
// so 9 copies of a tip cost no more than one. Units: millimetres, the STLs' own coordinates.
import { readSTL, weld } from "./mesh.js";
import { zipDeflated } from "./zip.js";

const num = (v) => { const s = v.toFixed(4); return s.includes(".") ? s.replace(/\.?0+$/, "") : s; };

/**
 * parts: [{name, stl: Uint8Array (binary STL), count}] → {blob (model/3mf), placed: [{part, x, y}]}:
 * `placed` is where each copy's X/Y centre sits in the file, so pieces can be matched to parts by position
 * if PreForm brings the file in as one model that has to be split.
 */
export async function make3mf(parts) {
  const objects = [], items = [], placed = [];
  parts.forEach((p, i) => {
    const { pos, idx } = weld(readSTL(p.stl)), id = i + 1, v = [], t = [];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let k = 0; k < pos.length; k += 3) { x0 = Math.min(x0, pos[k]); x1 = Math.max(x1, pos[k]); y0 = Math.min(y0, pos[k + 1]); y1 = Math.max(y1, pos[k + 1]); }
    for (let k = 0; k < pos.length; k += 3) v.push(`<vertex x="${num(pos[k])}" y="${num(pos[k + 1])}" z="${num(pos[k + 2])}"/>`);
    for (let k = 0; k < idx.length; k += 3) t.push(`<triangle v1="${idx[k]}" v2="${idx[k + 1]}" v3="${idx[k + 2]}"/>`);
    objects.push(`<object id="${id}" name="${p.name}" type="model"><mesh><vertices>${v.join("")}</vertices><triangles>${t.join("")}</triangles></mesh></object>`);
    for (let c = 0; c < p.count; c++) {
      const dx = 70 * (items.length % 6), dy = 70 * Math.floor(items.length / 6);
      items.push(`<item objectid="${id}" transform="1 0 0 0 1 0 0 0 1 ${dx} ${dy} 0"/>`);
      placed.push({ part: p.name, x: dx + (x0 + x1) / 2, y: dy + (y0 + y1) / 2 });
    }
  });
  const model = `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">` +
    `<metadata name="Application">VORTEX Studio</metadata><resources>${objects.join("")}</resources><build>${items.join("")}</build></model>`;
  const blob = await zipDeflated([
    { name: "[Content_Types].xml", data: `<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>` },
    { name: "_rels/.rels", data: `<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>` },
    { name: "3D/3dmodel.model", data: model },
  ], "model/3mf");
  return { blob, placed };
}
