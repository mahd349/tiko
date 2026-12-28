/**
 * TikoChi Team Bridge — تکلیف‌های پروژه را به تیکوچی می‌آورد و انجام را برمی‌گرداند.
 */
(function () {
  'use strict';

  var STORE = 'pd_team_state', MAP = 'pd_team_map', BANNER = 'tikoTeamBanner';
  var map = {}, applying = false;

  function L(fa, en) { return window.I18N && window.I18N.lang === 'en' ? en : fa; }
  function esc(s) { return window.Utils && window.Utils.escapeHtml ? window.Utils.escapeHtml(s) : String(s == null ? '' : s); }
  function team() { try { return JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { return null; } }
  function saveTeam(t) { try { localStorage.setItem(STORE, JSON.stringify(t)); } catch (e) {} }
  function loadMap() { try { map = JSON.parse(localStorage.getItem(MAP) || '{}'); } catch (e) { map = {}; } }
  function saveMap() { try { localStorage.setItem(MAP, JSON.stringify(map)); } catch (e) {} }
  function myId() {
    try {
      var me = JSON.parse(localStorage.getItem('pd_team_me') || 'null');
      if (me && me.id) return me.id;
    } catch (e) {}
    var t = team(); if (!t) return null;
    var m = t.members.filter(function (x) { return x.role === 'member'; })[0];
    return m ? m.id : null;
  }
  function keyOf(t) { return window.Calendar.keyOf(new Date(t)); }

  function ensureProject(t) {
    var S = window.Store, name = t.name + ' — پروژه';
    var p = S.state.projects.filter(function (x) { return x.name === name; })[0];
    if (!p) p = S.addProject({ name: name, color: '#22d3ee' });
    return p ? p.id : null;
  }
  function mirror() {
    var t = team(), S = window.Store, mid = myId();
    if (!t || !S || !mid || applying) return;
    loadMap();
    var pid = ensureProject(t), changed = false;
    t.assignments.forEach(function (a) {
      if (a.assignees.indexOf(mid) === -1) return;
      var entry = map[a.id];
      var exists = entry && S.state.tasks.some(function (x) { return String(x.id) === String(entry.taskId); });
      if (exists) return;
      var task = S.addTask({
        name: a.title,
        date: keyOf(Math.max(Date.now(), a.due)),
        priority: a.diff >= 4 ? 'high' : (a.diff >= 3 ? 'med' : 'low'),
        projectId: pid,
        tags: ['از پروژه', t.name.slice(0, 24)]
      });
      if (task) { map[a.id] = { taskId: task.id, at: Date.now() }; changed = true; }
    });
    if (changed) saveMap();
    banner(t, mid);
  }
  function reportBack() {
    var t = team(), S = window.Store, mid = myId();
    if (!t || !S || !mid || applying) return;
    loadMap();
    var changed = false, today = window.Calendar.todayKey();
    Object.keys(map).forEach(function (aid) {
      var e = map[aid];
      var task = S.state.tasks.filter(function (x) { return String(x.id) === String(e.taskId); })[0];
      if (!task) return;
      var done = S.isTaskDoneOnDate(task, today);
      var sub = t.subs.filter(function (s) { return s.aid === aid && s.mid === mid; })[0];
      if (done && (!sub || !sub.done)) {
        var a = t.assignments.filter(function (x) { return x.id === aid; })[0];
        var mins = Math.max(1, Math.min(600, Math.round((Date.now() - (e.at || Date.now())) / 60000)));
        if (sub) { sub.done = true; sub.minutes = mins; sub.count = a ? a.count : 1; sub.at = Date.now(); }
        else t.subs.push({ id: 's' + Math.random().toString(36).slice(2, 9), aid: aid, mid: mid, done: true, minutes: mins, count: a ? a.count : 1, at: Date.now() });
        changed = true;
      }
    });
    if (changed) { applying = true; saveTeam(t); applying = false; }
  }
  function banner(t, mid) {
    var host = document.querySelector('#tab-home .dashboard-grid');
    if (!host) return;
    var open = t.assignments.filter(function (a) {
      if (a.assignees.indexOf(mid) === -1) return false;
      return !t.subs.some(function (s) { return s.aid === a.id && s.mid === mid && s.done; });
    }).length;
    var box = document.getElementById(BANNER);
    if (!open) { if (box) box.remove(); return; }
    if (!box) {
      box = document.createElement('div');
      box.id = BANNER;
      box.className = 'card span-12';
      box.style.borderColor = 'rgba(34,211,238,.34)';
      box.style.background = 'linear-gradient(120deg, rgba(34,211,238,.12), var(--surface))';
      host.insertBefore(box, host.firstChild);
    }
    box.innerHTML =
      '<div class="next-step-inner">' +
        '<span class="next-step-label" style="color:var(--accent-3)">' + L('از طرف پروژه', 'From project') + '</span>' +
        '<span class="next-step-text" style="font-size:14px">' +
          esc(L('این کارها مال خودت نیست؛ سرپرست «' + t.name + '» برایت فرستاده. ' + open + ' مورد باز مانده.',
                'These came from “' + t.name + '”. ' + open + ' still open.')) + '</span>' +
        '<a class="btn btn-ghost btn-sm" href="/team/">' + L('باز کردن فضای پروژه', 'Open project space') + '</a>' +
      '</div>';
  }

  function init() {
    if (!window.Store || !window.Calendar) { setTimeout(init, 400); return; }
    loadMap();
    mirror();
    window.Store.subscribe(function () { if (!applying) { reportBack(); } });
    setInterval(function () { if (!document.hidden) { mirror(); reportBack(); } }, 45000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { mirror(); reportBack(); } });
  }

  window.TikoTeamBridge = { mirror: mirror, report: reportBack };

  if (window.Utils && window.Utils.onDomReady) window.Utils.onDomReady(init);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
