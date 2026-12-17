// Conversion worker: keeps the heavy geometry off the page's main thread.
// Messages in:  {id, type: "read", slot, bytes, filename}   (slot: "upload" or "meshy"; one model kept per slot)
//               {id, type: "convert", slot, opts}
//               {id, type: "check", bytes}             (fit checks for a ready blade)
// Messages out: {id, type: "progress", msg, frac} | {id, type: "done", ...} | {id, type: "error", message}
import Module from "https://cdn.jsdelivr.net/npm/manifold-3d@3.5.5/manifold.js";
import { MeshoptSimplifier as MS } from "https://cdn.jsdelivr.net/npm/meshoptimizer@1.3.0/meshopt_simplifier.js";
import { readMesh, readSTL, writeSTL, weld, compact, soupFromIndexed, meshCheck, massProps, outlineRadius } from "./mesh.js";
import { convertBlade, fitChecks, manifoldFromSoup, guessUp, STD } from "./convert.js";
import { fetchMesh } from "./assets.js";

let libs = null, helpers = null, parts = null;
const arts = {};   // slot -> triangle soup of the model read last into it
const CHECK_PARTS = ["ring_round", "ring_wing", "ring_round_solid", "ring_wing_solid", "driver_flat", "driver_dome", "driver_orbit"];

async function init(post) {
  if (libs) return;
  post("Loading the geometry engine", 0);
  // the WebAssembly binary is served with the page (CDN fetches are blocked in artifacts)
  const wasm = await Module({ locateFile: () => new URL("../vendor/manifold.wasm", import.meta.url).href }); wasm.setup(); await MS.ready;
  libs = { wasm, MS };
  const get = async (p) => manifoldFromSoup(wasm, readSTL(await fetchMesh(new URL(`../assets/${p}`, import.meta.url).href)));
  helpers = {};
  for (const h of ["envelope", "fill", "cuts", "detents"]) helpers[h] = await get(`helpers/${h}.stl`);
  parts = {};
  for (const p of CHECK_PARTS) parts[p] = await get(`parts/${p}.stl`);
}

// A light copy of a mesh for the 3D preview.
// Always a new array: it is transferred to the page, which empties the original.
function previewSoup(soup, faces = 150000) {
  if (soup.length / 9 <= faces) return soup.slice();
  const w = weld(soup); const [idx] = MS.simplify(w.idx, w.pos, 3, faces * 3, 0.02, []);
  const c = compact({ pos: w.pos, idx }); return soupFromIndexed(c.pos, c.idx);
}

function checksFor(m) {
  const g = m.getMesh(), fc = fitChecks(libs.wasm, m, parts, helpers);
  const mc = meshCheck(g.vertProperties, g.triVerts, g.numProp), mp = massProps(g.vertProperties, g.triVerts, g.numProp);
  const prof = outlineRadius(g.vertProperties, g.triVerts, g.numProp);
  return { fit: fc, shells: mc.shells, nonManifoldEdges: mc.nonManifoldEdges, outlineMin: Math.min(...prof),
    comOffset: Math.hypot(mp.com[0], mp.com[1]), volume: mp.volume, izz: mp.izz / 1000 * STD.DENSITY / 100 };
}

self.onmessage = async (e) => {
  const { id, type } = e.data;
  const post = (msg, frac) => self.postMessage({ id, type: "progress", msg, frac });
  try {
    await init(post);
    if (type === "read") {
      post("Reading the model", 0.05);
      const art = readMesh(new Uint8Array(e.data.bytes), e.data.filename);
      arts[e.data.slot || "upload"] = art;
      const guess = guessUp(art);
      const prev = previewSoup(art);
      self.postMessage({ id, type: "done", triangles: art.length / 9, guess, preview: prev }, [prev.buffer]);
    } else if (type === "convert") {
      const art = arts[e.data.slot || "upload"];
      if (!art) throw new Error("Load a model first");
      const { manifold, report, log } = convertBlade(libs, art, helpers, { ...e.data.opts, progress: post });
      post("Checking the fit", 0.95);
      const checks = checksFor(manifold);
      const g = manifold.getMesh(); manifold.delete();
      const stl = writeSTL(soupFromIndexed(g.vertProperties, g.triVerts, g.numProp), "VORTEX blade");
      self.postMessage({ id, type: "done", report, log, checks, stl }, [stl.buffer]);
    } else if (type === "check") {
      const m = manifoldFromSoup(libs.wasm, readSTL(new Uint8Array(e.data.bytes)));
      const checks = checksFor(m); m.delete();
      self.postMessage({ id, type: "done", checks });
    }
  } catch (err) {
    self.postMessage({ id, type: "error", message: String(err && err.message || err) });
  }
};
