// =====================================================================
//  VORTEX — top parts: core, blades, mass rings, drivers
// =====================================================================
include <vortex_std.scad>

// ---------------------------------------------------------------------
//  CORE  — keyed hub + launcher cap + bayonet socket for the driver
// ---------------------------------------------------------------------
module core() { spin_mirror() core_geom(); }

module core_geom() {
    difference() {
        union() {
            // keyed hub with a lead-in chamfer at the bottom
            intersection() {
                linear_extrude(HUB_LEN + 0.01) hub_profile();
                union() {
                    cylinder(r1 = KEY_R - 0.6, r2 = KEY_R + 0.4, h = 1.0);
                    translate([0, 0, 0.99]) cylinder(r = KEY_R + 2, h = HUB_LEN);
                }
            }
            // cap
            translate([0, 0, HUB_LEN]) {
                cylinder(r = CAP_R, h = CAP_H - 0.8);
                translate([0, 0, CAP_H - 0.8 - 0.01])
                    cylinder(r1 = CAP_R, r2 = CAP_R - 0.8, h = 0.81);
            }
        }
        // driver bore + entry chamfer
        rotate(2.8125) translate([0, 0, -0.01]) cylinder(r = BORE_R, h = BORE_DEPTH, $fn = 64);
        rotate(2.8125) translate([0, 0, -0.01]) cylinder(r1 = BORE_R + 0.6, r2 = BORE_R, h = 0.6, $fn = 64);

        for (k = [0:2]) rotate(-120 * k) {
            // bayonet: vertical entry slot + clockwise lock channel
            sector(BORE_R - 0.3, SLOT_R, 0, ENTRY_W, -1, TAB_Z0 + TAB_H + 0.25);
            sector(BORE_R - 0.3, SLOT_R, 0, ENTRY_W + LOCK_TRAVEL,
                   TAB_Z0 - 0.05, TAB_Z0 + TAB_H + 0.25);
            // launcher window through the lip + hook cavity under the lip
            sector(WIN_R0, WIN_R1, 0, WIN_W, TOP_Z - LIP_T - 0.01, TOP_Z + 1);
            sector(WIN_R0, WIN_R1, 0, CAV_W, TOP_Z - LIP_T - CAV_H, TOP_Z - LIP_T + 0.01);
        }
        // spin-direction arrow engraved in the centre of the cap
        translate([0, 0, TOP_Z - 0.4]) linear_extrude(1) curved_arrow2d(5.0, 1.0, 40, 300, 1.5);
    }
    // detent bumps inside the lock channels
    for (k = [0:2]) rotate(-120 * k) rotate(-DETENT_ANG)
        translate([TAB_R - DETENT_INTERF + DETENT_BUMP_R, 0, TAB_Z0 - 0.05])
            cylinder(r = DETENT_BUMP_R, h = TAB_H + 0.3, $fn = 24);
}

// ---------------------------------------------------------------------
//  BLADES  (attack / defence / stamina / balance)
// ---------------------------------------------------------------------
N_BL = 720;

// STRIKER — attack: 3 wings with radial smash faces at the leading edge
function striker_r(a) = let(p = a % 120)
    p < 1.5 ? 19.5 + 5.5 * p / 1.5 :
    p < 75  ? 25 - 5.5 * pow((p - 1.5) / 73.5, 1.6) : 19.5;
// BASTION — defence: smooth 8-lobe wave that deflects hits
function bastion_r(a) = 23.2 + 1.3 * cos(8 * a);
// HALO — stamina: round, rim-weighted
function halo_r(a) = 25;
// FANG — balance / upper attack: 4 ramped teeth
function fang_r(a) = let(p = a % 90)
    p < 4  ? 21 + 3.5 * p / 4 :
    p < 22 ? 24.5 :
    p < 50 ? 24.5 - 3.5 * (p - 22) / 28 : 21;

function blade_pts(name) = polar_pts([for (i = [0:N_BL - 1]) let(a = 360 * i / N_BL)
    name == "striker" ? striker_r(a) :
    name == "bastion" ? bastion_r(a) :
    name == "halo"    ? halo_r(a) : fang_r(a)], N_BL);

function blade_taper(name) =
    name == "striker" ? 0.72 : name == "bastion" ? 0.80 : name == "halo" ? 0.86 : 0.76;

module blade(name) {
    difference() {
        spin_mirror() blade_geom(name);
        // name on the underside (hidden under the ring once assembled)
        translate([0, -14.5, H_RING]) label(name, size = 2.8, depth = 0.4, from_below = true);
    }
}

