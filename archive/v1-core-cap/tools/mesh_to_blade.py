"""Turn a sculpted / AI-generated blade mesh (e.g. from Meshy) into a VORTEX
blade that slides onto the standard core.  Runs inside Blender:

  /Applications/Blender.app/Contents/MacOS/Blender -b --python tools/mesh_to_blade.py -- \
      --in ~/Downloads/dragon.stl --name dragon [--faces 400000] [--mirror] [--rotate 0]

What it does
  1. imports the mesh (+Z up, as Meshy exports it) and decimates it,
  2. scales it into the blade envelope: outer radius BLADE_R_MAX (25 mm),
     height H_RING..H_RING+H_BLADE (z 6..16),
  3. adds the solid hub collar and cuts the keyed bore + lead-in chamfer
     and the engraved name (helper STLs exported from scad/vortex.scad),
  4. re-centres the mesh so the finished blade's centre of mass lies on
     the spin axis (an off-centre blade makes the top wobble),
  5. writes stl/blade_<name>.stl and prints a report.

Needs build/mesh_blade_sleeve.stl and build/mesh_blade_cutter_<name>.stl,
which tools/mesh_to_blade.sh exports first.
"""
import argparse, math, os, sys, time
import bpy, bmesh
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# interface standard (keep in sync with scad/vortex_std.scad)
H_RING, H_BLADE, BLADE_R_MAX = 6.0, 10.0, 25.0
Z0, Z1 = H_RING, H_RING + H_BLADE
DENSITY = 1.10  # g/cm3, Tough 1500 / Tough 2000 are both ~1.1


def args():
    p = argparse.ArgumentParser()
    p.add_argument("--in", dest="src", required=True)
    p.add_argument("--name", required=True)
    p.add_argument("--faces", type=int, default=400000, help="target triangle count")
    p.add_argument("--mirror", action="store_true", help="mirror (flip the swirl direction)")
    p.add_argument("--rotate", type=float, default=0.0, help="rotate about Z first (deg)")
    p.add_argument("--rmax", type=float, default=BLADE_R_MAX)
    return p.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])


def import_stl(path):
    bpy.ops.object.select_all(action="DESELECT")
    bpy.ops.wm.stl_import(filepath=path)
    return bpy.context.selected_objects[0]


def verts(ob):
    me = ob.data
    a = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", a)
    return a.reshape(-1, 3)


def set_verts(ob, v):
    ob.data.vertices.foreach_set("co", v.ravel())
    ob.data.update()


def mass_props(ob):
    """volume (mm3) and centre of mass of a closed triangle mesh."""
    me = ob.data
    me.calc_loop_triangles()
    v = verts(ob)
    t = np.empty(len(me.loop_triangles) * 3, dtype=np.int64)
    me.loop_triangles.foreach_get("vertices", t)
    t = t.reshape(-1, 3)
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
    dv = np.einsum("ij,ij->i", a, np.cross(b, c)) / 6.0
    vol = dv.sum()
    com = ((a + b + c) / 4.0 * dv[:, None]).sum(0) / vol
    return vol, com


def mesh_check(ob):
    bm = bmesh.new(); bm.from_mesh(ob.data)
    nm = sum(1 for e in bm.edges if not e.is_manifold)
    # connected components
    seen, comps = set(), 0
    for v0 in bm.verts:
        if v0.index in seen: continue
        comps += 1; stack = [v0]; seen.add(v0.index)
        while stack:
            x = stack.pop()
            for e in x.link_edges:
                y = e.other_vert(x)
                if y.index not in seen: seen.add(y.index); stack.append(y)
    bm.free()
    return nm, comps


def clean_shells(ob, min_vol=1.0):
    """Fill sealed internal voids (shells with negative volume, they would
    trap liquid resin) and drop loose crumbs smaller than min_vol mm3."""
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bm.faces.ensure_lookup_table()
    seen, drop, report = set(), [], []
    for f0 in bm.faces:
        if f0.index in seen: continue
        shell, stack = [], [f0]; seen.add(f0.index)
        while stack:
            f = stack.pop(); shell.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g.index not in seen: seen.add(g.index); stack.append(g)
        vol = sum(f.verts[0].co.dot(f.verts[i].co.cross(f.verts[i + 1].co))
                  for f in shell for i in range(1, len(f.verts) - 1)) / 6.0
        if vol < min_vol:
            drop += shell; report.append(round(vol, 3))
    if drop:
        bmesh.ops.delete(bm, geom=drop, context="FACES")
        bm.to_mesh(ob.data); ob.data.update()
    bm.free()
    return report


def boolean(target, tool, op):
    m = target.modifiers.new("b", "BOOLEAN")
    m.operation = op; m.object = tool
    try: m.solver = "MANIFOLD"
    except TypeError: m.solver = "EXACT"
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.modifier_apply(modifier=m.name)


