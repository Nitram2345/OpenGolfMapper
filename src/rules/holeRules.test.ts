import { test, expect } from 'vitest';
import { checkHoles } from './holeRules';
import { RULES } from './table';
import { de } from '../i18n/de';
import { destination } from '../geo/metric';
import { T, holeAt, withLength, projWith, projWithHoles, publicPathAcross, hedgeAcross, treeAt, buildingAt, feat } from '../test/holes';

test('B3: Par 4 mit 250 m → Hinweis mit ist/soll', () => {
  const f = checkHoles(projWithHoles([withLength(holeAt(T, 0, 4), 250)])).find((x) => x.ruleId === 'B3')!;
  expect(f.severity).toBe('warn'); expect(f.vars).toMatchObject({ ist: 250, soll: '280–430' });
});
test('C6: kreuzende Spiellinien → hart', () => {
  const a = holeAt(T, 0, 4), b = holeAt(destination(T, 45, 150), 270, 4);
  expect(checkHoles(projWithHoles([a, b])).some((x) => x.ruleId === 'C6' && x.severity === 'hard')).toBe(true);
});
test('C1: parallele Bahnen 40 m auseinander → Hinweis, 70 m → keiner', () => {
  const a = holeAt(T, 0, 4);
  expect(checkHoles(projWithHoles([a, holeAt(destination(T, 90, 40), 0, 4)])).some((x) => x.ruleId === 'C1')).toBe(true);
  expect(checkHoles(projWithHoles([a, holeAt(destination(T, 90, 70), 0, 4)])).some((x) => x.ruleId === 'C1')).toBe(false);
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
test('SITE: Grün außerhalb des Geländes → Hinweis; ohne Gelände keine Prüfung', () => {
  const h = holeAt(T, 0, 3);
  const sq = (c: [number, number], d: number) => [[destination(destination(c, 270, d), 180, d), destination(destination(c, 90, d), 180, d),
    destination(destination(c, 90, d), 0, d), destination(destination(c, 270, d), 0, d)]].map((r) => [...r, r[0]]);
  const site = (d: number) => ({ type: 'Feature' as const, properties: { id: 's' }, geometry: { type: 'Polygon' as const, coordinates: sq(destination(T, 0, 85), d) } });
  expect(checkHoles({ ...projWith([h]), site: [site(300)] }).some((x) => x.ruleId === 'SITE')).toBe(false);
  expect(checkHoles({ ...projWith([h]), site: [site(60)] }).some((x) => x.ruleId === 'SITE')).toBe(true);
  expect(checkHoles(projWith([h])).some((x) => x.ruleId === 'SITE')).toBe(false);
});
test('Override ändert Grenze', () => {
  const p = { ...projWithHoles([holeAt(T, 0, 4), holeAt(destination(T, 90, 55), 0, 4)]), ruleOverrides: { 'C1.minM': 50 } };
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
  console.log('perf ms', ms);
  expect(ms).toBeLessThan(500);
});
