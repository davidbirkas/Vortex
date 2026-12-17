// =====================================================================
//  VORTEX — top parts: blades (with the launcher face), mass rings, drivers
// =====================================================================
include <vortex_std.scad>

// ---------------------------------------------------------------------
//  CROWN — the part every blade shares: keyed hub (the ring slides onto
//  it), bayonet socket for the driver, and the launcher face on top.
// ---------------------------------------------------------------------
// keyed hub + solid centre of the blade up to height h
module crown_solid(h = TOP_Z) {
    intersection() {   // hub with a lead-in chamfer at the bottom
        linear_extrude(BLADE_Z0 + 0.01) hub_profile();
        union() {
            cylinder(r1 = KEY_R - 0.6, r2 = KEY_R + 0.4, h = 1.0);
            translate([0, 0, 0.99]) cylinder(r = KEY_R + 2, h = BLADE_Z0);
        }
    }
    translate([0, 0, BLADE_Z0 - 0.01]) cylinder(r = CROWN_R, h = h - BLADE_Z0 + 0.01);
}

// minimum material a sculpted blade needs under its art: the hub, a solid
// core around the bore + bayonet, and the lip only where the prongs hook
// (window + lock cavity + 4 deg).  Everywhere else the art stays untouched.
module crown_fill() {
    crown_solid(BLADE_Z0);
    translate([0, 0, BLADE_Z0 - 0.01]) cylinder(r = SLOT_R + 1.2, h = ROOF_Z + 1 - BLADE_Z0 + 0.01);
    for (k = [0:2]) rotate(-120 * k)
        sector(WIN_R0 - 1.2, WIN_R1 + 1.2, -4, CAV_W + 4, BLADE_Z0 - 0.01, LIP_Z + LIP_MIN);
}

module crown_cuts(arrow = true) {
    // driver bore + entry chamfer + 45 deg roof (prints without supports inside)
    rotate(2.8125) translate([0, 0, -0.01]) cylinder(r = BORE_R, h = BORE_DEPTH, $fn = 64);
    rotate(2.8125) translate([0, 0, BORE_DEPTH - 0.02])
        cylinder(r1 = BORE_R, r2 = BORE_R - (ROOF_Z - BORE_DEPTH), h = ROOF_Z - BORE_DEPTH + 0.02, $fn = 64);
    rotate(2.8125) translate([0, 0, -0.01]) cylinder(r1 = BORE_R + 0.6, r2 = BORE_R, h = 0.6, $fn = 64);
    for (k = [0:2]) rotate(-120 * k) {
        // bayonet: vertical entry slot + clockwise lock channel
        sector(BORE_R - 0.3, SLOT_R, 0, ENTRY_W, -1, TAB_Z0 + TAB_H + 0.25);
        sector(BORE_R - 0.3, SLOT_R, 0, ENTRY_W + LOCK_TRAVEL,
               TAB_Z0 - 0.05, TAB_Z0 + TAB_H + 0.25);
        // launcher window down through the art + hook cavity under the lip
        sector(WIN_R0, WIN_R1, 0, WIN_W, LIP_Z - 0.01, TOP_Z + DECOR_H + 1);
        sector(WIN_R0, WIN_R1, 0, CAV_W, LIP_Z - CAV_H, LIP_Z + 0.01);
    }
    // spin-direction arrow engraved in the centre of a flat top
    if (arrow) translate([0, 0, TOP_Z - 0.4]) linear_extrude(DECOR_H + 1) curved_arrow2d(5.0, 1.0, 40, 300, 1.5);
}

// detent bumps inside the lock channels (added after the cuts)
module crown_detents()
    for (k = [0:2]) rotate(-120 * k) rotate(-DETENT_ANG)
        translate([TAB_R - DETENT_INTERF + DETENT_BUMP_R, 0, TAB_Z0 - 0.05])
            cylinder(r = DETENT_BUMP_R, h = TAB_H + 0.3, $fn = 24);

// name engraved under the blade (hidden by the ring once assembled)
module blade_label(name, y = -14.5, size = 2.8)
    translate([0, y, BLADE_Z0]) label(name, size = size, depth = 0.4, from_below = true);

