/*
 * Таємний Санта v2 — серверний режим (вмикається SANTA_API у config.js; контракт — docs/SANTA-V2.md).
 *   santa.html            — організатор створює гру (ім'я + пошта), отримує посилання керування;
 *   santa.html#a=<токен>  — керування: хто приєднався, винятки, жеребкування (пар не видно);
 *   santa.html#j=<подія>  — учасник записується сам: ім'я, пошта, побажання;
 *   santa.html#p=<токен>  — картка учасника: до жеребкування — хто в грі; після — подарунок, вішліст, анонімні питання,
 *                           позначки «подарунок готовий» / «подарунок отримано».
 * Токени лише у фрагменті (#…): браузер не передає їх ні серверу сайту, ні в Referer. До API — заголовком Authorization.
 * Після входу за посиланням сервер ставить HttpOnly-cookie (скрипт її не бачить): повернувся на santa.html без посилання —
 * картка учасника відкривається сама; до гри організатора веде «Повернутися» (токен у localStorage або cookie).
 */
(function () {
  'use strict';
  var T = window.SnizhokTools, $ = T.$, el = T.el;
  var API = '', LS_ADMIN = 'snizhok.santa.admin', LS_PART = 'snizhok.santa.part';

  var ERR = {
    rate_limited: 'Забагато спроб. Спробуй трохи пізніше.',
    name_taken: 'Таке ім’я вже є в грі. Додай прізвище чи першу літеру.',
    bad_email: 'Перевір адресу пошти.',
    bad_url: 'Посилання на список бажань не відкриється. Перевір його.',
    bad_date: 'Перевір дату обміну.',
    required: 'Заповни обов’язкові поля.',
    too_long: 'Задовгий текст — скороти трохи.',
    mail_failed: 'Не вдалося надіслати лист. Спробуй ще раз за хвилину.',
    too_few: 'Потрібно щонайменше троє учасників, які підтвердили пошту.',
    impossible: 'З такими винятками жеребкування неможливе. Прибери одну пару.',
    too_few_choices: 'Так у когось лишиться замало варіантів. Прибери одну пару.',
    too_many_for_person: 'Не більше двох пар-винятків на одну людину.',
    bad_pair: 'Обери двох різних учасників.',
    locked: 'Жеребкування вже пройшло — склад зафіксовано.',
    not_drawn: 'Жеребкування ще не було.',
    no_resets_left: 'Скасовувати більше не можна.',
    full: 'У грі вже максимум учасників.',
    bad_token: 'Посилання застаріло або пошкоджене. Свіже — в останньому листі від Сніжка.',
    not_found: 'Такої гри немає. Можливо, посилання обрізалося або гру вже видалено.',
    origin: 'Відкрий сторінку з адреси сайту Сніжка.',
    network: 'Немає зв’язку із сервером. Перевір інтернет і спробуй ще раз.',
    not_in_draw: 'Тебе немає в цьому жеребкуванні.',
    bad_type: 'Щось пішло не так. Онови сторінку й спробуй ще раз.',
  };
  var errText = function (e) { return ERR[e && e.code] || 'Щось пішло не так. Спробуй ще раз.'; };

  function call(method, path, body, token) {
    var headers = {};
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (token) headers.authorization = 'Bearer ' + token;
    return fetch(API + path, { method: method, headers: headers, body: body === undefined ? undefined : JSON.stringify(body), credentials: 'same-origin', referrerPolicy: 'no-referrer', cache: 'no-store' })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) { var e = new Error(data.error || 'http'); e.code = data.error || 'http'; e.status = res.status; throw e; }
          return data;
        });
      }, function () { var e = new Error('network'); e.code = 'network'; throw e; });
  }

  /* ---------- Спільне ---------- */
  function show(ids) {
    ['sv-loading', 'sv-new', 'sv-admin', 'sv-join', 'sv-sent', 'sv-back', 'sv-wait', 'sv-mywish', 'sv-gift', 'sv-chat'].forEach(function (id) {
      $('#' + id).hidden = ids.indexOf(id) < 0;
    });
  }
  function fail(e) {
    $('#sv-error-text').textContent = typeof e === 'string' ? e : errText(e);
    $('#sv-error').hidden = false;
    $('#sv-error').focus();
  }
  function clearFail() {
    $('#sv-error').hidden = true;
    Array.prototype.forEach.call(document.querySelectorAll('#sv [aria-invalid]'), function (i) {
      i.removeAttribute('aria-invalid');
      var m = i.parentNode.querySelector('.t-err');
      if (m) m.hidden = true;
    });
  }
  function failField(sel, text) {
    var input = $(sel), m = input.parentNode.querySelector('.t-err');
    if (!m) { m = document.createElement('p'); m.className = 't-err'; m.id = input.id + '-err'; input.parentNode.appendChild(m); }
    m.textContent = text; m.hidden = false;
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', m.id);
    input.focus();
  }
  function hero(kicker, title, lead) {
    $('#sv-kicker').textContent = kicker;
    $('#sv-title').textContent = title;
    $('#sv-lead').textContent = lead;
  }
  function busy(btn, on) { btn.disabled = on; btn.setAttribute('aria-busy', on ? 'true' : 'false'); }
  function val(id) { return $('#' + id).value.trim(); }
  function fact(box, label, value) { if (value) box.appendChild(el('div', null, [el('dt', { text: label }), el('dd', { text: value })])); }
  function fmtDate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return '';
    var d = new Date(iso + 'T12:00:00');
    return isNaN(d) ? '' : d.toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', weekday: 'long' });
  }
  /* Прозорість для всіх: номер жеребкування й скільки разів його скасовували. */
  function drawMeta(ev) {
    if (!ev.resets) return ev.status === 'drawn' ? 'Без скасувань.' : '';
    return 'Організатор скасовував жеребкування: ' + ev.resets + ' ' + T.plural(ev.resets, 'раз', 'рази', 'разів') + '. Кожне скасування бачать усі.';
  }
  function shareButtons(box, link, text, label) {
    box.textContent = '';
    var copy = el('button', { type: 'button', class: 'btn btn--ghost' }, [T.icon('i-copy'), 'Скопіювати']);
    copy.addEventListener('click', function () {
      T.copy(link).then(function (ok) {
        if (ok) { T.flash(copy, 'Скопійовано'); T.toast('Посилання скопійовано. Встав його в чат.'); }
        else { var f = $('#sv-a-link'); f.focus(); f.select(); T.toast('Скопіюй посилання вручну — воно виділене.'); }
      });
    });
    var btns = [copy];
    if (T.canShare()) {
      var nat = el('button', { type: 'button', class: 'btn btn--ghost' }, [T.icon('i-share'), 'Поділитися']);
      nat.addEventListener('click', function () { T.share(label, text, link); });
      btns.unshift(nat);
    }
    btns.push(
      el('a', { class: 'btn btn--ghost', href: T.tgUrl(link, text), target: '_blank', rel: 'noopener' }, [T.icon('i-send'), 'Telegram']),
      el('a', { class: 'btn btn--ghost', href: T.viberUrl(link, text), rel: 'noopener' }, [T.icon('i-send'), 'Viber']));
    var qr = el('button', { type: 'button', class: 'btn btn--ghost' }, [T.icon('i-qr'), 'QR']);
    qr.addEventListener('click', function () { T.showQr(link, label + ': QR-код', 'Наведи камеру телефона — відкриється сторінка запису в гру.'); });
    btns.push(qr);
    btns.forEach(function (b) { box.appendChild(b); });
  }

  /* ---------- Організатор: нова гра ---------- */
  function viewNew() {
    hero('Для свята разом', 'Таємний Санта', 'Кожен записується сам, а пару дізнається з листа. Хто кому дарує, не бачить ніхто — навіть організатор.');
    var saved = T.lsGet(LS_ADMIN, null);
    if (saved && typeof saved.t === 'string' && /^[A-Za-z0-9_-]{43}$/.test(saved.t)) {
      var a = $('#sv-resume-link');
      a.href = '#a=' + saved.t;
      a.textContent = 'Повернутися до гри «' + T.str(saved.n, 60) + '»';
      $('#sv-resume').hidden = false;
    } else {
      call('GET', '/admin').then(function (d) {
        var b = $('#sv-resume-link');
        b.href = '#';
        b.textContent = 'Повернутися до гри «' + T.str(d.event.title || 'Таємний Санта', 60) + '»';
        b.addEventListener('click', function (e) { e.preventDefault(); clearFail(); viewAdmin(); });
        $('#sv-resume').hidden = false;
      }, function () {});
    }
    var d = new Date();
    $('#sv-n-date').min = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    show(['sv-new']);
    $('#sv-new').addEventListener('submit', function (e) {
      e.preventDefault(); clearFail();
      var btn = $('#sv-n-go');
      var bad = [];
      if (!val('sv-n-name')) bad.push(['#sv-n-name', 'Впиши своє ім’я.']);
      if (!val('sv-n-email')) bad.push(['#sv-n-email', 'Впиши пошту — на неї прийде посилання керування.']);
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val('sv-n-email'))) bad.push(['#sv-n-email', ERR.bad_email]);
      if (bad.length) { bad.slice().reverse().forEach(function (b) { failField(b[0], b[1]); }); return; }
      busy(btn, true);
      call('POST', '/events', { title: val('sv-n-title'), budget: val('sv-n-budget'), date: val('sv-n-date'), note: val('sv-n-note'), orgName: val('sv-n-name'), orgEmail: val('sv-n-email') })
        .then(function (r) {
          T.lsSet(LS_ADMIN, { t: r.adminToken, n: val('sv-n-title') || 'Таємний Санта' });
          location.hash = 'a=' + r.adminToken;
        }, function (err) { busy(btn, false); fail(err); });
    });
  }

  /* ---------- Організатор: керування ---------- */
  function viewAdmin(token) {
    var data;
    var load = function () {
      return call('GET', '/admin', undefined, token).then(function (d) { data = d; render(); }, function (err) { show([]); fail(err); });
    };
    var act = function (btn, method, path, body, okMsg) {
      clearFail(); if (btn) busy(btn, true);
      return call(method, path, body, token).then(function (r) { if (okMsg) T.toast(typeof okMsg === 'function' ? okMsg(r) : okMsg); return load(); }, function (err) { fail(err); })
        .then(function () { if (btn) busy(btn, false); });
    };
    function render() {
      var ev = data.event, open = ev.status === 'open';
      var verified = data.participants.filter(function (p) { return p.verified; });
      var nameOf = {};
      data.participants.forEach(function (p) { nameOf[p.id] = p.name; });
      hero('Керування грою', ev.title || 'Таємний Санта', 'Ти бачиш, хто приєднався. Хто кому дарує — не бачить ніхто, навіть ти.');
      T.lsSet(LS_ADMIN, { t: token, n: ev.title || 'Таємний Санта' });

      var link = T.pageUrl('santa.html') + '#j=' + data.eventId;
      $('#sv-a-link').value = link;
      shareButtons($('#sv-a-share'), link, 'Граємо в Таємного Санту «' + (ev.title || 'Таємний Санта') + '»! Запишись за посиланням 🎅', 'Таємний Санта');

      $('#sv-a-count').textContent = 'підтвердили ' + verified.length + ' з ' + data.participants.length;
      $('#sv-a-nudgebox').hidden = !open || verified.length === data.participants.length;
      var g = data.gifts, gl = $('#sv-a-gifts');
      gl.hidden = !g || !g.total;
      if (g && g.total) gl.textContent = 'Подарунки готові: ' + g.ready + ' з ' + g.total + ' · отримали: ' + g.got + ' з ' + g.total + '. Хто саме — не видно нікому.';
      var ul = $('#sv-a-people');
      ul.textContent = '';
      if (!data.participants.length) ul.appendChild(el('li', { class: 't-roster__empty', text: 'Поки нікого. Надішли посилання — і чекай перших.' }));
      data.participants.forEach(function (p) {
        var row = [el('span', { class: 't-roster__name', text: p.name }),
          el('span', { class: 't-roster__state' + (p.verified ? ' is-ok' : ''), text: p.verified ? 'пошту підтверджено ✓' : 'чекаємо підтвердження' }),
          el('span', { class: 't-roster__mail', text: p.email })];
        if (open) {
          var del = el('button', { type: 'button', class: 't-iconbtn t-iconbtn--danger', 'aria-label': 'Прибрати: ' + p.name, title: 'Прибрати' }, [T.icon('i-trash')]);
          del.addEventListener('click', function () {
            if (confirm('Прибрати «' + p.name + '» з гри?')) act(null, 'DELETE', '/admin/participants/' + p.id, undefined, p.name + ': прибрано');
          });
          row.push(del);
        }
        ul.appendChild(el('li', { class: 't-roster__row' }, row));
      });

      var xl = $('#sv-a-excl');
      xl.textContent = '';
      data.exclusions.forEach(function (x) {
        var kids = [el('span', { class: 't-excl__pair', text: (nameOf[x.a] || '?') + ' ⇄ ' + (nameOf[x.b] || '?') })];
        if (open) {
          var del = el('button', { type: 'button', class: 't-iconbtn t-iconbtn--danger', 'aria-label': 'Прибрати пару', title: 'Прибрати' }, [T.icon('i-trash')]);
          del.addEventListener('click', function () { act(null, 'DELETE', '/admin/exclusions/' + x.id); });
          kids.push(del);
        }
        xl.appendChild(el('li', { class: 't-excl__row' }, kids));
      });
      ['sv-a-xa', 'sv-a-xb'].forEach(function (id) {
        var s = $('#' + id);
        s.textContent = '';
        s.appendChild(el('option', { value: '', text: 'Хто…' }));
        verified.forEach(function (p) { s.appendChild(el('option', { value: p.id, text: p.name })); });
      });
      $('#sv-a-excl-new').hidden = !open || verified.length < 4;
      $('#sv-a-exclbox').hidden = !open && !data.exclusions.length;

      var drawBtn = $('#sv-a-draw');
      drawBtn.hidden = !open;
      drawBtn.disabled = verified.length < 3;
      $('#sv-a-reset').hidden = !data.canReset;
      $('#sv-a-status').textContent = open
        ? (verified.length < 3 ? 'Для жеребкування потрібно щонайменше троє з підтвердженою поштою. Хочеш грати й сам — запишись за посиланням вище, як усі.'
          : 'Можна тягнути! Непідтверджені в жеребкування не потраплять.') + (ev.resets ? ' ' + drawMeta(ev) : '')
        : 'Жеребкування №' + ev.drawNo + ' проведено. Кожен отримав лист зі своєю парою. ' + drawMeta(ev);
      show(['sv-admin']);
    }
    $('#sv-a-xadd').addEventListener('click', function () {
      var a = $('#sv-a-xa').value, b = $('#sv-a-xb').value;
      if (!a || !b || a === b) return fail(ERR.bad_pair);
      act($('#sv-a-xadd'), 'POST', '/admin/exclusions', { a: a, b: b }, 'Пару додано');
    });
    $('#sv-a-draw').addEventListener('click', function () {
      var n = data.participants.filter(function (p) { return p.verified; }).length;
      if (!confirm('Провести жеребкування для ' + n + ' учасників?\n\nСклад зафіксується, кожен отримає лист зі своєю парою. Пар не побачиш навіть ти.')) return;
      act($('#sv-a-draw'), 'POST', '/admin/draw', undefined, function (r) {
        return r.mailed === r.players ? 'Готово! Листи надіслано всім ' + r.players + '.' : 'Готово! Листи надіслано ' + r.mailed + ' з ' + r.players + '. Хто не отримав — може запросити посилання ще раз на сторінці запису.';
      });
    });
    $('#sv-a-nudge').addEventListener('click', function () {
      act($('#sv-a-nudge'), 'POST', '/admin/nudge', undefined, function (r) {
        if (!r.waiting) return 'Усі вже підтвердили пошту 🎉';
        return r.mailed ? 'Нагадування надіслано: ' + r.mailed + ' з ' + r.waiting + '.' : 'Сьогодні цим людям уже надсилали листи. Спробуй завтра.';
      });
    });
    $('#sv-a-reset').addEventListener('click', function () {
      if (!confirm('Скасувати жеребкування?\n\nУсі учасники отримають лист, що пари більше не діють, а на їхніх картках буде видно лічильник скасувань. Більше двох разів скасувати не можна.')) return;
      act($('#sv-a-reset'), 'POST', '/admin/reset', undefined, 'Жеребкування скасовано. Учасникам надіслано листи.');
    });
    return load();
  }

  /* ---------- Учасник: запис ---------- */
  function viewJoin(eventId) {
    var closed = false;
    call('GET', '/events/' + eventId).then(function (ev) {
      closed = ev.status !== 'open';
      hero('Тебе кличуть у гру', ev.title || 'Таємний Санта', closed ? 'Набір уже закрито.' : 'Запишись — у день жеребкування прийде лист, кому ти даруєш.');
      var f = $('#sv-j-facts');
      fact(f, 'Організатор', ev.orgName);
      fact(f, 'Бюджет', ev.budget);
      fact(f, 'Обмін', fmtDate(ev.date));
      fact(f, 'Слово', ev.note);
      fact(f, 'Вже в грі', String(ev.count));
      $('#sv-j-open').hidden = closed;
      $('#sv-j-closed').hidden = !closed;
      if (closed) $('#sv-j-go').lastChild.textContent = 'Надіслати посилання';
      show(['sv-join']);
    }, function (err) { show([]); hero('Таємний Санта', 'Гру не знайдено', ''); fail(err); });

    $('#sv-join').addEventListener('submit', function (e) {
      e.preventDefault(); clearFail();
      var btn = $('#sv-j-go'), body;
      if (closed) body = { email: val('sv-j-email2') };
      else {
        if (!val('sv-j-name')) return failField('#sv-j-name', 'Впиши своє ім’я.');
        body = { name: val('sv-j-name'), email: val('sv-j-email'), wish: val('sv-j-wish'), wishUrl: val('sv-j-url') };
        if (body.wishUrl && !T.safeUrl(body.wishUrl)) return failField('#sv-j-url', ERR.bad_url);
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) return failField(closed ? '#sv-j-email2' : '#sv-j-email', ERR.bad_email);
      busy(btn, true);
      call('POST', '/events/' + eventId + '/join', body).then(function () {
        show(['sv-sent']);
        $('#sv-sent-head').focus();
      }, function (err) { busy(btn, false); fail(err); });
    });
  }

  /* ---------- Учасник повернувся зі старим посиланням ---------- */
  function viewBack(part) {
    call('GET', '/events/' + part.e).then(function (ev) {
      hero(ev.title || 'Таємний Санта', 'З поверненням!', '');
      var drawn = ev.status === 'drawn';
      $('#sv-back-head').textContent = drawn ? 'Жеребкування вже відбулось' : 'Твоє посилання змінилося';
      $('#sv-back-sub').textContent = (drawn ? 'Твоє нове посилання — в останньому листі від Сніжка. ' : 'Свіже посилання — в останньому листі від Сніжка. ')
        + 'Не знаходиш його? Впиши пошту — надішлемо ще раз.';
      show(['sv-back']);
      $('#sv-b-email').focus();
    }, function () { try { localStorage.removeItem(LS_PART); } catch (e) {} viewNew(); });
    $('#sv-back').addEventListener('submit', function (e) {
      e.preventDefault(); clearFail();
      var btn = $('#sv-b-go'), mail = val('sv-b-email');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return failField('#sv-b-email', ERR.bad_email);
      busy(btn, true);
      call('POST', '/events/' + part.e + '/join', { email: mail }).then(function () {
        busy(btn, false);
        show(['sv-sent']);
        $('#sv-sent-head').focus();
      }, function (err) { busy(btn, false); fail(err); });
    });
    $('#sv-b-new').addEventListener('click', function () { clearFail(); viewNew(); });
  }
  function savedPart() {
    var p = T.lsGet(LS_PART, null);
    return p && typeof p.e === 'string' && /^[A-Za-z0-9_-]{22}$/.test(p.e) ? p : null;
  }

  /* ---------- Учасник: картка ---------- */
  function viewMe(token) {
    var data;
    var load = function () { return call('GET', '/me', undefined, token).then(function (d) { data = d; }); };
    load().then(function () {
      var ev = data.event, me = data.me;
      if (ev.id) T.lsSet(LS_PART, { e: ev.id });
      $('#sv-m-wish').value = me.wish;
      $('#sv-m-url').value = me.wishUrl;
      if (ev.status === 'drawn' && data.recipient) {
        $('#sv').querySelector('.t-hero').hidden = true;
        window.SnizhokSanta.renderMe({ e: ev.title, g: me.name, r: data.recipient.name, b: ev.budget, d: ev.date, m: ev.note, w: data.recipient.wishUrl, t: data.recipient.wish });
        $('#ss-me').after($('#sv'));
        var next = document.querySelector('#ss-me .reveal__next'); // підказка «надішли список організатору» — для режиму без сервера
        if (next) next.hidden = true;
        renderChat();
        renderGift();
        show(['sv-mywish', 'sv-gift', 'sv-chat']);
        return;
      }
      hero(ev.title || 'Таємний Санта', me.name + ', привіт!', '');
      var head = $('#sv-w-head'), sub = $('#sv-w-sub');
      if (ev.status === 'drawn') {
        head.textContent = 'Жеребкування пройшло без тебе';
        sub.textContent = 'Пошту не підтвердили до жеребкування. Напиши організаторові — він може скасувати жеребкування й провести нове.';
        $('#sv-w-leave').hidden = true;
      } else head.textContent = 'Ти в грі! 🎉';
      var meta = [ev.date ? 'Обмін: ' + fmtDate(ev.date) : '', ev.budget ? 'Бюджет: ' + ev.budget : '', drawMeta(ev),
        data.myExclusions ? 'Тебе стосується пар-винятків: ' + data.myExclusions + '.' : ''].filter(Boolean).join(' · ');
      $('#sv-w-meta').textContent = meta;
      $('#sv-w-meta').hidden = !meta;
      var ul = $('#sv-w-members');
      ul.textContent = '';
      data.members.forEach(function (n) { ul.appendChild(el('li', { text: n })); });
      show(ev.status === 'drawn' ? ['sv-wait'] : ['sv-wait', 'sv-mywish']);
    }, function (err) {
      var part = token && err.status === 401 && savedPart();
      if (part) return viewBack(part);
      show([]); hero('Таємний Санта', 'Посилання не відкривається', ''); fail(err);
    });

    $('#sv-mywish').addEventListener('submit', function (e) {
      e.preventDefault(); clearFail();
      var btn = $('#sv-m-save'), u = val('sv-m-url');
      if (u && !T.safeUrl(u)) { $('#sv-m-url').focus(); return fail(ERR.bad_url); }
      busy(btn, true);
      call('PATCH', '/me', { wish: val('sv-m-wish'), wishUrl: u }, token).then(function () { T.flash(btn, 'Збережено'); T.toast('Список бажань збережено. Твій Санта побачить його.'); }, fail)
        .then(function () { busy(btn, false); });
    });
    $('#sv-w-leave').addEventListener('click', function () {
      if (!confirm('Вийти з гри? Повернутися можна, записавшись за посиланням ще раз.')) return;
      call('DELETE', '/me', undefined, token).then(function () {
        try { localStorage.removeItem(LS_PART); } catch (e2) {}
        show([]); hero('Таємний Санта', 'Ти вийшов із гри', 'Передумаєш — запишись за посиланням від організатора ще раз.');
      }, fail);
    });

    /* Статус подарунка: свої позначки + що відомо про пару (без імені Санти). */
    function renderGift() {
      var g = data.gift || {}, ul = $('#sv-g-status');
      ul.textContent = '';
      [[g.ready, g.ready ? 'Подарунок, який даруєш ти, готовий' : 'Подарунок, який даруєш ти, ще не готовий'],
        [g.gifteeGot, g.gifteeGot ? 'Твій отримувач позначив: подарунок отримано 🎉' : 'Твій отримувач ще не позначив, що подарунок дійшов'],
        [g.santaReady, g.santaReady ? 'Твій Таємний Санта вже приготував подарунок 🎁' : 'Твій Таємний Санта ще готує подарунок'],
        [g.got, g.got ? 'Твій подарунок отримано — Санта це бачить' : 'Отримаєш подарунок — натисни кнопку нижче, Санта зрадіє']]
        .forEach(function (x) { ul.appendChild(el('li', { class: x[0] ? 'is-ok' : '', text: x[1] })); });
      $('#sv-g-ready').setAttribute('aria-pressed', g.ready ? 'true' : 'false');
      $('#sv-g-got').setAttribute('aria-pressed', g.got ? 'true' : 'false');
    }
    function toggleGift(btn, key, onMsg) {
      btn.addEventListener('click', function () {
        if (!data || !data.gift) return;
        var body = {}, on = !data.gift[key];
        body[key] = on;
        clearFail(); busy(btn, true);
        call('POST', '/me/gift', body, token).then(load).then(function () { renderGift(); if (on) T.toast(onMsg); }, fail)
          .then(function () { busy(btn, false); });
      });
    }
    toggleGift($('#sv-g-ready'), 'ready', 'Позначено! Твій отримувач побачить, що Санта не забув.');
    toggleGift($('#sv-g-got'), 'got', 'Позначено! Твій Санта побачить, що подарунок дійшов.');

    function thread(box, title, hint, items, to) {
      box.textContent = '';
      box.appendChild(el('h3', { class: 't-h t-h--sm', text: title }));
      var list = el('ol', { class: 't-chat__list' });
      if (!items.length) list.appendChild(el('li', { class: 't-chat__empty', text: hint }));
      items.forEach(function (m) { list.appendChild(el('li', { class: 't-chat__msg' + (m.mine ? ' is-mine' : ''), text: m.body })); });
      box.appendChild(list);
      var id = 'sv-c-in-' + to;
      var input = el('textarea', { class: 'input t-area', id: id, maxlength: 500, rows: 2, 'aria-label': title + ': повідомлення' });
      var send = el('button', { type: 'button', class: 'btn btn--ghost' }, [T.icon('i-send'), 'Надіслати']);
      send.addEventListener('click', function () {
        var body = input.value.trim();
        if (!body) { input.focus(); return; }
        clearFail(); busy(send, true);
        call('POST', '/me/messages', { to: to, body: body }, token).then(load).then(function () { renderChat(); T.toast('Надіслано анонімно'); $('#' + id).focus(); }, function (err) { busy(send, false); fail(err); });
      });
      box.appendChild(el('div', { class: 't-chat__form' }, [input, send]));
    }
    function renderChat() {
      var ev = data.event;
      thread($('#sv-c-giftee'), 'Питання для: ' + data.recipient.name, 'Питань ще не було. ' + data.recipient.name + ' не дізнається, що це ти.', data.messages.giftee, 'giftee');
      thread($('#sv-c-santa'), 'Мій Таємний Санта', 'Твій Санта ще нічого не питав. Можеш сам підказати, що тобі до душі.', data.messages.santa, 'santa');
      var meta = $('#sv-c-meta') || el('p', { class: 't-chip', id: 'sv-c-meta' });
      meta.textContent = 'Жеребкування №' + ev.drawNo + '. ' + drawMeta(ev);
      if (!meta.parentNode) $('#sv-chat').insertBefore(meta, $('#sv-c-giftee'));
    }
  }

  window.SnizhokSantaServer = {
    init: function (kind, api) {
      API = String(api).replace(/\/+$/, '');
      $('#sv').hidden = false;
      $('#ss-foot').textContent = 'Гра зберігається на сервері Сніжка лише до 31 січня. Пари «хто кому» зашифровано — організатор їх не бачить. Без реклами й стеження.';
      var v = kind && kind.value;
      if (!kind) {
        // Без посилання: якщо в браузері лишилась cookie учасника — одразу його картка, інакше нова гра.
        return call('GET', '/me').then(function () { viewMe(); }, function () { var part = savedPart(); if (part) viewBack(part); else viewNew(); });
      }
      if (kind.key === 'a' && /^[A-Za-z0-9_-]{43}$/.test(v)) return viewAdmin(v);
      if (kind.key === 'p' && /^[A-Za-z0-9_-]{43}$/.test(v)) return viewMe(v);
      if (kind.key === 'j' && /^[A-Za-z0-9_-]{22}$/.test(v)) return viewJoin(v);
      $('#sv').hidden = true;
      $('#ss-bad').hidden = false;
    },
  };
})();
