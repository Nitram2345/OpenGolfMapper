import { bearingDeg, destination, distM, type LngLat } from '../geo/metric';
import type { Project } from '../project/model';

export type Par = 3 | 4 | 5;
export interface Hole { id: string; number: number; par: Par; tee: LngLat; bends: LngLat[]; green: LngLat;
  name?: string; signature?: boolean }

export const HOLE_DEFAULTS: { defaultLengthM: Record<Par, number>; bendAtM: number } = {
  defaultLengthM: { 3: 170, 4: 360, 5: 500 },
  bendAtM: 220,
};
const MIN_LAST_SEGMENT_M = 20; // ponytail: keeps green off the last bend when bends already exceed the target length

export function newHole(p: Project, tee: LngLat, bearing: number): Hole {
  const number = Math.max(0, ...(p.holes ?? []).map((h) => h.number)) + 1;
  return { id: crypto.randomUUID(), number, par: 3, tee, bends: [],
    green: destination(tee, bearing, HOLE_DEFAULTS.defaultLengthM[3]) };
}

export function setPar(h: Hole, par: Par): Hole {
  const total = HOLE_DEFAULTS.defaultLengthM[par];
  const dir = bearingDeg(h.tee, h.bends[0] ?? h.green);
  if (par === 3) return { ...h, par, bends: [], green: destination(h.tee, dir, total) };
  if (!h.bends.length) {
    const bend = destination(h.tee, dir, HOLE_DEFAULTS.bendAtM);
    return { ...h, par, bends: [bend], green: destination(bend, dir, total - HOLE_DEFAULTS.bendAtM) };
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
  return { ...h, bends: [...h.bends.slice(0, at), mid, ...h.bends.slice(at)] };
}

export const removeBend = (h: Hole, index: number): Hole => ({ ...h, bends: h.bends.filter((_, i) => i !== index) });

export function moveHoleNumber(holes: Hole[], id: string, dir: -1 | 1): Hole[] {
  const me = holes.find((h) => h.id === id);
  const other = me && holes.find((h) => h.number === me.number + dir);
  if (!me || !other) return holes;
  return holes.map((h) => (h === me ? { ...h, number: other.number } : h === other ? { ...h, number: me.number } : h));
}

export function deleteHole(holes: Hole[], id: string): Hole[] {
  return holes.filter((h) => h.id !== id).sort((a, b) => a.number - b.number).map((h, i) => ({ ...h, number: i + 1 }));
}
