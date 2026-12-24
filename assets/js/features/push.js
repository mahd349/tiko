/**
 * TikoChi Push v2
 * اشتراک وب‌پوش و نوشتن مستقیم در Firestore خود پروژه.
 * بدون سرویس جانبی؛ سرور فقط ارسال می‌کند.
 */
(function () {
  'use strict';

  var FLAG = 'pd_push_on';
  var LAST_KEY = 'pd_push_last';
  var SIG_KEY = 'pd_push_sig';

  var CFG = {
    apiKey: 'AIzaSyCWvWs37fGaX1WvcFMB2vtuB74gQoL3Uq8',
    authDomain: 'tiko-76324.firebaseapp.com',
    projectId: 'tiko-76324',
    storageBucket: 'tiko-76324.firebasestorage.app',
    messagingSenderId: '479329809396',
    appId: '1:479329809396:web:f116826b130704d79bbfa1'
  };

  var cfg = null, cfgPromise = null, writing = false;

  function L(fa, en) { return window.I18N && window.I18N.lang === 'en' ? en : fa; }
  function toast(m, t, o) { if (window.UI && window.UI.toast) window.UI.toast(m, t, o); }
  function refreshWidget() { if (window.TikoWidget && window.TikoWidget.refresh) window.TikoWidget.refresh(); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function lang() { return (window.I18N && window.I18N.lang) === 'en' ? 'en' : 'fa'; }
  function flag() { try { return localStorage.getItem(FLAG) === '1'; } catch (e) { return false; } }
  function setFlag(v) { try { if (v) localStorage.setItem(FLAG, '1'); else localStorage.removeItem(FLAG); } catch (e) {} }
  function lastWrite() { try { return Number(localStorage.getItem(LAST_KEY) || 0); } catch (e) { return 0; } }
  function setLastWrite(t) { try { localStorage.setItem(LAST_KEY, String(t)); } catch (e) {} }
  function lastSig() { try { return localStorage.getItem(SIG_KEY) || ''; } catch (e) { return ''; } }
  function setLastSig(s) { try { localStorage.setItem(SIG_KEY, s); } catch (e) {} }

  function isIOS() {
    var ua = navigator.userAgent || '';
    return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  }
  function supported() {
    return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext && !!window.firebase;
  }
  function diag() {
    if (!supported()) return { ok: false, reason: 'no-api' };
    if (isIOS() && !isStandalone()) return { ok: false, reason: 'ios-not-installed' };
    return { ok: true, reason: 'ready', permission: Notification.permission };
  }
  function tz() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Tehran'; }
    catch (e) { return 'Asia/Tehran'; }
  }
  function urlBase64ToUint8Array(s) {
    var padding = '='.repeat((4 - s.length % 4) % 4);
    var b64 = (s + padding).replace(/-/g, '+').replace(/_/g, '/');
    var raw = window.atob(b64);
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  function ensureFirebase() {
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
  function getConfig() {
    if (cfg) return Promise.resolve(cfg);
    if (cfgPromise) return cfgPromise;
    cfgPromise = fetch('/api/push-config', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : { configured: false }; })
      .catch(function () { return { configured: false }; })
      .then(function (c) { cfg = c || { configured: false }; refreshWidget(); return cfg; });
    return cfgPromise;
  }
  function reminderPrefs() {
    var N = window.TikoWidgetNotifications;
    return N ? N.loadPrefs() : { time: '20:00', onlyIfIncomplete: true, lateNudge: false };
  }

  function tzOffsetMs(zone, date) {
    var p = {};
    new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hour12: false, year: 'numeric', month: '2-digit',
      day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
    }).formatToParts(date).forEach(function (x) { p[x.type] = x.value; });
    var asUTC = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour) % 24, Number(p.minute), Number(p.second));
    return asUTC - Math.floor(date.getTime() / 1000) * 1000;
  }
  function localToUtc(timeStr, zone) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(timeStr || '20:00'));
    if (!m) return '16:30';
    var localMin = Number(m[1]) * 60 + Number(m[2]);
    var off = tzOffsetMs(zone, new Date());
    var utcMin = Math.round((localMin * 60000 - off) / 60000);
    utcMin = ((utcMin % 1440) + 1440) % 1440;
    return pad(Math.floor(utcMin / 60)) + ':' + pad(utcMin % 60);
  }

  function summaryOf(d) {
    d = d || {};
    return {
      remaining: Number(d.remaining) || 0,
      total: Number(d.total) || 0,
      currentStreak: Number(d.currentStreak) || 0,
      allDone: !!d.allDone,
      nextName: d.next ? String(d.next.name).slice(0, 120) : ''
    };
  }
  function docPayload(sub, d) {
    var np = reminderPrefs();
    var zone = tz();
    var mainUtc = localToUtc(np.time || '20:00', zone);
    var lateUtc = localToUtc('22:00', zone);
    var due = [mainUtc];
    if (np.lateNudge && lateUtc !== mainUtc) due.push(lateUtc);
    var j = sub.toJSON ? sub.toJSON() : sub;
    return {
      endpoint: j.endpoint,
      p256dh: j.keys.p256dh,
      auth: j.keys.auth,
      enabled: true,
      time: np.time || '20:00',
      tz: zone,
      mainUtc: mainUtc,
      lateUtc: lateUtc,
      dueUtc: due,
      lateNudge: !!np.lateNudge,
      onlyIfIncomplete: np.onlyIfIncomplete !== false,
      lang: lang(),
      summary: summaryOf(d),
      updatedAt: Date.now()
    };
  }
  function signature(d) {
    var np = reminderPrefs();
    var s = summaryOf(d);
    return [s.remaining, s.total, s.currentStreak, s.nextName, np.time, np.lateNudge ? 1 : 0, np.onlyIfIncomplete ? 1 : 0, lang(), tz()].join('|');
  }

  function writeDoc(sub, d) {
    var db = ensureFirebase();
    if (!db) return Promise.resolve(false);
    return identity().then(function (u) {
      if (!u) return false;
      return db.collection('pushSubs').doc(u.uid).set(docPayload(sub, d), { merge: true })
        .then(function () { setLastWrite(Date.now()); setLastSig(signature(d)); return true; })
        .catch(function () { return false; });
    });
  }

  function enable() {
    var dg = diag();
    if (!dg.ok) {
      if (dg.reason === 'ios-not-installed') toast(L('روی آیفون اول برنامه را نصب کن، بعد اعلان را روشن کن.', 'On iPhone, install the app first.'), 'info', { duration: 6000 });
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
            return existing || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(c.publicKey) });
          }).then(function (sub) {
            var data = window.TikoWidget && window.TikoWidget.getData ? window.TikoWidget.getData() : {};
            return writeDoc(sub, data).then(function (ok) {
              if (!ok) {
                toast(L('ثبت اعلان ناموفق بود.', 'Could not register push.'), 'error', { duration: 4000 });
                return false;
              }
              setFlag(true);
              toast(L('اعلان روشن شد؛ حتی وقتی سایت بسته است یادت می‌اندازم.', 'Push enabled — reminders arrive even when the site is closed.'), 'success', { duration: 5000 });
              refreshWidget();
              return true;
            });
          });
        });
      });
    }).catch(function () {
      toast(L('خطا در فعال‌سازی اعلان.', 'Push activation failed.'), 'error', { duration: 4000 });
      return false;
    });
  }

  function disable() {
    setFlag(false);
    var db = ensureFirebase();
    var job = Promise.resolve();
    if (db) {
      job = identity().then(function (u) {
        if (!u) return;
        return db.collection('pushSubs').doc(u.uid).delete().catch(function () {});
      });
    }
    return job.then(function () {
      if ('serviceWorker' in navigator) {
        return navigator.serviceWorker.ready.then(function (reg) {
          return reg.pushManager.getSubscription();
        }).then(function (sub) { if (sub) return sub.unsubscribe().catch(function () {}); }).catch(function () {});
      }
    }).then(function () { refreshWidget(); });
  }

  function sync(d) {
    if (!flag() || writing) return;
    var now = Date.now();
    var sig = signature(d);
    if (sig === lastSig() && now - lastWrite() < 12 * 3600 * 1000) return;
    if (now - lastWrite() < 10 * 60 * 1000) return;
    writing = true;
    navigator.serviceWorker.ready.then(function (reg) {
      return reg.pushManager.getSubscription();
    }).then(function (sub) {
      if (!sub) { setFlag(false); refreshWidget(); return; }
      return writeDoc(sub, d);
    }).catch(function () {}).then(function () { writing = false; });
  }

  function enabled() { return flag(); }
  function status() {
    var dg = diag();
    if (!dg.ok) return { enabled: false, supported: false, reason: dg.reason };
    if (!cfg) return { enabled: enabled(), supported: true, reason: 'loading' };
    if (!cfg.configured) return { enabled: false, supported: true, reason: 'not-configured' };
    return { enabled: enabled(), supported: true, reason: 'ready', permission: Notification.permission };
  }

  function init() {
    getConfig();
    if (!flag() || !supported()) return;
    navigator.serviceWorker.ready.then(function (reg) {
      return reg.pushManager.getSubscription();
    }).then(function (sub) {
      if (!sub) { setFlag(false); refreshWidget(); return; }
      var data = window.TikoWidget && window.TikoWidget.getData ? window.TikoWidget.getData() : {};
      return writeDoc(sub, data);
    }).catch(function () {});
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && flag() && window.TikoWidget && window.TikoWidget.getData) sync(window.TikoWidget.getData());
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
