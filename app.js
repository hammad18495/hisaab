/* Hisaab 2.0 — UI */
(function () {
'use strict';
var DB = window.HisaabDB;
var ICONS = window.HISAAB_ICONS.ui, CAT_ICONS = window.HISAAB_ICONS.cats;
var APP_VERSION = '2.9.1';
var CO = window.HisaabCountries;
var MONTHS = DB.MONTHS;
var PH = window.HisaabPhone;

/* ================= small utils ================= */
var $ = function (id) { return document.getElementById(id); };
function store(k, v) {
  try {
    if (v === undefined) { var s = localStorage.getItem('hisaab.' + k); return s ? JSON.parse(s) : null; }
    if (v === null) localStorage.removeItem('hisaab.' + k); else localStorage.setItem('hisaab.' + k, JSON.stringify(v));
  } catch (e) { return null; }
}
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
/* ---- currency: follows the country saved in the open sheet, so everyone sharing it sees the same ---- */
var LANG = window.HisaabLang;
var CUR = { code: 'PKR', name: 'Pakistani Rupee', sym: 'Rs', dec: 0 };
function numText(n) { var p = Math.abs(n).toFixed(CUR.dec).split('.'); return p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (p[1] ? '.' + p[1] : ''); }
function money(n) { n = Number(n) || 0; var t = numText(n); return (n < 0 && /[1-9]/.test(t) ? '−' : '') + CUR.sym + (/[A-Za-zčł]$/.test(CUR.sym) ? ' ' : '') + t; }
/** Long amounts in large type get smaller so they always fit. */
function bigMoney(n, fits) { var t = money(n); fits = fits || 13; return t.length > fits ? '<span style="font-size:' + (fits / t.length).toFixed(3) + 'em">' + t + '</span>' : t; }
/** A number as it appears in an amount box. */
function amtText(n) { n = Number(n) || 0; var t = CUR.dec && Math.abs(n - Math.round(n)) > 1e-9 ? numText(n) : Math.round(Math.abs(n)).toLocaleString('en-US'); return (n < 0 ? '-' : '') + t; }
function parseAmt(v) { var n = Number(String(v).replace(/,/g, '')); return isNaN(n) ? 0 : n; }
/** Formats an amount box while typing. Decimals are allowed where the currency uses them; otherwise typing stops at the point. */
function amountBox(inp, onChange) {
  inp.inputMode = CUR.dec ? 'decimal' : 'numeric';
  inp.addEventListener('input', function (e) {
    var v = inp.value.replace(/[٠-٩]/g, function (c) { return c.charCodeAt(0) - 1632; }).replace(/[۰-۹]/g, function (c) { return c.charCodeAt(0) - 1776; }).replace(/٫/g, '.');
    if (e.data === ',' || e.data === '٫') { var at = inp.selectionStart || v.length; v = v.slice(0, at - 1) + '.' + v.slice(at); } // keyboards that offer a comma as the decimal key
    var neg = inp.id === 'iVal' && /^\s*-/.test(v) ? '-' : '', p = v.replace(/[^0-9.]/g, '').split('.'), whole = p[0].replace(/^0+(?=\d)/, ''), dot = p.length > 1;
    var next = neg + (whole ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : dot ? '0' : '') + (dot ? '.' + p.slice(1).join('').slice(0, CUR.dec) : '');
    if (inp.value !== next) inp.value = next;
    inp.parentNode.classList.toggle('filled', !!next || inp.id === 'fAmt');
    if (onChange) onChange(next);
    var note = inp.parentNode.querySelector('.support'); if (note && dot && !CUR.dec) note.textContent = CUR.name + ' amounts are whole numbers';
  });
  inp.addEventListener('blur', function () { if (/\.$/.test(inp.value)) inp.value = inp.value.slice(0, -1); });
}
function countryRec(r) { return r ? { country: r[0], currency: r[2] } : null; }
function useCurrency() {
  var rec = S.activeId ? S.country || (isOwner() && store('country')) : store('country') || countryRec(CO.guess()), c = rec && CO.currencies[rec.currency] ? rec.currency : 'PKR', d = CO.currencies[c];
  CUR = { code: c, name: d[0], sym: d[1], dec: d[2], rec: rec || null };
  var x = document.createElement('canvas').getContext('2d'), st = document.documentElement.style; x.font = '16px Roboto, system-ui, sans-serif'; var w = x.measureText(CUR.sym).width;
  st.setProperty('--pre', Math.max(28, Math.ceil(w) + 10) + 'px'); st.setProperty('--preb', Math.max(36, Math.ceil(w * 1.25) + 12) + 'px');
}
function pad2(n) { return ('0' + n).slice(-2); }
function iso(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function today() { return iso(new Date()); }
function nowKey() { var d = new Date(); return d.getFullYear() * 100 + d.getMonth() + 1; }
function keyName(key) { return MONTHS[key % 100 - 1] + " '" + String(Math.floor(key / 100)).slice(-2); }
function niceDate(s, long) {
  var p = String(s).split('-'); if (p.length !== 3) return s || 'No date';
  var d = new Date(+p[0], +p[1] - 1, +p[2]); var y = new Date(); y.setDate(y.getDate() - 1);
  var lbl = d.toLocaleDateString('en-GB', long ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } : { weekday: 'short', day: 'numeric', month: 'short' });
  if (s === today()) return 'Today' + (long ? ', ' + lbl : '');
  if (s === iso(y)) return 'Yesterday' + (long ? ', ' + lbl : '');
  return lbl;
}
function ago(ms) { if (!ms) return ''; var m = Math.round((Date.now() - ms) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; }
function sum(arr) { return arr.reduce(function (a, q) { return a + Number(q.amount); }, 0); }
function initials(n) { return String(n || '?').trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join('') || '?'; }
function firstName(n) { return String(n || '').trim().split(/\s+/)[0] || n; }
function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
var FLIP = LANG.ur ? { back: 1, chevron: 1, arrowR: 1, send: 1, logout: 1 } : {}; // these point the other way from right to left
function ic(name, cls) { return '<svg class="i' + (FLIP[name] ? ' fl' : '') + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24"><path d="' + (ICONS[name] || CAT_ICONS[name] || CAT_ICONS.tag) + '"/></svg>'; }
function cic(name, cls) { return '<svg class="i' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24"><path d="' + (CAT_ICONS[name] || CAT_ICONS.tag) + '"/></svg>'; }
function hydrateIcons(root) {
  Array.prototype.forEach.call((root || document).querySelectorAll('svg[data-i]'), function (s) {
    var k = s.getAttribute('data-i'); s.setAttribute('viewBox', '0 0 24 24'); if (FLIP[k]) s.classList.add('fl'); s.innerHTML = '<path d="' + (ICONS[k] || CAT_ICONS[k] || '') + '"/>'; s.removeAttribute('data-i');
  });
}
var LOGO = $('logoTpl').innerHTML;
hydrateIcons();
var GOOGLE_G = '<svg viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
ICONS.language = 'M12.87 15.07l-2.54-2.51.03-.03A17.52 17.52 0 0 0 14.07 6H17V4h-7V2H8v2H1v2h11.17C11.5 7.92 10.44 9.75 9 11.35 8.07 10.32 7.3 9.19 6.69 8h-2c.73 1.63 1.73 3.17 2.98 4.56l-5.09 5.02L4 19l5-5 3.11 3.11.76-2.04zM18.5 10h-2L12 22h2l1.12-3h4.75L21 22h2l-4.5-12zm-2.62 7l1.62-4.33L19.12 17h-3.24z';
ICONS.bell = 'M12 22c1.1 0 2-.9 2-2h-4c0 1.1.89 2 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z';
var native = window.AndroidBridge || null;
function haptic() { try { if (native && native.haptic) native.haptic(); else if (navigator.vibrate) navigator.vibrate(8); } catch (e) {} }

/* ================= theme ================= */
var COLORS = [['', 'Green', '#006c4c'], ['teal', 'Teal', '#005a59'], ['navy', 'Navy blue', '#0f4f97'], ['indigo', 'Indigo', '#4145a2'], ['purple', 'Purple', '#673c8c'], ['plum', 'Plum', '#7b3964'], ['bronze', 'Bronze', '#754500'], ['olive', 'Olive', '#525300'], ['graphite', 'Graphite', '#4b5057']];
function applyTheme() {
  var col = store('color'), root = document.documentElement;
  if (col && COLORS.some(function (c) { return c[0] === col; })) root.setAttribute('data-color', col); else root.removeAttribute('data-color');
  var t = store('theme');
  if (t === 'dark' || t === 'light') document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme');
  var dark = isDark();
  var meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.setAttribute('content', getComputedStyle(root).getPropertyValue('--surface').trim() || (dark ? '#111412' : '#f8faf6'));
}
function isDark() { var t = store('theme'); return t ? t === 'dark' : !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches); }

/* ================= state ================= */
var S = {
  user: null,
  sheets: store('sheets') || [],          // [{id, name, ownerName, ownerEmail, ownerPhoto, role:'owner'|'edit'|'view'}]
  activeId: store('active'),
  t: null, months: {}, cats: [],          // for the active sheet
  loading: false, error: null, sort: store('sort') || 'sheet',
  requests: [], locked: null, invite: null   // locked: the open sheet, when Google says Hisaab may not read it
};
var queue = store('queue') || [];          // {id, sheetId, tab, tabId, category, amount, comment, date}
var recent = [];
function active() { return S.sheets.filter(function (s) { return s.id === S.activeId; })[0] || null; }
function canEdit() { var a = active(); return !!a && a.role !== 'view'; }
function isOwner() { var a = active(); return !!a && a.role === 'owner'; }
function saveSheets() { store('sheets', S.sheets); store('active', S.activeId); }
function cacheKey() { return 'cache.' + S.activeId; }
function saveCache() {
  if (!S.activeId) return;
  var names = Object.keys(S.months).sort(function (a, b) { return (S.months[b].viewedAt || 0) - (S.months[a].viewedAt || 0); });
  var keep = {}; names.forEach(function (n, i) { if (i < 5 || (S.t && n === S.t.current)) keep[n] = S.months[n]; });
  S.months = keep;
  store(cacheKey(), { t: S.t ? { months: S.t.months, summaries: S.t.summaries, current: S.t.current, meta: S.t.meta } : null, months: keep, cats: S.cats, country: S.country });
}
function loadCache() {
  var c = S.activeId ? store(cacheKey()) : null;
  S.t = c && c.t; S.months = (c && c.months) || {}; S.cats = (c && c.cats) || []; S.country = (c && c.country) || null;
  useCurrency();
}
/** The owner's country is kept in the sheet. If the sheet has none yet: save the one already chosen, or ask once. */
function settleCountry() {
  if (S.country || !isOwner() || !S.t) return;
  var rec = store('country');
  if (!rec) { askCountry(); return; }
  var id = S.activeId;
  guard(DB.saveCountry(id, S.t, rec, S.user)).then(function () { if (id === S.activeId) { S.country = rec; saveCache(); } store('country', null); }).catch(function () {});
}
var askedCountry = false;
function askCountry() { if (askedCountry || pageStack.length || $('overlay').children.length || !navigator.onLine) return; askedCountry = true; openCountry(true); }
function openCountry(firstTime) {
  var now = S.activeId && !S.country && !store('country') ? null : CUR.rec, sug = CO.guess(), pick = firstTime ? sug : now && CO.find(now.country, now.currency), has = !!(S.t && S.t.months.length);
  var el = pushPage('<header class="appbar"><button class="iconbtn rp on-surface" data-back aria-label="Close"><svg class="i" data-i="close"></svg></button><div class="title title-l" style="padding-inline-start:4px">' + (firstTime ? 'Choose your country' : 'Country and currency') + '</div></header>' +
    '<div class="body-m muted" style="padding:0 20px 4px">' + (firstTime ? 'Hisaab will show your amounts in your country’s currency.' : 'Everyone who shares your sheet sees this currency.') + '</div>' +
    '<div class="searchinline" style="margin:8px 16px 12px">' + ic('search') + '<input type="search" id="ctyQ" placeholder="Search country or currency" autocomplete="off" autocapitalize="words" aria-label="Search country or currency"><button class="iconbtn rp hidden" id="ctyClr" aria-label="Clear" style="width:40px;height:40px">' + ic('close') + '</button></div>' +
    '<div class="scroller"><div id="ctyRows" role="radiogroup" aria-label="Country"></div></div><div class="page-foot"><div class="body-m muted" id="ctyNote" aria-live="polite"></div><button class="btn filled block rp" id="ctyGo"></button></div>', { up: true, name: 'country' });
  var q = el.querySelector('#ctyQ'), box = el.querySelector('#ctyRows'), go = el.querySelector('#ctyGo');
  function row(r) { var c = CO.currencies[r[2]], on = pick === r; return '<button class="ctyrow rp' + (on ? ' on' : '') + '" role="radio" aria-checked="' + on + '" data-i="' + CO.list.indexOf(r) + '"><span class="flag" aria-hidden="true">' + CO.flag(r[0]) + '</span><span class="txt"><span class="body-l">' + esc(r[1]) + '</span><span class="body-s muted">' + esc(c[0]) + '</span></span><span class="label-l muted">' + r[2] + '</span><span class="radio"></span></button>'; }
  function foot() {
    var c = pick && CO.currencies[pick[2]], keep = CUR, eg = '';
    if (c) { CUR = { sym: c[1], dec: c[2] }; eg = money(c[2] ? 1250.5 : 1250); CUR = keep; }
    go.disabled = !pick; go.textContent = pick ? 'Use ' + c[0] : 'Choose a country';
    el.querySelector('#ctyNote').textContent = pick ? 'Amounts will look like ' + eg + (has && !firstTime ? '. Existing numbers stay the same and aren’t converted.' : '') : '';
  }
  function draw() {
    var t = q.value.trim(), hits = CO.search(t), html = '';
    el.querySelector('#ctyClr').classList.toggle('hidden', !t);
    if (t) html = hits.length ? hits.map(row).join('') : '<div class="empty">' + ic('search') + '<div class="title-m" style="color:var(--on-surface)">No country found</div><div class="body-m" style="margin-top:6px">Check the spelling, or search by currency, like USD.</div></div>';
    else { var first = pick || sug; html = (first ? '<div class="ctyh title-s">' + (pick && pick !== sug ? 'Selected' : 'Suggested') + '</div>' + row(first) : '') + '<div class="ctyh title-s">All countries</div>' + hits.filter(function (r) { return r !== first; }).map(row).join(''); }
    box.innerHTML = html; box.parentNode.scrollTop = 0;
    Array.prototype.forEach.call(box.querySelectorAll('[data-i]'), function (b) { b.onclick = function () { haptic(); pick = CO.list[+b.getAttribute('data-i')]; q.blur(); Array.prototype.forEach.call(box.querySelectorAll('[data-i]'), function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); }); foot(); }; });
  }
  q.oninput = draw; el.querySelector('#ctyClr').onclick = function () { q.value = ''; draw(); q.focus(); };
  draw(); foot();
  go.onclick = function () {
    var rec = countryRec(pick), id = S.activeId, name = CO.currencies[pick[2]][0]; if (!id) store('country', rec);
    function done() { useCurrency(); haptic(); if (findPage('country')) popPage(); renderHome(); refreshOpenPages(); snack('Currency set to ' + name); }
    if (!id || !isOwner()) { done(); return; }
    go.disabled = true; go.textContent = 'Saving…';
    guard(DB.saveCountry(id, S.t || { meta: { sheets: [] }, months: [], summaries: [] }, rec, S.user)).then(function () { if (id === S.activeId) { S.country = rec; saveCache(); } store('country', null); done(); })
      .catch(function (e) { foot(); if (!e.auth) snack('Couldn’t save: ' + e.message); });
  };
}
function currentName() { return S.t && S.t.current; }
function tabInfo(name) { if (!S.t) return null; return S.t.months.concat(S.t.summaries).filter(function (m) { return m.name === name; })[0] || null; }
function catIcon(name) { var c = S.cats.filter(function (x) { return x.name === name; })[0]; return c ? c.icon : DB.guessIcon(name); }
function categoryNames(tab) {
  var base = S.cats.length ? S.cats.map(function (c) { return c.name; }) : [];
  var d = S.months[tab] || S.months[currentName()];
  if (!base.length && d) base = d.categories.map(function (c) { return c.label; });
  if (!base.length) base = DB.DEFAULT_CATEGORIES.map(function (c) { return c.name; });
  return base;
}
function pendingFor(name) { return queue.concat(recent).filter(function (q) { return q.sheetId === S.activeId && q.tab === name; }); }
function figures(name) {
  var d = S.months[name], info = tabInfo(name) || {};
  var pick = function (re) { return d ? (d.summary || []).filter(function (s) { return re.test(s.label); })[0] : null; };
  var inc = pick(/income/i), exp = pick(/expense/i), hand = pick(/hand|balance/i);
  var pend = sum(pendingFor(name));
  var income = inc ? inc.value : info.income, expenses = (exp ? exp.value : (info.expenses || 0)) + pend;
  var inHand = hand ? hand.value - pend : (info.inHand != null ? info.inHand - pend : (income != null ? income - expenses : null));
  var other = d ? sum((d.sections || []).map(function (s) { return { amount: s.total || 0 }; })) : 0;
  return { other: other, totalIncome: (income || 0) + other, income: income, incomeLabel: inc ? inc.label : 'Income', expenses: expenses, inHand: inHand, inHandLabel: hand ? hand.label : 'In hand' };
}

/* ================= ripple / snackbar ================= */
document.addEventListener('pointerdown', function (e) {
  var el = e.target.closest && e.target.closest('.rp'); if (!el || el.disabled) return;
  var r = el.getBoundingClientRect(), size = Math.max(r.width, r.height) * 2;
  var s = document.createElement('span'); s.className = 'ripple';
  s.style.width = s.style.height = size + 'px'; s.style.left = (e.clientX - r.left - size / 2) + 'px'; s.style.top = (e.clientY - r.top - size / 2) + 'px';
  el.appendChild(s); setTimeout(function () { s.remove(); }, 520);
}, { passive: true });
var snackT;
function snack(msg, action, onAction) {
  clearTimeout(snackT);
  // wherever it comes from, a full storage is told the same way, with the place to fix it
  var full = /Your Google storage is full\./.test(msg);
  if (full) { msg = 'Your Google storage is full. Free up some space, then try again.'; action = 'Check storage'; onAction = function () { window.open('https://one.google.com/storage', '_blank', 'noopener'); }; }
  var host = $('snackHost');
  host.innerHTML = '<div class="snack page-level' + (pageStack.length ? '' : ' home') + '" role="status"><div class="body-m">' + esc(msg) + '</div>' + (action ? '<button id="snackAct">' + esc(action) + '</button>' : '') + '</div>';
  if (action) $('snackAct').onclick = function () { host.innerHTML = ''; if (onAction) onAction(); };
  snackT = setTimeout(function () { host.innerHTML = ''; }, full ? 12000 : action ? 6000 : 3200);
}

/* ================= auth-aware calls ================= */
function guard(p) {
  return p.catch(function (e) {
    if (e && e.auth) { reauth(); throw e; }
    throw e;
  });
}
function reauth() {
  var last = store('silentAt') || 0;
  if (Date.now() - last < 60000) { showLogin('Please sign in again.'); return; }
  store('silentAt', Date.now());
  DB.login({ silent: true });
}

/* ================= navigation ================= */
var pageStack = [];
/** Gives every field its visible label as a name, for people who use a screen reader. */
function nameFields(root) {
  Array.prototype.forEach.call(root.querySelectorAll('.field'), function (f) { var i = f.querySelector('input, textarea, select'), l = f.querySelector('label'); if (i && l && !i.getAttribute('aria-label')) i.setAttribute('aria-label', l.textContent); });
}
function pushPage(html, opts) {
  opts = opts || {};
  var el = document.createElement('section');
  el.className = 'page' + (opts.up ? ' up' : '');
  el.innerHTML = html;
  hydrateIcons(el);
  $('pages').appendChild(el);
  pageStack.push({ el: el, name: opts.name, onClose: opts.onClose });
  $('snackHost').innerHTML = '';
  Array.prototype.forEach.call(el.querySelectorAll('[data-back]'), function (b) { b.onclick = leavePage; });
  nameFields(el);
  Array.prototype.forEach.call(el.querySelectorAll('.scroller'), function (sc) {
    var bar = el.querySelector('.appbar');
    if (bar) sc.addEventListener('scroll', function () { bar.classList.toggle('lifted', sc.scrollTop > 4); }, { passive: true });
  });
  return el;
}
/** Back or close, as the person asked for it: checks first when something typed would be lost. */
function leavePage() {
  var p = pageStack[pageStack.length - 1];
  if (p && p.guard && p.guard()) { dialog('Discard your changes?', 'What you typed hasn’t been saved.', [{ label: 'Keep editing' }, { label: 'Discard', danger: true, run: popPage }]); return; }
  popPage();
}
function popPage() {
  var p = pageStack.pop(); if (!p) return;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  p.el.classList.add('out');
  setTimeout(function () { p.el.remove(); }, 200);
  if (p.onClose) p.onClose();
}
function popAll() { while (pageStack.length) { var p = pageStack.pop(); p.el.remove(); } }
function findPage(name) { for (var i = pageStack.length - 1; i >= 0; i--) if (pageStack[i].name === name) return pageStack[i]; return null; }
function closeOverlay() {
  var o = $('overlay');
  var live = Array.prototype.filter.call(o.children, function (n) { return !n.classList.contains('out') && n.style.pointerEvents !== 'none'; });
  if (!live.length) return false;
  var d = o.querySelector('.drawer');
  if (d) {
    var sc = o.querySelector('.drawer-scrim'), nodes = [d, sc];
    d.classList.add('out'); sc.style.transition = 'opacity .18s'; sc.style.opacity = 0; sc.style.pointerEvents = 'none'; d.style.pointerEvents = 'none';
    setTimeout(function () { nodes.forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); }); }, 190);
  } else o.innerHTML = '';
  return true;
}
window.__onBack = function () {
  if ($('lock')) return false;
  if (window.HisaabCheer.now) { window.HisaabCheer.now.leave(); return true; }
  if ($('whyFlow')) { $('whyFlow').remove(); return true; }
  if (closeOverlay()) return true;
  if (pageStack.length) { leavePage(); return true; }
  if (window.HisaabAsk.close) { window.HisaabAsk.close(); return true; }
  return false;
};
window.addEventListener('keydown', function (e) { if (e.key === 'Escape') window.__onBack(); });
// Browser/Android back button for the installed web app
history.replaceState({ root: true }, '');
history.pushState({ app: true }, '');
window.addEventListener('popstate', function () {
  if (window.__onBack()) history.pushState({ app: true }, '');
});
document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'visible' && S.user && S.activeId) {
    var d = S.months[currentName()];
    if (!S.loading && (!d || Date.now() - (d.fetchedAt || 0) > 60000)) loadActive(); else flushQueue();
  }
});

