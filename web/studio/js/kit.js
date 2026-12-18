// Kit catalogue, print list, buy list and assembly steps for VORTEX Studio.
// Masses are from stl/mass_properties.txt (1.15 g/cm3, scaled for other materials); text from the
// v2.1 assembly guide (docs/assembly-guide/index.html).

export const PRESETS = [
  { id: "dragon", label: "Dragon", sculpted: true }, { id: "goldendoodle", label: "Goldendoodle", sculpted: true },
  { id: "monstertruck", label: "Monster Truck", sculpted: true }, { id: "triceratops", label: "Triceratops", sculpted: true },
  { id: "striker", label: "Striker", sculpted: false, note: "attack: 3 smash faces" },
  { id: "bastion", label: "Bastion", sculpted: false, note: "defence: smooth wave" },
  { id: "halo", label: "Halo", sculpted: false, note: "stamina: mass at the rim" },
  { id: "fang", label: "Fang", sculpted: false, note: "balance: 4 ramped teeth" },
];

export const RINGS = [
  { id: "ring_round", label: "Round", mass: 6.21, washer: true, note: "Pocket for an optional M20 steel washer (+17 g)." },
  { id: "ring_wing", label: "Wing", mass: 6.07, washer: true, note: "Two wings for extra reach; washer pocket." },
  { id: "ring_round_solid", label: "Round, solid", mass: 8.89, washer: false, note: "No washer: lighter and more agile." },
  { id: "ring_wing_solid", label: "Wing, solid", mass: 8.75, washer: false, note: "Wings, no washer." },
];

export const TIPS = [
  { id: "driver_flat", label: "Flat", mass: 3.88, note: "Fast, aggressive movement" },
  { id: "driver_rubber", label: "Rubber", mass: 3.57, note: "Grippy attack; needs a printed rubber pad", rubber: true },
  { id: "driver_needle", label: "Needle", mass: 3.07, note: "Stays in the centre, long spin" },
  { id: "driver_ballpoint", label: "Ball-point", mass: 3.13, note: "4 mm steel ball; very long spin", ball: true },
  { id: "driver_dome", label: "Dome", mass: 3.69, note: "Balanced, recovers from tilts" },
  { id: "driver_orbit", label: "Orbit", mass: 3.39, note: "Small flat; circles the stadium" },
  { id: "driver_flat_gear", label: "Flat, gear", mass: 4.45, note: "Teeth up the side: dashes along a toothed wall", gear: true },
  { id: "driver_rubber_gear", label: "Rubber, gear", mass: 4.14, note: "Rubber pad plus gear teeth", gear: true, rubber: true },
  { id: "driver_dome_gear", label: "Dome, gear", mass: 4.29, note: "Dome with gear teeth", gear: true },
];

export const LAUNCHER = [
  { id: "launcher_body", label: "Launcher body", mass: 84.01, qty: 1 },
  { id: "launcher_lid", label: "Launcher lid (PUSH IN)", mass: 7.84, qty: 1 },
  { id: "rotor_pinion", label: "Gear (pinion)", mass: 1.48, qty: 1 },
  { id: "rotor_prongs", label: "Prong plate", mass: 3.80, qty: 1 },
  { id: "rack", label: "Ripcord", mass: 16.68, qty: 1 },
];

