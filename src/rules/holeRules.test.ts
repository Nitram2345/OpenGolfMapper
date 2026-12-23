import { test, expect } from 'vitest';
import { checkHoles } from './holeRules';
import { RULES } from './table';
import { de } from '../i18n/de';
import { destination, distM, type LngLat } from '../geo/metric';
import { pointAtM } from '../holes/geometry';
import { findingKey } from './findings';
import { ruleValue } from './table';
import type { Hole } from '../holes/model';
import type { ExistingFeature } from '../project/model';
import { T, holeAt, withLength, projWith, projWithHoles, publicPathAcross, hedgeAcross, lineAcross, treeAt, buildingAt, feat } from '../test/holes';

test('B3: Par 4 mit 250 m → Hinweis mit ist/soll', () => {
  const f = checkHoles(projWithHoles([withLength(holeAt(T, 0, 4), 250)])).find((x) => x.ruleId === 'B3')!;
  expect(f.severity).toBe('warn'); expect(f.vars).toMatchObject({ ist: 250, soll: '280–430' });
});
test('C6: kreuzende Spiellinien → hart', () => {
  const a = holeAt(T, 0, 4), b = holeAt(destination(T, 45, 150), 270, 4);
  expect(checkHoles(projWithHoles([a, b])).some((x) => x.ruleId === 'C6' && x.severity === 'hard')).toBe(true);
});
test('C1: parallele Bahnen 40 m auseinander → Hinweis, 80 m → keiner; Freizeitplatz 50 m → keiner', () => {
  const a = holeAt(T, 0, 4), c1 = (m: number, courseClass?: 'leisure' | 'champ') =>
    checkHoles({ ...projWithHoles([a, holeAt(destination(T, 90, m), 0, 4)]), courseClass }).some((x) => x.ruleId === 'C1');
  expect(c1(40)).toBe(true);
  expect(c1(80)).toBe(false);
  expect(c1(50, 'leisure')).toBe(false);
  expect(c1(50, 'champ')).toBe(true);
});
test('B14: öffentlicher Weg 20 m vor Abschlag erlaubt, bei 150 m hart', () => {
  const h = holeAt(T, 0, 4);
  expect(checkHoles(projWith([h], [publicPathAcross(h, 20)])).some((x) => x.ruleId === 'B14')).toBe(false);
  expect(checkHoles(projWith([h], [publicPathAcross(h, 150)])).find((x) => x.ruleId === 'B14')?.severity).toBe('hard');
});
test('C19: Grün 4 m neben Einzelbaum → Hinweis', () => {
  const h = holeAt(T, 0, 3);
  expect(checkHoles(projWith([h], [treeAt(destination(h.green, 90, 15 + 4))])).some((x) => x.ruleId === 'C19')).toBe(true);
});
test('B12: Hecke 50 m nach Abschlag → Hinweis, 150 m → keiner', () => {
  const h = holeAt(T, 0, 4);
  expect(checkHoles(projWith([h], [hedgeAcross(h, 50)])).some((x) => x.ruleId === 'B12')).toBe(true);
  expect(checkHoles(projWith([h], [hedgeAcross(h, 150)])).some((x) => x.ruleId === 'B12')).toBe(false);
});
test('C5 / gelöschter Bestand zählt nicht', () => {
  const h = holeAt(T, 0, 4), at = destination(T, 90, 12);
  expect(checkHoles(projWith([h], [buildingAt(at)])).some((x) => x.ruleId === 'C5')).toBe(true);
  expect(checkHoles(projWith([h], [buildingAt(at, 5, { deleted: true })])).some((x) => x.ruleId === 'C5')).toBe(false);
});
const sq = (c: LngLat, d: number) => { const r = [destination(destination(c, 270, d), 180, d), destination(destination(c, 90, d), 180, d),
  destination(destination(c, 90, d), 0, d), destination(destination(c, 270, d), 0, d)]; return [[...r, r[0]]]; };
