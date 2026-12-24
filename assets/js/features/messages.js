/**
 * TikoChi Messages v1
 * صندوق پیام کاربر: پیام‌های مدیر (تکی) و اطلاعیه‌های همگانی.
 */
(function () {
  'use strict';

  var SEEN_KEY = 'pd_msg_seen';
  var BOX_ID = 'tikoMsgBox';
  var started = false, db = null, uid = null, items = [], bound = false;

  function L(fa, en) { return window.I18N && window.I18N.lang === 'en' ? en : fa; }
  function esc(s) { return window.Utils && window.Utils.escapeHtml ? window.Utils.escapeHtml(s) : String(s == null ? '' : s); }
  function toast(m, t, o) { if (window.UI && window.UI.toast) window.UI.toast(m, t, o); }
  function icon(n, s) { return window.Icons && window.Icons.svg ? window.Icons.svg(n, s || 16) : ''; }
  function millis(v) { return v && v.toMillis ? v.toMillis() : (v && v.seconds ? v.seconds * 1000 : 0); }
  function dateLabel(v) {
    var ms = millis(v);
    if (!ms) return '';
    try { return window.Calendar.formatDate(new Date(ms)); } catch (e) { return new Date(ms).toLocaleDateString('fa-IR'); }
  }
  function seen() {
    try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); } catch (e) { return []; }
  }
  function markSeen(id) {
    var s = seen();
    if (s.indexOf(id) !== -1) return;
    s.push(id);
    while (s.length > 120) s.shift();
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(s)); } catch (e) {}
  }

  function ensure() {
    if (!window.firebase) return false;
    try {
      if (!firebase.apps.length) {
        firebase.initializeApp({
          apiKey: 'AIzaSyCWvWs37fGaX1WvcFMB2vtuB74gQoL3Uq8',
          authDomain: 'tiko-76324.firebaseapp.com',
          projectId: 'tiko-76324',
          storageBucket: 'tiko-76324.firebasestorage.app',
          messagingSenderId: '479329809396',
          appId: '1:479329809396:web:f116826b130704d79bbfa1'
        });
      }
      db = firebase.firestore();
      return true;
    } catch (e) { return false; }
  }
  function identity() {
    var a = firebase.auth();
    if (a.currentUser) return Promise.resolve(a.currentUser);
    return a.signInAnonymously().then(function (r) { return r.user; }).catch(function () { return null; });
  }

  function load() {
    if (!db || !uid) return Promise.resolve();
    var b = db.collection('broadcasts').limit(20).get().catch(function () { return { docs: [] }; });
    var m = db.collection('messages').where('to', '==', uid).limit(40).get().catch(function () { return { docs: [] }; });
    return Promise.all([b, m]).then(function (res) {
      var out = [];
      res[0].docs.forEach(function (d) {
        var v = d.data();
        if (v && v.text) out.push({ id: 'b:' + d.id, kind: 'broadcast', text: v.text, at: millis(v.createdAt), raw: v.createdAt, docId: d.id });
      });
      res[1].docs.forEach(function (d) {
        var v = d.data();
        if (v && v.text) out.push({ id: 'm:' + d.id, kind: 'direct', text: v.text, at: millis(v.createdAt), raw: v.createdAt, docId: d.id, read: !!v.readAt });
      });
      out.sort(function (x, y) { return y.at - x.at; });
      items = out;
      renderBox();
      announce();
    });
  }

  function announce() {
    var s = seen();
    var fresh = items.filter(function (it) { return s.indexOf(it.id) === -1; });
    if (!fresh.length) return;
    var first = fresh[0];
    markSeen(first.id);
    if (first.kind === 'direct') markRead(first);
    if (window.UI && window.UI.modal) {
      window.UI.modal.open(
        first.kind === 'direct' ? L('پیام از تیکوچی', 'Message from TikoChi') : L('اطلاعیهٔ تیکوچی', 'TikoChi announcement'),
        '<p style="line-height:2.1;white-space:pre-wrap;font-size:14px">' + esc(first.text) + '</p>' +
        '<p class="form-hint">' + esc(dateLabel(first.raw)) + '</p>'
      );
    } else {
      toast(first.text, 'info', { duration: 12000 });
    }
    fresh.slice(1).forEach(function (it) { markSeen(it.id); });
    if (fresh.length > 1) {
      toast(L(fresh.length - 1 + ' پیام دیگر در صندوق پیام داری.', 'More messages in your inbox.'), 'info', { duration: 8000 });
    }
    renderBox();
  }

  function markRead(it) {
    if (it.kind !== 'direct' || it.read || !db) return;
    it.read = true;
    db.collection('messages').doc(it.docId).set({ readAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true }).catch(function () {});
  }

  function openItem(it) {
    markSeen(it.id);
    markRead(it);
    if (window.UI && window.UI.modal) {
      window.UI.modal.open(
        it.kind === 'direct' ? L('پیام از تیکوچی', 'Message from TikoChi') : L('اطلاعیهٔ تیکوچی', 'TikoChi announcement'),
        '<p style="line-height:2.1;white-space:pre-wrap;font-size:14px">' + esc(it.text) + '</p>' +
        '<p class="form-hint">' + esc(dateLabel(it.raw)) + '</p>'
      );
    }
    renderBox();
  }

  function inject() {
    var card = document.querySelector('.feedback-section .card');
    if (!card || document.getElementById(BOX_ID)) return;
    var wrap = document.createElement('div');
    wrap.id = BOX_ID;
    wrap.innerHTML =
      '<div class="card-header" style="margin-top:18px;margin-bottom:10px">' +
        '<div>' + icon('bell', 16) + ' <strong style="font-size:14px">' + L('صندوق پیام', 'Inbox') + '</strong>' +
        '<span class="counter" id="tikoMsgCount"></span></div>' +
        '<button class="btn btn-ghost btn-sm" id="tikoMsgRefresh">' + icon('reset', 14) + '</button>' +
      '</div>' +
      '<div id="tikoMsgList" style="display:grid;gap:8px"></div>';
    card.appendChild(wrap);
    wrap.querySelector('#tikoMsgRefresh').addEventListener('click', function () { load(); });
    if (!bound) {
      bound = true;
      document.addEventListener('click', function (e) {
        var row = e.target.closest ? e.target.closest('#tikoMsgList [data-msg]') : null;
        if (!row) return;
        var it = items.filter(function (x) { return x.id === row.getAttribute('data-msg'); })[0];
        if (it) openItem(it);
      });
    }
  }

  function renderBox() {
    inject();
    var list = document.getElementById('tikoMsgList');
    var count = document.getElementById('tikoMsgCount');
    if (!list) return;
    var s = seen();
    var unread = items.filter(function (it) { return s.indexOf(it.id) === -1 || (it.kind === 'direct' && !it.read); }).length;
    if (count) count.textContent = unread ? '(' + (window.Utils ? window.Utils.toFa(unread) : unread) + ')' : '';
    if (!items.length) {
      list.innerHTML = '<p class="form-hint" style="margin:0">' + L('فعلاً پیامی نیست.', 'No messages yet.') + '</p>';
      return;
    }
    list.innerHTML = items.slice(0, 12).map(function (it) {
      var isNew = s.indexOf(it.id) === -1 || (it.kind === 'direct' && !it.read);
      return '<button type="button" class="modal-item" data-msg="' + esc(it.id) + '" style="width:100%;text-align:start;cursor:pointer">' +
        '<span class="item-left">' +
          '<span class="modal-tag' + (it.kind === 'direct' ? '' : ' done') + '">' + (it.kind === 'direct' ? L('برای شما', 'For you') : L('همگانی', 'Broadcast')) + '</span>' +
          '<span class="item-name">' + esc(it.text.slice(0, 70)) + '</span>' +
        '</span>' +
        '<span style="font-size:11px;color:var(--text-3);font-weight:700;white-space:nowrap">' + (isNew ? '● ' : '') + esc(dateLabel(it.raw)) + '</span>' +
      '</button>';
    }).join('');
  }

  function start() {
    if (started) return;
    if (!ensure()) { setTimeout(start, 1200); return; }
    started = true;
    inject();
    renderBox();
    identity().then(function (u) {
      if (!u) return;
      uid = u.uid;
      load();
    }).catch(function () {});
    try {
      firebase.auth().onAuthStateChanged(function (u) {
        if (u && u.uid !== uid) { uid = u.uid; load(); }
      });
    } catch (e) {}
    document.addEventListener('visibilitychange', function () { if (!document.hidden && uid) load(); });
    document.addEventListener('i18n:changed', function () {
      var box = document.getElementById(BOX_ID);
      if (box) box.remove();
      renderBox();
    });
  }

  window.TikoMessages = { refresh: load, start: start };

  if (window.Utils && window.Utils.onDomReady) window.Utils.onDomReady(start);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
