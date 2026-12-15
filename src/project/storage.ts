import { del, get, keys, set } from 'idb-keyval';
import type { Store } from '../state/store';
import type { Project } from './model';
import { validateProject } from './file';

export type KeyValueBackend = {
  get(k: string): Promise<unknown>;
  set(k: string, v: unknown): Promise<void>;
  del(k: string): Promise<void>;
  keys(): Promise<unknown[]>;
};

const OLD_KEY = 'ogm.project.last';
const PREFIX = 'ogm.club.';
const LEGACY_LAST = 'ogm.club.last'; // never a club key
const LAST = 'ogm.meta.lastClub';
const clubKey = (id: string) => PREFIX + id;
const idb: KeyValueBackend = { get: (k) => get(k), set: (k, v) => set(k, v), del: (k) => del(k), keys: () => keys() };

export interface ClubInfo { id: string; name: string; holes: number; updatedAt: string }

/** null if missing/invalid; throws on a newer schema (don't overwrite it). */
function parse(rec: unknown): Project | null {
  if (rec === undefined) return null;
  try {
    return validateProject(rec);
  } catch (e) {
    if ((rec as { schema?: number })?.schema! > 1) throw e;
    return null;
  }
}

export async function loadClub(id: string, backend: KeyValueBackend = idb): Promise<Project | null> {
  return parse(await backend.get(clubKey(id)));
}

export const saveClub = (p: Project, backend: KeyValueBackend = idb): Promise<void> => backend.set(clubKey(p.id), p);
export const deleteClub = (id: string, backend: KeyValueBackend = idb): Promise<void> => backend.del(clubKey(id));

/** Newest first; unreadable/invalid entries are skipped. */
export async function listClubs(backend: KeyValueBackend = idb): Promise<ClubInfo[]> {
  const ids = (await backend.keys())
    .filter((k): k is string => typeof k === 'string' && k.startsWith(PREFIX) && k !== LEGACY_LAST)
    .map((k) => k.slice(PREFIX.length));
  const ps = await Promise.all(ids.map((id) => loadClub(id, backend).catch(() => null)));
  return ps
    .filter((p, i): p is Project => !!p && p.id === ids[i]) // entry must match its key
    .map((p) => ({ id: p.id, name: p.name, holes: p.holes?.length ?? 0, updatedAt: String(p.updatedAt ?? '') }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** true if a record exists under the club's key, valid or not (never overwrite those). */
export async function hasClubRecord(id: string, backend: KeyValueBackend = idb): Promise<boolean> {
  return (await backend.get(clubKey(id))) !== undefined;
}

/** Last opened club (falls back to the newest); migrates the old single-project key on first start. */
export async function loadLastClub(backend: KeyValueBackend = idb): Promise<Project | null> {
  const list = await listClubs(backend);
  if (!list.length) {
    const old = parse(await backend.get(OLD_KEY));
    if (!old) return null;
    await saveClub(old, backend);
    await backend.set(LAST, old.id).catch(() => {}); // pointer is optional, the club is saved
    await backend.del(OLD_KEY).catch(() => {}); // only after the club write succeeded; best effort
    return old;
  }
  const old = await backend.get(OLD_KEY).then(parse, () => null);
  if (old && list.some((c) => c.id === old.id)) await backend.del(OLD_KEY).catch(() => {}); // leftover of an interrupted migration
  let last = await backend.get(LAST);
  if (typeof last !== 'string') { // pointer from the first club release
    last = await backend.get(LEGACY_LAST);
    if (typeof last === 'string') await backend.set(LAST, last).then(() => backend.del(LEGACY_LAST)).catch(() => {});
  }
  return (typeof last === 'string' && (await loadClub(last, backend))) || (await loadClub(list[0].id, backend));
}

export function createAutosave(
  store: Store<Project>,
  backend: KeyValueBackend = idb,
  onUnavailable?: () => void,
): { status: 'ok' | 'unavailable'; flush(): void } {
  const res: { status: 'ok' | 'unavailable'; flush(): void } = { status: 'ok', flush: () => {} };
  const fail = () => {
    res.status = 'unavailable';
    onUnavailable?.();
  };
  const write = () => {
    const p = store.get(); // the current club's own key
    Promise.all([saveClub(p, backend), backend.set(LAST, p.id)]).catch(fail);
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  write(); // availability probe
  let pending = false;
  res.flush = () => {
    if (!pending) return;
    pending = false;
    clearTimeout(timer);
    write();
  };
  store.subscribe(() => {
    pending = true;
    clearTimeout(timer);
    timer = setTimeout(res.flush, 500);
  });
  // ponytail: IndexedDB write is async; best effort when the tab is closed or backgrounded.
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && res.flush());
  if (typeof window !== 'undefined') window.addEventListener('pagehide', res.flush);
  return res;
}
