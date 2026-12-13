import type * as maplibregl from 'maplibre-gl';
import { bearingDeg, type LngLat } from '../geo/metric';
import { t } from '../i18n/de';
import type { Project } from '../project/model';
import type { Store } from '../state/store';
import type { Shell } from '../ui/shell';
import { createHoleCard } from './holeCard';
import { lengthM } from './geometry';
import { renderHoles, setHoleView } from './holeLayers';
import { newHole, type Hole } from './model';

const HIT_PX = 20;
const TAP_PX = 8;
type Role = 'tee' | 'bend' | 'green';

export function applyDrag(h: Hole, role: Role, index: number, to: LngLat): Hole {
  if (role === 'tee') return { ...h, tee: to };
  if (role === 'green') return { ...h, green: to };
  return { ...h, bends: h.bends.map((b, i) => (i === index ? to : b)) };
}

/** Drag previews were written without history; restore the pre-drag state, then write the result as one undo step. */
export function commitDrag(store: Store<Project>, before: Project, after: Project): void {
  store.set(() => before, { history: false });
  store.set(() => after);
}

type Gesture =
  | { kind: 'place'; x: number; y: number; start: LngLat }
  | { kind: 'handle'; x: number; y: number; id: string; role: Role; index: number; before: Project; moved: boolean };

export function createHoleTool(store: Store<Project>, shell: Shell, map: maplibregl.Map, onStop: () => void) {
  let active = false;
  let selected: string | null = null;
  let gesture: Gesture | null = null;
  let preview: Hole | null = null;
  const el = shell.panelEl;
  const box = map.getCanvasContainer();
  const cardEl = document.createElement('div');
  const hintEl = document.createElement('p');
  const card = createHoleCard(cardEl, store, map, () => selected, () => select(null));
  const holes = () => store.get().holes ?? [];

  const paint = () => {
    setHoleView({ selectedId: selected, previewId: preview?.id ?? null });
    renderHoles(map, preview ? [...holes(), preview] : holes());
  };
  function render() {
    const stop = Object.assign(document.createElement('button'), { textContent: t('stopAdding'), onclick: onStop });
    hintEl.textContent = t('holeHint');
    card.render();
    el.replaceChildren(selected ? cardEl : hintEl, stop);
  }
  function select(id: string | null) { selected = id; paint(); render(); }

  const pt = (e: PointerEvent): [number, number] => {
    const r = box.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const hit = (x: number, y: number, layers: string[]) =>
    map.queryRenderedFeatures([[x - HIT_PX, y - HIT_PX], [x + HIT_PX, y + HIT_PX]], { layers: layers.filter((l) => map.getLayer(l)) })[0];
  const ll = (x: number, y: number): LngLat => { const c = map.unproject([x, y]); return [c.lng, c.lat]; };
  const previewTo = (g: Extract<Gesture, { kind: 'place' }>, x: number, y: number) => {
    if (Math.hypot(x - g.x, y - g.y) < TAP_PX) { preview = null; return; }
    preview = newHole(store.get(), g.start, bearingDeg(g.start, ll(x, y)));
    hintEl.textContent = `${t('holeTitle', { n: preview.number })} · Par 3 · ${Math.round(lengthM(preview))} m`;
  };

  const down = (e: PointerEvent) => {
    if (!e.isPrimary || e.button > 0) { gesture = null; return; } // 2nd finger: leave to map gestures
    const [x, y] = pt(e);
    const handle = selected ? hit(x, y, ['ogm-holes-handles']) : undefined;
    if (handle) {
      gesture = { kind: 'handle', x, y, id: selected!, role: handle.properties.role, index: handle.properties.index, before: store.get(), moved: false };
    } else {
      const body = hit(x, y, ['ogm-holes-fairway', 'ogm-holes-green', 'ogm-holes-tees']);
      if (body) { select(String(body.properties.id)); return; }
      gesture = { kind: 'place', x, y, start: ll(x, y) };
      hintEl.textContent = t('holeHint');
      el.replaceChildren(hintEl);
    }
    box.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!gesture) return;
    const [x, y] = pt(e);
    if (gesture.kind === 'place') { previewTo(gesture, x, y); paint(); return; }
    const g = gesture;
    if (!g.moved && Math.hypot(x - g.x, y - g.y) < TAP_PX / 2) return; // jitter during a tap
    g.moved = true;
    const to = ll(x, y);
    store.set((p) => ({ ...p, holes: (p.holes ?? []).map((h) => (h.id === g.id ? applyDrag(h, g.role, g.index, to) : h)) }), { history: false });
  };
  const up = (e: PointerEvent) => {
    const g = gesture;
    gesture = null;
    if (!g) return;
    const [x, y] = pt(e);
    if (g.kind === 'handle') {
      if (g.moved) commitDrag(store, g.before, { ...store.get(), updatedAt: new Date().toISOString() });
      return;
    }
    previewTo(g, x, y);
    const h = preview ?? newHole(store.get(), g.start, map.getBearing());
    preview = null;
    store.set((p) => ({ ...p, holes: [...(p.holes ?? []), h], updatedAt: new Date().toISOString() }));
    select(h.id);
  };
  const cancel = () => {
    const g = gesture;
    gesture = null;
    preview = null;
    if (g?.kind === 'handle' && g.moved) store.set(() => g.before, { history: false });
    paint(); render();
  };

  store.subscribe(() => {
    if (!active) return;
    if (selected && !holes().some((h) => h.id === selected)) selected = null;
    paint();
    if (!gesture) render(); // keeps the card in sync with undo/redo
  });
  return {
    enter() {
      active = true;
      map.dragPan.disable();
      map.doubleClickZoom.disable();
      box.addEventListener('pointerdown', down);
      box.addEventListener('pointermove', move);
      box.addEventListener('pointerup', up);
      box.addEventListener('pointercancel', cancel);
      render();
    },
    exit() {
      if (!active) return;
      active = false;
      gesture = null; preview = null; selected = null;
      map.dragPan.enable();
      map.doubleClickZoom.enable();
      box.removeEventListener('pointerdown', down);
      box.removeEventListener('pointermove', move);
      box.removeEventListener('pointerup', up);
      box.removeEventListener('pointercancel', cancel);
      paint();
      el.replaceChildren();
    },
    selected: () => selected,
  };
}
