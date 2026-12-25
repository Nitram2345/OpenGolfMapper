import { expect, test } from 'vitest';
import { bilinear, terrarium, tileXY } from './elevation';

test('Terrarium-Dekodierung und Kachel-Koordinaten', () => {
  expect(terrarium(128, 0, 0)).toBe(0); // sea level
  expect(terrarium(128, 100, 128)).toBe(100.5);
  expect(tileXY([0, 0], 1)).toEqual([1, 1]);
  const [x, y] = tileXY([13.1, 52.37], 15);
  expect([Math.floor(x), Math.floor(y)]).toEqual([17576, 10768]); // cross-checked: asinh(tan(lat)) form
});

test('bilinear: Ecken exakt, Mitte = Mittelwert, linear entlang einer Kante', () => {
  const h = [10, 20, 30, 40];
  expect(bilinear(h, 0, 0)).toBe(10); expect(bilinear(h, 1, 1)).toBe(40);
  expect(bilinear(h, 0.5, 0.5)).toBe(25); expect(bilinear(h, 0.25, 0)).toBe(12.5);
});
