import { TERRAIN } from '../config';
import { bilinear, terrarium } from './elevation';

/** Fetched tile bytes by z/x/y; null = tile does not exist (404). Network errors are not cached (retried next time). */
const raw = new Map<string, Promise<ArrayBuffer | null>>();
function fetchRaw(z: number, x: number, y: number): Promise<ArrayBuffer | null> {
  const key = `${z}/${x}/${y}`;
  let p = raw.get(key);
  if (!p) {
    p = fetch(TERRAIN.tiles.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y))).then((r) => {
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(String(r.status));
      return r.arrayBuffer();
    });
    p.catch(() => raw.delete(key));
    raw.set(key, p);
  }
  return p;
}

async function decode(buf: ArrayBuffer): Promise<{ px: Uint8ClampedArray; size: number }> {
  const bmp = await createImageBitmap(new Blob([buf]));
  const c = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d')!;
  c.drawImage(bmp, 0, 0);
  return { px: c.getImageData(0, 0, bmp.width, bmp.height).data, size: bmp.width };
}

/** Terrarium encoding of a height into pixel i of px (inverse of terrarium()). */
export function encode(px: Uint8ClampedArray, i: number, h: number): void {
  const v = h + 32768;
  px[i] = Math.floor(v / 256); px[i + 1] = Math.floor(v) % 256; px[i + 2] = Math.round((v - Math.floor(v)) * 256) % 256; px[i + 3] = 255;
}

/**
 * Child tile (zoom z, x, y) cut out of an ancestor k levels up and scaled ×2^k. Heights are interpolated after decoding:
 * interpolating the encoded RGB bytes would break heights at byte boundaries.
 */
export function upscale(a: { px: Uint8ClampedArray; size: number }, k: number, x: number, y: number): Uint8ClampedArray {
  const S = a.size, f = 2 ** k, ox = (x % f) * (S / f), oy = (y % f) * (S / f), out = new Uint8ClampedArray(S * S * 4);
  const h = (i: number, j: number) => { const q = (Math.min(S - 1, Math.max(0, j)) * S + Math.min(S - 1, Math.max(0, i))) * 4; return terrarium(a.px[q], a.px[q + 1], a.px[q + 2]); };
  for (let r = 0; r < S; r++) for (let c = 0; c < S; c++) {
    // ponytail: edge pixels clamp to the ancestor's border instead of reading its neighbour tile (sub-pixel seam)
    const u = ox + (c + 0.5) / f - 0.5, v = oy + (r + 0.5) / f - 0.5, i = Math.floor(u), j = Math.floor(v);
    encode(out, (r * S + c) * 4, bilinear([h(i, j), h(i + 1, j), h(i, j + 1), h(i + 1, j + 1)], u - i, v - j));
  }
  return out;
}

const dems = new Map<string, Promise<{ px: Uint8ClampedArray; size: number; bytes?: ArrayBuffer } | null>>();
/**
 * Terrarium tile z/x/y: the real one, or — where the source has no tile this fine (resolution varies by country) —
 * cut from the nearest coarser ancestor down to TERRAIN.minzoom. null when nothing exists; rejects on network errors.
 */
export function demTile(z: number, x: number, y: number) {
  const key = `${z}/${x}/${y}`;
  let p = dems.get(key);
  if (!p) {
    p = (async () => {
      const own = await fetchRaw(z, x, y);
      if (own) return { ...(await decode(own)), bytes: own };
      for (let k = 1; z - k >= TERRAIN.minzoom; k++) {
        const b = await fetchRaw(z - k, x >> k, y >> k);
        if (b) { const a = await decode(b); return { px: upscale(a, k, x, y), size: a.size }; }
      }
      return null;
    })();
    p.catch(() => dems.delete(key));
    dems.set(key, p);
  }
  return p;
}

/** MapLibre protocol `ogmdem://z/x/y`: hillshade gets the same real-or-upscaled tiles as the height readouts. */
export async function demProtocol(params: { url: string }): Promise<{ data: ArrayBuffer }> {
  const [z, x, y] = params.url.replace('ogmdem://', '').split('/').map(Number);
  const t = await demTile(z, x, y);
  if (!t) throw new Error('no terrain tile');
  if (t.bytes) return { data: t.bytes.slice(0) }; // copy: MapLibre may transfer (detach) the buffer to its worker
  const c = new OffscreenCanvas(t.size, t.size);
  c.getContext('2d')!.putImageData(new ImageData(t.px as Uint8ClampedArray<ArrayBuffer>, t.size, t.size), 0, 0);
  return { data: await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer() };
}
