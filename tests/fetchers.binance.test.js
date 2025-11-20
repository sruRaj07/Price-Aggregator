// tests/fetchers.binance.test.js
import got from 'got';
import { fetchBinance } from '../fetchers.js';

jest.mock('got');

describe('fetchBinance', () => {
  test('parses 24hr endpoint', async () => {
    // first call returns 24hr result
    got.mockResolvedValueOnce({
      statusCode: 200,
      body: { lastPrice: '50000', volume: '1234' }
    });
    const res = await fetchBinance('BTCUSDT');
    expect(res.source).toBe('binance');
    expect(res.price_usd).toBe(50000);
    got.mockReset();
  });

  test('falls back to price endpoint', async () => {
    got.mockResolvedValueOnce({ statusCode: 404 });
    got.mockResolvedValueOnce({
      statusCode: 200,
      body: { price: '3000' }
    });
    const r = await fetchBinance('ETHUSDT');
    expect(r.price_usd).toBe(3000);
    got.mockReset();
  });
});