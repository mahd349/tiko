/**
 * TikoChi Flame Character (v3)
 *
 * Dual-tone flame mascot built from a reusable teardrop shape.
 * Red side = left, blue side = right, dark core with white eyes,
 * glow + ground ring + floating sparks.
 * Streak state shifts the red/blue balance and glow intensity.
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
      return '<path d="M38 53 Q42 48 46 53" ' + stroke + '/>' +
             '<path d="M50 53 Q54 48 58 53" ' + stroke + '/>';
    }
    if (mood === 'sleepy') {
      return '<path d="M38 52 Q42 56 46 52" ' + stroke + '/>' +
             '<path d="M50 52 Q54 56 58 52" ' + stroke + '/>' +
             '<path d="M66 34 h5 l-5 5 h5" stroke="#34D5FF" stroke-width="1.6" fill="none" stroke-linecap="round"/>';
    }
    if (mood === 'worried') {
      return '<use href="#tk-eye" transform="translate(42 53) rotate(-10) scale(0.8)" ' + white + '/>' +
             '<use href="#tk-eye" transform="translate(54 53) rotate(10) scale(0.8)" ' + white + '/>' +
             '<path d="M38 46 L45 48" ' + stroke + '/>' +
             '<path d="M58 46 L51 48" ' + stroke + '/>';
    }
    // calm + proud
    return '<use href="#tk-eye" transform="translate(42 52) rotate(-12)" ' + white + '/>' +
           '<use href="#tk-eye" transform="translate(54 52) rotate(12)" ' + white + '/>';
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

      '<ellipse class="tk-ring" cx="48" cy="88" rx="20" ry="5" fill="none" stroke="url(#tk-ring)" stroke-width="2.5"/>' +

      '<g class="flame-red">' +
        '<use href="#tk-drop" transform="translate(40 42) rotate(-16) scale(1.25)" fill="url(#tk-red)"/>' +
        '<use href="#tk-drop" transform="translate(30 54) rotate(-34) scale(0.85)" fill="url(#tk-red)"/>' +
        '<use href="#tk-drop" transform="translate(34 30) rotate(-8) scale(0.7)" fill="url(#tk-red2)"/>' +
        '<use href="#tk-drop" transform="translate(44 22) rotate(-6) scale(0.8)" fill="url(#tk-red)"/>' +
      '</g>' +

      '<g class="flame-blue">' +
        '<use href="#tk-drop" transform="translate(56 42) rotate(16) scale(1.25)" fill="url(#tk-blue)"/>' +
        '<use href="#tk-drop" transform="translate(66 54) rotate(34) scale(0.85)" fill="url(#tk-blue)"/>' +
        '<use href="#tk-drop" transform="translate(62 30) rotate(8) scale(0.7)" fill="url(#tk-blue2)"/>' +
        '<use href="#tk-drop" transform="translate(52 20) rotate(6) scale(0.9)" fill="url(#tk-blue)"/>' +
      '</g>' +

      '<g class="flame-core">' +
        '<use href="#tk-drop" transform="translate(48 56) rotate(180) scale(1.15)" fill="#090719"/>' +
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
