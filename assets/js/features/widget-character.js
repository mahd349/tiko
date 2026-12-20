/**
 * TikoChi Flame Character (v2)
 *
 * Layered, flickering flame. No gray state — even a zero streak
 * renders as a blue flame so it always looks like real fire.
 */

const TikoFlame = (() => {
  'use strict';

  const PALETTES = {
    hot:  { base: '#ef4444', mid: '#f97316', light: '#fbbf24', core: '#fde68a' },
    warm: { base: '#f97316', mid: '#fb923c', light: '#fbbf24', core: '#fde68a' },
    low:  { base: '#f59e0b', mid: '#fbbf24', light: '#fde68a', core: '#fff7ed' },
    cold: { base: '#2563eb', mid: '#3b82f6', light: '#60a5fa', core: '#bfdbfe' },
  };

  function pickPalette(currentStreak) {
    if (currentStreak >= 7) return PALETTES.hot;
    if (currentStreak >= 3) return PALETTES.warm;
    if (currentStreak >= 1) return PALETTES.low;
    return PALETTES.cold;
  }

  function pickMood({ remainingToday, currentStreak, hour, allDone }) {
    const lateNight = hour >= 22 || hour < 5;
    if (allDone && !lateNight) return 'proud';
    if (lateNight && remainingToday > 0) return 'sleepy';
    if (currentStreak === 0 && remainingToday > 0 && hour >= 18) return 'worried';
    if (remainingToday === 1 && currentStreak >= 3) return 'excited';
    return 'calm';
  }

  function moodLabel(m) {
    return {
      calm: 'آرام', excited: 'هیجان‌زده',
      worried: 'نگران', sleepy: 'خواب‌آلود', proud: 'مفتخر',
    }[m] || m;
  }

  function render({ bestStreak = 0, currentStreak = 0, remainingToday = 0,
                    allDone = false, hour = new Date().getHours() }) {
    const p = pickPalette(currentStreak);
    const mood = pickMood({ remainingToday, currentStreak, hour, allDone });

    const eyeY = mood === 'worried' ? 40 : 41;
    const mouthPath = {
      calm:    'M 28 46 Q 32 48 36 46',
      excited: 'M 28 45 Q 32 49 36 45',
      worried: 'M 28 47 Q 32 44 36 47',
      sleepy:  'M 29 46 L 35 46',
      proud:   'M 27 46 Q 32 50 37 46',
    }[mood];

    const eyeAttrs = mood === 'sleepy'
      ? 'stroke-width="2" stroke-linecap="round"'
      : '';

    return `
      <svg viewBox="0 0 64 64" class="tiko-flame" data-mood="${mood}"
           role="img" aria-label="شعله تیکو با حال ${moodLabel(mood)}">
        <defs>
          <linearGradient id="fg-outer" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stop-color="${p.mid}"/>
            <stop offset="100%" stop-color="${p.base}"/>
          </linearGradient>
          <linearGradient id="fg-inner" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stop-color="${p.light}"/>
            <stop offset="100%" stop-color="${p.mid}"/>
          </linearGradient>
          <linearGradient id="fg-core" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stop-color="${p.core}"/>
            <stop offset="100%" stop-color="${p.light}"/>
          </linearGradient>
          <filter id="flame-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2.5" result="blur"/>
            <feMerge>
              <feMergeNode in="blur"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
        </defs>

        <g filter="url(#flame-glow)" style="color:${p.base}">
          <!-- side tongues -->
          <path class="flame-layer flame-spark spark-left"
                d="M20 46 C 17 40 18 33 23 28 C 21 35 23 40 25 45 C 24 49 21 50 20 46 Z"
                fill="url(#fg-inner)"/>
          <path class="flame-layer flame-spark spark-right"
                d="M44 46 C 47 40 46 33 41 28 C 43 35 41 40 39 45 C 40 49 43 50 44 46 Z"
                fill="url(#fg-inner)"/>

          <!-- outer flame -->
          <path class="flame-layer flame-outer"
                d="M32 6 C42 17 50 26 50 38 C50 50 42 58 32 60 C22 58 14 50 14 38 C14 26 22 17 32 6 Z"
                fill="url(#fg-outer)"/>

          <!-- inner flame -->
          <path class="flame-layer flame-inner"
                d="M32 16 C39 24 45 30 45 39 C45 48 39 54 32 55 C25 54 19 48 19 39 C19 30 25 24 32 16 Z"
                fill="url(#fg-inner)"/>

          <!-- core -->
          <path class="flame-layer flame-core"
                d="M32 26 C36 31 39 35 39 41 C39 47 36 51 32 52 C28 51 25 47 25 41 C25 35 28 31 32 26 Z"
                fill="url(#fg-core)"/>
        </g>

        <!-- face -->
        <g class="tiko-flame__eyes" ${eyeAttrs}>
          <circle cx="28" cy="${eyeY}" r="2" fill="#1e1b2e"/>
          <circle cx="36" cy="${eyeY}" r="2" fill="#1e1b2e"/>
          ${mood === 'proud' ? `
            <circle cx="28.7" cy="${eyeY - 0.7}" r="0.7" fill="#fff"/>
            <circle cx="36.7" cy="${eyeY - 0.7}" r="0.7" fill="#fff"/>
          ` : ''}
        </g>
        <path d="${mouthPath}" stroke="#1e1b2e" stroke-width="1.6"
              fill="none" stroke-linecap="round"/>
      </svg>
    `;
  }

  return { render, pickPalette, pickMood };
})();

window.TikoFlame = TikoFlame;
