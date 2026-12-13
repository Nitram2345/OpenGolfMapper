import { t } from '../i18n/de';
import type { Project } from '../project/model';
import type { Store } from '../state/store';
import type { Shell } from '../ui/shell';
import { addSitePolygon, removeSitePolygon, updateSitePolygon, type DrawController } from './drawSite';

export function createSiteTool(store: Store<Project>, shell: Shell, draw: DrawController) {
  let active = false;
  let drawing = false;
  const el = shell.panelEl;

  function render() {
    el.innerHTML = '';
    if (drawing) {
      el.innerHTML = `<p>${t('siteDrawHint')}</p><button data-a="done">${t('siteDone')}</button>`;
      el.querySelector<HTMLElement>('[data-a=done]')!.onclick = () => draw.finish();
      return;
    }
    el.innerHTML = `<button data-a="add">${t('siteAdd')}</button>
      <ul>${store.get().site.map((f, i) =>
        `<li>${t('sitePart', { n: i + 1 })} <button data-del="${f.properties.id}">${t('siteDelete')}</button></li>`).join('')}</ul>`;
    el.querySelector<HTMLElement>('[data-a=add]')!.onclick = () => {
      drawing = true;
      draw.startPolygon('site', (poly) => {
        drawing = false;
        store.set((p) => addSitePolygon(p, poly));
        if (active) edit();
      });
      render();
    };
    el.querySelectorAll<HTMLElement>('[data-del]').forEach((b) => (b.onclick = () => store.set((p) => removeSitePolygon(p, b.dataset.del!))));
  }
  const edit = () => {
    draw.editPolygons(store.get().site, (id, poly) => store.set((p) => updateSitePolygon(p, id, poly)));
    render();
  };
  store.subscribe(() => active && !drawing && edit());
  return {
    enter() { active = true; drawing = false; edit(); },
    exit() { active = false; drawing = false; draw.stop(); el.innerHTML = ''; },
  };
}
