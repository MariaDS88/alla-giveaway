const crypto = require('crypto');

// змінні середовища читаємо під час запиту (у Cloudflare Workers на старті модуля вони ще порожні)
const sbUrl = () => String(process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
const sbKey = () => String(process.env.SUPABASE_SERVICE_KEY || '').trim().replace(/^Bearer\s+/i, '').replace(/^["']|["']$/g, '');
const MAX_SPINS = Infinity; // без ліміту: кожна подруга дає ще одну карту

async function sb(path, { method = 'GET', body, prefer } = {}) {
  const res = await fetch(`${sbUrl()}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: sbKey(),
      Authorization: `Bearer ${sbKey()}`,
      'Content-Type': 'application/json',
      Prefer: prefer || 'return=representation',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) { console.error('SUPABASE_ERR', res.status, 'keylen=' + sbKey().length, String(text).slice(0, 300)); throw new Error(`supabase ${res.status}: ${text}`); }
  return text ? JSON.parse(text) : null;
}
const rpc = (fn, args) => sb(`rpc/${fn}`, { method: 'POST', body: args });

function json(status, data) {
  return { statusCode: status, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) };
}
function parse(event) {
  try { return JSON.parse(event.body || '{}'); } catch { return {}; }
}
function ipHash(event) {
  const h = event.headers || {};
  const ip = h['x-nf-client-connection-ip'] || (h['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  return crypto.createHash('sha256').update(ip + (process.env.IP_SALT || sbKey() || 'ap')).digest('hex');
}
const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16);
const cleanId = (s) => String(s || '').slice(0, 80);

function normalizePhone(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('0') && d.length === 10) d = '38' + d;
  if (d.startsWith('80') && d.length === 11) d = '3' + d;
  return /^380\d{9}$/.test(d) ? '+' + d : null;
}
function newCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = 'AP-';
  const b = crypto.randomBytes(5);
  for (let i = 0; i < 5; i++) s += abc[b[i] % abc.length];
  return s;
}

// Яка знижка "краща" (призи не сумуються, лишається найкраща). Більше число = краще.
const RANK = { face10: 10, clean15: 15, elos25: 25, wax: 50 };
const better = (a, b) => (RANK[a] ?? -1) > (RANK[b] ?? -1);

// Знижки по черзі: face10 -> clean15 -> wax -> elos25 -> face10... Черга живе в Supabase (next_prize), тож не скидається.
async function drawPrize() {
  const k = await rpc('next_prize', {});
  return RANK[k] !== undefined ? k : 'face10';
}

async function tg(method, payload) {
  const token = process.env.BOT_TOKEN;
  if (!token) return null;
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    return await r.json();
  } catch { return null; }
}

// Синхронізація рядка учасника в Google Таблицю (Apps Script вебхук). Помилки не ламають розіграш.
const PRIZE_TITLES = { face10: 'Обличчя відпочило -10% + парафінотерапія рук (1170 грн)', clean15: 'Чистка обличчя -15% (850 грн)', wax: 'Бікіні + пахви воском, -50% на пахви (550 грн)', elos25: 'ELOS пахви -25% (285 грн)' };
async function sheet(p, extra = {}) {
  const url = process.env.SHEETS_WEBHOOK_URL;
  if (!url || !p) return;
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 5000);
    await fetch(url, {
      method: 'POST', redirect: 'follow', signal: ctl.signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        secret: process.env.SHEETS_SECRET || '',
        code: p.code, name: p.name, surname: p.surname, phone: p.phone,
        prize: PRIZE_TITLES[p.best_prize] || '', used: p.used, allowed: p.allowed,
        ref_by: p.ref_by || '', telegram: p.tg_username ? '@' + p.tg_username : (p.tg_id ? String(p.tg_id) : ''),
        created_at: p.created_at ? new Date(p.created_at).toLocaleString('uk-UA', { timeZone: 'Europe/Kyiv' }) : '',
        spin_prize: extra.spin_key ? (PRIZE_TITLES[extra.spin_key] || extra.spin_key) : '',
        spin_no: extra.spin_no || '',
        spin_time: extra.spin_key ? new Date().toLocaleString('uk-UA', { timeZone: 'Europe/Kyiv' }) : '',
      }),
    });
    clearTimeout(t);
  } catch (e) { console.error('sheet sync failed', e.message); }
}

const siteUrl = () => (process.env.SITE_URL || process.env.URL || '').replace(/\/$/, '');
// секрет вебхука Telegram виводиться з токена бота, окрема змінна не потрібна
const botSecret = () => crypto.createHash('sha256').update('wh:' + (process.env.BOT_TOKEN || '')).digest('hex').slice(0, 48);

module.exports = { siteUrl, botSecret, sheet, sb, rpc, json, parse, ipHash, cleanCode, cleanId, normalizePhone, newCode, drawPrize, better, tg, MAX_SPINS };
