/* ================================================================
   TIKOCHI — ADMIN ART
   فقط پس از ساخته‌شدن پنل مدیر فعال می‌شود.
================================================================ */
(function () {
  'use strict';

  var ADMINS = ['hello.routine@outlook.com', 'mahdimoslem349@gmail.com'];
  var CFG = {
    apiKey: 'AIzaSyCWvWs37fGaX1WvcFMB2vtuB74gQoL3Uq8',
    authDomain: 'tiko-76324.firebaseapp.com',
    projectId: 'tiko-76324',
    storageBucket: 'tiko-76324.firebasestorage.app',
    messagingSenderId: '479329809396',
    appId: '1:479329809396:web:f116826b130704d79bbfa1'
  };
  var SLOTS = [
    ['calm', 'آرام'], ['excited', 'هیجان‌زده'], ['worried', 'نگران'],
    ['sleepy', 'خواب‌آلود'], ['proud', 'مفتخر'], ['frozen', 'یخ‌زده'], ['flame', 'عمومی']
  ];
  var MAX = 512 * 1024;
  var db = null, allowed = false, published = {}, mounted = false, bound = false;

  function el(id) { return document.getElementById(id); }
  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }
  function fa(n) { return String(n).replace(/[0-9]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[d]; }); }
  function kb(n) { return fa((Number(n || 0) / 1024).toFixed(0)) + ' کیلوبایت'; }
  function toast(m, k) {
    var t = el('toast'); if (!t) return;
    t.textContent = m; t.className = 'toast show ' + (k || '');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.className = 'toast ' + (k || ''); }, 3200);
  }
  function slotName(k) { for (var i = 0; i < SLOTS.length; i++) if (SLOTS[i][0] === k) return SLOTS[i][1]; return k; }
  function bufToB64(buf) {
    var b = new Uint8Array(buf), s = '', step = 0x8000;
    for (var i = 0; i < b.length; i += step) s += String.fromCharCode.apply(null, b.subarray(i, i + step));
    return btoa(s);
  }
  function b64ToBlob(b64, mime) {
    var bin = atob(b64), arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime || 'image/png' });
  }
  function saveBlob(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
  }

  function eyes(mood) {
    var w = 'fill="#ffffff"';
    if (mood === 'sleepy') return '<path d="M38 49 L46 47.5 L45 50.5 L38.5 51 Z" ' + w + '/><path d="M58 49 L50 47.5 L51 50.5 L57.5 51 Z" ' + w + '/>';
    if (mood === 'worried') return '<path d="M39 49.5 L45 47.5 L44.5 50.5 L40 51 Z" ' + w + '/><path d="M57 49.5 L51 47.5 L51.5 50.5 L56 51 Z" ' + w + '/>' +
      '<path d="M38 44 L45 45.5" stroke="#fff" stroke-width="1.4" stroke-linecap="round" fill="none"/>' +
      '<path d="M58 44 L51 45.5" stroke="#fff" stroke-width="1.4" stroke-linecap="round" fill="none"/>';
    if (mood === 'excited') return '<path d="M37 48.5 L46 44.5 L45 50.5 L38.5 51.5 Z" ' + w + '/><path d="M59 48.5 L50 44.5 L51 50.5 L57.5 51.5 Z" ' + w + '/>';
    if (mood === 'frozen') return '<path d="M38 50 L46 48.5 L45.5 51 L38.5 51.5 Z" ' + w + '/><path d="M58 50 L50 48.5 L50.5 51 L57.5 51.5 Z" ' + w + '/>' +
      '<g stroke="#7EE3FF" stroke-width="1.2" stroke-linecap="round" fill="none"><path d="M70 24 v8 M66 28 h8 M67 25 l6 6 M73 25 l-6 6"/></g>';
    return '<path d="M37 49 L46 45.5 L45 50.5 L38.5 51.5 Z" ' + w + '/><path d="M59 49 L50 45.5 L51 50.5 L57.5 51.5 Z" ' + w + '/>';
  }
  function svg(mood) {
    var m = mood === 'flame' ? 'calm' : mood;
    return '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 96 96">' +
      '<defs><path id="d" d="M0 -22 C9 -9 13 -1 13 7 C13 16 7 21 0 21 C-7 21 -13 16 -13 7 C-13 -1 -9 -9 0 -22 Z"/>' +
      '<path id="s" d="M0 -4 C2 -2 2.5 0 1.5 2 C0.8 3.4 -0.8 3.4 -1.5 2 C-2.5 0 -2 -2 0 -4 Z"/>' +
      '<linearGradient id="r" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stop-color="#FF6038"/><stop offset="100%" stop-color="#FF304D"/></linearGradient>' +
      '<linearGradient id="r2" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stop-color="#FF6038"/><stop offset="100%" stop-color="#FF8A5C"/></linearGradient>' +
      '<linearGradient id="b" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stop-color="#34D5FF"/><stop offset="100%" stop-color="#168BFF"/></linearGradient>' +
      '<linearGradient id="b2" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stop-color="#34D5FF"/><stop offset="100%" stop-color="#7EE3FF"/></linearGradient></defs>' +
      '<path d="M18 82 C26 90 46 92 62 86 C48 94 26 92 18 82 Z" fill="url(#r)"/>' +
      '<path d="M78 82 C70 90 50 92 34 86 C48 94 70 92 78 82 Z" fill="url(#b)"/>' +
      '<use href="#d" transform="translate(44 74) rotate(180) scale(0.55)" fill="url(#r)"/>' +
      '<use href="#d" transform="translate(52 74) rotate(180) scale(0.55)" fill="url(#b)"/>' +
      '<use href="#d" transform="translate(44 18) rotate(-10) scale(0.9)" fill="url(#r)"/>' +
      '<use href="#d" transform="translate(36 34) rotate(-24) scale(0.95)" fill="url(#r)"/>' +
      '<use href="#d" transform="translate(30 46) rotate(-38) scale(0.7)" fill="url(#r)"/>' +
      '<use href="#d" transform="translate(40 40) rotate(-14) scale(0.45)" fill="url(#r2)"/>' +
      '<use href="#d" transform="translate(52 14) rotate(8) scale(1.05)" fill="url(#b)"/>' +
      '<use href="#d" transform="translate(60 34) rotate(24) scale(0.95)" fill="url(#b)"/>' +
      '<use href="#d" transform="translate(66 46) rotate(38) scale(0.7)" fill="url(#b)"/>' +
      '<use href="#d" transform="translate(56 40) rotate(14) scale(0.45)" fill="url(#b2)"/>' +
      '<path d="M48 26 C60 30 66 40 64 50 C62 58 54 64 48 68 C42 64 34 58 32 50 C30 40 36 30 48 26 Z" fill="#090719"/>' +
      '<use href="#d" transform="translate(52 62) rotate(150) scale(0.4)" fill="url(#b)"/>' + eyes(m) +
      '<use href="#s" transform="translate(22 26) rotate(-20)" fill="#FF304D"/>' +
      '<use href="#s" transform="translate(74 24) rotate(20)" fill="#168BFF"/>' +
      '<use href="#s" transform="translate(18 60) rotate(-30) scale(0.7)" fill="#FF6038"/>' +
      '<use href="#s" transform="translate(78 58) rotate(30) scale(0.7)" fill="#34D5FF"/></svg>';
  }
  function svgURL(mood) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(mood)); }
  function svgToPng(mood) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var c = document.createElement('canvas');
        c.width = 512; c.height = 512;
        c.getContext('2d').drawImage(img, 0, 0, 512, 512);
        c.toBlob(function (b) { b ? resolve(b) : reject(new Error('blob')); }, 'image/png');
      };
      img.onerror = function () { reject(new Error('svg')); };
      img.src = svgURL(mood);
    });
  }

  function store() {
    if (db) return db;
    if (!window.firebase) return null;
    try {
      if (!firebase.apps.length) firebase.initializeApp(CFG);
      db = firebase.firestore();
      return db;
    } catch (e) { return null; }
  }
  function publish(slot, blob, name) {
    var d = store();
    if (!d) { toast('اتصال به دیتابیس برقرار نشد.', 'bad'); return Promise.resolve(false); }
    if (blob.size > MAX) { toast('حجم عکس باید کمتر از ۵۱۲ کیلوبایت باشد.', 'bad'); return Promise.resolve(false); }
    return blob.arrayBuffer().then(function (buf) {
      var now = Date.now(), patch = { moods: {} };
      patch.moods[slot] = { updatedAt: now, size: blob.size };
      return d.collection('widgetArt').doc(slot).set({
        data: bufToB64(buf), mime: 'image/png', name: name || (slot + '.png'), size: blob.size, updatedAt: now
      }).then(function () {
        return d.collection('widgetArt').doc('index').set(patch, { merge: true });
      }).then(function () {
        toast('تصویر «' + slotName(slot) + '» منتشر شد.', 'ok');
        return load();
      });
    }).catch(function () {
      toast('ذخیره ناموفق بود؛ دسترسی مدیر یا حجم فایل را بررسی کن.', 'bad');
      return false;
    });
  }
  function remove(slot) {
    var d = store(); if (!d) return;
    if (!window.confirm('تصویر «' + slotName(slot) + '» حذف شود؟')) return;
    var patch = { moods: {} };
    patch.moods[slot] = firebase.firestore.FieldValue.delete();
    d.collection('widgetArt').doc(slot).delete()
      .then(function () { return d.collection('widgetArt').doc('index').set(patch, { merge: true }); })
      .then(function () { toast('حذف شد.', 'ok'); load(); })
      .catch(function () { toast('حذف ناموفق بود.', 'bad'); });
  }
  function load() {
    var d = store(); if (!d) return Promise.resolve();
    return d.collection('widgetArt').limit(20).get().then(function (snap) {
      published = {};
      snap.forEach(function (doc) { if (doc.id !== 'index') published[doc.id] = doc.data(); });
      render();
    }).catch(function () { published = {}; render(); });
  }

  function render() {
    var root = el('artRoot');
    if (!root || !allowed) return;
    var built = SLOTS.map(function (s) {
      return '<div class="art-card"><img alt="' + esc(s[1]) + '" src="' + svgURL(s[0]) + '">' +
        '<div class="art-name">' + esc(s[1]) + ' — ' + esc(s[0]) + '.png</div>' +
        '<div class="art-actions"><button class="btn btn-primary btn-sm" data-pub="' + s[0] + '">انتشار</button>' +
        '<button class="btn btn-ghost btn-sm" data-dl="' + s[0] + '">دانلود</button></div></div>';
    }).join('');
    var live = Object.keys(published).map(function (k) {
      var v = published[k] || {};
      return '<div class="art-card"><img alt="' + esc(k) + '" src="data:' + (v.mime || 'image/png') + ';base64,' + (v.data || '') + '">' +
        '<div class="art-name">' + esc(slotName(k)) + ' — ' + kb(v.size) + '</div>' +
        '<div class="art-actions"><button class="btn btn-ghost btn-sm" data-save="' + esc(k) + '">دانلود</button>' +
        '<button class="btn btn-ghost btn-sm" data-del="' + esc(k) + '">حذف</button></div></div>';
    }).join('');
    root.innerHTML =
      '<article class="card"><div class="card-head"><h2>تصویرهای ویجت</h2><button class="btn btn-ghost btn-sm" id="artRefresh">تازه‌سازی</button></div>' +
      '<p class="hint">این تصویرها برای همهٔ ویجت‌های دسکتاپ فرستاده می‌شوند.</p></article>' +
      '<article class="card"><div class="card-head"><h2>آپلود عکس دلخواه</h2><span class="hint">فقط PNG، حداکثر ۵۱۲ کیلوبایت</span></div>' +
      '<p class="hint">عکس دقیقاً همان‌طور که هست ذخیره می‌شود.</p>' +
      '<div class="art-up"><select id="artSlot" class="input">' + SLOTS.map(function (s) {
        return '<option value="' + s[0] + '">' + esc(s[1]) + ' (' + s[0] + ')</option>';
      }).join('') + '</select><input id="artFile" type="file" accept="image/png" class="input">' +
      '<button id="artSend" class="btn btn-primary">انتشار عکس</button></div></article>' +
      '<article class="card"><div class="card-head"><h2>شخصیت آمادهٔ تیکوچی</h2><span class="hint">با یک کلیک منتشر می‌شود</span></div>' +
      '<div class="art-grid">' + built + '</div></article>' +
      '<article class="card"><div class="card-head"><h2>منتشرشده‌ها</h2><span class="hint">' + fa(Object.keys(published).length) + ' تصویر</span></div>' +
      (live ? '<div class="art-grid">' + live + '</div>' : '<div class="empty">هنوز تصویری منتشر نشده.</div>') + '</article>';

    el('artRefresh').addEventListener('click', function () { load(); });
    el('artSend').addEventListener('click', function () {
      var slot = el('artSlot').value;
      var f = el('artFile').files && el('artFile').files[0];
      if (!f) { toast('اول یک فایل انتخاب کن.', 'bad'); return; }
      if (f.type !== 'image/png') { toast('فقط فایل PNG پذیرفته می‌شود.', 'bad'); return; }
      var btn = this; btn.disabled = true;
      publish(slot, f, f.name).then(function () { btn.disabled = false; var i = el('artFile'); if (i) i.value = ''; });
    });
    if (!bound) {
      bound = true;
      root.addEventListener('click', function (e) {
        var pub = e.target.closest('[data-pub]');
        if (pub) {
          var key = pub.getAttribute('data-pub');
          pub.disabled = true;
          svgToPng(key).then(function (blob) { return publish(key, blob, key + '.png'); })
            .catch(function () { toast('ساخت تصویر ناموفق بود.', 'bad'); })
            .then(function () { var b = root.querySelector('[data-pub="' + key + '"]'); if (b) b.disabled = false; });
          return;
        }
        var dl = e.target.closest('[data-dl]');
        if (dl) { var k2 = dl.getAttribute('data-dl'); svgToPng(k2).then(function (b) { saveBlob(b, k2 + '.png'); }); return; }
        var sv = e.target.closest('[data-save]');
        if (sv) { var k3 = sv.getAttribute('data-save'), v = published[k3] || {}; saveBlob(b64ToBlob(v.data || '', v.mime), k3 + '.png'); return; }
        var del = e.target.closest('[data-del]');
        if (del) remove(del.getAttribute('data-del'));
      });
    }
    mounted = true;
  }

  function tryMount() {
    if (!allowed) return;
    var root = el('artRoot');
    if (!root) { mounted = false; return; }
    if (mounted && root.querySelector('#artRefresh')) return;
    mounted = false;
    store();
    load();
  }

  function boot() {
    if (!window.firebase) { setTimeout(boot, 800); return; }
    try {
      if (!firebase.apps.length) firebase.initializeApp(CFG);
      firebase.auth().onAuthStateChanged(function (u) {
        allowed = !!(u && !u.isAnonymous && u.email && ADMINS.indexOf(u.email.toLowerCase()) !== -1);
        if (!allowed) { mounted = false; return; }
        tryMount();
      });
    } catch (e) { setTimeout(boot, 1200); return; }
    window.addEventListener('tiko:admin-ready', tryMount);
    window.addEventListener('tiko:admin-art-open', tryMount);
    window.addEventListener('tiko:admin-closed', function () { mounted = false; });
    setInterval(tryMount, 1200);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
