import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { createApi, createIdentityVerifier, HttpError } from './api.mjs';
import { createDatabase } from './database.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
export { proxyAuth } from '../../Cloud/auth.mjs';
import { proxyAuth } from '../../Cloud/auth.mjs';

export function startServer(env = process.env) {
  const environment = env.APP_ENVIRONMENT ?? 'bread-local';
  const authUrl = env.NEON_AUTH_BASE_URL;
  const origin = env.APP_ORIGIN ?? 'http://127.0.0.1:4180';
  const originUrl = new URL(origin);
  if (originUrl.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(originUrl.hostname)) throw new Error('Non-loopback origins require HTTPS');
  const jwks = env.NEON_AUTH_JWKS_URL ? createRemoteJWKSet(new URL(env.NEON_AUTH_JWKS_URL), { timeoutDuration: 10000 }) : null;
  const authOrigin = authUrl ? new URL(authUrl).origin : '';
  const authenticate = jwks ? createIdentityVerifier({ verify: (token, options) => jwtVerify(token, jwks, options), issuer: authOrigin, audience: authOrigin, allowedEmails: (env.ALLOWED_EMAILS ?? '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean) }) : async () => { throw new HttpError(503, '邮箱登录尚未配置'); };
  const api = createApi({ authenticate, database: env.DATABASE_URL ? createDatabase(env.DATABASE_URL) : null, environment, authUrl: authUrl ? '/api/auth' : null, origin });
  const publicRoot = resolve(root, 'Build/Debug/web');
  const server = http.createServer(async (incoming, outgoing) => {
    try {
      const url = new URL(incoming.url ?? '/', origin);
      if (url.pathname.startsWith('/api/')) {
        const chunks = []; let size = 0;
        for await (const chunk of incoming) { size += chunk.length; if (size > 1024 * 1024) { outgoing.writeHead(413); outgoing.end('Request too large'); return; } chunks.push(chunk); }
        const request = new Request(url, { method: incoming.method, headers: incoming.headers, body: ['GET','HEAD'].includes(incoming.method) ? undefined : Buffer.concat(chunks) });
        const response = url.pathname.startsWith('/api/auth/') ? await proxyAuth(request, { authUrl, origin }) : await api(request);
        outgoing.statusCode = response.status;
        for (const [name, value] of response.headers) if (name !== 'set-cookie') outgoing.setHeader(name, value);
        if (response.headers.getSetCookie().length) outgoing.setHeader('Set-Cookie', response.headers.getSetCookie());
        outgoing.end(Buffer.from(await response.arrayBuffer())); return;
      }
      if (!['GET', 'HEAD'].includes(incoming.method)) { outgoing.writeHead(405); outgoing.end(); return; }
      let file = resolve(publicRoot, `.${decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)}`);
      if (!file.startsWith(publicRoot + sep)) { outgoing.writeHead(403); outgoing.end(); return; }
      try { if (!(await stat(file)).isFile()) throw new Error(); } catch { outgoing.writeHead(404); outgoing.end('Not found'); return; }
      outgoing.setHeader('Content-Type', mime[extname(file)] ?? 'application/octet-stream');
      outgoing.setHeader('Cache-Control', file.includes(`${sep}assets${sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache');
      outgoing.setHeader('X-Content-Type-Options', 'nosniff');
      outgoing.setHeader('Referrer-Policy', 'same-origin');
      outgoing.end(incoming.method === 'HEAD' ? undefined : await readFile(file));
    } catch { outgoing.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); outgoing.end(JSON.stringify({ error: '服务暂时不可用，请稍后重试' })); }
  });
  server.requestTimeout = 30000; server.headersTimeout = 15000;
  server.listen(Number(env.PORT ?? 4181), env.HOST ?? '127.0.0.1', () => console.log(`Maijian API ready (${environment}) on port ${server.address().port}`));
  return server;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) startServer();
