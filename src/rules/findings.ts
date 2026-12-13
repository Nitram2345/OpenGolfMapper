import type { LngLat } from '../geo/metric';
import type { Project } from '../project/model';
import { checkHoles } from './holeRules';
import { checkRound } from './roundRules';

export interface Finding { key: string; ruleId: string; severity: 'warn' | 'hard'; at: LngLat; holeIds: string[];
  messageKey: string; vars: Record<string, string | number> }

export const findingKey = (ruleId: string, ids: string[]): string => `${ruleId}:${[...ids].sort().join('+')}`;

export const runChecks = (p: Project): Finding[] => [...checkHoles(p), ...checkRound(p)];
