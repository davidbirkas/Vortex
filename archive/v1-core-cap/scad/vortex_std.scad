// =====================================================================
//  VORTEX modular spinning-top system — interface standard v1
//  Units: mm, degrees.   OpenSCAD 2021.01+
//
//  Every part in the system is built against the constants below, so
//  ANY core + ANY blade + ANY ring + ANY driver fit together, and the
//  launcher grips any core.  Change a value here and re-export ALL parts.
//
//  Global Z for the assembled top (upright):
//     z = 0         driver flange top  == mass-ring bottom == hub bottom
//     z = H_RING    ring top / blade bottom
//     z = HUB_LEN   blade top / cap bottom
//     z = TOP_Z     top face of the core (launcher interface)
//     z = -H_DRIVER tip of the driver (stadium contact)
//
//  Angles: features are specified as theta' = degrees CLOCKWISE seen from
//  above (the spin direction for a right-spin top).  sector() converts.
// =====================================================================

$fn = 96;

// ---------- spin direction -------------------------------------------
// 1 = right spin (clockwise seen from above, the usual direction)
// -1 = left spin: every part AND the launcher are mirrored.  Print a
//      complete left-spin set; do not mix with right-spin cores/drivers.
SPIN = 1;

// ---------- fits (tune these for your printer / resin) ---------------
FIT_SLIDE = 0.15;   // per-side clearance, keyed slide fits (blade/ring on hub)
FIT_ROT   = 0.20;   // per-side clearance, rotating journals in the launcher
AX_PLAY   = 0.10;   // axial play of the blade+ring stack

// ---------- stack heights ---------------------------------------------
H_RING   = 6.0;     // all mass rings are this tall at the hub
H_BLADE  = 10.0;    // all blades are this tall at the hub
HUB_LEN  = H_RING + H_BLADE + AX_PLAY;
CAP_H    = 5.0;
CAP_R    = 14.0;
TOP_Z    = HUB_LEN + CAP_H;
BLADE_R_MAX = 25.0; // keep every blade inside a 50 mm circle
RING_R_MAX  = 24.0; // rings must stay inside the blade

// ---------- hub (keyed shaft of the core) -----------------------------
HUB_R  = 8.0;
KEY_R  = 9.0;       // outer radius of the three drive keys
KEY_W  = 3.2;
KEY_N  = 3;

// ---------- driver bayonet (driver plug -> hub bore) ------------------
PLUG_R      = 4.8;
PLUG_IR     = 3.2;
PLUG_LEN    = 9.0;
BORE_R      = PLUG_R + FIT_SLIDE;
BORE_DEPTH  = PLUG_LEN + 0.5;
TAB_R       = 6.2;          // outer radius of the bayonet tabs
TAB_Z0      = 6.0;
TAB_H       = 2.2;
TAB_W_IN    = 28;           // tab width at the plug surface (deg)
TAB_W_OUT   = 18;           // tab width at its outer face (deg) -> cam flanks
TAB_A0      = 41;           // tab start angle in the LOCKED position (deg CW)
SLOT_R      = TAB_R + 0.25; // outer radius of the bayonet channel
ENTRY_W     = 30;           // width of the vertical entry slot (deg)
LOCK_TRAVEL = 40;           // twist from entry to locked (deg, clockwise)
DETENT_ANG  = 39.5;          // detent bump position (deg CW from slot start)
DETENT_INTERF = 0.25;       // how far the bump intrudes on the tab (mm, radial)
DETENT_BUMP_R = 0.8;
FINGER_W    = 54;           // width of each flexible plug finger (deg)
SLIT_Z0     = 2.0;          // fingers are free above this height
FLANGE_R    = 12.0;
FLANGE_T    = 2.5;
H_DRIVER    = 16.0;         // flange top to tip

// ---------- launcher interface (top face of the core) -----------------
WIN_R0 = 8.0;   WIN_R1 = 12.4;   // window radial extent
WIN_W  = 44;                     // window width (deg)
LIP_T  = 1.6;                    // lip thickness the prong feet hook under
CAV_H  = 2.4;                    // height of the cavity under the lip
CAV_W  = 64;                     // window + lock region (deg)
PRONG_R0 = 8.2; PRONG_R1 = 12.2;
POST_W = 20;  FOOT_W = 18;  FOOT_H = 2.0;
PRONG_GAP = 0.2;                 // axial gap foot <-> lip
PRONG_PHASE = WIN_W - POST_W;    // core rotation (deg) when the prong drives

// ---------- mass ring hardware ----------------------------------------
// DIN 125-A / ISO 7089 M20 steel washer: 21 x 37 x 3 mm, ~17 g
WASHER_ID = 21.0;  WASHER_OD = 37.0;  WASHER_T = 3.0;

// =====================================================================
//  helpers
// =====================================================================

// Annular sector between radii r0..r1, angles a0..a1 (deg CLOCKWISE), z0..z1
module sector(r0, r1, a0, a1, z0, z1) {
    rotate(-a1)
        rotate_extrude(angle = a1 - a0)
            translate([r0, z0]) square([r1 - r0, z1 - z0]);
}

// 2D annular sector (clockwise angles)
module sector2d(r0, r1, a0, a1, n = 48) {
    polygon(concat(
        [for (i = [0:n]) let(a = -(a0 + (a1 - a0) * i / n)) r1 * [cos(a), sin(a)]],
        [for (i = [n:-1:0]) let(a = -(a0 + (a1 - a0) * i / n)) r0 * [cos(a), sin(a)]]
    ));
}

// Keyed hub profile; extra > 0 gives the matching bore
module hub_profile(extra = 0) {
    offset(delta = extra) union() {
        circle(r = HUB_R);
        for (i = [0:KEY_N - 1]) rotate(90 + i * 360 / KEY_N)
            translate([0, -KEY_W / 2]) square([KEY_R, KEY_W]);
    }
}

// Polar outline r = f(theta) sampled into a polygon (math angle, CCW)
function polar_pts(rs, n) = [for (i = [0:n - 1]) let(a = 360 * i / n) rs[i] * [cos(a), sin(a)]];

module spin_mirror() {
    if (SPIN == 1) children(); else mirror([1, 0, 0]) children();
}

// Engraved label, readable from the side it is cut into
module label(txt, size = 3, depth = 0.5, from_below = false) {
    if (from_below)
        translate([0, 0, -0.01]) mirror([1, 0, 0])
            linear_extrude(depth + 0.01)
                text(txt, size = size, font = "Liberation Sans:style=Bold",
                     halign = "center", valign = "center");
    else
        translate([0, 0, -depth])
            linear_extrude(depth + 0.01)
                text(txt, size = size, font = "Liberation Sans:style=Bold",
                     halign = "center", valign = "center");
}

// Curved arrow running CLOCKWISE from a0 to a1 (deg), head at a1
module curved_arrow2d(r, w, a0, a1, head = 2) {
    sector2d(r - w / 2, r + w / 2, a0, a1 - 8);
    polygon([(r - head) * [cos(-(a1 - 9)), sin(-(a1 - 9))],
             (r + head) * [cos(-(a1 - 9)), sin(-(a1 - 9))],
             r * [cos(-a1), sin(-a1)]]);
}

// Straight arrow pointing +x
module straight_arrow2d(len, w, head) {
    translate([-len / 2, -w / 2]) square([len - head, w]);
    polygon([[len / 2 - head, -head * 0.8], [len / 2 - head, head * 0.8], [len / 2, 0]]);
}
