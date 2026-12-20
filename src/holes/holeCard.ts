import type * as maplibregl from 'maplibre-gl';
import { DETECTORS, detectHole } from '../features/detect';
import { t } from '../i18n/de';
import { bearingDeg } from '../geo/metric';
import type { Project } from '../project/model';
import type { Store } from '../state/store';
import { landingZone, lengthM, pointAtM, teePoints } from './geometry';
import { teeLengths } from './scorecard';
import { HOLE, HOLE_NUMBER_MAX } from '../config';
import { elevationM } from '../map/elevation';
import { runChecks, splitFindings } from '../rules/findings';
import { RULES } from '../rules/table';
import { addBendAuto, canAddBend, deleteHole, parAllowed, moveHoleNumber, removeBend, setHoleNumber, setPar, type Hole, type Par } from './model';

export const holeSummary = (holes: Hole[]) => ({
  count: holes.length,
  par: holes.reduce((s, h) => s + h.par, 0),
  lengthM: holes.reduce((s, h) => s + lengthM(h), 0),
});

/** Ball flight to the flag: one arc for par 3, plus one hop per extra par. */
export function parIcon(par: Par): string {
  const xs = [[4, 46], [4, 32, 46], [4, 26, 38, 46]][par - 3];
  const d = xs.slice(1).reduce((s, x, i) => `${s} Q${(xs[i] + x) / 2} ${i === 0 ? -10 : 8} ${x} 18`, `M${xs[0]} 18`);
  return `<svg class="par-ico" width="56" height="22" viewBox="0 0 56 22" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2 2"/><path d="M49 19V3l6 3-6 3" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="4" cy="18" r="2" fill="currentColor"/></svg>`;
}

