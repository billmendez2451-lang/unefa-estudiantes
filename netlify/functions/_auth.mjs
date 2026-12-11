import crypto from 'node:crypto';

const COOKIE_NAME = 'unefa_session';
const SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 horas

function getAuthSecret() {
  if (process.env.AUTH_SECRET) {
    return process.env.AUTH_SECRET;
  }
  const seed = process.env.NETLIFY_DATABASE_URL || process.env.DATABASE_URL || 'unefa-local-dev-secret';
  return crypto.createHash('sha256').update(`unefa:${seed}`).digest('hex');
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input) {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function createSessionCookie(profesor, req) {
  const payload = {
    id: profesor.id_profesor,
    usuario: profesor.usuario,
    nombre: profesor.nombre_completo,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', getAuthSecret()).update(encoded).digest('base64url');
  const token = `${encoded}.${sig}`;

  const url = new URL(req.url);
  const isHttps = url.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';

  const parts = [
    `${COOKIE_NAME}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (isHttps) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function clearSessionCookie(req) {
  const url = new URL(req.url);
  const isHttps = url.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';
  const parts = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (isHttps) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      cookies[key] = val;
    }
  }
  return cookies;
}

export function getAuthenticatedProfesor(req) {
  const cookies = parseCookies(req.headers.get('cookie'));
  const token = cookies[COOKIE_NAME];
  if (!token || !token.includes('.')) return null;

  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', getAuthSecret()).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(base64UrlDecode(encoded));
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...headers,
    },
  });
}

export function requireProfesor(req) {
  const profesor = getAuthenticatedProfesor(req);
  if (!profesor) {
    return { errorResponse: json({ ok: false, error: 'No autorizado. Inicie sesión como profesor.' }, 401) };
  }
  return { profesor };
}
