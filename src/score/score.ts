import { DETECT, SCORE } from '../config';
import { t } from '../i18n/de';
import { relocatedPaths } from '../existing/edit';
import { ctx0, DETECTORS, detectFeatures, natureHoles } from '../features/detect';
import { holeSummary } from '../holes/holeCard';
import type { Project } from '../project/model';
import { runChecks, splitFindings } from '../rules/findings';

export interface ScorePart { key: 'signature' | 'nature' | 'findings' | 'round'; points: number; max: number; details: string[] }

const MAX = SCORE.max;
const label = (id: string) => t(DETECTORS.find((d) => d.id === id)!.labelKey as never);
const r1 = (n: number) => Math.round(n * 10) / 10;

export function computeScore(p: Project): { total: number; max: number; parts: ScorePart[]; relocated: { id: string; lengthM: number }[] } {
  const holes = p.holes ?? [], relocated = relocatedPaths(p);
  const part = (key: ScorePart['key'], points: number, details: string[], max: number = MAX[key]): ScorePart => ({ key, points: holes.length ? r1(Math.max(0, Math.min(max, points))) : 0, max, details });
  const parts: ScorePart[] = [];
  if (!holes.length) {
    for (const k of Object.keys(MAX) as ScorePart['key'][]) parts.push(part(k, 0, [t('scoreNoHoles')]));
    return { total: 0, max: 100, parts, relocated };
  }
  const c0 = ctx0(p, holes[0].tee), feats = detectFeatures(p, c0), order = DETECTORS.map((d) => d.id);

  // signature: 10 per signature hole with a feature, repeated main feature halves each time
  const seen = new Map<string, number>(), sd: string[] = [];
  let sp = 0;
  for (const h of holes.filter((x) => x.signature)) {
    const f = feats[h.id] ?? [], main = order.find((id) => f.includes(id));
    if (!main) { sd.push(t('scoreSigNone', { n: h.number })); continue; }
    const k = seen.get(main) ?? 0;
    seen.set(main, k + 1);
    const pts = SCORE.sigPoints / SCORE.sigDecay ** k;
    sp += pts;
    sd.push(t('scoreSigHole', { n: h.number, feat: label(main), pts: String(r1(pts)).replace('.', ',') }));
  }
  if (!sd.length) sd.push(t('scoreSigNoneAny'));
  parts.push(part('signature', sp, sd));

  // nature: share of holes with a feature or forest/tree/water within 30 m of the fairway
  const nat = natureHoles(p, c0), withNature = holes.filter((h) => (feats[h.id] ?? []).length || nat.has(h.id)).length;
  parts.push(part('nature', (withNature / holes.length) * MAX.nature, [t('scoreNatureHoles', { n: withNature, total: holes.length, m: DETECT.natureM })]));

  // findings: only what is currently visible counts
  const { open, ignored } = splitFindings(runChecks(p), p.ignored ?? []);
  const red = open.filter((f) => f.severity === 'hard').length, yellow = open.length - red;
  const tg = p.target, scale = tg ? Math.min(1, holes.length / tg.holes) : 1; // unfinished course: findings part scaled down
  parts.push(part('findings', (MAX.findings - SCORE.penaltyYellow * yellow - SCORE.penaltyRed * red - SCORE.penaltyIgnored * ignored.length) * scale, [t('scoreFindings', { red, yellow, ignored: ignored.length })]));

  // round: 3 points per slot; 0 until the course has all its target holes. par3 profile only has B8/C11.
  const has = (id: string) => open.some((f) => f.ruleId === id);
  const par3 = tg?.profile === 'par3', complete = !!tg && holes.length === tg.holes;
  const ids = par3 ? ['B8', 'C11'] : tg?.holes === 18 ? ['C10', 'B8', 'C11', 'B1', 'B2'] : ['C10', 'B8', 'C11', 'LOOP', 'LOOP']; // ponytail: LOOP twice = two loop slots (one per 9-hole loop)
  const sum = holeSummary(holes);
  const fails = complete ? ids.filter((id) => has(id)) : [];
  parts.push(part('round', complete ? (ids.length - fails.length) * SCORE.roundSlotPoints : 0, [
    t('scoreRoundSummary', { n: sum.count, par: sum.par, km: (sum.lengthM / 1000).toFixed(1).replace('.', ',') }),
    ...(complete ? [...new Set(fails)].map((id) => t('scoreRoundFail', { rule: id })) : [t('scoreRoundIncomplete', { n: holes.length, total: tg?.holes ?? '?' })])], ids.length * SCORE.roundSlotPoints));

  const max = parts.reduce((s, q) => s + q.max, 0);
  return { total: r1(parts.reduce((s, q) => s + q.points, 0)), max, parts, relocated };
}
