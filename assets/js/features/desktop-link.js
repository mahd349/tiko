/**
 * TikoChi Desktop Link v2
 * یک مودال کوچک: دانلود برنامه + کد اتصال + حالت آفلاین.
 */
(function () {
  'use strict';

  var ROW = 'tikoDesktopRow';
  var CODE_KEY = 'pd_desktop_code';
  var LAST_KEY = 'pd_desktop_last';
  var SIG_KEY = 'pd_desktop_sig';
  var DB = 'tikochi-desktop', STORE = 'handles';
  var EXE = '/downloads/TikoWidget-win.zip';

  var CFG = {
    apiKey: 'AIzaSyCWvWs37fGaX1WvcFMB2vtuB74gQoL3Uq8',
    authDomain: 'tiko-76324.firebaseapp.com',
    projectId: 'tiko-76324',
    storageBucket: 'tiko-76324.firebasestorage.app',
    messagingSenderId: '479329809396',
    appId: '1:479329809396:web:f116826b130704d79bbfa1'
  };

  var handle = null, writing = false;

  function L(fa, en) { return window.I18N && window.I18N.lang === 'en' ? en : fa; }
  function toast(m, t, o) { if (window.UI && window.UI.toast) window.UI.toast(m, t, o); }
  function esc(s) { return window.Utils && window.Utils.escapeHtml ? window.Utils.escapeHtml(s) : String(s == null ? '' : s); }
  function icon(n, s) { return window.Icons && window.Icons.svg ? window.Icons.svg(n, s || 16) : ''; }
  function code() { try { return localStorage.getItem(CODE_KEY) || ''; } catch (e) { return ''; } }
  function setCode(v) { try { if (v) localStorage.setItem(CODE_KEY, v); else localStorage.removeItem(CODE_KEY); } catch (e) {} }
  function last() { try { return Number(localStorage.getItem(LAST_KEY) || 0); } catch (e) { return 0; } }
  function setLast(t) { try { localStorage.setItem(LAST_KEY, String(t)); } catch (e) {} }
  function sig() { try { return localStorage.getItem(SIG_KEY) || ''; } catch (e) { return ''; } }
  function setSig(s) { try { localStorage.setItem(SIG_KEY, s); } catch (e) {} }

  function fs() {
    if (!window.firebase) return null;
    try {
      if (!firebase.apps.length) firebase.initializeApp(CFG);
      return firebase.firestore();
    } catch (e) { return null; }
  }
  function identity() {
    var a = firebase.auth();
    if (a.currentUser) return Promise.resolve(a.currentUser);
    return a.signInAnonymously().then(function (r) { return r.user; }).catch(function () { return null; });
  }
  function newCode() {
    var b = new Uint8Array(16);
    (window.crypto || window.msCrypto).getRandomValues(b);
    return Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  }
  function state() {
    var d = window.TikoWidget && window.TikoWidget.getData ? window.TikoWidget.getData() : {};
    var lv = 0;
    try { if (window.Game && window.Game.derive) lv = window.Game.derive().level || 0; } catch (e) {}
    var N = window.TikoWidgetNotifications;
    var np = N ? N.loadPrefs() : { time: '20:00' };
    return {
      summary: {
        remaining: d.remaining || 0, total: d.total || 0,
        currentStreak: d.currentStreak || 0, bestStreak: d.bestStreak || 0, allDone: !!d.allDone,
        nextName: d.next ? String(d.next.name).slice(0, 120) : ''
      },
      level: lv, time: np.time || '20:00', updatedAt: Date.now()
    };
  }
  function signature(s) {
    return [s.summary.remaining, s.summary.total, s.summary.currentStreak, s.summary.nextName, s.level, s.time].join('|');
  }

  function idb() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(STORE); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function saveHandle(h) {
    return idb().then(function (db) {
      return new Promise(function (res) {
        var t = db.transaction(STORE, 'readwrite');
        t.objectStore(STORE).put(h, 'dir');
        t.oncomplete = res; t.onerror = res;
      });
    }).catch(function () {});
  }
  function loadHandle() {
    return idb().then(function (db) {
      return new Promise(function (res) {
        var t = db.transaction(STORE, 'readonly');
        var q = t.objectStore(STORE).get('dir');
        q.onsuccess = function () { res(q.result || null); };
        q.onerror = function () { res(null); };
      });
    }).catch(function () { return null; });
  }
  function clearHandle() {
    return idb().then(function (db) {
      return new Promise(function (res) {
        var t = db.transaction(STORE, 'readwrite');
        t.objectStore(STORE).delete('dir');
        t.oncomplete = res; t.onerror = res;
      });
    }).catch(function () {});
  }
  function writeFile(s) {
    if (!handle) return Promise.resolve(false);
    return handle.getFileHandle('tiko-state.json', { create: true })
      .then(function (fh) { return fh.createWritable(); })
      .then(function (w) { return w.write(JSON.stringify(s)).then(function () { return w.close(); }); })
      .then(function () { return true; })
      .catch(function () { return false; });
  }
  function publishCloud(s) {
    var c = code(), db = fs();
    if (!c || !db) return Promise.resolve(false);
    return identity().then(function (u) {
      if (!u) return false;
      return db.collection('desktopLinks').doc(c).set({
        uid: u.uid, summary: s.summary, level: s.level, time: s.time,
        updatedAt: s.updatedAt, enabled: true
      }, { merge: true }).then(function () { return true; }).catch(function () { return false; });
    });
  }
  function push(force) {
    if (writing) return;
    if (!code() && !handle) return;
    var s = state(), sg = signature(s), now = Date.now();
    if (!force && sg === sig() && now - last() < 12 * 3600 * 1000) return;
    if (!force && now - last() < 10 * 60 * 1000) return;
    writing = true;
    Promise.all([publishCloud(s), writeFile(s)]).then(function () {
      setLast(now); setSig(sg); writing = false;
    }).catch(function () { writing = false; });
  }

  function pickFolder() {
    if (!window.showDirectoryPicker) {
      toast(L('این مرورگر فایل محلی نمی‌نویسد؛ از کد اتصال استفاده کن.', 'This browser cannot write local files; use the code.'), 'info', { duration: 5000 });
      return;
    }
    window.showDirectoryPicker({ mode: 'readwrite' }).then(function (h) {
      handle = h;
      return saveHandle(h);
    }).then(function () {
      push(true);
      toast(L('پوشه وصل شد.', 'Folder linked.'), 'success', { duration: 3000 });
      openModal();
    }).catch(function () {});
  }
  function makeCode() {
    setCode(newCode());
    push(true);
    openModal();
  }
  function disconnect() {
    var c = code(), db = fs();
    var job = Promise.resolve();
    if (c && db) {
      job = identity().then(function (u) {
        if (!u) return;
        return db.collection('desktopLinks').doc(c).delete().catch(function () {});
      });
    }
    job.then(function () {
      setCode(''); handle = null; clearHandle(); openModal();
      toast(L('قطع شد.', 'Disconnected.'), 'info', { duration: 2500 });
    });
  }

  function modalHTML() {
    var c = code();
    return '' +
      '<a class="btn btn-primary" href="' + EXE + '" download style="width:100%;margin-bottom:12px">' +
        icon('save', 16) + ' ' + L('دانلود فایل زیپ (ویندوز)', 'Download ZIP (Windows)') + '</a>' +
      (c
        ? '<div class="modal-item" style="display:block">' +
            '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">' +
              '<code style="flex:1;min-width:0;direction:ltr;font-size:12px;padding:9px 11px;border-radius:10px;background:var(--surface-2);border:1px solid var(--border);overflow-wrap:anywhere">' + esc(c) + '</code>' +
              '<button class="btn btn-ghost btn-sm" id="tdCopy">' + L('کپی کد', 'Copy') + '</button>' +
            '</div></div>'
        : '<button class="btn btn-ghost" id="tdMake" style="width:100%;margin-bottom:12px">' + L('ساخت کد اتصال', 'Create pairing code') + '</button>') +
      '<ol style="padding-inline-start:18px;list-style:decimal;display:grid;gap:6px;font-size:13px;color:var(--text-2);line-height:1.9;margin:0 0 12px">' +
        '<li>' + L('زیپ را دانلود و استخراج کن، بعد TikoWidget.exe را اجرا کن.', 'Download and extract the zip, then run TikoWidget.exe.') + '</li>' +
        '<li>' + L('کد بالا را کپی کن.', 'Copy the code above.') + '</li>' +
        '<li>' + L('روی شعله راست‌کلیک → تنظیمات اتصال → کد را بچسبان → ذخیره.', 'Right-click the flame → settings → paste the code → save.') + '</li>' +
      '</ol>' +
      '<div class="modal-item"><div class="item-left"><span>' + L('حالت آفلاین', 'Offline mode') + '</span></div>' +
        '<button class="btn btn-ghost btn-sm" id="tdFolder">' + (handle ? L('تغییر پوشه', 'Change folder') : L('انتخاب پوشه', 'Choose folder')) + '</button></div>' +
      ((c || handle)
        ? '<div class="modal-item" style="display:block"><button class="btn btn-ghost btn-sm" id="tdOff">' + L('قطع اتصال', 'Disconnect') + '</button></div>'
        : '') +
      '<p class="form-hint" style="margin:8px 0 0">' + L('ویندوز ممکن است هشدار بدهد: «اطلاعات بیشتر» → «اجرا».', 'Windows may warn: More info → Run.') + '</p>';
  }
  function openModal() {
    if (!window.UI || !window.UI.modal) return;
    var content = window.UI.modal.open(L('ویجت روی لپ‌تاپ', 'Desktop widget'), modalHTML());
    if (!content) return;
    var mk = content.querySelector('#tdMake');
    if (mk) mk.addEventListener('click', makeCode);
    var cp = content.querySelector('#tdCopy');
    if (cp) cp.addEventListener('click', function () {
      if (window.Utils && window.Utils.copyText) {
        window.Utils.copyText(code()).then(function () { toast(L('کپی شد.', 'Copied.'), 'success', { duration: 2000 }); });
      }
    });
    var fo = content.querySelector('#tdFolder');
    if (fo) fo.addEventListener('click', pickFolder);
    var off = content.querySelector('#tdOff');
    if (off) off.addEventListener('click', disconnect);
  }

  function inject() {
    var content = document.getElementById('modalContent');
    if (!content || !window.TikoWidget) return;
    if (!document.getElementById('reminderToggle') && !document.getElementById('tikoWidgetSettingsBlock')) return;
    if (content.querySelector('#' + ROW)) return;
    var row = document.createElement('div');
    row.id = ROW;
    row.innerHTML =
      '<div class="modal-section-title">' + icon('phone', 16) + ' ' + L('ویجت روی لپ‌تاپ', 'Desktop widget') + '</div>' +
      '<div class="modal-item"><div class="item-left"><span>' + L('شعله را روی دسکتاپ ببین', 'See the flame on your desktop') + '</span></div>' +
      '<button class="btn btn-primary btn-sm" id="tdOpen">' + L('باز کردن', 'Open') + '</button></div>';
    content.insertBefore(row, content.firstChild);
    var teamRow = document.createElement('div');
    teamRow.id = 'tikoTeamRow';
    teamRow.innerHTML =
      '<div class="modal-item"><div class="item-left"><span>' + L('فضای پروژه و تکلیف‌ها', 'Project space & assignments') + '</span></div>' +
      '<a class="btn btn-ghost btn-sm" href="/team/">' + L('باز کردن', 'Open') + '</a></div>';
    content.insertBefore(teamRow, row.nextSibling);
    row.querySelector('#tdOpen').addEventListener('click', openModal);
  }

  function init() {
    loadHandle().then(function (h) {
      if (!h) return;
      handle = h;
      if (h.queryPermission) {
        h.queryPermission({ mode: 'readwrite' }).then(function (p) { if (p === 'granted') push(true); }).catch(function () {});
      }
    });
    if (window.Store && window.Store.subscribe) window.Store.subscribe(function () { push(false); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) push(false); });
    var content = document.getElementById('modalContent');
    if (content && window.MutationObserver) {
      new MutationObserver(function () { setTimeout(inject, 80); }).observe(content, { childList: true });
    }
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-action="menu"]')) setTimeout(inject, 170);
    });
    setTimeout(function () { push(true); }, 6000);
  }

  window.TikoDesktop = { push: push, state: state, code: code, openModal: openModal };

  if (window.Utils && window.Utils.onDomReady) window.Utils.onDomReady(init);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
