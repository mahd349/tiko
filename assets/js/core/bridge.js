/* ================================================================
   TIKOCHI — CORE / BRIDGE.JS
   پل مشترک صفحه و سرویس‌ورکر روی IndexedDB.
   خلاصهٔ وضعیت + صف فرمان‌های اعلان.
================================================================ */
(function (root) {
  'use strict';

  var DB_NAME = 'tikochi-bridge';
  var DB_VERSION = 1;
  var SUMMARY = 'summary';
  var QUEUE = 'queue';
  var dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!root.indexedDB) { reject(new Error('no-indexeddb')); return; }
      var req = root.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(SUMMARY)) db.createObjectStore(SUMMARY);
        if (!db.objectStoreNames.contains(QUEUE)) db.createObjectStore(QUEUE, { keyPath: 'id', autoIncrement: true });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('idb-open')); };
      req.onblocked = function () { reject(new Error('idb-blocked')); };
    });
    return dbPromise;
  }

  function tx(store, mode, fn) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction(store, mode);
        var s = t.objectStore(store);
        var out;
        try { out = fn(s); } catch (e) { reject(e); return; }
        t.oncomplete = function () { resolve(out && out.result !== undefined ? out.result : out); };
        t.onerror = function () { reject(t.error || new Error('idb-tx')); };
        t.onabort = function () { reject(t.error || new Error('idb-abort')); };
      });
    });
  }

  function setSummary(data) {
    return tx(SUMMARY, 'readwrite', function (s) {
      s.put(Object.assign({ updatedAt: Date.now() }, data || {}), 'today');
    });
  }
  function getSummary() {
    return tx(SUMMARY, 'readonly', function (s) { return s.get('today'); }).then(function (v) { return v || null; });
  }
  function enqueue(action, payload) {
    return tx(QUEUE, 'readwrite', function (s) {
      s.add({ action: String(action || ''), payload: payload || null, createdAt: Date.now() });
    });
  }
  function drain() {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction(QUEUE, 'readwrite');
        var s = t.objectStore(QUEUE);
        var req = s.getAll();
        var items = [];
        req.onsuccess = function () {
          items = req.result || [];
          items.forEach(function (it) { s.delete(it.id); });
        };
        t.oncomplete = function () { resolve(items); };
        t.onerror = function () { reject(t.error || new Error('idb-drain')); };
      });
    });
  }
  function clearQueue() {
    return tx(QUEUE, 'readwrite', function (s) { s.clear(); });
  }

  root.TikoBridge = {
    setSummary: setSummary,
    getSummary: getSummary,
    enqueue: enqueue,
    drain: drain,
    clearQueue: clearQueue
  };
})(typeof self !== 'undefined' ? self : this);
