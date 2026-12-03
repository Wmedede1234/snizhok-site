/*
 * Конфігурація лендингу «Сніжок».
 *
 * GITHUB_REPO — ЗАМІНІТЬ на справжній репозиторій у форматі 'власник/репозиторій'
 *   (наприклад 'ivanenko/snizhok'). З нього будуються посилання на останні збірки:
 *   https://github.com/<GITHUB_REPO>/releases/latest/download/Snizhok.dmg
 *   https://github.com/<GITHUB_REPO>/releases/latest/download/Snizhok-Setup.exe
 *   На GitHub Pages workflow .github/workflows/pages.yml підставляє поточний
 *   репозиторій автоматично, якщо тут лишився плейсхолдер.
 *
 * ENGINE_BASE — де лежить рушій відносно сторінки.
 *   Локально (сайт відкрито з репозиторію: /landing/index.html) — './engine/'.
 *   На GitHub Pages рушій копіюється в _site/engine/, а workflow переписує
 *   значення на './engine/'. Вручну міняти не потрібно.
 */
window.SNIZHOK_CONFIG = {
  GITHUB_REPO: 'Wmedede1234/snizhok-site', // публічний репозиторій із сайтом і збірками
  ENGINE_BASE: './engine/',
  // Публічна адреса сайту: з неї будуються посилання «Поділитися» (список бажань, Таємний Санта),
  // навіть коли сторінку відкрито локально — інакше друзі отримають нерабочий localhost.
  // Поки сайт відкривають ще й з github.io (до переїзду на домен), там лишається стара адреса — див. код нижче.
  SITE_URL: 'https://snizhok.ai/',
  // «Підтримати Сніжок» — посилання на банку monobank (https://send.monobank.ua/jar/...).
  // Порожньо — кнопку в блоці підтримки й посилання «Підтримати» у футері сховано (жодних мертвих посилань).
  SUPPORT_URL: '',
  // «Сніжок у подарунок» — куди писати із замовленням (напр. https://t.me/<нік>).
  // Порожньо — кнопку замовлення сховано. Якщо порожні обидва — блок не показується взагалі.
  GIFT_ORDER_URL: '',
  // Таємний Санта v2 через сервер (backend/, docs/SANTA-V2.md): адреса API на ТОМУ САМОМУ домені, що й сайт,
  // напр. '/api' (CSP сторінки дозволяє запити лише до 'self'). Порожньо — як раніше: жеребкування в браузері,
  // особисті посилання #z=; старі посилання #z=/#s= відкриваються в будь-якому режимі.
  // Тут порожньо навмисно: '/api' ставиться кодом нижче лише на snizhok.ai; локально з бекендом
  // його підставляє `node landing/serve.js --api` (docs/SANTA-V2.md, «Локально з листами»).
  SANTA_API: '',
  // Cloudflare Web Analytics (відвідування, без cookies): токен із дашборда Cloudflare → Web Analytics → сайт snizhok.ai.
  // Токен публічний (не секрет). Порожньо — бікон не вантажиться, жодних запитів до Cloudflare.
  CF_ANALYTICS_TOKEN: '',
};

(function (c) {
  var base = 'https://github.com/' + c.GITHUB_REPO + '/releases/latest/download/';
  c.DOWNLOAD_MAC = base + 'Snizhok.dmg';
  c.DOWNLOAD_WIN = base + 'Snizhok-Setup.exe';
  c.RELEASES_PAGE = 'https://github.com/' + c.GITHUB_REPO + '/releases';

  // Режим за адресою сторінки: на домені — Санта через сервер (воркер на /api того ж домену);
  // на github.io (поки сайт не переїхав) — старий режим із посиланнями й стара адреса поширення.
  var host = (window.location && window.location.hostname) || '';
  if (host === 'snizhok.ai' || host === 'www.snizhok.ai') c.SANTA_API = '/api';
  else if (/\.github\.io$/.test(host)) c.SITE_URL = 'https://wmedede1234.github.io/snizhok-site/';
})(window.SNIZHOK_CONFIG);
