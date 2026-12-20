/**
 * TikoChi Floating Widget
 *
 * Reads the same localStorage keys as the rest of the app (pd_*),
 * renders a small flame character, and exposes a panel with today's status.
 * This file does NOT write back user data, only widget UI state.
 */

const TikoWidget = (() => {
  'use strict';

  const STORAGE_KEY = 'pd_widget_prefs';
  const BUBBLE_ID   = 'tikoWidget';

  const defaultPrefs = { enabled: true, lastShownMessage: '' };

  // --- Storage helpers -----------------------------------------------------

  function loadPrefs() {
    try {
      return { ...defaultPrefs, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') };
    } catch { return { ...defaultPrefs }; }
  }

  function savePrefs(p) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(p)); } catch {}
  }

  // --- Data reading (matches store.js schema) ------------------------------

  function readStore() {
    const safe = (k) => {
      try { return JSON.parse(localStorage.getItem(k) || 'null'); }
      catch { return null; }
    };

    const habits = safe('pd_habits') || [];
    const tasks  = safe('pd_tasks')  || [];
    const logs   = safe('pd_habit_logs') || {};

    const today = isoDate(new Date());
    const todayJ = jalaliISO(today);

    // Habits due today
    const todaysHabits = habits.filter(h => isHabitDueToday(h, new Date()));

    let doneHabits = 0;
    todaysHabits.forEach(h => {
      const entry = logs[h.id];
      if (entry && entry[todayJ] && isCompleted(entry[todayJ], h)) doneHabits++;
    });

    // Tasks due today
    const todaysTasks = tasks.filter(t => {
      if (t.done) return false;
      if (!t.date) return false;
      return normalizeDate(t.date) === todayJ;
    });

    const doneTasks = tasks.filter(t =>
      t.done && normalizeDate(t.date) === todayJ
    ).length;

    // Best streak across all habits
    const bestStreak = habits.reduce((max, h) =>
      Math.max(max, Number(h.bestStreak || 0)), 0);

    // Current best active streak
    const currentStreak = habits.reduce((max, h) =>
      Math.max(max, Number(h.streak || 0)), 0);

    const total = todaysHabits.length + todaysTasks.length;
    const done  = doneHabits + doneTasks;

    return {
      total,
      done,
      remaining: total - done,
      allDone: total > 0 && done === total,
      bestStreak,
      currentStreak,
      hasAnyHabits: habits.length > 0,
      hour: new Date().getHours(),
    };
  }

  // --- Helpers (lightweight, no store.js dependency) ----------------------

  function isoDate(d) {
    return d.toISOString().slice(0, 10);
  }

  function jalaliISO(iso) {
    // Use app's calendar helper if available; else fallback to raw ISO
    if (window.TikoCalendar && window.TikoCalendar.toJalaliISO) {
      return window.TikoCalendar.toJalaliISO(iso);
    }
    return iso;
  }

  function normalizeDate(v) {
    if (!v) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return jalaliISO(v);
    return v; // assume already Jalali ISO
  }

  function isHabitDueToday(h, date) {
    const dow = date.getDay(); // 0=Sun
    if (!h.weekdays || !Array.isArray(h.weekdays) || h.weekdays.length === 7) return true;
    return h.weekdays.includes(dow);
  }

  function isCompleted(entry, habit) {
    if (!entry) return false;
    const goal = Number(habit.goal || 1);
    if (habit.type === 'checkbox') return !!entry.done;
    if (habit.type === 'number')   return Number(entry.value || 0) >= goal;
    if (habit.type === 'timer')    return Number(entry.seconds || 0) >= goal;
    return !!entry.done;
  }

  // --- Messages ------------------------------------------------------------

  const MESSAGES = {
    allDone: [
      'آفرین! امروز رو ترکوندی 🎉',
      'همه چی انجام شد. استراحت کن.',
      'امروز رو کامل بستی. دمت گرم.',
    ],
    lateNight: [
      'شب شده، فقط %n تا مونده.',
      'خسته‌ای؟ فردا هم فرصت هست.',
    ],
    urgent: [
      'استریکت در خطره! %n تا مونده.',
      'فقط %n قدم تا نسوختن استریک.',
    ],
    normal: [
      '%n کار مونده تا امروز کامل بشه.',
      'بریم %n تای دیگه رو ببندیم؟',
      'هنوز %n تا مانده، آروم پیش برو.',
    ],
    empty: [
      'سلام! هنوز عادتی نساختی.',
      'بریم اولین عادتت رو بسازیم؟',
    ],
  };

  function pickMessage(data) {
    let pool;
    if (!data.hasAnyHabits)           pool = MESSAGES.empty;
    else if (data.allDone)            pool = MESSAGES.allDone;
    else if (data.hour >= 22)         pool = MESSAGES.lateNight;
    else if (data.currentStreak > 0 && data.remaining <= 2) pool = MESSAGES.urgent;
    else                              pool = MESSAGES.normal;

    const text = pool[Math.floor(Math.random() * pool.length)];
    return text.replace('%n', toFaDigits(data.remaining));
  }

  function greeting() {
    const h = new Date().getHours();
    if (h < 12) return 'صبح بخیر ☀️';
    if (h < 18) return 'ظهر بخیر 🌤';
    if (h < 22) return 'عصر بخیر 🌆';
    return 'شب بخیر 🌙';
  }

  function toFaDigits(n) {
    return String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
  }

  // --- DOM -----------------------------------------------------------------

  let root = null;
  let bubble = null;
  let panel = null;
  let isOpen = false;

  function ensureRoot() {
    if (root) return root;
    root = document.createElement('div');
    root.id = BUBBLE_ID;
    root.className = 'tiko-widget is-collapsed';
    root.setAttribute('aria-label', 'ویجت تیکو');
    document.body.appendChild(root);
    return root;
  }

  function render() {
    if (!loadPrefs().enabled) { hide(); return; }

    const data = readStore();
    const mood = window.TikoFlame
      ? window.TikoFlame.pickMood(data)
      : 'calm';

    const isUrgent = !data.allDone &&
                     data.currentStreak > 0 &&
                     data.remaining <= 2 &&
                     data.hour >= 18;

    root = ensureRoot();
    root.classList.toggle('is-urgent', isUrgent);
    root.classList.remove('is-hidden');

    const svg = window.TikoFlame
      ? window.TikoFlame.render(data)
      : '<span style="font-size:32px">🔥</span>';

    const installRow = shouldOfferInstall() ? `
      <div class="tiko-widget__install">
        <div style="margin-bottom:6px">بیام روی گوشیت؟ همیشه جلو چشمت باشم.</div>
        <button class="tiko-widget__install-btn" data-widget-action="install">نصب کن</button>
        <button class="tiko-widget__dismiss" data-widget-action="dismiss-install">بعداً</button>
      </div>` : '';

    root.innerHTML = `
      <div class="tiko-widget__panel" role="region" aria-label="وضعیت امروز">
        <div class="tiko-widget__greeting">${greeting()}</div>
        <div class="tiko-widget__message">${pickMessage(data)}</div>
        <div class="tiko-widget__stats">
          <div class="tiko-widget__stat">
            <span class="tiko-widget__stat-label">استریک</span>
            <span class="tiko-widget__stat-value">${toFaDigits(data.currentStreak)}🔥</span>
          </div>
          <div class="tiko-widget__stat">
            <span class="tiko-widget__stat-label">بهترین</span>
            <span class="tiko-widget__stat-value">${toFaDigits(data.bestStreak)}</span>
          </div>
          <div class="tiko-widget__stat">
            <span class="tiko-widget__stat-label">مانده</span>
            <span class="tiko-widget__stat-value">${toFaDigits(data.remaining)}/${toFaDigits(data.total)}</span>
          </div>
        </div>
        ${installRow}
      </div>
      <button class="tiko-widget__bubble" aria-expanded="false"
              aria-controls="${BUBBLE_ID}-panel">
        ${svg}
      </button>
    `;

    bubble = root.querySelector('.tiko-widget__bubble');
    panel  = root.querySelector('.tiko-widget__panel');
    panel.id = `${BUBBLE_ID}-panel`;

    bubble.addEventListener('click', toggle);
    root.addEventListener('click', onRootClick);
  }

  function toggle() {
    isOpen = !isOpen;
    root.classList.toggle('is-open', isOpen);
    root.classList.toggle('is-collapsed', !isOpen);
    bubble.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  }

  function onRootClick(e) {
    const action = e.target.dataset.widgetAction;
    if (action === 'install') {
      window.dispatchEvent(new CustomEvent('tiko:widget-install-request'));
      e.target.closest('.tiko-widget__install').remove();
    } else if (action === 'dismiss-install') {
      const p = loadPrefs();
      p.installDismissedAt = Date.now();
      savePrefs(p);
      e.target.closest('.tiko-widget__install').remove();
    }
  }

  function hide() {
    if (root) root.classList.add('is-hidden');
  }

  function enable()  { const p = loadPrefs(); p.enabled = true;  savePrefs(p); render(); }
  function disable() { const p = loadPrefs(); p.enabled = false; savePrefs(p); hide(); }

  // --- Install prompt logic (detailed implementation in part 3) ------------

  function shouldOfferInstall() {
    const p = loadPrefs();
    if (p.installDismissedAt && Date.now() - p.installDismissedAt < 14 * 86400000) return false;
    // Standalone PWA already installed -> no offer
    if (window.matchMedia('(display-mode: standalone)').matches) return false;
    return 'serviceWorker' in navigator;
  }

  // --- Public API ----------------------------------------------------------

  function init() {
    // Wait for store to be ready
    const start = () => {
      render();
      // Re-render on tab visibility change so mood stays fresh
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) render();
      });
      // Re-render when storage changes in another tab
      window.addEventListener('storage', (e) => {
        if (e.key && e.key.startsWith('pd_')) render();
      });
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start);
    } else {
      start();
    }
  }

  return { init, enable, disable, render, hide };
})();

window.TikoWidget = TikoWidget;
