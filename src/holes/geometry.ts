import buffer from '@turf/buffer';
import union from '@turf/union';
import { featureCollection, lineString } from '@turf/helpers';
import { bearingDeg, distM, localFrame, type LngLat } from '../geo/metric';
import { HOLE } from '../config';
import type { Hole } from './model';

const TEE_OFFSETS_M = HOLE.teeOffsetsM, GREEN_M = HOLE.green, LANDING_M = HOLE.landingM;
const FAIRWAY_M = { width: HOLE.fairway.widthM, greenWidth: HOLE.fairway.greenWidthM, taperM: HOLE.fairway.taperM };

const pts = (h: Hole): LngLat[] => [h.tee, ...h.bends, h.green];

export const playLine = (h: Hole): GeoJSON.LineString => ({ type: 'LineString', coordinates: pts(h) });

export function lengthM(h: Hole): number {
  const p = pts(h);
  return p.slice(1).reduce((s, q, i) => s + distM(p[i], q), 0);
}

export function pointAtM(h: Hole, m: number): LngLat {
  const p = pts(h);
  let left = Math.max(0, m);
  for (let i = 0; i + 1 < p.length; i++) {
    const d = distM(p[i], p[i + 1]);
    if (left <= d && d > 0) {
      const f = left / d;
      return [p[i][0] + (p[i + 1][0] - p[i][0]) * f, p[i][1] + (p[i + 1][1] - p[i][1]) * f];
    }
    left -= d;
  }
  return h.green;
}

/** Play line points between from and to metres (inclusive ends). */
function slice(h: Hole, from: number, to: number): LngLat[] {
  const p = pts(h);
  const out: LngLat[] = [pointAtM(h, from)];
  let acc = 0;
  for (let i = 1; i < p.length - 1; i++) {
    acc += distM(p[i - 1], p[i]);
    if (acc > from && acc < to) out.push(p[i]);
  }
  out.push(pointAtM(h, to));
  return out;
}

/** [white, yellow, red]; yellow/red = custom position or default offset along the play line. */
export const teePoints = (h: Hole): LngLat[] => [h.tee,
  h.tees?.yellow ?? pointAtM(h, TEE_OFFSETS_M[h.par][1]), h.tees?.red ?? pointAtM(h, TEE_OFFSETS_M[h.par][2])];

export function greenPolygon(h: Hole): GeoJSON.Polygon {
  const p = pts(h);
  const f = localFrame(h.green);
  const a = (bearingDeg(p[p.length - 2], h.green) * Math.PI) / 180;
  const ux = Math.sin(a), uy = Math.cos(a); // long axis (east, north)
  const ring: LngLat[] = [];
  for (let i = 0; i < GREEN_M.n; i++) {
    const t = (2 * Math.PI * i) / GREEN_M.n, u = GREEN_M.rx * Math.cos(t), v = GREEN_M.ry * Math.sin(t);
    ring.push(f.toLngLat([u * ux + v * uy, u * uy - v * ux]));
  }
  return { type: 'Polygon', coordinates: [[...ring, ring[0]]] };
}

export function fairwayPolygon(h: Hole): GeoJSON.Polygon {
  const len = lengthM(h), cut = Math.max(0, len - FAIRWAY_M.taperM), w = h.fairwayM ?? FAIRWAY_M.width;
  const buf = (a: number, b: number, w: number) =>
    buffer(lineString(slice(h, a, b)), w / 2, { units: 'meters' }) as GeoJSON.Feature<GeoJSON.Polygon>;
  const tail = buf(cut, len, Math.min(FAIRWAY_M.greenWidth, w));
  if (cut === 0) return tail.geometry;
  const u = union(featureCollection([buf(0, cut, w), tail]));
  // ponytail: overlapping buffers always union to one polygon; MultiPolygon would only occur for disjoint parts
  return u!.geometry as GeoJSON.Polygon;
}

export function landingZone(h: Hole): GeoJSON.LineString | null {
  if (lengthM(h) <= LANDING_M[0]) return null;
  return { type: 'LineString', coordinates: slice(h, LANDING_M[0], Math.min(LANDING_M[1], lengthM(h))) };
}
