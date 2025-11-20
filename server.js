// server.js
import express from 'express';
import http from 'http';
import { Server as IOServer } from 'socket.io';
import dotenv from 'dotenv';
import { SimpleCache } from './cache.js';
import { fetchCoinGecko, fetchCoinCap, fetchBinance } from './fetchers.js';
import { mergeToken, diffTokens } from './aggregator.js';
import { computePeriodMetrics, ensureHistory} from './utils.js';

dotenv.config();

const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const POLL_INTERVAL_MS = process.env.POLL_INTERVAL_MS ? Number(process.env.POLL_INTERVAL_MS) : 20000;
const CACHE_TTL_MS = process.env.CACHE_TTL_MS ? Number(process.env.CACHE_TTL_MS) : 30000;
// Default tokens (you can override with .env TOKENS=bitcoin,ethereum,solana,...)
const TOKENS = process.env.TOKENS ? process.env.TOKENS.split(',').map(s => s.trim()).filter(Boolean)
  : ['bitcoin','ethereum','solana','cardano','polkadot'];
const PRICE_DIFF_THRESHOLD = process.env.PRICE_DIFF_THRESHOLD ? Number(process.env.PRICE_DIFF_THRESHOLD) : 0.0001;
const VOLUME_SPIKE_REL = process.env.VOLUME_SPIKE_REL ? Number(process.env.VOLUME_SPIKE_REL) : 0.50; // 50% default
const HISTORY_LIMIT = process.env.HISTORY_LIMIT ? Number(process.env.HISTORY_LIMIT) : 50;

const app = express();
const server = http.createServer(app);
const io = new IOServer(server, {
  cors: { origin: '*' }
});

app.use(express.static('public'));

// map tokenId -> extra config (Binance pair and preferred display symbol/name)
// Add new tokens here (or ensure they're included in TOKENS env variable)
const tokenConfig = {
  bitcoin:   { binance: 'BTCUSDT', symbol: 'BTC', name: 'Bitcoin' },
  ethereum:  { binance: 'ETHUSDT', symbol: 'ETH', name: 'Ethereum' },
  solana:    { binance: 'SOLUSDT', symbol: 'SOL', name: 'Solana' },
  cardano:   { binance: 'ADAUSDT', symbol: 'ADA', name: 'Cardano' },
  polkadot:  { binance: 'DOTUSDT', symbol: 'DOT', name: 'Polkadot' },
  // add more tokens here as needed:
  // e.g. 'litecoin': { binance: 'LTCUSDT', symbol: 'LTC', name: 'Litecoin' }
};

const cache = new SimpleCache(CACHE_TTL_MS);

// Period helpers
const MS_IN_HOUR = 60 * 60 * 1000;
const PERIOD_MAP = {
  '1h': MS_IN_HOUR,
  '24h': 24 * MS_IN_HOUR,
  '7d': 7 * 24 * MS_IN_HOUR
};

/**
 * Compute absolute and percent change for a token over a period (ms)
 * - history: array of { ts, price } sorted ascending by ts
 * - periodMs: number
 * Returns { pricePast, priceNow, absChange, pctChange } or null if insufficient
 */
function computePeriodMetrics(history = [], periodMs = PERIOD_MAP['24h']) {
  if (!Array.isArray(history) || history.length === 0) return null;
  const now = Date.now();
  const cutoff = now - periodMs;

  // Find earliest point with ts >= cutoff
  let pastPrice = null;
  for (let i = 0; i < history.length; i++) {
    if (history[i].ts >= cutoff) {
      pastPrice = Number(history[i].price);
      break;
    }
  }
  // Fallback to oldest if none found
  if (pastPrice == null) pastPrice = Number(history[0].price);

  const nowPoint = history[history.length - 1];
  const nowPrice = nowPoint ? Number(nowPoint.price) : null;
  if (pastPrice == null || nowPrice == null) return null;

  const absChange = nowPrice - pastPrice;
  const pctChange = pastPrice === 0 ? null : (absChange / Math.abs(pastPrice)) * 100;
  return { pricePast: Number(pastPrice), priceNow: Number(nowPrice), absChange, pctChange };
}

