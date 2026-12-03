/* Сніжок — інтерактивні ефекти лендингу (L-12, L-13, L-15, L-17 з docs/LANDING_PLAN.md).
   Без бібліотек і мережі. prefers-reduced-motion → нічого не рухається. */
(function () {
  'use strict';
  var reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var finePointer = !!(window.matchMedia && matchMedia('(pointer: fine)').matches);
  if (reduce) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- Зорі, що мерехтять (L-15) ---------- */
  var hero = $('.hero');
  if (hero) {
    var sky = document.createElement('div');
    sky.className = 'stars'; sky.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 22; i++) {
      var s = document.createElement('i');
      s.style.left = (Math.random() * 100).toFixed(2) + '%';
      s.style.top = (Math.random() * 62).toFixed(2) + '%';
      s.style.setProperty('--z', (0.4 + Math.random() * 0.6).toFixed(2));
      s.style.setProperty('--d', (2.8 + Math.random() * 3.4).toFixed(2) + 's');
      s.style.setProperty('--dl', (-Math.random() * 6).toFixed(2) + 's');
      sky.appendChild(s);
    }
    hero.insertBefore(sky, hero.firstChild);
  }

  /* ---------- Паралакс першого екрана й 3D-місяць за курсором (L-15, L-17) ---------- */
  if (hero && finePointer) {
    var tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
    var tick = function () {
      cx += (tx - cx) * 0.08; cy += (ty - cy) * 0.08;
      hero.style.setProperty('--px', cx.toFixed(3));
      hero.style.setProperty('--py', cy.toFixed(3));
      raf = (Math.abs(tx - cx) > 0.001 || Math.abs(ty - cy) > 0.001) ? requestAnimationFrame(tick) : 0;
    };
    window.addEventListener('pointermove', function (e) {
      if (window.scrollY > hero.offsetHeight) return;
      tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1;
      if (!raf) raf = requestAnimationFrame(tick);
    }, { passive: true });
  }

  /* ---------- Мешканці: 3D-нахил за курсором і стрибок (L-16, тимчасово CSS 3D) ---------- */
  if (finePointer) {
    $$('.who__art').forEach(function (art) {
      art.addEventListener('pointermove', function (e) {
        var r = art.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        if (!art.classList.contains('has-yaw')) art.style.setProperty('--ry', (x * 22).toFixed(1) + 'deg');
        art.style.setProperty('--rx', (-y * 14).toFixed(1) + 'deg');
      });
      art.addEventListener('pointerenter', function () { art.classList.add('is-hover'); });
      art.addEventListener('pointerleave', function () {
        art.classList.remove('is-hover'); art.style.setProperty('--ry', '0deg'); art.style.setProperty('--rx', '0deg');
      });
    });
  }

  /* ---------- Білочка: справжні 3D-ракурси за курсором (L-16) ---------- */
  var resSec = $('#residents');
  var sqArt = resSec && $('img[src="img/squirrel.webp"]', resSec);
  sqArt = sqArt && sqArt.parentNode;
  if (finePointer && sqArt && 'IntersectionObserver' in window) {
    var FRAMES = 7, YAW_STRIP = 'img/squirrel-yaw.webp';
    var yawEl = null, yawIdx = -1, yawRaf = 0, yawX = 0, yawListen = false;
    var yawFrame = function () {
      yawRaf = 0;
      var s = resSec.getBoundingClientRect(), a = sqArt.getBoundingClientRect();
      var cx = a.left + a.width / 2;
      var span = yawX < cx ? cx - s.left : s.right - cx;
      var k = span > 1 ? Math.max(-1, Math.min(1, (yawX - cx) / span)) : 0;
      // кадри 6…2 (+45°…−15°): білочка завжди лишається мордочкою до глядача, не відвертається
      var idx = Math.round(4 - k * 2);
      if (idx === yawIdx) return;
      yawIdx = idx;
      yawEl.style.backgroundPosition = (idx * 100 / (FRAMES - 1)).toFixed(3) + '% 0';
      yawEl.dataset.frame = String(idx);
    };
    var yawMove = function (e) {
      yawX = e.clientX;
      if (!yawRaf) yawRaf = requestAnimationFrame(yawFrame);
    };
    var yawSet = function (on) {
      if (on === yawListen) return;
      yawListen = on;
      if (on) document.addEventListener('pointermove', yawMove, { passive: true });
      else { document.removeEventListener('pointermove', yawMove); if (yawRaf) { cancelAnimationFrame(yawRaf); yawRaf = 0; } }
    };
    var yawStart = function () {
      var strip = new Image();
      strip.onload = function () {
        yawEl = document.createElement('div');
        yawEl.className = 'who__yaw';
        yawEl.setAttribute('aria-hidden', 'true');
        yawEl.style.backgroundImage = 'url(' + YAW_STRIP + ')';
        yawEl.style.setProperty('--s', '.8');
        yawEl.dataset.frame = '3';
        yawEl.style.backgroundPosition = '50% 0';
        sqArt.appendChild(yawEl);
        sqArt.classList.add('has-yaw');
        sqArt.style.setProperty('--ry', '0deg');
        new IntersectionObserver(function (en) { yawSet(en[0].isIntersecting); }).observe(resSec);
      };
      strip.src = YAW_STRIP;
    };
    var yawLoader = new IntersectionObserver(function (en) {
      if (!en[0].isIntersecting) return;
      yawLoader.disconnect();
      yawStart();
    }, { rootMargin: '300px 0px' });
    yawLoader.observe(resSec);
  }

  /* ---------- Іскри при привітанні: зірочки біля сніговика (подію шле main.js після прокрутки до сцени) ---------- */
  if (Element.prototype.animate) {
    document.addEventListener('snizhok:spark', function (ev) {
      var ox = ev.detail.x, oy = ev.detail.y;
      var colors = ['#FFF8E1', '#F2811D', '#A9C8FF', '#8FE3C0', '#FFFFFF'];
      for (var k = 0; k < 24; k++) {
        var p = document.createElement('span'), sz = 10 + Math.round(Math.random() * 2);
        p.className = 'spark spark--star'; p.setAttribute('aria-hidden', 'true');
        p.style.left = ox + 'px'; p.style.top = oy + 'px'; p.style.width = p.style.height = sz + 'px'; p.style.background = colors[k % colors.length];
        document.body.appendChild(p);
        var a = Math.PI * 2 * k / 24 + Math.random() * 0.3, d = 50 + Math.random() * 70;
        var anim = p.animate([
          { transform: 'translate(-50%,-50%) scale(1) rotate(0deg)', opacity: 1 },
          { offset: 0.6, opacity: 1 },
          { transform: 'translate(calc(-50% + ' + (Math.cos(a) * d).toFixed(0) + 'px), calc(-50% + ' + (Math.sin(a) * d * 0.8 - 20).toFixed(0) + 'px)) scale(.25) rotate(140deg)', opacity: 0 },
        ], { duration: 1100 + Math.random() * 500, easing: 'cubic-bezier(.25,.6,.4,1)', fill: 'forwards' });
        anim.onfinish = (function (el) { return function () { el.remove(); }; })(p);
      }
    });
  }

  /* ---------- Прокрутка: заголовок першого екрана відпливає вгору й тихо гасне ----------
     Лише transform/opacity через CSS-змінні; один rAF на кадр прокрутки; поза першим екраном обробник нічого не робить.
     Сцена (превʼю екрана) навмисно нерухома — власник попросив прибрати її нахил. */
  var heroHead = $('.hero__center .snowy');
  if (hero && heroHead && 'IntersectionObserver' in window) {
    var heroOn = true, sRaf = 0, lastHead = '';
    var scrollFx = function () {
      sRaf = 0;
      if (!heroOn) return;
      var vh = innerHeight, y = Math.max(0, window.scrollY), k = Math.min(1, y / (vh * 0.9));
      var head = (-y * 0.18).toFixed(1) + '|' + (1 - k * 0.55).toFixed(3);
      if (head !== lastHead) {
        lastHead = head;
        heroHead.style.setProperty('--hs', (-y * 0.18).toFixed(1) + 'px');
        heroHead.style.setProperty('--ho', (1 - k * 0.55).toFixed(3));
      }
    };
    var queue = function () { if (!sRaf) sRaf = requestAnimationFrame(scrollFx); };
    new IntersectionObserver(function (es) { heroOn = es[0].isIntersecting; if (heroOn) queue(); }).observe(hero);
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue, { passive: true });
    scrollFx();
    document.documentElement.classList.add('fx-depth');
  }

  /* ---------- Телефон: легкий паралакс місяця й заголовка від нахилу (Android; iOS просить дозвіл — там лише прокрутка) ---------- */
  if (hero && !finePointer && window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission !== 'function' && 'IntersectionObserver' in window) {
    var oRaf = 0, ox = 0, oy = 0, base = null, oOn = false;
    var oApply = function () {
      oRaf = 0;
      hero.style.setProperty('--px', ox.toFixed(3));
      hero.style.setProperty('--py', oy.toFixed(3));
    };
    var onTilt = function (e) {
      if (e.beta == null || e.gamma == null) return;
      if (!base) base = { b: e.beta, g: e.gamma };
      // базу повільно підтягуємо до поточного положення телефона — паралакс реагує на рух, а не на те, як його тримають
      base.b += (e.beta - base.b) * 0.02; base.g += (e.gamma - base.g) * 0.02;
      ox = Math.max(-1, Math.min(1, (e.gamma - base.g) / 18));
      oy = Math.max(-1, Math.min(1, (e.beta - base.b) / 18));
      if (!oRaf) oRaf = requestAnimationFrame(oApply);
    };
    new IntersectionObserver(function (es) {
      var on = es[0].isIntersecting;
      if (on === oOn) return;
      oOn = on;
      if (on) window.addEventListener('deviceorientation', onTilt, { passive: true });
      else { window.removeEventListener('deviceorientation', onTilt); base = null; }
    }).observe(hero);
  }

  /* ---------- Картки: 3D-нахил за курсором з відблиском (лише точний вказівник) ---------- */
  if (finePointer) {
    $$('.tcard, .scard, .privacy').forEach(function (card) {
      var cr = null, cRaf = 0, mx = 0, my = 0;
      var paint = function () {
        cRaf = 0;
        if (!cr) return;
        var x = (mx - cr.left) / cr.width - 0.5, y = (my - cr.top) / cr.height - 0.5;
        card.style.setProperty('--cry', (x * 9).toFixed(2) + 'deg');
        card.style.setProperty('--crx', (-y * 7).toFixed(2) + 'deg');
        card.style.setProperty('--gx', ((x + 0.5) * 100).toFixed(1) + '%');
        card.style.setProperty('--gy', ((y + 0.5) * 100).toFixed(1) + '%');
        card.style.setProperty('--ix', (x * 12).toFixed(1) + 'px');
        card.style.setProperty('--iy', (y * 10).toFixed(1) + 'px');
      };
      card.addEventListener('pointerenter', function () { cr = card.getBoundingClientRect(); card.classList.add('is-tilt'); });
      card.addEventListener('pointermove', function (e) { mx = e.clientX; my = e.clientY; if (!cRaf) cRaf = requestAnimationFrame(paint); });
      card.addEventListener('pointerleave', function () {
        cr = null; card.classList.remove('is-tilt');
        card.style.setProperty('--cry', '0deg'); card.style.setProperty('--crx', '0deg');
      });
    });
  }

  /* ---------- Мʼяка поява секцій під час прокрутки (L-13) ---------- */
  if ('IntersectionObserver' in window) {
    var blocks = $$('main > section:not(.hero) > .wrap');
    var cards = [];
    // картки всередині блоків зʼявляються в 3D по черзі (стилі — styles.css, v5.0)
    $$('.steps > .step, .cast > .who, .together__cards > .tcard, .support__cards > .scard').forEach(function (el) {
      var i = Array.prototype.indexOf.call(el.parentNode.children, el);
      el.classList.add('fx3d');
      if (i % 2 === 0) el.classList.add('fx3d--l');
      el.style.setProperty('--d', Math.min(i, 5) * 90 + 'ms');
      cards.push(el);
    });
    document.documentElement.classList.add('fx-reveal');
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    blocks.concat(cards).forEach(function (b) {
      // те, що вже на екрані під час завантаження, показуємо одразу
      if (b.getBoundingClientRect().top < innerHeight) b.classList.add('is-in'); else io.observe(b);
    });
  }
})();
