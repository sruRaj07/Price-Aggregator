// tests/utils.metrics.test.js
import { computePeriodMetrics, PERIOD_MAP } from '../utils.js';

describe('computePeriodMetrics', () => {
  test('returns null for empty history', () => {
    expect(computePeriodMetrics([], PERIOD_MAP['1h'])).toBeNull();
  });

  test('computes metrics for simple increasing history', () => {
    const now = Date.now();
    const history = [
      { ts: now - (30 * 60 * 1000), price: 100 }, // 30m ago
      { ts: now - (10 * 60 * 1000), price: 110 }, // 10m ago
      { ts: now, price: 120 }
    ];
    const m = computePeriodMetrics(history, PERIOD_MAP['1h']);
    expect(m).not.toBeNull();
    expect(m.pricePast).toBe(100);
    expect(m.priceNow).toBe(120);
    expect(Math.abs(m.pctChange - 20)).toBeLessThan(0.01); // ~20%
  });

  test('falls back to oldest point if none inside window', () => {
    const now = Date.now();
    const history = [
      { ts: now - (7 * 24 * 60 * 60 * 1000), price: 10 }, // 7 days ago
      { ts: now - (6 * 24 * 60 * 60 * 1000), price: 12 },
      { ts: now - (5 * 24 * 60 * 60 * 1000), price: 11 }
    ];
    const m = computePeriodMetrics(history, PERIOD_MAP['1h']); // 1h window -> nothing inside
    expect(m).not.toBeNull();
    expect(m.pricePast).toBe(history[0].price);
  });
});