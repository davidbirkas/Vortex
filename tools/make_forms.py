#!/usr/bin/env python3
"""Build ready-to-print PreForm .form files for the VORTEX parts through the
PreForm Local API (PreForm must be running with its API server enabled).

    python3 tools/make_forms.py                 # all plates
    python3 tools/make_forms.py 1 3             # only plates 1 and 3
    python3 tools/make_forms.py --t1500 --open  # all-Tough-1500 kit, then open in PreForm
    python3 tools/make_forms.py --v2 --open     # v2 kit: 4 sculpted blades, new prongs, launcher, drivers, tips
    python3 tools/make_forms.py --v21 --open    # v2.1 update kit: only the parts changed after the first v2 print
    python3 tools/make_forms.py --v21-4l --open # the same v2.1 parts as ONE Form 4L job
    python3 tools/make_forms.py --job job.json [--open]   # any kit, e.g. from VORTEX Studio
    PREFORM_URL=http://127.0.0.1:1024 python3 tools/make_forms.py

Each plate is built in PreForm's active scene, which is replaced while this
runs: models are removed, settings changed.  Output goes to forms/.
"""
import json, os, sys, urllib.request, urllib.error

BASE = os.environ.get("PREFORM_URL", "")   # empty: try ports 1024 and 1025 (PreForm sometimes moves)


def preform_base():
    global BASE
    if BASE:
        return BASE
    for port in (1024, 1025):
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/", timeout=3) as r:
                if b"version" in r.read():
                    BASE = f"http://127.0.0.1:{port}"
                    return BASE
        except Exception:
            pass
    raise RuntimeError("PreForm's API server isn't reachable on port 1024 or 1025: open PreForm "
                       "and turn on its API server (or set PREFORM_URL)")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STL = os.path.join(ROOT, "stl")
OUT = os.path.join(ROOT, "forms")

FORM4 = "FORM-4-0"
FORM4L = "FRML-4-0"   # Form 4L / 4BL (353 x 196 x 350 mm)
TOUGH2000_V2 = "FLTO2002"
TOUGH1500_V2 = "FLTO1502"
FLEX80A_V2 = "FLFL8002"

# Orientation = PreForm Euler angles (deg).  Chosen so that supports never
# touch fit surfaces (hub keys, bores, bayonet, gear teeth, prongs, rack teeth).
ORIENT = {
    # blades: launcher face toward the supports, 20 deg tilt, so the bore,
    # bayonet channels and hook cavities open away from the supports
    "blade_striker": {"x": 200, "y": 0, "z": 0},
    "blade_bastion": {"x": 200, "y": 0, "z": 0},
    "blade_halo":    {"x": 200, "y": 0, "z": 0},
    "blade_fang":    {"x": 200, "y": 0, "z": 0},
    "blade_dragon":  {"x": 20, "y": 0, "z": 0},    # underside to supports: keeps the sculpt clean
    "blade_goldendoodle": {"x": 20, "y": 0, "z": 0},
    "blade_monstertruck": {"x": 20, "y": 0, "z": 0},
    "ring_round":    {"x": 20, "y": 0, "z": 0},
    "ring_wing":     {"x": 20, "y": 0, "z": 0},
    "rotor_pinion":  {"x": 180, "y": 0, "z": 0},   # stub down, hex end up
    "rotor_prongs":  {"x": 135, "y": 0, "z": 0},   # prongs up, socket on a slope
    "launcher_lid":  {"x": 25, "y": 0, "z": 0},    # engraved face up
    "launcher_body": {"x": 20, "y": 0, "z": 90},   # bottom down, long axis on X
    "driver_flat":   {"x": 15, "y": 0, "z": 0},    # tip down, plug up
    "driver_rubber": {"x": 15, "y": 0, "z": 0},
    "driver_needle": {"x": 15, "y": 0, "z": 0},
    "driver_ballpoint": {"x": 15, "y": 0, "z": 0},
    "driver_dome":   {"x": 15, "y": 0, "z": 0},
    "driver_orbit":  {"x": 15, "y": 0, "z": 0},
    "driver_flat_gear":   {"x": 15, "y": 0, "z": 0},   # gear underside is 45 deg, prints unsupported
    "driver_rubber_gear": {"x": 15, "y": 0, "z": 0},
    "driver_dome_gear":   {"x": 15, "y": 0, "z": 0},
    "rack":          {"x": 0, "y": 28, "z": 0},    # flat side down, rising along X
    "rubber_tip":    {"x": 0, "y": 0, "z": 0},
}

