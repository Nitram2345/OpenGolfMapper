import { expect, test } from 'vitest';
import { newProject } from '../project/model';
import { deleteHole, moveHoleNumber, newHole, setHoleNumber, type Hole } from './model';

const tee: [number, number] = [13.1, 52.37];
const mk = (nums: number[]): Hole[] => nums.map((n) => ({ ...newHole(newProject(), tee, 0), number: n }));
const nums = (hs: Hole[]) => hs.map((h) => h.number);
const unique = (hs: Hole[]) => new Set(nums(hs)).size === hs.length;

test('setHoleNumber: free sets, taken swaps, invalid unchanged', () => {
  const [a, b] = mk([1, 2]);
  expect(nums(setHoleNumber([a, b], a.id, 7))).toEqual([7, 2]);
  expect(nums(setHoleNumber([a, b], a.id, 2))).toEqual([2, 1]);
  for (const n of [0, -1, 1.5, NaN, 37]) expect(setHoleNumber([a, b], a.id, n)).toEqual([a, b]);
});

test('moveHoleNumber works across gaps', () => {
  const [a, b] = mk([1, 5]);
  expect(nums(moveHoleNumber([a, b], b.id, -1))).toEqual([1, 4]);
  expect(nums(moveHoleNumber([a, b], a.id, 1))).toEqual([2, 5]);
  expect(moveHoleNumber([a, b], a.id, -1)).toEqual([a, b]);
});

test('newHole takes smallest free number', () => {
  const hs = mk([1, 3]);
  expect(newHole({ ...newProject(), holes: hs }, tee, 0).number).toBe(2);
  expect(newHole({ ...newProject(), holes: mk([2]) }, tee, 0).number).toBe(1);
});

test('deleteHole keeps numbers; numbers stay unique over ops', () => {
  let hs = mk([1, 2, 3]);
  expect(nums(deleteHole(hs, hs[0].id))).toEqual([2, 3]);
  hs = deleteHole(hs, hs[1].id);
  hs = [...hs, newHole({ ...newProject(), holes: hs }, tee, 0)];
  hs = setHoleNumber(hs, hs[0].id, 3);
  hs = moveHoleNumber(hs, hs[1].id, 1);
  hs = setHoleNumber(hs, hs[0].id, 20);
  expect(unique(hs)).toBe(true);
  expect(hs).toHaveLength(3);
});
