#!/usr/bin/env python3
"""Volume / mass / CoM / spin inertia / manifold check for ASCII or binary STL.
Usage: stl_stats.py [--density g/cm3] file.stl ..."""
import sys, struct, collections

def load(path):
    data = open(path, 'rb').read()
    tris = []
    if data[:5] == b'solid' and b'facet' in data[:400]:
        v = []
        for line in data.decode(errors='ignore').splitlines():
            line = line.strip()
            if line.startswith('vertex'):
                v.append(tuple(float(x) for x in line.split()[1:4]))
                if len(v) == 3: tris.append(tuple(v)); v = []
    else:
        n = struct.unpack('<I', data[80:84])[0]
        for i in range(n):
            f = struct.unpack('<12f', data[84 + 50*i: 84 + 50*i + 48])
            tris.append((f[3:6], f[6:9], f[9:12]))
    return tris

def stats(tris):
    V = cx = cy = cz = Izz = 0.0
    mn = [1e9]*3; mx = [-1e9]*3
    edges = collections.Counter()
    key = lambda p: tuple(round(c, 6) for c in p)
    for a, b, c in tris:
        for p in (a, b, c):
            for i in range(3): mn[i] = min(mn[i], p[i]); mx[i] = max(mx[i], p[i])
        ka, kb, kc = key(a), key(b), key(c)
        for e in ((ka, kb), (kb, kc), (kc, ka)): edges[tuple(sorted(e))] += 1
        v = (a[0]*(b[1]*c[2]-b[2]*c[1]) - a[1]*(b[0]*c[2]-b[2]*c[0]) + a[2]*(b[0]*c[1]-b[1]*c[0])) / 6
        V += v
        cx += v*(a[0]+b[0]+c[0])/4; cy += v*(a[1]+b[1]+c[1])/4; cz += v*(a[2]+b[2]+c[2])/4
        # second moments of tetra (0,a,b,c) for x^2 and y^2
        for i in (0, 1):
            s = a[i]**2 + b[i]**2 + c[i]**2 + a[i]*b[i] + b[i]*c[i] + c[i]*a[i]
            Izz += v * s / 10
    bad = sum(1 for n in edges.values() if n != 2)
    if abs(V) < 1e-9: return V, (0, 0, 0), 0.0, mn, mx, bad
    return V, (cx/V, cy/V, cz/V), Izz, mn, mx, bad

if __name__ == '__main__':
    args = sys.argv[1:]; rho = 1.15
    if args and args[0] == '--density': rho = float(args[1]); args = args[2:]
    print(f"{'part':22s} {'vol cm3':>8s} {'mass g':>7s} {'CoM z':>7s} {'r_off':>6s} {'Izz g.cm2':>9s}  bbox mm             nonmanifold")
    for f in args:
        V, c, I, mn, mx, bad = stats(load(f))
        name = f.split('/')[-1].replace('.stl', '')
        print(f"{name:22s} {V/1000:8.2f} {V/1000*rho:7.2f} {c[2]:7.2f} {(c[0]**2+c[1]**2)**.5:6.3f} "
              f"{I*rho/1000/100:9.2f}  {mx[0]-mn[0]:5.1f}x{mx[1]-mn[1]:5.1f}x{mx[2]-mn[2]:5.1f}  {bad}")
