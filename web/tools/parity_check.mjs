// Parity test: run the web converter (studio/js/convert.js) on the Meshy
// source meshes and compare with the Blender-made blades in stl/.
//   node web/tools/parity_check.mjs [name ...]      (writes build/web/parity_<name>.stl)
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import Module from "manifold-3d"; import { MeshoptSimplifier as MS } from "meshoptimizer";
import opentype from "opentype.js";
import { readSTL, writeSTL, weld, massProps, soupFromIndexed } from "../studio/js/mesh.js";
import { convertBlade, fitChecks, manifoldFromSoup, STD, guessUp } from "../studio/js/convert.js";
import { labelContours } from "../studio/js/label.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const A = (p) => path.join(ROOT, "web/studio/assets", p);
const wasm = await Module(); wasm.setup(); await MS.ready;
const font = opentype.loadSync(A("font/LiberationSans-Bold.ttf"));
const load = (f) => manifoldFromSoup(wasm, readSTL(fs.readFileSync(f)));
const helpers = Object.fromEntries(["envelope", "fill", "cuts", "detents"].map((h) => [h, load(path.join(ROOT, `build/web/mesh_blade_${h}.stl`))]));
const parts = Object.fromEntries(["ring_round", "ring_wing", "ring_round_solid", "ring_wing_solid", "driver_flat", "driver_dome", "driver_orbit"]
  .map((p) => [p, load(path.join(ROOT, `stl/${p}.stl`))]));

const UPS = { dragon: "+z", goldendoodle: "+z", monstertruck: "-y" };
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(UPS);
let fails = 0;
const row = (k, a, b, ok) => `  ${k.padEnd(22)} ${String(a).padStart(10)} ${String(b).padStart(10)}  ${ok ? "ok" : "FAIL"}`;
for (const n of names) {
  const art = readSTL(fs.readFileSync(path.join(ROOT, `meshes/${n}_meshy.stl`)));
  const guess = guessUp(art);
  const { manifold, report: r, log } = convertBlade({ wasm, MS }, art, helpers, {
    up: UPS[n], label: labelContours(font, n.toUpperCase()), progress: () => {} });
  const g = manifold.getMesh();
  fs.mkdirSync(path.join(ROOT, "build/web"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, `build/web/parity_${n}.stl`), writeSTL(soupFromIndexed(g.vertProperties, g.triVerts, g.numProp)));
  const ref = weld(readSTL(fs.readFileSync(path.join(ROOT, `stl/blade_${n}.stl`))));
  const rm = massProps(ref.pos, ref.idx); let rz = -Infinity; for (let i = 2; i < ref.pos.length; i += 3) rz = Math.max(rz, ref.pos[i]);
  const fc = fitChecks(wasm, manifold, parts, helpers);
  const massW = r.volume / 1000 * 1.15, massB = rm.volume / 1000 * 1.15, dm = Math.abs(massW / massB - 1);
  const maxOverlap = Math.max(...fc.overlaps.map((o) => o.overlap));
  const checks = [
    row("mass g (1.15)", massW.toFixed(2), massB.toFixed(2), dm < 0.03),
    row("height z", r.zMax.toFixed(2), rz.toFixed(2), Math.abs(r.zMax - rz) < 0.15),
    row("max overlap mm3", maxOverlap.toFixed(4), "0", maxOverlap < 0.001),
    row("outside allowed mm3", fc.outside.toFixed(4), "0", fc.outside < 0.001),
    row("outline r min", r.outlineMin.toFixed(2), ">= 24.4", r.outlineMin >= 24.4),
    row("shells / NM edges", `${r.shells}/${r.nonManifoldEdges}`, "1/0", r.shells === 1 && r.nonManifoldEdges === 0),
    row("CoM offset mm", r.comOffset.toFixed(4), "< 0.003", r.comOffset < 0.003),
    row("guessed art side", guess.up, UPS[n], guess.up === UPS[n]),
  ];
  const bad = checks.filter((c) => c.endsWith("FAIL") && !c.includes("guessed")).length;
  fails += bad;
  console.log(`== ${n}: ${r.sourceFaces.toLocaleString()} -> ${r.faces.toLocaleString()} tris, ${r.seconds.toFixed(1)} s ${bad ? "  <-- " + bad + " FAIL" : ""}`);
  console.log("  " + "".padEnd(22) + "       web    blender");
  console.log(checks.join("\n"));
  for (const l of log.filter((l) => !l.startsWith("pass"))) console.log("  note: " + l);
  manifold.delete();
}
console.log(fails ? `\n${fails} check(s) failed` : "\nall parity checks passed");
process.exit(fails ? 1 : 0);
