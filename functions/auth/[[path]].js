
const ALLOWED_ORIGIN = 'https://gojak.pages.dev';

function rewriteCookie(cookie) {
  let value = cookie
    .replace(/;\s*Domain=[^;]+/ig, '')
    .replace(/;\s*Path=[^;]+/ig, '; Path=/')
    .replace(/;\s*Partitioned\b/ig, '');

  if (!/;\s*Path=/i.test(value)) value += '; Path=/';

  if (/;\s*SameSite=[^;]+/i.test(value)) {
    value = value.replace(/;\s*SameSite=[^;]+/ig, '; SameSite=Lax');
  } else {
    value += '; SameSite=Lax';
  }

  if (!/;\s*Secure/i.test(value)) value += '; Secure';

  return value;
}

export async function onRequest(context) {
  const { request, env } = context;
  const origin = request.headers.get('Origin');

  if (origin && origin !== ALLOWED_ORIGIN) {
    return new Response('Origin tidak diizinkan.', { status: 403 });
  }

  if (!env.NEON_AUTH_BASE_URL) {
    return new Response(JSON.stringify({
      message: 'Konfigurasi Neon Auth belum tersedia.'
    }), {
      status: 503,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store'
      }
    });
  }

  const incoming = new URL(request.url);
  const path = incoming.pathname.replace(/^\/auth\/?/, '');

  if (!path || path.split('/').some((part) => part === '..')) {
    return new Response('Endpoint Auth tidak valid.', { status: 404 });
  }

  const base = env.NEON_AUTH_BASE_URL.replace(/\/+$/, '');
  const target = new URL(`${base}/${path}${incoming.search}`);
  const headers = new Headers();

  for (const name of ['accept', 'content-type', 'cookie', 'origin', 'referer']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  let body;

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    body = await request.arrayBuffer();
  }

  let upstream;

  try {
    upstream = await fetch(target.toString(), {
      method: request.method,
      headers,
      body,
      redirect: 'manual'
    });
  } catch {
    return new Response(JSON.stringify({
      message: 'Layanan login Neon sedang tidak dapat dihubungi.'
    }), {
      status: 502,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store'
      }
    });
  }

  const responseHeaders = new Headers();

  for (const name of ['content-type', 'cache-control', 'location', 'set-auth-jwt']) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }

  responseHeaders.set('Cache-Control', 'no-store, private');
  responseHeaders.set('X-Content-Type-Options', 'nosniff');

  const cookies = typeof upstream.headers.getSetCookie === 'function'
    ? upstream.headers.getSetCookie()
    : [upstream.headers.get('set-cookie')].filter(Boolean);

  for (const cookie of cookies) {
    responseHeaders.append('Set-Cookie', rewriteCookie(cookie));
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders
  });
}
