/**
 * TikoChi Widget Notifications v10
 * موتور واحد یادآور: یک یادآوری روزانه + تلنگر شبانهٔ اختیاری.
 * تنظیمات در pd_widget_notifications و آینه در Store.settings.reminder.
 */
(function () {
  'use strict';

  var PREF_KEY = 'pd_widget_notifications';
  var SENT_KEY = 'pd_widget_notif_last';
  var ICON = '/assets/icons/icon-192.png';
  var TAG = 'tiko-widget-reminder';
  var CATCHUP_MS = 2 * 60 * 60 * 1000;

  var DEFAULTS = { enabled: false, time: '20:00', onlyIfIncomplete: true, lateNudge: false, quiet: true, quietFrom: 23, quietTo: 7 };
  var timer = null, started = false, lastStoreEnabled = null, lastStoreTime = null;

  function L(fa, en) { return window.I18N && window.I18N.lang === 'en' ? en : fa; }
  function fa(n) { return window.Utils && window.Utils.toFa ? window.Utils.toFa(n) : String(n); }
  function pad2(n) { return window.Utils && window.Utils.pad2 ? window.Utils.pad2(n) : String(n).padStart(2, '0'); }
  function validTime(t) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(t || '')); }
  function todayKey() { return window.Calendar ? window.Calendar.todayKey() : new Date().toISOString().slice(0, 10); }

  function readRaw() {
    try { return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem(PREF_KEY) || '{}')); }
    catch (e) { return Object.assign({}, DEFAULTS); }
  }
  function writeRaw(p) { try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch (e) {} }

  function mirrorToStore(p) {
    if (!window.Store || !window.Store.updateSettings) return;
    var cur = window.Store.state && window.Store.state.settings && window.Store.state.settings.reminder;
    if (cur && cur.enabled === !!p.enabled && cur.time === p.time) return;
    window.Store.updateSettings({ reminder: { enabled: !!p.enabled, time: p.time } });
  }
  function syncFromStore() {
    if (!window.Store || !window.Store.state || !window.Store.state.settings) return;
    var r = window.Store.state.settings.reminder;
    if (!r) return;
    var p = readRaw(), changed = false;
    if (lastStoreEnabled !== null && r.enabled !== lastStoreEnabled) { p.enabled = !!r.enabled; changed = true; }
    if (lastStoreTime !== null && validTime(r.time) && r.time !== lastStoreTime) { p.time = r.time; changed = true; }
    lastStoreEnabled = !!r.enabled;
    lastStoreTime = r.time;
    if (changed) { writeRaw(p); if (window.TikoWidget && window.TikoWidget.refresh) window.TikoWidget.refresh(); }
  }

  function loadPrefs() {
    var p = readRaw();
    if (!validTime(p.time)) p.time = '20:00';
    p.quietFrom = Math.min(23, Math.max(0, Number(p.quietFrom) || 0));
    p.quietTo = Math.min(23, Math.max(0, Number(p.quietTo) || 0));
    if (window.Store && window.Store.state && window.Store.state.settings) {
      var r = window.Store.state.settings.reminder;
      if (r) {
        if (!p.enabled && r.enabled) p.enabled = true;
        if (validTime(r.time)) p.time = r.time;
        lastStoreEnabled = !!r.enabled;
        lastStoreTime = r.time;
      }
    }
    return p;
  }
  function savePrefs(p) {
    var next = Object.assign({}, DEFAULTS, p || {});
    if (!validTime(next.time)) next.time = '20:00';
    writeRaw(next);
    mirrorToStore(next);
    return next;
  }

  function isIOS() {
    var ua = navigator.userAgent || '';
    return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  }
  function diagnose() {
    if (typeof window === 'undefined' || !('Notification' in window)) return { ok: false, reason: 'no-api', permission: 'default' };
    if (!window.isSecureContext) return { ok: false, reason: 'not-secure', permission: Notification.permission };
    if (isIOS() && !isStandalone()) return { ok: false, reason: 'ios-not-installed', permission: Notification.permission };
    return { ok: true, reason: 'ready', permission: Notification.permission };
  }
  function isSupported() { return diagnose().ok; }
  function requestPermission() {
    var d = diagnose();
    if (!d.ok) return Promise.resolve(d.reason);
    if (Notification.permission === 'granted') return Promise.resolve('granted');
    if (Notification.permission === 'denied') return Promise.resolve('denied');
    try {
      var p = Notification.requestPermission();
      return p && typeof p.then === 'function' ? p : Promise.resolve(Notification.permission);
    } catch (e) { return Promise.resolve(Notification.permission); }
  }

  function inQuiet(h, p) {
    if (!p.quiet) return false;
    var a = Number(p.quietFrom), b = Number(p.quietTo);
    return a > b ? (h >= a || h < b) : (h >= a && h < b);
  }
  function sentToday() { try { return localStorage.getItem(SENT_KEY) || ''; } catch (e) { return ''; } }
  function markSent(kind) {
    var key = todayKey();
    var cur = sentToday();
    var next = cur.indexOf(key) === 0 ? cur + '+' + kind : key + ':' + kind;
    try { localStorage.setItem(SENT_KEY, next); } catch (e) {}
  }
  function hasSent(kind) { return sentToday().indexOf(todayKey()) === 0 && sentToday().indexOf('+' + kind) !== -1 || sentToday() === todayKey() + ':' + kind; }

  function getData() {
    return window.TikoWidget && typeof window.TikoWidget.getData === 'function' ? window.TikoWidget.getData() : null;
  }
  function compose(d, kind) {
    var n = fa(d.remaining), s = fa(d.currentStreak);
    var sharp = (d.hour >= 21 || d.hour < 4) && d.done === 0;
    var title = L('یادآوری تیکوچی', 'TikoChi reminder');
    var body;
    if (sharp) body = L('یه کاری بکن، این‌قدر تنبل نباش! حتی یک قدم کوچک.', 'Come on — do something, even one tiny step!');
    else if (kind === 'late') body = L('شب شده و هنوز ' + n + ' کار مونده. یکیش رو ببند و بخواب.', 'It is late and ' + n + ' left. Close one and rest.');
    else if (d.currentStreak > 0 && d.remaining <= 2) body = L('استریک ' + s + ' روزه در خطره! فقط ' + n + ' تا مونده.', 'Your ' + s + '-day streak is at risk! Only ' + n + ' left.');
    else body = L('هنوز ' + n + ' کار تا پایان امروز مونده. همین حالا یک قدم کوچک بردار.', n + ' things left for today. Take one small step now.');
    if (d.next && d.next.name) body += '\n' + L('بعدی: ', 'Next: ') + d.next.name;
    return { title: title, body: body };
  }

  function notify(d, kind) {
    var msg = compose(d, kind);
    var actions = [];
    if (d.next) actions.push({ action: 'done', title: L('انجام دادم ✓', 'Done ✓') });
    actions.push({ action: 'snooze', title: L('بعداً', 'Later') });
    var opts = {
      body: msg.body, icon: ICON, badge: ICON, tag: TAG, renotify: true,
      timestamp: Date.now(), actions: actions,
      data: { url: '/', kind: kind, nextName: d.next ? d.next.name : '', remaining: d.remaining }
    };
    return navigator.serviceWorker.getRegistration().then(function (reg) {
      if (reg && reg.showNotification) return reg.showNotification(msg.title, opts);
      try { new Notification(msg.title, { body: msg.body, icon: ICON, tag: TAG }); } catch (e) {}
    }).catch(function () {
      try { new Notification(msg.title, { body: msg.body, icon: ICON, tag: TAG }); } catch (e) {}
    });
  }

  function check(force) {
    var p = loadPrefs();
    if (!p.enabled && !force) return Promise.resolve('disabled');
    var d = getData();
    if (!d || !d.hasAnyHabits) return Promise.resolve('no-data');
    if (p.onlyIfIncomplete && d.allDone) return Promise.resolve('nothing-left');
    var diag = diagnose();
    if (!diag.ok) return Promise.resolve(diag.reason);
    if (Notification.permission !== 'granted') return Promise.resolve('no-permission');

    var now = new Date();
    var parts = String(p.time || '20:00').split(':');
    var target = new Date(now);
    target.setHours(Number(parts[0]) || 0, Number(parts[1]) || 0, 0, 0);
    var diff = now.getTime() - target.getTime();
    var kind = null;
    if (force) kind = 'preview';
    else if (diff >= 0 && diff <= CATCHUP_MS && !hasSent('main')) kind = 'main';
    else if (p.lateNudge && d.hour >= 22 && !inQuiet(d.hour, p) && !hasSent('late') && d.remaining > 0) kind = 'late';
    if (!kind) return Promise.resolve('not-time');
    if (kind !== 'preview' && inQuiet(d.hour, p)) return Promise.resolve('quiet');

    return notify(d, kind).then(function () {
      if (kind !== 'preview') markSent(kind);
      return 'sent';
    });
  }

  function preview() { return check(true); }
  function startScheduler() { if (timer) return; timer = setInterval(function () { check(false); }, 30000); check(false); }
  function stopScheduler() { if (timer) clearInterval(timer); timer = null; }
  function enable(time) {
    var p = loadPrefs(); p.enabled = true;
    if (validTime(time)) p.time = time;
    savePrefs(p); startScheduler();
    if (window.TikoWidget && window.TikoWidget.refresh) window.TikoWidget.refresh();
    return p;
  }
  function disable() {
    var p = loadPrefs(); p.enabled = false;
    savePrefs(p);
    if (window.TikoWidget && window.TikoWidget.refresh) window.TikoWidget.refresh();
    return p;
  }

  function init() {
    if (started) return;
    if (!window.Store || !window.Utils) { setTimeout(init, 400); return; }
    started = true;
    loadPrefs();
    startScheduler();
    document.addEventListener('visibilitychange', function () { if (!document.hidden) check(false); });
    if (window.Store.subscribe) window.Store.subscribe(function () { syncFromStore(); });
  }

  window.TikoWidgetNotifications = {
    isSupported: isSupported, diagnose: diagnose, requestPermission: requestPermission,
    loadPrefs: loadPrefs, savePrefs: savePrefs, check: check, checkAndNotify: check,
    preview: preview, startScheduler: startScheduler, stopScheduler: stopScheduler,
    enable: enable, disable: disable, inQuiet: inQuiet
  };

  if (window.Utils && window.Utils.onDomReady) window.Utils.onDomReady(init);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
