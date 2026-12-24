/**
 * TikoChi Push v1
 * اشتراک وب‌پوش، همگام‌سازی خلاصهٔ وضعیت، و فعال‌سازی از رابط کاربری.
 */
(function () {
  'use strict';

  var ID_KEY = 'pd_push_id';
  var cfg = null, cfgPromise = null, syncing = false, lastSync = 0;

  function L(fa, en) { return window.I18N && window.I18N.lang === 'en' ? en : fa; }
  function toast(m, t, o) { if (window.UI && window.UI.toast) window.UI.toast(m, t, o); }
  function refreshWidget() { if (window.TikoWidget && window.TikoWidget.refresh) window.TikoWidget.refresh(); }
  function getId() { try { return localStorage.getItem(ID_KEY) || ''; } catch (e) { return ''; } }
  function setId(v) { try { if (v) localStorage.setItem(ID_KEY, v); else localStorage.removeItem(ID_KEY); } catch (e) {} }
  function isIOS() {
    var ua = navigator.userAgent || '';
    return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  }
  function supported() {
    return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext;
  }
  function urlBase64ToUint8Array(base64String) {
    var padding = '='.repeat((4 - base64String.length % 4) % 4);
    var base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    var raw = window.atob(base64);
    var output = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; ++i) output[i] = raw.charCodeAt(i);
    return output;
  }
  function getConfig() {
    if (cfg) return Promise.resolve(cfg);
    if (cfgPromise) return cfgPromise;
    cfgPromise = fetch('/api/push-config', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : { configured: false }; })
      .catch(function () { return { configured: false }; })
      .then(function (c) { cfg = c || { configured: false }; refreshWidget(); return cfg; });
    return cfgPromise;
  }
  function enabled() { return !!getId(); }
  function diag() {
    if (!supported()) return { ok: false, reason: 'no-api' };
    if (isIOS() && !isStandalone()) return { ok: false, reason: 'ios-not-installed' };
    return { ok: true, reason: 'ready', permission: Notification.permission };
  }
  function summaryPayload(d) {
    return {
      remaining: d.remaining || 0,
      total: d.total || 0,
      currentStreak: d.currentStreak || 0,
      allDone: !!d.allDone,
      nextName: d.next ? d.next.name : ''
    };
  }
  function reminderPrefs() {
    var N = window.TikoWidgetNotifications;
    return N ? N.loadPrefs() : { time: '20:00', onlyIfIncomplete: true, lateNudge: false };
  }
  function tz() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Tehran'; }
    catch (e) { return 'Asia/Tehran'; }
  }

  function enable() {
    var d = diag();
    if (!d.ok) {
      if (d.reason === 'ios-not-installed') toast(L('روی آیفون اول برنامه را نصب کن، بعد اعلان را روشن کن.', 'On iPhone, install the app first.'), 'info', { duration: 6000 });
      else toast(L('این مرورگر اعلان ندارد.', 'This browser has no notifications.'), 'info', { duration: 4000 });
      return Promise.resolve(false);
    }
    return getConfig().then(function (c) {
      if (!c || !c.configured || !c.publicKey) {
        toast(L('اعلان روی سرور هنوز تنظیم نشده.', 'Push is not configured on the server yet.'), 'info', { duration: 5000 });
        return false;
      }
      var perm = Notification.permission === 'granted' ? Promise.resolve('granted') : Notification.requestPermission();
      return Promise.resolve(perm).then(function (p) {
        if (p !== 'granted') {
          toast(L('بدون اجازهٔ اعلان، یادآوری ممکن نیست.', 'Notification permission is needed.'), 'info', { duration: 5000 });
          return false;
        }
        return navigator.serviceWorker.ready.then(function (reg) {
          return reg.pushManager.getSubscription().then(function (existing) {
            if (existing) return existing;
            return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(c.publicKey) });
          });
        }).then(function (sub) {
          var N = window.TikoWidgetNotifications;
          var np = reminderPrefs();
          var data = window.TikoWidget && window.TikoWidget.getData ? window.TikoWidget.getData() : {};
          return fetch('/api/push-subscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              subscription: sub.toJSON(),
              oldId: getId(),
              time: np.time || '20:00',
              tz: tz(),
              onlyIfIncomplete: np.onlyIfIncomplete !== false,
              lateNudge: !!np.lateNudge,
              lang: (window.I18N && window.I18N.lang) || 'fa',
              summary: summaryPayload(data)
            })
          }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
            if (j && j.id) {
              setId(j.id);
              toast(L('اعلان روشن شد؛ حتی وقتی سایت بسته است یادت می‌اندازم.', 'Push enabled — I will remind you even when the site is closed.'), 'success', { duration: 5000 });
              refreshWidget();
              return true;
            }
            toast(L('ثبت اعلان ناموفق بود.', 'Could not register push.'), 'error', { duration: 4000 });
            return false;
          });
        });
      });
    }).catch(function () {
      toast(L('خطا در فعال‌سازی اعلان.', 'Push activation failed.'), 'error', { duration: 4000 });
      return false;
    });
  }

  function disable() {
    var id = getId();
    setId('');
    if (!id) { refreshWidget(); return Promise.resolve(); }
    return fetch('/api/push-subscribe?id=' + encodeURIComponent(id), { method: 'DELETE' }).catch(function () {}).then(function () { refreshWidget(); });
  }

  function sync(d) {
    var id = getId();
    if (!id || syncing) return;
    var now = Date.now();
    if (now - lastSync < 60000) return;
    lastSync = now;
    syncing = true;
    var np = reminderPrefs();
    fetch('/api/push-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: id,
        time: np.time || '20:00',
        tz: tz(),
        onlyIfIncomplete: np.onlyIfIncomplete !== false,
        lateNudge: !!np.lateNudge,
        lang: (window.I18N && window.I18N.lang) || 'fa',
        summary: summaryPayload(d || {})
      })
    }).catch(function () {}).then(function () { syncing = false; });
  }

  function status() {
    var d = diag();
    if (!d.ok) return { enabled: false, supported: false, reason: d.reason };
    if (!cfg) return { enabled: enabled(), supported: true, reason: 'loading' };
    if (!cfg.configured) return { enabled: false, supported: true, reason: 'not-configured' };
    return { enabled: enabled(), supported: true, reason: 'ready', permission: Notification.permission };
  }

  function init() {
    getConfig();
    if (enabled() && supported()) {
      navigator.serviceWorker.ready.then(function (reg) {
        return reg.pushManager.getSubscription();
      }).then(function (sub) {
        if (!sub && getId()) setId('');
        refreshWidget();
      }).catch(function () {});
    }
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && enabled() && window.TikoWidget && window.TikoWidget.getData) {
        lastSync = 0;
        sync(window.TikoWidget.getData());
      }
    });
  }

  window.TikoPush = {
    enable: enable, disable: disable, sync: sync, enabled: enabled,
    supported: supported, status: status, getConfig: getConfig, init: init
  };

  if (window.Utils && window.Utils.onDomReady) window.Utils.onDomReady(init);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
