// PreForm from the browser: write the STLs into a folder the user picked (File System
// Access API), then drive PreForm's local API (port 1024 or 1025) to set up one scene per
// plate: import, orient, support (resin) or pack (Fuse), lay out, split when a plate is full.
// PreForm's import only takes a full file path, and browsers never reveal a folder's path,
// so the user types the path of the picked folder once.
// Orientations are the same as tools/make_forms.py ORIENT.

const ORIENT = {
  blade_striker: { x: 200, y: 0, z: 0 }, blade_bastion: { x: 200, y: 0, z: 0 },
  blade_halo: { x: 200, y: 0, z: 0 }, blade_fang: { x: 200, y: 0, z: 0 },
  ring_round: { x: 20, y: 0, z: 0 }, ring_wing: { x: 20, y: 0, z: 0 },
  ring_round_solid: { x: 20, y: 0, z: 0 }, ring_wing_solid: { x: 20, y: 0, z: 0 },
  rotor_pinion: { x: 180, y: 0, z: 0 }, rotor_prongs: { x: 135, y: 0, z: 0 },
  launcher_lid: { x: 25, y: 0, z: 0 }, launcher_body: { x: 20, y: 0, z: 90 },
  rack: { x: 0, y: 28, z: 0 }, rubber_tip: { x: 0, y: 0, z: 0 },
};
const DRIVER = { x: 15, y: 0, z: 0 }, SCULPTED = { x: 20, y: 0, z: 0 };   // tips: tip down; sculpted blades: underside to the supports
const PARAMETRIC = new Set(["blade_striker", "blade_bastion", "blade_halo", "blade_fang"]);
const orientOf = (part, machine) =>
  (machine === "FRML-4-0" && part === "rack") ? { x: -30, y: 0, z: 0 } :   // 4L: ripcord lies flat, teeth up
  ORIENT[part] || (part.startsWith("driver_") ? DRIVER : part.startsWith("blade_") ? SCULPTED : null);

/**
 * PreForm jobs for a print list: one build per material (and layer height). Groups the user put on the
 * same material and layer print together. rows: printList() rows; bladePart: e.g. "blade_phoenix".
 * Rows with job "other" (pads on a printer with no flexible material) are left out.
 */
export function jobsFor(rows, cfg, slug, bladePart) {
  const { pr } = cfg, sls = pr.tech === "sls";
  const tag = (m) => `${m.name.replace(/ V[\d.]+$/, "").replace(/[^A-Za-z0-9]/g, "")}_${Math.round(m.layer * 1000)}um`;
  const builds = new Map();   // "code|layer" -> {m, parts}
  for (const r of rows) {
    if (!r.slot) continue;
    const m = r.slot.cfg, key = `${m.code}|${m.layer}`;
    if (!builds.has(key)) builds.set(key, { m, parts: [], ids: new Set() });
    const b = builds.get(key); b.ids.add(r.id);
    b.parts.push(...Array(r.qty).fill(r.id === "blade" ? bladePart : r.id));
  }
  return [...builds.values()].map(({ m, parts, ids }) => ({
    machine: pr.id, sls, material: m.code, layer: m.layer, setting: m.setting || "DEFAULT", parts,
    name: `VORTEX_${slug}${ids.size === 1 && ids.has("rubber_tip") ? "_RubberPads" : ""}_${tag(m)}` }));
}

