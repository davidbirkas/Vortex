// =====================================================================
//  VORTEX — main entry point.  Pick a part and render (F6) / export STL.
//  Command-line:  openscad -D 'part="blade_striker"' -o out.stl vortex.scad
// =====================================================================
include <vortex_top.scad>
include <vortex_launcher.scad>

part = "assembly";   // see list below
explode = 0;
mesh_name = "";      // for mesh_blade_cutter (engraved under the blade)

if      (part == "core")              core();
else if (part == "blade_striker")     blade("striker");
else if (part == "blade_bastion")     blade("bastion");
else if (part == "blade_halo")        blade("halo");
else if (part == "blade_fang")        blade("fang");
else if (part == "ring_round")        ring("round");
else if (part == "ring_wing")         ring("wing");
else if (part == "ring_round_solid")  ring("round", washer = false);
else if (part == "ring_wing_solid")   ring("wing", washer = false);
else if (part == "driver_flat")       driver("flat");
else if (part == "driver_rubber")     driver("rubber");
else if (part == "rubber_tip")        rubber_tip();
else if (part == "driver_needle")     driver("needle");
else if (part == "driver_ballpoint")  driver("ballpoint");
else if (part == "driver_dome")       driver("dome");
else if (part == "driver_orbit")      driver("orbit");
else if (part == "launcher_body")     launcher_body();
else if (part == "launcher_lid")      launcher_lid();
else if (part == "rotor_pinion")      rotor_pinion();
else if (part == "rotor_prongs")      rotor_prongs();
else if (part == "rack")              rack();
// ---- mesh-blade helpers (used by tools/mesh_to_blade.py) -------------
else if (part == "mesh_blade_sleeve") mesh_blade_sleeve();
else if (part == "mesh_blade_cutter") mesh_blade_cutter(mesh_name);
// ---- previews -------------------------------------------------------
else if (part == "assembly")          top_assembly("striker", "round", "flat", explode);
else if (part == "launcher_assembly") launcher_assembly(0, explode);
else if (part == "launch_ready") {
    launcher_assembly(0, 0);
    // top hanging on the prongs, rotated into the driven/locked position
    translate([0, 0, -TOP_Z - PRONG_GAP]) rotate(rotor_phase() + SPIN * PRONG_PHASE)
        top_assembly("striker", "round", "flat");
}
