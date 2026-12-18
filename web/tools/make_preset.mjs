// Turns a sculpted / Meshy model into a ready-made blade for the website's blade picker, with the
// website's own converter (studio/js/convert.js), so the result is what an upload would give
// (no engraved name). Writes:
//   stl/blade_<id>.stl                              the full blade (for printing, PreForm, the docs)
//   web/studio/assets/presets/blade_<id>.stl.txt    the picker's copy: ≤150k triangles, deflated, base64
// and prints the website's five checks. The picture is rendered separately (see make_preset_picture.sh).
//   node web/tools/make_preset.mjs <model.stl|obj|glb> <id> [--up=+z|-z|+y|-y|+x|-x] [--rotate=DEG] [--mirror]
import fs from "node:fs"; import path from "node:path"; import zlib from "node:zlib"; import { fileURLToPath } from "node:url";
import Module from "manifold-3d"; import { MeshoptSimplifier as MS } from "meshoptimizer";
import { readMesh, writeSTL, weld, compact, soupFromIndexed, meshCheck, massProps, outlineRadius } from "../studio/js/mesh.js";
import { convertBlade, fitChecks, manifoldFromSoup, STD, guessUp } from "../studio/js/convert.js";

const [src, id, ...flags] = process.argv.slice(2);
if (!src || !id || !/^[a-z0-9_]+$/.test(id)) { console.error("usage: node web/tools/make_preset.mjs <model> <id> [--up=±axis] [--rotate=DEG] [--mirror]"); process.exit(2); }
const opt = Object.fromEntries(flags.map((f) => f.replace(/^--/, "").split("=")).map(([k, v]) => [k, v ?? true]));
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const wasm = await Module(); wasm.setup(); await MS.ready;
const load = (f) => manifoldFromSoup(wasm, readMesh(fs.readFileSync(f), f));
const helpers = Object.fromEntries(["envelope", "fill", "cuts", "detents"].map((h) => [h, load(path.join(ROOT, `build/web/mesh_blade_${h}.stl`))]));
const parts = Object.fromEntries(["ring_round", "ring_wing", "ring_round_solid", "ring_wing_solid", "driver_flat", "driver_dome", "driver_orbit"]
  .map((p) => [p, load(path.join(ROOT, `stl/${p}.stl`))]));

const art = readMesh(fs.readFileSync(src), src);
const guess = guessUp(art);
const up = opt.up || guess.up;
console.log(`${path.basename(src)}: ${(art.length / 9).toLocaleString()} triangles; art side guess ${guess.up}${guess.confident ? "" : " (not sure)"}; using ${up}`);
const { manifold, report: r, log } = convertBlade({ wasm, MS }, art, helpers, {
  up, rotate: +(opt.rotate || 0), mirror: !!opt.mirror, label: null, progress: (m, f) => process.stdout.write(`\r  ${Math.round(f * 100)}% ${m}`.padEnd(60)) });
process.stdout.write("\n");

// the same five checks the website shows
const g = manifold.getMesh(), fc = fitChecks(wasm, manifold, parts, helpers);
const mc = meshCheck(g.vertProperties, g.triVerts, g.numProp), mp = massProps(g.vertProperties, g.triVerts, g.numProp);
const outline = Math.min(...outlineRadius(g.vertProperties, g.triVerts, g.numProp)), com = Math.hypot(mp.com[0], mp.com[1]);
const maxOverlap = Math.max(...fc.overlaps.map((o) => o.overlap));
const checks = [
  [maxOverlap < 0.001, `clears both rings and the tips (overlap ${maxOverlap.toFixed(3)} mm³)`],
  [fc.outside < 0.001, `launcher openings, hub and tip socket intact (outside ${fc.outside.toFixed(3)} mm³)`],
  [outline >= 24.4, `covers the ring from above (outline ≥ ${outline.toFixed(2)} mm)`],
  [mc.shells === 1 && mc.nonManifoldEdges === 0, `one closed solid (${mc.shells} shell, ${mc.nonManifoldEdges} open edges)`],
  [com < 0.003, `balanced (centre of mass ${com.toFixed(4)} mm off the axis)`],
];
for (const [ok, t] of checks) console.log(`  ${ok ? "✓" : "✗"} ${t}`);
console.log(`  mass ~${(mp.volume / 1000 * 1.15).toFixed(1)} g, height ${r.zMax.toFixed(1)} mm, spin inertia ~${(mp.izz / 1000 * STD.DENSITY / 100 * 1.15 / 1.1).toFixed(0)} g·cm², teeth ${r.teeth.kind}`);
for (const l of log.filter((l) => !l.startsWith("pass"))) console.log("  note: " + l);
if (!checks.every(([ok]) => ok)) { console.error("Not written: a check failed."); process.exit(1); }

// full blade, then the picker's lighter copy (as tools/export_web_assets.sh packs presets)
const soup = soupFromIndexed(g.vertProperties, g.triVerts, g.numProp);
fs.writeFileSync(path.join(ROOT, `stl/blade_${id}.stl`), writeSTL(soup, `VORTEX blade_${id}`));
let light = soup;
if (soup.length / 9 > 150000) {
  const w = weld(soup); const [idx] = MS.simplify(w.idx, w.pos, 3, 150000 * 3, 0.01, []);
  const c = compact({ pos: w.pos, idx }); light = soupFromIndexed(c.pos, c.idx);
}
const packed = zlib.deflateSync(writeSTL(light, `VORTEX blade_${id}`), { level: 9 }).toString("base64");
fs.writeFileSync(path.join(ROOT, `web/studio/assets/presets/blade_${id}.stl.txt`), packed);
console.log(`wrote stl/blade_${id}.stl (${(soup.length / 9).toLocaleString()} tris) and presets/blade_${id}.stl.txt (${(light.length / 9).toLocaleString()} tris, ${(packed.length / 1e6).toFixed(1)} MB)`);
manifold.delete();
