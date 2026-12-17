#!/usr/bin/env bash
# Renders the weight ring pictures for VORTEX Studio into web/studio/assets/rings/.
cd "$(dirname "$0")"
OS="${OPENSCAD:-/Applications/OpenSCAD-2021.01.app/Contents/MacOS/OpenSCAD}"
OUT=../studio/assets/rings; mkdir -p "$OUT"
for id in ring_round ring_wing ring_round_solid ring_wing_solid; do
  "$OS" -o "$OUT/$id.png" -D "id=\"$id\"" --imgsize=900,900 --colorscheme=Tomorrow \
    --projection=p --camera=0,0,0,45,0,20,0 --viewall --autocenter ring_preview.scad >/dev/null 2>&1 \
    && echo "ok $id" || echo "FAIL $id" &
done; wait
python3 - "$OUT" <<'PY'
import sys, glob
from PIL import Image, ImageChops
for f in glob.glob(sys.argv[1] + "/ring_*.png"):
    im = Image.open(f).convert("RGB"); bg = im.getpixel((2, 2))
    box = ImageChops.difference(im, Image.new("RGB", im.size, bg)).point(lambda v: 255 if v > 12 else 0).getbbox()
    im = im.crop(box); s = int(max(im.size) * 1.1)
    sq = Image.new("RGB", (s, s), bg); sq.paste(im, ((s - im.width) // 2, (s - im.height) // 2))
    sq.resize((240, 240), Image.LANCZOS).save(f, optimize=True)
PY
