// /mnt/data/public/client.js
// instrumented client.js - logs socket connection and every received payload

const statusEl = document.getElementById('status');
const listEl = document.getElementById('tokensGrid');
const trackedCountEl = document.getElementById('trackedCount');
const lastUpdatedEl = document.getElementById('lastUpdated');

const modal = document.getElementById('tokenModal');
const modalBackdrop = document.getElementById('modalBackdrop');
const modalPanel = document.getElementById('modalPanel');

const ICON_CDN_BASE = 'https://cdn.jsdelivr.net/gh/atomiclabs/cryptocurrency-icons@master/128/color';
const PLACEHOLDER = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="%231a2230"/><text x="50%" y="54%" font-size="26" fill="%238fa3b4" text-anchor="middle" font-family="Arial" dy=".1em">•</text></svg>';

const lastPrices = new Map();
const cardHistories = new Map();
window.cardHistories = cardHistories;

let selectedPeriod = '24h';

function localIconPath(sym) { if (!sym) return null; return `/icons/${sym.toLowerCase()}.png`; }
function cdnIconPath(sym) { if (!sym) return null; return `${ICON_CDN_BASE}/${sym.toLowerCase()}.png`; }
function fmtPrice(n) { if (n == null) return 'N/A'; if (Math.abs(n) >= 1000) return Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 }); return Number(n).toFixed(6); }
function fmtMcap(n) { if (n == null) return 'N/A'; return Number(n).toLocaleString(undefined, { maximumFractionDigits: 0 }); }
function nowISO() { return new Date().toLocaleTimeString(); }
function ensureHistoryForCard(id) { if (!cardHistories.has(id)) cardHistories.set(id, []); return cardHistories.get(id); }

