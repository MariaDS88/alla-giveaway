// Відкрий один раз: https://ТВІЙ-САЙТ/api/setup  -> підключає Telegram-бота до сайту.
const L = require('./_lib');

exports.handler = async (event) => {
  const token = process.env.BOT_TOKEN;
  if (!token) return L.json(200, { ok: false, error: 'Немає змінної BOT_TOKEN у Cloudflare' });
  const host = event.headers['x-forwarded-host'] || event.headers.host;
  const site = L.siteUrl() || `https://${host}`;
  const r = await L.tg('setWebhook', { url: `${site}/api/bot`, secret_token: L.botSecret(), allowed_updates: ['message'] });
  const me = await L.tg('getMe', {});
  const info = await L.tg('getWebhookInfo', {});
  return L.json(200, { ok: !!(r && r.ok), webhook: `${site}/api/bot`, bot: me && me.result ? '@' + me.result.username : null, telegram: r, webhook_info: info && info.result ? { url: info.result.url, pending: info.result.pending_update_count, last_error: info.result.last_error_message || null } : null });
};
