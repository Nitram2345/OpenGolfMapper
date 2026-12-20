import { de, t } from '../i18n/de';
import type { Project } from '../project/model';
import type { Store } from '../state/store';
import type { Shell } from '../ui/shell';
import { classDefault, RULES, ruleVars } from './table';

/** null = restore default; non-finite or negative values are ignored. */
export function setRuleOverride(p: Project, ruleKey: string, value: number | null): Project {
  const o = { ...p.ruleOverrides };
  if (value === null) delete o[ruleKey];
  else if (Number.isFinite(value) && value >= 0) o[ruleKey] = value;
  else return p;
  if (JSON.stringify(o) === JSON.stringify(p.ruleOverrides ?? {})) return p; // nothing changed
  return { ...p, ruleOverrides: o, updatedAt: new Date().toISOString() };
}

const unit = (id: string, key: string) => (key.endsWith('M') || id === 'B3' ? 'm' : key.endsWith('Deg') ? '°' : '');
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', props: Record<string, unknown> = {}) =>
  Object.assign(document.createElement(tag), { textContent: text }, props);

/** Returns open(); the dialog is rebuilt from the store on every open (ponytail: no live refresh while open). */
export function createRulesDialog(store: Store<Project>, shell: Shell): () => void {
  const dlg = el('dialog', '', { className: 'settings rules' });
  shell.root.append(dlg);
  const render = () => {
    dlg.replaceChildren(el('h2', t('rulesTitle')));
    const p = store.get();
    for (const r of RULES.filter((x) => Object.keys(x.values).length)) {
      const box = el('section', '', { className: 'rule' });
      box.append(el('h3', `${r.id} ${t(r.titleKey as Parameters<typeof t>[0])}`));
      if (r.noteKey) box.append(el('p', t(r.noteKey as Parameters<typeof t>[0], ruleVars(p, r.id))));
      for (const k of Object.keys(r.values)) {
        const rk = `${r.id}.${k}`, def = classDefault(p, r.id, k);
        const cur = p.ruleOverrides?.[rk] ?? def;
        const u = unit(r.id, k);
        const inp = el('input', '', { type: 'number', min: '0', step: 'any', value: String(cur), inputMode: 'decimal' });
        inp.onchange = () => {
          const raw = inp.value.trim();
          const v = raw === '' ? NaN : Number(raw);
          if (!Number.isFinite(v) || v < 0) { inp.value = String(store.get().ruleOverrides?.[rk] ?? def); return; }
          const n = setRuleOverride(store.get(), rk, v === def ? null : v);
          if (n !== store.get()) store.set(() => n);
        };
        const fk = `ruleField_${k}` as Parameters<typeof t>[0];
        const row = el('label', (fk in de ? t(fk) : k) + (u ? ` (${u})` : ''), { className: 'rule-row' });
        row.append(inp, el('small', `${t('rulesDefault')}: ${def}${u ? ' ' + u : ''}`),
          el('button', t('rulesReset'), { type: 'button', onclick: () => { if (store.get().ruleOverrides?.[rk] !== undefined) store.set((q) => setRuleOverride(q, rk, null)); inp.value = String(def); } }));
        box.append(row);
      }
      dlg.append(box);
    }
    dlg.append(el('button', t('close'), { onclick: () => dlg.close() }));
  };
  return () => { render(); dlg.showModal(); };
}
