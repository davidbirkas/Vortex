// =====================================================================
//  VORTEX modular spinning-top system — interface standard v1
//  Units: mm, degrees.   OpenSCAD 2021.01+
//
//  Every part in the system is built against the constants below, so
//  ANY blade + ANY ring + ANY driver fit together, and the launcher grips
//  any blade.  Change a value here and re-export ALL parts.
//
//  v2: the BLADE is the top of the top.  It carries the launcher face on
//  its top, a keyed hub underneath that the mass ring slides onto, and the
//  bayonet socket the driver locks into (through the ring).  There is no
//  separate core any more.
//
//  Global Z for the assembled top (upright):
//     z = 0         driver flange top == ring bottom == bottom of the blade's hub
//     z = H_RING    ring top
//     z = BLADE_Z0  blade underside (H_RING + AX_PLAY)
//     z = TOP_Z     blade top / launcher face
//     z = -H_DRIVER tip of the driver (stadium contact)
//
//  Angles: features are specified as theta' = degrees CLOCKWISE seen from
//  above (the spin direction for a right-spin top).  sector() converts.
// =====================================================================

$fn = 96;

// ---------- spin direction -------------------------------------------
// 1 = right spin (clockwise seen from above, the usual direction)
// -1 = left spin: every part AND the launcher are mirrored.  Print a
//      complete left-spin set; do not mix with right-spin blades/drivers.
SPIN = 1;

// ---------- fits (tune these for your printer / resin) ---------------
FIT_SLIDE = 0.15;   // per-side clearance, keyed slide fits (blade/ring on hub)
FIT_ROT   = 0.20;   // per-side clearance, rotating journals in the launcher
AX_PLAY   = 0.10;   // axial play of the blade+ring stack

// ---------- stack heights ---------------------------------------------
H_RING   = 6.0;     // all mass rings are this tall at the hub
H_BLADE  = 10.0;    // all blades are this tall at the hub (underside to launcher face)
BLADE_Z0 = H_RING + AX_PLAY;   // blade underside
HUB_LEN  = BLADE_Z0;           // the blade's hub reaches down to the driver flange
TOP_Z    = BLADE_Z0 + H_BLADE; // launcher face (top of the blade)
CROWN_R  = 14.0;    // flat launcher face in the blade's centre; the prong plate sits on it
CAP_R    = CROWN_R; // (v1 name, still used by the launcher's prong plate)
DECOR_H  = 4.0;     // sculpted blades may rise this far above TOP_Z, but only at
                    // r >= CROWN_R + 1 (clear of the prong plate and launcher body).
                    // Inside that, anything up to TOP_Z (the launcher face is virtual).
BLADE_R_MAX = 28.0; // keep every blade inside a 56 mm circle
RING_R_MAX  = 24.0; // rings must stay inside the blade
COVER_R     = RING_R_MAX + 0.5; // every blade reaches at least this far ALL the way
                    // round, so no ring shows past it when seen from above
SKIRT_H     = 1.5;  // sculpted blades: base disc of r = COVER_R under the art

// ---------- hub (keyed shaft under the blade) --------------------------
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

// ---------- launcher interface (inside the blade) ---------------------
// The prong plate rests just above the blade's top (TOP_Z).  Its three
// prongs reach DOWN through windows in the blade's art and hook under a
// lip LIP_DEPTH below TOP_Z, so the blade's top surface can be sculpted
// all the way to the centre (like a Beyblade X blade).
WIN_R0 = 8.0;   WIN_R1 = 12.7;   // window radial extent (v2.1: +0.3, looser fit)
WIN_W  = 48;                     // window width (deg) (v2.1: was 44)
LIP_DEPTH = 6.1;                 // TOP_Z down to the lip underside the prong feet hook under
LIP_Z  = TOP_Z - LIP_DEPTH;      // lip underside (z = 10.0)
LIP_MIN = 1.2;                   // minimum lip thickness; low art is filled up to LIP_Z + LIP_MIN
CAV_H  = 2.4;                    // height of the cavity under the lip
ROOF_Z = BORE_DEPTH + 2.0;       // driver bore: 45 deg roof, flat top here (prints unsupported)
CAV_W  = 68;                     // window + lock region (deg) (v2.1: was 64)
// v2.1 looser fit: prong 3.8 mm thick (was 4.0) in a 4.7 mm window (was 4.4)
// -> 0.45 mm radial clearance per side (was 0.2), 12 deg entry play (was 6)
PRONG_R0 = 8.45; PRONG_R1 = 12.25;
POST_W = 18;  FOOT_W = 18;  FOOT_H = 2.0;
PRONG_GAP = 0.2;                 // axial gap foot <-> lip
PRONG_PHASE = WIN_W - POST_W;    // blade rotation (deg) when the prong drives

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
