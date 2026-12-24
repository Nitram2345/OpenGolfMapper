import { DETECT } from '../config';
import { de } from '../i18n/de';
import { localFrame, type LngLat } from '../geo/metric';
import { landingZone, lengthM } from '../holes/geometry';
import type { Hole } from '../holes/model';
import { hazardPolygon } from '../holes/hazards';
import type { ExistingFeature, Project } from '../project/model';
import { GREEN_R, STEP_M, boxOf, hit, inside, lerp, min2, near, ptSeg, segLen, segsOf, toObj, type Obj, type P, type Seg } from '../rules/holeRules';

export type FeatureId = 'clearing' | 'overWater' | 'greenWater' | 'doglegTrees' | 'overHedge' | 'sandBunker';
export interface DetectCtx { line: P[]; segs: Seg[]; len: number; green: P; objs: Obj[]; toM: (p: LngLat) => P }
export interface Detector { id: FeatureId; labelKey: keyof typeof de; detect(h: Hole, ctx: DetectCtx): boolean }

// thresholds live in config.ts (not in RULES); move to RULES if designers need to tune them
const { clearFrac: CLEAR_FRAC, clearRingM: CLEAR_RING_M, halfFairwayM: CLEAR_HALF_FAIRWAY_M, treeRowM: TREE_ROW_M, waterEndM: WATER_END_M,
  greenWaterM: GREEN_WATER_M, doglegDeg: DOGLEG_DEG, sandGreenM: SAND_GREEN_M, sandLandingM: SAND_LANDING_M, prefilterM: PRE_M } = DETECT; // PRE_M covers ring 33 m, sand 40 m + green radius

