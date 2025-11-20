// tests/fetchers.coincap.test.js
import got from 'got';
import { fetchCoinCap } from '../fetchers.js';

jest.mock('got');

describe('fetchCoinCap', () => {
  test('returns normalized object on success', async () => {
    got.mockResolvedValue({ statusCode: 200, body: { data: { id: 'bitcoin', symbol: 'BTC', name: 'Bitcoin', priceUsd: '40000', marketCapUsd: '1000000', volumeUsd24Hr: '8888' } } });
    const res = await fetchCoinCap('bitcoin');
    expect(res.price_usd).toBe(40000);
    expect(res.symbol).toBe('BTC');
    got.mockReset();
  });
});
