/* ================================================================
   TIKOCHI — ADMIN PANEL
   هیچ بخشی از پنل پیش از تأیید مدیر ساخته نمی‌شود.
================================================================ */
(function () {
  'use strict';

  var CFG = {
    apiKey: 'AIzaSyCWvWs37fGaX1WvcFMB2vtuB74gQoL3Uq8',
    authDomain: 'tiko-76324.firebaseapp.com',
    projectId: 'tiko-76324',
    storageBucket: 'tiko-76324.firebasestorage.app',
    messagingSenderId: '479329809396',
    appId: '1:479329809396:web:f116826b130704d79bbfa1'
  };
  var ADMINS = ['hello.routine@outlook.com', 'mahdimoslem349@gmail.com'];
  var PALETTE = ['#8b5cf6', '#38bdf8', '#22c55e', '#f59e0b', '#ff304d', '#ec4899', '#6366f1', '#14b8a6'];

  var db = null, auth = null, me = null, built = false, uiBound = false;
  var users = [], threads = [], messages = [], broadcasts = [];
  var view = 'overview', fbFilter = 'all', fbSearch = '', activeThread = null;
  var userSearch = '', userFilter = 'all', userSort = 'lastSeen';
  var refreshTimer = null, loading = false;

  function el(id) { return document.getElementById(id); }
  function fa(n) { return String(n == null ? '' : n).replace(/[0-9]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[Number(d)]; }); }
  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }
  function ms(v) { return v && v.toMillis ? v.toMillis() : (v && v.seconds ? v.seconds * 1000 : 0); }
  function stamp() { return firebase.firestore.FieldValue.serverTimestamp(); }
  function pad(n) { return String(n).padStart(2, '0'); }

  function dateFa(v) {
    var t = ms(v); if (!t) return '—';
    try { return new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(t)); }
    catch (e) { return new Date(t).toLocaleDateString(); }
  }
  function dateTimeFa(v) {
    var t = ms(v); if (!t) return '—';
    try { return new Intl.DateTimeFormat('fa-IR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(t)); }
    catch (e) { return new Date(t).toLocaleString(); }
  }
  function ago(v) {
    var t = ms(v); if (!t) return '—';
    var s = Math.max(0, Math.floor((Date.now() - t) / 1000));
    if (s < 60) return 'لحظه‌ای پیش';
    if (s < 3600) return fa(Math.floor(s / 60)) + ' دقیقه پیش';
    if (s < 86400) return fa(Math.floor(s / 3600)) + ' ساعت پیش';
    if (s < 2592000) return fa(Math.floor(s / 86400)) + ' روز پیش';
    return dateFa(v);
  }
  function shortDur(sec) {
    var s = Math.max(0, Math.round(Number(sec) || 0));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return h ? fa(h) + ':' + fa(pad(m)) : fa(m) + ' دقیقه';
  }
  function dayKey(t) { var d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function isAdmin(u) { return !!(u && !u.isAnonymous && u.email && ADMINS.indexOf(u.email.toLowerCase()) !== -1); }
  function label(u) { return u.displayName || u.email || ('مهمان ' + String(u.id).slice(0, 6)); }
  function initial(u) { var s = label(u).trim(); return s ? s.charAt(0).toUpperCase() : '؟'; }
  function deviceFa(d) { return d === 'mobile' ? 'موبایل' : d === 'tablet' ? 'تبلت' : 'دسکتاپ'; }

  function toast(msg, kind) {
    var t = el('toast'); if (!t) return;
    t.textContent = msg;
    t.className = 'toast show ' + (kind || '');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.className = 'toast ' + (kind || ''); }, 3200);
  }
  function showError(msg) {
    var box = el('errorBox'); if (!box) return;
    if (!msg) { box.hidden = true; box.textContent = ''; return; }
    box.hidden = false; box.textContent = msg;
  }

  /* ---------- gate ---------- */
  function showGate(note) {
    var g = el('gate');
    g.hidden = false;
    g.style.display = '';
    el('gateNote').textContent = note || '';
    el('loginBtn').disabled = false;
  }
  function hideGate() {
    var g = el('gate');
    g.hidden = true;
    g.style.display = 'none';
  }
  function teardown() {
    stopAuto();
    var app = el('app');
    if (app) app.innerHTML = '';
    built = false; uiBound = false;
    users = []; threads = []; messages = []; broadcasts = [];
    activeThread = null;
    window.dispatchEvent(new CustomEvent('tiko:admin-closed'));
  }
  function login() {
    var btn = el('loginBtn');
    btn.disabled = true;
    el('gateNote').textContent = '';
    var provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    auth.signInWithPopup(provider).catch(function (err) {
      var code = err && err.code;
      if (code === 'auth/unauthorized-domain') {
        showGate('این دامنه در Firebase مجاز نیست؛ آن را در Authorized domains اضافه کن.');
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        showGate('');
      } else if (code === 'auth/popup-blocked') {
        auth.signInWithRedirect(provider);
      } else {
        auth.signInWithRedirect(provider);
      }
    });
  }

  /* ---------- shell ---------- */
  function shellHTML() {
    return '' +
    '<div class="shell">' +
      '<header class="topbar">' +
        '<div class="brand"><span class="brand-mark">✓</span><div><strong>تیکوچی</strong><small>پنل مدیریت</small></div></div>' +
        '<nav class="tabs" id="tabs">' +
          '<button class="tab active" data-view="overview">نمای کلی</button>' +
          '<button class="tab" data-view="users">کاربرها</button>' +
          '<button class="tab" data-view="feedback">بازخوردها <span class="pill" id="fbPill"></span></button>' +
          '<button class="tab" data-view="messages">پیام‌ها</button>' +
          '<button class="tab" data-view="art">تصویرها</button>' +
        '</nav>' +
        '<div class="top-actions">' +
          '<span class="who" id="who"></span>' +
          '<button class="btn btn-ghost btn-sm" id="refreshBtn">تازه‌سازی</button>' +
          '<button class="btn btn-ghost btn-sm" id="logoutBtn">خروج</button>' +
        '</div>' +
      '</header>' +
      '<main class="main">' +
        '<div id="loader" class="loader"><span class="spin"></span> در حال خواندن داده‌ها…</div>' +
        '<div id="errorBox" class="error-box" hidden></div>' +
        '<section class="view active" id="view-overview">' +
          '<div class="stats" id="statCards"></div>' +
          '<div class="grid-2">' +
            '<article class="card"><div class="card-head"><h2>کاربران تازه در ۱۴ روز اخیر</h2><span class="hint" id="signupHint"></span></div><div class="chart" id="signupChart"></div></article>' +
            '<article class="card"><div class="card-head"><h2>توزیع سطح‌ها</h2><span class="hint">بر پایهٔ آخرین ثبت</span></div><div class="chart" id="levelChart"></div></article>' +
          '</div>' +
          '<article class="card"><div class="card-head"><h2>فعال‌ترین کاربرها</h2><span class="hint">بر پایهٔ زمان حضور</span></div><div id="topUsers" class="mini-list"></div></article>' +
        '</section>' +
        '<section class="view" id="view-users">' +
          '<div class="toolbar">' +
            '<input id="userSearch" class="input" type="search" placeholder="جستجو در نام، ایمیل یا شناسه…">' +
            '<select id="userFilter" class="input"><option value="all">همهٔ کاربرها</option><option value="today">فعال امروز</option><option value="week">فعال ۷ روز اخیر</option><option value="google">واردشده با گوگل</option><option value="anon">مهمان</option></select>' +
            '<select id="userSort" class="input"><option value="lastSeen">جدیدترین فعالیت</option><option value="totalSeconds">بیشترین زمان حضور</option><option value="level">بالاترین سطح</option><option value="firstSeen">تازه‌وارد</option></select>' +
            '<span class="hint" id="userCount"></span>' +
          '</div>' +
          '<div class="table-wrap"><table class="table"><thead><tr><th>کاربر</th><th>سطح</th><th>امتیاز</th><th>زمان حضور</th><th>نشست‌ها</th><th>آخرین بازدید</th><th>دستگاه</th><th></th></tr></thead><tbody id="userRows"></tbody></table></div>' +
          '<div id="userEmpty" class="empty" hidden>چیزی پیدا نشد.</div>' +
        '</section>' +
        '<section class="view" id="view-feedback">' +
          '<div class="toolbar">' +
            '<div class="chips" id="fbFilters"><button class="chip active" data-f="all">همه</button><button class="chip" data-f="open">باز</button><button class="chip" data-f="answered">پاسخ‌داده</button></div>' +
            '<input id="fbSearch" class="input" type="search" placeholder="جستجو در متن پیام…">' +
            '<span class="hint" id="fbCount"></span>' +
          '</div>' +
          '<div class="split"><div id="fbList" class="list"></div><div id="fbDetail" class="detail"><div class="empty">یک گفتگو را انتخاب کن.</div></div></div>' +
        '</section>' +
        '<section class="view" id="view-messages">' +
          '<div class="grid-2">' +
            '<article class="card">' +
              '<div class="card-head"><h2>فرستادن پیام</h2></div>' +
              '<label class="lbl" for="msgTarget">گیرنده</label>' +
              '<select id="msgTarget" class="input"><option value="all">همهٔ کاربرها (اطلاعیه)</option></select>' +
              '<label class="lbl" for="msgText">متن پیام</label>' +
              '<textarea id="msgText" class="input" rows="5" maxlength="1200" placeholder="مثلاً: نسخهٔ جدید منتشر شد."></textarea>' +
              '<div class="row-end"><span class="hint" id="msgChars">۰ / ۱۲۰۰</span><button id="msgSend" class="btn btn-primary">ارسال پیام</button></div>' +
            '</article>' +
            '<article class="card"><div class="card-head"><h2>پیام‌های فرستاده‌شده</h2><span class="hint" id="msgCount"></span></div><div id="msgLog" class="list"></div></article>' +
          '</div>' +
        '</section>' +
        '<section class="view" id="view-art"><div id="artRoot"><div class="empty">در حال آماده‌سازی…</div></div></section>' +
      '</main>' +
    '</div>' +
    '<aside id="drawer" class="drawer" hidden><div class="drawer-scrim" data-close="1"></div><div class="drawer-panel"><button class="drawer-close" data-close="1" aria-label="بستن">✕</button><div id="drawerBody"></div></div></aside>';
  }

  function buildShell() {
    if (built) return;
    var app = el('app');
    app.innerHTML = shellHTML();
    built = true;
    el('who').textContent = me.email;
    bindUI();
    window.dispatchEvent(new CustomEvent('tiko:admin-ready'));
  }

  /* ---------- data ---------- */
  function loadAll(manual) {
    if (loading || !db || !built) return;
    loading = true;
    el('loader').hidden = false;
    showError('');
    Promise.all([
      db.collection('users').limit(1000).get().catch(function () { return { docs: [] }; }),
      db.collection('threads').limit(300).get().catch(function () { return { docs: [] }; }),
      db.collection('messages').limit(200).get().catch(function () { return { docs: [] }; }),
      db.collection('broadcasts').limit(100).get().catch(function () { return { docs: [] }; })
    ]).then(function (res) {
      users = res[0].docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
      threads = res[1].docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); })
        .sort(function (a, b) { return ms(b.lastActivityAt || b.createdAt) - ms(a.lastActivityAt || a.createdAt); });
      messages = res[2].docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); })
        .sort(function (a, b) { return ms(b.createdAt) - ms(a.createdAt); });
      broadcasts = res[3].docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); })
        .sort(function (a, b) { return ms(b.createdAt) - ms(a.createdAt); });
      renderAll();
      if (manual) toast('داده‌ها تازه شد.', 'ok');
    }).catch(function (err) {
      showError('خواندن داده‌ها ناموفق بود. قوانین فایربیس و دسترسی مدیر را بررسی کن. (' + (err && err.code ? err.code : 'خطا') + ')');
    }).then(function () {
      loading = false;
      var l = el('loader'); if (l) l.hidden = true;
    });
  }
  function startAuto() { stopAuto(); refreshTimer = setInterval(function () { if (!document.hidden && built) loadAll(false); }, 90000); }
  function stopAuto() { if (refreshTimer) clearInterval(refreshTimer); refreshTimer = null; }

  /* ---------- render ---------- */
  function renderAll() {
    if (!built) return;
    renderStats(); renderSignupChart(); renderLevelChart(); renderTopUsers();
    renderUsers(); renderFeedback(); renderTargets(); renderMsgLog();
    var open = threads.filter(function (t) { return t.status !== 'answered'; }).length;
    el('fbPill').textContent = open ? fa(open) : '';
  }
  function renderStats() {
    var now = Date.now(), day = 86400000;
    var today = users.filter(function (u) { return now - ms(u.lastSeen) < day; }).length;
    var week = users.filter(function (u) { return now - ms(u.lastSeen) < 7 * day; }).length;
    var totalSec = users.reduce(function (s, u) { return s + (Number(u.totalSeconds) || 0); }, 0);
    var avgLevel = users.length ? users.reduce(function (s, u) { return s + (Number(u.level) || 1); }, 0) / users.length : 0;
    var open = threads.filter(function (t) { return t.status !== 'answered'; }).length;
    var cards = [
      { v: fa(users.length), l: 'کل کاربرها', s: fa(week) + ' نفر در ۷ روز اخیر', c1: '#8b5cf6', c2: '#6366f1' },
      { v: fa(today), l: 'فعال امروز', s: 'بر پایهٔ آخرین بازدید', c1: '#38bdf8', c2: '#22d3ee' },
      { v: shortDur(totalSec), l: 'مجموع زمان حضور', s: 'فقط زمان حضور در سایت', c1: '#22c55e', c2: '#14b8a6' },
      { v: fa(avgLevel.toFixed(1)), l: 'میانگین سطح', s: fa(users.filter(function (u) { return (Number(u.level) || 1) >= 3; }).length) + ' نفر سطح ۳ به بالا', c1: '#f59e0b', c2: '#ff6038' },
      { v: fa(threads.length), l: 'کل بازخوردها', s: fa(open) + ' گفتگوی باز', c1: '#ff304d', c2: '#ec4899' },
      { v: fa(messages.length + broadcasts.length), l: 'پیام‌های ارسالی', s: fa(broadcasts.length) + ' اطلاعیهٔ همگانی', c1: '#6366f1', c2: '#38bdf8' }
    ];
    el('statCards').innerHTML = cards.map(function (c) {
      return '<div class="stat" style="--c1:' + c.c1 + ';--c2:' + c.c2 + '"><b>' + c.v + '</b><span>' + c.l + '</span><i>' + c.s + '</i></div>';
    }).join('');
  }
  function bars(node, data, colorFn) {
    if (!node) return;
    if (!data.length) { node.innerHTML = '<div class="empty">داده‌ای نیست.</div>'; return; }
    var max = Math.max.apply(null, data.map(function (d) { return d.v; }).concat([1]));
    node.innerHTML = data.map(function (d, i) {
      var h = Math.max(5, Math.round((d.v / max) * 150));
      var c = colorFn ? colorFn(i, d) : null;
      var style = 'height:' + h + 'px' + (c ? ';background:linear-gradient(180deg,' + c + ',' + c + '99)' : '');
      return '<div class="bar-col"><div class="bar" style="' + style + '" title="' + esc(d.title || d.label) + '"><b>' + fa(d.v) + '</b></div><span class="bar-lbl">' + esc(d.label) + '</span></div>';
    }).join('');
  }
  function renderSignupChart() {
    var days = [], now = new Date();
    for (var i = 13; i >= 0; i--) {
      var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i, 12);
      days.push({ key: dayKey(d.getTime()), label: fa(d.getDate()), v: 0, title: dateFa(d) });
    }
    var map = {};
    days.forEach(function (d) { map[d.key] = d; });
    users.forEach(function (u) {
      var t = ms(u.firstSeen); if (!t) return;
      var k = dayKey(t); if (map[k]) map[k].v++;
    });
    el('signupHint').textContent = fa(days.reduce(function (s, d) { return s + d.v; }, 0)) + ' کاربر تازه';
    bars(el('signupChart'), days);
  }
  function renderLevelChart() {
    var buckets = {};
    users.forEach(function (u) {
      var lv = Math.max(1, Number(u.level) || 1);
      var k = lv >= 8 ? '۸+' : fa(lv);
      buckets[k] = (buckets[k] || 0) + 1;
    });
    var order = ['۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸+'];
    var data = order.filter(function (k) { return buckets[k]; }).map(function (k) { return { label: k, v: buckets[k], title: 'سطح ' + k }; });
    bars(el('levelChart'), data, function (i) { return PALETTE[i % PALETTE.length]; });
  }
  function renderTopUsers() {
    var top = users.slice().sort(function (a, b) { return (Number(b.totalSeconds) || 0) - (Number(a.totalSeconds) || 0); }).slice(0, 6);
    if (!top.length) { el('topUsers').innerHTML = '<div class="empty">هنوز کاربری ثبت نشده.</div>'; return; }
    el('topUsers').innerHTML = top.map(function (u) {
      return '<div class="mini-row"><span class="avatar">' + esc(initial(u)) + '</span><span class="nm">' + esc(label(u)) + '</span>' +
        '<span class="tag lv">سطح ' + fa(Number(u.level) || 1) + '</span><span class="vl">' + shortDur(u.totalSeconds) + '</span></div>';
    }).join('');
  }
  function filteredUsers() {
    var now = Date.now(), day = 86400000, q = userSearch.trim().toLowerCase();
    var out = users.filter(function (u) {
      if (userFilter === 'today' && now - ms(u.lastSeen) >= day) return false;
      if (userFilter === 'week' && now - ms(u.lastSeen) >= 7 * day) return false;
      if (userFilter === 'google' && u.isAnonymous !== false) return false;
      if (userFilter === 'anon' && u.isAnonymous === false) return false;
      if (!q) return true;
      return (label(u) + ' ' + (u.email || '') + ' ' + u.id).toLowerCase().indexOf(q) !== -1;
    });
    out.sort(function (a, b) {
      if (userSort === 'totalSeconds') return (Number(b.totalSeconds) || 0) - (Number(a.totalSeconds) || 0);
      if (userSort === 'level') return (Number(b.level) || 1) - (Number(a.level) || 1);
      if (userSort === 'firstSeen') return ms(b.firstSeen) - ms(a.firstSeen);
      return ms(b.lastSeen) - ms(a.lastSeen);
    });
    return out;
  }
  function renderUsers() {
    var rows = filteredUsers();
    el('userCount').textContent = fa(rows.length) + ' کاربر';
    el('userEmpty').hidden = rows.length > 0;
    el('userRows').innerHTML = rows.slice(0, 300).map(function (u) {
      return '<tr>' +
        '<td><div class="u-cell"><span class="avatar">' + esc(initial(u)) + '</span><div><div class="u-name">' + esc(label(u)) + '</div><div class="u-sub">' + esc(u.email || u.id) + '</div></div></div></td>' +
        '<td><span class="tag lv">' + fa(Number(u.level) || 1) + '</span></td>' +
        '<td class="num">' + fa(Number(u.points) || 0) + '</td>' +
        '<td class="num">' + shortDur(u.totalSeconds) + '</td>' +
        '<td class="num">' + fa(Number(u.sessions) || 0) + '</td>' +
        '<td>' + esc(ago(u.lastSeen)) + '</td>' +
        '<td><span class="tag mute">' + deviceFa(u.device) + '</span></td>' +
        '<td><button class="btn btn-ghost btn-sm" data-user="' + esc(u.id) + '">جزئیات</button></td></tr>';
    }).join('');
  }
  function renderFeedback() {
    var q = fbSearch.trim().toLowerCase();
    var list = threads.filter(function (t) {
      if (fbFilter === 'open' && t.status === 'answered') return false;
      if (fbFilter === 'answered' && t.status !== 'answered') return false;
      if (!q) return true;
      return (String(t.message || '') + ' ' + (t.userEmail || '') + ' ' + (t.displayName || '')).toLowerCase().indexOf(q) !== -1;
    });
    el('fbCount').textContent = fa(list.length) + ' گفتگو';
    el('fbList').innerHTML = list.length ? list.map(function (t) {
      var who = t.displayName || t.userEmail || 'کاربر مهمان';
      return '<button class="item' + (activeThread === t.id ? ' active' : '') + '" data-thread="' + esc(t.id) + '">' +
        '<div class="item-top"><span class="item-name">' + esc(who) + '</span>' +
        (t.unreadAdmin ? '<span class="dot"></span>' : '<span class="tag ' + (t.status === 'answered' ? 'ok' : 'warn') + '">' + (t.status === 'answered' ? 'پاسخ‌داده' : 'باز') + '</span>') +
        '</div><div class="item-text">' + esc(String(t.message || '')) + '</div>' +
        '<div class="item-meta">' + esc(dateTimeFa(t.lastActivityAt || t.createdAt)) + '</div></button>';
    }).join('') : '<div class="empty">گفتگویی نیست.</div>';
    if (activeThread && !threads.some(function (t) { return t.id === activeThread; })) {
      activeThread = null;
      el('fbDetail').innerHTML = '<div class="empty">یک گفتگو را انتخاب کن.</div>';
    }
  }
  function openThread(id) {
    activeThread = id;
    renderFeedback();
    var t = threads.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    var box = el('fbDetail');
    var who = t.displayName || t.userEmail || 'کاربر مهمان';
    box.innerHTML =
      '<div class="card-head"><h2>' + esc(who) + '</h2><span class="hint">' + esc(t.userEmail || t.userId || '') + '</span></div>' +
      '<div class="bubble"><b>' + esc(dateTimeFa(t.createdAt)) + '</b>' + esc(String(t.message || '')) + '</div>' +
      '<div id="replyList"></div>' +
      '<label class="lbl" for="replyText">پاسخ شما</label>' +
      '<textarea id="replyText" class="input" rows="3" maxlength="2000" placeholder="پاسخ را بنویس…"></textarea>' +
      '<div class="row-end"><span class="hint">پاسخ داخل سایت به کاربر نشان داده می‌شود.</span><button class="btn btn-primary" id="replySend">ارسال پاسخ</button></div>';
    db.collection('threads').doc(id).collection('replies').orderBy('createdAt', 'asc').limit(100).get()
      .then(function (snap) {
        var rl = el('replyList'); if (!rl) return;
        rl.innerHTML = snap.docs.map(function (d) {
          var r = d.data();
          return '<div class="bubble' + (r.author === 'admin' ? ' me' : '') + '"><b>' + (r.author === 'admin' ? 'شما' : 'کاربر') + ' · ' + esc(dateTimeFa(r.createdAt)) + '</b>' + esc(String(r.text || '')) + '</div>';
        }).join('');
      }).catch(function () {});
    if (t.unreadAdmin) {
      db.collection('threads').doc(id).set({ unreadAdmin: false }, { merge: true }).then(function () {
        t.unreadAdmin = false; renderFeedback();
      }).catch(function () {});
    }
    el('replySend').addEventListener('click', function () {
      var txt = el('replyText').value.trim();
      if (txt.length < 2) { toast('متن پاسخ خیلی کوتاه است.', 'bad'); return; }
      var btn = this; btn.disabled = true;
      var ref = db.collection('threads').doc(id);
      ref.collection('replies').add({ author: 'admin', text: txt, createdAt: stamp() })
        .then(function () { return ref.set({ status: 'answered', unreadUser: true, unreadAdmin: false, lastActivityAt: stamp() }, { merge: true }); })
        .then(function () {
          return db.collection('messages').add({ to: t.userId, toLabel: who, text: 'پاسخ پیام شما: ' + txt, createdAt: stamp(), readAt: null, from: 'admin' }).catch(function () {});
        })
        .then(function () { toast('پاسخ فرستاده شد.', 'ok'); loadAll(false); setTimeout(function () { if (built) openThread(id); }, 700); })
        .catch(function () { toast('ارسال پاسخ ناموفق بود.', 'bad'); btn.disabled = false; });
    });
  }
  function renderTargets() {
    var sel = el('msgTarget'), cur = sel.value;
    var opts = ['<option value="all">همهٔ کاربرها (اطلاعیه)</option>'];
    users.slice().sort(function (a, b) { return ms(b.lastSeen) - ms(a.lastSeen); }).slice(0, 300).forEach(function (u) {
      opts.push('<option value="' + esc(u.id) + '">' + esc(label(u)) + ' — ' + esc(ago(u.lastSeen)) + '</option>');
    });
    sel.innerHTML = opts.join('');
    if (cur && sel.querySelector('option[value="' + cur + '"]')) sel.value = cur;
  }
  function renderMsgLog() {
    var all = broadcasts.map(function (b) { return { kind: 'b', id: b.id, text: b.text, at: b.createdAt, to: 'همهٔ کاربرها' }; })
      .concat(messages.map(function (m) { return { kind: 'm', id: m.id, text: m.text, at: m.createdAt, to: m.toLabel || m.to, read: !!m.readAt }; }))
      .sort(function (a, b) { return ms(b.at) - ms(a.at); });
    el('msgCount').textContent = fa(all.length) + ' پیام';
    el('msgLog').innerHTML = all.length ? all.slice(0, 60).map(function (m) {
      return '<div class="item" style="cursor:default"><div class="item-top"><span class="item-name">' + esc(m.to) + '</span>' +
        '<span class="tag ' + (m.kind === 'b' ? 'info' : (m.read ? 'ok' : 'warn')) + '">' + (m.kind === 'b' ? 'همگانی' : (m.read ? 'خوانده‌شده' : 'خوانده‌نشده')) + '</span></div>' +
        '<div class="item-text">' + esc(String(m.text || '')) + '</div>' +
        '<div class="item-meta" style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span>' + esc(dateTimeFa(m.at)) + '</span>' +
        '<button class="btn btn-ghost btn-sm" data-del="' + m.kind + ':' + esc(m.id) + '">حذف</button></div></div>';
    }).join('') : '<div class="empty">هنوز پیامی نفرستاده‌ای.</div>';
  }
  function sendMessage() {
    var target = el('msgTarget').value, text = el('msgText').value.trim();
    if (text.length < 2) { toast('متن پیام خیلی کوتاه است.', 'bad'); return; }
    var btn = el('msgSend'); btn.disabled = true;
    var job;
    if (target === 'all') job = db.collection('broadcasts').add({ text: text, createdAt: stamp(), author: me.email });
    else {
      var u = users.filter(function (x) { return x.id === target; })[0];
      job = db.collection('messages').add({ to: target, toLabel: u ? label(u) : target, text: text, createdAt: stamp(), readAt: null, from: 'admin' });
    }
    job.then(function () {
      el('msgText').value = '';
      el('msgChars').textContent = '۰ / ۱۲۰۰';
      toast(target === 'all' ? 'اطلاعیه برای همه فرستاده شد.' : 'پیام برای کاربر فرستاده شد.', 'ok');
      loadAll(false);
    }).catch(function () { toast('ارسال ناموفق بود؛ دسترسی نوشتن را بررسی کن.', 'bad'); })
      .then(function () { btn.disabled = false; });
  }
  function openDrawer(uid) {
    var u = users.filter(function (x) { return x.id === uid; })[0];
    if (!u) return;
    var mine = threads.filter(function (t) { return t.userId === uid; });
    el('drawerBody').innerHTML =
      '<div class="d-head"><span class="avatar">' + esc(initial(u)) + '</span><div><div class="d-name">' + esc(label(u)) + '</div><div class="d-sub">' + esc(u.email || u.id) + '</div></div></div>' +
      '<div class="d-grid">' +
        '<div class="d-box"><b>' + fa(Number(u.level) || 1) + '</b><span>سطح</span></div>' +
        '<div class="d-box"><b>' + fa(Number(u.points) || 0) + '</b><span>امتیاز</span></div>' +
        '<div class="d-box"><b>' + shortDur(u.totalSeconds) + '</b><span>زمان حضور</span></div>' +
        '<div class="d-box"><b>' + fa(Number(u.sessions) || 0) + '</b><span>نشست‌ها</span></div>' +
        '<div class="d-box"><b>' + fa(Number(u.bestStreak) || 0) + '</b><span>بهترین استریک</span></div>' +
        '<div class="d-box"><b>' + deviceFa(u.device) + '</b><span>دستگاه</span></div>' +
      '</div>' +
      '<p class="hint">اولین بازدید: ' + esc(dateFa(u.firstSeen)) + ' · آخرین بازدید: ' + esc(ago(u.lastSeen)) + '</p>' +
      '<div class="d-sec">پیام مستقیم</div>' +
      '<textarea id="dMsg" class="input" rows="3" maxlength="1200" placeholder="متن پیام برای همین کاربر…"></textarea>' +
      '<div class="row-end"><span class="hint">فقط برای همین کاربر نمایش داده می‌شود.</span><button class="btn btn-primary btn-sm" id="dSend">ارسال</button></div>' +
      '<div class="d-sec">بازخوردهای این کاربر (' + fa(mine.length) + ')</div>' +
      (mine.length ? mine.map(function (t) {
        return '<div class="bubble"><b>' + esc(dateTimeFa(t.createdAt)) + ' · ' + (t.status === 'answered' ? 'پاسخ‌داده' : 'باز') + '</b>' + esc(String(t.message || '')) + '</div>';
      }).join('') : '<div class="empty">بازخوردی ثبت نشده.</div>');
    el('drawer').hidden = false;
    el('dSend').addEventListener('click', function () {
      var txt = el('dMsg').value.trim();
      if (txt.length < 2) { toast('متن پیام خیلی کوتاه است.', 'bad'); return; }
      this.disabled = true;
      db.collection('messages').add({ to: uid, toLabel: label(u), text: txt, createdAt: stamp(), readAt: null, from: 'admin' })
        .then(function () { toast('پیام فرستاده شد.', 'ok'); var d = el('drawer'); if (d) d.hidden = true; loadAll(false); })
        .catch(function () { toast('ارسال ناموفق بود.', 'bad'); var b = el('dSend'); if (b) b.disabled = false; });
    });
  }

  /* ---------- ui ---------- */
  function bindUI() {
    if (uiBound) return;
    uiBound = true;
    el('logoutBtn').addEventListener('click', function () { auth.signOut(); });
    el('refreshBtn').addEventListener('click', function () { loadAll(true); });
    el('tabs').addEventListener('click', function (e) {
      var b = e.target.closest('.tab'); if (!b) return;
      view = b.dataset.view;
      document.querySelectorAll('.tab').forEach(function (t) { t.classList.toggle('active', t === b); });
      document.querySelectorAll('.view').forEach(function (v) { v.classList.toggle('active', v.id === 'view-' + view); });
      if (view === 'art') window.dispatchEvent(new CustomEvent('tiko:admin-art-open'));
    });
    el('userSearch').addEventListener('input', function () { userSearch = this.value; renderUsers(); });
    el('userFilter').addEventListener('change', function () { userFilter = this.value; renderUsers(); });
    el('userSort').addEventListener('change', function () { userSort = this.value; renderUsers(); });
    el('userRows').addEventListener('click', function (e) {
      var b = e.target.closest('[data-user]'); if (b) openDrawer(b.getAttribute('data-user'));
    });
    el('fbFilters').addEventListener('click', function (e) {
      var c = e.target.closest('.chip'); if (!c) return;
      fbFilter = c.dataset.f;
      el('fbFilters').querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('active', x === c); });
      renderFeedback();
    });
    el('fbSearch').addEventListener('input', function () { fbSearch = this.value; renderFeedback(); });
    el('fbList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-thread]'); if (b) openThread(b.getAttribute('data-thread'));
    });
    el('msgText').addEventListener('input', function () { el('msgChars').textContent = fa(this.value.length) + ' / ۱۲۰۰'; });
    el('msgSend').addEventListener('click', sendMessage);
    el('msgLog').addEventListener('click', function (e) {
      var b = e.target.closest('[data-del]'); if (!b) return;
      var parts = b.getAttribute('data-del').split(':');
      if (!window.confirm('این پیام حذف شود؟')) return;
      b.disabled = true;
      db.collection(parts[0] === 'b' ? 'broadcasts' : 'messages').doc(parts[1]).delete()
        .then(function () { toast('پیام حذف شد.', 'ok'); loadAll(false); })
        .catch(function () { toast('حذف ناموفق بود.', 'bad'); b.disabled = false; });
    });
    el('drawer').addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) el('drawer').hidden = true;
    });
  }

  /* ---------- boot ---------- */
  function boot() {
    if (!window.firebase) { el('gateNote').textContent = 'کتابخانهٔ گوگل بارگذاری نشد؛ اتصال اینترنت را بررسی کن.'; return; }
    try {
      if (!firebase.apps.length) firebase.initializeApp(CFG);
      auth = firebase.auth();
      db = firebase.firestore();
    } catch (e) { el('gateNote').textContent = 'راه‌اندازی ناموفق بود.'; return; }

    el('loginBtn').addEventListener('click', login);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { var d = el('drawer'); if (d) d.hidden = true; }
    });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && built) loadAll(false); });

    auth.onAuthStateChanged(function (user) {
      if (!user || user.isAnonymous) { teardown(); showGate(''); return; }
      if (!isAdmin(user)) {
        teardown();
        showGate('این حساب دسترسی مدیریت ندارد: ' + user.email);
        return;
      }
      me = user;
      hideGate();
      buildShell();
      loadAll(true);
      startAuto();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
