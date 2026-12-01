// Перевірка налаштувань: відкрий https://ТВІЙ-САЙТ/api/health (секрети не показує)
const L = require('./_lib');

exports.handler = async () => {
  const env = process.env;
  const out = {
    SUPABASE_URL: !!env.SUPABASE_URL,
    SUPABASE_SERVICE_KEY: !!env.SUPABASE_SERVICE_KEY,
    key_looks_like_jwt: String(env.SUPABASE_SERVICE_KEY || '').trim().startsWith('eyJ'),
    BOT_TOKEN: !!env.BOT_TOKEN,
    SITE_URL: env.SITE_URL || null,
    SHEETS_WEBHOOK_URL: !!env.SHEETS_WEBHOOK_URL,
  };
  try { await L.sb('prizes?select=key,given&order=sort'); out.database = 'ok'; }
  catch (e) { out.database = String(e.message || e).slice(0, 200); }
  if (env.SHEETS_WEBHOOK_URL) {
    try {
      const r = await fetch(env.SHEETS_WEBHOOK_URL, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ secret: env.SHEETS_SECRET || '', ping: true }) });
      const t = await r.text();
      out.sheets = t.trim().startsWith('{') ? JSON.parse(t) : 'Google повернув не JSON (перевір доступ «Усі» у розгортанні): ' + t.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 160);
    } catch (e) { out.sheets = 'помилка: ' + String(e.message || e).slice(0, 160); }
  }
  return L.json(200, out);
};
