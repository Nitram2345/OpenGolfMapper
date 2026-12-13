import { expect, test } from 'vitest';
import { newProject } from '../project/model';
import { newHole, setPar } from './model';
import { holeSummary } from './holeCard';

test('holeSummary', () => {
  const p = newProject();
  const a = newHole(p, [13.1, 52.37], 0);
  const b = setPar(newHole({ ...p, holes: [a] }, [13.11, 52.37], 0), 4);
  expect(holeSummary([a, b])).toEqual({ count: 2, par: 7, lengthM: expect.closeTo(530, 0) });
  expect(holeSummary([])).toEqual({ count: 0, par: 0, lengthM: 0 });
});