function renderTokenCard(token) {
  const id = token.id || token.symbol || Math.random().toString(36).slice(2);
  let el = document.getElementById('tok-' + id);
  const localIcon = localIconPath(token.symbol), cdnIcon = cdnIconPath(token.symbol);

  if (!el) {
    el = document.createElement('article'); el.id = 'tok-' + id; el.className = 'token-card';
    el.innerHTML = `
      <div class="token-left">
        <div class="token-icon"><img class="icon" src="${localIcon || PLACEHOLDER}" onerror="this.onerror=null;this.src='${cdnIcon || PLACEHOLDER}'" /></div>
        <div class="token-meta"><div class="symbol"></div><div class="name"></div></div>
      </div>
      <div class="card-actions"><button class="details-btn">Details</button></div>
      <div class="token-right"><div><span class="price">$</span><span class="price-val"></span><span class="change"></span></div><div class="marketcap"></div></div>
      <div class="card-expanded" aria-hidden="true"><div class="card-sparkline"><svg></svg></div><div class="card-recent"></div></div>
    `;
    el.addEventListener('click', (e) => { if (e.target && e.target.classList && e.target.classList.contains('details-btn')) return; const expanded = el.classList.toggle('expanded'); const ex = el.querySelector('.card-expanded'); if (ex) ex.setAttribute('aria-hidden', expanded ? 'false' : 'true'); if (expanded) renderCardSparkline(el, ensureHistoryForCard(id)); });
    el.querySelector('.details-btn').addEventListener('click', (ev) => { ev.stopPropagation(); openTokenModal(id); });
    listEl.appendChild(el);
  }

  const symbolEl = el.querySelector('.symbol'); const nameEl = el.querySelector('.name');
  const priceValEl = el.querySelector('.price-val'); const changeEl = el.querySelector('.change');
  const mcapEl = el.querySelector('.marketcap'); const imgEl = el.querySelector('.icon');

  let periodBadge = el.querySelector('.period-change'); if (!periodBadge) { periodBadge = document.createElement('span'); periodBadge.className = 'period-change'; el.querySelector('.token-right div').appendChild(periodBadge); }

  symbolEl.textContent = token.symbol || token.id; nameEl.textContent = token.name || '';

  if (localIcon) { imgEl.src = localIcon; imgEl.setAttribute('onerror', `this.onerror=null;this.src='${cdnIcon || PLACEHOLDER}';`); } else if (cdnIcon) { imgEl.src = cdnIcon; imgEl.setAttribute('onerror', `this.onerror=null;this.src='${PLACEHOLDER}';`); } else imgEl.src = PLACEHOLDER;

  if (token.period_metric && token.period_metric.pctChange != null) { const pct = token.period_metric.pctChange; periodBadge.textContent = `${selectedPeriod} ${pct > 0 ? '+' : ''}${pct}%`; periodBadge.style.color = pct > 0 ? 'var(--up)' : (pct < 0 ? 'var(--down)' : 'var(--muted)'); } else { periodBadge.textContent = `${selectedPeriod} -`; periodBadge.style.color = 'var(--muted)'; }

  const prevPrice = lastPrices.has(id) ? lastPrices.get(id) : null; const newPrice = token.price_usd != null ? Number(token.price_usd) : null;
  const diff = (prevPrice != null && newPrice != null) ? (newPrice - prevPrice) : null;

  priceValEl.textContent = fmtPrice(newPrice); changeEl.className = 'change'; changeEl.textContent = ''; priceValEl.classList.remove('price-up', 'price-down');

  if (diff != null && Math.abs(diff) > 0) {
    changeEl.textContent = `${diff > 0 ? '+' : ''}${diff.toFixed(2)}`;
    changeEl.classList.add(diff > 0 ? 'up' : 'down');
    priceValEl.classList.add(diff > 0 ? 'price-up' : 'price-down');
    el.classList.remove('flash-up', 'flash-down');
    el.classList.add(diff > 0 ? 'flash-up' : 'flash-down');
    clearTimeout(el._flashTimeout); el._flashTimeout = setTimeout(() => el.classList.remove('flash-up', 'flash-down'), 900);
    clearTimeout(el._colorTimeout); el._colorTimeout = setTimeout(() => priceValEl.classList.remove('price-up', 'price-down'), 2500);
  }

  mcapEl.textContent = 'MarketCap: ' + fmtMcap(token.market_cap);
  if (newPrice != null) lastPrices.set(id, newPrice);
}

function buildSparklineSVG(prices, color = '#fff') {
  if (!prices || prices.length === 0) return '';
  const w = 200, h = 40, pad = 4;
  const vals = prices.map(p => Number(p)); const min = Math.min(...vals); const max = Math.max(...vals);
  const scaleX = (i) => pad + (i / Math.max(1, vals.length - 1)) * (w - pad * 2);
  const scaleY = (v) => { if (max === min) return h / 2; return pad + (1 - (v - min) / (max - min)) * (h - pad * 2); };
  const points = vals.map((p, i) => `${scaleX(i)},${scaleY(p)}`).join(' ');
  return `<polyline points="${points}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />`;
}
function renderCardSparkline(el, history) {
  const svgContainer = el.querySelector('.card-sparkline svg'); const recent = el.querySelector('.card-recent');
  const prices = (history || []).map(h => h.price); svgContainer.innerHTML = buildSparklineSVG(prices, '#ffffff'); recent.innerHTML = '';
  const rev = history.slice(-4).reverse(); rev.forEach(h => { const t = new Date(h.ts).toLocaleTimeString(); const div = document.createElement('div'); div.className = 'mini'; div.innerHTML = `<span>${t}</span><span><strong>$${fmtPrice(h.price)}</strong></span>`; recent.appendChild(div); });
}

function renderTokensList(arr) { const ids = new Set(arr.map(t => t.id)); Array.from(listEl.children).forEach(child => { const cid = child.id?.replace(/^tok-/, ''); if (cid && !ids.has(cid)) child.remove(); }); arr.forEach(renderTokenCard); trackedCountEl.textContent = arr.length; lastUpdatedEl.textContent = nowISO(); }

