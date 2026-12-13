import { expect, test } from 'vitest';
import { newProject } from './model';
import { createStore } from '../state/store';
import { createAutosave, loadLastProject } from './storage';
test('Backend wirft → status unavailable, kein Absturz', async () => {
  const bad = { get: () => Promise.reject(new Error('x')), set: () => Promise.reject(new Error('x')) };
  await expect(loadLastProject(bad)).rejects.toThrow();
  const a = createAutosave(createStore(newProject()), bad);
  await new Promise(r => setTimeout(r, 0));
  expect(a.status).toBe('unavailable');
});

test('leer/ungültig → null, neueres Schema → Fehler (kein Überschreiben)', async () => {
  const be = (v: unknown) => ({ get: async () => v, set: async () => {} });
  expect(await loadLastProject(be(undefined))).toBeNull();
  expect(await loadLastProject(be({ junk: 1 }))).toBeNull();
  const p = newProject();
  expect(await loadLastProject(be(p))).toEqual(p);
  await expect(loadLastProject(be({ ...p, schema: 2 }))).rejects.toThrow();
});
