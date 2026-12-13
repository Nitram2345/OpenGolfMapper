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

test('flush schreibt ausstehende Änderung sofort', async () => {
  const writes: unknown[] = [];
  const be = { get: async () => undefined, set: async (_k: string, v: unknown) => { writes.push(v); } };
  const store = createStore(newProject());
  const a = createAutosave(store, be);
  const n = writes.length;
  a.flush();
  expect(writes.length).toBe(n); // nichts ausstehend
  store.set((p) => ({ ...p, name: 'X' }));
  a.flush();
  expect(writes.length).toBe(n + 1);
  expect((writes.at(-1) as { name: string }).name).toBe('X');
});
