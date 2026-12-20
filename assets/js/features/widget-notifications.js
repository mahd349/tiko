/**
 * TikoChi Widget Notifications
 *
 * Local notification system for the flame widget.
 * Reads app data via TikoWidget.getData() and sends a local
 * notification once per day at the user's chosen time.
 */

const TikoWidgetNotifications = (() => {
  'use strict';

  const PREF_KEY = 'pd_widget_notifications';
  const LAST_SENT_KEY = 'pd_widget_notif_last';

  const defaultPrefs = {
    enabled: false,
    time: '20:00',
    onlyIfIncomplete: true,
  };

  function loadPrefs() {
    try {
      return { ...defaultPrefs, ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') };
    } catch {
      return { ...defaultPrefs };
    }
  }

  function savePrefs(p) {
    try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch {}
  }

function isSupported() {
  const hasApi = typeof window !== 'undefined' && 'Notification' in window;
  const secure = window.isSecureContext === true;
  return hasApi && secure;
}

function diagnose() {
  if (typeof window === 'undefined') return { ok: false, reason: 'no-window' };
  if (!('Notification' in window)) return { ok: false, reason: 'no-api' };
  if (!window.isSecureContext) return { ok: false, reason: 'not-secure' };
  return { ok: true, reason: 'ready', permission: Notification.permission };
}
  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  }

  function alreadySentToday() {
    try { return localStorage.getItem(LAST_SENT_KEY) === todayKey(); }
    catch { return false; }
  }

  function markSentToday() {
    try { localStorage.setItem(LAST_SENT_KEY, todayKey()); } catch {}
  }

  function getData() {
    if (window.TikoWidget && typeof window.TikoWidget.getData === 'function') {
      return window.TikoWidget.getData();
    }
    return null;
  }

  async function show(title, body) {
    if (!isSupported() || Notification.permission !== 'granted') return;

    // Try service worker first (works better on mobile)
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg && reg.showNotification) {
          await reg.showNotification(title, {
            body,
            icon: '/assets/icons/icon-192.png',
            badge: '/assets/icons/icon-192.png',
            tag: 'tiko-widget-reminder',
          });
          return;
        }
      }
    } catch {}

    // Fallback to direct Notification constructor
    try {
      new Notification(title, { body, icon: '/assets/icons/icon-192.png' });
    } catch {}
  }

  function compose(data) {
    if (!data) return null;
    if (data.remaining === 0) {
      return {
        title: 'تیکوچی',
        body: 'همه کارهای امروز انجام شد. آفرین!',
      };
    }
    const streakText = data.currentStreak > 0
      ? ` استریکت ${data.currentStreak} روزه است.`
      : '';
    return {
      title: 'یادآوری تیکوچی',
      body: `هنوز ${data.remaining} کار تا پایان امروز باقی است.${streakText} همین حالا یک قدم کوچک بردار.`,
    };
  }

  async function checkAndNotify(force = false) {
    const prefs = loadPrefs();
    if (!prefs.enabled) return;
    if (!force && alreadySentToday()) return;

    const now = new Date();
    const parts = prefs.time.split(':');
    const h = Number(parts[0]) || 0;
    const m = Number(parts[1]) || 0;

    const target = new Date(now);
    target.setHours(h, m, 0, 0);

    // Send only if current time is within 5 minutes after target
    const diff = now - target;
    if (!force && (diff < 0 || diff > 5 * 60000)) return;

    const data = getData();
    if (!data) return;
    if (!data.hasAnyHabits) return;
    if (prefs.onlyIfIncomplete && data.allDone) return;

    const msg = compose(data);
    if (!msg) return;

    await show(msg.title, msg.body);
    markSentToday();
  }

  let timerId = null;

  function startScheduler() {
    stopScheduler();
    // Check every minute while page is open
    timerId = setInterval(() => checkAndNotify(false), 60000);
    // Immediate check in case target time already passed
    checkAndNotify(false);
  }

  function stopScheduler() {
    if (timerId) clearInterval(timerId);
    timerId = null;
  }

  function enable(time) {
    const p = loadPrefs();
    p.enabled = true;
    if (time) p.time = time;
    savePrefs(p);
    startScheduler();
  }

  function disable() {
    const p = loadPrefs();
    p.enabled = false;
    savePrefs(p);
    stopScheduler();
  }

  // Auto-start scheduler if already enabled
  const initialPrefs = loadPrefs();
  if (initialPrefs.enabled) startScheduler();

return {
  isSupported,
  diagnose,
  requestPermission,
  loadPrefs,
  savePrefs,
  checkAndNotify,
  startScheduler,
  stopScheduler,
  enable,
  disable,
};
})();

window.TikoWidgetNotifications = TikoWidgetNotifications;
