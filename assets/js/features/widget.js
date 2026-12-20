/**
 * TikoChi Flame Widget v7
 *
 * Desktop: docks into the empty sidebar gap above the footer divider.
 * Mobile: floats above the bottom nav. Panel placement is computed
 * inline (up / side) so it never clips or covers the footer buttons.
 * Includes app-icon badge, local reminders, and install flow.
 */

const TikoWidget = (() => {
  'use strict';

  const PREF_KEY = 'pd_widget_prefs';
  const NOTIF_KEY = 'pd_widget_notifications';
  const SENT_KEY = 'pd_widget_notif_last';
  const BUBBLE_ID = 'tikoWidget';
  const SIZE = 64;

  const defaultPrefs = { enabled: true, badge: true, installDismissedAt: 0 };
  const defaultNotif = { enabled: false, time: '20:00', onlyIfIncomplete: true };

  function readJson(key, fallback) {
    try { return Object.assign({}, fallback, JSON.parse(localStorage.getItem(key) || '{}')); }
    catch { return Object.assign({}, fallback); }
  }
  function writeJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  }
  const loadPrefs = () => readJson(PREF_KEY, defaultPrefs);
  const savePrefs = (p) => writeJson(PREF_KEY, p);
  const loadNotif = () => readJson(NOTIF_KEY, defaultNotif);
  const saveNotif = (p) => writeJson(NOTIF_KEY, p);

  /* ---------- data ---------- */

  function isoDate(d) { return d.toISOString().slice(0, 10); }
  function jalaliISO(iso) {
    if (window.TikoCalendar && window.TikoCalendar.toJalaliISO) return window.TikoCalendar.toJalaliISO(iso);
    return iso;
  }
  function normalizeDate(v) {
    if (!v) return '';
    return /^\d{4}-\d{2}-\d{2}$/.test(v) ? jalaliISO(v) : v;
  }
  function isHabitDueToday(h, date) {
    if (!h.weekdays || !Array.isArray(h.weekdays) || h.weekdays.length === 7) return true;
    return h.weekdays.includes(date.getDay());
  }
  function isCompleted(entry, habit) {
    if (!entry) return false;
    const goal = Number(habit.goal || 1);
    if (habit.type === 'number') return Number(entry.value || 0) >= goal;
    if (habit.type === 'timer') return Number(entry.seconds || 0) >= goal;
    return !!entry.done;
  }

  function getData() {
    const safe = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
    const habits = safe('pd_habits') || [];
    const tasks = safe('pd_tasks') || [];
    const logs = safe('pd_habit_logs') || {};
    const todayJ = jalaliISO(isoDate(new Date()));
    const now = new Date();

    const dueHabits = habits.filter((h) => isHabitDueToday(h, now));
    let doneHabits = 0;
    dueHabits.forEach((h) => {
      const e = logs[h.id];
      if (e && e[todayJ] && isCompleted(e[todayJ], h)) doneHabits++;
    });
    const openTasks = tasks.filter((t) => !t.done && t.date && normalizeDate(t.date) === todayJ);
    const doneTasks = tasks.filter((t) => t.done && normalizeDate(t.date) === todayJ).length;

    const bestStreak = habits.reduce((m, h) => Math.max(m, Number(h.bestStreak || 0)), 0);
    const currentStreak = habits.reduce((m, h) => Math.max(m, Number(h.streak || 0)), 0);
    const total = dueHabits.length + openTasks.length;
    const done = doneHabits + doneTasks;

    return {
      total, done,
      remaining: Math.max(0, total - done),
      allDone: total > 0 && done >= total,
      bestStreak, currentStreak,
      hasAnyHabits: habits.length > 0,
      hour: now.getHours(),
    };
  }

  /* ---------- copy ---------- */

  const toFa = (n) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);

  function greeting() {
    const h = new Date().getHours();
    if (h < 12) return 'صبح بخیر ☀️';
    if (h < 18) return 'ظهر بخیر 🌤';
    if (h < 22) return 'عصر بخیر 🌆';
    return 'شب بخیر 🌙';
  }

  function pickMessage(d) {
    let pool;
    if (!d.hasAnyHabits) pool = ['سلام! هنوز عادتی نساختی.', 'بریم اولین عادتت رو بسازیم؟'];
    else if (d.allDone) pool = ['آفرین! امروز رو ترکوندی 🎉', 'همه چی انجام شد. استراحت کن.'];
    else if (d.hour >= 22) pool = ['شب شده، فقط %n تا مونده.', 'خسته‌ای؟ فردا هم فرصت هست.'];
    else if (d.currentStreak > 0 && d.remaining <= 2) pool = ['استریکت در خطره! %n تا مونده.', 'فقط %n قدم تا نسوختن استریک.'];
    else pool = ['%n کار مونده تا امروز کامل بشه.', 'بریم %n تای دیگه رو ببندیم؟'];
    return pool[Math.floor(Math.random() * pool.length)].replace('%n', toFa(d.remaining));
  }

  /* ---------- app-icon badge ---------- */

  async function syncBadge() {
    const p = loadPrefs();
    const d = getData();
    try {
      if (p.badge && d.remaining > 0 && 'setAppBadge' in navigator) await navigator.setAppBadge(d.remaining);
      else if ('clearAppBadge' in navigator) await navigator.clearAppBadge();
    } catch {}
  }

  /* ---------- notifications ---------- */

  function diagnoseNotif() {
    if (typeof window === 'undefined') return { ok: false, reason: 'no-window' };
    if (!('Notification' in window)) return { ok: false, reason: 'no-api' };
    if (!window.isSecureContext) return { ok: false, reason: 'not-secure' };
    return { ok: true, reason: 'ready', permission: Notification.permission };
  }

  async function requestNotifPermission() {
    const d = diagnoseNotif();
    if (!d.ok) return d.reason;
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    return await Notification.requestPermission();
  }

  function todayKey() {
    const d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  const sentToday = () => { try { return localStorage.getItem(SENT_KEY) === todayKey(); } catch { return false; } };
  const markSent = () => { try { localStorage.setItem(SENT_KEY, todayKey()); } catch {} };

  async function pushNotification(title, body) {
    const d = diagnoseNotif();
    if (!d.ok || Notification.permission !== 'granted') return;
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg && reg.showNotification) {
          await reg.showNotification(title, { body, icon: '/assets/icons/icon-192.png', tag: 'tiko-widget-reminder' });
          return;
        }
      }
    } catch {}
    try { new Notification(title, { body, icon: '/assets/icons/icon-192.png' }); } catch {}
  }

  async function checkAndNotify(force) {
    const p = loadNotif();
    if (!p.enabled) return;
    if (!force && sentToday()) return;
    const parts = String(p.time || '20:00').split(':');
    const now = new Date();
    const target = new Date(now);
    target.setHours(Number(parts[0]) || 0, Number(parts[1]) || 0, 0, 0);
    const diff = now - target;
    if (!force && (diff < 0 || diff > 5 * 60000)) return;
    const d = getData();
    if (!d.hasAnyHabits) return;
    if (p.onlyIfIncomplete && d.allDone) return;
    const body = d.remaining === 0
      ? 'همه کارهای امروز انجام شد. آفرین!'
      : 'هنوز ' + toFa(d.remaining) + ' کار تا پایان امروز باقی است.' +
        (d.currentStreak > 0 ? ' استریکت ' + toFa(d.currentStreak) + ' روزه است.' : '') +
        ' همین حالا یک قدم کوچک بردار.';
    await pushNotification('یادآوری تیکوچی', body);
    markSent();
  }

  let timerId = null;
  function startScheduler() {
    stopScheduler();
    timerId = setInterval(() => { checkAndNotify(false); syncBadge(); }, 60000);
    checkAndNotify(false);
  }
  function stopScheduler() { if (timerId) clearInterval(timerId); timerId = null; }

  /* ---------- install ---------- */

  let deferredPrompt = null;
  const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

  async function runInstall() {
    if (isStandalone()) return;
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      render();
      return;
    }
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const text = isIOS
      ? 'در مرورگر، دکمه اشتراک‌گذاری را بزن و «افزودن به صفحه اصلی» را انتخاب کن.'
      : 'منوی مرورگر را باز کن و «نصب برنامه» یا «افزودن به صفحه اصلی» را بزن.';
    if (window.TikoModal && window.TikoModal.open) window.TikoModal.open('نصب تیکوچی روی گوشی', '<p style="line-height:1.8">' + text + '</p>');
    else alert('نصب تیکوچی روی گوشی\n' + text);
  }

  /* ---------- positioning ---------- */

  let root = null;

  function applyPosition() {
    if (!root) return;
    const vw = window.innerWidth, vh = window.innerHeight;
    const sb = document.getElementById('sidebar');
    const footer = document.querySelector('.sidebar-footer');
    let sr = null;
    if (sb) {
      const r = sb.getBoundingClientRect();
      if (r.width > 0 && r.left < vw && r.right > 0) sr = r;
    }

    let bottom, right;
    if (sr) {
      const fr = footer ? footer.getBoundingClientRect() : null;
      bottom = fr ? Math.max(20, vh - fr.top + 14) : 230;
      right = Math.max(12, vw - sr.right + Math.round((sr.width - SIZE) / 2));
    } else {
      bottom = 128;
      right = 14;
    }
    root.style.bottom = bottom + 'px';
    root.style.right = right + 'px';
    root.style.left = 'auto';

    const panel = root.querySelector('.tiko-widget__panel');
    if (!panel) return;
    const above = vh - bottom - SIZE - 12;
    if (above >= 260) {
      panel.style.top = 'auto';
      panel.style.bottom = (SIZE + 10) + 'px';
      panel.style.right = '0';
      panel.style.left = 'auto';
      panel.style.transformOrigin = 'bottom right';
      panel.style.maxHeight = Math.min(440, above) + 'px';
      panel.style.maxWidth = Math.max(180, Math.min(250, vw - 32)) + 'px';
    } else {
      const sideSpace = vw - right - SIZE - 24;
      panel.style.top = 'auto';
      panel.style.bottom = '0';
      panel.style.right = (SIZE + 12) + 'px';
      panel.style.left = 'auto';
      panel.style.transformOrigin = 'bottom right';
      panel.style.maxHeight = Math.min(440, vh - bottom - 16) + 'px';
      panel.style.maxWidth = Math.max(160, Math.min(250, sideSpace)) + 'px';
    }
  }

  /* ---------- ui ---------- */

  let bubble = null, isOpen = false;

  function ensureRoot() {
    if (root) return root;
    root = document.createElement('div');
    root.id = BUBBLE_ID;
    root.className = 'tiko-widget';
    root.setAttribute('aria-label', 'ویجت تیکو');
    document.body.appendChild(root);
    return root;
  }

  function phoneSectionHtml() {
    const p = loadPrefs();
    const n = loadNotif();
    const diag = diagnoseNotif();
    const canRemind = diag.ok && diag.permission !== 'denied';
    const badgeSupported = 'setAppBadge' in navigator;

    let note;
    if (!badgeSupported && !canRemind) note = 'این مرورگر نشان آیکون و اعلان را پشتیبانی نمی‌کند.';
    else if (!badgeSupported) note = 'نشانِ تعداد روی آیکون در این مرورگر نیست؛ یادآوری کار می‌کند.';
    else if (diag.reason === 'not-secure') note = 'اعلان فقط روی آدرس اینترنتی امن کار می‌کند، نه فایل محلی.';
    else if (diag.ok && diag.permission === 'denied') note = 'دسترسی اعلان بسته شده؛ از تنظیمات مرورگر بازش کن.';
    else note = 'وب ویجتِ واقعیِ صفحه اصلی نمی‌سازد؛ نزدیک‌ترینش همین نشانِ تعداد روی آیکون برنامه و یادآوری است.';

    const installRow = isStandalone()
      ? '<div class="tiko-widget__installed">روی دستگاه نصب شده ✓</div>'
      : '<button class="tiko-widget__install-btn" data-widget-action="install">نصب روی گوشی 📲</button>' +
        '<button class="tiko-widget__dismiss" data-widget-action="dismiss-install">بعداً</button>';

    return '<div class="tiko-widget__phone">' +
      '<div class="tiko-widget__phone-title">روی گوشیِ تو</div>' +
      installRow +
      '<div class="tiko-widget__row"><label><input type="checkbox" id="widgetBadgeToggle" ' + (p.badge ? 'checked' : '') + (badgeSupported ? '' : ' disabled') + '> نشانِ تعداد روی آیکون</label></div>' +
      '<div class="tiko-widget__row"><label><input type="checkbox" id="widgetRemindToggle" ' + (n.enabled ? 'checked' : '') + (canRemind ? '' : ' disabled') + '> یادآوری روزانه</label>' +
      '<input type="time" class="tiko-widget__time" id="widgetRemindTime" value="' + (n.time || '20:00') + '" dir="ltr" ' + (n.enabled && canRemind ? '' : 'disabled') + ' aria-label="ساعت یادآوری"></div>' +
      '<div class="tiko-widget__row"><label><input type="checkbox" id="widgetRemindOnly" ' + (n.onlyIfIncomplete ? 'checked' : '') + '> فقط اگر کارها مانده بود</label></div>' +
      '<p class="widget-note">' + note + '</p>' +
      '</div>';
  }

  function render() {
    if (!loadPrefs().enabled) { hide(); return; }
    const d = getData();
    const urgent = !d.allDone && d.currentStreak > 0 && d.remaining <= 2 && d.hour >= 18;

    root = ensureRoot();
    root.classList.toggle('is-urgent', urgent);
    root.classList.remove('is-hidden');
    applyPosition();

    const svg = window.TikoFlame ? window.TikoFlame.render(d) : '<span style="font-size:32px">🔥</span>';

    root.innerHTML =
      '<div class="tiko-widget__panel" id="' + BUBBLE_ID + '-panel" role="region" aria-label="وضعیت امروز">' +
        '<div class="tiko-widget__greeting">' + greeting() + '</div>' +
        '<div class="tiko-widget__message">' + pickMessage(d) + '</div>' +
        '<div class="tiko-widget__stats">' +
          '<div class="tiko-widget__stat"><span class="tiko-widget__stat-label">استریک</span><span class="tiko-widget__stat-value">' + toFa(d.currentStreak) + '🔥</span></div>' +
          '<div class="tiko-widget__stat"><span class="tiko-widget__stat-label">بهترین</span><span class="tiko-widget__stat-value">' + toFa(d.bestStreak) + '</span></div>' +
          '<div class="tiko-widget__stat"><span class="tiko-widget__stat-label">مانده</span><span class="tiko-widget__stat-value">' + toFa(d.remaining) + '/' + toFa(d.total) + '</span></div>' +
        '</div>' +
        phoneSectionHtml() +
      '</div>' +
      '<button class="tiko-widget__bubble" aria-expanded="' + (isOpen ? 'true' : 'false') + '" aria-controls="' + BUBBLE_ID + '-panel" aria-label="باز کردن ویجت تیکو">' + svg + '</button>';

    bubble = root.querySelector('.tiko-widget__bubble');
    bubble.addEventListener('click', toggle);
    root.addEventListener('click', onRootClick);
    root.addEventListener('change', onRootChange);
    applyPosition();
    syncBadge();
  }

  function toggle() {
    isOpen = !isOpen;
    root.classList.toggle('is-open', isOpen);
    bubble.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    applyPosition();
  }

  function onRootClick(e) {
    const a = e.target.dataset ? e.target.dataset.widgetAction : null;
    if (a === 'install') runInstall();
    else if (a === 'dismiss-install') {
      const p = loadPrefs(); p.installDismissedAt = Date.now(); savePrefs(p);
      e.target.remove();
    }
  }

  async function onRootChange(e) {
    const id = e.target.id;
    if (id === 'widgetBadgeToggle') {
      const p = loadPrefs(); p.badge = !!e.target.checked; savePrefs(p);
      syncBadge();
    } else if (id === 'widgetRemindToggle') {
      const n = loadNotif();
      n.enabled = !!e.target.checked;
      if (n.enabled) {
        const perm = await requestNotifPermission();
        if (perm !== 'granted') n.enabled = false;
      }
      saveNotif(n);
      if (n.enabled) startScheduler(); else stopScheduler();
      render();
    } else if (id === 'widgetRemindTime') {
      const n = loadNotif(); n.time = e.target.value || '20:00'; saveNotif(n);
      if (n.enabled) startScheduler();
    } else if (id === 'widgetRemindOnly') {
      const n = loadNotif(); n.onlyIfIncomplete = !!e.target.checked; saveNotif(n);
    }
  }

  function hide() { if (root) root.classList.add('is-hidden'); }
  function enable() { const p = loadPrefs(); p.enabled = true; savePrefs(p); render(); }
  function disable() { const p = loadPrefs(); p.enabled = false; savePrefs(p); hide(); syncBadge(); }
  const isEnabled = () => loadPrefs().enabled !== false;

  /* ---------- boot ---------- */

  let resizeTimer = null;

  function init() {
    render();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); syncBadge(); } });
    window.addEventListener('storage', (e) => { if (e.key && e.key.indexOf('pd_') === 0) { render(); syncBadge(); } });
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(applyPosition, 150);
    });
    document.addEventListener('click', () => { setTimeout(applyPosition, 320); });
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; render(); });
    window.addEventListener('appinstalled', () => { deferredPrompt = null; render(); syncBadge(); });
    if (loadNotif().enabled) startScheduler();
    syncBadge();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  return { init, render, enable, disable, isEnabled, getData, hide };
})();

window.TikoWidget = TikoWidget;
