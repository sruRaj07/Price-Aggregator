// tests/period.metrics.edge.test.js
import { computePeriodMetrics } from '../utils.js';

test('percent change null when past price is zero', () => {
  const hist = [{ts: Date.now()-1000, price: 0}, {ts: Date.now(), price: 10}];
  const m = computePeriodMetrics(hist, 10000);
  expect(m.pctChange).toBeNull();
});