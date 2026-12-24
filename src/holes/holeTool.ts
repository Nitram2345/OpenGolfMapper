import type * as maplibregl from 'maplibre-gl';
import { bearingDeg, type LngLat } from '../geo/metric';
import { t } from '../i18n/de';
import type { Project } from '../project/model';
import type { Store } from '../state/store';
import { createMagnifier } from '../ui/magnifier';
import type { Shell } from '../ui/shell';
import { createHoleCard } from './holeCard';
import { lengthM } from './geometry';
import { allZonesOn, renderHoles, setAllZones, setHoleView } from './holeLayers';
import { newHole, type HazardKind, type Hole } from './model';
import { addHazard, moveCorner, moveHazard } from './hazards';
import { clearSpan, showSpan } from '../map/readout';
import { helpEl } from '../ui/help';

const HIT_PX = 20;
const TAP_PX = 8;
type Role = 'tee' | 'bend' | 'green' | 'yellow' | 'red' | 'corner' | 'hzbody';

export function applyDrag(h: Hole, role: Role, index: number, to: LngLat): Hole {
  if (role === 'tee') return { ...h, shaped: true, tee: to };
  if (role === 'green') return { ...h, shaped: true, green: to };
  if (role === 'yellow' || role === 'red') return { ...h, shaped: true, tees: { ...h.tees, [role]: to } };
  if (role === 'corner') return moveCorner(h, Math.floor(index / 100), index % 100, to); // index = hazard * 100 + corner
  if (role === 'hzbody') return moveHazard(h, index, to);
  return { ...h, shaped: true, bends: h.bends.map((b, i) => (i === index ? to : b)) };
}

/** Drag previews were written without history; restore the pre-drag state, then write the result as one undo step. */
export function commitDrag(store: Store<Project>, before: Project, after: Project): void {
  store.set(() => before, { history: false });
  if (JSON.stringify(before.holes) !== JSON.stringify(after.holes)) store.set(() => after); // no undo step for a drag that ends at its start
}

type Gesture =
  | { kind: 'place'; x: number; y: number; start: LngLat }
  | { kind: 'handle'; x: number; y: number; ox: number; oy: number; id: string; role: Role; index: number; before: Project; moved: boolean };

