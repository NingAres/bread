import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';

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
