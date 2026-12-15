import { expect, test } from 'vitest';
import { newProject } from './model';
import { createStore } from '../state/store';
import { createAutosave, deleteClub, listClubs, loadClub, loadLastClub, saveClub, type KeyValueBackend } from './storage';
import { copyOf, importTarget, nextAfterDelete, resolveImport } from './clubsUi';
import { validateProject } from './file';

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
  expect(m.get('ogm.meta.lastClub')).toBe(p.id);
  expect(log.indexOf('set ogm.club.' + p.id)).toBeLessThan(log.indexOf('del ogm.project.last'));
  // Schreiben schlägt fehl → alter Key bleibt
  const f = fake({ 'ogm.project.last': p });
  f.be.set = () => Promise.reject(new Error('x'));
  await expect(loadLastClub(f.be)).rejects.toThrow();
  expect(f.m.has('ogm.project.last')).toBe(true);
});

test('listClubs: neueste zuerst, ogm.meta.lastClub zählt nicht; loadLastClub nimmt last', async () => {
  const a = at('A', '2024-01-01T00:00:00Z'), b = at('B', '2025-01-01T00:00:00Z'), c = at('C', '2023-01-01T00:00:00Z');
  const { be } = fake();
  for (const p of [a, b, c]) await saveClub(p, be);
  await be.set('ogm.meta.lastClub', c.id);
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
  expect(m.get('ogm.meta.lastClub')).toBe(p.id);
  const q = newProject('Q');
  a.flush();
  store.replace(q);
  a.flush();
  await new Promise(r => setTimeout(r, 0));
  expect((m.get('ogm.club.' + q.id) as { name: string }).name).toBe('Q');
  expect(m.get('ogm.meta.lastClub')).toBe(q.id);
  expect(m.has('ogm.club.' + p.id)).toBe(true);
});

test('flush schreibt ausstehende Änderung sofort', async () => {
  const writes: unknown[] = [];
  const be = { ...fake().be, set: async (k: string, v: unknown) => { if (k !== 'ogm.meta.lastClub') writes.push(v); } };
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

test('validateProject: id muss ein sicherer Key sein, Daten fehlen → Default', () => {
  const base = { ...newProject(), id: 'x' };
  expect(validateProject(newProject()).id).toBeTruthy(); // uuid bleibt gültig
  for (const id of ['last', '', 'a b', 'a'.repeat(65), 'a/b']) {
    if (id === 'last') continue; // 'last' ist als Id zulässig, kollidiert aber nicht mehr (Pointer liegt unter ogm.meta)
    expect(() => validateProject({ ...base, id })).toThrow();
  }
  const old = validateProject({ ...base, createdAt: undefined, updatedAt: 5 });
  expect(old.createdAt).toBe(new Date(0).toISOString());
  expect(old.updatedAt).toBe(new Date(0).toISOString());
});

test('listClubs: Müll-Eintrag, falsche Id und fehlendes Datum brechen nichts', async () => {
  const a = at('A', '2024-01-01T00:00:00Z');
  const { be, m } = fake();
  await saveClub(a, be);
  m.set('ogm.club.junk', 'x');
  m.set('ogm.club.newer', { ...newProject(), id: 'newer', schema: 2 });
  m.set('ogm.club.other', a); // Key passt nicht zur id
  m.set('ogm.club.nodate', { ...newProject('N'), id: 'nodate', updatedAt: undefined });
  expect((await listClubs(be)).map((c) => c.name).sort()).toEqual(['A', 'N']);
});

test('Import auf unlesbaren/neueren Eintrag → immer Kopie, Eintrag bleibt', async () => {
  const p = { ...newProject('I'), id: 'dup1' };
  const { be, m } = fake({ 'ogm.club.dup1': { schema: 2, id: 'dup1' } });
  const out = await importTarget(p, 'cur', () => true, be);
  expect(out.id).not.toBe('dup1');
  expect(m.get('ogm.club.dup1')).toEqual({ schema: 2, id: 'dup1' });
  // lesbarer Club → fragt
  await saveClub(p, be); // überschreibt den kaputten Eintrag nur im Test
  expect((await importTarget(p, 'cur', () => true, be)).id).toBe('dup1');
  expect((await importTarget(p, 'cur', () => false, be)).id).not.toBe('dup1');
  expect((await importTarget({ ...p, name: 'n'.repeat(200) }, 'cur', () => true, be)).name.length).toBe(80);
});

test('copyOf: tiefe Kopie, Name begrenzt', () => {
  const p = { ...newProject('n'.repeat(80)), holes: [{ id: 'h' } as never] };
  const c = copyOf(p);
  expect(c.name.length).toBe(80);
  expect(c.name.endsWith(' (Kopie)')).toBe(true);
  (c.holes![0] as { id: string }).id = 'changed';
  expect((p.holes![0] as { id: string }).id).toBe('h');
});

test('Migration: Pointer-Schreiben scheitert → Club trotzdem da, alter Key weg; alter Pointer wandert', async () => {
  const p = newProject('M');
  const f = fake({ 'ogm.project.last': p });
  const set = f.be.set;
  f.be.set = (k, v) => (k === 'ogm.meta.lastClub' ? Promise.reject(new Error('x')) : set(k, v));
  expect((await loadLastClub(f.be))?.id).toBe(p.id);
  expect(f.m.has('ogm.project.last')).toBe(false);
  const q = newProject('Q');
  const g = fake({ ['ogm.club.' + q.id]: q, 'ogm.club.last': q.id });
  expect((await loadLastClub(g.be))?.id).toBe(q.id);
  expect(g.m.get('ogm.meta.lastClub')).toBe(q.id);
  expect(g.m.has('ogm.club.last')).toBe(false);
});
