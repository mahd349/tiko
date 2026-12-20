/**
 * TikoChi Flame Widget (consolidated)
 *
 * Single entry point: UI, reminders, install prompt, and
 * sidebar-aware positioning. Self-initializes; no page edits needed.
 */

const TikoWidget = (() => {
  'use strict';

  const PREF_KEY = 'pd_widget_prefs';
  const NOTIF_KEY = 'pd_widget_notifications';
  const SENT_KEY = 'pd_widget_notif_last';
  const BUBBLE_ID = 'tikoWidget';

  const defaultPrefs = { enabled: true, installDismissedAt: 0 };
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
    timerId = setInterval(() => checkAndNotify(false), 60000);
    checkAndNotify(false);
  }
  function stopScheduler() { if (timerId) clearInterval(timerId); timerId = null; }

  /* ---------- install ---------- */

  let deferredPrompt = null;

  function shouldOfferInstall() {
    const p = loadPrefs();
    if (p.installDismissedAt && Date.now() - p.installDismissedAt < 14 * 86400000) return false;
    if (window.matchMedia('(display-mode: standalone)').matches) return false;
    return 'serviceWorker' in navigator;
  }

  async function runInstall() {
    if (window.matchMedia('(display-mode: standalone)').matches) return;
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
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
    const sb = document.getElementById('sidebar');
    let visible = false;
    if (sb) {
      const r = sb.getBoundingClientRect();
      visible = r.width > 0 && r.left < window.innerWidth && r.right > 0;
    }
    if (visible) { root.style.left = '24px'; root.style.right = 'auto'; }
    else { root.style.left = ''; root.style.right = ''; }
  }

  /* ---------- ui ---------- */

  let bubble = null, panel = null, isOpen = false, settingsMode = false;

  function ensureRoot() {
    if (root) return root;
    root = document.createElement('div');
    root.id = BUBBLE_ID;
    root.className = 'tiko-widget is-collapsed';
    root.setAttribute('aria-label', 'ویجت تیکو');
    document.body.appendChild(root);
    return root;
  }

  function settingsFormHtml() {
    const p = loadNotif();
    const d = diagnoseNotif();
    const canToggle = d.ok && d.permission !== 'denied';
    let note = '';
    if (d.reason === 'no-api') note = '<div class="widget-note">این مرورگر اعلان را پشتیبانی نمی‌کند.</div>';
    else if (d.reason === 'not-secure') note = '<div class="widget-note">اعلان فقط روی آدرس اینترنتی امن کار می‌کند، نه فایل محلی.</div>';
    else if (d.ok && d.permission === 'denied') note = '<div class="widget-note">دسترسی اعلان بسته شده. از تنظیمات مرورگر بازش کن.</div>';
    return '<div class="tiko-widget__settings">' +
      '<div class="tiko-widget__settings-row"><label class="widget-label">' +
      '<input type="checkbox" id="widgetNotifToggle" ' + (p.enabled ? 'checked' : '') + (canToggle ? '' : ' disabled') + '> یادآوری روزانه</label></div>' +
      '<div class="tiko-widget__settings-row"><label class="widget-label">ساعت یادآوری</label>' +
      '<input type="time" id="widgetNotifTime" class="widget-input" value="' + (p.time || '20:00') + '" dir="ltr"></div>' +
      '<div class="tiko-widget__settings-row"><label class="widget-label">' +
      '<input type="checkbox" id="widgetNotifOnly" ' + (p.onlyIfIncomplete ? 'checked' : '') + '> فقط اگر کارها تمام نشده بود</label></div>' +
      note +
      '<div class="tiko-widget__settings-actions">' +
      '<button class="tiko-widget__install-btn" id="widgetSaveSettings">ذخیره</button>' +
      '<button class="tiko-widget__dismiss" id="widgetBackToMain">بازگشت</button></div></div>';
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

    const installRow = shouldOfferInstall()
      ? '<div class="tiko-widget__install"><div style="margin-bottom:6px">بیام روی گوشیت؟ همیشه جلو چشمت باشم.</div>' +
        '<button class="tiko-widget__install-btn" data-widget-action="install">نصب کن</button>' +
        '<button class="tiko-widget__dismiss" data-widget-action="dismiss-install">بعداً</button></div>'
      : '';

    const body = settingsMode ? settingsFormHtml()
      : '<div class="tiko-widget__greeting">' + greeting() + '</div>' +
        '<div class="tiko-widget__message">' + pickMessage(d) + '</div>' +
        '<div class="tiko-widget__stats">' +
        '<div class="tiko-widget__stat"><span class="tiko-widget__stat-label">استریک</span><span class="tiko-widget__stat-value">' + toFa(d.currentStreak) + '🔥</span></div>' +
        '<div class="tiko-widget__stat"><span class="tiko-widget__stat-label">بهترین</span><span class="tiko-widget__stat-value">' + toFa(d.bestStreak) + '</span></div>' +
        '<div class="tiko-widget__stat"><span class="tiko-widget__stat-label">مانده</span><span class="tiko-widget__stat-value">' + toFa(d.remaining) + '/' + toFa(d.total) + '</span></div>' +
        '</div>' + installRow +
        '<div class="tiko-widget__footer"><button class="tiko-widget__dismiss" data-widget-action="open-settings">تنظیمات</button></div>';

    root.innerHTML = '<div class="tiko-widget__panel" id="' + BUBBLE_ID + '-panel" role="region" aria-label="وضعیت امروز">' + body + '</div>' +
      '<button class="tiko-widget__bubble" aria-expanded="' + (isOpen ? 'true' : 'false') + '" aria-controls="' + BUBBLE_ID + '-panel">' + svg + '</button>';

    bubble = root.querySelector('.tiko-widget__bubble');
    panel = root.querySelector('.tiko-widget__panel');
    bubble.addEventListener('click', toggle);
    root.addEventListener('click', onRootClick);
    if (settingsMode) bindSettings();
  }

  function toggle() {
    isOpen = !isOpen;
    if (!isOpen) settingsMode = false;
    root.classList.toggle('is-open', isOpen);
    root.classList.toggle('is-collapsed', !isOpen);
    if (isOpen) render();
    else bubble.setAttribute('aria-expanded', 'false');
  }

  function onRootClick(e) {
    const a = e.target.dataset ? e.target.dataset.widgetAction : null;
    if (a === 'install') { runInstall(); const w = e.target.closest('.tiko-widget__install'); if (w) w.remove(); }
    else if (a === 'dismiss-install') {
      const p = loadPrefs(); p.installDismissedAt = Date.now(); savePrefs(p);
      const w = e.target.closest('.tiko-widget__install'); if (w) w.remove();
    }
    else if (a === 'open-settings') { settingsMode = true; render(); }
  }

  async function bindSettings() {
    const save = root.querySelector('#widgetSaveSettings');
    const back = root.querySelector('#widgetBackToMain');
    if (back) back.addEventListener('click', () => { settingsMode = false; render(); });
    if (!save) return;
    save.addEventListener('click', async () => {
      const t = root.querySelector('#widgetNotifToggle');
      const time = root.querySelector('#widgetNotifTime');
      const only = root.querySelector('#widgetNotifOnly');
      const next = { enabled: !!(t && t.checked), time: time ? time.value : '20:00', onlyIfIncomplete: !!(only && only.checked) };
      if (next.enabled) {
        const perm = await requestNotifPermission();
        if (perm === 'granted') { saveNotif(next); startScheduler(); }
        else { next.enabled = false; saveNotif(next); stopScheduler(); }
      } else { saveNotif(next); stopScheduler(); }
      settingsMode = false;
      render();
    });
  }

  function hide() { if (root) root.classList.add('is-hidden'); }
  function enable() { const p = loadPrefs(); p.enabled = true; savePrefs(p); render(); }
  function disable() { const p = loadPrefs(); p.enabled = false; savePrefs(p); hide(); }
  const isEnabled = () => loadPrefs().enabled !== false;

  /* ---------- boot ---------- */

  let resizeTimer = null;

  function init() {
    render();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
    window.addEventListener('storage', (e) => { if (e.key && e.key.indexOf('pd_') === 0) render(); });
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(applyPosition, 150);
    });
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; });
    window.addEventListener('appinstalled', () => { deferredPrompt = null; });
    if (loadNotif().enabled) startScheduler();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  return { init, render, enable, disable, isEnabled, getData, hide };
})();

window.TikoWidget = TikoWidget;
