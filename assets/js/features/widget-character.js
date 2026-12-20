/**
 * TikoChi Flame Character (v4)
 *
 * Rounded dark core (no carrot silhouette), flames wrapping the
 * bottom of the core, inner bright tongues for depth.
 */

const TikoFlame = (() => {
  'use strict';

  function streakClass(currentStreak) {
    if (currentStreak >= 7) return 'is-strong';
    if (currentStreak >= 1) return 'is-balanced';
    return 'is-weak';
  }

  function pickMood(s) {
    const lateNight = s.hour >= 22 || s.hour < 5;
    if (s.allDone && !lateNight) return 'proud';
    if (lateNight && s.remainingToday > 0) return 'sleepy';
    if (s.currentStreak === 0 && s.remainingToday > 0 && s.hour >= 18) return 'worried';
    if (s.remainingToday === 1 && s.currentStreak >= 3) return 'excited';
    return 'calm';
  }

  function moodLabel(m) {
    return {
      calm: 'آرام', excited: 'هیجان‌زده',
      worried: 'نگران', sleepy: 'خواب‌آلود', proud: 'مفتخر',
    }[m] || m;
  }

  function eyesGroup(mood) {
    const white = 'fill="#ffffff"';
    const stroke = 'stroke="#ffffff" stroke-width="2.4" fill="none" stroke-linecap="round"';

    if (mood === 'excited') {
      return '<path d="M38 51 Q42 46 46 51" ' + stroke + '/>' +
             '<path d="M50 51 Q54 46 58 51" ' + stroke + '/>';
    }
    if (mood === 'sleepy') {
      return '<path d="M38 50 Q42 54 46 50" ' + stroke + '/>' +
             '<path d="M50 50 Q54 54 58 50" ' + stroke + '/>' +
             '<path d="M66 32 h5 l-5 5 h5" stroke="#34D5FF" stroke-width="1.6" fill="none" stroke-linecap="round"/>';
    }
    if (mood === 'worried') {
      return '<use href="#tk-eye" transform="translate(42 51) rotate(-10) scale(0.8)" ' + white + '/>' +
             '<use href="#tk-eye" transform="translate(54 51) rotate(10) scale(0.8)" ' + white + '/>' +
             '<path d="M38 44 L45 46" ' + stroke + '/>' +
             '<path d="M58 44 L51 46" ' + stroke + '/>';
    }
    return '<use href="#tk-eye" transform="translate(42 50) rotate(-12)" ' + white + '/>' +
           '<use href="#tk-eye" transform="translate(54 50) rotate(12)" ' + white + '/>';
  }

  function render(s) {
    const data = s || {};
    const streak = data.currentStreak || 0;
    const mood = pickMood({
      remainingToday: data.remaining || 0,
      currentStreak: streak,
      hour: data.hour != null ? data.hour : new Date().getHours(),
      allDone: !!data.allDone,
    });

    return '' +
    '<svg viewBox="0 0 96 96" class="tiko-flame ' + streakClass(streak) + '" data-mood="' + mood + '"' +
    ' role="img" aria-label="شعله تیکو با حال ' + moodLabel(mood) + '">' +
      '<defs>' +
        '<path id="tk-drop" d="M0 -22 C9 -9 13 -1 13 7 C13 16 7 21 0 21 C-7 21 -13 16 -13 7 C-13 -1 -9 -9 0 -22 Z"/>' +
        '<path id="tk-eye" d="M-4.5 0 Q0 -4 4.5 0 Q0 4 -4.5 0 Z"/>' +
        '<path id="tk-sparkp" d="M0 -4 L2.5 0 L0 4 L-2.5 0 Z"/>' +
        '<linearGradient id="tk-red" x1="0" y1="1" x2="0" y2="0">' +
          '<stop offset="0%" stop-color="#FF6038"/><stop offset="100%" stop-color="#FF304D"/>' +
        '</linearGradient>' +
        '<linearGradient id="tk-red2" x1="0" y1="1" x2="0" y2="0">' +
          '<stop offset="0%" stop-color="#FF6038"/><stop offset="100%" stop-color="#FF8A5C"/>' +
        '</linearGradient>' +
        '<linearGradient id="tk-blue" x1="0" y1="1" x2="0" y2="0">' +
          '<stop offset="0%" stop-color="#34D5FF"/><stop offset="100%" stop-color="#168BFF"/>' +
        '</linearGradient>' +
        '<linearGradient id="tk-blue2" x1="0" y1="1" x2="0" y2="0">' +
          '<stop offset="0%" stop-color="#34D5FF"/><stop offset="100%" stop-color="#7EE3FF"/>' +
        '</linearGradient>' +
        '<linearGradient id="tk-ring" x1="0" y1="0" x2="1" y2="0">' +
          '<stop offset="0%" stop-color="#FF304D"/>' +
          '<stop offset="50%" stop-color="#713BFF"/>' +
          '<stop offset="100%" stop-color="#168BFF"/>' +
        '</linearGradient>' +
      '</defs>' +

      '<ellipse class="tk-ring" cx="48" cy="86" rx="19" ry="4.5" fill="none" stroke="url(#tk-ring)" stroke-width="2.5"/>' +

      '<g class="flame-red">' +
        '<use href="#tk-drop" transform="translate(41 30) rotate(-14) scale(1.05)" fill="url(#tk-red)"/>' +
        '<use href="#tk-drop" transform="translate(30 44) rotate(-32) scale(0.8)" fill="url(#tk-red)"/>' +
        '<use href="#tk-drop" transform="translate(38 40) rotate(-8) scale(0.5)" fill="url(#tk-red2)"/>' +
        '<use href="#tk-drop" transform="translate(31 60) rotate(-140) scale(0.55)" fill="url(#tk-red)"/>' +
      '</g>' +

      '<g class="flame-blue">' +
        '<use href="#tk-drop" transform="translate(55 28) rotate(12) scale(1.15)" fill="url(#tk-blue)"/>' +
        '<use href="#tk-drop" transform="translate(66 44) rotate(32) scale(0.8)" fill="url(#tk-blue)"/>' +
        '<use href="#tk-drop" transform="translate(58 40) rotate(8) scale(0.5)" fill="url(#tk-blue2)"/>' +
        '<use href="#tk-drop" transform="translate(65 60) rotate(140) scale(0.55)" fill="url(#tk-blue)"/>' +
      '</g>' +

      '<g class="flame-core">' +
        '<path d="M48 32 C57 38 63 46 62 55 C61 65 54 71 48 74 C42 71 35 65 34 55 C33 46 39 38 48 32 Z" fill="#090719"/>' +
      '</g>' +

      '<g class="flame-tail">' +
        '<use href="#tk-drop" transform="translate(45 70) rotate(186) scale(0.5)" fill="url(#tk-red)"/>' +
        '<use href="#tk-drop" transform="translate(51 70) rotate(174) scale(0.5)" fill="url(#tk-blue)"/>' +
      '</g>' +

      '<g class="tk-face">' + eyesGroup(mood) + '</g>' +

      '<g class="tk-sparks">' +
        '<use class="tk-spark" href="#tk-sparkp" transform="translate(24 26)" fill="#FF304D"/>' +
        '<use class="tk-spark" href="#tk-sparkp" transform="translate(72 24)" fill="#168BFF"/>' +
        '<use class="tk-spark" href="#tk-sparkp" transform="translate(20 62) scale(0.7)" fill="#FF6038"/>' +
        '<use class="tk-spark" href="#tk-sparkp" transform="translate(76 60) scale(0.7)" fill="#34D5FF"/>' +
      '</g>' +
    '</svg>';
  }

  return { render, pickMood, streakClass };
})();

window.TikoFlame = TikoFlame;
