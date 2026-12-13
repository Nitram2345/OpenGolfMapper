import type * as maplibregl from 'maplibre-gl';

const SIZE = 120, ZOOM = 2, GAP = 60;

/** Round 2x loupe shown above the finger (below it near the top edge); pixels are copied from the map canvas on each render. */
export function createMagnifier(map: maplibregl.Map): { show(point: { x: number; y: number }): void; hide(): void } {
  const dpr = window.devicePixelRatio || 1;
  const c = document.createElement('canvas');
  c.width = c.height = SIZE * dpr;
  Object.assign(c.style, { position: 'absolute', width: `${SIZE}px`, height: `${SIZE}px`, borderRadius: '50%',
    border: '2px solid #fff', boxShadow: '0 2px 8px rgba(0,0,0,.5)', pointerEvents: 'none', display: 'none', zIndex: '5' });
  c.dataset.magnifier = '';
  map.getContainer().append(c);
  const ctx = c.getContext('2d')!;
  let at: { x: number; y: number } | null = null;

  const draw = () => {
    if (!at) return;
    const src = (SIZE / ZOOM) * dpr;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(map.getCanvas(), at.x * dpr - src / 2, at.y * dpr - src / 2, src, src, 0, 0, c.width, c.height);
    ctx.strokeStyle = '#d00'; ctx.lineWidth = dpr;
    ctx.beginPath();
    ctx.moveTo(c.width / 2 - 10 * dpr, c.height / 2); ctx.lineTo(c.width / 2 + 10 * dpr, c.height / 2);
    ctx.moveTo(c.width / 2, c.height / 2 - 10 * dpr); ctx.lineTo(c.width / 2, c.height / 2 + 10 * dpr);
    ctx.stroke();
  };
  map.on('render', draw); // copying inside the render event works without preserveDrawingBuffer

  return {
    show(p) {
      at = p;
      const above = p.y - GAP - SIZE;
      c.style.left = `${p.x - SIZE / 2}px`;
      c.style.top = `${above >= 0 ? above : p.y + GAP}px`;
      c.style.display = 'block';
      map.triggerRepaint();
    },
    hide() { at = null; c.style.display = 'none'; },
  };
}
