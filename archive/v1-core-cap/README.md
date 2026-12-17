# VORTEX: a modular battle-top system and ripcord launcher

This is a parametric, printable spinning-top system made for Formlabs SLA printers (and optionally SLS). It is designed from scratch. It works like the battle tops you know, but the parts are not compatible with any commercial system.

Every top is made of **4 interchangeable parts**. Any core, blade, ring and driver go together. One launcher spins any top.

![exploded](renders/exploded.png)

```
        ┌──────────── CORE  (launcher interface on top, keyed hub, bayonet socket)
        │  ┌───────── BLADE (contact ring: attack / defence / stamina / balance)
        │  │  ┌────── MASS RING (printed carrier + M20 steel washer, ~17 g)
        │  │  │  ┌─── DRIVER (tip: flat, rubber, needle, steel-ball, dome, semi-flat)
        ▼  ▼  ▼  ▼
  The core's hub slides down through the blade and ring. The driver twists onto the bottom
  of the hub (bayonet with a click detent) and clamps the stack together.
```

| | |
|---|---|
| ![lineup](renders/lineup.png) | ![launch](renders/launch_ready.png) |
| Blades: Striker, Bastion, Halo, Fang. Rings: Round, Wing. Core. 6 drivers | Launcher with the rack inserted and a top hooked on |

![drivers](renders/drivers.png)

---

## 1. Files

```
scad/vortex_std.scad       interface standard: every shared dimension and fit lives here
scad/vortex_top.scad       core, blades, rings, drivers, rubber tip
scad/vortex_launcher.scad  launcher body, lid, 2-piece rotor, ripcord rack
scad/vortex.scad           main entry: set `part = "..."` (F6 in OpenSCAD) or use the export script
scad/renders.scad          preview scenes
export.sh                  exports every part to stl/ (or: ./export.sh core rack)
checks/run_checks.sh       36 interference checks + 1 detent test (CASES="0 5" to run a subset)
tools/stl_stats.py         volume, mass, centre of mass, spin inertia, manifold check
tools/make_forms.py        builds the PreForm .form print files through the PreForm Local API
tools/mesh_to_blade.sh     turns a sculpted / AI-generated mesh into a VORTEX blade (Blender)
meshes/                    source meshes for sculpted blades
forms/                     ready-to-print .form files + screenshots
docs/assembly-guide/       illustrated assembly guide (index.html, pictures, render.sh)
stl/                       ready-to-print STLs + mass_properties.txt
```

You need OpenSCAD 2021.01 or newer. If OpenSCAD is not at the default macOS path, set `OPENSCAD=/path/to/openscad ./export.sh`.

## 2. Parts and suggested Formlabs materials

Masses are estimated at 1.15 g/cm³ and are in `stl/mass_properties.txt`.

| Part | STL | Mass | Material (first choice / alternative) | Why |
|---|---|---|---|---|
| Core | `core` | 5.8 g | **Tough 2000** / Rigid 4000 | Hook lips and bayonet need toughness and stiffness |
| Blade, attack | `blade_striker` | 12.8 g | **Tough 2000** / Rigid 10K | 3 radial smash faces |
| Blade, defence | `blade_bastion` | 15.5 g | **Tough 1500** / Tough 2000 | Smooth 8-lobe wave deflects hits; 1500 absorbs impacts |
| Blade, stamina | `blade_halo` | 14.3 g | **Rigid 10K** / Tough 2000 | Round, mass pushed to the rim (highest inertia) |
| Blade, balance | `blade_fang` | 13.9 g | **Tough 2000** | 4 ramped teeth for upper attack |
| Blade, sculpted | `blade_dragon` | 10.3 g | **Tough 1500** / Tough 2000 | Dragon heads (AI-generated, converted with `tools/mesh_to_blade.sh`); attack teeth. Print at 50 µm for the detail. |
| Mass ring | `ring_round`, `ring_wing` | 6.2 g + 17 g washer | **Rigid 10K** / Tough 2000 | Carrier for an M20 steel washer |
| Mass ring, light | `ring_*_solid` | 8.8 g | any | No washer, for a light, agile top |
| Driver bodies | `driver_*` | 3–4 g | **Tough 1500** / Durable / Tough 2000 | The plug fingers flex to make the click detent |
| Rubber tip | `rubber_tip` | 0.2 g | **Flexible 80A** | Grippy flat tip for aggressive movement |
| Launcher body | `launcher_body` | 84 g | **Tough 2000** / Grey Pro | |
| Launcher lid | `launcher_lid` | 7.8 g | Tough 2000 / Clear (lets you see the gear) | |
| Rotor: pinion | `rotor_pinion` | 1.5 g | **Rigid 4000** / Tough 2000 | Module 1 teeth take the pull load |
| Rotor: prongs | `rotor_prongs` | 3.6 g | **Tough 2000** | |
| Ripcord | `rack` | 17 g | **Tough 1500** / SLS Nylon 12 | Flexes instead of snapping |

