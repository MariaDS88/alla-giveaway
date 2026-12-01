const L = require('./_lib');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return L.json(405, { ok: false });
  try {
    const code = L.cleanCode(L.parse(event).code);
    if (!code) return L.json(200, { ok: false });
    const [p] = await L.sb(`participants?code=eq.${code}&select=name,code,allowed,used,best_prize`);
    if (!p) return L.json(200, { ok: false });
    return L.json(200, { ok: true, name: p.name, code: p.code, total: p.allowed, remaining: Math.max(0, p.allowed - p.used), best: p.best_prize });
  } catch (e) {
    console.error(e);
    return L.json(500, { ok: false });
  }
};
