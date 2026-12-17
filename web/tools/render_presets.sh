#!/usr/bin/env bash
# Renders the preset blade pictures for VORTEX Studio into web/studio/assets/presets/.
cd "$(dirname "$0")"
OS="${OPENSCAD:-/Applications/OpenSCAD-2021.01.app/Contents/MacOS/OpenSCAD}"
OUT=../studio/assets/presets; mkdir -p "$OUT"
one() {
  "$OS" -o "$OUT/$1.png" -D "id=\"$1\"" --imgsize=900,900 --colorscheme=Tomorrow \
    --projection=p --camera=0,0,0,40,0,20,0 --viewall --autocenter blade_preview.scad >/dev/null 2>&1 \
    && echo "ok $1" || echo "FAIL $1"
}
export -f one; export OS OUT
ls ../../stl/blade_*.stl | xargs -n1 basename | sed 's/\.stl$//' | xargs -P 6 -n 1 bash -c 'one "$0"'
python3 - "$OUT" <<'PY'
import sys, glob
from PIL import Image, ImageChops
for f in glob.glob(sys.argv[1] + "/blade_*.png"):
    im = Image.open(f).convert("RGB"); bg = im.getpixel((2, 2))
    box = ImageChops.difference(im, Image.new("RGB", im.size, bg)).point(lambda v: 255 if v > 12 else 0).getbbox()
    im = im.crop(box); s = int(max(im.size) * 1.08)
    sq = Image.new("RGB", (s, s), bg); sq.paste(im, ((s - im.width) // 2, (s - im.height) // 2))
    sq.resize((240, 240), Image.LANCZOS).save(f, optimize=True)
PY
