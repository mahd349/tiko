/* ================================================================
   TIKOCHI — CORE / VAULT.JS
   رمزنگاری سرتاسری + سند زندهٔ مشترک. کلید فقط در دستگاه می‌ماند.
================================================================ */
(function (root) {
  'use strict';

  var CFG = {
    apiKey: 'AIzaSyCWvWs37fGaX1WvcFMB2vtuB74gQoL3Uq8',
    authDomain: 'tiko-76324.firebaseapp.com',
    projectId: 'tiko-76324',
    storageBucket: 'tiko-76324.firebasestorage.app',
    messagingSenderId: '479329809396',
    appId: '1:479329809396:web:f116826b130704d79bbfa1'
  };
  var db = null;

  function b64u(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64u(s) {
    s = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var raw = atob(s), out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  function randomId(n) {
    var b = new Uint8Array(n || 16);
    crypto.getRandomValues(b);
    return b64u(b);
  }
  function supported() {
    return !!(root.crypto && crypto.subtle && root.isSecureContext && root.TextEncoder);
  }
  function importKey(keyStr) {
    return crypto.subtle.importKey('raw', unb64u(keyStr), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  }
  function encrypt(cryptoKey, obj) {
    var iv = new Uint8Array(12);
    crypto.getRandomValues(iv);
    var data = new TextEncoder().encode(JSON.stringify(obj));
    return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, cryptoKey, data).then(function (ct) {
      return { iv: b64u(iv), ct: b64u(new Uint8Array(ct)) };
    });
  }
  function decrypt(cryptoKey, box) {
    return crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: unb64u(box.iv) }, cryptoKey, unb64u(box.ct)
    ).then(function (buf) { return JSON.parse(new TextDecoder().decode(buf)); });
  }
  function store() {
    if (db) return db;
    if (!root.firebase) return null;
    try {
      if (!firebase.apps.length) firebase.initializeApp(CFG);
      db = firebase.firestore();
      return db;
    } catch (e) { return null; }
  }
  function makeLink(base, id, key) {
    return base.replace(/#.*$/, '') + '#v=' + id + '.' + key;
  }
  function readHash() {
    var m = /[#&]v=([A-Za-z0-9_-]{16,})\.([A-Za-z0-9_-]{20,})/.exec(location.hash || '');
    return m ? { id: m[1], key: m[2] } : null;
  }

  /* یک سند رمزنگاری‌شده با به‌روزرسانی زنده */
  function open(collection, id, keyStr, onPlain, onError) {
    var d = store(), ck = null, closed = false, unsub = null, writing = false, queued = null;
    if (!d || !supported()) { if (onError) onError('unsupported'); return null; }
    var ref = d.collection(collection).doc(id);

    function deliver(box) {
      if (!box || !box.ct || closed) return;
      decrypt(ck, box).then(function (plain) { if (!closed) onPlain(plain, box.meta || {}); })
        .catch(function () { if (onError) onError('decrypt'); });
    }
    var api = {
      id: id,
      key: keyStr,
      push: function (plain, meta) {
        if (closed) return Promise.resolve(false);
        if (writing) { queued = { plain: plain, meta: meta }; return Promise.resolve(false); }
        writing = true;
        return encrypt(ck, plain).then(function (box) {
          box.meta = meta || {};
          box.updatedAt = Date.now();
          return ref.set(box).then(function () { return true; }).catch(function () { return false; });
        }).catch(function () { return false; }).then(function (ok) {
          writing = false;
          if (queued) { var q = queued; queued = null; api.push(q.plain, q.meta); }
          return ok;
        });
      },
      close: function () { closed = true; if (unsub) unsub(); }
    };

    importKey(keyStr).then(function (k) {
      ck = k;
      if (closed) return;
      unsub = ref.onSnapshot(function (snap) {
        if (snap.exists) deliver(snap.data());
        else if (onError) onError('empty');
      }, function () { if (onError) onError('network'); });
    }).catch(function () { if (onError) onError('key'); });

    return api;
  }

  root.TikoVault = {
    supported: supported, randomId: randomId, b64u: b64u, unb64u: unb64u,
    importKey: importKey, encrypt: encrypt, decrypt: decrypt,
    store: store, makeLink: makeLink, readHash: readHash, open: open
  };
})(typeof window !== 'undefined' ? window : this);