function openTokenModal(id) { const periodParam = selectedPeriod ? `?period=${encodeURIComponent(selectedPeriod)}` : ''; fetch(`/api/tokens/${encodeURIComponent(id)}` + periodParam).then(r => { if (!r.ok) throw new Error('not found'); return r.json(); }).then(token => { if (token.history && token.history.length) cardHistories.set(id, token.history.slice(-200)); showModalForToken(token); }).catch(err => console.warn('modal fetch err', err)); }
function closeModal() { modal.setAttribute('aria-hidden', 'true'); modalPanel.innerHTML = ''; } modalBackdrop.addEventListener('click', closeModal); document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

function showModalForToken(token) {
  modal.setAttribute('aria-hidden', 'false');
  const localIcon = localIconPath(token.symbol); const cdnIcon = cdnIconPath(token.symbol);
  modalPanel.innerHTML = `
    <div class="modal-header">
      <div class="icon"><img src="${localIcon || PLACEHOLDER}" onerror="this.onerror=null;this.src='${cdnIcon || PLACEHOLDER}'" width="54" height="54" /></div>
      <div><div class="modal-title">${token.symbol} <span style="font-weight:600;color:var(--muted);font-size:14px;margin-left:8px">${token.name}</span></div><div class="modal-sub">Real-time updates • Live price & volume</div></div>
    </div>
    <div class="details-grid">
      <div class="detail"><div class="label">Price (USD)</div><div class="value" id="modalPrice">$${fmtPrice(token.price_usd)}</div></div>
      <div class="detail"><div class="label">Market Cap</div><div class="value" id="modalMcap">${fmtMcap(token.market_cap)}</div></div>
      <div class="detail"><div class="label">24h Volume</div><div class="value" id="modalVol">${token.volume_24h ? Number(token.volume_24h).toLocaleString() : 'N/A'}</div></div>
      <div class="detail"><div class="label">Last Updated</div><div class="value" id="modalUpdated">${nowISO()}</div></div>
    </div>
    <div style="margin-top:14px">
      <div class="label" style="color:var(--muted)">Price history (recent)</div>
      <div class="sparkline" id="modalSparkline"><svg viewBox="0 0 200 48" preserveAspectRatio="none"></svg></div>
      <div class="recent-list" id="modalRecent"></div>
    </div>
    <div id="modalEvents"></div>
  `;
  const history = (token.history || []).slice(-200);
  renderModalHistory(history);
  modalPanel._tokenId = token.id;
}

function renderModalHistory(history) {
  const spark = document.querySelector('#modalSparkline svg'); const recentList = document.getElementById('modalRecent');
  if (!history || history.length === 0) {
    const fallbackId = modalPanel && modalPanel._tokenId;
    if (fallbackId && cardHistories.has(fallbackId)) history = cardHistories.get(fallbackId).slice(-200);
  }
  if (!history || history.length === 0) { spark.innerHTML = ''; recentList.innerHTML = '<div class="recent-item">No recent data</div>'; return; }
  const prices = history.map(h => Number(h.price)); const min = Math.min(...prices); const max = Math.max(...prices); const w = 200, h = 48, pad = 4;
  const scaleX = (i) => pad + (i / Math.max(1, prices.length - 1)) * (w - pad * 2);
  const scaleY = (v) => { if (max === min) return h / 2; return pad + (1 - (v - min) / (max - min)) * (h - pad * 2); };
  const points = prices.map((p, i) => `${scaleX(i)},${scaleY(p)}`).join(' ');
  spark.innerHTML = `<polyline points="${points}" fill="none" stroke="#16c784" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />`;
  recentList.innerHTML = '';
  const rev = history.slice().reverse();
  rev.forEach(h => { const t = new Date(h.ts); const li = document.createElement('div'); li.className = 'recent-item'; li.innerHTML = `<div>${t.toLocaleTimeString()}</div><div><strong>$${fmtPrice(h.price)}</strong></div>`; recentList.appendChild(li); });
}

