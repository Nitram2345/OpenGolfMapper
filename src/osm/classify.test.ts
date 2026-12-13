import { expect, test } from 'vitest';
import { classify } from './classify';

test.each([
  [{ building: 'yes' }, 'Polygon', 'building'],
  [{ natural: 'tree' }, 'Point', 'tree'],
  [{ barrier: 'hedge' }, 'LineString', 'hedge'],
  [{ waterway: 'ditch' }, 'LineString', 'ditch'],
  [{ waterway: 'riverbank' }, 'Polygon', 'water'],
  [{ landuse: 'forest' }, 'Polygon', 'forest'],
  [{ golf: 'bunker' }, 'Polygon', 'sand'],
  [{ power: 'tower' }, 'Point', 'power_mast'],
  [{ power: 'line' }, 'LineString', 'power_line'],
  [{ amenity: 'bench' }, 'Point', null],
])('%o → %s', (tags, g, kind) => expect(classify(tags, g as any)?.kind ?? null).toBe(kind));

test('Wege: öffentlich und Breite', () => {
  expect(classify({ highway: 'track', access: 'private' }, 'LineString')).toMatchObject({ public: false, widthM: 3 });
  expect(classify({ highway: 'residential' }, 'LineString')).toMatchObject({ public: true, widthM: 6 });
  expect(classify({ highway: 'path', width: '2.5' }, 'LineString')).toMatchObject({ widthM: 2.5 });
});
