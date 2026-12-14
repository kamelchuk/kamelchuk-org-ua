// Worker сайту kamelchuk.org.ua: статичні файли Astro (dist/) + форма «Долучитися» (/api/join)
// + http → https і заголовки безпеки на кожній відповіді.
import type { Env } from './lib';
import { json } from './lib';
import { join, joinConfig } from './join';

const CSP = [
  "default-src 'self'",
  "script-src 'self' https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: https://tile.openstreetmap.org https://*.tile.openstreetmap.org",
  "connect-src 'self'",
  'frame-src https://challenges.cloudflare.com',
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  'upgrade-insecure-requests',
].join('; ');

const SECURITY_HEADERS: Record<string, string> = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Content-Security-Policy': CSP,
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

// Форма спільна для kamelchuk.org.ua і uanation.org: дозволяємо POST з цих сайтів.
const ORIGINS = ['https://kamelchuk.org.ua', 'https://www.kamelchuk.org.ua', 'https://uanation.org', 'https://www.uanation.org'];

function cors(request: Request, env: Env, url: URL): Record<string, string> {
  const origin = request.headers.get('origin');
  const extra = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (origin && (origin === url.origin || ORIGINS.includes(origin) || extra.includes(origin))) {
    return { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
  }
  return {};
}

function withHeaders(res: Response, more: Record<string, string> = {}) {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries({ ...SECURITY_HEADERS, ...more })) out.headers.set(k, v);
  return out;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';

    if (!local && (url.protocol === 'http:' || url.hostname.startsWith('www.'))) {
      url.protocol = 'https:';
      url.hostname = url.hostname.replace(/^www\./, '');
      return Response.redirect(url.toString(), 301);
    }

    if (url.pathname === '/api/join' || url.pathname === '/api/join/') {
      const c = cors(request, env, url);
      const origin = request.headers.get('origin');
      let res: Response;
      if (request.method === 'OPTIONS') res = new Response(null, { status: 204 });
      else if (request.method === 'GET') res = joinConfig(env);
      else if (request.method === 'POST') {
        // POST лише з наших сайтів (захист від чужих форм і CSRF)
        res = origin && !c['Access-Control-Allow-Origin'] ? json({ error: 'forbidden' }, 403) : await join(request, env);
      } else res = json({ error: 'method not allowed' }, 405, { Allow: 'GET, POST, OPTIONS' });
      return withHeaders(res, c);
    }

    return withHeaders(await env.ASSETS.fetch(request));
  },
};
