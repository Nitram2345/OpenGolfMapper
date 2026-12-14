import osmtogeojson from 'osmtogeojson';
import { t } from '../i18n/de';
import type { ExistingFeature, Project } from '../project/model';
import { OSM } from '../config';
import { classify } from './classify';

export const MAX_LOAD_HA = OSM.maxLoadHa;
// ponytail: ordered public endpoints; overpass-api.de may ban shared IPs, mirrors are tried on failure.
export const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
const M_PER_DEG = 111_320;

export type OverpassErrorKind = 'rate_limited' | 'timeout' | 'network' | 'bad_response';
export class OverpassError extends Error {
  constructor(public kind: OverpassErrorKind) {
    super(t(({ rate_limited: 'overpassRateLimited', timeout: 'overpassTimeout', network: 'overpassNetwork', bad_response: 'overpassBad' } as const)[kind]));
  }
}

function bboxOf(site: GeoJSON.Feature<GeoJSON.Polygon>[], marginM: number) {
  const pts = site.flatMap((f) => f.geometry.coordinates[0]);
  const lats = pts.map((p) => p[1]), lngs = pts.map((p) => p[0]);
  const dLat = marginM / M_PER_DEG;
  const s = Math.min(...lats) - dLat, n = Math.max(...lats) + dLat;
  const dLng = marginM / (M_PER_DEG * Math.cos(((s + n) / 2) * Math.PI / 180));
  const w = Math.min(...lngs) - dLng, e = Math.max(...lngs) + dLng;
  return { s, w, n, e };
}

/** Area (ha) of the buffered bounding box the Overpass query covers. */
export function queryBboxHa(site: GeoJSON.Feature<GeoJSON.Polygon>[], marginM = OSM.bboxMarginM): number {
  const { s, w, n, e } = bboxOf(site, marginM);
  return ((n - s) * M_PER_DEG * (e - w) * M_PER_DEG * Math.cos(((s + n) / 2) * Math.PI / 180)) / 10000;
}

export function buildOverpassQuery(site: GeoJSON.Feature<GeoJSON.Polygon>[], marginM = OSM.bboxMarginM): string {
  const { s, w, n, e } = bboxOf(site, marginM);
  const bb = `(${s.toFixed(6)},${w.toFixed(6)},${n.toFixed(6)},${e.toFixed(6)})`;
  const q = (filter: string) => `nwr${filter}${bb};`;
  return `[out:json][timeout:60];(${[
    '["building"]', '["natural"~"^(water|tree|tree_row|wood|scrub|sand)$"]', '["waterway"~"^(riverbank|ditch|drain|stream|canal)$"]',
    '["landuse"~"^(reservoir|basin|forest)$"]', '["highway"]', '["barrier"="hedge"]', '["golf"="bunker"]',
    '["power"~"^(line|minor_line|tower|pole)$"]',
  ].map(q).join('')});out geom;`;
}

async function loadFrom(url: string, query: string, fetchFn: typeof fetch): Promise<unknown> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 70_000);
  const kindOf = (e: unknown): OverpassErrorKind => ((e as Error).name === 'AbortError' ? 'timeout' : 'network');
  try {
    let res: Response;
    try {
      res = await fetchFn(url, { method: 'POST', body: new URLSearchParams({ data: query }), signal: ctl.signal });
    } catch (e) { throw new OverpassError(kindOf(e)); }
    if (res.status === 429) throw new OverpassError('rate_limited');
    if (res.status === 504) throw new OverpassError('timeout');
    if (!res.ok) throw new OverpassError('bad_response');
    let json: { elements?: unknown[]; remark?: string };
    try { json = await res.json(); } catch (e) { throw new OverpassError((e as Error).name === 'AbortError' ? 'timeout' : 'bad_response'); }
    if (!Array.isArray(json.elements)) throw new OverpassError('bad_response');
    if (json.remark && /timed out|timeout/i.test(json.remark)) throw new OverpassError('timeout');
    if (!json.elements.length && json.remark) throw new OverpassError('bad_response');
    return json;
  } finally {
    clearTimeout(timer);
  }
}

export async function loadExisting(
  site: GeoJSON.Feature<GeoJSON.Polygon>[],
  fetchFn: typeof fetch = fetch,
  customUrl = '',
): Promise<ExistingFeature[]> {
  const query = buildOverpassQuery(site);
  let json: unknown, last: unknown;
  for (const url of [...(customUrl ? [customUrl] : []), ...OVERPASS_ENDPOINTS]) {
    try { json = await loadFrom(url, query, fetchFn); last = undefined; break; } catch (e) { last = e; }
  }
  if (last) throw last;
  const out: ExistingFeature[] = [];
  for (const f of osmtogeojson(json as never, { flatProperties: false }).features) {
    const tags = ((f.properties as { tags?: Record<string, string> } | null)?.tags) ?? {};
    const c = classify(tags, f.geometry.type);
    if (!c) continue;
    const osmId = String(f.id ?? (f.properties as { id?: string }).id);
    out.push({ type: 'Feature', geometry: f.geometry, properties: { id: `osm:${osmId}`, source: 'osm', osmId, tags, ...c } });
  }
  return out;
}

export function mergeExisting(p: Project, osm: ExistingFeature[]): Project {
  const keep = p.existing.filter((f) => f.properties.source === 'user' || f.properties.tags?.['ogm:edited'] === 'yes' || f.properties.deleted);
  const keptIds = new Set(keep.map((f) => f.properties.id));
  const now = new Date().toISOString();
  return { ...p, existing: [...keep, ...osm.filter((f) => !keptIds.has(f.properties.id))], existingLoadedAt: now, updatedAt: now };
}