/* pull to refresh */
function pullToRefresh(sc, ptr, action) {
  var startY = null, dist = 0, busy = false;
  sc.addEventListener('touchstart', function (e) { if (sc.scrollTop <= 0 && !busy) { startY = e.touches[0].clientY; dist = 0; ptr.style.transition = 'none'; } }, { passive: true });
  sc.addEventListener('touchmove', function (e) {
    if (startY == null) return;
    dist = Math.max(0, e.touches[0].clientY - startY);
    if (dist > 0 && sc.scrollTop <= 0) { var d = Math.min(dist * 0.5, 90); ptr.style.transform = 'translateY(' + (d - 60) + 'px) rotate(' + (d * 4) + 'deg)'; ptr.style.opacity = Math.min(1, d / 50); }
  }, { passive: true });
  sc.addEventListener('touchend', function () {
    if (startY == null) return; startY = null;
    ptr.style.transition = 'transform .2s, opacity .2s';
    if (dist * 0.5 > 60) {
      busy = true; haptic(); ptr.classList.add('spin'); ptr.style.transform = 'translateY(12px)';
      Promise.resolve(action()).catch(function () {}).then(function () { busy = false; ptr.classList.remove('spin'); ptr.style.transform = 'translateY(-60px)'; ptr.style.opacity = 0; });
    } else { ptr.style.transform = 'translateY(-60px)'; ptr.style.opacity = 0; }
  });
}

/* ================= boot: splash → intro → login → app ================= */
var splashShownAt = Date.now();
function hideSplash() {
  var left = Math.max(0, 450 - (Date.now() - splashShownAt));
  return wait(left).then(function () { $('splash').classList.add('gone'); });
}
var chosen = null;                         // {pick, picked} right after Google's file chooser
function boot() {
  applyTheme();
  var r = DB.handleRedirect();
  var inv = /[?&]sheet=([A-Za-z0-9_-]{20,})/.exec(location.search);   // a link sent by someone who shared their sheet
  if (inv) { store('invite', inv[1]); history.replaceState(null, '', location.pathname); }
  if (store('lock') && !PH.stillOpen(!!r)) { hideSplash(); showLock().then(function () { begin(r); }); return; }
  if (store('lock')) PH.markOpen();
  begin(r);
}
function begin(r) {
  var auth = DB.getAuth();
  if (r && r.pick) { chosen = { pick: r.pick, picked: r.picked || [] }; if (r.error && DB.tokenValid()) r = null; }
  if (auth && auth.token && DB.broadToken()) { auth.exp = 0; DB.setAuth(auth); store('narrowing', true); } // signed in before 2.5: ask again, for less
  if (r && r.error) {
    var silentFail = /interaction_required|login_required|consent_required|account_selection_required/.test(r.error);
    hideSplash(); showLogin(!silentFail ? 'Sign-in was cancelled or failed (' + r.error + ').' : store('narrowing') ? 'Hisaab now asks Google for less: only the sheets you use with it, not your whole Drive. Please sign in once more.' : ''); return;
  }
  if (r && r.ok) { store('silentAt', null); store('narrowing', null); if (r.missingScopes.length) { hideSplash(); showLogin('Hisaab needs your permission to keep its own sheet in your Google Drive. Please allow it.', true); return; } }
  if (!store('introDone') && !(auth && auth.token)) { hideSplash(); showIntro(); return; }
  if (!auth || !auth.token) { hideSplash(); showLogin(); return; }
  if (!DB.tokenValid()) {
    if (!navigator.onLine) { startApp(true); return; }
    if (Date.now() - (store('silentAt') || 0) < 60000) { hideSplash(); showLogin(); return; }
    store('silentAt', Date.now()); DB.login({ silent: true }); return;
  }
  startApp();
}

/* ---- lock: the phone's fingerprint, face or screen-lock check before anything is shown ---- */
var lockDone = null;
function coverUp() {
  if ($('lock')) return;
  var el = document.createElement('section'); el.id = 'lock'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Hisaab is locked');
  el.innerHTML = '<div class="login"><div class="logo">' + LOGO + '</div><h1>Hisaab</h1><div data-lk></div></div>';
  document.body.appendChild(el); $('app').inert = true;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
}
function uncover() { var el = $('lock'); if (el) el.remove(); $('app').inert = false; }
/** Covers the app until the phone confirms its owner. Resolves once unlocked. */
function showLock() {
  coverUp(); PH.forget();
  var box = $('lock').querySelector('[data-lk]'), busy = false;
  return new Promise(function (ok) {
    lockDone = ok;
    function ask() {
      if (busy) return; busy = true;
      PH.verify(store('lock')).then(function () { busy = false; haptic(); lockDone = null; PH.markOpen(); uncover(); ok(); }, function () { busy = false; draw('Not unlocked. Try again.'); });
    }
    function draw(msg) {
      if (!$('lock')) return;
      box.innerHTML = '<p>Use your fingerprint, face or screen lock to open Hisaab.</p><button class="btn filled rp" id="lkGo" style="margin-top:20px">' + ic('lock') + 'Unlock</button>' + (msg ? '<div class="body-m muted" style="margin-top:12px" role="status">' + msg + '</div>' : '') + '<div style="margin-top:28px"><button class="textbtn rp label-l" id="lkOut">Can’t unlock?</button></div>';
      $('lkGo').onclick = ask;
      $('lkOut').onclick = function () {
        var n = (store('queue') || []).length;
        box.innerHTML = '<p><b>Sign out and start again?</b><br>This turns the lock off. Your synced expenses stay in your Google Sheet, and you’ll sign in with Google again.' + (n ? '<br><br><b>' + n + ' unsynced entr' + (n > 1 ? 'ies' : 'y') + ' on this phone will be lost.</b>' : '') + '</p><div class="actions-row" style="padding:16px 0 0;justify-content:center"><button class="btn tonal rp" id="lkBack">Go back</button><button class="btn danger rp" id="lkYes">Sign out</button></div>';
        $('lkBack').onclick = function () { draw(); }; $('lkYes').onclick = signOut;
      };
    }
    draw(); ask();
  });
}
document.addEventListener('visibilitychange', function () {
  if (!store('lock') || lockDone) return;
  if (document.visibilityState === 'hidden') { PH.markOpen(); coverUp(); }           // also hides the amounts in the list of recent apps
  else if ($('lock')) { if (PH.stillOpen()) { PH.markOpen(); uncover(); } else showLock(); }
});
window.addEventListener('pagehide', function () { if (store('lock') && !lockDone) PH.markOpen(); });
function toggleLock() {
  var on = store('lock');
  if (on) { PH.verify(on).then(function () { store('lock', null); PH.forget(); haptic(); snack('Lock turned off'); }, function () { snack('The lock is still on'); }); return; }
  PH.lockReady().then(function (yes) {
    if (!yes) { dialog('No screen lock found', 'Set up a fingerprint, face or screen lock in your phone’s settings first, then turn this on. It isn’t available in every browser.', [{ label: 'OK' }]); return; }
    PH.enroll(S.user && S.user.email).then(function (rec) { store('lock', rec); PH.markOpen(); haptic(); snack('Lock is on. Hisaab will ask each time you open it.'); }, function () { snack('The lock wasn’t turned on'); });
  });
}
function signOut() {
  DB.logout();
  ['sheets', 'active', 'queue', 'seenRequests', 'silentAt', 'country', 'invite', 'narrowing', 'lock', 'remind', 'remindAsked', 'ownLater'].forEach(function (k) { store(k, null); });
  S.sheets.forEach(function (s) { store('cache.' + s.id, null); });
  PH.forget(); PH.remindOff().then(function () { location.reload(); });
}

function showIntro() {
  var slides = [
    { img: null, title: 'Welcome to Hisaab', text: 'Your household expenses, kept simple. Everything you record goes straight into your own Google Sheet.' },
    { img: 'img/welcome-home.jpg', title: 'Your month at a glance', text: 'See what’s in hand, what you’ve spent and your latest entries the moment you open the app.' },
    { img: 'img/welcome-add.jpg', title: 'Add an expense in seconds', text: 'Pick a category, type the amount, add a note. Works offline too and syncs when you’re back online.' },
    { img: 'img/welcome-month.jpg', title: 'Every month, every category', text: 'Browse any month’s daily expenses and category review, start a new month with one tap.' },
    { img: 'img/welcome-share.jpg', title: 'Share with family', text: 'Give your partner or a relative view or edit access. You both see the same expenses on your own phones.' }
  ];
  var el = document.createElement('section'); el.className = 'flow'; el.id = 'intro';
  el.innerHTML = '<div class="intro-top"><button class="langlink" id="introLang" translate="no" lang="' + (LANG.ur ? 'en' : 'ur') + '">' + (LANG.ur ? 'English' : 'اردو') + '</button><button class="textbtn rp label-l" id="introSkip">Skip intro</button></div>' +
    '<div class="slides" id="slides">' + slides.map(function (s) {
      return '<div class="slide"><div class="shot">' + (s.img ? '<img src="' + (LANG.ur ? s.img.replace('.jpg', '-ur.jpg') : s.img) + '" alt="">' : '<div class="logo">' + LOGO + '</div>') + '</div><h2>' + esc(s.title) + '</h2><p>' + esc(s.text) + '</p></div>';
    }).join('') + '</div>' +
    '<div class="intro-foot"><div class="pager" id="pager">' + slides.map(function (s, i) { return '<i' + (i ? '' : ' class="on"') + '></i>'; }).join('') + '</div>' +
    '<button class="btn filled rp" id="introNext">Next ' + ic('arrowR') + '</button></div>';
  document.body.appendChild(el);
  var sl = $('slides'), idx = 0;
  function sync() {
    idx = Math.round(Math.abs(sl.scrollLeft) / sl.clientWidth);
    Array.prototype.forEach.call($('pager').children, function (d, i) { d.classList.toggle('on', i === idx); });
    $('introNext').innerHTML = idx === slides.length - 1 ? 'Get started' : 'Next ' + ic('arrowR');
  }
  sl.addEventListener('scroll', function () { clearTimeout(sl._t); sl._t = setTimeout(sync, 60); }, { passive: true });
  function done() { store('introDone', true); el.remove(); showLogin(); }
  $('introSkip').onclick = done; $('introLang').onclick = switchLanguage;
  $('introNext').onclick = function () { if (idx >= slides.length - 1) return done(); sl.scrollTo({ left: (LANG.ur ? -1 : 1) * (idx + 1) * sl.clientWidth, behavior: 'smooth' }); };
}

function showLogin(msg, consent) {
  var old = $('loginFlow'); if (old) old.remove();
  var el = document.createElement('section'); el.className = 'flow'; el.id = 'loginFlow';
  el.innerHTML = '<div class="login"><div class="logo">' + LOGO + '</div><h1>Hisaab</h1>' +
    '<p>Sign in with Google. Hisaab keeps your expenses in a Google Sheet in <b>your own</b> Google Drive — only you and the people you share with can see it.</p>' +
    '<button class="gbtn rp" id="gSignIn">' + GOOGLE_G + 'Continue with Google</button><button class="textbtn rp label-l" id="whyBtn" style="margin-top:8px">Why is sign-in required?</button>' +
    (msg ? '<div class="err"' + (/asks Google for less/.test(msg) ? ' style="color:inherit"' : '') + '>' + esc(msg) + '</div>' : '') +
    '<div class="fine"><a href="about.html" style="color:inherit">About Hisaab</a> &nbsp;·&nbsp; <a href="privacy.html" style="color:inherit">Privacy</a> &nbsp;·&nbsp; <button class="langlink" id="loginLang" translate="no" lang="' + (LANG.ur ? 'en' : 'ur') + '">' + (LANG.ur ? 'English' : 'اردو') + '</button></div></div>';
  document.body.appendChild(el);
  $('gSignIn').onclick = function () { haptic(); DB.login({ consent: !!consent }); };
  $('loginLang').onclick = switchLanguage;
  $('whyBtn').onclick = function () { haptic(); showWhy(consent); };
}
function showWhy(consent) {
  var el = document.createElement('section'); el.className = 'flow'; el.id = 'whyFlow';
  var li = function (icon, t, x) { return '<div class="why-li"><div class="avatar">' + ic(icon) + '</div><div><div class="title-m">' + t + '</div><div class="body-m muted">' + x + '</div></div></div>'; };
  el.innerHTML = '<header class="appbar"><button class="iconbtn rp on-surface" id="whyX" aria-label="Back">' + ic('back') + '</button><div class="title title-l" style="padding-inline-start:4px">Why sign in?</div></header>' +
    '<div class="scroller"><div class="why"><p class="body-l">Hisaab has no server or database of its own, so your entries need somewhere to live. That place is a Google Sheet in <b>your own Google account</b>. Signing in lets Hisaab save them there.</p>' +
    li('sheet', 'Saved in your Google Sheet', 'Every entry goes straight from your phone to your own Google account.') +
    li('lock', 'Your data stays with you', 'Only you and the people you share your sheet with can see it.') +
    li('eye', 'Hisaab doesn’t collect your information', 'No ads and no tracking. We only receive something if you write to us through Contact us.') +
    li('check', 'Only the sheets you use here', 'Hisaab can open the sheets it makes or you choose for it, never the rest of your Google Drive.') +
    '</div></div><div class="page-foot" style="text-align:center"><button class="gbtn rp" id="whyGo" style="margin-top:0">' + GOOGLE_G + 'Continue with Google</button><div style="margin-top:8px"><a class="body-s muted" href="privacy.html">Read the privacy policy</a></div></div>';
  document.body.appendChild(el);
  $('whyX').onclick = function () { el.remove(); };
  $('whyGo').onclick = function () { haptic(); DB.login({ consent: !!consent }); };
}

function startApp(offline) {
  PH.remindReady().then(function (ok) { S.remindOk = ok; var r = store('remind'); if (ok && r && r.on) { if (PH.allowed()) PH.writeNote(r); } if (ok) renderHome(); });
  var a = DB.getAuth() || {};
  S.user = { email: a.email, name: a.name, picture: a.picture };
  loadCache();
  hideSplash();
  renderHome();
  if (offline) { S.error = 'You’re offline — showing saved data.'; renderHome(); return; }
  var who = a.check ? guard(DB.who()).then(checkAccount) : a.email ? Promise.resolve(S.user) : guard(DB.me());
  who.then(function (u) {
    S.user = u;
    if (S.activeId) return null;
    return guard(DB.findOwnSheet()).then(function (f) {
      if (f) { addSheetFromFile(f, 'owner'); S.activeId = f.id; saveSheets(); loadCache(); }
    });
  }).then(function () {
    renderHome();
    if (S.activeId) loadActive(); else { useCurrency(); renderHome(); if (!store('country') && !store('invite') && !chosen) askCountry(); }
    if (chosen) afterChoosing(); else if (store('invite')) openInvite(store('invite'));
    checkRequests();
    refreshOwnerInfo();
  }).catch(function (e) { if (!e.auth && !e.other) { S.error = e.message; renderHome(); } });
}
/** The chooser lets people switch Google accounts. Nothing may be read or sent with a different one. */
function checkAccount(u) {
  var a = DB.getAuth() || {};
  if (a.email && String(u.email).toLowerCase() !== String(a.email).toLowerCase()) {
    a.token = null; a.check = null; DB.setAuth(a);
    showLogin('That was ' + u.email + '. Hisaab on this phone uses ' + a.email + '. Please sign in with that account.');
    var e = new Error('Other account'); e.other = true; throw e;
  }
  if (!a.email) { a.email = u.email; a.name = u.name; a.picture = u.picture; }
  a.check = null; DB.setAuth(a);
  return { email: a.email, name: a.name, picture: a.picture };
}

