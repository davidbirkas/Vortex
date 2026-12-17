#!/usr/bin/env python3
"""Builds web/studio/assets/materials.json for VORTEX Studio from PreForm's material list.

For each printer Studio supports: every material in its newest version only, with the
layer heights it offers and the default print setting for each (Studio never shows
print settings). Usage: materials_catalog.py [list-materials.json]
(without a file it asks the running PreForm on port 1024 or 1025)."""
import json, os, re, sys, urllib.request

PRINTERS = ["FORM-4-0", "FRML-4-0", "CLRK-1-2", "FS30-1-0", "FUSX-1-0"]
OUT = os.path.join(os.path.dirname(__file__), "../studio/assets/materials.json")

def load():
    if len(sys.argv) > 1:
        return json.load(open(sys.argv[1]))
    for port in (1024, 1025):
        try:
            with urllib.request.urlopen(f"http://localhost:{port}/list-materials/", timeout=60) as r:
                return json.load(r)
        except OSError:
            pass
    sys.exit("PreForm isn't running and no list-materials.json was given")

def version(label):   # "Tough 1500 V2" -> ("Tough 1500", (2,)); "Flexible 80A V1.1" -> ("Flexible 80A", (1, 1))
    m = re.match(r"^(.*?)\s+V(\d+(?:\.\d+)*)$", label.strip())
    return (m.group(1), tuple(int(x) for x in m.group(2).split("."))) if m else (label.strip(), (0,))

def default_setting(settings):
    """The default print setting among those for one layer height."""
    for s in settings:
        if "default settings" in s["label"].lower():
            return s
    for s in settings:
        if s["scene_settings"]["print_setting"].upper().startswith("DEFAULT"):
            return s
    plain = [s for s in settings if "legacy" not in s["label"].lower()]
    return (plain or settings)[0]

data, out = load(), {}
for pt in data["printer_types"]:
    for mid in pt["supported_machine_type_ids"]:
        if mid not in PRINTERS:
            continue
        newest = {}
        for m in pt["materials"]:
            base, v = version(m["label"])
            if base not in newest or v > newest[base][0]:
                newest[base] = (v, m)
        mats = []
        for base, (v, m) in sorted(newest.items()):
            by_layer = {}
            for s in m["material_settings"]:
                ss = s["scene_settings"]
                if ss.get("machine_type", mid) == mid:
                    by_layer.setdefault(round(ss["layer_thickness_mm"], 3), []).append(s)
            if not by_layer:
                continue
            first = next(iter(by_layer.values()))[0]["scene_settings"]
            mats.append({"name": m["label"], "code": first["material_code"],
                         "layers": [{"layer": L, "setting": default_setting(ss)["scene_settings"]["print_setting"]}
                                    for L, ss in sorted(by_layer.items())]})
        out[mid] = mats
missing = [p for p in PRINTERS if p not in out]
if missing:
    sys.exit(f"PreForm has no materials for {missing}")
json.dump({"source": "PreForm " + data.get("version", "list-materials"), "printers": out}, open(OUT, "w"), indent=1)
for p in PRINTERS:
    print(p, len(out[p]), "materials:", ", ".join(m["name"] for m in out[p])[:200])
