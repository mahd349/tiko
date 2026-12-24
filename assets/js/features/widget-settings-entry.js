/**
 * TikoChi Widget Settings Entry v10
 * بلوک تنظیمات ویجت و یادآور در مودال ابزارها.
 * بخش یادآوری تکراریِ خود برنامه پنهان می‌شود.
 */
(function () {
  'use strict';

  var BLOCK_ID = 'tikoWidgetSettingsBlock';

  function L(fa, en) { return window.I18N && window.I18N.lang === 'en' ? en : fa; }
  function fa(n) { return window.Utils && window.Utils.toFa ? window.Utils.toFa(n) : String(n); }
  function pad2(n) { return window.Utils && window.Utils.pad2 ? window.Utils.pad2(n) : String(n).padStart(2, '0'); }
  function icon(name, size) { return window.Icons && window.Icons.svg ? window.Icons.svg(name, size || 16) : ''; }
  function toast(msg, type, opts) { if (window.UI && window.UI.toast) window.UI.toast(msg, type, opts); }
  function engine() { return window.TikoWidgetNotifications || null; }

  function widgetEnabled() {
    try { return JSON.parse(localStorage.getItem('pd_widget_prefs') || '{}').enabled !== false; }
    catch (e) { return true; }
  }
  function hourOptions(selected) {
    var out = '';
    for (var h = 0; h < 24; h++) {
      out += '<option value="' + h + '"' + (h === Number(selected) ? ' selected' : '') + '>' + fa(pad2(h)) + ':00</option>';
    }
    return out;
  }
  function hideAppReminderRows() {
    var toggle = document.getElementById('reminderToggle');
    if (!toggle) return null;
    var row = toggle.closest('.modal-item');
    if (!row) return null;
    var title = row.previousElementSibling;
    while (title && !title.classList.contains('modal-section-title')) title = title.previousElementSibling;
    var nodes = [];
    var n = row;
    while (n && !n.classList.contains('modal-section-title')) { nodes.push(n); n = n.nextElementSibling; }
    if (title) nodes.push(title);
    nodes.forEach(function (x) { x.style.display = 'none'; });
    return title || row;
  }
  function blockHTML() {
    var N = engine();
    var p = N ? N.loadPrefs() : { enabled: false, time: '20:00', onlyIfIncomplete: true, lateNudge: false, quiet: true, quietFrom: 23, quietTo: 7 };
    var diag = N ? N.diagnose() : { ok: false, reason: 'no-api', permission: 'default' };
    var canRemind = diag.ok && diag.permission !== 'denied';
    var note = '';
    if (!diag.ok) {
      if (diag.reason === 'ios-not-installed') note = L('روی آیفون اول برنامه را نصب کن، بعد یادآوری را روشن کن.', 'On iPhone, install the app first, then enable reminders.');
      else if (diag.reason === 'not-secure') note = L('یادآوری فقط روی آدرس امن کار می‌کند.', 'Reminders need a secure address.');
      else note = L('این مرورگر اعلان ندارد.', 'This browser has no notifications.');
    } else if (diag.permission === 'denied') {
      note = L('اعلان بسته است؛ از تنظیمات مرورگر بازش کن.', 'Notifications are blocked; enable them in browser settings.');
    }
    return '' +
      '<div class="modal-section-title">' + icon('flame', 16) + ' ' + L('ویجت و یادآوری', 'Widget & reminders') + '</div>' +
      '<div class="modal-item"><div class="item-left"><label for="twShow" style="cursor:pointer">' + L('نمایش ویجت شعله', 'Show flame widget') + '</label></div>' +
        '<input type="checkbox" id="twShow"' + (widgetEnabled() ? ' checked' : '') + ' style="width:22px;height:22px;accent-color:var(--accent);cursor:pointer"></div>' +
      '<div class="modal-item"><div class="item-left"><label for="twRemind" style="cursor:pointer">' + L('یادآوری روزانه', 'Daily reminder') + '</label></div>' +
        '<input type="checkbox" id="twRemind"' + (p.enabled ? ' checked' : '') + (canRemind ? '' : ' disabled') + ' style="width:22px;height:22px;accent-color:var(--accent);cursor:pointer"></div>' +
      '<div class="modal-item"><div class="item-left"><label for="twTime">' + L('ساعت یادآوری', 'Reminder time') + '</label></div>' +
        '<input type="time" id="twTime" class="input" value="' + (p.time || '20:00') + '" dir="ltr" style="min-height:40px;width:130px"' + (p.enabled && canRemind ? '' : ' disabled') + '></div>' +
      '<div class="modal-item"><div class="item-left"><label for="twOnly" style="cursor:pointer">' + L('فقط اگر کارها مانده بود', 'Only if incomplete') + '</label></div>' +
        '<input type="checkbox" id="twOnly"' + (p.onlyIfIncomplete ? ' checked' : '') + ' style="width:22px;height:22px;accent-color:var(--accent);cursor:pointer"></div>' +
      '<div class="modal-item"><div class="item-left"><label for="twLate" style="cursor:pointer">' + L('تلنگر شبانه (۲۲)', 'Late nudge (22:00)') + '</label></div>' +
        '<input type="checkbox" id="twLate"' + (p.lateNudge ? ' checked' : '') + ' style="width:22px;height:22px;accent-color:var(--accent);cursor:pointer"></div>' +
      '<div class="modal-item"><div class="item-left"><label for="twQuiet" style="cursor:pointer">' + L('ساعات سکوت', 'Quiet hours') + '</label></div>' +
        '<input type="checkbox" id="twQuiet"' + (p.quiet ? ' checked' : '') + ' style="width:22px;height:22px;accent-color:var(--accent);cursor:pointer"></div>' +
      '<div class="modal-item"><div class="item-left"><span>' + L('از / تا', 'From / to') + '</span></div>' +
        '<div style="display:flex;gap:8px">' +
          '<select id="twQuietFrom" class="input" style="min-height:40px;width:92px"' + (p.quiet ? '' : ' disabled') + '>' + hourOptions(p.quietFrom) + '</select>' +
          '<select id="twQuietTo" class="input" style="min-height:40px;width:92px"' + (p.quiet ? '' : ' disabled') + '>' + hourOptions(p.quietTo) + '</select>' +
        '</div></div>' +
      '<div class="modal-item"><div class="item-left"><span>' + L('وضعیت اعلان', 'Notification status') + '</span></div>' +
        '<span style="font-size:12px;color:var(--text-3);font-weight:700">' + (diag.ok ? (diag.permission === 'granted' ? L('مجاز ✓', 'Granted ✓') : L('در انتظار اجازه', 'Awaiting permission')) : L('ناموجود', 'Unavailable')) + '</span></div>' +
      '<div class="modal-item"><div class="item-left"><label for="twPush" style="cursor:pointer">' + L('اعلان وقتی سایت بسته است', 'Notify when site is closed') + '</label></div>' +
        '<input type="checkbox" id="twPush" style="width:22px;height:22px;accent-color:var(--accent);cursor:pointer"></div>' +
      '<p class="form-hint" id="twPushNote" style="margin:0 0 8px" hidden></p>' +
      '<div class="modal-item" style="display:block">' +
        '<button type="button" class="btn btn-ghost btn-sm" id="twPreview">' + icon('bell', 15) + ' ' + L('یک اعلان نمونه ببین', 'Preview a notification') + '</button>' +
        (note ? '<p class="form-hint" style="margin:8px 0 0">' + note + '</p>' : '') +
      '</div>';
  }
  function bind(block) {
    var N = engine();
    function refreshWidget() { if (window.TikoWidget && window.TikoWidget.refresh) window.TikoWidget.refresh(); }
    function saveN(patch) { if (!N) return; var p = N.loadPrefs(); Object.assign(p, patch); N.savePrefs(p); refreshWidget(); }

    var show = block.querySelector('#twShow');
    if (show) show.addEventListener('change', function () {
      if (!window.TikoWidget) return;
      if (show.checked) window.TikoWidget.enable(); else window.TikoWidget.disable();
    });

    var remind = block.querySelector('#twRemind');
    var time = block.querySelector('#twTime');
    if (remind) remind.addEventListener('change', function () {
      if (!N) return;
      if (!remind.checked) { N.disable(); if (time) time.disabled = true; return; }
      Promise.resolve(N.requestPermission()).then(function (res) {
        if (res === 'granted') {
          N.enable(time ? time.value : undefined);
          if (time) time.disabled = false;
          toast(L('یادآوری روشن شد.', 'Reminder enabled.'), 'success', { duration: 2600 });
        } else {
          remind.checked = false;
          if (res === 'ios-not-installed') toast(L('روی آیفون اول برنامه را نصب کن، بعد یادآوری را روشن کن.', 'On iPhone, install the app first.'), 'info', { duration: 6000 });
          else if (res === 'denied') toast(L('اعلان بسته است؛ از تنظیمات مرورگر بازش کن.', 'Notifications are blocked; enable them in browser settings.'), 'info', { duration: 6000 });
          else toast(L('بدون اجازهٔ اعلان، یادآوری ممکن نیست.', 'Notifications permission is needed.'), 'info', { duration: 5000 });
        }
        refreshWidget();
      });
    });
    if (time) time.addEventListener('change', function () {
      saveN({ time: time.value || '20:00' });
      if (N && N.loadPrefs().enabled) N.startScheduler();
    });

    var only = block.querySelector('#twOnly');
    if (only) only.addEventListener('change', function () { saveN({ onlyIfIncomplete: !!only.checked }); });
    var late = block.querySelector('#twLate');
    if (late) late.addEventListener('change', function () { saveN({ lateNudge: !!late.checked }); });

    var quiet = block.querySelector('#twQuiet');
    var qFrom = block.querySelector('#twQuietFrom');
    var qTo = block.querySelector('#twQuietTo');
    if (quiet) quiet.addEventListener('change', function () {
      saveN({ quiet: !!quiet.checked });
      if (qFrom) qFrom.disabled = !quiet.checked;
      if (qTo) qTo.disabled = !quiet.checked;
    });
    if (qFrom) qFrom.addEventListener('change', function () { saveN({ quietFrom: Number(qFrom.value) }); });
    if (qTo) qTo.addEventListener('change', function () { saveN({ quietTo: Number(qTo.value) }); });

    var push = block.querySelector('#twPush');
    var pushNote = block.querySelector('#twPushNote');
    function refreshPush() {
      var P = window.TikoPush;
      if (!push || !P) return;
      var st = P.status();
      push.disabled = !st.supported || st.reason === 'not-configured' || st.reason === 'loading';
      push.checked = !!st.enabled;
      var note = '';
      if (st.reason === 'ios-not-installed') note = L('روی آیفون اول برنامه را نصب کن.', 'On iPhone, install the app first.');
      else if (st.reason === 'not-configured') note = L('اعلان روی سرور هنوز تنظیم نشده.', 'Push is not configured on the server yet.');
      else if (st.reason === 'no-api') note = L('این مرورگر اعلان ندارد.', 'This browser has no notifications.');
      if (pushNote) { pushNote.textContent = note; pushNote.hidden = !note; }
    }
    if (push) push.addEventListener('change', function () {
      var P = window.TikoPush;
      if (!P) return;
      if (push.checked) {
        push.disabled = true;
        Promise.resolve(P.enable()).then(function (ok) { push.disabled = false; if (!ok) push.checked = false; refreshPush(); refreshWidget(); });
      } else {
        P.disable().then(function () { refreshPush(); refreshWidget(); });
      }
    });
    refreshPush();
    
    var preview = block.querySelector('#twPreview');
    if (preview) preview.addEventListener('click', function () {
      if (!N) return;
      preview.disabled = true;
      Promise.resolve(N.preview()).then(function (r) {
        preview.disabled = false;
        if (r === 'sent') toast(L('اعلان نمونه فرستاده شد.', 'Preview sent.'), 'success', { duration: 2600 });
        else if (r === 'nothing-left') toast(L('چیزی برای یادآوری نمانده ✓', 'Nothing left to remind ✓'), 'info', { duration: 2600 });
        else if (r === 'no-permission' || r === 'denied') toast(L('اجازهٔ اعلان داده نشده.', 'Notification permission not granted.'), 'info', { duration: 4000 });
        else if (r === 'ios-not-installed') toast(L('روی آیفون اول برنامه را نصب کن.', 'On iPhone, install the app first.'), 'info', { duration: 5000 });
        else toast(L('الان امکان ارسال نیست.', 'Cannot send right now.'), 'info', { duration: 3000 });
      });
    });
  }
  function inject() {
    var content = document.getElementById('modalContent');
    if (!content || !window.TikoWidget) return;
    if (!document.getElementById('reminderToggle')) return;
    if (content.querySelector('#' + BLOCK_ID)) return;
    var anchor = hideAppReminderRows();
    var block = document.createElement('div');
    block.id = BLOCK_ID;
    block.innerHTML = blockHTML();
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(block, anchor.nextSibling);
    else content.appendChild(block);
    bind(block);
  }

  function init() {
    var content = document.getElementById('modalContent');
    if (!content) { setTimeout(init, 400); return; }
    if (window.MutationObserver) {
      var mo = new MutationObserver(function () { setTimeout(inject, 60); });
      mo.observe(content, { childList: true });
    }
    document.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-action="menu"]') : null;
      if (btn) setTimeout(inject, 140);
    });
  }

  if (window.Utils && window.Utils.onDomReady) window.Utils.onDomReady(init);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
