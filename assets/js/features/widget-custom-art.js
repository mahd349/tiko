/**
 * TikoChi Custom Widget Art v1
 * تصویر دلخواه کاربر برای ویجت — جایزهٔ سطح ۳، ذخیره فقط روی همین دستگاه.
 */
(function () {
  'use strict';

  if (window.TikoCustomArt) return;

  var BLOCK = 'tikoCustomArtBlock';
  var DB = 'tikochi-art', STORE = 'img', KEY = 'custom';
  var MAX_IN = 4 * 1024 * 1024;
  var url = null, ready = false;

  function L(fa, en) { return window.I18N && window.I18N.lang === 'en' ? en : fa; }
  function fa(n) { return window.Utils && window.Utils.toFa ? window.Utils.toFa(n) : String(n); }
  function toast(m, t, o) { if (window.UI && window.UI.toast) window.UI.toast(m, t, o); }
  function icon(n, s) { return window.Icons && window.Icons.svg ? window.Icons.svg(n, s || 16) : ''; }
  function refreshWidget() { if (window.TikoWidget && window.TikoWidget.refresh) window.TikoWidget.refresh(); }
  function level() {
    try { if (window.Game && window.Game.derive) return window.Game.derive().level || 1; } catch (e) {}
    return 1;
  }
  function unlocked() { return level() >= 3; }

  function idb() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(STORE); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function put(blob) {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(STORE, 'readwrite');
        t.objectStore(STORE).put(blob, KEY);
        t.oncomplete = res; t.onerror = function () { rej(t.error); };
      });
    });
  }
  function get() {
    return idb().then(function (db) {
      return new Promise(function (res) {
        var t = db.transaction(STORE, 'readonly');
        var q = t.objectStore(STORE).get(KEY);
        q.onsuccess = function () { res(q.result || null); };
        q.onerror = function () { res(null); };
      });
    }).catch(function () { return null; });
  }
  function del() {
    return idb().then(function (db) {
      return new Promise(function (res) {
        var t = db.transaction(STORE, 'readwrite');
        t.objectStore(STORE).delete(KEY);
        t.oncomplete = res; t.onerror = res;
      });
    }).catch(function () {});
  }

  function load() {
    return get().then(function (b) {
      if (url) { URL.revokeObjectURL(url); url = null; }
      if (b) url = URL.createObjectURL(b);
      ready = true;
      refreshWidget();
      render();
    });
  }

  function shrink(file) {
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var S = 256;
        var c = document.createElement('canvas');
        c.width = S; c.height = S;
        var ctx = c.getContext('2d');
        var side = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, S, S);
        URL.revokeObjectURL(u);
        c.toBlob(function (b) { b ? res(b) : rej(new Error('blob')); }, 'image/png');
      };
      img.onerror = function () { URL.revokeObjectURL(u); rej(new Error('img')); };
      img.src = u;
    });
  }

  function choose() {
    if (!unlocked()) {
      toast(L('این جایزه در سطح ۳ باز می‌شود.', 'This reward unlocks at level 3.'), 'info', { duration: 4000 });
      return;
    }
    var inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/png,image/webp,image/jpeg';
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0];
      if (!f) return;
      if (f.size > MAX_IN) { toast(L('عکس خیلی بزرگ است؛ کمتر از ۴ مگابایت انتخاب کن.', 'Image too large; pick one under 4 MB.'), 'error', { duration: 5000 }); return; }
      shrink(f).then(function (blob) { return put(blob); })
        .then(load)
        .then(function () { toast(L('تصویر ویجت عوض شد.', 'Widget image updated.'), 'success', { duration: 3000 }); })
        .catch(function () { toast(L('این فایل خوانده نشد؛ یک عکس PNG انتخاب کن.', 'Could not read that file; try a PNG.'), 'error', { duration: 5000 }); });
    });
    inp.click();
  }

  function reset() {
    del().then(load).then(function () {
      toast(L('به شعلهٔ اصلی برگشت.', 'Back to the default flame.'), 'info', { duration: 3000 });
    });
  }

  function paint(el) {
    if (!el) return;
    if (!ready || !url || !unlocked()) return;
    el.innerHTML = '<img class="tiko-widget__custom-img" alt="" src="' + url + '">';
  }

  function blockHTML() {
    var lv = level(), ok = unlocked();
    return '' +
      '<div class="modal-section-title">' + icon('sparkle', 16) + ' ' + L('تصویر ویجت', 'Widget image') + '</div>' +
      (ok
        ? '<div class="modal-item" style="display:block">' +
            '<div class="tiko-art-row">' +
              '<span class="tiko-art-preview">' + (url ? '<img alt="" src="' + url + '">' : (window.TikoFlame ? window.TikoFlame.render({}) : '🔥')) + '</span>' +
              '<div class="tiko-art-actions">' +
                '<button class="btn btn-primary btn-sm" id="twArtPick">' + L('انتخاب عکس', 'Choose image') + '</button>' +
                (url ? '<button class="btn btn-ghost btn-sm" id="twArtReset">' + L('شعلهٔ اصلی', 'Default flame') + '</button>' : '') +
              '</div>' +
            '</div>' +
            '<p class="form-hint" style="margin:10px 0 0">' + L('عکس فقط روی همین دستگاه می‌ماند و جایی فرستاده نمی‌شود.', 'The image stays on this device only.') + '</p>' +
          '</div>'
        : '<div class="modal-item" style="display:block">' +
            '<p class="form-hint" style="margin:0">' + L('با رسیدن به سطح ۳ می‌توانی عکس دلخواه خودت را روی ویجت بگذاری. الان سطح ' + fa(lv) + ' هستی.', 'Reach level 3 to use your own image. You are level ' + lv + '.') + '</p>' +
          '</div>');
  }

  function render() {
    var box = document.getElementById(BLOCK);
    if (!box) return;
    box.innerHTML = blockHTML();
    var p = box.querySelector('#twArtPick');
    if (p) p.addEventListener('click', choose);
    var r = box.querySelector('#twArtReset');
    if (r) r.addEventListener('click', reset);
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
    load();
    if (window.Store && window.Store.subscribe) {
      window.Store.subscribe(function () { if (document.getElementById(BLOCK)) render(); });
    }
    var content = document.getElementById('modalContent');
    if (content && window.MutationObserver) {
      new MutationObserver(function () { setTimeout(inject, 110); }).observe(content, { childList: true });
    }
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-action="menu"]')) setTimeout(inject, 200);
    });
  }

  window.TikoCustomArt = { paint: paint, unlocked: unlocked, has: function () { return !!url; }, load: load };

  if (window.Utils && window.Utils.onDomReady) window.Utils.onDomReady(init);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
