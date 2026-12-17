// Scenes for the illustrated assembly guide (docs/assembly-guide/img/*.png)
include <vortex_top.scad>
include <vortex_launcher.scad>

scene = "kit_top";

C_CORE = "#d9dde3"; C_BLADE = "#e5484d"; C_RING = "#3a3f47"; C_DRV = "#f5a524";
C_STEEL = "#b8bcc4"; C_BODY = "#2b6cb0"; C_LID = "#90cdf4"; C_ROT = "#f6e05e";
C_RACK = "#e2e8f0"; C_ARROW = "#16a34a"; C_SAND = "#ff7a1a"; C_TOOL = "#5c6470";

// ---------- helpers ---------------------------------------------------
module arrow(p0, p1, r = 0.9, head = 4, hr = 2.3) {
    v = p1 - p0; L = norm(v);
    color(C_ARROW) translate(p0) rotate([0, acos(v[2] / L), atan2(v[1], v[0])]) {
        cylinder(r = r, h = L - head, $fn = 24);
        translate([0, 0, L - head - 0.01]) cylinder(r1 = hr, r2 = 0, h = head, $fn = 32);
    }
}
// curved arrow, counter-clockwise seen from +z, from a0 to a1 (deg)
module twist_arrow(r, z, a0, a1, w = 1.0, head = 5, hr = 2.6) {
    hd = head / r * 180 / PI;
    color(C_ARROW) translate([0, 0, z]) {
        rotate(a0) rotate_extrude(angle = a1 - a0 - hd, $fn = 120) translate([r, 0]) circle(w, $fn = 16);
        rotate(a1 - hd) translate([r, 0, 0]) rotate([-90, 0, 0]) cylinder(r1 = hr, r2 = 0, h = head, $fn = 32);
    }
}
module washer() color(C_STEEL) difference() {
    cylinder(d = WASHER_OD, h = WASHER_T);
    translate([0, 0, -1]) cylinder(d = WASHER_ID, h = WASHER_T + 2);
}
module washer_in_ring() translate([0, 0, H_RING - WASHER_T - 0.05]) washer();
module m3_csk(L) color(C_STEEL) {     // head on top at z = 0, shank down
    translate([0, 0, -1.7]) cylinder(d1 = 3, d2 = 6, h = 1.7, $fn = 32);
    translate([0, 0, -L]) cylinder(d = 3, h = L - 1.69, $fn = 24);
}
module ball() color(C_STEEL) sphere(d = 4, $fn = 48);
module stack(bl = "striker") {        // core + blade + ring + washer, upright
    color(C_CORE) core(); color(C_BLADE) blade(bl);
    color(C_RING) ring("round"); washer_in_ring();
}
module flipped() translate([0, 0, TOP_Z]) rotate([180, 0, 0]) children();
// flat orange decal on a face at height z (normal +z), inset from the edges
module decal(z) color(C_SAND) translate([0, 0, z + 0.05])
    linear_extrude(0.12) offset(delta = -0.35) projection(cut = true) translate([0, 0, -z + 0.02]) children();

