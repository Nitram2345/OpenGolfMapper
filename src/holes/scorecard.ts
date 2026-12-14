import { bearingDeg, distM } from '../geo/metric';
import { HOLE, SCORECARD } from '../config';
import { t } from '../i18n/de';
import type { Project } from '../project/model';
import { lengthM, teePoints } from './geometry';
import type { Hole } from './model';

/** Sum of absolute direction changes at the bends (degrees). */
export function bendDeg(h: Hole): number {
  const p = [h.tee, ...h.bends, h.green];
  let s = 0;
  for (let i = 1; i + 1 < p.length; i++) {
    const d = Math.abs(bearingDeg(p[i], p[i + 1]) - bearingDeg(p[i - 1], p[i])) % 360;
    s += d > 180 ? 360 - d : d;
  }
  return s;
}

const difficulty = (h: Hole) => lengthM(h) / HOLE.defaultLengthM[h.par] + SCORECARD.doglegWeight * (bendDeg(h) / 90);
const byDifficulty = (hs: Hole[]) => {
  const d = new Map(hs.map((h) => [h.id, difficulty(h)]));
  return [...hs].sort((a, b) => d.get(b.id)! - d.get(a.id)! || a.number - b.number);
};

/** Hcp (stroke index) per hole id. 18 holes: odd/even alternation by nine, hardest hole = 1. */
export function strokeIndex(holes: Hole[]): Record<string, number> {
  const hs = [...holes].sort((a, b) => a.number - b.number), out: Record<string, number> = {};
  const rank = (list: Hole[], start: number, step: number) => byDifficulty(list).forEach((h, i) => { out[h.id] = start + i * step; });
  if (hs.length !== 18) { rank(hs, 1, 1); return out; }
  const front = hs.slice(0, 9), back = hs.slice(9);
  const backHardest = !front.includes(byDifficulty(hs)[0]);
  rank(front, backHardest ? 2 : 1, 2); rank(back, backHardest ? 1 : 2, 2);
  return out;
}

/** Length per tee: tee → first bend (landing zone) or green, plus the rest of the play line (straight-line approximation). */

export function teeLengths(h: Hole): { white: number; yellow: number; red: number } {
  const target = h.bends[0] ?? h.green, rest = lengthM(h) - distM(h.tee, target);
  const [white, yellow, red] = teePoints(h).map((q) => distM(q, target) + rest);
  return { white, yellow, red };
}

export interface CardRow { kind: 'hole' | 'sub' | 'total'; label: string; name?: string; par: number; white: number; yellow: number; red: number; hcp?: number }

export function cardRows(p: Project): CardRow[] {
  const hs = [...(p.holes ?? [])].sort((a, b) => a.number - b.number), idx = strokeIndex(hs);
  const rows: CardRow[] = [], sum = (list: CardRow[], kind: CardRow['kind'], label: string): CardRow => ({
    kind, label, par: list.reduce((s, r) => s + r.par, 0), white: list.reduce((s, r) => s + r.white, 0),
    yellow: list.reduce((s, r) => s + r.yellow, 0), red: list.reduce((s, r) => s + r.red, 0) });
  const holeRows = hs.map((h): CardRow => {
    const l = teeLengths(h);
    return { kind: 'hole', label: String(h.number), name: h.name, par: h.par, white: Math.round(l.white), yellow: Math.round(l.yellow), red: Math.round(l.red), hcp: idx[h.id] };
  });
  for (let i = 0; i < holeRows.length; i += 9) {
    const chunk = holeRows.slice(i, i + 9);
    rows.push(...chunk);
    if (holeRows.length > 9 && chunk.length >= 2) rows.push(sum(chunk, 'sub', holeRows.length === 18 ? t(i === 0 ? 'cardOut' : 'cardIn') : `${i + 1}–${i + chunk.length}`));
  }
  if (holeRows.length) rows.push(sum(holeRows, 'total', t('cardTotal')));
  return rows;
}
