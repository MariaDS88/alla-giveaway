# Новорічний розіграш косметолога Алли Панечко

Сайт: людина знаходить 6 прикрас (бантики і сніжинки), прикрашає ялинку, стирає скретч-карту і отримує одну з 4 знижок. Потім залишає контакти і йде в Telegram-бот по особисте посилання для подруг.

- Одна безкоштовна карта на пристрій.
- За кожну подругу, яка стерла карту і зареєструвалась за посиланням: +1 карта (максимум 10) і +1 шанс на головний подарунок.
- Знижки видаються по черзі, без ліміту. Подарунки не сумуються, лишається найкраща знижка.
- 6 грудня: зважений рандом головного подарунка (OxyGenesis «Ковток кисню»).

Стек: статичні файли (index.html, offer.html, privacy.html, шрифти в `f/`, фото в `assets/`), функції в `netlify/functions` через адаптер `worker.js`, Cloudflare Workers, Supabase, Telegram-бот, Google Таблиця.

## Запуск

1. **Supabase.** Новий проєкт. SQL Editor, New query, встав `db/schema.sql`, Run.
2. **Бот.** @BotFather, /newbot. Нік бота впиши в `index.html` у `CONFIG.BOT_USERNAME` (без @).
3. **Cloudflare.** Workers & Pages, Create, Import a repository, обери `alla-giveaway`, гілка `main`. Деплой автоматичний з кожного пушу.
4. **Змінні в Cloudflare** (Worker, Settings, Variables and Secrets):
   - Secret: `SUPABASE_SERVICE_KEY` (legacy service_role JWT, не sb_secret), `BOT_TOKEN`, `SHEETS_SECRET`
   - Variable (Text): `SUPABASE_URL`, `SITE_URL` (адреса сайту без слеша в кінці), `SHEETS_WEBHOOK_URL`
   - Необов'язково: `ENDS_AT` (кінець розіграшу, за замовчуванням `2026-12-06T23:59:59+02:00`). Ту саму дату впиши в `CONFIG.ENDS_AT` в `index.html`.
5. **Вебхук бота:** відкрий `https://АДРЕСА-САЙТУ/api/setup`, має бути `"ok": true`. Повторювати після зміни бота або домену.
6. **Google Таблиця:** Extensions, Apps Script, встав `apps-script/Code.gs`, заміни `SECRET`, Deploy, Web app (Execute as: Me, Anyone). URL в `SHEETS_WEBHOOK_URL`.

`wrangler.jsonc` має `"keep_vars": true`, тож змінні з дашборду не зникають після деплою.

## Розіграш головного подарунка 6 грудня

У Supabase, SQL Editor:

```sql
-- хто скільки має шансів
select * from draw_tickets order by tickets desc;
-- обрати переможницю (зважений рандом)
select * from pick_winner();
```

Шанси: 1 за власну реєстрацію + 1 за кожну подругу, що зареєструвалась за посиланням.

## Перед запуском

```sql
truncate spins, participants restart identity cascade;
truncate bot_users;
update prizes set given = 0;
alter sequence prize_seq restart;
```

Повний тест на телефоні: прикраси, карта, форма, бот, посилання для подруги, друга карта.

## Налаштування

- Знижки: `PRIZES` в `index.html`, `PRIZE_TITLES` і `RANK` у `netlify/functions/_lib.js`, таблиця `prizes` у Supabase.
- Ліміт карт: `MAX_SPINS` у `_lib.js` (10).
- Тексти бота: `netlify/functions/bot.js`.
