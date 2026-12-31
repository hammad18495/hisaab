/* Hisaab insights: an animated summary of all time, or of any months or days the person picks, worked out on the phone from the user's own sheet. */
(function () {
'use strict';
var DB = window.HisaabDB, SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function add(a, b) { return a + b; }
function by(k) { return function (a, b) { return b[k] - a[k]; }; }
var FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/* ---------- periods ----------
   null = all time · { m: [from, to] } = whole months (yyyymm) · { d: [from, to] } = days (yyyy-mm-dd) */
function pad(n) { return ('0' + n).slice(-2); }
function dt(iso) { var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function isoOf(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function plusDays(iso, n) { var d = dt(iso); d.setDate(d.getDate() + n); return isoOf(d); }
function plusMonths(key, n) { var i = Math.floor(key / 100) * 12 + key % 100 - 1 + n; return Math.floor(i / 12) * 100 + i % 12 + 1; }
function keyOf(iso) { return +iso.slice(0, 4) * 100 + +iso.slice(5, 7); }
function first(key) { return Math.floor(key / 100) + '-' + pad(key % 100) + '-01'; }
function lastDay(key) { return plusDays(first(plusMonths(key, 1)), -1); }
function span(a, b) { return Math.round((dt(b) - dt(a)) / 864e5) + 1; }
function monthLong(key) { return FULL[key % 100 - 1] + ' ' + Math.floor(key / 100); }
function dayLabel(iso, year) { var d = dt(iso); return d.getDate() + ' ' + SHORT[d.getMonth()] + (year ? ' ' + d.getFullYear() : ''); }
function one(p) { return !!p && (p.m ? p.m[0] === p.m[1] : p.d[0] === p.d[1]); }
function title(p) {
  if (!p) return 'All time';
  if (p.m) return one(p) ? monthLong(p.m[0]) : SHORT[p.m[0] % 100 - 1] + (Math.floor(p.m[0] / 100) === Math.floor(p.m[1] / 100) ? '' : ' ' + Math.floor(p.m[0] / 100)) + ' – ' + SHORT[p.m[1] % 100 - 1] + ' ' + Math.floor(p.m[1] / 100);
  if (one(p)) return DAYS[dt(p.d[0]).getDay()].slice(0, 3) + ', ' + dayLabel(p.d[0], true);
  return dayLabel(p.d[0], p.d[0].slice(0, 4) !== p.d[1].slice(0, 4)) + ' – ' + dayLabel(p.d[1], true);
}
function inside(p, key, date) { return !p || (p.m ? key >= p.m[0] && key <= p.m[1] : !!date && date >= p.d[0] && date <= p.d[1]); }

/* ---------- numbers ---------- */
/** Older spellings are counted with today's category when exactly one of today's categories is the same kind. */
function names(cats) {
  var byIcon = {}, lower = {}, folded = {};
  cats.forEach(function (c) { var i = DB.guessIcon(c); (byIcon[i] = byIcon[i] || []).push(c); lower[c.toLowerCase()] = c; });
  return { folded: folded, canon: function (name) {
    if (!name) return 'No category';
    if (lower[name.toLowerCase()]) return lower[name.toLowerCase()];
    var i = DB.guessIcon(name), m = byIcon[i];
    if (m && m.length === 1 && ['tag', 'other', 'misc'].indexOf(i) < 0) { (folded[m[0]] = folded[m[0]] || {})[name] = 1; return m[0]; }
    return name;
  } };
}
/** raw: DB.allEntries result; cats: today's category names; now: yyyymm; p: a period, or nothing for all time. */
function build(raw, cats, now, p) {
  var N = names(cats), canon = N.canon, folded = N.folded;
  var months = {}, C = {}, entries = [], days = [0, 0, 0, 0, 0, 0, 0], undated = 0, income = null, incomeLabel = '';
  raw.tabs.forEach(function (t) {
    if (!t.key || (p && p.m && !inside(p, t.key))) return;
    if (p && p.m && one(p) && t.income != null) { income = (income || 0) + t.income + (t.others || []).map(function (o) { return o.value; }).reduce(add, 0); incomeLabel = t.incomeLabel; }
    var mine = p && p.d ? t.entries.filter(function (e) { if (!e.date && t.key >= keyOf(p.d[0]) && t.key <= keyOf(p.d[1])) undated++; return inside(p, t.key, e.date); }) : t.entries;
    if (!mine.length) return;
    var m = months[t.key] = months[t.key] || { key: t.key, total: 0, count: 0, left: null, cats: {} };
    if (t.inHand != null && !(p && p.d)) m.left = (m.left || 0) + t.inHand;
    mine.forEach(function (e) {
      var c = canon(e.category), k = C[c] = C[c] || { name: c, total: 0, count: 0, months: {} };
      k.total += e.amount; k.count++; k.months[t.key] = (k.months[t.key] || 0) + e.amount;
      m.total += e.amount; m.count++; m.cats[c] = (m.cats[c] || 0) + e.amount;
      entries.push({ category: c, amount: e.amount, comment: e.comment, date: e.date, key: t.key });
      if (e.date) days[dt(e.date).getDay()] += e.amount;
    });
  });
  var ms = Object.keys(months).map(function (k) { return months[k]; }).sort(function (a, b) { return a.key - b.key; });
  var list = Object.keys(C).map(function (k) { var c = C[k]; c.nMonths = Object.keys(c.months).length; return c; }).filter(function (c) { return c.total > 0; }).sort(by('total'));
  var total = ms.map(function (m) { return m.total; }).reduce(add, 0);
  var done = ms.filter(function (m) { return m.key < now; }); if (!done.length) done = ms;
  var sorted = done.slice().sort(by('total')), years = {};
  done.forEach(function (m) { var y = Math.floor(m.key / 100); (years[y] = years[y] || []).push(m.total); });
  var last = done.slice(-3), prev = done.slice(-6, -3), mean = function (a) { return a.map(function (m) { return m.total; }).reduce(add, 0) / a.length; };
  var kept = done.filter(function (m) { return m.left != null; });
  return {
    total: total, count: entries.length, months: ms, done: done, cats: list, top: list[0], low: list[list.length - 1],
    avg: done.length ? mean(done) : 0, high: ms.slice().sort(by('total'))[0], small: sorted[sorted.length - 1],
    years: Object.keys(years).map(function (y) { return { label: y, value: years[y].reduce(add, 0) / years[y].length, n: years[y].length }; }),
    // only when the six months are back to back, so a gap never looks like a change
    trend: prev.length === 3 && Math.floor(last[2].key / 100) * 12 + last[2].key % 100 - Math.floor(prev[0].key / 100) * 12 - prev[0].key % 100 === 5 ? { now: mean(last), before: mean(prev), from: last[0].key, to: last[2].key } : null,
    kept: kept, over: kept.filter(function (m) { return m.left < 0; }).length,
    big: entries.slice().sort(by('amount')).slice(0, 5), often: list.slice().sort(by('count'))[0], days: days, folded: folded, unread: raw.unread,
    entries: entries, undated: undated, dated: entries.every(function (e) { return e.date; }), income: income, incomeLabel: incomeLabel
  };
}

/** Spending in the matching stretch just before p, when the sheet covers it fully; else null. */
function before(raw, p, now, today) {
  var keys = {}, q, upto = '', name, sum = 0, n = 0, bad = false, k;
  raw.tabs.forEach(function (t) { if (t.key && t.entries.length) keys[t.key] = 1; });
  if (!p) return null;
  if (p.m) {
    var len = 1; for (k = p.m[0]; k < p.m[1]; k = plusMonths(k, 1)) len++;
    if (p.m[1] > now) return null;
    q = { m: [plusMonths(p.m[0], -len), plusMonths(p.m[0], -1)] };
    if (p.m[1] === now) { // month still running: compare with the same days of last month
      if (len > 1) return null;
      var d = Math.min(+today.slice(8), +lastDay(q.m[0]).slice(8)); upto = first(q.m[0]).slice(0, 8) + pad(d);
    }
    name = len === 1 ? (upto ? 'the same days of ' : '') + monthLong(q.m[0]) : 'the ' + len + ' months before';
    for (k = q.m[0]; k <= q.m[1]; k = plusMonths(k, 1)) if (!keys[k]) return null;
  } else {
    if (p.d[1] > today) return null;
    var w = span(p.d[0], p.d[1]); if (w === 1) return null;
    q = { d: [plusDays(p.d[0], -w), plusDays(p.d[0], -1)] }; name = 'the ' + w + ' days before';
    for (k = keyOf(q.d[0]); k <= keyOf(q.d[1]); k = plusMonths(k, 1)) if (!keys[k]) return null;
  }
  raw.tabs.forEach(function (t) {
    if (!t.key) return;
    t.entries.forEach(function (e) {
      var near = p.m ? inside(q, t.key) : t.key >= keyOf(q.d[0]) && t.key <= keyOf(q.d[1]);
      if (!near) return;
      if (!e.date && (upto || q.d)) { bad = true; return; }
      if (inside(q, t.key, e.date) && !(upto && e.date > upto)) { sum += e.amount; n++; }
    });
  });
  return bad || !n || sum <= 0 ? null : { total: sum, name: name };
}

/* ---------- screen ---------- */
function open(H) {
  var esc = H.esc, money = H.money, still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var el = H.pushPage('<header class="appbar"><button class="iconbtn rp on-surface" data-back aria-label="Back"><svg class="i" data-i="back"></svg></button><div class="title title-l" style="padding-inline-start:4px">Your money story</div></header>' +
    '<div class="ins-when hidden"><button class="iconbtn rp" data-step="-1">' + H.ic('chevron') + '</button><button class="rp ins-pick" data-pick aria-haspopup="dialog">' + H.ic('cal') + '<span class="title-s" aria-live="polite"></span>' + H.ic('chevron') + '</button><button class="iconbtn rp" data-step="1">' + H.ic('chevron') + '</button></div>' +
    '<div class="scroller" data-ins></div>', { up: true, name: 'insights', onClose: function () { dead = true; } });
  var box = el.querySelector('[data-ins]'), dead = false, raw = null, period = null, visit = 0, when = el.querySelector('.ins-when');
  function label(key) { return SHORT[key % 100 - 1] + ' ' + Math.floor(key / 100); }
  function short(n) { return n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1000 ? Math.round(n / 1000) + 'K' : H.dec && n < 100 ? n.toFixed(1).replace(/\.0$/, '') : String(Math.round(n)); }
  function load() {
    box.innerHTML = '<div class="ins-load"><div class="ins-orb">' + H.ic('spark') + '</div><div class="title-m">Reading every month…</div><div class="body-m muted">Adding up all the expenses in your sheet</div></div>';
    H.fetch().then(function (r) { if (dead) return; raw = r; when.classList.toggle('hidden', !r.tabs.some(function (t) { return t.key; })); show(H.period || null); }).catch(function (e) {
      if (dead) return;
      box.innerHTML = '<div class="ins-load"><div class="title-m">Couldn’t read your sheet</div><div class="body-m muted">' + esc(e.auth ? 'Please sign in again.' : e.message) + '</div><button class="btn tonal rp" data-retry style="margin-top:16px">Try again</button></div>';
      box.querySelector('[data-retry]').onclick = load;
    });
  }
  function count(node, to, ms) {
    if (still) { node.textContent = money(to); return; }
    var t0 = performance.now();
    (function step(t) {
      if (dead || !node.isConnected) return;
      var p = Math.min(1, Math.max(0, (t - t0) / ms)); node.textContent = money(to * (1 - Math.pow(1 - p, 4)));
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  }
  /* ---- choosing the time ---- */
  function show(p) {
    period = p; visit++;
    when.querySelector('[data-pick] span').textContent = title(p);
    Array.prototype.forEach.call(when.querySelectorAll('[data-step]'), function (b) {
      var to = step(+b.getAttribute('data-step')), word = +b.getAttribute('data-step') < 0 ? 'Previous ' : 'Next ';
      b.classList.toggle('hidden', !one(p)); b.disabled = !to; b.setAttribute('aria-label', word + (p && p.d ? 'day' : 'month'));
      b.onclick = function () { if (to) { H.haptic(); show(to); } };
    });
    paint(build(raw, H.cats(), H.now(), p), p);
  }
  function sheetMonths() { var k = {}; raw.tabs.forEach(function (t) { if (t.key) k[t.key] = 1; }); return Object.keys(k).map(Number).sort(function (a, b) { return a - b; }); }
  /** The month or day before/after the one on screen: months that have a sheet, days that have entries. */
  function step(n) {
    if (!one(period)) return null;
    var list, at;
    if (period.m) { at = period.m[0]; list = sheetMonths(); } else { at = period.d[0]; list = spendDays().list; }
    var next = n < 0 ? list.filter(function (x) { return x < at; }).pop() : list.filter(function (x) { return x > at; })[0];
    return next ? (period.m ? { m: [next, next] } : { d: [next, next] }) : null;
  }
  /** The tab of a month that couldn't be read, when nothing else in that month could be either. */
  function unreadable(k) { var ts = raw.tabs.filter(function (t) { return t.key === k; }), bad = ts.filter(function (t) { return raw.unread.indexOf(t.name) >= 0; }); return ts.length && bad.length === ts.length ? bad[0].name : ''; }
  function spendDays() {
    var by = {}; raw.tabs.forEach(function (t) { if (t.key) t.entries.forEach(function (e) { if (e.date) by[e.date] = (by[e.date] || 0) + e.amount; }); });
    return { by: by, list: Object.keys(by).sort() };
  }
  function totalOf(p) { var s = 0; raw.tabs.forEach(function (t) { if (t.key) t.entries.forEach(function (e) { if (inside(p, t.key, e.date)) s += e.amount; }); }); return s; }
  when.querySelector('[data-pick]').onclick = function () { H.haptic(); choose(period && period.d ? 'days' : one(period) ? 'months' : 'quick'); };
  function choose(tab) {
    var now = H.now(), today = H.today(), ms = sheetMonths(), sd = spendDays(), yr = Math.floor(now / 100), dlg, body, acts, sel = period && period.d ? period.d.slice() : [], view;
    H.dialog('', '<div data-tm></div>', [{ label: 'Show', run: function () { if (sel.length) show({ d: [sel[0], sel[1] || sel[0]] }); } }], { list: true });
    dlg = document.querySelector('#overlay .dialog'); dlg.classList.add('ins-dlg'); dlg.setAttribute('aria-label', 'Choose a time');
    var top = document.createElement('div');
    top.innerHTML = '<div class="ins-dt"><h2>Choose a time</h2><button class="iconbtn rp" data-x aria-label="Close">' + H.ic('close') + '</button></div><div class="ins-seg" role="tablist">' +
      [['quick', 'Quick'], ['months', 'Month'], ['days', 'Dates']].map(function (t) { return '<button class="rp label-l" role="tab" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';
    dlg.insertBefore(top, dlg.firstChild);
    body = dlg.querySelector('[data-tm]'); acts = dlg.querySelector('.acts');
    var note = document.createElement('div'); note.className = 'ins-sel'; acts.insertBefore(note, acts.firstChild);
    top.querySelector('[data-x]').onclick = H.closeOverlay;
    function each(q, f) { Array.prototype.forEach.call(dlg.querySelectorAll(q), f); }
    function go(p) { H.haptic(); H.closeOverlay(); show(p); }
    each('[data-t]', function (b) { b.onclick = function () { tab = b.getAttribute('data-t'); draw(); }; });
    function draw() {
      each('[data-t]', function (b) { var on = b.getAttribute('data-t') === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
      acts.classList.toggle('hidden', tab !== 'days');
      body.parentNode.scrollTop = 0;
      if (tab === 'quick') quick(); else if (tab === 'months') months(); else days();
    }
    function quick() {
      var prev = plusMonths(now, -1), first1 = ms[0];
      var opts = [['All time', null], ['This month', { m: [now, now] }], ['Last month', { m: [prev, prev] }], ['Last 3 months', { m: [plusMonths(now, -2), now] }], ['Last 6 months', { m: [plusMonths(now, -5), now] }], ['This year', { m: [yr * 100 + 1, now] }], ['Last year', { m: [(yr - 1) * 100 + 1, (yr - 1) * 100 + 12] }],
        ['Today', { d: [today, today] }], ['Yesterday', { d: [plusDays(today, -1), plusDays(today, -1)] }], ['Last 7 days', { d: [plusDays(today, -6), today] }], ['Last 30 days', { d: [plusDays(today, -29), today] }]];
      body.innerHTML = opts.map(function (o, i) {
        var on = JSON.stringify(o[1]) === JSON.stringify(period);
        return '<button class="ins-opt rp' + (on ? ' on' : '') + '" data-o="' + i + '"' + (on ? ' aria-current="true"' : '') + '><span class="radio"></span><span class="txt"><span class="body-l">' + o[0] + '</span><span class="body-s muted">' + (o[1] ? title(o[1]) : 'Since ' + label(first1)) + '</span></span><span class="title-s num">' + money(totalOf(o[1])) + '</span></button>'; }).join('');
      each('[data-o]', function (b) { b.onclick = function () { go(opts[+b.getAttribute('data-o')][1]); }; });
    }
    function months() {
      var ys = {}; ms.forEach(function (k) { ys[Math.floor(k / 100)] = 1; });
      body.innerHTML = Object.keys(ys).sort().reverse().map(function (y) {
        return '<div class="ins-y title-s">' + y + '</div><div class="ins-mg">' + SHORT.map(function (n, i) {
          var k = y * 100 + i + 1, has = ms.indexOf(k) >= 0, on = one(period) && period.m && period.m[0] === k;
          return '<button class="rp' + (on ? ' on' : '') + '"' + (has ? ' data-k="' + k + '" aria-label="' + monthLong(k) + '"' : ' disabled aria-label="' + monthLong(k) + ', no sheet"') + '><span class="label-l">' + n + '</span><span class="body-s num">' + (!has ? '–' : unreadable(k) ? 'Can’t read' : short(totalOf({ m: [k, k] }))) + '</span></button>'; }).join('') + '</div>'; }).join('') + '<div style="height:16px"></div>';
      each('[data-k]', function (b) { b.onclick = function () { var k = +b.getAttribute('data-k'); go({ m: [k, k] }); }; });
    }
    function days() {
      var lo = ms[0], hi = Math.max(ms[ms.length - 1], now); view = view || keyOf(sel[1] || sel[0] || today); view = Math.max(lo, Math.min(hi, view));
      var lead = (dt(first(view)).getDay() + 6) % 7, n = +lastDay(view).slice(8), max = 1, cells = '', i, a = sel[0], z = sel[1] || sel[0];
      for (i = 1; i <= n; i++) max = Math.max(max, sd.by[first(view).slice(0, 8) + pad(i)] || 0);
      for (i = 0; i < lead; i++) cells += '<span></span>';
      for (i = 1; i <= n; i++) {
        var iso = first(view).slice(0, 8) + pad(i), v = sd.by[iso] || 0, end = iso === a || iso === z, inn = a && iso >= a && iso <= z;
        cells += '<button data-d="' + iso + '" class="num' + (end ? ' on' : inn ? ' in' : '') + (iso === today ? ' now' : '') + '"' + (iso > today && !v ? ' disabled' : '') + (inn ? ' aria-pressed="true"' : '') + ' aria-label="' + dayLabel(iso, true) + (v ? ', ' + money(v) : ', nothing spent') + '"><i style="opacity:' + (v ? (.14 + .5 * Math.sqrt(v / max)).toFixed(2) : 0) + '"></i><span>' + i + '</span></button>';
      }
      body.innerHTML = '<div class="ins-cal"><div class="ins-ch"><button class="iconbtn rp" data-mv="-1" aria-label="Previous month"' + (view <= lo ? ' disabled' : '') + '>' + H.ic('chevron') + '</button><span class="title-m">' + monthLong(view) + '</span><button class="iconbtn rp" data-mv="1" aria-label="Next month"' + (view >= hi ? ' disabled' : '') + '>' + H.ic('chevron') + '</button></div>' +
        '<div class="ins-cg">' + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(function (w) { return '<b class="label-m muted">' + w + '</b>'; }).join('') + cells + '</div><div class="body-s muted">Stronger color means more spending. Tap one day, or a first and last day.</div></div>';
      each('[data-mv]', function (b) { b.onclick = function () { view = plusMonths(view, +b.getAttribute('data-mv')); days(); }; });
      each('[data-d]', function (b) { b.onclick = function () { var x = b.getAttribute('data-d'); H.haptic(); sel = sel.length === 1 && x !== sel[0] ? [sel[0], x].sort() : [x]; days(); }; });
      var p = sel.length ? { d: [sel[0], sel[1] || sel[0]] } : null;
      note.innerHTML = p ? '<span class="title-s">' + title(p) + '</span><span class="body-s muted num">' + money(totalOf(p)) + '</span>' : '<span class="body-m muted">No day chosen</span>';
      acts.querySelector('[data-a]').disabled = !p;
    }
    draw();
    var cur = body.querySelector('.on'); if (cur && tab !== 'days') { var par = body.parentNode, off = cur.getBoundingClientRect().bottom - par.getBoundingClientRect().bottom; if (off > 0) par.scrollTop = off + 24; }
  }

  function paint(d, p) {
    var today = H.today(), single = one(p), day = single && p.d, live = !!p && (p.m ? p.m[1] >= H.now() : p.d[1] >= today);
    if (!d.count || !d.top) {
      var shut = p && p.m && single && unreadable(p.m[0]);
      box.innerHTML = '<div class="ins-load"><div class="ins-orb">' + H.ic('spark') + '</div>' + (p ? '<div class="title-m">' + (shut ? 'This month couldn’t be read' : 'Nothing spent here') + '</div><div class="body-m muted">' + (shut ? 'The tab “' + esc(shut) + '” shows an error instead of its entries. Open it in Google Sheets on a computer to fix it' : (d.undated ? 'No entries with a clear date in ' : 'There are no entries for ') + esc(title(p))) + '.</div><button class="btn tonal rp" data-other style="margin-top:16px">Choose another time</button>' : '<div class="title-m">Your story starts with one entry</div><div class="body-m muted">Add some expenses and come back.</div>') + '</div>';
      if (p) box.querySelector('[data-other]').onclick = when.querySelector('[data-pick]').onclick;
      return;
    }
    var many = d.cats.length > 1, second = d.cats[1], pct = function (n) { var p = n / d.total * 100; return p < 1 ? 'under 1%' : Math.round(p) + '%'; };
    // the calendar days this story covers, up to today; empty when some entries have no clear date
    var from = p ? (p.m ? first(p.m[0]) : p.d[0]) : '', to = p ? (p.m ? lastDay(p.m[1]) : p.d[1]) : ''; if (to > today && !d.entries.some(function (e) { return e.date > today; })) to = today;
    var nDays = p && to >= from ? span(from, to) : 0, daily = d.dated && !day && nDays > 1 && nDays <= 45 && (!p.m || single);
    var h = '', coins = '', nice = p && (p.m && single ? monthLong(p.m[0]) : title(p)), per = p ? (day ? 'of the day' : p.m && single ? 'of the month' : 'in this period') : 'of all time';
    for (var i = 0; i < 14; i++) coins += '<i style="left:' + (4 + (i * 37) % 92) + '%;animation-delay:' + (i * 0.13).toFixed(2) + 's;--s:' + (12 + (i * 7) % 14) + 'px"></i>';
    var ent = d.count.toLocaleString('en-US') + ' entr' + (d.count === 1 ? 'y' : 'ies'), used = {}; d.entries.forEach(function (e) { if (e.date) used[e.date] = 1; }); used = Object.keys(used).length;
    h += '<section class="ins-hero"><div class="ins-coins" aria-hidden="true">' + coins + '</div><div class="title-s">' + (p ? esc(nice) + (live ? ', so far' : '') : 'All time, you’ve spent') + '</div><div class="ins-total" style="font-size:min(56px,' + Math.min(12.5, 150 / money(d.total).length).toFixed(2) + 'vw)" data-count="' + d.total + '">' + money(d.total) + '</div>' +
      '<div class="body-l">' + ent + (day ? '' : d.months.length > 1 && !daily ? ' over ' + d.months.length + ' months' : d.dated && p ? ' on ' + used + ' day' + (used === 1 ? '' : 's') : ' over ' + d.months.length + ' month' + (d.months.length === 1 ? '' : 's')) + '</div></section>';

    // The summary in words
    var s = !many ? 'All of it went to <b>' + esc(d.top.name) + '</b>.' : '<b>' + esc(d.top.name) + '</b> ' + (p && !live ? 'was' : 'is') + ' your biggest expense ' + per + ', taking ' + pct(d.top.total) + ' of everything.';
    if (second) { var gap = d.top.total - second.total; s += gap / d.top.total < .1 ? (gap < (H.dec ? .005 : 1) ? ' <b>' + esc(second.name) + '</b> is level with it.' : ' <b>' + esc(second.name) + '</b> is right on its heels, just ' + money(gap) + ' behind.') : ' <b>' + esc(second.name) + '</b> comes next.'; }
    var was = before(raw, p, H.now(), today);
    if (was) { var df = (d.total - was.total) / was.total * 100; s += Math.abs(df) < 3 ? ' That’s about the same as ' + was.name + '.' : ' That’s <b>' + money(Math.abs(d.total - was.total)) + ' ' + (df < 0 ? 'less' : 'more') + '</b> than ' + was.name + '.'; }
    if (p && single && p.m && d.months[0].left != null) { var left = d.months[0].left; s += left < 0 ? ' You ' + (live ? 'are' : 'ended') + ' <b>' + money(-left) + ' over</b> your income.' : ' You ' + (live ? 'still have' : 'ended with') + ' <b>' + money(left) + '</b> left.'; }
    if (daily) s += ' That works out to <b>' + money(d.total / nDays) + '</b> a day.';
    if (d.done.length > 1 && !daily) s += ' A typical month costs you <b>' + money(d.avg) + '</b>.';
    if (d.trend && !p) { var ch = (d.trend.now - d.trend.before) / d.trend.before * 100; s += Math.abs(ch) < 3 ? ' Your last three full months are holding steady.' : ' Your last three full months ran <b>' + Math.abs(Math.round(ch)) + '% ' + (ch < 0 ? 'lower' : 'higher') + '</b> than the three before.'; }
    h += '<section class="ins-say rv"><p>' + s.split(H.sym + ' ').join(H.sym + '\u00a0') + '</p></section>';

    if (d.income > 0) {
      var frac = d.total / d.income;
      h += '<section class="ins-inc rv"><div class="ins-incr"><div><div class="label-l muted">Spent</div><div class="title-l num">' + money(d.total) + '</div></div><div style="text-align:end"><div class="label-l muted">Income</div><div class="title-l num">' + money(d.income) + '</div></div></div><div class="ins-inct' + (frac > 1 ? ' over' : '') + '"><i style="width:' + Math.min(100, frac * 100) + '%"></i></div><div class="body-m muted">' + (frac > 1 ? 'You spent ' + Math.round(frac * 100) + '% of the income in this month’s sheet' : Math.round(frac * 100) + '% of this month’s income is spent') + '</div></section>';
    }
    if (many) h += '<section class="ins-duo rv">' + champ(p ? 'Highest' : 'Highest ever', d.top, 'hi', p) + champ(p ? 'Lowest' : 'Lowest ever', d.low, '', p) + '</section>';

    // the race runs month by month, or day by day in a shorter time
    var steps = daily ? Object.keys(d.entries.reduce(function (o, e) { o[e.date] = 1; return o; }, {})).sort().map(function (x) { return { at: x, name: dayLabel(x, true) }; }) : d.months.map(function (m) { return { at: m.key, name: label(m.key) }; });
    var runs = steps.length > 1;
    if (many) h += '<section class="ins-sec rv" data-race><div class="ins-h"><h3>' + (runs ? 'The race to the top' : 'Where it went') + '</h3>' + (runs ? '<button class="textbtn rp label-l" data-replay>Replay</button>' : '') + '</div>' +
      '<div class="ins-race-top' + (runs ? '' : ' hidden') + '"><span class="body-m muted">Total spent up to</span><span class="title-m num" data-when></span></div><div class="ins-race" data-rows></div>' +
      (d.cats.length > 8 ? '<button class="btn tonal block rp" data-all>Show all ' + d.cats.length + ' categories</button>' : '') + '</section>';

    if (daily) {
      var dl = [], o = {}; d.entries.forEach(function (e) { var x = o[e.date] = o[e.date] || { total: 0, count: 0, cats: {} }; x.total += e.amount; x.count++; x.cats[e.category] = (x.cats[e.category] || 0) + e.amount; });
      for (i = 0; i < nDays; i++) { var x = plusDays(from, i); dl.push(Object.assign({ day: x }, o[x] || { total: 0, count: 0, cats: {} })); }
      d.dayList = dl; d.dayTop = dl.slice().sort(by('total'))[0];
      var dm = d.dayTop.total || 1, mean = d.total / nDays, ticks = [0, Math.round((nDays - 1) / 2), nDays - 1].filter(function (a, i, l) { return l.indexOf(a) === i; });
      h += '<section class="ins-sec rv" data-daily><h3>' + (nDays <= 7 ? DAYS[dt(d.dayTop.day).getDay()] : dayLabel(d.dayTop.day)) + ' was the priciest day</h3><div class="ins-read"><span class="title-l num" data-dv></span><span class="body-m muted" data-dl></span></div>' +
        '<div class="ins-cols"><div class="ins-avg" style="bottom:' + (mean / dm * 100) + '%"><span class="body-s">Average ' + short(mean) + '</span></div>' +
        dl.map(function (x, i) { return '<button class="ins-col" data-dd="' + i + '" aria-label="' + dayLabel(x.day) + ' ' + money(x.total) + '"><i style="height:' + (Math.max(0, x.total) / dm * 100) + '%;transition-delay:' + i * 20 + 'ms"></i></button>'; }).join('') + '</div>' +
        '<div class="ins-ticks body-s muted">' + ticks.map(function (t) { return '<span>' + dayLabel(dl[t].day) + '</span>'; }).join('') + '</div><div class="body-s muted" style="margin-top:8px">Tap a bar to see that day.</div></section>';
    } else if (d.months.length > 1) {
      var max = Math.max.apply(null, d.months.map(function (m) { return m.total; }));
      h += '<section class="ins-sec rv" data-months><h3>' + (d.high === d.small || (p && p.d) ? 'Month by month' : esc(label(d.high.key)) + (d.high.key >= H.now() ? ' is already your priciest month' : ' was your priciest month')) + '</h3><div class="ins-read"><span class="title-l num" data-mv></span><span class="body-m muted" data-ml></span></div>' +
        '<div class="ins-cols"><div class="ins-avg" style="bottom:' + (d.avg / max * 100) + '%"><span class="body-s">Average ' + short(d.avg) + '</span></div>' +
        d.months.map(function (m, i) { return '<button class="ins-col" data-m="' + i + '" aria-label="' + label(m.key) + ' ' + money(m.total) + '"><i style="height:' + (m.total / max * 100) + '%;transition-delay:' + i * 25 + 'ms"></i></button>'; }).join('') + '</div>' +
        (d.months.length <= 6 ? '<div class="ins-names body-s muted">' + d.months.map(function (m) { return '<span>' + SHORT[m.key % 100 - 1] + '</span>'; }).join('') + '</div>' : '<div class="ins-years">' + yearSpans(d.months) + '</div>') + '<div class="body-s muted" style="margin-top:8px">Tap a bar to see that month. Only ' + (p && p.d ? 'the chosen days are counted' : 'months with a sheet are shown') + '.</div></section>';
    }
    if (d.kept.length > 1 && !(p && p.d)) {
      var lim = Math.max.apply(null, d.kept.map(function (m) { return Math.abs(m.left); })) || 1;
      h += '<section class="ins-sec rv" data-left><h3>' + (d.over ? d.over + ' of ' + d.kept.length + (d.done.length < d.months.length ? ' full' : '') + ' months ended in minus' : 'You never ended a month in minus') + '</h3><div class="ins-read"><span class="title-l num" data-lv></span><span class="body-m muted" data-ll></span></div><div class="ins-div">' +
        d.kept.map(function (m, i) { return '<button class="ins-dcol' + (m.left < 0 ? ' neg' : '') + '" data-k="' + i + '" aria-label="' + label(m.key) + ' ' + money(m.left) + ' left"><i style="height:' + Math.max(1, Math.abs(m.left) / lim * 50) + '%;transition-delay:' + i * 25 + 'ms"></i></button>'; }).join('') + '</div>' +
        (d.kept.length <= 6 ? '<div class="ins-names body-s muted">' + d.kept.map(function (m) { return '<span>' + SHORT[m.key % 100 - 1] + '</span>'; }).join('') + '</div>' : '<div class="ins-years">' + yearSpans(d.kept) + '</div>') + '<div class="ins-key body-s muted"><span><i></i>Money left</span><span><i class="neg"></i>Overspent</span></div></section>';
    }
    if (d.years.length > 1 && (!p || d.done.length > 12)) h += '<section class="ins-sec rv"><h3>Your average month, year by year</h3>' + bars(d.years.map(function (y) { return { label: y.label, sub: y.n + ' month' + (y.n === 1 ? '' : 's'), value: y.value }; })) + '</section>';
    if (d.days.some(Boolean) && (!p || nDays >= 28)) {
      var order = [1, 2, 3, 4, 5, 6, 0], best = d.days.indexOf(Math.max.apply(null, d.days));
      h += '<section class="ins-sec rv"><h3>' + DAYS[best] + ' is your big spending day</h3>' + bars(order.map(function (i) { return { label: DAYS[i], value: d.days[i] }; })) + '<div class="body-s muted" style="margin-top:12px">' + (p ? 'Every ' + DAYS[best] + ' in this period, added together.' : 'From entries with a clear date.') + '</div></section>';
    }
    var list = day ? d.entries.slice().sort(by('amount')) : d.big;
    h += '<section class="ins-sec rv"><h3>' + (day ? 'Everything you logged' : 'Your biggest single spends') + '</h3>' + list.map(function (e, i) {
      var sub2 = [e.comment, day ? '' : p && e.date ? dayLabel(e.date, d.months.length > 12) : label(e.key)].filter(Boolean).join(' · ');
      return '<div class="ins-row"><span class="ins-rank num">' + (i + 1) + '</span><div class="txt"><div class="body-l" translate="no">' + esc(e.category) + '</div>' + (sub2 ? '<div class="body-m muted">' + esc(sub2) + '</div>' : '') + '</div><span class="title-m num">' + money(e.amount) + '</span></div>'; }).join('') + '</section>';
    if (d.often && (!p || d.often.count > 2)) h += '<section class="ins-often rv"><div class="ins-big num">' + d.often.count + '×</div><div class="body-l">That’s how often you logged <b>' + esc(d.often.name) + '</b>, your most frequent expense. About ' + money(d.often.total / d.often.count) + ' each time.</div></section>';

    var notes = ['Worked out on your phone from your own sheet. Nothing is sent anywhere else.'];
    if (!(p && p.d) && d.months[d.months.length - 1].key >= H.now() && d.done.length < d.months.length) notes.push('This month counts towards totals so far, but not averages or month records.');
    Object.keys(d.folded).forEach(function (k) { notes.push(k + ' includes older entries saved as ' + Object.keys(d.folded[k]).map(function (n) { return '“' + n + '”'; }).join(' and ') + '.'); });
    if (d.undated) notes.push(d.undated + ' entr' + (d.undated === 1 ? 'y' : 'ies') + ' from these months ' + (d.undated === 1 ? 'has' : 'have') + ' no clear date, so ' + (d.undated === 1 ? 'it isn’t' : 'they aren’t') + ' counted here.');
    if (d.unread.length && !(p && single)) notes.push('Not included: ' + d.unread.join(', ') + ', because that tab couldn’t be read.');
    h += '<section class="ins-notes body-s muted">' + notes.map(function (n) { return '<p>' + esc(n) + '</p>'; }).join('') + '</section>';
    box.innerHTML = h; box.scrollTop = 0;
    count(box.querySelector('[data-count]'), d.total, 1900);
    pickers(d); if (many) race(d, steps, daily);
    var seen = function (n) { n.classList.add('in'); if (n.hasAttribute('data-race') && n._play) { n._play(); n._play = null; } };
    var nodes = Array.prototype.slice.call(box.querySelectorAll('.rv'));
    if (!('IntersectionObserver' in window)) { nodes.forEach(seen); return; }
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); seen(e.target); } }); }, { root: box, rootMargin: '0px 0px -12% 0px' });
    nodes.forEach(function (n) { io.observe(n); });
  }
  function champ(title, c, cls, p) {
    return '<div class="ins-champ ' + cls + '"><div class="label-l">' + title + '</div><div class="ins-cic">' + H.cic(H.catIcon(c.name)) + '</div><div class="title-m" translate="no">' + esc(c.name) + '</div><div class="title-l num">' + money(c.total) + '</div><div class="body-s">' + c.count + ' entr' + (c.count === 1 ? 'y' : 'ies') + (p && c.nMonths === 1 ? '' : ' in ' + c.nMonths + ' month' + (c.nMonths === 1 ? '' : 's')) + '</div></div>';
  }
  function bars(rows) {
    var max = Math.max.apply(null, rows.map(function (r) { return r.value; }));
    return '<div class="ins-bars">' + rows.map(function (r, i) {
      return '<div class="ins-bar' + (r.value === max ? ' top' : '') + '"><div class="body-m">' + esc(r.label) + (r.sub ? ' <span class="muted">· ' + r.sub + '</span>' : '') + '</div><div class="title-s num">' + money(r.value) + '</div><div class="ins-track"><i style="width:' + (r.value / max * 100) + '%;transition-delay:' + i * 70 + 'ms"></i></div></div>'; }).join('') + '</div>';
  }
  function yearSpans(ms) {
    var ys = []; ms.forEach(function (m) { var y = Math.floor(m.key / 100), l = ys[ys.length - 1]; if (l && l.y === y) l.n++; else ys.push({ y: y, n: 1 }); });
    return ys.map(function (y) { return '<span class="body-s muted" style="flex:' + y.n + ' ' + y.n + ' 0">' + (y.n > 1 || ys.length < 4 ? y.y : '’' + String(y.y).slice(-2)) + '</span>'; }).join('');
  }
  function pickers(d) {
    function wire(sec, attr, list, start, show) {
      var root = box.querySelector(sec); if (!root) return;
      var all = root.querySelectorAll('[' + attr + ']');
      function pick(i) { Array.prototype.forEach.call(all, function (b, j) { b.classList.toggle('on', j === i); }); show(root, list[i]); }
      Array.prototype.forEach.call(all, function (b, i) { b.onclick = function () { H.haptic(); pick(i); }; });
      pick(Math.max(0, start));
    }
    wire('[data-months]', 'data-m', d.months, d.months.indexOf(d.high), function (r, m) {
      var c = Object.keys(m.cats).sort(function (a, b) { return m.cats[b] - m.cats[a]; })[0];
      r.querySelector('[data-mv]').textContent = money(m.total);
      r.querySelector('[data-ml]').textContent = label(m.key) + (m.key >= H.now() ? ' so far' : '') + (m === d.high && d.high !== d.small ? ' · highest' : m === d.small && d.high !== d.small ? ' · lowest' : '') + ' · mostly ' + c;
    });
    if (d.dayList) wire('[data-daily]', 'data-dd', d.dayList, d.dayList.indexOf(d.dayTop), function (r, x) {
      var c = Object.keys(x.cats).sort(function (a, b) { return x.cats[b] - x.cats[a]; })[0];
      r.querySelector('[data-dv]').textContent = money(x.total);
      r.querySelector('[data-dl]').textContent = DAYS[dt(x.day).getDay()].slice(0, 3) + ' ' + dayLabel(x.day) + (c ? ' · mostly ' + c : ' · nothing spent');
    });
    var worst = d.kept.slice().sort(function (a, b) { return a.left - b.left; })[0];
    wire('[data-left]', 'data-k', d.kept, d.kept.indexOf(worst), function (r, m) {
      r.querySelector('[data-lv]').textContent = money(Math.abs(m.left));
      r.querySelector('[data-ll]').textContent = (m.left < 0 ? 'over in ' : 'left in ') + label(m.key);
    });
  }
  function race(d, steps, daily) {
    var sec = box.querySelector('[data-race]'), host = sec.querySelector('[data-rows]'), when = sec.querySelector('[data-when]'), all = sec.querySelector('[data-all]'), ROW = 52, shown = Math.min(8, d.cats.length), run = 0, mine = visit, lastStep = steps.length - 1;
    if (daily) d.cats.forEach(function (c) { c.steps = {}; }); // spending per day instead of per month
    if (daily) d.entries.forEach(function (e) { var c = d.cats.filter(function (x) { return x.name === e.category; })[0]; if (c) c.steps[e.date] = (c.steps[e.date] || 0) + e.amount; });
    host.innerHTML = d.cats.map(function (c) { return '<div class="ins-r"><div class="avatar">' + H.cic(H.catIcon(c.name)) + '</div><div class="ins-rt"><div class="ins-rn"><span class="body-m" translate="no">' + esc(c.name) + '</span><span class="title-s num"></span></div><div class="ins-track"><i></i></div></div></div>'; }).join('');
    var rows = d.cats.map(function (c, i) { var n = host.children[i]; return { c: c, el: n, bar: n.querySelector('i'), val: n.querySelector('.num'), sum: 0 }; });
    function size() { host.style.height = shown * ROW + 'px'; }
    function draw(upto) {
      var last = steps[upto].at;
      rows.forEach(function (r) { r.sum = (function (m) { return Object.keys(m).reduce(function (a, k) { return a + ((daily ? k : +k) <= last ? m[k] : 0); }, 0); })(daily ? r.c.steps : r.c.months); });
      var ord = rows.slice().sort(function (a, b) { return b.sum - a.sum || d.cats.indexOf(a.c) - d.cats.indexOf(b.c); }), max = ord[0].sum || 1;
      ord.forEach(function (r, i) {
        r.el.style.transform = 'translateY(' + i * ROW + 'px)'; r.el.style.opacity = r.sum && i < shown ? 1 : 0; r.el.classList.toggle('top', i === 0);
        r.bar.style.width = r.sum / max * 100 + '%'; r.val.textContent = money(r.sum);
      });
      when.textContent = steps[upto].name;
    }
    function play() {
      var me = ++run, i = 0, end = lastStep; if (still || !end) { draw(end); return; }
      var gap = Math.max(180, Math.min(420, 8000 / (end + 1)));
      (function next() { if (dead || me !== run || mine !== visit) return; draw(i); if (i++ < end) setTimeout(next, gap); })();
    }
    size(); draw(0); sec._play = play;
    if (lastStep) sec.querySelector('[data-replay]').onclick = function () { H.haptic(); play(); };
    if (all) all.onclick = function () { shown = d.cats.length; all.remove(); run++; size(); draw(lastStep); };
  }
  load();
}
window.HisaabInsights = { build: build, before: before, title: title, open: open, names: names };
})();