// ------------------------------------------------------------------ PreForm local API
let BASE = null;
/** Finds PreForm's local API. Resolves {base, version} or null. */
export async function findPreform() {
  for (const port of [1024, 1025]) {
    try {
      const r = await fetch(`http://localhost:${port}/`, { signal: AbortSignal.timeout(1500) });
      const j = await r.json();
      if (j.version) { BASE = `http://localhost:${port}`; return { base: BASE, version: j.version, port }; }
    } catch {}
  }
  BASE = null; return null;
}
async function call(method, path, body) {
  if (!BASE && !(await findPreform())) throw new Error("PreForm isn't running (no local API on port 1024 or 1025).");
  const r = await fetch(BASE + path, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j = {}; try { j = t ? JSON.parse(t) : {}; } catch {}
  if (!r.ok) { const e = new Error(j.error?.message || j.message || `${method} ${path}: HTTP ${r.status}`); e.code = j.error?.code; throw e; }
  return j;
}

// ------------------------------------------------------------------ the folder
const DB = "vortex-studio", STORE = "handles", PATH_KEY = "vortex-folder-path";
export const canPickFolder = () => typeof window.showDirectoryPicker === "function";
function idb(mode, fn) {
  return new Promise((res, rej) => {
    const o = indexedDB.open(DB, 1);
    o.onupgradeneeded = () => o.result.createObjectStore(STORE);
    o.onerror = () => rej(o.error);
    o.onsuccess = () => { const tx = o.result.transaction(STORE, mode), q = fn(tx.objectStore(STORE)); tx.oncomplete = () => res(q?.result); tx.onerror = () => rej(tx.error); };
  });
}
export async function savedFolder() {
  let handle = null; try { handle = await idb("readonly", (s) => s.get("folder")); } catch {}
  let path = ""; try { path = localStorage.getItem(PATH_KEY) || ""; } catch {}
  return { handle, path };
}
export async function pickFolder() {
  const handle = await window.showDirectoryPicker({ id: "vortex-studio", mode: "readwrite" });
  await idb("readwrite", (s) => s.put(handle, "folder"));
  return handle;
}
export function savePath(p) { try { localStorage.setItem(PATH_KEY, p); } catch {} }
/** Cleans a typed or pasted folder path. Returns "" if it isn't an absolute path. */
export function cleanPath(p) {
  p = (p || "").trim().replace(/^["']|["']$/g, "").replace(/^file:\/\//, "");
  try { p = decodeURI(p); } catch {}
  p = p.replace(/[\\/]+$/, "");
  return /^(\/|[A-Za-z]:[\\/])/.test(p) ? p : "";
}
async function writable(handle) {
  const o = { mode: "readwrite" };
  if ((await handle.queryPermission?.(o)) === "granted") return true;
  return (await handle.requestPermission?.(o)) === "granted";
}

// ------------------------------------------------------------------ jobs
/**
 * Sets up one PreForm scene per plate.
 * jobs: [{name, machine, material, layer, setting, sls, parts: [part names, repeated for copies]}]
 * files: {part: () => Promise<Uint8Array>} – the STL bytes for each part name
 * folder: {handle, path}; project: when set, save every open scene as one PreForm project
 * file <folder>/<subdir>/<project>.form at the end.
 * Resolves {plates: [{name, models, layers, height_mm, ml}], form?}.
 */
export async function setupJobs({ jobs, files, folder, subdir, project }, log = () => {}) {
  const pf = await findPreform();
  if (!pf) throw new Error("PreForm isn't running. Start PreForm, then try again.");
  log(`PreForm ${pf.version} on port ${pf.port}.`);
  if (!folder.handle) throw new Error("Choose a folder first.");
  if (!folder.path) throw new Error("Type the full path of the folder (PreForm needs it to find the files).");
  if (!(await writable(folder.handle))) throw new Error("The browser wasn't allowed to write to the folder.");

  // 1. write each distinct part once
  const dir = await folder.handle.getDirectoryHandle(subdir, { create: true });
  const dirPath = `${folder.path}/${subdir}`;
  const names = [...new Set(jobs.flatMap((j) => j.parts))];
  log(`Writing ${names.length} STL files to ${dirPath}…`);
  for (const n of names) {
    const fh = await dir.getFileHandle(`${n}.stl`, { create: true }), w = await fh.createWritable();
    await w.write(await files[n]()); await w.close();
  }

  // 2. one scene per plate; split when a plate is full
  const before = (await call("GET", "/scenes/").catch(() => ({ scenes: [] }))).scenes || [];
  const results = [];
  for (const job of jobs) {
    let parts = job.parts, n = 1;
    while (parts.length) {
      const r = await plate({ ...job, name: n === 1 ? job.name : `${job.name}_plate${n}`, parts }, dirPath, log);
      results.push(r.result); parts = r.overflow; n++;
    }
  }
  const out = { plates: results };
  if (project) {
    const others = before.filter((sc) => sc.models?.length).length;
    if (others) log(`Note: ${others} other scene${others > 1 ? "s were" : " was"} already open in PreForm. PreForm saves every open scene, so ${others > 1 ? "they are" : "it is"} in the project file too.`);
    out.form = `${dirPath}/${project}.form`;
    await call("POST", "/save-form-project/", { file: out.form });
    log(`Saved the project: ${out.form}`);
  }
  return out;
}

async function plate(job, dirPath, log) {
  log(`${job.name}: new scene, ${job.parts.length} parts…`);
  const scene = await call("POST", "/scene/", { machine_type: job.machine, material_code: job.material,
    layer_thickness_mm: job.layer, print_setting: job.setting || "DEFAULT" });
  const S = `/scene/${scene.id}`, order = [];
  for (const part of job.parts) {
    let m;
    try { m = await call("POST", `${S}/import-model/`, { file: `${dirPath}/${part}.stl`, name: part }); }
    catch (e) {
      if (!order.length) await call("DELETE", `${S}/`).catch(() => {});   // don't leave the empty scene we just made
      if (/not found/i.test(e.message)) throw new Error(`PreForm can't find ${dirPath}/${part}.stl. Check that the folder path is the full path of the folder you chose.`);
      throw e;
    }
    order.push({ part, id: m.id });
    if (job.sls) continue;
    const o = orientOf(part, job.machine);
    if (!o) throw new Error(`No orientation known for ${part}`);
    await call("POST", `${S}/models/${m.id}/`, { orientation: o });
  }
  if (job.sls) {
    log("  packing (SLS, no supports)…");
    await call("POST", `${S}/auto-pack/`, {}).catch(() => call("POST", `${S}/auto-layout/`, { models: "ALL", model_spacing_mm: 2.0 }));
  } else {
    log("  supports…");
    const sculpted = order.filter((o) => o.part.startsWith("blade_") && !PARAMETRIC.has(o.part)).map((o) => o.id);
    const rest = order.filter((o) => !sculpted.includes(o.id)).map((o) => o.id);
    if (sculpted.length) await call("POST", `${S}/auto-support/`, { models: sculpted, internal_supports_enabled: false });
    if (rest.length) await call("POST", `${S}/auto-support/`, { models: rest });
  }
  const overflow = [];
  while (!job.sls) {
    try { await call("POST", `${S}/auto-layout/`, { models: "ALL", model_spacing_mm: 2.0 }); break; }
    catch (e) {
      if (!/unable to fit/i.test(e.message) || order.length < 2) throw e;
      const last = order.pop(); overflow.unshift(last.part);
      await call("DELETE", `${S}/models/${last.id}/`);
    }
  }
  if (overflow.length) log(`  doesn't fit one plate; moving to the next: ${overflow.join(", ")}`);
  const s = await call("GET", `${S}/`);
  const out = s.models.filter((m) => !m.in_bounds).map((m) => m.name);
  const nosup = job.sls ? [] : s.models.filter((m) => !m.has_supports).map((m) => m.name);
  if (out.length || nosup.length) log(`  !! check in PreForm: out of bounds ${out.join(", ") || "none"}; unsupported ${nosup.join(", ") || "none"}`);
  const zmax = Math.max(...s.models.map((m) => m.bounding_box.max_corner.z));
  const name = overflow.length && !/_plate\d+$/.test(job.name) ? `${job.name}_plate1` : job.name;
  const result = { name, models: s.models.length, layers: s.layer_count, height_mm: Math.round(zmax * 10) / 10,
    ml: Math.round((s.material_usage?.volume_ml || 0) * 10) / 10 };
  log(`  ${result.name}: ${result.models} parts, ${result.height_mm} mm tall (${result.layers} layers)${result.ml ? `, ${result.ml} ml` : ""}.`);
  return { result, overflow };
}
