🚀 Real-Time Crypto Price Aggregator

Live Aggregated Prices · WebSockets · Multi-Source Fetching · Real-Time UI Updates

Public Demo:

https://your-flyio-or-render-url.com

(Replace with your deployment URL once deployed)

📘 Project Description

This project is a Real-Time Crypto Price Aggregation Service that collects cryptocurrency prices from multiple external data providers, merges the data into a canonical format, and broadcasts live updates to connected clients using WebSockets.

🚨 What this service does:

Aggregates live data from CoinGecko (bulk), Binance, and CoinCap

Maintains per-token history and computes 1h / 24h / 7d performance metrics

Streams real-time updates to all browser clients via Socket.IO

Provides REST APIs for token metadata & history

Caches and merges upstream responses for performance & freshness

Sends volume spike alerts, price changes, and market events

Designed as a demonstration of high-frequency real-time streaming, multi-source aggregation, in-memory caching, and scalable backend architecture.

🖥️ How to Run Locally
Prerequisites

Node.js ≥ 18

npm ≥ 9

Steps
git clone https://github.com/<your-username>/price-aggregator.git
cd price-aggregator

npm install
npm start

Visit UI:
http://localhost:3000

🧪 How to Run Tests

This project uses Jest + SuperTest for unit & integration tests.

Run all tests:

npm test


Watch mode:

npm run test:watch

🔌 API Specification
GET /api/tokens

Returns all tokens currently tracked.

Query params:

period=1h | 24h | 7d → includes period metrics + trims history window

Example:

GET /api/tokens?period=24h

GET /api/tokens/:id

Returns detailed information for a single token.

Example:

GET /api/tokens/bitcoin
GET /api/tokens/ethereum?period=7d

GET /debug/fetch?token=<id>

Fetches raw upstream responses (CoinGecko, CoinCap, Binance) for debugging.

Example:

GET /debug/fetch?token=bitcoin

🔄 WebSocket Specification

This project uses Socket.IO for real-time updates.

🔔 Event: token_update

Sent frequently as token prices update.

Payload structure:

{
  "type": "token_update",
  "id": "bitcoin",
  "symbol": "BTC",
  "name": "Bitcoin",
  "price_usd": 92150.24,
  "market_cap": 123456789,
  "volume_24h": 9876543,
  "history": [{ "ts": 1690000000, "price": 90000 }],
  "metrics": {
    "1h": {...},
    "24h": {...},
    "7d": {...}
  },
  "timestamp": 1695033344100
}

⚠️ Event: token_event

Sent only for special events such as volume spikes.

Example payload:

{
  "type": "token_event",
  "id": "bitcoin",
  "event": "volume_spike",
  "volume_prev": 1000000,
  "volume_now": 1850000,
  "rel_change": 0.85,
  "timestamp": 1695033344100
}

🧩 Design Decisions Summary
✔ Multi-source aggregation

CoinGecko bulk request reduces API load

Binance used for fast updates or fallback

CoinCap is optional secondary fallback

✔ Canonical merging logic

All fetcher outputs normalized into one unified structure.

✔ Caching strategy

In-memory LRU-style cache for fast token reads

History stored per token (sliding window)

Only changed fields broadcasted

✔ Real-time streaming

Socket.IO for consistent cross-browser support

Broadcasts sent on every poll cycle or data change

Efficient JSON payloads with diff calculations

✔ Performance & scalability

Bulk fetches → lower latency

Batching Binance calls

Flattened tokensMap on client → no extra HTTP calls

Architecture ready for Redis + horizontal scaling

✔ Error handling

Per-fetch try/catch fallbacks

All upstream failures degrade gracefully (return last-known values)

Non-blocking polling loop

🌍 Public URL & Demo Instructions

(Replace these once deployed.)

Live Demo

https://your-app.fly.dev

OR
https://your-app.onrender.com

Demo Steps to Record for Video

Open the live website

Open two browser tabs

Show both tabs receiving real-time WebSocket updates

Open DevTools → Network → WS to show live frames

Open Postman / cURL

Make 5–10 rapid API calls to /api/tokens

Show response times

Explain request flow diagram + architecture

Show GitHub repo + CI checks + tests passing

📄 Assignment PDF (included in repository)

Path inside repository:

/mnt/data/Backend Task 1_ Real-time Data Aggregation Service .pdf


Include this file at the project root so reviewers can reference the original assignment.

📦 Project Structure
price-aggregator/
│
├── server.js
├── fetchers.js
├── aggregator.js
├── cache.js
├── package.json
├── Dockerfile
├── public/
│   ├── index.html
│   ├── client.js
│   ├── styles.css
│
├── tests/
│   ├── fetchers.test.js
│   ├── server.rest.test.js
│   ├── socket.test.js
│   └── ...
│
└── README.md