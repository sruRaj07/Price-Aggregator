// tests/client.tokensmap.test.js
import { mergeHistoryUnique } from '../utils.js';

test('client merge history logic works', () => {
  const a = [{ts:1, price:1}, {ts:2, price:2}];
  const b = [{ts:2, price:2}, {ts:3, price:3}];
  const merged = mergeHistoryUnique(a, b, 10);
  expect(merged.length).toBe(3);
});