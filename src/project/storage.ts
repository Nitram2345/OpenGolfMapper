import { get, set } from 'idb-keyval';
import type { Store } from '../state/store';
import type { Project } from './model';
import { validateProject } from './file';

export type KeyValueBackend = { get(k: string): Promise<unknown>; set(k: string, v: unknown): Promise<void> };

const KEY = 'ogm.project.last';
const idb: KeyValueBackend = { get: (k) => get(k), set: (k, v) => set(k, v) };

/** Resolves null if nothing (valid) is saved; rejects if the read itself failed. */
export async function loadLastProject(backend: KeyValueBackend = idb): Promise<Project | null> {
  const rec = await backend.get(KEY);
  if (rec === undefined) return null;
  try {
    return validateProject(rec);
  } catch (e) {
    if ((rec as { schema?: number })?.schema! > 1) throw e; // newer schema: don't overwrite it
    return null;
  }
}

export function createAutosave(
  store: Store<Project>,
  backend: KeyValueBackend = idb,
  onUnavailable?: () => void,
): { status: 'ok' | 'unavailable' } {
  const res: { status: 'ok' | 'unavailable' } = { status: 'ok' };
  const fail = () => {
    res.status = 'unavailable';
    onUnavailable?.();
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  backend.set(KEY, store.get()).catch(fail); // availability probe
  store.subscribe((p) => {
    clearTimeout(timer);
    timer = setTimeout(() => backend.set(KEY, p).catch(fail), 500);
  });
  return res;
}
