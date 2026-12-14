import type { LngLat } from '../geo/metric';
import type { Project } from '../project/model';
import { checkClub } from './clubRules';
import { checkFacilities } from './facilityRules';
import { checkHoles } from './holeRules';
import { checkRound } from './roundRules';
import { RULES } from './table';

export interface Finding { key: string; ruleId: string; severity: 'warn' | 'hard'; at: LngLat; holeIds: string[];
  messageKey: string; vars: Record<string, string | number> }

export const findingKey = (ruleId: string, ids: string[]): string => `${ruleId}:${[...ids].sort().join('+')}`;

export const runChecks = (p: Project): Finding[] => [...checkHoles(p), ...checkRound(p), ...checkFacilities(p), ...checkClub(p)];

const ignorable = (ruleId: string) => RULES.find((r) => r.id === ruleId)?.ignorable !== false;
const touch = (p: Project, ignored: string[], ignoreReasons: Record<string, string>): Project =>
  ({ ...p, ignored, ignoreReasons, updatedAt: new Date().toISOString() });
// ponytail: only the key is known here; ruleId is its prefix (see findingKey)
export const ignoreFinding = (p: Project, key: string, reason: string): Project =>
  reason.trim() && ignorable(key.split(':')[0]) ? touch(p, (p.ignored ?? []).includes(key) ? p.ignored! : [...(p.ignored ?? []), key],
    { ...p.ignoreReasons, [key]: reason.trim().slice(0, 200) }) : p;
export const unignoreFinding = (p: Project, key: string): Project => {
  const { [key]: _, ...rest } = p.ignoreReasons ?? {};
  return touch(p, (p.ignored ?? []).filter((k) => k !== key), rest);
};
export const splitFindings = (fs: Finding[], ignored: string[]): { open: Finding[]; ignored: Finding[] } => {
  const ig = (f: Finding) => ignored.includes(f.key) && ignorable(f.ruleId);
  return { open: fs.filter((f) => !ig(f)), ignored: fs.filter(ig) };
};
