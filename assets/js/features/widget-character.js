/**
 * TikoChi Flame Character (v5)
 *
 * Stylized vector match of the reference art:
 * hooded dark core with sharp white eyes, red flame hugging the
 * left, blue flame hugging the right and topping the head, a flame
 * column under the chin, and a swirling two-color base ring.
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
    if ((s.bestStreak || 0) >= 3 && s.currentStreak === 0 && s.remainingToday > 0) return 'frozen';
    if (s.allDone && !lateNight) return 'proud';
    if (lateNight && s.remainingToday > 0) return 'sleepy';
    if (s.currentStreak === 0 && s.remainingToday > 0 && s.hour >= 18) return 'worried';
    if (s.remainingToday === 1 && s.currentStreak >= 3) return 'excited';
    return 'calm';
  }

  function moodLabel(m) {
    return {
      calm: 'آرام', excited: 'هیجان‌زده', frozen: 'یخ‌زده',
      worried: 'نگران', sleepy: 'خواب‌آلود', proud: 'مفتخر',
    }[m] || m;
  }

  /* Sharp slit eyes; mood changes lid shape only (no mouth, per ref) */
  function eyesGroup(mood) {
    const w = 'fill="#ffffff"';

    if (mood === 'frozen') {
      return '<path d="M38 50 L46 48.5 L45.5 51 L38.5 51.5 Z" ' + w + '/>' +
             '<path d="M58 50 L50 48.5 L50.5 51 L57.5 51.5 Z" ' + w + '/>' +
             '<g stroke="#7EE3FF" stroke-width="1.2" stroke-linecap="round" fill="none">' +
             '<path d="M70 24 v8 M66 28 h8 M67 25 l6 6 M73 25 l-6 6"/></g>';
    }
    
    if (mood === 'sleepy') {
      return '<path d="M38 49 L46 47.5 L45 50.5 L38.5 51 Z" ' + w + '/>' +
             '<path d="M58 49 L50 47.5 L51 50.5 L57.5 51 Z" ' + w + '/>' +
             '<path d="M66 30 h5 l-5 5 h5" stroke="#34D5FF" stroke-width="1.6" fill="none" stroke-linecap="round"/>';
    }
    if (mood === 'worried') {
      return '<path d="M39 49.5 L45 47.5 L44.5 50.5 L40 51 Z" ' + w + '/>' +
             '<path d="M57 49.5 L51 47.5 L51.5 50.5 L56 51 Z" ' + w + '/>' +
             '<path d="M38 44 L45 45.5" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round" fill="none"/>' +
             '<path d="M58 44 L51 45.5" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round" fill="none"/>';
    }
    if (mood === 'excited') {
      return '<path d="M37 48.5 L46 44.5 L45 50.5 L38.5 51.5 Z" ' + w + '/>' +
             '<path d="M59 48.5 L50 44.5 L51 50.5 L57.5 51.5 Z" ' + w + '/>' +
             '<use href="#tk-sparkp" transform="translate(26 22) scale(0.8)" fill="#FF304D"/>' +
             '<use href="#tk-sparkp" transform="translate(70 20) scale(0.8)" fill="#34D5FF"/>';
    }
    /* calm + proud */
    return '<path d="M37 49 L46 45.5 L45 50.5 L38.5 51.5 Z" ' + w + '/>' +
           '<path d="M59 49 L50 45.5 L51 50.5 L57.5 51.5 Z" ' + w + '/>';
  }

  function render(s) {
    const data = s || {};
    const streak = data.currentStreak || 0;
    const mood = pickMood({
      remainingToday: data.remaining || 0,
      currentStreak: streak,
      bestStreak: data.bestStreak || 0,
      hour: data.hour != null ? data.hour : new Date().getHours(),
      allDone: !!data.allDone,
    });

    return '' +
    '<svg viewBox="0 0 96 96" class="tiko-flame ' + streakClass(streak) + '" data-mood="' + mood + '"' +
    ' role="img" aria-label="شعله تیکو با حال ' + moodLabel(mood) + '">' +
      '<defs>' +
        '<path id="tk-drop" d="M0 -22 C9 -9 13 -1 13 7 C13 16 7 21 0 21 C-7 21 -13 16 -13 7 C-13 -1 -9 -9 0 -22 Z"/>' +
        '<path id="tk-sparkp" d="M0 -4 C2 -2 2.5 0 1.5 2 C0.8 3.4 -0.8 3.4 -1.5 2 C-2.5 0 -2 -2 0 -4 Z"/>' +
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
      '</defs>' +

      /* base swirl: two tapered crescents crossing */
      '<g class="tk-swirl">' +
        '<path d="M18 82 C26 90 46 92 62 86 C48 94 26 92 18 82 Z" fill="url(#tk-red)"/>' +
        '<path d="M78 82 C70 90 50 92 34 86 C48 94 70 92 78 82 Z" fill="url(#tk-blue)"/>' +
      '</g>' +

      /* lower flame column under the chin */
      '<g class="flame-tail">' +
        '<use href="#tk-drop" transform="translate(44 74) rotate(180) scale(0.55)" fill="url(#tk-red)"/>' +
        '<use href="#tk-drop" transform="translate(52 74) rotate(180) scale(0.55)" fill="url(#tk-blue)"/>' +
      '</g>' +

      /* red wrap: left side of the hood */
      '<g class="flame-red">' +
        '<use href="#tk-drop" transform="translate(44 18) rotate(-10) scale(0.9)" fill="url(#tk-red)"/>' +
        '<use href="#tk-drop" transform="translate(36 34) rotate(-24) scale(0.95)" fill="url(#tk-red)"/>' +
        '<use href="#tk-drop" transform="translate(30 46) rotate(-38) scale(0.7)" fill="url(#tk-red)"/>' +
        '<use href="#tk-drop" transform="translate(40 40) rotate(-14) scale(0.45)" fill="url(#tk-red2)"/>' +
      '</g>' +

      /* blue wrap: right side + tallest top lick */
      '<g class="flame-blue">' +
        '<use href="#tk-drop" transform="translate(52 14) rotate(8) scale(1.05)" fill="url(#tk-blue)"/>' +
        '<use href="#tk-drop" transform="translate(60 34) rotate(24) scale(0.95)" fill="url(#tk-blue)"/>' +
        '<use href="#tk-drop" transform="translate(66 46) rotate(38) scale(0.7)" fill="url(#tk-blue)"/>' +
        '<use href="#tk-drop" transform="translate(56 40) rotate(14) scale(0.45)" fill="url(#tk-blue2)"/>' +
      '</g>' +

      /* hooded dark core */
      '<g class="flame-core">' +
        '<path d="M48 26 C60 30 66 40 64 50 C62 58 54 64 48 68 C42 64 34 58 32 50 C30 40 36 30 48 26 Z" fill="#090719"/>' +
      '</g>' +

      /* blue neck twist crossing in front, per reference */
      '<use href="#tk-drop" transform="translate(52 62) rotate(150) scale(0.4)" fill="url(#tk-blue)"/>' +

      '<g class="tk-face">' + eyesGroup(mood) + '</g>' +
      (mood === 'frozen' ? '<path class="tk-frost" d="M48 24 C62 29 68 40 66 51 C63 60 55 66 48 70 C41 66 33 60 30 51 C28 40 34 29 48 24 Z" fill="#34D5FF" opacity="0.26"/>' : '') +
      '<g class="tk-sparks">' +
        '<use class="tk-spark" href="#tk-sparkp" transform="translate(22 26) rotate(-20)" fill="#FF304D"/>' +
        '<use class="tk-spark" href="#tk-sparkp" transform="translate(74 24) rotate(20)" fill="#168BFF"/>' +
        '<use class="tk-spark" href="#tk-sparkp" transform="translate(18 60) rotate(-30) scale(0.7)" fill="#FF6038"/>' +
        '<use class="tk-spark" href="#tk-sparkp" transform="translate(78 58) rotate(30) scale(0.7)" fill="#34D5FF"/>' +
      '</g>' +
    '</svg>';
  }

  return { render, pickMood, streakClass };
})();

window.TikoFlame = TikoFlame;
