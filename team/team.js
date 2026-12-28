/* TikoChi Team — assignments, live tracking, speed anomalies, project chat. */
(function () {
  'use strict';

  var STORE = 'pd_team_state', LINKCFG = 'pd_team_link', VIEWS = 'pd_team_views';
  var HUES = ['#0ea5a0', '#22d3ee', '#5b5bf0', '#8b5cf6', '#ffb020', '#ff3d7f', '#a3e635', '#38bdf8'];
  var S = null, vault = null, undoStack = [], channel = 'general', applying = false, pushTimer = null;
  var ui = {
    view: 'dash', role: 'owner', me: 'm1', q: '', pq: '', diff: 'all', state: 'all', sort: 'due',
    sel: [], showResolved: false, density: 'cozy',
    win: 30, burst: 20, ratio: 6, hard: 4, grace: 2, scope: 'all',
    burstOn: true, speedOn: true, auto: true, saved: []
  };

  function el(id) { return document.getElementById(id); }
  function fa(n) { return String(n == null ? '' : n).replace(/[0-9]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[d]; }); }
  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }
  function uid(p) { return (p || 'x') + Math.random().toString(36).slice(2, 9); }
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function dayMs() { return 86400000; }
  function fmtDate(t) { try { return new Intl.DateTimeFormat('fa-IR', { month: 'short', day: 'numeric' }).format(new Date(t)); } catch (e) { return new Date(t).toLocaleDateString(); } }
  function fmtTime(t) { try { return new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(new Date(t)); } catch (e) { return ''; } }
  function ago(t) {
    var s = Math.floor((Date.now() - t) / 1000);
    if (s < 60) return 'لحظه‌ای پیش';
    if (s < 3600) return fa(Math.floor(s / 60)) + ' دقیقه پیش';
    if (s < 86400) return fa(Math.floor(s / 3600)) + ' ساعت پیش';
    return fa(Math.floor(s / 86400)) + ' روز پیش';
  }
  function toast(m, k) { var t = el('toast'); t.textContent = m; t.className = 'toast show ' + (k || ''); clearTimeout(toast._t); toast._t = setTimeout(function () { t.className = 'toast ' + (k || ''); }, 3000); }
  function member(id) { return S.members.filter(function (m) { return m.id === id; })[0] || null; }
  function assignment(id) { return S.assignments.filter(function (a) { return a.id === id; })[0] || null; }
  function meId() { return ui.role === 'owner' ? S.ownerId : ui.me; }
  function isOwner() { return ui.role === 'owner'; }
  function hue(i) { return HUES[i % HUES.length]; }

  /* ---------- seed ---------- */
  function seed() {
    var now = Date.now(), d = dayMs();
    var members = [
      { id: 'm1', name: 'سارا موسوی', role: 'owner', hue: 0, joined: now - 40 * d },
      { id: 'm2', name: 'امیر رضایی', role: 'member', hue: 1, joined: now - 32 * d },
      { id: 'm3', name: 'نگار احمدی', role: 'member', hue: 2, joined: now - 30 * d },
      { id: 'm4', name: 'پویا کریمی', role: 'member', hue: 3, joined: now - 28 * d },
      { id: 'm5', name: 'هستی نوری', role: 'member', hue: 4, joined: now - 21 * d },
      { id: 'm6', name: 'مهدی شریفی', role: 'member', hue: 5, joined: now - 14 * d }
    ];
    var A = [
      ['حل تمرین‌های صفحهٔ ۴۲', 'تمرین‌های ۱ تا ۱۲ با راه‌حل کامل نوشته شود.', 3, 25, 12, 2],
      ['تست فصل ۳ — مثلثات', 'بیست تست چهارگزینه‌ای با تحلیل گزینه‌های غلط.', 4, 40, 20, 1],
      ['خلاصهٔ درس ۵', 'یک صفحه خلاصه با مثال شخصی.', 2, 15, 1, 4],
      ['پروژهٔ آماری کوچک', 'جمع‌آوری دادهٔ واقعی و رسم نمودار.', 5, 90, 1, 6],
      ['مرور واژگان Unit 4', 'سی واژه با جملهٔ نمونه.', 1, 10, 30, 3],
      ['۲۰ مسئلهٔ سخت انتگرال', 'مسائل انتها فصل، بدون ماشین‌حساب.', 5, 60, 20, 2],
      ['تمرین دیکته', 'پانزده واژهٔ درس قبل.', 1, 8, 15, -1],
      ['آزمون آزمایشی', 'یک آزمون کامل زمان‌دار.', 4, 50, 1, 5]
    ];
    var assignments = A.map(function (r, i) {
      return {
        id: 'a' + (i + 1), title: r[0], note: r[1], diff: r[2], est: r[3], count: r[4],
        due: now + r[5] * d, created: now - (9 - i) * d, order: i,
        assignees: ['m2', 'm3', 'm4', 'm5', 'm6'], createdBy: 'm1'
      };
    });
    var subs = [];
    function sub(a, m, done, mins, cnt, at) { subs.push({ id: uid('s'), aid: a, mid: m, done: done, minutes: mins, count: cnt, at: at }); }
    sub('a1', 'm2', true, 27, 12, now - 2 * d);
    sub('a1', 'm3', true, 31, 12, now - 2 * d + 3600000);
    sub('a1', 'm5', true, 22, 12, now - d);
    sub('a3', 'm2', true, 14, 1, now - 3 * d);
    sub('a3', 'm5', true, 18, 1, now - 3 * d + 5400000);
    sub('a5', 'm3', true, 11, 30, now - 4 * d);
    sub('a5', 'm6', true, 9, 30, now - 4 * d + 1800000);
    sub('a7', 'm2', true, 7, 15, now - 5 * d);
    sub('a7', 'm6', true, 6, 15, now - 5 * d + 900000);
    sub('a2', 'm3', true, 44, 20, now - 6 * 3600000);
    sub('a2', 'm4', true, 4, 20, now - 40 * 60000);
    sub('a6', 'm4', true, 6, 20, now - 32 * 60000);
    sub('a4', 'm3', true, 96, 1, now - 2 * d);
    sub('a8', 'm5', true, 52, 1, now - d);
    var msgs = [
      { id: uid('c'), ch: 'general', by: 'm1', text: 'سلام بچه‌ها؛ تکلیف مثلثات تا فردا شب مهلت دارد.', at: now - 5 * 3600000 },
      { id: uid('c'), ch: 'general', by: 'm3', text: 'خانم موسوی، سؤال ۷ را می‌شود با راهنمایی حل کنیم؟', at: now - 4 * 3600000 },
      { id: uid('c'), ch: 'general', by: 'm1', text: 'بله، از اتحاد نصف کمان شروع کن؛ اگر گیر کردی همین‌جا بپرس.', at: now - 3.6 * 3600000 },
      { id: uid('c'), ch: 'general', by: 'm2', text: 'من صفحهٔ ۴۲ را تمام کردم و فرستادم.', at: now - 2 * 3600000 },
      { id: uid('c'), ch: 'a2', by: 'm5', text: 'برای تست‌های مثلثات زمان کم آوردیم؛ می‌شود تمدید شود؟', at: now - 90 * 60000 },
      { id: uid('c'), ch: 'a6', by: 'm4', text: 'همهٔ بیست مسئله را حل کردم.', at: now - 30 * 60000 }
    ];
    return { v: 1, name: 'کلاس ریاضی ۹۰۲', kind: 'class', ownerId: 'm1', members: members, assignments: assignments, subs: subs, msgs: msgs, resolved: [], updatedAt: now };
  }

  function load() {
    try { var r = JSON.parse(localStorage.getItem(STORE) || 'null'); if (r && r.members) return r; } catch (e) {}
    return seed();
  }
  function persist() {
    S.updatedAt = Date.now();
    try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) {}
    if (vault && !applying) { clearTimeout(pushTimer); pushTimer = setTimeout(function () { vault.push(S, {}); }, 600); }
  }

  /* ---------- anomaly engine ---------- */
  function subsOf(mid) { return S.subs.filter(function (s) { return s.done && (!mid || s.mid === mid); }); }
  function detect() {
    var out = [], winMs = ui.win * 60000;
    var pool = S.members.filter(function (m) { return m.role === 'member' && (ui.scope === 'all' || m.id === ui.scope); });
    pool.forEach(function (m) {
      var mine = subsOf(m.id).slice().sort(function (a, b) { return a.at - b.at; });
      if (ui.speedOn) {
        mine.forEach(function (s) {
          var a = assignment(s.aid); if (!a || a.diff < ui.hard) return;
          var expected = a.est * (s.count / Math.max(1, a.count));
          var spent = Math.max(0.2, s.minutes - ui.grace);
          var ratio = expected / spent;
          if (ratio >= ui.ratio && spent <= Math.max(4, expected / ui.ratio)) {
            out.push({
              id: 'sp:' + s.id, kind: 'speed', mid: m.id, aid: a.id, at: s.at,
              sev: ratio >= ui.ratio * 2 ? 'high' : 'mid',
              title: m.name + ' — «' + a.title + '» خیلی سریع بسته شد',
              meta: fa(s.count) + ' آیتم سخت در ' + fa(s.minutes) + ' دقیقه؛ زمان برآوردشده ' + fa(Math.round(expected)) + ' دقیقه بود.',
              facts: [['سرعت', fa(ratio.toFixed(1)) + '×'], ['سختی', fa(a.diff)], ['زمان', fa(s.minutes) + ' دقیقه']]
            });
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
            out.push({
              id: 'bu:' + m.id + ':' + start, kind: 'burst', mid: m.id, aid: items[0].aid, at: items[items.length - 1].at,
              sev: total >= ui.burst * 1.6 ? 'high' : 'mid',
              title: m.name + ' — رگبار تکلیف سخت',
              meta: fa(total) + ' آیتم با سختی ' + fa(ui.hard) + ' به بالا در ' + fa(span) + ' دقیقه ثبت شده است.',
              facts: [['تعداد', fa(total)], ['بازه', fa(span) + ' دقیقه'], ['تکلیف‌ها', fa(items.length)]]
            });
            break;
          }
        }
      }
    });
    var seen = {};
    return out.filter(function (f) { if (seen[f.id]) return false; seen[f.id] = 1; return true; })
      .sort(function (a, b) { return (b.sev === 'high') - (a.sev === 'high') || b.at - a.at; });
  }

  /* ---------- progress ---------- */
  function progressOf(a, mid) {
    var targets = mid ? [mid] : a.assignees;
    var done = 0;
    targets.forEach(function (t) { if (S.subs.some(function (s) { return s.aid === a.id && s.mid === t && s.done; })) done++; });
    return targets.length ? done / targets.length : 0;
  }
  function mySub(aid) { return S.subs.filter(function (s) { return s.aid === aid && s.mid === meId(); })[0] || null; }
  function visibleTasks() {
    var q = ui.q.trim().toLowerCase(), now = Date.now();
    var list = S.assignments.filter(function (a) {
      if (!isOwner() && a.assignees.indexOf(meId()) === -1) return false;
      if (ui.diff === '4' && a.diff < 4) return false;
      if (ui.diff === '5' && a.diff !== 5) return false;
      if (ui.diff === '1' && a.diff !== 1) return false;
      var p = isOwner() ? progressOf(a) : (mySub(a.id) && mySub(a.id).done ? 1 : 0);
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
    var mine = isOwner() ? S.assignments : S.assignments.filter(function (a) { return a.assignees.indexOf(meId()) !== -1; });
    var doneCount = S.subs.filter(function (s) { return s.done && (isOwner() || s.mid === meId()); }).length;
    var late = mine.filter(function (a) { return a.due < now && progressOf(a, isOwner() ? null : meId()) < 1; }).length;
    var flags = detect().filter(function (f) { return S.resolved.indexOf(f.id) === -1; });
    var mins = S.subs.filter(function (s) { return isOwner() || s.mid === meId(); }).reduce(function (t, s) { return t + (s.minutes || 0); }, 0);
    var cards = [
      { v: fa(mine.length), l: isOwner() ? 'تکلیف فعال' : 'تکلیف من', s: fa(S.members.filter(function (m) { return m.role === 'member'; }).length) + ' عضو', c1: '#0ea5a0', c2: '#22d3ee' },
      { v: fa(doneCount), l: 'ثبت انجام', s: 'مجموع ثبت‌ها', c1: '#5b5bf0', c2: '#8b5cf6' },
      { v: fa(late), l: 'عقب‌افتاده', s: 'مهلت گذشته', c1: '#ffb020', c2: '#ff8a3d' },
      { v: fa(flags.length), l: 'هشدار باز', s: ui.auto ? 'تشخیص خودکار روشن' : 'تشخیص خودکار خاموش', c1: '#ff3d7f', c2: '#ef4444' },
      { v: fa(Math.round(mins / 60 * 10) / 10), l: 'ساعت ثبت‌شده', s: 'زمان واقعی کار', c1: '#a3e635', c2: '#22c55e' }
    ];
    el('stats').innerHTML = cards.map(function (c) {
      return '<div class="stat" style="--c1:' + c.c1 + ';--c2:' + c.c2 + '"><b>' + c.v + '</b><span>' + c.l + '</span><i>' + c.s + '</i></div>';
    }).join('');
  }
  function barBlock(node, data) {
    if (!data.length) { node.innerHTML = '<div class="empty">داده‌ای نیست.</div>'; return; }
    var max = Math.max.apply(null, data.map(function (d) { return d.v; }).concat([1]));
    node.innerHTML = data.map(function (d, i) {
      var h = Math.max(5, Math.round(d.v / max * 140));
      return '<div class="bc"><div class="bb" style="height:' + h + 'px;background:linear-gradient(180deg,' + (d.c || hue(i)) + ',' + (d.c || hue(i)) + '66)"><b>' + fa(d.v) + '</b></div><span class="bl">' + esc(d.l) + '</span></div>';
    }).join('');
  }
  function renderCharts() {
    var mem = S.members.filter(function (m) { return m.role === 'member'; });
    barBlock(el('memberBars'), mem.map(function (m, i) {
      var total = S.assignments.filter(function (a) { return a.assignees.indexOf(m.id) !== -1; }).length;
      var done = S.subs.filter(function (s) { return s.mid === m.id && s.done; }).length;
      return { l: m.name.split(' ')[0], v: total ? Math.round(done / total * 100) : 0, c: hue(i) };
    }));
    el('progHint').textContent = 'درصد تکلیف انجام‌شده';
    var buckets = [1, 2, 3, 4, 5].map(function (d, i) {
      return { l: fa(d), v: S.assignments.filter(function (a) { return a.diff === d; }).length, c: ['#22c55e', '#a3e635', '#ffb020', '#ff8a3d', '#ff3d7f'][i] };
    });
    barBlock(el('diffBars'), buckets);
    var days = [];
    for (var i = 6; i >= 0; i--) {
      var t0 = new Date(); t0.setHours(0, 0, 0, 0); t0.setDate(t0.getDate() - i);
      var a = t0.getTime(), b = a + dayMs();
      days.push({
        l: fmtDate(a), c: hue(6 - i),
        v: S.subs.filter(function (s) { return s.done && s.at >= a && s.at < b && (isOwner() || s.mid === meId()); })
          .reduce(function (t, s) { return t + s.count; }, 0)
      });
    }
    barBlock(el('weekBars'), days);
  }
  function renderFlags() {
    var all = detect();
    var list = ui.showResolved ? all : all.filter(function (f) { return S.resolved.indexOf(f.id) === -1; });
    el('flagHint').textContent = fa(all.length) + ' مورد شناسایی شد';
    if (!isOwner()) { el('flags').innerHTML = '<div class="empty">این بخش فقط برای معلم/مدیر است.</div>'; return; }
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
    el('tabTaskCnt').textContent = isOwner() ? '' : fa(list.filter(function (a) { var s = mySub(a.id); return !s || !s.done; }).length);
    el('bulk').hidden = !(isOwner() && ui.sel.length);
    el('bulkCount').textContent = fa(ui.sel.length) + ' تکلیف انتخاب شد';
    el('taskList').innerHTML = list.length ? list.map(function (a) {
      var p = isOwner() ? progressOf(a) : (mySub(a.id) && mySub(a.id).done ? 1 : 0);
      var late = a.due < now && p < 1;
      var s = mySub(a.id);
      return '<article class="task' + (ui.sel.indexOf(a.id) !== -1 ? ' sel' : '') + '" draggable="' + (isOwner() ? 'true' : 'false') + '" data-id="' + a.id + '">' +
        (isOwner() ? '<input type="checkbox" class="tpick" data-pick="' + a.id + '"' + (ui.sel.indexOf(a.id) !== -1 ? ' checked' : '') + '>' : '') +
        '<div class="tmain"><div class="ttitle">' + esc(a.title) +
          '<span class="chip d' + a.diff + '">سختی ' + fa(a.diff) + '</span>' +
          (late ? '<span class="chip late">عقب‌افتاده</span>' : (p >= 1 ? '<span class="chip done">انجام شد</span>' : '')) +
          (!isOwner() ? '<span class="chip proj">از طرف پروژه</span>' : '') + '</div>' +
        '<div class="tnote">' + esc(a.note) + '</div>' +
        '<div class="tmeta"><span class="chip">مهلت ' + esc(fmtDate(a.due)) + '</span><span class="chip">' + fa(a.count) + ' آیتم</span>' +
        '<span class="chip">≈ ' + fa(a.est) + ' دقیقه</span>' +
        (isOwner() ? '<span class="chip">' + fa(a.assignees.length) + ' نفر</span>' : (s ? '<span class="chip">' + fa(s.minutes) + ' دقیقه ثبت شد</span>' : '')) + '</div>' +
        '<div class="prog"><i style="width:' + Math.round(p * 100) + '%"></i></div></div>' +
        '<div class="tside"><button class="btn ghost sm" data-open="' + a.id + '">جزئیات</button>' +
        (!isOwner() ? '<button class="btn ' + (s && s.done ? 'ghost' : 'primary') + ' sm" data-toggle="' + a.id + '">' + (s && s.done ? 'لغو انجام' : 'انجام دادم') + '</button>' : '') +
        '</div></article>';
    }).join('') : '<div class="empty">تکلیفی با این فیلترها نیست.</div>';
  }
  function renderPeople() {
    var q = ui.pq.trim().toLowerCase();
    var list = S.members.filter(function (m) { return !q || m.name.toLowerCase().indexOf(q) !== -1; });
    var flags = detect();
    el('peopleList').innerHTML = list.map(function (m, i) {
      var total = S.assignments.filter(function (a) { return a.assignees.indexOf(m.id) !== -1; }).length;
      var done = S.subs.filter(function (s) { return s.mid === m.id && s.done; }).length;
      var mins = S.subs.filter(function (s) { return s.mid === m.id; }).reduce(function (t, s) { return t + s.minutes; }, 0);
      var fl = flags.filter(function (f) { return f.mid === m.id && S.resolved.indexOf(f.id) === -1; }).length;
      return '<article class="person"><div class="phead"><span class="av" style="background:linear-gradient(135deg,' + hue(m.hue) + ',' + hue(m.hue + 2) + ')">' + esc(m.name.charAt(0)) + '</span>' +
        '<div><div class="pname">' + esc(m.name) + '</div><div class="prole">' + (m.role === 'owner' ? 'معلم / مدیر' : 'دانش‌آموز / عضو') + '</div></div></div>' +
        '<div class="prog"><i style="width:' + (total ? Math.round(done / total * 100) : 0) + '%"></i></div>' +
        '<div class="pgrid"><div class="pbox"><b>' + fa(done) + '/' + fa(total) + '</b><span>تکلیف</span></div>' +
        '<div class="pbox"><b>' + fa(mins) + '</b><span>دقیقه</span></div>' +
        '<div class="pbox"><b>' + fa(fl) + '</b><span>هشدار باز</span></div>' +
        '<div class="pbox"><b>' + esc(fmtDate(m.joined)) + '</b><span>پیوست</span></div></div>' +
        '<div class="row" style="margin-top:10px"><button class="btn ghost sm" data-open-member="' + m.id + '">پرونده</button>' +
        (isOwner() && m.role === 'member' ? '<button class="btn danger sm" data-del-member="' + m.id + '">حذف</button>' : '') + '</div></article>';
    }).join('');
  }
  function renderChat() {
    var chans = [{ id: 'general', name: 'گفتگوی عمومی' }].concat(S.assignments.slice(0, 8).map(function (a) { return { id: a.id, name: a.title }; }));
    el('channels').innerHTML = chans.map(function (c) {
      return '<button class="chan' + (channel === c.id ? ' on' : '') + '" data-ch="' + c.id + '">' + esc(c.name) + '</button>';
    }).join('');
    var cur = chans.filter(function (c) { return c.id === channel; })[0] || chans[0];
    el('chatTitle').textContent = cur.name;
    var list = S.msgs.filter(function (m) { return m.ch === channel; }).sort(function (a, b) { return a.at - b.at; });
    el('chatHint').textContent = fa(list.length) + ' پیام';
    el('tabChatCnt').textContent = '';
    el('msgs').innerHTML = list.length ? list.map(function (m) {
      var u = member(m.by);
      return '<div class="msg' + (m.by === meId() ? ' me' : '') + '"><b>' + esc(u ? u.name : 'عضو') + '</b>' + esc(m.text) + '<time>' + esc(fmtTime(m.at)) + ' · ' + esc(ago(m.at)) + '</time></div>';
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
    }).join('') + (isOwner() ? '<button class="sv" id="saveView">+ ذخیرهٔ نمای فعلی</button>' : '');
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
      var n = window.prompt('نام این نما:', 'نمای من');
      if (!n) return;
      ui.saved.push({ n: n.slice(0, 18), f: { diff: ui.diff, state: ui.state, sort: ui.sort } });
      try { localStorage.setItem(VIEWS, JSON.stringify(ui.saved)); } catch (e) {}
      renderSaved(); toast('نما ذخیره شد.', 'ok');
    });
  }
  function renderAll() {
    document.body.classList.toggle('compact', ui.density === 'compact');
    el('spaceName').textContent = S.name;
    el('spaceKind').textContent = S.kind === 'class' ? 'کلاس و مدرسه' : 'شرکت و تیم کاری';
    renderStats(); renderCharts(); renderFlags(); renderTasks(); renderPeople(); renderChat(); renderSaved();
    var sel = el('whoAmI');
    sel.innerHTML = S.members.filter(function (m) { return m.role === 'member'; })
      .map(function (m) { return '<option value="' + m.id + '"' + (m.id === ui.me ? ' selected' : '') + '>' + esc(m.name) + '</option>'; }).join('');
    sel.hidden = isOwner();
    var sc = el('rScope'), cur = ui.scope;
    sc.innerHTML = '<option value="all">همهٔ اعضا</option>' + S.members.filter(function (m) { return m.role === 'member'; })
      .map(function (m) { return '<option value="' + m.id + '">' + esc(m.name) + '</option>'; }).join('');
    sc.value = cur;
    var open = detect().filter(function (f) { return S.resolved.indexOf(f.id) === -1; }).length;
    if (isOwner() && ui.auto && open) showRibbon(fa(open) + ' هشدار سرعتی باز داری؛ در داشبورد بررسی کن.');
    else hideRibbon();
  }
  function showRibbon(t) { el('ribbonText').textContent = t; el('ribbon').hidden = false; document.body.classList.add('hasribbon'); }
  function hideRibbon() { el('ribbon').hidden = true; document.body.classList.remove('hasribbon'); }

  /* ---------- mutations ---------- */
  function withUndo(text, fn) {
    var snap = JSON.stringify(S);
    fn(); persist(); renderAll();
    undoStack.push(snap);
    el('undoText').textContent = text;
    el('undo').hidden = false;
    clearTimeout(withUndo._t);
    withUndo._t = setTimeout(function () { el('undo').hidden = true; }, 9000);
  }
  function toggleDone(aid) {
    var a = assignment(aid); if (!a) return;
    var s = mySub(aid);
    if (s && s.done) {
      withUndo('انجام لغو شد.', function () { s.done = false; });
      return;
    }
    var mins = window.prompt('چند دقیقه برایش وقت گذاشتی؟', String(a.est));
    if (mins === null) return;
    var m = clamp(parseInt(mins, 10) || 0, 0, 600);
    withUndo('انجام ثبت شد.', function () {
      if (s) { s.done = true; s.minutes = m; s.count = a.count; s.at = Date.now(); }
      else S.subs.push({ id: uid('s'), aid: aid, mid: meId(), done: true, minutes: m, count: a.count, at: Date.now() });
    });
    toast('ثبت شد؛ معلم/مدیر می‌بیند.', 'ok');
  }
  function openTask(id) {
    var a = assignment(id); if (!a) return;
    var subs = S.subs.filter(function (s) { return s.aid === id; });
    el('drawerBody').innerHTML =
      '<div class="dtitle">' + esc(a.title) + '</div>' +
      '<div class="dsub">ساخته‌شده ' + esc(fmtDate(a.created)) + ' · مهلت ' + esc(fmtDate(a.due)) + '</div>' +
      (!isOwner() ? '<div class="fromproj">این کار از طرف «' + esc(S.name) + '» به تو داده شده و مال خودت نیست.</div>' : '') +
      '<p class="lead">' + esc(a.note) + '</p>' +
      '<div class="dgrid">' +
        '<div class="pbox"><b>' + fa(a.diff) + '</b><span>سختی</span></div>' +
        '<div class="pbox"><b>' + fa(a.count) + '</b><span>تعداد آیتم</span></div>' +
        '<div class="pbox"><b>' + fa(a.est) + '</b><span>دقیقه برآورد</span></div>' +
        '<div class="pbox"><b>' + Math.round(progressOf(a) * 100) + '%</b><span>پیشرفت</span></div>' +
      '</div>' +
      '<div class="dsec">ثبت‌ها</div>' +
      (subs.length ? subs.map(function (s) {
        var u = member(s.mid);
        return '<div class="subrow"><span class="av" style="background:linear-gradient(135deg,' + hue(u ? u.hue : 0) + ',' + hue((u ? u.hue : 0) + 2) + ')">' + esc(u ? u.name.charAt(0) : '؟') + '</span>' +
          '<span class="g">' + esc(u ? u.name : 'عضو') + '<small>' + fa(s.count) + ' آیتم · ' + fa(s.minutes) + ' دقیقه · ' + esc(ago(s.at)) + '</small></span>' +
          '<span class="chip ' + (s.done ? 'done' : '') + '">' + (s.done ? 'انجام' : 'باز') + '</span></div>';
      }).join('') : '<div class="empty">هنوز ثبتی نیست.</div>') +
      (isOwner() ? '<div class="dsec">ویرایش</div>' +
        '<label class="fld"><span>عنوان</span><input class="inp" id="edTitle" value="' + esc(a.title) + '" maxlength="80"></label>' +
        '<label class="fld"><span>توضیح</span><textarea class="inp" id="edNote" rows="3" maxlength="400">' + esc(a.note) + '</textarea></label>' +
        '<div class="dgrid"><label class="fld"><span>سختی</span><select class="sel" id="edDiff">' + [1, 2, 3, 4, 5].map(function (d) { return '<option value="' + d + '"' + (d === a.diff ? ' selected' : '') + '>' + fa(d) + '</option>'; }).join('') + '</select></label>' +
        '<label class="fld"><span>تعداد</span><input class="inp" id="edCount" type="number" min="1" max="500" value="' + a.count + '"></label>' +
        '<label class="fld"><span>دقیقه برآورد</span><input class="inp" id="edEst" type="number" min="1" max="600" value="' + a.est + '"></label>' +
        '<label class="fld"><span>مهلت (روز از امروز)</span><input class="inp" id="edDue" type="number" min="-30" max="120" value="' + Math.round((a.due - Date.now()) / dayMs()) + '"></label></div>' +
        '<div class="row"><button class="btn primary sm" id="edSave">ذخیره</button><button class="btn danger sm" id="edDel">حذف تکلیف</button></div>' : '');
    el('drawer').hidden = false;
    if (isOwner()) {
      el('edSave').addEventListener('click', function () {
        withUndo('تکلیف ویرایش شد.', function () {
          a.title = el('edTitle').value.trim().slice(0, 80) || a.title;
          a.note = el('edNote').value.trim().slice(0, 400);
          a.diff = clamp(parseInt(el('edDiff').value, 10) || 3, 1, 5);
          a.count = clamp(parseInt(el('edCount').value, 10) || 1, 1, 500);
          a.est = clamp(parseInt(el('edEst').value, 10) || 10, 1, 600);
          a.due = Date.now() + (parseInt(el('edDue').value, 10) || 0) * dayMs();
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
      '<div class="dtitle">' + esc(m.name) + '</div><div class="dsub">' + (m.role === 'owner' ? 'معلم / مدیر' : 'دانش‌آموز / عضو') + ' · از ' + esc(fmtDate(m.joined)) + '</div>' +
      '<div class="dgrid"><div class="pbox"><b>' + fa(subs.filter(function (s) { return s.done; }).length) + '</b><span>انجام‌شده</span></div>' +
      '<div class="pbox"><b>' + fa(subs.reduce(function (t, s) { return t + s.minutes; }, 0)) + '</b><span>دقیقه</span></div>' +
      '<div class="pbox"><b>' + fa(subs.reduce(function (t, s) { return t + s.count; }, 0)) + '</b><span>آیتم</span></div>' +
      '<div class="pbox"><b>' + fa(fl.length) + '</b><span>هشدار</span></div></div>' +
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
  function newTaskModal() {
    var mem = S.members.filter(function (m) { return m.role === 'member'; });
    el('modalBody').innerHTML =
      '<div class="dtitle">تکلیف تازه</div><div class="dsub">برای اعضا ثبت می‌شود و در تیکوچی خودشان هم دیده می‌شود.</div>' +
      '<label class="fld"><span>عنوان</span><input class="inp" id="ntTitle" maxlength="80" placeholder="مثلاً حل تمرین صفحهٔ ۵۰"></label>' +
      '<label class="fld"><span>توضیح</span><textarea class="inp" id="ntNote" rows="3" maxlength="400" placeholder="چه چیزی باید تحویل شود؟"></textarea></label>' +
      '<div class="dgrid"><label class="fld"><span>سختی</span><select class="sel" id="ntDiff"><option value="1">۱ آسان</option><option value="2">۲</option><option value="3" selected>۳ متوسط</option><option value="4">۴ سخت</option><option value="5">۵ خیلی سخت</option></select></label>' +
      '<label class="fld"><span>تعداد آیتم</span><input class="inp" id="ntCount" type="number" min="1" max="500" value="10"></label>' +
      '<label class="fld"><span>دقیقه برآورد</span><input class="inp" id="ntEst" type="number" min="1" max="600" value="25"></label>' +
      '<label class="fld"><span>مهلت (روز)</span><input class="inp" id="ntDue" type="number" min="0" max="120" value="3"></label></div>' +
      '<div class="dsec">گیرندگان</div><div class="switches" id="ntWho">' +
      mem.map(function (m) { return '<label class="sw"><input type="checkbox" value="' + m.id + '" checked><span>' + esc(m.name) + '</span></label>'; }).join('') + '</div>' +
      '<div class="row" style="margin-top:14px"><button class="btn primary" id="ntSave">ثبت تکلیف</button></div>';
    el('modal').hidden = false;
    el('ntSave').addEventListener('click', function () {
      var t = el('ntTitle').value.trim();
      if (t.length < 2) { toast('عنوان را بنویس.', 'bad'); return; }
      var who = Array.prototype.slice.call(el('ntWho').querySelectorAll('input:checked')).map(function (i) { return i.value; });
      if (!who.length) { toast('حداقل یک گیرنده انتخاب کن.', 'bad'); return; }
      withUndo('تکلیف ساخته شد.', function () {
        S.assignments.push({
          id: uid('a'), title: t.slice(0, 80), note: el('ntNote').value.trim().slice(0, 400),
          diff: clamp(parseInt(el('ntDiff').value, 10) || 3, 1, 5),
          count: clamp(parseInt(el('ntCount').value, 10) || 1, 1, 500),
          est: clamp(parseInt(el('ntEst').value, 10) || 10, 1, 600),
          due: Date.now() + (parseInt(el('ntDue').value, 10) || 0) * dayMs(),
          created: Date.now(), order: S.assignments.length, assignees: who, createdBy: S.ownerId
        });
      });
      el('modal').hidden = true; toast('تکلیف برای اعضا فرستاده شد.', 'ok');
    });
  }
  function newMemberModal() {
    el('modalBody').innerHTML =
      '<div class="dtitle">عضو تازه</div><div class="dsub">نام را بنویس؛ به همهٔ تکلیف‌های باز اضافه می‌شود.</div>' +
      '<label class="fld"><span>نام</span><input class="inp" id="nmName" maxlength="40" placeholder="مثلاً رضا کاظمی"></label>' +
      '<div class="row"><button class="btn primary" id="nmSave">افزودن</button></div>';
    el('modal').hidden = false;
    el('nmSave').addEventListener('click', function () {
      var n = el('nmName').value.trim();
      if (n.length < 2) { toast('نام را بنویس.', 'bad'); return; }
      withUndo('عضو اضافه شد.', function () {
        var id = uid('m');
        S.members.push({ id: id, name: n.slice(0, 40), role: 'member', hue: S.members.length % HUES.length, joined: Date.now() });
        S.assignments.forEach(function (a) { if (a.due > Date.now()) a.assignees.push(id); });
      });
      el('modal').hidden = true; toast('عضو اضافه شد.', 'ok');
    });
  }

  /* ---------- vault ---------- */
  function linkCfg() { try { return JSON.parse(localStorage.getItem(LINKCFG) || 'null'); } catch (e) { return null; } }
  function setLink(c) { try { c ? localStorage.setItem(LINKCFG, JSON.stringify(c)) : localStorage.removeItem(LINKCFG); } catch (e) {} }
  function paintLink() {
    var c = linkCfg();
    el('linkPill').textContent = c ? 'زنده' : 'محلی';
    el('linkPill').className = 'pill' + (c ? ' live' : '');
    el('linkRow').hidden = !c;
    el('disconnectBtn').hidden = !c;
    el('connectBtn').hidden = !!c;
    if (c) el('linkText').textContent = window.TikoVault.makeLink(location.origin + '/team/', c.id, c.key);
    el('linkNote').textContent = c ? 'هر تغییر بلافاصله در همهٔ دستگاه‌های دارای این لینک دیده می‌شود.' : 'بدون اتصال هم همه‌چیز روی همین دستگاه کار می‌کند.';
  }
  function connect(id, key) {
    if (!window.TikoVault || !window.TikoVault.supported()) { toast('رمزنگاری امن در این مرورگر نیست.', 'bad'); return; }
    if (vault) vault.close();
    setLink({ id: id, key: key });
    vault = window.TikoVault.open('teamSpaces', id, key, function (plain) {
      if (!plain || !plain.members) return;
      if ((plain.updatedAt || 0) >= (S.updatedAt || 0)) { applying = true; S = plain; try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) {} applying = false; renderAll(); }
    }, function (r) { if (r === 'empty' && vault) vault.push(S, {}); });
    vault.push(S, {});
    paintLink(); toast('اتصال زنده روشن شد.', 'ok');
  }

  /* ---------- events ---------- */
  function bind() {
    el('tabs').addEventListener('click', function (e) {
      var b = e.target.closest('.tab'); if (!b) return;
      ui.view = b.dataset.v;
      document.querySelectorAll('.tab').forEach(function (t) { t.classList.toggle('active', t === b); });
      document.querySelectorAll('.view').forEach(function (v) { v.classList.toggle('active', v.id === 'v-' + ui.view); });
      if (ui.view === 'chat') renderChat();
    });
    el('rolebox').addEventListener('click', function (e) {
      var b = e.target.closest('.role'); if (!b) return;
      ui.role = b.dataset.role;
      el('rolebox').querySelectorAll('.role').forEach(function (r) { r.classList.toggle('active', r === b); });
      ui.sel = []; renderAll();
      toast(ui.role === 'owner' ? 'نمای معلم/مدیر' : 'نمای دانش‌آموز/عضو');
    });
    el('whoAmI').addEventListener('change', function () { ui.me = this.value; renderAll(); });
    el('ribbonX').addEventListener('click', hideRibbon);
    el('q').addEventListener('input', function () { ui.q = this.value; renderTasks(); });
    el('pq').addEventListener('input', function () { ui.pq = this.value; renderPeople(); });
    el('fDiff').addEventListener('change', function () { ui.diff = this.value; renderTasks(); renderSaved(); });
    el('fState').addEventListener('change', function () { ui.state = this.value; renderTasks(); renderSaved(); });
    el('sortBy').addEventListener('change', function () { ui.sort = this.value; renderTasks(); renderSaved(); });
    el('newTask').addEventListener('click', newTaskModal);
    el('newMember').addEventListener('click', newMemberModal);
    el('showResolved').addEventListener('change', function () { ui.showResolved = this.checked; renderFlags(); });

    document.addEventListener('click', function (e) {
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
        withUndo('عضو حذف شد.', function () {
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
      var t = e.target.closest('.task'); if (!t || !isOwner()) return;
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
        var moved = arr.splice(from, 1)[0]; arr.splice(to, 0, moved);
        arr.forEach(function (a, i) { a.order = i; });
        ui.sort = 'order'; el('sortBy').value = 'due';
        persist(); renderTasks(); toast('ترتیب عوض شد.');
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
      function apply() { ui[key] = Number(r.value); o.textContent = fmt(ui[key]); renderStats(); renderFlags(); }
      r.addEventListener('input', apply); apply();
    }
    rng('rWindow', 'oWindow', 'win', function (v) { return fa(v) + ' دقیقه'; });
    rng('rBurst', 'oBurst', 'burst', fa);
    rng('rRatio', 'oRatio', 'ratio', function (v) { return fa(v) + '×'; });
    rng('rHard', 'oHard', 'hard', fa);
    rng('rGrace', 'oGrace', 'grace', function (v) { return fa(v) + ' دقیقه'; });
    el('rScope').addEventListener('change', function () { ui.scope = this.value; renderFlags(); });
    el('rDensity').addEventListener('change', function () { ui.density = this.value; document.body.classList.toggle('compact', ui.density === 'compact'); });
    [['rBurstOn', 'burstOn'], ['rSpeedOn', 'speedOn'], ['rAuto', 'auto']].forEach(function (p) {
      el(p[0]).addEventListener('change', function () { ui[p[1]] = this.checked; renderStats(); renderFlags(); if (!ui.auto) hideRibbon(); });
    });
    el('rReset').addEventListener('click', function () {
      var d = { rWindow: 30, rBurst: 20, rRatio: 6, rHard: 4, rGrace: 2 };
      Object.keys(d).forEach(function (k) { el(k).value = d[k]; el(k).dispatchEvent(new Event('input')); });
      el('rScope').value = 'all'; ui.scope = 'all';
      ['rBurstOn', 'rSpeedOn', 'rAuto'].forEach(function (k) { el(k).checked = true; el(k).dispatchEvent(new Event('change')); });
      toast('تنظیمات تشخیص بازنشانی شد.');
    });
    el('rRandom').addEventListener('click', function () {
      var mid = S.members.filter(function (m) { return m.role === 'member'; })[Math.floor(Math.random() * 5)];
      var hard = S.assignments.filter(function (a) { return a.diff >= 4; });
      if (!mid || !hard.length) return;
      withUndo('نمونهٔ تصادفی ساخته شد.', function () {
        var t = Date.now();
        hard.slice(0, 3).forEach(function (a, i) {
          S.subs.push({ id: uid('s'), aid: a.id, mid: mid.id, done: true, minutes: 2 + i, count: a.count, at: t - i * 60000 });
        });
      });
      toast('یک الگوی مشکوک نمونه اضافه شد.', 'ok');
    });
    el('rExport').addEventListener('click', function () {
      var rows = detect().map(function (f) { return { نوع: f.kind, عضو: member(f.mid) ? member(f.mid).name : f.mid, عنوان: f.title, توضیح: f.meta, زمان: new Date(f.at).toISOString(), بررسی: S.resolved.indexOf(f.id) !== -1 }; });
      dl(new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json;charset=utf-8' }), 'tiko-flags.json');
      toast('خروجی هشدارها دانلود شد.', 'ok');
    });

    el('connectBtn').addEventListener('click', function () { connect(window.TikoVault.randomId(18), window.TikoVault.randomId(32)); });
    el('disconnectBtn').addEventListener('click', function () { if (vault) vault.close(); vault = null; setLink(null); paintLink(); toast('اتصال قطع شد.'); });
    el('copyLink').addEventListener('click', function () {
      var c = linkCfg(); if (!c) return;
      navigator.clipboard.writeText(window.TikoVault.makeLink(location.origin + '/team/', c.id, c.key)).then(function () { toast('لینک کپی شد.', 'ok'); });
    });
    el('joinBtn').addEventListener('click', function () {
      var v = el('joinInput').value.trim();
      var m = /#v=([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)/.exec(v);
      if (!m) { toast('لینک معتبر نیست.', 'bad'); return; }
      connect(m[1], m[2]); el('joinInput').value = '';
    });
    el('spaceInput').addEventListener('change', function () { S.name = this.value.trim().slice(0, 40) || S.name; persist(); renderAll(); });
    el('kindInput').addEventListener('change', function () { S.kind = this.value; persist(); renderAll(); });
    el('exportBtn').addEventListener('click', function () { dl(new Blob([JSON.stringify(S, null, 2)], { type: 'application/json;charset=utf-8' }), 'tiko-team.json'); toast('خروجی گرفته شد.', 'ok'); });
    el('resetBtn').addEventListener('click', function () {
      if (!window.confirm('همه‌چیز به نمونهٔ اول برگردد؟')) return;
      withUndo('بازنشانی شد.', function () { S = seed(); });
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { el('drawer').hidden = true; el('modal').hidden = true; } });
  }
  function dl(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
  }

  function boot() {
    S = load();
    try { ui.saved = JSON.parse(localStorage.getItem(VIEWS) || '[]'); } catch (e) {}
    ui.me = (S.members.filter(function (m) { return m.role === 'member'; })[0] || { id: 'm2' }).id;
    el('spaceInput').value = S.name;
    el('kindInput').value = S.kind;
    bind();
    var h = window.TikoVault && window.TikoVault.readHash();
    var c = linkCfg();
    if (h) { connect(h.id, h.key); try { history.replaceState(null, '', location.pathname); } catch (e) {} }
    else if (c) connect(c.id, c.key);
    paintLink();
    renderAll();
    setInterval(function () { if (!document.hidden) { renderStats(); renderFlags(); } }, 60000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
