// tests/fetchers.bulk.test.js
import got from 'got';
import { fetchCoinGeckoBulk } from '../fetchers.js';

jest.mock('got');

describe('fetchCoinGeckoBulk', () => {
  test('returns map for multiple ids', async () => {
    got.mockResolvedValue({
      statusCode: 200,
      body: [
        { id: 'bitcoin', symbol: 'btc', name: 'Bitcoin', current_price: 100 },
        { id: 'ethereum', symbol: 'eth', name: 'Ethereum', current_price: 200 }
      ]
    });
    const map = await fetchCoinGeckoBulk(['bitcoin','ethereum']);
    expect(map.get('bitcoin').price_usd).toBe(100);
    expect(map.get('ethereum').symbol).toBe('ETH');
    got.mockReset();
  });
});