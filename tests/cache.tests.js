// tests/cache.test.js
import { SimpleCache } from '../cache.js';

describe('SimpleCache', () => {
  test('set/get works and TTL evicts', async () => {
    const cache = new SimpleCache(50); // ttl 50ms
    cache.set('k1', { v: 1 });
    expect(cache.get('k1').v).toBe(1);
    // wait > TTL
    await new Promise(r => setTimeout(r, 80));
    expect(cache.get('k1')).toBeUndefined();
  });

  test('getAll returns array', () => {
    const cache = new SimpleCache(1000);
    cache.set('a', {a:1});
    cache.set('b', {b:2});
    const all = cache.getAll();
    expect(Array.isArray(all)).toBe(true);
    expect(all.length).toBeGreaterThanOrEqual(2);
  });
});
