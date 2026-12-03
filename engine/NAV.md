# engine/ — спільний рушій

Один рушій для застосунку (`app/renderer/overlay.js`) і лендингу (`landing/main.js`). Контракт API й
налаштувань — `docs/ARCHITECTURE.md` (розділ «Движок»). У застосунок копіюється в `app/engine/` скриптом
`app/scripts/copy-engine.js` — правити лише тут.

| Файл / тека | Що це |
|---|---|
| `snezhok-engine.js` | увесь рушій (UMD, ~184 КБ): сніг, вітер, замети, шапки на вікнах і значках, гірлянда, персонажі (сніговик, пінгвін, білка, Санта, снігоходи), подарунки й побажання, ялинка, салют, «Щедрик», `DEFAULT_PHRASES`. **Не читати цілком** — `docs/CODEMAP.md` → діапазон |
| `assets/*.png|webp` | спрайти персонажів (сніговик по частинах, пінгвін, Санта, олень); WebP — для лендингу |
| `assets/3d/` | власні 3D-рендери (подарунки, лампочки, горіх …) з `tools/render3d/` |
| `assets/ATTRIBUTION.md` | ліцензії ассетів (Fluent Emoji 3D, MIT) — див. також `docs/ASSETS.md` |
| `test/index.html` | стенд рушія в браузері (використовують smoke і `qa/engine.cjs`) |
| `test/smoke.mjs` | смоук-тест рушія (Playwright) — **тест для будь-якої зміни тут**: `node engine/test/smoke.mjs` |
| `test/screenshots/` | вихід смоуку (у `.gitignore`) |

Ключові налаштування: `intensity`, `calm` (спокійний режим, F-23), `sounds`, `music`. `wind` з v2.4 читається, але
ігнорується — вітер обирає рушій (`currentWind`). Сцени персонажів (білка по значках, ялинка, сніжки) — `docs/ARCHITECTURE.md`, «v2.4».
