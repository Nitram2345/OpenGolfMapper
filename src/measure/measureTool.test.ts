import { expect, test } from 'vitest';
import { destination, distM, type LngLat } from '../geo/metric';
import { alongM, climb, measureLabels, profileDistances } from './measureTool';

test('measureLabels', () => {
  const a: LngLat = [13.1, 52.37], b = destination(a, 0, 100), c = destination(b, 90, 50);
  const r = measureLabels([a, b, c]);
  expect(r.segmentsM.map(Math.round)).toEqual([100, 50]); expect(Math.round(r.totalM)).toBe(150);
  expect(measureLabels([a])).toEqual({ segmentsM: [], totalM: 0 });
});

test('climb: Differenz, Anstieg, Abstieg; fehlende Höhe → null', () => {
  expect(climb([38, 51, 45])).toEqual({ diff: 7, up: 13, down: -6 });
  expect(climb([38, null])).toBeNull();
  expect(climb([38])).toBeNull();
});
test('alongM und profileDistances', () => {
  const a: LngLat = [13.1, 52.37], b = destination(a, 0, 100), c = destination(b, 90, 50);
  expect(distM(alongM([a, b, c], 120), destination(b, 90, 20))).toBeLessThan(0.01);
  expect(alongM([a, b, c], 999)).toEqual(c);
  expect(profileDistances(25)).toEqual([0, 10, 20, 25]);
  const long = profileDistances(5000);
  expect(long.length).toBeLessThanOrEqual(201); expect(long[long.length - 1]).toBe(5000);
});
