/**
 * TikoChi Widget Notifications
 *
 * Local reminder system for the flame widget.
 * Sends at most one local notification per day at the chosen time.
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

  function diagnose() {
    if (typeof window === 'undefined') return { ok: false, reason: 'no-window' };
    if (!('Notification' in window)) return { ok: false, reason: 'no-api' };
    if (!window.isSecureContext) return { ok: false, reason: 'not-secure' };
    return { ok: true, reason: 'ready', permission: Notification.permission };
  }

  function isSupported() {
    return diagnose().ok;
  }

  async function requestPermission() {
    const d = diagnose();
    if (!d.ok) return d.reason;
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    return await Notification.requestPermission();
  }

  function todayKey() {
    const d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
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
    const d = diagnose();
    if (!d.ok || Notification.permission !== 'granted') return;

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

    try {
      new Notification(title, { body, icon: '/assets/icons/icon-192.png' });
    } catch {}
  }

  function compose(data) {
    if (!data) return null;
    if (data.remaining === 0) {
      return { title: 'تیکوچی', body: 'همه کارهای امروز انجام شد. آفرین!' };
    }
    const streakText = data.currentStreak > 0
      ? ' استریکت ' + data.currentStreak + ' روزه است.'
      : '';
    return {
      title: 'یادآوری تیکوچی',
      body: 'هنوز ' + data.remaining + ' کار تا پایان امروز باقی است.' + streakText + ' همین حالا یک قدم کوچک بردار.',
    };
  }

  async function checkAndNotify(force) {
    const prefs = loadPrefs();
    if (!prefs.enabled) return;
    if (!force && alreadySentToday()) return;

    const now = new Date();
    const parts = String(prefs.time || '20:00').split(':');
    const target = new Date(now);
    target.setHours(Number(parts[0]) || 0, Number(parts[1]) || 0, 0, 0);

    const diff = now - target;
    if (!force && (diff < 0 || diff > 5 * 60000)) return;

    const data = getData();
    if (!data || !data.hasAnyHabits) return;
    if (prefs.onlyIfIncomplete && data.allDone) return;

    const msg = compose(data);
    if (!msg) return;

    await show(msg.title, msg.body);
    markSentToday();
  }

  let timerId = null;

  function startScheduler() {
    stopScheduler();
    timerId = setInterval(function () { checkAndNotify(false); }, 60000);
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

  if (loadPrefs().enabled) startScheduler();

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