const siteOf = (d: number) => ({ type: 'Feature' as const, properties: { id: 's' }, geometry: { type: 'Polygon' as const, coordinates: sq(T, d) } });
test('SITE: Grün außerhalb des Geländes → Hinweis am Grün; ohne Gelände keine Prüfung', () => {
  const h = holeAt(T, 0, 3);
  expect(checkHoles({ ...projWith([h]), site: [siteOf(300)] }).some((x) => x.ruleId === 'SITE')).toBe(false);
  const f = checkHoles({ ...projWith([h]), site: [siteOf(165)] }).find((x) => x.ruleId === 'SITE')!;
  expect(f).toBeTruthy(); expect(distM(f.at, h.green)).toBeLessThan(10);
  expect(checkHoles(projWith([h])).some((x) => x.ruleId === 'SITE')).toBe(false);
});
test('SITE: Sperrfläche auf der Spiellinie → Hinweis dort', () => {
  const h = holeAt(T, 0, 4), blocked = feat('blocked', buildingAt(pointAtM(h, 100), 10).geometry);
  const fs = checkHoles({ ...projWith([h], [blocked]), site: [siteOf(500)] }).filter((x) => x.ruleId === 'SITE');
  expect(fs).toHaveLength(1); expect(distM(fs[0].at, pointAtM(h, 100))).toBeLessThan(15);
});
test('Override ändert Grenze', () => {
  const p = { ...projWithHoles([holeAt(T, 0, 4), holeAt(destination(T, 90, 55), 0, 4)]), ruleOverrides: { 'C1.minM': 50 } };
  expect(checkHoles({ ...p, ruleOverrides: {} }).some((x) => x.ruleId === 'C1')).toBe(true);
  expect(checkHoles(p).some((x) => x.ruleId === 'C1')).toBe(false);
});
test('alle Regel-Texte existieren in de.ts', () => {
  for (const r of RULES) for (const k of [r.titleKey, r.reasonKey, r.noteKey, `rule${r.id}Msg`]) if (k) expect(de).toHaveProperty(k);
});
test('Performance: 36 Löcher × 2000 Objekte < 500 ms', () => {
  const holes = Array.from({ length: 36 }, (_, i) => holeAt(destination(destination(T, 90, (i % 6) * 120), 0, Math.floor(i / 6) * 450), 0, 4));
  const ex = Array.from({ length: 2000 }, (_, i) => {
    const c = destination(destination(T, 90, (i % 50) * 15), 0, Math.floor(i / 50) * 40);
    return i % 4 === 0 ? buildingAt(c, 4) : i % 4 === 1 ? treeAt(c)
      : feat('forest', { type: 'Polygon', coordinates: [[c, destination(c, 90, 20), destination(c, 45, 25), c]] });
  });
  const p = projWith(holes, ex);
  const t0 = performance.now(); checkHoles(p); const ms = performance.now() - t0;
  expect(ms).toBeLessThan(500);
});

