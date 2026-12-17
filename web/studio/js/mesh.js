// Mesh maths shared by the browser worker and the Node parity test.
// Triangle soups are Float32Array [x0,y0,z0, x1,y1,z1, x2,y2,z2, ...].
// Indexed meshes are { pos: Float32Array, idx: Uint32Array }.

// ---------------------------------------------------------------- input formats
export function readSTL(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (u8.byteLength >= 84) {
    const n = dv.getUint32(80, true);
    if (84 + n * 50 === u8.byteLength) {
      const p = new Float32Array(n * 9);
      for (let i = 0; i < n; i++) {
        const o = 84 + i * 50 + 12;
        for (let k = 0; k < 9; k++) p[i * 9 + k] = dv.getFloat32(o + k * 4, true);
      }
      return p;
    }
  }
  const txt = new TextDecoder().decode(u8);
  if (!/^\s*solid/.test(txt)) throw new Error("Not an STL file");
  const out = [], re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g;
  let m;
  while ((m = re.exec(txt))) out.push(+m[1], +m[2], +m[3]);
  return new Float32Array(out);
}

export function readOBJ(bytes) {
  const txt = new TextDecoder().decode(bytes), v = [], out = [];
  for (const line of txt.split(/\r?\n/)) {
    if (line.startsWith("v ")) { const a = line.trim().split(/\s+/); v.push([+a[1], +a[2], +a[3]]); }
    else if (line.startsWith("f ")) {
      const ids = line.trim().split(/\s+/).slice(1).map((t) => { const i = parseInt(t, 10); return i < 0 ? v.length + i : i - 1; });
      for (let k = 1; k + 1 < ids.length; k++) out.push(...v[ids[0]], ...v[ids[k]], ...v[ids[k + 1]]);
    }
  }
  if (!out.length) throw new Error("No faces found in the OBJ file");
  return new Float32Array(out);
}

// Uncompressed binary glTF: every triangle primitive, node transforms baked,
// glTF Y-up converted to Z-up.
export function readGLB(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error("Not a GLB file");
  let off = 12, json = null, bin = null;
  while (off < u8.byteLength) {
    const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
    const chunk = u8.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(chunk));
    else if (type === 0x004e4942) bin = chunk;
    off += 8 + len;
  }
  if (!json || !bin) throw new Error("GLB file has no geometry");
  if ((json.extensionsRequired || []).some((e) => /draco|meshopt/i.test(e)))
    throw new Error("This GLB is compressed (Draco/meshopt). Download it from Meshy as STL instead.");
  const acc = (i) => {
    const a = json.accessors[i], bv = json.bufferViews[a.bufferView];
    const start = bin.byteOffset + (bv.byteOffset || 0) + (a.byteOffset || 0);
    const ncomp = { SCALAR: 1, VEC3: 3, VEC4: 4, VEC2: 2 }[a.type];
    const stride = bv.byteStride || 0, out = new Float64Array(a.count * ncomp);
    const ctype = { 5126: [4, "getFloat32"], 5125: [4, "getUint32"], 5123: [2, "getUint16"], 5121: [1, "getUint8"] }[a.componentType];
    const d = new DataView(bin.buffer), step = stride || ctype[0] * ncomp;
    for (let i = 0; i < a.count; i++) for (let k = 0; k < ncomp; k++)
      out[i * ncomp + k] = d[ctype[1]](start + i * step + k * ctype[0], true);
    return out;
  };
  const mul = (a, b) => { const r = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return r; };
  const local = (n) => {
    if (n.matrix) return n.matrix;
    const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1], [tx, ty, tz] = n.translation || [0, 0, 0];
    return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
      2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
      2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
  };
  const out = [];
  const visit = (ni, parent) => {
    const n = json.nodes[ni], m = mul(parent, local(n));
    if (n.mesh !== undefined) for (const pr of json.meshes[n.mesh].primitives) {
      if (pr.mode !== undefined && pr.mode !== 4) continue;
      const P = acc(pr.attributes.POSITION), I = pr.indices !== undefined ? acc(pr.indices) : P.map((_, i) => i).slice(0, P.length / 3);
      const tp = (i) => { const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2];
        const X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], Z = m[2] * x + m[6] * y + m[10] * z + m[14];
        return [X, -Z, Y]; };   // Y-up -> Z-up
      for (let t = 0; t + 2 < I.length; t += 3) out.push(...tp(I[t]), ...tp(I[t + 1]), ...tp(I[t + 2]));
    }
    for (const c of n.children || []) visit(c, m);
  };
  const scene = json.scenes?.[json.scene || 0];
  for (const r of scene ? scene.nodes : json.nodes.map((_, i) => i)) visit(r, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  if (!out.length) throw new Error("GLB file has no triangles");
  return new Float32Array(out);
}

export function readMesh(bytes, filename = "") {
  const ext = filename.toLowerCase().split(".").pop();
  if (ext === "glb") return readGLB(bytes);
  if (ext === "obj") return readOBJ(bytes);
  return readSTL(bytes);
}

