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

/** Bilinear blend of the 4 surrounding pixel heights [top-left, top-right, bottom-left, bottom-right] at fraction (tx, ty). */
export const bilinear = ([a, b, c, d]: number[], tx: number, ty: number): number =>
  (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;

/** Height of one global pixel (column gx, row gy at zoom maxzoom); null when its tile is unavailable. */
async function pixel(gx: number, gy: number): Promise<number | null> {
  const S = TERRAIN.tileSize, x = Math.floor(gx / S), y = Math.floor(gy / S), key = `${x}/${y}`;
  if (!tiles.has(key)) tiles.set(key, loadTile(x, y));
  const d = await tiles.get(key)!;
  if (!d) { tiles.delete(key); return null; }
  const i = ((gy - y * S) * S + (gx - x * S)) * 4;
  return terrarium(d[i], d[i + 1], d[i + 2]);
}

/** Height above sea level (m) from the terrain tiles, null when unavailable (offline, ocean gaps). Tiles are cached; failures retry next call.
 *  Bilinear between the 4 nearest pixel centres (also across tile edges), so profiles have no steps. */
export async function elevationM(p: LngLat): Promise<number | null> {
  const [fx, fy] = tileXY(p, TERRAIN.maxzoom), gx = fx * TERRAIN.tileSize - 0.5, gy = fy * TERRAIN.tileSize - 0.5; // pixel centres sit at +0.5
  const x0 = Math.floor(gx), y0 = Math.floor(gy);
  const hs = await Promise.all([[0, 0], [1, 0], [0, 1], [1, 1]].map(([dx, dy]) => pixel(x0 + dx, y0 + dy)));
  return hs.some((h) => h === null) ? null : bilinear(hs as number[], gx - x0, gy - y0);
}
