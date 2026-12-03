# landing/ — сайт

Статичний сайт; публікується лише з `release.sh stable` (див. `docs/RELEASE.md`). Перехід на Cloudflare —
`.claude/memory/owner-decisions.md`.
Дизайн — `design-system/snizhok/MASTER.md` + `pages/landing.md`, `pages/tools.md`.
Тести: `node landing/test/smoke.cjs` (лендинг), `node landing/test/tools.cjs` (Санта/вішліст), `node landing/test/codec.cjs` (кодек),
`node --disable-warning=ExperimentalWarning landing/test/santa-server.cjs` (Санта v2 зі справжнім кодом воркера).
Локальний перегляд: `node landing/serve.js`.

| Файл | Що це |
|---|---|
| `index.html` | лендинг: герой із демо рушія, секції, FAQ, завантаження |
| `main.js` | логіка лендингу: демо рушія, сніговик, сніг на літерах, «Щедрик» 31.12 (~35 КБ — через `docs/CODEMAP.md`) |
| `styles.css` | стилі лендингу (нічна тема, CSS-місяць) |
| `fx.js` | ефекти: іскри, ракурси білочки, поява секцій |
| `globe.js` | WebGL-куля зі снігом (L-20), без бібліотек |
| `config.js` | `SITE_URL` та інша конфігурація — звідси будуються посилання поширення |
| `santa.html`, `santa.js` | Таємний Санта: організатор (імена → жеребкування) і сторінка учасника |
| `santa-server.js` | Санта v2 через сервер (`SANTA_API` у `config.js`): створення гри, запис, керування, картка, питання, статус подарунка — `docs/SANTA-V2.md` |
| `santa.css` | стилі лише Санти v2.1: статус подарунка, «нагадати», лічильники (решта — `tools.css`) |
| `wishlist.html`, `wishlist.js` | список бажань: редактор і перегляд за посиланням |
| `wishlist.css` | стилі лише вішліста (v3): картки з фото/емодзі, кроки, перетягування, фільтр для друзів |
| `tools.js`, `tools.css` | спільне для Санти й вішліста: кодек посилань (дані у фрагменті), поширення |
| `serve.js` | локальний міні-сервер; `--api` — проксі `/api` на локальний воркер + `config.js` з `SANTA_API='/api'` |
| `_headers` | кеш і заголовки для Cloudflare Pages (шрифти immutable, html/config.js короткий, `/api` no-store) |
| `analytics.js` | Cloudflare Web Analytics (за `CF_ANALYTICS_TOKEN`) і лічильник завантажень через `/api/hit` |
| `favicon.svg`, `og.jpg`, `og.png` | значок; превʼю посилань (генерує `tools/render3d/og-image.mjs`) |
| `img/` | WebP-ілюстрації, пейзаж `land.svg|webp`, текстури кулі |
| `fonts/` | локальні шрифти (Nunito) |
| `test/smoke.cjs`, `test/tools.cjs`, `test/codec.cjs`, `test/santa-server.cjs` | тести; скриншоти в `test-output/` (у `.gitignore`) |
| `test/make-img.cjs`, `test/make-land.cjs` | генератори ілюстрацій для `img/` |