SCULPTED_ORIENT = {"x": 20, "y": 0, "z": 0}   # any sculpted / Studio blade: underside to the supports


def load_job(path):
    """A job file from VORTEX Studio: {name, machine, material, layer, setting,
    parts: [part names, repeated for copies], files: {part: stl path},
    out_dir, save}. Sculpted blades get internal supports off."""
    j = json.load(open(os.path.expanduser(path)))
    j.setdefault("machine", FORM4)
    j.setdefault("material", TOUGH1500_V2)
    j.setdefault("layer", 0.05)
    j.setdefault("setting", "DEFAULT")
    j.setdefault("split", True)      # spread over more plates if it doesn't fit one
    blades = sorted({n for n in j["parts"] if n.startswith("blade_") and n not in
                     ("blade_striker", "blade_bastion", "blade_halo", "blade_fang")})
    if blades and "support_groups" not in j:
        j["support_groups"] = [(blades, {"internal_supports_enabled": False}), (None, {})]
    return j


PLATES = {
    1: dict(name="VORTEX_1_TopKit_Tough2000V2_50um", material=TOUGH2000_V2, layer=0.05,
            setting="SUPPORTSV1",
            parts=["blade_striker", "blade_bastion", "blade_halo", "blade_fang", "blade_dragon", "blade_goldendoodle",
                   "ring_round", "ring_wing", "rotor_pinion", "rotor_prongs"]),
    2: dict(name="VORTEX_2_LauncherBody_Tough2000V2_100um", material=TOUGH2000_V2, layer=0.1,
            setting="SUPPORTSV1", parts=["launcher_body", "launcher_lid"]),
    3: dict(name="VORTEX_3_Drivers_Ripcord_Tough1500V2_100um", material=TOUGH1500_V2, layer=0.1,
            setting="DEFAULT",
            parts=["rack", "driver_flat", "driver_rubber", "driver_needle",
                   "driver_ballpoint", "driver_dome", "driver_orbit"]),
    4: dict(name="VORTEX_4_RubberTips_Flexible80AV2_100um_OPTIONAL", material=FLEX80A_V2,
            layer=0.1, setting="DEFAULT", parts=["rubber_tip"] * 4),
}

# Single-resin variant: everything in Tough 1500 V2 (except the Flexible 80A
# tips), plus two spare pinions because Tough 1500 gear teeth are the weak spot.
PLATES_T1500 = {
    1: dict(name="VORTEX_T1500_1_TopKit_Tough1500V2_50um", material=TOUGH1500_V2, layer=0.05,
            setting="DEFAULT",
            parts=["blade_striker", "blade_bastion", "blade_halo", "blade_fang", "blade_dragon", "blade_goldendoodle",
                   "ring_round", "ring_wing", "rotor_prongs"] + ["rotor_pinion"] * 3),
    2: dict(name="VORTEX_T1500_2_LauncherBody_Tough1500V2_100um", material=TOUGH1500_V2, layer=0.1,
            setting="DEFAULT", parts=["launcher_body", "launcher_lid"]),
    3: dict(PLATES[3], name="VORTEX_T1500_3_Drivers_Ripcord_Tough1500V2_100um"),
    4: dict(PLATES[4], name="VORTEX_T1500_4_RubberTips_Flexible80AV2_100um_OPTIONAL"),
}

# v2 (blade on top) with only the four sculpted blades.  The launcher body,
# lid, gear, ripcord, drivers and rubber tips did not change, so plates 2-4
# of the T1500 set are reused as v2 plates 3-5; the prong plate (longer
# prongs) is new.
# Internal supports are off so no support grows inside the launcher openings
# or the hook pockets (those overhangs are small enough to print unsupported).
PLATES_V2 = {
    1: dict(name="VORTEX_v2_1_SculptedBlades_Tough1500V2_50um", material=TOUGH1500_V2, layer=0.05,
            setting="DEFAULT", support={"internal_supports_enabled": False},
            parts=["blade_dragon", "blade_goldendoodle"]),
    2: dict(name="VORTEX_v2_2_ProngsRingsGears_Tough1500V2_50um", material=TOUGH1500_V2, layer=0.05,
            setting="DEFAULT",
            parts=["rotor_prongs"] * 2 + ["ring_round", "ring_wing"] + ["rotor_pinion"] * 3),
}
# unchanged since v1 (same files as the T1500 set): launcher body + lid,
# drivers + ripcord, rubber tips
PLATES_V2.update({3: PLATES_T1500[2], 4: PLATES_T1500[3], 5: PLATES_T1500[4]})
# second batch of sculpted blades (python3 tools/make_forms.py --v2 6)
PLATES_V2[6] = dict(PLATES_V2[1], name="VORTEX_v2_6_SculptedBlades2_Tough1500V2_50um",
                    parts=["blade_monstertruck"])

