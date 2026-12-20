/**
 * TikoChi Flame Character
 *
 * Builds the SVG flame with mood + streak color.
 * Mood is derived from state, not set arbitrarily.
 */

const TikoFlame = (() => {
  'use strict';

  const COLORS = {
    hot:  '#ef4444',  // strong streak (7+ days)
    warm: '#f59e0b',  // growing streak (3-6 days)
    cold: '#3b82f6',  // streak at risk (1-2 days)
    dead: '#64748b',  // no streak / just started
  };

  function pickColor(bestStreak, currentStreak) {
    if (currentStreak >= 7) return COLORS.hot;
    if (currentStreak >= 3) return COLORS.warm;
    if (currentStreak >= 1) return COLORS.cold;
    return COLORS.dead;
  }

  function pickMood({ remainingToday, currentStreak, hour, allDone }) {
    const lateNight = hour >= 22 || hour < 5;
    if (allDone && !lateNight) return 'proud';
    if (lateNight && remainingToday > 0) return 'sleepy';
    if (currentStreak === 0 && remainingToday > 0 && hour >= 18) return 'worried';
    if (remainingToday === 1 && currentStreak >= 3) return 'excited';
    return 'calm';
  }

  function render({ bestStreak = 0, currentStreak = 0, remainingToday = 0,
                    allDone = false, hour = new Date().getHours() }) {
    const color = pickColor(bestStreak, currentStreak);
    const mood  = pickMood({ remainingToday, currentStreak, hour, allDone });

    // Two eyes + mouth positions that subtly shift per mood
    const eyeY = mood === 'worried' ? 30 : 32;
    const mouthPath = {
      calm:    'M 26 42 Q 32 44 38 42',
      excited: 'M 26 41 Q 32 46 38 41',
      worried: 'M 26 43 Q 32 40 38 43',
      sleepy:  'M 28 42 L 36 42',
      proud:   'M 24 42 Q 32 48 40 42',
    }[mood];

    const eyeStyle = mood === 'sleepy'
      ? 'stroke-width="2" stroke-linecap="round"'
      : '';

    return `
      <svg viewBox="0 0 64 64" class="tiko-flame" data-mood="${mood}"
           role="img" aria-label="شعله تیکو با حال ${moodLabel(mood)}">
        <defs>
          <radialGradient id="flameGrad" cx="50%" cy="70%" r="60%">
            <stop offset="0%"  stop-color="${color}" stop-opacity="1"/>
            <stop offset="100%" stop-color="${color}" stop-opacity="0.6"/>
          </radialGradient>
        </defs>

        <!-- body -->
        <path class="tiko-flame__body"
              d="M 32 6 C 44 22, 50 32, 48 44 C 46 54, 18 54, 16 44 C 14 32, 20 22, 32 6 Z"
              fill="url(#flameGrad)"
              style="color: ${color}"/>

        <!-- inner glow -->
        <path d="M 32 18 C 40 28, 42 34, 40 42 C 38 48, 26 48, 24 42 C 22 34, 24 28, 32 18 Z"
              fill="#fff" opacity="0.25"/>

        <!-- eyes -->
        <g class="tiko-flame__eyes" ${eyeStyle}>
          <circle cx="26" cy="${eyeY}" r="2.2" fill="#1e1b2e"/>
          <circle cx="38" cy="${eyeY}" r="2.2" fill="#1e1b2e"/>
          ${mood === 'proud' ? `
            <circle cx="26.8" cy="${eyeY - 0.8}" r="0.8" fill="#fff"/>
            <circle cx="38.8" cy="${eyeY - 0.8}" r="0.8" fill="#fff"/>
          ` : ''}
        </g>

        <!-- mouth -->
        <path d="${mouthPath}" stroke="#1e1b2e" stroke-width="1.6"
              fill="none" stroke-linecap="round"/>
      </svg>
    `;
  }

  function moodLabel(m) {
    return {
      calm: 'آرام', excited: 'هیجان‌زده',
      worried: 'نگران', sleepy: 'خواب‌آلود', proud: 'مفتخر',
    }[m] || m;
  }

  return { render, pickColor, pickMood };
})();

window.TikoFlame = TikoFlame;
