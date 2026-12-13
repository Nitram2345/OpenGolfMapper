import { localFrame, type LngLat } from '../geo/metric';
import type { Project } from '../project/model';
import { findingKey, type Finding } from './findings';
import { ruleValue } from './table';

/** Minimum-area bounding rectangle in metres: [long side, short side]. The optimum is edge-aligned, so try each edge direction. */
export function orientedSizeM(ring: LngLat[]): [number, number] {
  const f = localFrame(ring[0]), pts = ring.map(f.toM);
  let best: [number, number] = [0, 0], area = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) {
    const ex = pts[i + 1][0] - pts[i][0], ey = pts[i + 1][1] - pts[i][1], n = Math.hypot(ex, ey);
    if (n < 1e-6) continue;
    const c = ex / n, s = ey / n;
    const u = pts.map(([x, y]) => x * c + y * s), v = pts.map(([x, y]) => -x * s + y * c);
    const w = Math.max(...u) - Math.min(...u), h = Math.max(...v) - Math.min(...v);
    if (w * h < area) { area = w * h; best = [Math.max(w, h), Math.min(w, h)]; }
  }
  return best;
}

/** Area centroid (local frame); falls back to the vertex mean for degenerate rings. */
function centroid(ring: LngLat[]): LngLat {
  const f = localFrame(ring[0]), q = ring.map(f.toM);
  let a = 0, x = 0, y = 0;
  for (let i = 0; i + 1 < q.length; i++) {
    const k = q[i][0] * q[i + 1][1] - q[i + 1][0] * q[i][1];
    a += k; x += (q[i][0] + q[i + 1][0]) * k; y += (q[i][1] + q[i + 1][1]) * k;
  }
  if (Math.abs(a) < 1e-6) { const n = q.length - 1 || 1; return f.toLngLat([q.slice(0, n).reduce((s, p) => s + p[0], 0) / n, q.slice(0, n).reduce((s, p) => s + p[1], 0) / n]); }
  return f.toLngLat([x / (3 * a), y / (3 * a)]);
}

export function checkFacilities(p: Project): Finding[] {
  const minL = ruleValue(p, 'RANGE', 'minLengthM'), minW = ruleValue(p, 'RANGE', 'minWidthM');
  return (p.facilities ?? []).flatMap((f): Finding[] => {
    if (f.properties.kind !== 'range' || f.geometry.type !== 'Polygon') return [];
    const ring = f.geometry.coordinates[0] as LngLat[], [l, w] = orientedSizeM(ring);
    if (l >= minL && w >= minW) return [];
    const at = centroid(ring);
    return [{ key: findingKey('RANGE', [f.properties.id]), ruleId: 'RANGE', severity: 'warn', at, holeIds: [], messageKey: 'ruleRANGEMsg',
      vars: { ist: `${Math.round(l)} × ${Math.round(w)} m`, soll: `${minL} × ${minW} m` } }];
  });
}