export function createHoleTool(store: Store<Project>, shell: Shell, map: maplibregl.Map, onStop: () => void) {
  let active = false;
  let selected: string | null = null;
  let gesture: Gesture | null = null;
  let preview: Hole | null = null;
  let own = false; // true while the drag itself writes to the store
  let capId: number | null = null;
  let touch = false;
  const el = shell.panelEl;
  const box = map.getCanvasContainer();
  const outer = map.getContainer();
  const cardEl = document.createElement('div');
  const hintEl = document.createElement('div'); // no hole selected: title + help behind ⓘ
  const hintTitle = document.createElement('h3');
  hintTitle.textContent = t('toolHole');
  const previewEl = document.createElement('p');
  const zonesBtn = document.createElement('button');
  zonesBtn.textContent = t('holeZonesAll');
  zonesBtn.onclick = () => { setAllZones(!allZonesOn()); paint(); render(); };
  hintEl.append(hintTitle, helpEl(t('holeHint')), previewEl, zonesBtn);
  const mag = createMagnifier(map);
  // hazard placement: "Bunker +"/"Teich +" arms it, the next tap on the map places one preset shape (then disarms)
  const ui: { placing: HazardKind | null; size: number } = { placing: null, size: 1 };
  const card = createHoleCard(cardEl, store, map, () => selected, () => select(null), ui, () => { paint(); render(); });
  const holes = () => store.get().holes ?? [];
  const live = (h: Hole) => showSpan(shell.setReadout, t('readoutHole'), h.tee, h.green, lengthM(h));

  const paint = () => {
    setHoleView({ selectedId: selected, previewId: preview?.id ?? null });
    renderHoles(map, store.get(), preview ?? undefined);
  };
  function render() {
    zonesBtn.setAttribute('aria-pressed', String(allZonesOn()));
    card.render();
    el.replaceChildren(selected ? cardEl : hintEl);
  }
  function select(id: string | null) { selected = id; ui.placing = null; paint(); render(); }

  const pt = (e: PointerEvent): [number, number] => {
    const r = box.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const hit = (x: number, y: number, layers: string[]) =>
    map.queryRenderedFeatures([[x - HIT_PX, y - HIT_PX], [x + HIT_PX, y + HIT_PX]], { layers: layers.filter((l) => map.getLayer(l)) })[0];
  // overlapping handles (e.g. tees at low zoom): take the one closest to the press
  const nearest = (x: number, y: number) => {
    const l = 'ogm-holes-handles';
    if (!map.getLayer(l)) return undefined;
    const d = (f: GeoJSON.Feature) => { const q = map.project((f.geometry as GeoJSON.Point).coordinates as [number, number]); return Math.hypot(q.x - x, q.y - y); };
    return map.queryRenderedFeatures([[x - HIT_PX, y - HIT_PX], [x + HIT_PX, y + HIT_PX]], { layers: [l] }).sort((a, b) => d(a) - d(b))[0];
  };
  const ll = (x: number, y: number): LngLat => { const c = map.unproject([x, y]); return [c.lng, c.lat]; };
  const lens = (g: Gesture, x: number, y: number) => (g.kind === 'handle' ? { x: x + g.ox, y: y + g.oy } : { x, y });
  const previewTo = (g: Extract<Gesture, { kind: 'place' }>, x: number, y: number) => {
    if (Math.hypot(x - g.x, y - g.y) < TAP_PX) { preview = null; return; }
    preview = newHole(store.get(), g.start, bearingDeg(g.start, ll(x, y)));
    previewEl.textContent = t('holePreview', { n: preview.number, m: Math.round(lengthM(preview)) });
  };

  // MapLibre listens for touch/mouse events on the canvas container. In the capture phase on its parent we hide
  // single-touch and left-mouse starts from it, so one finger places/drags; two fingers reach MapLibre and pan/zoom/rotate.
  const shield = (e: Event) => {
    if (!(e.target as Element).closest?.('.maplibregl-canvas-container')) return;
    if (e instanceof TouchEvent ? e.touches.length === 1 : (e as MouseEvent).button === 0 && !(e as MouseEvent).ctrlKey) e.stopPropagation();
  };
  // Space + left drag pans (left button belongs to the tool; middle-button pan is global, see createMap).
  let space = false, pan: { x: number; y: number; id: number } | null = null;
  const key = (e: KeyboardEvent) => {
    // shortcuts for the selected hole; ignored while typing in a field (buttons keep focus after a click, so they don't count)
    if (e.type === 'keydown' && selected && !gesture && !(e.target as Element).closest?.('input,textarea,select,[contenteditable]')) {
      if (e.key === 'Escape') { if (ui.placing) { ui.placing = null; render(); } else select(null); e.preventDefault(); return; }
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.ctrlKey && !e.metaKey && !e.altKey) { // previous/next hole by number
        const hs = [...holes()].sort((a, b) => a.number - b.number), i = hs.findIndex((h) => h.id === selected);
        const next = hs[(i + (e.key === 'ArrowRight' ? 1 : hs.length - 1)) % hs.length];
        select(next.id); map.easeTo({ center: next.green });
        e.preventDefault(); e.stopPropagation(); return;
      }
      if (card.key(e)) { e.preventDefault(); e.stopPropagation(); return; }
    }
    if (e.code !== 'Space') return;
    if (e.type === 'keyup') { space = false; return; }
    if (!(e.target as Element).closest?.('input,textarea,button,select,a,summary,[contenteditable],[tabindex],[role=button]')) { space = true; e.preventDefault(); }
  };
  const panDown = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || !space) return false;
    e.preventDefault();
    cancel();
    pan = { x: e.clientX, y: e.clientY, id: e.pointerId };
    box.setPointerCapture(e.pointerId);
    return true;
  };
  const blur = () => { space = false; };
  const down = (e: PointerEvent) => {
    if (pan) return;
    if (panDown(e)) return;
    if (!e.isPrimary || e.button > 0) { if (gesture) cancel(); return; } // 2nd finger: leave to map gestures
    const [x, y] = pt(e);
    if (selected && ui.placing) {
      const kind = ui.placing, at = ll(x, y), id = selected;
      ui.placing = null;
      store.set((p) => ({ ...p, holes: (p.holes ?? []).map((h) => (h.id === id ? addHazard(h, kind, at, ui.size) : h)), updatedAt: new Date().toISOString() }));
      render();
      return;
    }
    const handle = selected ? nearest(x, y) : undefined;
    // body of one of the selected hole's hazards: drag moves it whole (anchored at its first corner)
    const hz = handle || !selected || !map.getLayer('ogm-holes-hazards') ? undefined
      : map.queryRenderedFeatures([x, y], { layers: ['ogm-holes-hazards'] }).find((f) => f.properties.id === selected);
    if (handle) {
      const [hx, hy] = (handle.geometry as GeoJSON.Point).coordinates;
      const hp = map.project([hx, hy]);
      gesture = { kind: 'handle', x, y, ox: hp.x - x, oy: hp.y - y, id: selected!, role: handle.properties.role, index: handle.properties.index, before: store.get(), moved: false };
    } else if (hz) {
      const index = Number(hz.properties.index), c0 = holes().find((h) => h.id === selected)!.hazards![index].ring[0];
      const hp = map.project(c0);
      gesture = { kind: 'handle', x, y, ox: hp.x - x, oy: hp.y - y, id: selected!, role: 'hzbody', index, before: store.get(), moved: false };
    } else {
      const body = hit(x, y, ['ogm-holes-fairway', 'ogm-holes-green', 'ogm-holes-tees', 'ogm-holes-hazards']);
      if (body) { select(String(body.properties.id)); return; }
      gesture = { kind: 'place', x, y, start: ll(x, y) };
      el.replaceChildren(hintEl);
    }
    capId = e.pointerId;
    box.setPointerCapture(e.pointerId);
    touch = e.pointerType === 'touch';
    if (touch) mag.show(lens(gesture, x, y));
  };
  const move = (e: PointerEvent) => {
    if (pan) {
      if (e.pointerId !== pan.id) return;
      map.panBy([pan.x - e.clientX, pan.y - e.clientY], { animate: false }); pan.x = e.clientX; pan.y = e.clientY; return; }
    if (!gesture) return;
    const [x, y] = pt(e);
    if (touch) mag.show(lens(gesture, x, y));
    if (gesture.kind === 'place') { previewTo(gesture, x, y); paint(); if (preview) live(preview); return; }
    const g = gesture;
    if (!g.moved && Math.hypot(x - g.x, y - g.y) < TAP_PX / 2) return; // jitter during a tap
    g.moved = true;
    const to = ll(x + g.ox, y + g.oy);
    own = true;
    store.set((p) => ({ ...p, holes: (p.holes ?? []).map((h) => (h.id === g.id ? applyDrag(h, g.role, g.index, to) : h)) }), { history: false });
    own = false;
    const dragged = holes().find((h) => h.id === g.id);
    if (dragged) live(dragged);
  };
  const up = (e: PointerEvent) => {
    if (pan) { if (e.pointerId === pan.id) pan = null; return; }
    const g = gesture;
    gesture = null;
    mag.hide();
    clearSpan(shell.setReadout);
    if (!g) return;
    const [x, y] = pt(e);
    if (g.kind === 'handle') {
      if (g.moved) commitDrag(store, g.before, { ...store.get(), updatedAt: new Date().toISOString() });
      return;
    }
    previewTo(g, x, y);
    const h = preview ?? newHole(store.get(), g.start, map.getBearing());
    preview = null; previewEl.textContent = '';
    store.set((p) => ({ ...p, holes: [...(p.holes ?? []), h], updatedAt: new Date().toISOString() }));
    select(h.id);
  };
  const cancel = () => {
    const g = gesture;
    gesture = null;
    preview = null; previewEl.textContent = '';
    mag.hide();
    clearSpan(shell.setReadout);
    try { if (capId !== null) box.releasePointerCapture(capId); } catch { /* already released */ }
    if (g?.kind === 'handle' && g.moved) store.set(() => g.before, { history: false });
    paint(); render();
  };

  store.subscribe(() => {
    if (!active) return;
    if (gesture && !own) { gesture = null; preview = null; mag.hide(); } // store changed mid-drag (e.g. undo): abandon the drag
    if (selected && !holes().some((h) => h.id === selected)) selected = null;
    paint();
    if (!gesture && !card.isQuiet()) render(); // keeps the card in sync with undo/redo
  });
  return {
    enter() {
      active = true;
      map.doubleClickZoom.disable();
      window.addEventListener('keydown', key, true); // capture: before MapLibre's own arrow/+/- handling on the canvas
      window.addEventListener('keyup', key);
      window.addEventListener('blur', blur);
      outer.addEventListener('touchstart', shield, true);
      outer.addEventListener('mousedown', shield, true);
      map.getCanvas().style.touchAction = 'none';
      box.addEventListener('pointerdown', down);
      box.addEventListener('pointermove', move);
      box.addEventListener('pointerup', up);
      box.addEventListener('pointercancel', cancel);
      render();
    },
    exit() {
      if (!active) return;
      cancel();
      active = false;
      selected = null;
      map.doubleClickZoom.enable();
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('keyup', key);
      window.removeEventListener('blur', blur);
      space = false; pan = null;
      outer.removeEventListener('touchstart', shield, true);
      outer.removeEventListener('mousedown', shield, true);
      map.getCanvas().style.touchAction = '';
      box.removeEventListener('pointerdown', down);
      box.removeEventListener('pointermove', move);
      box.removeEventListener('pointerup', up);
      box.removeEventListener('pointercancel', cancel);
      paint();
      el.replaceChildren();
    },
    selected: () => selected,
    /** Select a hole (tool must be entered) and ease the map to it. */
    selectHole(id: string) { const h = holes().find((x) => x.id === id); if (!h) return; select(id); map.easeTo({ center: h.tee, zoom: Math.max(map.getZoom(), 16) }); },
    isGestureActive: () => gesture !== null,
  };
}
