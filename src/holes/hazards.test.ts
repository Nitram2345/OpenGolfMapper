import area from '@turf/area';
import { describe, expect, test } from 'vitest';
import { destination, distM } from '../geo/metric';
import { detectFeatures } from '../features/detect';
import { validateProject } from '../project/file';
import { T, holeAt, projWith } from '../test/holes';
import { fairwayPolygon } from './geometry';
import { addHazard, kidney, moveCorner, moveHazard } from './hazards';
import { profileSvg } from './holeCard';
import { safetyZones } from './holeLayers';

describe('hazards', () => {
  const h = holeAt(T, 0, 3); // straight north, green 170 m
  const c = destination(T, 90, 30); // 30 m east of the tee, beside the line

  test('kidney: 7 corners, dent corner faces the play line and sits inside the oval', () => {
    const r = kidney(h, c, 'bunker', 1);
    expect(r).toHaveLength(7);
    const d = r.map((p) => distM(p, c));
    expect(d[0]).toBeLessThan(Math.min(...d.slice(1)));
    expect(r[0][0]).toBeLessThan(c[0]); // west of the centre = towards the line
    expect(distM(kidney(h, c, 'pond', 2)[3], c)).toBeGreaterThan(distM(r[3], c)); // larger preset
  });

  test('moveCorner moves one corner, moveHazard shifts all', () => {
    const g = addHazard(h, 'bunker', c, 0), r = g.hazards![0].ring, to = destination(c, 0, 50);
    const m = moveCorner(g, 0, 2, to).hazards![0].ring;
    expect(m[2]).toEqual(to); expect(m[3]).toEqual(r[3]);
    const s = moveHazard(g, 0, to).hazards![0].ring;
    expect(s[0]).toEqual(to);
    expect(distM(s[0], s[4])).toBeCloseTo(distM(r[0], r[4]), 3);
  });

  test('planned bunker at the green counts as sand bunker feature', () => {
    const g = addHazard(h, 'bunker', destination(h.green, 90, 20), 1);
    expect(detectFeatures(projWith([h]))[h.id]).not.toContain('sandBunker');
    expect(detectFeatures(projWith([g]))[g.id]).toContain('sandBunker');
  });

  test('file keeps valid hazards and fairway width, drops junk', () => {
    const g = { ...addHazard(h, 'pond', c, 1), id: '11111111-1111-4111-8111-111111111111', fairwayM: 45 };
    const raw = { schema: 1, id: 'p', name: 'x', site: [], existing: [], holes: [g] };
    const out = validateProject(raw).holes![0];
    expect(out.hazards).toEqual(g.hazards); expect(out.fairwayM).toBe(45);
    const bad = validateProject({ ...raw, holes: [{ ...g, fairwayM: 500, hazards: [{ id: 'x', kind: 'lava', ring: [] }] }] }).holes![0];
    expect(bad.fairwayM).toBeUndefined(); expect(bad.hazards).toBeUndefined();
  });
});

test('fairway width per hole changes the fairway area', () => {
  const h = holeAt(T, 0, 4);
  expect(area(fairwayPolygon({ ...h, fairwayM: 50 }))).toBeGreaterThan(area(fairwayPolygon(h)) * 1.2);
});

test('safety zone: corridor half of C1 each side, landing ring only with a landing zone', () => {
  const h4 = holeAt(T, 0, 4), z = safetyZones(h4, 70, 70);
  expect(z.map((f) => f.properties!.kind)).toEqual(['line', 'lz']);
  expect(area(z[0])).toBeCloseTo(360 * 70 + Math.PI * 35 * 35, -3); // band + round caps
  expect(safetyZones(holeAt(T, 0, 3), 70, 70)).toHaveLength(1);
});

test('profileSvg: polyline through all samples, landing zone shaded', () => {
  const s = profileSvg([0, 10, 20], [30, 35, 32], [10], [5, 15]);
  expect(s.match(/<polyline points="([^"]+)"/)![1].split(' ')).toHaveLength(3);
  expect(s).toContain('<rect');
  expect(profileSvg([0, 10], [30, 30], [], null)).not.toContain('<rect');
});
