// Interference checks: each case must render EMPTY.
include <../scad/vortex_top.scad>
include <../scad/vortex_launcher.scad>
case = 0;
bl = ["striker", "bastion", "halo", "fang"];
dr = ["flat", "rubber", "needle", "ballpoint", "dome", "orbit"];
rg = ["round", "wing"];
// 0-3 core x blade, 4-5 core x ring, 6-11 core x driver (locked), 12-15 blade x ring(round),
// 16-19 blade x ring(wing), 20-25 ring x driver, 26 blade x driver, 27 launcher rotor x body,
// 28 rotor x lid, 29 prongs x body, 30 rack x body, 31 rack x lid, 32 rack x pinion,
// 33 prongs x core (hanging), 34 pinion x prongs, 35 top x launcher body (hanging)
module hang() translate([0, 0, -TOP_Z - PRONG_GAP]) rotate(rotor_phase() + SPIN * PRONG_PHASE) children();
module rk() translate([BODY_X - RACK_L, G_RP, PIN_Z0]) rack();
function rphase() = let(p = PI * G_M, x0 = BODY_X - RACK_L + 3 + p / 2) -SPIN * (x0 - p * round(x0 / p)) / G_RP * 180 / PI;
module pin() rotate(rphase()) rotor_pinion();
module prg() rotate(rphase()) rotor_prongs();
if (case < 4) intersection() { core(); blade(bl[case]); }
else if (case < 6) intersection() { core(); ring(rg[case - 4]); }
else if (case < 12) intersection() { core(); driver(dr[case - 6]); }
else if (case < 16) intersection() { blade(bl[case - 12]); ring("round"); }
else if (case < 20) intersection() { blade(bl[case - 16]); ring("wing"); }
else if (case < 26) intersection() { ring("wing"); driver(dr[case - 20]); }
else if (case == 26) intersection() { blade("halo"); driver("dome"); }
else if (case == 27) intersection() { pin(); launcher_body(); }
else if (case == 28) intersection() { pin(); launcher_lid(); }
else if (case == 29) intersection() { prg(); launcher_body(); }
else if (case == 30) intersection() { rk(); launcher_body(); }
else if (case == 31) intersection() { rk(); launcher_lid(); }
else if (case == 32) intersection() { rk(); pin(); }
else if (case == 33) intersection() { prg(); hang() core(); }
else if (case == 34) intersection() { pin(); prg(); }
// 36: driver turned 6 deg back toward unlock -> MUST interfere (proves the detent)
else if (case == 36) intersection() { core(); rotate(SPIN * 6) driver("flat"); }
else if (case == 35) intersection() { launcher_body(); hang() top_assembly("striker", "wing", "flat"); }
