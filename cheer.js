/* The joyful screen shown while a new month's sheet is being made: a different wish, scene and tip for every month.
   The words about finished months only show when the month before really is in the sheet. */
(function () {
'use strict';
var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/* shape that falls, two background colors, title, wish, tip */
var SAY = [
  ['confetti', '#1d2a72', '#6a2c91', 'Happy New Year!', 'A new year and a clean page. May it bring you health, happiness and a little more savings.', 'Put some savings aside on the first day, before you start spending.'],
  ['heart', '#6d1c49', '#a62f59', 'One month down!', 'Congratulations on completing the first month of the year. Hope you get even better from here.', 'Look at your biggest category in January and try to trim it a little.'],
  ['flower', '#0f5145', '#2b7a4b', 'The last month of the first quarter', 'Welcome to March. You’re doing so well, so finish the quarter strong.', 'Small daily spends add up. Note them the moment you pay.'],
  ['drop', '#1b3f78', '#1f7190', 'First quarter, done!', 'The first three months are behind you. Keep this good habit going.', 'Check your subscriptions and cancel one you don’t use.'],
  ['sun', '#7a3b00', '#a65400', 'Hello, May!', 'Four months down and you’re still going strong. Be proud of yourself.', 'Big bills are easier when you expect them. Keep a little aside for them now.'],
  ['star', '#0b4f5c', '#147a70', 'Almost halfway!', 'This is the last month of the first half. You’ve come a long way.', 'Make a list before you go shopping, and buy only what’s on it.'],
  ['confetti', '#84291f', '#b2461d', 'Half the year is done!', 'Welcome to the second half. A fresh start, with everything you’ve learned so far.', 'Open Your money story and see how your first six months went.'],
  ['leaf', '#1a4c33', '#44702a', 'You’re on a roll!', 'Seven months down. Your future self will thank you for this.', 'Wait a day before any big purchase. If you still want it, go ahead.'],
  ['star', '#4b2a6e', '#8a3f7d', 'The last month of the third quarter', 'Welcome to September. You’re so close to a great finish.', 'Cook at home one extra day a week and watch the difference.'],
  ['leaf', '#6b2f16', '#a04f16', 'The final quarter begins!', 'Three quarters done, one to go. You’ve got this.', 'Planning something big for the end of the year? Start saving a little for it now.'],
  ['coin', '#23395b', '#3f6184', 'Only two months to go!', 'Ten months completed. That takes real commitment.', 'Sales are tempting. Set your limit before you start looking.'],
  ['snow', '#12315c', '#2c6590', 'The last month of the year!', 'Eleven months behind you. Let’s close the year on a high.', 'Look back at your year and choose one money goal for the next one.']
];
var FIRST = ['Welcome to Hisaab!', 'Your first month is on its way. Starting is the hardest part, and you just did it.', 'Add each expense as soon as you pay. It only takes a few seconds.'];
var PLAIN = ['A fresh month!', 'A clean page is on its way. Let’s make it a good one.'];
var SHAPE = {
  confetti: '<rect x="7" y="3" width="9" height="18" rx="2"/>',
  heart: '<path d="M12 21C5 15 2 12 2 8a5 5 0 0 1 10-2 5 5 0 0 1 10 2c0 4-3 7-10 13z"/>',
  flower: '<path d="M12 9a4 4 0 1 1 3 3 4 4 0 1 1-3 3 4 4 0 1 1-3-3 4 4 0 1 1 3-3z"/>',
  drop: '<path d="M12 2c4 6 7 9 7 13a7 7 0 0 1-14 0c0-4 3-7 7-13z"/>',
  sun: '<circle cx="12" cy="12" r="5"/><path d="M12 1l2 4h-4zM12 23l2-4h-4zM1 12l4 2v-4zM23 12l-4 2v-4zM4 4l4.5 1.5L5.5 8.5zM20 4l-1.5 4.5-3-3zM4 20l1.5-4.5 3 3zM20 20l-4.5-1.5 3-3z"/>',
  star: '<path d="M12 1.5l3.2 6.8 7.3.9-5.4 5 1.4 7.3L12 17.9l-6.5 3.6 1.4-7.3-5.4-5 7.3-.9z"/>',
  leaf: '<path d="M3 21C3 9 9 3 21 3c0 12-6 18-18 18zm2.5-1L16 9.5l-1-1L4.5 19z" fill-rule="evenodd"/>',
  coin: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm-1 3v8h2V8z" fill-rule="evenodd"/>',
  snow: '<path d="M11 1h2v4l2-1.5 1.2 1.6L13 7.5v2.8l2.4-1.4.4-4 2 .2-.2 2.5 3.4-2 1 1.7-3.4 2 2.2 1-.8 1.9-3.7-1.7L14 12l2.3 1.5 3.7-1.7.8 1.9-2.2 1 3.4 2-1 1.7-3.4-2 .2 2.5-2 .2-.4-4L13 13.7v2.8l3.2 2.4-1.2 1.6L13 19v4h-2v-4l-2 1.5-1.2-1.6 3.2-2.4v-2.8l-2.4 1.4-.4 4-2-.2.2-2.5-3.4 2-1-1.7 3.4-2-2.2-1 .8-1.9 3.7 1.7L10 12l-2.3-1.5L4 12.2l-.8-1.9 2.2-1-3.4-2 1-1.7 3.4 2L6.2 5.1l2-.2.4 4 2.4 1.4V7.5L7.8 5.1 9 3.5 11 5z"/>'
};
var PAINT = ['#ffd166', '#ffffff', '#ff9fb2', '#8be8cb', '#a9c7ff'];
function svg(k, c, s) { return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="' + c + '" aria-hidden="true">' + SHAPE[k] + '</svg>'; }
function rnd(a, b) { return a + Math.random() * (b - a); }
/** What to say for this month. first: no month exists yet. follows: the month before it is in the sheet and this is the newest. */
function words(month, first, follows) {
  var m = SAY[month - 1];
  if (first) return FIRST;
  if (month === 1 || follows) return [m[3], m[4], m[5]];
  return [PLAIN[0], PLAIN[1], m[5]];
}
/** Opens the screen. ready(label) stops the wait and offers the button; close() takes it away. */
function open(o) {
  var m = SAY[o.month - 1], say = words(o.month, o.first, o.follows), prev = (o.month + 10) % 12, el = document.createElement('div'), rain = '', dots = '', burst = '';
  // snow, hearts and the rest keep to soft colors; confetti uses all of them
  for (var i = 0; i < 24; i++) {
    var size = Math.round(rnd(10, 24)), c = m[0] === 'confetti' ? PAINT[i % 5] : m[0] === 'snow' || m[0] === 'drop' ? '#d7ecff' : PAINT[i % 3];
    rain += '<span style="left:' + rnd(0, 96).toFixed(1) + '%;opacity:' + rnd(.3, .65).toFixed(2) + ';animation-duration:' + rnd(5, 10).toFixed(1) + 's;animation-delay:-' + rnd(0, 10).toFixed(1) + 's"><i style="animation-duration:' + rnd(2, 4).toFixed(1) + 's">' + svg(m[0], c, size) + '</i></span>';
  }
  for (i = 0; i < 12; i++) dots += '<i class="' + (i + 1 < o.month ? 'was' : i + 1 === o.month ? 'now' : '') + '" style="animation-delay:' + (.5 + i * .06).toFixed(2) + 's"></i>';
  for (i = 0; i < 18; i++) { var a = i / 18 * Math.PI * 2, d = rnd(110, 190); burst += '<b style="--x:' + Math.round(Math.cos(a) * d) + 'px;--y:' + Math.round(Math.sin(a) * d) + 'px;background:' + PAINT[i % 5] + '"></b>'; }
  el.className = 'cheer'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', say[0]);
  el.style.background = 'linear-gradient(160deg,' + m[1] + ',' + m[2] + ')';
  el.innerHTML = '<div class="ch-rain" aria-hidden="true">' + rain + '</div><div class="ch-in">' +
    '<div class="ch-cal" aria-hidden="true"><div class="ch-burst">' + burst + '</div><div class="ch-rings"><i></i><i></i></div>' +
      '<div class="ch-leaf"><div class="ch-top" style="background:' + m[1] + '"><span>' + o.year + '</span></div><div class="ch-mid">' + svg(m[0] === 'confetti' ? (o.month === 1 ? 'star' : 'sun') : m[0], m[2], 40) + '<span>' + MONTHS[o.month - 1] + '</span></div></div>' +
      '<div class="ch-leaf ch-old"><div class="ch-top" style="background:' + m[1] + '"><span>' + (o.month === 1 ? o.year - 1 : o.year) + '</span></div><div class="ch-mid"><span>' + MONTHS[prev] + '</span></div></div></div>' +
    '<div class="ch-dots" aria-hidden="true">' + dots + '</div>' +
    '<h2>' + say[0] + '</h2><p class="ch-wish">' + say[1] + '</p>' +
    '<div class="ch-tip"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M9 21c0 .55.45 1 1 1h4c.55 0 1-.45 1-1v-1H9v1zm3-19a7 7 0 0 0-4 12.74V17c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-2.26A7 7 0 0 0 12 2z"/></svg><div>' + say[2] + '</div></div></div>' +
    '<div class="ch-foot" aria-live="polite"><div class="ch-wait"><span class="spinner spin"></span><span></span></div></div>';
  el.querySelector('.ch-wait > span:last-child').textContent = 'Creating ' + o.label + '…';
  document.getElementById('app').appendChild(el);
  var after = null, done = false, me = {
    el: el,
    ready: function (label, then) {
      done = true; after = then; el.classList.add('ready');
      var f = el.querySelector('.ch-foot');
      f.innerHTML = '<div class="ch-done"></div><button class="ch-go rp label-l">Let’s go</button>';
      f.firstChild.textContent = label + ' is ready';
      f.lastChild.onclick = me.leave; f.lastChild.focus({ preventScroll: true });
    },
    /** The back button and the button both come here. Nothing happens while the sheet is still being made. */
    leave: function () { if (!done) return; done = false; me.close(); if (after) after(); },
    close: function () { if (api.now === me) api.now = null; el.classList.add('out'); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 220); }
  };
  return api.now = me;
}
var api = window.HisaabCheer = { open: open, now: null, words: words };
})();