export function writeSTL(soup, header = "VORTEX") {
  const n = soup.length / 9, out = new Uint8Array(84 + n * 50), dv = new DataView(out.buffer);
  out.set(new TextEncoder().encode(header).subarray(0, 80));
  dv.setUint32(80, n, true);
  for (let i = 0; i < n; i++) {
    const o = 84 + i * 50, a = i * 9;
    const ux = soup[a + 3] - soup[a], uy = soup[a + 4] - soup[a + 1], uz = soup[a + 5] - soup[a + 2];
    const vx = soup[a + 6] - soup[a], vy = soup[a + 7] - soup[a + 1], vz = soup[a + 8] - soup[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
    dv.setFloat32(o, nx / l, true); dv.setFloat32(o + 4, ny / l, true); dv.setFloat32(o + 8, nz / l, true);
    for (let k = 0; k < 9; k++) dv.setFloat32(o + 12 + k * 4, soup[a + k], true);
  }
  return out;
}

// ---------------------------------------------------------------- topology
// Exact-position weld (STL exporters repeat identical floats per corner).
export function weld(soup) {
  const map = new Map(), pos = [], idx = new Uint32Array(soup.length / 3);
  for (let i = 0; i < soup.length; i += 3) {
    const k = soup[i] + "," + soup[i + 1] + "," + soup[i + 2];
    let id = map.get(k);
    if (id === undefined) { id = pos.length / 3; map.set(k, id); pos.push(soup[i], soup[i + 1], soup[i + 2]); }
    idx[i / 3] = id;
  }
  return { pos: new Float32Array(pos), idx };
}

// Keep only the vertices an index buffer uses (renumbered copy).
export function compact({ pos, idx }) {
  const remap = new Int32Array(pos.length / 3).fill(-1), np = [];
  const ni = new Uint32Array(idx.length);
  for (let i = 0; i < idx.length; i++) {
    let r = remap[idx[i]];
    if (r < 0) { r = remap[idx[i]] = np.length / 3; np.push(pos[3 * idx[i]], pos[3 * idx[i] + 1], pos[3 * idx[i] + 2]); }
    ni[i] = r;
  }
  return { pos: new Float64Array(np), idx: ni };
}

export function soupFromIndexed(pos, idx, stride = 3) {
  const s = new Float32Array(idx.length * 3);
  for (let i = 0; i < idx.length; i++) { const o = idx[i] * stride; s[3 * i] = pos[o]; s[3 * i + 1] = pos[o + 1]; s[3 * i + 2] = pos[o + 2]; }
  return s;
}

// Edges used by other than two faces, and connected shells (by shared vertices).
export function meshCheck(pos, idx, stride = 3) {
  const edges = new Map();
  for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = idx[t + k], b = idx[t + (k + 1) % 3], key = a < b ? a * 4294967296 + b : b * 4294967296 + a;
    edges.set(key, (edges.get(key) || 0) + 1);
  }
  let bad = 0; for (const c of edges.values()) if (c !== 2) bad++;
  const nv = pos.length / stride, parent = new Int32Array(nv).map((_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  for (let t = 0; t < idx.length; t += 3) { const a = find(idx[t]); parent[find(idx[t + 1])] = a; parent[find(idx[t + 2])] = a; }
  const roots = new Set(); for (let t = 0; t < idx.length; t++) roots.add(find(idx[t]));
  return { nonManifoldEdges: bad, shells: roots.size };
}

// ---------------------------------------------------------------- mass properties
// Volume (mm3), centre of mass and spin inertia Izz (mm5, multiply by density).
export function massProps(pos, idx, stride = 3) {
  let V = 0, cx = 0, cy = 0, cz = 0, izz = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * stride, b = idx[i + 1] * stride, c = idx[i + 2] * stride;
    const ax = pos[a], ay = pos[a + 1], az = pos[a + 2], bx = pos[b], by = pos[b + 1], bz = pos[b + 2], qx = pos[c], qy = pos[c + 1], qz = pos[c + 2];
    const d = (ax * (by * qz - bz * qy) - ay * (bx * qz - bz * qx) + az * (bx * qy - by * qx)) / 6;
    V += d; cx += d * (ax + bx + qx) / 4; cy += d * (ay + by + qy) / 4; cz += d * (az + bz + qz) / 4;
    const sx = ax + bx + qx, sy = ay + by + qy;
    izz += d * ((sx * sx + ax * ax + bx * bx + qx * qx) + (sy * sy + ay * ay + by * by + qy * qy)) / 20;
  }
  return { volume: V, com: [cx / V, cy / V, cz / V], izz };
}

// ---------------------------------------------------------------- outline
// Largest radius seen from above in each 1-degree bin, sampling along edges
// (same as build/silhouette2.py).
export function outlineRadius(pos, idx, stride = 3) {
  const prof = new Float64Array(360);
  for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = idx[t + k] * stride, b = idx[t + (k + 1) % 3] * stride;
    for (let s = 0; s <= 11; s++) {
      const u = s / 11, x = pos[a] * (1 - u) + pos[b] * u, y = pos[a + 1] * (1 - u) + pos[b + 1] * u;
      const r = Math.hypot(x, y), bin = Math.floor(((Math.atan2(y, x) * 180 / Math.PI) % 360 + 360) % 360);
      if (r > prof[bin]) prof[bin] = r;
    }
  }
  return prof;
}

// Which way do the steep steps of r(theta) face? (from mesh_to_blade.py)
export function toothDirection(pos, stride = 3) {
  const prof = new Float64Array(720);
  for (let i = 0; i < pos.length; i += stride) {
    const r = Math.hypot(pos[i], pos[i + 1]);
    const b = Math.floor((((Math.atan2(pos[i + 1], pos[i]) * 180 / Math.PI) * 2) % 720 + 720) % 720);
    if (r > prof[b]) prof[b] = r;
  }
  let up = 0, dn = 0;
  for (let i = 0; i < 720; i++) { const d = prof[(i + 1) % 720] - prof[i]; if (d > 0.5) up += d; else if (d < -0.5) dn -= d; }
  return { up, dn, kind: up > 1.5 * dn ? "attack" : dn > 1.5 * up ? "trailing" : "none" };
}
