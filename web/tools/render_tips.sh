#!/usr/bin/env bash
# Renders the tip pictures for VORTEX Studio's kit picker into web/studio/assets/tips/.
cd "$(dirname "$0")"
OS="${OPENSCAD:-/Applications/OpenSCAD-2021.01.app/Contents/MacOS/OpenSCAD}"
OUT=../studio/assets/tips; mkdir -p "$OUT"
one() {   # id tip gear
  "$OS" -o "$OUT/$1.png" -D "id=\"$1\"" --imgsize=900,900 --colorscheme=Tomorrow \
    --projection=p --camera=0,0,0,98,0,25,0 --viewall --autocenter tip_previews.scad >/dev/null 2>&1 \
    && echo "ok $1" || echo "FAIL $1"
}
export -f one; export OS OUT
printf '%s\n' "driver_flat flat false" "driver_rubber rubber false" "driver_needle needle false" \
  "driver_ballpoint ballpoint false" "driver_dome dome false" "driver_orbit orbit false" \
  "driver_flat_gear flat true" "driver_rubber_gear rubber true" "driver_dome_gear dome true" \
  | xargs -P 9 -n 3 bash -c 'one "$0" "$1" "$2"'
# crop to the part, square it with a margin, 240 px
python3 - "$OUT" <<'PY'
import sys, glob
from PIL import Image, ImageChops
for f in glob.glob(sys.argv[1] + "/*.png"):
    im = Image.open(f).convert("RGB"); bg = im.getpixel((2, 2))
    box = ImageChops.difference(im, Image.new("RGB", im.size, bg)).point(lambda v: 255 if v > 12 else 0).getbbox()
    im = im.crop(box); s = int(max(im.size) * 1.12)
    sq = Image.new("RGB", (s, s), bg); sq.paste(im, ((s - im.width) // 2, (s - im.height) // 2))
    sq.resize((240, 240), Image.LANCZOS).save(f, optimize=True)
PY
