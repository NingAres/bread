import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';
import { proxyAuth } from './auth.mjs';

const origin = 'https://bread.betterclipboard.top';
const environment = { APP_ORIGIN: origin, APP_ENVIRONMENT: 'bread-production', ASSETS: { fetch: async () => new Response('static asset') } };

test('Worker routes static files and reports production configuration without exposing credentials', async () => {
  assert.equal(await (await worker.fetch(new Request(`${origin}/`), environment)).text(), 'static asset');
  const response = await worker.fetch(new Request(`${origin}/api/config`), environment);
  assert.deepEqual(await response.json(), { environment: 'bread-production', authUrl: null, protocol: 1, configured: false });
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('Worker bounds request bodies before auth and denies foreign write origins', async () => {
  const oversized = new Request(`${origin}/api/auth/sign-in/email`, { method: 'POST', body: 'x'.repeat(1024 * 1024 + 1) });
  assert.equal((await worker.fetch(oversized, environment)).status, 413);
  const foreign = new Request(`${origin}/api/workspace`, { method: 'PUT', headers: { Origin: 'https://other.invalid', 'X-Maijian-Environment': 'bread-production' }, body: '{}' });
  assert.equal((await worker.fetch(foreign, environment)).status, 403);
});

test('shared auth proxy preserves secure cookies on the application host and blocks unsupported methods', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('{}', { headers: {
    'Content-Type': 'application/json',
    'Set-Cookie': '__Secure-neon-auth.session_token=test; Domain=auth.invalid; Path=/; Secure; HttpOnly; SameSite=None; Partitioned',
  } }));
  const options = { origin, authUrl: 'https://auth.invalid/bread/auth' };
  const response = await proxyAuth(new Request(`${origin}/api/auth/get-session`), options);
  const cookie = response.headers.getSetCookie()[0];
  assert.match(cookie, /Path=\/api\/auth/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /HttpOnly/);
  assert.doesNotMatch(cookie, /Domain=|Partitioned/);
  assert.equal((await proxyAuth(new Request(`${origin}/api/auth/admin/delete-user`), options)).status, 404);
  assert.equal((await proxyAuth(new Request(`${origin}/api/auth/sign-in/email`, { method: 'POST', headers: { Origin: 'https://other.invalid' }, body: '{}' }), options)).status, 403);
});
