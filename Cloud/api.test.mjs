import test from 'node:test';
import assert from 'node:assert/strict';
import { createApi, createIdentityVerifier } from './api.mjs';
import { initialWorkspace } from '../src/domain/workspace.ts';
import { emptyProcess } from '../src/domain/recipe-process.ts';
import { generateKeyPair, SignJWT, jwtVerify } from 'jose';

const origin = 'https://maijian.test';
const keys = await generateKeyPair('EdDSA');
const verify = createIdentityVerifier({ verify: (token, options) => jwtVerify(token, keys.publicKey, options), issuer: origin, audience: origin });
const token = await new SignJWT({ email: 'qa@example.invalid' }).setProtectedHeader({ alg: 'EdDSA' }).setSubject('alice').setIssuedAt().setIssuer(origin).setAudience(origin).setExpirationTime('5m').sign(keys.privateKey);
let seenOwner;
const api = createApi({ authenticate: verify, environment: 'test', authUrl: '/api/auth', origin, database: {
  async read(owner) { seenOwner = owner; return { revision: 0, workspace: null }; },
  async save(owner) { seenOwner = owner; return { status: 'applied', revision: 1 }; },
} });
function request(body, bearer = token, requestOrigin = origin) {
  return new Request(`${origin}/api/workspace`, { method: body ? 'PUT' : 'GET', headers: { 'X-Maijian-Environment': 'test', Origin: requestOrigin, 'Content-Type': 'application/json', Authorization: `Bearer ${bearer}` }, body: body ? JSON.stringify(body) : undefined });
}

test('signed claims determine owner; spoofed body owner has no effect', async () => {
  const response = await api(request({ protocol: 1, owner: 'bob', operationId: crypto.randomUUID(), baseRevision: 0, workspace: initialWorkspace() }));
  assert.equal(response.status, 200); assert.equal(seenOwner, 'alice');
});
test('invalid, expired and wrong-audience tokens are denied before database access', async () => {
  seenOwner = null; assert.equal((await api(request(null, 'forged'))).status, 401); assert.equal(seenOwner, null);
  for (const claims of [{ aud: origin, exp: 1 }, { aud: 'https://another.test', exp: Math.floor(Date.now() / 1000) + 300 }]) {
    const invalid = await new SignJWT(claims).setProtectedHeader({ alg: 'EdDSA' }).setSubject('alice').setIssuer(origin).setIssuedAt().sign(keys.privateKey);
    assert.equal((await api(request(null, invalid))).status, 401);
  }
});
test('cross-origin writes, invalid numbers and foreign environment are denied', async () => {
  const body = { protocol: 1, operationId: crypto.randomUUID(), baseRevision: 0, workspace: initialWorkspace() };
  assert.equal((await api(request(body, token, 'https://attacker.test'))).status, 403);
  body.workspace.recipes[0].loaves = 0; assert.equal((await api(request(body))).status, 400);
  const foreign = request(null); foreign.headers.set('X-Maijian-Environment', 'production'); assert.equal((await api(foreign)).status, 409);
});
test('configured email allowlist rejects other authenticated accounts', async () => {
  const restricted = createIdentityVerifier({ verify: (jwt, options) => jwtVerify(jwt, keys.publicKey, options), issuer: origin, audience: origin, allowedEmails: ['owner@example.invalid'] });
  await assert.rejects(restricted(request(null).headers), { status: 403 });
});

test('制作流程经过真实API边界保留，非法时长和炉温在写数据库前被拒绝', async () => {
  let saved = null;
  const processApi = createApi({ authenticate: verify, environment: 'test', authUrl: '/api/auth', origin, database: {
    async save(_owner, _revision, _operationId, workspace) { saved = workspace; return { status: 'applied', revision: 1 }; },
  } });
  const workspace = initialWorkspace(); workspace.recipes[0].process = emptyProcess();
  workspace.recipes[0].process.baking = { text: '上180下190烤18分钟', minutes: 18, upperTemp: 180, lowerTemp: 190, temperature: null };
  const body = { protocol: 1, operationId: crypto.randomUUID(), baseRevision: 0, workspace };
  assert.equal((await processApi(request(body))).status, 200);
  assert.deepEqual(saved.recipes[0].process, workspace.recipes[0].process);
  saved = null; workspace.recipes[0].process.baking.minutes = -18;
  assert.equal((await processApi(request(body))).status, 400); assert.equal(saved, null);
  workspace.recipes[0].process.baking.minutes = 18; workspace.recipes[0].process.baking.upperTemp = 1000;
  assert.equal((await processApi(request(body))).status, 400); assert.equal(saved, null);
});