// Recommended material per part group (docs/technical-reference.md §2, "Parts"), and per printer which of its materials
// each group gets. Groups that land on the same material share one selector and one PreForm build.
//   t2000:     geometric blades (Striker, Halo, Fang), launcher body, lid and prong plate
//   rigid10k:  weight rings
//   rigid4000: the launcher gear (pinion)
//   t1500:     sculpted and converted blades, Bastion, every tip, the ripcord
//   flex:      the rubber pads (null: this printer has no flexible material)
// PreForm codes checked against PreForm 3.66; the full material list per printer comes from
// assets/materials.json (web/tools/materials_catalog.py): newest versions, layer heights, default settings.
export const ROLES = ["t2000", "rigid10k", "rigid4000", "t1500", "flex"];
const TOUGH = (code, layer) => ({ code, name: "Tough 1500 V2", layer });
const FLEX80 = { code: "FLFL8002", name: "Flexible 80A V2", layer: 0.1 };
const NYLON12 = { code: "FLP12G01", name: "Nylon 12 V1", layer: 0.11 };
const FORM4 = {
  t2000: { code: "FLTO2002", name: "Tough 2000 V2", layer: 0.05 },
  rigid10k: { code: "FLRG1011", name: "Rigid 10K V1.1", layer: 0.05 },
  rigid4000: { code: "FLRGWH01", name: "Rigid 4000 V1", layer: 0.05 },
  t1500: TOUGH("FLTO1502", 0.05), flex: FLEX80,
};
const allIn = (m, flex) => ({ t2000: m, rigid10k: m, rigid4000: m, t1500: m, flex });   // printers with one hard material
export const PRINTERS = [
  { id: "CLRK-1-2", label: "Form Studio 1", tech: "sla", plate: "200 × 125 mm", rec: allIn(TOUGH("FLST1502", 0.1), FLEX80) },
  { id: "FORM-4-0", label: "Form 4 / 4B", tech: "sla", plate: "200 × 125 mm", rec: FORM4 },
  { id: "FRML-4-0", label: "Form 4L / 4BL", tech: "sla", plate: "353 × 196 mm", rec: FORM4 },
  { id: "FS30-1-0", label: "Fuse 1+ 30W", tech: "sls", plate: "165 × 165 × 300 mm",
    rec: allIn(NYLON12, { code: "FLTP9G01", name: "TPU 90A V1", layer: 0.11 }), note: "No supports. The fits are tuned for resin and untested in nylon." },
  { id: "FUSX-1-0", label: "Fuse X1", tech: "sls", plate: "330 × 330 × 565 mm", rec: allIn(NYLON12, null),
    note: "No supports. The fits are tuned for resin and untested in nylon." },
];
/** Which group a print-list part belongs to. */
const HARD_BLADES = ["striker", "halo", "fang"];
export function roleOf(id, blade) {
  if (id === "blade") return blade?.preset && HARD_BLADES.includes(blade.id) ? "t2000" : "t1500";
  if (id.startsWith("ring_")) return "rigid10k";
  if (id === "rubber_tip") return "flex";
  if (id === "rotor_pinion") return "rigid4000";
  if (["launcher_body", "launcher_lid", "rotor_prongs"].includes(id)) return "t2000";
  return "t1500";   // tips, ripcord
}
export const printerOf = (kit) => PRINTERS.find((p) => p.id === kit.printer) || PRINTERS[0];   // Form Studio 1 is the default

let CATALOG = null;   // {printerId: [{name, code, layers: [{layer, setting}]}]}
export function setCatalog(c) { CATALOG = c?.printers || null; }
/** Materials PreForm offers on this printer (newest versions only). */
export function materialsFor(printerId) {
  const pr = PRINTERS.find((p) => p.id === printerId);
  if (CATALOG?.[printerId]) return CATALOG[printerId];
  const seen = new Map(); for (const m of Object.values(pr.rec)) if (m) seen.set(m.code, m);
  return [...seen.values()].map((m) => ({ name: m.name, code: m.code, layers: [{ layer: m.layer, setting: "DEFAULT" }] }));
}
const DENSITY = { "Tough 1500": 1.15, "Tough 2000": 1.17, "Rigid 10K": 1.65, "Rigid 4000": 1.37, "Flexible 80A": 1.2, "Nylon 12": 1.0, "TPU 90A": 1.1 };
const densityOf = (name, tech) => DENSITY[Object.keys(DENSITY).find((k) => name.startsWith(k))] || (tech === "sls" ? 1.0 : 1.15);
/**
 * What will actually be printed: the printer and its material slots. A slot is one recommended
 * material on this printer and the part groups that get it; the user can override a slot's material
 * and layer height (kit.materials[printerId][slotKey] = {code, layer}, slotKey = recommended code).
 * slot.cfg = {code, name, layer, setting, density, recommended, recCode, recLayer, separate}.
 */
