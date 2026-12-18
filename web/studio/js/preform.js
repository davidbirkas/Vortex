// PreForm from the browser, with no files on disk and no folder paths:
//  1. pack every part of the kit into one 3MF (threemf.js) and upload it to the VORTEX relay,
//     which keeps it for an hour at a random HTTPS address;
//  2. the user clicks a preform://open?file=<address> link: PreForm asks "Download File?", then
//     imports the parts into its open build (https://developer.formlabs.com/guides/open-in-preform-links/);
//  3. through PreForm's local API (v1 endpoints only, port 1024 or 1025) the page finds the new
//     models, moves them into one new build per material, orients, supports (resin) or packs
//     (Fuse) and lays them out, moving parts to another build when one is full.
// Orientations are the same as tools/make_forms.py ORIENT.
import { make3mf } from "./threemf.js";

const HANDOFF = "https://vortex-meshy-relay.davidbirkas.workers.dev/files";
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
// Euler angles (PreForm: applied z, then x, then y) as a 3×3 matrix, rows; v' = M·v
function eulerMatrix({ x, y, z }) {
  const [a, b, c] = [x, y, z].map((d) => d * Math.PI / 180), [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)];
  const mul = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
  return mul([[cb, 0, sb], [0, 1, 0], [-sb, 0, cb]], mul([[1, 0, 0], [0, ca, -sa], [0, sa, ca]], [[cc, -sc, 0], [sc, cc, 0], [0, 0, 1]]));
}
// The orientation to send for a part the 3MF packing turned: the usual orientation with that turn undone
// (R · turnᵀ, checked against PreForm with the ripcord and the launcher body).
function orientationFor(o, turn) {
  if (!turn) return o;
  const R = eulerMatrix(o);
  return { linear: R.map((r) => [0, 1, 2].map((j) => r[0] * turn[j][0] + r[1] * turn[j][1] + r[2] * turn[j][2])) };
}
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

