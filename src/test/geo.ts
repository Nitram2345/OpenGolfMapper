export const square = (lng: number, lat: number, size: number): GeoJSON.Polygon => ({
  type: 'Polygon',
  coordinates: [[[lng, lat], [lng + size, lat], [lng + size, lat + size], [lng, lat + size], [lng, lat]]],
});

export const feat = (geometry: GeoJSON.Polygon, id = 'a'): GeoJSON.Feature<GeoJSON.Polygon, { id: string }> =>
  ({ type: 'Feature', properties: { id }, geometry });