// ---------- scenes ----------------------------------------------------
if (scene == "kit_top") {
    color(C_CORE) core();
    translate([52, 0, -H_RING]) color(C_BLADE) blade("striker");
    translate([108, 0, 0]) color(C_RING) ring("round");
    translate([155, 0, 0]) washer();
    translate([195, 0, H_DRIVER]) color(C_DRV) driver("flat");
}
else if (scene == "kit_launcher") {
    color(C_BODY) launcher_body();
    translate([95, -70, -CAV_TOP]) color(C_LID) launcher_lid();
    translate([70, 0, -2.5]) color(C_ROT) rotor_pinion();
    translate([100, -5, 0]) rotate([180, 0, 0]) translate([0, 0, -PLATE_T]) color(C_ROT) rotor_prongs();
    translate([-110, 50, 0]) color(C_RACK) rack();
    for (i = [0:3]) translate([128 + i * 8, -20, 12]) m3_csk(12);
    translate([128, -5, 10]) m3_csk(10);
}
else if (scene == "prep_top") {
    color(C_CORE) core();
    decal(TOP_Z) core();
    // blade and ring flipped to show their undersides
    translate([56, 0, 0]) {
        translate([0, 0, H_RING + H_BLADE]) rotate([180, 0, 0]) color(C_BLADE) blade("striker");
        decal(H_BLADE) translate([0, 0, H_RING + H_BLADE]) rotate([180, 0, 0]) blade("striker");
    }
    translate([110, 0, 0]) {
        translate([0, 0, H_RING]) rotate([180, 0, 0]) color(C_RING) ring("round");
        decal(H_RING) translate([0, 0, H_RING]) rotate([180, 0, 0]) ring("round");
    }
}
else if (scene == "prep_body") {
    // launcher body flipped: the bottom face the prong plate spins under
    translate([0, 0, CAV_TOP]) rotate([180, 0, 0]) color(C_BODY) launcher_body();
    decal(CAV_TOP - BODY_Z0) translate([0, 0, CAV_TOP]) rotate([180, 0, 0]) launcher_body();
}
else if (scene == "t1_washer") {
    color(C_RING) ring("round");
    translate([0, 0, 22]) washer();
    arrow([-26, 0, 34], [-26, 0, 10]); arrow([26, 0, 34], [26, 0, 10]);
}
else if (scene == "t2_blade") {
    color(C_RING) ring("round"); washer_in_ring();
    translate([0, 0, 22]) color(C_BLADE) blade("striker");
    arrow([-34, 0, 52], [-34, 0, 18]); arrow([34, 0, 52], [34, 0, 18]);
}
else if (scene == "t3_core") {
    color(C_RING) ring("round"); washer_in_ring(); color(C_BLADE) blade("striker");
    translate([0, 0, 28]) color(C_CORE) core();
    arrow([-22, 0, 62], [-22, 0, 26]); arrow([22, 0, 62], [22, 0, 26]);
}
else if (scene == "t4_driver") {
    flipped() stack();
    translate([0, 0, TOP_Z + 22]) rotate([180, 0, 0]) rotate(40) color(C_DRV) driver("flat");
    arrow([-20, 0, TOP_Z + 50], [-20, 0, TOP_Z + 16]); arrow([20, 0, TOP_Z + 50], [20, 0, TOP_Z + 16]);
}
else if (scene == "t5_twist") {
    flipped() stack();
    translate([0, 0, TOP_Z]) rotate([180, 0, 0]) rotate(40) color(C_DRV) driver("flat");
    twist_arrow(17, TOP_Z + 6, -10, 75);
}
else if (scene == "t6_done") {
    rotate([0, 0, 30]) top_assembly("striker", "round", "flat");
}
else if (scene == "t7_tips") {
    // ball-point: flange resting on a socket so the fingers hang free
    translate([0, 0, 12]) {
        translate([0, 0, 0]) rotate([180, 0, 0]) color(C_DRV) driver("ballpoint");
        translate([0, 0, 14 + 12]) ball();
        arrow([0, 0, 44], [0, 0, 32]);
        color(C_TOOL) translate([0, 0, -12]) difference() {
            cylinder(r = 10, h = 12, $fn = 6); translate([0, 0, -1]) cylinder(r = 7.2, h = 14);
        }
    }
    translate([45, 0, 12]) {
        rotate([180, 0, 0]) color(C_DRV) driver("rubber");
        translate([0, 0, 12]) rotate([180, 0, 0]) color("#222") rubber_tip();
        arrow([0, 0, 50], [0, 0, 38]);
        color(C_TOOL) translate([0, 0, -12]) difference() {
            cylinder(r = 10, h = 12, $fn = 6); translate([0, 0, -1]) cylinder(r = 7.2, h = 14);
        }
    }
}
else if (scene == "l1_tap") {
    color(C_BODY) launcher_body();
    for (p = SCREWS) arrow([p[0], p[1], CAV_TOP + 22], [p[0], p[1], CAV_TOP + 1]);
    translate([60, -20, 0]) {
        translate([0, 0, STUB_TOP + PLATE_T - HEX_L]) rotate([180, 0, 0]) color(C_ROT) rotor_pinion();
        arrow([0, 0, STUB_TOP + 26], [0, 0, STUB_TOP + 5]);
    }
}
else if (scene == "l2_pinion") {
    color(C_BODY) launcher_body();
    translate([0, 0, 26]) color(C_ROT) rotor_pinion();
    arrow([-14, 0, 58], [-14, 0, 22]); arrow([14, 0, 58], [14, 0, 22]);
}
else if (scene == "l3_prongs") {
    translate([0, 0, LID_TOP]) rotate([180, 0, 0]) {
        color(C_BODY) launcher_body(); color(C_ROT) rotor_pinion();
        translate([0, 0, -16]) color(C_ROT) rotor_prongs();
        translate([0, 0, -36]) rotate([180, 0, 0]) m3_csk(10);
        arrow([-20, 0, -40], [-20, 0, -8]); arrow([20, 0, -40], [20, 0, -8]);
    }
}
else if (scene == "l4_lid") {
    color(C_BODY) launcher_body(); color(C_ROT) rotor_pinion(); color(C_ROT) rotor_prongs();
    translate([0, 0, 18]) color(C_LID) launcher_lid();
    for (p = SCREWS) translate([p[0], p[1], LID_TOP + 38]) m3_csk(12);
    arrow([-34, 0, LID_TOP + 40], [-34, 0, LID_TOP + 6]); arrow([34, 0, LID_TOP + 40], [34, 0, LID_TOP + 6]);
}
else if (scene == "p1_ripcord") {
    color(C_BODY) launcher_body(); color(C_LID) launcher_lid();
    rotate(rotor_phase(110)) { color(C_ROT) rotor_pinion(); color(C_ROT) rotor_prongs(); }
    color(C_RACK) translate([BODY_X - RACK_L + 110, G_RP, PIN_Z0]) rack();
    arrow([130, G_RP + 4, 30], [60, G_RP + 4, 30], r = 1.3, head = 7, hr = 3.4);
}
else if (scene == "p2_hook") {
    launcher_assembly(0, 0);
    translate([0, 0, -TOP_Z - PRONG_GAP]) {
        rotate(rotor_phase() + 2) top_assembly("striker", "round", "flat");
        twist_arrow(31, 11, 45, 150, w = 1.3);
    }
}
else if (scene == "p3_launch") {
    launcher_assembly(0, 0);
    translate([0, 0, -TOP_Z - PRONG_GAP]) rotate(rotor_phase() + PRONG_PHASE)
        top_assembly("striker", "round", "flat");
    arrow([BODY_X + 45, G_RP + 4, 34], [BODY_X + 120, G_RP + 4, 34], r = 1.3, head = 7, hr = 3.4);
}
else if (scene == "s1_remove") {
    flipped() stack();
    translate([0, 0, TOP_Z]) rotate([180, 0, 0]) color(C_DRV) driver("flat");
    rotate([0, 0, 0]) mirror([0, 1, 0]) twist_arrow(17, TOP_Z + 6, -10, 75);
}
