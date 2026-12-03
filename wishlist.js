/*
 * Список бажань. Два режими однієї сторінки:
 *   wishlist.html           — редактор (чернетка в localStorage, посилання оновлюється на льоту);
 *   wishlist.html#z=<дані>  — перегляд чужого списку (лише текст і http(s)-посилання).
 * Дані в посиланні (#z=, див. T.pack): плоский список полів [ім'я, заголовок, потім по 5 на бажання:
 * назва, посилання, ціна, коментар, додатки]. Додатки — «S|Q|E|IMG»: S «1» = дуже хочу, Q — кількість (2–10),
 * E — емодзі з палітри. IMG (фото з чужого сайту) більше не пишеться й не показується: чужий хост бачив би, хто відкрив
 * список. Старі посилання з IMG і старе «1» або порожньо читаються як раніше.
 * Старі посилання #w=<JSON {v:1, n, h, i:[…]}> відкриваються як раніше.
 * Посилання стиснене, але не зашифроване: хто його має, той бачить увесь список.
 * «Я подарую» — лише в браузері гостя: спільний резерв потребує сервера (D1, як у Санти v2).
 * wishlist.html?back=santa&slot=N — редактор із кнопкою «додати до Санти»: посилання потрапляє в поле учасника N.
 */
(function () {
  'use strict';
  var T = window.SnizhokTools, $ = T.$, el = T.el;
  var LS = 'snizhok.wishlist', MAX_ITEMS = 40, LONG_LINK = 3500, MAX_Q = 10;
  var DEFAULT_HEAD = 'Мої бажання на Новий рік';
  var EMOJI = ['🎁', '📚', '🧦', '🎲', '🎧', '📱', '⌚', '👕', '🧣', '☕', '🌸', '💄', '🧸', '🎫', '🪴', '🕯️',
    '💻', '📷', '🎸', '⚽', '🍫', '💍', '🎒', '🧶', '🎮', '✈️'];
  /* Емодзі-заглушка за назвою, якщо автор не обрав сам. */
  var GUESS = [
    [/книж|книг|роман|комікс/i, '📚'], [/шкарпет/i, '🧦'], [/настільн|гра\b|пазл/i, '🎲'], [/навушн|колонк/i, '🎧'],
    [/телефон|смартфон|айфон|iphone/i, '📱'], [/годинник/i, '⌚'], [/светр|худі|футболк|сукн|піжам|одяг/i, '👕'],
    [/шарф|шапк|рукавиц/i, '🧣'], [/кав|чашк|горн/i, '☕'], [/парфум|духи|аромат/i, '🌸'], [/косметик|помад|крем/i, '💄'],
    [/іграшк|ведмед|плюш|лего|конструктор/i, '🧸'], [/квит|концерт|кіно|театр|сертифікат/i, '🎫'], [/рослин|квіт|вазон/i, '🪴'],
    [/свічк/i, '🕯️'], [/ноутбук|комп|планшет|клавіатур|мишк/i, '💻'], [/камер|фотоапарат/i, '📷'], [/гітар|музик|вініл|укулеле/i, '🎸'],
    [/спорт|м'яч|м’яч|гантел|йог|велосипед/i, '⚽'], [/шоколад|солодо|цукерк/i, '🍫'], [/прикрас|сережк|кулон|каблучк|браслет/i, '💍'],
    [/сумк|рюкзак|гаманець/i, '🎒'], [/плед|ковдр|в'язан|в’язан|пряж/i, '🧶'], [/ігр|консол|джойстик|playstation|xbox|switch/i, '🎮'],
    [/подорож|поїздк|валіз/i, '✈️'], [/чай/i, '☕'],
  ];
  var IDEAS = ['Книжка, яку давно хочу', 'Теплі шкарпетки з оленями', 'Настільна гра для компанії', 'Квитки на концерт', 'Великий м’який плед', 'Сертифікат у кав’ярню'];

  function holidayYear() {
    var d = new Date();
    return d.getMonth() === 0 && d.getDate() <= 14 ? d.getFullYear() : d.getFullYear() + 1;
  }
  var plural = T.plural;
  function emojiOf(it) {
    if (it.e) return it.e;
    for (var k = 0; k < GUESS.length; k++) if (GUESS[k][0].test(it.t)) return GUESS[k][1];
    return '🎁';
  }
  function clampQ(v) { var n = parseInt(v, 10); return n >= 1 ? Math.min(n, MAX_Q) : 1; }

  /* Емодзі бажання (обране або вгадане за назвою). */
  function thumb(it, cls) {
    var box = el('span', { class: 'wl-thumb' + (cls ? ' ' + cls : ''), 'aria-hidden': 'true' });
    box.appendChild(el('span', { class: 'wl-thumb__e', text: emojiOf(it) }));
    return box;
  }

  /* Ціна одного бажання в гривнях або NaN, якщо прочитати однозначно не можна. */
  function priceOf(p) {
    p = (p || '').trim();
    var m = /^(?:≈|~|до|від)?\s*(\d{1,3}(?:[\s  ]\d{3})+|\d+)(?:[.,]\d{1,2})?\s*(?:грн\.?|гривень|гривні|₴|uah)?$/i.exec(p);
    return m ? +m[1].replace(/\D/g, '') : NaN;
  }
  /* Сума з урахуванням кількості, якщо цін щонайменше дві й кожну можна прочитати однозначно («≈ 1 200 грн», «400₴», «300»).
     Діапазони, інші валюти чи текст без числа → 0 (суму не показуємо, щоб не вводити в оману). */
  function priceSum(items) {
    var total = 0, n = 0, ok = true;
    items.forEach(function (it) {
      if (!it.p.trim() || !ok) return;
      var v = priceOf(it.p);
      if (isNaN(v)) { ok = false; return; }
      total += v * clampQ(it.q); n++;
    });
    return ok && n >= 2 && total > 0 ? total : 0;
  }
  function money(n) { return n.toLocaleString('uk-UA') + ' грн'; }

  /* ---------- Лист (спільний для попереднього перегляду й перегляду друзями) ---------- */
  function renderPaper(box, data, opts) {
    opts = opts || {};
    box.textContent = '';
    box.appendChild(el('div', { class: 'paper__stamp', 'aria-hidden': 'true' }, [T.icon('i-snow'), el('span', { text: String(holidayYear()) })]));
    box.appendChild(el('p', { class: 'paper__kicker', text: data.name ? 'Список бажань · ' + data.name : 'Список бажань' }));
    box.appendChild(el('h2', { class: 'paper__name', text: data.head || DEFAULT_HEAD }));

    var items = data.items.map(function (it, i) { return { it: it, i: i }; }).filter(function (r) { return r.it.t.trim(); });
    if (!items.length) {
      box.appendChild(el('div', { class: 'paper__empty wl-pempty' }, [
        el('span', { class: 'wl-pempty__e', 'aria-hidden': 'true', text: '🎁' }),
        el('span', { text: 'Тут з’явиться твій список — так його побачать друзі.' })]));
      return;
    }
    if (opts.tools && items.length >= 3) box.appendChild(viewTools(opts.tools));
    var list = el('ol', { class: 'paper__list wl-cards' });
    var shown = items;
    if (opts.tools) shown = opts.tools.apply(items);
    shown.forEach(function (r) { list.appendChild(card(r.it, r.i, opts)); });
    box.appendChild(list);
    if (!shown.length) box.appendChild(el('p', { class: 'paper__empty', text: 'Нічого не підходить під фільтр. Обери «Усі».' }));
    var sum = priceSum(items.map(function (r) { return r.it; }));
    box.appendChild(el('p', { class: 'paper__foot', text: items.length + ' ' + plural(items.length, 'бажання', 'бажання', 'бажань') +
      (sum ? ' · разом ≈ ' + money(sum) : '') + ' · складено у Сніжку' }));
  }

  function card(it, i, opts) {
    var body = el('div', { class: 'wl-card__body' });
    var title = el('p', { class: 'paper__t' }, [it.t.trim()]);
    if (it.s) title.appendChild(el('span', { class: 'paper__badge', text: 'дуже хочу' }));
    body.appendChild(title);

    var meta = [];
    if (it.p.trim()) meta.push(el('b', { text: it.p.trim() }));
    if (clampQ(it.q) > 1) meta.push(el('span', { class: 'wl-q', text: (meta.length ? ' · ' : '') + clampQ(it.q) + ' шт.' }));
    if (meta.length) body.appendChild(el('p', { class: 'paper__meta' }, meta));
    if (it.c.trim()) body.appendChild(el('p', { class: 'paper__meta wl-note', text: it.c.trim() }));

    var url = T.safeUrl(it.u);
    if (url) {
      body.appendChild(el('p', null, [el('a', { href: url, target: '_blank', rel: 'noopener noreferrer nofollow' },
        ['Глянути на ' + T.host(url), T.icon('i-ext')])]));
    }
    var li = el('li', { class: 'wl-card' + (it.s ? ' is-star' : '') }, [thumb(it), body]);
    if (opts.takeKey) {
      var taken = !!opts.taken[i];
      var btn = el('button', { type: 'button', class: 'paper__take', 'aria-pressed': String(taken) });
      var paint = function () {
        btn.textContent = '';
        if (taken) btn.appendChild(T.icon('i-check'));
        btn.appendChild(document.createTextNode(taken ? 'Я подарую це' : 'Я подарую'));
        btn.setAttribute('aria-pressed', String(taken));
        li.classList.toggle('is-taken', taken);
      };
      btn.addEventListener('click', function () {
        taken = !taken; opts.taken[i] = taken ? 1 : 0;
        T.lsSet(opts.takeKey, opts.taken); paint();
        if (taken) T.toast('Позначено для тебе. Автор списку цього не побачить.');
      });
      paint();
      body.appendChild(btn);
    }
    return li;
  }

  /* Фільтр і сортування в перегляді друзями. */
  function viewTools(tools) {
    var wrap = el('div', { class: 'wl-tools', role: 'group', 'aria-label': 'Показати' });
    [['all', 'Усі'], ['star', 'Дуже хочу'], ['free', 'Ще не обрані мною']].forEach(function (f) {
      var b = el('button', { type: 'button', class: 'wl-chip', 'aria-pressed': String(tools.filter === f[0]), text: f[1] });
      b.addEventListener('click', function () { tools.filter = f[0]; tools.redraw(); });
      wrap.appendChild(b);
    });
    var sel = el('select', { class: 'wl-sort', 'aria-label': 'Порядок' });
    [['', 'Як склав автор'], ['cheap', 'Спершу дешевші'], ['dear', 'Спершу дорожчі']].forEach(function (o) {
      sel.appendChild(el('option', { value: o[0], text: o[1], selected: tools.sort === o[0] }));
    });
    sel.addEventListener('change', function () { tools.sort = sel.value; tools.redraw(); });
    wrap.appendChild(sel);
    return wrap;
  }

  /* ---------- Розбір посилання ---------- */
  function hash32(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }

  function item(t, u, p, c, extra) {
    var x = T.str(typeof extra === 'number' ? String(extra) : extra, 700).split('|');
    return {
      t: T.str(t, 80), u: T.str(u, 500), p: T.str(p, 30), c: T.str(c, 120),
      s: x[0] === '1' ? 1 : 0, q: clampQ(x[1]), e: EMOJI.indexOf(x[2]) >= 0 ? x[2] : '',
    };
  }
  function extraOf(it) {
    var x = [it.s ? '1' : '', clampQ(it.q) > 1 ? String(clampQ(it.q)) : '', it.e || ''];
    while (x.length && !x[x.length - 1]) x.pop();
    return x.join('|');
  }

  function parsePayload(o) {
    if (o.v !== 1 || !Array.isArray(o.i)) throw new Error('bad wishlist');
    return {
      name: T.str(o.n, 40), head: T.str(o.h, 60),
      items: o.i.slice(0, MAX_ITEMS).map(function (r) {
        r = Array.isArray(r) ? r : [];
        return item(r[0], r[1], r[2], r[3], r[4] ? String(r[4]) : '');
      }).filter(function (it) { return it.t.trim(); }),
    };
  }
  function parseFlat(f) {
    var items = [];
    for (var k = 2; k < f.length && items.length < MAX_ITEMS; k += 5) items.push(item(f[k], f[k + 1], f[k + 2], f[k + 3], f[k + 4]));
    return { name: T.str(f[0], 40), head: T.str(f[1], 60), items: items.filter(function (it) { return it.t.trim(); }) };
  }
  function readLink(kind) {
    if (!kind.value) return Promise.reject(new Error('empty'));
    if (kind.key === 'z') return T.unpack(kind.value).then(parseFlat);
    if (kind.key === 'w') return T.decode(kind.value).then(parsePayload);
    return Promise.reject(new Error('unknown'));
  }

  /* ---------- Перегляд ---------- */
  function showView(kind) {
    var raw = kind.value;
    readLink(kind).then(function (data) {
      if (!data.items.length) throw new Error('empty');
      var key = 'snizhok.wl.take.' + hash32(raw);
      var opts = { takeKey: key, taken: T.lsGet(key, []) || [] };
      opts.tools = {
        filter: 'all', sort: '',
        apply: function (rows) {
          var t = this;
          var out = rows.filter(function (r) {
            return t.filter === 'star' ? r.it.s : t.filter === 'free' ? !opts.taken[r.i] : true;
          });
          if (t.sort) {
            var dir = t.sort === 'cheap' ? 1 : -1;
            out = out.slice().sort(function (a, b) {
              var x = priceOf(a.it.p), y = priceOf(b.it.p);
              if (isNaN(x) !== isNaN(y)) return isNaN(x) ? 1 : -1;
              return isNaN(x) ? a.i - b.i : (x - y) * dir || a.i - b.i;
            });
          }
          return out;
        },
        redraw: function () {
          var focusSel = document.activeElement && document.activeElement.closest('.wl-tools') ? (document.activeElement.tagName === 'SELECT' ? '.wl-sort' : '.wl-chip[aria-pressed="true"]') : '';
          renderPaper($('#wl-view-paper'), data, opts);
          if (focusSel) { var f = $('#wl-view-paper ' + focusSel); if (f) f.focus(); }
        },
      };
      opts.tools.redraw();
      var who = data.name || 'Друг';
      $('#wl-view-title').textContent = who + ' ділиться бажаннями';
      $('#wl-view-lead').textContent = 'Обери, що подаруєш, і натисни «Я подарую» — щоб не забути. ' + who + ' про позначку не дізнається.';
      document.title = 'Список бажань' + (data.name ? ' · ' + data.name : '') + ' — Сніжок';
      var ny = T.daysUntil(T.newYearIso()), when = $('#wl-when');
      if (ny > 0) {
        when.appendChild(document.createTextNode('До Нового року '));
        when.appendChild(el('b', { text: ny + ' ' + plural(ny, 'день', 'дні', 'днів') }));
        when.appendChild(document.createTextNode(' 🎁'));
        when.hidden = false;
      }
      $('#wl-view').hidden = false;
    }).catch(function () { $('#wl-bad').hidden = false; });
  }

  /* ---------- Редактор ---------- */
  var state, linkTimer, currentLink = '', sentOnce = false;

  function blank() { return { t: '', u: '', p: '', c: '', s: 0, q: 1, e: '', i: '', _o: true }; }
  function load() {
    var s = T.lsGet(LS, null);
    if (!s || !Array.isArray(s.items)) return { name: '', head: '', items: [] };
    return {
      name: T.str(s.name, 40), head: T.str(s.head, 60),
      items: s.items.slice(0, MAX_ITEMS).map(function (it) {
        it = it || {};
        return { t: T.str(it.t, 80), u: T.str(it.u, 500), p: T.str(it.p, 30), c: T.str(it.c, 120), s: it.s ? 1 : 0,
          q: clampQ(it.q), e: EMOJI.indexOf(it.e) >= 0 ? it.e : '' };
      }),
    };
  }
  function filled() { return state.items.filter(function (it) { return it.t.trim(); }); }

  function changed() {
    T.lsSet(LS, state);
    renderPaper($('#wl-preview'), state);
    var f = filled(), n = f.length, sum = priceSum(f);
    $('#wl-count').textContent = state.items.length >= MAX_ITEMS ? 'У списку максимум ' + MAX_ITEMS + ' бажань.'
      : n ? n + ' ' + plural(n, 'бажання', 'бажання', 'бажань') + (sum ? ' · разом ≈ ' + money(sum) : '') : '';
    $('#wl-add').disabled = state.items.length >= MAX_ITEMS;
    $('#wl-empty').hidden = state.items.length > 0;
    $('#wl-ideas').hidden = n > 0;
    steps();
    clearTimeout(linkTimer);
    linkTimer = setTimeout(buildLink, 200);
    if (!n) setShare('');
  }

  /* Онбординг: три кроки підсвічуються самі, без окремого майстра. */
  function steps() {
    var f = filled();
    var done = [f.length > 0, f.some(function (it) { return it.p.trim() || it.u.trim() || it.c.trim(); }), sentOnce];
    var cur = done.indexOf(false);
    Array.prototype.forEach.call(document.querySelectorAll('#wl-steps li'), function (li, k) {
      li.classList.toggle('is-done', done[k]);
      if (k === cur) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
  }
  function markSent() { sentOnce = true; steps(); }

  function buildLink() {
    var items = filled();
    if (!items.length) return setShare('');
    var fields = [state.name.trim(), state.head.trim()];
    items.forEach(function (it) { fields.push(it.t.trim(), T.safeUrl(it.u), it.p.trim(), it.c.trim(), extraOf(it)); });
    T.pack(fields).then(function (code) { setShare(T.pageUrl('wishlist.html') + '#z=' + code); });
  }

  function setShare(link) {
    currentLink = link;
    var on = !!link;
    $('#wl-link').value = link;
    $('#wl-copy').setAttribute('aria-disabled', String(!on));
    $('#wl-qr').setAttribute('aria-disabled', String(!on));
    var tg = $('#wl-tg');
    tg.setAttribute('aria-disabled', String(!on));
    tg.href = on ? T.tgUrl(link, shareText()) : '#';
    var vb = $('#wl-viber');
    vb.setAttribute('aria-disabled', String(!on));
    vb.href = on ? T.viberUrl(link, shareText()) : '#';
    $('#wl-back').setAttribute('aria-disabled', String(!on));
    var hint = $('#wl-share-hint');
    if (!on) hint.textContent = 'Додай хоча б одне бажання — і з’явиться посилання.';
    else if (link.length > LONG_LINK) hint.textContent = 'Посилання вийшло довгим (' + link.length + ' із ' + LONG_LINK + ' символів) — деякі месенджери можуть його обрізати. Скороти примітки або кількість бажань.';
    else hint.textContent = 'Одне посилання для всіх: хто відкриє — побачить твій лист. Довжина: ' + link.length + ' із ' + LONG_LINK + ' символів.';
    document.body.setAttribute('data-wl-link', on ? 'ready' : 'none'); // для автотесту
  }
  function shareText() { return (state.name.trim() ? state.name.trim() + ': мій' : 'Мій') + ' список бажань на Новий рік 🎁'; }

  function field(labelText, input, cls) {
    var id = 'wl-f' + (field.n = (field.n || 0) + 1);
    input.id = id;
    return el('div', { class: 't-field' + (cls ? ' ' + cls : '') }, [el('label', { class: 't-mini', for: id, text: labelText }), input]);
  }

  function renderItems(focusIndex, focusWhat) {
    var list = $('#wl-items');
    list.textContent = '';
    state.items.forEach(function (it, i) {
      var num = i + 1;
      var bind = function (key, input) {
        input.value = it[key];
        input.addEventListener('input', function () { it[key] = input.value; changed(); });
        return input;
      };
      var title = bind('t', el('input', { class: 'input wl-title', maxlength: 80, 'aria-label': 'Бажання ' + num, placeholder: 'Наприклад: теплі шкарпетки з оленями', 'data-title': '' }));
      title.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); if (i === state.items.length - 1) add(); else focusTitle(i + 1); }
      });

      var grip = el('button', { type: 'button', class: 'wl-grip', 'aria-label': 'Перетягнути бажання ' + num + ' (або стрілки вгору/вниз)', title: 'Перетягни, щоб змінити порядок' },
        [el('span', { 'aria-hidden': 'true', text: '⋮⋮' })]);
      grip.addEventListener('pointerdown', function (e) { startDrag(e, grip, i); });
      grip.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); move(i, e.key === 'ArrowUp' ? -1 : 1, '.wl-grip'); }
      });

      var tile = thumb(it, 'wl-thumb--btn');
      var emo = el('button', { type: 'button', class: 'wl-emo', 'aria-label': 'Значок бажання ' + num + ': обрати емодзі', 'aria-expanded': 'false', title: 'Обрати значок' }, [tile]);
      var picker = el('div', { class: 'wl-picker', role: 'group', 'aria-label': 'Значок для бажання ' + num, hidden: true });
      EMOJI.forEach(function (e) {
        var b = el('button', { type: 'button', class: 'wl-picker__b', 'aria-pressed': String(it.e === e), 'aria-label': 'Значок ' + e, text: e });
        b.addEventListener('click', function () { it.e = it.e === e ? '' : e; renderItems(i, '.wl-emo'); changed(); });
        picker.appendChild(b);
      });
      emo.addEventListener('click', function () {
        picker.hidden = !picker.hidden; emo.setAttribute('aria-expanded', String(!picker.hidden));
      });
      title.addEventListener('input', function () {
        if (!it.e) tile.querySelector('.wl-thumb__e').textContent = emojiOf(it);
      });

      var star = el('button', { type: 'button', class: 'wl-star', 'aria-pressed': String(!!it.s), 'aria-label': 'Дуже хочу: бажання ' + num, title: 'Позначити як найважливіше' },
        [T.icon('i-star'), el('span', { class: 'wl-star__t', text: 'Дуже хочу' })]);
      star.addEventListener('click', function () { it.s = it.s ? 0 : 1; star.setAttribute('aria-pressed', String(!!it.s)); changed(); });

      var link = bind('u', el('input', { class: 'input', maxlength: 500, inputmode: 'url', placeholder: 'https://… де купити' }));
      var linkErr = el('p', { class: 't-err', hidden: true, text: 'Схоже, це не посилання. Перевір адресу.' });
      link.addEventListener('blur', function () {
        var bad = !!link.value.trim() && !T.safeUrl(link.value);
        link.setAttribute('aria-invalid', String(bad)); linkErr.hidden = !bad;
      });
      var linkField = field('Посилання на товар', link, 'wl-f--wide'); linkField.appendChild(linkErr);
      var price = bind('p', el('input', { class: 'input', maxlength: 30, placeholder: '≈ 400 грн' }));
      var qty = el('input', { class: 'input', type: 'number', min: 1, max: MAX_Q, step: 1, inputmode: 'numeric', value: String(clampQ(it.q)) });
      qty.addEventListener('input', function () { if (qty.value) { it.q = clampQ(qty.value); changed(); } });
      qty.addEventListener('blur', function () { it.q = clampQ(qty.value); qty.value = String(it.q); changed(); });
      var note = bind('c', el('input', { class: 'input', maxlength: 120, placeholder: 'Розмір, колір, модель' }));


      var up = el('button', { type: 'button', class: 't-iconbtn', 'aria-label': 'Підняти вище: бажання ' + num, title: 'Вище', disabled: i === 0 }, [T.icon('i-up')]);
      up.addEventListener('click', function () { move(i, -1); });
      var down = el('button', { type: 'button', class: 't-iconbtn', 'aria-label': 'Опустити нижче: бажання ' + num, title: 'Нижче', disabled: i === state.items.length - 1 }, [T.icon('i-down')]);
      down.addEventListener('click', function () { move(i, 1); });
      var del = el('button', { type: 'button', class: 't-iconbtn t-iconbtn--danger', 'aria-label': 'Видалити бажання ' + num, title: 'Видалити' }, [T.icon('i-trash')]);
      del.addEventListener('click', function () { remove(i); });

      var more = el('details', { class: 'wl-more' }, [
        el('summary', { class: 'wl-more__sum' }, [el('span', { text: 'Ціна, посилання, примітка' }), el('span', { class: 'wl-more__got', text: detailsLine(it) })]),
        el('div', { class: 't-item__more' }, [linkField, field('Ціна', price), field('Скільки штук', qty), field('Примітка', note, 'wl-f--wide')]),
      ]);
      more.open = it._o != null ? it._o : !!(it.u || it.p || it.c || clampQ(it.q) > 1 || !it.t.trim());
      more.addEventListener('toggle', function () { it._o = more.open; });

      list.appendChild(el('li', { class: 't-item wl-ed' + (it.s ? ' is-star' : '') }, [
        el('div', { class: 't-item__top' }, [grip, emo, title, star]),
        picker,
        more,
        el('div', { class: 't-item__acts' }, [up, down, del]),
      ]));
    });
    if (focusIndex != null) {
      var row = list.children[Math.max(0, Math.min(focusIndex, list.children.length - 1))];
      var target = row && (focusWhat ? row.querySelector(focusWhat) : row.querySelector('[data-title]'));
      if (target && !target.disabled) target.focus(); else if (row) row.querySelector('[data-title]').focus(); else $('#wl-add').focus();
    }
  }
  function detailsLine(it) {
    var bits = [];
    if (it.p.trim()) bits.push(it.p.trim());
    if (clampQ(it.q) > 1) bits.push(clampQ(it.q) + ' шт.');
    if (T.safeUrl(it.u)) bits.push(T.host(T.safeUrl(it.u)));
    return bits.join(' · ');
  }
  function focusTitle(i) { var row = $('#wl-items').children[i]; if (row) row.querySelector('[data-title]').focus(); }

  /* Перетягування за ручку: мишею, пальцем чи пером (pointer events). Клавіатура — стрілки на ручці або кнопки «вище/нижче». */
  function startDrag(e, grip, from) {
    if (e.button !== 0 || state.items.length < 2) return;
    e.preventDefault();
    var list = $('#wl-items'), li = grip.closest('li'), startY = e.clientY, lastY = e.clientY, moved = false;
    try { grip.setPointerCapture(e.pointerId); } catch (err) { /* старі браузери */ }
    li.classList.add('is-drag');
    function shift() { li.style.transform = 'translateY(' + (lastY - startY) + 'px)'; }
    function onMove(ev) {
      if (ev.pointerId !== e.pointerId) return;
      lastY = ev.clientY; moved = true; shift();
      var swapped = false;
      // Порівнюємо з курсором, а не з центром картки: висока картка (з деталями) над низькою інакше не переставляється.
      // Пробігаємо всі сусідні картки, щоб різкий ривок через кілька місць не зупинявся на першій.
      for (var guard = 0; guard < list.children.length; guard++) {
        var prev = li.previousElementSibling, next = li.nextElementSibling, before = li.offsetTop;
        if (next && lastY > next.getBoundingClientRect().top + next.offsetHeight / 2) list.insertBefore(next, li);
        else if (prev && lastY < prev.getBoundingClientRect().top + prev.offsetHeight / 2) list.insertBefore(li, prev);
        else break;
        startY += li.offsetTop - before; shift(); swapped = true;
      }
      if (!swapped) {
        if (ev.clientY < 70) scrollBy(0, -14); else if (ev.clientY > innerHeight - 70) scrollBy(0, 14);
      }
    }
    function onUp(ev) {
      if (ev.pointerId !== e.pointerId) return;
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      li.classList.remove('is-drag'); li.style.transform = '';
      var to = Array.prototype.indexOf.call(list.children, li);
      if (!moved || to === from) return;
      state.items.splice(to, 0, state.items.splice(from, 1)[0]);
      renderItems(to, '.wl-grip'); changed();
    }
    // слухачі на document: переставлення картки в DOM знімає pointer capture з ручки, і її власні події припинилися б
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
  }

  function add(title) {
    if (state.items.length >= MAX_ITEMS) return;
    var it = blank();
    if (typeof title === 'string') it.t = title;
    state.items.push(it);
    renderItems(state.items.length - 1); changed();
  }
  function move(i, dir, focusWhat) {
    var j = i + dir;
    if (j < 0 || j >= state.items.length) return;
    var tmp = state.items[i]; state.items[i] = state.items[j]; state.items[j] = tmp;
    renderItems(j, focusWhat || (dir < 0 ? '[aria-label^="Підняти"]' : '[aria-label^="Опустити"]')); changed();
  }
  function remove(i) {
    var gone = state.items.splice(i, 1)[0];
    renderItems(state.items.length ? Math.min(i, state.items.length - 1) : null); changed();
    if (!state.items.length) $('#wl-add').focus();
    if (gone.t.trim()) {
      T.toast('Видалено: ' + gone.t.trim(), 'Повернути', function () {
        state.items.splice(Math.min(i, state.items.length), 0, gone);
        renderItems(Math.min(i, state.items.length - 1)); changed();
      });
    }
  }

  /* Ідеї для порожнього списку: одним натиском заповнюють перший порожній рядок. */
  function initIdeas() {
    var box = $('#wl-ideas-list');
    IDEAS.forEach(function (idea) {
      var b = el('button', { type: 'button', class: 'wl-chip' }, [emojiOf({ t: idea, e: '' }) + ' ' + idea]);
      b.addEventListener('click', function () {
        var k = -1;
        state.items.forEach(function (it, n) { if (k < 0 && !it.t.trim()) k = n; });
        if (k < 0) return add(idea);
        state.items[k].t = idea;
        renderItems(k); changed();
      });
      box.appendChild(b);
    });
  }

  function initEditor() {
    state = load();
    var first = !T.lsGet(LS, null);
    if (first) {
      try { state.name = (localStorage.getItem('snizhok.userName') || '').slice(0, 40); } catch (e) { /* приватний режим */ }
    }
    var name = $('#wl-name'), head = $('#wl-head');
    name.value = state.name; head.value = state.head;
    name.addEventListener('input', function () { state.name = name.value; changed(); });
    head.addEventListener('input', function () { state.head = head.value; changed(); });
    $('#wl-form').addEventListener('submit', function (e) { e.preventDefault(); });
    $('#wl-add').addEventListener('click', function () { add(); });
    initIdeas();

    $('#wl-copy').addEventListener('click', function () {
      if (!currentLink) return;
      T.copyWith(this, currentLink, 'Посилання скопійовано — встав його в чат друзям.',
        'Не вдалося скопіювати автоматично. Посилання виділено — скопіюй його вручну.', $('#wl-link'));
      markSent();
    });
    $('#wl-tg').addEventListener('click', function (e) { if (!currentLink) e.preventDefault(); else markSent(); });
    $('#wl-viber').addEventListener('click', function (e) { if (!currentLink) e.preventDefault(); else markSent(); });
    initBack();
    $('#wl-link').addEventListener('focus', function () { this.select(); });
    $('#wl-qr').addEventListener('click', function () {
      if (!currentLink) return;
      T.showQr(currentLink, 'QR-код списку бажань', 'Наведи камеру телефона на код — відкриється твій список бажань.');
      markSent();
    });
    if (T.canShare()) {
      var nat = $('#wl-native'); nat.hidden = false;
      nat.addEventListener('click', function () { if (currentLink) { T.share('Список бажань', shareText(), currentLink); markSent(); } });
    }

    if (!state.items.length) state.items.push(blank());
    renderItems(); changed();
    $('#wl-editor').hidden = false;
  }

  /* Повернення до Таємного Санти: лише номер учасника з адреси, посилання пишемо в його поле. */
  function initBack() {
    var m = /^\?(?:.*&)?back=santa(?:&.*)?$/.test(location.search) && /[?&]slot=(\d{1,2})(?:&|$)/.exec(location.search);
    var slot = m ? +m[1] : -1;
    if (slot < 0 || slot > 39) return;
    var btn = $('#wl-back');
    btn.hidden = false;
    btn.addEventListener('click', function () {
      if (!currentLink) return;
      var santa = T.lsGet('snizhok.santa', null);
      if (santa && Array.isArray(santa.people) && santa.people[slot]) {
        santa.people[slot].w = currentLink;
        T.lsSet('snizhok.santa', santa);
      }
      location.href = 'santa.html';
    });
  }

  function route() {
    var kind = T.hashParamAny();
    ['#wl-editor', '#wl-view', '#wl-bad'].forEach(function (s) { $(s).hidden = true; });
    if (kind) showView(kind); else initEditor();
  }
  document.addEventListener('DOMContentLoaded', route);
  addEventListener('hashchange', function () { location.reload(); });
})();
