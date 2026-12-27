/**
 * TikoChi Desktop Link v1
 * اتصال سایت به ویجت دسکتاپ: کد ابری + فایل محلی آفلاین.
 */
(function () {
  'use strict';

  var BLOCK = 'tikoDesktopBlock';
  var CODE_KEY = 'pd_desktop_code';
  var LAST_KEY = 'pd_desktop_last';
  var SIG_KEY = 'pd_desktop_sig';
  var DB = 'tikochi-desktop', STORE = 'handles';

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
    var c = code();
    var db = fs();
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
    var s = state();
    var sg = signature(s);
    var now = Date.now();
    if (!force && sg === sig() && now - last() < 12 * 3600 * 1000) return;
    if (!force && now - last() < 10 * 60 * 1000) return;
    writing = true;
    Promise.all([publishCloud(s), writeFile(s)]).then(function () {
      setLast(now); setSig(sg); writing = false;
    }).catch(function () { writing = false; });
  }

  function pickFolder() {
    if (!window.showDirectoryPicker) {
      toast(L('این مرورگر نوشتن فایل محلی را پشتیبانی نمی‌کند؛ از کد اتصال استفاده کن.', 'This browser cannot write local files; use the pairing code.'), 'info', { duration: 6000 });
      return;
    }
    window.showDirectoryPicker({ mode: 'readwrite' }).then(function (h) {
      handle = h;
      return saveHandle(h);
    }).then(function () {
      push(true);
      toast(L('پوشه انتخاب شد؛ فایل وضعیت همان‌جا نوشته می‌شود.', 'Folder linked; state file will be written there.'), 'success', { duration: 5000 });
      render();
    }).catch(function () {});
  }
  function makeCode() {
    var c = newCode();
    setCode(c);
    push(true);
    render();
    toast(L('کد اتصال ساخته شد؛ آن را در برنامهٔ دسکتاپ وارد کن.', 'Pairing code created; enter it in the desktop app.'), 'success', { duration: 6000 });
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
      setCode(''); handle = null; clearHandle(); render();
      toast(L('اتصال قطع شد.', 'Disconnected.'), 'info', { duration: 3000 });
    });
  }

  function blockHTML() {
    var c = code();
    var fileOn = !!handle;
    return '' +
      '<div class="modal-section-title">' + icon('phone', 16) + ' ' + L('ویجت روی دسکتاپ', 'Desktop widget') + '</div>' +
      '<div class="modal-item" style="display:block">' +
        '<p class="form-hint" style="margin:0 0 10px">' + L('برنامهٔ کوچک دسکتاپ را دانلود کن، بعد این کد را داخلش وارد کن تا همیشه وضعیت امروز را کنار صفحه ببینی.', 'Download the small desktop app, then enter this code inside it.') + '</p>' +
          '<a class="btn btn-ghost btn-sm" href="/desktop/" style="margin-bottom:10px">' + L('صفحهٔ دانلود برنامهٔ دسکتاپ', 'Desktop app download page') + '</a>' +
        (c
          ? '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><code id="twDeskCode" style="flex:1;min-width:0;direction:ltr;font-size:12px;padding:8px 10px;border-radius:10px;background:var(--surface-2);border:1px solid var(--border);overflow-wrap:anywhere">' + esc(c) + '</code>' +
            '<button class="btn btn-ghost btn-sm" id="twDeskCopy">' + L('کپی', 'Copy') + '</button></div>'
          : '<button class="btn btn-primary btn-sm" id="twDeskMake">' + L('ساخت کد اتصال', 'Create pairing code') + '</button>') +
      '</div>' +
      '<div class="modal-item"><div class="item-left"><span>' + L('فایل محلی (آفلاین)', 'Local file (offline)') + '</span></div>' +
        '<button class="btn btn-ghost btn-sm" id="twDeskFolder">' + (fileOn ? L('تغییر پوشه', 'Change folder') : L('انتخاب پوشه', 'Choose folder')) + '</button></div>' +
      '<div class="modal-item"><div class="item-left"><span>' + L('وضعیت اتصال', 'Connection') + '</span></div>' +
        '<span style="font-size:12px;font-weight:800;color:var(--text-3)">' +
        (c || fileOn ? L('فعال ✓', 'Active ✓') : L('غیرفعال', 'Inactive')) + '</span></div>' +
      ((c || fileOn)
        ? '<div class="modal-item" style="display:block"><button class="btn btn-ghost btn-sm" id="twDeskOff">' + L('قطع اتصال', 'Disconnect') + '</button></div>'
        : '');
  }

  function render() {
    var box = document.getElementById(BLOCK);
    if (!box) return;
    box.innerHTML = blockHTML();
    var mk = box.querySelector('#twDeskMake');
    if (mk) mk.addEventListener('click', makeCode);
    var cp = box.querySelector('#twDeskCopy');
    if (cp) cp.addEventListener('click', function () {
      if (window.Utils && window.Utils.copyText) {
        window.Utils.copyText(code()).then(function () { toast(L('کد کپی شد.', 'Code copied.'), 'success', { duration: 2000 }); });
      }
    });
    var fo = box.querySelector('#twDeskFolder');
    if (fo) fo.addEventListener('click', pickFolder);
    var off = box.querySelector('#twDeskOff');
    if (off) off.addEventListener('click', disconnect);
  }

  function inject() {
    var content = document.getElementById('modalContent');
    if (!content || !window.TikoWidget) return;
    if (!document.getElementById('reminderToggle') && !document.getElementById('tikoWidgetSettingsBlock')) return;
    if (content.querySelector('#' + BLOCK)) { render(); return; }
    var box = document.createElement('div');
    box.id = BLOCK;
    content.appendChild(box);
    render();
  }

  function init() {
    loadHandle().then(function (h) {
      if (!h) return;
      handle = h;
      if (h.queryPermission) {
        h.queryPermission({ mode: 'readwrite' }).then(function (p) {
          if (p === 'granted') push(true);
        }).catch(function () {});
      }
    });
    if (window.Store && window.Store.subscribe) window.Store.subscribe(function () { push(false); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) push(false); });
    var content = document.getElementById('modalContent');
    if (content && window.MutationObserver) {
      new MutationObserver(function () { setTimeout(inject, 90); }).observe(content, { childList: true });
    }
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-action="menu"]')) setTimeout(inject, 180);
    });
    setTimeout(function () { push(true); }, 6000);
  }

  window.TikoDesktop = { push: push, state: state, code: code };

  if (window.Utils && window.Utils.onDomReady) window.Utils.onDomReady(init);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
