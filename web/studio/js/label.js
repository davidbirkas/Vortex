// Name engraved under the blade: text outlines (mm, centred) from an
// opentype.js Font. Matches OpenSCAD's text(size=…): its capital H is
// 0.955 × size tall, and Liberation Sans capitals are 0.688 em.
export function labelContours(font, text, size = 2.2) {
  text = (text || "").toUpperCase().replace(/[^A-Z0-9 \-]/g, "").trim().slice(0, 14);
  if (!text) return null;
  const em = size * 0.955 / 0.688;
  const path = font.getPath(text, 0, 0, em);
  const contours = []; let cur = [], pen = [0, 0];
  const add = (x, y) => { cur.push([x, -y]); pen = [x, y]; };   // opentype y points down
  const bez = (pts, n = 6) => {
    for (let s = 1; s <= n; s++) {
      const t = s / n; let q = pts.map((p) => p.slice());
      while (q.length > 1) q = q.slice(1).map((p, i) => [q[i][0] * (1 - t) + p[0] * t, q[i][1] * (1 - t) + p[1] * t]);
      add(q[0][0], q[0][1]);
    }
  };
  for (const c of path.commands) {
    if (c.type === "M") { if (cur.length > 2) contours.push(cur); cur = []; add(c.x, c.y); }
    else if (c.type === "L") add(c.x, c.y);
    else if (c.type === "Q") bez([pen, [c.x1, c.y1], [c.x, c.y]]);
    else if (c.type === "C") bez([pen, [c.x1, c.y1], [c.x2, c.y2], [c.x, c.y]]);
    else if (c.type === "Z") { if (cur.length > 2) contours.push(cur); cur = []; }
  }
  if (cur.length > 2) contours.push(cur);
  if (!contours.length) return null;
  let mnx = Infinity, mxx = -Infinity, mny = Infinity, mxy = -Infinity;
  for (const c of contours) for (const [x, y] of c) { mnx = Math.min(mnx, x); mxx = Math.max(mxx, x); mny = Math.min(mny, y); mxy = Math.max(mxy, y); }
  const ox = (mnx + mxx) / 2, oy = (mny + mxy) / 2;
  return contours.map((c) => c.map(([x, y]) => [x - ox, y - oy]));
}
