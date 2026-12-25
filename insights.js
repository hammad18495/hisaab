/* Hisaab insights: an animated all-time summary, worked out on the phone from the user's own sheet. */
(function () {
'use strict';
var DB = window.HisaabDB, SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function add(a, b) { return a + b; }
function by(k) { return function (a, b) { return b[k] - a[k]; }; }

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
/** raw: DB.allEntries result; cats: today's category names; now: yyyymm. */
function build(raw, cats, now) {
  var N = names(cats), canon = N.canon, folded = N.folded;
  var months = {}, C = {}, entries = [], days = [0, 0, 0, 0, 0, 0, 0];
  raw.tabs.forEach(function (t) {
    if (!t.entries.length || !t.key) return;
    var m = months[t.key] = months[t.key] || { key: t.key, total: 0, count: 0, left: null, cats: {} };
    if (t.inHand != null) m.left = (m.left || 0) + t.inHand;
    t.entries.forEach(function (e) {
      var c = canon(e.category), k = C[c] = C[c] || { name: c, total: 0, count: 0, months: {} };
      k.total += e.amount; k.count++; k.months[t.key] = (k.months[t.key] || 0) + e.amount;
      m.total += e.amount; m.count++; m.cats[c] = (m.cats[c] || 0) + e.amount;
      entries.push({ category: c, amount: e.amount, comment: e.comment, date: e.date, key: t.key });
      if (e.date) { var p = e.date.split('-'); days[new Date(+p[0], +p[1] - 1, +p[2]).getDay()] += e.amount; }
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
    avg: done.length ? mean(done) : 0, high: sorted[0], small: sorted[sorted.length - 1],
    years: Object.keys(years).map(function (y) { return { label: y, value: years[y].reduce(add, 0) / years[y].length, n: years[y].length }; }),
    // only when the six months are back to back, so a gap never looks like a change
    trend: prev.length === 3 && Math.floor(last[2].key / 100) * 12 + last[2].key % 100 - Math.floor(prev[0].key / 100) * 12 - prev[0].key % 100 === 5 ? { now: mean(last), before: mean(prev), from: last[0].key, to: last[2].key } : null,
    kept: kept, over: kept.filter(function (m) { return m.left < 0; }).length,
    big: entries.slice().sort(by('amount')).slice(0, 5), often: list.slice().sort(by('count'))[0], days: days, folded: folded, unread: raw.unread
  };
}

/* ---------- screen ---------- */
function open(H) {
  var esc = H.esc, money = H.money, still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var el = H.pushPage('<header class="appbar"><button class="iconbtn rp on-surface" data-back aria-label="Back"><svg class="i" data-i="back"></svg></button><div class="title title-l" style="padding-left:4px">Your money story</div></header>' +
    '<div class="scroller" data-ins></div>', { up: true, name: 'insights', onClose: function () { dead = true; } });
  var box = el.querySelector('[data-ins]'), dead = false;
  function label(key) { return SHORT[key % 100 - 1] + ' ' + Math.floor(key / 100); }
  function short(n) { return n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1000 ? Math.round(n / 1000) + 'K' : String(Math.round(n)); }
  function load() {
    box.innerHTML = '<div class="ins-load"><div class="ins-orb">' + H.ic('spark') + '</div><div class="title-m">Reading every month…</div><div class="body-m muted">Adding up all the expenses in your sheet</div></div>';
    H.fetch().then(function (raw) { if (!dead) paint(build(raw, H.cats(), H.now())); }).catch(function (e) {
      if (dead) return;
      box.innerHTML = '<div class="ins-load"><div class="title-m">Couldn’t read your sheet</div><div class="body-m muted">' + esc(e.auth ? 'Please sign in again.' : e.message) + '</div><button class="btn tonal rp" data-retry style="margin-top:16px">Try again</button></div>';
      box.querySelector('[data-retry]').onclick = load;
    });
  }
  function count(node, to, ms) {
    if (still) { node.textContent = money(to); return; }
    var t0 = performance.now();
    (function step(t) {
      if (dead) return;
      var p = Math.min(1, Math.max(0, (t - t0) / ms)); node.textContent = money(to * (1 - Math.pow(1 - p, 4)));
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  }
  function paint(d) {
    if (!d.count || !d.top) { box.innerHTML = '<div class="ins-load"><div class="ins-orb">' + H.ic('spark') + '</div><div class="title-m">Your story starts with one entry</div><div class="body-m muted">Add some expenses and come back.</div></div>'; return; }
    var many = d.cats.length > 1, second = d.cats[1], pct = function (n) { var p = n / d.total * 100; return p < 1 ? 'under 1%' : Math.round(p) + '%'; };
    var h = '', coins = '';
    for (var i = 0; i < 14; i++) coins += '<i style="left:' + (4 + (i * 37) % 92) + '%;animation-delay:' + (i * 0.13).toFixed(2) + 's;--s:' + (12 + (i * 7) % 14) + 'px"></i>';
    h += '<section class="ins-hero"><div class="ins-coins" aria-hidden="true">' + coins + '</div><div class="title-s">All time, you’ve spent</div><div class="ins-total" data-count="' + d.total + '">' + money(d.total) + '</div>' +
      '<div class="body-l">' + d.count.toLocaleString('en-US') + ' entries over ' + d.months.length + ' month' + (d.months.length === 1 ? '' : 's') + '</div></section>';

    // The summary in words
    var s = '<b>' + esc(d.top.name) + '</b> is your biggest expense of all time, taking ' + pct(d.top.total) + ' of everything.';
    if (second) { var gap = d.top.total - second.total; s += gap / d.top.total < .1 ? ' <b>' + esc(second.name) + '</b> is right on its heels, just ' + money(gap) + ' behind.' : ' <b>' + esc(second.name) + '</b> comes next.'; }
    if (d.done.length > 1) s += ' A typical month costs you <b>' + money(d.avg) + '</b>.';
    if (d.trend) { var ch = (d.trend.now - d.trend.before) / d.trend.before * 100; s += Math.abs(ch) < 3 ? ' Your last three full months are holding steady.' : ' Your last three full months ran <b>' + Math.abs(Math.round(ch)) + '% ' + (ch < 0 ? 'lower' : 'higher') + '</b> than the three before.'; }
    h += '<section class="ins-say rv"><p>' + s.replace(/Rs /g, 'Rs\u00a0') + '</p></section>';

    if (many) h += '<section class="ins-duo rv">' + champ('Highest ever', d.top, 'hi') + champ('Lowest ever', d.low, '') + '</section>';

    if (many) h += '<section class="ins-sec rv" data-race><div class="ins-h"><h3>The race to the top</h3><button class="textbtn rp label-l" data-replay>Replay</button></div>' +
      '<div class="ins-race-top"><span class="body-m muted">Total spent up to</span><span class="title-m num" data-when></span></div><div class="ins-race" data-rows></div>' +
      (d.cats.length > 8 ? '<button class="btn tonal block rp" data-all>Show all ' + d.cats.length + ' categories</button>' : '') + '</section>';

    if (d.months.length > 1) {
      var max = Math.max.apply(null, d.months.map(function (m) { return m.total; }));
      h += '<section class="ins-sec rv" data-months><h3>' + (d.high === d.small ? 'Month by month' : esc(label(d.high.key)) + ' was your priciest month') + '</h3><div class="ins-read"><span class="title-l num" data-mv></span><span class="body-m muted" data-ml></span></div>' +
        '<div class="ins-cols"><div class="ins-avg" style="bottom:' + (d.avg / max * 100) + '%"><span class="body-s">Average ' + short(d.avg) + '</span></div>' +
        d.months.map(function (m, i) { return '<button class="ins-col" data-m="' + i + '" aria-label="' + label(m.key) + ' ' + money(m.total) + '"><i style="height:' + (m.total / max * 100) + '%;transition-delay:' + i * 25 + 'ms"></i></button>'; }).join('') + '</div>' +
        '<div class="ins-years">' + yearSpans(d.months) + '</div><div class="body-s muted" style="margin-top:8px">Tap a bar to see that month. Only months with a sheet are shown.</div></section>';
    }
    if (d.kept.length > 1) {
      var lim = Math.max.apply(null, d.kept.map(function (m) { return Math.abs(m.left); })) || 1;
      h += '<section class="ins-sec rv" data-left><h3>' + (d.over ? d.over + ' of ' + d.kept.length + ' months ended in minus' : 'You never ended a month in minus') + '</h3><div class="ins-read"><span class="title-l num" data-lv></span><span class="body-m muted" data-ll></span></div><div class="ins-div">' +
        d.kept.map(function (m, i) { return '<button class="ins-dcol' + (m.left < 0 ? ' neg' : '') + '" data-k="' + i + '" aria-label="' + label(m.key) + ' ' + money(m.left) + ' left"><i style="height:' + Math.max(1, Math.abs(m.left) / lim * 50) + '%;transition-delay:' + i * 25 + 'ms"></i></button>'; }).join('') + '</div>' +
        '<div class="ins-years">' + yearSpans(d.kept) + '</div><div class="ins-key body-s muted"><span><i></i>Money left</span><span><i class="neg"></i>Overspent</span></div></section>';
    }
    if (d.years.length > 1) h += '<section class="ins-sec rv"><h3>Your average month, year by year</h3>' + bars(d.years.map(function (y) { return { label: y.label, sub: y.n + ' month' + (y.n === 1 ? '' : 's'), value: y.value }; })) + '</section>';
    if (d.days.some(Boolean)) {
      var order = [1, 2, 3, 4, 5, 6, 0], best = d.days.indexOf(Math.max.apply(null, d.days));
      h += '<section class="ins-sec rv"><h3>' + DAYS[best] + ' is your big spending day</h3>' + bars(order.map(function (i) { return { label: DAYS[i], value: d.days[i] }; })) + '<div class="body-s muted" style="margin-top:12px">From entries with a clear date.</div></section>';
    }
    h += '<section class="ins-sec rv"><h3>Your biggest single spends</h3>' + d.big.map(function (e, i) {
      return '<div class="ins-row"><span class="ins-rank num">' + (i + 1) + '</span><div class="txt"><div class="body-l">' + esc(e.category) + '</div><div class="body-m muted">' + esc((e.comment ? e.comment + ' · ' : '') + label(e.key)) + '</div></div><span class="title-m num">' + money(e.amount) + '</span></div>'; }).join('') + '</section>';
    if (d.often) h += '<section class="ins-often rv"><div class="ins-big num">' + d.often.count + '×</div><div class="body-l">That’s how often you logged <b>' + esc(d.often.name) + '</b>, your most frequent expense. About ' + money(d.often.total / d.often.count) + ' each time.</div></section>';

    var notes = ['Worked out on your phone from your own sheet. Nothing is sent anywhere else.'];
    if (d.months[d.months.length - 1].key >= H.now() && d.done.length < d.months.length) notes.push('This month counts towards totals so far, but not averages or month records.');
    Object.keys(d.folded).forEach(function (k) { notes.push(k + ' includes older entries saved as ' + Object.keys(d.folded[k]).map(function (n) { return '“' + n + '”'; }).join(' and ') + '.'); });
    if (d.unread.length) notes.push('Not included: ' + d.unread.join(', ') + ', because that tab couldn’t be read.');
    h += '<section class="ins-notes body-s muted">' + notes.map(function (n) { return '<p>' + esc(n) + '</p>'; }).join('') + '</section>';
    box.innerHTML = h; box.scrollTop = 0;
    count(box.querySelector('[data-count]'), d.total, 1900);
    pickers(d); if (many) race(d);
    var seen = function (n) { n.classList.add('in'); if (n.hasAttribute('data-race') && n._play) { n._play(); n._play = null; } };
    var nodes = Array.prototype.slice.call(box.querySelectorAll('.rv'));
    if (!('IntersectionObserver' in window)) { nodes.forEach(seen); return; }
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); seen(e.target); } }); }, { root: box, rootMargin: '0px 0px -12% 0px' });
    nodes.forEach(function (n) { io.observe(n); });
  }
  function champ(title, c, cls) {
    return '<div class="ins-champ ' + cls + '"><div class="label-l">' + title + '</div><div class="ins-cic">' + H.cic(H.catIcon(c.name)) + '</div><div class="title-m">' + esc(c.name) + '</div><div class="title-l num">' + money(c.total) + '</div><div class="body-s">' + c.count + ' entr' + (c.count === 1 ? 'y' : 'ies') + ' in ' + c.nMonths + ' month' + (c.nMonths === 1 ? '' : 's') + '</div></div>';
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
      r.querySelector('[data-ml]').textContent = label(m.key) + (m.key >= H.now() ? ' so far' : m === d.high && d.high !== d.small ? ' · highest' : m === d.small && d.high !== d.small ? ' · lowest' : '') + ' · mostly ' + c;
    });
    var worst = d.kept.slice().sort(function (a, b) { return a.left - b.left; })[0];
    wire('[data-left]', 'data-k', d.kept, d.kept.indexOf(worst), function (r, m) {
      r.querySelector('[data-lv]').textContent = money(Math.abs(m.left));
      r.querySelector('[data-ll]').textContent = (m.left < 0 ? 'over in ' : 'left in ') + label(m.key);
    });
  }
  function race(d) {
    var sec = box.querySelector('[data-race]'), host = sec.querySelector('[data-rows]'), when = sec.querySelector('[data-when]'), all = sec.querySelector('[data-all]'), ROW = 52, shown = Math.min(8, d.cats.length), run = 0;
    host.innerHTML = d.cats.map(function (c) { return '<div class="ins-r"><div class="avatar">' + H.cic(H.catIcon(c.name)) + '</div><div class="ins-rt"><div class="ins-rn"><span class="body-m">' + esc(c.name) + '</span><span class="title-s num"></span></div><div class="ins-track"><i></i></div></div></div>'; }).join('');
    var rows = d.cats.map(function (c, i) { var n = host.children[i]; return { c: c, el: n, bar: n.querySelector('i'), val: n.querySelector('.num'), sum: 0 }; });
    function size() { host.style.height = shown * ROW + 'px'; }
    function draw(upto) {
      var last = d.months[upto].key;
      rows.forEach(function (r) { r.sum = Object.keys(r.c.months).reduce(function (a, k) { return a + (+k <= last ? r.c.months[k] : 0); }, 0); });
      var ord = rows.slice().sort(function (a, b) { return b.sum - a.sum || d.cats.indexOf(a.c) - d.cats.indexOf(b.c); }), max = ord[0].sum || 1;
      ord.forEach(function (r, i) {
        r.el.style.transform = 'translateY(' + i * ROW + 'px)'; r.el.style.opacity = r.sum && i < shown ? 1 : 0; r.el.classList.toggle('top', i === 0);
        r.bar.style.width = r.sum / max * 100 + '%'; r.val.textContent = money(r.sum);
      });
      when.textContent = label(last);
    }
    function play() {
      var me = ++run, i = 0, end = d.months.length - 1; if (still) { draw(end); return; }
      var gap = Math.max(180, Math.min(420, 8000 / (end + 1)));
      (function next() { if (dead || me !== run) return; draw(i); if (i++ < end) setTimeout(next, gap); })();
    }
    size(); draw(0); sec._play = play;
    sec.querySelector('[data-replay]').onclick = function () { H.haptic(); play(); };
    if (all) all.onclick = function () { shown = d.cats.length; all.remove(); run++; size(); draw(d.months.length - 1); };
  }
  load();
}
window.HisaabInsights = { build: build, open: open, names: names };
})();
