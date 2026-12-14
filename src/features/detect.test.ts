import { expect, test } from 'vitest';
import { destination, type LngLat } from '../geo/metric';
import { lengthM, pointAtM } from '../holes/geometry';
import { de } from '../i18n/de';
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
test('greenWater: Wasser 20 m vom Grünrand ja, 40 m nein', () => {
  const h = holeAt(T, 0, 3);
  expect(has('greenWater', h, [box('water', destination(h.green, 90, 15 + 10 + 5))])).toBe(true);
  expect(has('greenWater', h, [box('water', destination(h.green, 90, 15 + 30 + 5))])).toBe(false);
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
test('sandBunker: Sand 30 m vom Grünrand ja, 60 m nein; in Landezone ja', () => {
  const h = holeAt(T, 0, 4);
  expect(has('sandBunker', h, [box('sand', destination(h.green, 90, 15 + 30 + 5))])).toBe(true);
  expect(has('sandBunker', h, [box('sand', destination(h.green, 90, 15 + 60 + 5))])).toBe(false);
  expect(has('sandBunker', h, [box('sand', destination(pointAtM(h, 220), 90, 10))])).toBe(true);
});
test('gelöschter Bestand wird ignoriert', () => {
  const h = holeAt(T, 0, 4);
  expect(has('overHedge', h, [feat('hedge', lineAcross(h, 150), { deleted: true })])).toBe(false);
});
test('Performance: 36 Löcher × 2000 Objekte < 300 ms', () => {
  const holes = Array.from({ length: 36 }, (_, i) => holeAt(destination(destination(T, 90, (i % 6) * 120), 0, Math.floor(i / 6) * 450), 0, 4));
  const ex = Array.from({ length: 2000 }, (_, i) => {
    const c = destination(destination(T, 90, (i % 50) * 15), 0, Math.floor(i / 50) * 40);
    return i % 4 === 0 ? buildingAt(c, 4) : i % 4 === 1 ? treeAt(c)
      : feat('forest', { type: 'Polygon', coordinates: [[c, destination(c, 90, 20), destination(c, 45, 25), c]] });
  });
  const p = projWith(holes, ex);
  const t0 = performance.now(); detectFeatures(p); const ms = performance.now() - t0;
  console.log(`detectFeatures perf: ${ms.toFixed(1)} ms`);
  expect(ms).toBeLessThan(300);
});
