#!/usr/bin/env bash
# Runs every interference case; each must come back "clear".
cd "$(dirname "$0")"
OS="${OPENSCAD:-/Applications/OpenSCAD-2021.01.app/Contents/MacOS/OpenSCAD}"
one() {
  "$OS" -o "case_$1.stl" -D "case=$1" interference.scad > "case_$1.log" 2>&1
  if grep -qi 'object is empty' "case_$1.log"; then echo "case $1: clear"; rm -f "case_$1.stl"
  else
    v=$(python3 -c "import sys; sys.path.insert(0,'../tools'); import stl_stats as s; print('%.4f' % s.stats(s.load('case_$1.stl'))[0])")
    if python3 -c "import sys; sys.exit(0 if abs(float('$v'))<0.001 else 1)"; then
      echo "case $1: clear (faces touch, zero volume)"; rm -f "case_$1.stl"
    else echo "case $1: INTERFERENCE  ${v} mm3"; fi
  fi
  rm -f "case_$1.log"
}
export -f one; export OS
echo ${CASES:-$(seq 0 39)} | tr ' ' '\n' | xargs -P 8 -n 1 bash -c 'one "$0"' | sort -k2 -n
