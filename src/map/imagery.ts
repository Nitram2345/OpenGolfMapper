import type * as maplibregl from 'maplibre-gl';
import type { Settings } from '../ui/settings';
import { IMAGERY_STEPS } from '../config';

export function nextImageryStep(on: boolean, opacity: number): { on: boolean; opacity: number } {
  if (!on) return { on: true, opacity: IMAGERY_STEPS[0] };
  const n = IMAGERY_STEPS.find((x) => x > opacity + 1e-9);
  return n === undefined ? { on: false, opacity } : { on: true, opacity: n };
}

export const IMAGERY_PRESETS = [
  {
    id: 'bb-dop',
    name: 'Brandenburg DOP (LGB)',
    // CORS verified: access-control-allow-origin: *
    url: 'https://isk.geobasis-bb.de/mapproxy/dop20c/service/wms',
    layers: 'bebb_dop20c',
    attribution: '© GeoBasis-DE/LGB, dl-de/by-2-0',
  },
];

export interface ImagerySource {
  tiles: string[];
  tileSize: number;
  attribution: string;
}

export function imagerySource(s: Pick<Settings, 'imagery' | 'esriKey'>): ImagerySource | null {
  if (s.imagery === 'esri') {
    if (!s.esriKey) return null;
    return {
      tiles: [
        `https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=${encodeURIComponent(s.esriKey)}`,
      ],
      tileSize: 256,
      attribution: 'Powered by Esri',
    };
  }
  if (s.imagery.startsWith('wms:')) {
    const p = IMAGERY_PRESETS.find((x) => x.id === s.imagery.slice(4));
    if (!p) return null;
    return {
      tiles: [
        `${p.url}?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=${p.layers}&STYLES=&SRS=EPSG:3857&BBOX={bbox-epsg-3857}&WIDTH=256&HEIGHT=256&FORMAT=image/jpeg`,
      ],
      tileSize: 256,
      attribution: p.attribution,
    };
  }
  return null;
}

export function applyImagery(map: maplibregl.Map, s: Pick<Settings, 'imagery' | 'esriKey' | 'imageryOn' | 'imageryOpacity'>): void {
  if (map.getLayer('imagery')) map.removeLayer('imagery');
  if (map.getSource('imagery')) map.removeSource('imagery');
  const src = imagerySource(s);
  if (!src || !s.imageryOn) return;
  map.addSource('imagery', { type: 'raster', ...src });
  // below the first basemap label layer (labels stay readable), else hillshade, else the first project layer: ogm-* always stay on top
  const layers = map.getStyle().layers;
  const before = layers.find((l) => l.type === 'symbol' && !l.id.startsWith('ogm-'))?.id ?? (map.getLayer('hillshade') ? 'hillshade' : layers.find((l) => l.id.startsWith('ogm-'))?.id);
  map.addLayer({ id: 'imagery', type: 'raster', source: 'imagery', paint: { 'raster-opacity': s.imageryOpacity } }, before);
}
