// tests/smoke.startup.test.js
import { startServer } from '../server.js';

let serverInstance;
afterAll(async () => {
  if (serverInstance && serverInstance.listener) await new Promise(r => serverInstance.listener.close(r));
});

test('server starts without throwing', async () => {
  serverInstance = await startServer();
  expect(serverInstance).toHaveProperty('listener');
});