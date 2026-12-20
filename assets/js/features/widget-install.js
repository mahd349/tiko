/**
 * TikoChi Widget Install
 *
 * Handles the "install on phone" offer from the flame widget.
 * Uses the browser install prompt when available, and falls back
 * to a guidance dialog for browsers that only support add-to-home.
 */

const TikoWidgetInstall = (() => {
  'use strict';

  let deferredPrompt = null;

  function init() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
    });

    window.addEventListener('tiko:widget-install-request', () => {
      requestInstall();
    });

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      if (window.TikoToast && window.TikoToast.show) {
        window.TikoToast.show('تیکوچی روی دستگاه نصب شد 🎉');
      }
    });
  }

  async function requestInstall() {
    // Standalone already — nothing to do
    if (window.matchMedia('(display-mode: standalone)').matches) {
      if (window.TikoToast && window.TikoToast.show) {
        window.TikoToast.show('قبلاً نصب شده است.');
      }
      return;
    }

    // Native install prompt available
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      return;
    }

    // Fallback: guidance for iOS / browsers without prompt
    showGuidance();
  }

  function showGuidance() {
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);

    const title = 'نصب تیکوچی روی گوشی';
    const body = isIOS
      ? 'در مرورگر، دکمه اشتراک‌گذاری را بزن و گزینه افزودن به صفحه اصلی را انتخاب کن.'
      : 'منوی مرورگر را باز کن و گزینه نصب برنامه یا افزودن به صفحه اصلی را بزن.';

    if (window.TikoModal && window.TikoModal.open) {
      window.TikoModal.open(title, `<p style="line-height:1.8">${body}</p>`);
      return;
    }

    // Simple fallback if modal helper is not present
    alert(`${title}\n${body}`);
  }

  return { init, requestInstall };
})();

window.TikoWidgetInstall = TikoWidgetInstall;
