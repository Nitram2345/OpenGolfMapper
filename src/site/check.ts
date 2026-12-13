import area from '@turf/area';
import union from '@turf/union';
import { featureCollection } from '@turf/helpers';

type Site = GeoJSON.Feature<GeoJSON.Polygon>[];

/** Gross area of the united site polygons, in hectares. */
export function siteAreaHa(site: Site): number {
  if (!site.length) return 0;
  const u = site.length === 1 ? site[0] : union(featureCollection(site));
  return u ? area(u) / 10000 : 0;
}
