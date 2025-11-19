// server.js
import express from 'express';
import http from 'http';
import { Server as IOServer } from 'socket.io';
import dotenv from 'dotenv';
import { SimpleCache } from './cache.js';
import { fetchCoinGecko, fetchCoinCap, fetchBinance } from './fetchers.js';
import { mergeToken, diffTokens } from './aggregator.js';

dotenv.config();

const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const POLL_INTERVAL_MS = process.env.POLL_INTERVAL_MS ? Number(process.env.POLL_INTERVAL_MS) : 20000;
const CACHE_TTL_MS = process.env.CACHE_TTL_MS ? Number(process.env.CACHE_TTL_MS) : 30000;
const TOKENS = process.env.TOKENS ? process.env.TOKENS.split(',').map(s => s.trim()).filter(Boolean) : ['bitcoin', 'ethereum'];
const PRICE_DIFF_THRESHOLD = process.env.PRICE_DIFF_THRESHOLD ? Number(process.env.PRICE_DIFF_THRESHOLD) : 0.0001;

const app = express();
const server = http.createServer(app);
const io = new IOServer(server, {
  cors: { origin: '*' } // demo; tighten in prod
});

// static frontend
app.use(express.static('public'));

// in-memory cache of canonical tokens
const cache = new SimpleCache(CACHE_TTL_MS);

// simple helper to set and emit diffs
function updateTokenInCacheAndEmit(canonical) {
  const key = canonical.id;
  const prev = cache.get(key);
  cache.set(key, canonical);

  const diff = diffTokens(prev, canonical);
  if (!diff) return; // nothing meaningful changed

  // small threshold protection for price tiny fluctuations
  const from = prev?.price_usd ?? null;
  const to = canonical.price_usd ?? null;
  let priceDiff = null;
  if (from != null && to != null) {
    priceDiff = to - from;
    const rel = Math.abs(priceDiff / Math.max(Math.abs(from), 1));
    if (rel < PRICE_DIFF_THRESHOLD) {
      // skip tiny noise
      return;
    }
  }

  const payload = {
    type: 'token_update',
    id: canonical.id,
    symbol: canonical.symbol,
    name: canonical.name,
    price_usd: canonical.price_usd,
    changes: diff,
    timestamp: Date.now()
  };
  io.emit('token_update', payload);
}

// API to fetch current tokens (initial load)
app.get('/api/tokens', (req, res) => {
  const tokens = cache.getAll();
  res.json(tokens);
});

// socket.io connection
io.on('connection', (socket) => {
  console.log('client connected', socket.id);
  socket.on('ping', (p) => socket.emit('pong', p));
  socket.on('disconnect', () => {
    // console.log('client disconnected', socket.id);
  });
});

// poller logic
async function pollOnce() {
  for (const tokenId of TOKENS) {
    // fetch two sources in parallel
    const [cg, cc, bn] = await Promise.allSettled([
    fetchCoinGecko(tokenId),
    fetchCoinCap(tokenId),
    fetchBinance(tokenId === "bitcoin" ? "BTCUSDT" : "ETHUSDT")
]);
    const results = [];
    if (cg.status === 'fulfilled' && cg.value) results.push(cg.value);
    if (cc.status === 'fulfilled' && cc.value) results.push(cc.value);
    if (bn.status === 'fulfilled' && bn.value) results.push(bn.value);

    // if no source succeeded, skip
    if (results.length === 0) continue;

    // build/merge canonical token
    let canonical = cache.get(tokenId) || null;
    for (const incoming of results) {
      canonical = mergeToken(canonical, incoming);
    }

    // update cache and emit diffs if any
    updateTokenInCacheAndEmit(canonical);
  }
}

(async function start() {
  // initial poll and warm cache
  await pollOnce();
  // schedule poller
  setInterval(pollOnce, POLL_INTERVAL_MS);

  server.listen(PORT, () => {
    console.log(`Server listening on http://localhost:${PORT}`);
    console.log(`Polling tokens: ${TOKENS.join(', ')}, interval ${POLL_INTERVAL_MS}ms`);
  });
})();