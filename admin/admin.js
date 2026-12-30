/* ================================================================
   TIKOCHI — ADMIN PANEL
   قفل دولایه: حساب گوگل + رمز اختصاصی مدیر.
   نشست گوگل ماندگار است؛ روی دستگاه شناخته‌شده فقط رمز خواسته می‌شود.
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
  var APP_NAME = 'tikoAdmin';
  var ADMINS = ['hello.routine@outlook.com', 'mahdimoslem349@gmail.com'];
  var PALETTE = ['#8b5cf6', '#38bdf8', '#22c55e', '#f59e0b', '#ff304d', '#ec4899', '#6366f1', '#14b8a6'];
  var UNLOCK_KEY = 'pd_admin_unlock', FAIL_KEY = 'pd_admin_fails', ITER = 210000;

  var fbApp = null, auth = null, db = null, me = null;
  var built = false, uiBound = false, unlocked = false, passDoc = null;
  var users = [], threads = [], messages = [], broadcasts = [];
  var view = 'overview', fbFilter = 'all', fbSearch = '', activeThread = null;
  var userSearch = '', userFilter = 'all', userSort = 'lastSeen';
  var refreshTimer = null, loading = false, lockTimer = null;

  function el(id) { return document.getElementById(id); }
  function fa(n) { return String(n == null ? '' : n).replace(/[0-9]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[Number(d)]; }); }
  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }
  function ms(v) { return v && v.toMillis ? v.toMillis() : (v && v.seconds ? v.seconds * 1000 : 0); }
  function stamp() { return firebase.firestore.FieldValue.serverTimestamp(); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function dateFa(v) {
    var t = ms(v) || (typeof v === 'number' ? v : 0); if (!t) return '—';
    try { return new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(t)); }
    catch (e) { return new Date(t).toLocaleDateString(); }
  }
  function dateTimeFa(v) {
    var t = ms(v) || (typeof v === 'number' ? v : 0); if (!t) return '—';
    try { return new Intl.DateTimeFormat('fa-IR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(t)); }
    catch (e) { return new Date(t).toLocaleString(); }
  }
  function ago(v) {
    var t = ms(v) || (typeof v === 'number' ? v : 0); if (!t) return '—';
    var s = Math.max(0, Math.floor((Date.now() - t) / 1000));
    if (s < 60) return 'لحظه‌ای پیش';
    if (s < 3600) return fa(Math.floor(s / 60)) + ' دقیقه پیش';
    if (s < 86400) return fa(Math.floor(s / 3600)) + ' ساعت پیش';
    if (s < 2592000) return fa(Math.floor(s / 86400)) + ' روز پیش';
    return dateFa(t);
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
    t.textContent = msg; t.className = 'toast show ' + (kind || '');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.className = 'toast ' + (kind || ''); }, 3400);
  }
  function showError(msg) {
    var box = el('errorBox'); if (!box) return;
    if (!msg) { box.hidden = true; box.textContent = ''; return; }
    box.hidden = false; box.textContent = msg;
  }

  /* ---------- crypto ---------- */
  function b64(bytes) {
    var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }
  function unb64(str) {
    var raw = atob(str), out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  function cryptoOk() { return !!(window.crypto && crypto.subtle && window.isSecureContext && window.TextEncoder); }
  function derive(pass, saltBytes, iter) {
    return crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits'])
      .then(function (k) {
        return crypto.subtle.deriveBits({ name: 'PBKDF2', salt: saltBytes, iterations: iter, hash: 'SHA-256' }, k, 256);
      }).then(function (bits) { return b64(new Uint8Array(bits)); });
  }
  function newSalt() { var b = new Uint8Array(16); crypto.getRandomValues(b); return b64(b); }
  function strength(p) {
    var s = 0;
    if (p.length >= 8) s++;
    if (p.length >= 12) s++;
    if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
    if (/\d/.test(p)) s++;
    if (/[^\w\s]/.test(p)) s++;
    return Math.min(4, s);
  }
  function strengthLabel(n) { return ['خیلی ضعیف', 'ضعیف', 'متوسط', 'خوب', 'قوی'][n]; }
  function fails() { try { return JSON.parse(localStorage.getItem(FAIL_KEY) || '{"n":0,"until":0}'); } catch (e) { return { n: 0, until: 0 }; } }
  function setFails(f) { try { localStorage.setItem(FAIL_KEY, JSON.stringify(f)); } catch (e) {} }
  function lockLeft() { return Math.max(0, Math.ceil((fails().until - Date.now()) / 1000)); }
  function bumpFail() {
    var f = fails(); f.n = (f.n || 0) + 1;
    if (f.n >= 5) { f.until = Date.now() + Math.min(300, 30 * Math.pow(2, f.n - 5)) * 1000; }
    setFails(f);
  }
  function clearFails() { setFails({ n: 0, until: 0 }); }
  function sessionToken() { return me && passDoc ? me.uid + ':' + String(passDoc.hash).slice(0, 16) : ''; }
  function sessionUnlocked() { try { return sessionStorage.getItem(UNLOCK_KEY) === sessionToken(); } catch (e) { return false; } }
  function markUnlocked() { try { sessionStorage.setItem(UNLOCK_KEY, sessionToken()); } catch (e) {} }
  function clearUnlocked() { try { sessionStorage.removeItem(UNLOCK_KEY); } catch (e) {} }

  /* ---------- firebase ---------- */
  function getApp() {
    if (fbApp) return fbApp;
    var found = firebase.apps.filter(function (a) { return a.name === APP_NAME; })[0];
    fbApp = found || firebase.initializeApp(CFG, APP_NAME);
    return fbApp;
  }
  function getAuth() { if (!auth) auth = getApp().auth(); return auth; }
  function getDb() { if (!db) db = getApp().firestore(); return db; }

  /* ---------- mount ---------- */
  function ensureMount(id, tag, cls) {
    var n = el(id);
    if (!n) {
      n = document.createElement(tag || 'div');
      n.id = id;
      if (cls) n.className = cls;
      document.body.appendChild(n);
    }
    return n;
  }
  function removeLegacy() {
    ['shell', 'drawer', 'gate'].forEach(function (id) {
      var n = el(id);
      if (n && id !== 'gate') n.remove();
    });
  }

  /* ---------- lock screen ---------- */
  function gateNode() {
    var g = el('gate');
    if (!g) {
      g = document.createElement('section');
      g.id = 'gate'; g.className = 'gate';
      document.body.insertBefore(g, document.body.firstChild.nextSibling || null);
    }
    return g;
  }
  function lockShell(inner, step) {
    var g = gateNode();
    g.hidden = false; g.style.display = '';
    var googleOk = isAdmin(me);
    g.innerHTML =
      '<div class="gate-card lock-card">' +
        '<div class="gate-mark lock-mark"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 3.5v6c0 5.2-3.4 9.4-8 10.5-4.6-1.1-8-5.3-8-10.5v-6L12 3Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 12.5l2.2 2.2L15.5 10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></div>' +
        '<h1>پنل مدیریت تیکوچی</h1>' +
        '<div class="lock-steps">' +
          '<span class="lstep' + (googleOk ? ' done' : (step === 'google' ? ' now' : '')) + '">۱ · حساب گوگل</span>' +
          '<span class="lstep' + (step === 'create' || step === 'unlock' ? (unlocked ? ' done' : ' now') : '') + '">۲ · رمز مدیر</span>' +
        '</div>' +
        inner +
        '<a class="gate-back" href="/">بازگشت به سایت</a>' +
      '</div>';
    return g;
  }
  function stepGoogle(note) {
    unlocked = false;
    lockShell(
      '<p class="lock-lead">این دستگاه هنوز حساب مدیر را نمی‌شناسد. یک‌بار با گوگل وارد شو و رمز مدیر را تأیید کن؛ دفعه‌های بعد فقط رمز خواسته می‌شود.</p>' +
      '<button id="loginBtn" class="btn btn-primary btn-lg lock-btn">ورود با گوگل</button>' +
      '<p class="gate-note">' + esc(note || '') + '</p>', 'google');
    el('loginBtn').addEventListener('click', login);
  }
  function stepDenied(email) {
    unlocked = false;
    lockShell(
      '<p class="lock-lead">این حساب دسترسی مدیریت ندارد.</p>' +
      '<div class="lock-denied">' + esc(email || 'بدون ایمیل') + '</div>' +
      '<button id="switchBtn" class="btn btn-ghost lock-btn">ورود با حساب دیگر</button>', 'google');
    el('switchBtn').addEventListener('click', function () { getAuth().signOut().then(function () { stepGoogle(''); }); });
  }
  function stepCreate() {
    lockShell(
      '<p class="lock-lead">برای این پنل یک رمز اختصاصی بساز. این رمز جدا از رمز گوگل است و فقط هش‌شده روی سرور ذخیره می‌شود.</p>' +
      '<label class="lock-field"><span>رمز تازه</span>' +
        '<div class="lock-input"><input id="p1" type="password" autocomplete="new-password" placeholder="حداقل ۸ نویسه"><button type="button" class="eye" data-eye="p1" aria-label="نمایش">👁</button></div></label>' +
      '<div class="meter"><i id="meterBar"></i></div><p class="meter-label" id="meterLabel">قدرت رمز</p>' +
      '<label class="lock-field"><span>تکرار رمز</span>' +
        '<div class="lock-input"><input id="p2" type="password" autocomplete="new-password" placeholder="دوباره بنویس"><button type="button" class="eye" data-eye="p2" aria-label="نمایش">👁</button></div></label>' +
      '<button id="setBtn" class="btn btn-primary btn-lg lock-btn">ثبت رمز و ورود</button>' +
      '<p class="gate-note" id="lockNote"></p>', 'create');
    wireEyes();
    var p1 = el('p1'), p2 = el('p2');
    function paint() {
      var s = strength(p1.value);
      el('meterBar').style.width = (s * 25) + '%';
      el('meterBar').className = 'm' + s;
      el('meterLabel').textContent = p1.value ? strengthLabel(s) : 'قدرت رمز';
    }
    p1.addEventListener('input', paint); paint();
    function submit() {
      var a = p1.value, b = p2.value;
      if (a.length < 8) { el('lockNote').textContent = 'رمز باید حداقل ۸ نویسه باشد.'; shake(); return; }
      if (strength(a) < 2) { el('lockNote').textContent = 'رمز خیلی ساده است؛ عدد یا حرف بزرگ هم اضافه کن.'; shake(); return; }
      if (a !== b) { el('lockNote').textContent = 'دو رمز یکسان نیستند.'; shake(); return; }
      var btn = el('setBtn'); btn.disabled = true; el('lockNote').textContent = 'در حال ساخت…';
      var salt = newSalt();
      derive(a, unb64(salt), ITER).then(function (hash) {
        return getDb().collection('adminSecurity').doc('pass').set({ salt: salt, hash: hash, iter: ITER, updatedAt: Date.now(), by: me.email });
      }).then(function () {
        return loadPass();
      }).then(function () {
        clearFails(); markUnlocked(); unlocked = true; enterPanel();
        toast('رمز مدیر ثبت شد.', 'ok');
      }).catch(function () {
        btn.disabled = false;
        el('lockNote').textContent = 'ثبت نشد؛ قوانین فایربیس یا اتصال را بررسی کن.';
        shake();
      });
    }
    el('setBtn').addEventListener('click', submit);
    p2.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    setTimeout(function () { p1.focus(); }, 40);
  }
  function stepUnlock() {
    var left = lockLeft();
    lockShell(
      '<p class="lock-lead">حساب گوگل روی این دستگاه شناخته شده است. فقط رمز مدیر را وارد کن.</p>' +
      '<div class="lock-who">' + esc(me.email) + '</div>' +
      '<label class="lock-field"><span>رمز مدیر</span>' +
        '<div class="lock-input"><input id="pw" type="password" autocomplete="current-password" placeholder="رمز مدیر"><button type="button" class="eye" data-eye="pw" aria-label="نمایش">👁</button></div></label>' +
      '<button id="unlockBtn" class="btn btn-primary btn-lg lock-btn"' + (left ? ' disabled' : '') + '>باز کردن پنل</button>' +
      '<p class="gate-note" id="lockNote">' + (left ? 'تلاش زیاد؛ ' + fa(left) + ' ثانیه صبر کن.' : '') + '</p>' +
      '<button id="switchBtn" class="btn btn-ghost btn-sm lock-alt">ورود با حساب دیگر</button>', 'unlock');
    wireEyes();
    var pw = el('pw');
    function submit() {
      if (lockLeft()) { tickLock(); return; }
      var val = pw.value;
      if (!val) { el('lockNote').textContent = 'رمز را بنویس.'; shake(); return; }
      var btn = el('unlockBtn'); btn.disabled = true; el('lockNote').textContent = 'در حال بررسی…';
      derive(val, unb64(passDoc.salt), Number(passDoc.iter) || ITER).then(function (hash) {
        if (hash !== passDoc.hash) {
          bumpFail();
          btn.disabled = false; pw.value = '';
          var l = lockLeft();
          el('lockNote').textContent = l ? 'رمز نادرست؛ ' + fa(l) + ' ثانیه قفل شد.' : 'رمز نادرست است.';
          shake(); tickLock(); return;
        }
        clearFails(); markUnlocked(); unlocked = true; enterPanel();
      }).catch(function () {
        btn.disabled = false; el('lockNote').textContent = 'بررسی ممکن نشد.'; shake();
      });
    }
    el('unlockBtn').addEventListener('click', submit);
    pw.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    el('switchBtn').addEventListener('click', function () { clearUnlocked(); getAuth().signOut().then(function () { stepGoogle(''); }); });
    setTimeout(function () { pw.focus(); }, 40);
    tickLock();
  }
  function tickLock() {
    clearInterval(lockTimer);
    var btn = el('unlockBtn'), note = el('lockNote');
    if (!btn) return;
    function paint() {
      var l = lockLeft();
      if (l) { btn.disabled = true; if (note) note.textContent = 'تلاش زیاد؛ ' + fa(l) + ' ثانیه صبر کن.'; }
      else { btn.disabled = false; if (note && /صبر کن/.test(note.textContent)) note.textContent = ''; clearInterval(lockTimer); }
    }
    paint();
    if (lockLeft()) lockTimer = setInterval(paint, 1000);
  }
  function wireEyes() {
    document.querySelectorAll('[data-eye]').forEach(function (b) {
      b.addEventListener('click', function () {
        var i = el(b.getAttribute('data-eye')); if (!i) return;
        i.type = i.type === 'password' ? 'text' : 'password';
        b.classList.toggle('on', i.type === 'text');
        i.focus();
      });
    });
  }
  function shake() {
    var c = document.querySelector('.lock-card'); if (!c) return;
    c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake');
  }
  function stepBusy(text) {
    lockShell('<p class="lock-lead">' + esc(text) + '</p><div class="lock-spin"><span class="spin"></span></div>', 'google');
  }

  /* ---------- panel ---------- */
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
          '<button class="tab" data-view="security">امنیت</button>' +
        '</nav>' +
        '<div class="top-actions">' +
          '<span class="who" id="who"></span>' +
          '<button class="btn btn-ghost btn-sm" id="refreshBtn">تازه‌سازی</button>' +
          '<button class="btn btn-ghost btn-sm" id="lockBtn">قفل</button>' +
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
            '<article class="card"><div class="card-head"><h2>فرستادن پیام</h2></div>' +
              '<label class="lbl" for="msgTarget">گیرنده</label><select id="msgTarget" class="input"><option value="all">همهٔ کاربرها (اطلاعیه)</option></select>' +
              '<label class="lbl" for="msgText">متن پیام</label><textarea id="msgText" class="input" rows="5" maxlength="1200" placeholder="مثلاً: نسخهٔ جدید منتشر شد."></textarea>' +
              '<div class="row-end"><span class="hint" id="msgChars">۰ / ۱۲۰۰</span><button id="msgSend" class="btn btn-primary">ارسال پیام</button></div></article>' +
            '<article class="card"><div class="card-head"><h2>پیام‌های فرستاده‌شده</h2><span class="hint" id="msgCount"></span></div><div id="msgLog" class="list"></div></article>' +
          '</div>' +
        '</section>' +
        '<section class="view" id="view-art"><div id="artRoot"><div class="empty">در حال آماده‌سازی…</div></div></section>' +
        '<section class="view" id="view-security"><div id="secRoot"></div></section>' +
      '</main>' +
    '</div>' +
    '<aside id="drawer" class="drawer" hidden><div class="drawer-scrim" data-close="1"></div><div class="drawer-panel"><button class="drawer-close" data-close="1" aria-label="بستن">✕</button><div id="drawerBody"></div></div></aside>';
  }
  function enterPanel() {
    var g = el('gate'); if (g) { g.hidden = true; g.style.display = 'none'; g.innerHTML = ''; }
    removeLegacy();
    var app = ensureMount('app');
    if (!built) { app.innerHTML = shellHTML(); built = true; uiBound = false; bindUI(); }
    el('who').textContent = me.email;
    renderSecurity();
    loadAll(true);
    startAuto();
    window.dispatchEvent(new CustomEvent('tiko:admin-ready'));
  }
  function teardown() {
    stopAuto();
    var app = el('app'); if (app) app.innerHTML = '';
    built = false; uiBound = false; unlocked = false; passDoc = null;
    users = []; threads = []; messages = []; broadcasts = []; activeThread = null;
    window.dispatchEvent(new CustomEvent('tiko:admin-closed'));
  }
  function login() {
    var btn = el('loginBtn'); if (btn) btn.disabled = true;
    var provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    getAuth().signInWithPopup(provider).catch(function (err) {
      var code = err && err.code;
      if (btn) btn.disabled = false;
      if (code === 'auth/unauthorized-domain') stepGoogle('این دامنه در Firebase مجاز نیست؛ آن را در Authorized domains اضافه کن.');
      else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') stepGoogle('');
      else getAuth().signInWithRedirect(provider);
    });
  }
  function loadPass() {
    return getDb().collection('adminSecurity').doc('pass').get().then(function (snap) {
      passDoc = snap.exists ? snap.data() : null;
      return passDoc;
    });
  }

  /* ---------- security tab ---------- */
  function renderSecurity() {
    var root = el('secRoot'); if (!root) return;
    root.innerHTML =
      '<div class="grid-2">' +
        '<article class="card"><div class="card-head"><h2>رمز مدیر</h2><span class="hint">آخرین تغییر: ' + esc(dateFa(passDoc && passDoc.updatedAt)) + '</span></div>' +
          '<p class="hint" style="margin-bottom:12px">این رمز جدا از حساب گوگل است. روی دستگاه تازه هر دو خواسته می‌شود؛ روی این دستگاه فقط همین رمز.</p>' +
          '<label class="lbl" for="secOld">رمز فعلی</label><input id="secOld" type="password" class="input" autocomplete="current-password">' +
          '<label class="lbl" for="secNew">رمز تازه</label><input id="secNew" type="password" class="input" autocomplete="new-password">' +
          '<div class="meter" style="margin-top:8px"><i id="secMeter"></i></div><p class="hint" id="secMeterLabel">قدرت رمز</p>' +
          '<label class="lbl" for="secNew2">تکرار رمز تازه</label><input id="secNew2" type="password" class="input" autocomplete="new-password">' +
          '<div class="row-end"><span class="hint" id="secNote"></span><button class="btn btn-primary" id="secSave">تغییر رمز</button></div>' +
        '</article>' +
        '<article class="card"><div class="card-head"><h2>این دستگاه</h2></div>' +
          '<div class="d-grid" style="margin-bottom:14px">' +
            '<div class="d-box"><b>' + esc(me.email.split('@')[0]) + '</b><span>حساب مدیر</span></div>' +
            '<div class="d-box"><b>باز</b><span>وضعیت قفل</span></div>' +
          '</div>' +
          '<p class="hint" style="margin-bottom:12px">نشست گوگل روی همین مرورگر می‌ماند. با «قفل» فقط رمز دوباره خواسته می‌شود؛ با «خروج کامل» حساب هم خارج می‌شود.</p>' +
          '<div class="row-end"><button class="btn btn-ghost" id="secLock">قفل کردن این دستگاه</button><button class="btn btn-danger" id="secOut">خروج کامل</button></div>' +
        '</article>' +
      '</div>';
    var n = el('secNew');
    n.addEventListener('input', function () {
      var s = strength(n.value);
      el('secMeter').style.width = (s * 25) + '%';
      el('secMeter').className = 'm' + s;
      el('secMeterLabel').textContent = n.value ? strengthLabel(s) : 'قدرت رمز';
    });
    el('secLock').addEventListener('click', doLock);
    el('secOut').addEventListener('click', doLogout);
    el('secSave').addEventListener('click', function () {
      var oldp = el('secOld').value, a = el('secNew').value, b = el('secNew2').value;
      var note = el('secNote');
      if (!oldp) { note.textContent = 'رمز فعلی را بنویس.'; return; }
      if (a.length < 8 || strength(a) < 2) { note.textContent = 'رمز تازه ضعیف است.'; return; }
      if (a !== b) { note.textContent = 'تکرار رمز یکسان نیست.'; return; }
      var btn = this; btn.disabled = true; note.textContent = 'در حال بررسی…';
      derive(oldp, unb64(passDoc.salt), Number(passDoc.iter) || ITER).then(function (h) {
        if (h !== passDoc.hash) throw new Error('bad');
        var salt = newSalt();
        return derive(a, unb64(salt), ITER).then(function (hash) {
          return getDb().collection('adminSecurity').doc('pass').set({ salt: salt, hash: hash, iter: ITER, updatedAt: Date.now(), by: me.email });
        });
      }).then(loadPass).then(function () {
        markUnlocked();
        el('secOld').value = ''; el('secNew').value = ''; el('secNew2').value = '';
        el('secMeter').style.width = '0%'; el('secMeterLabel').textContent = 'قدرت رمز';
        note.textContent = ''; btn.disabled = false;
        renderSecurity(); toast('رمز مدیر عوض شد.', 'ok');
      }).catch(function (e) {
        btn.disabled = false;
        note.textContent = e && e.message === 'bad' ? 'رمز فعلی نادرست است.' : 'تغییر رمز انجام نشد.';
      });
    });
  }
  function doLock() { clearUnlocked(); teardown(); stepUnlock(); }
  function doLogout() { clearUnlocked(); teardown(); getAuth().signOut().then(function () { stepGoogle(''); }); }

  /* ---------- data ---------- */
  function loadAll(manual) {
    if (loading || !built || !unlocked) return;
    loading = true;
    el('loader').hidden = false; showError('');
    var d = getDb();
    Promise.all([
      d.collection('users').limit(1000).get().catch(function () { return { docs: [] }; }),
      d.collection('threads').limit(300).get().catch(function () { return { docs: [] }; }),
      d.collection('messages').limit(200).get().catch(function () { return { docs: [] }; }),
      d.collection('broadcasts').limit(100).get().catch(function () { return { docs: [] }; })
    ]).then(function (res) {
      users = res[0].docs.map(function (x) { return Object.assign({ id: x.id }, x.data()); });
      threads = res[1].docs.map(function (x) { return Object.assign({ id: x.id }, x.data()); })
        .sort(function (a, b) { return ms(b.lastActivityAt || b.createdAt) - ms(a.lastActivityAt || a.createdAt); });
      messages = res[2].docs.map(function (x) { return Object.assign({ id: x.id }, x.data()); })
        .sort(function (a, b) { return ms(b.createdAt) - ms(a.createdAt); });
      broadcasts = res[3].docs.map(function (x) { return Object.assign({ id: x.id }, x.data()); })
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
  function startAuto() { stopAuto(); refreshTimer = setInterval(function () { if (!document.hidden && built && unlocked) loadAll(false); }, 90000); }
  function stopAuto() { if (refreshTimer) clearInterval(refreshTimer); refreshTimer = null; }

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
    var avg = users.length ? users.reduce(function (s, u) { return s + (Number(u.level) || 1); }, 0) / users.length : 0;
    var open = threads.filter(function (t) { return t.status !== 'answered'; }).length;
    var cards = [
      { v: fa(users.length), l: 'کل کاربرها', s: fa(week) + ' نفر در ۷ روز اخیر', c1: '#8b5cf6', c2: '#6366f1' },
      { v: fa(today), l: 'فعال امروز', s: 'بر پایهٔ آخرین بازدید', c1: '#38bdf8', c2: '#22d3ee' },
      { v: shortDur(totalSec), l: 'مجموع زمان حضور', s: 'فقط حضور در سایت', c1: '#22c55e', c2: '#14b8a6' },
      { v: fa(avg.toFixed(1)), l: 'میانگین سطح', s: fa(users.filter(function (u) { return (Number(u.level) || 1) >= 3; }).length) + ' نفر سطح ۳ به بالا', c1: '#f59e0b', c2: '#ff6038' },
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
      days.push({ key: dayKey(d.getTime()), label: fa(d.getDate()), v: 0, title: dateFa(d.getTime()) });
    }
    var map = {}; days.forEach(function (d) { map[d.key] = d; });
    users.forEach(function (u) { var t = ms(u.firstSeen); if (t && map[dayKey(t)]) map[dayKey(t)].v++; });
    el('signupHint').textContent = fa(days.reduce(function (s, d) { return s + d.v; }, 0)) + ' کاربر تازه';
    bars(el('signupChart'), days);
  }
  function renderLevelChart() {
    var b = {};
    users.forEach(function (u) { var lv = Math.max(1, Number(u.level) || 1); var k = lv >= 8 ? '۸+' : fa(lv); b[k] = (b[k] || 0) + 1; });
    var order = ['۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸+'];
    bars(el('levelChart'), order.filter(function (k) { return b[k]; }).map(function (k) { return { label: k, v: b[k], title: 'سطح ' + k }; }),
      function (i) { return PALETTE[i % PALETTE.length]; });
  }
  function renderTopUsers() {
    var top = users.slice().sort(function (a, b) { return (Number(b.totalSeconds) || 0) - (Number(a.totalSeconds) || 0); }).slice(0, 6);
    el('topUsers').innerHTML = top.length ? top.map(function (u) {
      return '<div class="mini-row"><span class="avatar">' + esc(initial(u)) + '</span><span class="nm">' + esc(label(u)) + '</span>' +
        '<span class="tag lv">سطح ' + fa(Number(u.level) || 1) + '</span><span class="vl">' + shortDur(u.totalSeconds) + '</span></div>';
    }).join('') : '<div class="empty">هنوز کاربری ثبت نشده.</div>';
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
      return '<tr><td><div class="u-cell"><span class="avatar">' + esc(initial(u)) + '</span><div><div class="u-name">' + esc(label(u)) + '</div><div class="u-sub">' + esc(u.email || u.id) + '</div></div></div></td>' +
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
    activeThread = id; renderFeedback();
    var t = threads.filter(function (x) { return x.id === id; })[0]; if (!t) return;
    var who = t.displayName || t.userEmail || 'کاربر مهمان';
    el('fbDetail').innerHTML =
      '<div class="card-head"><h2>' + esc(who) + '</h2><span class="hint">' + esc(t.userEmail || t.userId || '') + '</span></div>' +
      '<div class="bubble"><b>' + esc(dateTimeFa(t.createdAt)) + '</b>' + esc(String(t.message || '')) + '</div>' +
      '<div id="replyList"></div>' +
      '<label class="lbl" for="replyText">پاسخ شما</label><textarea id="replyText" class="input" rows="3" maxlength="2000" placeholder="پاسخ را بنویس…"></textarea>' +
      '<div class="row-end"><span class="hint">پاسخ داخل سایت به کاربر نشان داده می‌شود.</span><button class="btn btn-primary" id="replySend">ارسال پاسخ</button></div>';
    getDb().collection('threads').doc(id).collection('replies').orderBy('createdAt', 'asc').limit(100).get()
      .then(function (snap) {
        var rl = el('replyList'); if (!rl) return;
        rl.innerHTML = snap.docs.map(function (x) {
          var r = x.data();
          return '<div class="bubble' + (r.author === 'admin' ? ' me' : '') + '"><b>' + (r.author === 'admin' ? 'شما' : 'کاربر') + ' · ' + esc(dateTimeFa(r.createdAt)) + '</b>' + esc(String(r.text || '')) + '</div>';
        }).join('');
      }).catch(function () {});
    if (t.unreadAdmin) getDb().collection('threads').doc(id).set({ unreadAdmin: false }, { merge: true }).then(function () { t.unreadAdmin = false; renderFeedback(); }).catch(function () {});
    el('replySend').addEventListener('click', function () {
      var txt = el('replyText').value.trim();
      if (txt.length < 2) { toast('متن پاسخ خیلی کوتاه است.', 'bad'); return; }
      var btn = this; btn.disabled = true;
      var ref = getDb().collection('threads').doc(id);
      ref.collection('replies').add({ author: 'admin', text: txt, createdAt: stamp() })
        .then(function () { return ref.set({ status: 'answered', unreadUser: true, unreadAdmin: false, lastActivityAt: stamp() }, { merge: true }); })
        .then(function () { return getDb().collection('messages').add({ to: t.userId, toLabel: who, text: 'پاسخ پیام شما: ' + txt, createdAt: stamp(), readAt: null, from: 'admin' }).catch(function () {}); })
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
    if (target === 'all') job = getDb().collection('broadcasts').add({ text: text, createdAt: stamp(), author: me.email });
    else {
      var u = users.filter(function (x) { return x.id === target; })[0];
      job = getDb().collection('messages').add({ to: target, toLabel: u ? label(u) : target, text: text, createdAt: stamp(), readAt: null, from: 'admin' });
    }
    job.then(function () {
      el('msgText').value = ''; el('msgChars').textContent = '۰ / ۱۲۰۰';
      toast(target === 'all' ? 'اطلاعیه برای همه فرستاده شد.' : 'پیام برای کاربر فرستاده شد.', 'ok');
      loadAll(false);
    }).catch(function () { toast('ارسال ناموفق بود.', 'bad'); }).then(function () { btn.disabled = false; });
  }
  function openDrawer(uid) {
    var u = users.filter(function (x) { return x.id === uid; })[0]; if (!u) return;
    var mine = threads.filter(function (t) { return t.userId === uid; });
    el('drawerBody').innerHTML =
      '<div class="d-head"><span class="avatar">' + esc(initial(u)) + '</span><div><div class="d-name">' + esc(label(u)) + '</div><div class="d-sub">' + esc(u.email || u.id) + '</div></div></div>' +
      '<div class="d-grid">' +
        '<div class="d-box"><b>' + fa(Number(u.level) || 1) + '</b><span>سطح</span></div>' +
        '<div class="d-box"><b>' + fa(Number(u.points) || 0) + '</b><span>امتیاز</span></div>' +
        '<div class="d-box"><b>' + shortDur(u.totalSeconds) + '</b><span>زمان حضور</span></div>' +
        '<div class="d-box"><b>' + fa(Number(u.sessions) || 0) + '</b><span>نشست‌ها</span></div>' +
        '<div class="d-box"><b>' + fa(Number(u.bestStreak) || 0) + '</b><span>بهترین استریک</span></div>' +
        '<div class="d-box"><b>' + deviceFa(u.device) + '</b><span>دستگاه</span></div></div>' +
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
      getDb().collection('messages').add({ to: uid, toLabel: label(u), text: txt, createdAt: stamp(), readAt: null, from: 'admin' })
        .then(function () { toast('پیام فرستاده شد.', 'ok'); var d = el('drawer'); if (d) d.hidden = true; loadAll(false); })
        .catch(function () { toast('ارسال ناموفق بود.', 'bad'); var b = el('dSend'); if (b) b.disabled = false; });
    });
  }

  function bindUI() {
    if (uiBound) return;
    uiBound = true;
    el('logoutBtn').addEventListener('click', doLogout);
    el('lockBtn').addEventListener('click', doLock);
    el('refreshBtn').addEventListener('click', function () { loadAll(true); });
    el('tabs').addEventListener('click', function (e) {
      var b = e.target.closest('.tab'); if (!b) return;
      view = b.dataset.view;
      document.querySelectorAll('.tab').forEach(function (t) { t.classList.toggle('active', t === b); });
      document.querySelectorAll('.view').forEach(function (v) { v.classList.toggle('active', v.id === 'view-' + view); });
      if (view === 'art') window.dispatchEvent(new CustomEvent('tiko:admin-art-open'));
      if (view === 'security') renderSecurity();
    });
    el('userSearch').addEventListener('input', function () { userSearch = this.value; renderUsers(); });
    el('userFilter').addEventListener('change', function () { userFilter = this.value; renderUsers(); });
    el('userSort').addEventListener('change', function () { userSort = this.value; renderUsers(); });
    el('userRows').addEventListener('click', function (e) { var b = e.target.closest('[data-user]'); if (b) openDrawer(b.getAttribute('data-user')); });
    el('fbFilters').addEventListener('click', function (e) {
      var c = e.target.closest('.chip'); if (!c) return;
      fbFilter = c.dataset.f;
      el('fbFilters').querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('active', x === c); });
      renderFeedback();
    });
    el('fbSearch').addEventListener('input', function () { fbSearch = this.value; renderFeedback(); });
    el('fbList').addEventListener('click', function (e) { var b = e.target.closest('[data-thread]'); if (b) openThread(b.getAttribute('data-thread')); });
    el('msgText').addEventListener('input', function () { el('msgChars').textContent = fa(this.value.length) + ' / ۱۲۰۰'; });
    el('msgSend').addEventListener('click', sendMessage);
    el('msgLog').addEventListener('click', function (e) {
      var b = e.target.closest('[data-del]'); if (!b) return;
      var parts = b.getAttribute('data-del').split(':');
      if (!window.confirm('این پیام حذف شود؟')) return;
      b.disabled = true;
      getDb().collection(parts[0] === 'b' ? 'broadcasts' : 'messages').doc(parts[1]).delete()
        .then(function () { toast('پیام حذف شد.', 'ok'); loadAll(false); })
        .catch(function () { toast('حذف ناموفق بود.', 'bad'); b.disabled = false; });
    });
    el('drawer').addEventListener('click', function (e) { if (e.target.closest('[data-close]')) el('drawer').hidden = true; });
  }

  /* ---------- boot ---------- */
  function handleAuth(user) {
    if (!user || user.isAnonymous) { teardown(); stepGoogle(''); return; }
    if (!isAdmin(user)) { teardown(); stepDenied(user.email); return; }
    me = user;
    if (!cryptoOk()) { teardown(); stepGoogle('این مرورگر رمزنگاری امن ندارد؛ پنل روی آدرس https باز شود.'); return; }
    stepBusy('در حال بررسی قفل مدیر…');
    loadPass().then(function (p) {
      if (!p || !p.hash || !p.salt) { stepCreate(); return; }
      if (sessionUnlocked()) { unlocked = true; enterPanel(); return; }
      stepUnlock();
    }).catch(function () {
      teardown();
      stepGoogle('خواندن قفل مدیر ممکن نشد؛ قوانین فایربیس را بررسی کن.');
    });
  }
  function boot() {
    if (!window.firebase) { setTimeout(boot, 700); return; }
    try {
      getAuth().setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(function () {});
    } catch (e) {}
    ensureMount('app');
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var d = el('drawer'); if (d) d.hidden = true; } });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && built && unlocked) loadAll(false); });
    getAuth().onAuthStateChanged(handleAuth);
  }

  window.TikoAdmin = {
    db: getDb, auth: getAuth, app: getApp,
    isAdmin: function () { return isAdmin(me); },
    unlocked: function () { return unlocked && built; },
    email: function () { return me ? me.email : ''; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
