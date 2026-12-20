import { distM, type LngLat } from '../geo/metric';
import { t } from '../i18n/de';
import { elevationM } from './elevation';

let seq = 0;
/** Live readout "label · distance · height diff a→b" while dragging; height arrives async (cached tiles: same frame), latest call wins. */
export function showSpan(set: (s: string | null) => void, label: string, a: LngLat, b: LngLat, lenM = distM(a, b)): void {
  const n = ++seq, m = Math.round(lenM);
  void Promise.all([elevationM(a), elevationM(b)]).then(([ha, hb]) => {
    if (n !== seq) return;
    const d = ha == null || hb == null ? '–' : `${Math.round(hb - ha) > 0 ? '+' : ''}${Math.round(hb - ha)}`;
    set(t('readout', { label, m, h: d }));
  });
}
export function clearSpan(set: (s: string | null) => void): void { seq++; set(null); }

/** Segment being drawn: cursor is the last free coordinate (polygon rings repeat the first point at the end), anchor the previous distinct one. */
export function drawingSegment(g: GeoJSON.Geometry): [LngLat, LngLat] | null {
  const c = (g.type === 'Polygon' ? g.coordinates[0].slice(0, -1) : g.type === 'LineString' ? g.coordinates : []) as LngLat[];
  const cur = c[c.length - 1];
  for (let j = c.length - 2; j >= 0; j--) if (c[j][0] !== cur[0] || c[j][1] !== cur[1]) return [c[j], cur];
  return null;
}
