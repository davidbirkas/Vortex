// Builds web/studio/assets/ from the CAD outputs. Run via tools/export_web_assets.sh.
//   helpers/  envelope, fill, cuts (no name), detents   (binary STL)
//   parts/    every ready-made printable part             (binary STL)
//   presets/  the 11 existing blades (sculpted ones decimated to fit the 16 MB file limit)
//   guide/    assembly guide pictures;  font/ Liberation Sans Bold
import fs from "node:fs"; import path from "node:path"; import zlib from "node:zlib"; import { fileURLToPath } from "node:url";
import { MeshoptSimplifier as MS } from "meshoptimizer";
import { readSTL, writeSTL, weld, compact, soupFromIndexed } from "../studio/js/mesh.js";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(ROOT, "web/studio/assets");
await MS.ready;
const conv = (src, dst, faces) => {
  let soup = readSTL(fs.readFileSync(src));
  if (faces && soup.length / 9 > faces) {
    const w = weld(soup); const [idx] = MS.simplify(w.idx, w.pos, 3, faces * 3, 0.01, []);
    const c = compact({ pos: w.pos, idx }); soup = soupFromIndexed(c.pos, c.idx);
  }
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, writeSTL(soup, "VORTEX " + path.basename(dst, ".stl")));
  return `${path.relative(OUT, dst)} ${(soup.length / 9).toLocaleString()} tris ${(fs.statSync(dst).size / 1e6).toFixed(2)} MB`;
};
const log = [];
for (const h of ["envelope", "fill", "cuts", "detents"])
  log.push(conv(path.join(ROOT, `build/web/mesh_blade_${h}.stl`), path.join(OUT, `helpers/${h}.stl`)));
const PARTS = ["ring_round", "ring_wing", "ring_round_solid", "ring_wing_solid",
  "driver_flat", "driver_rubber", "driver_needle", "driver_ballpoint", "driver_dome", "driver_orbit",
  "driver_flat_gear", "driver_rubber_gear", "driver_dome_gear", "rubber_tip",
  "launcher_body", "launcher_lid", "rotor_pinion", "rotor_prongs", "rack"];
for (const p of PARTS) log.push(conv(path.join(ROOT, `stl/${p}.stl`), path.join(OUT, `parts/${p}.stl`)));
for (const b of ["striker", "bastion", "halo", "fang"])
  log.push(conv(path.join(ROOT, `stl/blade_${b}.stl`), path.join(OUT, `presets/blade_${b}.stl`)));
for (const b of ["dragon", "goldendoodle", "monstertruck", "triceratops"])
  log.push(conv(path.join(ROOT, `stl/blade_${b}.stl`), path.join(OUT, `presets/blade_${b}.stl`), 150000));
fs.mkdirSync(path.join(OUT, "guide"), { recursive: true });
for (const f of fs.readdirSync(path.join(ROOT, "docs/assembly-guide/img"))) if (f.endsWith(".png"))
  fs.copyFileSync(path.join(ROOT, "docs/assembly-guide/img", f), path.join(OUT, "guide", f));
fs.mkdirSync(path.join(OUT, "font"), { recursive: true });
const FONTS = "/Applications/OpenSCAD-2021.01.app/Contents/Resources/fonts/Liberation-2.00.1";
fs.copyFileSync(path.join(FONTS, "ttf/LiberationSans-Bold.ttf"), path.join(OUT, "font/LiberationSans-Bold.ttf"));
fs.copyFileSync(path.join(FONTS, "LICENSE"), path.join(OUT, "font/LICENSE-Liberation.txt"));
// the artifact host serves no .stl: ship each mesh as base64 of its deflated bytes (.stl.txt)
let raw = 0, packed = 0;
for (const dir of ["helpers", "parts", "presets"]) for (const f of fs.readdirSync(path.join(OUT, dir))) {
  if (!f.endsWith(".stl")) continue;
  const src = path.join(OUT, dir, f), b = fs.readFileSync(src);
  const txt = zlib.deflateSync(b, { level: 9 }).toString("base64");
  fs.writeFileSync(src + ".txt", txt); fs.rmSync(src);
  raw += b.length; packed += txt.length;
}
log.push(`packed meshes: ${(raw / 1e6).toFixed(1)} MB STL -> ${(packed / 1e6).toFixed(1)} MB .stl.txt`);
console.log(log.join("\n"));
