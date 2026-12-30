import { expect, test } from 'vitest';
import { encode, upscale } from './demTiles';
import { terrarium } from './elevation';

const dec = (px: Uint8ClampedArray, i: number) => terrarium(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);

test('encode ist die Umkehrung von terrarium (auf 1/256 m)', () => {
  const px = new Uint8ClampedArray(4);
  for (const h of [0, 427.3, -12.75, 2962.5]) { encode(px, 0, h); expect(dec(px, 0)).toBeCloseTo(h, 2); }
});

test('upscale: Ausschnitt einer gröberen Kachel, Höhen linear interpoliert statt RGB-Bytes', () => {
  const S = 4, a = new Uint8ClampedArray(S * S * 4);
  for (let r = 0; r < S; r++) for (let c = 0; c < S; c++) encode(a, (r * S + c) * 4, 250 + c * 10); // 250..280 nach Osten, über eine Byte-Grenze (256)
  const rt = upscale({ px: a, size: S }, 1, 1, 0); // rechte obere Viertel-Kachel (Spalten 2..3 der groben Kachel)
  const row = [0, 1, 2, 3].map((c) => dec(rt, c));
  expect(row[0]).toBeCloseTo(267.5, 1); // Mitte zwischen Spalte 1 (260) und 2 (270), ein Viertel Richtung 2
  expect(row[1]).toBeCloseTo(272.5, 1);
  expect(row[3]).toBeCloseTo(280, 1); // Rand: bleibt bei der letzten Spalte
  for (let c = 1; c < 4; c++) expect(row[c]).toBeGreaterThanOrEqual(row[c - 1]); // monoton, keine Byte-Sprünge
});