/* ---- sheets from outside Hisaab: Google's chooser, and links from people who share ---- */
function choose(why, id) {
  if (!navigator.onLine) { snack('You’re offline. Try again when you’re connected.'); return; }
  haptic(); DB.pickSheet({ why: why, id: id || null });
}
function afterChoosing() {
  var c = chosen, id = c.picked[0]; chosen = null;
  if (!id) { snack('No sheet was chosen'); if (c.pick.why === 'shared' && c.pick.id) openInvite(c.pick.id); return; }
  if (c.pick.why === 'locked' && id !== c.pick.id) {
    var w = S.sheets.filter(function (s) { return s.id === c.pick.id; })[0];
    snack('That’s a different sheet. Please choose “' + (w ? w.name : 'your expenses sheet') + '”.'); return;
  }
  guard(DB.fileInfo(id)).then(openFile).catch(function (e) {
    if (e.auth) return;
    snack(e.status === 404 || e.status === 403 ? 'Google didn’t give Hisaab that sheet. Please choose it with ' + (S.user.email || 'this account') + '.' : 'Couldn’t open it: ' + e.message);
  });
}
/** Opens a sheet Hisaab may read: the user's own, or one shared with them. */
function openFile(f) {
  var mine = (f.owners || []).some(function (o) { return o.me; }), known = S.sheets.some(function (s) { return s.id === f.id; });
  if (store('invite') === f.id) store('invite', null);
  if (S.invite === f.id) S.invite = null;
  if (known) { if (f.id === S.activeId) return loadActive(); switchSheet(f.id); return; }
  if (mine) {
    var own = S.sheets.filter(function (s) { return s.role === 'owner'; })[0];
    if (own) { renderHome(); snack('“' + f.name + '” is your own sheet, and you already use “' + own.name + '”.'); return; }
    return connectSheet(f.id);
  }
  return guard(DB.tabs(f.id)).then(function (t) {
    if (!t.months.length && !t.meta.sheets.some(function (s) { return s.properties.title === '_Hisaab'; })) { renderHome(); snack('“' + f.name + '” isn’t a Hisaab expenses sheet.'); return; }
    addSheetFromFile(f, f.capabilities && f.capabilities.canEdit ? 'edit' : 'view'); switchSheet(f.id); checkRequests();
  });
}
function openInvite(id) {
  if (S.sheets.some(function (s) { return s.id === id; })) { store('invite', null); switchSheet(id); return; }
  guard(DB.fileInfo(id)).then(openFile).catch(function (e) { if (e.status === 404 || e.status === 403) { S.invite = id; renderHome(); } });
}
/** The card on Home that sends people to Google's chooser, when one is needed. */
function chooseCard(a) {
  var card = function (icon, title, text, btns) { return '<div class="suggest" style="margin:0 16px 12px"><div class="row" style="align-items:flex-start">' + ic(icon) + '<div class="txt" style="flex:1"><div class="title-s">' + title + '</div><div class="body-m muted" style="margin-top:4px">' + text + '</div></div></div><div class="actions-row" style="padding:12px 0 0">' + btns + '</div></div>'; };
  if (a && S.locked === a.id) return card('lock', 'Confirm ' + (a.role === 'owner' ? 'your' : esc(firstName(a.ownerName)) + '’s') + ' expenses sheet',
    'Hisaab now opens only the Google Sheets you choose for it. Choose “' + esc(a.name) + '” once and everything continues as before.' + (a.role === 'owner' ? '' : ' If it isn’t in the list, ' + esc(firstName(a.ownerName)) + ' may have stopped sharing it.'),
    '<button class="btn filled rp" id="lockChoose">' + ic('sheet') + 'Choose sheet</button><button class="textbtn rp label-l" id="lockRemove">Remove</button>');
  if (S.invite) return card('users', 'Someone shared their expenses with you', 'Google will show you the sheet. Select it once to let Hisaab open it.',
    '<button class="btn filled rp" id="invChoose">' + ic('sheet') + 'Open shared sheet</button><button class="textbtn rp label-l" id="invDrop">Not now</button>');
  if (!a && S.user && S.user.email) return card('sheet', 'Already have an expenses sheet?', 'If you’ve used Hisaab before or keep your expenses in Google Sheets, choose that sheet. Otherwise create your first month below.',
    '<button class="btn tonal rp" id="ownChoose">' + ic('link') + 'Choose from Google Drive</button>');
  if (canStartOwn() && !store('ownLater')) return card('sheet', 'Want your own expenses too?', 'Start your own sheet, separate from ' + esc(firstName(a.ownerName)) + '’s. You can switch between them in the menu.',
    '<button class="btn tonal rp" id="ownStart">' + ic('newMonth') + 'Start my own</button><button class="textbtn rp label-l" id="ownLater">Not now</button>');
  return '';
}
function dropLocked() {
  var a = active(); if (!a) return;
  var n = queue.filter(function (q) { return q.sheetId === a.id; }).length;
  dialog('Remove this sheet?', '“' + esc(a.name) + '” is removed from this phone. The sheet itself stays in Google Drive.' + (n ? '<br><br><b>' + n + ' unsynced entr' + (n > 1 ? 'ies' : 'y') + ' for it will be lost.</b>' : ''), [{ label: 'Cancel' }, { label: 'Remove', danger: true, run: function () {
    queue = queue.filter(function (q) { return q.sheetId !== a.id; }); store('queue', queue); S.locked = null; removeSheet(a.id);
  } }]);
}
function addSheetFromFile(f, role) {
  var o = (f.owners || [])[0] || {};
  var rec = { id: f.id, name: f.name, ownerName: o.displayName || o.emailAddress || 'Unknown', ownerEmail: o.emailAddress || '', ownerPhoto: o.photoLink || '', role: role };
  var i = S.sheets.map(function (s) { return s.id; }).indexOf(f.id);
  if (i >= 0) S.sheets[i] = Object.assign(S.sheets[i], rec); else S.sheets.push(rec);
  saveSheets();
  return rec;
}
function refreshOwnerInfo() {
  var a = active(); if (!a) return;
  guard(DB.fileInfo(a.id)).then(function (f) {
    var role = (f.owners || []).some(function (o) { return o.me; }) ? 'owner' : (f.capabilities && f.capabilities.canEdit ? 'edit' : 'view');
    addSheetFromFile(f, role); renderHome();
  }).catch(function (e) {
    if (e.status === 404 || e.status === 403) lockSheet(a.id);
  });
}
/** Google answers "not found" both for a sheet that isn't shared any more and for one not chosen yet, so nothing on the phone is thrown away. */
function lockSheet(id) { if (id !== S.activeId || S.locked === id) return; S.locked = id; S.error = null; S.loading = false; renderHome(); }
function removeSheet(id) {
  S.sheets = S.sheets.filter(function (s) { return s.id !== id; });
  store('cache.' + id, null);
  if (S.activeId === id) { var own = S.sheets.filter(function (s) { return s.role === 'owner'; })[0] || S.sheets[0]; S.activeId = own ? own.id : null; }
  saveSheets(); loadCache(); renderHome(); if (S.activeId) loadActive();
}

/* ================= data loading ================= */
function acceptMonth(d) {
  // An entry already in the sheet is no longer waiting, even if the reply to sending it never arrived.
  var refs = {}; (d.entries || []).forEach(function (e) { if (e.ref) refs[e.ref] = 1; });
  var n = queue.length; queue = queue.filter(function (q) { return !(q.sheetId === S.activeId && refs[q.id]); });
  if (queue.length !== n) store('queue', queue);
  recent = recent.filter(function (r) { return !(r.sheetId === S.activeId && refs[r.id]); });
  recent = recent.filter(function (r) {
    if (r.sheetId !== S.activeId || r.tab !== d.tab) return true;
    return Date.now() - r.sentAt < 180000 && !(d.entries || []).some(function (e) { return e.category === r.category && Number(e.amount) === Number(r.amount) && e.date === r.date; });
  });
  // the month list shows the same figures as the month itself
  var info = tabInfo(d.tab); if (info && !d.isSummary) d.summary.forEach(function (x) { if (/income/i.test(x.label)) info.income = x.value; else if (/expense/i.test(x.label)) info.expenses = x.value; else if (/hand|balance/i.test(x.label)) info.inHand = x.value; });
  d.viewedAt = Date.now(); if (!d.isSummary) noteSpending(d.entries || []);
  S.months[d.tab] = d;
}
var loadSeq = 0;
function loadActive() {
  if (!S.activeId) { renderHome(); return Promise.resolve(); }
  var id = S.activeId, seq = ++loadSeq;
  S.loading = true; S.error = null; renderHome();
  return guard(DB.tabs(id)).then(function (t) {
    if (seq !== loadSeq || id !== S.activeId) return;
    S.t = t; S.locked = null;
    var cur = tabInfo(t.current);
    return Promise.all([
      cur ? guard(DB.month(id, cur)).then(acceptMonth) : null,
      guard(DB.sheetSettings(id, t)).then(function (c) { if (seq !== loadSeq || id !== S.activeId) return; S.cats = c.cats; S.country = c.country; useCurrency(); fillCatList(); })
    ]);
  }).then(function () {
    if (seq !== loadSeq) return;
    S.loading = false; saveCache(); renderHome(); refreshOpenPages();
    flushQueue(); cleanTrash(); settleCountry();
  }).catch(function (e) {
    if (seq !== loadSeq) return;
    S.loading = false; if (e.status === 404 || e.status === 403) { lockSheet(id); renderHome(); return; }
    if (!e.auth) S.error = e.message; renderHome();
  });
}
var monthLoads = {};
function loadMonth(name) {
  var id = S.activeId, k = id + '|' + name;
  if (monthLoads[k]) return monthLoads[k];
  var info = tabInfo(name); if (!info) return Promise.resolve();
  var p = guard(DB.month(id, info)).then(function (d) { delete monthLoads[k]; if (id !== S.activeId) return; acceptMonth(d); saveCache(); refreshOpenMonth(name); if (name === currentName()) renderHome(); })
    .catch(function (e) { delete monthLoads[k]; refreshOpenMonth(name, e.auth ? null : e.message); });
  monthLoads[k] = p; return p;
}
function checkRequests() {
  return guard(DB.sharedWithMe()).then(function (files) {
    S.requests = files; S.reqError = null; renderHome();
    var p = findPage('requests'); if (p) renderRequests(p.el);
  }).catch(function (e) {
    S.reqError = e && !e.auth ? e.message : null;
    var p = findPage('requests'); if (p) renderRequests(p.el);
  });
}
function newRequestCount() {
  var seen = store('seenRequests') || [];
  return S.requests.filter(function (f) { return !S.sheets.some(function (s) { return s.id === f.id; }) && seen.indexOf(f.id) < 0; }).length;
}

var flushing = false;
/** The month an unsynced entry belongs to: the same tab (even if renamed), else the same name, else the only tab for that month. */
function monthForQueued(q) {
  var ms = S.t ? S.t.months : [];
  var hit = q.tabId != null && ms.filter(function (m) { return m.sheetId === q.tabId; })[0] || ms.filter(function (m) { return m.name === q.tab; })[0];
  if (hit) return hit;
  var key = DB.monthKey(q.tab), same = key ? ms.filter(function (m) { return m.key === key; }) : [];
  return same.length === 1 ? same[0] : null;
}
/** Points waiting entries at their month's current name. Returns the ones whose month is gone: they stay on the phone until the user decides. */
function placeQueue() {
  if (!S.t) return [];
  var changed = false, lost = [];
  queue.forEach(function (q) {
    if (q.sheetId !== S.activeId) return;
    var m = monthForQueued(q);
    if (!m) { lost.push(q); return; }
    if (q.tab !== m.name || q.tabId !== m.sheetId) { q.tab = m.name; q.tabId = m.sheetId; changed = true; }
  });
  if (changed) store('queue', queue);
  return lost;
}
var staleFix = 0;
/** Only one open copy of Hisaab on this phone sends at a time (the app and a browser tab share the same waiting list). */
function sendOne(sid, item) {
  var go = function () {
    if (!(store('queue') || []).some(function (q) { return q.id === item.id; })) return { gone: true };
    return DB.addEntry(sid, tabInfo(item.tab), item);
  };
  return navigator.locks && navigator.locks.request ? navigator.locks.request('hisaab-send', go) : Promise.resolve().then(go);
}
function flushQueue(manual) {
  if (flushing || !S.t || S.locked === S.activeId) return Promise.resolve();
  queue = store('queue') || [];
  var lost = placeQueue();
  var mine = queue.filter(function (q) { return q.sheetId === S.activeId && lost.indexOf(q) < 0; });
  if (!mine.length) return Promise.resolve();
  flushing = true;
  var item = mine[0], sid = S.activeId;
  return guard(sendOne(sid, item)).then(function (res) {
    queue = (store('queue') || []).filter(function (q) { return q.id !== item.id; }); store('queue', queue);
    if (!res.gone) recent.push(Object.assign({}, item, { row: res.row, sentAt: Date.now() }));
    flushing = false;
    var left = placeQueue();
    if (queue.some(function (q) { return q.sheetId === S.activeId && left.indexOf(q) < 0; })) return flushQueue(manual);
    renderHome(); refreshOpenMonth(item.tab);
    setTimeout(function () { loadMonth(item.tab); }, 1500);
  }).catch(function (e) {
    flushing = false; renderHome();
    // The month may have been renamed or deleted since this phone last looked: read the list of months again, which also retries.
    if (e.status === 400 && sid === S.activeId && Date.now() - staleFix > 30000) { staleFix = Date.now(); return loadActive(); }
    if (!e.auth && (manual || !e.offline)) snack('Not synced yet: ' + e.message, 'Retry', function () { flushQueue(true); });
  });
}
/** Ask where an entry should go when its month is no longer in the sheet. */
function openLost() {
  var lost = placeQueue(), q = lost[0];
  if (!q) { renderHome(); return; }
  var months = S.t.months.filter(function (m) { return m.key; }).slice(0, 12), pick = null;
  dialog('Where should this entry go?', '<div class="body-m" style="padding:0 24px 12px">' + entryLine(q) + '<br><br>Its month “' + esc(q.tab) + '” is no longer in your sheet.' + (lost.length > 1 ? ' ' + (lost.length - 1) + ' more to check after this.' : '') + '</div>' +
    months.map(function (m) { return '<button class="radio-li rp body-l" data-m="' + esc(m.name) + '"><span class="radio"></span><span>' + esc(m.name) + '</span></button>'; }).join(''),
    [{ label: 'Not now' }, { label: 'Delete', danger: true, run: function () {
      dialog('Delete this entry?', entryLine(q) + '<br><br>It was never synced, so it can’t go to the trash. This deletes it for good.', [{ label: 'Cancel', run: openLost }, { label: 'Delete', danger: true, run: function () {
        queue = queue.filter(function (x) { return x.id !== q.id; }); store('queue', queue); snack('Entry deleted'); renderHome(); if (lost.length > 1) openLost();
      } }]);
    } }, { label: 'Move', keep: true, run: function () {
      if (!pick) { snack('Choose a month first'); return; }
      var m = tabInfo(pick); q.tab = m.name; q.tabId = m.sheetId; store('queue', queue);
      closeOverlay(); snack(money(q.amount) + ' moved to ' + m.name); renderHome(); refreshOpenMonth(m.name); flushQueue(true);
      if (lost.length > 1) openLost();
    } }], { list: true, noPad: true });
  Array.prototype.forEach.call($('overlay').querySelectorAll('[data-m]'), function (b) { b.onclick = function () { pick = b.getAttribute('data-m'); Array.prototype.forEach.call($('overlay').querySelectorAll('[data-m]'), function (x) { x.classList.toggle('on', x === b); }); }; });
}

/* ================= HOME ================= */
pullToRefresh($('homeScroll'), $('ptr-home'), function () { return Promise.all([loadActive(), checkRequests()]); });
$('homeScroll').addEventListener('scroll', function () { $('homeBar').classList.toggle('lifted', $('homeScroll').scrollTop > 4); }, { passive: true });
$('homeRefresh').onclick = function () { loadActive(); checkRequests(); };
$('homeInsights').onclick = function () { openStory(null); };
/** period: nothing for all time, or { m: [from, to] } to open on those months. */
function openStory(period) {
  if (!S.activeId || !S.t) { snack(S.loading ? 'Still loading your sheet — try again in a moment' : 'Connect or create a sheet first'); return; }
  haptic();
  var id = S.activeId;
  window.HisaabInsights.open({
    pushPage: pushPage, esc: esc, money: money, ic: ic, cic: cic, catIcon: catIcon, haptic: haptic, now: nowKey, today: today, sym: CUR.sym, dec: CUR.dec, dialog: dialog, closeOverlay: closeOverlay, period: period,
    cats: function () { return categoryNames(currentName()); },
    fetch: function () { return guard(DB.tabs(id)).then(function (t) { return guard(DB.allEntries(id, t)); }); }
  });
}
/** After a new month is made: offer the charts of the month before it, if anything was spent in it. */
function offerStory(newKey) {
  var m = S.t && S.t.months.filter(function (x) { return x.key && x.key < newKey; }).sort(function (a, b) { return b.key - a.key; })[0];
  if (!m || !(Number(m.expenses) > 0) || $('overlay').children.length) return;
  dialog('Your ' + MONTHS[m.key % 100 - 1] + ' summary is ready', 'See where your money went in ' + esc(m.name) + ', with charts.', [{ label: 'Skip' }, { label: 'Check it out', run: function () { openStory({ m: [m.key, m.key] }); } }]);
}
$('homeSearch').onclick = function () {
  if (!S.activeId || !S.t || S.locked === S.activeId) { snack(S.loading ? 'Still loading your sheet — try again in a moment' : S.locked ? 'Confirm your sheet first' : 'Connect or create a sheet first'); return; }
  haptic();
  var id = S.activeId;
  window.HisaabSearch.open({
    pushPage: pushPage, esc: esc, money: money, ic: ic, haptic: haptic, row: entryRow, cur: function () { return CUR; },
    fetch: function () { return guard(DB.allEntries(id, S.t)); },
    months: function () { return S.t ? S.t.months.map(function (m) { return m.name; }) : []; },
    saved: function () { return Object.keys(S.months).filter(function (n) { return !S.months[n].isSummary; }).map(function (n) { return { name: n, entries: S.months[n].entries || [] }; }); },
    waiting: function () { return queue.filter(function (q) { return q.sheetId === id; }).map(function (q) { return Object.assign({ pending: true, local: true }, q); }); },
    openEntry: function (e) {
      if (e.pending) { openDetail(e); return Promise.resolve(); }
      var same = function () {
        var l = entriesFor(e.tab), eq = function (x) { return x.category === e.category && Number(x.amount) === Number(e.amount) && (x.comment || '') === e.comment && x.date === e.date; };
        return l.filter(function (x) { return x.row === e.row && eq(x); })[0] || l.filter(eq)[0];
      };
      var d = S.months[e.tab], fresh = d && Date.now() - (d.fetchedAt || 0) < 20000;
      return (fresh ? Promise.resolve() : loadMonth(e.tab)).then(function () {
        if (!findPage('search')) return;
        var hit = S.months[e.tab] && same();
        if (hit) openDetail(hit); else snack(S.months[e.tab] ? 'That entry has changed in the sheet' : 'Couldn’t open it. Check your connection.');
      });
    }
  });
};
$('askFab').onclick = function () {
  if (!S.activeId || !S.t) { snack(S.loading ? 'Still loading your sheet — try again in a moment' : 'Connect or create a sheet first'); return; }
  haptic();
  var id = S.activeId;
  window.HisaabAsk.open({
    root: $('home'), fab: $('askFab'), esc: esc, money: money, ic: ic, haptic: haptic, now: nowKey, today: today, cur: CUR,
    cats: function () { return categoryNames(currentName()); },
    pending: function () { return queue.filter(function (q) { return q.sheetId === id; }).map(function (q) { return { tab: q.tab, category: q.category, amount: Number(q.amount), comment: q.comment || '', date: q.date }; }); },
    fetch: function () { return guard(DB.tabs(id)).then(function (t) { return guard(DB.allEntries(id, t)); }); }
  });
};
$('homeMenu').onclick = openDrawer;

function ownerLine() {
  var a = active(), u = S.user || {};
  if (!a) return '<div class="ownerline"><div class="pic">' + (u.picture ? '<img src="' + esc(u.picture) + '" alt="" referrerpolicy="no-referrer">' : esc(initials(u.name))) + '</div><div class="txt"><div class="title-s">' + esc(firstName(u.name) || 'Your') + '’s expenses</div><div class="body-s muted">' + esc(u.email || '') + '</div></div><span class="rolechip">' + ic('star') + 'New</span></div>';
  var mine = a.role === 'owner';
  var role = mine ? '<span class="rolechip">' + ic('account') + 'Owner</span>' : a.role === 'edit' ? '<span class="rolechip">' + ic('edit') + 'Can edit</span>' : '<span class="rolechip view">' + ic('eye') + 'View only</span>';
  var pic = a.ownerPhoto ? '<img src="' + esc(a.ownerPhoto) + '" alt="" referrerpolicy="no-referrer">' : esc(initials(a.ownerName));
  return '<button class="ownerline rp" id="ownerLine" style="width:calc(100% - 32px);text-align:start"><div class="pic">' + pic + '</div><div class="txt"><div class="title-s">' + esc(firstName(a.ownerName)) + '’s expenses</div>' +
    (mine ? '' : '<div class="body-s muted">Owner: ' + esc(a.ownerName) + '</div>') + '</div>' + role + '</button>';
}

