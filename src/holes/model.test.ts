import { expect, test } from 'vitest';
import { newProject } from '../project/model';
import { deleteHole, moveHoleNumber, newHole } from './model';

const tee: [number, number] = [13.1, 52.37];
test('deleteHole nummeriert neu, moveHoleNumber tauscht', () => {
  let p = newProject(); const a = newHole(p, tee, 0); p = { ...p, holes: [a] };
  const b = newHole(p, tee, 90); const hs = [a, b];
  expect(b.number).toBe(2);
  expect(moveHoleNumber(hs, b.id, -1).find((h) => h.id === b.id)!.number).toBe(1);
  expect(deleteHole(hs, a.id)[0].number).toBe(1);
});
