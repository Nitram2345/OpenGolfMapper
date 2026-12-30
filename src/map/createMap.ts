import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// MapLibre resolves its worker relative to its own module URL; Vite's dep
// pre-bundling and production build don't copy that file, so hand it over explicitly.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { TERRAIN } from '../config';
import { demProtocol } from './demTiles';

maplibregl.setWorkerUrl(workerUrl);
maplibregl.addProtocol('ogmdem', demProtocol); // terrain tiles; missing fine zooms are cut from coarser ones

export function createMap(container: HTMLElement): maplibregl.Map {
  const map = new maplibregl.Map({
    container,
    style: 'https://tiles.openfreemap.org/styles/liberty',
    center: [10.4, 51.1],
    zoom: 5,
    attributionControl: {},
  });
  map.addControl(new maplibregl.NavigationControl());
  map.addControl(new maplibregl.GeolocateControl({}));
  middlePan(map);
  map.on('load', () => {
    map.addSource('terrain', {
      type: 'raster-dem',
      tiles: ['ogmdem://{z}/{x}/{y}'],
      encoding: 'terrarium',
      tileSize: TERRAIN.tileSize,
      maxzoom: TERRAIN.maxzoom,
      attribution: TERRAIN.attribution,
    });
    map.addLayer({ id: 'hillshade', type: 'hillshade', source: 'terrain' });
  });
  return map;
}

/** Middle mouse button pans in every tool (MapLibre's drag pan is left-button only). Capture phase: tools and Terra Draw never see it. */
function middlePan(map: maplibregl.Map): void {
  const box = map.getCanvasContainer();
  let pan: { x: number; y: number; id: number } | null = null;
  box.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 1) return;
    e.preventDefault(); e.stopPropagation();
    pan = { x: e.clientX, y: e.clientY, id: e.pointerId };
    box.setPointerCapture(e.pointerId);
  }, true);
  box.addEventListener('pointermove', (e) => {
    if (pan?.id !== e.pointerId) return;
    e.stopPropagation();
    if (!(e.buttons & 4)) { pan = null; return; } // middle released while another button held (no pointerup then)
    map.panBy([pan.x - e.clientX, pan.y - e.clientY], { animate: false });
    pan.x = e.clientX; pan.y = e.clientY;
  }, true);
  const end = (e: PointerEvent) => { if (pan?.id === e.pointerId) { e.stopPropagation(); pan = null; } };
  box.addEventListener('pointerup', end, true);
  box.addEventListener('pointercancel', end, true);
  box.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); }, true); // no browser autoscroll
}