function renderHome() {
  $('homeLoading').classList.toggle('hidden', !S.loading);
  var body = $('homeBody'); if (!body) return;
  var a = active(), cur = currentName(), d = cur && S.months[cur];
  var hr = new Date().getHours(), html = '';
  html += '<div class="greet"><div class="body-l muted">' + (hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening') + (S.user && S.user.name ? ', ' + esc(firstName(S.user.name)) : '') + '</div></div>';
  html += ownerLine();
  html += chooseCard(a);
  if (a && S.locked === a.id && (!S.t || a.role !== 'owner')) { /* someone else's expenses stay hidden until Google confirms access */ body.innerHTML = html; bindHome(); return; }
  if (S.error) html += '<div class="banner err" style="margin-top:0;margin-bottom:12px">' + ic('cloudOff') + '<div class="body-m">' + esc(S.error) + '</div><button class="textbtn rp" id="retryBtn" style="color:inherit">Retry</button></div>';
  var lost = placeQueue(), pend = queue.filter(function (q) { return q.sheetId === S.activeId && lost.indexOf(q) < 0; }).length;
  if (lost.length) html += '<div class="banner err" style="margin-top:0;margin-bottom:12px">' + ic('info') + '<div class="body-m">' + (lost.length > 1 ? lost.length + ' entries aren’t saved in your sheet, because their month was removed' : '1 entry isn’t saved in your sheet, because its month was removed') + '</div><button class="textbtn rp" id="lostBtn" style="color:inherit">Fix</button></div>';
  if (pend) html += '<div class="banner" style="margin-top:0;margin-bottom:12px">' + ic('sync') + '<div class="body-m">' + pend + ' entr' + (pend > 1 ? 'ies' : 'y') + ' waiting to sync</div><button class="textbtn rp" id="syncBtn" style="color:inherit">Sync now</button></div>';

  var hasMonth = !!(a && S.t && S.t.months.length);
  if (a && !S.t && S.loading) {
    body.innerHTML = html + '<div style="padding:0 16px"><div class="skeleton" style="height:200px;border-radius:28px"></div>' + [1, 2, 3].map(function () { return '<div class="skeleton" style="height:84px;border-radius:20px;margin-top:12px"></div>'; }).join('') + '</div>';
    bindHome(); return;
  }
  if (hasMonth && d) {
    var f = figures(cur), neg = f.inHand != null && f.inHand < 0, ratio = f.totalIncome ? Math.min(f.expenses / f.totalIncome, 1) : 0;
    html += '<button class="mcard rp' + (neg ? ' neg' : '') + '" id="curCard">' +
      '<div class="top"><span class="chipish label-l">' + ic('cal') + esc(cur) + '</span><span class="label-m" style="opacity:.8">' + ((tabInfo(cur) || {}).key === nowKey() ? 'This month' : 'Latest month') + '</span></div>' +
      '<div class="label-l" style="margin-top:16px;opacity:.85">' + esc(f.inHandLabel) + '</div>' +
      '<div class="display-s num">' + bigMoney(f.inHand != null ? f.inHand : f.expenses) + '</div>' +
      (f.totalIncome ? '<div class="progress" style="background:rgba(127,127,127,.25);margin-top:12px"><i style="width:' + (ratio * 100).toFixed(1) + '%;background:' + (neg ? 'var(--error)' : 'var(--on-primary-container)') + '"></i></div>' : '') +
      '<div class="split"><div><div class="label-m">' + (f.other ? 'Total income' : esc(f.incomeLabel)) + '</div><div class="title-m num">' + (f.income != null || f.other ? bigMoney(f.totalIncome, 15) : '—') + '</div></div>' +
      '<div><div class="label-m">Spent</div><div class="title-m num">' + bigMoney(f.expenses, 15) + '</div></div></div></button>';
  } else if (hasMonth) {
    html += '<div style="padding:0 16px"><div class="skeleton" style="height:200px;border-radius:28px"></div></div>';
  } else {
    html += '<div class="mcard"><div class="top"><span class="chipish label-l">' + ic('cal') + esc(keyName(nowKey())) + '</span></div>' +
      '<div class="title-m" style="margin-top:16px">No month sheet yet</div><div class="body-m" style="opacity:.85;margin-top:4px">' + (a && a.role !== 'owner' ? 'The owner hasn’t created a month yet.' : 'Create this month’s sheet to start recording expenses.') + '</div>' +
      (!a || canEdit() ? '<button class="btn filled rp" id="cardCreate" style="margin-top:16px">' + ic('newMonth') + 'Create ' + esc(keyName(suggestNewMonth(S.t).key)) + '</button>' : '') + '</div>';
  }
  var next = suggestNewMonth(S.t);
  if (hasMonth && canEdit() && next.key > ((tabInfo(cur) || {}).key || 0) && next.key <= nowKey()) {
    html += '<div class="banner" style="margin-top:12px">' + ic('info') + '<div class="body-m">It’s ' + MONTHS[nowKey() % 100 - 1] + ' — entries still go to ' + esc(cur) + ' until you create ' + esc(keyName(next.key)) + '.</div><button class="textbtn rp" id="dueCreate" style="color:inherit">Create</button></div>';
  }
  var addOk = hasMonth && canEdit(), createOk = !a || canEdit();
  if (addOk && S.remindOk && !store('remindAsked') && !store('remind')) html += '<div class="banner" style="margin-top:12px;flex-wrap:wrap">' + ic('bell') + '<div class="body-m" style="flex:1 1 200px">Want a reminder if nothing is added for 5 days?</div><div class="nudge"><button class="textbtn rp" id="remNo" style="color:inherit">No thanks</button><button class="textbtn rp" id="remYes" style="color:inherit">Turn on</button></div></div>';
  var tile = function (id, icon, label, ok) { return '<button class="qa rp" id="' + id + '"' + (ok ? '' : ' disabled') + '><span class="aic">' + icon + '</span><span class="label-l">' + label + '</span></button>'; };
  html += '<div class="quick">' + (hasMonth ? tile('actIncome', cic('cash'), 'Other income', addOk) : '') + tile('actView', ic('calDay'), 'All months', true) + tile('actCreate', ic('newMonth'), 'New month', createOk) + '</div>';
  var catOk = a && canEdit();
  var catHtml = '<div class="section-h"><div class="title-s">Categories</div>' + (S.cats.length ? '<button class="textbtn rp label-l catcount" id="catList" aria-haspopup="dialog">' + S.cats.length + ' categor' + (S.cats.length === 1 ? 'y' : 'ies') + ic('chevron') + '</button>' : '') + '</div>' +
    '<div class="catbtns" style="padding-top:0"><button class="btn tonal rp" id="catAdd" aria-label="Add category"' + (catOk ? '' : ' disabled') + '>' + ic('tagPlus') + 'Add</button>' +
    '<button class="btn outlined rp" id="catEdit" aria-label="Edit category"' + (catOk ? '' : ' disabled') + '>' + ic('edit') + 'Edit</button>' +
    '<button class="btn outlined rp" id="catRemove" aria-label="Remove category"' + (catOk ? '' : ' disabled') + '>' + ic('tagMinus') + 'Remove</button>' + '</div>';
  if (hasMonth && d) {
    var all = entriesFor(cur), many = homeCount(), rec = all.slice(0, many), sw = canEdit();
    html += '<div class="section-h"><div class="title-s">Recent in ' + esc(cur) + '</div>' + (rec.length ? '<div class="hbtns"><button class="textbtn rp label-l" id="homeN" aria-haspopup="dialog" aria-label="Entries to show, now ' + many + '">Show ' + many + ic('chevron', 'dn') + '</button><button class="textbtn rp label-l" id="seeAll">See all</button></div>' : '') + '</div>';
    if (rec.length && sw && !store('swipeSeen')) html += '<div class="swipehint body-s muted" style="padding:0 16px 10px">' + ic('info') + 'Swipe an entry left to delete it, or right to edit it.</div>';
    html += rec.length ? '<div class="card" style="margin:0 16px">' + rec.map(function (e, i) { return (i ? '<div class="divider"></div>' : '') + (sw ? swipeRow(entryRow(e, 'r' + i)) : entryRow(e, 'r' + i)); }).join('') + '</div>' + (all.length > 5 ? '<div class="body-s muted" style="text-align:center;padding:12px 0 0">Showing ' + (rec.length < all.length ? rec.length + ' of ' : 'all ') + all.length + ' entries</div>' : '')
      : '<div class="card body-m muted" style="margin:0 16px;padding:20px 16px">No entries yet this month.' + (canEdit() ? ' Tap <b>Add entry</b> below to record your first expense.' : '') + '</div>';
    html += catHtml + '<div class="body-s muted" style="text-align:center;padding:20px 0 0">Synced ' + ago(d.fetchedAt) + ' · Pull down to refresh</div>';
    body.innerHTML = html;
    rec.forEach(function (e, i) { var b = body.querySelector('[data-e="r' + i + '"]'); if (!b) return; b.onclick = function () { openDetail(e); }; if (sw) bindSwipe(b, e); });
  } else body.innerHTML = html + catHtml;
  bindHome();
  var badge = $('menuBadge'), n = newRequestCount(); if (badge) { badge.textContent = n; badge.classList.toggle('hidden', !n); }
}
/** The bar at the bottom: adding an expense is always one tap away. */
function drawDock() {
  var a = active(), cur = currentName(), b = $('actAdd'), ok = !!(a && cur && S.t && canEdit() && !(S.locked === a.id && a.role !== 'owner')), view = a && !canEdit();
  b.disabled = !ok;
  b.innerHTML = ic(view ? 'lock' : 'plus') + '<span><span class="title-m">' + (view ? 'View only' : 'Add entry') + '</span>' + (ok ? '<span class="body-s">to ' + esc(cur) + '</span>' : '') + '</span>';
  b.onclick = function () { haptic(); openAdd({ tab: currentName() }); };
}
function bindHome() {
  drawDock();
  if ($('cardCreate')) $('cardCreate').onclick = openCreate;
  if ($('dueCreate')) $('dueCreate').onclick = openCreate;
  if ($('lostBtn')) $('lostBtn').onclick = openLost;
  var t, cur = currentName();
  if ((t = $('curCard')) && cur) t.onclick = function () { openMonth(cur); };
  if ((t = $('actIncome')) && cur) t.onclick = function () { haptic(); openOtherIncome(cur); };
  if ((t = $('actView'))) t.onclick = function () { openPicker(); };
  if ((t = $('actCreate'))) t.onclick = function () { openCreate(); };
  if ((t = $('catList'))) t.onclick = openCatList;
  if ((t = $('catAdd'))) t.onclick = function () { openAddCategory(); };
  if ((t = $('catEdit'))) t.onclick = function () { openEditCategories(); };
  if ((t = $('catRemove'))) t.onclick = function () { openRemoveCategory(); };
  if ((t = $('homeN'))) t.onclick = openHomeCount;
  if ((t = $('seeAll'))) t.onclick = function () { openMonth(cur, 'daily'); };
  if ((t = $('retryBtn'))) t.onclick = function () { S.activeId ? loadActive() : startApp(); };
  if ((t = $('syncBtn'))) t.onclick = function () { flushQueue(true); };
  if ((t = $('lockChoose'))) t.onclick = function () { choose('locked', S.activeId); };
  if ((t = $('lockRemove'))) t.onclick = dropLocked;
  if ((t = $('invChoose'))) t.onclick = function () { choose('shared', S.invite); };
  if ((t = $('invDrop'))) t.onclick = function () { S.invite = null; store('invite', null); renderHome(); };
  if ((t = $('ownStart'))) t.onclick = startOwn;
  if ((t = $('ownLater'))) t.onclick = function () { store('ownLater', true); renderHome(); };
  if ((t = $('ownChoose'))) t.onclick = function () { choose('connect'); };
  if ((t = $('ownerLine'))) t.onclick = openDrawer;
  if ((t = $('remYes'))) t.onclick = toggleRemind;
  if ((t = $('remNo'))) t.onclick = function () { store('remindAsked', true); renderHome(); snack('You can turn it on later in the menu'); };
}
/** How many recent entries Home lists. Remembered on this phone. */
var HOME_COUNTS = [5, 10, 20, 50, 100];
function homeCount() { var n = Number(store('homeCount')); return HOME_COUNTS.indexOf(n) >= 0 ? n : 5; }
function openHomeCount() {
  var now = homeCount();
  dialog('Entries on Home', HOME_COUNTS.map(function (n) { return '<button class="radio-li rp body-l' + (n === now ? ' on' : '') + '" data-n="' + n + '"><span class="radio"></span><span>Recent ' + n + '</span></button>'; }).join(''), [{ label: 'Cancel' }], { list: true });
  Array.prototype.forEach.call($('overlay').querySelectorAll('[data-n]'), function (b) { b.onclick = function () { store('homeCount', Number(b.getAttribute('data-n'))); closeOverlay(); renderHome(); }; });
}
function entriesFor(name) {
  var d = S.months[name] || {};
  var list = (d.entries || []).map(function (e) { return Object.assign({ tab: name }, e); });
  pendingFor(name).forEach(function (q) { list.push(Object.assign({ pending: queue.indexOf(q) >= 0, local: true }, q)); });
  list.sort(function (a, b) { return b.date > a.date ? 1 : b.date < a.date ? -1 : ((b.row || 1e9) - (a.row || 1e9)); });
  return list;
}
function whoLabel(ab) {
  if (!ab) return '';
  var mine = S.user && ab.email && String(ab.email).toLowerCase() === String(S.user.email).toLowerCase();
  return mine ? 'You' : firstName(ab.name || ab.email);
}
function entryRow(e, id) {
  var who = whoLabel(e.addedBy);
  return '<button class="li rp" style="width:100%;text-align:start" data-e="' + id + '"><div class="avatar">' + cic(catIcon(e.category)) + '</div>' +
    '<div class="txt"><div class="body-l" translate="no">' + esc(e.category) + '</div><div class="body-m muted">' + (e.comment ? '<span translate="no">' + esc(e.comment) + '</span>' : '<span style="font-style:italic">No comment</span>') + (id.charAt(0) === 'r' ? ' · ' + esc(niceDate(e.date)) : '') + '</div>' +
    (who ? '<div class="byline">' + ic('account') + 'by ' + esc(who) + '</div>' : '') + '</div>' +
    '<div class="trail title-m num">' + money(e.amount) + (e.pending ? '<span class="pendingdot">' + ic('sync') + '</span>' : '') + '</div></button>';
}

/* ================= REMINDER ================= */
/** Keeps the time of the newest entry anyone has added, as far as this phone has seen. */
function noteSpending(list, now) {
  var r = store('remind'), last = now || 0, top = Date.now(); if (!r || !r.on) return;
  list.forEach(function (e) { var at = e.addedBy && e.addedBy.at ? new Date(e.addedBy.at.replace(' ', 'T')).getTime() : new Date(e.date + 'T12:00').getTime(); if (at > last && at <= top) last = at; });
  if (last > (r.last || 0)) { r.last = last; store('remind', r); PH.writeNote(r); }
}
function toggleRemind() {
  var r = store('remind');
  if (r && r.on && PH.allowed()) { store('remind', null); PH.remindOff(); snack('Reminders turned off'); return; }
  if (!S.remindOk) { dialog('Reminders need Android', 'Reminders work when Hisaab is installed on an Android phone with Chrome. Open Hisaab in Chrome, tap the ⋮ menu, then <b>Add to Home screen</b>. iPhones don’t let web apps do this yet.', [{ label: 'OK' }]); return; }
  var rec = { on: true, last: Date.now() };
  PH.remindOn(rec.last).then(function (ok) {
    store('remindAsked', true);
    if (ok === true) { store('remind', rec); haptic(); snack('Reminders are on'); }
    else if (ok === 'blocked') dialog('Notifications are off', 'Allow notifications for Hisaab in your phone’s settings, then turn reminders on again.', [{ label: 'OK' }]);
    else dialog('Install Hisaab first', 'Reminders work once Hisaab is on your home screen. In Chrome, tap the ⋮ menu, then <b>Add to Home screen</b>, and open Hisaab from there. If it’s already installed, use it for a day or two and try again.', [{ label: 'OK' }]);
    renderHome();
  });
}

/* ================= DRAWER ================= */
/** Each phone has its own language, so two people can share a sheet and read it differently. */
function switchLanguage() { haptic(); LANG.set(LANG.ur ? 'en' : 'ur'); }
function openDrawer() {
  var u = S.user || {}, a = active(), n = newRequestCount(), remOn = !!((store('remind') || {}).on && PH.allowed());
  var pic = u.picture ? '<img src="' + esc(u.picture) + '" alt="" referrerpolicy="no-referrer">' : esc(initials(u.name));
  var sheetsHtml = S.sheets.map(function (s) {
    return '<button class="ditem rp' + (s.id === S.activeId ? ' on' : '') + '" data-sheet="' + esc(s.id) + '">' + ic(s.role === 'owner' ? 'sheet' : 'users') +
      '<span class="lbl">' + esc(s.role === 'owner' ? 'My expenses' : firstName(s.ownerName) + '’s expenses') + '<span class="sub">' + esc(s.role === 'owner' ? 'Owner' : s.role === 'edit' ? 'Shared · can edit' : 'Shared · view only') + '</span></span></button>';
  }).join('');
  $('overlay').innerHTML = '<div class="drawer-scrim" id="dScrimD"></div><nav class="drawer" role="dialog" aria-label="Menu">' +
    '<div class="who"><div class="pic">' + pic + '</div><div class="txt"><div class="title-m">' + esc(u.name || 'Signed in') + '</div><div class="body-s muted">' + esc(u.email || '') + '</div></div></div>' +
    (S.sheets.length ? '<div class="sect title-s">Expense sheets</div>' + sheetsHtml : '') +
    (canStartOwn() ? '<button class="ditem rp" id="dOwn">' + ic('newMonth') + '<span class="lbl">Start my own expenses<span class="sub">A separate sheet, only for you</span></span></button>' : '') +
    (S.sheets.some(function (s) { return s.role === 'owner'; }) ? '' : '<button class="ditem rp" id="dConnect">' + ic('link') + '<span class="lbl">Connect an existing sheet</span></button>') +
    '<div class="sect title-s">Sharing and trash</div>' +
    '<button class="ditem rp" id="dShare"' + (a && isOwner() ? '' : ' disabled style="opacity:.45"') + '>' + ic('share') + '<span class="lbl">Share your expenses<span class="sub">' + (a && isOwner() ? 'With a friend or relative' : a ? 'Only the owner can share' : 'Create your first month first') + '</span></span></button>' +
    '<button class="ditem rp" id="dRequests">' + ic('inbox') + '<span class="lbl">Shared with me</span>' + (n ? '<span class="count">' + n + '</span>' : '') + '</button>' +
    (a ? '<button class="ditem rp" id="dTrash">' + ic('del') + '<span class="lbl">Trash<span class="sub">Deleted entries from the last 30 days</span></span></button>' : '') +
    '<div class="sect title-s">Settings</div>' +
    '<button class="ditem rp" id="dLang" aria-label="' + (LANG.ur ? 'Language: Urdu. Switch to English' : 'Language: English. Switch to Urdu') + '">' + ic('language') + '<span class="lbl">Language</span><span class="langsw" translate="no" aria-hidden="true"><span lang="en"' + (LANG.ur ? '' : ' class="on"') + '>English</span><span lang="ur"' + (LANG.ur ? ' class="on"' : '') + '>اردو</span></span></button>' +
    '<button class="ditem rp" id="dColor">' + ic('palette') + '<span class="lbl">Theme and color<span class="sub">' + ({ light: 'Light', dark: 'Dark' }[store('theme')] || 'Same as phone') + ' · ' + esc(colorName()) + '</span></span><span class="swatch" style="background:var(--primary)"></span></button>' +
    '<button class="ditem rp" id="dLock" role="switch" aria-checked="' + !!store('lock') + '">' + ic('lock') + '<span class="lbl">App lock<span class="sub">Fingerprint or face to open</span></span><span class="switch' + (store('lock') ? ' on' : '') + '"></span></button>' +
    (a && canEdit() ? '<button class="ditem rp" id="dRemind" role="switch" aria-checked="' + remOn + '">' + ic('bell') + '<span class="lbl">Reminders<span class="sub">After 5 days with no entries</span></span><span class="switch' + (remOn ? ' on' : '') + '"></span></button>' : '') +
    (!a || isOwner() ? '<button class="ditem rp" id="dCountry">' + ic('globe') + '<span class="lbl">Country and currency<span class="sub">' + esc((CUR.rec && (CO.find(CUR.rec.country) || [])[1] ? CO.find(CUR.rec.country)[1] + ' · ' : '') + CUR.name) + '</span></span></button>' : '') +
    '<div class="sect title-s">Help and account</div>' +
    '<button class="ditem rp" id="dContact">' + ic('comment') + '<span class="lbl">Contact us<span class="sub">Report an issue or ask for help</span></span></button>' +
    '<button class="ditem rp" id="dAbout">' + ic('info') + '<span class="lbl">About Hisaab</span></button>' +
    '<button class="ditem rp" id="dLogout">' + ic('logout') + '<span class="lbl">Sign out</span></button>' +
    '</nav>';
  hydrateIcons($('overlay'));
  $('dScrimD').onclick = closeOverlay;
  Array.prototype.forEach.call($('overlay').querySelectorAll('[data-sheet]'), function (b) {
    b.onclick = function () { switchSheet(b.getAttribute('data-sheet')); closeOverlay(); };
  });
  $('dLang').onclick = switchLanguage;
  $('dColor').onclick = function () { closeOverlay(); openTheme(); };
  $('dLock').onclick = function () { closeOverlay(); toggleLock(); };
  if ($('dRemind')) $('dRemind').onclick = function () { closeOverlay(); toggleRemind(); };
  if ($('dCountry')) $('dCountry').onclick = function () { closeOverlay(); openCountry(); };
  if ($('dTrash')) $('dTrash').onclick = function () { closeOverlay(); openTrash(); };
  $('dShare').onclick = function () { if (!(a && isOwner())) return; closeOverlay(); openShare(); };
  $('dRequests').onclick = function () { closeOverlay(); openRequests(); };
  if ($('dOwn')) $('dOwn').onclick = function () { closeOverlay(); startOwn(); };
  var c = $('dConnect'); if (c) c.onclick = function () { closeOverlay(); openConnect(); };
  $('dContact').onclick = function () { closeOverlay(); window.HisaabContact.open({ pushPage: pushPage, popPage: popPage, esc: esc, ic: ic, haptic: haptic, snack: snack, user: S.user || {}, version: APP_VERSION }); };
  $('dAbout').onclick = function () { closeOverlay(); dialog('Hisaab ' + APP_VERSION, 'Household expenses, kept simple.<br><br>Your data lives in a Google Sheet in your own Google Drive. Hisaab has no server and never stores your expenses anywhere else.', [{ label: 'OK' }]); };
  $('dLogout').onclick = function () {
    closeOverlay();
    dialog('Sign out?', 'Expenses already synced stay in your Google Sheet.' + (queue.length ? '<br><br><b>' + queue.length + ' unsynced entr' + (queue.length > 1 ? 'ies' : 'y') + ' on this phone will be lost.</b>' : ''),
      [{ label: 'Cancel' }, { label: 'Sign out', danger: true, run: function () {
        signOut();
      } }]);
  };
}
function switchSheet(id) {
  if (id === S.activeId) return;
  S.activeId = id; saveSheets(); loadCache(); popAll(); renderHome(); loadActive(); refreshOwnerInfo();
  var s = active(); if (s) snack('Showing ' + (s.role === 'owner' ? 'your expenses' : firstName(s.ownerName) + '’s expenses'));
}

/* ================= SHARE ================= */
function openShare() {
  dialog('Share your expenses', '<div class="body-m" style="margin-bottom:16px">Enter the Gmail address of your friend or relative. They’ll sign in to Hisaab with that account.</div>' +
    '<div class="field" id="shWrap"><input id="shEmail" type="email" inputmode="email" autocomplete="email" autocapitalize="off"><label>Email address</label><div class="support" id="shErr"></div></div>',
    [{ label: 'Cancel' }, { label: 'Next', keep: true, run: function () {
      var email = $('shEmail').value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { $('shWrap').classList.add('err'); $('shErr').textContent = 'Enter a valid email'; return; }
      if (S.user && email === String(S.user.email).toLowerCase()) { $('shWrap').classList.add('err'); $('shErr').textContent = 'That’s your own account'; return; }
      closeOverlay(); askAccess(email);
    } }]);
  var i = $('shEmail'); i.oninput = function () { i.parentNode.classList.toggle('filled', !!i.value); $('shWrap').classList.remove('err'); $('shErr').textContent = ''; };
  setTimeout(function () { i.focus(); }, 80);
}
function askAccess(email) {
  var role = 'edit';
  function body() {
    return '<div class="body-m" style="margin-bottom:8px;padding:0 24px">What can <b>' + esc(email) + '</b> do?</div>' +
      '<button class="opt rp' + (role === 'edit' ? ' on' : '') + '" data-r="edit"><span class="radio"></span><span class="txt"><span class="body-l" style="color:var(--on-surface);display:block">Can edit</span><span class="body-s">Add and delete entries, create months, manage categories</span></span></button>' +
      '<button class="opt rp' + (role === 'view' ? ' on' : '') + '" data-r="view"><span class="radio"></span><span class="txt"><span class="body-l" style="color:var(--on-surface);display:block">View only</span><span class="body-s">See your expenses and months, but can’t change anything</span></span></button>';
  }
  dialog('Choose access', body(), [{ label: 'Cancel' }, { label: 'Share', keep: true, run: function () {
    var btn = $('overlay').querySelector('[data-a="1"]'); btn.disabled = true; btn.textContent = 'Sharing…';
    guard(DB.share(S.activeId, email, role, S.user && S.user.name)).then(function () {
      haptic(); sharedDialog(S.activeId, email, role);
    }).catch(function (e) { closeOverlay(); if (!e.auth) snack('Couldn’t share: ' + e.message); });
  } }], { list: true, noPad: true });
  function bind() {
    Array.prototype.forEach.call($('overlay').querySelectorAll('[data-r]'), function (b) {
      b.onclick = function () { role = b.getAttribute('data-r'); Array.prototype.forEach.call($('overlay').querySelectorAll('[data-r]'), function (x) { x.classList.toggle('on', x === b); }); };
    });
  }
  bind();
}

/** The other person opens the sheet through a link, because Hisaab can't look through their Drive for it. */
function sharedDialog(id, email, role) {
  var link = DB.shareLink(id), text = ((S.user && S.user.name) || 'I') + ' shared household expenses with you on Hisaab. Open this link and sign in with ' + email + ':';
  var copy = { label: 'Copy link', run: function () {
    var ok = function () { snack('Link copied. Send it to ' + email + '.'); }, no = function () { dialog('Copy this link', '<span style="word-break:break-all;user-select:all">' + esc(link) + '</span>', [{ label: 'Done' }]); };
    if (navigator.clipboard) navigator.clipboard.writeText(text + ' ' + link).then(ok, no); else no();
  } };
  var send = { label: 'Send link', run: function () { navigator.share({ title: 'Hisaab', text: text, url: link }).catch(function (e) { if (e && e.name !== 'AbortError') copy.run(); }); } };
  dialog('Now send them the link', '<b>' + esc(email) + '</b> ' + (role === 'edit' ? 'can edit' : 'can only view') + ' your expenses. Send them this link on WhatsApp or any app. <b>They won’t be told otherwise.</b><br><br>To get the link again later, share with the same address once more.', navigator.share ? [copy, send] : [{ label: 'Done' }, copy]);
}

/* ================= SHARING REQUESTS ================= */
function openRequests() {
  var el = pushPage('<header class="appbar"><button class="iconbtn rp on-surface" data-back aria-label="Back"><svg class="i" data-i="back"></svg></button><div class="title title-l" style="padding-inline-start:4px">Shared with me</div>' +
    '<button class="iconbtn rp" data-act="refresh" aria-label="Refresh"><svg class="i" data-i="refresh"></svg></button></header><div class="linear" data-loading></div><div class="scroller"><div data-body style="padding-top:8px"></div></div>', { name: 'requests' });
  el.querySelector('[data-act=refresh]').onclick = function () { el.querySelector('[data-loading]').classList.remove('hidden'); checkRequests().then(function () { el.querySelector('[data-loading]').classList.add('hidden'); }); };
  renderRequests(el);
  checkRequests().then(function () { var l = el.querySelector('[data-loading]'); if (l) l.classList.add('hidden'); });
  store('seenRequests', S.requests.map(function (f) { return f.id; }));
}
function renderRequests(el) {
  var body = el.querySelector('[data-body]'); if (!body) return;
  var findBtn = '<div style="padding:8px 16px 24px;text-align:center"><button class="btn tonal rp" data-find>' + ic('search') + 'Find a shared sheet</button><div class="body-s muted" style="margin-top:10px">Look under <b>Shared with me</b> in Google’s list.</div></div>';
  var bindFind = function () { body.querySelector('[data-find]').onclick = function () { choose('shared'); }; };
  if (S.reqError && !S.requests.length) { body.innerHTML = '<div class="empty">' + ic('cloudOff') + '<div class="title-m" style="color:var(--on-surface)">Couldn’t check shared sheets</div><div class="body-m" style="margin-top:6px">' + esc(S.reqError) + '</div></div>'; return; }
  if (!S.requests.length) { body.innerHTML = '<div class="empty">' + ic('inbox') + '<div class="title-m" style="color:var(--on-surface)">Open a sheet someone shared</div><div class="body-m" style="margin-top:6px">Google only lets Hisaab open sheets you select, so a new share needs this once. After that it stays in Hisaab.</div><div class="body-m" style="margin-top:14px;text-align:start"><b>1.</b> Tap <b>Find a shared sheet</b> (or open the Hisaab link they sent you).<br><b>2.</b> In Google’s list, open <b>Shared with me</b>.<br><b>3.</b> Select the sheet. It’s usually called “Hisaab – their name expenses”.</div></div>' + findBtn; bindFind(); return; }
  body.innerHTML = S.requests.map(function (f, i) {
    var o = (f.owners || [])[0] || {}, by = f.sharingUser || o;
    var opened = S.sheets.some(function (s) { return s.id === f.id; }), isActive = f.id === S.activeId;
    var can = f.capabilities && f.capabilities.canEdit;
    var pic = o.photoLink ? '<img src="' + esc(o.photoLink) + '" alt="" referrerpolicy="no-referrer">' : esc(initials(o.displayName || o.emailAddress));
    return '<div class="req"><div class="pic">' + pic + '</div><div class="txt"><div class="title-s">' + esc(by.displayName || by.emailAddress || 'Someone') + ' shared their expenses with you</div>' +
      '<div class="body-s muted" style="margin-top:2px">' + esc(o.emailAddress || '') + (f.sharedWithMeTime ? ' · ' + esc(new Date(f.sharedWithMeTime).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })) : '') + '</div>' +
      '<div style="margin-top:8px"><span class="rolechip' + (can ? '' : ' view') + '">' + ic(can ? 'edit' : 'eye') + (can ? 'Edit access' : 'Read only') + '</span></div>' +
      '<div class="acts"><button class="btn ' + (isActive ? 'outlined' : 'filled') + ' rp" data-open="' + i + '"' + (isActive ? ' disabled' : '') + '>' + (isActive ? 'Showing now' : opened ? 'Switch to it' : 'Open on home') + '</button></div></div></div>';
  }).join('') + findBtn;
  bindFind();
  Array.prototype.forEach.call(body.querySelectorAll('[data-open]'), function (b) {
    b.onclick = function () {
      var f = S.requests[+b.getAttribute('data-open')];
      addSheetFromFile(f, f.capabilities && f.capabilities.canEdit ? 'edit' : 'view');
      haptic(); switchSheet(f.id);
    };
  });
}

