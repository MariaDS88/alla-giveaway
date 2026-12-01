// Cloudflare Worker: віддає /api/* через ті самі обробники, що й Netlify Functions. Сторінки віддає Cloudflare Assets.
import me from './netlify/functions/me.js';
import spin from './netlify/functions/spin.js';
import register from './netlify/functions/register.js';
import bot from './netlify/functions/bot.js';
import setup from './netlify/functions/setup.js';
import health from './netlify/functions/health.js';

const routes = { me, spin, register, bot, setup, health };
const J = { 'Content-Type': 'application/json' };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    const fn = routes[url.pathname.slice(5).replace(/\/$/, '')];
    if (!fn) return new Response('{"ok":false}', { status: 404, headers: J });
    const headers = {};
    request.headers.forEach((v, k) => { headers[k] = v; });
    if (headers['cf-connecting-ip']) headers['x-forwarded-for'] = headers['cf-connecting-ip'];
    const body = request.method === 'GET' || request.method === 'HEAD' ? '' : await request.text();
    try {
      const r = await fn.handler({ httpMethod: request.method, headers, body, queryStringParameters: Object.fromEntries(url.searchParams) });
      return new Response(r.body, { status: r.statusCode, headers: r.headers || J });
    } catch (e) {
      return new Response(JSON.stringify({ ok: false, error: 'server' }), { status: 500, headers: J });
    }
  },
};
