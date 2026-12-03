/*
 * Аналітика сайту без cookies і без персональних даних (банер згоди не потрібен).
 *  1. Відвідування — Cloudflare Web Analytics: бікон вантажиться лише коли в config.js задано CF_ANALYTICS_TOKEN
 *     (токен публічний). Порожньо — жодних запитів до Cloudflare.
 *  2. Завантаження — лічильник у нашому воркері: клік по кнопці завантаження → POST {SANTA_API}/hit {e:'download', os}.
 *     Лише день, система й кількість; без IP і User-Agent. Працює, коли доступний SANTA_API (сайт на домені).
 * Збої мовчки ігноруються: аналітика ніколи не заважає завантаженню.
 */
(function () {
  'use strict';
  var cfg = window.SNIZHOK_CONFIG || {};

  if (cfg.CF_ANALYTICS_TOKEN && /^[A-Za-z0-9]{16,64}$/.test(cfg.CF_ANALYTICS_TOKEN)) {
    var s = document.createElement('script');
    s.defer = true;
    s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    s.setAttribute('data-cf-beacon', JSON.stringify({ token: cfg.CF_ANALYTICS_TOKEN }));
    document.head.appendChild(s);
  }

  if (cfg.SANTA_API && navigator.sendBeacon) {
    document.addEventListener('click', function (ev) {
      var a = ev.target && ev.target.closest ? ev.target.closest('[data-dl-group] a[data-os]') : null;
      if (!a) return;
      var os = a.getAttribute('data-os');
      if (os !== 'win' && os !== 'mac') return;
      try { navigator.sendBeacon(String(cfg.SANTA_API).replace(/\/+$/, '') + '/hit', new Blob([JSON.stringify({ e: 'download', os: os })], { type: 'text/plain' })); } catch (e) { /* аналітика не критична */ }
    });
  }
})();
