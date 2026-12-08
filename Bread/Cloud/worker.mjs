import { createRemoteJWKSet, jwtVerify } from 'jose';
import { createApi, createIdentityVerifier, HttpError } from './api.mjs';
import { proxyAuth } from '../../Cloud/auth.mjs';
import { createDatabase } from './database.mjs';

let cachedEnvironment, cachedApi;

/** Build one JWT verifier and database client per Worker environment. */
function apiFor(env) {
  if (cachedEnvironment === env) return cachedApi;
  const authOrigin = env.NEON_AUTH_BASE_URL ? new URL(env.NEON_AUTH_BASE_URL).origin : '';
  const jwks = env.NEON_AUTH_JWKS_URL ? createRemoteJWKSet(new URL(env.NEON_AUTH_JWKS_URL), { timeoutDuration: 10000 }) : null;
  const authenticate = jwks ? createIdentityVerifier({
    verify: (token, options) => jwtVerify(token, jwks, options),
    issuer: authOrigin, audience: authOrigin,
    allowedEmails: (env.ALLOWED_EMAILS ?? '').split(',').map(value => value.trim().toLowerCase()).filter(Boolean),
  }) : async () => { throw new HttpError(503, '邮箱登录尚未配置'); };
  cachedApi = createApi({ authenticate, database: env.DATABASE_URL ? createDatabase(env.DATABASE_URL) : null,
    environment: env.APP_ENVIRONMENT, authUrl: authOrigin ? '/api/auth' : null, origin: env.APP_ORIGIN });
  cachedEnvironment = env;
  return cachedApi;
}

/** Bound incoming API bodies before forwarding them to authentication or sync handlers. */
async function limitedRequest(request) {
  if (['GET', 'HEAD'].includes(request.method)) return request;
  const reader = request.body?.getReader();
  if (!reader) return request;
  const chunks = []; let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 1024 * 1024) { await reader.cancel(); throw new HttpError(413, '配方数据超过单次同步限制'); }
    chunks.push(value);
  }
  return new Request(request, { body: new Blob(chunks) });
}

export default {
  /** Serve the existing same-origin API on Workers; static files use the ASSETS binding. */
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (!path.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      const bounded = await limitedRequest(request);
      return path.startsWith('/api/auth/')
        ? await proxyAuth(bounded, { authUrl: env.NEON_AUTH_BASE_URL, origin: env.APP_ORIGIN })
        : await apiFor(env)(bounded);
    } catch (error) {
      return Response.json({ error: error instanceof HttpError ? error.message : '服务暂时不可用，请稍后重试' },
        { status: error instanceof HttpError ? error.status : 503, headers: { 'Cache-Control': 'no-store' } });
    }
  },
};