// ------------------------------------------------------------------ PreForm local API (v1)
let BASE = null;
const PORTS = [1024, 1025];   // PreForm moves to the next port when one is taken (e.g. two PreForms running)
/** Every PreForm running on this computer: [{base, version, port, v1}] (v1: its API has the /v1/ endpoints). */
export async function findAllPreforms() {
  const found = await Promise.all(PORTS.map(async (port) => {
    try {
      const base = `http://localhost:${port}`;
      const j = await (await fetch(`${base}/`, { signal: AbortSignal.timeout(1500) })).json();
      if (!j.version) return null;
      // has the /v1/ API: its scene list answers (older builds' /v1/ root doesn't always carry api_version)
      let v1 = false; try { const r = await fetch(`${base}/v1/scene/list/`, { signal: AbortSignal.timeout(1500) }); v1 = r.ok && Array.isArray((await r.json()).scenes); } catch {}
      return { base, version: j.version, port, v1 };
    } catch { return null; }
  }));
  return found.filter(Boolean);
}
/** The PreForm to talk to: the first with the /v1/ API, else the first found. Resolves it or null. */
export async function findPreform() {
  const all = await findAllPreforms(), pf = all.find((p) => p.v1) || all[0] || null;
  BASE = pf?.base || null;
  return pf && { ...pf, others: all.filter((p) => p !== pf) };
}
async function v1(path, body, base = BASE) {
  if (!base && !(base = (await findPreform())?.base)) throw new Error("PreForm isn't running (no local API on port 1024 or 1025).");
  const r = await fetch(`${base}/v1/${path}/`, body === undefined ? {} :
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const t = await r.text(); let j = {}; try { j = t ? JSON.parse(t) : {}; } catch {}
  if (!r.ok) { const e = new Error(j.error?.message || `/v1/${path}/: HTTP ${r.status}`); e.code = j.error?.code; throw e; }
  return j;
}
const getScene = (id) => v1("scene/get", { scene_id: id });
// [{base, scene, id, name}] for every model in every open build of every PreForm with the /v1/ API
async function allModels() {
  const out = [];
  for (const pf of (await findAllPreforms()).filter((p) => p.v1)) {
    for (const s of (await v1("scene/list", undefined, pf.base)).scenes || [])
      for (const m of (await v1("scene/get", { scene_id: s.id }, pf.base)).models || []) {
        const b = m.bounding_box || {}, lo = b.min_corner || {}, hi = b.max_corner || {};
        out.push({ base: pf.base, scene: s.id, id: m.id, name: m.name, x: ((lo.x ?? 0) + (hi.x ?? 0)) / 2, y: ((lo.y ?? 0) + (hi.y ?? 0)) / 2,
          w: (hi.x ?? 0) - (lo.x ?? 0), d: (hi.y ?? 0) - (lo.y ?? 0) });
      }
  }
  return out;
}

// ------------------------------------------------------------------ 1. pack (locally), then upload
/**
 * Packs every part of every job into one 3MF, on this computer (nothing leaves it yet).
 * files: {part: () => Promise<Uint8Array>} (binary STL). Resolves {blob, placed, parts (counts), stem}.
 */
export async function packKit(jobs, files, stem, volume) {
  const counts = new Map();
  for (const j of jobs) for (const p of j.parts) counts.set(p, (counts.get(p) || 0) + 1);
  const parts = [];
  for (const [name, count] of counts) parts.push({ name, count, stl: await files[name]() });
  const { blob, placed, fits } = await make3mf(parts, stem, volume);
  return { blob, placed, fits, parts: counts, stem, volume };
}
/**
 * The space to pack the kit into: the smallest build volume among the builds open in PreForm (the kit
 * lands in whichever is open), less a margin; a Form 4's 200 × 125 × 210 mm when none can be read.
 * PreForm asks what to do with a model too big for its build, so the packed kit has to fit.
 */
export async function packVolume() {
  let v = null;
  try {
    for (const pf of (await findAllPreforms()).filter((p) => p.v1))
      for (const s of (await v1("scene/list", undefined, pf.base)).scenes || []) {
        const d = s.build_volume?.dimensions_mm; if (!d) continue;
        v = v ? { x: Math.min(v.x, d.x), y: Math.min(v.y, d.y), z: Math.min(v.z, d.z) } : { ...d };
      }
  } catch {}
  v ||= { x: 200, y: 125, z: 210 };
  return { x: v.x - 3, y: v.y - 3, z: v.z - 3 };
}
/** Uploads a packed kit to the relay (kept an hour). Resolves {url, link (preform://…), name, size}. */
export async function uploadKit(packed) {
  const name = `${packed.stem}.3mf`;
  const r = await fetch(HANDOFF, { method: "POST", headers: { "X-File-Name": name }, body: packed.blob });
  if (!r.ok) throw new Error(`The upload failed: ${(await r.text()) || `HTTP ${r.status}`}`);
  const { url } = await r.json();
  return { url, link: "preform://open?file=" + encodeURIComponent(url), name, size: packed.blob.size };
}

// ------------------------------------------------------------------ 2. wait for PreForm to import it
/** Ids of every model open in PreForm now; taken before the link is opened, so the kit's models stand out. */
export async function knownModels() { return new Set((await allModels()).map((m) => m.id)); }

/**
 * Polls PreForm until the kit's models show up. PreForm may ask whether to keep a multi-part file's
 * parts separate: if they arrive separately they're matched by name; if the kit arrives as one model,
 * it is split into its bodies (/v1/scene/model/split-bodies) and each body is matched to the part placed
 * nearest to it in the file (`placed`: [{part, x, y}]; splitting keeps X/Y, only Z snaps to the platform).
 * Resolves [{base, scene, id, name, part}]; rejects after `timeout` ms or when cancelled (signal).
 */
export async function waitForKit(counts, known, { placed = [], stem = "", timeout = 5 * 60e3, signal, log = () => {} } = {}) {
  const names = [...counts.keys()].sort((a, b) => b.length - a.length);   // longest first: driver_flat_gear before driver_flat
  const partOf = (n) => names.find((p) => n === p || n.startsWith(p + " ") || n.startsWith(p + "_") || n.startsWith(p + "(") || n.startsWith(p + "."));
  const total = [...counts.values()].reduce((a, b) => a + b, 0), t0 = Date.now();
  let seen = -1, lastSig = "", steady = 0;
  while (Date.now() - t0 < timeout) {
    if (signal?.aborted) throw new Error("Cancelled.");
    const fresh = (await allModels()).filter((m) => !known.has(m.id));
    const named = fresh.map((m) => ({ ...m, part: partOf(m.name || "") })).filter((m) => m.part);
    if (named.length !== seen && named.length) { log(`  ${named.length} of ${total} parts are in PreForm…`); seen = named.length; }
    if (named.length >= total) { BASE = named[0].base; return named; }   // set up in the PreForm that received the kit
    // the kit is packed as one object: split it as soon as it's there
    const whole = fresh.filter((m) => stem && (m.name || "").startsWith(stem));
    if (whole.length && placed.length >= total) return splitKit(whole, known, placed, log);
    // something arrived but fewer models than parts, and nothing has changed for a few seconds: it came in as one model
    const sig = fresh.map((m) => m.id).sort().join();
    steady = fresh.length && sig === lastSig ? steady + 1 : 0; lastSig = sig;
    if (steady >= 3 && placed.length >= total) return splitKit(fresh, known, placed, log);
    await new Promise((res) => setTimeout(res, 1500));
  }
  const all = await findAllPreforms();
  throw new Error("PreForm didn't receive the kit. Click Open in PreForm, allow your browser to open PreForm, then click Download in PreForm's Download File? dialog."
    + (all.length > 1 ? ` Several PreForms are running (${all.map((p) => p.version).join(", ")}): the computer opens preform:// links in one of them, which needs to be 3.67 or later.` : ""));
}

// The kit arrived as one (or a few) combined models: split each into its bodies, then give every body
// the part placed nearest to it. Positions are compared from the kit's lower-left corner, so it doesn't
// matter where PreForm put the kit on the platform.
async function splitKit(fresh, known, placed, log) {
  log(`  The kit is in PreForm; splitting it into ${placed.length} part${placed.length > 1 ? "s" : ""}…`);
  const base = fresh[0].base;
  const byScene = new Map();
  for (const m of fresh) byScene.set(m.scene, [...(byScene.get(m.scene) || []), m.id]);
  for (const [scene, ids] of byScene) await v1("scene/model/split-bodies", { scene_id: scene, model_ids: ids }, base);
  const scenes = new Set(fresh.map((m) => m.scene));
  const bodies = (await allModels()).filter((m) => m.base === base && scenes.has(m.scene) && !known.has(m.id));
  const corner = (pts) => [Math.min(...pts.map((p) => p.x)), Math.min(...pts.map((p) => p.y))];
  const [bx, by] = corner(bodies), [px, py] = corner(placed);
  const left = placed.map((p) => ({ ...p, rx: p.x - px, ry: p.y - py }));
  // nearest placed part, by position and footprint (stacked layers share positions; their parts differ in size)
  const cost = (p, b, rx, ry) => Math.hypot(p.rx - rx, p.ry - ry) + 2 * (Math.abs(p.w - b.w) + Math.abs(p.d - b.d));
  const out = [];
  for (const b of bodies) {
    if (!left.length) break;
    const rx = b.x - bx, ry = b.y - by;
    let best = 0;
    for (let i = 1; i < left.length; i++) if (cost(left[i], b, rx, ry) < cost(left[best], b, rx, ry)) best = i;
    const p = left.splice(best, 1)[0];
    out.push({ ...b, part: p.part, turn: p.turn });
  }
  // name each piece after its part (instead of "<kit> (Body N)"), before supports, so raft labels match
  for (const m of out) { await v1("scene/model/update", { scene_id: m.scene, model_ids: [m.id], name: m.part }, base); m.name = m.part; }
  if (out.length < placed.length) log(`  !! ${placed.length - out.length} part${placed.length - out.length > 1 ? "s" : ""} couldn't be found after splitting.`);
  BASE = base;
  return out;
}

// ------------------------------------------------------------------ 3. one build per material
/**
 * Moves the imported models into one new build per job and sets each up.
 * Resolves {plates: [{name, models, layers, height_mm, ml}]}.
 */
export async function arrangeKit(jobs, models, log = () => {}) {
  const pool = [...models], plates = [];
  for (const job of jobs) {
    const mine = [];
    for (const part of job.parts) { const i = pool.findIndex((m) => m.part === part); if (i >= 0) mine.push(pool.splice(i, 1)[0]); }
    if (!mine.length) continue;
    let todo = mine, n = 1, scene = null;
    while (todo.length) {
      const name = n === 1 ? job.name : `${job.name}_plate${n}`;
      const r = await plate(job, name, todo, log, scene);
      plates.push(r.result); todo = r.overflow; scene = r.next; n++;
    }
  }
  return { plates };
}

async function newBuild(job) {
  const s = await v1("scene/create", { machine_type: job.machine, material_code: job.material,
    layer_thickness_mm: job.layer, print_setting: job.setting || "DEFAULT" });
  return s.id || s.scene_id;
}
async function moveTo(target, models) {   // models: [{scene, id}], possibly from several scenes
  const by = new Map();
  for (const m of models) { if (m.scene === target) continue; if (!by.has(m.scene)) by.set(m.scene, []); by.get(m.scene).push(m.id); }
  for (const [scene, ids] of by) await v1("scene/model/send-to-scene", { scene_id: scene, target_scene_id: target, model_ids: ids });
  for (const m of models) m.scene = target;
}

// One build: `scene` is a build made earlier for parts that didn't fit the previous one (else a new one).
async function plate(job, name, models, log, scene = null) {
  log(`${name}: ${scene ? "" : "new build, "}${models.length} part${models.length > 1 ? "s" : ""}…`);
  const id = scene || await newBuild(job);
  await moveTo(id, models);
  if (job.sls) {
    log("  packing (SLS, no supports)…");
    await v1("scene/model/auto-pack", { scene_id: id });
  } else {
    for (const m of models) {
      const o = orientOf(m.part, job.machine);
      if (o) await v1("scene/model/orient", { scene_id: id, model_ids: [m.id], orientation: orientationFor(o, m.turn) });
    }
    log("  supports…");
    const sculpted = models.filter((m) => m.part.startsWith("blade_") && !PARAMETRIC.has(m.part)).map((m) => m.id);
    const rest = models.filter((m) => !sculpted.includes(m.id)).map((m) => m.id);
    // sculpted blades: no internal supports (none inside the launcher openings or hook pockets)
    if (sculpted.length) await v1("scene/model/auto-support", { scene_id: id, model_ids: sculpted, settings: { internal_supports_enabled: false } });
    if (rest.length) await v1("scene/model/auto-support", { scene_id: id, model_ids: rest });
  }
  // lay out; when the build is full, move the last part into the next build (made once) and try again
  const overflow = [], kept = [...models];
  let next = null;
  while (!job.sls) {
    try { await v1("scene/model/auto-layout", { scene_id: id, model_spacing_mm: 2.0 }); break; }
    catch (e) {
      if (kept.length < 2) throw e;
      if (!next) { log("  doesn't fit one build; moving parts to the next…"); next = await newBuild(job); }
      const m = kept.pop(); overflow.unshift(m); await moveTo(next, [m]);
    }
  }
  const s = await getScene(id);
  const out = (s.models || []).filter((m) => m.in_bounds === false).map((m) => m.name);
  const nosup = job.sls ? [] : (s.models || []).filter((m) => m.has_supports === false).map((m) => m.name);
  if (out.length || nosup.length) log(`  !! check in PreForm: out of bounds ${out.join(", ") || "none"}; unsupported ${nosup.join(", ") || "none"}`);
  const zmax = Math.max(0, ...(s.models || []).map((m) => m.bounding_box?.max_corner?.z || 0));
  const result = { name, models: (s.models || []).length, layers: s.layer_count, height_mm: Math.round(zmax * 10) / 10,
    ml: Math.round((s.material_usage?.volume_ml || 0) * 10) / 10 };
  log(`  ${result.name}: ${result.models} part${result.models === 1 ? "" : "s"}, ${result.height_mm} mm tall (${result.layers} layers)${result.ml ? `, ${result.ml} ml` : ""}.`);
  return { result, overflow, next };
}
