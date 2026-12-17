#!/usr/bin/env python3
"""Build ready-to-print PreForm .form files for the VORTEX parts through the
PreForm Local API (PreForm must be running with its API server enabled).

    python3 tools/make_forms.py                 # all plates
    python3 tools/make_forms.py 1 3             # only plates 1 and 3
    python3 tools/make_forms.py --t1500 --open  # all-Tough-1500 kit, then open in PreForm
    PREFORM_URL=http://127.0.0.1:1024 python3 tools/make_forms.py

Each plate is built in PreForm's active scene, which is replaced while this
runs: models are removed, settings changed.  Output goes to forms/.
"""
import json, os, sys, urllib.request, urllib.error

BASE = os.environ.get("PREFORM_URL", "http://127.0.0.1:1024")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STL = os.path.join(ROOT, "stl")
OUT = os.path.join(ROOT, "forms")

FORM4 = "FORM-4-0"
TOUGH2000_V2 = "FLTO2002"
TOUGH1500_V2 = "FLTO1502"
FLEX80A_V2 = "FLFL8002"

# Orientation = PreForm Euler angles (deg).  Chosen so that supports never
# touch fit surfaces (hub keys, bores, bayonet, gear teeth, prongs, rack teeth).
ORIENT = {
    "core":          {"x": 200, "y": 0, "z": 0},   # cap face down, 20 deg tilt
    "blade_striker": {"x": 20, "y": 0, "z": 0},    # underside (hidden) down
    "blade_bastion": {"x": 20, "y": 0, "z": 0},
    "blade_halo":    {"x": 20, "y": 0, "z": 0},
    "blade_fang":    {"x": 20, "y": 0, "z": 0},
    "blade_dragon":  {"x": 20, "y": 0, "z": 0},    # flat underside down (supports), sculpted face up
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
    "rack":          {"x": 0, "y": 28, "z": 0},    # flat side down, rising along X
    "rubber_tip":    {"x": 0, "y": 0, "z": 0},
}

PLATES = {
    1: dict(name="VORTEX_1_TopKit_Tough2000V2_50um", material=TOUGH2000_V2, layer=0.05,
            setting="SUPPORTSV1",
            parts=["core", "blade_striker", "blade_bastion", "blade_halo", "blade_fang",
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
            parts=["core", "blade_striker", "blade_bastion", "blade_halo", "blade_fang",
                   "ring_round", "ring_wing", "rotor_prongs"] + ["rotor_pinion"] * 3),
    2: dict(name="VORTEX_T1500_2_LauncherBody_Tough1500V2_100um", material=TOUGH1500_V2, layer=0.1,
            setting="DEFAULT", parts=["launcher_body", "launcher_lid"]),
    3: dict(PLATES[3], name="VORTEX_T1500_3_Drivers_Ripcord_Tough1500V2_100um"),
    4: dict(PLATES[4], name="VORTEX_T1500_4_RubberTips_Flexible80AV2_100um_OPTIONAL"),
}


def call(method, path, body=None, timeout=900):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(BASE + path, data=data, method=method,
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            txt = r.read().decode()
            return json.loads(txt) if txt.strip() else {}
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"{method} {path} -> {e.code}: {e.read().decode()[:400]}")


def build(num, p):
    print(f"\n=== plate {num}: {p['name']}")
    scene = call("PUT", "/scene/", {"machine_type": FORM4, "material_code": p["material"],
                                    "layer_thickness_mm": p["layer"], "print_setting": p["setting"]})
    for m in scene["models"]:
        call("DELETE", f"/scene/models/{m['id']}/")
    for part in p["parts"]:
        m = call("POST", "/scene/import-model/", {"file": os.path.join(STL, part + ".stl")})
        call("POST", f"/scene/models/{m['id']}/", {"orientation": ORIENT[part]})
    call("POST", "/scene/auto-support/", {"models": "ALL"})
    call("POST", "/scene/auto-layout/", {"models": "ALL", "model_spacing_mm": 2.0})
    s = call("GET", "/scene/")
    st = s["scene_settings"]
    assert st["material_code"] == p["material"], st
    assert abs(float(st["layer_thickness_mm"]) - p["layer"]) < 1e-6, st
    out = [m["name"] for m in s["models"] if not m["in_bounds"]]
    nosup = [m["name"] for m in s["models"] if not m["has_supports"]]
    zmax = max(m["bounding_box"]["max_corner"]["z"] for m in s["models"])
    print(f"  {len(s['models'])} models, layers {s['layer_count']}, height {zmax:.1f} mm, "
          f"resin {s['material_usage']['volume_ml']:.1f} ml")
    if out or nosup:
        print(f"  !! out of bounds: {out}   unsupported: {nosup}")
        return False
    os.makedirs(OUT, exist_ok=True)
    call("POST", "/scene/save-screenshot/", {"file": os.path.join(OUT, p["name"] + ".png")})
    call("POST", "/scene/save-form/", {"file": os.path.join(OUT, p["name"] + ".form")})
    print(f"  saved forms/{p['name']}.form")
    return True


if __name__ == "__main__":
    args = sys.argv[1:]
    plates = PLATES_T1500 if "--t1500" in args else PLATES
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