def main():
    a = args()
    name = a.name.lower()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    t0 = time.time()

    src = import_stl(os.path.expanduser(a.src))
    src.name = "src"
    n_in = len(src.data.polygons)
    # weld + decimate
    bm = bmesh.new(); bm.from_mesh(src.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(src.data); bm.free()
    if n_in > a.faces:
        m = src.modifiers.new("d", "DECIMATE"); m.ratio = a.faces / n_in
        bpy.context.view_layer.objects.active = src
        bpy.ops.object.modifier_apply(modifier=m.name)

    v = verts(src).copy()
    if a.rotate:
        r = math.radians(a.rotate); c, s = math.cos(r), math.sin(r)
        v[:, :2] = v[:, :2] @ np.array([[c, s], [-s, c]])
    if a.mirror:
        v[:, 0] *= -1
        bm = bmesh.new(); bm.from_mesh(src.data)
        bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.to_mesh(src.data); bm.free()
    # height -> z 6..16 ; xy centre -> bbox centre, radius -> rmax
    zmin, zmax = v[:, 2].min(), v[:, 2].max()
    v[:, 2] = Z0 + (v[:, 2] - zmin) * (H_BLADE / (zmax - zmin))
    ctr = (v[:, :2].min(0) + v[:, :2].max(0)) / 2
    v[:, :2] -= ctr
    xy_scale = a.rmax / np.hypot(v[:, 0], v[:, 1]).max()
    v[:, :2] *= xy_scale
    z_scale = H_BLADE / (zmax - zmin)
    set_verts(src, v)

    sleeve = import_stl(os.path.join(ROOT, "build", "mesh_blade_sleeve.stl"))
    cutter = import_stl(os.path.join(ROOT, "build", f"mesh_blade_cutter_{name}.stl"))
    for o in (sleeve, cutter): o.hide_set(True)

    # build, measure the CoM offset, shift the mesh to cancel it, rebuild
    for it in range(4):
        part = src.copy(); part.data = src.data.copy(); part.name = f"blade_{name}"
        bpy.context.collection.objects.link(part)
        boolean(part, sleeve, "UNION")
        boolean(part, cutter, "DIFFERENCE")
        dropped = clean_shells(part)
        vol, com = mass_props(part)
        off = math.hypot(com[0], com[1])
        print(f"  pass {it}: CoM offset {off:.3f} mm ({com[0]:+.3f}, {com[1]:+.3f})")
        if off < 0.005 or it == 3: break
        bpy.data.objects.remove(part)
        v = verts(src)
        v[:, :2] -= com[:2] * 1.0
        v[:, :2] *= a.rmax / np.hypot(v[:, 0], v[:, 1]).max()   # stay inside the envelope
        set_verts(src, v)

    # remove zero-area slivers the booleans leave behind
    bm = bmesh.new(); bm.from_mesh(part.data)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-4, edges=bm.edges)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    slivers = sum(1 for f in bm.faces if f.calc_area() < 1e-10)
    bm.to_mesh(part.data); part.data.update(); bm.free()
    vol, com = mass_props(part); off = math.hypot(com[0], com[1])

    # report
    pv = verts(part)
    nm, comps = mesh_check(part)
    rr = np.hypot(pv[:, 0], pv[:, 1])
    mass = vol / 1000 * DENSITY
    # spin inertia about z (thin-tet approximation via vertex sampling is poor -> exact tets)
    me = part.data; me.calc_loop_triangles()
    t = np.empty(len(me.loop_triangles) * 3, dtype=np.int64); me.loop_triangles.foreach_get("vertices", t)
    t = t.reshape(-1, 3); A, B, C = pv[t[:, 0]], pv[t[:, 1]], pv[t[:, 2]]
    dv = np.einsum("ij,ij->i", A, np.cross(B, C)) / 6.0
    def sq(i):  # integral of x_i^2 over each tet with apex at origin
        p = np.stack([A[:, i], B[:, i], C[:, i]], 1)
        return dv * (p.sum(1) ** 2 + (p ** 2).sum(1)) / 20.0
    izz = (sq(0) + sq(1)).sum() / 1000 * DENSITY / 100   # g*cm2
    # outline sawtooth: which way do the steep steps of r(theta) face?
    # (0.5 deg bins, CCW).  Steep rises going CCW = steep faces leading in a
    # clockwise (right) spin = attack blade, like blade_striker.
    ang = (np.degrees(np.arctan2(pv[:, 1], pv[:, 0])) * 2) % 720
    prof = np.zeros(720)
    np.maximum.at(prof, ang.astype(int), rr)
    d = np.diff(np.r_[prof, prof[0]])
    up, dn = d[d > 0.5].sum(), -d[d < -0.5].sum()
    teeth = ("steep faces LEAD in a right spin (attack, like striker)" if up > 1.5 * dn else
             "steep faces TRAIL in a right spin (deflecting); use --mirror for attack" if dn > 1.5 * up
             else "no clear tooth direction")

    out = os.path.join(ROOT, "stl", f"blade_{name}.stl")
    bpy.ops.object.select_all(action="DESELECT")
    part.hide_set(False); part.select_set(True); bpy.context.view_layer.objects.active = part
    bpy.ops.wm.stl_export(filepath=out, export_selected_objects=True, ascii_format=False)
    print(f"""
== blade_{name}  ->  {os.path.relpath(out, ROOT)}
  source faces {n_in:,}  ->  {len(part.data.polygons):,}
  scale: xy {xy_scale:.4f}, z {z_scale:.4f} (vertical stretch x{z_scale / xy_scale:.2f})
  bounds: r <= {rr.max():.2f} mm, z {pv[:, 2].min():.2f} .. {pv[:, 2].max():.2f}
  volume {vol / 1000:.2f} cm3, mass {mass:.1f} g @ {DENSITY} g/cm3, Izz {izz:.1f} g*cm2
  CoM offset from spin axis {off:.3f} mm  -> imbalance {off * mass:.2f} g*mm
  manifold: {nm} non-manifold edges, {comps} shell(s); removed voids/crumbs (mm3): {dropped or 'none'}; {slivers} zero-area faces left
  outline: {teeth} (step sums {up:.1f} / {dn:.1f} mm)
  ({time.time() - t0:.0f} s)""")
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "build", f"blade_{name}.blend"))


main()
