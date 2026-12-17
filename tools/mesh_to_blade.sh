#!/usr/bin/env bash
# Convert a sculpted / AI-generated blade mesh into a VORTEX blade.
#   tools/mesh_to_blade.sh <mesh.stl> <name> [--up=-y] [--mirror] [--rotate DEG] [--faces N] [--ztop Z]
# Writes stl/blade_<name>.stl (see tools/mesh_to_blade.py for details).
set -euo pipefail
cd "$(dirname "$0")/.."
SRC="$1"; NAME="$2"; shift 2
OPENSCAD="${OPENSCAD:-/Applications/OpenSCAD-2021.01.app/Contents/MacOS/OpenSCAD}"
BLENDER="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
LABEL=$(echo "$NAME" | tr '[:lower:]' '[:upper:]')
mkdir -p build
"$OPENSCAD" -o build/mesh_blade_envelope.stl -D 'part="mesh_blade_envelope"' scad/vortex.scad >/dev/null 2>&1
"$OPENSCAD" -o "build/mesh_blade_cuts_${NAME}.stl" -D 'part="mesh_blade_cuts"' \
    -D "mesh_name=\"${LABEL}\"" scad/vortex.scad >/dev/null 2>&1
"$OPENSCAD" -o build/mesh_blade_fill.stl -D 'part="mesh_blade_fill"' scad/vortex.scad >/dev/null 2>&1
"$OPENSCAD" -o build/mesh_blade_detents.stl -D 'part="mesh_blade_detents"' scad/vortex.scad >/dev/null 2>&1
"$BLENDER" -b --python tools/mesh_to_blade.py -- --in "$SRC" --name "$NAME" "$@" 2>&1 \
    | grep -E "pass|^==|^  |!!|rror|usage" | grep -v -E "^  (Timer|Info)"