module blade_geom(name) {
    pts = blade_pts(name);
    difference() {
        translate([0, 0, H_RING]) union() {
            linear_extrude(6) polygon(pts);
            translate([0, 0, 6 - 0.01]) linear_extrude(4.01, scale = blade_taper(name)) polygon(pts);
            cylinder(r = CAP_R + 1.5, h = H_BLADE);
        }
        // keyed bore with lead-in chamfer
        translate([0, 0, H_RING - 1]) linear_extrude(H_BLADE + 2) hub_profile(FIT_SLIDE);
        translate([0, 0, H_RING - 0.01]) cylinder(r1 = KEY_R + 0.8, r2 = HUB_R, h = 0.8);
        if (name == "halo")   // move mass to the rim
            for (k = [0:5]) rotate(-60 * k)
                translate([0, 0, H_RING - 1]) linear_extrude(H_BLADE + 2)
                    offset(r = 1.2) offset(delta = -1.2) sector2d(15.8, 21.0, 0, 40);
    }
}

// ---------------------------------------------------------------------
//  MESH BLADES — turn any sculpted / AI-generated blade (STL) into a
//  VORTEX blade.  tools/mesh_to_blade.py (Blender) scales the mesh into
//  the blade envelope, then adds mesh_blade_sleeve() and subtracts
//  mesh_blade_cutter() so it slides onto the core like any other blade.
// ---------------------------------------------------------------------
// The collar is only as wide as the core cap, so it hides under the cap and
// the sculpted surface shows right up to the cap's edge.
module mesh_blade_sleeve()            // solid hub collar the bore is cut into
    translate([0, 0, H_RING]) cylinder(r = CAP_R, h = H_BLADE);

module mesh_blade_cutter(name = "") {  // keyed bore + lead-in + name under the blade
    translate([0, 0, H_RING - 1]) linear_extrude(H_BLADE + 2) hub_profile(FIT_SLIDE);
    translate([0, 0, H_RING - 0.01]) cylinder(r1 = KEY_R + 0.8, r2 = HUB_R, h = 0.8);
    if (name != "") translate([0, -12.6, H_RING]) label(name, size = 2.2, depth = 0.4, from_below = true);
}

// finished mesh blade (from stl/), for previews and checks
module blade_mesh(name) import(str("../stl/blade_", name, ".stl"), convexity = 10);

// ---------------------------------------------------------------------
//  MASS RINGS — printed carrier for an M20 steel washer (DIN 125-A)
// ---------------------------------------------------------------------
function ring_pts(name) = polar_pts([for (i = [0:359])
    name == "wing" ? 21 + 3 * pow(max(0, cos(3 * i)), 2) : 22], 360);
function ring_rmax(name) = name == "wing" ? 24 : 22;

module ring(name, washer = true) {
    difference() {
        spin_mirror() ring_geom(name, washer);
        translate([0, -15.2, 0]) label(washer ? name : str(name, " S"),
                                     size = 2.6, depth = 0.4, from_below = true);
    }
}

module ring_geom(name, washer) {
    rm = ring_rmax(name);
    difference() {
        intersection() {
            linear_extrude(H_RING) polygon(ring_pts(name));
            // chamfer bottom and top outer edges
            union() {
                cylinder(r1 = rm - 0.7, r2 = rm + 2.3, h = 3);
                translate([0, 0, 2.99]) cylinder(r1 = rm + 2.3, r2 = rm - 0.7, h = H_RING - 2.99);
            }
        }
        translate([0, 0, -1]) linear_extrude(H_RING + 2) hub_profile(FIT_SLIDE);
        if (washer) {
            translate([0, 0, H_RING - WASHER_T - 0.05]) difference() {
                cylinder(r = WASHER_OD / 2 + 0.2, h = WASHER_T + 1);
                translate([0, 0, -1]) cylinder(r = WASHER_ID / 2 - 0.15, h = WASHER_T + 3);
            }
            // fingernail notch to lift the washer out
            translate([0, 0, H_RING - WASHER_T + 0.6])
                sector(WASHER_OD / 2, WASHER_OD / 2 + 1.6, 85, 95, 0, WASHER_T);
        }
    }
}

// ---------------------------------------------------------------------
//  DRIVERS — bayonet plug with flexible detent fingers + tip
// ---------------------------------------------------------------------
function arc_pts(cx, cz, r, a0, a1, n = 24) =
    [for (i = [0:n]) let(a = a0 + (a1 - a0) * i / n) [cx + r * cos(a), cz + r * sin(a)]];

TIP = -H_DRIVER;
B0 = -FLANGE_T;

function driver_profile(type) =
    type == "flat"      ? concat([[0, B0], [9, B0], [6.4, -10.5], [5.6, -12.8]],
                                 arc_pts(4.7, TIP + 0.9, 0.9, 0, -90, 8), [[0, TIP]]) :
    type == "rubber"    ? [[0, B0], [9, B0], [6.4, -10.5], [5.6, -12.8], [5.6, TIP + 1.0], [0, TIP + 1.0]] :
    type == "needle"    ? concat([[0, B0], [9, B0], [5.4, -9.5]],
                                 arc_pts(0, TIP + 0.8, 0.8, -12, -90, 10)) :
    type == "ballpoint" ? [[0, B0], [9, B0], [5.2, -10], [3.1, TIP + 1.4], [0, TIP + 1.4]] :
    type == "dome"      ? concat([[0, B0], [9, B0]],
                                 arc_pts(0, TIP + 6.5, 6.5, 0, -90, 32)) :
    /* orbit */           concat([[0, B0], [9, B0], [4.6, -12.2]],
                                 arc_pts(2.6, TIP + 1.3, 1.3, 0, -90, 10), [[0, TIP]]);

