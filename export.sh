#!/usr/bin/env bash
# Export every VORTEX part to stl/  (parallel).  Usage: ./export.sh [part ...]
set -euo pipefail
cd "$(dirname "$0")"
OPENSCAD="${OPENSCAD:-/Applications/OpenSCAD-2021.01.app/Contents/MacOS/OpenSCAD}"
PARTS=(blade_striker blade_bastion blade_halo blade_fang
       ring_round ring_wing ring_round_solid ring_wing_solid
       driver_flat driver_rubber rubber_tip driver_needle driver_ballpoint driver_dome driver_orbit
       driver_flat_gear driver_rubber_gear driver_dome_gear
       launcher_body launcher_lid rotor_pinion rotor_prongs rack)
[ $# -gt 0 ] && PARTS=("$@")
mkdir -p stl
printf '%s\n' "${PARTS[@]}" | xargs -P 6 -I{} sh -c \
  '"$0" -o "stl/{}.stl" -D "part=\"{}\"" scad/vortex.scad >"stl/{}.log" 2>&1 && echo "ok  {}" || echo "FAIL {} (see stl/{}.log)"' "$OPENSCAD"
