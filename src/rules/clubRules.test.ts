import { test, expect } from 'vitest';
import { destination, distM, distToPolygonM, type LngLat } from '../geo/metric';
import type { Facility, FacilityKind, Project } from '../project/model';
import { T, holeAt, projWith, projWithHoles, feat } from '../test/holes';
import { checkHoles } from './holeRules';
import { checkClub, rangeTee } from './clubRules';

let n = 0;
const poly = (kind: FacilityKind, ring: LngLat[]): Facility =>
  ({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]]] }, properties: { id: `f${++n}`, kind } });
const clubAt = (c: LngLat, size = 20) => { const h = size / 2;
  const q = (b: number, d: number) => destination(destination(c, b, h), d, h);
  return poly('clubhouse', [q(0, 270), q(0, 90), q(180, 90), q(180, 270)]); };
const rangeRect = (c: LngLat, bearing: number, l: number, w: number) => {
  const e = (a: number, b: number) => destination(destination(c, bearing, a), bearing + 90, b);
  return poly('range', [e(-l / 2, -w / 2), e(l / 2, -w / 2), e(l / 2, w / 2), e(-l / 2, w / 2)]);
};
const withF = (p: Project, ...f: Facility[]): Project => ({ ...p, facilities: f });
// Tee 1 at T; clubhouse (20 m square) whose west edge lies d metres east of T
const clubEast = (d: number) => clubAt(destination(T, 90, d + 10));