// ---------------------------------------------------------------------
//  BLADES  (attack / defence / stamina / balance)
// ---------------------------------------------------------------------
N_BL = 720;

// Every outline runs between COVER_R (24.5, hides the rings) and BLADE_R_MAX (28).
// STRIKER — attack: 3 wings with radial smash faces at the leading edge
function striker_r(a) = let(p = a % 120, d = BLADE_R_MAX - COVER_R)
    p < 1.5 ? COVER_R + d * p / 1.5 :
    p < 75  ? BLADE_R_MAX - d * pow((p - 1.5) / 73.5, 1.6) : COVER_R;
// BASTION — defence: smooth 8-lobe wave that deflects hits
function bastion_r(a) = (COVER_R + BLADE_R_MAX) / 2 + 1.3 * cos(8 * a);
// HALO — stamina: round, rim-weighted
function halo_r(a) = BLADE_R_MAX;
// FANG — balance / upper attack: 4 ramped teeth
function fang_r(a) = let(p = a % 90, d = BLADE_R_MAX - COVER_R)
    p < 4  ? COVER_R + d * p / 4 :
    p < 22 ? BLADE_R_MAX :
    p < 50 ? BLADE_R_MAX - d * (p - 22) / 28 : COVER_R;

function blade_pts(name) = polar_pts([for (i = [0:N_BL - 1]) let(a = 360 * i / N_BL)
    name == "striker" ? striker_r(a) :
    name == "bastion" ? bastion_r(a) :
    name == "halo"    ? halo_r(a) : fang_r(a)], N_BL);

function blade_taper(name) =
    name == "striker" ? 0.72 : name == "bastion" ? 0.80 : name == "halo" ? 0.86 : 0.76;

module blade(name) {
    difference() {
        spin_mirror() blade_geom(name);
        blade_label(name);
    }
}
module blade_geom(name) {
    pts = blade_pts(name);
    difference() {
        union() {
            translate([0, 0, BLADE_Z0]) {
                linear_extrude(6) polygon(pts);
                translate([0, 0, 6 - 0.01]) linear_extrude(H_BLADE - 6 + 0.01, scale = blade_taper(name)) polygon(pts);
            }
            crown_solid();
        }
        crown_cuts();
        if (name == "halo")   // move mass to the rim: pockets from below, hidden by a 1.5 mm top skin
            for (k = [0:5]) rotate(-60 * k)
                translate([0, 0, BLADE_Z0 - 1]) linear_extrude(H_BLADE - 1.5 + 1)
                    offset(r = 1.2) offset(delta = -1.2) sector2d(16.5, 23.0, 0, 40);
    }
    crown_detents();
}

// ---------------------------------------------------------------------
//  MESH BLADES — turn any sculpted / AI-generated blade (STL) into a
//  VORTEX blade while keeping ALL of its art, centre included.
//  tools/mesh_to_blade.py (Blender) builds
//    (((mesh ∩ mesh_blade_envelope()) ∪ mesh_blade_fill()) - mesh_blade_cuts()) ∪ mesh_blade_detents()
//  i.e. it clips the art to the space under the launcher, adds the hidden
//  hub / lip / bore-roof material, cuts the three launcher windows, hook
//  cavities, driver bore, bayonet and name, then adds the detent bumps.
//  (Cutting once, after the fill, avoids coincident walls in the booleans.)
// ---------------------------------------------------------------------
module mesh_blade_fill() {
    spin_mirror() crown_fill();
    // base disc so the blade hides the ring from above, even between art features
    translate([0, 0, BLADE_Z0 - 0.01]) {
        cylinder(r = COVER_R, h = SKIRT_H - 0.5 + 0.01);
        translate([0, 0, SKIRT_H - 0.5]) cylinder(r1 = COVER_R, r2 = COVER_R - 0.5, h = 0.51);
    }
}
module mesh_blade_detents() spin_mirror() crown_detents();
module mesh_blade_cuts(name = "") {      // everything that is cut into the art
    spin_mirror() crown_cuts(false);
    if (name != "") blade_label(name, y = -11.6, size = 2.2);
}
// where the art may be: under TOP_Z near the centre, DECOR_H higher outside
module mesh_blade_envelope() {
    translate([0, 0, BLADE_Z0]) {
        cylinder(r = BLADE_R_MAX, h = H_BLADE);
        translate([0, 0, H_BLADE - 0.01]) difference() {
            cylinder(r = BLADE_R_MAX, h = DECOR_H + 0.01);
            translate([0, 0, -1]) cylinder(r = CROWN_R + 1, h = DECOR_H + 2);
        }
    }
}
// the space a finished mesh blade can occupy (for the interference checks)
module mesh_blade_space() difference() { mesh_blade_envelope(); mesh_blade_cuts(); }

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

