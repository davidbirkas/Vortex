# VORTEX technical reference

The full design notes: parts, materials, print settings, the interface standard for designing your own parts, tuning values and the checks. For building a kit, use the website: https://davidbirkas.github.io/Vortex/

This is a parametric, printable spinning-top system made for Formlabs SLA printers (and optionally SLS). It is designed from scratch. It works like the battle tops you know, but the parts are not compatible with any commercial system.

Every top is made of **3 interchangeable parts**. Any blade, ring and driver go together. One launcher spins any top.

> **v2.1 (blade on top, Beyblade X style).** The blade is the top of the top. From above you see only the blade's own art, centre included. The launcher's three prongs reach about 6 mm down through three openings in the art and hook under a lip inside the blade. Underneath, the blade has a keyed hub for the ring and the driver's twist-lock socket. v1 had a separate core with the launcher cap above the blade; it is kept in `archive/v1-core-cap/` (the first test print), together with its STLs and guide. v2 was printed and launched next; its feedback (tight prong fit, ripcord feel, lid arrow, gear tips) became v2.1.

![exploded](../renders/exploded.png)

```
        ┌──────── BLADE (sculpted top with 3 launcher openings, keyed hub + bayonet socket underneath;
        │                attack / defence / stamina / balance / sculpted)
        │  ┌───── MASS RING (printed carrier + M20 steel washer, ~17 g)
        │  │  ┌── DRIVER (tip: flat, rubber, needle, steel-ball, dome, semi-flat)
        ▼  ▼  ▼
  The ring slides onto the blade's hub. The driver twists into the bottom of the hub
  (bayonet with a click detent) and clamps the ring against the blade.
```

| | |
|---|---|
| ![lineup](../renders/lineup.png) | ![launch](../renders/launch_ready.png) |
| Blades: Striker, Bastion, Halo, Fang (top row) and the sculpted Dragon, Goldendoodle and Monster Truck (second row). Rings: Round, Wing. 6 drivers (plus Flat, Rubber and Dome with gear teeth up the side) | Launcher with the rack inserted and a top hooked on |

![drivers](../renders/drivers.png)

---

## 1. Files

```
scad/vortex_std.scad       interface standard: every shared dimension and fit lives here
scad/vortex_top.scad       blades (with the shared crown: hub, socket, launcher lip), rings, drivers, rubber tip
scad/vortex_launcher.scad  launcher body, lid, 2-piece rotor, ripcord rack
scad/vortex.scad           main entry: set `part = "..."` (F6 in OpenSCAD) or use the export script
scad/renders.scad          preview scenes (render them with ./render_previews.sh)
export.sh                  exports every part to stl/ (or: ./export.sh blade_halo rack)
checks/run_checks.sh       39 interference checks + 1 detent test (CASES="0 5" to run a subset)
checks/mesh_fitcheck.py    fit check for mesh blades (Blender)
tools/stl_stats.py         volume, mass, centre of mass, spin inertia, manifold check
tools/make_forms.py        builds the PreForm .form print files through the PreForm Local API (--job job.json for any kit)
tools/mesh_to_blade.sh     turns a sculpted / AI-generated mesh into a VORTEX blade (Blender)
meshes/                    source meshes for sculpted blades (not in the repository: 60-180 MB each)
forms/                     .form print files + screenshots (VORTEX_v2_* = current top kit)
archive/v1-core-cap/       the previous version with a separate core (as test-printed)
web/                       VORTEX Studio web app (section 8b)
docs/assembly-guide/       illustrated assembly guide (index.html, pictures, render.sh)
stl/                       ready-to-print STLs + mass_properties.txt
```

You need OpenSCAD 2021.01 or newer. If OpenSCAD is not at the default macOS path, set `OPENSCAD=/path/to/openscad ./export.sh`.

## 2. Parts and suggested Formlabs materials

Masses are estimated at 1.15 g/cm³ and are in `stl/mass_properties.txt`.

