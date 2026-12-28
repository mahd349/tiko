/**
 * TikoChi Flame Widget v11
 * پنل همیشه داخل کادر صفحه؛ جای ثابت و قابل کشیدن.
 */
(function () {
  'use strict';

  var ROOT_ID = 'tikoWidget';
  var PREF_KEY = 'pd_widget_prefs';
  var PEEK_KEY = 'pd_widget_peek_day';
  var SIZE = 62, MINI_W = 88, MINI_H = 40, GAP = 12;

  var DEFAULTS = {
    enabled: true, badge: true, quiet: true,
    quietFrom: 23, quietTo: 7,
    snoozeUntil: 0, pos: null, installDismissedAt: 0
  };

  var root = null, refs = {}, prefs = null;
  var booted = false, isOpen = false, mini = false, blocked = false;
  var tickTimer = null, peekTimer = null, scrollTimer = null, refreshTimer = null;
  var lastDay = '', lastHour = -1, lastSig = '', lastBucket = '', bucketTurn = 0;
  var lastText = '', lastLayoutSig = '', dragging = null, suppressClick = false;
  var watchdogAt = 0;
  var safe = { t: 0, r: 0, b: 0, l: 0 };
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function L(fa, en) { return window.I18N && window.I18N.lang === 'en' ? en : fa; }
  function fa(n) { return window.Utils && window.Utils.toFa ? window.Utils.toFa(n) : String(n); }
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function readPrefs() {
    try { return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem(PREF_KEY) || '{}')); }
    catch (e) { return Object.assign({}, DEFAULTS); }
  }
  function savePrefs() { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) {} }
  function toast(msg, type, opts) { if (window.UI && window.UI.toast) window.UI.toast(msg, type, opts); }
  function hourNow() { return new Date().getHours(); }
  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  }
  function hasClass(id, cls) { var e = document.getElementById(id); return !!(e && e.classList.contains(cls)); }
  function visible(el) {
    if (!el) return false;
    var r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    return r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
  }

  function emptyData() {
    return { total: 0, done: 0, remaining: 0, allDone: false, hasAnyHabits: false, habitTotal: 0, habitDone: 0,
      taskTotal: 0, taskDone: 0, currentStreak: 0, bestStreak: 0, level: 0, pct: 0, overdue: 0, hour: hourNow(), next: null };
  }
  function getData() {
    var S = window.Store, C = window.Calendar;
    if (!S || !C || !S.state) return emptyData();
    var today = C.todayKey();
    var habits = S.state.habits.filter(function (h) { return S.habitActiveOn(h, today) && S.habitExistedOn(h, today); });
    var tasks = S.getTasksForDate(today);
    var habitDone = 0, streak = 0, best = 0;
    habits.forEach(function (h) { if (S.habitDone(h, today)) habitDone++; });
    S.state.habits.forEach(function (h) {
      var s = S.habitStreaks(h);
      if (s.current > streak) streak = s.current;
      if (s.best > best) best = s.best;
    });
    var taskDone = 0;
    tasks.forEach(function (t) { if (S.isTaskDoneOnDate(t, today)) taskDone++; });
    var total = habits.length + tasks.length, done = habitDone + taskDone;
    var overdue = S.state.tasks.filter(function (t) { return !S.isTaskRecurring(t) && !t.done && t.date && t.date < today; }).length;
    var level = 0;
    try { if (window.Game && window.Game.derive) level = window.Game.derive().level || 0; } catch (e) {}
    var next = null;
    for (var i = 0; i < tasks.length; i++) {
      if (!S.isTaskDoneOnDate(tasks[i], today)) { next = { type: 'task', id: tasks[i].id, name: tasks[i].name }; break; }
    }
    if (!next) {
      for (var j = 0; j < habits.length; j++) {
        if (!S.habitDone(habits[j], today)) { next = { type: 'habit', id: habits[j].id, name: habits[j].name, kind: habits[j].type }; break; }
      }
    }
    return {
      total: total, done: done, remaining: Math.max(0, total - done),
      allDone: total > 0 && done >= total, hasAnyHabits: S.state.habits.length > 0,
      habitTotal: habits.length, habitDone: habitDone, taskTotal: tasks.length, taskDone: taskDone,
      currentStreak: streak, bestStreak: best, level: level,
      pct: S.dayScore(today).pct || 0, overdue: overdue, hour: hourNow(), next: next
    };
  }

  function greeting(h) {
    if (h < 12) return L('صبح بخیر ☀️', 'Good morning ☀️');
    if (h < 17) return L('ظهر بخیر 🌤', 'Good afternoon 🌤');
    if (h < 22) return L('عصر بخیر 🌆', 'Good evening 🌆');
    return L('شب بخیر 🌙', 'Good night 🌙');
  }
  function bucketOf(d) {
    if (!d.hasAnyHabits && d.total === 0) return 'empty';
    if (d.total === 0) return 'empty';
    if (d.allDone) return d.hour < 12 ? 'done-morning' : 'done';
    if ((d.hour >= 21 || d.hour < 4) && d.done === 0) return 'sharp';
    if (d.hour >= 22 || d.hour < 5) return 'late';
    if (d.overdue >= 3 && d.done === 0) return 'behind';
    if (d.hour >= 18 && d.remaining <= 2 && d.currentStreak > 0) return 'streak-risk';
    if (d.remaining === 1) return 'almost';
    if (d.hour < 12) return 'morning';
    if (d.hour < 17) return 'noon';
    return 'evening';
  }
  function poolFor(b, d) {
    var n = fa(d.remaining), s = fa(d.currentStreak), o = fa(d.overdue);
    switch (b) {
      case 'empty': return [L('هنوز عادتی نساختی. با یک قدم کوچک شروع کنیم؟', 'No habits yet. Start with one small step?')];
      case 'done-morning': return [L('چه پرانرژی! امروز رو زود بستی.', 'So much energy — you finished early!'), L('صبحی طلاست؛ کارهای امروز تمومه.', 'Golden morning — today is done.')];
      case 'done': return [L('آفرین! امروز کامل شد.', 'Nice! Today is complete.'), L('همه‌ش انجام شد. با خیال راحت استراحت کن.', 'All done. Rest easy.')];
      case 'sharp': return [L('یه کاری بکن، این‌قدر تنبل نباش! حتی یک قدم کوچک.', 'Come on, do something — even one tiny step!'), L('امروز هنوز هیچی نبستی. بلند شو یکی رو تموم کن.', 'Nothing done today yet. Get up and close one.')];
      case 'late': return [L('شب شده و ' + n + ' تا مونده. یکیش رو ببند و بخواب.', 'It is late and ' + n + ' left. Close one and rest.'), L('خسته‌ای؟ فقط یک قدم کوچک، بعد استراحت.', 'Tired? Just one small step, then rest.')];
      case 'behind': return [L(o + ' کار عقب‌افتاده داری. امروز فقط یکی رو ببند.', o + ' overdue items. Just close one today.'), L('کوه نشه؛ از کوچک‌ترین شروع کن.', 'Do not let it pile up — start with the smallest.')];
      case 'streak-risk': return [L('استریک ' + s + ' روزه در خطره! فقط ' + n + ' تا مونده.', 'Your ' + s + '-day streak is at risk! Only ' + n + ' left.'), L('حیفه زنجیره پاره شه؛ ' + n + ' قدم مونده.', 'Do not break the chain — ' + n + ' steps left.')];
      case 'almost': return [L('فقط یکی مونده! تمومش کن.', 'Just one left — finish it!'), L('یک قدم تا روز کامل.', 'One step from a perfect day.')];
      case 'morning': return [L('صبح بخیر! ' + n + ' تا برای امروز داری.', 'Good morning! ' + n + ' things for today.'), L('روز تازه شروع شده؛ از کوچک‌ترین شروع کن.', 'Fresh day — start with the smallest.')];
      case 'noon': return [L(n + ' تا مونده. یکیش رو همین الان ببند.', n + ' left. Close one right now.'), L('نصف روز گذشته؛ ادامه بده.', 'Half the day is gone — keep going.')];
      default: return [L('عصر شد؛ ' + n + ' تا مونده تا امروز کامل شه.', 'Evening — ' + n + ' left to complete today.'), L('قبل از شب یکی دیگه رو ببند.', 'Close one more before night.')];
    }
  }

  function panelHTML() {
    var np = window.TikoWidgetNotifications ? window.TikoWidgetNotifications.loadPrefs() : { quietFrom: 23, quietTo: 7 };
    return '' +
      '<div class="tiko-widget__head">' +
        '<span class="tiko-widget__greeting" data-w="greet"></span>' +
        '<button type="button" class="tiko-widget__close" data-wid="close" aria-label="' + L('بستن', 'Close') + '">✕</button>' +
      '</div>' +
      '<p class="tiko-widget__message" data-w="msg"></p>' +
      '<div class="tiko-widget__stats">' +
        '<div class="tiko-widget__stat"><b data-w="streak">۰</b><span>' + L('استریک', 'Streak') + '</span></div>' +
        '<div class="tiko-widget__stat"><b data-w="left">۰/۰</b><span>' + L('مانده', 'Left') + '</span></div>' +
        '<div class="tiko-widget__stat" data-w="levelBox" hidden><b data-w="level">۱</b><span>' + L('سطح', 'Level') + '</span></div>' +
      '</div>' +
      '<div class="tiko-widget__next">' +
        '<span class="tiko-widget__next-name" data-w="nextName"></span>' +
        '<button type="button" class="tiko-widget__btn tiko-widget__btn--primary" data-wid="next" data-w="nextBtn"></button>' +
      '</div>' +
      '<button type="button" class="tiko-widget__btn tiko-widget__btn--wide" data-wid="today">' + L('دیدن کارهای امروز', 'See today') + '</button>' +
      '<button type="button" class="tiko-widget__btn tiko-widget__btn--wide" data-wid="desktop">' + L('ویجت روی لپ‌تاپ 💻', 'Desktop widget 💻') + '</button>' +
      '<div class="tiko-widget__row">' +
        '<label><input type="checkbox" data-w="remindOn"><span>' + L('یادآوری روزانه', 'Daily reminder') + '</span></label>' +
        '<input type="time" class="tiko-widget__time" data-w="remindTime" dir="ltr" aria-label="' + L('ساعت یادآوری', 'Reminder time') + '">' +
      '</div>' +
      '<button type="button" class="tiko-widget__btn tiko-widget__btn--link" data-wid="preview">' + L('یک اعلان نمونه ببین', 'Preview a notification') + '</button>' +
      '<button type="button" class="tiko-widget__btn tiko-widget__btn--link" data-wid="calrem">' + L('یادآور بدون اینترنت', 'Offline reminder') + '</button>' +
      '<p class="tiko-widget__note" data-w="remindNote" hidden></p>' +
      '<div class="tiko-widget__row"><label><input type="checkbox" data-w="pushOn"><span>' + L('اعلان وقتی سایت بسته است', 'Notify when site is closed') + '</span></label></div>' +
      '<p class="tiko-widget__note" data-w="pushNote" hidden></p>' +
      '<div data-w="installRow" hidden>' +
        '<button type="button" class="tiko-widget__btn tiko-widget__btn--wide" data-wid="install">' + L('افزودن به صفحهٔ اصلی 📲', 'Add to home screen 📲') + '</button>' +
        '<button type="button" class="tiko-widget__btn tiko-widget__btn--link" data-wid="install-later">' + L('بعداً', 'Later') + '</button>' +
      '</div>' +
      '<div class="tiko-widget__snooze" data-w="snoozeRow">' +
        '<span class="tiko-widget__snooze-label">' + L('ساکت شو:', 'Quiet for:') + '</span>' +
        '<button type="button" class="tiko-widget__btn" data-wid="snooze-1h">' + L('۱ ساعت', '1 hour') + '</button>' +
        '<button type="button" class="tiko-widget__btn" data-wid="snooze-day">' + L('تا فردا', 'Tomorrow') + '</button>' +
      '</div>' +
      '<div class="tiko-widget__snooze" data-w="wakeRow" hidden>' +
        '<button type="button" class="tiko-widget__btn" data-wid="wake">' + L('الان برگرد', 'Back now') + '</button>' +
      '</div>' +
      '<details class="tiko-widget__settings">' +
        '<summary>' + L('تنظیمات', 'Settings') + '</summary>' +
        '<div class="tiko-widget__row"><label><input type="checkbox" data-w="quiet"><span>' + L('ساعات سکوت', 'Quiet hours') + ' (' + fa(np.quietFrom) + '–' + fa(np.quietTo) + ')</span></label></div>' +
        '<div class="tiko-widget__row"><label><input type="checkbox" data-w="badge"><span>' + L('نشانِ تعداد روی آیکون', 'Badge on app icon') + '</span></label></div>' +
        '<button type="button" class="tiko-widget__btn tiko-widget__btn--wide" data-wid="tools">' + L('تنظیمات کامل', 'Full settings') + '</button>' +
        '<button type="button" class="tiko-widget__btn tiko-widget__btn--link" data-wid="hide">' + L('پنهان کردن ویجت', 'Hide widget') + '</button>' +
      '</details>';
  }

  function build() {
    root = document.getElementById(ROOT_ID);
    if (!root) {
      root = document.createElement('div');
      root.id = ROOT_ID;
      root.className = 'tiko-widget';
      document.body.appendChild(root);
    }
    root.innerHTML =
      '<div class="tiko-widget__peek" data-w="peek" aria-hidden="true"></div>' +
      '<div class="tiko-widget__panel" id="' + ROOT_ID + '-panel" role="dialog" aria-label="' + L('ویجت تیکوچی', 'TikoChi widget') + '">' + panelHTML() + '</div>' +
      '<button type="button" class="tiko-widget__bubble" data-w="bubble" aria-expanded="false" aria-controls="' + ROOT_ID + '-panel" aria-label="' + L('ویجت تیکوچی', 'TikoChi widget') + '">' +
        '<svg class="tiko-widget__ring" viewBox="0 0 100 100" aria-hidden="true">' +
          '<circle cx="50" cy="50" r="47" fill="none" stroke="rgba(148,163,184,.22)" stroke-width="3"></circle>' +
          '<circle data-w="ringFg" cx="50" cy="50" r="47" fill="none" stroke="var(--accent,#8b5cf6)" stroke-width="3" stroke-linecap="round" stroke-dasharray="295.3" stroke-dashoffset="295.3" transform="rotate(-90 50 50)"></circle>' +
        '</svg>' +
        '<span class="tiko-widget__char" data-w="char"></span>' +
        '<span class="tiko-widget__mini-count" data-w="miniCount"></span>' +
        '<span class="tiko-widget__badge" data-w="badge" hidden></span>' +
      '</button>';
    refs = {};
    root.querySelectorAll('[data-w]').forEach(function (n) { refs[n.getAttribute('data-w')] = n; });
    if (refs.char) refs.char.innerHTML = window.TikoFlame ? window.TikoFlame.render(emptyData()) : '<span style="font-size:30px">🔥</span>';
  }

  function measureSafe() {
    var p = document.createElement('div');
    p.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;left:0;top:0;width:0;height:0;' +
      'padding-top:env(safe-area-inset-top);padding-right:env(safe-area-inset-right);' +
      'padding-bottom:env(safe-area-inset-bottom);padding-left:env(safe-area-inset-left);';
    document.body.appendChild(p);
    var cs = getComputedStyle(p);
    safe = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
    p.remove();
  }
  function obstacles() {
    var out = [];
    ['.mobile-nav', '#mobileFab', '#fabMenu', '.wave-toggle-btn', '.anim-bg-toggle', '#installBanner', '.mobile-header', '.toast.show'].forEach(function (sel) {
      var e = document.querySelector(sel);
      if (visible(e)) out.push(e.getBoundingClientRect());
    });
    document.querySelectorAll('.sidebar-footer .nav-item, .sidebar-footer .user-section').forEach(function (e) {
      if (visible(e)) out.push(e.getBoundingClientRect());
    });
    return out;
  }
  function overlap(a, list) {
    var t = 0;
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      var w = Math.min(a.x + a.w, b.right) - Math.max(a.x, b.left);
      var h = Math.min(a.y + a.h, b.bottom) - Math.max(a.y, b.top);
      if (w > 0 && h > 0) t += w * h;
    }
    return t;
  }
  function defaultSpot() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var obs = obstacles(), cands = [];
    var sb = document.getElementById('sidebar');
    if (visible(sb)) {
      var r = sb.getBoundingClientRect();
      if (r.width >= 140 && r.left < vw * 0.5) {
        var footer = sb.querySelector('.sidebar-footer');
        var fy = footer && visible(footer) ? footer.getBoundingClientRect().top : vh - 150;
        cands.push({ x: r.left + (r.width - SIZE) / 2, y: fy - SIZE - 18 });
      }
    }
    function bottomSlot(rightSide) {
      var x = rightSide ? vw - safe.r - GAP - SIZE : safe.l + GAP;
      var top = vh - safe.b - GAP;
      obs.forEach(function (b) {
        var near = rightSide ? (b.right > vw - SIZE - 90) : (b.left < SIZE + 90);
        if (near && b.top < top && b.bottom > vh * 0.45) top = Math.min(top, b.top - GAP);
      });
      return { x: x, y: top - SIZE };
    }
    cands.push(bottomSlot(true));
    cands.push(bottomSlot(false));
    var best = cands[0], bestScore = Infinity;
    cands.forEach(function (c) {
      var box = { x: c.x, y: c.y, w: SIZE, h: SIZE };
      var score = overlap(box, obs) + (c.y < safe.t + GAP ? 1e6 : 0);
      if (score < bestScore) { bestScore = score; best = c; }
    });
    return best;
  }

  function placeFloating() {
    if (!root) return;
    var vw = window.innerWidth, vh = window.innerHeight;
    var rx = parseFloat(root.style.left) || 0;
    var ry = parseFloat(root.style.top) || 0;
    var rw = root.offsetWidth || SIZE, rh = root.offsetHeight || SIZE;
    var panel = root.querySelector('.tiko-widget__panel');
    if (panel) {
      var pw = Math.min(272, vw - 20);
      panel.style.width = pw + 'px';
      panel.style.maxWidth = pw + 'px';
      panel.style.right = 'auto';
      panel.style.bottom = 'auto';
      var ph = Math.min(panel.offsetHeight || 320, vh - 20);
      panel.style.maxHeight = ph + 'px';
      var px = clamp(rx + rw / 2 - pw / 2, 10, Math.max(10, vw - pw - 10));
      var py = ry - ph - 10;
      if (py < 10) py = ry + rh + 10;
      py = clamp(py, 10, Math.max(10, vh - ph - 10));
      panel.style.left = Math.round(px - rx) + 'px';
      panel.style.top = Math.round(py - ry) + 'px';
      panel.style.transformOrigin = (py > ry ? 'top' : 'bottom') + ' center';
    }
    var peek = root.querySelector('.tiko-widget__peek');
    if (peek) {
      peek.style.right = 'auto';
      peek.style.bottom = 'auto';
      var kw = Math.min(peek.offsetWidth || 200, vw - 20);
      peek.style.maxWidth = kw + 'px';
      var kh = peek.offsetHeight || 44;
      var kx = clamp(rx + rw / 2 - kw / 2, 10, Math.max(10, vw - kw - 10));
      var ky = ry - kh - 10;
      if (ky < 10) ky = ry + rh + 10;
      ky = clamp(ky, 10, Math.max(10, vh - kh - 10));
      peek.style.left = Math.round(kx - rx) + 'px';
      peek.style.top = Math.round(ky - ry) + 'px';
    }
  }

  function applyPos(x, y) {
    var vw = window.innerWidth, vh = window.innerHeight;
    x = clamp(x, safe.l + 6, Math.max(safe.l + 6, vw - safe.r - SIZE - 6));
    y = clamp(y, safe.t + 6, Math.max(safe.t + 6, vh - safe.b - MINI_H - 6));
    root.style.left = Math.round(x) + 'px';
    root.style.top = Math.round(y) + 'px';
    placeFloating();
  }
  function savePos() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var x = parseFloat(root.style.left) || 0, y = parseFloat(root.style.top) || 0;
    prefs.pos = { xr: vw > SIZE ? x / (vw - SIZE) : 0, yr: vh > SIZE ? y / (vh - SIZE) : 0 };
    savePrefs();
  }
  function relayout(force) {
    if (!root) return;
    var sb = document.getElementById('sidebar');
    var nav = document.querySelector('.mobile-nav');
    var fab = document.getElementById('mobileFab');
    var sig = [window.innerWidth, window.innerHeight, sb ? Math.round(sb.getBoundingClientRect().width) : 0,
      nav && visible(nav) ? Math.round(nav.getBoundingClientRect().height) : 0,
      fab && visible(fab) ? Math.round(fab.getBoundingClientRect().top) : 0].join('|');
    if (!force && sig === lastLayoutSig) { placeFloating(); return; }
    lastLayoutSig = sig;
    measureSafe();
    var vw = window.innerWidth, vh = window.innerHeight;
    if (prefs.pos && typeof prefs.pos.xr === 'number') {
      applyPos(prefs.pos.xr * (vw - SIZE), prefs.pos.yr * (vh - SIZE));
    } else {
      var s = defaultSpot();
      applyPos(s.x, s.y);
    }
  }
  function ensureVisible() {
    if (!root || prefs.enabled === false || blocked) return;
    var r = root.getBoundingClientRect();
    var vw = window.innerWidth, vh = window.innerHeight;
    var off = r.width < 8 || r.height < 8 || r.right < 6 || r.bottom < 6 || r.left > vw - 6 || r.top > vh - 6;
    if (off) { prefs.pos = null; savePrefs(); lastLayoutSig = ''; relayout(true); return; }
    var nav = document.querySelector('.mobile-nav');
    if (nav && visible(nav)) {
      var nr = nav.getBoundingClientRect();
      if (r.bottom > nr.top - 4) { prefs.pos = null; savePrefs(); lastLayoutSig = ''; relayout(true); }
    }
  }

  function openPanel() {
    if (isOpen) return;
    isOpen = true;
    root.classList.add('is-open');
    setMini(false);
    hidePeek();
    if (refs.bubble) refs.bubble.setAttribute('aria-expanded', 'true');
    refresh();
    placeFloating();
  }
  function closePanel() {
    if (!isOpen) return;
    isOpen = false;
    root.classList.remove('is-open');
    if (refs.bubble) refs.bubble.setAttribute('aria-expanded', 'false');
  }
  function setMini(on) {
    if (!root || mini === on || isOpen) return;
    mini = on;
    root.classList.toggle('is-mini', on);
    placeFloating();
  }

  function showPeek(text) {
    if (!refs.peek) return;
    refs.peek.textContent = text;
    root.classList.add('is-peek');
    placeFloating();
    clearTimeout(peekTimer);
    peekTimer = setTimeout(hidePeek, 6500);
  }
  function hidePeek() { if (root) root.classList.remove('is-peek'); clearTimeout(peekTimer); }
  function maybePeek(d) {
    if (!root || blocked || isOpen || mini) return;
    if (prefs.enabled === false || isSnoozed() || inQuiet(d.hour)) return;
    var key = (window.Calendar ? window.Calendar.todayKey() : new Date().toDateString());
    var stored = '';
    try { stored = localStorage.getItem(PEEK_KEY) || ''; } catch (e) {}
    if (d.allDone) {
      if (stored === key + ':done') return;
      try { localStorage.setItem(PEEK_KEY, key + ':done'); } catch (e) {}
      showPeek(lastText);
      return;
    }
    if (stored || !d.hasAnyHabits || d.remaining === 0) return;
    try { localStorage.setItem(PEEK_KEY, key); } catch (e) {}
    showPeek(lastText);
  }

  function isSnoozed() { return Number(prefs.snoozeUntil || 0) > Date.now(); }
  function inQuiet(h) {
    var N = window.TikoWidgetNotifications;
    if (N && N.inQuiet) return N.inQuiet(h, N.loadPrefs());
    if (!prefs.quiet) return false;
    var a = Number(prefs.quietFrom), b = Number(prefs.quietTo);
    return a > b ? (h >= a || h < b) : (h >= a && h < b);
  }
  function isBlocked() {
    if (hasClass('modalOverlay', 'active')) return true;
    if (hasClass('sidebar', 'open')) return true;
    if (hasClass('fabMenu', 'open')) return true;
    if (document.querySelector('.form-card.open')) return true;
    var vv = window.visualViewport;
    if (vv && window.innerHeight - vv.height > 140) return true;
    return false;
  }
  function syncBadge(d) {
    try {
      if (!('setAppBadge' in navigator)) return;
      if (prefs.badge && prefs.enabled !== false && !isSnoozed() && d.remaining > 0) navigator.setAppBadge(d.remaining);
      else if ('clearAppBadge' in navigator) navigator.clearAppBadge();
    } catch (e) {}
  }

  function refresh() {
    if (!root) return;
    blocked = isBlocked();
    var d = getData();
    var snoozed = isSnoozed(), quiet = inQuiet(d.hour);
    root.classList.toggle('is-hidden', prefs.enabled === false || blocked);
    root.classList.toggle('is-snoozed', snoozed);
    root.classList.toggle('is-alldone', d.allDone);
    var urgent = !snoozed && !quiet && !d.allDone && d.remaining > 0 &&
      ((d.hour >= 21 && d.done === 0) || (d.hour >= 18 && d.remaining <= 2 && d.currentStreak > 0));
    root.classList.toggle('is-urgent', urgent && !reduceMotion);
    if (prefs.enabled === false || blocked) return;

    var sig = [d.remaining, d.currentStreak, d.hour, d.allDone].join('|');
    if (sig !== lastSig) {
      lastSig = sig;
      if (refs.char) refs.char.innerHTML = window.TikoFlame ? window.TikoFlame.render(d) : '<span style="font-size:30px">🔥</span>';
    }
    if (window.TikoCustomArt) window.TikoCustomArt.paint(refs.char);

    var bucket = bucketOf(d);
    if (bucket !== lastBucket) { lastBucket = bucket; bucketTurn++; }
    var pool = poolFor(bucket, d);
    lastText = pool[(Math.abs(bucketTurn) + new Date().getDate()) % pool.length];

    if (refs.greet) refs.greet.textContent = greeting(d.hour);
    if (refs.msg) refs.msg.textContent = lastText;
    if (refs.miniCount) refs.miniCount.textContent = d.allDone ? '✓' : fa(d.remaining);
    if (refs.badge) {
      refs.badge.textContent = fa(d.remaining);
      refs.badge.hidden = !(d.remaining > 0 && !d.allDone);
    }
    if (refs.ringFg) {
      var C = 2 * Math.PI * 47;
      refs.ringFg.setAttribute('stroke-dasharray', C.toFixed(1));
      refs.ringFg.setAttribute('stroke-dashoffset', (C - clamp(d.pct, 0, 1) * C).toFixed(1));
    }
    if (refs.streak) refs.streak.textContent = fa(d.currentStreak);
    if (refs.left) refs.left.textContent = fa(d.remaining) + '/' + fa(d.total);
    if (refs.levelBox) refs.levelBox.hidden = !d.level;
    if (refs.level && d.level) refs.level.textContent = fa(d.level);
    if (refs.nextName) refs.nextName.textContent = d.next ? d.next.name : L('همهٔ کارهای امروز انجام شد ✓', 'All done for today ✓');
    if (refs.nextBtn) {
      refs.nextBtn.disabled = !d.next;
      refs.nextBtn.textContent = d.next && d.next.kind === 'timer' ? L('شروع تایمر', 'Start timer') : L('انجام دادم ✓', 'Done ✓');
    }
    if (refs.snoozeRow) refs.snoozeRow.hidden = snoozed;
    if (refs.wakeRow) refs.wakeRow.hidden = !snoozed;
    if (refs.installRow) refs.installRow.hidden = isStandalone() || (Date.now() - Number(prefs.installDismissedAt || 0) < 6048e5);
    if (refs.quiet) refs.quiet.checked = !!prefs.quiet;
    syncReminder();
    syncPushUI();
    syncPush(d);
    syncBadge(d);
    if (isOpen) placeFloating();
  }
  function refreshSoon() { clearTimeout(refreshTimer); refreshTimer = setTimeout(refresh, 180); }

  function syncReminder() {
    var N = window.TikoWidgetNotifications;
    if (!refs.remindOn) return;
    if (!N) { refs.remindOn.checked = false; refs.remindOn.disabled = true; return; }
    var p = N.loadPrefs(), diag = N.diagnose();
    refs.remindOn.disabled = !diag.ok || diag.permission === 'denied';
    refs.remindOn.checked = !!p.enabled;
    if (refs.remindTime) {
      if (document.activeElement !== refs.remindTime) refs.remindTime.value = p.time || '20:00';
      refs.remindTime.disabled = !p.enabled || refs.remindOn.disabled;
    }
    var note = '';
    if (!diag.ok) {
      if (diag.reason === 'ios-not-installed') note = L('روی آیفون اول برنامه را نصب کن، بعد یادآوری را روشن کن.', 'On iPhone, install the app first, then enable reminders.');
      else if (diag.reason === 'not-secure') note = L('یادآوری فقط روی آدرس امن کار می‌کند.', 'Reminders need a secure address.');
      else note = L('این مرورگر اعلان ندارد.', 'This browser has no notifications.');
    } else if (diag.permission === 'denied') {
      note = L('اعلان بسته است؛ از تنظیمات مرورگر بازش کن.', 'Notifications are blocked; enable them in browser settings.');
    }
    if (refs.remindNote) { refs.remindNote.textContent = note; refs.remindNote.hidden = !note; }
  }
  function syncPushUI() {
    var P = window.TikoPush;
    if (!refs.pushOn) return;
    if (!P) { refs.pushOn.checked = false; refs.pushOn.disabled = true; return; }
    var st = P.status();
    refs.pushOn.disabled = !st.supported || st.reason === 'not-configured' || st.reason === 'loading';
    refs.pushOn.checked = !!st.enabled;
    var note = '';
    if (st.reason === 'ios-not-installed') note = L('روی آیفون اول برنامه را نصب کن.', 'On iPhone, install the app first.');
    else if (st.reason === 'not-configured') note = L('اعلان روی سرور هنوز تنظیم نشده.', 'Push is not configured on the server yet.');
    else if (st.reason === 'no-api') note = L('این مرورگر اعلان ندارد.', 'This browser has no notifications.');
    if (refs.pushNote) { refs.pushNote.textContent = note; refs.pushNote.hidden = !note; }
  }
  function syncPush(d) {
    var P = window.TikoPush;
    if (P && P.enabled && P.enabled()) P.sync(d);
  }

  function doNext() {
    var d = getData(), S = window.Store;
    if (!d.next || !S) return;
    if (d.next.type === 'task') {
      S.toggleTaskOnDate(d.next.id, window.Calendar.todayKey());
    } else {
      var h = S.state.habits.find(function (x) { return String(x.id) === String(d.next.id); });
      if (!h) return;
      if (h.type === 'checkbox') S.toggleHabitCheck(h.id);
      else if (h.type === 'number') S.bumpHabit(h.id, 1);
      else {
        S.startTimer(h.id);
        if (window.App && window.App.switchTab) window.App.switchTab('habits');
        closePanel();
      }
    }
    if (window.App && window.App.renderAll) window.App.renderAll();
    refresh();
    toast(L('ثبت شد ✓', 'Saved ✓'), 'success', { duration: 1600 });
  }
  function snooze(ms) {
    prefs.snoozeUntil = Date.now() + ms;
    savePrefs(); closePanel(); refresh();
    toast(L('باشه، فعلاً ساکت می‌شم.', 'Okay, staying quiet for now.'), 'info', { duration: 2600 });
  }
  function untilMorning() {
    var t = new Date();
    if (t.getHours() >= 7) t.setDate(t.getDate() + 1);
    t.setHours(7, 0, 0, 0);
    return Math.max(6e4, t.getTime() - Date.now());
  }
  function drainBridge() {
    if (!window.TikoBridge || !window.TikoBridge.drain) return;
    window.TikoBridge.drain().then(function (items) {
      if (!items || !items.length) return;
      var changed = false;
      items.forEach(function (it) {
        if (it.action === 'complete-next') { doNext(); changed = true; }
        else if (it.action === 'snooze') {
          prefs.snoozeUntil = Number(it.payload && it.payload.until) || (Date.now() + 36e5);
          changed = true;
        }
      });
      if (changed) { savePrefs(); refresh(); }
    }).catch(function () {});
  }
  function onAction(e) {
    var el = e.target.closest ? e.target.closest('[data-wid]') : null;
    if (!el) return;
    var id = el.getAttribute('data-wid');
    if (id === 'close') { closePanel(); if (refs.bubble) refs.bubble.focus(); }
    else if (id === 'next') doNext();
    else if (id === 'today') { closePanel(); if (window.App && window.App.switchTab) window.App.switchTab('today'); }
    else if (id === 'desktop') {
      closePanel();
      if (window.TikoDesktop && window.TikoDesktop.openModal) window.TikoDesktop.openModal();
      else if (window.App && window.App.openToolsModal) window.App.openToolsModal();
    }
    else if (id === 'calrem') { closePanel(); window.dispatchEvent(new CustomEvent('tiko:calendar-reminder')); }
    else if (id === 'tools') { closePanel(); if (window.App && window.App.openToolsModal) window.App.openToolsModal(); }
    else if (id === 'snooze-1h') snooze(36e5);
    else if (id === 'snooze-day') snooze(untilMorning());
    else if (id === 'wake') { prefs.snoozeUntil = 0; savePrefs(); refresh(); }
    else if (id === 'preview') {
      var N = window.TikoWidgetNotifications;
      if (!N) return;
      Promise.resolve(N.preview()).then(function (r) {
        if (r === 'sent') toast(L('اعلان نمونه فرستاده شد.', 'Preview sent.'), 'success', { duration: 2600 });
        else if (r === 'nothing-left') toast(L('چیزی برای یادآوری نمانده ✓', 'Nothing left to remind ✓'), 'info', { duration: 2600 });
        else if (r === 'no-permission' || r === 'denied') toast(L('اجازهٔ اعلان داده نشده.', 'Notification permission not granted.'), 'info', { duration: 4000 });
        else if (r === 'ios-not-installed') toast(L('روی آیفون اول برنامه را نصب کن.', 'On iPhone, install the app first.'), 'info', { duration: 5000 });
        else toast(L('الان امکان ارسال نیست.', 'Cannot send right now.'), 'info', { duration: 3000 });
      });
    }
    else if (id === 'install') {
      window.dispatchEvent(new CustomEvent('tiko:widget-install-request'));
      if (!window.TikoWidgetInstall && window.InstallPrompt) window.InstallPrompt.promptInstall();
    }
    else if (id === 'install-later') { prefs.installDismissedAt = Date.now(); savePrefs(); refresh(); }
    else if (id === 'hide') {
      disable();
      toast(L('ویجت پنهان شد.', 'Widget hidden.'), 'info', {
        duration: 8000,
        action: { label: L('برگردان', 'Undo'), onClick: enable }
      });
    }
  }
  function onChange(e) {
    var t = e.target, w = t.getAttribute && t.getAttribute('data-w');
    if (w === 'quiet') { prefs.quiet = !!t.checked; savePrefs(); refresh(); return; }
    if (w === 'badge') { prefs.badge = !!t.checked; savePrefs(); syncBadge(getData()); return; }
    if (w === 'pushOn') {
      var P = window.TikoPush;
      if (!P) { t.checked = false; return; }
      if (t.checked) {
        t.disabled = true;
        Promise.resolve(P.enable()).then(function (ok) {
          t.disabled = false;
          if (!ok) t.checked = false;
          refresh();
        });
      } else {
        Promise.resolve(P.disable()).then(function () { refresh(); });
      }
      return;
    }
    var N = window.TikoWidgetNotifications;
    if (!N) return;
    if (w === 'remindOn') {
      if (!t.checked) { N.disable(); refresh(); return; }
      Promise.resolve(N.requestPermission()).then(function (res) {
        if (res === 'granted') N.enable((refs.remindTime && refs.remindTime.value) || N.loadPrefs().time || '20:00');
        else {
          t.checked = false;
          if (res === 'ios-not-installed') toast(L('روی آیفون اول برنامه را نصب کن، بعد یادآوری را روشن کن.', 'On iPhone, install the app first.'), 'info', { duration: 6000 });
          else toast(L('بدون اجازهٔ اعلان، یادآوری ممکن نیست.', 'Notifications permission is needed.'), 'info', { duration: 5000 });
        }
        refresh();
      });
    } else if (w === 'remindTime') {
      var np = N.loadPrefs(); np.time = t.value || '20:00'; N.savePrefs(np);
      if (np.enabled) N.startScheduler();
    }
  }

  function onDown(e) {
    if (e.button != null && e.button !== 0) return;
    suppressClick = false;
    dragging = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: parseFloat(root.style.left) || 0, y: parseFloat(root.style.top) || 0, moved: false };
    try { refs.bubble.setPointerCapture(e.pointerId); } catch (err) {}
  }
  function onMove(e) {
    if (!dragging || e.pointerId !== dragging.id) return;
    var dx = e.clientX - dragging.sx, dy = e.clientY - dragging.sy;
    if (!dragging.moved && Math.abs(dx) + Math.abs(dy) < 7) return;
    if (!dragging.moved) { dragging.moved = true; root.classList.add('is-dragging'); hidePeek(); closePanel(); }
    applyPos(dragging.x + dx, dragging.y + dy);
    e.preventDefault();
  }
  function onUp(e) {
    if (!dragging || e.pointerId !== dragging.id) return;
    var moved = dragging.moved;
    dragging = null;
    root.classList.remove('is-dragging');
    try { refs.bubble.releasePointerCapture(e.pointerId); } catch (err) {}
    if (moved) { suppressClick = true; savePos(); lastLayoutSig = ''; placeFloating(); }
  }

  function tick() {
    if (document.hidden) return;
    var key = window.Calendar ? window.Calendar.todayKey() : new Date().toDateString();
    var h = hourNow();
    if (key !== lastDay) { lastDay = key; lastSig = ''; lastBucket = ''; refresh(); return; }
    if (h !== lastHour) { lastHour = h; refresh(); return; }
    if (isBlocked() !== blocked) refresh();
    var now = Date.now();
    if (now - watchdogAt > 2500) { watchdogAt = now; ensureVisible(); }
  }
  function startTick() { stopTick(); tickTimer = setInterval(tick, 60000); }
  function stopTick() { if (tickTimer) clearInterval(tickTimer); tickTimer = null; }

  function enable() { prefs.enabled = true; savePrefs(); refresh(); relayout(true); }
  function disable() { prefs.enabled = false; savePrefs(); closePanel(); hidePeek(); refresh(); syncBadge(emptyData()); }
  function isEnabled() { return prefs.enabled !== false; }
  function hide() { if (root) root.classList.add('is-hidden'); }

  function init() {
    if (booted) return;
    if (!window.Store || !window.Calendar) { setTimeout(init, 400); return; }
    booted = true;
    prefs = readPrefs();
    build();
    measureSafe();
    relayout(true);
    lastDay = window.Calendar.todayKey();
    lastHour = hourNow();
    refresh();
    drainBridge();

    refs.bubble.addEventListener('click', function () {
      if (suppressClick) { suppressClick = false; return; }
      if (isOpen) closePanel(); else openPanel();
    });
    refs.bubble.addEventListener('pointerdown', onDown);
    refs.bubble.addEventListener('pointermove', onMove);
    refs.bubble.addEventListener('pointerup', onUp);
    refs.bubble.addEventListener('pointercancel', onUp);
    root.addEventListener('click', onAction);
    root.addEventListener('change', onChange);

    document.addEventListener('pointerdown', function (e) { if (isOpen && !root.contains(e.target)) closePanel(); }, true);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && isOpen) { closePanel(); refs.bubble.focus(); } });

    var relayoutSoon = window.Utils && window.Utils.debounce ? window.Utils.debounce(function () { relayout(false); }, 200) : function () { relayout(false); };
    window.addEventListener('resize', relayoutSoon);
    window.addEventListener('orientationchange', function () { setTimeout(function () { relayout(true); }, 350); });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { refresh(); relayoutSoon(); });

    window.addEventListener('scroll', function () {
      var y = window.scrollY || 0;
      if (!init._y) init._y = y;
      if (y > init._y + 24 && !isOpen) setMini(true);
      else if (y < init._y - 24) setMini(false);
      init._y = y;
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(function () { setMini(false); }, 900);
    }, { passive: true });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { root.classList.add('is-paused'); stopTick(); hidePeek(); }
      else { root.classList.remove('is-paused'); refresh(); startTick(); drainBridge(); }
    });

    if (window.Store.subscribe) window.Store.subscribe(refreshSoon);
    document.addEventListener('i18n:changed', function () {
      var panel = root.querySelector('.tiko-widget__panel');
      if (panel) {
        panel.innerHTML = panelHTML();
        refs = {};
        root.querySelectorAll('[data-w]').forEach(function (n) { refs[n.getAttribute('data-w')] = n; });
      }
      lastBucket = '';
      refresh();
      placeFloating();
    });
    window.addEventListener('appinstalled', function () { refresh(); });
    window.addEventListener('beforeinstallprompt', function () { setTimeout(refresh, 50); });

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', function (e) {
        if (e.data && e.data.type === 'tiko-queue') drainBridge();
      });
    }

    if (window.MutationObserver) {
      var mo = new MutationObserver(refreshSoon);
      ['modalOverlay', 'sidebar', 'fabMenu'].forEach(function (id) {
        var n = document.getElementById(id);
        if (n) mo.observe(n, { attributes: true, attributeFilter: ['class'] });
      });
    }
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(relayoutSoon);
      var sb = document.getElementById('sidebar');
      if (sb) ro.observe(sb);
      ['.mobile-nav', '#mobileFab'].forEach(function (sel) { var n = document.querySelector(sel); if (n) ro.observe(n); });
    }

    startTick();
    [700, 2200, 5000].forEach(function (t) { setTimeout(function () { relayout(false); }, t); });
    setTimeout(function () { maybePeek(getData()); }, 3800);
  }

  window.TikoWidget = {
    init: init, render: refresh, refresh: refresh,
    enable: enable, disable: disable, isEnabled: isEnabled,
    getData: getData, hide: hide, open: openPanel, close: closePanel
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
