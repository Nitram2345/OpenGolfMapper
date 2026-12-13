export type LngLat = [number, number];

export const M_PER_DEG = 111195; // turf's earth radius

/** Local flat metre frame around origin (x east, y north). Good for sites of a few km. */
export function localFrame(origin: LngLat) {
  const kx = M_PER_DEG * Math.cos((origin[1] * Math.PI) / 180);
  return {
    toM: (p: LngLat): [number, number] => [(p[0] - origin[0]) * kx, (p[1] - origin[1]) * M_PER_DEG],
    toLngLat: (m: [number, number]): LngLat => [origin[0] + m[0] / kx, origin[1] + m[1] / M_PER_DEG],
  };
}

export function distM(a: LngLat, b: LngLat): number {
  const [x, y] = localFrame(a).toM(b);
  return Math.hypot(x, y);
}

/** 0 = north, clockwise. */
export function bearingDeg(a: LngLat, b: LngLat): number {
  const [x, y] = localFrame(a).toM(b);
  return ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;
}

export function destination(a: LngLat, bearing: number, m: number): LngLat {
  const r = (bearing * Math.PI) / 180;
  return localFrame(a).toLngLat([m * Math.sin(r), m * Math.cos(r)]);
}
