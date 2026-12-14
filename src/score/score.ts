import { t } from '../i18n/de';
import { relocatedPaths } from '../existing/edit';
import { DETECTORS, detectFeatures, natureHoles } from '../features/detect';
import { holeSummary } from '../holes/holeCard';
import type { Project } from '../project/model';
import { runChecks, splitFindings } from '../rules/findings';

export interface ScorePart { key: 'signature' | 'nature' | 'findings' | 'round'; points: number; max: number; details: string[] }

const MAX = { signature: 40, nature: 20, findings: 25, round: 15 } as const;
const label = (id: string) => t(DETECTORS.find((d) => d.id === id)!.labelKey as never);
const r1 = (n: number) => Math.round(n * 10) / 10;

export function computeScore(p: Project): { total: number; max: number; parts: ScorePart[]; relocated: { id: string; lengthM: number }[] } {
  const holes = p.holes ?? [], relocated = relocatedPaths(p);
  const part = (key: ScorePart['key'], points: number, details: string[]): ScorePart => ({ key, points: holes.length ? r1(Math.max(0, Math.min(MAX[key], points))) : 0, max: MAX[key], details });
  const parts: ScorePart[] = [];
  if (!holes.length) {
    for (const k of Object.keys(MAX) as ScorePart['key'][]) parts.push(part(k, 0, [t('scoreNoHoles')]));
    return { total: 0, max: 100, parts, relocated };
  }
  const feats = detectFeatures(p), order = DETECTORS.map((d) => d.id);

  // signature: 10 per signature hole with a feature, repeated main feature halves each time
  const seen = new Map<string, number>(), sd: string[] = [];
  let sp = 0;
  for (const h of holes.filter((x) => x.signature)) {
    const f = feats[h.id] ?? [], main = order.find((id) => f.includes(id));
    if (!main) { sd.push(t('scoreSigNone', { n: h.number })); continue; }
    const k = seen.get(main) ?? 0;
    seen.set(main, k + 1);
    const pts = 10 / 2 ** k;
    sp += pts;
    sd.push(t('scoreSigHole', { n: h.number, feat: label(main), pts: String(r1(pts)).replace('.', ',') }));
  }
  if (!sd.length) sd.push(t('scoreSigNoneAny'));
  parts.push(part('signature', sp, sd));

  // nature: share of holes with a feature or forest/tree/water within 30 m of the fairway
  const nat = natureHoles(p), withNature = holes.filter((h) => (feats[h.id] ?? []).length || nat.has(h.id)).length;
  parts.push(part('nature', (withNature / holes.length) * MAX.nature, [t('scoreNatureHoles', { n: withNature, total: holes.length })]));

  // findings: only what is currently visible counts
  const { open, ignored } = splitFindings(runChecks(p), p.ignored ?? []);
  const red = open.filter((f) => f.severity === 'hard').length, yellow = open.length - red;
  parts.push(part('findings', MAX.findings - 5 * yellow - 10 * red - 2 * ignored.length, [t('scoreFindings', { red, yellow, ignored: ignored.length })]));

  // round: 5 slots x 3 points
  const has = (id: string) => open.some((f) => f.ruleId === id);
  const full = p.target?.holes === 18 && p.target.profile !== 'par3';
  const slots: [string, boolean][] = [['C10', !has('C10')], ['B8', !has('B8')], ['C11', !has('C11')],
    ...(full ? [['B1', !has('B1')], ['B2', !has('B2')]] as [string, boolean][] : [['LOOP', !has('LOOP')], ['LOOP', !has('LOOP')]] as [string, boolean][])];
  const sum = holeSummary(holes);
  parts.push(part('round', slots.filter(([, ok]) => ok).length * 3, [
    t('scoreRoundSummary', { n: sum.count, par: sum.par, km: (sum.lengthM / 1000).toFixed(1).replace('.', ',') }),
    ...[...new Set(slots.filter(([, ok]) => !ok).map(([id]) => id))].map((id) => t('scoreRoundFail', { rule: id }))]));

  return { total: r1(parts.reduce((s, q) => s + q.points, 0)), max: 100, parts, relocated };
}