const E = (h: Hole, d: number) => destination(h.tee, 90, d); // east of the tee
const box = (k: Parameters<typeof feat>[0], c: LngLat) => feat(k, buildingAt(c, 5).geometry);
const vline = (c: LngLat) => feat('power_line', { type: 'LineString', coordinates: [destination(c, 180, 100), destination(c, 0, 40)] }); // near tee only (green circle would be closer otherwise)
const NEAR_CASES: [string, number, (h: Hole, d: number) => ExistingFeature][] = [
  ['C3', 50, (h, d) => buildingAt(destination(pointAtM(h, 220), 90, d + 5))],
  ['C4', 30, (h, d) => buildingAt(destination(pointAtM(h, 100), 90, d + 5))],
  ['C5', 25, (h, d) => buildingAt(E(h, d + 5))],
  ['B4', 25, (h, d) => vline(E(h, d))],
  ['B4', 27, (h, d) => feat('power_mast', { type: 'Point', coordinates: destination(pointAtM(h, 100), 90, d) })],
  ['PWRGREEN', 40, (h, d) => { const c = destination(h.green, 90, 15 + d); return feat('power_line', { type: 'LineString', coordinates: [destination(c, 180, 40), destination(c, 0, 40)] }); }],
  ['PWRGREEN', 40, (h, d) => feat('power_mast', { type: 'Point', coordinates: destination(h.green, 90, 15 + d) })],
  ['PWRLZ', 25, (h, d) => { const c = destination(pointAtM(h, 220), 90, d); return feat('power_line', { type: 'LineString', coordinates: [destination(c, 180, 30), destination(c, 0, 30)] }); }],
  ['C17', 8, (h, d) => box('forest', E(h, d + 5))],
  ['C18', 9, (h, d) => box('hedge', E(h, d + 5))],
  ['C19', 6, (h, d) => treeAt(E(h, d))],
  ['C19', 6, (h, d) => treeAt(destination(h.green, 90, 15 + d))],
  ['C20', 2, (h, d) => box('sand', E(h, d + 5))],
  ['C21', 10, (h, d) => box('ditch', E(h, d + 5))],
];
test.each(NEAR_CASES)('%s: Grenze %i m — knapp drunter Hinweis, knapp drüber keiner', (rule, lim, mk) => {
  const h = holeAt(T, 0, 4);
  expect(checkHoles(projWith([h], [mk(h, lim - 1)])).some((x) => x.ruleId === rule)).toBe(true);
  expect(checkHoles(projWith([h], [mk(h, lim + 1)])).some((x) => x.ruleId === rule)).toBe(false);
});
test('Hochleitung quer über das Fairway (außerhalb Landezone, fern von Abschlag/Grün) → kein Hinweis', () => {
  const h = holeAt(T, 0, 4), c = pointAtM(h, 110);
  const line = feat('power_line', { type: 'LineString', coordinates: [destination(c, 270, 200), destination(c, 90, 200)] });
  expect(checkHoles(projWith([h], [line])).filter((x) => ['B4', 'PWRGREEN', 'PWRLZ'].includes(x.ruleId))).toEqual([]);
});
test('C2: Landezone 69 m von Nachbarbahn → Hinweis, 71 m → keiner', () => {
  const a = holeAt(T, 0, 4);
  expect(checkHoles(projWithHoles([a, holeAt(destination(T, 90, 69), 0, 4)])).some((x) => x.ruleId === 'C2')).toBe(true);
  expect(checkHoles(projWithHoles([a, holeAt(destination(T, 90, 71), 0, 4)])).some((x) => x.ruleId === 'C2')).toBe(false);
});
test('B14 Grenze 30 m, B12 Grenzen 100 m / 30 m vor Grün', () => {
  const h = holeAt(T, 0, 4), has = (r: string, e: ExistingFeature) => checkHoles(projWith([h], [e])).some((x) => x.ruleId === r);
  expect(has('B14', publicPathAcross(h, 29))).toBe(false); expect(has('B14', publicPathAcross(h, 31))).toBe(true);
  expect(has('B12', hedgeAcross(h, 99))).toBe(true); expect(has('B12', hedgeAcross(h, 101))).toBe(false);
  expect(has('B12', hedgeAcross(h, 331))).toBe(true); expect(has('B12', hedgeAcross(h, 329))).toBe(false);
});
test('B12: mehrere Querungen → nächste verletzende wird gemeldet', () => {
  const h = holeAt(T, 0, 4), g = lineAcross(h, 50).coordinates, g2 = lineAcross(h, 340).coordinates;
  const hedge = feat('hedge', { type: 'MultiLineString', coordinates: [g2, g] });
  const f = checkHoles(projWith([h], [hedge])).find((x) => x.ruleId === 'B12')!;
  expect(f.vars.ist).toBe(50);
});
test('ein Finding je (Regel, Loch, Objekt) auch bei mehreren Abschlagspunkten', () => {
  const h = holeAt(T, 0, 4);
  expect(checkHoles(projWith([h], [buildingAt(E(h, 12))])).filter((x) => x.ruleId === 'C5')).toHaveLength(1);
});
test('findingKey sortiert Kopie, ruleValue Standard und Override', () => {
  const ids = ['b', 'a'];
  expect(findingKey('R', ids)).toBe('R:a+b'); expect(ids).toEqual(['b', 'a']);
  const p = projWithHoles([]);
  expect(ruleValue(p, 'C1', 'minM')).toBe(70);
  expect(ruleValue({ ...p, courseClass: 'leisure' }, 'C1', 'minM')).toBe(40);
  expect(ruleValue({ ...p, courseClass: 'leisure', ruleOverrides: { 'C1.minM': 50 } }, 'C1', 'minM')).toBe(50); // override beats class
  expect(ruleValue({ ...p, ruleOverrides: { 'C1.minM': 50 } }, 'C1', 'minM')).toBe(50);
});
test('Prefilter deckt Grünradius und Override ab: C17 bei 120 m Grenze, Wald 110 m vom Grünzentrum', () => {
  const h = holeAt(T, 0, 3), p = projWith([h], [box('forest', destination(h.green, 90, 115))]);
  expect(checkHoles(p).some((x) => x.ruleId === 'C17')).toBe(false);
  expect(checkHoles({ ...p, ruleOverrides: { 'C17.minM': 120 } }).some((x) => x.ruleId === 'C17')).toBe(true);
});
test('B3MAX: harte Höchstlänge, ersetzt gelbes B3 oberhalb', () => {
  const ids = (par: 3 | 4 | 5, m: number) => checkHoles(projWithHoles([withLength(holeAt(T, 0, par), m)])).filter((x) => x.ruleId.startsWith('B3')).map((x) => `${x.ruleId}:${x.severity}`);
  expect(ids(3, 240)).toEqual(['B3MAX:hard']);
  expect(ids(3, 232)).toEqual(['B3:warn']);
  expect(ids(4, 436)).toEqual(['B3MAX:hard']);
  expect(ids(5, 575).includes('B3MAX:hard')).toBe(false);
  const f = checkHoles(projWithHoles([withLength(holeAt(T, 0, 4), 450)])).find((x) => x.ruleId === 'B3MAX')!;
  expect(f.vars).toMatchObject({ ist: 450, soll: 435, usual: '280–430' });
});

