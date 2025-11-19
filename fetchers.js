// fetchers.js
// Exports: fetchCoinGecko, fetchCoinCap, fetchBinance
import got from 'got';

const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_RETRY = { limit: 2 };

/**
 * Helper: convert a numeric timeout to got's object shape
 */
const GOT_TIMEOUT = { request: DEFAULT_TIMEOUT_MS };

/**
 * fetchCoinGecko(tokenId)
 * tokenId examples: "bitcoin", "ethereum"
 */
export async function fetchCoinGecko(tokenId) {
  if (!tokenId) return null;
  const url = `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${encodeURIComponent(tokenId)}`;
  try {
    const res = await got(url, {
      responseType: 'json',
      timeout: GOT_TIMEOUT,
      retry: DEFAULT_RETRY,
      throwHttpErrors: false,
      headers: { 'User-Agent': 'price-aggregator-demo/1.0', Accept: 'application/json' }
    });
    if (res.statusCode !== 200) {
      console.warn('coingecko non-200', res.statusCode, tokenId);
      return null;
    }
    const body = res.body;
    if (Array.isArray(body) && body.length > 0) {
      const item = body[0];
      return {
        source: 'coingecko',
        id: tokenId,
        symbol: (item.symbol || tokenId).toString().toUpperCase(),
        name: item.name || tokenId,
        price_usd: typeof item.current_price === 'number' ? item.current_price : null,
        market_cap: typeof item.market_cap === 'number' ? item.market_cap : null,
        volume_24h: typeof item.total_volume === 'number' ? item.total_volume : null,
        lastUpdated: Date.now()
      };
    }
    return null;
  } catch (err) {
    console.warn('coingecko fetch error', tokenId, err && err.message ? err.message : err);
    return null;
  }
}

/**
 * fetchCoinCap(tokenId)
 * tokenId examples: "bitcoin", "ethereum"
 */
export async function fetchCoinCap(tokenId) {
  if (!tokenId) return null;
  const url = `https://api.coincap.io/v2/assets/${encodeURIComponent(tokenId)}`;
  try {
    const res = await got(url, {
      responseType: 'json',
      timeout: GOT_TIMEOUT,
      retry: DEFAULT_RETRY,
      throwHttpErrors: false,
      headers: { 'User-Agent': 'price-aggregator-demo/1.0', Accept: 'application/json' }
    });
    if (res.statusCode !== 200) {
      console.warn('coincap non-200', res.statusCode, tokenId, res.body ?? '');
      return null;
    }
    const body = res.body;
    if (body && body.data) {
      const d = body.data;
      return {
        source: 'coincap',
        id: tokenId,
        symbol: (d.symbol || tokenId).toString().toUpperCase(),
        name: d.name || tokenId,
        price_usd: d.priceUsd ? Number(d.priceUsd) : null,
        market_cap: d.marketCapUsd ? Number(d.marketCapUsd) : null,
        volume_24h: d.volumeUsd24Hr ? Number(d.volumeUsd24Hr) : null,
        lastUpdated: Date.now()
      };
    }
    return null;
  } catch (err) {
    console.warn('coincap fetch error', tokenId, err && err.message ? err.message : err);
    return null;
  }
}

/**
 * fetchBinance(symbol)
 * symbol examples: "BTCUSDT", "ETHUSDT"
 * returns canonical shape (id, symbol, price_usd, ...)
 */
export async function fetchBinance(symbol) {
  if (!symbol) return null;
  const upper = symbol.toUpperCase();
  const mapId = (sym) => {
    if (sym.startsWith('BTC')) return 'bitcoin';
    if (sym.startsWith('ETH')) return 'ethereum';
    return sym.toLowerCase();
  };

  // Try 24hr endpoint, then fallback to simple price endpoint
  const url24 = `https://api.binance.com/api/v3/ticker/24hr?symbol=${upper}`;
  try {
    const res = await got(url24, {
      responseType: 'json',
      timeout: GOT_TIMEOUT,
      retry: DEFAULT_RETRY,
      throwHttpErrors: false,
      headers: { 'User-Agent': 'price-aggregator-demo/1.0', Accept: 'application/json' }
    });
    if (res.statusCode === 200 && res.body) {
      const d = res.body;
      const last = d.lastPrice != null ? Number(d.lastPrice) : null;
      // volume can be large string — parse safely
      const vol = d.volume != null ? Number(d.volume) : null;
      return {
        source: 'binance',
        id: mapId(upper),
        symbol: upper.replace(/USDT$/i, ''),
        name: mapId(upper),
        price_usd: Number.isFinite(last) ? last : null,
        market_cap: null,
        volume_24h: Number.isFinite(vol) ? vol : null,
        lastUpdated: Date.now()
      };
    }
    console.warn('binance 24hr non-200', res.statusCode, upper, res.body && res.body.msg ? res.body.msg : '');
  } catch (err) {
    console.warn('binance 24hr error', upper, err && err.message ? err.message : err);
  }

  // fallback to ticker/price
  const urlPrice = `https://api.binance.com/api/v3/ticker/price?symbol=${upper}`;
  try {
    const res2 = await got(urlPrice, {
      responseType: 'json',
      timeout: GOT_TIMEOUT,
      retry: DEFAULT_RETRY,
      throwHttpErrors: false,
      headers: { 'User-Agent': 'price-aggregator-demo/1.0', Accept: 'application/json' }
    });
    if (res2.statusCode === 200 && res2.body && res2.body.price != null) {
      const last = Number(res2.body.price);
      return {
        source: 'binance',
        id: mapId(upper),
        symbol: upper.replace(/USDT$/i, ''),
        name: mapId(upper),
        price_usd: Number.isFinite(last) ? last : null,
        market_cap: null,
        volume_24h: null,
        lastUpdated: Date.now()
      };
    }
    console.warn('binance price non-200 or missing price', res2.statusCode, upper, res2.body);
    return null;
  } catch (err2) {
    console.warn('binance price fetch error', upper, err2 && err2.message ? err2.message : err2);
    return null;
  }
}