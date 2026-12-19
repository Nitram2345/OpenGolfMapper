import type { Hole } from '../holes/model';

export const validHoleFixture: Hole = {
  id: '11111111-1111-4111-8111-111111111111', number: 1, par: 4,
  tee: [13.1, 52.37], bends: [[13.1, 52.372]], green: [13.1, 52.3732],
};

import { bearingDeg, destination, distM, type LngLat } from '../geo/metric';
import { pointAtM } from '../holes/geometry';
import { setPar, type Par } from '../holes/model';
import { newProject, type ExistingFeature, type ExistingKind } from '../project/model';

export const T: LngLat = [13.1, 52.37];
let seq = 0;

export function holeAt(tee: LngLat, bearing: number, par: Par): Hole {
  const h: Hole = { id: `h${++seq}`, number: 1, par: 3, tee, bends: [], green: destination(tee, bearing, 170) };
  return setPar(h, par);
}

/** Moves the green along the last segment so the total length is m. */
export function withLength(h: Hole, m: number): Hole {
  const last = h.bends[h.bends.length - 1] ?? h.tee;
  const pts = [h.tee, ...h.bends];
  const before = pts.slice(1).reduce((s, p, i) => s + distM(pts[i], p), 0);
  return { ...h, green: destination(last, bearingDeg(last, h.green), m - before) };
}

export const projWith = (holes: Hole[], existing: ExistingFeature[] = []) =>
  ({ ...newProject('t'), holes: holes.map((h, i) => ({ ...h, number: i + 1 })), existing });
export const projWithHoles = (holes: Hole[]) => projWith(holes);

export const feat = (kind: ExistingKind, geometry: GeoJSON.Geometry, extra: Partial<ExistingFeature['properties']> = {}): ExistingFeature =>
  ({ type: 'Feature', geometry, properties: { id: `e${++seq}`, kind, source: 'user', ...extra } });

/** 200 m line across the play line at m metres (valid while m is on the first segment). */
export function lineAcross(h: Hole, m: number): GeoJSON.LineString {
  const c = pointAtM(h, m), b = bearingDeg(h.tee, h.bends[0] ?? h.green);
  return { type: 'LineString', coordinates: [destination(c, b - 90, 100), destination(c, b + 90, 100)] };
}
export const publicPathAcross = (h: Hole, m: number) => feat('path', lineAcross(h, m), { public: true });
export const hedgeAcross = (h: Hole, m: number) => feat('hedge', lineAcross(h, m));
export const treeAt = (p: LngLat) => feat('tree', { type: 'Point', coordinates: p });
export const buildingAt = (p: LngLat, half = 5, extra: Partial<ExistingFeature['properties']> = {}) => feat('building', {
  type: 'Polygon', coordinates: [[destination(destination(p, 270, half), 0, half), destination(destination(p, 90, half), 0, half),
    destination(destination(p, 90, half), 180, half), destination(destination(p, 270, half), 180, half), destination(destination(p, 270, half), 0, half)]] }, extra);