/**
 * Ensure canonical object has a history array and helper function to push new price points.
 */
function ensureHistory(token) {
  if (!token) return;
  token.history = token.history || [];
  if (token.history.length > HISTORY_LIMIT) {
    token.history = token.history.slice(-HISTORY_LIMIT);
  }
}

/**
 * Save canonical token in cache and emit updates/events
 */
function updateTokenInCacheAndEmit(canonical) {
  if (!canonical || !canonical.id) return;

  // previous cached version for diffs / spike detection
  const prev = cache.get(canonical.id) || null;

  // compute small diffs between prev & canonical
  const diff = typeof diffTokens === 'function' ? diffTokens(prev, canonical) : null;

  // ensure history exists
  canonical.history = canonical.history || [];
  if (canonical.history.length > HISTORY_LIMIT) {
    canonical.history = canonical.history.slice(-HISTORY_LIMIT);
  }

  // Append to history if price changed (or initial)
  const prevPrice = prev?.price_usd ?? null;
  const newPrice = canonical.price_usd ?? null;
  if (newPrice != null && prevPrice != null && newPrice !== prevPrice) {
    canonical.history.push({ ts: Date.now(), price: newPrice });
    if (canonical.history.length > HISTORY_LIMIT) canonical.history = canonical.history.slice(-HISTORY_LIMIT);
  } else if (newPrice != null && !prevPrice) {
    canonical.history.push({ ts: Date.now(), price: newPrice });
  }

  // prepare history slice for clients (last N points)
  const historySlice = (canonical.history || []).slice(-20);

  // compute period metrics (1h, 24h, 7d)
  const metrics = {};
  for (const key of ['1h','24h','7d']) {
    const m = computePeriodMetrics(canonical.history, PERIOD_MAP[key]);
    metrics[key] = m ? { pricePast: m.pricePast, priceNow: m.priceNow, absChange: m.absChange, pctChange: Number(m.pctChange?.toFixed(2)) } : null;
  }

  // volume spike detection using prev volume
  const prevVol = prev?.volume_24h ?? null;
  const newVol = canonical.volume_24h ?? null;
  if (prevVol != null && newVol != null && prevVol > 0) {
    const rel = (newVol - prevVol) / prevVol;
    if (rel >= VOLUME_SPIKE_REL) {
      const evt = {
        type: 'token_event',
        id: canonical.id,
        symbol: canonical.symbol,
        name: canonical.name,
        event: 'volume_spike',
        volume_prev: prevVol,
        volume_now: newVol,
        rel_change: rel,
        timestamp: Date.now()
      };
      io.emit('token_event', evt);
    }
  }

  // Save canonical to cache (so future prev will be this)
  cache.set(canonical.id, canonical);

  // Emit token_update including metrics and history slice
  const payload = {
    type: 'token_update',
    id: canonical.id,
    symbol: canonical.symbol,
    name: canonical.name,
    price_usd: canonical.price_usd,
    volume_24h: canonical.volume_24h,
    market_cap: canonical.market_cap,
    changes: diff,
    history: historySlice,
    metrics,
    timestamp: Date.now()
  };
  io.emit('token_update', payload);
}

/**
 * Basic poller: fetch from multiple sources, merge, and update cache.
 */
