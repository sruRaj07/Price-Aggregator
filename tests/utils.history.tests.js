// tests/utils.history.test.js
import { ensureHistory, mergeHistoryUnique } from '../utils.js';

describe('ensureHistory', () => {
  test('initializes history when missing and limits length', () => {
    const token = { id: 't1' };
    const h = ensureHistory(token, 3);
    expect(Array.isArray(h)).toBe(true);
    token.history = [{ts:1,price:1},{ts:2,price:2},{ts:3,price:3},{ts:4,price:4}];
    const h2 = ensureHistory(token, 3);
    expect(h2.length).toBeLessThanOrEqual(3);
  });
});

describe('mergeHistoryUnique', () => {
  test('merges without duplicates', () => {
    const a = [{ts: 1, price: 10}, {ts:2, price:11}];
    const b = [{ts:2, price:11}, {ts:3, price:12}];
    const merged = mergeHistoryUnique(a, b, 10);
    expect(merged.length).toBe(3);
    expect(merged[merged.length-1].ts).toBe(3);
  });
});
