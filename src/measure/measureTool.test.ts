import { expect, test } from 'vitest';
import { destination, type LngLat } from '../geo/metric';
import { measureLabels } from './measureTool';

test('measureLabels', () => {
  const a: LngLat = [13.1, 52.37], b = destination(a, 0, 100), c = destination(b, 90, 50);
  const r = measureLabels([a, b, c]);
  expect(r.segmentsM.map(Math.round)).toEqual([100, 50]); expect(Math.round(r.totalM)).toBe(150);
  expect(measureLabels([a])).toEqual({ segmentsM: [], totalM: 0 });
});
