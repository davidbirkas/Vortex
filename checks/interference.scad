// Interference checks: each case must render EMPTY (except case 39).
include <../scad/vortex_top.scad>
include <../scad/vortex_launcher.scad>
case = 0;
bl = ["striker", "bastion", "halo", "fang"];
dr = ["flat", "rubber", "needle", "ballpoint", "dome", "orbit"];
rg = ["round", "wing"];
// 0-3 blade x ring(round), 4-7 blade x ring(wing), 8-13 blade(striker) x driver (locked),
// 14-17 blade x driver(dome), 18-23 ring(wing) x driver, 24 rotor x body, 25 rotor x lid,
// 26 prongs x body, 27 rack x body, 28 rack x lid, 29 rack x pinion, 30 pinion x prongs,
// 31-34 prongs x blade (top hanging), 35-36 launcher body x hanging top,
// 37 washer x blade, 38 blade_crown x mesh envelope,
// 39 driver turned 6 deg back toward unlock -> MUST interfere (proves the detent)
module hang() translate([0, 0, -TOP_Z - PRONG_GAP]) rotate(rotor_phase() + SPIN * PRONG_PHASE) children();
module rk() translate([BODY_X - RACK_L, G_RP, PIN_Z0]) rack();
function rphase() = let(p = PI * G_M, x0 = BODY_X - RACK_L + 3 + p / 2) -SPIN * (x0 - p * round(x0 / p)) / G_RP * 180 / PI;
module pin() rotate(rphase()) rotor_pinion();
module prg() rotate(rphase()) rotor_prongs();
module washer() translate([0, 0, H_RING - WASHER_T - 0.05]) difference() {
    cylinder(d = WASHER_OD, h = WASHER_T); translate([0, 0, -1]) cylinder(d = WASHER_ID, h = 5); }
if (case < 4) intersection() { blade(bl[case]); ring("round"); }
else if (case < 8) intersection() { blade(bl[case - 4]); ring("wing"); }
else if (case < 14) intersection() { blade("striker"); driver(dr[case - 8]); }
else if (case < 18) intersection() { blade(bl[case - 14]); driver("dome"); }
else if (case < 24) intersection() { ring("wing"); driver(dr[case - 18]); }
else if (case == 24) intersection() { pin(); launcher_body(); }
else if (case == 25) intersection() { pin(); launcher_lid(); }
else if (case == 26) intersection() { prg(); launcher_body(); }
else if (case == 27) intersection() { rk(); launcher_body(); }
else if (case == 28) intersection() { rk(); launcher_lid(); }
else if (case == 29) intersection() { rk(); pin(); }
else if (case == 30) intersection() { pin(); prg(); }
else if (case < 35) intersection() { prg(); hang() blade(bl[case - 31]); }
else if (case == 35) intersection() { launcher_body(); hang() top_assembly("halo", "wing", "flat"); }
else if (case == 36) intersection() { launcher_body(); hang() mesh_blade_space(); }
else if (case == 37) intersection() { washer(); blade("halo"); }
else if (case == 38) intersection() { prg(); hang() mesh_blade_space(); }
else if (case == 39) intersection() { blade("striker"); rotate(SPIN * 6) driver("flat"); }
