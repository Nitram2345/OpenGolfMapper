import area from '@turf/area';
import union from '@turf/union';
import difference from '@turf/difference';
import intersect from '@turf/intersect';
import buffer from '@turf/buffer';
import kinks from '@turf/kinks';
import { featureCollection } from '@turf/helpers';
import { t } from '../i18n/de';
import type { Project, Target } from '../project/model';

type Site = GeoJSON.Feature<GeoJSON.Polygon>[];
type Area = GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>;

export const HA_PER_LOOP = { standard: 25, par3: 8 } as const; // Spec §6.1
export const CORRIDOR = {
  standard: { lengthM: 350, widthM: 60 }, // Par 5 may be a dogleg
  par3: { lengthM: 230, widthM: 60 },
} as const;
export interface SiteCheck { grossHa: number; netHa: number; forestHa: number; longestCorridorM: number; errors: string[] }
export type Light = 'green' | 'yellow' | 'red';

const M_PER_DEG = 111195; // turf's earth radius
const DEFAULT_PATH_WIDTH_M = 3;

const uni = (fs: Area[]): Area | null => (fs.length < 2 ? (fs[0] ?? null) : (union(featureCollection(fs)) as Area | null));

/** Gross area of the united site polygons, in hectares. */
export function siteAreaHa(site: Site): number {
  const u = uni(site);
  return u ? area(u) / 10000 : 0;
}

export function corridorLength(a: Area, widthM: number): number {
  const inner = buffer(a, -widthM / 2, { units: 'meters' }) as Area | undefined;
  if (!inner) return 0;
  const polys = inner.geometry.type === 'Polygon' ? [inner.geometry.coordinates] : inner.geometry.coordinates;
  const [lng0, lat0] = polys[0][0][0];
  const kx = M_PER_DEG * Math.cos((lat0 * Math.PI) / 180);
  const rings = polys.flat().map((r) => r.map(([x, y]) => [(x - lng0) * kx, (y - lat0) * M_PER_DEG]));
  const STEP = 20;
  let best = 0;
  for (let deg = 0; deg < 180; deg += 10) {
    const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180);
    const r = rings.map((ring) => ring.map(([x, y]) => [x * c + y * s, -x * s + y * c]));
    const vs = r.flat().map((p) => p[1]);
    const vmax = Math.max(...vs);
    for (let v = Math.min(...vs) + STEP / 2; v < vmax; v += STEP) {
      const us: number[] = [];
      for (const ring of r) {
        for (let i = 1; i < ring.length; i++) {
          const [u1, v1] = ring[i - 1], [u2, v2] = ring[i];
          if ((v1 <= v && v < v2) || (v2 <= v && v < v1)) us.push(u1 + ((v - v1) / (v2 - v1)) * (u2 - u1));
        }
      }
      us.sort((p, q) => p - q);
      for (let i = 0; i + 1 < us.length; i += 2) best = Math.max(best, us[i + 1] - us[i]);
    }
  }
  return best;
}

const ZERO: SiteCheck = { grossHa: 0, netHa: 0, forestHa: 0, longestCorridorM: 0, errors: [] };

export function checkSite(p: Project): SiteCheck {
  try {
    if (p.site.some((f) => kinks(f).features.length > 0)) return { ...ZERO, errors: [t('checkInvalid')] };
    const site = uni(p.site);
    if (!site) return { ...ZERO };
    const live = p.existing.filter((f) => !f.properties.deleted);
    const polys = (kinds: string[]): Area[] =>
      live.filter((f) => kinds.includes(f.properties.kind) && /Polygon$/.test(f.geometry.type)) as Area[];
    // One invalid OSM geometry must not sink the whole check: skip it, keep the rest.
    const safe = <T>(fn: () => T): T | null => { try { return fn(); } catch { return null; } };
    const paths = live
      .filter((f) => f.properties.kind === 'path' && /LineString$/.test(f.geometry.type))
      .map((f) => safe(() => buffer(f.geometry as GeoJSON.LineString | GeoJSON.MultiLineString, (f.properties.widthM ?? DEFAULT_PATH_WIDTH_M) / 2, { units: 'meters' }) as Area))
      .filter((a): a is Area => !!a);
    // a polygon that can't even be united with itself is unusable; the rest are united one by one
    const unionSafe = (fs: Area[]): Area | null =>
      fs.filter((f) => safe(() => uni([f, f]))).reduce<Area | null>((acc, f) => safe(() => uni(acc ? [acc, f] : [f])) ?? acc, null);
    const obstacles = unionSafe([...polys(['building', 'water', 'blocked']), ...paths]);
    const net = obstacles ? (safe(() => difference(featureCollection([site, obstacles])) as Area | null) ?? site) : site;
    const forest = unionSafe(polys(['forest']));
    const forestIn = forest ? safe(() => intersect(featureCollection([site, forest])) as Area | null) : null;
    return {
      grossHa: area(site) / 10000,
      netHa: net ? area(net) / 10000 : 0,
      forestHa: forestIn ? area(forestIn) / 10000 : 0,
      longestCorridorM: net ? corridorLength(net, CORRIDOR.standard.widthM) : 0,
      errors: [],
    };
  } catch {
    return { ...ZERO, errors: [t('checkFailed')] };
  }
}

export function rateTarget(c: SiteCheck, tg: Target): { light: Light; reasons: string[] } {
  const need = (HA_PER_LOOP[tg.profile] * tg.holes) / 9;
  const cor = CORRIDOR[tg.profile];
  const reasons: string[] = [];
  const areaOk = c.netHa >= need, areaYellow = c.netHa >= 0.8 * need;
  const corOk = c.longestCorridorM >= cor.lengthM;
  if (!areaOk) reasons.push(t('reasonArea', { net: c.netHa.toFixed(1), need: need.toFixed(1) }));
  if (!corOk) reasons.push(t('reasonCorridor', { have: Math.round(c.longestCorridorM), need: cor.lengthM }));
  const light: Light = corOk && areaOk ? 'green' : corOk && areaYellow ? 'yellow' : 'red';
  return { light, reasons };
}
