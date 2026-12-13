import { expect, test, vi } from 'vitest';
import { newProject } from '../project/model';
import { feat, square } from '../test/geo';
import { osmHouseEdited, osmHouseNew, osmHouseOld, userTree } from '../test/fixtures';
import { buildOverpassQuery, loadExisting, mergeExisting, queryBboxHa, MAX_LOAD_HA, OVERPASS_ENDPOINTS } from './overpass';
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

const okBody = JSON.stringify({ elements: [] });
test('Fallback auf 2. Endpunkt bei 429', async () => {
  const urls: string[] = [];
  const f = async (u: string) => { urls.push(u); return urls.length === 1 ? new Response('', { status: 429 }) : new Response(okBody); };
  await loadExisting(site, f as any);
  expect(urls).toEqual(OVERPASS_ENDPOINTS.slice(0, 2));
});
test('Alle Endpunkte scheitern → letzter Fehler', async () => {
  let n = 0;
  const f = async () => (++n < OVERPASS_ENDPOINTS.length ? new Response('', { status: 429 }) : new Response('', { status: 504 }));
  await expect(loadExisting(site, f as any)).rejects.toMatchObject({ kind: 'timeout' });
  expect(n).toBe(OVERPASS_ENDPOINTS.length);
});
test('Eigene URL wird zuerst versucht', async () => {
  const urls: string[] = [];
  const f = async (u: string) => { urls.push(u); return new Response(okBody); };
  await loadExisting(site, f as any, 'https://my.example/api');
  expect(urls).toEqual(['https://my.example/api']);
});
test('200 mit leeren elements und remark → bad_response', async () => {
  const f = async () => new Response(JSON.stringify({ elements: [], remark: 'runtime error: out of memory' }));
  await expect(loadExisting(site, f as any, 'https://x.example')).rejects.toMatchObject({ kind: 'bad_response' });
});
test('Timer deckt res.json() ab: Abbruch beim Body-Lesen → timeout', async () => {
  vi.useFakeTimers();
  try {
    const f = async (_u: string, init: RequestInit) => ({
      status: 200, ok: true,
      json: () => new Promise((_, rej) => init.signal!.addEventListener('abort', () => rej(Object.assign(new Error('a'), { name: 'AbortError' })))),
    });
    const p = loadExisting(site, f as any, 'https://x.example');
    const assertion = expect(p).rejects.toMatchObject({ kind: 'timeout' });
    await vi.advanceTimersByTimeAsync(5 * 70_001);
    await assertion;
  } finally { vi.useRealTimers(); }
});
test('Bbox-Fläche statt Vereinigungsfläche: zwei ferne Quadrate', () => {
  const two = [feat(square(13, 52, 0.005), 'a'), feat(square(13.2, 52.2, 0.005), 'b')];
  expect(siteAreaHa(two)).toBeLessThan(MAX_LOAD_HA);
  expect(queryBboxHa(two)).toBeGreaterThan(MAX_LOAD_HA);
});
