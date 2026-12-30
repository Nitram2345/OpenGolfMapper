import type { LngLat } from '../geo/metric';
import { TERRAIN, TERRAIN_FALLBACK } from '../config';
import { demTile } from './demTiles';

/** Terrarium encoding: metres above sea level from one RGB pixel. */
export const terrarium = (r: number, g: number, b: number): number => r * 256 + g + b / 256 - 32768;

/** Web-Mercator tile coordinates (fractional) of a point at zoom z. */
export function tileXY([lng, lat]: LngLat, z: number): [number, number] {
  const n = 2 ** z, rad = (lat * Math.PI) / 180;
  return [((lng + 180) / 360) * n, ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n];
}

type Src = { tiles: string; maxzoom: number; tileSize: number };
const tiles = new Map<string, Promise<Uint8ClampedArray | null>>();
const failedAt = new Map<string, number>(); // tile key → time of last failure; retried after FAIL_RETRY_MS
const FAIL_RETRY_MS = 60_000;
async function loadTile(s: Src, x: number, y: number): Promise<Uint8ClampedArray | null> {
  try {
    const res = await fetch(s.tiles.replace('{z}', String(s.maxzoom)).replace('{x}', String(x)).replace('{y}', String(y)));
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

/** Height of one global pixel (column gx, row gy at the source's maxzoom); null when its tile is unavailable. */
async function pixel(s: Src, gx: number, gy: number): Promise<number | null> {
  const S = s.tileSize, x = Math.floor(gx / S), y = Math.floor(gy / S), key = `${s.tiles}|${x}/${y}`;
  if (Date.now() - (failedAt.get(key) ?? -Infinity) < FAIL_RETRY_MS) return null; // failed recently: don't hammer a source that is down
  if (!tiles.has(key)) tiles.set(key, s === TERRAIN ? demTile(s.maxzoom, x, y).then((t) => t?.px ?? null, () => null) : loadTile(s, x, y));
  const d = await tiles.get(key)!;
  if (!d) { tiles.delete(key); failedAt.set(key, Date.now()); return null; }
  const i = ((gy - y * S) * S + (gx - x * S)) * 4;
  return terrarium(d[i], d[i + 1], d[i + 2]);
}

/** Bilinear between the 4 nearest pixel centres (also across tile edges), so profiles have no steps. */
async function sample(s: Src, p: LngLat): Promise<number | null> {
  const [fx, fy] = tileXY(p, s.maxzoom), gx = fx * s.tileSize - 0.5, gy = fy * s.tileSize - 0.5; // pixel centres sit at +0.5
  const x0 = Math.floor(gx), y0 = Math.floor(gy);
  const hs = await Promise.all([[0, 0], [1, 0], [0, 1], [1, 1]].map(([dx, dy]) => pixel(s, x0 + dx, y0 + dy)));
  return hs.some((h) => h === null) ? null : bilinear(hs as number[], gx - x0, gy - y0);
}

/** Height above sea level (m): Mapterhorn, else the coarser fallback source; null when both fail (offline without cache, ocean gaps).
 *  Tiles are cached in memory (and by the service worker); a failed tile is retried after a minute. */
export async function elevationM(p: LngLat): Promise<number | null> {
  return (await sample(TERRAIN, p)) ?? sample(TERRAIN_FALLBACK, p);
}