/* Socket & initial load */
async function loadInitial() {
  try {
    const periodParam = selectedPeriod ? `?period=${encodeURIComponent(selectedPeriod)}` : '';
    const res = await fetch('/api/tokens' + periodParam);
    const arr = await res.json();
    if (Array.isArray(arr)) arr.forEach(t => { const id = t.id; if (t.history && t.history.length) cardHistories.set(id, t.history.slice(-200)); });
    renderTokensList(arr || []); statusEl.textContent = 'connected';
  } catch (err) { console.warn('initial load error', err); statusEl.textContent = 'error'; }
}

const socket = io();

// connection logging
socket.on('connect', () => {
  console.log('[SOCKET] connected', socket.id);
  statusEl.textContent = 'live';
});
socket.on('reconnect_attempt', (n) => console.log('[SOCKET] reconnect_attempt', n));
socket.on('disconnect', (reason) => { console.log('[SOCKET] disconnected', reason); statusEl.textContent = 'disconnected'; });
socket.on('connect_error', (err) => { console.error('[SOCKET] connect_error', err); });

socket.on('token_update', (payload) => {
  try {
    console.debug('[SOCKET] token_update received', payload.id, payload.price_usd);
    const t = { id: payload.id, symbol: payload.symbol, name: payload.name, price_usd: payload.price_usd, volume_24h: payload.volume_24h, market_cap: payload.market_cap, period_metric: (payload.metrics && payload.metrics[selectedPeriod]) ? { pctChange: payload.metrics[selectedPeriod].pctChange } : null };
    renderTokenCard(t);

    if (Array.isArray(payload.history) && payload.history.length) {
      const hist = ensureHistoryForCard(payload.id);
      payload.history.forEach(pt => { const last = hist[hist.length - 1]; if (!last || last.ts !== pt.ts) hist.push(pt); });
      if (hist.length > 200) hist.splice(0, hist.length - 200);
    } else if (payload.price_usd != null) {
      const hist = ensureHistoryForCard(payload.id);
      const last = hist[hist.length - 1];
      const newPoint = { ts: payload.timestamp || Date.now(), price: Number(payload.price_usd) };
      if (!last || last.price !== newPoint.price) { hist.push(newPoint); if (hist.length > 200) hist.splice(0, hist.length - 200); }
    }

    const cardEl = document.getElementById('tok-' + payload.id);
    if (cardEl && cardEl.classList.contains('expanded')) renderCardSparkline(cardEl, ensureHistoryForCard(payload.id));
    if (modal.getAttribute('aria-hidden') === 'false' && modalPanel._tokenId === payload.id) {
      const mp = document.getElementById('modalPrice'); if (mp) mp.textContent = `$${fmtPrice(payload.price_usd)}`;
      const mm = document.getElementById('modalMcap'); if (mm) mm.textContent = fmtMcap(payload.market_cap);
      const mv = document.getElementById('modalVol'); if (mv) mv.textContent = payload.volume_24h ? Number(payload.volume_24h).toLocaleString() : 'N/A';
      const mu = document.getElementById('modalUpdated'); if (mu) mu.textContent = nowISO();
      renderModalHistory((payload.history && payload.history.length) ? payload.history.slice(-200) : (cardHistories.get(payload.id) || []).slice(-200));
    }
  } catch (err) {
    console.error('[SOCKET handler] failed processing token_update', err);
  }
});

socket.on('token_event', (evt) => {
  console.info('[SOCKET] token_event', evt);
  if (modal.getAttribute('aria-hidden') === 'false' && modalPanel._tokenId === evt.id) addModalEvent(evt);
});

loadInitial();
// also a light periodic refresh to pick up newly discovered tokens (not necessary for realtime but useful)
setInterval(() => loadInitial().catch(e => console.warn('auto-refresh failed', e)), 15000);