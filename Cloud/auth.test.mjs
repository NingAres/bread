import test from 'node:test';
import assert from 'node:assert/strict';
import { proxyAuth } from './auth.mjs';

const origin = 'https://bread.betterclipboard.top';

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