import { destination as dest } from '../geo/metric';
const bendHole = (...legs: number[]): Hole => { // tee → bends/green going north, legs in m
  const pts = [T]; for (const l of legs) pts.push(dest(pts[pts.length - 1], 0, l));
  return { id: 'bx', number: 1, par: 5, tee: T, bends: pts.slice(1, -1), green: pts[pts.length - 1] };
};
const bendF = (h: Hole, o = {}) => checkHoles({ ...projWithHoles([h]), ruleOverrides: o }).filter((x) => x.ruleId === 'BEND');
test('BEND: letzter Knick → Grün 201 m Hinweis, 199 m nicht', () => {
  const f = bendF(bendHole(150, 201));
  expect(f).toHaveLength(1); expect(f[0].key).toBe(findingKey('BEND', ['bx', 'g'])); expect(f[0].vars).toMatchObject({ ist: 201, soll: 200 });
  expect(bendF(bendHole(150, 199))).toHaveLength(0);
});
test('BEND: Knick → Knick 221 m Hinweis, 219 m nicht; Override ändert Limit', () => {
  const f = bendF(bendHole(100, 221, 100));
  expect(f.map((x) => x.key)).toEqual([findingKey('BEND', ['bx', 'b1'])]);
  expect(bendF(bendHole(100, 219, 100))).toHaveLength(0);
  expect(bendF(bendHole(100, 221, 100), { 'BEND.betweenMaxM': 230 })).toHaveLength(0);
});
test('BENDCOUNT: Par 3 mit Knick → Hinweis', () => {
  const h = { ...bendHole(100, 100), par: 3 as const };
  expect(checkHoles(projWithHoles([h])).some((x) => x.ruleId === 'BENDCOUNT')).toBe(true);
});

test('Standard-Par 4/5 ohne BEND/BENDCOUNT-Hinweis', async () => {
  const { newHole, setPar } = await import('../holes/model');
  const { newProject } = await import('../project/model');
  for (const par of [4, 5] as const) {
    const h = setPar(newHole(newProject(), T, 0), par);
    expect(checkHoles(projWithHoles([h])).filter((x) => x.ruleId.startsWith('BEND'))).toEqual([]);
  }
});

test('BENDANG: >100° Hinweis, >120° Fehler (ersetzt Hinweis)', () => {
  const ang = (deg: number) => { const b = dest(T, 0, 200);
    const h: Hole = { id: 'ba', number: 1, par: 4, tee: T, bends: [b], green: dest(b, deg, 150) };
    return checkHoles(projWithHoles([h])).filter((x) => x.ruleId.startsWith('BENDANG')).map((x) => `${x.ruleId}:${x.severity}:${x.vars.ist}`); };
  expect(ang(90)).toEqual([]);
  expect(ang(110)).toEqual(['BENDANG:warn:110']);
  expect(ang(-130)).toEqual(['BENDANGMAX:hard:130']);
});