SCULPTED = ["blade_dragon", "blade_goldendoodle", "blade_monstertruck"]

# v2.1 update kit as a single Form 4L job (all Tough 1500 V2, 50 um).  The
# ripcord lies along the platform, tilted 30 deg about its long axis with
# the teeth up (on a Form 4 it has to stand at 28 deg to fit).
PLATES_V21_4L = {
    1: dict(name="VORTEX_v21_Form4L_UpdateKit_Tough1500V2_50um", machine=FORM4L,
            material=TOUGH1500_V2, layer=0.05, setting="DEFAULT",
            parts=SCULPTED + ["rotor_prongs"] * 2 + ["launcher_lid", "rack",
                   "driver_flat_gear", "driver_rubber_gear", "driver_dome_gear"],
            orient={"rack": {"x": -30, "y": 0, "z": 0}},
            # blades: no internal supports (none inside the launcher openings / hook pockets)
            support_groups=[(SCULPTED, {"internal_supports_enabled": False}), (None, {})]),
}

# v2.1 update kit, after the first v2 print: looser launcher fit (new
# windows in every blade + thinner prongs), PUSH IN lid, rounded ripcord,
# gear drivers.  Rings, launcher body, pinions, plain drivers and rubber
# tips did not change: keep the printed ones.
PLATES_V21 = {
    1: dict(PLATES_V2[1], name="VORTEX_v21_1_SculptedBlades_Tough1500V2_50um"),
    2: dict(PLATES_V2[6], name="VORTEX_v21_2_SculptedBlades2_Tough1500V2_50um"),
    3: dict(name="VORTEX_v21_3_ProngsLid_Tough1500V2_50um", material=TOUGH1500_V2, layer=0.05,
            setting="DEFAULT", parts=["rotor_prongs"] * 2 + ["launcher_lid"]),
    4: dict(name="VORTEX_v21_4_Ripcord_GearDrivers_Tough1500V2_100um", material=TOUGH1500_V2,
            layer=0.1, setting="DEFAULT",
            parts=["rack", "driver_flat_gear", "driver_rubber_gear", "driver_dome_gear"]),
}


def call(method, path, body=None, timeout=900):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(preform_base() + path, data=data, method=method,
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            txt = r.read().decode()
            return json.loads(txt) if txt.strip() else {}
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"{method} {path} -> {e.code}: {e.read().decode()[:400]}")


