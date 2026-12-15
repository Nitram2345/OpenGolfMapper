import { CLUBS } from '../config';
import { t } from '../i18n/de';
import type { Store } from '../state/store';
import type { Shell } from '../ui/shell';
import { downloadFile, parseProjectFile, ProjectFileError, projectFile } from './file';
import { newProject, type Project } from './model';
import { deleteClub, listClubs, loadClub, saveClub, type ClubInfo } from './storage';

/** Same content, new identity. */
export const copyOf = (p: Project): Project => {
  const now = new Date().toISOString();
  return { ...p, id: crypto.randomUUID(), name: p.name + CLUBS.copySuffix, createdAt: now, updatedAt: now };
};

/** Same id already present: replace overwrites, otherwise the import becomes a copy. */
export const resolveImport = (existingIds: string[], p: Project, replace: boolean): Project =>
  existingIds.includes(p.id) && !replace ? copyOf(p) : p;

/** Most recent club other than `id` (list is sorted newest first), or null. */
export const nextAfterDelete = (list: ClubInfo[], id: string): string | null => list.find((c) => c.id !== id)?.id ?? null;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', props: Record<string, unknown> = {}) =>
  Object.assign(document.createElement(tag), { textContent: text }, props);

export async function shareProject(p: Project): Promise<void> {
  const file = projectFile(p);
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: p.name });
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') downloadFile(file); // cancelled share sheet: silent; other failure: download
    }
  } else downloadFile(file);
}

/** Returns open(). `flush` must write pending changes of the current club (called before switching). */
export function createClubsDialog(store: Store<Project>, shell: Shell, flush: () => void): () => void {
  const dlg = el('dialog', '', { className: 'settings clubs' });
  const file = el('input', '', { type: 'file', accept: '.json,application/json', hidden: true });
  shell.root.append(dlg);

  const guard = (fn: () => Promise<void>) => async () => {
    try {
      await fn();
    } catch (e) {
      alert(t('clubStorageError'));
    }
    if (dlg.open) await render();
  };
  // flush first: a pending write of the old state must not land after (and overwrite) the saved one
  const switchTo = async (p: Project, save = false) => {
    flush();
    if (save) await saveClub(p);
    store.replace(p);
    dlg.close();
  };
  const prompted = (def: string) => {
    const n = prompt(t('clubNamePrompt'), def);
    return n === null ? null : n.trim().slice(0, CLUBS.maxNameLen) || t('untitled');
  };
  const load = async (id: string) => (id === store.get().id ? store.get() : await loadClub(id));

  async function remove(c: ClubInfo) {
    if (!confirm(t('clubConfirmDelete', { name: c.name }))) return;
    if (c.id === store.get().id) {
      flush();
      const nextId = nextAfterDelete(await listClubs(), c.id);
      const next = (nextId && (await loadClub(nextId))) || newProject();
      await saveClub(next);
      store.replace(next); // switch first, so autosave can't resurrect the deleted club
    }
    await deleteClub(c.id);
  }

  async function rename(c: ClubInfo) {
    const name = prompted(c.name);
    if (name === null) return;
    const p = await load(c.id);
    if (!p) return alert(t('clubNotFound'));
    const n = { ...p, name, updatedAt: new Date().toISOString() };
    if (c.id === store.get().id) store.set(() => n);
    else await saveClub(n);
  }

  async function render() {
    flush();
    const cur = store.get();
    let list: ClubInfo[] = [];
    try {
      list = await listClubs();
    } catch {
      shell.toast(t('clubStorageError'));
    }
    // the open club may not be written yet / storage may be unavailable: show the live state
    const live: ClubInfo = { id: cur.id, name: cur.name, holes: cur.holes?.length ?? 0, updatedAt: cur.updatedAt };
    list = [live, ...list.filter((c) => c.id !== cur.id)].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    const top = el('div', '', { className: 'club-top' });
    top.append(
      el('button', t('clubNew'), { onclick: guard(async () => {
        const name = prompted(t('untitled'));
        if (name === null) return;
        await switchTo(newProject(name), true);
      }) }),
      el('button', t('clubImport'), { onclick: () => file.click() }),
    );
    const ul = el('ul', '', { className: 'club-list' });
    for (const c of list) {
      const open = el('button', '', { className: 'club-open', onclick: guard(async () => {
        if (c.id === cur.id) return dlg.close();
        const p = await loadClub(c.id);
        if (!p) return alert(t('clubNotFound'));
        await switchTo(p);
      }) });
      open.append(el('b', c.name), el('small', `${t('clubHoles', { n: c.holes })} · ${t('clubChanged', { d: new Date(c.updatedAt).toLocaleDateString('de-DE') })}${c.id === cur.id ? ' · ' + t('clubCurrent') : ''}`));
      const act = el('div', '', { className: 'club-act' });
      act.append(
        el('button', t('clubRename'), { onclick: guard(() => rename(c)) }),
        el('button', t('clubDuplicate'), { onclick: guard(async () => {
          const p = await load(c.id);
          if (p) await saveClub(copyOf(p));
        }) }),
        el('button', t('clubShare'), { onclick: guard(async () => {
          const p = await load(c.id);
          if (p) await shareProject(p);
        }) }),
        el('button', t('clubDelete'), { onclick: guard(() => remove(c)) }),
      );
      const li = el('li', '', { className: c.id === cur.id ? 'current' : '' });
      li.append(open, act);
      ul.append(li);
    }
    dlg.replaceChildren(el('h2', t('clubsTitle')), top, ul, el('button', t('close'), { onclick: () => dlg.close() }), file);
  }

  file.onchange = async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    try {
      const p = parseProjectFile(await f.text());
      const ids = [...(await listClubs()).map((c) => c.id), store.get().id];
      const replace = !ids.includes(p.id) || confirm(t('clubExists', { name: p.name }));
      const out = resolveImport(ids, p, replace);
      await switchTo(out, true);
    } catch (e) {
      alert(e instanceof ProjectFileError ? e.message : t('importInvalid'));
    }
  };

  return () => { void render(); dlg.showModal(); };
}
