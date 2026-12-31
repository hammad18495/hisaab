/* Hisaab search: finds entries by name, category or amount in every month of the open sheet. Worked out on the phone. */
(function () {
'use strict';
var MON = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'], STEP = 50;
/** list: entries with category, comment, amount and tab. Every word must match. Amounts equal to a typed number win over amounts that only start with it. */
function find(list, text, cur) {
  var words = window.HisaabLang.months(String(text)).toLowerCase().replace(/[٠-٩]/g, function (c) { return c.charCodeAt(0) - 1632; }).replace(/[۰-۹]/g, function (c) { return c.charCodeAt(0) - 1776; })
    .replace(/(\d)[,٬](?=\d)/g, '$1').trim().split(/\s+/).filter(Boolean);
  var sym = String(cur.sym).toLowerCase(), code = String(cur.code || '').toLowerCase();
  words = words.map(function (w) { return w.indexOf(sym) === 0 && /^\.?\d/.test(w.slice(sym.length)) ? w.slice(sym.length).replace(/^\./, '') : w; });
  if (words.length > 1) words = words.filter(function (w) { return w !== sym && w !== sym + '.' && w !== code; });
  if (!words.length) return [];
  var monthy = words.some(function (w) { return MON.indexOf(w) >= 0; });
  function run(exact) {
    return list.filter(function (e) {
      var hay = (e.comment + ' ' + e.category).toLowerCase(), tab = e.tab.toLowerCase();
      return words.every(function (w) {
        if (hay.indexOf(w) >= 0) return true;
        if (/^\d+(\.\d*)?$/.test(w)) return (exact ? Number(e.amount) === Number(w) : String(e.amount).indexOf(w) === 0) || (monthy && /^20\d\d$/.test(w) && new RegExp("(^|\\D)(20)?" + w.slice(2) + '$').test(tab));
        return MON.indexOf(w) >= 0 && tab.indexOf(w) >= 0;
      });
    });
  }
  var hits = run(true);
  return hits.some(function (e) { return words.some(function (w) { return /^\d/.test(w) && Number(e.amount) === Number(w); }); }) || !words.some(function (w) { return /^\d/.test(w); }) ? hits : run(false);
}
/** Newest month first, then newest day. */
function order(list, rank) { return list.sort(function (a, b) { return rank[a.tab] - rank[b.tab] || (b.date || '').localeCompare(a.date || '') || (b.row || 1e9) - (a.row || 1e9); }); }

function open(H) {
  var el = H.pushPage('<header class="appbar"><button class="iconbtn rp on-surface" data-back aria-label="Back"><svg class="i" data-i="back"></svg></button><div class="searchinline srch">' + H.ic('search') +
    '<input type="search" data-q placeholder="Name, category or amount" autocomplete="off" autocapitalize="off" enterkeyhint="search" aria-label="Search all months"><button class="iconbtn rp hidden" data-clr aria-label="Clear" style="width:40px;height:40px">' + H.ic('close') + '</button></div></header>' +
    '<div class="linear" data-busy></div><div class="scroller"><div data-out aria-live="polite"></div></div>', { name: 'search', onClose: function () { dead = true; } });
  var q = el.querySelector('[data-q]'), out = el.querySelector('[data-out]'), busy = el.querySelector('[data-busy]'), dead = false, tabs = null, err = '', partial = false, show = STEP, shown = [];
  function load() {
    err = ''; busy.classList.remove('hidden'); draw();
    H.fetch().then(function (r) { if (dead) return; tabs = r.tabs.map(function (t) { return { name: t.name, entries: t.entries }; }); partial = false; done(); })
      .catch(function (e) { if (dead) return; tabs = H.saved(); partial = !!tabs.length; if (!partial) { tabs = null; err = e.auth ? 'Please sign in again.' : e.message; } done(); });
  }
  function done() { busy.classList.add('hidden'); draw(); }
  function entries() {
    var rank = {}, all = [];
    H.months().forEach(function (n, i) { rank[n] = i; });
    tabs.forEach(function (t) { if (rank[t.name] == null) rank[t.name] = 9999; t.entries.forEach(function (e) { all.push(Object.assign({}, e, { tab: t.name, comment: e.comment || '' })); }); });
    H.waiting().forEach(function (e) { if (rank[e.tab] == null) rank[e.tab] = -1; all.push(Object.assign({}, e, { comment: e.comment || '' })); });
    return order(all, rank);
  }
  function empty(icon, title, text) { return '<div class="empty">' + H.ic(icon) + '<div class="title-m" style="color:var(--on-surface)">' + title + '</div><div class="body-m" style="margin-top:6px">' + text + '</div></div>'; }
  function draw() {
    var text = q.value.trim(); el.querySelector('[data-clr]').classList.toggle('hidden', !q.value); shown = [];
    if (err) { out.innerHTML = empty('cloudOff', 'Couldn’t read your sheet', H.esc(err)) + '<div style="text-align:center"><button class="btn tonal rp" data-retry>Try again</button></div>'; out.querySelector('[data-retry]').onclick = load; return; }
    if (!tabs) { out.innerHTML = '<div class="body-m muted" style="text-align:center;padding:40px 24px">Reading every month…</div>'; return; }
    var all = entries(), note = partial ? '<div class="banner" style="margin:8px 16px">' + H.ic('cloudOff') + '<div class="body-m">You’re offline, so only months saved on this phone are searched.</div></div>' : '';
    if (!text) {
      var n = {}; all.forEach(function (e) { if (e.category) n[e.category] = (n[e.category] || 0) + 1; });
      var top = Object.keys(n).sort(function (a, b) { return n[b] - n[a]; }).slice(0, 8);
      out.innerHTML = note + '<div class="tight">' + empty('search', all.length ? 'Search ' + all.length.toLocaleString('en-US') + ' entries' : 'No entries yet', all.length ? 'Type part of a comment, a category or an amount. Add a month to narrow it down, like “' + H.esc(top[0] || 'grocery').toLowerCase() + ' november”.' : 'Once you add expenses, you can find them here.') + '</div>' +
        '<div class="chips wrap">' + top.map(function (c) { return '<button class="chip rp label-l" data-c="' + H.esc(c) + '">' + H.esc(c) + '</button>'; }).join('') + '</div>';
      Array.prototype.forEach.call(out.querySelectorAll('[data-c]'), function (b) { b.onclick = function () { H.haptic(); q.value = b.getAttribute('data-c'); q.blur(); draw(); }; });
      return;
    }
    var hits = find(all, text, H.cur()), total = {};
    if (!hits.length) { out.innerHTML = note + empty('search', 'Nothing found for “' + H.esc(text) + '”', 'Check the spelling, or try fewer words.'); return; }
    hits.forEach(function (e) { total[e.tab] = (total[e.tab] || 0) + Number(e.amount); });
    shown = hits.slice(0, show); var last = null;
    out.innerHTML = note + '<div class="summary-strip"><div class="body-m muted">' + hits.length + ' entr' + (hits.length === 1 ? 'y' : 'ies') + ' in ' + Object.keys(total).length + ' month' + (Object.keys(total).length === 1 ? '' : 's') + '</div><div class="title-m num">' + H.money(hits.reduce(function (a, e) { return a + Number(e.amount); }, 0)) + '</div></div>' +
      shown.map(function (e, i) { var h = e.tab === last ? '' : '<div class="dayhead"><div class="title-s">' + H.esc(e.tab) + '</div><div class="title-s num">' + H.money(total[e.tab]) + '</div></div>'; last = e.tab; return h + H.row(e, 'r' + i); }).join('') +
      (hits.length > show ? '<div style="text-align:center;padding:16px"><button class="btn tonal rp" data-more>Show more</button></div>' : '');
    Array.prototype.forEach.call(out.querySelectorAll('[data-e]'), function (b) { b.onclick = function () { q.blur(); pick(shown[+b.getAttribute('data-e').slice(1)]); }; });
    var m = out.querySelector('[data-more]'); if (m) m.onclick = function () { show += STEP; draw(); };
  }
  function pick(e) { busy.classList.remove('hidden'); H.openEntry(e).then(function () { busy.classList.add('hidden'); }); }
  /** A month was read again, for example after an edit: search what it holds now. */
  el._sync = function (name, list) { if (!tabs || !list) return; var t = tabs.filter(function (x) { return x.name === name; })[0]; if (t) t.entries = list; else tabs.push({ name: name, entries: list }); draw(); };
  q.oninput = function () { show = STEP; el.querySelector('.scroller').scrollTop = 0; draw(); };
  q.onkeydown = function (ev) { if (ev.key === 'Enter') q.blur(); };
  el.querySelector('[data-clr]').onclick = function () { q.value = ''; show = STEP; draw(); q.focus(); };
  load(); q.focus();
}
window.HisaabSearch = { open: open, find: find };
})();