def build(num, p):
    print(f"\n=== plate {num}: {p['name']}")
    scene = call("PUT", "/scene/", {"machine_type": p.get("machine", FORM4), "material_code": p["material"],
                                    "layer_thickness_mm": p["layer"], "print_setting": p["setting"]})
    for m in scene["models"]:
        call("DELETE", f"/scene/models/{m['id']}/")
    ids, order = {}, []          # order: (part, model id) in import order, for splitting
    files = p.get("files", {})
    sls = p.get("sls", False)     # Fuse (SLS): no orientation rules, no supports, 3D packing
    for part in p["parts"]:
        m = call("POST", "/scene/import-model/", {"file": files.get(part, os.path.join(STL, part + ".stl"))})
        ids.setdefault(part, []).append(m["id"])
        order.append((part, m["id"]))
        if sls:
            continue
        orient = p.get("orient", {}).get(part) or ORIENT.get(part) or (SCULPTED_ORIENT if part.startswith("blade_") else None)
        if orient is None:
            raise RuntimeError(f"no orientation known for {part}")
        call("POST", f"/scene/models/{m['id']}/", {"orientation": orient})
    if sls:
        try:
            call("POST", "/scene/auto-pack/", {})
        except RuntimeError as e:
            print(f"  auto-pack failed ({e}); using auto-layout")
            call("POST", "/scene/auto-layout/", {"models": "ALL", "model_spacing_mm": 2.0})
    elif "support_groups" in p:       # different support settings per group of parts (None = the rest)
        done = set()
        for parts, opts in p["support_groups"]:
            sel = [i for n in (parts or [n for n in ids if n not in done]) for i in ids.get(n, [])]
            done.update(parts or ids)
            if sel: call("POST", "/scene/auto-support/", {"models": sel, **opts})
    else:
        call("POST", "/scene/auto-support/", {"models": "ALL", **p.get("support", {})})
    overflow = []
    while not sls:
        try:
            call("POST", "/scene/auto-layout/", {"models": "ALL", "model_spacing_mm": 2.0})
            break
        except RuntimeError as e:
            # Job mode: when the kit doesn't fit one plate, move the last parts to the next plate.
            if not p.get("split") or "unable to fit" not in str(e) or len(order) < 2:
                raise
            part, mid = order.pop()
            call("DELETE", f"/scene/models/{mid}/")
            overflow.insert(0, part)
    if overflow:
        print(f"  doesn't fit one plate; moved to the next: {overflow}")
        p["overflow"] = overflow
    if overflow or num > 1:
        p["name"] = f"{p.get('base', p['name'])}_plate{num}"
    s = call("GET", "/scene/")
    st = s["scene_settings"]
    assert st["material_code"] == p["material"], st
    assert abs(float(st["layer_thickness_mm"]) - p["layer"]) < 1e-6, st
    out = [m["name"] for m in s["models"] if not m["in_bounds"]]
    nosup = [] if sls else [m["name"] for m in s["models"] if not m.get("has_supports")]
    zmax = max(m["bounding_box"]["max_corner"]["z"] for m in s["models"])
    print(f"  {len(s['models'])} models, layers {s['layer_count']}, height {zmax:.1f} mm, "
          f"material {s.get('material_usage', {}).get('volume_ml', 0):.1f} ml")
    if out or nosup:
        print(f"  !! out of bounds: {out}   unsupported: {nosup}")
        return False
    out_dir = os.path.expanduser(p.get("out_dir", OUT))
    result = {"name": p["name"], "models": len(s["models"]), "layers": s["layer_count"],
              "height_mm": round(zmax, 1), "resin_ml": round(s.get("material_usage", {}).get("volume_ml", 0), 1)}
    if overflow and not p.get("save", True):
        result["left_over"] = overflow   # scene-only mode keeps just this plate open
    if p.get("save", True):
        os.makedirs(out_dir, exist_ok=True)
        result["png"] = os.path.join(out_dir, p["name"] + ".png")
        result["form"] = os.path.join(out_dir, p["name"] + ".form")
        call("POST", "/scene/save-screenshot/", {"file": result["png"]})
        call("POST", "/scene/save-form/", {"file": result["form"]})
        print(f"  saved {result['form']}")
    print("RESULT " + json.dumps(result))
    return True


if __name__ == "__main__":
    args = sys.argv[1:]
    plates = (PLATES_V21_4L if "--v21-4l" in args else PLATES_V21 if "--v21" in args
              else PLATES_V2 if "--v2" in args
              else PLATES_T1500 if "--t1500" in args else PLATES)
    if "--job" in args:
        plates = {1: load_job(args[args.index("--job") + 1])}
        if plates[1].get("out_dir"):
            OUT = os.path.expanduser(plates[1]["out_dir"])
    if "--job" in args:
        print("PreForm", call("GET", "/").get("version"))
        job, n, ok = plates[1], 1, True
        job["base"] = job["name"]
        while True:
            ok = build(n, job) and ok
            rest = job.pop("overflow", None)
            if not rest or not job.get("save", True):
                break
            n += 1
            job = {**job, "parts": rest, "name": job["base"]}
        sys.exit(0 if ok else 1)
    nums = [int(a) for a in args if a.isdigit()] or sorted(plates)
    print("PreForm", call("GET", "/").get("version"))
    ok = all([build(n, plates[n]) for n in nums])
    if ok and "--open" in args:
        # clear the working scene, then open every saved plate as its own scene
        for m in call("GET", "/scene/")["models"]:
            call("DELETE", f"/scene/models/{m['id']}/")
        for n in nums:
            call("POST", "/load-form/", {"file": os.path.join(OUT, plates[n]["name"] + ".form")})
            print(f"  opened {plates[n]['name']}.form in PreForm")
    sys.exit(0 if ok else 1)