// ---- toothed side for arenas with a toothed wall (like the Beyblade X
// Xtreme Line): the teeth catch the rail and fling the top forward.  The
// teeth run the full height of the driver's side, from just above the
// tip up to the flange, widening with the cone (a conical gear).  Only on
// the wide drivers (flat, rubber, dome): the thin ones have no core to
// carry teeth that low.  Not an official spec; tune XGEAR_* after
// measuring a real rail.
XGEAR_N  = 12;              // teeth
XGEAR_M  = 1.2;             // module at the bottom -> 16.8 mm over the tips
XGEAR_Z0 = TIP + 2.5;       // bottom of the teeth (45 deg underside, prints unsupported)
XGEAR_Z1 = B0;              // top of the teeth: the flange underside
XGEAR_RA_TOP = 10.8;        // tip radius under the flange (flange r = 12, cone r = 9 there)
XGEAR_TYPES = ["flat", "rubber", "dome"];

module xgear2d() {
    rp = XGEAR_M * XGEAR_N / 2; rr = rp - 1.25 * XGEAR_M; ra = rp + XGEAR_M;
    w = PI * XGEAR_M / 4 - 0.1; t = tan(25);     // half tooth width at the pitch circle, 25 deg flanks
    circle(r = rr + 0.01, $fn = 96);
    for (i = [0:XGEAR_N - 1]) rotate(i * 360 / XGEAR_N)
        polygon([[rr - 0.5, -(w + (rp - rr + 0.5) * t)], [ra, -(w - XGEAR_M * t)],
                 [ra, w - XGEAR_M * t], [rr - 0.5, w + (rp - rr + 0.5) * t]]);
}

module xgear() {
    rp = XGEAR_M * XGEAR_N / 2; rr = rp - 1.25 * XGEAR_M; ra = rp + XGEAR_M;
    h = XGEAR_Z1 + 0.01 - XGEAR_Z0; sc = XGEAR_RA_TOP / ra;
    k = ra * (sc - 1) / h;                 // how fast the tip radius grows with height
    c = (ra - rr) / (1 - k);               // where the 45 deg underside meets the tips
    intersection() {
        translate([0, 0, XGEAR_Z0]) linear_extrude(h, scale = sc) xgear2d();
        rotate_extrude($fn = 96) polygon([[0, XGEAR_Z0], [rr, XGEAR_Z0], [rr + c, XGEAR_Z0 + c],
                                          [XGEAR_RA_TOP + 0.01, XGEAR_Z1 + 0.01], [0, XGEAR_Z1 + 0.01]]);
    }
}

module driver(type, gear = false) {
    spin_mirror() difference() {
        union() {
            if (gear) xgear();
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
    color("#e5484d") translate([0, 0, 2 * explode]) blade(bl);
    color("#3a3f47") translate([0, 0, 1 * explode]) ring(rg, washer);
    if (washer) color("silver") translate([0, 0, H_RING - WASHER_T - 0.05 + 1 * explode])
        difference() { cylinder(d = WASHER_OD, h = WASHER_T); translate([0, 0, -1]) cylinder(d = WASHER_ID, h = 5); }
    color("#f5a524") translate([0, 0, -explode]) driver(dr);
    if (dr == "rubber") color("#222") translate([0, 0, -2 * explode]) rubber_tip();
    if (dr == "ballpoint") color("silver") translate([0, 0, TIP + 2 - 2 * explode]) sphere(d = 4, $fn = 32);
}
