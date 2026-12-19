import type { LngLat } from '../geo/metric';
import { TERRAIN } from '../config';

/** Terrarium encoding: metres above sea level from one RGB pixel. */
export const terrarium = (r: number, g: number, b: number): number => r * 256 + g + b / 256 - 32768;

/** Web-Mercator tile coordinates (fractional) of a point at zoom z. */
export function tileXY([lng, lat]: LngLat, z: number): [number, number] {
  const n = 2 ** z, rad = (lat * Math.PI) / 180;
  return [((lng + 180) / 360) * n, ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n];
}

const tiles = new Map<string, Promise<Uint8ClampedArray | null>>();
async function loadTile(x: number, y: number): Promise<Uint8ClampedArray | null> {
  try {
    const res = await fetch(TERRAIN.tiles.replace('{z}', String(TERRAIN.maxzoom)).replace('{x}', String(x)).replace('{y}', String(y)));
    if (!res.ok) return null;
    const bmp = await createImageBitmap(await res.blob());
    const c = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d')!;
    c.drawImage(bmp, 0, 0);
    return c.getImageData(0, 0, bmp.width, bmp.height).data;
  } catch { return null; }
}

/** Height above sea level (m) from the terrain tiles, null when unavailable (offline, ocean gaps). Tiles are cached; failures retry next call. */
// ponytail: nearest pixel at z15 (~3–5 m/px, source data ~10–30 m), bilinear if it ever matters
export async function elevationM(p: LngLat): Promise<number | null> {
  const [fx, fy] = tileXY(p, TERRAIN.maxzoom), x = Math.floor(fx), y = Math.floor(fy), key = `${x}/${y}`;
  if (!tiles.has(key)) tiles.set(key, loadTile(x, y));
  const d = await tiles.get(key)!;
  if (!d) { tiles.delete(key); return null; }
  const i = (Math.min(255, Math.floor((fy - y) * 256)) * 256 + Math.min(255, Math.floor((fx - x) * 256))) * 4;
  return terrarium(d[i], d[i + 1], d[i + 2]);
}
