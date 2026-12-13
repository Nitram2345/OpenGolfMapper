import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// MapLibre resolves its worker relative to its own module URL; Vite's dep
// pre-bundling and production build don't copy that file, so hand it over explicitly.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';

maplibregl.setWorkerUrl(workerUrl);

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
  map.on('load', () => {
    map.addSource('terrain', {
      type: 'raster-dem',
      tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
      encoding: 'terrarium',
      tileSize: 256,
      maxzoom: 15,
      attribution: 'Terrain: AWS Terrain Tiles',
    });
    map.addLayer({ id: 'hillshade', type: 'hillshade', source: 'terrain' });
  });
  return map;
}
