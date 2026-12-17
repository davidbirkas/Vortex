// VORTEX blade converter: a port of tools/mesh_to_blade.py (Blender) to
// manifold-3d + meshoptimizer, so it runs in a browser worker and in Node.
//   blade = (((art ∩ envelope) ∪ fill) − cuts − name) ∪ detents
// The caller passes the initialized libraries and the helper solids.
import { weld, compact, massProps, meshCheck, outlineRadius, toothDirection } from "./mesh.js";

// interface standard (keep in sync with scad/vortex_std.scad and tools/mesh_to_blade.py)
export const STD = {
  H_RING: 6.0, AX_PLAY: 0.1, H_BLADE: 10.0, BLADE_R_MAX: 28.0, DECOR_H: 4.0,
  MAX_STRETCH: 1.2, HUB_R: 7.65, HUB_TOP: 12.5, CENTRE_CLEAR: 0.8, COVER_R: 24.5,
  LABEL_Y: -11.6, LABEL_SIZE: 2.2, LABEL_DEPTH: 0.4, DENSITY: 1.10,
};
STD.Z0 = STD.H_RING + STD.AX_PLAY;      // blade underside
STD.TOP_Z = STD.Z0 + STD.H_BLADE;       // launcher face

const UP = {   // proper rotations taking the art direction to +Z (as in mesh_to_blade.py)
  "+z": [1, 0, 0, 0, 1, 0, 0, 0, 1],
  "-z": [1, 0, 0, 0, -1, 0, 0, 0, -1],
  "+y": [1, 0, 0, 0, 0, -1, 0, 1, 0],
  "-y": [1, 0, 0, 0, 0, 1, 0, -1, 0],
  "+x": [0, 0, -1, 0, 1, 0, 1, 0, 0],
  "-x": [0, 0, 1, 0, 1, 0, -1, 0, 0],
};

export function toManifold(wasm, pos, idx) {
  const { Manifold, Mesh } = wasm;
  const mesh = new Mesh({ numProp: 3, vertProperties: Float32Array.from(pos), triVerts: Uint32Array.from(idx) });
  mesh.merge();
  const m = new Manifold(mesh);
  const st = m.status();
  if (st !== "NoError") { m.delete(); throw new Error(`not a closed solid (${st})`); }
  return m;
}
export const manifoldFromSoup = (wasm, soup) => { const w = weld(soup); return toManifold(wasm, w.pos, w.idx); };

// Guess which way the art faces along the thinnest axis. AI tops have a flat
// back: the side with much more surface lying flat on the outer plane is the
// back. When both sides look alike, a model already flat along Z is taken as
// +Z (how Meshy exports tops). The app always shows the guess with a flip.
export function guessUp(soup) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < soup.length; i += 3) for (let k = 0; k < 3; k++) { if (soup[i + k] < mn[k]) mn[k] = soup[i + k]; if (soup[i + k] > mx[k]) mx[k] = soup[i + k]; }
  const ext = [0, 1, 2].map((k) => mx[k] - mn[k]);
  const ax = ext.indexOf(Math.min(...ext)), name = "xyz"[ax];
  let flatPos = 0, flatNeg = 0;
  for (let i = 0; i < soup.length; i += 9) {
    const ux = soup[i + 3] - soup[i], uy = soup[i + 4] - soup[i + 1], uz = soup[i + 5] - soup[i + 2];
    const vx = soup[i + 6] - soup[i], vy = soup[i + 7] - soup[i + 1], vz = soup[i + 8] - soup[i + 2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], a2 = Math.hypot(n[0], n[1], n[2]);
    if (!a2) continue;
    const c = n[ax] / a2, h = (soup[i + ax] + soup[i + 3 + ax] + soup[i + 6 + ax]) / 3;
    if (c > 0.985 && h > mx[ax] - 0.15 * ext[ax]) flatPos += a2 / 2;
    if (c < -0.985 && h < mn[ax] + 0.15 * ext[ax]) flatNeg += a2 / 2;
  }
  const confident = Math.max(flatPos, flatNeg) > 1.5 * Math.min(flatPos, flatNeg);
  const sign = confident ? (flatNeg >= flatPos ? "+" : "-") : (name === "z" ? "+" : flatNeg >= flatPos ? "+" : "-");
  return { up: sign + name, axis: name, flat: ext[ax] / Math.max(...ext), confident };
}

function median(a) { a.sort((x, y) => x - y); const n = a.length; return n ? (n % 2 ? a[n >> 1] : (a[n / 2 - 1] + a[n / 2]) / 2) : NaN; }

// Label outlines (already centred, in mm, as read from above) -> engraving solid under the blade.
export function labelSolid(wasm, contours) {
  if (!contours || !contours.length) return null;
  const { CrossSection } = wasm;
  // engraved from below: mirror in X so it reads right when the blade is turned over
  const mirrored = contours.map((c) => c.map(([x, y]) => [-x, y]).reverse());
  const cs = CrossSection.ofPolygons(mirrored, "NonZero");
  const solid = cs.extrude(STD.LABEL_DEPTH + 0.01).translate([0, STD.LABEL_Y, STD.Z0 - 0.01]);
  cs.delete();
  return solid;
}

