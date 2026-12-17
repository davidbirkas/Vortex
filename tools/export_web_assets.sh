#!/usr/bin/env bash
# Exports the helper solids from OpenSCAD and builds web/studio/assets/ for VORTEX Studio.
#   tools/export_web_assets.sh        (run ./export.sh first if parts changed)
set -euo pipefail
cd "$(dirname "$0")/.."
OPENSCAD="${OPENSCAD:-/Applications/OpenSCAD-2021.01.app/Contents/MacOS/OpenSCAD}"
mkdir -p build/web
for h in envelope fill cuts detents; do
  "$OPENSCAD" -o "build/web/mesh_blade_$h.stl" -D "part=\"mesh_blade_$h\"" scad/vortex.scad >/dev/null 2>&1
done
[ -d web/node_modules ] || (cd web && npm install --no-audit --no-fund)
node web/tools/build_assets.mjs
