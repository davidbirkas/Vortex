// One tip (driver) as it sits in play, tip down, for VORTEX Studio's kit picker.
// Uses the exported STLs so the colour preview has no CSG artefacts. Rendered by render_tips.sh.
id = "driver_flat";
TIP = -16;
color("#f5a524") import(str("../../stl/", id, ".stl"));
if (id == "driver_rubber" || id == "driver_rubber_gear") color("#222") import("../../stl/rubber_tip.stl");
if (id == "driver_ballpoint") color("#b8bcc4") translate([0, 0, TIP + 2]) sphere(d = 4, $fn = 48);
