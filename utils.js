// utils.js
// Small utility functions extracted for unit testing and reuse.

// milliseconds constants
export const MS_IN_HOUR = 60 * 60 * 1000;
export const PERIOD_MAP = {
  '1h': MS_IN_HOUR,
  '24h': 24 * MS_IN_HOUR,
  '7d': 7 * 24 * MS_IN_HOUR
};

/**
 * computePeriodMetrics(history, periodMs)
 * history: array of { ts, price } sorted ascending (oldest -> newest)
 * periodMs: milliseconds
 * returns null if not enough data; otherwise returns { pricePast, priceNow, absChange, pctChange }
 */
export function computePeriodMetrics(history = [], periodMs = PERIOD_MAP['24h']) {
  if (!Array.isArray(history) || history.length === 0) return null;
  const now = Date.now();
  const cutoff = now - periodMs;

  // find first price whose timestamp >= cutoff (i.e., earliest point inside window)
  let pastPrice = null;
  for (let i = 0; i < history.length; i++) {
    if (history[i].ts >= cutoff) {
      pastPrice = Number(history[i].price);
      break;
    }
  }
  // fallback to oldest point if none inside window
  if (pastPrice == null) {
    pastPrice = Number(history[0].price);
  }

  const nowPoint = history[history.length - 1];
  const nowPrice = nowPoint ? Number(nowPoint.price) : null;
  if (pastPrice == null || nowPrice == null) return null;

  const absChange = nowPrice - pastPrice;
  const pctChange = pastPrice === 0 ? null : (absChange / Math.abs(pastPrice)) * 100;
  return {
    pricePast: Number(pastPrice),
    priceNow: Number(nowPrice),
    absChange,
    pctChange
  };
}

/**
 * ensureHistory(token)
 * Makes sure token.history exists and is limited to maxLen.
 * Returns the history array.
 */
export function ensureHistory(token, maxLen = 50) {
  if (!token) throw new Error('token required');
  if (!Array.isArray(token.history)) token.history = [];
  if (token.history.length > maxLen) {
    token.history = token.history.slice(-maxLen);
  }
  return token.history;
}

/**
 * mergeHistoryUnique(existingHistory, incomingHistory, limit)
 * Append incoming history entries if their ts is not equal to last existing entry.
 * Return the merged array (bounded by limit).
 */
export function mergeHistoryUnique(existingHistory = [], incomingHistory = [], limit = 50) {
  const out = existingHistory.slice();
  for (const it of incomingHistory || []) {
    const last = out[out.length - 1];
    if (!last || last.ts !== it.ts) out.push(it);
  }
  if (out.length > limit) return out.slice(-limit);
  return out;
}