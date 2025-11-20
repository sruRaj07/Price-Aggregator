// tests/server.api.test.js
import request from 'supertest';
import { startServer } from '../server.js';
let serverInstance;
let appServer;
beforeAll(async () => {
  // start server in test mode
  const s = await startServer();
  serverInstance = s;
  appServer = s.listener;
});

afterAll(async () => {
  // close listener
  await new Promise((res) => serverInstance.listener.close(res));
});

test('GET /api/tokens returns 200 array', async () => {
  const res = await request('http://localhost:3000').get('/api/tokens').expect(200);
  expect(Array.isArray(res.body)).toBe(true);
});
