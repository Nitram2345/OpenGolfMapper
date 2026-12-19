import { describe, expect, test } from 'vitest';
import area from '@turf/area';
import buffer from '@turf/buffer';
import { lineString } from '@turf/helpers';
import { newProject } from '../project/model';
import { bearingDeg, destination, distM, type LngLat } from '../geo/metric';
import { newHole, setPar, addBend, removeBend } from './model';
import { fairwayPolygon, greenPolygon, landingZone, lengthM, teePoints } from './geometry';

const tee: LngLat = [13.1, 52.37];
test('neues Loch: Par 3, 170 m, Richtung Ost', () => {
  const h = newHole(newProject(), tee, 90);
  expect(h.par).toBe(3); expect(lengthM(h)).toBeCloseTo(170, 0);
  expect(bearingDeg(h.tee, h.green)).toBeCloseTo(90, 0); expect(h.number).toBe(1);
});
test('setPar 4 → 360 m mit Knick bei 220 m, Par 3 → ohne Knick', () => {
  const h4 = setPar(newHole(newProject(), tee, 0), 4);
  expect(lengthM(h4)).toBeCloseTo(360, 0); expect(h4.bends).toHaveLength(1);
  expect(distM(h4.tee, h4.bends[0])).toBeCloseTo(220, 0);
  expect(setPar(h4, 3).bends).toHaveLength(0);
});
test('setPar mit vorhandenem Knick behält Knicke, Länge = Standard', () => {
  const h = { ...setPar(newHole(newProject(), tee, 0), 4) };
  h.bends = [destination(h.tee, 0, 200)]; h.green = destination(h.bends[0], 90, 150);
  const h4 = setPar(h, 4);
  expect(h4.bends).toEqual(h.bends); expect(lengthM(h4)).toBeCloseTo(360, 0);
  expect(bearingDeg(h4.bends[0], h4.green)).toBeCloseTo(90, 0);
});
test('Standard-Par 5: 2 Knicke bei 220/440 m, 500 m; zurück auf Par 4/3', () => {
  const h5 = setPar(newHole(newProject(), tee, 0), 5);
  expect(h5.bends).toHaveLength(2); expect(lengthM(h5)).toBeCloseTo(500, 0);
  expect(distM(h5.bends[0], h5.bends[1])).toBeCloseTo(220, 0);
  expect(setPar(h5, 4).bends).toHaveLength(1); expect(setPar(h5, 3).bends).toHaveLength(0);
});
test('Dogleg: Länge folgt den Knicken', () => {
  const h = { ...setPar(newHole(newProject(), tee, 0), 4) };
  h.bends = [destination(h.tee, 0, 200)]; h.green = destination(h.bends[0], 90, 150);
  expect(lengthM(h)).toBeCloseTo(350, 0);
});
test('addBend teilt längstes Segment, removeBend entfernt', () => {
  const h = addBend(newHole(newProject(), tee, 0));
  expect(h.bends).toHaveLength(1); expect(distM(h.tee, h.bends[0])).toBeCloseTo(85, 0);
  expect(removeBend(h, 0).bends).toHaveLength(0);
});
test('Abschläge Par 4: 0/25/60 m entlang der Linie', () => {
  const pts = teePoints(setPar(newHole(newProject(), tee, 0), 4));
  expect(distM(pts[0], pts[1])).toBeCloseTo(25, 0); expect(distM(pts[0], pts[2])).toBeCloseTo(60, 0);
});
test('Landezone 180–260 m, kurze Bahn ohne', () => {
  const lz = landingZone(setPar(newHole(newProject(), tee, 0), 4))!;
  expect(distM(tee, lz.coordinates[0] as LngLat)).toBeCloseTo(180, 0);
  expect(distM(tee, lz.coordinates[lz.coordinates.length - 1] as LngLat)).toBeCloseTo(260, 0);
  expect(landingZone(newHole(newProject(), tee, 0))).toBeNull();
  expect(landingZone({ ...newHole(newProject(), tee, 0), green: destination(tee, 0, 180) })).toBeNull();
});
test('Fairway verjüngt zum Grün', () => {
  const h = setPar(newHole(newProject(), tee, 0), 4);
  const uniform = area(buffer(lineString([h.tee, ...h.bends, h.green]), 17.5, { units: 'meters' })!);
  expect(area(fairwayPolygon(h))).toBeLessThan(uniform);
});
test('Fairway ungefähr 35 m breit', () => {
  const h = setPar(newHole(newProject(), tee, 0), 4);
  const areaM2 = area(fairwayPolygon(h));
  expect(areaM2).toBeGreaterThan(360 * 28); expect(areaM2).toBeLessThan(360 * 40);
});
test('Grün: Ellipse rx 15 / ry 11, ~ π·15·11 m²', () => {
  expect(area(greenPolygon(newHole(newProject(), tee, 30)))).toBeCloseTo(Math.PI * 15 * 11, -1);
});