**Typical top:** Core + Striker + Round ring with washer + Flat driver weighs about **46 g**. Its spin inertia is about 96 g·cm², about 40% of which comes from the steel washer.

**SLS (Fuse 1+ Nylon 12)** is a good choice for the launcher body, the rack and the blades. They need no supports and are very tough. Nylon parts come out about 0.1 mm rougher, so for SLS cores and drivers, raise `FIT_SLIDE` to about 0.25 and `FIT_ROT` to about 0.3 in `vortex_std.scad` and re-export.

## 3. Hardware (bill of materials)

| Qty | Item | Use |
|---|---|---|
| 1 per ring | **M20 flat washer, DIN 125-A / ISO 7089**, steel, 21 × 37 × 3 mm (about 17 g) | Mass ring weight. It drops into the pocket and the blade holds it in. |
| 4 | M3 × 12 countersunk screw, ISO 10642 | Launcher lid |
| 1 | M3 × 10 countersunk screw, ISO 10642 | Joins the two rotor halves |
| 1 | 4 mm steel ball (chrome steel bearing ball) | `driver_ballpoint` tip, press fit |
| — | M3 tap (recommended) | The screw holes are 2.5 mm pilots. You can tap them or let the screws cut their own thread in Tough 2000. |

## 4. Printing (Form 4 / Form 4L, 50 µm for top parts, 100 µm for the launcher)

Auto-orient in PreForm. Then make sure **no supports touch these functional surfaces**:

| Part | Keep support-free | Notes |
|---|---|---|
| Core | Hub key faces, the inside of the bore, the cap underside | Easiest option: put the cap top toward the supports. A few nubs on the launcher face don't matter. |
| Blades and rings | The keyed bore | Supports on the underside are fine; it's hidden by the next part |
| Driver | Plug, fingers and tabs | Put supports on the tip, then sand the tip smooth. Stamina tips benefit most. |
| Launcher body | Floor journal hole, rack channel | Tilt the handle up. PreForm hollowing of the handle is OK; add a drain hole. |
| Rotor pinion | Gear teeth, Ø8 journal, Ø6 stub | Stand it upright with supports on the hex end |
| Rack | Teeth | It is 206 mm long. It fits diagonally on a Form 4, vertically (206 of 210 mm), or flat on a Form 4L. |

Wash and post-cure with each material's defaults before you test the fits. The clearances assume fully cured parts.

### Ready-to-print PreForm files (`forms/`), Form 4 / Form 4B

These were made with `tools/make_forms.py`, which drives the PreForm Local API. They are oriented, supported and laid out. Each file was reopened in PreForm 3.66 to confirm its material, layer height and part list, and that every model is in bounds and supported.

| File | Resin | Layer | Parts | Height | Resin use* |
|---|---|---|---|---|---|
| `VORTEX_1_TopKit_Tough2000V2_50um.form` | Tough 2000 V2 | 50 µm | core, 4 blades, 2 rings, rotor pinion + prongs | 33.6 mm (649 layers) | 112 ml |
| `VORTEX_2_LauncherBody_Tough2000V2_100um.form` | Tough 2000 V2 | 100 µm | launcher body, lid | 46.4 mm (464 layers) | 101 ml |
| `VORTEX_3_Drivers_Ripcord_Tough1500V2_100um.form` | Tough 1500 V2 | 100 µm | ripcord, all 6 drivers | 111 mm (1112 layers) | 62 ml |
| `VORTEX_4_RubberTips_Flexible80AV2_100um_OPTIONAL.form` | Flexible 80A V2 | 100 µm | 4 rubber tips (only for `driver_rubber`) | 10.4 mm | 5 ml |

*Resin use includes supports. PreForm shows the print time when you open the file. The API's time and validation endpoints returned "No such scene" in 3.66, so those numbers aren't listed here.

