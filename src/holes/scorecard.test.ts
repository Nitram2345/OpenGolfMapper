import { describe, expect, test } from 'vitest';
import { destination, distM, type LngLat } from '../geo/metric';
import { newProject } from '../project/model';
import { validateProject } from '../project/file';
import { lengthM, teePoints } from './geometry';
import { setPar, type Hole, type Par } from './model';
import { bendDeg, cardRows, strokeIndex, teeLengths } from './scorecard';
import { teeLines } from './holeLayers';
import { applyDrag } from './holeTool';

const O: LngLat = [13.1, 52.37];
const mk = (number: number, par: Par = 4, lenM?: number): Hole => {
  const base: Hole = { id: `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`, number, par: 3, tee: destination(O, 0, number * 500), bends: [], green: O };
  const h = setPar({ ...base, green: destination(base.tee, 90, 170) }, par);
  if (!lenM) return h;
  return { ...h, green: destination(h.bends[0] ?? h.tee, 90, lenM - (h.bends[0] ? 220 : 0)) };
};
const holes = (k: number, f: (i: number) => number = () => 0) =>
  Array.from({ length: k }, (_, i) => { const h = mk(i + 1, 4); return { ...h, green: destination(h.bends[0], 90, 140 + f(i + 1)) }; });
const proj = (hs: Hole[]) => ({ ...newProject(), holes: hs });

describe('strokeIndex', () => {
  test('18 holes: set 1..18, front odd / back even, hardest = 1', () => {
    const hs = holes(18, (i) => i * 3); // hardest = 18? longer = harder → hole 18 on back
    const si = strokeIndex(hs);
    expect(Object.values(si).sort((a, b) => a - b)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1));
    expect(si[hs[17].id]).toBe(1); // hardest on back nine → swapped
    expect(hs.slice(0, 9).every((h) => si[h.id] % 2 === 0)).toBe(true);
    const hs2 = holes(18, (i) => -i * 3); // hardest = hole 1 on front
    const si2 = strokeIndex(hs2);
    expect(si2[hs2[0].id]).toBe(1);
    expect(hs2.slice(0, 9).every((h) => si2[h.id] % 2 === 1)).toBe(true);
    expect(hs2.slice(9).every((h) => si2[h.id] % 2 === 0)).toBe(true);
  });
  test('dogleg raises difficulty', () => {
    const a = holes(2)[0], b = { ...holes(2)[1], bends: [destination(O, 0, 220)], green: destination(destination(O, 0, 220), 90, 140) };
    const bb = { ...b, tee: O, id: 'x', number: 2 }, aa = { ...a, tee: O, bends: [destination(O, 0, 220)], green: destination(destination(O, 0, 220), 0, 140) };
    expect(strokeIndex([aa, bb])[bb.id]).toBe(1);
  });
  test('9 holes: 1..9; other counts: rank', () => {
    expect(Object.values(strokeIndex(holes(9))).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(Object.values(strokeIndex(holes(5, (i) => i))).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('cardRows', () => {
  test('18 holes: Out/In/Gesamt sums', () => {
    const rows = cardRows(proj(holes(18)));
    expect(rows.map((r) => r.label).filter((l) => /\D/.test(l))).toEqual(['Out', 'In', 'Gesamt']);
    const [out, inn, tot] = [rows[9], rows[19], rows[20]];
    expect(out.par).toBe(36); expect(tot.par).toBe(72);
    expect(tot.white).toBe(out.white + inn.white); expect(tot.red).toBe(out.red + inn.red);
    expect(out.white).toBe(rows.slice(0, 9).reduce((s, r) => s + r.white, 0));
  });
  test('27 holes: subtotals per nine', () => {
    const rows = cardRows(proj(holes(27)));
    expect(rows.filter((r) => r.kind === 'sub').map((r) => r.label)).toEqual(['1–9', '10–18', '19–27']);
    expect(rows[rows.length - 1].par).toBe(108);
  });
});

describe('tees', () => {
  test('default: white = lengthM, yellow = white - 25', () => {
    const h = mk(1, 4), l = teeLengths(h);
    expect(l.white).toBeCloseTo(lengthM(h), 5); expect(l.yellow).toBeCloseTo(lengthM(h) - 25, 1); expect(l.red).toBeCloseTo(lengthM(h) - 60, 1);
  });
  test('custom yellow off line: distance to first bend + rest', () => {
    const h = mk(1, 4), y = destination(h.tee, 90, 80);
    const hy = { ...h, tees: { yellow: y } };
    expect(teePoints(hy)[1]).toEqual(y);
    expect(teeLengths(hy).yellow).toBeCloseTo(distM(y, h.bends[0]) + distM(h.bends[0], h.green), 3);
  });
  test('par 3: target is the green', () => {
    expect(teeLengths(mk(1, 3)).yellow).toBeCloseTo(160, 1);
  });
  test('file drops invalid tees', () => {
    const h = mk(1, 4), raw = { schema: 1, id: 'p', name: 'x', site: [], existing: [], holes: [{ ...h, tees: { yellow: [200, 0], red: [13.1, 52.4] } }] };
    expect(validateProject(raw).holes![0].tees).toEqual({ red: [13.1, 52.4] });
    expect(validateProject({ ...raw, holes: [{ ...h, tees: { yellow: [NaN, 0] } }] }).holes![0].tees).toBeUndefined();
  });
});

describe('review follow-ups', () => {
  test('bendDeg wraps around 350 → 10 = 20°', () => {
    const tee: LngLat = [13.1, 52.37], b = destination(tee, 350, 200);
    expect(bendDeg({ ...mk(1, 4), tee, bends: [b], green: destination(b, 10, 150) })).toBeCloseTo(20, 0);
  });
  test('ties are broken by hole number; 9 holes ordered by difficulty', () => {
    const same = holes(9).map((h) => ({ ...h, tee: O, bends: [destination(O, 90, 220)], green: destination(O, 90, 360) })), si = strokeIndex(same);
    expect(same.map((h) => si[h.id])).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const hs = same.map((h, i) => (i === 4 ? { ...h, green: destination(h.bends[0], 90, 190) } : h)), s2 = strokeIndex(hs);
    expect(s2[hs[4].id]).toBe(1); expect(s2[hs[0].id]).toBe(2);
  });
  test('trailing chunk with 1 hole gets no subtotal', () => {
    expect(cardRows(proj(holes(10))).filter((r) => r.kind === 'sub').map((r) => r.label)).toEqual(['1–9']);
  });
  test('teeLines only for tees > 3 m off the play line', () => {
    const h = mk(1, 4);
    expect(teeLines(h)).toHaveLength(0);
    const off = teeLines({ ...h, tees: { yellow: destination(h.tee, 90, 30), red: destination(h.tee, 0, 20) } });
    expect(off).toHaveLength(1); expect(off[0].properties!.color).toBe('#e53935');
  });
  test('applyDrag yellow/red sets custom tee', () => {
    const h = mk(1, 4);
    expect(applyDrag(h, 'yellow', 0, [1, 2]).tees).toEqual({ yellow: [1, 2] });
    expect(applyDrag({ ...h, tees: { yellow: [1, 2] } }, 'red', 0, [3, 4]).tees).toEqual({ yellow: [1, 2], red: [3, 4] });
  });
});