| Part | STL | Mass | Material (first choice / alternative) | Why |
|---|---|---|---|---|
| Blade, attack | `blade_striker` | 20.7 g | **Tough 2000** / Tough 1500 | 3 radial smash faces |
| Blade, defence | `blade_bastion` | 22.1 g | **Tough 1500** / Tough 2000 | Smooth 8-lobe wave deflects hits; 1500 absorbs impacts |
| Blade, stamina | `blade_halo` | 20.6 g | **Tough 2000** | Round, mass pushed to the rim (highest inertia) |
| Blade, balance | `blade_fang` | 21.0 g | **Tough 2000** | 4 ramped teeth for upper attack |
| Blade, sculpted | `blade_dragon` | 11.7 g | **Tough 1500** / Tough 2000 | Dragon heads (AI-generated, converted with `tools/mesh_to_blade.sh`); attack teeth. Print at 50 µm for the detail. |
| Blade, sculpted | `blade_goldendoodle` | 14.3 g | **Tough 1500** / Tough 2000 | Goldendoodle face, paws and swirls (AI-generated, `meshes/goldendoodle_meshy.stl`). Print at 50 µm. |
| Blade, sculpted | `blade_monstertruck` | 14.3 g | **Tough 1500** / Tough 2000 | Skull-and-grille emblem, tyre treads and four exhaust stacks (AI-generated, `meshes/monstertruck_meshy.stl`, `--up=-y`). Round outline: a stamina/defence blade. Print at 50 µm. |
| Blade, sculpted | `blade_triceratops` | 13.0 g | **Tough 1500** / Tough 2000 | Triceratops head with its horns as the centre emblem and swept attack wings around the rim (AI-generated with the website's blade prompt, `meshes/triceratops_meshy.stl`, `--up=-y`). Made with the website's converter (`web/tools/make_preset.mjs`), so no name is engraved underneath. Print at 50 µm. |

Every blade now includes the hook lips and the bayonet socket, so print blades in a **tough** resin (Tough 2000 or Tough 1500). Rigid 10K is too brittle for the hook lips.
| Mass ring | `ring_round`, `ring_wing` | 6.2 g + 17 g washer | **Rigid 10K** / Tough 2000 | Carrier for an M20 steel washer |
| Mass ring, light | `ring_*_solid` | 8.8 g | any | No washer, for a light, agile top |
| Driver bodies | `driver_*` | 3–4 g | **Tough 1500** / Durable / Tough 2000 | The plug fingers flex to make the click detent |
| Gear drivers | `driver_flat_gear`, `driver_rubber_gear`, `driver_dome_gear` | 4.1–4.5 g | **Tough 1500** | Same drivers with 12 gear teeth running the full height of the side, from 2.5 mm above the floor up to the flange. The teeth widen with the cone, from 17 mm across at the bottom to 21.6 mm under the flange. In an arena with a toothed wall (like the Beyblade X Xtreme Line) the teeth catch the rail and fling the top forward. Not an official spec: change `XGEAR_*` in `vortex_top.scad` after measuring a real rail. Needle, ballpoint and orbit are too thin near the floor to carry teeth. |
| Rubber tip | `rubber_tip` | 0.2 g | **Flexible 80A** | Grippy flat tip for aggressive movement |
| Launcher body | `launcher_body` | 84 g | **Tough 2000** / Grey Pro | |
| Launcher lid | `launcher_lid` | 7.8 g | Tough 2000 / Clear (lets you see the gear) | |
| Rotor: pinion | `rotor_pinion` | 1.5 g | **Rigid 4000** / Tough 2000 | Module 1 teeth take the pull load |
| Rotor: prongs | `rotor_prongs` | 3.8 g | **Tough 2000** | The prongs are 8.3 mm long so they reach the lip inside the blade; Tough 1500 prongs would flex. |
| Ripcord | `rack` | 17 g | **Tough 1500** / SLS Nylon 12 | Flexes instead of snapping. Rounded back edges and handle, chamfered tooth ends and a bevelled nose, so it holds comfortably and slides in easily. |

**Typical top:** Striker + Round ring with washer + Flat driver weighs about **48 g**. Its spin inertia is about 125 g·cm², about 30% of which comes from the steel washer. The top is 5 mm lower than v1, which lowers its centre of gravity.

**Blades are 56 mm across** (r ≤ 28) and every blade reaches at least r = 24.5 all the way round (`COVER_R`), so neither ring shows past the blade when you look from above. The rings are unchanged from v1.

**SLS (Fuse 1+ Nylon 12)** is a good choice for the launcher body, the rack and the blades. They need no supports and are very tough. Nylon parts come out about 0.1 mm rougher, so for SLS blades and drivers, raise `FIT_SLIDE` to about 0.25 and `FIT_ROT` to about 0.3 in `vortex_std.scad` and re-export.

## 3. Hardware (bill of materials)

| Qty | Item | Use |
|---|---|---|
| 1 per ring | **M20 flat washer, DIN 125-A / ISO 7089**, steel, 21 × 37 × 3 mm (about 17 g). The hole must be 21 mm: the ring's centre post is 20.7 mm. | Mass ring weight. It drops into the pocket and the blade holds it in. |
| 4 | M3 × 12 countersunk screw, ISO 10642 | Launcher lid |
| 1 | M3 × 10 countersunk screw, ISO 10642 | Joins the two rotor halves |
| 1 | 4 mm steel ball (chrome steel bearing ball) | `driver_ballpoint` tip, press fit |
| — | M3 tap (recommended) | The screw holes are 2.5 mm pilots. You can tap them or let the screws cut their own thread in Tough 2000. |

## 4. Printing (Form 4 / Form 4L, 50 µm for top parts, 100 µm for the launcher)

Auto-orient in PreForm. Then make sure **no supports touch these functional surfaces**:

| Part | Keep support-free | Notes |
|---|---|---|
| Blades (parametric) | Hub key faces, the inside of the bore, the lip undersides in the launcher windows | Put the **top face toward the supports** (as the v1 core was printed). The bore, the bayonet channels and the hook cavities then all open away from the supports. Sand the nubs on the top face. |
| Blades (sculpted) | The same, plus the sculpted face | Underside toward the supports keeps the art clean. The bore has a 45° roof so it needs no internal supports, but check in PreForm that no supports land inside the three launcher openings or the hook pockets under the lip. |
| Rings | The keyed bore | Supports on the underside are fine; it's hidden by the driver flange |
| Driver | Plug, fingers and tabs | Put supports on the tip, then sand the tip smooth. Stamina tips benefit most. |
| Launcher body | Floor journal hole, rack channel | Tilt the handle up. PreForm hollowing of the handle is OK; add a drain hole. |
| Rotor pinion | Gear teeth, Ø8 journal, Ø6 stub | Stand it upright with supports on the hex end |
| Rack | Teeth | It is 206 mm long. It fits diagonally on a Form 4, vertically (206 of 210 mm), or flat on a Form 4L. |

Wash and post-cure with each material's defaults before you test the fits. The clearances assume fully cured parts.

### Ready-to-print PreForm files (`forms/`), Form 4 / Form 4B

> **v2.1 update kit** (`python3 tools/make_forms.py --v21 --open`, not built yet): only the parts that changed after the first v2 print, Form 4, Tough 1500 V2:
>
> | Plate | Layer | Parts |
> |---|---|---|
> | `VORTEX_v21_1_SculptedBlades_Tough1500V2_50um` | 50 µm | Dragon, Goldendoodle (new launcher openings) |
> | `VORTEX_v21_2_SculptedBlades2_Tough1500V2_50um` | 50 µm | Monster Truck |
> | `VORTEX_v21_3_ProngsLid_Tough1500V2_50um` | 50 µm | 2 prong plates (thinner prongs), PUSH IN lid |
> | `VORTEX_v21_4_Ripcord_GearDrivers_Tough1500V2_100um` | 100 µm | rounded ripcord, Flat / Rubber / Dome gear drivers |
>
> Rings, launcher body, gears, plain drivers and rubber tips are unchanged: keep the printed ones.
>
> **Form 4L / 4BL:** `python3 tools/make_forms.py --v21-4l` puts all 10 of these parts in one job: Tough 1500 V2, 50 µm. The blades have internal supports off; on the 4L the ripcord lies along the platform, tilted 30° about its long axis with the teeth up.
>
> **v2 print files** (`python3 tools/make_forms.py --v2 --open` builds all five), Form 4, Tough 1500 V2 unless noted. Of the sculpted blades, only Dragon and Goldendoodle are included:
>
> | File | Layer | Parts | Height | Resin use |
> |---|---|---|---|---|
> | `VORTEX_v2_1_SculptedBlades_Tough1500V2_50um` (not in the repository; build it with `--v2 1`) | 50 µm | Dragon, Goldendoodle blades (underside to the supports, internal supports off so none land in the launcher openings) | – | – |
> | `VORTEX_v2_2_ProngsRingsGears_Tough1500V2_50um.form` | 50 µm | **new prong plate** (longer prongs) + 1 spare, round + wing ring, 3 gears | 34.0 mm (680 layers) | 41 ml |
> | `VORTEX_T1500_2_LauncherBody_Tough1500V2_100um.form` | 100 µm | launcher body + lid (unchanged since v1) | 46.4 mm (464 layers) | 102 ml |
> | `VORTEX_T1500_3_Drivers_Ripcord_Tough1500V2_100um.form` | 100 µm | ripcord + all 6 drivers (unchanged) | 111 mm (1112 layers) | 62 ml |
> | `VORTEX_T1500_4_RubberTips_Flexible80AV2_100um_OPTIONAL.form` | 100 µm, **Flexible 80A V2** | 4 rubber tips (unchanged, optional) | 10.4 mm | 5 ml |
>
> The last three are the same files as in the v1 T1500 set; their parts are identical in v2 (checked against the CAD), so if you already printed them you don't need to again. The `VORTEX_1_*` and `VORTEX_T1500_1_*` top-kit files are v1 (with the core) and are outdated.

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
* To rebuild after changing a part: run `./export.sh`, then `python3 tools/make_forms.py` (or `... 1 3` for some plates). PreForm must be open with its API server running (default `PREFORM_URL=http://127.0.0.1:1024`; PreForm sometimes picks 1025, so set `PREFORM_URL` if the script can't connect). This replaces PreForm's open scene.
* Orientations are in `ORIENT` in `tools/make_forms.py`:
  * Blades: top face down, tilted 20° (sculpted blades: underside down).
  * Rings: underside down.
  * Pinion: stub down.
  * Prong plate: prongs up, tilted 45°.
  * Drivers: tip down.
  * Launcher body: bottom down.

  These choices keep supports off the fit surfaces. Before printing, look over each part in PreForm for stray touchpoints on the hub keys, the bores and the bayonet tabs.

**All-Tough-1500 version** (`forms/VORTEX_T1500_*`, built with `python3 tools/make_forms.py --t1500 --open`): the same plates, but everything except the rubber tips is in Tough 1500 V2. Plate 1 includes **two spare pinions** (3 in total). The gear's small teeth are the weak spot in Tough 1500: on a hard yank they can skip or wear, so pull fast but smoothly. Plate 1 is 33.6 mm tall (672 layers, 118 ml); plates 2–4 are the same as above. If tips loosen in battle, raise `DETENT_INTERF` to 0.30–0.35 and reprint the blades.

**After printing:**
* Sand flat the support nubs on the blade faces that touched the supports (the underside of sculpted blades, the top face of Striker/Bastion/Halo/Fang), the ring undersides, and the launcher body's bottom. The prong plate spins 0.3 mm below that body face.
* Have ready: M20 washers (DIN 125-A), 4 × M3 × 12 and 1 × M3 × 10 countersunk screws, a 4 mm steel ball, and an M3 tap.

## 5. Assembly

**Illustrated step-by-step guide:** [`docs/assembly-guide/index.html`](assembly-guide/index.html), up to date for v2.1. Its pictures are rendered from `scad/guide_scenes.scad` with `docs/assembly-guide/render.sh`. Short version:

### Top
1. **Optional washer:** lay the ring on the table, pocket side up, and drop the M20 washer in. The notch helps you lift it out again.
2. Lower the **blade** onto it so its hub goes down through the ring. The three keys only fit one way per 120°.
3. Hold the two together and turn them over. Press the **driver** plug into the hub with its tabs lined up with the three entry slots. **Twist the driver clockwise as seen from above** (counter-clockwise if you look at the tip, the same way as the arrow on the blade's top) about 40° until it **clicks** past the detent.
   - Collisions slow the blade while the driver keeps moving forward, which pushes the bayonet further into the lock. Floor friction pulls the other way, and the detent holds against it.
4. **Rubber driver:** push the Flexible 80A tip into the pocket until the mushroom head snaps into its groove.
   **Ball-point driver:** press the 4 mm ball in, using a vise with soft jaws. To push it out again, poke a 1.2 mm pin down through the vent from inside the plug.

### Launcher
1. Drop `rotor_pinion` into the body pocket so the hex end comes out of the bottom.
2. From below, put `rotor_prongs` onto the hex and fasten it with the M3 × 10 countersunk screw (head flush on the prong face).
3. Put the lid on and fasten it with 4 × M3 × 12. The rotor should spin freely with about 0.4 mm of end-play. A drop of dry PTFE lube on the journals helps.

## 6. Launching

1. **Insert the ripcord first.** Push it in, teeth toward the gear, the way the lid's **PUSH IN ←** arrow points (from the side the arrow starts on), until the handle stops against the body.
2. **Hook the top on.** Line up the three prongs with the three openings in the blade's top, push the top up until it touches the prong plate (the prongs go about 6 mm into the blade), and **twist the top counter-clockwise** (seen from above) about 30° until it stops. The prong feet are now under the lip inside the blade.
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
| `AX_PLAY` | 0.10 mm | Axial play of the ring between the blade and the driver flange |
| `DETENT_INTERF` | 0.25 mm | Strength of the driver click. Raise to 0.35 if drivers loosen; lower to 0.15 if they are hard to twist. |
| `DETENT_ANG` | 39.5° | Detent bump position (0.12 mm behind the locked tab) |
| `PRONG_GAP`, `LIP_DEPTH` | 0.2, 6.1 mm | Launcher hook engagement: axial play, and how far below the blade's top the lip sits |
| `WIN_R0`/`WIN_R1`, `PRONG_R0`/`PRONG_R1` | 8.0/12.7, 8.45/12.25 mm | Launcher fit: 0.45 mm radial clearance per side. Change in 0.1 mm steps; a blade change needs the sculpted blades reconverted. |
| `XGEAR_N`, `XGEAR_M`, `XGEAR_Z0`, `XGEAR_RA_TOP` (`vortex_top.scad`) | 12, 1.2, 2.5 mm above the floor, r 10.8 | Teeth on the gear drivers: count, size at the bottom, where they start, and how wide they are under the flange. Tune to match an arena's toothed wall. |
| `SPIN` | 1 | Set to −1 to get a fully mirrored **left-spin** set (blades, rings, drivers and launcher). Don't mix it with right-spin parts. |
| `H_DRIVER` | 16 mm | Driver height (affects ground clearance and attack height) |

**Recommended first print:** one blade, one ring and one driver. Check the slide fit and the click before you print the rest.

## 8. Designing your own parts (the interface standard)

To stay compatible, a new part only has to keep its **hub zone** and **envelope**:

* **Blade:** union your shape with `crown_solid()`, subtract `crown_cuts()`, then add `crown_detents()` (see `blade_geom()`). That gives the hub, the bayonet socket, the three launcher openings and the lip the prongs hook under. Underside at `BLADE_Z0` (6.1); lip underside at `LIP_Z` (10.0). The top surface can be any shape: within r = 15 it must stay at or below `TOP_Z` (16.1), where the prong plate sits; outside r = 15 it may rise to `TOP_Z + DECOR_H` (20.1). Keep it within r ≤ 28 mm (`BLADE_R_MAX`), and at least r = 24.5 (`COVER_R`) all the way round so the ring stays hidden. Smash faces should lead in a clockwise spin seen from above.
* **Ring:** the same keyed bore and exactly `H_RING` (6 mm) at the hub, r ≤ 24 mm.
* **Driver:** use the `plug()` module, a flange of r = 12 at z = 0, and any shape below.
* Easiest workflow: write a new radius function like `striker_r(a)` in `vortex_top.scad`, add it to `blade_pts()`, then run `checks/run_checks.sh`.

Global Z for the assembled top is 0 at the driver flange top (= ring bottom = bottom of the blade's hub). The ring runs 0–6, the blade 6.1–16.1, and the driver tip sits at −16.

### Sculpted or AI-generated blades (Meshy etc.)

`tools/mesh_to_blade.sh` turns a sculpted model of a blade into a VORTEX blade and **keeps all of its art, centre included**. It cuts the three launcher openings into the art and adds the hub, lip and driver socket hidden underneath:

```bash
tools/mesh_to_blade.sh meshes/dragon_meshy.stl dragon          # -> stl/blade_dragon.stl
tools/mesh_to_blade.sh my_model.stl phoenix --mirror            # flip the swirl direction
tools/mesh_to_blade.sh meshes/monstertruck_meshy.stl monstertruck --up=-y   # model stands on its edge, art facing -Y
tools/mesh_to_blade.sh my_model.stl phoenix --ztop 18.1         # taller: the rim rises 2 mm higher (the centre is clipped at 16.1)
```

It needs Blender (headless) and OpenSCAD. The script expects the art facing +Z (as Meshy usually exports it). If the model stands on its edge, it stops and tells you; re-run with `--up=±x` or `--up=±y`, the side the art faces (write it with `=`). The script:

1. Scales the mesh to r ≤ 28 mm and z 6.1–16.1, or up to `--ztop` (max 20.1). It's non-uniform if the model isn't about 5.6 : 1 flat; the report says how much. A very thin model is stretched at most 1.2× by default, so it ends up lower than 16.1 rather than distorted, unless its centre art would end up under the hidden hub (z 12.5, r < 7.65) that surrounds the driver socket. Then it is stretched further, up to 16.1, until the centre art stands 0.8 mm above the hub, and the report says so.
2. Clips the art to the space under the launcher (`mesh_blade_envelope()`), adds the hidden material (`mesh_blade_fill()`: hub, a solid core around the driver socket, the lip only over the three hook pockets, and a 1.5 mm base disc of r = 24.5 that hides the ring wherever the art's outline dips inward), cuts the openings, pockets, socket and the name underneath (`mesh_blade_cuts()`), and adds the click bumps (`mesh_blade_detents()`). Where the art is lower than the lip top (z 11.2) next to an opening, you'll see a small flat patch.
3. Moves the mesh until the finished blade's centre of mass is on the spin axis. AI models are never symmetric, and 0.8 mm off-centre is a visible wobble.
4. Fills sealed voids (they would trap liquid resin in SLA), removes slivers, and reports mass, balance, and whether the steep tooth faces lead in a right spin (attack) or trail (use `--mirror` to flip).

Check the result with `Blender -b --python checks/mesh_fitcheck.py -- dragon`: zero overlap with every ring and driver, and zero volume outside the allowed space (which clears the launcher). The original dragon mesh is kept in `meshes/`.

## 8b. VORTEX Studio (web app)

A browser app, live at **https://davidbirkas.github.io/Vortex/** (deployed from `web/studio` by `.github/workflows/pages.yml` on every push to main). To run it locally: `python3 web/tools/dev_server.py` (a plain local server that turns off browser caching, so a reload always shows the latest files), then open **http://localhost:8765** in **Chrome or Edge**. Nothing to install. Meshy's file server sends no CORS headers, so the page downloads finished Meshy models through `relay/meshy-relay.js`, a Cloudflare Worker at https://vortex-meshy-relay.davidbirkas.workers.dev (publish changes with `cd relay && npx wrangler deploy`); it only relays `assets.meshy.ai` links and only answers this site and localhost:8765. One page does the whole workflow:

1. **Blade:** start from an uploaded Meshy STL/OBJ/GLB, one of the 8 ready-made blades (with pictures), or a Meshy API generation (`js/meshy.js`; the key is kept in the browser's localStorage and sent only to Meshy; each generation uses Meshy credits). Then the same conversion as `tools/mesh_to_blade.sh`, in the browser: orientation (with an automatic guess of the art side), rotate, mirror, a 3D preview and the fit checks. Unlike the command-line tool, the web app engraves no name under the blade.
2. **Kit:** the weight ring, how many of each tip, and the launcher with spare gears, each with a picture. For rings with a pocket, the M20 washer is listed as optional on the buy list and in the guide.
3. **Print:** the printer (Form Studio 1, the default, then Form 4, Form 4L, Fuse 1+ 30W, Fuse X1), then a material and layer height for each group of parts whose recommended material differs (§2). On a Form 4 / 4L: Tough 2000 V2 for the Striker, Halo and Fang blades, launcher body, lid and prong plate; Rigid 10K V1.1 for the rings; Rigid 4000 V1 for the gear; Tough 1500 V2 for sculpted and converted blades, Bastion, the tips and the ripcord (all at 50 µm); Flexible 80A V2 at 100 µm for the rubber pads. A Form Studio 1 has only Tough 1500 V2 (100 µm) and Flexible 80A, and Fuse printers Nylon 12 (pads in TPU 90A on the Fuse 1+), so there the groups share one row. The recommended ones are preselected and marked, any other material PreForm offers can be picked per row, and each material becomes its own PreForm build (rows set to the same material and layer print together). Only each material's newest version is listed, and PreForm's default print setting is always used (`assets/materials.json`, made from PreForm's material list by `web/tools/materials_catalog.py`). Then the parts list, a ZIP of every STL plus a print-and-buy list, and **Set up in PreForm** (`js/preform.js`, PreForm 3.67 or later), which needs no files on disk: the page packs every part of the kit into a single-object 3MF on this computer whenever the Print step changes (`js/threemf.js`: one mesh, each part its own body, 6 mm apart, so PreForm imports it as one model without asking whether to keep parts separate; a full kit is about 2–5 MB). The kit is packed to fit, centred, inside the smallest build open in PreForm (rows on the plate, then stacked; the launcher body is turned 90° and the ripcord stood on end on a 200 × 125 mm plate), otherwise PreForm asks what to do with a model too big for its build; the turns are undone when the parts are oriented (`/v1/scene/model/orient` with a 3 × 3 matrix). A kit too big for any one build (dozens of rings and tips) still gets that question: Ignore is the right answer. The click only uploads it to the relay and opens a `preform://open?file=<encoded HTTPS link>` link straight away (browsers only open apps within about 5 s of a click; if that has passed, an **Open in PreForm** button appears instead) (see Formlabs' [Open in PreForm links](https://developer.formlabs.com/guides/open-in-preform-links/)). PreForm asks "Download File?" and imports the kit into its open build. The page then finds the new models through PreForm's local API (**`/v1/` endpoints only**, port 1024 or 1025, every running PreForm checked) and moves them into one new build per material (`scene/create`, `model/send-to-scene`), orients, supports (or packs on Fuse) and lays them out; a kit that doesn't fit one plate (a full kit on a Form 4 or Form Studio 1) moves parts, the ripcord first, into a second build. The kit model is split into its bodies (`model/split-bodies`); each body is matched to the part placed nearest to it in the file (splitting keeps X/Y) and renamed after it (`model/update`). PreForm's own **Download File?** dialog always appears: it's PreForm's check for files from the web.
4. **Build:** the buy list and the assembly guide, filtered to the kit.

**The relay** (`relay/meshy-relay.js`, Cloudflare Worker on the free plan) also keeps these kit files: `POST /files` from this site stores one (≤ 25 MB, the Workers KV limit) for an hour under a random address, and `GET /files/<id>/<name>` serves it to PreForm. **Several PreForms installed?** macOS sends `preform://` links to one of them (all share the bundle id `com.formlabs.preform`); PreForm 3.66 builds ignore the links, so that one needs to be 3.67 or later.

**How it works.** Sculta was tried first, but its 200k-triangle import limit and coarse remesh lose the AI art's detail. Studio uses **meshoptimizer** (decimation, MIT) and **manifold-3d** (the boolean library Blender's Manifold solver uses, Apache-2.0), loaded from jsDelivr; only `manifold.wasm` ships with the page. The converter is a line-by-line port of `mesh_to_blade.py` (`web/studio/js/convert.js`).

```
web/studio/              the app (index.html, js/, assets/, vendor/manifold.wasm)
web/tools/parity_check.mjs   runs the web converter on meshes/*_meshy.stl and compares with stl/
web/tools/make_preset.mjs    turns a model into a picker preset with the web converter: node web/tools/make_preset.mjs <model> <id> [--up=±axis] [--rotate=DEG] [--mirror]
web/tools/build_assets.mjs   builds web/studio/assets (via tools/export_web_assets.sh)
web/tools/render_tips.sh     renders the tip pictures (web/studio/assets/tips/) from stl/driver_*.stl
web/tools/render_rings.sh    renders the weight ring pictures (web/studio/assets/rings/)
web/tools/render_presets.sh  renders the preset blade pictures (web/studio/assets/presets/*.png) from stl/blade_*.stl
web/tools/materials_catalog.py  writes web/studio/assets/materials.json from the running PreForm's material list
```

* After changing a part or the interface: `./export.sh`, then `tools/export_web_assets.sh`. Meshes are shipped as `*.stl.txt` (base64 of the deflated STL), from when the page was hosted on claude.ai, which serves no `.stl`.
* `tools/make_forms.py --job job.json` still builds the same PreForm jobs from the command line.
* `node web/tools/parity_check.mjs`: the sculpted blades match the Blender ones (mass within 0.5%, same height, zero overlap with rings and tips, nothing outside the allowed space, one shell, centre of mass under 0.003 mm), each in 5–15 s.

## 9. Verification done

* All STLs in `stl/` are closed 2-manifold solids (0 non-manifold edges).
* 39 OpenSCAD interference cases (`checks/run_checks.sh`, overlap threshold 0.001 mm³) check every blade against both rings and against a locked driver; rings against drivers; the washer against the blade; the rotor against the body and lid; the rack against the body, lid and pinion; the prongs against every blade while hanging; the launcher body against a hanging top; and the space a sculpted blade may fill against the prongs and the launcher body. All of them come back with **zero overlap volume**; only intended face contacts are reported.
* Case 39 is a **negative test** and is *supposed* to report INTERFERENCE: turning a locked driver back 6° makes the tab run into the detent bump (about 0.57 mm³ of overlap), which shows the click is really there.
* `blade_dragon`, `blade_goldendoodle` and `blade_monstertruck` pass `checks/mesh_fitcheck.py`: zero overlap with all four rings and three drivers, zero volume outside the allowed space, centre of mass under 0.003 mm off the spin axis.
* The pinion is generated by rolling a rack cutter, so the involute flanks are exact. It uses a 25° pressure angle with a short addendum, so there is no undercut, the tip land is about 0.4 mm and the contact ratio is about 1.4.

**v2.1 (after the first v2 print):** looser launcher fit (prongs 3.8 mm thick instead of 4.0, windows 4.7 mm instead of 4.4 and 48° instead of 44°, so 0.45 mm clearance per side instead of 0.2 and 12° of entry play instead of 6°), a **PUSH IN** arrow on the lid, a rounded ripcord, and gear drivers. Every blade got the new windows. Old and new parts still fit each other both ways (new prongs in old blades, old prongs in new blades), but only new prongs in new blades give the full looser fit. `python3 tools/make_forms.py --v21` builds just the changed parts.

**Official launchers:** VORTEX blades do **not** fit official Beyblade launchers, and VORTEX launchers don't fit official tops. Takara Tomy / Hasbro publish no dimensions for the launcher claws or the blade slots, so a compatible interface needs measurements of a real launcher and a real blade.

Printed and tested: v1, then v2 (it assembled and launched; the prongs were too tight in the blade, which v2.1 fixes). v2.1 sculpted blades have been printed and came out clean; there is a photo of the Dragon in `docs/history/img/print_dragon.jpg`. Not verified yet: the looser prong fit in a launch, the rounded ripcord in the channel, and the gear drivers in a toothed arena. Launch rpm and release reliability haven't been measured.

## 10. Licence

* **Code** (the web app in `web/`, `tools/`, `checks/`, `build/` and the shell scripts): MIT, see `LICENSE`.
* **Designs** (`scad/`, `stl/`, `forms/`, the assembly guide, renders and preset pictures): CC BY 4.0, see `LICENSE-DESIGNS.md`. Print, remix and sell them; just credit VORTEX.
* **Not covered:** the Meshy-generated models (covered by Meshy's terms) and other companies' trademarks and logos. `LICENSE-DESIGNS.md` lists them.
* **Third-party parts** keep their own licences:

| Part | Licence | Where |
|---|---|---|
| three.js r128 (+ OrbitControls) | MIT | loaded from cdnjs / jsDelivr |
| manifold-3d 3.5.5 | Apache-2.0 | `web/studio/vendor/manifold.wasm`, licence in `web/studio/vendor/LICENSE-manifold-3d.txt` |
| meshoptimizer 1.3.0 | MIT | loaded from jsDelivr |
| opentype.js 1.3.4 | MIT | loaded from jsDelivr |
| Liberation Sans Bold | SIL Open Font License 1.1 | `web/studio/assets/font/`, licence alongside |
| Alfa Slab One, Work Sans, IBM Plex Mono, Inter, JetBrains Mono | SIL Open Font License 1.1 | loaded from Google Fonts |
