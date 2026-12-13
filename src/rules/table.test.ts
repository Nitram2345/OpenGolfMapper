import { expect, test } from 'vitest';
import { newProject } from '../project/model';
import { ruleValue } from './table';
import { setRuleOverride } from './rulesSettings';

test('Override setzen/zurücksetzen, ungültig ignoriert', () => {
  let p = setRuleOverride(newProject(), 'C1.minM', 50); expect(ruleValue(p, 'C1', 'minM')).toBe(50);
  p = setRuleOverride(p, 'C1.minM', -3); expect(ruleValue(p, 'C1', 'minM')).toBe(50);
  p = setRuleOverride(p, 'C1.minM', NaN); expect(ruleValue(p, 'C1', 'minM')).toBe(50);
  p = setRuleOverride(p, 'C1.minM', null); expect(ruleValue(p, 'C1', 'minM')).toBe(60);
  expect(p.ruleOverrides).toEqual({});
});