export function printConfig(kit) {
  const pr = printerOf(kit), mats = materialsFor(pr.id), over = kit.materials?.[pr.id] || {};
  const slots = new Map();
  for (const role of ROLES) {
    const rec = pr.rec[role]; if (!rec) continue;
    if (!slots.has(rec.code)) slots.set(rec.code, { key: rec.code, rec, roles: [] });
    slots.get(rec.code).roles.push(role);
  }
  for (const sl of slots.values()) {
    const rec = sl.rec, o = over[sl.key];
    const m = mats.find((x) => x.code === o?.code) || mats.find((x) => x.code === rec.code) || mats[0];
    const layers = m.layers.map((l) => l.layer);
    const layer = layers.includes(o?.layer) ? o.layer : m.code === rec.code && layers.includes(rec.layer) ? rec.layer : layers.includes(rec.layer) ? rec.layer : layers[0];
    sl.cfg = { code: m.code, name: m.name, layer, setting: m.layers.find((l) => l.layer === layer).setting,
      density: densityOf(m.name, pr.tech), recommended: m.code === rec.code && layer === rec.layer, recCode: rec.code, recLayer: rec.layer,
      separate: sl.roles.length === 1 && sl.roles[0] === "flex" && pr.tech === "sls" ? "separate build, powder change" : null };
  }
  const slotOf = (role) => { const rec = pr.rec[role]; return rec ? slots.get(rec.code) : null; };
  return { pr, slots: [...slots.values()], slotOf };
}
export const um = (layer) => `${Math.round(layer * 1000)} µm`;

export function defaultKit() {
  return { rings: { ring_round: 1 }, tips: { driver_flat: 1 }, launcher: true, spareGears: 2, printer: "CLRK-1-2" };
}
/** A kit saved before rings were counted had one ring: {ring: id}. */
export function migrateKit(k) {
  if (k && !k.rings) { k.rings = { [k.ring && RINGS.some((r) => r.id === k.ring) ? k.ring : "ring_round"]: 1 }; delete k.ring; }
  return k;
}
const washerPockets = (kit) => RINGS.filter((r) => r.washer).reduce((n, r) => n + (kit.rings[r.id] || 0), 0);

/** Rows {id, label, qty, material, mass, job, slot} for the chosen kit. job: the material slot's key
 * (one PreForm build per material), or "other" for rubber pads on a printer with no flexible material. */
export function printList(kit, blade) {
  const cfg = printConfig(kit), rows = [];
  const add = (id, label, qty, mass, extra = {}) => {
    const sl = cfg.slotOf(roleOf(id, blade));
    if (!sl) { rows.push({ id, label, qty, material: "Flexible 80A V2 on a resin printer (no flexible material for this printer)", mass, job: "other", ...extra }); return; }
    const c = sl.cfg;   // catalogue masses are at 1.15 g/cm3
    rows.push({ id, label, qty, material: `${c.name}, ${um(c.layer)}${c.separate ? ` (${c.separate})` : ""}`, mass: mass * c.density / 1.15, job: sl.key, slot: sl, ...extra });
  };
  if (blade) add("blade", `Blade: ${blade.label}`, 1, blade.mass, { file: blade.file });
  for (const r of RINGS) { const n = kit.rings[r.id] || 0; if (n) add(r.id, `Weight ring: ${r.label}`, n, r.mass); }
  let pads = 0;
  for (const t of TIPS) {
    const n = kit.tips[t.id] || 0; if (!n) continue;
    add(t.id, `Tip: ${t.label}`, n, t.mass);
    if (t.rubber) pads += n;
  }
  if (pads) add("rubber_tip", "Rubber pad", pads, 0.24);
  if (kit.launcher) for (const p of LAUNCHER) add(p.id, p.label, p.qty + (p.id === "rotor_pinion" ? kit.spareGears : 0), p.mass);
  return rows;
}