* Plates 1 and 2 use the same resin. Plate 3 is the tallest, because the 206 mm ripcord has to be tilted 28° to fit a Form 4. On a Form 4L it could lie almost flat.
* Without Flexible 80A, skip plate 4 and use the hard flat driver instead.
* To rebuild after changing a part: run `./export.sh`, then `python3 tools/make_forms.py` (or `... 1 3` for some plates). PreForm must be open with its API server running (default `PREFORM_URL=http://127.0.0.1:1024`). This replaces PreForm's open scene.
* Orientations are in `ORIENT` in `tools/make_forms.py`:
  * Core: cap face down, tilted 20°.
  * Blades and rings: underside down.
  * Pinion: stub down.
  * Prong plate: prongs up, tilted 45°.
  * Drivers: tip down.
  * Launcher body: bottom down.

  These choices keep supports off the fit surfaces. Before printing, look over each part in PreForm for stray touchpoints on the hub keys, the bores and the bayonet tabs.

**All-Tough-1500 version** (`forms/VORTEX_T1500_*`, built with `python3 tools/make_forms.py --t1500 --open`): the same plates, but everything except the rubber tips is in Tough 1500 V2. Plate 1 includes **two spare pinions** (3 in total). The gear's small teeth are the weak spot in Tough 1500: on a hard yank they can skip or wear, so pull fast but smoothly. Plate 1 is 33.6 mm tall (672 layers, 118 ml); plates 2–4 are the same as above. If tips loosen in battle, raise `DETENT_INTERF` to 0.30–0.35 and reprint only the core.

**After printing:**
* Sand flat the support nubs on the core's cap face, on the blade and ring undersides, and on the launcher body's bottom. The prong plate spins 0.3 mm below that body face.
* Have ready: M20 washers (DIN 125-A), 4 × M3 × 12 and 1 × M3 × 10 countersunk screws, a 4 mm steel ball, and an M3 tap.

## 5. Assembly

