/**
 * TikoChi Floating Widget (v2)
 *
 * Adds settings UI and notification integration on top of the
 * original flame widget from part 1.
 */

const TikoWidget = (() => {
  'use strict';

  const STORAGE_KEY = 'pd_widget_prefs';
  const BUBBLE_ID   = 'tikoWidget';

  const defaultPrefs = { enabled: true, installDismissedAt: 0 };

  function loadPrefs() {
    try {
      return { ...defaultPrefs, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') };
    } catch { return { ...defaultPrefs }; }
  }

  function savePrefs(p) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(p)); } catch {}
  }

  // --- Data reading (matches store.js schema) ------------------------------

  function isoDate(d) { return d.toISOString().slice(0, 10); }

  function jalaliISO(iso) {
    if (window.TikoCalendar && window.TikoCalendar.toJalaliISO) {
      return window.TikoCalendar.toJalaliISO(iso);
    }
    return iso;
  }

  function normalizeDate(v) {
    if (!v) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return jalaliISO(v);
    return v;
  }

  function isHabitDueToday(h, date) {
    const dow = date.getDay();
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

  function getData() {
    const safe = (k) => {
      try { return JSON.parse(localStorage.getItem(k) || 'null'); }
      catch { return null; }
    };

    const habits = safe('pd_habits') || [];
    const tasks  = safe('pd_tasks')  || [];
    const logs   = safe('pd_habit_logs') || {};

    const today = isoDate(new Date());
    const todayJ = jalaliISO(today);

    const todaysHabits = habits.filter(h => isHabitDueToday(h, new Date()));

    let doneHabits = 0;
    todaysHabits.forEach(h => {
      const entry = logs[h.id];
      if (entry && entry[todayJ] && isCompleted(entry[todayJ], h)) doneHabits++;
    });

    const todaysTasks = tasks.filter(t => {
      if (t.done) return false;
      if (!t.date) return false;
      return normalizeDate(t.date) === todayJ;
    });

    const doneTasks = tasks.filter(t =>
      t.done && normalizeDate(t.date) === todayJ
    ).length;

    const bestStreak = habits.reduce((max, h) =>
      Math.max(max, Number(h.bestStreak || 0)), 0);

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
  let settingsMode = false;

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
  const notif = window.TikoWidgetNotifications;
  if (!notif) {
    return '<div class="widget-note">اسکریپت اعلان بارگذاری نشده. کنسول مرورگر را چک کن.</div>';
  }

  const prefs = notif.loadPrefs();
  const diag = notif.diagnose();

  let permNote = '';
  let canToggle = diag.ok && diag.permission !== 'denied';

  if (diag.reason === 'no-api') {
    permNote = '<div class="widget-note">این مرورگر اعلان را پشتیبانی نمی‌کند.</div>';
  } else if (diag.reason === 'not-secure') {
    permNote = '<div class="widget-note">اعلان فقط روی آدرس اینترنتی امن کار می‌کند، نه فایل محلی.</div>';
  } else if (diag.permission === 'denied') {
    permNote = '<div class="widget-note">دسترسی اعلان بسته شده. از تنظیمات مرورگر بازش کن.</div>';
  }

  return `
    <div class="tiko-widget__settings">
      <div class="tiko-widget__settings-row">
        <label class="widget-label">
          <input type="checkbox" id="widgetNotifToggle" ${prefs.enabled ? 'checked' : ''} ${canToggle ? '' : 'disabled'}>
          یادآوری روزانه
        </label>
      </div>
      <div class="tiko-widget__settings-row">
        <label class="widget-label">ساعت یادآوری</label>
        <input type="time" id="widgetNotifTime" class="widget-input" value="${prefs.time || '20:00'}" dir="ltr">
      </div>
      <div class="tiko-widget__settings-row">
        <label class="widget-label">
          <input type="checkbox" id="widgetNotifOnly" ${prefs.onlyIfIncomplete ? 'checked' : ''}>
          فقط اگر کارها تمام نشده بود
        </label>
      </div>
      ${permNote}
      <div class="tiko-widget__settings-actions">
        <button class="tiko-widget__install-btn" id="widgetSaveSettings">ذخیره</button>
        <button class="tiko-widget__dismiss" id="widgetBackToMain">بازگشت</button>
      </div>
    </div>
  `;
}

  function render() {
    const widgetPrefs = loadPrefs();
    if (!widgetPrefs.enabled) { hide(); return; }

    const data = getData();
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

    const panelContent = settingsMode
      ? settingsFormHtml()
      : `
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
        <div class="tiko-widget__footer">
          <button class="tiko-widget__dismiss" data-widget-action="open-settings">تنظیمات</button>
        </div>
      `;

    root.innerHTML = `
      <div class="tiko-widget__panel" role="region" aria-label="وضعیت امروز">
        ${panelContent}
      </div>
      <button class="tiko-widget__bubble" aria-expanded="false" aria-controls="${BUBBLE_ID}-panel">
        ${svg}
      </button>
    `;

    bubble = root.querySelector('.tiko-widget__bubble');
    panel  = root.querySelector('.tiko-widget__panel');
    panel.id = `${BUBBLE_ID}-panel`;

    bubble.addEventListener('click', toggle);
    root.addEventListener('click', onRootClick);

    if (settingsMode) bindSettingsEvents();
  }

  function bindSettingsEvents() {
    const saveBtn = root.querySelector('#widgetSaveSettings');
    const backBtn = root.querySelector('#widgetBackToMain');
    const toggle  = root.querySelector('#widgetNotifToggle');
    const timeEl  = root.querySelector('#widgetNotifTime');
    const onlyEl  = root.querySelector('#widgetNotifOnly');

    if (backBtn) backBtn.addEventListener('click', () => {
      settingsMode = false;
      render();
    });

    if (saveBtn) saveBtn.addEventListener('click', async () => {
      const notif = window.TikoWidgetNotifications;
      if (!notif) return;

      const wantsEnabled = toggle ? toggle.checked : false;
      const time = timeEl ? timeEl.value : '20:00';
      const onlyIfIncomplete = onlyEl ? onlyEl.checked : true;

      if (wantsEnabled) {
        const perm = await notif.requestPermission();
        if (perm === 'granted') {
          notif.enable(time);
          notif.savePrefs({ enabled: true, time, onlyIfIncomplete });
        } else {
          notif.savePrefs({ enabled: false, time, onlyIfIncomplete });
        }
      } else {
        notif.disable();
        notif.savePrefs({ enabled: false, time, onlyIfIncomplete });
      }

      settingsMode = false;
      render();
    });
  }

  function toggle() {
    isOpen = !isOpen;
    if (!isOpen) settingsMode = false;
    root.classList.toggle('is-open', isOpen);
    root.classList.toggle('is-collapsed', !isOpen);
    bubble.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    if (isOpen) render();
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
    } else if (action === 'open-settings') {
      settingsMode = true;
      render();
    }
  }

  function hide() {
    if (root) root.classList.add('is-hidden');
  }

  function enable()  { const p = loadPrefs(); p.enabled = true;  savePrefs(p); render(); }
  function disable() { const p = loadPrefs(); p.enabled = false; savePrefs(p); hide(); }

  function shouldOfferInstall() {
    const p = loadPrefs();
    if (p.installDismissedAt && Date.now() - p.installDismissedAt < 14 * 86400000) return false;
    if (window.matchMedia('(display-mode: standalone)').matches) return false;
    return 'serviceWorker' in navigator;
  }

  function init() {
    const start = () => {
      render();
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) render();
      });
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

  return { init, enable, disable, render, hide, getData };
})();

window.TikoWidget = TikoWidget;
