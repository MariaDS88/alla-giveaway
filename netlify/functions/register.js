const L = require('./_lib');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return L.json(405, { ok: false });
  try {
    const b = L.parse(event);
    const deviceId = L.cleanId(b.deviceId);
    const name = String(b.name || '').trim().slice(0, 40);
    const surname = String(b.surname || '').trim().slice(0, 50);
    const phone = L.normalizePhone(b.phone);
    const spinId = String(b.spinId || '');
    if (name.length < 2 || surname.length < 2 || !phone || !/^[0-9a-f-]{36}$/i.test(spinId)) {
      return L.json(400, { ok: false, reason: 'bad_request' });
    }

    const [spin] = await L.sb(`spins?id=eq.${spinId}&select=*`);
    if (!spin || spin.device_id !== deviceId || spin.participant_id) return L.json(200, { ok: false, reason: 'bad_spin' });

    const dup = await L.sb(`participants?phone=eq.${encodeURIComponent(phone)}&select=id`);
    if (dup.length) return L.json(200, { ok: false, reason: 'phone_used' });

    // реферал: реєстрація подруги за посиланням дає +1 карту (до 10) і +1 шанс на головний подарунок тому, хто запросив
    let referrer = null;
    const refCode = L.cleanCode(spin.ref_code || b.ref);
    if (refCode) {
      const [r] = await L.sb(`participants?code=eq.${refCode}&select=*`);
      if (r) referrer = r;
    }

    const code = L.newCode();
    const [p] = await L.sb('participants', {
      method: 'POST',
      body: { code, name, surname, phone, allowed: 1, used: 1, best_prize: spin.prize_key, ref_by: referrer ? referrer.code : null },
    });
    await L.sb(`spins?id=eq.${spin.id}`, { method: 'PATCH', body: { participant_id: p.id } });
    await L.sheet(p, { spin_key: spin.prize_key, spin_no: 1 });

    if (referrer && referrer.allowed >= L.MAX_SPINS && referrer.tg_id) {
      await L.tg('sendMessage', { chat_id: referrer.tg_id, text: 'Ще одна подруга приєдналась за твоїм посиланням! Карт уже максимум, але шансів на головний подарунок стало більше.' });
    }
    if (referrer && referrer.allowed < L.MAX_SPINS) {
      const upd = await L.sb(`participants?id=eq.${referrer.id}&allowed=eq.${referrer.allowed}`, {
        method: 'PATCH', body: { allowed: referrer.allowed + 1 },
      });
      if (upd.length) await L.sheet({ ...referrer, allowed: referrer.allowed + 1 });
      if (upd.length && referrer.tg_id) {
        const site = L.siteUrl();
        await L.tg('sendMessage', {
          chat_id: referrer.tg_id,
          text: `Твоя подруга щойно приєдналась до розіграшу! Тримай ще одну скретч-карту і ще один шанс на головний подарунок. Карт доступно: ${referrer.allowed + 1 - referrer.used}.`,
          reply_markup: { inline_keyboard: [[{ text: 'Стерти ще одну карту', url: `${site}/?code=${referrer.code}#play` }]] },
        });
      }
    }
    return L.json(200, { ok: true, code, best: spin.prize_key });
  } catch (e) {
    console.error(e);
    return L.json(500, { ok: false, reason: 'server' });
  }
};
