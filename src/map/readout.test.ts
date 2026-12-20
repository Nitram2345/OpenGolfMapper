import { expect, test } from 'vitest';
import { drawingSegment } from './readout';

test('drawingSegment: letzter fester Punkt → Cursor', () => {
  expect(drawingSegment({ type: 'Polygon', coordinates: [[[0, 0], [1, 1], [1, 1], [0, 0]]] })).toEqual([[0, 0], [1, 1]]);
  expect(drawingSegment({ type: 'Polygon', coordinates: [[[0, 0], [2, 0], [1, 1], [0, 0]]] })).toEqual([[2, 0], [1, 1]]);
  expect(drawingSegment({ type: 'LineString', coordinates: [[0, 0], [3, 3]] })).toEqual([[0, 0], [3, 3]]);
  expect(drawingSegment({ type: 'LineString', coordinates: [[5, 5], [5, 5]] })).toBeNull();
});