/** What to buy, with quantities. */
export function buyList(kit) {
  const cfg = printConfig(kit), pr = cfg.pr, sls = pr.tech === "sls";
  const launcherMat = cfg.slotOf("t2000").cfg, flex = cfg.slotOf("flex")?.cfg;
  const washers = washerPockets(kit), items = [];
  if (washers) items.push({ qty: washers, item: "M20 flat washer, DIN 125-A / ISO 7089, steel, 21 × 37 × 3 mm", why: "Extra weight in the ring's pocket (about 17 g) for a longer spin. The hole must be 21 mm: the ring's centre post is 20.7 mm.", optional: true });
  const balls = kit.tips.driver_ballpoint || 0;
  if (balls) items.push({ qty: balls, item: "4 mm steel ball (chrome steel bearing ball)", why: "Pressed into the Ball-point tip.", optional: false });
  if (kit.launcher) {
    items.push({ qty: 4, item: "M3 × 12 countersunk screw, ISO 10642", why: "Launcher lid.", optional: false });
    items.push({ qty: 1, item: "M3 × 10 countersunk screw, ISO 10642", why: "Prong plate to the gear.", optional: false });
    items.push({ qty: 1, item: "M3 tap and tap handle", why: `Cuts the 5 screw threads (self-cutting screws strip ${launcherMat.name.replace(/ V[\d.]+$/, "")} easily).`, optional: true });
  }
  const pads = TIPS.filter((t) => t.rubber).reduce((n, t) => n + (kit.tips[t.id] || 0), 0);
  const padWhy = `For ${pads} rubber pad${pads > 1 ? "s" : ""}. Without it, use a Flat tip instead.`;
  if (pads) items.push({ qty: 1, optional: true, why: padWhy,
    item: flex ? `${flex.name} ${sls ? "powder" : "resin"} (or a print service)` : "Flexible 80A V2 pads printed on a resin printer (or a print service)" });
  if (!sls) items.push({ qty: 1, item: "Flush cutters and 400–600 grit sandpaper on a flat block", why: "Supports off, faces flat.", optional: false });
  return items;
}

