import { localFrame, type LngLat } from '../geo/metric';
import type { Project } from '../project/model';
import { findingKey, type Finding } from './findings';
import { ruleValue } from './table';

/** Minimum-area bounding rectangle in metres: [long side, short side]. ponytail: brute force 1° steps, fine for a few polygons. */
export function orientedSizeM(ring: LngLat[]): [number, number] {
  const f = localFrame(ring[0]), pts = ring.map(f.toM);
  let best: [number, number] = [0, 0], area = Infinity;
  for (let a = 0; a < 180; a++) {
    const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180);
    const u = pts.map(([x, y]) => x * c + y * s), v = pts.map(([x, y]) => -x * s + y * c);
    const w = Math.max(...u) - Math.min(...u), h = Math.max(...v) - Math.min(...v);
    if (w * h < area) { area = w * h; best = [Math.max(w, h), Math.min(w, h)]; }
  }
  return best;
}

export function checkFacilities(p: Project): Finding[] {
  const minL = ruleValue(p, 'RANGE', 'minLengthM'), minW = ruleValue(p, 'RANGE', 'minWidthM');
  return (p.facilities ?? []).flatMap((f): Finding[] => {
    if (f.properties.kind !== 'range' || f.geometry.type !== 'Polygon') return [];
    const ring = f.geometry.coordinates[0] as LngLat[], [l, w] = orientedSizeM(ring);
    if (l >= minL && w >= minW) return [];
    const pts = ring.slice(0, -1);
    const at: LngLat = [pts.reduce((s, q) => s + q[0], 0) / pts.length, pts.reduce((s, q) => s + q[1], 0) / pts.length];
    return [{ key: findingKey('RANGE', [f.properties.id]), ruleId: 'RANGE', severity: 'warn', at, holeIds: [], messageKey: 'ruleRANGEMsg',
      vars: { ist: `${Math.round(l)} × ${Math.round(w)} m`, soll: `${minL} × ${minW} m` } }];
  });
}
