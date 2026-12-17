// Preview scenes used for the PNG renders in renders/
include <vortex_top.scad>
include <vortex_launcher.scad>
view = "exploded";

module lineup() {
    bl = ["striker", "bastion", "halo", "fang"];
    for (i = [0:3]) translate([i * 58, 0, 0]) color(["#e5484d", "#3e63dd", "#30a46c", "#f5a524"][i]) blade(bl[i]);
    rg = ["round", "wing"];
    for (i = [0:1]) translate([29 + i * 58 * 2, -60, 0]) {
        color("#3a3f47") ring(rg[i]);
        color("silver") translate([0, 0, H_RING - WASHER_T - 0.05]) difference() {
            cylinder(d = WASHER_OD, h = WASHER_T); translate([0, 0, -1]) cylinder(d = WASHER_ID, h = 5); }
    }
    translate([87, -60, 0]) color("#d9dde3") core();
    dr = ["flat", "rubber", "needle", "ballpoint", "dome", "orbit"];
    for (i = [0:5]) translate([i * 34.8, -110, 16]) {
        color("#f5a524") driver(dr[i]);
        if (dr[i] == "rubber") color("#222") rubber_tip();
        if (dr[i] == "ballpoint") color("silver") translate([0, 0, TIP + 2]) sphere(d = 4, $fn = 32);
    }
}

if (view == "exploded") top_assembly("striker", "round", "flat", explode = 14);
else if (view == "assembled") top_assembly("striker", "round", "flat");
else if (view == "lineup") lineup();
else if (view == "launch_ready") {
    launcher_assembly(0, 0);
    translate([0, 0, -TOP_Z - PRONG_GAP]) rotate(rotor_phase() + SPIN * PRONG_PHASE) top_assembly("fang", "wing", "orbit");
}
else if (view == "launcher_exploded") launcher_assembly(0, 14);
else if (view == "core_top") core();
else if (view == "drivers") {
    dr = ["flat", "rubber", "needle", "ballpoint", "dome", "orbit"];
    for (i = [0:5]) translate([i * 30, 0, 0]) {
        color("#f5a524") driver(dr[i]);
        if (dr[i] == "rubber") color("#222") rubber_tip();
        if (dr[i] == "ballpoint") color("silver") translate([0, 0, TIP + 2]) sphere(d = 4, $fn = 32);
    }
}
else if (view == "launcher_top") { launcher_assembly(0, 0); }
else if (view == "driver_plug") driver("needle");
