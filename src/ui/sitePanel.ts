import { COURSE_CLASSES, DEBOUNCE_MS, type CourseClass } from '../config';
import { t } from '../i18n/de';
import type { Project, Target } from '../project/model';
import type { Store } from '../state/store';
import { checkSite, rateTarget, type SiteCheck } from '../site/check';
import { holeSummary } from '../holes/holeCard';
import type { Shell } from './shell';

const TARGETS: Target[] = [
  { holes: 9, profile: 'standard' }, { holes: 18, profile: 'standard' },
  { holes: 27, profile: 'standard' }, { holes: 36, profile: 'standard' }, { holes: 9, profile: 'par3' },
];
const ICON = { green: '🟢', yellow: '🟡', red: '🔴' } as const;

/** Check results + target selection. Debounced recompute; `attach` renders into a host the tool owns. */
export function createSitePanel(store: Store<Project>, shell: Shell) {
  let host: HTMLElement | null = null;
  let check: SiteCheck | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const status = () => {
    const tg = store.get().target;
    const hs = store.get().holes ?? [], sum = holeSummary(hs);
    const km = (sum.lengthM / 1000).toFixed(1).replace('.', ',');
    shell.statusEl.textContent = t('statusHolesPar', { n: sum.count, target: tg?.holes ?? '–', par: sum.par, km }) + ` · ${t('statusSignature', { n: hs.filter((h) => h.signature).length })}` + (check ? ` · ${t('checkNet')} ${check.netHa.toFixed(1)} ha` : '');
  };
  function render() {
    status();
    if (!host || !check) return;
    const cur = store.get().target;
    const same = (a: Target) => cur?.holes === a.holes && cur.profile === a.profile;
    const rated = TARGETS.map((tg) => ({ tg, ...rateTarget(check!, tg) }));
    const sel = rated.find((r) => same(r.tg));
    host.innerHTML = `<section class="check">
      ${check.errors.map((e) => `<p role="alert">${e}</p>`).join('')}
      <span>${t('checkGross')}: ${check.grossHa.toFixed(1)} ha</span>
      <span>${t('checkNet')}: ${check.netHa.toFixed(1)} ha</span>
      <span>${t('checkForest')}: ${check.forestHa.toFixed(1)} ha</span>
      <span>${t('checkCorridor')}: ${Math.round(check.longestCorridorM)} m</span></section>
      <h3>${t('classTitle')} <button class="info" aria-expanded="false" aria-label="${t('classInfoLabel')}">ⓘ</button></h3>
      <p class="class-info" hidden>${t('classInfo')}</p>
      <div>${COURSE_CLASSES.map((c) => `<button data-class="${c}" aria-pressed="${(store.get().courseClass ?? 'intl') === c}">${t(`class_${c}`)}</button>`).join(' ')}</div>
      <h3>${t('checkTargets')}</h3>
      ${rated.map((r, i) => `<div><button data-target="${i}" aria-pressed="${r.tg === sel?.tg}">${ICON[r.light]} ${t(r.tg.profile === 'par3' ? 'targetPar3' : 'targetStandard', { n: r.tg.holes })}</button>
        <small>${r.reasons.join(' ')}</small></div>`).join('')}
      ${sel?.light === 'red' ? `<p>${t('redHint')}</p>` : ''}`;
    host.querySelectorAll<HTMLElement>('[data-target]').forEach((b) => (b.onclick = () => {
      const tg = TARGETS[Number(b.dataset.target)];
      store.set((p) => ({ ...p, target: tg, updatedAt: new Date().toISOString() }));
    }));
    host.querySelectorAll<HTMLElement>('[data-class]').forEach((b) => (b.onclick = () => {
      const c = b.dataset.class as CourseClass;
      store.set((p) => ({ ...p, courseClass: c === 'intl' ? undefined : c, updatedAt: new Date().toISOString() }));
    }));
    const info = host.querySelector<HTMLButtonElement>('button.info')!, txt = host.querySelector<HTMLElement>('.class-info')!;
    info.onclick = () => { txt.hidden = !txt.hidden; info.setAttribute('aria-expanded', String(!txt.hidden)); };
  }
  const recompute = () => { check = checkSite(store.get()); render(); };
  const schedule = () => { clearTimeout(timer); timer = setTimeout(recompute, DEBOUNCE_MS); };
  let last: [unknown, unknown] = [null, null];
  store.subscribe((p) => {
    if (p.site !== last[0] || p.existing !== last[1]) { last = [p.site, p.existing]; schedule(); } else render(); // target-only change: no recompute
  });
  schedule();
  return { attach(el: HTMLElement | null) { host = el; render(); } };
}