test('ohne Clubhaus/Range keine Club-Hinweise', () => expect(checkClub(projWithHoles([holeAt(T, 0, 4)]))).toEqual([]));
test('distToPolygonM: innen 0, außen Randabstand', () => {
  const c = clubAt(T); const r = (c.geometry as GeoJSON.Polygon).coordinates[0] as LngLat[];
  expect(distToPolygonM(T, r)).toBe(0); expect(distToPolygonM(destination(T, 90, 40), r)).toBeCloseTo(30, 0);
});
test('B7: Tee 1 90 m vom Clubhaus → gelb, 120 m → B5 rot statt B7', () => {
  const h = holeAt(T, 0, 4);
  const a = checkClub(withF(projWithHoles([h]), clubEast(90)));
  expect(a.map((x) => [x.ruleId, x.severity, x.messageKey])).toEqual([['B7', 'warn', 'ruleB7Msg']]);
  const b = checkClub(withF(projWithHoles([h]), clubEast(120)));
  expect(b.map((x) => [x.ruleId, x.severity, x.messageKey])).toEqual([['B5', 'hard', 'ruleB5Msg']]);
  expect(checkClub(withF(projWithHoles([h]), clubEast(70)))).toEqual([]);
});
test('C8: 18 Löcher, Grün 9 150 m vom Clubhaus → Hinweis Schleife 1 Ende', () => {
  const hs = Array.from({ length: 18 }, (_, i) => holeAt(i === 9 ? destination(T, 0, 300) : T, 0, 4)); // greens 170 m north of T
  const p = withF(projWithHoles(hs), clubAt(T)); // Tee 1 inside clubhouse; greens ~160 m from the edge
  const c8 = checkClub(p).filter((x) => x.ruleId === 'C8');
  expect(c8.map((x) => x.messageKey)).toContain('ruleC8EndMsg');
  expect(c8.find((x) => x.vars.m === 9)).toBeTruthy(); expect(c8.find((x) => x.vars.m === 18)).toBeTruthy();
  expect(c8.some((x) => x.messageKey === 'ruleC8Msg' && x.vars.m === 1)).toBe(false); // Tee 1 is B7's
  expect(c8.find((x) => x.messageKey === 'ruleC8Msg')).toMatchObject({ vars: { n: 2, m: 10 } }); // loop 2 start, hole 10 tee
  expect(c8.find((x) => x.vars.m === 9)!.vars.n).toBe(1); expect(c8.find((x) => x.vars.m === 18)!.vars.n).toBe(2);
  const h36 = checkClub(withF(projWithHoles(Array.from({ length: 36 }, () => holeAt(T, 0, 4))), clubAt(T))).filter((x) => x.messageKey === 'ruleC8EndMsg');
  expect(h36.map((x) => [x.vars.n, x.vars.m])).toEqual([[1, 9], [2, 18], [3, 27], [4, 36]]);
  const near = projWithHoles([holeAt(T, 0, 4)]);
  expect(checkClub(withF({ ...near, holes: [{ ...near.holes![0], green: destination(T, 0, 60) }] }, clubAt(T))).filter((x) => x.ruleId === 'C8')).toEqual([]);
});
test('B6: Spiellinie 15 m an Range → Hinweis, 25 m → keiner', () => {
  const h = holeAt(T, 0, 4);
  const at = (d: number) => rangeRect(destination(T, 90, d + 35), 0, 260, 70); // west edge d m east of the line
  expect(checkClub(withF(projWithHoles([h]), at(15))).filter((x) => x.ruleId === 'B6')).toHaveLength(1);
  expect(checkClub(withF(projWithHoles([h]), at(25))).filter((x) => x.ruleId === 'B6')).toEqual([]);
});
test('C7: öffentlicher Weg 30 m an Range → Hinweis, privat/gelöscht nicht', () => {
  const rg = rangeRect(T, 0, 260, 70);
  const line = (d: number): GeoJSON.LineString => ({ type: 'LineString', coordinates: [destination(T, 90, 35 + d), destination(destination(T, 90, 35 + d), 0, 100)] });
  const f = (e: ReturnType<typeof feat>[]) => checkClub(withF(projWith([], e), rg)).filter((x) => x.ruleId === 'C7');
  expect(f([feat('path', line(30), { public: true })])).toHaveLength(1);
  expect(f([feat('path', line(50), { public: true })])).toEqual([]);
  expect(f([feat('path', line(30))])).toEqual([]);
  expect(f([feat('path', line(30), { public: true, deleted: true })])).toEqual([]);
});
test('B15: Bahnen 55 m auseinander im 250-m-Radius → kein C1, außerhalb → C1', () => {
  const hs = [holeAt(T, 0, 4), holeAt(destination(T, 90, 55), 0, 4)];
  const c1 = (p: Project) => checkHoles(p).some((x) => x.ruleId === 'C1');
  expect(c1(projWithHoles(hs))).toBe(true);
  expect(c1(withF(projWithHoles(hs), clubAt(destination(T, 0, 100), 20)))).toBe(false);
  expect(c1(withF(projWithHoles(hs), clubAt(destination(T, 0, 600), 20)))).toBe(true);
  const hs2 = [holeAt(T, 0, 4), holeAt(destination(T, 90, 45), 0, 4)];
  expect(c1(withF(projWithHoles(hs2), clubAt(destination(T, 0, 100), 20)))).toBe(true);
});
test('zwei Clubhäuser: nächstes zählt, ein Hinweis', () => {
  const a = checkClub(withF(projWithHoles([holeAt(T, 0, 4)]), clubEast(90), clubAt(destination(T, 270, 500))));
  expect(a).toHaveLength(1); expect(a[0].ruleId).toBe('B7');
  const b = checkClub(withF(projWithHoles([holeAt(T, 0, 4)]), clubEast(500), clubEast(40)));
  expect(b).toEqual([]);
});
test('rangeTee: Mitte der kurzen Seite zum Clubhaus hin', () => {
  const rg = rangeRect(T, 0, 260, 70);
  const south = destination(T, 180, 130), north = destination(T, 0, 130);
  const s = rangeTee(rg, clubAt(destination(T, 180, 200))), nn = rangeTee(rg, clubAt(destination(T, 0, 200)));
  expect(distM(s, south)).toBeLessThan(1); expect(distM(nn, north)).toBeLessThan(1);
});
test('B5: Range-Abschlag zu weit vom Clubhaus → hart, B7 für Paar entfällt', () => {
  const h = holeAt(T, 0, 4);
  const f = checkClub(withF(projWithHoles([h]), clubAt(T), rangeRect(destination(T, 90, 300), 0, 260, 70)));
  expect(f.every((x) => x.ruleId === 'B5' && x.severity === 'hard')).toBe(true);
  expect(f.map((x) => x.messageKey).sort()).toEqual(['ruleB5ClubRangeMsg', 'ruleB5RangeTeeMsg']);
  expect(f.filter((x) => x.ruleId === 'B7' && x.messageKey === 'ruleB7RangeMsg')).toEqual([]);
});
