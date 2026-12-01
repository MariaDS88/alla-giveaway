const L = require('./_lib');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return L.json(405, { ok: false });
  try {
    const ends = Date.parse(process.env.ENDS_AT || '2026-12-06T23:59:59+02:00');
    if (Date.now() > ends) return L.json(200, { ok: false, reason: 'ended' });
    const b = L.parse(event);
    const deviceId = L.cleanId(b.deviceId);
    const code = L.cleanCode(b.code);
    const ip = L.ipHash(event);
    if (!deviceId) return L.json(400, { ok: false, reason: 'bad_request' });

    // 1) Додаткова карта зареєстрованого учасника
    if (code) {
      const [p] = await L.sb(`participants?code=eq.${code}&select=*`);
      if (!p) return L.json(200, { ok: false, reason: 'bad_code' });
      if (p.used >= p.allowed) return L.json(200, { ok: false, reason: 'no_spins' });

      // optimistic lock: збільшуємо used лише якщо воно не змінилось
      const claimed = await L.sb(`participants?id=eq.${p.id}&used=eq.${p.used}`, {
        method: 'PATCH', body: { used: p.used + 1 },
      });
      if (!claimed.length) return L.json(200, { ok: false, reason: 'busy' });

      const prizeKey = await L.drawPrize();
      const best = L.better(prizeKey, p.best_prize) ? prizeKey : p.best_prize;
      if (best !== p.best_prize) await L.sb(`participants?id=eq.${p.id}`, { method: 'PATCH', body: { best_prize: best } });
      await L.sb('spins', { method: 'POST', body: { ip_hash: ip, device_id: deviceId, participant_id: p.id, prize_key: prizeKey, is_free: false } });
      await L.sheet({ ...p, used: p.used + 1, best_prize: best }, { spin_key: prizeKey, spin_no: p.used + 1 });
      return L.json(200, { ok: true, prizeKey, registered: true, best, remaining: p.allowed - p.used - 1 });
    }

    // 2) Перша безкоштовна карта: одна на пристрій
    const prev = await L.sb(`spins?is_free=eq.true&device_id=eq.${encodeURIComponent(deviceId)}&select=id,prize_key,device_id,participant_id&order=created_at.asc`);
    if (prev.length) {
      const mine = prev.find((s) => s.device_id === deviceId && !s.participant_id);
      if (mine) return L.json(200, { ok: true, prizeKey: mine.prize_key, spinId: mine.id, registered: false, resumed: true });
      return L.json(200, { ok: false, reason: 'already_spun' });
    }

    const prizeKey = await L.drawPrize();
    const ref = L.cleanCode(b.ref) || null;
    const [spin] = await L.sb('spins', { method: 'POST', body: { ip_hash: ip, device_id: deviceId, prize_key: prizeKey, is_free: true, ref_code: ref } });
    return L.json(200, { ok: true, prizeKey, spinId: spin.id, registered: false });
  } catch (e) {
    console.error(e);
    return L.json(500, { ok: false, reason: 'server' });
  }
};
