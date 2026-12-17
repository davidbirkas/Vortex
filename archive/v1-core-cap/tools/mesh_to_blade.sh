#!/usr/bin/env bash
# Convert a sculpted / AI-generated blade mesh into a VORTEX blade.
#   tools/mesh_to_blade.sh <mesh.stl> <name> [--mirror] [--rotate DEG] [--faces N]
# Writes stl/blade_<name>.stl (see tools/mesh_to_blade.py for details).
set -euo pipefail
cd "$(dirname "$0")/.."
SRC="$1"; NAME="$2"; shift 2
OPENSCAD="${OPENSCAD:-/Applications/OpenSCAD-2021.01.app/Contents/MacOS/OpenSCAD}"
BLENDER="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
LABEL=$(echo "$NAME" | tr '[:lower:]' '[:upper:]')
mkdir -p build
"$OPENSCAD" -o build/mesh_blade_sleeve.stl -D 'part="mesh_blade_sleeve"' scad/vortex.scad >/dev/null 2>&1
"$OPENSCAD" -o "build/mesh_blade_cutter_${NAME}.stl" -D 'part="mesh_blade_cutter"' \
    -D "mesh_name=\"${LABEL}\"" scad/vortex.scad >/dev/null 2>&1
"$BLENDER" -b --python tools/mesh_to_blade.py -- --in "$SRC" --name "$NAME" "$@" 2>&1 \
    | grep -E "pass|^==|^  " | grep -v -E "^  (Timer|Info)"
