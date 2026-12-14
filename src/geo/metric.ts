export type LngLat = [number, number];

export const M_PER_DEG = 111195; // turf's earth radius

/** Local flat metre frame around origin (x east, y north). Good for sites of a few km. */
export function localFrame(origin: LngLat) {
  const kx = M_PER_DEG * Math.cos((origin[1] * Math.PI) / 180);
  return {
    toM: (p: LngLat): [number, number] => [(p[0] - origin[0]) * kx, (p[1] - origin[1]) * M_PER_DEG],
    toLngLat: (m: [number, number]): LngLat => [origin[0] + m[0] / kx, origin[1] + m[1] / M_PER_DEG],
  };
}

export function distM(a: LngLat, b: LngLat): number {
  const [x, y] = localFrame(a).toM(b);
  return Math.hypot(x, y);
}

/** 0 = north, clockwise. */
export function bearingDeg(a: LngLat, b: LngLat): number {
  const [x, y] = localFrame(a).toM(b);
  return ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;
}

export function destination(a: LngLat, bearing: number, m: number): LngLat {
  const r = (bearing * Math.PI) / 180;
  return localFrame(a).toLngLat([m * Math.sin(r), m * Math.cos(r)]);
}

/** Distance from p to a polyline (metres, local frame around p). */
export function distToLineM(p: LngLat, line: LngLat[]): number {
  const f = localFrame(p), q = line.map(f.toM);
  let best = Infinity;
  for (let i = 0; i < q.length; i++) {
    const [ax, ay] = q[i], [bx, by] = q[Math.min(i + 1, q.length - 1)], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}

/** Distance from p to a polygon ring (metres); 0 inside. */
export function distToPolygonM(p: LngLat, ring: LngLat[]): number {
  const q = ring.map(localFrame(p).toM);
  return inRing([0, 0], q) ? 0 : distToLineM(p, ring);
}

/** Ray-casting point-in-ring test (any planar frame). */
export function inRing(q: [number, number], ring: [number, number][]): boolean {
  let in_ = false;
  for (let i = 1; i < ring.length; i++) {
    const [x1, y1] = ring[i - 1], [x2, y2] = ring[i];
    if ((y1 > q[1]) !== (y2 > q[1]) && q[0] < x1 + ((q[1] - y1) / (y2 - y1)) * (x2 - x1)) in_ = !in_;
  }
  return in_;
}
