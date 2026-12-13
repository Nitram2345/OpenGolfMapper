import type { LngLat } from '../geo/metric';
import type { Project } from '../project/model';
import { checkHoles } from './holeRules';
import { checkRound } from './roundRules';

export interface Finding { key: string; ruleId: string; severity: 'warn' | 'hard'; at: LngLat; holeIds: string[];
  messageKey: string; vars: Record<string, string | number> }

export const findingKey = (ruleId: string, ids: string[]): string => `${ruleId}:${[...ids].sort().join('+')}`;

export const runChecks = (p: Project): Finding[] => [...checkHoles(p), ...checkRound(p)];

const touch = (p: Project, ignored: string[]): Project => ({ ...p, ignored, updatedAt: new Date().toISOString() });
export const ignoreFinding = (p: Project, key: string): Project =>
  touch(p, (p.ignored ?? []).includes(key) ? p.ignored! : [...(p.ignored ?? []), key]);
export const unignoreFinding = (p: Project, key: string): Project => touch(p, (p.ignored ?? []).filter((k) => k !== key));
export const splitFindings = (fs: Finding[], ignored: string[]): { open: Finding[]; ignored: Finding[] } => ({
  open: fs.filter((f) => !ignored.includes(f.key)), ignored: fs.filter((f) => ignored.includes(f.key)) });
