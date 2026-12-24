import { HAZARD } from '../config';
import { localFrame, type LngLat } from '../geo/metric';
import type { Hazard, HazardKind, Hole } from './model';

/** Nearest point of the play line to c, in metres around c. */
function nearestOnLine(h: Hole, c: LngLat): [number, number] {
  const { toM } = localFrame(c), p = [h.tee, ...h.bends, h.green].map(toM);
  let best: [number, number] = p[0], bd = Infinity;
  for (let i = 0; i + 1 < p.length; i++) {
    const [a, b] = [p[i], p[i + 1]], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / l2)) : 0;
    const q: [number, number] = [a[0] + t * dx, a[1] + t * dy], d = Math.hypot(...q);
    if (d < bd) { bd = d; best = q; }
  }
  return best;
}

/** Kidney: oval with 7 corners; the corner on the flat side (facing the play line) is pushed inward. */
export function kidney(h: Hole, c: LngLat, kind: HazardKind, size: number): LngLat[] {
  const [rx, ry] = HAZARD.size[kind][size], f = localFrame(c), n = HAZARD.corners;
  const q = nearestOnLine(h, c), d = Math.hypot(...q);
  const fx = d > 0.5 ? q[0] / d : 0, fy = d > 0.5 ? q[1] / d : 1; // unit vector towards the line (on it: north)
  return Array.from({ length: n }, (_, k) => {
    const a = Math.PI / 2 + (2 * Math.PI * k) / n, u = rx * Math.cos(a), v = k ? ry * Math.sin(a) : ry * HAZARD.dent;
    return f.toLngLat([u * fy + v * fx, -u * fx + v * fy]); // u across, v towards the line
  });
}

export const addHazard = (h: Hole, kind: HazardKind, at: LngLat, size: number): Hole =>
  ({ ...h, hazards: [...(h.hazards ?? []), { id: crypto.randomUUID(), kind, ring: kidney(h, at, kind, size) }] });

/** Corner ci of hazard hi to `to`. */
export const moveCorner = (h: Hole, hi: number, ci: number, to: LngLat): Hole =>
  ({ ...h, hazards: (h.hazards ?? []).map((z, i) => (i === hi ? { ...z, ring: z.ring.map((p, j) => (j === ci ? to : p)) } : z)) });

/** Shift hazard hi so its first corner lands on `to`. */
export function moveHazard(h: Hole, hi: number, to: LngLat): Hole {
  return { ...h, hazards: (h.hazards ?? []).map((z, i) => {
    if (i !== hi) return z;
    const dx = to[0] - z.ring[0][0], dy = to[1] - z.ring[0][1];
    return { ...z, ring: z.ring.map(([x, y]) => [x + dx, y + dy] as LngLat) };
  }) };
}

export const hazardPolygon = (z: Hazard): GeoJSON.Polygon => ({ type: 'Polygon', coordinates: [[...z.ring, z.ring[0]]] });