/**
 * art: Float32Array triangle soup of the sculpt (any units, any position)
 * helpers: { envelope, fill, cuts, detents } Manifolds (from the web assets)
 * opts: { up: "auto"|"+z"|..., rotate, mirror, rmax, ztop, faces, label: contours|null, progress(msg, frac) }
 */
export function convertBlade({ wasm, MS }, art, helpers, opts = {}) {
  const S = STD, log = [], note = (m) => log.push(m);
  const progress = opts.progress || (() => {});
  const rmax = opts.rmax ?? S.BLADE_R_MAX, faces = opts.faces ?? 400000;
  const t0 = Date.now();

  // 1. weld + decimate (meshoptimizer keeps the topology)
  progress("Cleaning up the mesh", 0.02);
  const w = weld(art);
  const nIn = w.idx.length / 3;
  if (!nIn) throw new Error("The model has no triangles");
  let idx = w.idx;
  if (nIn > faces) {
    progress(`Reducing ${nIn.toLocaleString()} triangles`, 0.06);
    [idx] = MS.simplify(w.idx, w.pos, 3, faces * 3, 0.01, []);
  }
  const m0 = compact({ pos: w.pos, idx });
  let v = m0.pos; idx = m0.idx;
  const N = v.length / 3;

  // 2. turn the art to face +Z, rotate, mirror
  let up = opts.up || "auto";
  if (up === "auto") { const g = guessUp(art); up = g.up; note(`art faces ${up} (guessed from the model's shape)`); }
  const R = UP[up]; if (!R) throw new Error(`unknown direction ${up}`);
  for (let i = 0; i < N; i++) {
    const x = v[3 * i], y = v[3 * i + 1], z = v[3 * i + 2];
    v[3 * i] = R[0] * x + R[1] * y + R[2] * z; v[3 * i + 1] = R[3] * x + R[4] * y + R[5] * z; v[3 * i + 2] = R[6] * x + R[7] * y + R[8] * z;
  }
  if (opts.rotate) {
    const r = opts.rotate * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    for (let i = 0; i < N; i++) { const x = v[3 * i], y = v[3 * i + 1]; v[3 * i] = x * c - y * s; v[3 * i + 1] = x * s + y * c; }
  }
  if (opts.mirror) {
    for (let i = 0; i < N; i++) v[3 * i] *= -1;
    for (let t = 0; t < idx.length; t += 3) { const a = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = a; }
  }

  // 3. scale: radius -> rmax, height -> Z0..ztop
  let zmin = Infinity, zmax = -Infinity, xmn = Infinity, xmx = -Infinity, ymn = Infinity, ymx = -Infinity;
  for (let i = 0; i < N; i++) {
    const x = v[3 * i], y = v[3 * i + 1], z = v[3 * i + 2];
    if (z < zmin) zmin = z; if (z > zmax) zmax = z; if (x < xmn) xmn = x; if (x > xmx) xmx = x; if (y < ymn) ymn = y; if (y > ymx) ymx = y;
  }
  const cx = (xmn + xmx) / 2, cy = (ymn + ymx) / 2;
  let r0 = 0; for (let i = 0; i < N; i++) r0 = Math.max(r0, Math.hypot(v[3 * i] - cx, v[3 * i + 1] - cy));
  const xy0 = rmax / r0;
  let ztop = opts.ztop == null ? Math.min(S.TOP_Z, S.Z0 + S.MAX_STRETCH * (zmax - zmin) * xy0) : Math.min(opts.ztop, S.TOP_Z + S.DECOR_H);
  for (let i = 0; i < N; i++) v[3 * i + 2] = S.Z0 + (v[3 * i + 2] - zmin) * ((ztop - S.Z0) / (zmax - zmin));
  let rr = 0; for (let i = 0; i < N; i++) { v[3 * i] -= cx; v[3 * i + 1] -= cy; rr = Math.max(rr, Math.hypot(v[3 * i], v[3 * i + 1])); }
  const xyScale = rmax / rr; for (let i = 0; i < N; i++) { v[3 * i] *= xyScale; v[3 * i + 1] *= xyScale; }

  // 4. a flat model's centre emblem must clear the hidden hub (CENTRE_CLEAR above HUB_TOP)
  if (opts.ztop == null) {
    const top = new Map();
    for (let i = 0; i < N; i++) {
      const x = v[3 * i], y = v[3 * i + 1];
      if (Math.hypot(x, y) >= S.HUB_R) continue;
      const k = Math.floor(x) * 100000 + Math.floor(y), z = v[3 * i + 2];
      if (!(top.get(k) >= z)) top.set(k, z);
    }
    // nothing over the hub: the centre stays open, so there is no art to lift
    const f = top.size ? (median([...top.values()]) - S.Z0) / (ztop - S.Z0) : null;
    if (f == null) note(`nothing over the hub (r < ${S.HUB_R}): the centre stays open`);
    const need = f == null ? ztop : S.Z0 + (S.HUB_TOP + S.CENTRE_CLEAR - S.Z0) / Math.max(f, 1e-6), nz = Math.min(S.TOP_Z, need);
    if (nz > ztop + 1e-6) {
      for (let i = 0; i < N; i++) v[3 * i + 2] = S.Z0 + (v[3 * i + 2] - S.Z0) * ((nz - S.Z0) / (ztop - S.Z0));
      note(`centre art would sit at z ${(S.Z0 + f * (ztop - S.Z0)).toFixed(2)}, too close to the hub top ${S.HUB_TOP}: height raised to z ${nz.toFixed(2)}`);
      ztop = nz;
    }
    const zc = f == null ? Infinity : S.Z0 + f * (ztop - S.Z0);
    if (zc < S.HUB_TOP) note(`!! even at full height the centre art reaches only z ${zc.toFixed(2)}; the hub (z ${S.HUB_TOP}) covers it`);
    else if (zc < S.HUB_TOP + S.CENTRE_CLEAR) note(`centre art at z ${zc.toFixed(2)}, only ${(zc - S.HUB_TOP).toFixed(2)} mm above the hub top`);
  }
  const zScale = (ztop - S.Z0) / (zmax - zmin);

  // 5. booleans, re-centred until the centre of mass is on the spin axis
  const { Manifold } = wasm;
  const label = labelSolid(wasm, opts.label);
  const cuts = label ? helpers.cuts.add(label) : helpers.cuts;
  let part = null, mp = null, dropped = [];
  try {
    for (let it = 0; it < 8; it++) {
      progress(`Building the blade (pass ${it + 1})`, 0.15 + 0.1 * it);
      if (part) part.delete();
      const a = toManifold(wasm, v, idx);
      const b = a.intersect(helpers.envelope), c = b.add(helpers.fill), d = c.subtract(cuts);
      part = d.add(helpers.detents);
      for (const q of [a, b, c, d]) q.delete();
      // fill sealed voids and drop crumbs < 1 mm3 (clean_shells)
      const pcs = part.decompose();
      dropped = [];
      if (pcs.length > 1) {
        const keep = []; for (const q of pcs) { const vol = q.volume(); if (vol >= 1) keep.push(q); else dropped.push(+vol.toFixed(3)); }
        const u = Manifold.union(keep); part.delete(); part = u;
      }
      for (const q of pcs) q.delete();
      const g = part.getMesh();
      mp = massProps(g.vertProperties, g.triVerts, g.numProp);
      const off = Math.hypot(mp.com[0], mp.com[1]);
      note(`pass ${it}: CoM offset ${off.toFixed(3)} mm (${mp.com[0] >= 0 ? "+" : ""}${mp.com[0].toFixed(3)}, ${mp.com[1] >= 0 ? "+" : ""}${mp.com[1].toFixed(3)})`);
      if (off < 0.003 || it === 7) break;
      let r2 = 0;
      for (let i = 0; i < N; i++) { v[3 * i] -= mp.com[0]; v[3 * i + 1] -= mp.com[1]; r2 = Math.max(r2, Math.hypot(v[3 * i], v[3 * i + 1])); }
      for (let i = 0; i < N; i++) { v[3 * i] *= rmax / r2; v[3 * i + 1] *= rmax / r2; }
    }
  } finally {
    if (label) { label.delete(); cuts.delete(); }
  }

  // 6. report
  const g = part.getMesh(), P = g.vertProperties, T = g.triVerts, np = g.numProp;
  const { nonManifoldEdges, shells } = meshCheck(P, T, np);
  let rOut = 0, zLo = Infinity, zHi = -Infinity;
  for (let i = 0; i < P.length; i += np) { rOut = Math.max(rOut, Math.hypot(P[i], P[i + 1])); zLo = Math.min(zLo, P[i + 2]); zHi = Math.max(zHi, P[i + 2]); }
  const prof = outlineRadius(P, T, np);
  const teeth = toothDirection(P, np);
  const mass = mp.volume / 1000 * S.DENSITY;
  const report = {
    sourceFaces: nIn, faces: T.length / 3, xyScale, zScale, stretch: zScale / xyScale, up,
    rMax: rOut, zMin: zLo, zMax: zHi, ztop,
    volume: mp.volume, mass, izz: mp.izz / 1000 * S.DENSITY / 100,
    comOffset: Math.hypot(mp.com[0], mp.com[1]), com: mp.com,
    nonManifoldEdges, shells, dropped, outlineMin: Math.min(...prof), teeth,
    seconds: (Date.now() - t0) / 1000,
  };
  return { manifold: part, report, log };
}

/** Fit checks (checks/mesh_fitcheck.py + the cover check). Each "must be 0". */
export function fitChecks(wasm, blade, parts, helpers) {
  const res = [];
  for (const [name, m] of Object.entries(parts)) {
    const x = blade.intersect(m); res.push({ name, overlap: Math.max(0, x.volume()) }); x.delete();
  }
  const a = helpers.envelope.add(helpers.fill), b = a.subtract(helpers.cuts), allowed = b.add(helpers.detents);
  const out = blade.subtract(allowed); const outside = Math.max(0, out.volume());
  for (const q of [a, b, allowed, out]) q.delete();
  return { overlaps: res, outside };
}
