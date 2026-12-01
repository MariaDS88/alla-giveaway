// Webhook Telegram-бота. Налаштування: див. README.
const L = require('./_lib');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return L.json(200, { ok: true });
  if (event.headers['x-telegram-bot-api-secret-token'] !== L.botSecret()) {
    return L.json(401, { ok: false });
  }
  try {
    const upd = L.parse(event);
    const msg = upd.message;
    if (!msg || !msg.text || !msg.from) return L.json(200, { ok: true });

    const site = L.siteUrl();
    const chatId = msg.chat.id;
    const m = msg.text.match(/^\/start(?:\s+(\S+))?/);
    if (!m) return L.json(200, { ok: true });
    const code = L.cleanCode(m[1]);

    // кожен, хто зайшов у бота, потрапляє в базу для розсилок
    await L.sb('bot_users?on_conflict=tg_id', {
      method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal',
      body: { tg_id: chatId, username: msg.from.username || null, first_name: msg.from.first_name || null, code: code || null },
    });

    let p = null;
    if (code) {
      [p] = await L.sb(`participants?code=eq.${code}&select=*`);
      if (p) {
        await L.sb(`participants?id=eq.${p.id}`, { method: 'PATCH', body: { tg_id: chatId } });
        await L.sheet({ ...p, tg_id: chatId, tg_username: msg.from.username || null });
      }
    }

    if (!p) {
      await L.tg('sendMessage', {
        chat_id: chatId,
        text: 'Привіт! Це бот новорічного розіграшу косметолога Алли Панечко.\n\nТут ти отримаєш особисте посилання для подруг. За кожну подругу, яка прикрасить ялинку, зітре карту і зареєструється, тобі додається ще одна скретч-карта (до 10) і ще один шанс виграти головний подарунок: догляд «Ковток кисню» OxyGenesis.\n\nПосилання з\'явиться, щойно ти зітреш карту на сайті й залишиш контакти. Після цього натисни там кнопку «Отримати посилання в Telegram».',
        reply_markup: { inline_keyboard: [[{ text: 'Прикрасити ялинку', url: site }]] },
      });
      return L.json(200, { ok: true });
    }

    const refLink = `${site}/?ref=${p.code}`;
    const left = Math.max(0, p.allowed - p.used);
    await L.tg('sendMessage', {
      chat_id: chatId,
      text: `Привіт, ${p.name}! Ти в розіграші. Твій код: ${p.code}\n\nПокажи його або назви прізвище й телефон, коли записуватимешся до Алли.`,
    });
    const shareText = 'Прикрась ялинку на сайті косметолога Алли Панечко і зітри скретч-карту: під нею знижка на догляд. А 6 грудня одна учасниця отримає догляд «Ковток кисню» у подарунок.';
    await L.tg('sendMessage', {
      chat_id: chatId,
      text: `Хочеш ще шанс? Надішли це посилання подругам:\n${refLink}\n\nЗа кожну подругу, яка зітре карту й зареєструється, ти отримаєш:\n• ще одну скретч-карту (усього до ${L.MAX_SPINS});\n• ще один шанс виграти головний подарунок 6 грудня.\n\nЧим більше подруг приєднається за твоїм посиланням, тим більше в тебе шансів на головний подарунок. Тож ділись!\n\nПодарунки не сумуються: з тобою лишається найкраща знижка.\n\nЗараз доступно карт: ${left}.`,
      reply_markup: { inline_keyboard: [
        [{ text: 'Поділитися з подругою', url: `https://t.me/share/url?url=${encodeURIComponent(refLink)}&text=${encodeURIComponent(shareText)}` }],
        ...(left > 0 ? [[{ text: 'Стерти ще одну карту', url: `${site}/?code=${p.code}#play` }]] : []),
      ] },
    });
    return L.json(200, { ok: true });
  } catch (e) {
    console.error(e);
    return L.json(200, { ok: true });
  }
};