export function createHoleCard(el: HTMLElement, store: Store<Project>, map: maplibregl.Map,
  getSelected: () => string | null, onDeleted: () => void): { render(): void; isQuiet(): boolean } {
  let quiet = false;
  const edit = (id: string, f: (h: Hole) => Hole) =>
    store.set((p) => ({ ...p, holes: (p.holes ?? []).map((h) => (h.id === id ? f(h) : h)), updatedAt: new Date().toISOString() }));
  const btn = (label: string, onclick: () => void, pressed?: boolean) => {
    const b = document.createElement('button');
    b.textContent = label; b.onclick = onclick;
    if (pressed !== undefined) b.setAttribute('aria-pressed', String(pressed));
    return b;
  };
  function render() {
    el.replaceChildren();
    const id = getSelected();
    const h = (store.get().holes ?? []).find((x) => x.id === id);
    if (!h) return;
    const title = document.createElement('h3');
    const head = (n: number) => `${t('holeTitle', { n })} · Par ${h.par} · ${Math.round(lengthM(h))} m`;
    title.textContent = head(h.number);
    const tl = teeLengths(h), tees = document.createElement('p'), r = Math.round;
    tees.textContent = t('holeTees', { w: r(tl.white), y: r(tl.yellow), r: r(tl.red) });
    const heights = document.createElement('div'); // filled when the terrain tiles arrive; a re-render detaches the old one, so late results land nowhere
    heights.textContent = t('holeHeightLoading');
    const lz = h.par > 3 && landingZone(h) ? pointAtM(h, (HOLE.landingM[0] + Math.min(HOLE.landingM[1], lengthM(h))) / 2) : null;
    void Promise.all([...teePoints(h), h.green, ...(lz ? [lz] : [])].map(elevationM)).then(([w, y, rd, g, l]) => {
      const m = (v: number | null | undefined) => (v == null ? '–' : String(r(v)));
      const d = (v: number | null) => (v == null || g == null ? '–' : `${r(g - v) > 0 ? '+' : ''}${r(g - v)}`); // play direction tee → green: + = uphill
      const line = (s: string, title?: string) => Object.assign(document.createElement('p'), { textContent: s, ...(title && { title }) });
      heights.replaceChildren(line(t('holeHeight', { w: m(w), y: m(y), r: m(rd) })),
        line(lz ? t('holeHeightLzGreen', { l: m(l), g: m(g) }) : t('holeHeightGreen', { g: m(g) })),
        line(t('holeHeightDiff', { w: d(w), y: d(y), r: d(rd) }), t('holeHeightDiffHint')));
    });
    const pars = document.createElement('div');
    pars.className = 'row';
    ([3, 4, 5] as Par[]).forEach((par) => {
      const b = btn('', () => edit(h.id, (x) => setPar(x, par)), h.par === par);
      b.innerHTML = `${parIcon(par)}Par ${par}`;
      if (!parAllowed(h, par)) { b.disabled = true; b.title = t('holeParNeedsNoBend'); }
      pars.append(b);
    });
    const name = document.createElement('input');
    name.maxLength = 60; name.value = h.name ?? ''; name.placeholder = t('holeName'); name.setAttribute('aria-label', t('holeName'));
    name.className = 'grow';
    name.onchange = () => { // the caller skips re-rendering for this change: a rebuild would swallow the tap that caused the blur
      quiet = true;
      try { edit(h.id, (x) => ({ ...x, name: name.value.trim() || undefined })); } finally { quiet = false; }
    };
    const numIn = document.createElement('input');
    numIn.type = 'number'; numIn.min = '1'; numIn.max = String(HOLE_NUMBER_MAX); numIn.step = '1'; numIn.inputMode = 'numeric';
    numIn.value = String(h.number); numIn.setAttribute('aria-label', t('holeNumber'));
    numIn.onchange = () => { // quiet like the name: no rebuild mid-tap; title and field are patched in place
      quiet = true;
      try {
        store.set((p) => ({ ...p, holes: setHoleNumber(p.holes ?? [], h.id, numIn.valueAsNumber), updatedAt: new Date().toISOString() }));
      } finally { quiet = false; }
      const n = (store.get().holes ?? []).find((x) => x.id === h.id)!.number;
      numIn.value = String(n); title.textContent = head(n);
    };
    const sig = btn(`✨ ${t('holeSignature')}`, () => edit(h.id, (x) => ({ ...x, signature: !x.signature })), !!h.signature);
    const num = (dir: -1 | 1) => () =>
      store.set((p) => ({ ...p, holes: moveHoleNumber(p.holes ?? [], h.id, dir), updatedAt: new Date().toISOString() }));
    const feats = detectHole(store.get(), h), chips = document.createElement('div');
    for (const id of feats) {
      const c = document.createElement('span');
      c.textContent = `✨ ${t(DETECTORS.find((d) => d.id === id)!.labelKey)}`;
      chips.append(c);
    }
    if (feats.length && !h.signature) { const hint = document.createElement('p'); hint.textContent = t('featCandidate'); chips.append(hint); }
    const row = (...kids: (Node | string)[]) => { const d = document.createElement('div'); d.className = 'row'; d.append(...kids); return d; };
    const up = btn('↑', num(-1)), down = btn('↓', num(1));
    up.title = up.ariaLabel = t('holeNumUp'); down.title = down.ariaLabel = t('holeNumDown');
    const del = btn(`🗑 ${t('holeDelete')}`, () => {
      if (!confirm(t('holeConfirmDelete', { n: h.number }))) return;
      store.set((p) => ({ ...p, holes: deleteHole(p.holes ?? [], h.id), updatedAt: new Date().toISOString() }));
      onDeleted();
    });
    del.className = 'danger';
    el.append(title, tees, heights, chips, pars,
      row(`${t('holeNumber')}:`, numIn, up, down, name, sig),
      row(Object.assign(btn(t('holeBendAdd'), () => edit(h.id, addBendAuto)), { disabled: !canAddBend(h) }),
        btn(t('holeBendRemove'), () => edit(h.id, (x) => (x.bends.length ? removeBend(x, x.bends.length - 1) : x))),
        ...(h.tees ? [btn(t('holeTeesReset'), () => edit(h.id, ({ tees: _t, ...x }) => x))] : []),
        btn(t('holeAlign'), () => map.easeTo({ bearing: bearingDeg(h.tee, h.green) }))),
      row(del));
    // open findings of this hole, below everything else
    const fs = splitFindings(runChecks(store.get()), store.get().ignored ?? []).open.filter((f) => f.holeIds.includes(h.id));
    if (fs.length) {
      const head = document.createElement('h4'), box = document.createElement('div'), ul = document.createElement('ul');
      head.textContent = `${t('findingsTitle')} (${fs.length})`;
      box.className = 'findings'; box.append(head, ul); // reuses the findings list styles
      for (const f of fs) {
        const b = btn(`${f.severity === 'hard' ? '● ' : ''}${t(RULES.find((x) => x.id === f.ruleId)!.titleKey as never)}: ${t(f.messageKey as never, f.vars)}`,
          () => map.easeTo({ center: f.at, zoom: Math.max(map.getZoom(), 17) }));
        b.className = `entry ${f.severity === 'hard' ? 'hard' : ''}`;
        const li = document.createElement('li'); li.append(b); ul.append(li);
      }
      el.append(box);
    }
  }
  return { render, isQuiet: () => quiet };
}
