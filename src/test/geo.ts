export const square = (lng: number, lat: number, size: number): GeoJSON.Polygon => ({
  type: 'Polygon',
  coordinates: [[[lng, lat], [lng + size, lat], [lng + size, lat + size], [lng, lat + size], [lng, lat]]],
});

export const feat = (geometry: GeoJSON.Polygon, id = 'a'): GeoJSON.Feature<GeoJSON.Polygon, { id: string }> =>
  ({ type: 'Feature', properties: { id }, geometry });

const M_LAT = 111195; // metres per degree latitude (turf's earth radius)
/** Rectangle with SW corner at lng/lat and the given size in metres. */
export const rect = (lng: number, lat: number, widthM: number, heightM: number): GeoJSON.Polygon => {
  const w = widthM / (M_LAT * Math.cos((lat * Math.PI) / 180)), h = heightM / M_LAT;
  return { type: 'Polygon', coordinates: [[[lng, lat], [lng + w, lat], [lng + w, lat + h], [lng, lat + h], [lng, lat]]] };
};
/** Self-intersecting polygon. */
export const bowtie: GeoJSON.Polygon = { type: 'Polygon', coordinates: [[[13, 52], [13.01, 52.01], [13.01, 52], [13, 52.01], [13, 52]]] };
