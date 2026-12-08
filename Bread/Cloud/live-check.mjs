import { randomUUID, randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { initialWorkspace } from '../src/domain/workspace.ts';
import assert from 'node:assert/strict';

// Synthetic credentials are kept in the ignored QA cache, never printed or bundled.
const origin = process.env.QA_ORIGIN ?? 'http://127.0.0.1:4180';
const environment = process.env.APP_ENVIRONMENT ?? 'bread-development';
const email = `maijian-qa-${randomUUID()}@example.invalid`;
const password = randomBytes(24).toString('base64url');
let cookies = [];
async function auth(path, body) {
  const response = await fetch(`${origin}/api/auth/${path}`, { method: body ? 'POST' : 'GET', headers: { Origin: origin, 'Content-Type': 'application/json', Cookie: cookies.join('; ') }, body: body ? JSON.stringify(body) : undefined });
  if (response.headers.getSetCookie().length) cookies = response.headers.getSetCookie().map(c => c.split(';')[0]);
  const result = await response.json();
  assert.equal(response.status, 200, `Auth ${path}: ${result.message ?? result.code ?? response.status}`);
  return { response, result };
}
await auth('sign-up/email', { email, password, name: 'Maijian QA' });
const session = await auth('get-session');
const token = session.response.headers.get('set-auth-jwt') ?? session.result.session?.token;
assert.ok(token?.split('.').length === 3, 'Managed Auth must return a signed JWT');
await mkdir(new URL('../Build/Cache/', import.meta.url), { recursive: true });
await writeFile(new URL('../Build/Cache/auth-qa.json', import.meta.url), JSON.stringify({ email, password, cookies, owner: session.result.user?.id }));
async function api(path, body, bearer = token) {
  const response = await fetch(`${origin}/api/${path}`, { method: body ? 'PUT' : 'GET', headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Maijian-Environment': environment, Authorization: `Bearer ${bearer}` }, body: body ? JSON.stringify(body) : undefined });
  return { status: response.status, body: await response.json() };
}
assert.equal((await api('workspace', undefined, 'invalid')).status, 401);
const identity = await api('session'); assert.equal(identity.status, 200); assert.equal(identity.body.owner, session.result.user.id);
const before = await api('workspace'); assert.equal(before.status, 200); assert.equal(before.body.workspace, null);
const workspace = initialWorkspace(); workspace.recipes[0].name = `QA ${randomUUID()}`;
const operation = { protocol: 1, operationId: randomUUID(), baseRevision: 0, workspace };
const saved = await api('workspace', operation); assert.equal(saved.status, 200); assert.equal(saved.body.revision, 1);
const retry = await api('workspace', operation); assert.deepEqual(retry.body, saved.body);
const downloaded = await api('workspace'); assert.deepEqual(downloaded.body.workspace, workspace);
const stale = await api('workspace', { ...operation, operationId: randomUUID() }); assert.equal(stale.status, 409); assert.equal(stale.body.status, 'conflict'); assert.deepEqual(stale.body.workspace, workspace);
await auth('sign-out', {});
await auth('sign-in/email', { email, password });
await auth('get-session');
console.log('Live Neon checks passed: sign-up, session JWT, account authorization, save/read, idempotent retry, stale-version protection, sign-out/sign-in.');
