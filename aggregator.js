// aggregator.js
// Merge logic and diff detection

/**
 * canonical token shape:
 * {
 *   id, symbol, name, price_usd, market_cap, volume_24h, lastUpdated,
 *   sources: [{ source, lastUpdated, raw }]
 * }
 */

export function mergeToken(existing, incoming) {
  if (!incoming) return existing;
  if (!existing) {
    return {
      id: incoming.id,
      symbol: incoming.symbol,
      name: incoming.name,
      price_usd: incoming.price_usd ?? null,
      market_cap: incoming.market_cap ?? null,
      volume_24h: incoming.volume_24h ?? null,
      lastUpdated: incoming.lastUpdated ?? Date.now(),
      sources: [{ source: incoming.source, lastUpdated: incoming.lastUpdated ?? Date.now(), raw: incoming }]
    };
  }

  // add new source detail
  existing.sources = existing.sources || [];
  existing.sources = existing.sources.filter(s => s.source !== incoming.source);
  existing.sources.push({ source: incoming.source, lastUpdated: incoming.lastUpdated ?? Date.now(), raw: incoming });

  // Numeric fields — prefer most recent non-null incoming value
  if (incoming.price_usd != null) existing.price_usd = incoming.price_usd;
  if (incoming.market_cap != null) existing.market_cap = incoming.market_cap;
  if (incoming.volume_24h != null) existing.volume_24h = incoming.volume_24h;

  // textual — prefer longer / non-empty
  if (incoming.name && incoming.name.length > (existing.name || '').length) existing.name = incoming.name;
  if (incoming.symbol && incoming.symbol.length >= (existing.symbol || '').length) existing.symbol = incoming.symbol;

  existing.lastUpdated = Math.max(existing.lastUpdated || 0, incoming.lastUpdated || Date.now());
  return existing;
}

export function diffTokens(prev, next) {
  // returns small changeset or null if no meaningful change
  if (!prev) return { priceDiff: next.price_usd ?? null, changedFields: Object.keys(next) };
  const changes = {};
  if ((prev.price_usd ?? null) !== (next.price_usd ?? null)) {
    changes.price = { from: prev.price_usd ?? null, to: next.price_usd ?? null };
  }
  if ((prev.volume_24h ?? null) !== (next.volume_24h ?? null)) {
    changes.volume_24h = { from: prev.volume_24h ?? null, to: next.volume_24h ?? null };
  }
  if ((prev.market_cap ?? null) !== (next.market_cap ?? null)) {
    changes.market_cap = { from: prev.market_cap ?? null, to: next.market_cap ?? null };
  }
  if (Object.keys(changes).length === 0) return null;
  return changes;
}