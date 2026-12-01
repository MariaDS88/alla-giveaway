/**
 * Google Таблиця для дзвінків: Extensions -> Apps Script -> вставити цей код -> Deploy -> New deployment -> Web app
 * (Execute as: Me, Who has access: Anyone). Скопіюй URL веб-застосунку у Cloudflare як SHEETS_WEBHOOK_URL.
 * SECRET має збігатися зі змінною SHEETS_SECRET у Cloudflare.
 */
const SECRET = 'ЗАМІНИ_НА_ВИПАДКОВИЙ_РЯДОК';
const SHEET_NAME = 'Розіграш';
const HEADERS = ['Код', 'Ім\'я', 'Прізвище', 'Телефон', 'Найкраща знижка', 'Карт стерто', 'Карт доступно',
                 'Запросив (код)', 'Telegram', 'Дата реєстрації', 'Подзвонили', 'Коментар', 'Знижку використано'];
const AUTO_COLS = 10; // колонки A-J заповнює система, K-M ти ведеш вручну (пиши «так» або що завгодно, без галочок)

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold').setBackground('#1F5C4A').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    sh.getRange('D:D').setNumberFormat('@');
  }
  return sh;
}

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.secret !== SECRET) return out_({ ok: false, error: 'forbidden: SHEETS_SECRET у Cloudflare не збігається з SECRET у скрипті' });
    if (d.ping) { const ss = SpreadsheetApp.getActiveSpreadsheet(); return out_({ ok: true, ping: true, spreadsheet: ss ? ss.getName() : 'НЕМАЄ: скрипт не прив\'язаний до таблиці' }); }
    const sh = getSheet_();
    const row = [d.code, d.name, d.surname, d.phone, d.prize, d.used, d.allowed, d.ref_by || '', d.telegram || '', d.created_at || ''];
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const last = lastRowA_(sh);
      let found = 0;
      if (last > 1) {
        const codes = sh.getRange(2, 1, last - 1, 1).getValues();
        for (let i = 0; i < codes.length; i++) if (codes[i][0] === d.code) { found = i + 2; break; }
      }
      if (found) {
        // оновлюємо лише непорожні значення, щоб не затерти те, що вже записано
        const cur = sh.getRange(found, 1, 1, AUTO_COLS).getValues()[0];
        const merged = row.map((v, i) => (v === '' || v === undefined || v === null) ? cur[i] : v);
        sh.getRange(found, 1, 1, AUTO_COLS).setValues([merged]);
      } else {
        const r = last + 1;
        sh.getRange(r, 4).setNumberFormat('@');
        sh.getRange(r, 1, 1, AUTO_COLS).setValues([row]);
      }
    } finally { lock.releaseLock(); }
    return out_({ ok: true });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  }
}
// останній заповнений рядок за колонкою A (Код), щоб інші колонки не збивали нумерацію
function lastRowA_(sh) {
  const n = sh.getMaxRows();
  const vals = sh.getRange(1, 1, n, 1).getValues();
  for (let i = n - 1; i >= 0; i--) if (vals[i][0] !== '' && vals[i][0] !== null) return i + 1;
  return 1;
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
