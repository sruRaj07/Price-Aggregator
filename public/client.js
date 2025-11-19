// public/client.js (drop-in replacement)
// Uses a global lastPrices Map to reliably compare previous vs next prices.

const statusEl = document.getElementById('status');
const listEl = document.getElementById('tokensGrid');
const trackedCountEl = document.getElementById('trackedCount');
const lastUpdatedEl = document.getElementById('lastUpdated');

const ICON_CDN_BASE = 'https://cdn.jsdelivr.net/gh/atomiclabs/cryptocurrency-icons@master/128/color';
const PLACEHOLDER = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="%231a2230"/><text x="50%" y="54%" font-size="26" fill="%238fa3b4" text-anchor="middle" font-family="Arial" dy=".1em">•</text></svg>';

// Global map to store last seen prices (so we always compare against the real previous price)
const lastPrices = new Map();

// helpers
function iconForSymbol(sym) {
  if (!sym) return PLACEHOLDER;
  return `${ICON_CDN_BASE}/${sym.toLowerCase()}.png`;
}
function fmtPrice(n) {
  if (n == null) return 'N/A';
  if (Math.abs(n) >= 1000) return Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 });
  return Number(n).toFixed(6);
}
function fmtMcap(n) {
  if (n == null) return 'N/A';
  return Number(n).toLocaleString(undefined, { maximumFractionDigits: 0 });
}
function nowISO() { return new Date().toLocaleTimeString(); }

// create or update card
function renderTokenCard(token) {
  const id = token.id || token.symbol || Math.random().toString(36).slice(2);
  let el = document.getElementById('tok-' + id);

  if (!el) {
    el = document.createElement('article');
    el.id = 'tok-' + id;
    el.className = 'token-card';
    el.innerHTML = `
      <div class="token-left">
        <div class="token-icon"><img class="icon" src="${iconForSymbol(token.symbol)}" onerror="this.onerror=null;this.src='${PLACEHOLDER}'" /></div>
        <div class="token-meta">
          <div class="symbol"></div>
          <div class="name"></div>
        </div>
      </div>
      <div class="token-right">
        <div>
          <span class="price">$</span>
          <span class="price-val"></span>
          <span class="change"></span>
        </div>
        <div class="marketcap"></div>
      </div>
    `;
    listEl.appendChild(el);
  }

  const priceValEl = el.querySelector('.price-val');
  const symbolEl = el.querySelector('.symbol');
  const nameEl = el.querySelector('.name');
  const changeEl = el.querySelector('.change');
  const mcapEl = el.querySelector('.marketcap');
  const imgEl = el.querySelector('.icon');

  // Set metadata
  symbolEl.textContent = token.symbol || token.id;
  nameEl.textContent = token.name || '';

  // Set icon
  if (token.symbol) imgEl.src = iconForSymbol(token.symbol);
  else imgEl.src = PLACEHOLDER;

  // Determine prev price from global lastPrices map
  const prevPrice = lastPrices.has(id) ? lastPrices.get(id) : null;
  const newPrice = token.price_usd != null ? Number(token.price_usd) : null;

  // Update displayed price (but compute diff using prevPrice)
  priceValEl.textContent = fmtPrice(newPrice);

  // Compute diff and update change badge + color classes
  const diff = (prevPrice != null && newPrice != null) ? (newPrice - prevPrice) : null;

  // Reset change badge and classes
  changeEl.className = 'change';
  changeEl.textContent = '';

  // Remove old price color classes
  priceValEl.classList.remove('price-up', 'price-down');

  if (diff != null && Math.abs(diff) > 0) {
    const sign = diff > 0 ? '+' : '';
    changeEl.textContent = `${sign}${diff.toFixed(2)}`;
    changeEl.classList.add(diff > 0 ? 'up' : 'down');

    // Color the price itself
    if (diff > 0) priceValEl.classList.add('price-up');
    else if (diff < 0) priceValEl.classList.add('price-down');

    // small flash animation on the whole card
    el.classList.remove('flash-up', 'flash-down');
    el.classList.add(diff > 0 ? 'flash-up' : 'flash-down');
    // remove flash after animation
    clearTimeout(el._flashTimeout);
    el._flashTimeout = setTimeout(() => el.classList.remove('flash-up', 'flash-down'), 900);

    // remove color after a timeout so UI returns to neutral after a while
    clearTimeout(el._colorTimeout);
    el._colorTimeout = setTimeout(() => {
      priceValEl.classList.remove('price-up', 'price-down');
      changeEl.textContent = ''; // optionally hide change after timeout
    }, 2500);
  }

  // Update market cap
  mcapEl.textContent = 'MarketCap: ' + fmtMcap(token.market_cap);

  // Finally update global lastPrices AFTER rendering (so next update compares correctly)
  if (newPrice != null) lastPrices.set(id, newPrice);
}

// render full list, merging with lastPrices (do not overwrite lastPrices)
function renderTokensList(arr) {
  // We'll keep existing order; remove cards not in arr
  const incomingIds = new Set(arr.map(t => t.id || t.symbol));
  // Remove cards not present
  Array.from(listEl.children).forEach(child => {
    const cid = child.id?.replace(/^tok-/, '');
    if (cid && !incomingIds.has(cid)) child.remove();
  });

  // Render or update each incoming token
  arr.forEach(token => {
    renderTokenCard(token);
    // set a lastUpdated indicator
  });

  trackedCountEl.textContent = arr.length;
  lastUpdatedEl.textContent = nowISO();
}

// initial loader (fetches current state)
async function loadInitial() {
  try {
    const res = await fetch('/api/tokens');
    const arr = await res.json();
    // arr might be [] — still merge gracefully
    renderTokensList(arr || []);
    statusEl.textContent = 'connected';
  } catch (err) {
    console.error('loadInitial err', err);
    statusEl.textContent = 'error';
  }
}

// Socket.IO live updates (merge minimal payloads)
const socket = io();
socket.on('connect', () => { statusEl.textContent = 'live'; });
socket.on('disconnect', () => { statusEl.textContent = 'disconnected'; });

// When receiving token_update, we merge it into the card.
// The server emits: { id, symbol, name, price_usd, market_cap, changes, timestamp }
socket.on('token_update', (payload) => {
  // create a small token object merging what we received
  const token = {
    id: payload.id,
    symbol: payload.symbol,
    name: payload.name,
    price_usd: payload.price_usd,
    market_cap: payload.market_cap ?? null
  };
  // render single update (uses lastPrices Map for diff)
  renderTokenCard(token);
  lastUpdatedEl.textContent = nowISO();
});

// Auto-refresh the initial listing every 3s (silent)
const AUTO_REFRESH_MS = 3000;
loadInitial();
setInterval(() => { loadInitial().catch(e => console.warn('auto-refresh failed', e)); }, AUTO_REFRESH_MS);