import { validateWorkspace } from '../src/domain/workspace.ts';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

/** Verify bearer claims before touching account data; identity never comes from the request body. */
export function createIdentityVerifier({ verify, issuer, audience, allowedEmails = [] }) {
  return async headers => {
    const authorization = headers.get('authorization') ?? '';
    if (!authorization.startsWith('Bearer ') || authorization.length > 16000) throw new HttpError(401, '请先登录');
    let claims;
    try { claims = (await verify(authorization.slice(7), { issuer, audience, algorithms: ['EdDSA'], requiredClaims: ['sub', 'exp', 'iat', 'iss', 'aud'] })).payload; }
    catch { throw new HttpError(401, '登录已过期，请重新登录'); }
    if (typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 200) throw new HttpError(401, '登录身份无效');
    const email = typeof claims.email === 'string' ? claims.email.toLowerCase() : '';
    if (allowedEmails.length && !allowedEmails.includes(email)) throw new HttpError(403, '此账户尚未获准访问');
    return { owner: claims.sub, email };
  };
}

/** Fetch-style API handler, shared by local HTTP serving and integration tests. */
export function createApi({ authenticate, database, environment, authUrl, origin }) {
  const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
  return async request => {
    try {
      const path = new URL(request.url).pathname;
      if (path === '/api/config' && request.method === 'GET') return json({ environment, authUrl, protocol: 1, configured: Boolean(authUrl && database) });
      if (!['/api/session', '/api/workspace'].includes(path)) throw new HttpError(404, '接口不存在');
      if (!['GET', 'PUT'].includes(request.method) || (path === '/api/session' && request.method !== 'GET')) throw new HttpError(405, '不支持此操作');
      if (request.headers.get('X-Maijian-Environment') !== environment) throw new HttpError(409, '客户端与云端环境不一致，请刷新页面');
      if (request.method !== 'GET' && request.headers.get('origin') !== origin) throw new HttpError(403, '请求来源未获准');
      const identity = await authenticate(request.headers);
      if (path === '/api/session') return json({ ...identity, environment, protocol: 1 });
      if (!database) throw new HttpError(503, '云端尚未配置，本机数据仍保留');
      if (request.method === 'GET') return json({ ...await database.read(identity.owner), environment });
      if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) throw new HttpError(415, '请使用 JSON 请求');
      const text = await request.text();
      if (Buffer.byteLength(text) > 1024 * 1024) throw new HttpError(413, '配方数据超过单次同步限制');
      let body, workspace;
      try {
        body = JSON.parse(text);
        if (body.protocol !== 1 || !Number.isSafeInteger(body.baseRevision) || body.baseRevision < 0 || typeof body.operationId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.operationId)) throw new Error('同步请求格式无效');
        workspace = validateWorkspace(body.workspace);
      } catch (error) { throw new HttpError(400, error.message || '配方数据无效'); }
      const result = await database.save(identity.owner, body.baseRevision, body.operationId, workspace);
      return json({ ...result, environment }, result.status === 'conflict' ? 409 : 200);
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status);
      // Never include driver errors, connection strings, request bodies, or tokens in responses/logs.
      console.error('Cloud request failed:', error?.name ?? 'Error');
      return json({ error: '云端暂时不可用，本机修改已保留，请稍后重试' }, 503);
    }
  };
}
