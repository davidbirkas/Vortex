#!/usr/bin/env bash
# Renders the overview pictures in renders/ from scad/renders.scad.
#   ./render_previews.sh            all views
#   ./render_previews.sh lineup     just one
set -euo pipefail
cd "$(dirname "$0")"
OS="${OPENSCAD:-/Applications/OpenSCAD-2021.01.app/Contents/MacOS/OpenSCAD}"
VIEWS=( "exploded:1600,1200:62,0,25"  "assembled:1600,1200:62,0,25" "lineup:1600,1200:50,0,15"
        "launch_ready:1600,1200:72,0,200" "drivers:1600,600:80,0,0" "blade_top:1200,900:35,0,20"
        "dragon:1600,1200:58,0,25" "dragon_exploded:1600,1200:62,0,25" "dragon_launch:1600,1200:72,0,200" )
one() {
  IFS=: read -r v size cam <<< "$1"
  "$OS" -o "renders/$v.png" --imgsize="$size" --colorscheme=Tomorrow --viewall --autocenter \
        --camera=0,0,0,"$cam",0 -D "view=\"$v\"" scad/renders.scad >/dev/null 2>&1 && echo "ok  $v" || echo "FAIL $v"
}
export -f one; export OS
for v in "${VIEWS[@]}"; do
  name=${v%%:*}
  if [ $# -eq 0 ] || [[ " $* " == *" $name "* ]]; then echo "$v"; fi
done | xargs -P 6 -I{} bash -c 'one "{}"'
