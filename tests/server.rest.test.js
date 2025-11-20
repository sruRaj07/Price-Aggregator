// tests/server.rest.test.js
import request from 'supertest';
import { createServer } from '../test-helpers/serverHelper.js'; // see helper below

let app, server;
beforeAll(async () => {
  ({ app, server } = await createServer()); // start test instance
});
afterAll(async () => {
  server.close();
});

test('GET /api/tokens returns JSON array', async () => {
  const res = await request(app).get('/api/tokens').expect(200);
  expect(Array.isArray(res.body)).toBe(true);
});