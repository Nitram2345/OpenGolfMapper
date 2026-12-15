import { expect, test } from 'vitest';
import { newProject } from './model';
import { createStore } from '../state/store';
import { createAutosave, deleteClub, listClubs, loadClub, loadLastClub, saveClub, type KeyValueBackend } from './storage';
import { copyOf, nextAfterDelete, resolveImport } from './clubsUi';

const fake = (init: Record<string, unknown> = {}) => {
  const m = new Map(Object.entries(init));
  const log: string[] = [];
  const be: KeyValueBackend = {
    get: async (k) => m.get(k),
    set: async (k, v) => { log.push('set ' + k); m.set(k, v); },
    del: async (k) => { log.push('del ' + k); m.delete(k); },
    keys: async () => [...m.keys()],
  };
  return { be, m, log };
};
const at = (name: string, updatedAt: string) => ({ ...newProject(name), updatedAt });

test('Backend wirft → status unavailable, kein Absturz', async () => {
  const no = () => Promise.reject(new Error('x'));
  const bad = { get: no, set: no, del: no, keys: no };
  await expect(loadLastClub(bad)).rejects.toThrow();
  const a = createAutosave(createStore(newProject()), bad);
  await new Promise(r => setTimeout(r, 0));
  expect(a.status).toBe('unavailable');
});

test('leer/ungültig → null, neueres Schema → Fehler (kein Überschreiben)', async () => {
  expect(await loadLastClub(fake().be)).toBeNull();
  expect(await loadLastClub(fake({ 'ogm.project.last': { junk: 1 } }).be)).toBeNull();
  const p = newProject();
  await expect(loadLastClub(fake({ 'ogm.project.last': { ...p, schema: 2 } }).be)).rejects.toThrow();
});

test('Migration: alter Key → Club, alter Key erst nach erfolgreichem Schreiben gelöscht', async () => {
  const p = newProject('Alt');
  const { be, m, log } = fake({ 'ogm.project.last': p });
  expect(await loadLastClub(be)).toEqual(p);
  expect(m.has('ogm.project.last')).toBe(false);
  expect(m.get('ogm.club.last')).toBe(p.id);
  expect(log.indexOf('set ogm.club.' + p.id)).toBeLessThan(log.indexOf('del ogm.project.last'));
  // Schreiben schlägt fehl → alter Key bleibt
  const f = fake({ 'ogm.project.last': p });
  f.be.set = () => Promise.reject(new Error('x'));
  await expect(loadLastClub(f.be)).rejects.toThrow();
  expect(f.m.has('ogm.project.last')).toBe(true);
});

test('listClubs: neueste zuerst, ogm.club.last zählt nicht; loadLastClub nimmt last', async () => {
  const a = at('A', '2024-01-01T00:00:00Z'), b = at('B', '2025-01-01T00:00:00Z'), c = at('C', '2023-01-01T00:00:00Z');
  const { be } = fake();
  for (const p of [a, b, c]) await saveClub(p, be);
  await be.set('ogm.club.last', c.id);
  expect((await listClubs(be)).map((x) => x.name)).toEqual(['B', 'A', 'C']);
  expect((await loadLastClub(be))?.id).toBe(c.id);
  await deleteClub(c.id, be);
  expect(await loadClub(c.id, be)).toBeNull();
  expect((await loadLastClub(be))?.id).toBe(b.id); // last fehlt → neuester
});

test('Duplikat: neue id, Kopie-Name; Löschen des offenen Clubs wählt nächsten', async () => {
  const p = newProject('X');
  const d = copyOf(p);
  expect(d.id).not.toBe(p.id);
  expect(d.name).toBe('X (Kopie)');
  const list = [{ id: 'a', name: '', holes: 0, updatedAt: '' }, { id: 'b', name: '', holes: 0, updatedAt: '' }];
  expect(nextAfterDelete(list, 'a')).toBe('b');
  expect(nextAfterDelete(list.slice(0, 1), 'a')).toBeNull();
});

test('resolveImport: gleiche id → ersetzen oder Kopie', () => {
  const p = newProject('Y');
  expect(resolveImport([p.id], p, true)).toBe(p);
  const c = resolveImport([p.id], p, false);
  expect(c.id).not.toBe(p.id);
  expect(c.name).toBe('Y (Kopie)');
  expect(resolveImport(['other'], p, false)).toBe(p);
});

test('Autosave schreibt pro Club-Key und merkt last', async () => {
  const { be, m } = fake();
  const p = newProject('Z');
  const store = createStore(p);
  const a = createAutosave(store, be);
  await new Promise(r => setTimeout(r, 0));
  expect(m.get('ogm.club.last')).toBe(p.id);
  const q = newProject('Q');
  a.flush();
  store.replace(q);
  a.flush();
  await new Promise(r => setTimeout(r, 0));
  expect((m.get('ogm.club.' + q.id) as { name: string }).name).toBe('Q');
  expect(m.get('ogm.club.last')).toBe(q.id);
  expect(m.has('ogm.club.' + p.id)).toBe(true);
});

test('flush schreibt ausstehende Änderung sofort', async () => {
  const writes: unknown[] = [];
  const be = { ...fake().be, set: async (k: string, v: unknown) => { if (k !== 'ogm.club.last') writes.push(v); } };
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
