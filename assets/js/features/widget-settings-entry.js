/**
 * Adds a "flame widget" on/off row into the tools modal,
 * so the widget can be re-enabled even while it is hidden.
 */
(function () {
  'use strict';

  function widgetEnabled() {
    try {
      const p = JSON.parse(localStorage.getItem('pd_widget_prefs') || '{}');
      return p.enabled !== false;
    } catch {
      return true;
    }
  }

  function inject() {
    const content = document.getElementById('modalContent');
    if (!content || !window.TikoWidget) return;
    if (content.querySelector('#widgetGlobalRow')) return;

    const row = document.createElement('div');
    row.id = 'widgetGlobalRow';
    row.className = 'tiko-widget__settings-row';
    row.style.padding = '10px 0';
    row.style.marginTop = '8px';
    row.style.borderTop = '1px solid rgba(255,255,255,0.08)';

    const label = document.createElement('label');
    label.className = 'widget-label';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.id = 'widgetGlobalToggle';
    cb.checked = widgetEnabled();
    cb.addEventListener('change', function () {
      if (cb.checked) window.TikoWidget.enable();
      else window.TikoWidget.disable();
    });

    label.appendChild(cb);
    label.appendChild(document.createTextNode(' نمایش ویجت شعله'));
    row.appendChild(label);
    content.appendChild(row);
  }

  document.addEventListener('click', function (e) {
    const btn = e.target.closest ? e.target.closest('[data-action="menu"]') : null;
    if (!btn) return;
    setTimeout(inject, 120);
  });
})();
