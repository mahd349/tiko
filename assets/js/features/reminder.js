/* ================================================================
   ROUTINE — FEATURES / REMINDER.JS
   آداپتور نازک: همهٔ منطق یادآور در widget-notifications.js است.
   window.Reminder برای سازگاری با app.js حفظ شده.
================================================================ */
(function () {
  'use strict';

  function engine() { return window.TikoWidgetNotifications || null; }

  function init() { var e = engine(); if (e && e.startScheduler) e.startScheduler(); }
  function start() { init(); }
  function stop() { var e = engine(); if (e && e.stopScheduler) e.stopScheduler(); }
  function check() { var e = engine(); if (e && e.check) return e.check(false); }
  function permissionState() {
    var e = engine();
    if (e && e.diagnose) { var d = e.diagnose(); return d.ok ? d.permission : 'unsupported'; }
    return 'Notification' in window ? Notification.permission : 'unsupported';
  }
  function requestPermission(cb) {
    var e = engine();
    if (e && e.requestPermission) {
      Promise.resolve(e.requestPermission()).then(function (r) { if (cb) cb(r); });
      return;
    }
    if (!('Notification' in window)) { if (cb) cb('unsupported'); return; }
    if (Notification.permission === 'granted') { if (cb) cb('granted'); return; }
    try {
      var p = Notification.requestPermission();
      if (p && typeof p.then === 'function') p.then(function (r) { if (cb) cb(r); });
      else if (cb) cb(Notification.permission);
    } catch (err) { if (cb) cb(Notification.permission); }
  }

  window.Reminder = {
    init: init, start: start, stop: stop, check: check,
    requestPermission: requestPermission, permissionState: permissionState
  };

  if (window.Utils && window.Utils.onDomReady) window.Utils.onDomReady(init);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
