const authPaths = new Set(['get-session', 'sign-in/email', 'sign-up/email', 'sign-out', 'token', 'email-otp/send-verification-otp', 'sign-in/email-otp', 'email-otp/verify-email', 'email-otp/request-password-reset', 'email-otp/reset-password']);

/** Proxy only the supported authentication methods, keeping browser cookies on the app origin. */
export async function proxyAuth(request, { authUrl, origin }) {
  if (!authUrl) return Response.json({ message: '邮箱登录尚未配置' }, { status: 503 });
  const parsed = new URL(request.url);
  const methodPath = parsed.pathname.slice('/api/auth/'.length);
  if (!authPaths.has(methodPath) || !['GET', 'POST'].includes(request.method)) return new Response(null, { status: 404 });
  if (request.method === 'POST' && request.headers.get('origin') !== origin) return new Response(null, { status: 403 });
  const headers = new Headers();
  for (const name of ['content-type', 'origin', 'user-agent', 'x-neon-client-info', 'x-neon-auth-session-verifier']) if (request.headers.has(name)) headers.set(name, request.headers.get(name));
  // Only dev loopback uses an HTTP origin. Strip cookie prefixes there, restoring them upstream.
  const loopback = new URL(origin).protocol === 'http:';
  const cookie = request.headers.get('cookie');
  if (cookie) headers.set('cookie', cookie.split(';').map(part => part.trim()).filter(part => /^(?:__Secure-|__Host-)?neon-auth[.]/.test(part)).map(part => loopback && part.startsWith('neon-auth.') ? `__Secure-${part}` : part).join('; '));
  const upstream = await fetch(`${authUrl.replace(/\/$/, '')}/${methodPath}${parsed.search}`, { method: request.method, headers, body: request.method === 'GET' ? undefined : await request.text(), redirect: 'manual', signal: AbortSignal.timeout(20000) });
  const outgoing = new Headers({ 'Content-Type': upstream.headers.get('content-type') ?? 'application/json', 'Cache-Control': 'no-store' });
  for (const name of ['set-auth-jwt', 'x-neon-auth-session-verifier']) if (upstream.headers.has(name)) outgoing.set(name, upstream.headers.get(name));
  for (let value of upstream.headers.getSetCookie()) {
    value = value.replace(/;\s*Domain=[^;]*/ig, '').replace(/;\s*Path=[^;]*/ig, '; Path=/api/auth').replace(/;\s*Partitioned\b/ig, '');
    if (loopback) value = value.replace(/^__(?:Secure|Host)-/, '').replace(/;\s*Secure\b/ig, '').replace(/;\s*SameSite=None\b/ig, '; SameSite=Lax');
    outgoing.append('Set-Cookie', value);
  }
  // Never follow an auth redirect with credentials to an arbitrary destination.
  if (upstream.status >= 300 && upstream.status < 400) return Response.json({ message: '此登录方式暂不支持' }, { status: 502 });
  return new Response(upstream.body, { status: upstream.status, headers: outgoing });
}
