# Fit check for a mesh blade (Blender):  Blender -b --python checks/mesh_fitcheck.py -- dragon
# 1. overlap with every ring and with each driver locked in place -> must be 0
# 2. volume outside the allowed space ((envelope + fill) - cuts + detents)
#    -> must be 0.  That space is checked against the launcher prongs and
#    body in checks/interference.scad (cases 31-38), so this proves the
#    blade clears the launcher and its windows/cavities/bore are intact.
import bpy, os, sys, numpy as np
name = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "dragon"
bpy.ops.wm.read_factory_settings(use_empty=True)

def imp(p):
    bpy.ops.object.select_all(action="DESELECT"); bpy.ops.wm.stl_import(filepath=p)
    o = bpy.context.selected_objects[0]; o.hide_set(True); return o

def vol(ob):
    me = ob.data; me.calc_loop_triangles()
    if not len(me.loop_triangles): return 0.0
    v = np.empty(len(me.vertices) * 3); me.vertices.foreach_get("co", v); v = v.reshape(-1, 3)
    t = np.empty(len(me.loop_triangles) * 3, dtype=np.int64); me.loop_triangles.foreach_get("vertices", t); t = t.reshape(-1, 3)
    return float(np.einsum("ij,ij->i", v[t[:, 0]], np.cross(v[t[:, 1]], v[t[:, 2]])).sum() / 6)

def op(a, b, kind):
    x = a.copy(); x.data = a.data.copy(); bpy.context.collection.objects.link(x)
    m = x.modifiers.new("b", "BOOLEAN"); m.operation = kind; m.object = b; m.solver = "MANIFOLD"
    bpy.context.view_layer.objects.active = x; bpy.ops.object.modifier_apply(modifier=m.name)
    return x

bl = imp(f"stl/blade_{name}.stl")
for other in ["ring_round", "ring_wing", "ring_round_solid", "ring_wing_solid",
              "driver_flat", "driver_dome", "driver_orbit", "blade_striker"]:
    print(f"{other:18s} overlap {vol(op(bl, imp(f'stl/{other}.stl'), 'INTERSECT')):9.4f} mm3"
          + ("   (control: same slot, must overlap)" if other.startswith("blade") else ""))
allowed = op(op(op(imp("build/mesh_blade_envelope.stl"), imp("build/mesh_blade_fill.stl"), "UNION"),
                imp(f"build/mesh_blade_cuts_{name}.stl"), "DIFFERENCE"), imp("build/mesh_blade_detents.stl"), "UNION")
print(f"{'outside allowed':18s} {vol(op(bl, allowed, 'DIFFERENCE')):9.4f} mm3")
