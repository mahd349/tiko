/**
 * TikoChi Sync v1 — همگام‌سازی زندهٔ رمزنگاری‌شده بین دستگاه‌ها.
 * کلید در انتهای لینک می‌ماند و هرگز به سرور نمی‌رود.
 */
(function () {
  'use strict';

  var KEY = 'pd_sync_cfg';
  var DEV = 'pd_sync_device';
  var BLOCK = 'tikoSyncBlock';
  var COL = 'syncSpaces';

  var cfg = null, vault = null, regs = {}, applying = false, pushTimer = null;
  var status = 'off', peers = {}, lastAt = 0, bound = false;

  function L(fa, en) { return window.I18N && window.I18N.lang === 'en' ? en : fa; }
  function toast(m, t, o) { if (window.UI && window.UI.toast) window.UI.toast(m, t, o); }
  function esc(s) { return window.Utils && window.Utils.escapeHtml ? window.Utils.escapeHtml(s) : String(s == null ? '' : s); }
  function icon(n, s) { return window.Icons && window.Icons.svg ? window.Icons.svg(n, s || 16) : ''; }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function save(c) { cfg = c; try { c ? localStorage.setItem(KEY, JSON.stringify(c)) : localStorage.removeItem(KEY); } catch (e) {} }
  function deviceId() {
    var d = '';
    try { d = localStorage.getItem(DEV) || ''; } catch (e) {}
    if (!d) { d = window.TikoVault.randomId(6); try { localStorage.setItem(DEV, d); } catch (e) {} }
    return d;
  }
  function deviceName() {
    var ua = navigator.userAgent || '';
    if (/iphone|ipad|ipod/i.test(ua)) return L('آیفون', 'iPhone');
    if (/android/i.test(ua)) return L('اندروید', 'Android');
    if (/Mac/i.test(ua)) return 'macOS';
    if (/Windows/i.test(ua)) return L('ویندوز', 'Windows');
    return L('مرورگر', 'Browser');
  }

  /* ---------- entity registry ---------- */
  function entities() {
    var S = window.Store, out = {};
    if (!S || !S.state) return out;
    S.state.tasks.forEach(function (t) { out['t:' + t.id] = t; });
    S.state.habits.forEach(function (h) { out['h:' + h.id] = h; });
    S.state.projects.forEach(function (p) { out['p:' + p.id] = p; });
    Object.keys(S.state.logs || {}).forEach(function (d) { out['l:' + d] = S.state.logs[d]; });
    out['s:settings'] = S.state.settings;
    return out;
  }
  function same(a, b) { try { return JSON.stringify(a) === JSON.stringify(b); } catch (e) { return false; } }

  function harvest() {
    if (applying || !cfg) return;
    var cur = entities(), now = Date.now(), changed = false;
    Object.keys(cur).forEach(function (k) {
      var r = regs[k];
      if (!r || r.d || !same(r.v, cur[k])) { regs[k] = { v: cur[k], t: now, d: false }; changed = true; }
    });
    Object.keys(regs).forEach(function (k) {
      if (!(k in cur) && !regs[k].d) { regs[k] = { v: null, t: now, d: true }; changed = true; }
    });
    if (changed) schedulePush();
  }

  function apply() {
    var S = window.Store;
    if (!S || !S.state) return;
    applying = true;
    var tasks = [], habits = [], projects = [], logs = {};
    Object.keys(regs).forEach(function (k) {
      var r = regs[k];
      if (!r || r.d || r.v == null) return;
      if (k.indexOf('t:') === 0) tasks.push(r.v);
      else if (k.indexOf('h:') === 0) habits.push(r.v);
      else if (k.indexOf('p:') === 0) projects.push(r.v);
      else if (k.indexOf('l:') === 0) logs[k.slice(2)] = r.v;
      else if (k === 's:settings') S.state.settings = r.v;
    });
    S.state.tasks = tasks;
    S.state.habits = habits;
    S.state.projects = projects;
    S.state.logs = logs;
    S.saveState();
    S.notify('sync:apply');
    applying = false;
    if (window.App && window.App.renderAll) window.App.renderAll();
  }

  function schedulePush() {
    clearTimeout(pushTimer);
    pushTimer = setTimeout(function () {
      if (!vault || !cfg) return;
      peers[deviceId()] = { name: deviceName(), at: Date.now() };
      vault.push({ regs: regs, peers: peers }, { by: deviceId() }).then(function (ok) {
        if (ok) { lastAt = Date.now(); status = 'live'; render(); }
      });
    }, 900);
  }

  function onPlain(plain, meta) {
    if (!plain || !plain.regs) return;
    var changed = false;
    Object.keys(plain.regs).forEach(function (k) {
      var inc = plain.regs[k], mine = regs[k];
      if (!mine || (inc.t || 0) > (mine.t || 0)) { regs[k] = inc; changed = true; }
    });
    peers = plain.peers || {};
    peers[deviceId()] = { name: deviceName(), at: Date.now() };
    lastAt = Date.now();
    status = 'live';
    if (changed && meta && meta.by !== deviceId()) apply();
    render();
  }
  function onErr(reason) {
    if (reason === 'empty') { status = 'live'; schedulePush(); render(); return; }
    status = reason === 'decrypt' || reason === 'key' ? 'badkey' : 'offline';
    render();
  }

  function connect(id, key) {
    if (!window.TikoVault || !window.TikoVault.supported()) {
      toast(L('این مرورگر رمزنگاری امن ندارد.', 'This browser lacks secure crypto.'), 'error', { duration: 5000 });
      return false;
    }
    if (vault) vault.close();
    regs = {};
    var cur = entities(), now = Date.now();
    Object.keys(cur).forEach(function (k) { regs[k] = { v: cur[k], t: now, d: false }; });
    save({ id: id, key: key, on: true });
    vault = window.TikoVault.open(COL, id, key, onPlain, onErr);
    status = 'connecting';
    render();
    schedulePush();
    return true;
  }
  function create() {
    var V = window.TikoVault;
    if (!V || !V.supported()) { toast(L('رمزنگاری در این مرورگر ممکن نیست.', 'Crypto unavailable.'), 'error', { duration: 5000 }); return; }
    connect(V.randomId(18), V.randomId(32));
    toast(L('همگام‌سازی روشن شد؛ لینک را روی دستگاه دیگر باز کن.', 'Sync on — open the link on your other device.'), 'success', { duration: 6000 });
  }
  function disconnect() {
    if (vault) vault.close();
    vault = null; save(null); regs = {}; peers = {}; status = 'off';
    render();
    toast(L('همگام‌سازی خاموش شد؛ داده‌ها روی همین دستگاه می‌مانند.', 'Sync off; data stays on this device.'), 'info', { duration: 4000 });
  }
  function link() {
    if (!cfg) return '';
    return window.TikoVault.makeLink(location.origin + '/', cfg.id, cfg.key);
  }
  function peerList() {
    var now = Date.now();
    return Object.keys(peers).map(function (k) { return { id: k, name: peers[k].name, at: peers[k].at, live: now - peers[k].at < 180000 }; })
      .sort(function (a, b) { return b.at - a.at; });
  }

  /* ---------- UI ---------- */
  function statusText() {
    if (status === 'off') return L('خاموش', 'Off');
    if (status === 'connecting') return L('در حال اتصال…', 'Connecting…');
    if (status === 'badkey') return L('کلید نادرست', 'Wrong key');
    if (status === 'offline') return L('آفلاین', 'Offline');
    var n = peerList().filter(function (p) { return p.live; }).length;
    return L('زنده · ' + n + ' دستگاه', 'Live · ' + n + ' devices');
  }
  function blockHTML() {
    var on = !!cfg, ps = peerList();
    return '' +
      '<div class="modal-section-title">' + icon('reset', 16) + ' ' + L('همگام‌سازی بین دستگاه‌ها', 'Device sync') + '</div>' +
      '<div class="modal-item"><div class="item-left"><span>' + L('وضعیت', 'Status') + '</span></div>' +
        '<span class="tiko-sync-pill is-' + status + '">' + esc(statusText()) + '</span></div>' +
      (on
        ? '<div class="modal-item" style="display:block">' +
            '<div class="tiko-sync-link"><code>' + esc(link()) + '</code>' +
            '<button class="btn btn-ghost btn-sm" id="syCopy">' + L('کپی لینک', 'Copy link') + '</button></div>' +
            '<p class="form-hint" style="margin:8px 0 0">' + L('این لینک را روی گوشی یا لپ‌تاپ دیگر باز کن؛ هر تغییری همان لحظه در هر دو دیده می‌شود. کلید داخل لینک است و به سرور نمی‌رود.', 'Open this link on another device; changes appear instantly on both. The key lives in the link, never on the server.') + '</p>' +
          '</div>' +
          (ps.length ? '<div class="modal-item" style="display:block"><div class="tiko-sync-peers">' +
            ps.map(function (p) {
              return '<span class="tiko-sync-peer' + (p.live ? ' live' : '') + '">' + esc(p.name) + '</span>';
            }).join('') + '</div></div>' : '') +
          '<div class="modal-item" style="display:block"><button class="btn btn-ghost btn-sm" id="syOff">' + L('خاموش کردن', 'Turn off') + '</button></div>'
        : '<div class="modal-item" style="display:block">' +
            '<button class="btn btn-primary btn-sm" id="syOn">' + L('روشن کردن همگام‌سازی', 'Enable sync') + '</button>' +
            '<p class="form-hint" style="margin:8px 0 0">' + L('یک لینک خصوصی می‌سازد. هرچه در تیکوچی داری رمزنگاری‌شده بین دستگاه‌های خودت زنده می‌ماند.', 'Creates a private link. Your TikoChi data stays encrypted and live across your own devices.') + '</p>' +
          '</div>');
  }
  function render() {
    var box = document.getElementById(BLOCK);
    if (box) {
      box.innerHTML = blockHTML();
      var on = box.querySelector('#syOn'), off = box.querySelector('#syOff'), cp = box.querySelector('#syCopy');
      if (on) on.addEventListener('click', function () { create(); render(); });
      if (off) off.addEventListener('click', function () { disconnect(); render(); });
      if (cp) cp.addEventListener('click', function () {
        if (window.Utils && window.Utils.copyText) window.Utils.copyText(link()).then(function () { toast(L('لینک کپی شد.', 'Link copied.'), 'success', { duration: 2500 }); });
      });
    }
    var pill = document.getElementById('tikoSyncPill');
    if (pill) { pill.textContent = statusText(); pill.className = 'tiko-sync-pill is-' + status; }
  }
  function inject() {
    var content = document.getElementById('modalContent');
    if (!content || !window.TikoWidget) return;
    if (!document.getElementById('reminderToggle') && !document.getElementById('tikoWidgetSettingsBlock')) return;
    if (content.querySelector('#' + BLOCK)) { render(); return; }
    var box = document.createElement('div');
    box.id = BLOCK;
    var anchor = content.querySelector('#tikoDesktopRow') || content.firstChild;
    content.insertBefore(box, anchor.nextSibling || null);
    render();
  }
  function chip() {
    if (document.getElementById('tikoSyncPill')) return;
    var footer = document.querySelector('.sidebar-footer');
    if (!footer) return;
    var b = document.createElement('button');
    b.className = 'nav-item';
    b.id = 'tikoSyncNav';
    b.innerHTML = '<span class="nav-icon">' + icon('reset', 18) + '</span><span class="nav-label">' + L('همگام‌سازی', 'Sync') + '</span><span class="tiko-sync-pill" id="tikoSyncPill"></span>';
    footer.insertBefore(b, footer.firstChild);
    b.addEventListener('click', function () {
      if (window.App && window.App.openToolsModal) window.App.openToolsModal();
      setTimeout(function () { var t = document.getElementById(BLOCK); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 260);
    });
    render();
  }

  function init() {
    if (!window.Store || !window.TikoVault) { setTimeout(init, 400); return; }
    var fromHash = window.TikoVault.readHash();
    if (fromHash) {
      connect(fromHash.id, fromHash.key);
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      toast(L('به دستگاه دیگر وصل شدی؛ همه‌چیز زنده همگام می‌شود.', 'Linked — everything syncs live.'), 'success', { duration: 6000 });
    } else {
      cfg = load();
      if (cfg && cfg.on) {
        vault = window.TikoVault.open(COL, cfg.id, cfg.key, onPlain, onErr);
        status = 'connecting';
      }
    }
    window.Store.subscribe(function () { harvest(); });
    setInterval(function () { if (cfg) { peers[deviceId()] = { name: deviceName(), at: Date.now() }; schedulePush(); } }, 120000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && cfg) schedulePush(); });
    var content = document.getElementById('modalContent');
    if (content && window.MutationObserver) new MutationObserver(function () { setTimeout(inject, 150); }).observe(content, { childList: true });
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-action="menu"]')) setTimeout(inject, 240);
    });
    setTimeout(chip, 1500);
    render();
  }

  window.TikoSync = { create: create, disconnect: disconnect, link: link, status: function () { return status; }, peers: peerList };

  if (window.Utils && window.Utils.onDomReady) window.Utils.onDomReady(init);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
