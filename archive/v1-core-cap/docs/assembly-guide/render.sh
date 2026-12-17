#!/usr/bin/env bash
# Renders the step pictures for the assembly guide. Usage: ./render.sh [scene ...]
cd "$(dirname "$0")"
export OS="${OPENSCAD:-/Applications/OpenSCAD-2021.01.app/Contents/MacOS/OpenSCAD}"
cat > .scenes <<'LIST'
kit_top 58,0,15
kit_launcher 40,0,20
prep_top 50,0,20
prep_body 50,0,20
t1_washer 62,0,20
t2_blade 62,0,20
t3_core 62,0,20
t4_driver 62,0,20
t5_twist 42,0,20
t6_done 72,0,20
t7_tips 68,0,20
l1_tap 45,0,25
l2_pinion 55,0,25
l3_prongs 55,0,25
l4_lid 55,0,25
p1_ripcord 50,0,20
p2_hook 78,0,200
p3_launch 65,0,200
s1_remove 42,0,20
LIST
one() {
  "$OS" -o "img/$1.png" -D "scene=\"$1\"" --imgsize=2400,1720 --colorscheme=Tomorrow \
    --projection=p --camera=0,0,0,$2,0 --viewall --autocenter ../../scad/guide_scenes.scad \
    >/dev/null 2>&1 && echo "ok $1" || echo "FAIL $1"
}
export -f one
if [ $# -gt 0 ]; then grep -E "^($(IFS='|'; echo "$*")) " .scenes; else cat .scenes; fi \
  | xargs -P 6 -n 2 bash -c 'one "$0" "$1"'
rm -f .scenes
# crop to the parts, add a margin and pad every picture to 4:3
python3 - img <<'PY'
import sys, glob
from PIL import Image, ImageChops
for f in glob.glob(sys.argv[1] + "/*.png"):
    im = Image.open(f).convert("RGB"); bg = im.getpixel((2, 2))
    box = ImageChops.difference(im, Image.new("RGB", im.size, bg)).point(lambda v: 255 if v > 12 else 0).getbbox()
    if not box: continue
    im = im.crop(box); w, h = im.size; m = int(max(w, h) * 0.06)
    W, H = w + 2 * m, h + 2 * m
    if W / H < 4 / 3: W = int(H * 4 / 3)
    else: H = int(W * 3 / 4)
    out = Image.new("RGB", (W, H), bg); out.paste(im, ((W - w) // 2, (H - h) // 2))
    if out.width > 1400: out = out.resize((1400, round(out.height * 1400 / out.width)), Image.LANCZOS)
    out.save(f, optimize=True)
PY
