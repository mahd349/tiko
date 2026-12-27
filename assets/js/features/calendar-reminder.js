/**
 * TikoChi Calendar Reminder v1
 * یادآور تقویمی: یک فایل تقویم می‌سازد که خودِ سیستم‌عامل رأس ساعت یادآوری می‌کند.
 * بدون اینترنت، بدون سرور، حتی وقتی سایت بسته است.
 */
(function () {
  'use strict';

  var BLOCK = 'tikoCalendarReminder';
  var PREF_KEY = 'pd_calendar_prefs';
  var UID_KEY = 'pd_calendar_uid';
  var SITE = 'https://tiko-chi.vercel.app/';

  var DEFAULTS = { time: '20:00', lead: 0, tzMode: 'local', weekly: false, dur: 15, platform: 'android' };
  var prefs = null;

  var PLATFORMS = [
    ['iphone', 'آیفون', [
      'فایل را دانلود کن؛ در سافاری یک پیام می‌آید، گزینهٔ «افزودن به تقویم» را بزن.',
      'تقویم را انتخاب کن و «افزودن همه» را بزن تا یادآور هر روز تکرار شود.',
      'از آن به بعد خود آیفون رأس ساعت یادآوری می‌کند؛ لازم نیست سایت باز باشد.'
    ]],
    ['android', 'اندروید', [
      'فایل را دانلود کن و از نوار اعلان بازش کن؛ اگر باز نشد، در «فایل‌ها» روی آن بزن.',
      'برنامهٔ تقویم را انتخاب کن و ذخیره را بزن.',
      'اگر تقویم گوشی اجازهٔ اعلان نداشته باشد، از تنظیمات گوشی روشنش کن.'
    ]],
    ['windows', 'ویندوز', [
      'فایل را دانلود کن و رویش دوبار کلیک کن.',
      'برنامهٔ تقویم یا Outlook باز می‌شود؛ «ذخیره» را بزن.',
      'یادآور هر روز در همان ساعت تکرار می‌شود.'
    ]]
  ];

  function L(fa, en) { return window.I18N && window.I18N.lang === 'en' ? en : fa; }
  function faNum(n) { return window.Utils && window.Utils.toFa ? window.Utils.toFa(n) : String(n); }
  function esc(s) { return window.Utils && window.Utils.escapeHtml ? window.Utils.escapeHtml(s) : String(s == null ? '' : s); }
  function icon(n, s) { return window.Icons && window.Icons.svg ? window.Icons.svg(n, s || 16) : ''; }
  function toast(m, t, o) { if (window.UI && window.UI.toast) window.UI.toast(m, t, o); }
  function pad(n) { return String(n).padStart(2, '0'); }

  function loadPrefs() {
    var p;
    try { p = Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem(PREF_KEY) || '{}')); }
    catch (e) { p = Object.assign({}, DEFAULTS); }
    if (!localStorage.getItem(PREF_KEY) && window.TikoWidgetNotifications) {
      try { p.time = window.TikoWidgetNotifications.loadPrefs().time || p.time; } catch (e) {}
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(p.time))) p.time = '20:00';
    p.lead = Number(p.lead) || 0;
    p.dur = Number(p.dur) || 15;
    return p;
  }
  function savePrefs() { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) {} }

  function uidSeed() {
    var u = '';
    try { u = localStorage.getItem(UID_KEY) || ''; } catch (e) {}
    if (!u) {
      u = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
      try { localStorage.setItem(UID_KEY, u); } catch (e) {}
    }
    return u;
  }
  function zoneName() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Tehran'; }
    catch (e) { return 'Asia/Tehran'; }
  }
  function offsetMinutes(date, zone) {
    var p = {};
    new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    }).formatToParts(date).forEach(function (x) { p[x.type] = x.value; });
    var asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, (+p.hour) % 24, +p.minute, +p.second);
    return Math.round((asUTC - Math.floor(date.getTime() / 1000) * 1000) / 60000);
  }
  function offLabel(min) {
    var s = min < 0 ? '-' : '+';
    var a = Math.abs(min);
    return s + pad(Math.floor(a / 60)) + pad(a % 60);
  }
  function wallToDate(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), 0, 0);
  }
  function nextOccurrence() {
    var parts = String(prefs.time).split(':');
    var d = new Date();
    d.setHours(+parts[0], +parts[1], 0, 0);
    if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
    return d;
  }
  function nextFriday() {
    var d = nextOccurrence();
    var guard = 0;
    while (d.getDay() !== 5 && guard < 8) { d.setDate(d.getDate() + 1); guard++; }
    return d;
  }
  function upcoming(count) {
    var out = [], d = nextOccurrence();
    for (var i = 0; i < count; i++) {
      out.push(new Date(d.getTime()));
      d.setDate(d.getDate() + 1);
    }
    return out;
  }
  function jalali(date) {
    if (window.Calendar && window.Calendar.keyToJalaliFull) {
      return window.Calendar.keyToJalaliFull(window.Calendar.keyOf(date));
    }
    try { return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'full' }).format(date); }
    catch (e) { return date.toLocaleDateString(); }
  }
  function weekday(date) {
    if (window.Calendar && window.Calendar.formatWeekday) return window.Calendar.formatWeekday(date);
    try { return new Intl.DateTimeFormat('fa-IR', { weekday: 'long' }).format(date); }
    catch (e) { return ''; }
  }
  function utcFromWall(d) {
    return new Date(d.getTime() - offsetMinutes(d, zoneName()) * 60000);
  }
  function stampUTC(d) {
    return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' +
      pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + 'Z';
  }
  function stampLocal(d) {
    return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + 'T' +
      pad(d.getHours()) + pad(d.getMinutes()) + '00';
  }
  function escText(s) {
    return String(s == null ? '' : s)
      .replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,')
      .replace(/\r?\n/g, '\\n');
  }
  function fold(line) {
    var out = '', cur = '', bytes = 0;
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i), c = ch.charCodeAt(0);
      var b = c < 0x80 ? 1 : (c < 0x800 ? 2 : ((c >= 0xD800 && c <= 0xDBFF) ? 4 : 3));
      if (c >= 0xD800 && c <= 0xDBFF && i + 1 < line.length) { ch += line.charAt(++i); }
      if (bytes + b > 73) { out += cur + '\r\n'; cur = ' '; bytes = 1; }
      cur += ch; bytes += b;
    }
    return out + cur;
  }
  function vtimezone() {
    var z = zoneName();
    var off = offsetMinutes(new Date(), z);
    var l = offLabel(off);
    return [
      'BEGIN:VTIMEZONE', 'TZID:' + z, 'BEGIN:STANDARD', 'DTSTART:20230101T000000',
      'TZOFFSETFROM:' + l, 'TZOFFSETTO:' + l, 'TZNAME:TIKO', 'END:STANDARD', 'END:VTIMEZONE'
    ];
  }
  function startLines(d) {
    if (prefs.tzMode === 'zone') return ['DTSTART;TZID=' + zoneName() + ':' + stampLocal(d)];
    return ['DTSTART:' + stampLocal(d)];
  }
  function alarmLines(text) {
    var lead = Number(prefs.lead) || 0;
    return [
      'BEGIN:VALARM',
      'TRIGGER:' + (lead > 0 ? '-PT' + lead + 'M' : 'PT0S'),
      'ACTION:DISPLAY',
      'DESCRIPTION:' + escText(text),
      'END:VALARM'
    ];
  }
  function eventLines(opt) {
    var end = new Date(opt.start.getTime() + (Number(prefs.dur) || 15) * 60000);
    var lines = [
      'BEGIN:VEVENT',
      'UID:' + opt.uid + '@tiko-chi',
      'DTSTAMP:' + stampUTC(new Date()),
      'SEQUENCE:0'
    ].concat(startLines(opt.start));
    if (prefs.tzMode === 'zone') lines.push('DTEND;TZID=' + zoneName() + ':' + stampLocal(end));
    else lines.push('DTEND:' + stampLocal(end));
    lines.push('RRULE:' + opt.rrule);
    lines.push('SUMMARY:' + escText(opt.title));
    lines.push('DESCRIPTION:' + escText(opt.desc));
    lines.push('URL:' + SITE);
    lines.push('CATEGORIES:' + escText(L('تیکوچی,عادت', 'TikoChi,habits')));
    lines.push('TRANSP:TRANSPARENT');
    lines.push('STATUS:CONFIRMED');
    return lines.concat(alarmLines(opt.alarm), ['END:VEVENT']);
  }
  function buildICS() {
    var seed = uidSeed();
    var title = L('تیکوچی — کارهای امروز', 'TikoChi — today');
    var desc = L(
      'یک قدم کوچک بردار. همین حالا یک کار را ببند.\n' + SITE,
      'Take one small step. Close one thing now.\n' + SITE
    );
    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//TikoChi//Calendar Reminder//FA',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:' + escText(L('یادآور تیکوچی', 'TikoChi reminder')),
      'X-WR-CALDESC:' + escText(L('یادآوری روزانهٔ کارهای امروز', 'Daily reminder for today’s work')),
      'REFRESH-INTERVAL;VALUE=DURATION:P1D',
      'X-PUBLISHED-TTL:P1D'
    ];
    if (prefs.tzMode === 'zone') lines = lines.concat(vtimezone());
    lines = lines.concat(eventLines({
      uid: 'daily-' + seed, start: nextOccurrence(), rrule: 'FREQ=DAILY',
      title: title, desc: desc, alarm: title
    }));
    if (prefs.weekly) {
      lines = lines.concat(eventLines({
        uid: 'weekly-' + seed, start: nextFriday(), rrule: 'FREQ=WEEKLY;BYDAY=FR',
        title: L('تیکوچی — مرور هفته', 'TikoChi — weekly review'),
        desc: L('یک دقیقه ببین هفته چطور گذشت.\n' + SITE, 'See how your week went.\n' + SITE),
        alarm: L('وقت مرور هفتگی است', 'Weekly review time')
      }));
    }
    lines.push('END:VCALENDAR');
    return lines.map(fold).join('\r\n') + '\r\n';
  }
  function googleURL() {
    var s = utcFromWall(wallToDate(nextOccurrence()));
    var e = new Date(s.getTime() + (Number(prefs.dur) || 15) * 60000);
    var p = new URLSearchParams();
    p.set('action', 'TEMPLATE');
    p.set('text', L('تیکوچی — کارهای امروز', 'TikoChi — today'));
    p.set('dates', stampUTC(s) + '/' + stampUTC(e));
    p.set('recur', 'RRULE:FREQ=DAILY');
    p.set('details', L('یک قدم کوچک بردار.\n' + SITE, 'Take one small step.\n' + SITE));
    p.set('location', SITE);
    p.set('ctz', zoneName());
    return 'https://calendar.google.com/calendar/render?' + p.toString();
  }

  function helpHTML() {
    return PLATFORMS.map(function (p) {
      return '<div class="tiko-cal-help-pane' + (prefs.platform === p[0] ? ' is-on' : '') + '" data-pane="' + p[0] + '">' +
        '<ol>' + p[2].map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol></div>';
    }).join('');
  }
  function blockHTML() {
    var leads = [[0, L('سر همان ساعت', 'At that time')], [5, L('۵ دقیقه قبل', '5 min before')],
               [10, L('۱۰ دقیقه قبل', '10 min before')], [30, L('۳۰ دقیقه قبل', '30 min before')]];
    return '' +
      '<div class="modal-section-title">' + icon('calendar', 16) + ' ' + L('یادآور تقویم', 'Calendar reminder') + '</div>' +
      '<div class="tiko-cal">' +
        '<p class="tiko-cal-lead">' + L('یادآوری را به تقویم گوشی‌ات بسپار؛ حتی وقتی اینترنت نیست یا سایت بسته است، خود گوشی سر ساعت خبرت می‌کند.', 'Hand the reminder to your phone calendar — it alerts you on time even offline.') + '</p>' +
        '<div class="tiko-cal-grid">' +
          '<label class="tiko-cal-field"><span>' + L('ساعت یادآوری', 'Reminder time') + '</span>' +
            '<input type="time" class="input" id="tikoCalTime" dir="ltr" value="' + esc(prefs.time) + '"></label>' +
          '<label class="tiko-cal-field"><span>' + L('زنگ هشدار', 'Alert') + '</span>' +
            '<select class="input" id="tikoCalLead">' + leads.map(function (o) {
              return '<option value="' + o[0] + '"' + (Number(prefs.lead) === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
            }).join('') + '</select></label>' +
        '</div>' +
        '<label class="tiko-cal-check"><input type="checkbox" id="tikoCalWeekly"' + (prefs.weekly ? ' checked' : '') + '>' +
          '<span>' + L('یک یادآور هفتگی هم اضافه کن (جمعه‌ها)', 'Also add a weekly review (Fridays)') + '</span></label>' +
        '<label class="tiko-cal-check"><input type="checkbox" id="tikoCalZone"' + (prefs.tzMode === 'zone' ? ' checked' : '') + '>' +
          '<span>' + L('ساعت را به منطقهٔ زمانی من گره بزن (برای سفر)', 'Lock to my time zone (for travel)') + '</span></label>' +
        '<div class="tiko-cal-preview">' +
          '<span class="tiko-cal-eyebrow">' + L('یادآور بعدی', 'Next reminder') + '</span>' +
          '<strong id="tikoCalNext">—</strong>' +
          '<div class="tiko-cal-chips" id="tikoCalChips"></div>' +
        '</div>' +
        '<div class="tiko-cal-actions">' +
          '<button type="button" class="btn btn-primary btn-sm" id="tikoCalDl">' + icon('save', 15) + ' ' + L('دانلود فایل یادآور', 'Download reminder file') + '</button>' +
          '<a class="btn btn-ghost btn-sm" id="tikoCalGoogle" target="_blank" rel="noopener">' + L('افزودن به گوگل کلندر', 'Add to Google Calendar') + '</a>' +
        '</div>' +
        '<details class="tiko-cal-help">' +
          '<summary>' + L('چطور به تقویم گوشی اضافه‌اش کنم؟', 'How do I add it to my calendar?') + '</summary>' +
          '<div class="tiko-cal-platforms" id="tikoCalTabs">' + PLATFORMS.map(function (p) {
            return '<button type="button" class="tiko-cal-ptab' + (prefs.platform === p[0] ? ' active' : '') + '" data-p="' + p[0] + '">' + esc(p[1]) + '</button>';
          }).join('') + '</div>' +
          '<div id="tikoCalHelp">' + helpHTML() + '</div>' +
        '</details>' +
        '<p class="tiko-cal-note">' + L('این یادآور هیچ اطلاعی از عادت‌های تو ندارد؛ فقط سر ساعت خبرت می‌کند.', 'This reminder knows nothing about your habits — it just alerts you on time.') + '</p>' +
      '</div>';
  }

  function updatePreview() {
    var box = document.getElementById(BLOCK);
    if (!box) return;
    var d = nextOccurrence();
    var next = box.querySelector('#tikoCalNext');
    if (next) {
      next.textContent = weekday(d) + '، ' + jalali(d) + ' — ' + faNum(prefs.time) +
        (Number(prefs.lead) > 0 ? ' (' + faNum(prefs.lead) + ' ' + L('دقیقه قبل', 'min before') + ')' : '');
    }
    var chips = box.querySelector('#tikoCalChips');
    if (chips) {
      chips.innerHTML = upcoming(5).map(function (x, i) {
        return '<span class="tiko-cal-chip' + (i === 0 ? ' is-next' : '') + '">' + esc(jalali(x)) + '</span>';
      }).join('');
    }
    var g = box.querySelector('#tikoCalGoogle');
    if (g) g.href = googleURL();
  }

  function bind(box) {
    function change() { savePrefs(); updatePreview(); }
    var t = box.querySelector('#tikoCalTime');
    if (t) t.addEventListener('change', function () {
      prefs.time = /^([01]\d|2[0-3]):[0-5]\d$/.test(t.value) ? t.value : '20:00';
      change();
    });
    var lead = box.querySelector('#tikoCalLead');
    if (lead) lead.addEventListener('change', function () { prefs.lead = Number(lead.value) || 0; change(); });
    var wk = box.querySelector('#tikoCalWeekly');
    if (wk) wk.addEventListener('change', function () { prefs.weekly = !!wk.checked; change(); });
    var zn = box.querySelector('#tikoCalZone');
    if (zn) zn.addEventListener('change', function () { prefs.tzMode = zn.checked ? 'zone' : 'local'; change(); });

    var tabs = box.querySelector('#tikoCalTabs');
    if (tabs) tabs.addEventListener('click', function (e) {
      var b = e.target.closest('[data-p]');
      if (!b) return;
      prefs.platform = b.getAttribute('data-p');
      savePrefs();
      tabs.querySelectorAll('.tiko-cal-ptab').forEach(function (x) { x.classList.toggle('active', x === b); });
      var help = box.querySelector('#tikoCalHelp');
      if (help) help.innerHTML = helpHTML();
    });

    var dl = box.querySelector('#tikoCalDl');
    if (dl) dl.addEventListener('click', function () {
      try {
        var blob = new Blob([buildICS()], { type: 'text/calendar;charset=utf-8' });
        if (window.Utils && window.Utils.downloadBlob) window.Utils.downloadBlob('tikochi-reminder.ics', blob);
        else {
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob); a.download = 'tikochi-reminder.ics';
          document.body.appendChild(a); a.click(); a.remove();
        }
        toast(L('فایل یادآور دانلود شد؛ بازش کن و به تقویم اضافه کن.', 'Reminder file downloaded — open it and add to your calendar.'), 'success', { duration: 6000 });
      } catch (e) {
        toast(L('ساخت فایل ناموفق بود.', 'Could not build the file.'), 'error', { duration: 4000 });
      }
    });
  }

  function inject() {
    var content = document.getElementById('modalContent');
    if (!content || !window.TikoWidget) return;
    if (!document.getElementById('reminderToggle') && !document.getElementById('tikoWidgetSettingsBlock')) return;
    if (content.querySelector('#' + BLOCK)) { updatePreview(); return; }
    var box = document.createElement('div');
    box.id = BLOCK;
    box.innerHTML = blockHTML();
    var anchor = content.querySelector('#tikoWidgetSettingsBlock') || content.querySelector('#tikoDesktopBlock');
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor.nextSibling);
    else content.appendChild(box);
    bind(box);
    updatePreview();
  }

  function openBlock() {
    if (window.App && window.App.openToolsModal) window.App.openToolsModal();
    var tries = 0;
    (function attempt() {
      inject();
      var box = document.getElementById(BLOCK);
      if (box) {
        box.scrollIntoView({ behavior: 'smooth', block: 'center' });
        box.classList.add('is-flash');
        setTimeout(function () { box.classList.remove('is-flash'); }, 1400);
        return;
      }
      if (++tries < 8) setTimeout(attempt, 120);
    })();
  }

  function init() {
    prefs = loadPrefs();
    var content = document.getElementById('modalContent');
    if (!content) { setTimeout(init, 400); return; }
    if (window.MutationObserver) {
      new MutationObserver(function () { setTimeout(inject, 130); }).observe(content, { childList: true });
    }
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-action="menu"]')) setTimeout(inject, 220);
    });
    window.addEventListener('tiko:calendar-reminder', openBlock);
    document.addEventListener('i18n:changed', function () {
      var box = document.getElementById(BLOCK);
      if (!box) return;
      box.innerHTML = blockHTML();
      bind(box);
      updatePreview();
    });
  }

  window.TikoCalendarReminder = { build: buildICS, open: openBlock };

  if (window.Utils && window.Utils.onDomReady) window.Utils.onDomReady(init);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
