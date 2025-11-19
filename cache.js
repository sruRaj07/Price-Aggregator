// cache.js
// Simple Map-based TTL cache for token objects

export class SimpleCache {
  constructor(ttlMs = 30000) {
    this.ttlMs = ttlMs;
    this.map = new Map(); // key -> { data, expiresAt }
    // periodic cleanup
    setInterval(() => this.cleanup(), Math.max(5000, Math.floor(this.ttlMs / 2)));
  }

  set(key, data) {
    const expiresAt = Date.now() + this.ttlMs;
    this.map.set(key, { data, expiresAt });
  }

  get(key) {
    const entry = this.map.get(key);
    if (!entry) return null;
    if (entry.expiresAt < Date.now()) {
      this.map.delete(key);
      return null;
    }
    return entry.data;
  }

  getAll() {
    const now = Date.now();
    const out = [];
    for (const [k, v] of this.map.entries()) {
      if (v.expiresAt < now) {
        this.map.delete(k);
      } else {
        out.push(v.data);
      }
    }
    return out;
  }

  cleanup() {
    const now = Date.now();
    for (const [k, v] of this.map.entries()) {
      if (v.expiresAt < now) this.map.delete(k);
    }
  }
}