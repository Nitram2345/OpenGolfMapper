import { expect, test } from 'vitest';
import { destination, type LngLat } from '../geo/metric';
import { lengthM, pointAtM } from '../holes/geometry';
import { de } from '../i18n/de';
import { computeScore } from '../score/score';
import { DETECTORS, detectFeatures, type FeatureId } from './detect';
import { T, buildingAt, feat, hedgeAcross, holeAt, lineAcross, projWith, treeAt } from '../test/holes';
import type { Hole } from '../holes/model';
import type { ExistingFeature } from '../project/model';

const ids = (h: Hole, ex: ExistingFeature[]) => detectFeatures(projWith([h], ex))[h.id] ?? [];
const has = (f: FeatureId, h: Hole, ex: ExistingFeature[]) => ids(h, ex).includes(f);
const box = (k: Parameters<typeof feat>[0], c: LngLat, half = 5) => feat(k, buildingAt(c, half).geometry);
const waterAcross = (h: Hole, m: number) => feat('water', lineAcross(h, m));

test('alle Merkmal-Labels existieren in de.ts', () => { for (const d of DETECTORS) expect(de).toHaveProperty(d.labelKey); });

test('clearing: Par 3 im Wald ja, Par 4 / offenes Gelände nein', () => {
  const h3 = holeAt(T, 0, 3), h4 = holeAt(T, 0, 4);
  const forest = [box('forest', pointAtM(h3, 85), 90)];
  expect(has('clearing', h3, forest)).toBe(true);
  expect(has('clearing', h3, [])).toBe(false);
  expect(has('clearing', h4, [box('forest', pointAtM(h4, 85), 90)])).toBe(false);
});
test('overWater: Wasser mittig ja, direkt vorm Grün nein', () => {
  const h = holeAt(T, 0, 4);
  expect(has('overWater', h, [waterAcross(h, 80)])).toBe(true);
  expect(has('overWater', h, [waterAcross(h, lengthM(h) - 10)])).toBe(false);
});
test('greenWater: Grenze 15 m Abstand zum Grünrand (±2 m)', () => {
  const h = holeAt(T, 0, 3), at = (gap: number) => [box('water', destination(h.green, 90, 15 + gap + 5))];
  expect(has('greenWater', h, at(13))).toBe(true);
  expect(has('greenWater', h, at(17))).toBe(false);
});
test('doglegTrees: Knick 45° mit Baum im Dreieck ja, gerade / ohne Baum nein', () => {
  const s = holeAt(T, 0, 4), bend = pointAtM(s, 150);
  const h: Hole = { ...s, bends: [bend], green: destination(bend, 45, 150) };
  const inTri = treeAt(destination(bend, 110, 30));
  expect(has('doglegTrees', h, [inTri])).toBe(true);
  expect(has('doglegTrees', h, [])).toBe(false);
  expect(has('doglegTrees', h, [treeAt(destination(bend, 225, 80))])).toBe(false);
  const straight: Hole = { ...s, bends: [bend] };
  expect(has('doglegTrees', straight, [treeAt(destination(bend, 0, 50))])).toBe(false);
});
test('overHedge: Hecke quert ja, daneben nein', () => {
  const h = holeAt(T, 0, 4);
  expect(has('overHedge', h, [hedgeAcross(h, 150)])).toBe(true);
  expect(has('overHedge', h, [feat('hedge', { type: 'LineString', coordinates: [destination(T, 90, 60), destination(T, 90, 160)] })])).toBe(false);
});
test('sandBunker: Grenze 40 m Abstand zum Grünrand (±2 m); Landezone ja', () => {
  const h = holeAt(T, 0, 4), at = (gap: number) => [box('sand', destination(h.green, 90, 15 + gap + 5))];
  expect(has('sandBunker', h, at(38))).toBe(true);
  expect(has('sandBunker', h, at(42))).toBe(false);
  expect(has('sandBunker', h, [box('sand', destination(pointAtM(h, 220), 90, 10))])).toBe(true);
});
test('clearing: kleiner Wald (<50 %) nein, Baumreihen beidseitig ja', () => {
  const h = holeAt(T, 0, 3);
  expect(has('clearing', h, [box('forest', pointAtM(h, 85), 10)])).toBe(false);
  const row = (side: number) => feat('tree_row', { type: 'LineString', coordinates: [destination(destination(T, 90, side * 32.5), 180, 30), destination(destination(T, 90, side * 32.5), 0, 200)] });
  expect(has('clearing', h, [row(1), row(-1)])).toBe(true);
  expect(has('clearing', h, [row(1)])).toBe(false);
});
test('gelöschter Bestand wird ignoriert', () => {
  const h = holeAt(T, 0, 4);
  expect(has('overHedge', h, [feat('hedge', lineAcross(h, 150), { deleted: true })])).toBe(false);
});
test('Performance: 36 Löcher × 2000 Objekte < 300 ms (alle Detektoren aktiv)', () => {
  const holes = Array.from({ length: 36 }, (_, i) => {
    const s = holeAt(destination(destination(T, 90, (i % 6) * 120), 0, Math.floor(i / 6) * 450), 0, ([3, 4, 5] as const)[i % 3]);
    if (s.par === 3) return s;
    const b = pointAtM(s, 150);
    return { ...s, bends: [b], green: destination(b, 20, 150) };
  });
  const sq = (c: LngLat, d: number): GeoJSON.Polygon => ({ type: 'Polygon', coordinates: [[destination(c, 225, d), destination(c, 135, d), destination(c, 45, d), destination(c, 315, d), destination(c, 225, d)]] });
  const ex = Array.from({ length: 2000 }, (_, i) => {
    const c = destination(destination(T, 90, (i % 50) * 15), 0, Math.floor(i / 50) * 40);
    switch (i % 8) {
      case 0: return buildingAt(c, 4);
      case 1: return treeAt(c);
      case 2: return feat('forest', sq(c, 60));
      case 3: return feat('water', sq(c, 15));
      case 4: return feat('sand', sq(c, 6));
      case 5: return feat('hedge', { type: 'LineString', coordinates: [c, destination(c, 70, 80)] });
      case 6: return feat('tree_row', { type: 'LineString', coordinates: [c, destination(c, 0, 90)] });
      default: return feat('forest', { type: 'Polygon', coordinates: [[c, destination(c, 90, 20), destination(c, 45, 25), c]] });
    }
  });
  const p = projWith(holes, ex);
  const t0 = performance.now(); const r = detectFeatures(p); const ms = performance.now() - t0;
  console.log(`detectFeatures perf: ${ms.toFixed(1)} ms`);
  expect(new Set(Object.values(r).flat()).size).toBeGreaterThanOrEqual(4); // detectors really ran
  expect(ms).toBeLessThan(300);
  const t1 = performance.now(); computeScore(p); const sms = performance.now() - t1;
  console.log(`computeScore perf: ${sms.toFixed(1)} ms`);
  expect(sms).toBeLessThan(300);
});