/* ================= CONNECT EXISTING SHEET ================= */
function openConnect() {
  dialog('Connect a sheet', 'Google will show your sheets. Select one you own that has month tabs (DATE · Category · Expense · Comments).', [{ label: 'Cancel' }, { label: 'Choose sheet', run: function () { choose('connect'); } }]);
}
function connectSheet(id) {
  snack('Connecting your sheet…');
  guard(DB.fileInfo(id)).then(function (f) {
    if (!(f.owners || []).some(function (o) { return o.me; })) throw new Error('You can only connect a sheet you own. Ask the owner to share it with you instead.');
    return guard(DB.markSheet(id)).then(function () { return guard(DB.tabs(id)); }).then(function (t) {
      return guard(DB.ensureSettings(id, t, S.user)).then(function () {
        addSheetFromFile(f, 'owner'); S.activeId = id; saveSheets(); loadCache();
        snack('Connected “' + f.name + '” · ' + t.months.length + ' months found');
        renderHome(); loadActive();
      });
    });
  }).catch(function (e) { if (!e.auth) snack('Couldn’t connect: ' + e.message); });
}

/* ================= MONTH PICKER ================= */
function openPicker() {
  var el = pushPage('<header class="appbar"><button class="iconbtn rp on-surface" data-back aria-label="Back"><svg class="i" data-i="back"></svg></button><div class="title title-l" style="padding-inline-start:4px">Choose a month</div>' +
    '<button class="iconbtn rp" data-act="refresh" aria-label="Refresh"><svg class="i" data-i="refresh"></svg></button></header>' +
    '<div class="linear hidden" data-loading></div><div class="scroller"><div data-body></div></div>', { name: 'picker' });
  el.querySelector('[data-act=refresh]').onclick = function () { el.querySelector('[data-loading]').classList.remove('hidden'); loadActive().then(function () { el.querySelector('[data-loading]').classList.add('hidden'); renderPicker(el); }); };
  renderPicker(el);
}
function renderPicker(el) {
  var body = el.querySelector('[data-body]'); if (!body) return;
  if (!S.activeId || !S.t || !(S.t.months.length + S.t.summaries.length)) {
    body.innerHTML = '<div class="empty">' + ic('list') + '<div class="title-m" style="color:var(--on-surface)">No expenses found</div><div class="body-m" style="margin:6px 0 20px">Create a sheet for this month to start recording expenses.</div>' +
      (canEdit() || !S.activeId ? '<button class="btn filled rp" data-act="create">' + ic('newMonth') + 'Create sheet for ' + esc(keyName(suggestNewMonth(S.t).key)) + '</button>' : '') + '</div>';
    var c = body.querySelector('[data-act=create]'); if (c) c.onclick = function () { popPage(); openCreate(); };
    return;
  }
  var groups = {}, order = [], other = [];
  S.t.months.forEach(function (m) {
    if (!m.key) { other.push(m); return; }
    var y = Math.floor(m.key / 100); if (!groups[y]) { groups[y] = []; order.push(y); } groups[y].push(m);
  });
  var row = function (m) {
    var cur = m.name === S.t.current, short = m.key ? MONTHS[m.key % 100 - 1].slice(0, 3) : '•';
    var sub = m.expenses != null ? 'Spent ' + money(m.expenses) : 'Open to see details';
    var tag = m.inHand != null ? '<span class="tag ' + (m.inHand < 0 ? 'neg' : 'pos') + '">' + (m.inHand < 0 ? '−' : '+') + numText(m.inHand) + '</span>' : '';
    return '<button class="mrow rp' + (cur ? ' cur' : '') + '" data-m="' + esc(m.name) + '"><div class="mav">' + esc(short) + '</div><div class="txt"><div class="body-l">' + esc(m.name) + (cur ? '<span class="tag cur">Current</span>' : '') + '</div><div class="body-m muted num">' + sub + tag + '</div></div>' + ic('chevron', 'chev') + '</button>';
  };
  var html = '';
  order.forEach(function (y) { html += '<div class="yearhead title-s">' + y + '</div><div class="card" style="margin:0 16px">' + groups[y].map(row).join('<div class="divider"></div>') + '</div>'; });
  if (S.t.summaries.length) html += '<div class="yearhead title-s">Yearly summaries</div><div class="card" style="margin:0 16px">' + S.t.summaries.map(function (m) {
    return '<button class="mrow rp" data-m="' + esc(m.name) + '"><div class="mav">' + ic('chart') + '</div><div class="txt"><div class="body-l">' + esc(m.name) + '</div><div class="body-m muted">Totals by category</div></div>' + ic('chevron', 'chev') + '</button>';
  }).join('<div class="divider"></div>') + '</div>';
  if (other.length) html += '<div class="yearhead title-s">Other tabs</div><div class="card" style="margin:0 16px">' + other.map(row).join('<div class="divider"></div>') + '</div>';
  body.innerHTML = html + '<div style="height:24px"></div>';
  Array.prototype.forEach.call(body.querySelectorAll('[data-m]'), function (b) { b.onclick = function () { openMonth(b.getAttribute('data-m')); }; });
}
function syncSearch(name) { var p = findPage('search'), d = S.months[name]; if (p && d && !d.isSummary) p.el._sync(name, d.entries || []); }
function refreshOpenPages() {
  if (currentName()) syncSearch(currentName());
  pageStack.forEach(function (p) {
    if (p.name === 'picker') renderPicker(p.el);
    if (p.name === 'month') renderMonth(p.el);
  });
}

