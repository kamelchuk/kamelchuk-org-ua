import { type Env, json, kyivNow, nextNumber, esc } from './lib';

const REQUIRED = ['name', 'phone', 'email', 'age', 'region', 'city', 'status', 'pillar', 'docs', 'consent'];
const MIN_FILL_MS = 3000; // людина не заповнить форму швидше за 3 секунди

// GET /api/join — публічні налаштування форми (ключ Turnstile береться зі змінних Cloudflare).
export const joinConfig = (env: Env) => json({ turnstileSiteKey: env.TURNSTILE_SITE_KEY || null });

async function verifyTurnstile(env: Env, token: string, ip: string | null) {
  if (!env.TURNSTILE_SECRET_KEY) return true; // Turnstile ще не підключено
  if (!token) return false;
  const body = new FormData();
  body.append('secret', env.TURNSTILE_SECRET_KEY);
  body.append('response', token);
  if (ip) body.append('remoteip', ip);
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
  const j = (await r.json()) as { success?: boolean };
  return j.success === true;
}

// POST /api/join — заявка «Долучитися»: номер, KV, Telegram (Юлія Бондар, Олег), Google Таблиця, email команді та лист заявнику з документами.
export async function join(request: Request, env: Env) {
  const ct = request.headers.get('content-type') || '';
  if (!ct.includes('multipart/form-data') && !ct.includes('application/x-www-form-urlencoded')) return json({ error: 'bad request' }, 400);
  const fd = await request.formData();
  const v = (k: string) => String(fd.get(k) ?? '').trim().slice(0, 4000);

  // Захист від спаму: приховане поле (honeypot), час заповнення, Turnstile.
  if (v('website')) return json({ error: 'spam' }, 400);
  const started = Number(v('started'));
  if (!started || Date.now() - started < MIN_FILL_MS) return json({ error: 'too fast' }, 400);
  if (!(await verifyTurnstile(env, v('cf-turnstile-response'), request.headers.get('cf-connecting-ip')))) return json({ error: 'captcha' }, 403);

  for (const k of REQUIRED) if (!v(k)) return json({ error: `missing ${k}` }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v('email'))) return json({ error: 'bad email' }, 400);

  const hasChannel = !!(env.JOINS || (env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_IDS) || env.SHEETS_WEBHOOK_URL || (env.RESEND_API_KEY && env.MAIL_FROM && env.MAIL_TO));
  if (!hasChannel) return json({ error: 'not configured' }, 503);

  const number = await nextNumber(env.JOINS);
  const { stamp } = kyivNow();
  const a = {
    number, date: stamp, name: v('name'), phone: v('phone'), email: v('email'), telegram: v('telegram'),
    age: v('age'), region: v('region'), city: v('city'), status: v('status'), pillar: v('pillar'),
    directions: fd.getAll('directions').map(String).join(', ').slice(0, 2000), help: v('help'), lang: v('lang') === 'en' ? 'en' : 'uk',
    source: v('source').slice(0, 100) || new URL(request.url).hostname,
  };
  if (env.JOINS) await env.JOINS.put(`join:${number}`, JSON.stringify(a));

  const summary = `Заявка ${number} · ${a.date} · ${a.source}\n\n${a.name}, ${a.age} р.\n${a.phone} · ${a.email}${a.telegram ? ' · ' + a.telegram : ''}\n${a.region}, ${a.city}\nСтатус: ${a.status}\nНапрям: ${a.pillar}${a.directions ? '\nПроєкти: ' + a.directions : ''}${a.help ? '\n\nЧим може допомогти: ' + a.help : ''}`;
  const jobs: Promise<unknown>[] = [];

  if (env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_IDS) {
    for (const chat of env.TELEGRAM_CHAT_IDS.split(',').map((s) => s.trim()).filter(Boolean)) {
      jobs.push(fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: chat, text: summary }),
      }));
    }
  }
  if (env.SHEETS_WEBHOOK_URL) {
    jobs.push(fetch(env.SHEETS_WEBHOOK_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(a) }));
  }
  if (env.RESEND_API_KEY && env.MAIL_FROM) {
    const send = (payload: object) => fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    if (env.MAIL_TO) jobs.push(send({ from: env.MAIL_FROM, to: env.MAIL_TO, reply_to: a.email, subject: `Заявка ${number}: ${a.status}, ${a.region}`, text: summary }));
    const uk = a.lang !== 'en';
    const chatUrl = env.TEAM_CHAT_URL ? esc(env.TEAM_CHAT_URL) : '';
    const chat = chatUrl ? (uk ? `<p>Запрошуємо до чату команди: <a href="${chatUrl}">${chatUrl}</a></p>` : `<p>Join the team chat: <a href="${chatUrl}">${chatUrl}</a></p>`) : '';
    jobs.push(send({
      from: env.MAIL_FROM, to: a.email,
      subject: uk ? `Вашу заявку ${number} прийнято` : `Your application ${number} has been received`,
      html: uk
        ? `<p>Вітаю, ${esc(a.name)}!</p><p>Дякую, що долучаєтеся до команди. Вашу заявку зареєстровано за номером <b>${number}</b>.</p><p>Документи команди: <a href="https://kamelchuk.org.ua/dokumenty/">kamelchuk.org.ua/dokumenty</a></p>${chat}<p>Координатор зателефонує вам найближчим часом.</p><p>Юрій Камельчук</p>`
        : `<p>Hello ${esc(a.name)},</p><p>Thank you for joining the team. Your application is registered under number <b>${number}</b>.</p><p>Team documents: <a href="https://kamelchuk.org.ua/en/documents/">kamelchuk.org.ua/en/documents</a></p>${chat}<p>A coordinator will call you soon.</p><p>Yurii Kamelchuk</p>`,
    }));
  }
  const results = await Promise.allSettled(jobs);
  const delivered = !!env.JOINS || results.some((r) => r.status === 'fulfilled' && (r.value as Response).ok);
  if (!delivered) return json({ error: 'delivery failed' }, 502);
  return json({ number });
}