/** Assembly steps for this kit: {section, title, img, text[], check?, note?}. */
export function guideSteps(kit) {
  const washer = washerPockets(kit) > 0;
  const ball = (kit.tips.driver_ballpoint || 0) > 0;
  const rubber = TIPS.some((t) => t.rubber && kit.tips[t.id]);
  const pr = printerOf(kit), sls = pr.tech === "sls";
  const S = [];
  S.push(sls
    ? { section: "Prepare", title: "Clean out the powder and check the faces", img: "prep_top.png", text: [
      "Blast or brush every part until no powder is left, especially in the blade's three openings, the hub's slots and the tip's fingers. Packed powder makes the fits tight.",
      "Sand the blade's underside and the ring's underside lightly on a flat block if they are rough or warped.",
    ], note: "The blade's underside and the ring press against each other. A warped face tilts the top and makes it wobble." }
    : { section: "Prepare", title: "Remove supports and sand the support faces", img: "prep_top.png", text: [
      "Clip the supports close with flush cutters, then sand the marks flat with the paper on a flat block.",
      "Sculpted blades: the flat underside. Striker, Bastion, Halo and Fang: the top face. Ring: the underside.",
    ], note: "The blade's underside and the ring press against each other. A raised mark tilts the top and makes it wobble." });
  S.push({ section: "Prepare", title: "Check the fit surfaces", img: kit.launcher ? "prep_body.png" : null, text: [
    "Scrape stray marks off (don't sand): the three keys on the blade's hub and the ring's notches; the inside of the hub; the three openings in the blade's top and the pockets under them; the tip's plug, fingers and tabs.",
    ...(kit.launcher ? ["Launcher: sand the bottom of the body and the underside of the lid flat. The prong plate spins only 0.3 mm below the body."] : []),
  ] });
  if (kit.launcher) S.push({ section: "Prepare", title: "Tap the M3 threads", optional: true, img: "l1_tap.png", text: [
    "Tap the 4 holes in the top of the body (about 10 mm deep) and the hole in the hex end of the gear (about 8 mm deep). Keep the tap straight and back it off every turn.",
  ], note: "Don't use self-cutting screws: they strip printed threads easily." });
  if (ball || rubber) S.push({ section: "Top", title: "Fit the steel ball or the rubber pad", img: "t6_tips.png", text: [
    ...(ball ? ["Ball-point: rest the tip's flange on a 16–17 mm socket so the fingers hang free, then press the 4 mm ball in with a vise until it stops."] : []),
    ...(rubber ? ["Rubber: push the rubber pad in with your thumb until its head snaps into the groove."] : []),
  ] });
  if (washer) S.push({ section: "Top", title: "Washer into the ring", optional: true, img: "t1_washer.png", text: [
    "If you have the M20 washer: lay the ring name-side down so the pocket faces up and drop the washer in. It slides over the centre post and sits flat, just below the ring's edge. Without it the top still works, with a shorter spin.",
  ] });
  S.push({ section: "Top", title: "Blade onto the ring", img: "t2_blade.png", text: [
    "Hold the blade art side up and lower it so its hub goes down through the ring's centre. Turn it until the three keys drop into the notches.",
  ], check: "The hub slides through by hand. If it binds, scrape the stray mark off; don't force it." });
  S.push({ section: "Top", title: "Flip the stack and insert the tip", img: "t3_driver.png", text: [
    "Hold blade and ring together and turn them over. Push the tip's plug into the hub, turning gently until the three tabs drop into the slots.",
  ] });
  S.push({ section: "Top", title: "Twist the tip to lock it", img: "t4_twist.png", text: [
    "Looking at the tip, turn it counter-clockwise about 40° until it clicks. Seen from the blade, that is clockwise: the way the top spins.",
  ], check: "The tip doesn't turn back without a firm twist, and nothing rattles." });
  S.push({ section: "Top", title: "Turn it upright", img: "t5_done.png", text: [
    "Spin it by hand on the table: it should run smoothly. Hopping usually means a mark or warp is left on the faces from the first step.",
  ] });
  if (kit.launcher) {
    S.push({ section: "Launcher", title: "Gear into the body", img: "l2_pinion.png", text: ["Drop the gear into the body's pocket, hex end down, so the hex comes out of the bottom."] });
    S.push({ section: "Launcher", title: "Prong plate onto the gear", img: "l3_prongs.png", text: [
      "Turn the body over. Push the prong plate onto the hex, prongs up, and fasten it with the M3 × 10 screw until the head is flush.",
    ], check: "The plate turns freely with a little up-and-down play." });
    S.push({ section: "Launcher", title: "Close the lid", img: "l4_lid.png", text: [
      "Put the lid on, PUSH IN text up, and fasten it with the 4 × M3 × 12 screws. Snug, not tight: overtightening squeezes the gear.",
    ] });
    S.push({ section: "Launch", title: "Push the ripcord in", img: "p1_ripcord.png", text: [
      "The lid's arrow starts at the side where the ripcord goes in and points the way to push. Teeth toward the grip, PULL text up, until the handle stops.",
    ] });
    S.push({ section: "Launch", title: "Hook the top on", img: "p2_hook.png", text: [
      "From below, line the three prongs up with the three openings in the blade and push the top up to the plate (the prongs go about 6 mm in). Twist the top counter-clockwise seen from above, about 30°, until it stops.",
    ] });
    S.push({ section: "Launch", title: "Pull", img: "p3_launch.png", text: [
      "Hold the launcher level, 2–5 cm above the stadium floor, and pull the ripcord straight out in one fast, smooth stroke. A 3–5 m/s pull gives about 4,800–8,000 rpm.",
    ], note: "Wear safety glasses and launch only into a stadium with walls." });
  }
  S.push({ section: "Swap", title: "Take the tip off", img: "s1_remove.png", text: [
    "Turn the top over. Looking at the tip, turn it clockwise firmly past the click and pull it out. The ring then lifts off the blade's hub.",
  ] });
  return S;
}