/* ================= MONTH VIEW ================= */
function openMonth(name, view) {
  var isSummary = S.t && S.t.summaries.some(function (s) { return s.name === name; });
  var el = pushPage(
    '<header class="appbar"><button class="iconbtn rp on-surface" data-back aria-label="Back"><svg class="i" data-i="back"></svg></button>' +
    '<div class="title title-l" style="padding-inline-start:4px">' + esc(name) + '</div><button class="iconbtn rp" data-act="refresh" aria-label="Refresh"><svg class="i" data-i="refresh"></svg></button></header>' +
    '<div class="linear hidden" data-loading></div>' +
    (isSummary ? '' : '<div class="tabs"><button class="rp title-s" data-view="overview">Overview</button><button class="rp title-s" data-view="daily">Daily expenses</button></div>') +
    '<div class="ptr" style="top:' + (isSummary ? 64 : 112) + 'px"><div class="spinner"></div></div><div class="scroller" data-scroll><div data-body></div></div>' +
    (isSummary || !canEdit() ? '' : '<button class="fab rp mv" data-act="add" aria-label="Add entry"><svg class="i" data-i="plus"></svg><span class="fab-label label-l">Add entry</span></button>'),
    { name: 'month' });
  var st = { name: name, view: view || 'overview', filter: 'All', q: '', isSummary: isSummary, error: null };
  el._st = st;
  Array.prototype.forEach.call(el.querySelectorAll('[data-view]'), function (b) { b.onclick = function () { st.view = b.getAttribute('data-view'); el.querySelector('[data-scroll]').scrollTop = 0; renderMonth(el); }; });
  el.querySelector('[data-act=refresh]').onclick = function () { setLoading(el, true); loadMonth(name); };
  var fab = el.querySelector('[data-act=add]'); if (fab) fab.onclick = function () { haptic(); openAdd({ tab: name }); };
  var sc = el.querySelector('[data-scroll]');
  if (fab) sc.addEventListener('scroll', function () { fab.classList.toggle('small', sc.scrollTop > 40); }, { passive: true });
  pullToRefresh(sc, el.querySelector('.ptr'), function () { return loadMonth(name); });
  renderMonth(el);
  var d = S.months[name];
  if (!d || Date.now() - (d.fetchedAt || 0) > 20000) { setLoading(el, true); loadMonth(name); }
}
function setLoading(el, on) { var l = el.querySelector('[data-loading]'); if (l) l.classList.toggle('hidden', !on); }
function refreshOpenMonth(name, err) {
  if (!err) syncSearch(name);
  pageStack.forEach(function (p) { if (p.name === 'month' && p.el._st.name === name) { p.el._st.error = err || null; setLoading(p.el, false); renderMonth(p.el); if (err) snack(err); } });
}
function renderMonth(el) {
  var st = el._st, d = S.months[st.name], body = el.querySelector('[data-body]');
  Array.prototype.forEach.call(el.querySelectorAll('[data-view]'), function (b) { b.classList.toggle('on', b.getAttribute('data-view') === st.view); });
  if (!d) {
    body.innerHTML = st.error ? '<div class="empty">' + ic('cloudOff') + '<div class="title-m" style="color:var(--on-surface)">Couldn’t open ' + esc(st.name) + '</div><div class="body-m" style="margin-top:6px">' + esc(st.error) + '</div></div>'
      : '<div style="padding:16px"><div class="skeleton" style="height:170px;border-radius:28px"></div><div class="skeleton" style="height:420px;margin-top:16px"></div></div>';
    return;
  }
  if (st.isSummary || d.isSummary) return renderSummary(el, d);
  if (st.view === 'daily') return renderDaily(el, d);
  var f = figures(st.name), neg = f.inHand != null && f.inHand < 0, html = '', ratio = f.totalIncome ? Math.min(f.expenses / f.totalIncome, 1) : 0;
  html += '<div class="hero' + (neg ? ' neg' : '') + '" style="margin-top:16px"><div class="row"><div class="label-l">' + esc(f.inHandLabel) + '</div>' + (st.name === currentName() ? '<span class="label-m" style="opacity:.8">Current month</span>' : '') + '</div>' +
    '<div class="amt display-s num">' + bigMoney(f.inHand != null ? f.inHand : f.expenses) + '</div>' +
    (f.totalIncome ? '<div class="progress" style="background:rgba(127,127,127,.25);margin:0 0 12px"><i style="width:' + (ratio * 100).toFixed(1) + '%;background:' + (neg ? 'var(--error)' : 'var(--on-primary-container)') + '"></i></div>' : '') +
    (f.totalIncome ? '<span class="assist label-l">' + ic(neg ? 'trendDown' : 'trendUp') + (neg ? 'Over by ' + money(-f.inHand) : Math.round(ratio * 100) + '% of income spent') + '</span>' : '') + '</div>';
  html += '<div class="tiles">' + (f.income != null ? '<button class="tile rp" data-act="income"' + (canEdit() ? '' : ' disabled') + '><div class="label-m">' + esc(f.incomeLabel) + (canEdit() ? ' ' + ic('edit') : '') + '</div><div class="title-l num">' + bigMoney(f.income, 11) + '</div></button>' : '') +
    '<button class="tile rp" data-act="spent"><div class="label-m">Spent · ' + entriesFor(st.name).length + ' entries</div><div class="title-l num">' + bigMoney(f.expenses, 11) + '</div></button></div>';
  var pend = pendingFor(st.name);
  var cats = (d.categories || []).map(function (c) { return { label: c.label, value: c.value + sum(pend.filter(function (q) { return q.category === c.label; })) }; });
  if (cats.length) {
    var total = cats.reduce(function (a, c) { return a + c.value; }, 0), max = Math.max.apply(null, cats.map(function (c) { return c.value; }).concat([1]));
    if (S.sort === 'amount') cats.sort(function (a, b) { return b.value - a.value; });
    html += '<div class="section-h"><div class="title-s">Category expenses review</div><div class="seg"><button class="rp label-l' + (S.sort === 'sheet' ? ' on' : '') + '" data-sort="sheet">' + (S.sort === 'sheet' ? ic('check') : '') + 'Sheet</button><button class="rp label-l' + (S.sort === 'amount' ? ' on' : '') + '" data-sort="amount">' + (S.sort === 'amount' ? ic('check') : '') + 'Top</button></div></div>';
    html += '<div class="card" style="margin:0 16px">' + cats.map(function (c, i) {
      var pct = total ? Math.round(c.value / total * 100) : 0;
      return (i ? '<div class="divider"></div>' : '') + '<button class="li rp" style="width:100%;text-align:start" data-cat="' + esc(c.label) + '"><div class="avatar">' + cic(catIcon(c.label)) + '</div>' +
        '<div class="txt"><div class="body-l">' + esc(c.label) + '</div><div class="progress"><i style="width:' + (c.value / max * 100).toFixed(1) + '%"></i></div></div>' +
        '<div class="trail"><div class="title-s num"' + (c.value ? '' : ' style="color:var(--on-surface-variant);font-weight:400"') + '>' + money(c.value) + '</div><div class="body-s muted num">' + (c.value ? pct + '%' : '—') + '</div></div></button>';
    }).join('') + '</div>';
  }
  var others = [], incOk = canEdit() && st.name === currentName();
  (d.sections || []).forEach(function (s) { others = others.concat(s.items); });
  if (others.length || incOk) {
    html += '<div class="section-h"><div class="title-s">Other income</div><div class="title-s num">' + (f.other ? money(f.other) : '') + '</div></div>' +
      '<div class="card" style="margin:0 16px">' + (others.length ? others.map(function (it, i) {
        var tag = incOk ? 'button' : 'div';
        return (i ? '<div class="divider"></div>' : '') + '<' + tag + ' class="li two' + (incOk ? ' rp' : '') + '" data-oi="' + i + '" style="width:100%;text-align:start"><div class="avatar" style="background:var(--tertiary-container);color:var(--on-tertiary-container)">' + cic('cash') + '</div><div class="txt"><div class="body-l" style="text-transform:capitalize">' + esc(it.label) + '</div></div><div class="trail title-s num">' + money(it.value) + '</div>' + (incOk ? ic('del') : '') + '</' + tag + '>';
      }).join('') : '<div class="li two muted body-m">None added this month</div>') + '</div>' +
      (incOk ? '<div class="actions-row" style="padding-top:12px"><button class="btn tonal rp" data-act="other">' + ic('plus') + 'Add other income</button></div>' : '');
  }
  html += '<div class="body-s muted" style="text-align:center;padding:20px 0 0">Synced ' + ago(d.fetchedAt) + '</div>';
  body.innerHTML = html;
  var t;
  if ((t = body.querySelector('[data-act=income]')) && canEdit()) t.onclick = function () { openIncome(st.name, f); };
  if ((t = body.querySelector('[data-act=other]'))) t.onclick = function () { openOtherIncome(st.name); };
  if (incOk) Array.prototype.forEach.call(body.querySelectorAll('[data-oi]'), function (b) { b.onclick = function () { confirmRemoveIncome(st.name, others[+b.getAttribute('data-oi')]); }; });
  body.querySelector('[data-act=spent]').onclick = function () { st.view = 'daily'; st.filter = 'All'; renderMonth(el); };
  Array.prototype.forEach.call(body.querySelectorAll('[data-sort]'), function (b) { b.onclick = function () { S.sort = b.getAttribute('data-sort'); store('sort', S.sort); renderMonth(el); }; });
  Array.prototype.forEach.call(body.querySelectorAll('[data-cat]'), function (b) { b.onclick = function () { st.view = 'daily'; st.filter = b.getAttribute('data-cat'); el.querySelector('[data-scroll]').scrollTop = 0; renderMonth(el); }; });
}
function renderDaily(el, d) {
  var st = el._st, body = el.querySelector('[data-body]'), entries = entriesFor(st.name);
  var present = []; entries.forEach(function (e) { if (present.indexOf(e.category) < 0) present.push(e.category); });
  var order = categoryNames(st.name); present.sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
  var chips = ['All'].concat(present); if (chips.indexOf(st.filter) < 0) chips.splice(1, 0, st.filter);
  var q = st.q.trim().toLowerCase();
  var rows = entries.filter(function (e) { return (st.filter === 'All' || e.category === st.filter) && (!q || (e.comment + ' ' + e.category).toLowerCase().indexOf(q) >= 0); });
  var html = '<div class="searchinline">' + ic('search') + '<input type="search" data-search placeholder="Search comments" value="' + esc(st.q) + '" autocomplete="off">' + (st.q ? '<button class="iconbtn rp" data-clear style="width:40px;height:40px">' + ic('close') + '</button>' : '') + '</div>' +
    '<div class="chips" data-chips>' + chips.map(function (c) { return '<button class="chip rp label-l' + (c === st.filter ? ' on' : '') + '" data-f="' + esc(c) + '">' + (c === st.filter ? ic('check') : '') + esc(c) + '</button>'; }).join('') + '</div>';
  if (!rows.length) html += '<div class="empty">' + ic(q ? 'search' : 'list') + '<div class="title-m" style="color:var(--on-surface)">' + (entries.length ? 'No expenses match' : 'No expenses found') + '</div>' + (entries.length ? '' : '<div class="body-m" style="margin-top:6px">Nothing recorded in ' + esc(st.name) + ' yet.</div>') + '</div>';
  else {
    var groups = [], byDay = {};
    rows.forEach(function (e) { var k = e.date || ''; if (!byDay[k]) { byDay[k] = []; groups.push(k); } byDay[k].push(e); });
    html += '<div class="summary-strip"><div class="body-m muted">' + rows.length + ' entr' + (rows.length === 1 ? 'y' : 'ies') + (st.filter !== 'All' ? ' · ' + esc(st.filter) : '') + '</div><div class="title-m num">' + money(sum(rows)) + '</div></div>';
    if (canEdit() && !store('swipeSeen')) html += '<div class="swipehint body-s muted">' + ic('info') + 'Swipe an entry left to delete it, or right to edit it.</div>';
    html += groups.map(function (day) {
      return '<div class="dayhead"><div class="title-s">' + esc(niceDate(day)) + '</div><div class="title-s num">' + money(sum(byDay[day])) + '</div></div>' + byDay[day].map(function (e) {
        var r = entryRow(e, 'd' + rows.indexOf(e));
        return canEdit() ? swipeRow(r) : r;
      }).join('');
    }).join('');
  }
  body.innerHTML = html;
  var input = body.querySelector('[data-search]');
  input.oninput = function () { st.q = input.value; var pos = input.selectionStart; renderMonth(el); var ni = el.querySelector('[data-search]'); ni.focus(); try { ni.setSelectionRange(pos, pos); } catch (e) {} };
  var clr = body.querySelector('[data-clear]'); if (clr) clr.onclick = function () { st.q = ''; renderMonth(el); };
  Array.prototype.forEach.call(body.querySelectorAll('[data-f]'), function (b) { b.onclick = function () { st.filter = b.getAttribute('data-f'); renderMonth(el); }; });
  var on = body.querySelector('[data-chips] .on'); if (on) { var cb = body.querySelector('[data-chips]'); cb.scrollLeft = LANG.ur ? on.offsetLeft + on.offsetWidth + 16 - cb.clientWidth : on.offsetLeft - 16; }
  Array.prototype.forEach.call(body.querySelectorAll('[data-e]'), function (b) { var e = rows[+b.getAttribute('data-e').slice(1)]; b.onclick = function () { openDetail(e); }; if (b.parentNode.classList.contains('swipe')) bindSwipe(b, e); });
}
function swipeRow(r) { return '<div class="swipe"><div class="sw-bg sw-edit">' + ic('edit') + '<span class="label-l">Edit</span></div><div class="sw-bg sw-del"><span class="label-l">Delete</span>' + ic('del') + '</div>' + r + '</div>'; }
/** Swipe an entry row: left asks to delete, right asks to edit. Nothing happens without the confirmation. */
function bindSwipe(b, e, onDel, onEdit) {
  var x0 = null, y0 = 0, dx = 0, lock = '', box = b.parentNode, LIMIT = 72, moved = false;
  function reset() { b.style.transition = 'transform .22s cubic-bezier(.2,0,0,1)'; b.style.transform = ''; setTimeout(function () { box.classList.remove('l', 'r', 'go'); }, 220); }
  b.addEventListener('touchstart', function (ev) {
    var t = ev.touches[0]; moved = false;
    // leave the screen edges to the phone's own back gesture
    if (ev.touches.length > 1 || t.clientX < 24 || t.clientX > window.innerWidth - 24) { x0 = null; return; }
    x0 = t.clientX; y0 = t.clientY; dx = 0; lock = ''; b.style.transition = 'none';
  }, { passive: true });
  b.addEventListener('touchmove', function (ev) {
    if (x0 === null) return;
    var t = ev.touches[0], mx = t.clientX - x0, my = t.clientY - y0;
    if (!lock) { if (Math.abs(mx) < 10 && Math.abs(my) < 10) return; lock = Math.abs(mx) > Math.abs(my) * 1.5 ? 'x' : 'y'; }
    if (lock === 'y') return;
    if (ev.cancelable) ev.preventDefault();
    moved = true; dx = Math.max(-132, Math.min(132, mx));
    b.style.transform = 'translateX(' + dx + 'px)';
    box.classList.toggle('l', dx < 0); box.classList.toggle('r', dx > 0);
    var go = Math.abs(dx) >= LIMIT; if (go && !box.classList.contains('go')) haptic(); box.classList.toggle('go', go);
  }, { passive: false });
  function end(ev) {
    if (x0 === null) return; x0 = null;
    if (lock !== 'x') return;
    var d = dx; dx = 0; reset();
    if (ev.type === 'touchcancel' || Math.abs(d) < LIMIT) return;
    if (!onDel) store('swipeSeen', true);
    if (d < 0) (onDel || askDelete)(e); else (onEdit || askEdit)(e);
  }
  b.addEventListener('touchend', end); b.addEventListener('touchcancel', end);
  b.addEventListener('click', function (ev) { if (moved) { moved = false; ev.stopImmediatePropagation(); ev.preventDefault(); } }, true);
}
function entryLine(e) { return '<b>' + money(e.amount) + '</b> · ' + esc(e.category) + (e.comment ? ' · ' + esc(e.comment) : '') + (e.date ? '<br>' + esc(niceDate(e.date, true)) : ''); }
function askEdit(e) {
  dialog('Edit this entry?', entryLine(e), [{ label: 'Cancel' }, { label: 'Edit', run: function () { openAdd({ edit: e }); } }]);
}
function askDelete(e) {
  dialog('Delete this entry?', entryLine(e) + '<br><br>' + (e.pending ? 'It hasn’t been synced yet, so it can’t go to the trash. This deletes it for good.' : 'It moves to the trash, where you can restore it for 30 days.'),
    [{ label: 'Cancel' }, { label: 'Delete', danger: true, run: function () { doDelete(e); } }]);
}
function renderSummary(el, y) {
  var body = el.querySelector('[data-body]'), tot = {};
  (y.totals || []).forEach(function (t) { tot[t.label.toLowerCase()] = t.value; });
  var cats = (y.categories || []).slice().sort(function (a, b) { return b.value - a.value; });
  var total = tot['total'] != null ? tot['total'] : cats.reduce(function (a, c) { return a + c.value; }, 0), inc = tot['total ot income'], diff = tot['difference'];
  var max = Math.max.apply(null, cats.map(function (c) { return c.value; }).concat([1]));
  var html = '<div class="hero' + (diff < 0 ? ' neg' : '') + '" style="margin-top:16px"><div class="label-l">Total spent</div><div class="amt display-s num">' + bigMoney(total) + '</div>' +
    (diff != null ? '<span class="assist label-l">' + ic(diff < 0 ? 'trendDown' : 'trendUp') + (diff < 0 ? 'Over income by ' + money(-diff) : 'Saved ' + money(diff)) + '</span>' : '') + '</div>';
  if (inc != null) html += '<div class="tiles"><div class="tile"><div class="label-m">Total income</div><div class="title-l num">' + money(inc) + '</div></div><div class="tile"><div class="label-m">Difference</div><div class="title-l num" style="' + (diff < 0 ? 'color:var(--error)' : '') + '">' + money(diff) + '</div></div></div>';
  html += '<div class="section-h"><div class="title-s">By category · highest first</div></div><div class="card" style="margin:0 16px">' + cats.map(function (c, i) {
    return (i ? '<div class="divider"></div>' : '') + '<div class="li"><div class="avatar">' + cic(catIcon(c.label)) + '</div><div class="txt"><div class="body-l">' + esc(c.label) + '</div><div class="progress"><i style="width:' + (c.value / max * 100).toFixed(1) + '%"></i></div></div>' +
      '<div class="trail"><div class="title-s num">' + money(c.value) + '</div><div class="body-s muted num">' + (total ? Math.round(c.value / total * 100) : 0) + '%</div></div></div>';
  }).join('') + '</div>';
  body.innerHTML = html;
}

/* ================= DIALOG ================= */
function dialog(title, bodyHtml, acts, opts) {
  opts = opts || {};
  $('overlay').innerHTML = '<div class="scrim" id="dScrim"><div class="dialog" role="dialog" aria-modal="true"' + (title ? ' aria-label="' + esc(title) + '"' : '') + '>' + (title ? '<h2>' + esc(title) + '</h2>' : '') +
    '<div class="body' + (opts.list ? ' list' : '') + ' body-m"' + (opts.noPad ? ' style="padding:0"' : '') + '>' + bodyHtml + '</div>' +
    '<div class="acts">' + acts.map(function (a, i) { return '<button class="textbtn rp label-l" data-a="' + i + '"' + (a.danger ? ' style="color:var(--error)"' : '') + '>' + esc(a.label) + '</button>'; }).join('') + '</div></div></div>';
  hydrateIcons($('overlay')); nameFields($('overlay'));
  $('dScrim').onclick = function (e) { if (e.target.id === 'dScrim' && !opts.modal) closeOverlay(); };
  Array.prototype.forEach.call($('overlay').querySelectorAll('[data-a]'), function (b) { b.onclick = function () { var a = acts[+b.getAttribute('data-a')]; if (!a.keep) closeOverlay(); if (a.run) a.run(); }; });
}
function openIncome(name, f) {
  dialog('Edit ' + f.incomeLabel, '<div class="body-m" style="margin-bottom:20px">Updates the income for “' + esc(name) + '”.</div>' +
    '<div class="field prefix filled" style="margin:0"><span class="pre">' + esc(CUR.sym) + '</span><input id="iVal" inputmode="numeric" value="' + amtText(f.income || 0) + '"><label>Amount</label><div class="support" id="iErr"></div></div>',
    [{ label: 'Cancel' }, { label: 'Save', keep: true, run: function () {
      var v = parseAmt($('iVal').value);
      if (!/\d/.test($('iVal').value)) { $('iErr').textContent = 'Enter a number'; return; }
      closeOverlay();
      guard(DB.setIncome(S.activeId, tabInfo(name), v)).then(function () { snack('Income updated'); loadMonth(name); loadActive(); }).catch(function (e) { if (!e.auth) snack(e.message); });
    } }]);
  setTimeout(function () { var i = $('iVal'); amountBox(i); i.focus(); i.select(); }, 60);
}

function openOtherIncome(name) {
  if (!canEdit() || !S.activeId) return;
  dialog('Add other income', '<div class="body-m" style="margin-bottom:20px">Adds to what you have in hand for “' + esc(name) + '”. It doesn’t repeat next month.</div>' +
    '<div class="field prefix" style="margin:0 0 16px"><span class="pre">' + esc(CUR.sym) + '</span><input id="oAmt" inputmode="numeric" autocomplete="off"><label>Amount</label><div class="support" id="oAmtErr"></div></div>' +
    '<div class="field" style="margin:0"><input id="oSrc" autocomplete="off" maxlength="40"><label>Source</label><div class="support" id="oSrcErr">e.g. Freelance, Bonus, Rent received</div></div>',
    [{ label: 'Cancel' }, { label: 'Add', keep: true, run: function () {
      var v = parseAmt($('oAmt').value), src = $('oSrc').value.replace(/^[=\s]+/, '').trim();
      $('oAmtErr').textContent = v ? '' : 'Enter an amount'; $('oAmt').parentNode.classList.toggle('err', !v);
      $('oSrcErr').textContent = src ? '' : 'Enter where it came from'; $('oSrc').parentNode.classList.toggle('err', !src);
      if (!v || !src) { $(v ? 'oSrc' : 'oAmt').focus(); return; }
      haptic(); closeOverlay(); snack('Adding…');
      saveOtherIncome(name, DB.addOtherIncome(S.activeId, tabInfo(name), src, v), money(v) + ' added from ' + src);
    } }]);
  ['oAmt', 'oSrc'].forEach(function (k) { var i = $(k); i.oninput = function () { i.parentNode.classList.toggle('filled', !!i.value); i.parentNode.classList.remove('err'); $(k + 'Err').textContent = k === 'oSrc' ? 'e.g. Freelance, Bonus, Rent received' : ''; }; });
  amountBox($('oAmt'));
  setTimeout(function () { $('oAmt') && $('oAmt').focus(); }, 60);
}
function confirmRemoveIncome(name, it) {
  dialog('Remove this income?', esc(it.label) + ' · ' + money(it.value) + '<br><br>This removes it from the ' + esc(name) + ' sheet.', [{ label: 'Cancel' }, { label: 'Remove', danger: true, run: function () {
    snack('Removing…'); saveOtherIncome(name, DB.removeOtherIncome(S.activeId, tabInfo(name), it), 'Income removed');
  } }]);
}
function saveOtherIncome(name, p, done) {
  guard(p).then(function () { snack(done); return loadMonth(name); }).catch(function (e) { if (!e.auth) snack('Couldn’t save: ' + e.message); });
}