const distTo = (q: P, o: Obj) => (o.rings.length && inside(q, o.rings) ? 0 : Math.min(...o.segs.map(([a, b]) => ptSeg(q, a, b).d)));
const of = (c: DetectCtx, ...k: Obj['kind'][]) => c.objs.filter((o) => k.includes(o.kind));
const bearing = (a: P, b: P) => (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI;
const turn = (a: P, b: P, c: P) => { const d = Math.abs(bearing(b, c) - bearing(a, b)) % 360; return d > 180 ? 360 - d : d; };
/** Arc-length positions where the play line crosses an object outline. */
function crossings(c: DetectCtx, o: Obj): number[] {
  const out: number[] = [];
  let acc = 0;
  for (const [a, b] of c.segs) {
    const l = segLen([a, b]);
    for (const [p, q] of o.segs) { const t = hit(a, b, p, q); if (t !== null) out.push(acc + t * l); }
    acc += l;
  }
  return out;
}

// New feature = add its id to FeatureId, its label key to de.ts, and one entry here.
export const DETECTORS: Detector[] = [
  { id: 'clearing', labelKey: 'featClearing', detect: (h, c) => {
    if (h.par !== 3) return false;
    const trees = of(c, 'forest', 'tree_row');
    if (!trees.length) return false;
    // ponytail: "30 m ring around the fairway" approximated by samples every 10 m on both sides of the play line at
    // half-width + 15 m (ring centre) plus 8 points around the green; exact buffer difference not worth it
    const pts: P[] = [];
    for (const [a, b] of c.segs) {
      const l = segLen([a, b]);
      if (!l) continue;
      const nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l, off = CLEAR_HALF_FAIRWAY_M + CLEAR_RING_M;
      for (let i = 0, n = Math.max(1, Math.ceil(l / STEP_M)); i <= n; i++) {
        const q = lerp(a, b, i / n);
        pts.push([q[0] + nx * off, q[1] + ny * off], [q[0] - nx * off, q[1] - ny * off]);
      }
    }
    for (let i = 0; i < 8; i++) pts.push([c.green[0] + (GREEN_R + CLEAR_RING_M) * Math.cos(i * Math.PI / 4), c.green[1] + (GREEN_R + CLEAR_RING_M) * Math.sin(i * Math.PI / 4)]);
    const hits = pts.filter((q) => trees.some((o) => (o.kind === 'forest' ? inside(q, o.rings) : distTo(q, o) <= TREE_ROW_M))).length;
    return hits / pts.length >= CLEAR_FRAC;
  } },
  { id: 'overWater', labelKey: 'featOverWater', detect: (_, c) =>
    of(c, 'water').some((o) => crossings(c, o).some((s) => s < c.len - WATER_END_M)) },
  { id: 'greenWater', labelKey: 'featGreenWater', detect: (_, c) =>
    of(c, 'water').some((o) => distTo(c.green, o) - GREEN_R <= GREEN_WATER_M) },
  { id: 'doglegTrees', labelKey: 'featDoglegTrees', detect: (_, c) => {
    const trees = of(c, 'forest', 'tree');
    for (let i = 1; i + 1 < c.line.length; i++) {
      const [a, b, d] = [c.line[i - 1], c.line[i], c.line[i + 1]];
      if (turn(a, b, d) < DOGLEG_DEG) continue;
      const tri: P[] = [c.line[0], b, d, c.line[0]];
      // forest counts when a vertex lies in the triangle or the triangle centroid lies in the forest (polygon swallows it)
      const mid: P = [(c.line[0][0] + b[0] + d[0]) / 3, (c.line[0][1] + b[1] + d[1]) / 3];
      if (trees.some((o) => o.segs.some(([p]) => inside(p, [tri])) || (o.rings.length > 0 && inside(mid, o.rings)))) return true;
    }
    return false;
  } },
  { id: 'overHedge', labelKey: 'featOverHedge', detect: (_, c) => of(c, 'hedge').some((o) => crossings(c, o).length > 0) },
  { id: 'sandBunker', labelKey: 'featSandBunker', detect: (h, c) => {
    const sand = of(c, 'sand');
    if (!sand.length) return false;
    const lz = landingZone(h), land = lz ? segsOf(lz.coordinates.map((q) => c.toM(q as LngLat))) : [];
    return sand.some((o) => distTo(c.green, o) - GREEN_R <= SAND_GREEN_M || (land.length > 0 && min2(land, o.segs).d <= SAND_LANDING_M)
      || (o.rings.length > 0 && land.some(([a]) => inside(a, o.rings))));
  } },
];

export type Ctx0 = { toM: (p: LngLat) => P; objs: Obj[] };
function ctxFor(h: Hole, c0: Ctx0): DetectCtx {
  const line = [h.tee, ...h.bends, h.green].map(c0.toM), box = boxOf(line);
  return { line, segs: segsOf(line), len: lengthM(h), green: line[line.length - 1], toM: c0.toM, objs: c0.objs.filter((o) => near(o.box, box, PRE_M)) };
}
export const ctx0 = (p: Project, origin: LngLat): Ctx0 => {
  const { toM } = localFrame(origin);
  // planned bunkers/ponds count like existing sand/water for feature detection
  const planned: ExistingFeature[] = (p.holes ?? []).flatMap((h) => (h.hazards ?? []).map((z) => ({ type: 'Feature', geometry: hazardPolygon(z),
    properties: { id: z.id, kind: z.kind === 'pond' ? 'water' : 'sand', source: 'user' } } as ExistingFeature)));
  return { toM, objs: [...p.existing.filter((f) => !f.properties.deleted), ...planned].map((f) => toObj(f, toM)).filter((o): o is Obj => !!o) };
};
const run = (h: Hole, c0: Ctx0): FeatureId[] => { const c = ctxFor(h, c0); return DETECTORS.filter((d) => d.detect(h, c)).map((d) => d.id); };

export function detectHole(p: Project, h: Hole): FeatureId[] {
  return run(h, ctx0(p, (p.holes ?? [])[0]?.tee ?? h.tee));
}
export function detectFeatures(p: Project, shared?: Ctx0): Record<string, FeatureId[]> {
  const holes = p.holes ?? [];
  if (!holes.length) return {};
  const c0 = shared ?? ctx0(p, holes[0].tee);
  return Object.fromEntries(holes.map((h) => [h.id, run(h, c0)]));
}

const NATURE: Obj['kind'][] = ['forest', 'tree', 'tree_row', 'water'];
const NATURE_NEAR_M = CLEAR_HALF_FAIRWAY_M + DETECT.natureM;
/** Ids of holes with forest/tree/water within 30 m of the fairway edge (half-width + 30 m of the play line). */
export function natureHoles(p: Project, shared?: Ctx0): Set<string> {
  const holes = p.holes ?? [], out = new Set<string>();
  if (!holes.length) return out;
  const c0 = shared ?? ctx0(p, holes[0].tee);
  for (const h of holes) {
    const c = ctxFor(h, c0);
    if (of(c, ...NATURE).some((o) => c.line.some((q) => o.rings.length && inside(q, o.rings)) || min2(c.segs, o.segs).d <= NATURE_NEAR_M)) out.add(h.id);
  }
  return out;
}
