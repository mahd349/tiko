/**
 * TikoChi Loader v1
 * هر فایل جانبی را دقیقاً یک‌بار بارگذاری می‌کند؛ اگر از قبل در صفحه باشد رد می‌شود.
 * از این به بعد فقط همین فایل فهرست امکانات را نگه می‌دارد.
 */
(function () {
  'use strict';

  if (window.__tikoLoader) return;
  window.__tikoLoader = true;

  var CSS = [
    '/assets/css/widget.css',
    '/assets/css/calendar-reminder.css'
  ];

  var JS = [
    '/assets/js/core/bridge.js',
    '/assets/js/features/widget-character.js',
    '/assets/js/features/widget-notifications.js',
    '/assets/js/features/widget-install.js',
    '/assets/js/features/widget-settings-entry.js',
    '/assets/js/features/widget-custom-art.js',
    '/assets/js/features/presence.js',
    '/assets/js/features/messages.js',
    '/assets/js/features/push.js',
    '/assets/js/features/desktop-link.js',
    '/assets/js/features/calendar-reminder.js'
  ];

  var missing = [];

  function hasTag(sel) { return !!document.querySelector(sel); }

  function ensureCSS(href) {
    if (hasTag('link[href="' + href + '"]')) return;
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = href;
    document.head.appendChild(l);
  }

  function ensureJS(src) {
    if (hasTag('script[src="' + src + '"]')) return Promise.resolve();
    return new Promise(function (resolve) {
      var s = document.createElement('script');
      s.src = src;
      s.async = false;
      s.onload = function () { resolve(); };
      s.onerror = function () { missing.push(src); resolve(); };
      document.head.appendChild(s);
    });
  }

  function run() {
    CSS.forEach(ensureCSS);
    var chain = Promise.resolve();
    JS.forEach(function (src) {
      chain = chain.then(function () { return ensureJS(src); });
    });
    chain.then(function () {
      if (missing.length) console.warn('[TikoChi] فایل‌های پیدا نشد:', missing);
      if (window.TikoWidget && window.TikoWidget.refresh) window.TikoWidget.refresh();
      if (window.TikoPush && window.TikoPush.getConfig) window.TikoPush.getConfig();
    });
  }

  function boot() {
    if (!window.Utils || !window.Store) { setTimeout(boot, 250); return; }
    run();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