/* ================= ADD ENTRY ================= */
function defaultDateFor(name) {
  var info = tabInfo(name), k = info && info.key;
  if (!k || k === nowKey()) return today();
  var y = Math.floor(k / 100), m = k % 100;
  if (k > nowKey()) return y + '-' + pad2(m) + '-01';
  return iso(new Date(y, m, 0));
}
function openAdd(opts) {
  opts = opts || {};
  var ed = opts.edit || null;
  var target = ed ? ed.tab : (opts.tab || currentName());
  if (!target || !canEdit()) return;
  var cats = categoryNames(target), chosen = ed ? ed.category : (opts.category || '');
  if (chosen && cats.indexOf(chosen) < 0) cats = cats.concat([chosen]);
  var el = pushPage(
    '<header class="appbar"><button class="iconbtn rp on-surface" data-back aria-label="Close"><svg class="i" data-i="close"></svg></button>' +
    '<div class="title title-l" style="padding-inline-start:4px">' + (ed ? 'Edit entry' : 'Add entry') + '</div><button class="textbtn rp label-l" id="aSaveTop">Save</button></header>' +
    '<div class="scroller">' +
      '<div class="field big prefix filled" id="fAmtWrap" style="margin-top:12px"><span class="pre">' + esc(CUR.sym) + '</span><input id="fAmt" class="num" autocomplete="off" enterkeyhint="next" placeholder="0"><label>Amount</label><div class="support" id="fAmtErr"></div></div>' +
      '<div class="section-h" style="padding-top:4px"><div class="title-s">Category</div><div class="body-s muted" id="fCatName">' + (chosen ? esc(chosen) : 'Pick one') + '</div></div>' +
      '<div class="catgrid' + (cats.length > 9 ? ' many' : '') + '" id="fCats">' + cats.map(function (c) {
        return '<button class="cattile rp' + (c === chosen ? ' on' : '') + '" data-c="' + esc(c) + '"><div class="ic">' + cic(catIcon(c)) + '</div><div class="label-m" translate="no">' + esc(c) + '</div></button>';
      }).join('') + '</div><div class="cat-err" id="fCatErr"></div>' +
      '<div class="field" id="fComWrap" style="margin-top:20px"><input id="fCom" autocomplete="off" enterkeyhint="done"><label>Comments (optional)</label><svg class="i trail-i" data-i="comment"></svg></div>' +
      '<div class="field filled"><input id="fDate" type="date" value="' + defaultDateFor(target) + '"><label>Date</label><svg class="i trail-i" data-i="calDay"></svg><div class="support" id="fDateTxt"></div></div>' +
      '<div class="dayquick" id="fDays"><button class="chip rp label-l" data-d="0">Today</button><button class="chip rp label-l" data-d="1">Yesterday</button></div>' +
      '<button class="selectfield" id="fTab" style="margin-top:4px"><span class="flabel">Month sheet</span>' + ic('cal') + '<span class="val" id="fTabName">' + esc(target) + '</span>' + ic('down') + '</button>' +
    '</div><div class="page-foot"><button class="btn filled block rp" id="aSave">' + ic('check') + (ed ? 'Save changes' : 'Save entry') + '</button></div>', { up: true, name: 'add' });
  var amt = el.querySelector('#fAmt'), com = el.querySelector('#fCom'), date = el.querySelector('#fDate');
  if (ed) {
    amt.value = amtText(ed.amount);
    com.value = ed.comment || ''; el.querySelector('#fComWrap').classList.toggle('filled', !!com.value);
    if (ed.date) date.value = ed.date;
  }
  function dayAgo(n) { var x = new Date(); x.setDate(x.getDate() - n); return iso(x); }
  function syncDate() {
    el.querySelector('#fDateTxt').textContent = niceDate(date.value || today(), true);
    Array.prototype.forEach.call(el.querySelectorAll('#fDays .chip'), function (b) { var on = date.value === dayAgo(+b.getAttribute('data-d')); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  }
  Array.prototype.forEach.call(el.querySelectorAll('#fDays .chip'), function (b) { b.onclick = function () { haptic(); date.value = dayAgo(+b.getAttribute('data-d')); syncDate(); }; });
  amt.onkeydown = function (e) { if (e.key === 'Enter') amt.blur(); }; // puts the keyboard away so every category shows
  syncDate(); date.onchange = syncDate;
  el.querySelector('#fTab').onclick = function () {
    var list = S.t.months.filter(function (m) { return m.key; }).slice(0, 12);
    dialog('Add to which month?', list.map(function (m) { return '<button class="radio-li rp body-l' + (m.name === target ? ' on' : '') + '" data-m="' + esc(m.name) + '"><span class="radio"></span><span>' + esc(m.name) + '</span>' + (m.name === currentName() ? '<span class="label-m" style="margin-inline-start:auto;color:var(--primary)">Current</span>' : '') + '</button>'; }).join(''), [{ label: 'Cancel' }], { list: true });
    Array.prototype.forEach.call($('overlay').querySelectorAll('[data-m]'), function (b) {
      b.onclick = function () { closeOverlay(); target = b.getAttribute('data-m'); el.querySelector('#fTabName').textContent = target; date.value = defaultDateFor(target); syncDate(); };
    });
  };
  com.oninput = function () { el.querySelector('#fComWrap').classList.toggle('filled', !!com.value); };
  com.onkeydown = function (e) { if (e.key === 'Enter') com.blur(); };
  amountBox(amt, function () { el.querySelector('#fAmtWrap').classList.remove('err'); el.querySelector('#fAmtErr').textContent = ''; });
  Array.prototype.forEach.call(el.querySelectorAll('#fCats .cattile'), function (b) {
    b.onclick = function () {
      haptic(); chosen = b.getAttribute('data-c');
      Array.prototype.forEach.call(el.querySelectorAll('#fCats .cattile'), function (x) { x.classList.toggle('on', x === b); });
      el.querySelector('#fCatName').textContent = chosen; el.querySelector('#fCatErr').textContent = '';
    };
  });
  var was = [amt.value, com.value, chosen, date.value, target].join('|');
  pageStack[pageStack.length - 1].guard = function () { return ed ? [amt.value, com.value, chosen, date.value, target].join('|') !== was : !!(amt.value || com.value.trim()); };
  if (!ed) setTimeout(function () { amt.focus(); }, 280);
  function save() {
    if (el.classList.contains('out')) return; // already saved and closing: a second tap must not save again
    var a = parseAmt(amt.value);
    if (!a) { el.querySelector('#fAmtWrap').classList.add('err'); el.querySelector('#fAmtErr').textContent = 'Enter an amount'; amt.focus(); return; }
    if (!chosen) { el.querySelector('#fCatErr').textContent = 'Choose a category'; el.querySelector('#fCats').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    haptic();
    if (ed) { saveEdit(ed, { tab: target, category: chosen, amount: a, comment: com.value.trim(), date: date.value || ed.date || today() }); return; }
    var by = { name: (S.user && S.user.name) || '', email: (S.user && S.user.email) || '' };
    var entry = { id: 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), sheetId: S.activeId, tab: target, tabId: (tabInfo(target) || {}).sheetId, category: chosen, amount: a, comment: com.value.trim(), date: date.value || today(), by: by, addedBy: { name: by.name, email: by.email, at: '' } };
    queue = store('queue') || []; queue.push(entry); store('queue', queue); noteSpending([], Date.now());
    popPage(); renderHome(); refreshOpenMonth(target);
    snack(money(a) + ' added to ' + target + ' · ' + chosen);
    flushQueue();
  }
  el.querySelector('#aSave').onclick = save; el.querySelector('#aSaveTop').onclick = save;
}
function saveEdit(e, n) {
  var same = n.tab === e.tab && n.category === e.category && Number(n.amount) === Number(e.amount) && n.comment === (e.comment || '') && n.date === e.date;
  if (same) { popPage(); return; }
  // Not synced yet: just change the queued entry on this phone.
  if (e.pending) {
    queue.forEach(function (q) { if (q.id === e.id) Object.assign(q, n, { tabId: (tabInfo(n.tab) || {}).sheetId }); }); store('queue', queue);
    popPage(); closeDetail(); renderHome(); refreshOpenMonth(e.tab); if (n.tab !== e.tab) refreshOpenMonth(n.tab);
    snack('Entry updated'); flushQueue(); return;
  }
  if (e.local && !e.row) { snack('Still syncing — try again in a moment'); return; }
  var from = tabInfo(e.tab), to = tabInfo(n.tab);
  if (!from || !to) { snack('Couldn’t find that month sheet. Refresh and try again.'); return; }
  popPage(); closeDetail(); snack('Saving changes…');
  var by = { name: (S.user && S.user.name) || '', email: (S.user && S.user.email) || '' };
  var p = n.tab === e.tab ? DB.updateEntry(S.activeId, from, e, n, by) : DB.moveEntry(S.activeId, from, to, e, Object.assign({ by: by }, n));
  guard(p).then(function () {
    recent = recent.filter(function (r) { return !(r.sheetId === S.activeId && r.tab === e.tab && r.row === e.row); });
    var d = S.months[e.tab];
    if (d) {
      if (n.tab === e.tab) d.entries.forEach(function (x) { if (x.row === e.row) Object.assign(x, { category: n.category, amount: n.amount, comment: n.comment, date: n.date }); });
      else d.entries = d.entries.filter(function (x) { return x.row !== e.row; });
    }
    renderHome(); refreshOpenMonth(e.tab); snack(n.tab === e.tab ? 'Entry updated' : 'Entry moved to ' + n.tab);
    loadMonth(e.tab); if (n.tab !== e.tab) loadMonth(n.tab);
  }).catch(function (err) { if (!err.auth) snack('Couldn’t save: ' + err.message); loadMonth(e.tab); if (n.tab !== e.tab) loadMonth(n.tab); });
}

/* ================= CREATE MONTH ================= */
function suggestNewMonth(t) {
  var keys = (t ? t.months : []).map(function (m) { return m.key || 0; });
  var now = nowKey();
  if (keys.indexOf(now) < 0) return { key: now };
  var newest = Math.max.apply(null, keys.concat([now]));
  var y = Math.floor(newest / 100), m = newest % 100 + 1; if (m > 12) { m = 1; y++; }
  return { key: y * 100 + m };
}
/** A person who is looking at someone else's sheet and has none of their own. */
function canStartOwn() { return !!(S.activeId && !isOwner() && !S.sheets.some(function (s) { return s.role === 'owner'; })); }
/** Their own sheet, next to the shared one. One they already made on another phone is opened instead. */
function startOwn() {
  if (!navigator.onLine) { snack('You’re offline. Try again when you’re connected.'); return; }
  haptic(); snack('Checking…');
  guard(DB.findOwnSheet()).then(function (f) {
    $('snackHost').innerHTML = '';
    if (!canStartOwn()) return;
    if (f) { addSheetFromFile(f, 'owner'); switchSheet(f.id); } else openCreate(true);
  }).catch(function (e) { if (!e.auth) snack('Couldn’t open it: ' + e.message); });
}
/** Why Google would not make the file, in words that help. */
function createRefused(e) {
  var who = esc((S.user && S.user.email) || 'this account');
  if (e.why === 'full') return snack(e.message);
  if (e.why === 'scope') return dialog('Hisaab needs your permission', 'Google didn’t give Hisaab permission to keep a sheet in your Drive. Sign in again and allow it when Google asks.', [{ label: 'Close' }, { label: 'Sign in again', run: function () { DB.login({ consent: true }); } }]);
  dialog('Google didn’t allow a new sheet', 'Google refused to make a sheet for <b>' + who + '</b>. Check that you can make a new sheet in the Google Sheets app with this account. If you can, sign in to Hisaab again and retry.', [{ label: 'Close' }, { label: 'Sign in again', run: function () { DB.login({ consent: true }); } }]);
}
/** own: make the person's own first sheet while a shared one is on show. */
function openCreate(own) {
  own = own === true;
  if (!own && S.activeId && !canEdit()) return;
  var T = own ? null : S.t, target = own ? null : S.activeId;
  var sug = suggestNewMonth(T).key, st = { year: Math.floor(sug / 100), month: sug % 100, hide: true };
  var tpl = own ? null : currentName(), f = tpl ? figures(tpl) : { income: null, incomeLabel: 'Income' }, fresh = !tpl;
  var exists = function (y, m) { return T && T.months.some(function (t) { return t.key === y * 100 + m; }); };
  var el = pushPage('<header class="appbar"><button class="iconbtn rp on-surface" data-back aria-label="Close"><svg class="i" data-i="close"></svg></button><div class="title title-l" style="padding-inline-start:4px">New month sheet</div></header>' +
    '<div class="scroller"><div data-body></div></div><div class="page-foot"><button class="btn filled block rp" data-create></button></div>', { up: true, name: 'create' });
  var catsCount = (!own && S.cats.length) || (S.months[tpl] && S.months[tpl].categories.length) || DB.DEFAULT_CATEGORIES.length;
  var incVal = f.income != null ? String(f.income) : '';
  function render() {
    var name = MONTHS[st.month - 1] + " '" + String(st.year).slice(-2);
    var html = '<div class="yearsel"><button class="iconbtn rp on-surface" data-y="-1" aria-label="Previous year">' + ic('back') + '</button><div class="headline-s num">' + st.year + '</div><button class="iconbtn rp on-surface" data-y="1" aria-label="Next year" style="transform:scaleX(-1)">' + ic('back') + '</button></div>' +
      '<div class="mgrid">' + MONTHS.map(function (m, i) { var ex = exists(st.year, i + 1); return '<button class="mchip rp label-l' + (st.month === i + 1 && !ex ? ' on' : '') + '" data-mo="' + (i + 1) + '"' + (ex ? ' disabled' : '') + '>' + (ex ? ic('check') : '') + m.slice(0, 3) + '</button>'; }).join('') + '</div>' +
      (T && T.months.length ? '<div class="body-s muted" style="padding:0 16px">Months with ✓ already have a sheet.</div>' : '') +
      '<div class="field prefix' + (incVal ? ' filled' : '') + '" style="margin-top:24px"><span class="pre">' + esc(CUR.sym) + '</span><input id="cInc" value="' + (incVal ? esc(amtText(incVal)) : '') + '"><label>' + esc(f.incomeLabel) + ' for ' + esc(name) + '</label><div class="support">' + (tpl ? 'Copied from ' + esc(tpl) + ' — change it if needed' : 'Optional — your monthly income or budget') + '</div></div>' +
      '<div class="preview">' + ic('info') + '<div class="body-m">' + (fresh
        ? (target ? 'Adds a tab <b>' + esc(name) + '</b> to your sheet' : 'Creates your own Google Sheet “Hisaab – ' + esc((S.user && S.user.name) || 'My') + ' expenses” in your Drive with a tab <b>' + esc(name) + '</b>') + ' and ' + catsCount + ' starter categories. Only you can see it until you share it.'
        : 'Creates a new tab <b>' + esc(name) + '</b> with the same ' + catsCount + ' categories and formulas as <b>' + esc(tpl) + '</b>. Daily expenses and other income start empty.') + '</div></div>' +
      (tpl ? '<button class="switchrow rp" data-hide><div class="txt"><div class="body-l">Hide ' + esc(tpl) + ' in the sheet</div><div class="body-m muted">It stays in the app under “View monthly expenses”</div></div><span class="switch' + (st.hide ? ' on' : '') + '"></span></button>' : '');
    el.querySelector('[data-body]').innerHTML = html; nameFields(el);
    var dup = exists(st.year, st.month), btn = el.querySelector('[data-create]');
    btn.disabled = dup; btn.innerHTML = ic('newMonth') + (dup ? esc(name) + ' already exists' : 'Create ' + esc(name));
    Array.prototype.forEach.call(el.querySelectorAll('[data-y]'), function (b) { b.onclick = function () { st.year += +b.getAttribute('data-y'); render(); }; });
    Array.prototype.forEach.call(el.querySelectorAll('[data-mo]'), function (b) { b.onclick = function () { haptic(); st.month = +b.getAttribute('data-mo'); render(); }; });
    var h = el.querySelector('[data-hide]'); if (h) h.onclick = function () { st.hide = !st.hide; render(); };
    var inc = el.querySelector('#cInc'); amountBox(inc, function (v) { incVal = v ? String(parseAmt(v)) : ''; });
  }
  render();
  el.querySelector('[data-create]').onclick = function () {
    var key = st.year * 100 + st.month, have = T ? T.months.map(function (m) { return m.key || 0; }) : [], before = st.month === 1 ? key - 89 : key - 1;
    var cheer = window.HisaabCheer.open({ year: st.year, month: st.month, label: MONTHS[st.month - 1] + " '" + String(st.year).slice(-2), first: !have.length, follows: have.indexOf(before) >= 0 && Math.max.apply(null, have) < key });
    var name = MONTHS[st.month - 1] + " '" + String(st.year).slice(-2), btn = el.querySelector('[data-create]');
    btn.disabled = true; btn.innerHTML = '<span class="spinner spin" style="width:18px;height:18px;border-width:2px;border-color:var(--on-primary);border-right-color:transparent"></span> Creating ' + esc(name) + '…';
    var p = target ? Promise.resolve(target) : guard(DB.createSpreadsheet(S.user)).then(function (id) {
      return guard(DB.fileInfo(id)).then(function (fi) { addSheetFromFile(fi, 'owner'); target = S.activeId = id; saveSheets(); loadCache(); renderHome(); return id; });
    });
    p.then(function (id) { return guard(DB.createMonth(id, { year: st.year, month: st.month, income: incVal, hidePrevious: st.hide })); })
      .then(function (r) {
        popPage(); S.t = null;
        // home fills in behind the greeting, so it is ready when the person goes on
        return Promise.race([loadActive().catch(function () {}), new Promise(function (ok) { setTimeout(ok, 8000); })]).then(function () { haptic(); cheer.ready(r.created, function () { offerStory(key); }); });
      })
      .catch(function (e) { cheer.close(); btn.disabled = false; render(); if (e.why) createRefused(e); else if (!e.auth) snack('Couldn’t create: ' + e.message); });
  };
}

/* ================= CATEGORIES ================= */
/** Add form; pass an existing category name to edit it instead. */
function openAddCategory(old, back) {
  if (!canEdit() || !S.activeId) return;
  var icons = Object.keys(CAT_ICONS), chosen = old ? catIcon(old) : 'tag', name = old || '';
  var hint = old ? 'The new name is used in every month, including old entries' : 'e.g. School fees, Internet, Charity', label = old ? ic('check') + 'Save changes' : ic('tagPlus') + 'Add category';
  var el = pushPage('<header class="appbar"><button class="iconbtn rp on-surface" data-back aria-label="Close"><svg class="i" data-i="close"></svg></button><div class="title title-l" style="padding-inline-start:4px">' + (old ? 'Edit category' : 'Add category') + '</div></header>' +
    '<div class="scroller"><div class="field" id="cnWrap2" style="margin-top:16px"><input id="cName" autocomplete="off" maxlength="40"><label>Category name</label><div class="support" id="cnErr2">' + hint + '</div></div>' +
    '<div class="catpreview"><div class="avatar" id="cPrevIc">' + cic(chosen) + '</div><div class="body-l" id="cPrevName" style="color:var(--on-surface-variant)">Preview</div></div>' +
    '<div class="section-h"><div class="title-s">Choose an icon</div></div><div class="iconpick" id="iconPick">' +
    icons.map(function (k) { return '<button class="rp' + (k === chosen ? ' on' : '') + '" data-ic="' + k + '" aria-label="' + k + '">' + cic(k) + '</button>'; }).join('') + '</div></div>' +
    '<div class="page-foot"><button class="btn filled block rp" id="cSave">' + label + '</button></div>', { up: true, name: 'addcat', onClose: back });
  var inp = el.querySelector('#cName');
  inp.oninput = function () { name = inp.value.trim(); inp.parentNode.classList.toggle('filled', !!inp.value); el.querySelector('#cPrevName').textContent = name || 'Preview'; el.querySelector('#cPrevName').style.color = name ? 'var(--on-surface)' : 'var(--on-surface-variant)'; el.querySelector('#cnWrap2').classList.remove('err'); el.querySelector('#cnErr2').textContent = hint; };
  Array.prototype.forEach.call(el.querySelectorAll('[data-ic]'), function (b) {
    b.onclick = function () { haptic(); chosen = b.getAttribute('data-ic'); Array.prototype.forEach.call(el.querySelectorAll('[data-ic]'), function (x) { x.classList.toggle('on', x === b); }); el.querySelector('#cPrevIc').innerHTML = cic(chosen); };
  });
  if (old) { inp.value = old; inp.oninput(); } else setTimeout(function () { inp.focus(); }, 280);
  el.querySelector('#cSave').onclick = function () {
    function bad(msg) { el.querySelector('#cnWrap2').classList.add('err'); el.querySelector('#cnErr2').textContent = msg; inp.focus(); }
    if (!name) { el.querySelector('#cnWrap2').classList.add('err'); el.querySelector('#cnErr2').textContent = 'Enter a name'; inp.focus(); return; }
    if (old && name === old && chosen === catIcon(old)) { popPage(); return; }
    if (name !== old && DB.badCategoryName(name)) { bad(DB.badCategoryName(name)); return; }
    if (categoryNames(currentName()).some(function (c) { return c !== old && c.toLowerCase() === name.toLowerCase(); })) { el.querySelector('#cnWrap2').classList.add('err'); el.querySelector('#cnErr2').textContent = '“' + name + '” already exists'; return; }
    if (old && flushing) { snack('Still syncing an entry — try again in a moment'); return; }
    var b = el.querySelector('#cSave'); b.disabled = true; b.textContent = old ? 'Saving…' : 'Adding…';
    if (old) { doEditCategory(old, name, chosen, function () { b.disabled = false; b.innerHTML = label; }); return; }
    guard(DB.addCategory(S.activeId, S.t, { name: name, icon: chosen }, S.user)).then(function () {
      if (S.cats.length) S.cats = S.cats.concat([{ name: name, icon: chosen }]);
      haptic(); popPage(); snack('Added “' + name + '”'); return loadActive();
    }).catch(function (e) { b.disabled = false; b.innerHTML = label; if (!e.auth) snack('Couldn’t add: ' + e.message); });
  };
}
/** Floating list of every category. Swipe left to remove, right to edit; afterwards the list comes back. */
function openCatList() {
  var edit = canEdit();
  dialog('', '<div id="catRows"></div>', edit ? [{ label: 'Add category', run: function () { openAddCategory(null, openCatList); } }] : [], { list: true });
  var dl = $('overlay').querySelector('.dialog:not(.out)'), top = document.createElement('div');
  dl.setAttribute('aria-label', 'Categories'); dl.classList.add('catlist');
  top.className = 'catlist-top';
  top.innerHTML = '<div class="row"><h2 id="catListTitle"></h2><button class="iconbtn rp" id="catListX" aria-label="Close">' + ic('close') + '</button></div>' +
    (edit ? '<div class="swipehint body-s muted">' + ic('info') + 'Swipe left to delete, or right to edit.</div>' : '');
  dl.insertBefore(top, dl.firstChild);
  $('catListX').onclick = closeOverlay;
  fillCatList();
}
function fillCatList() {
  var box = $('catRows'); if (!box) return;
  var edit = canEdit(), cats = S.cats;
  $('catListTitle').textContent = cats.length + ' categor' + (cats.length === 1 ? 'y' : 'ies');
  box.innerHTML = cats.map(function (c, i) {
    var busy = S.catBusy === c.name, tag = edit && !busy ? 'button' : 'div';
    var r = '<' + tag + ' class="li two' + (tag === 'button' ? ' rp' : '') + '" style="width:100%;text-align:start' + (busy ? ';opacity:.5' : '') + '" data-c="' + i + '"><div class="avatar">' + cic(c.icon) + '</div><div class="txt body-l">' + esc(c.name) + '</div>' + (busy ? '<span class="body-s muted">Deleting…</span>' : '') + '</' + tag + '>';
    return (i ? '<div class="divider"></div>' : '') + (tag === 'button' ? swipeRow(r) : r);
  }).join('');
  Array.prototype.forEach.call(box.querySelectorAll('button[data-c]'), function (b) {
    var n = cats[+b.getAttribute('data-c')].name;
    var go = function () { closeOverlay(); openAddCategory(n, openCatList); };
    b.onclick = go;
    bindSwipe(b, n, function () {
      if (S.catBusy) { snack('Still deleting “' + S.catBusy + '” — try again in a moment'); return; }
      confirmRemove(n, openCatList);
    }, function () { dialog('Edit “' + n + '”?', 'You can change its name and icon.', [{ label: 'Cancel', run: openCatList }, { label: 'Edit', run: go }]); });
  });
}
function openEditCategories() {
  if (!canEdit() || !S.activeId) return;
  var el = pushPage('<header class="appbar"><button class="iconbtn rp on-surface" data-back aria-label="Close"><svg class="i" data-i="close"></svg></button><div class="title title-l" style="padding-inline-start:4px">Edit category</div></header>' +
    '<div class="scroller"><div class="body-m muted" style="padding:8px 16px 12px">Select the category you want to rename or give a new icon.</div><div class="card" style="margin:0 16px">' +
    categoryNames(currentName()).map(function (n, i) { return (i ? '<div class="divider"></div>' : '') + '<button class="pickrow rp" data-n="' + esc(n) + '"><div class="avatar">' + cic(catIcon(n)) + '</div><div class="txt body-l">' + esc(n) + '</div>' + ic('edit') + '</button>'; }).join('') +
    '</div><div style="height:24px"></div></div>', { up: true, name: 'editcats' });
  Array.prototype.forEach.call(el.querySelectorAll('[data-n]'), function (b) { b.onclick = function () { openAddCategory(b.getAttribute('data-n')); }; });
}
function doEditCategory(old, name, icon, onFail) {
  var id = S.activeId;
  guard(name === old ? DB.updateCategoryIcon(id, S.t, old, icon, S.user) : DB.renameCategory(id, S.t, old, { name: name, icon: icon }, S.user)).then(function () {
    // entries still waiting on this phone must sync under the new name
    queue.concat(recent).forEach(function (q) { if (q.sheetId === id && q.category === old) q.category = name; });
    store('queue', queue);
    S.cats = S.cats.map(function (c) { return c.name === old ? Object.assign({}, c, { name: name, icon: icon }) : c; });
    haptic();
    if (findPage('addcat')) popPage();
    if (findPage('editcats')) popPage();
    snack(name === old ? 'Icon updated' : 'Renamed to “' + name + '”');
    S.months = {}; return loadActive();
  }).catch(function (e) { onFail(); if (!e.auth) snack('Couldn’t save: ' + e.message); });
}
function openRemoveCategory() {
  if (!canEdit() || !S.activeId) return;
  var names = categoryNames(currentName());
  var el = pushPage('<header class="appbar"><button class="iconbtn rp on-surface" data-back aria-label="Close"><svg class="i" data-i="close"></svg></button><div class="title title-l" style="padding-inline-start:4px">Remove category</div></header>' +
    '<div class="scroller"><div class="body-m muted" style="padding:8px 16px 12px">Select the category you want to remove.</div><div class="card" style="margin:0 16px">' +
    names.map(function (n, i) { return (i ? '<div class="divider"></div>' : '') + '<button class="pickrow rp" data-n="' + esc(n) + '"><div class="avatar">' + cic(catIcon(n)) + '</div><div class="txt body-l">' + esc(n) + '</div>' + ic('del') + '</button>'; }).join('') +
    '</div><div style="height:24px"></div></div>', { up: true, name: 'rmcat' });
  Array.prototype.forEach.call(el.querySelectorAll('[data-n]'), function (b) { b.onclick = function () { confirmRemove(b.getAttribute('data-n')); }; });
}
function confirmRemove(name, back) {
  dialog('Remove “' + name + '”?', 'It will no longer appear when adding entries or in new months.', [{ label: 'Cancel', run: back }, { label: 'Remove', danger: true, keep: true, run: function () {
    $('overlay').querySelector('.dialog .body').innerHTML = '<div style="display:flex;gap:12px;align-items:center"><span class="spinner spin"></span>Checking existing entries…</div>';
    Array.prototype.forEach.call($('overlay').querySelectorAll('[data-a]'), function (b) { b.disabled = true; });
    guard(DB.categoryUsage(S.activeId, S.t, name)).then(function (u) {
      if (!u.count) { closeOverlay(); doRemove(name, null, false); if (back) back(); return; }
      askMapping(name, u, back);
    }).catch(function (e) { closeOverlay(); if (back) back(); if (!e.auth) snack(e.message); });
  } }]);
}
function askMapping(name, usage, back) {
  var others = categoryNames(currentName()).filter(function (n) { return n !== name; }), pick = null;
  var monthsTxt = usage.months.slice(0, 3).map(function (m) { return m.name; }).join(', ') + (usage.months.length > 3 ? ' and ' + (usage.months.length - 3) + ' more' : '');
  var body = '<div class="body-m" style="padding:0 24px 12px"><b>' + usage.count + ' entr' + (usage.count === 1 ? 'y uses' : 'ies use') + ' “' + esc(name) + '”</b> (' + esc(monthsTxt) + '). Move them to another category so your totals stay right:</div>' +
    others.map(function (n) { return '<button class="opt rp" data-to="' + esc(n) + '"><span class="radio"></span><span class="txt body-l" style="color:var(--on-surface)">' + esc(n) + '</span></button>'; }).join('') +
    '<button class="opt rp" data-to=""><span class="radio"></span><span class="txt"><span class="body-l" style="color:var(--on-surface);display:block">Keep old entries as they are</span><span class="body-s">Past months keep “' + esc(name) + '”; it’s removed from this month on</span></span></button>';
  dialog('Move existing entries', body, [{ label: 'Cancel', run: back }, { label: 'Move & remove', danger: true, keep: true, run: function () {
    if (pick === null) { snack('Choose where the entries should go, or Cancel'); return; }
    closeOverlay(); doRemove(name, pick || null, !pick); if (back) back();
  } }], { list: true, noPad: true });
  Array.prototype.forEach.call($('overlay').querySelectorAll('[data-to]'), function (b) {
    b.onclick = function () { pick = b.getAttribute('data-to'); Array.prototype.forEach.call($('overlay').querySelectorAll('[data-to]'), function (x) { x.classList.toggle('on', x === b); }); };
  });
}
function doRemove(name, mapTo, keepHistory) {
  S.catBusy = name;
  snack('Removing “' + name + '”' + (mapTo ? ' and moving entries to “' + mapTo + '”' : '') + '…');
  guard(DB.removeCategory(S.activeId, S.t, name, mapTo, keepHistory, S.user)).then(function () {
    S.catBusy = ''; S.cats = S.cats.filter(function (c) { return c.name !== name; }); fillCatList(); haptic(); var p = findPage('rmcat'); if (p) popPage();
    snack('Removed “' + name + '”' + (mapTo ? ' · entries moved to “' + mapTo + '”' : ''));
    S.months = {}; return loadActive();
  }).catch(function (e) { S.catBusy = ''; fillCatList(); if (!e.auth) snack('Couldn’t remove: ' + e.message); });
}

/* ================= DETAIL ================= */
function closeDetail() { var p = pageStack[pageStack.length - 1]; if (p && p.name === 'detail') popPage(); }
function openDetail(e) {
  var edit = canEdit();
  var el = pushPage('<header class="appbar"><button class="iconbtn rp on-surface" data-back aria-label="Back"><svg class="i" data-i="back"></svg></button><div class="title title-l" style="padding-inline-start:4px">Entry</div>' +
    '</header>' +
    '<div class="scroller"><div class="detail-head"><div class="avatar lg">' + cic(catIcon(e.category)) + '</div><div class="display-s num" style="margin-top:8px">' + bigMoney(e.amount) + '</div><div class="title-m muted" translate="no">' + esc(e.category) + '</div></div>' +
    '<div class="card" style="margin:0 16px">' +
      '<div class="set-li">' + ic('calDay') + '<div class="txt"><div class="label-m muted">Date</div><div class="body-l">' + esc(niceDate(e.date, true)) + '</div></div></div><div class="divider"></div>' +
      '<div class="set-li">' + ic('comment') + '<div class="txt"><div class="label-m muted">Comments</div><div class="body-l" style="word-break:break-word">' + (e.comment ? '<span translate="no">' + esc(e.comment) + '</span>' : '<span class="muted">No comment</span>') + '</div></div></div><div class="divider"></div>' +
      '<div class="set-li">' + ic('account') + '<div class="txt"><div class="label-m muted">Added by</div><div class="body-l">' + (e.addedBy
        ? esc(e.addedBy.name || e.addedBy.email) + (whoLabel(e.addedBy) === 'You' ? ' (you)' : '') + '</div><div class="body-s muted">' + esc(e.addedBy.email || '') + (e.addedBy.at ? ' · ' + esc(niceDate(e.addedBy.at.slice(0, 10))) + ' at ' + esc(e.addedBy.at.slice(11)) : '')
        : '<span class="muted">Not recorded</span></div><div class="body-s muted">Added before Hisaab tracked this, or typed directly in the sheet') + '</div></div></div><div class="divider"></div>' +
      '<div class="set-li">' + ic(e.pending ? 'sync' : 'check') + '<div class="txt"><div class="label-m muted">Month sheet</div><div class="body-l">' + esc(e.tab) + (e.pending ? ' · waiting to sync' : '') + '</div></div></div>' +
    '</div>' + (edit ? '<div class="actions-row" style="margin-top:16px"><button class="btn filled rp" id="dEdit">' + ic('edit') + 'Edit entry</button></div><div class="actions-row"><button class="btn tonal rp" id="dDup">' + ic('copy') + 'Add similar</button><button class="btn danger rp" id="dDel">' + ic('del') + 'Delete</button></div>' : '') + '</div>', { name: 'detail' });
  if (!edit) return;
  var goEdit = function () { haptic(); openAdd({ edit: e }); };
  el.querySelector('#dEdit').onclick = goEdit;
  el.querySelector('#dDup').onclick = function () { popPage(); setTimeout(function () { openAdd({ tab: e.tab, category: e.category }); }, 120); };
  var ask = function () { askDelete(e); };
  el.querySelector('#dDel').onclick = ask;
}
function doDelete(e) {
  if (e.pending) { queue = queue.filter(function (q) { return q.id !== e.id; }); store('queue', queue); closeDetail(); renderHome(); refreshOpenMonth(e.tab); snack('Entry deleted'); return; }
  if (e.local && !e.row) { snack('Still syncing — try again in a moment'); return; }
  closeDetail(); snack('Deleting…');
  var sid = S.activeId;
  guard(DB.trashEntry(sid, tabInfo(e.tab), e, S.user)).then(function (tid) {
    recent = recent.filter(function (r) { return r.id !== e.id; });
    var d = S.months[e.tab]; if (d) d.entries = d.entries.filter(function (x) { return !(x.row === e.row && x.amount === e.amount && x.category === e.category); });
    renderHome(); refreshOpenMonth(e.tab); snack('Moved to trash', 'Undo', function () { if (S.activeId === sid) restoreEntry(tid, e.category, e.tab); }); loadMonth(e.tab);
  }).catch(function (err) { if (!err.auth) snack('Couldn’t delete: ' + err.message); loadMonth(e.tab); });
}

/* ================= TRASH ================= */
function restoreEntry(tid, category, month) {
  snack('Restoring…');
  return guard(DB.restoreTrash(S.activeId, S.t, tid, category)).then(function (name) {
    snack('Restored to ' + name); renderHome(); loadMonth(name); return true;
  }).catch(function (e) { if (!e.auth) snack('Couldn’t restore: ' + e.message); return false; });
}
function openTrash() {
  if (!S.activeId) return;
  var id = S.activeId, edit = canEdit(), items = null, shared = S.sheets.some(function (s) { return s.id === id && s.role !== 'owner'; });
  var el = pushPage('<header class="appbar"><button class="iconbtn rp on-surface" data-back aria-label="Back"><svg class="i" data-i="back"></svg></button><div class="title title-l" style="padding-inline-start:4px">Trash</div>' +
    '<button class="textbtn rp label-l hidden" data-empty style="color:var(--error)">Empty trash</button></header><div class="linear" data-loading></div><div class="scroller"><div data-body></div></div>', { name: 'trash' });
  var body = el.querySelector('[data-body]'), emptyBtn = el.querySelector('[data-empty]');
  function busy(on) { el.querySelector('[data-loading]').classList.toggle('hidden', !on); }
  function load() {
    busy(true);
    return guard(DB.listTrash(id, edit)).then(function (l) { items = l; busy(false); draw(); }).catch(function (e) {
      busy(false); if (e.auth) return;
      body.innerHTML = '<div class="empty">' + ic('cloudOff') + '<div class="title-m" style="color:var(--on-surface)">Couldn’t open the trash</div><div class="body-m" style="margin:6px 0 16px">' + esc(e.message) + '</div><button class="btn tonal rp" data-retry>Try again</button></div>';
      body.querySelector('[data-retry]').onclick = load;
    });
  }
  function draw() {
    emptyBtn.classList.toggle('hidden', !edit || !items.length);
    if (!items.length) { body.innerHTML = '<div class="empty">' + ic('del') + '<div class="title-m" style="color:var(--on-surface)">Trash is empty</div><div class="body-m" style="margin-top:6px">Entries you delete stay here for 30 days.</div></div>'; return; }
    body.innerHTML = '<div class="body-m muted" style="padding:8px 16px 12px">Entries are deleted for good after 30 days. ' + (shared || edit ? 'Everyone who shares this sheet sees the same trash.' : '') + (edit ? '' : ' You have view-only access.') + '</div>' +
      items.map(function (x, i) {
        var who = whoLabel(x.by);
        return '<div class="card trashcard"><div class="li"><div class="avatar">' + cic(catIcon(x.category)) + '</div><div class="txt"><div class="body-l">' + esc(x.category) + '</div><div class="body-m muted">' + esc((x.comment ? x.comment + ' · ' : '') + (x.date ? niceDate(x.date) : 'No date')) + '</div></div><div class="trail title-m num">' + money(x.amount) + '</div></div>' +
          '<div class="body-s muted" style="padding:0 16px">From ' + esc(x.tab) + ' · deleted ' + (who ? 'by ' + esc(who) + ', ' : '') + ago(x.at) + '<br><b>' + (x.daysLeft === 1 ? '1 day' : x.daysLeft + ' days') + ' left</b></div>' +
          (edit ? '<div class="trashacts"><button class="textbtn rp label-l" data-del="' + i + '" style="color:var(--error)">Delete forever</button><button class="btn tonal rp" data-res="' + i + '">Restore</button></div>' : '<div style="height:12px"></div>') + '</div>';
      }).join('') + '<div style="height:24px"></div>';
    Array.prototype.forEach.call(body.querySelectorAll('[data-res]'), function (b) { b.onclick = function () { haptic(); restore(items[+b.getAttribute('data-res')]); }; });
    Array.prototype.forEach.call(body.querySelectorAll('[data-del]'), function (b) { b.onclick = function () {
      var x = items[+b.getAttribute('data-del')];
      dialog('Delete forever?', entryLine(x) + '<br><br>You can’t restore it after this.', [{ label: 'Cancel' }, { label: 'Delete forever', danger: true, run: function () { wipe([x.id], 'Deleted forever'); } }]);
    }; });
  }
  function wipe(ids, msg) { busy(true); guard(DB.deleteTrash(id, ids)).then(function () { snack(msg); return load(); }).catch(function (e) { busy(false); if (!e.auth) snack('Couldn’t delete: ' + e.message); }); }
  function restore(x) {
    var names = S.cats.map(function (c) { return c.name; });
    function go(cat) { busy(true); restoreEntry(x.id, cat, x.tab).then(function () { if (el.isConnected) load(); }); }
    if (!names.length || names.indexOf(x.category) >= 0) { go(null); return; }
    // its category was removed since: without a choice it wouldn't be counted in the month's category list
    var pick = null;
    dialog('Choose a category', '<div class="body-m" style="padding:0 24px 12px">“' + esc(x.category) + '” is no longer one of your categories. Restore this entry as:</div>' + names.concat(['']).map(function (n) {
      return '<button class="opt rp" data-to="' + esc(n) + '"><span class="radio"></span><span class="txt body-l" style="color:var(--on-surface)">' + (n ? esc(n) : 'Keep “' + esc(x.category) + '”') + '</span></button>'; }).join(''),
      [{ label: 'Cancel' }, { label: 'Restore', keep: true, run: function () { if (pick === null) { snack('Choose a category first'); return; } closeOverlay(); go(pick || null); } }], { list: true, noPad: true });
    Array.prototype.forEach.call($('overlay').querySelectorAll('[data-to]'), function (b) { b.onclick = function () { pick = b.getAttribute('data-to'); Array.prototype.forEach.call($('overlay').querySelectorAll('[data-to]'), function (y) { y.classList.toggle('on', y === b); }); }; });
  }
  emptyBtn.onclick = function () { dialog('Empty trash?', 'This deletes ' + (items.length === 1 ? '1 entry' : items.length + ' entries') + ' forever, for everyone who shares this sheet.', [{ label: 'Cancel' }, { label: 'Empty trash', danger: true, run: function () { wipe(null, 'Trash emptied'); } }]); };
  load();
}
/** Hisaab has no server, so expired trash is cleared when someone who can edit opens the app (at most once a day per phone). */
function cleanTrash() {
  var id = S.activeId, k = 'trashClean', done = store(k) || {};
  if (!id || !canEdit() || done[id] === today()) return;
  DB.listTrash(id, true).then(function () { var d = store(k) || {}; d[id] = today(); store(k, d); }).catch(function () {});
}

/* ================= APP COLOR ================= */
function colorName() { var c = store('color') || ''; return (COLORS.filter(function (x) { return x[0] === c; })[0] || COLORS[0])[1]; }
function openTheme() {
  var el = pushPage('<header class="appbar"><button class="iconbtn rp on-surface" data-back aria-label="Back"><svg class="i" data-i="back"></svg></button><div class="title title-l" style="padding-inline-start:4px">Theme and color</div></header><div class="scroller"><div data-body></div></div>', { name: 'theme' });
  function draw() {
    var mode = store('theme') || '', col = store('color') || '';
    el.querySelector('[data-body]').innerHTML = '<div class="section-h"><div class="title-s">Brightness</div></div><div class="modes" role="radiogroup" aria-label="Brightness">' + [['', 'Same as phone', 'set'], ['light', 'Light', 'sun'], ['dark', 'Dark', 'moon']].map(function (m) {
      return '<button class="rp label-l' + (m[0] === mode ? ' on' : '') + '" role="radio" aria-checked="' + (m[0] === mode) + '" data-mode="' + m[0] + '">' + (m[2] === 'set' ? ic('phone') : ic(m[2])) + m[1] + '</button>'; }).join('') + '</div>' +
      '<div class="section-h"><div class="title-s">Color</div></div><div class="colors" role="radiogroup" aria-label="Color">' + COLORS.map(function (c) {
        return '<button class="rp label-l' + (c[0] === col ? ' on' : '') + '" role="radio" aria-checked="' + (c[0] === col) + '" data-col="' + c[0] + '"><span class="dotc" style="background:' + c[2] + '">' + (c[0] === col ? ic('check') : '') + '</span>' + c[1] + '</button>'; }).join('') + '</div>' +
      '<div class="body-s muted" style="padding:16px">This changes Hisaab on this phone only. Overspent amounts and delete buttons stay red.</div>';
    Array.prototype.forEach.call(el.querySelectorAll('[data-mode]'), function (b) { b.onclick = function () { haptic(); store('theme', b.getAttribute('data-mode') || null); applyTheme(); draw(); }; });
    Array.prototype.forEach.call(el.querySelectorAll('[data-col]'), function (b) { b.onclick = function () { haptic(); store('color', b.getAttribute('data-col') || null); applyTheme(); draw(); }; });
  }
  draw();
}

window.addEventListener('online', function () { flushQueue(); });
window.HisaabApp = { boot: boot, S: S };
boot();
})();
