import { expect, test } from 'vitest';
import { newProject } from '../project/model';
import { feat, square } from '../test/geo';
import { osmHouseEdited, osmHouseNew, osmHouseOld, userTree } from '../test/fixtures';
import { buildOverpassQuery, loadExisting, mergeExisting } from './overpass';
import { siteAreaHa } from '../site/check';

test('Query mit 100 m Rand', () => {
  const q = buildOverpassQuery([feat(square(13.0, 52.0, 0.01))]);
  expect(q).toContain('[out:json][timeout:60]');
  const [s, , n] = q.match(/\(([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)\)/)!.slice(1).map(Number);
  expect(s).toBeLessThan(52.0 - 0.0008);
  expect(n).toBeGreaterThan(52.01 + 0.0008);
});

const site = [feat(square(13, 52, 0.01))];
test.each([[429, 'rate_limited'], [504, 'timeout'], [500, 'bad_response']])('HTTP %i → %s', async (status, kind) => {
  const f = async () => new Response('', { status });
  await expect(loadExisting(site, f as any)).rejects.toMatchObject({ kind });
});
test('Netzwerkfehler → network', async () => {
  const f = async () => { throw new TypeError('x'); };
  await expect(loadExisting(site, f as any)).rejects.toMatchObject({ kind: 'network' });
});
test('Antwort wird klassifiziert, Unbekanntes verworfen, ID deterministisch', async () => {
  const body = { elements: [
    { type: 'node', id: 1, lat: 52, lon: 13, tags: { natural: 'tree' } },
    { type: 'node', id: 2, lat: 52, lon: 13, tags: { amenity: 'bench' } },
  ] };
  const f = async () => new Response(JSON.stringify(body));
  const r = await loadExisting(site, f as any);
  expect(r).toHaveLength(1);
  expect(r[0].properties).toMatchObject({ id: 'osm:node/1', kind: 'tree', source: 'osm' });
});

test('mergeExisting behält Nutzerobjekte', () => {
  const p = { ...newProject(), existing: [userTree, osmHouseOld, osmHouseEdited] };
  const m = mergeExisting(p, [osmHouseNew]);
  expect(m.existing.map((f) => f.properties.id).sort())
    .toEqual([userTree.properties.id, osmHouseEdited.properties.id, osmHouseNew.properties.id].sort());
  expect(m.existingLoadedAt).toBeTruthy();
});

test('siteAreaHa vereinigt Überlappung', () => {
  const one = siteAreaHa([feat(square(13, 52, 0.01), 'a')]);
  expect(siteAreaHa([feat(square(13, 52, 0.01), 'a'), feat(square(13, 52, 0.01), 'b')])).toBeCloseTo(one, 3);
  expect(one).toBeGreaterThan(60); expect(one).toBeLessThan(80);
});