async function pollOnce() {
  for (const tokenId of TOKENS) {
    // compute Binance symbol using tokenConfig if present
    const bSym = (tokenConfig[tokenId] && tokenConfig[tokenId].binance)
      ? tokenConfig[tokenId].binance
      : `${tokenId.toUpperCase()}USDT`;

    // fetch from sources in parallel
    const [cg, cc, bn] = await Promise.allSettled([
      fetchCoinGecko(tokenId),
      fetchCoinCap(tokenId),
      fetchBinance(bSym)
    ]);

    const results = [];
    if (cg.status === 'fulfilled' && cg.value) results.push(cg.value);
    if (cc.status === 'fulfilled' && cc.value) results.push(cc.value);
    if (bn.status === 'fulfilled' && bn.value) results.push(bn.value);

    if (results.length === 0) {
      // skip this token (no data)
      continue;
    }

    // merge into canonical object
    let canonical = cache.get(tokenId) || null;
    for (const incoming of results) {
      canonical = mergeToken(canonical, incoming);
    }

    // fallback to tokenConfig for symbol/name if missing
    if (tokenConfig[tokenId]) {
      canonical.symbol = canonical.symbol || tokenConfig[tokenId].symbol;
      canonical.name = canonical.name || tokenConfig[tokenId].name;
    }

    // ensure history array
    ensureHistory(canonical);

    // update cache and emit diffs/events
    updateTokenInCacheAndEmit(canonical);
  }
}

// API: list tokens (cached canonical)
app.get('/api/tokens', (req, res) => {
  const period = req.query.period;
  const periodMs = PERIOD_MAP[period] || null;
  const tokens = cache.getAll().map(t => {
    const copy = { ...t };
    // optionally compute period metric server-side for the requested period:
    if (periodMs && Array.isArray(copy.history)) {
      const m = computePeriodMetrics(copy.history, periodMs);
      if (m) {
        copy.period = period;
        copy.period_metric = { absChange: m.absChange, pctChange: Number(m.pctChange?.toFixed(2)), pricePast: m.pricePast };
        // Also shrink history to just points within period for lighter payload
        const cutoff = Date.now() - periodMs;
        copy.history = copy.history.filter(h => h.ts >= cutoff);
      } else {
        copy.period_metric = null;
        copy.history = [];
      }
    }
    return copy;
  });
  res.json(tokens);
});

// API: token details by id (include history)
app.get('/api/tokens/:id', (req, res) => {
  const id = req.params.id;
  const period = req.query.period;
  const periodMs = PERIOD_MAP[period] || null;
  const t = cache.get(id);
  if (!t) return res.status(404).json({ error: 'not found' });

  const copy = { ...t };
  if (periodMs && Array.isArray(copy.history)) {
    const m = computePeriodMetrics(copy.history, periodMs);
    copy.period_metric = m ? { absChange: m.absChange, pctChange: Number(m.pctChange?.toFixed(2)), pricePast: m.pricePast } : null;
    const cutoff = Date.now() - periodMs;
    copy.history = copy.history.filter(h => h.ts >= cutoff);
  }
  res.json(copy);
});

// debug fetch endpoint (helpful)
app.get('/debug/fetch', async (req, res) => {
  const token = (req.query.token || TOKENS[0]).toString();
  const bSym = (tokenConfig[token] && tokenConfig[token].binance) ? tokenConfig[token].binance : `${token.toUpperCase()}USDT`;
  try {
    const [cg, cc, bn] = await Promise.allSettled([
      fetchCoinGecko(token),
      fetchCoinCap(token),
      fetchBinance(bSym)
    ]);
    return res.json({
      coinGecko: cg.status === 'fulfilled' ? cg.value : { error: String(cg.reason) },
      coinCap: cc.status === 'fulfilled' ? cc.value : { error: String(cc.reason) },
      binance: bn.status === 'fulfilled' ? bn.value : { error: String(bn.reason) }
    });
  } catch (e) {
    return res.status(500).json({ error: String(e) });
  }
});

// socket connections
io.on('connection', (socket) => {
  console.log('client connected', socket.id);
  socket.on('disconnect', () => { });
});

// start
(async function start() {
  // initial warm fetch so UI has something quickly
  try {
    await pollOnce();
  } catch (e) {
    console.warn('Initial pollOnce failed:', e && e.message ? e.message : e);
  }

  setInterval(pollOnce, POLL_INTERVAL_MS);
  server.listen(PORT, () => {
    console.log(`Server listening on http://localhost:${PORT}`);
    console.log(`Polling tokens: ${TOKENS.join(', ')} interval ${POLL_INTERVAL_MS}ms`);
  });
})();