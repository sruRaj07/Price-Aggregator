// tests/fetchers.coingecko.test.js
import got from 'got';
import { fetchCoinGecko } from '../fetchers.js';

jest.mock('got');

describe('fetchCoinGecko', () => {
  test('returns normalized object on 200 with array', async () => {
    got.mockResolvedValue({
      statusCode: 200,
      body: [{
        id: 'bitcoin',
        symbol: 'btc',
        name: 'Bitcoin',
        current_price: 12345,
        market_cap: 99999,
        total_volume: 5555
      }]
    });
    const res = await fetchCoinGecko('bitcoin');
    expect(res).toBeTruthy();
    expect(res.source).toBe('coingecko');
    expect(res.price_usd).toBe(12345);
    got.mockReset();
  });

  test('returns null on non-200 status', async () => {
    got.mockResolvedValue({ statusCode: 429, body: {} });
    const res = await fetchCoinGecko('bitcoin');
    expect(res).toBeNull();
    got.mockReset();
  });
});
