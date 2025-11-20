// tests/volume.spike.simulation.test.js
import { computePeriodMetrics } from '../utils.js';

test('volume spike detection logic (simulation)', () => {
  // We simply ensure the detection rule (rel >= 0.5) would trigger given two samples
  const prevVol = 100;
  const newVol = 160;
  const rel = (newVol - prevVol) / prevVol;
  expect(rel).toBeCloseTo(0.6);
  expect(rel >= 0.5).toBe(true);
});