module driver(type) {
    spin_mirror() difference() {
        union() {
            // flange with grip notches
            difference() {
                translate([0, 0, -FLANGE_T]) {
                    cylinder(r1 = FLANGE_R - 0.5, r2 = FLANGE_R, h = 0.5);
                    translate([0, 0, 0.49]) cylinder(r = FLANGE_R, h = FLANGE_T - 0.49);
                }
                for (i = [0:23]) rotate(i * 15) translate([FLANGE_R + 0.25, 0, -FLANGE_T - 1])
                    cylinder(r = 0.7, h = FLANGE_T + 2, $fn = 12);
            }
            rotate_extrude($fn = 96) polygon(driver_profile(type));
            plug();
        }
        // plug bore (also drains resin)
        translate([0, 0, -0.8]) cylinder(r = PLUG_IR, h = PLUG_LEN + 2, $fn = 48);
        if (type == "rubber") {
            // pocket + retention groove for the Flexible 80A tip
            translate([0, 0, TIP + 0.99]) cylinder(r = 3.6, h = 3.01, $fn = 48);
            translate([0, 0, TIP + 3.05]) cylinder(r = 4.35, h = 0.95, $fn = 48);
            translate([0, 0, TIP + 3.9]) cylinder(r1 = 4.35, r2 = 3.0, h = 1.0, $fn = 48);
        }
        if (type == "ballpoint") {
            // 4 mm steel ball (press fit) + vent / push-out hole
            translate([0, 0, TIP + 1.3]) cylinder(d = 3.95, h = 2.75, $fn = 48);
            translate([0, 0, TIP + 3]) cylinder(d = 1.4, h = 20, $fn = 16);
        }
    }
}

module plug() {
    fc = TAB_A0 + TAB_W_IN / 2;   // finger centre angle (deg CW)
    difference() {
        union() {
            cylinder(r = PLUG_R, h = PLUG_LEN - 0.5, $fn = 64);
            translate([0, 0, PLUG_LEN - 0.51]) cylinder(r1 = PLUG_R, r2 = PLUG_R - 0.5, h = 0.51, $fn = 64);
        }
        // open gaps between the three flexible fingers
        for (k = [0:2]) rotate(-120 * k)
            sector(PLUG_IR - 1, PLUG_R + 1, fc + FINGER_W / 2, fc + 120 - FINGER_W / 2,
                   SLIT_Z0, PLUG_LEN + 1);
    }
    for (k = [0:2]) rotate(-120 * k) bayonet_tab();
}

module bayonet_tab() {
    a0 = TAB_A0; a1 = TAB_A0 + TAB_W_IN;
    b0 = TAB_A0 + (TAB_W_IN - TAB_W_OUT) / 2; b1 = b0 + TAB_W_OUT;
    ri = PLUG_R - 0.4; n = 12;
    translate([0, 0, TAB_Z0]) linear_extrude(TAB_H)
        polygon(concat(
            [for (i = [0:n]) let(a = -(a0 + (a1 - a0) * i / n)) ri * [cos(a), sin(a)]],
            [for (i = [n:-1:0]) let(a = -(b0 + (b1 - b0) * i / n)) TAB_R * [cos(a), sin(a)]]));
}

// Flexible 80A tip for the "rubber" driver (press in until it clicks)
module rubber_tip() {
    rotate_extrude($fn = 64) polygon(concat(
        [[0, TIP]], arc_pts(4.4, TIP + 0.6, 0.6, -90, 0, 8),
        [[5.0, TIP + 1.0], [3.7, TIP + 1.0], [3.7, TIP + 3.1], [4.25, TIP + 3.1],
         [4.25, TIP + 3.5], [3.3, TIP + 3.9], [0, TIP + 3.9]]));
}

// ---------------------------------------------------------------------
//  Assembled top (for previews / interference checks)
// ---------------------------------------------------------------------
module top_assembly(bl = "striker", rg = "round", dr = "flat", explode = 0, washer = true) {
    color("#d9dde3") translate([0, 0, 3 * explode]) core();
    color("#e5484d") translate([0, 0, 2 * explode]) blade(bl);
    color("#3a3f47") translate([0, 0, 1 * explode]) ring(rg, washer);
    if (washer) color("silver") translate([0, 0, H_RING - WASHER_T - 0.05 + 1 * explode])
        difference() { cylinder(d = WASHER_OD, h = WASHER_T); translate([0, 0, -1]) cylinder(d = WASHER_ID, h = 5); }
    color("#f5a524") translate([0, 0, -explode]) driver(dr);
    if (dr == "rubber") color("#222") translate([0, 0, -2 * explode]) rubber_tip();
    if (dr == "ballpoint") color("silver") translate([0, 0, TIP + 2 - 2 * explode]) sphere(d = 4, $fn = 32);
}
