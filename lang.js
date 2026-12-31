/* The app's language: English, or Urdu from right to left. Loaded first, so the page opens in the right one.
   Only what is shown changes. The sheet, category names and comments stay exactly as people wrote them. */
(function () {
'use strict';
var KEY = 'hisaab.lang', ur = false;
try { ur = JSON.parse(localStorage.getItem(KEY) || 'null') === 'ur'; } catch (e) {}
function same(x) { return x; }
window.HisaabLang = {
  ur: ur,
  set: function (l) { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (e) {} location.reload(); },
  question: same, // Urdu questions and month names, as the English words the chat and search look for
  months: same,
  country: function () { return ''; }
};
if (!ur) return;
var h = document.documentElement; h.lang = 'ur'; h.dir = 'rtl';
var me = document.currentScript.src;
document.write('<script src="' + me.replace('lang.js', 'lang-ur.js') + '"><\/script>');
})();
