import { t } from '../i18n/de';
import type { Project } from '../project/model';
import type { Store } from '../state/store';
import type { Shell } from '../ui/shell';
import { loadExisting, mergeExisting, queryBboxHa, MAX_LOAD_HA, OverpassError } from '../osm/overpass';
import { loadSettings } from '../ui/settings';
import type { createSitePanel } from '../ui/sitePanel';
import { addSitePolygon, removeSitePolygon, updateSitePolygon, type DrawController } from './drawSite';
import { helpHtml } from '../ui/help';

export function createSiteTool(store: Store<Project>, shell: Shell, draw: DrawController, panel: ReturnType<typeof createSitePanel>, onDone: () => void) {
  let active = false;
  let drawing = false;
  let loading = false;
  let error = '';
  const el = shell.panelEl;

  async function load() {
    const site = store.get().site;
    const ha = queryBboxHa(site);
    const pid = store.get().id;
    if (ha > MAX_LOAD_HA && !confirm(t('confirmLargeLoad', { ha: Math.round(ha) }))) return;
    loading = true; error = ''; render();
    try {
      const osm = await loadExisting(site, undefined, loadSettings().overpassUrl);
      if (store.get().id !== pid) shell.toast(t('loadDiscarded'));
      else store.set((p) => mergeExisting(p, osm));
    } catch (e) {
      error = e instanceof OverpassError ? e.message : t('overpassBad');
    }
    loading = false;
    if (active) render();
  }
  const counts = () => {
    const c: Record<string, number> = {};
    for (const f of store.get().existing.filter((x) => !x.properties.deleted)) c[f.properties.kind] = (c[f.properties.kind] ?? 0) + 1;
    return Object.entries(c).map(([k, n]) => `${t(`kind_${k}` as 'kind_tree')}: ${n}`).join(', ');
  };

  function render() {
    el.innerHTML = '';
    panel.attach(null);
    if (drawing) {
      el.innerHTML = `<div class="row"><button data-a="done" class="primary">${t('siteDone')}</button>${helpHtml(t('siteDrawHint'))}</div>`;
      el.querySelector<HTMLElement>('[data-a=done]')!.onclick = () => draw.finish();
      return;
    }
    const hasSite = store.get().site.length > 0;
    el.innerHTML = `<div class="row"><h3>${t('toolSite')}</h3>${helpHtml(t('siteHelp'))}</div>
      <div class="row"><button data-a="add"${hasSite ? '' : ' class="primary"'}>${t('siteAdd')}</button>
      <button data-a="load" ${hasSite && !loading ? '' : 'disabled'}>${t(loading ? 'existingLoading' : 'existingLoad')}</button></div>
      ${error ? `<p role="alert">${error} <button data-a="retry">${t('existingRetry')}</button></p>` : ''}
      ${store.get().existingLoadedAt ? `<p>${counts() || '–'}<br><small>${t('osmAttribution')}</small></p>` : ''}
      <ul>${store.get().site.map((f, i) =>
        `<li>${t('sitePart', { n: i + 1 })} <button data-del="${i}" class="danger" aria-label="${t('siteDelete')}">🗑</button></li>`).join('')}</ul>
      ${hasSite ? `<div class="row"><button data-a="next" class="primary">${t('siteNext')}</button></div>` : ''}
      <div class="check-host"></div>`;
    panel.attach(el.querySelector('.check-host'));
    const next = el.querySelector<HTMLElement>('[data-a=next]');
    if (next) next.onclick = onDone;
    el.querySelector<HTMLElement>('[data-a=add]')!.onclick = () => {
      drawing = true;
      draw.startPolygon('site', (poly) => {
        drawing = false;
        store.set((p) => addSitePolygon(p, poly));
        if (active) edit();
      });
      render();
    };
    el.querySelector<HTMLElement>('[data-a=load]')!.onclick = load;
    const retry = el.querySelector<HTMLElement>('[data-a=retry]');
    if (retry) retry.onclick = load;
    el.querySelectorAll<HTMLElement>('[data-del]').forEach((b) => (b.onclick = () => store.set((p) => removeSitePolygon(p, p.site[Number(b.dataset.del)]?.properties.id ?? ''))));
  }
  const edit = () => {
    draw.editPolygons(store.get().site, (id, poly) => store.set((p) => updateSitePolygon(p, id, poly)));
    render();
  };
  store.subscribe(() => active && !drawing && edit());
  return {
    enter() { active = true; drawing = false; edit(); },
    exit() { active = false; drawing = false; draw.stop(); panel.attach(null); el.innerHTML = ''; },
  };
}
