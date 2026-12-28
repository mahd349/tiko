/* TikoChi Team — سرپرست تکلیف می‌دهد، هم‌تیمی‌ها انجام می‌دهند. */
(function () {
  'use strict';

  var STORE = 'pd_team_state', LINKCFG = 'pd_team_link', MEKEY = 'pd_team_me', VIEWS = 'pd_team_views';
  var HUES = ['#0ea5a0', '#22d3ee', '#5b5bf0', '#8b5cf6', '#ffb020', '#ff3d7f', '#a3e635', '#38bdf8'];
  var S = null, ME = null, vault = null, undoStack = [], channel = 'general', applying = false;
  var pushTimer = null, pendingJoin = null, firstSnap = false, warned = false;

  var ui = {
    view: 'dash', q: '', pq: '', pFilter: 'all', diff: 'all', state: 'all', who: 'all', sort: 'due',
    sel: [], showResolved: false, density: 'cozy',
    win: 30, burst: 20, ratio: 6, hard: 4, grace: 2, scope: 'all',
    burstOn: true, speedOn: true, auto: true, saved: []
  };

  function el(id) { return document.getElementById(id); }
  function ready() { return !!(S && S.members && ME); }
  function fa(n) { return String(n == null ? '' : n).replace(/[0-9]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[d]; }); }
  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }
  function uid(p) { return (p || 'x') + Math.random().toString(36).slice(2, 9); }
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function dayMs() { return 86400000; }
  function fmtDate(t) { try { return new Intl.DateTimeFormat('fa-IR', { month: 'short', day: 'numeric' }).format(new Date(t)); } catch (e) { return new Date(t).toLocaleDateString(); } }
  function fmtTime(t) { try { return new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(new Date(t)); } catch (e) { return ''; } }
  function ago(t) {
    if (!t) return '—';
    var s = Math.floor((Date.now() - t) / 1000);
    if (s < 60) return 'لحظه‌ای پیش';
    if (s < 3600) return fa(Math.floor(s / 60)) + ' دقیقه پیش';
    if (s < 86400) return fa(Math.floor(s / 3600)) + ' ساعت پیش';
    return fa(Math.floor(s / 86400)) + ' روز پیش';
  }
  function toast(m, k) {
    var t = el('toast'); if (!t) return;
    t.textContent = m; t.className = 'toast show ' + (k || '');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.className = 'toast ' + (k || ''); }, 3600);
  }
  function member(id) { return S.members.filter(function (m) { return m.id === id; })[0] || null; }
  function assignment(id) { return S.assignments.filter(function (a) { return a.id === id; })[0] || null; }
  function isSuper() { return !!ME && ME.role === 'super'; }
  function meId() { return ME ? ME.id : ''; }
  function teammates() { return S.members.filter(function (m) { return m.role === 'member'; }); }
  function hue(i) { return HUES[Math.abs(i || 0) % HUES.length]; }
  function online(m) { return m.lastSeen && Date.now() - m.lastSeen < 180000; }
  function kindLabel(k) { return k === 'class' ? 'کلاس و مدرسه' : k === 'company' ? 'شرکت' : 'تیم کاری'; }

  function loadMe() { try { return JSON.parse(localStorage.getItem(MEKEY) || 'null'); } catch (e) { return null; } }
  function saveMe(m) { ME = m; try { localStorage.setItem(MEKEY, JSON.stringify(m)); } catch (e) {} }
  function linkCfg() { try { return JSON.parse(localStorage.getItem(LINKCFG) || 'null'); } catch (e) { return null; } }
  function setLink(c) { try { c ? localStorage.setItem(LINKCFG, JSON.stringify(c)) : localStorage.removeItem(LINKCFG); } catch (e) {} }

  /* ---------- data ---------- */
  function seedDemo(ownerId, ownerName) {
    var now = Date.now(), d = dayMs();
    var members = [
      { id: ownerId, name: ownerName, role: 'super', hue: 0, joined: now - 40 * d, lastSeen: now },
      { id: 'm2', name: 'هم‌تیمی یک', role: 'member', hue: 1, joined: now - 32 * d, lastSeen: now - 25 * 60000 },
      { id: 'm3', name: 'هم‌تیمی دو', role: 'member', hue: 2, joined: now - 30 * d, lastSeen: now - 3 * 3600000 },
      { id: 'm4', name: 'هم‌تیمی سه', role: 'member', hue: 3, joined: now - 28 * d, lastSeen: now - 40 * 60000 },
      { id: 'm5', name: 'هم‌تیمی چهار', role: 'member', hue: 4, joined: now - 21 * d, lastSeen: now - 2 * d },
      { id: 'm6', name: 'هم‌تیمی پنج', role: 'member', hue: 5, joined: now - 14 * d, lastSeen: now - 6 * 3600000 }
    ];
    var A = [
      ['گزارش هفتگی فروش', 'اعداد هفته را در جدول وارد کن و نمودار بساز.', 3, 25, 12, 2],
      ['بازبینی ۲۰ قرارداد', 'هر قرارداد را با چک‌لیست بررسی و امضا کن.', 4, 40, 20, 1],
      ['خلاصهٔ جلسهٔ دوشنبه', 'یک صفحه صورت‌جلسه با تصمیم‌ها.', 2, 15, 1, 4],
      ['طراحی کمپین تبلیغاتی', 'پیشنهاد کامل با بودجه و زمان‌بندی.', 5, 90, 1, 6],
      ['پاسخ به تیکت‌های پشتیبانی', 'سی تیکت باز را ببند.', 1, 10, 30, 3],
      ['۲۰ تست سنگین نرم‌افزار', 'سناریوهای مرزی بدون ابزار خودکار.', 5, 60, 20, 2],
      ['به‌روزرسانی مستندات', 'پانزده صفحهٔ قدیمی را اصلاح کن.', 1, 8, 15, -1],
      ['بازبینی کد هم‌تیمی', 'یک pull request کامل را بررسی کن.', 4, 50, 1, 5]
    ];
    var assignments = A.map(function (r, i) {
      return { id: 'a' + (i + 1), title: r[0], note: r[1], diff: r[2], est: r[3], count: r[4],
        due: now + r[5] * d, created: now - (9 - i) * d, order: i,
        assignees: ['m2', 'm3', 'm4', 'm5', 'm6'], createdBy: ownerId };
    });
    var subs = [];
    function sub(a, m, mins, cnt, at) { subs.push({ id: uid('s'), aid: a, mid: m, done: true, minutes: mins, count: cnt, at: at }); }
    sub('a1', 'm2', 27, 12, now - 2 * d); sub('a1', 'm3', 31, 12, now - 2 * d + 3600000);
    sub('a1', 'm5', 22, 12, now - d); sub('a3', 'm2', 14, 1, now - 3 * d);
    sub('a3', 'm5', 18, 1, now - 3 * d + 5400000); sub('a5', 'm3', 11, 30, now - 4 * d);
    sub('a5', 'm6', 9, 30, now - 4 * d + 1800000); sub('a7', 'm2', 7, 15, now - 5 * d);
    sub('a7', 'm6', 6, 15, now - 5 * d + 900000); sub('a2', 'm3', 44, 20, now - 6 * 3600000);
    sub('a2', 'm4', 4, 20, now - 40 * 60000); sub('a6', 'm4', 6, 20, now - 32 * 60000);
    sub('a4', 'm3', 96, 1, now - 2 * d); sub('a8', 'm5', 52, 1, now - d);
    var msgs = [
      { id: uid('c'), ch: 'general', by: ownerId, text: 'سلام؛ گزارش هفتگی تا فردا شب مهلت دارد.', at: now - 5 * 3600000 },
      { id: uid('c'), ch: 'general', by: 'm3', text: 'بر مورد هفتم راهنمایی می‌خواستم.', at: now - 4 * 3600000 },
      { id: uid('c'), ch: 'general', by: ownerId, text: 'از چک‌لیست پیوست شروع کن.', at: now - 3.6 * 3600000 },
      { id: uid('c'), ch: 'general', by: 'm2', text: 'گزارش هفته را فرستادم.', at: now - 2 * 3600000 },
      { id: uid('c'), ch: 'a6', by: 'm4', text: 'همهٔ بیست تست را انجام دادم.', at: now - 30 * 60000 }
    ];
    return { v: 3, demo: true, spaceId: 'demo', name: 'نمونهٔ تیم', kind: 'team', ownerId: ownerId,
      members: members, assignments: assignments, subs: subs, msgs: msgs, resolved: [], invites: [], updatedAt: now };
  }
  function freshSpace(ownerId, ownerName) {
    var now = Date.now();
    return { v: 3, demo: false, spaceId: '', name: 'تیم من', kind: 'team', ownerId: ownerId,
      members: [{ id: ownerId, name: ownerName, role: 'super', hue: 0, joined: now, lastSeen: now }],
      assignments: [], subs: [], msgs: [], resolved: [], invites: [], updatedAt: now };
  }
  function persist() {
    if (!ready()) return;
    S.updatedAt = Date.now();
    try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) {}
    if (vault && !applying) {
      clearTimeout(pushTimer);
      pushTimer = setTimeout(function () {
        vault.push(S, {}).then(function (ok) {
          if (!ok && !warned) { warned = true; toast('ذخیره روی سرور انجام نشد؛ فعلاً روی همین دستگاه نگه داشته شد.', 'bad'); }
        });
      }, 500);
    }
  }
  function heartbeat() {
    if (!ready()) return;
    var m = member(meId()); if (!m) return;
    m.lastSeen = Date.now(); persist();
  }

  /* ---------- anomalies ---------- */
  function subsOf(mid) { return S.subs.filter(function (s) { return s.done && (!mid || s.mid === mid); }); }
  function detect() {
    if (!ready()) return [];
    var out = [], winMs = ui.win * 60000;
    teammates().filter(function (m) { return ui.scope === 'all' || m.id === ui.scope; }).forEach(function (m) {
      var mine = subsOf(m.id).slice().sort(function (a, b) { return a.at - b.at; });
      if (ui.speedOn) {
        mine.forEach(function (s) {
          var a = assignment(s.aid); if (!a || a.diff < ui.hard) return;
          var expected = a.est * (s.count / Math.max(1, a.count));
          var spent = Math.max(0.2, s.minutes - ui.grace);
          var ratio = expected / spent;
          if (ratio >= ui.ratio && spent <= Math.max(4, expected / ui.ratio)) {
            out.push({ id: 'sp:' + s.id, kind: 'speed', mid: m.id, aid: a.id, at: s.at,
              sev: ratio >= ui.ratio * 2 ? 'high' : 'mid',
              title: m.name + ' — «' + a.title + '» خیلی سریع بسته شد',
              meta: fa(s.count) + ' آیتم سخت در ' + fa(s.minutes) + ' دقیقه؛ برآورد ' + fa(Math.round(expected)) + ' دقیقه بود.',
              facts: [['سرعت', fa(ratio.toFixed(1)) + '×'], ['سختی', fa(a.diff)], ['زمان', fa(s.minutes) + ' دقیقه']] });
          }
        });
      }
      if (ui.burstOn) {
        for (var i = 0; i < mine.length; i++) {
          var start = mine[i].at, total = 0, items = [];
          for (var j = i; j < mine.length && mine[j].at - start <= winMs; j++) {
            var a2 = assignment(mine[j].aid);
            if (a2 && a2.diff >= ui.hard) { total += mine[j].count; items.push(mine[j]); }
          }
          if (total >= ui.burst && items.length > 1) {
            var span = Math.max(1, Math.round((items[items.length - 1].at - start) / 60000));
            out.push({ id: 'bu:' + m.id + ':' + start, kind: 'burst', mid: m.id, aid: items[0].aid, at: items[items.length - 1].at,
              sev: total >= ui.burst * 1.6 ? 'high' : 'mid',
              title: m.name + ' — رگبار تکلیف سخت',
              meta: fa(total) + ' آیتم با سختی ' + fa(ui.hard) + ' به بالا در ' + fa(span) + ' دقیقه ثبت شده.',
              facts: [['تعداد', fa(total)], ['بازه', fa(span) + ' دقیقه'], ['تکلیف‌ها', fa(items.length)]] });
            break;
          }
        }
      }
    });
    var seen = {};
    return out.filter(function (f) { if (seen[f.id]) return false; seen[f.id] = 1; return true; })
      .sort(function (a, b) { return (b.sev === 'high') - (a.sev === 'high') || b.at - a.at; });
  }
  function progressOf(a, mid) {
    var targets = mid ? [mid] : a.assignees, done = 0;
    targets.forEach(function (t) { if (S.subs.some(function (s) { return s.aid === a.id && s.mid === t && s.done; })) done++; });
    return targets.length ? done / targets.length : 0;
  }
  function mySub(aid) { return S.subs.filter(function (s) { return s.aid === aid && s.mid === meId(); })[0] || null; }
  function openCountFor(mid) {
    return S.assignments.filter(function (a) {
      if (a.assignees.indexOf(mid) === -1) return false;
      return !S.subs.some(function (s) { return s.aid === a.id && s.mid === mid && s.done; });
    }).length;
  }
  function visibleTasks() {
    var q = ui.q.trim().toLowerCase(), now = Date.now();
    var list = S.assignments.filter(function (a) {
      if (!isSuper() && a.assignees.indexOf(meId()) === -1) return false;
      if (isSuper() && ui.who !== 'all' && a.assignees.indexOf(ui.who) === -1) return false;
      if (ui.diff === '4' && a.diff < 4) return false;
      if (ui.diff === '5' && a.diff !== 5) return false;
      if (ui.diff === '1' && a.diff !== 1) return false;
      var p = isSuper() ? progressOf(a) : (mySub(a.id) && mySub(a.id).done ? 1 : 0);
      if (ui.state === 'open' && p >= 1) return false;
      if (ui.state === 'done' && p < 1) return false;
      if (ui.state === 'late' && (a.due >= now || p >= 1)) return false;
      if (!q) return true;
      return (a.title + ' ' + a.note).toLowerCase().indexOf(q) !== -1;
    });
    list.sort(function (a, b) {
      if (ui.sort === 'diff') return b.diff - a.diff || a.due - b.due;
      if (ui.sort === 'new') return b.created - a.created;
      if (ui.sort === 'prog') return progressOf(a) - progressOf(b);
      if (ui.sort === 'order') return a.order - b.order;
      return a.due - b.due;
    });
    return list;
  }

  /* ---------- render ---------- */
  function renderStats() {
    var now = Date.now();
    var mine = isSuper() ? S.assignments : S.assignments.filter(function (a) { return a.assignees.indexOf(meId()) !== -1; });
    var doneCount = S.subs.filter(function (s) { return s.done && (isSuper() || s.mid === meId()); }).length;
    var late = mine.filter(function (a) { return a.due < now && progressOf(a, isSuper() ? null : meId()) < 1; }).length;
    var flags = detect().filter(function (f) { return S.resolved.indexOf(f.id) === -1; });
    var mins = S.subs.filter(function (s) { return isSuper() || s.mid === meId(); }).reduce(function (t, s) { return t + (s.minutes || 0); }, 0);
    var tm = teammates();
    var cards = [
      { v: fa(mine.length), l: isSuper() ? 'تکلیف داده‌شده' : 'تکلیف من', s: fa(tm.length) + ' هم‌تیمی', c1: '#0ea5a0', c2: '#22d3ee' },
      { v: fa(doneCount), l: 'ثبت انجام', s: 'مجموع ثبت‌ها', c1: '#5b5bf0', c2: '#8b5cf6' },
      { v: fa(late), l: 'عقب‌افتاده', s: 'مهلت گذشته', c1: '#ffb020', c2: '#ff8a3d' },
      { v: fa(flags.length), l: 'هشدار باز', s: ui.auto ? 'تشخیص خودکار روشن' : 'تشخیص خاموش', c1: '#ff3d7f', c2: '#ef4444' },
      { v: fa(tm.filter(online).length), l: 'آنلاین الان', s: 'در ۳ دقیقهٔ اخیر', c1: '#a3e635', c2: '#22c55e' },
      { v: fa(Math.round(mins / 60 * 10) / 10), l: 'ساعت ثبت‌شده', s: 'زمان واقعی کار', c1: '#38bdf8', c2: '#5b5bf0' }
    ];
    el('stats').innerHTML = cards.map(function (c) {
      return '<div class="stat" style="--c1:' + c.c1 + ';--c2:' + c.c2 + '"><b>' + c.v + '</b><span>' + c.l + '</span><i>' + c.s + '</i></div>';
    }).join('');
  }
  function barBlock(node, data) {
    if (!node) return;
    if (!data.length) { node.innerHTML = '<div class="empty">داده‌ای نیست.</div>'; return; }
    var max = Math.max.apply(null, data.map(function (d) { return d.v; }).concat([1]));
    node.innerHTML = data.map(function (d, i) {
      var h = Math.max(5, Math.round(d.v / max * 140));
      var c = d.c || hue(i);
      return '<div class="bc"><div class="bb" style="height:' + h + 'px;background:linear-gradient(180deg,' + c + ',' + c + '66)"><b>' + fa(d.v) + '</b></div><span class="bl">' + esc(d.l) + '</span></div>';
    }).join('');
  }
  function renderCharts() {
    barBlock(el('memberBars'), teammates().map(function (m) {
      var total = S.assignments.filter(function (a) { return a.assignees.indexOf(m.id) !== -1; }).length;
      var done = S.subs.filter(function (s) { return s.mid === m.id && s.done; }).length;
      return { l: m.name.slice(0, 12), v: total ? Math.round(done / total * 100) : 0, c: hue(m.hue) };
    }));
    el('progHint').textContent = 'درصد تکلیف انجام‌شده';
    barBlock(el('diffBars'), [1, 2, 3, 4, 5].map(function (d, i) {
      return { l: fa(d), v: S.assignments.filter(function (a) { return a.diff === d; }).length,
        c: ['#22c55e', '#a3e635', '#ffb020', '#ff8a3d', '#ff3d7f'][i] };
    }));
    var days = [];
    for (var i = 6; i >= 0; i--) {
      var t0 = new Date(); t0.setHours(0, 0, 0, 0); t0.setDate(t0.getDate() - i);
      var a = t0.getTime(), b = a + dayMs();
      days.push({ l: fmtDate(a), c: hue(6 - i),
        v: S.subs.filter(function (s) { return s.done && s.at >= a && s.at < b && (isSuper() || s.mid === meId()); })
          .reduce(function (t, s) { return t + s.count; }, 0) });
    }
    barBlock(el('weekBars'), days);
  }
  function renderFlags() {
    var all = detect();
    var list = ui.showResolved ? all : all.filter(function (f) { return S.resolved.indexOf(f.id) === -1; });
    el('flagHint').textContent = fa(all.length) + ' مورد شناسایی شد';
    if (!isSuper()) { el('flags').innerHTML = '<div class="empty">این بخش فقط برای سرپرست است.</div>'; return; }
    el('flags').innerHTML = list.length ? list.map(function (f) {
      var res = S.resolved.indexOf(f.id) !== -1;
      return '<div class="flag ' + (f.sev === 'high' ? '' : 'mid') + (res ? ' resolved' : '') + '">' +
        '<span class="fsev">' + (f.sev === 'high' ? '!' : '؟') + '</span>' +
        '<div class="fbody"><div class="ftitle">' + esc(f.title) + '</div><div class="fmeta">' + esc(f.meta) + '</div>' +
        '<div class="facts">' + f.facts.map(function (x) { return '<span class="fact hot">' + esc(x[0]) + ': ' + esc(x[1]) + '</span>'; }).join('') +
        '<span class="fact">' + esc(ago(f.at)) + '</span></div></div>' +
        '<div class="tside"><button class="btn ghost sm" data-open-member="' + f.mid + '">پرونده</button>' +
        '<button class="btn ' + (res ? 'ghost' : 'primary') + ' sm" data-resolve="' + esc(f.id) + '">' + (res ? 'بازکردن' : 'بررسی شد') + '</button></div></div>';
    }).join('') : '<div class="empty">هشدار باز وجود ندارد.</div>';
  }
  function renderTasks() {
    var list = visibleTasks(), now = Date.now();
    el('tabTaskCnt').textContent = isSuper() ? '' : fa(list.filter(function (a) { var s = mySub(a.id); return !s || !s.done; }).length);
    el('bulk').hidden = !(isSuper() && ui.sel.length);
    el('bulkCount').textContent = fa(ui.sel.length) + ' تکلیف انتخاب شد';
    var fw = el('fWho');
    fw.hidden = !isSuper();
    if (isSuper()) {
      var cur = ui.who;
      fw.innerHTML = '<option value="all">همهٔ هم‌تیمی‌ها</option>' + teammates().map(function (m) {
        return '<option value="' + m.id + '">' + esc(m.name) + '</option>';
      }).join('');
      fw.value = cur;
    }
    el('newTask').hidden = !isSuper();
    el('taskList').innerHTML = list.length ? list.map(function (a) {
      var p = isSuper() ? progressOf(a) : (mySub(a.id) && mySub(a.id).done ? 1 : 0);
      var late = a.due < now && p < 1, s = mySub(a.id);
      var names = a.assignees.map(function (id) { var m = member(id); return m ? m.name : '؟'; }).join('، ');
      return '<article class="task' + (ui.sel.indexOf(a.id) !== -1 ? ' sel' : '') + '" draggable="' + (isSuper() ? 'true' : 'false') + '" data-id="' + a.id + '">' +
        (isSuper() ? '<input type="checkbox" class="tpick" data-pick="' + a.id + '"' + (ui.sel.indexOf(a.id) !== -1 ? ' checked' : '') + '>' : '') +
        '<div class="tmain"><div class="ttitle">' + esc(a.title) +
          '<span class="chip d' + a.diff + '">سختی ' + fa(a.diff) + '</span>' +
          (late ? '<span class="chip late">عقب‌افتاده</span>' : (p >= 1 ? '<span class="chip done">انجام شد</span>' : '')) +
          (!isSuper() ? '<span class="chip proj">از طرف سرپرست</span>' : '') + '</div>' +
        '<div class="tnote">' + esc(a.note) + '</div>' +
        '<div class="tmeta"><span class="chip">مهلت ' + esc(fmtDate(a.due)) + '</span><span class="chip">' + fa(a.count) + ' آیتم</span>' +
        '<span class="chip">≈ ' + fa(a.est) + ' دقیقه</span>' +
        (isSuper() ? '<span class="chip">' + esc(names || 'بدون گیرنده') + '</span>' : (s ? '<span class="chip">' + fa(s.minutes) + ' دقیقه ثبت شد</span>' : '')) + '</div>' +
        '<div class="prog"><i style="width:' + Math.round(p * 100) + '%"></i></div></div>' +
        '<div class="tside"><button class="btn ghost sm" data-open="' + a.id + '">جزئیات</button>' +
        (!isSuper() ? '<button class="btn ' + (s && s.done ? 'ghost' : 'primary') + ' sm" data-toggle="' + a.id + '">' + (s && s.done ? 'لغو انجام' : 'انجام دادم') + '</button>' : '') +
        '</div></article>';
    }).join('') : '<div class="empty">' + (isSuper() && !teammates().length ? 'اول از تب «هم‌تیمی‌ها» کسی را اضافه یا دعوت کن، بعد تکلیف بده.' : 'تکلیفی با این فیلترها نیست.') + '</div>';
  }
  function renderPeople() {
    var q = ui.pq.trim().toLowerCase(), flags = detect();
    var list = teammates().filter(function (m) {
      if (q && m.name.toLowerCase().indexOf(q) === -1) return false;
      if (ui.pFilter === 'online' && !online(m)) return false;
      if (ui.pFilter === 'idle' && openCountFor(m.id) === 0) return false;
      if (ui.pFilter === 'flag' && !flags.some(function (f) { return f.mid === m.id && S.resolved.indexOf(f.id) === -1; })) return false;
      return true;
    });
    el('tabPeopleCnt').textContent = fa(teammates().length);
    el('newMember').hidden = !isSuper();
    el('peopleList').innerHTML = list.length ? list.map(function (m) {
      var mine = S.assignments.filter(function (a) { return a.assignees.indexOf(m.id) !== -1; });
      var done = S.subs.filter(function (s) { return s.mid === m.id && s.done; }).length;
      var mins = S.subs.filter(function (s) { return s.mid === m.id; }).reduce(function (t, s) { return t + s.minutes; }, 0);
      var fl = flags.filter(function (f) { return f.mid === m.id && S.resolved.indexOf(f.id) === -1; }).length;
      return '<article class="person"><div class="phead"><span class="av" style="background:linear-gradient(135deg,' + hue(m.hue) + ',' + hue(m.hue + 2) + ')">' + esc(m.name.charAt(0)) + '</span>' +
        '<div><div class="pname">' + esc(m.name) + '</div><div class="prole"><span class="pres' + (online(m) ? ' on' : '') + '"></span>' +
        (online(m) ? 'آنلاین' : 'آخرین بازدید ' + esc(ago(m.lastSeen || m.joined))) + '</div></div></div>' +
        '<div class="prog"><i style="width:' + (mine.length ? Math.round(done / mine.length * 100) : 0) + '%"></i></div>' +
        '<div class="pgrid"><div class="pbox"><b>' + fa(done) + '/' + fa(mine.length) + '</b><span>تکلیف</span></div>' +
        '<div class="pbox"><b>' + fa(mins) + '</b><span>دقیقه</span></div>' +
        '<div class="pbox"><b>' + fa(fl) + '</b><span>هشدار باز</span></div>' +
        '<div class="pbox"><b>' + esc(fmtDate(m.joined)) + '</b><span>پیوست</span></div></div>' +
        '<div class="row" style="margin-top:10px"><button class="btn ghost sm" data-open-member="' + m.id + '">پرونده</button>' +
        (isSuper() ? '<button class="btn primary sm" data-assign-to="' + m.id + '">تکلیف بده</button>' +
          '<button class="btn danger sm" data-del-member="' + m.id + '">حذف</button>' : '') + '</div></article>';
    }).join('') : '<div class="empty">هنوز هم‌تیمی‌ای نداری؛ «افزودن دستی» یا لینک دعوت را استفاده کن.</div>';
  }
  function inviteLink(c, inv) { return location.origin + '/team/#v=' + c.id + '.' + c.key + '&j=' + inv.token; }
  function renderInvite() {
    var c = linkCfg(), inv = (S.invites || []).filter(function (i) { return i.on; })[0];
    var live = !!c && !!inv;
    el('invitePill').textContent = live ? 'زنده' : (c ? 'لینک نساخته' : 'آفلاین');
    el('invitePill').className = 'pill' + (live ? ' live' : '');
    el('inviteRow').hidden = !live;
    el('inviteNew').hidden = !live;
    el('inviteShare').hidden = !live;
    el('inviteMake').hidden = live;
    el('inviteMake').textContent = c ? 'ساخت لینک دعوت' : 'روشن کردن فضای زنده و ساخت لینک';
    if (live) el('inviteText').textContent = inviteLink(c, inv);
    el('inviteNote').textContent = live
      ? 'هرکس این لینک را باز کند، نامش را می‌نویسد و همان لحظه اینجا دیده می‌شود.'
      : 'بدون سرور هم می‌توانی با «افزودن دستی» هم‌تیمی بسازی و تکلیف بدهی؛ لینک دعوت فقط برای پیوستن خودِ افراد از دستگاه خودشان است.';
    el('inviteCard').hidden = !isSuper();
  }
  function renderChat() {
    var chans = [{ id: 'general', name: 'گفتگوی تیم' }].concat(S.assignments.slice(0, 10).map(function (a) { return { id: a.id, name: a.title }; }));
    el('channels').innerHTML = chans.map(function (c) {
      return '<button class="chan' + (channel === c.id ? ' on' : '') + '" data-ch="' + c.id + '">' + esc(c.name) + '</button>';
    }).join('');
    var cur = chans.filter(function (c) { return c.id === channel; })[0] || chans[0];
    el('chatTitle').textContent = cur.name;
    var list = S.msgs.filter(function (m) { return m.ch === channel; }).sort(function (a, b) { return a.at - b.at; });
    el('chatHint').textContent = fa(list.length) + ' پیام';
    el('msgs').innerHTML = list.length ? list.map(function (m) {
      var u = member(m.by);
      var role = u && u.role === 'super' ? ' · سرپرست' : '';
      return '<div class="msg' + (m.by === meId() ? ' me' : '') + '"><b>' + esc(u ? u.name : 'عضو') + role + '</b>' + esc(m.text) +
        '<time>' + esc(fmtTime(m.at)) + ' · ' + esc(ago(m.at)) + '</time></div>';
    }).join('') : '<div class="empty">هنوز پیامی در این کانال نیست.</div>';
    el('msgs').scrollTop = el('msgs').scrollHeight;
  }
  function renderSaved() {
    var presets = [{ n: 'همه', f: { diff: 'all', state: 'all', sort: 'due' } },
      { n: 'سختِ باز', f: { diff: '4', state: 'open', sort: 'diff' } },
      { n: 'عقب‌افتاده', f: { diff: 'all', state: 'late', sort: 'due' } }].concat(ui.saved);
    el('savedViews').innerHTML = presets.map(function (p, i) {
      var on = ui.diff === p.f.diff && ui.state === p.f.state && ui.sort === p.f.sort;
      return '<button class="sv' + (on ? ' on' : '') + '" data-sv="' + i + '">' + esc(p.n) + '</button>';
    }).join('') + (isSuper() ? '<button class="sv" id="saveView">+ ذخیرهٔ نمای فعلی</button>' : '');
    el('savedViews').querySelectorAll('[data-sv]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = presets[Number(b.dataset.sv)];
        ui.diff = p.f.diff; ui.state = p.f.state; ui.sort = p.f.sort;
        el('fDiff').value = ui.diff; el('fState').value = ui.state; el('sortBy').value = ui.sort;
        renderTasks(); renderSaved();
      });
    });
    var sv = el('saveView');
    if (sv) sv.addEventListener('click', function () {
      var n = window.prompt('نام این نما:', 'نمای من'); if (!n) return;
      ui.saved.push({ n: n.slice(0, 18), f: { diff: ui.diff, state: ui.state, sort: ui.sort } });
      try { localStorage.setItem(VIEWS, JSON.stringify(ui.saved)); } catch (e) {}
      renderSaved(); toast('نما ذخیره شد.', 'ok');
    });
  }
  function renderSpace() {
    var c = linkCfg();
    el('linkPill').textContent = c ? 'زنده' : 'محلی';
    el('linkPill').className = 'pill' + (c ? ' live' : '');
    el('disconnectBtn').hidden = !c;
    el('spaceStats').innerHTML =
      '<div class="pbox"><b>' + fa(teammates().length) + '</b><span>هم‌تیمی</span></div>' +
      '<div class="pbox"><b>' + fa(S.assignments.length) + '</b><span>تکلیف</span></div>' +
      '<div class="pbox"><b>' + fa(S.subs.length) + '</b><span>ثبت</span></div>' +
      '<div class="pbox"><b>' + fa(S.msgs.length) + '</b><span>پیام</span></div>';
    el('spaceInput').value = S.name;
    el('kindInput').value = S.kind;
    el('spaceInput').disabled = !isSuper();
    el('kindInput').disabled = !isSuper();
    el('freshSpace').hidden = !isSuper();
  }
  function renderAll() {
    if (!ready()) return;
    document.body.classList.toggle('compact', ui.density === 'compact');
    el('spaceName').textContent = S.name;
    el('spaceKind').textContent = kindLabel(S.kind) + (S.demo ? ' · نمونه' : '');
    el('mePill').textContent = ME.name + ' · ' + (isSuper() ? 'سرپرست' : 'هم‌تیمی');
    el('mePill').className = 'mepill' + (isSuper() ? ' super' : '');
    renderStats(); renderCharts(); renderFlags(); renderTasks(); renderPeople(); renderInvite(); renderChat(); renderSaved(); renderSpace();
    var sc = el('rScope'), cur = ui.scope;
    sc.innerHTML = '<option value="all">همهٔ هم‌تیمی‌ها</option>' + teammates().map(function (m) {
      return '<option value="' + m.id + '">' + esc(m.name) + '</option>';
    }).join('');
    sc.value = cur;
    var open = detect().filter(function (f) { return S.resolved.indexOf(f.id) === -1; }).length;
    if (S.demo && isSuper()) showRibbon('این فضای نمونه است تا کارکرد را ببینی.', 'ساخت فضای واقعی', function () { goView('link'); });
    else if (!linkCfg() && isSuper()) showRibbon('فضای تو آفلاین است؛ برای دعوت از دستگاه خودِ افراد روشنش کن.', 'دعوت هم‌تیمی', function () { goView('people'); });
    else if (isSuper() && ui.auto && open) showRibbon(fa(open) + ' هشدار سرعتی باز داری.', 'دیدن', function () { goView('dash'); });
    else if (!isSuper()) {
      var left = openCountFor(meId());
      if (left) showRibbon(fa(left) + ' تکلیف از طرف سرپرست باز داری.', 'دیدن تکلیف‌ها', function () { goView('tasks'); });
      else hideRibbon();
    } else hideRibbon();
  }
  function showRibbon(t, actLabel, act) {
    el('ribbonText').textContent = t;
    var b = el('ribbonAct');
    if (actLabel) { b.hidden = false; b.textContent = actLabel; b.onclick = act; } else b.hidden = true;
    el('ribbon').hidden = false; document.body.classList.add('hasribbon');
  }
  function hideRibbon() { el('ribbon').hidden = true; document.body.classList.remove('hasribbon'); }
  function goView(v) {
    ui.view = v;
    document.querySelectorAll('.tab').forEach(function (t) { t.classList.toggle('active', t.dataset.v === v); });
    document.querySelectorAll('.view').forEach(function (x) { x.classList.toggle('active', x.id === 'v-' + v); });
    if (v === 'chat') renderChat();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------- mutations ---------- */
  function withUndo(text, fn) {
    var snap = JSON.stringify(S);
    fn(); persist(); renderAll();
    undoStack.push(snap);
    el('undoText').textContent = text; el('undo').hidden = false;
    clearTimeout(withUndo._t);
    withUndo._t = setTimeout(function () { el('undo').hidden = true; }, 9000);
  }
  function toggleDone(aid) {
    var a = assignment(aid); if (!a) return;
    var s = mySub(aid);
    if (s && s.done) { withUndo('انجام لغو شد.', function () { s.done = false; }); return; }
    var mins = window.prompt('چند دقیقه برایش وقت گذاشتی؟', String(a.est));
    if (mins === null) return;
    var m = clamp(parseInt(mins, 10) || 0, 0, 600);
    withUndo('انجام ثبت شد.', function () {
      if (s) { s.done = true; s.minutes = m; s.count = a.count; s.at = Date.now(); }
      else S.subs.push({ id: uid('s'), aid: aid, mid: meId(), done: true, minutes: m, count: a.count, at: Date.now() });
    });
    toast('ثبت شد؛ سرپرست می‌بیند.', 'ok');
  }
  function openTask(id) {
    var a = assignment(id); if (!a) return;
    var subs = S.subs.filter(function (s) { return s.aid === id; });
    el('drawerBody').innerHTML =
      '<div class="dtitle">' + esc(a.title) + '</div>' +
      '<div class="dsub">ساخته‌شده ' + esc(fmtDate(a.created)) + ' · مهلت ' + esc(fmtDate(a.due)) + '</div>' +
      (!isSuper() ? '<div class="fromproj">این کار از طرف سرپرست «' + esc(S.name) + '» به تو داده شده و مال خودت نیست.</div>' : '') +
      '<p class="lead">' + esc(a.note) + '</p>' +
      '<div class="dgrid"><div class="pbox"><b>' + fa(a.diff) + '</b><span>سختی</span></div>' +
      '<div class="pbox"><b>' + fa(a.count) + '</b><span>تعداد آیتم</span></div>' +
      '<div class="pbox"><b>' + fa(a.est) + '</b><span>دقیقه برآورد</span></div>' +
      '<div class="pbox"><b>' + Math.round(progressOf(a) * 100) + '%</b><span>پیشرفت</span></div></div>' +
      '<div class="dsec">ثبت‌ها</div>' +
      (subs.length ? subs.map(function (s) {
        var u = member(s.mid);
        return '<div class="subrow"><span class="av" style="background:linear-gradient(135deg,' + hue(u ? u.hue : 0) + ',' + hue((u ? u.hue : 0) + 2) + ')">' + esc(u ? u.name.charAt(0) : '؟') + '</span>' +
          '<span class="g">' + esc(u ? u.name : 'عضو') + '<small>' + fa(s.count) + ' آیتم · ' + fa(s.minutes) + ' دقیقه · ' + esc(ago(s.at)) + '</small></span>' +
          '<span class="chip ' + (s.done ? 'done' : '') + '">' + (s.done ? 'انجام' : 'باز') + '</span></div>';
      }).join('') : '<div class="empty">هنوز ثبتی نیست.</div>') +
      (isSuper() ? '<div class="dsec">ویرایش</div>' +
        '<label class="fld"><span>عنوان</span><input class="inp" id="edTitle" value="' + esc(a.title) + '" maxlength="80"></label>' +
        '<label class="fld"><span>توضیح</span><textarea class="inp" id="edNote" rows="3" maxlength="400">' + esc(a.note) + '</textarea></label>' +
        '<div class="dgrid"><label class="fld"><span>سختی</span><select class="sel" id="edDiff">' + [1, 2, 3, 4, 5].map(function (d) { return '<option value="' + d + '"' + (d === a.diff ? ' selected' : '') + '>' + fa(d) + '</option>'; }).join('') + '</select></label>' +
        '<label class="fld"><span>تعداد</span><input class="inp" id="edCount" type="number" min="1" max="500" value="' + a.count + '"></label>' +
        '<label class="fld"><span>دقیقه برآورد</span><input class="inp" id="edEst" type="number" min="1" max="600" value="' + a.est + '"></label>' +
        '<label class="fld"><span>مهلت (روز از امروز)</span><input class="inp" id="edDue" type="number" min="-30" max="120" value="' + Math.round((a.due - Date.now()) / dayMs()) + '"></label></div>' +
        '<div class="dsec">گیرندگان</div><div class="switches" id="edWho">' +
        teammates().map(function (m) { return '<label class="sw"><input type="checkbox" value="' + m.id + '"' + (a.assignees.indexOf(m.id) !== -1 ? ' checked' : '') + '><span>' + esc(m.name) + '</span></label>'; }).join('') + '</div>' +
        '<div class="row" style="margin-top:14px"><button class="btn primary sm" id="edSave">ذخیره</button><button class="btn danger sm" id="edDel">حذف تکلیف</button></div>' : '');
    el('drawer').hidden = false;
    if (isSuper()) {
      el('edSave').addEventListener('click', function () {
        var who = Array.prototype.slice.call(el('edWho').querySelectorAll('input:checked')).map(function (i) { return i.value; });
        withUndo('تکلیف ویرایش شد.', function () {
          a.title = el('edTitle').value.trim().slice(0, 80) || a.title;
          a.note = el('edNote').value.trim().slice(0, 400);
          a.diff = clamp(parseInt(el('edDiff').value, 10) || 3, 1, 5);
          a.count = clamp(parseInt(el('edCount').value, 10) || 1, 1, 500);
          a.est = clamp(parseInt(el('edEst').value, 10) || 10, 1, 600);
          a.due = Date.now() + (parseInt(el('edDue').value, 10) || 0) * dayMs();
          if (who.length) a.assignees = who;
        });
        el('drawer').hidden = true; toast('ذخیره شد.', 'ok');
      });
      el('edDel').addEventListener('click', function () {
        withUndo('تکلیف حذف شد.', function () {
          S.assignments = S.assignments.filter(function (x) { return x.id !== id; });
          S.subs = S.subs.filter(function (s) { return s.aid !== id; });
        });
        el('drawer').hidden = true;
      });
    }
  }
  function openMember(id) {
    var m = member(id); if (!m) return;
    var subs = S.subs.filter(function (s) { return s.mid === id; });
    var fl = detect().filter(function (f) { return f.mid === id; });
    el('drawerBody').innerHTML =
      '<div class="dtitle">' + esc(m.name) + '</div>' +
      '<div class="dsub">' + (m.role === 'super' ? 'سرپرست' : 'هم‌تیمی') + ' · از ' + esc(fmtDate(m.joined)) + ' · ' + (online(m) ? 'آنلاین' : 'آخرین بازدید ' + ago(m.lastSeen)) + '</div>' +
      '<div class="dgrid"><div class="pbox"><b>' + fa(subs.filter(function (s) { return s.done; }).length) + '</b><span>انجام‌شده</span></div>' +
      '<div class="pbox"><b>' + fa(subs.reduce(function (t, s) { return t + s.minutes; }, 0)) + '</b><span>دقیقه</span></div>' +
      '<div class="pbox"><b>' + fa(subs.reduce(function (t, s) { return t + s.count; }, 0)) + '</b><span>آیتم</span></div>' +
      '<div class="pbox"><b>' + fa(fl.length) + '</b><span>هشدار</span></div></div>' +
      (isSuper() ? '<div class="row"><button class="btn primary sm" data-assign-to="' + m.id + '">تکلیف تازه برای او</button></div>' : '') +
      '<div class="dsec">هشدارها</div>' +
      (fl.length ? fl.map(function (f) { return '<div class="subrow"><span class="g">' + esc(f.title) + '<small>' + esc(f.meta) + '</small></span></div>'; }).join('') : '<div class="empty">هشداری نیست.</div>') +
      '<div class="dsec">تاریخچه</div>' +
      (subs.length ? subs.slice().sort(function (a, b) { return b.at - a.at; }).map(function (s) {
        var a = assignment(s.aid);
        return '<div class="subrow"><span class="g">' + esc(a ? a.title : '—') + '<small>' + fa(s.count) + ' آیتم · ' + fa(s.minutes) + ' دقیقه · ' + esc(ago(s.at)) + '</small></span>' +
          '<span class="chip d' + (a ? a.diff : 1) + '">سختی ' + fa(a ? a.diff : 1) + '</span></div>';
      }).join('') : '<div class="empty">ثبتی نیست.</div>');
    el('drawer').hidden = false;
  }
  function newTaskModal(preWho) {
    var tm = teammates();
    if (!tm.length) { toast('اول یک هم‌تیمی اضافه یا دعوت کن.', 'bad'); goView('people'); return; }
    el('modalBody').innerHTML =
      '<div class="dtitle">تکلیف تازه</div><div class="dsub">برای هم‌تیمی‌ها ثبت می‌شود و در تیکوچی خودشان هم دیده می‌شود.</div>' +
      '<label class="fld"><span>عنوان</span><input class="inp" id="ntTitle" maxlength="80" placeholder="مثلاً گزارش هفتگی فروش"></label>' +
      '<label class="fld"><span>توضیح</span><textarea class="inp" id="ntNote" rows="3" maxlength="400" placeholder="چه چیزی باید تحویل شود؟"></textarea></label>' +
      '<div class="dgrid"><label class="fld"><span>سختی</span><select class="sel" id="ntDiff"><option value="1">۱ آسان</option><option value="2">۲</option><option value="3" selected>۳ متوسط</option><option value="4">۴ سخت</option><option value="5">۵ خیلی سخت</option></select></label>' +
      '<label class="fld"><span>تعداد آیتم</span><input class="inp" id="ntCount" type="number" min="1" max="500" value="10"></label>' +
      '<label class="fld"><span>دقیقه برآورد</span><input class="inp" id="ntEst" type="number" min="1" max="600" value="25"></label>' +
      '<label class="fld"><span>مهلت (روز)</span><input class="inp" id="ntDue" type="number" min="0" max="120" value="3"></label></div>' +
      '<div class="dsec">گیرندگان</div><div class="switches" id="ntWho">' +
      tm.map(function (m) { return '<label class="sw"><input type="checkbox" value="' + m.id + '"' + (!preWho || preWho === m.id ? ' checked' : '') + '><span>' + esc(m.name) + '</span></label>'; }).join('') + '</div>' +
      '<div class="row" style="margin-top:14px"><button class="btn primary" id="ntSave">ثبت تکلیف</button></div>';
    el('modal').hidden = false;
    el('ntSave').addEventListener('click', function () {
      var t = el('ntTitle').value.trim();
      if (t.length < 2) { toast('عنوان را بنویس.', 'bad'); return; }
      var who = Array.prototype.slice.call(el('ntWho').querySelectorAll('input:checked')).map(function (i) { return i.value; });
      if (!who.length) { toast('حداقل یک گیرنده انتخاب کن.', 'bad'); return; }
      withUndo('تکلیف ساخته شد.', function () {
        S.assignments.push({ id: uid('a'), title: t.slice(0, 80), note: el('ntNote').value.trim().slice(0, 400),
          diff: clamp(parseInt(el('ntDiff').value, 10) || 3, 1, 5),
          count: clamp(parseInt(el('ntCount').value, 10) || 1, 1, 500),
          est: clamp(parseInt(el('ntEst').value, 10) || 10, 1, 600),
          due: Date.now() + (parseInt(el('ntDue').value, 10) || 0) * dayMs(),
          created: Date.now(), order: S.assignments.length, assignees: who, createdBy: meId() });
      });
      el('modal').hidden = true; toast('تکلیف برای هم‌تیمی‌ها فرستاده شد.', 'ok');
    });
  }
  function newMemberModal() {
    el('modalBody').innerHTML =
      '<div class="dtitle">افزودن هم‌تیمی</div><div class="dsub">نام را بنویس؛ همین حالا می‌توانی برایش تکلیف بگذاری. بعداً با لینک دعوت از دستگاه خودش وارد می‌شود.</div>' +
      '<label class="fld"><span>نام</span><input class="inp" id="nmName" maxlength="40" placeholder="نام هم‌تیمی"></label>' +
      '<div class="row"><button class="btn primary" id="nmSave">افزودن</button></div>';
    el('modal').hidden = false;
    el('nmSave').addEventListener('click', function () {
      var n = el('nmName').value.trim();
      if (n.length < 2) { toast('نام را بنویس.', 'bad'); return; }
      withUndo('هم‌تیمی اضافه شد.', function () {
        var id = uid('m');
        S.members.push({ id: id, name: n.slice(0, 40), role: 'member', hue: S.members.length, joined: Date.now(), lastSeen: 0 });
        S.assignments.forEach(function (a) { if (a.due > Date.now()) a.assignees.push(id); });
      });
      el('modal').hidden = true; toast('اضافه شد؛ حالا می‌توانی تکلیف بدهی.', 'ok');
    });
  }
  function nameModal(title, sub, val, cb) {
    el('modalBody').innerHTML =
      '<div class="dtitle">' + esc(title) + '</div><div class="dsub">' + esc(sub) + '</div>' +
      '<label class="fld"><span>نام نمایشی</span><input class="inp" id="nmInput" maxlength="40" value="' + esc(val || '') + '" placeholder="نام نمایشی"></label>' +
      '<p class="hint">این نام فقط برای اعضای همین تیم دیده می‌شود؛ می‌توانی مستعار بنویسی.</p>' +
      '<div class="row"><button class="btn primary" id="nmOk">تأیید</button></div>';
    el('modal').hidden = false;
    var inp = el('nmInput');
    if (inp) setTimeout(function () { inp.focus(); }, 30);
    function ok() {
      var v = el('nmInput').value.trim();
      if (v.length < 2) { toast('نام را بنویس.', 'bad'); return; }
      el('modal').hidden = true; cb(v.slice(0, 40));
    }
    el('nmOk').addEventListener('click', ok);
    if (inp) inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') ok(); });
  }

  /* ---------- vault ---------- */
  function connect(id, key, joinToken) {
    if (!window.TikoVault || !window.TikoVault.supported()) {
      toast('رمزنگاری امن در این مرورگر نیست؛ فضا روی همین دستگاه کار می‌کند.', 'bad');
      return;
    }
    if (vault) vault.close();
    firstSnap = false; warned = false;
    pendingJoin = joinToken || null;
    setLink({ id: id, key: key });
    vault = window.TikoVault.open('teamSpaces', id, key, function (plain) {
      if (!plain || !plain.members) return;
      if (!firstSnap) {
        firstSnap = true;
        if (pendingJoin) { var tok = pendingJoin; pendingJoin = null; doJoin(tok, plain); return; }
      }
      if ((plain.updatedAt || 0) >= (S.updatedAt || 0)) {
        applying = true; S = plain;
        try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) {}
        applying = false;
        renderAll();
      }
    }, function (r) {
      if (r === 'empty') {
        if (pendingJoin) { toast('این لینک دعوت هنوز روی سرور ثبت نشده؛ از سرپرست بخواه یک‌بار صفحه را باز کند.', 'bad'); pendingJoin = null; return; }
        if (vault) { S.spaceId = id; vault.push(S, {}); }
        return;
      }
      if (r === 'network' && !warned) { warned = true; toast('اتصال به سرور برقرار نشد؛ تغییرها روی همین دستگاه ذخیره می‌شوند.', 'bad'); }
      if (r === 'decrypt') toast('کلید این لینک با داده‌های سرور نمی‌خواند.', 'bad');
    });
    if (!joinToken) { S.spaceId = id; S.demo = false; persist(); }
    renderAll();
  }
  function doJoin(token, plain) {
    var inv = (plain.invites || []).filter(function (i) { return i.token === token && i.on; })[0];
    if (!inv) {
      toast('این دعوت باطل شده است.', 'bad');
      applying = true; S = plain; applying = false; renderAll(); return;
    }
    nameModal('پیوستن به تیم', 'نام نمایشی‌ات را بنویس تا سرپرست تو را ببیند.', '', function (name) {
      var id = uid('m');
      plain.members.push({ id: id, name: name, role: 'member', hue: plain.members.length, joined: Date.now(), lastSeen: Date.now() });
      plain.updatedAt = Date.now();
      applying = true; S = plain;
      try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) {}
      applying = false;
      saveMe({ id: id, role: 'member', name: name, spaceId: S.spaceId });
      if (vault) vault.push(S, {});
      renderAll();
      toast('به تیم پیوستی؛ سرپرست الان تو را می‌بیند.', 'ok');
      goView('tasks');
    });
  }
  function makeInvite(rotate) {
    var c = linkCfg();
    if (!c) {
      if (!window.TikoVault || !window.TikoVault.supported()) { toast('رمزنگاری امن در این مرورگر نیست.', 'bad'); return; }
      var id = window.TikoVault.randomId(18), key = window.TikoVault.randomId(32);
      S.invites = [{ token: window.TikoVault.randomId(8), on: true, at: Date.now() }];
      S.demo = false;
      connect(id, key, null);
      persist();
      toast('فضای زنده روشن شد و لینک دعوت ساخته شد.', 'ok');
      return;
    }
    if (rotate) (S.invites || []).forEach(function (i) { i.on = false; });
    S.invites = (S.invites || []).concat([{ token: window.TikoVault.randomId(8), on: true, at: Date.now() }]);
    persist(); renderInvite();
    toast(rotate ? 'لینک قبلی باطل و لینک تازه ساخته شد.' : 'لینک دعوت ساخته شد.', 'ok');
  }

  /* ---------- events ---------- */
  function bind() {
    el('tabs').addEventListener('click', function (e) {
      var b = e.target.closest('.tab'); if (!b) return;
      goView(b.dataset.v);
    });
    el('ribbonX').addEventListener('click', hideRibbon);
    el('renameBtn').addEventListener('click', function () {
      nameModal('نام نمایشی من', 'این نام برای بقیهٔ اعضای تیم دیده می‌شود؛ می‌توانی مستعار بنویسی.', ME ? ME.name : '', function (n) {
        var m = member(meId());
        withUndo('نام عوض شد.', function () { if (m) m.name = n; });
        saveMe(Object.assign({}, ME, { name: n }));
        renderAll();
      });
    });
    el('q').addEventListener('input', function () { ui.q = this.value; renderTasks(); });
    el('pq').addEventListener('input', function () { ui.pq = this.value; renderPeople(); });
    el('pFilter').addEventListener('change', function () { ui.pFilter = this.value; renderPeople(); });
    el('fDiff').addEventListener('change', function () { ui.diff = this.value; renderTasks(); renderSaved(); });
    el('fState').addEventListener('change', function () { ui.state = this.value; renderTasks(); renderSaved(); });
    el('fWho').addEventListener('change', function () { ui.who = this.value; renderTasks(); });
    el('sortBy').addEventListener('change', function () { ui.sort = this.value; renderTasks(); renderSaved(); });
    el('newTask').addEventListener('click', function () { newTaskModal(null); });
    el('newMember').addEventListener('click', newMemberModal);
    el('showResolved').addEventListener('change', function () { ui.showResolved = this.checked; renderFlags(); });
    el('inviteMake').addEventListener('click', function () { makeInvite(false); });
    el('inviteNew').addEventListener('click', function () { makeInvite(true); });
    el('inviteCopy').addEventListener('click', function () {
      var c = linkCfg(), inv = (S.invites || []).filter(function (i) { return i.on; })[0];
      if (!c || !inv) return;
      navigator.clipboard.writeText(inviteLink(c, inv)).then(function () { toast('لینک دعوت کپی شد.', 'ok'); })
        .catch(function () { toast('کپی نشد؛ لینک را دستی انتخاب کن.', 'bad'); });
    });
    el('inviteShare').addEventListener('click', function () {
      var c = linkCfg(), inv = (S.invites || []).filter(function (i) { return i.on; })[0];
      if (!c || !inv) return;
      var url = inviteLink(c, inv);
      var text = 'به تیم «' + S.name + '» در تیکوچی بپیوند: ' + url;
      if (navigator.share) navigator.share({ title: 'دعوت به تیم', text: text, url: url }).catch(function () {});
      else window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
    });

    document.addEventListener('click', function (e) {
      if (!ready()) return;
      var at = e.target.closest('[data-assign-to]');
      if (at) { el('drawer').hidden = true; newTaskModal(at.dataset.assignTo); return; }
      var o = e.target.closest('[data-open]'); if (o) { openTask(o.dataset.open); return; }
      var t = e.target.closest('[data-toggle]'); if (t) { toggleDone(t.dataset.toggle); return; }
      var m = e.target.closest('[data-open-member]'); if (m) { openMember(m.dataset.openMember); return; }
      var r = e.target.closest('[data-resolve]');
      if (r) {
        var id = r.dataset.resolve;
        if (S.resolved.indexOf(id) === -1) S.resolved.push(id); else S.resolved = S.resolved.filter(function (x) { return x !== id; });
        persist(); renderAll(); return;
      }
      var dm = e.target.closest('[data-del-member]');
      if (dm) {
        var mid = dm.dataset.delMember;
        if (!window.confirm('این هم‌تیمی از تیم حذف شود؟')) return;
        withUndo('هم‌تیمی حذف شد.', function () {
          S.members = S.members.filter(function (x) { return x.id !== mid; });
          S.subs = S.subs.filter(function (s) { return s.mid !== mid; });
          S.assignments.forEach(function (a) { a.assignees = a.assignees.filter(function (x) { return x !== mid; }); });
        });
        return;
      }
      var ch = e.target.closest('[data-ch]'); if (ch) { channel = ch.dataset.ch; renderChat(); return; }
      if (e.target.closest('[data-close]')) { el('drawer').hidden = true; el('modal').hidden = true; }
    });
    document.addEventListener('change', function (e) {
      var p = e.target.closest('[data-pick]'); if (!p) return;
      var id = p.dataset.pick;
      if (p.checked) { if (ui.sel.indexOf(id) === -1) ui.sel.push(id); } else ui.sel = ui.sel.filter(function (x) { return x !== id; });
      renderTasks();
    });
    el('bulkClear').addEventListener('click', function () { ui.sel = []; renderTasks(); });
    el('bulkDel').addEventListener('click', function () {
      var ids = ui.sel.slice();
      withUndo(fa(ids.length) + ' تکلیف حذف شد.', function () {
        S.assignments = S.assignments.filter(function (a) { return ids.indexOf(a.id) === -1; });
        S.subs = S.subs.filter(function (s) { return ids.indexOf(s.aid) === -1; });
      });
      ui.sel = []; renderTasks();
    });
    el('bulkDone').addEventListener('click', function () {
      var ids = ui.sel.slice();
      withUndo('برای همه ثبت انجام شد.', function () {
        ids.forEach(function (id) {
          var a = assignment(id); if (!a) return;
          a.assignees.forEach(function (mid) {
            if (!S.subs.some(function (s) { return s.aid === id && s.mid === mid; }))
              S.subs.push({ id: uid('s'), aid: id, mid: mid, done: true, minutes: a.est, count: a.count, at: Date.now() });
          });
        });
      });
      ui.sel = []; renderTasks();
    });
    el('undoBtn').addEventListener('click', function () {
      var snap = undoStack.pop(); if (!snap) return;
      S = JSON.parse(snap); persist(); renderAll();
      el('undo').hidden = true; toast('بازگردانده شد.', 'ok');
    });

    var dragId = null;
    el('taskList').addEventListener('dragstart', function (e) {
      var t = e.target.closest('.task'); if (!t || !isSuper()) return;
      dragId = t.dataset.id; t.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', dragId); } catch (err) {}
    });
    el('taskList').addEventListener('dragover', function (e) {
      if (!dragId) return;
      e.preventDefault();
      var t = e.target.closest('.task');
      el('taskList').querySelectorAll('.task').forEach(function (x) { x.classList.remove('over'); });
      if (t && t.dataset.id !== dragId) t.classList.add('over');
    });
    el('taskList').addEventListener('drop', function (e) {
      if (!dragId) return;
      e.preventDefault();
      var t = e.target.closest('.task');
      if (t && t.dataset.id !== dragId) {
        var arr = S.assignments.slice().sort(function (a, b) { return a.order - b.order; });
        var from = arr.findIndex(function (a) { return a.id === dragId; });
        var to = arr.findIndex(function (a) { return a.id === t.dataset.id; });
        if (from > -1 && to > -1) {
          var moved = arr.splice(from, 1)[0]; arr.splice(to, 0, moved);
          arr.forEach(function (a, i) { a.order = i; });
          ui.sort = 'order'; el('sortBy').value = 'order';
          persist(); renderTasks(); toast('ترتیب عوض شد.');
        }
      }
      dragId = null;
      el('taskList').querySelectorAll('.task').forEach(function (x) { x.classList.remove('over', 'dragging'); });
    });
    el('taskList').addEventListener('dragend', function () {
      dragId = null;
      el('taskList').querySelectorAll('.task').forEach(function (x) { x.classList.remove('over', 'dragging'); });
    });

    el('composer').addEventListener('submit', function (e) {
      e.preventDefault();
      var v = el('msgInput').value.trim(); if (!v) return;
      S.msgs.push({ id: uid('c'), ch: channel, by: meId(), text: v.slice(0, 600), at: Date.now() });
      if (S.msgs.length > 400) S.msgs = S.msgs.slice(-400);
      el('msgInput').value = ''; persist(); renderChat();
    });

    function rng(id, out, key, fmt) {
      var r = el(id), o = el(out);
      if (!r) return;
      function apply() {
        ui[key] = Number(r.value);
        if (o) o.textContent = fmt(ui[key]);
        if (ready()) { renderStats(); renderFlags(); }
      }
      r.addEventListener('input', apply); apply();
    }
    rng('rWindow', 'oWindow', 'win', function (v) { return fa(v) + ' دقیقه'; });
    rng('rBurst', 'oBurst', 'burst', fa);
    rng('rRatio', 'oRatio', 'ratio', function (v) { return fa(v) + '×'; });
    rng('rHard', 'oHard', 'hard', fa);
    rng('rGrace', 'oGrace', 'grace', function (v) { return fa(v) + ' دقیقه'; });
    el('rScope').addEventListener('change', function () { ui.scope = this.value; if (ready()) { renderFlags(); renderPeople(); } });
    el('rDensity').addEventListener('change', function () { ui.density = this.value; document.body.classList.toggle('compact', ui.density === 'compact'); });
    [['rBurstOn', 'burstOn'], ['rSpeedOn', 'speedOn'], ['rAuto', 'auto']].forEach(function (p) {
      el(p[0]).addEventListener('change', function () { ui[p[1]] = this.checked; renderAll(); });
    });
    el('rReset').addEventListener('click', function () {
      var d = { rWindow: 30, rBurst: 20, rRatio: 6, rHard: 4, rGrace: 2 };
      Object.keys(d).forEach(function (k) { el(k).value = d[k]; el(k).dispatchEvent(new Event('input')); });
      el('rScope').value = 'all'; ui.scope = 'all';
      ['rBurstOn', 'rSpeedOn', 'rAuto'].forEach(function (k) { el(k).checked = true; el(k).dispatchEvent(new Event('change')); });
      renderAll(); toast('تنظیمات تشخیص بازنشانی شد.');
    });
    el('rRandom').addEventListener('click', function () {
      var tm = teammates();
      var hard = S.assignments.filter(function (a) { return a.diff >= 4; });
      if (!tm.length || !hard.length) { toast('اول هم‌تیمی و تکلیف سخت لازم است.', 'bad'); return; }
      var mid = tm[Math.floor(Math.random() * tm.length)];
      withUndo('نمونهٔ تصادفی ساخته شد.', function () {
        var t = Date.now();
        hard.slice(0, 3).forEach(function (a, i) {
          if (a.assignees.indexOf(mid.id) === -1) a.assignees.push(mid.id);
          S.subs.push({ id: uid('s'), aid: a.id, mid: mid.id, done: true, minutes: 2 + i, count: a.count, at: t - i * 60000 });
        });
      });
      toast('یک الگوی مشکوک نمونه اضافه شد.', 'ok');
    });
    el('rExport').addEventListener('click', function () {
      var rows = detect().map(function (f) {
        return { نوع: f.kind, هم‌تیمی: member(f.mid) ? member(f.mid).name : f.mid, عنوان: f.title, توضیح: f.meta, زمان: new Date(f.at).toISOString(), بررسی: S.resolved.indexOf(f.id) !== -1 };
      });
      dl(new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json;charset=utf-8' }), 'tiko-flags.json');
      toast('خروجی هشدارها دانلود شد.', 'ok');
    });

    el('freshSpace').addEventListener('click', function () {
      if (!window.confirm('یک فضای خالی تازه ساخته شود؟')) return;
      nameModal('فضای تازه', 'نام نمایشی خودت را بنویس؛ تو سرپرست این فضا هستی.', ME ? ME.name : '', function (n) {
        var oid = uid('u');
        S = freshSpace(oid, n);
        saveMe({ id: oid, role: 'super', name: n, spaceId: '' });
        if (vault) vault.close();
        vault = null; setLink(null);
        persist();
        S.invites = [{ token: window.TikoVault.randomId(8), on: true, at: Date.now() }];
        connect(window.TikoVault.randomId(18), window.TikoVault.randomId(32), null);
        persist(); renderAll(); goView('people');
        toast('فضای واقعی ساخته شد؛ لینک دعوت آماده است.', 'ok');
      });
    });
    el('disconnectBtn').addEventListener('click', function () {
      if (vault) vault.close();
      vault = null; setLink(null); renderAll(); toast('اتصال قطع شد؛ داده‌ها روی همین دستگاه می‌مانند.');
    });
    el('joinBtn').addEventListener('click', function () {
      var v = el('joinInput').value.trim();
      var m = /#v=([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)(?:&j=([A-Za-z0-9_-]+))?/.exec(v);
      if (!m) { toast('لینک معتبر نیست.', 'bad'); return; }
      connect(m[1], m[2], m[3] || null);
      el('joinInput').value = '';
    });
    el('spaceInput').addEventListener('change', function () { S.name = this.value.trim().slice(0, 40) || S.name; persist(); renderAll(); });
    el('kindInput').addEventListener('change', function () { S.kind = this.value; persist(); renderAll(); });
    el('exportBtn').addEventListener('click', function () { dl(new Blob([JSON.stringify(S, null, 2)], { type: 'application/json;charset=utf-8' }), 'tiko-team.json'); toast('خروجی گرفته شد.', 'ok'); });
    el('resetBtn').addEventListener('click', function () {
      if (!window.confirm('به فضای نمونه برگردد؟')) return;
      if (vault) vault.close();
      vault = null; setLink(null);
      var oid = uid('u'), n = ME ? ME.name : 'سرپرست';
      S = seedDemo(oid, n); saveMe({ id: oid, role: 'super', name: n, spaceId: 'demo' });
      persist(); renderAll(); toast('فضای نمونه بازسازی شد.', 'ok');
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { el('drawer').hidden = true; el('modal').hidden = true; } });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && ready()) { heartbeat(); renderAll(); } });
  }
  function dl(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
  }
  function parseHash() {
    var m = /#v=([A-Za-z0-9_-]{16,})\.([A-Za-z0-9_-]{20,})(?:&j=([A-Za-z0-9_-]+))?/.exec(location.hash || '');
    return m ? { id: m[1], key: m[2], join: m[3] || null } : null;
  }

  function boot() {
    ME = loadMe();
    try { S = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { S = null; }
    if (!S || !S.members || !S.assignments) S = null;
    try { ui.saved = JSON.parse(localStorage.getItem(VIEWS) || '[]'); } catch (e) {}

    var h = parseHash();
    if (h && h.join) {
      if (!S) S = freshSpace('tmp', 'میهمان');
      if (!ME) saveMe({ id: 'tmp', role: 'member', name: 'میهمان', spaceId: '' });
      bind();
      connect(h.id, h.key, h.join);
      try { history.replaceState(null, '', location.pathname); } catch (e) {}
      renderAll();
      return;
    }

    var firstTime = !ME || !S;
    if (firstTime) {
      var oid = uid('u');
      S = seedDemo(oid, 'سرپرست');
      saveMe({ id: oid, role: 'super', name: 'سرپرست', spaceId: 'demo' });
      try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) {}
    }
    if (!member(meId())) {
      var sup = S.members.filter(function (m) { return m.role === 'super'; })[0];
      if (sup) saveMe({ id: sup.id, role: 'super', name: sup.name, spaceId: S.spaceId });
      else {
        var nid = uid('u');
        S.members.push({ id: nid, name: ME ? ME.name : 'سرپرست', role: 'super', hue: 0, joined: Date.now(), lastSeen: Date.now() });
        S.ownerId = nid;
        saveMe({ id: nid, role: 'super', name: ME ? ME.name : 'سرپرست', spaceId: S.spaceId });
      }
    }

    bind();

    var c = linkCfg();
    if (h) { connect(h.id, h.key, null); try { history.replaceState(null, '', location.pathname); } catch (e) {} }
    else if (c && !S.demo) connect(c.id, c.key, null);

    heartbeat();
    renderAll();

    if (firstTime) {
      nameModal('خوش آمدی', 'تو سرپرست این فضای نمونه هستی. یک نام نمایشی بنویس؛ می‌توانی مستعار باشد.', '', function (n) {
        var m = member(meId()); if (m) m.name = n;
        saveMe(Object.assign({}, ME, { name: n }));
        persist(); renderAll();
      });
    }
    setInterval(function () { if (!document.hidden && ready()) { heartbeat(); renderStats(); renderFlags(); renderPeople(); } }, 60000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
