/**
 * TikoChi Presence v1
 * ثبت سبک حضور: سطح، امتیاز، زمان حضور، نشست‌ها.
 * فقط وقتی صفحه دیده می‌شود شمارش می‌کند؛ هر ۳ دقیقه یک نوشتن.
 */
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

  var TICK_MS = 15000;
  var FLUSH_MS = 180000;
  var MIN_FLUSH = 45;

  var started = false, uid = null, db = null, ref = null;
  var acc = 0, lastTick = Date.now(), sessionCounted = false, firstSeenSet = false;
  var tickTimer = null, flushTimer = null, writing = false;

  function ensureFirebase() {
    if (!window.firebase) return false;
    try {
      if (!firebase.apps.length) firebase.initializeApp(CFG);
      db = firebase.firestore();
      return true;
    } catch (e) { return false; }
  }
  function deviceType() {
    var ua = navigator.userAgent || '';
    if (/ipad|tablet|playbook|silk/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua))) return 'tablet';
    if (/mobi|iphone|ipod|android/i.test(ua)) return 'mobile';
    return 'desktop';
  }
  function levelInfo() {
    try {
      if (window.Game && window.Game.derive) {
        var d = window.Game.derive();
        return { level: d.level || 1, points: d.points || 0, bestStreak: d.bestStreak || 0 };
      }
    } catch (e) {}
    return { level: 1, points: 0, bestStreak: 0 };
  }
  function identity() {
    var a = firebase.auth();
    if (a.currentUser) return Promise.resolve(a.currentUser);
    return a.signInAnonymously().then(function (r) { return r.user; }).catch(function () { return null; });
  }

  function tick() {
    var now = Date.now();
    var dt = (now - lastTick) / 1000;
    lastTick = now;
    if (document.hidden) return;
    if (dt > 0 && dt < 120) acc += dt;
  }

  function flush(force) {
    if (!ref || writing) return Promise.resolve();
    var seconds = Math.round(acc);
    if (seconds < MIN_FLUSH && !force) return Promise.resolve();
    if (seconds <= 0 && !force) return Promise.resolve();
    acc = 0;
    writing = true;

    var FV = firebase.firestore.FieldValue;
    var info = levelInfo();
    var user = firebase.auth().currentUser;
    var payload = {
      level: info.level,
      points: info.points,
      bestStreak: info.bestStreak,
      totalSeconds: FV.increment(seconds),
      lastSeen: FV.serverTimestamp(),
      lang: (window.I18N && window.I18N.lang) || 'fa',
      device: deviceType(),
      isAnonymous: !!(user && user.isAnonymous),
      displayName: (user && !user.isAnonymous && user.displayName) || null,
      email: (user && !user.isAnonymous && user.email) || null,
      app: 'tiko'
    };
    if (!sessionCounted) { payload.sessions = FV.increment(1); sessionCounted = true; }
    if (!firstSeenSet) { payload.firstSeen = FV.serverTimestamp(); firstSeenSet = true; }

    return ref.set(payload, { merge: true })
      .catch(function () { sessionCounted = false; firstSeenSet = false; })
      .then(function () { writing = false; });
  }

  function start() {
    if (started) return;
    if (!ensureFirebase()) { setTimeout(start, 1200); return; }
    started = true;
    identity().then(function (user) {
      if (!user) return;
      uid = user.uid;
      ref = db.collection('users').doc(uid);
      return ref.get().then(function (snap) {
        firstSeenSet = snap.exists;
        sessionCounted = false;
        lastTick = Date.now();
        tickTimer = setInterval(tick, TICK_MS);
        flushTimer = setInterval(function () { flush(false); }, FLUSH_MS);
        flush(true);
      });
    }).catch(function () {});
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { tick(); flush(true); }
    else { lastTick = Date.now(); }
  });
  window.addEventListener('pagehide', function () { tick(); flush(true); });
  if (window.firebase) {
    try {
      if (!firebase.apps.length) firebase.initializeApp(CFG);
      firebase.auth().onAuthStateChanged(function () {
        if (!started) return;
        var u = firebase.auth().currentUser;
        if (u && u.uid !== uid) {
          flush(true);
          uid = u.uid;
          ref = db.collection('users').doc(uid);
          firstSeenSet = false;
          sessionCounted = false;
          flush(true);
        }
      });
    } catch (e) {}
  }

  window.Presence = {
    start: start,
    flush: function () { return flush(true); },
    get uid() { return uid; }
  };

  if (window.Utils && window.Utils.onDomReady) window.Utils.onDomReady(start);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
