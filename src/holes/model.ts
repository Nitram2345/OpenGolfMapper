import { bearingDeg, destination, distM, type LngLat } from '../geo/metric';
import { HOLE, HOLE_NUMBER_MAX } from '../config';
import type { Project } from '../project/model';

export type Par = 3 | 4 | 5;
export type HazardKind = 'bunker' | 'pond';
/** Planned bunker/pond of a hole: open ring of corners (preset 7, each draggable). */
export interface Hazard { id: string; kind: HazardKind; ring: LngLat[] }
export interface Hole { id: string; number: number; par: Par; tee: LngLat; bends: LngLat[]; green: LngLat;
  name?: string; signature?: boolean; shaped?: boolean; tees?: { yellow?: LngLat; red?: LngLat };
  fairwayM?: number; hazards?: Hazard[] }

export const HOLE_DEFAULTS = HOLE;
const MIN_LAST_SEGMENT_M = HOLE.minLastSegmentM; // keeps green off the last bend when bends already exceed the target length

export function newHole(p: Project, tee: LngLat, bearing: number): Hole {
  const used = new Set((p.holes ?? []).map((h) => h.number));
  let number = 1;
  while (used.has(number)) number++; // smallest free: filler holes fill the gaps
  return { id: crypto.randomUUID(), number, par: 3, tee, bends: [],
    green: destination(tee, bearing, HOLE_DEFAULTS.defaultLengthM[3]) };
}

export function setPar(h: Hole, par: Par): Hole {
  if (h.shaped) return { ...h, par }; // user edited the geometry: keep it
  const total = HOLE_DEFAULTS.defaultLengthM[par], n = HOLE.maxBends[par];
  if (!n || h.bends.length !== n) { // untouched: straight default, par's bends every bendAtM (par 5: 220/440, green 500)
    const dir = bearingDeg(h.tee, h.bends[0] ?? h.green);
    const bends = Array.from({ length: n }, (_, i) => destination(h.tee, dir, HOLE.bendAtM * (i + 1)));
    return { ...h, par, bends, green: destination(h.tee, dir, total) };
  }
  const pts = [h.tee, ...h.bends];
  const used = pts.slice(1).reduce((s, p, i) => s + distM(pts[i], p), 0);
  const last = h.bends[h.bends.length - 1];
  const lastDir = bearingDeg(pts[pts.length - 2], last);
  const gDir = distM(last, h.green) > 0 ? bearingDeg(last, h.green) : lastDir;
  return { ...h, par, green: destination(last, gDir, Math.max(total - used, MIN_LAST_SEGMENT_M)) };
}

export function addBend(h: Hole): Hole {
  const pts = [h.tee, ...h.bends, h.green];
  let at = 0, best = -1;
  for (let i = 0; i + 1 < pts.length; i++) {
    const d = distM(pts[i], pts[i + 1]);
    if (d > best) { best = d; at = i; }
  }
  const mid: LngLat = [(pts[at][0] + pts[at + 1][0]) / 2, (pts[at][1] + pts[at + 1][1]) / 2];
  return { ...h, shaped: true, bends: [...h.bends.slice(0, at), mid, ...h.bends.slice(at)] };
}

const PARS: Par[] = [3, 4, 5];
export const canAddBend = (h: Hole): boolean => h.bends.length < HOLE.maxBends[5];
/** Par fits the bend count (a par 3 cannot have bends). */
export const parAllowed = (h: Hole, par: Par): boolean => !h.shaped || HOLE.maxBends[par] >= h.bends.length; // untouched holes reshape
/** Adds a bend; raises par (number only, geometry stays) to the smallest par that allows the new bend count. */
export function addBendAuto(h: Hole): Hole {
  if (!canAddBend(h)) return h;
  const g = addBend(h);
  const par = PARS.find((q) => HOLE.maxBends[q] >= g.bends.length)!;
  return par > g.par ? { ...g, par } : g;
}

export const removeBend = (h: Hole, index: number): Hole => ({ ...h, shaped: true, bends: h.bends.filter((_, i) => i !== index) });

/** Free number: just set. Taken by another hole: swap. Invalid: unchanged. */
export function setHoleNumber(holes: Hole[], id: string, n: number): Hole[] {
  const me = holes.find((h) => h.id === id);
  if (!me || !Number.isInteger(n) || n < 1 || n > HOLE_NUMBER_MAX || n === me.number) return holes;
  const other = holes.find((h) => h.number === n);
  return holes.map((h) => (h === me ? { ...h, number: n } : h === other ? { ...h, number: me.number } : h));
}

export function moveHoleNumber(holes: Hole[], id: string, dir: -1 | 1): Hole[] {
  const me = holes.find((h) => h.id === id);
  return me ? setHoleNumber(holes, id, me.number + dir) : holes;
}

// numbers are deliberate (signature holes first): no renumbering on delete
export const deleteHole = (holes: Hole[], id: string): Hole[] => holes.filter((h) => h.id !== id);