**Illustrated step-by-step guide:** [`docs/assembly-guide/index.html`](docs/assembly-guide/index.html) (also published at https://claude.ai/artifact/2fBA5mnvWjsUAqVGZzEJBq). It covers prep, top, launcher, launching, swapping parts and troubleshooting. The pictures come from `scad/guide_scenes.scad`; re-render them with `docs/assembly-guide/render.sh`. The short version follows.

### Top
1. **Optional washer:** drop the M20 washer into the ring's pocket (top side). The notch helps you lift it out again.
2. Slide the **blade** up onto the core's hub, then the **ring** with its washer side up (toward the blade). The three keys only fit one way per 120°.
3. Press the **driver** plug into the hub with its tabs lined up with the three entry slots. **Twist the driver clockwise as seen from above** (counter-clockwise if you look at the tip) about 40° until it **clicks** past the detent.
   - Collisions slow the core while the driver keeps moving forward, which pushes the bayonet further into the lock. Floor friction pulls the other way, and the detent holds against it.
4. **Rubber driver:** push the Flexible 80A tip into the pocket until the mushroom head snaps into its groove.
   **Ball-point driver:** press the 4 mm ball in, using a vise with soft jaws. To push it out again, poke a 1.2 mm pin down through the vent from inside the plug.

### Launcher
1. Drop `rotor_pinion` into the body pocket so the hex end comes out of the bottom.
2. From below, put `rotor_prongs` onto the hex and fasten it with the M3 × 10 countersunk screw (head flush on the prong face).
3. Put the lid on and fasten it with 4 × M3 × 12. The rotor should spin freely with about 0.4 mm of end-play. A drop of dry PTFE lube on the journals helps.

## 6. Launching

1. **Insert the ripcord first.** Feed it, teeth toward the gear, into the opening the lid's **PULL →** arrow points at, until the handle stops against the body.
2. **Hook the top on.** Line up the three prongs with the three windows in the core, push up, and **twist the top counter-clockwise** (seen from above) about 20° until it stops. The prong feet are now under the lip.
   (The inserted rack blocks the rotor from turning back, which is why the rack goes in first.)
3. Hold the launcher level 2–5 cm above the stadium floor. **Pull the cord straight out in one fast, smooth motion.** Don't jerk it; a sharp yank can make a Tough 1500 gear skip a tooth.
4. At the end of the pull the rotor stops but the top keeps spinning. The top's windows slide back off the prong feet and it drops free.

With a 12-tooth module 1 pinion (Ø12 mm pitch), a 3 m/s pull gives about **4,800 rpm** and a 5 m/s pull about **8,000 rpm**. You get about 146 mm of pull stroke.

> **Safety:** wear safety glasses when you battle. Use a walled stadium; the blades are hard resin and tops can leave a flat surface at high speed.

## 7. Tuning knobs (`scad/vortex_std.scad`)

| Parameter | Default | Effect |
|---|---|---|
| `FIT_SLIDE` | 0.15 mm | Blade/ring on the hub, driver plug in the bore. Raise it if parts are tight. |
| `FIT_ROT` | 0.20 mm | Launcher journals |
| `AX_PLAY` | 0.10 mm | Axial play of the blade+ring stack |
| `DETENT_INTERF` | 0.25 mm | Strength of the driver click. Raise to 0.35 if drivers loosen; lower to 0.15 if they are hard to twist. |
| `DETENT_ANG` | 39.5° | Detent bump position (0.12 mm behind the locked tab) |
| `PRONG_GAP`, `LIP_T` | 0.2, 1.6 mm | Launcher hook engagement |
| `SPIN` | 1 | Set to −1 to get a fully mirrored **left-spin** set (core, blades, rings, drivers and launcher). Don't mix it with right-spin parts. |
| `H_DRIVER` | 16 mm | Driver height (affects ground clearance and attack height) |

**Recommended first print:** the core, one driver and one blade. Check the slide fit and the click before you print the rest.

## 8. Designing your own parts (the interface standard)

To stay compatible, a new part only has to keep its **hub zone** and **envelope**:

* **Blade:** a keyed bore of `hub_profile(FIT_SLIDE)` and a height of exactly `H_BLADE` (10 mm) at the hub. The flat top under the cap reaches at least r = 14. Keep it within r ≤ 25 mm (`BLADE_R_MAX`). Smash faces should face clockwise when seen from above.
* **Ring:** the same keyed bore and exactly `H_RING` (6 mm) at the hub, r ≤ 24 mm.
* **Driver:** use the `plug()` module, a flange of r = 12 at z = 0, and any shape below.
* Easiest workflow: write a new radius function like `striker_r(a)` in `vortex_top.scad`, add it to `blade_pts()`, then run `checks/run_checks.sh`.

Global Z for the assembled top is 0 at the driver flange top (= ring bottom). The ring runs 0–6, the blade 6–16, the cap 16.1–21.1, and the driver tip sits at −16.

### Sculpted or AI-generated blades (Meshy etc.)

A model of a whole Beyblade "layer" usually has its own centre, but in VORTEX the launcher grips the **core**. `tools/mesh_to_blade.sh` turns such a mesh into a normal blade:

```bash
tools/mesh_to_blade.sh meshes/dragon_meshy.stl dragon          # -> stl/blade_dragon.stl
tools/mesh_to_blade.sh my_model.stl phoenix --mirror            # flip the swirl direction
```

It needs Blender (headless) and OpenSCAD. Model the blade **flat side down, +Z up**, as Meshy exports it. The script:

1. Scales the mesh to r ≤ 25 mm and z 6–16 (non-uniform if the model isn't 1:5 flat; the report says how much).
2. Adds a solid hub collar as wide as the core cap (r = 14), cuts the standard keyed bore, and engraves the name underneath. The model's own centre ends up hidden under the core cap.
3. Moves the mesh until the finished blade's centre of mass is on the spin axis. AI models are never symmetric, and 0.8 mm off-centre is a visible wobble.
4. Fills sealed voids, removes slivers, and reports mass, balance, and whether the steep tooth faces lead in a right spin (attack) or trail (use `--mirror` to flip).

Check the result against the core and rings with `build/fitcheck.py` (Blender), then print it like the other blades. The original dragon mesh is kept in `meshes/`.

## 9. Verification done

* All 21 STLs are closed 2-manifold solids (0 non-manifold edges).
* 36 OpenSCAD interference cases (`checks/run_checks.sh`, overlap threshold 0.001 mm³) check the core against every blade, ring and driver (locked); blades against rings; rings against drivers; the rotor against the body and lid; the rack against the body, lid and pinion; and the prongs against the core while hanging. All of them come back with **zero overlap volume**; only intended face contacts are reported.
* Case 36 is a **negative test** and is *supposed* to report INTERFERENCE: turning a locked driver back 6° makes the tab run into the detent bump (about 0.57 mm³ of overlap), which shows the click is really there.
* The pinion is generated by rolling a rack cutter, so the involute flanks are exact. It uses a 25° pressure angle with a short addendum, so there is no undercut, the tip land is about 0.4 mm and the contact ratio is about 1.4.

Not verified yet, because these need physical prints: actual SLA tolerances, the detent feel, launch rpm and release reliability.
