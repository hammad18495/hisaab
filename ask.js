/* Ask Hisaab: a chat that answers questions about the open sheet. Everything is worked out on the phone; nothing is sent anywhere. */
(function () {
'use strict';
var MON = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
var SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var DAY = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
var MRE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
function mnum(s) { for (var i = 0; i < 12; i++) if (MON[i].slice(0, 3) === s.slice(0, 3)) return i + 1; return 0; }
function p2(n) { return ('0' + n).slice(-2); }
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function kname(k) { return cap(MON[k % 100 - 1]) + ' ' + Math.floor(k / 100); }
function kshort(k) { return SHORT[k % 100 - 1] + ' ' + Math.floor(k / 100); }
function kadd(k, n) { var t = Math.floor(k / 100) * 12 + k % 100 - 1 + n; return Math.floor(t / 12) * 100 + t % 12 + 1; }
function isoAdd(iso, n) { var p = iso.split('-'), d = new Date(+p[0], p[1] - 1, +p[2] + n); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
function dow(iso) { var p = iso.split('-'); return new Date(+p[0], p[1] - 1, +p[2]).getDay(); }
function nice(iso) { var p = iso.split('-'); return +p[2] + ' ' + SHORT[p[1] - 1] + ' ' + p[0]; }
function sum(a) { return a.reduce(function (t, e) { return t + e.amount; }, 0); }
function stem(w) { return w.length > 4 && /ies$/.test(w) ? w.slice(0, -3) + 'y' : w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w; }
function words(s) { return s.toLowerCase().split(/[^a-z0-9\u0600-\u06ff]+/).filter(Boolean); }
/** One typo apart (for words long enough that this is safe). */
function near(a, b) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || a[0] !== b[0] || Math.abs(a.length - b.length) > 1) return false;
  var i = 0; while (i < a.length && a[i] === b[i]) i++;
  var x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
function groupBy(list, f) { var o = {}; list.forEach(function (e) { var k = f(e); if (k === '' || k == null) return; (o[k] = o[k] || []).push(e); }); return o; }

/* ---------- data ---------- */
function prepare(raw, cats, pending) {
  var N = window.HisaabInsights.names(cats), entries = [], months = {}, seen = {}, sources = [];
  raw.tabs.forEach(function (t) {
    if (!t.key) return;
    var pend = pending.filter(function (p) { return p.tab === t.name; }), list = t.entries.concat(pend);
    if (!list.length && !t.entries.length && t.inHand == null) return;
    var spent = 0;
    list.forEach(function (e) {
      var c = N.canon(e.category); seen[c] = 1; spent += e.amount;
      entries.push({ category: c, amount: e.amount, comment: e.comment || '', date: e.date || '', key: t.key, hay: (e.comment || '').toLowerCase() });
    });
    (t.others || []).forEach(function (o) { sources.push({ key: t.key, label: o.label, value: o.value }); });
    if (!list.length) return;
    var m = months[t.key] = months[t.key] || { key: t.key, left: null, income: null, label: t.incomeLabel };
    var left = t.inHand == null ? null : t.inHand - sum(pend);
    if (left != null) { m.left = (m.left || 0) + left; m.total = (m.total || 0) + left + spent; }
    if (t.income != null) { m.income = (m.income || 0) + t.income; m.label = t.incomeLabel; }
  });
  var idx = entries.map(function (e, i) { e.i = i; return e; });
  idx.sort(function (a, b) { return b.key - a.key || (b.date || '').localeCompare(a.date || '') || b.i - a.i; });
  Object.keys(seen).forEach(function (c) { if (cats.indexOf(c) < 0) cats = cats.concat([c]); });
  // Words that point at a category, strongest first: its own name, common words for it, older names, words in brackets.
  var SYN = { fuel: ['petrol', 'fuel', 'diesel'], cart: ['grocery', 'groceries', 'ration'], medical: ['medical', 'medicine', 'doctor', 'hospital', 'pharmacy', 'health'], food: ['food', 'restaurant', 'dining'], milk: ['milk', 'yogurt', 'yoghurt', 'yougurt'], car: ['vehicle', 'bike', 'car'], kids: ['kid', 'children', 'child'], shirt: ['clothes', 'clothing', 'shopping'], misc: ['misc', 'miscellaneous'], loan: ['loan', 'debt'], bills: ['bill', 'utilities'], wife: ['wife'], breakfast: ['breakfast'], qurbani: ['qurbani'] };
  var SKIP = { and: 1, or: 1, anything: 1, category: 1, expense: 1, other: 1, no: 1, setup: 1 };
  var tiers = [{}, {}, {}, {}];
  function put(t, w, c) { w = stem(w); if (w.length < 3 || SKIP[w]) return; var a = tiers[t][w] = tiers[t][w] || []; if (a.indexOf(c) < 0) a.push(c); }
  cats.forEach(function (c) {
    words(c.replace(/\(.*?\)/g, ' ')).forEach(function (w) { put(0, w, c); });
    (SYN[window.HisaabDB.guessIcon(c)] || []).forEach(function (w) { put(1, w, c); });
    (c.match(/\(.*?\)/g) || []).forEach(function (b) { words(b).forEach(function (w) { put(3, w, c); }); });
    Object.keys(N.folded[c] || {}).forEach(function (o) { var ws = words(o.replace(/\(.*?\)/g, ' ')); if (ws.length < 3) ws.forEach(function (w) { put(2, w, c); }); });
  });
  return { entries: idx, months: months, cats: cats, tiers: tiers, unread: raw.unread, folded: N.folded, sources: sources.sort(function (a, b) { return b.key - a.key; }) };
}

/* ---------- understanding the question ---------- */
var STOP = {}; ('a an the i me my mine we our us you your is are was were be been do does did have has had of on in at to from for with by and or as it its this that these those there them they then than so such just please pls plz can could would should will shall may might kindly hey hi hello dear show give list tell display see view get find fetch want need know check look all any every each entire whole complete full what whats which when where who how why much many about related regarding under into out up down over per only also too ok okay now currently far ever yet amount amounts amt rs pkr rupee rupees money total totals sum overall entry entries record records transaction transactions item items detail details data sheet sheets hisaab app expense expenses expenditure expenditures spend spends spent spending cost costs costed pay pays paid paying payment payments buy buys bought purchase purchases purchased category categories type types month months monthly year years yearly week weeks weekly day days daily date dates time times wise highest lowest most least more less biggest largest smallest maximum minimum max min top bottom best worst expensive cheapest cheap high low big small average avg mean typical usually usual normally compare compared comparison versus vs difference between against percent percentage share portion ratio breakdown split summary summarize summarise report overview trend history latest last recent recently previous first count number numbers income salary earn earned earning earnings budget saved save saving savings balance hand left remaining minus overspent overspend loss profit cut reduce go goes going went come made make happened one ones single same other others else some thing things stuff word words comment comments note notes mention mentioned mentioning containing contains contain called named label labelled kharcha kharch kitna kitni kitne hua ka ki ke ko mein se aur dikhao batao sab since until till during within while among along no not any anything everything something').split(' ').forEach(function (w) { STOP[w] = 1; });
var STRONG = /\b(spen[dt]\w*|expen[sd]\w*|cost(s|ed)?|pa(y|id|ys|ying|yments?)|bought|buy|purchase\w*|entr(y|ies)|records?|transactions?|income|salary|earn\w*|budget|savings?|saved?|in hand|balance|overspen\w*|categor\w*|sheets?|kharch\w*|hisaab)\b/;
function parse(q, D, H) {
  var s = ' ' + q.toLowerCase().replace(/[’‘`]/g, "'").replace(/what's/g, 'what is').replace(/(\d),(?=\d{2,3})/g, '$1').replace(/(\d)\s*\/-/g, '$1') + ' ', full = s, f = {}, now = H.now(), today = H.today(), notes = [];
  var syms = ['rs', 'pkr'].concat(H.cur ? [H.cur.code, H.cur.sym] : []).map(function (x) { return x.toLowerCase().replace(/[^a-z0-9]/g, '\\$&'); }).join('|');
  s = s.replace(new RegExp('(^|[^a-z])(?:' + syms + ')\\.?\\s*(?=\\d)', 'g'), '$1 ').replace(/[$£€₹¥]\s*(?=\d)/g, ' ').replace(/(\d+(?:\.\d+)?)\s*(k|thousand|hazar|lakh|lac|lacs)\b/g, function (_, n, u) { return String(Math.round(n * (/^l/.test(u) ? 1e5 : 1e3))); });
  function eat(re, fn) { s = s.replace(re, function () { var r = fn.apply(null, arguments); return r === false ? arguments[0] : ' '; }); }
  var isYear = function (n) { return n >= 2000 && n <= 2099; };
  var keys = Object.keys(D.months).map(Number), has = function (k) { return keys.indexOf(k) >= 0 || D.unread.some(function (u) { return window.HisaabDB.monthKey(u) === k; }); };

  // amounts
  eat(/\bbetween\s+(\d+(?:\.\d+)?)\s+(?:and|to)\s+(\d+(?:\.\d+)?)\b/, function (_, a, b) { if (isYear(+a) && isYear(+b)) return false; f.min = Math.min(a, b); f.max = Math.max(a, b); });
  eat(/(?:\b(?:above|over|more than|greater than|bigger than|higher than|exceeding|at least|minimum of)|>=?)\s*(\d+(?:\.\d+)?)\b(?!\s*(?:times|entries|days|months))/, function (m, a) { f.min = +a; f.minEx = !/at least|minimum|=/.test(m); });
  eat(/(?:\b(?:below|under|less than|lower than|smaller than|up ?to|at most|maximum of)|<=?)\s*(\d+(?:\.\d+)?)\b(?!\s*(?:times|entries|days|months))/, function (m, a) { f.max = +a; f.maxEx = !/up ?to|at most|maximum|=/.test(m); });
  // counts
  eat(/\b(?:top|first|last|latest|recent|biggest|highest|largest|lowest|smallest)\s+(\d{1,3})\b(?!\s*(?:days?|weeks?|months?|years?))/, function (m, n) { f.limit = Math.max(1, +n); });
  eat(/\b(\d{1,2})\s+(?=(?:biggest|highest|largest|lowest|smallest|latest|most recent|recent)\b)/, function (_, n) { f.limit = Math.max(1, +n); });
  // relative time
  eat(/\b(?:last|past|previous)\s+(\d{1,3})\s+(day|week|month|year)s?\b/, function (_, n, u) {
    n = +n; if (u === 'day' || u === 'week') { f.from = isoAdd(today, 1 - n * (u === 'week' ? 7 : 1)); f.to = today; f.when = 'in the last ' + n + ' ' + u + (n === 1 ? '' : 's'); }
    else { f.k0 = kadd(now, 1 - n * (u === 'year' ? 12 : 1)); f.k1 = now; f.when = 'in the last ' + n + ' ' + u + (n === 1 ? '' : 's'); }
  });
  eat(/\bday before yesterday\b/, function () { f.from = f.to = isoAdd(today, -2); });
  eat(/\b(?:today|aaj)\b/, function () { f.from = f.to = today; });
  eat(/\b(?:yesterday|kal)\b/, function () { f.from = f.to = isoAdd(today, -1); });
  eat(/\b(this|current|last|previous|past)\s+week\b/, function (_, w) { var mon = isoAdd(today, -((dow(today) + 6) % 7)); if (/this|current/.test(w)) { f.from = mon; f.to = today; f.when = 'this week'; } else { f.from = isoAdd(mon, -7); f.to = isoAdd(mon, -1); f.when = 'last week'; } });
  var ks = [];
  eat(/\b(?:this|current|ongoing)\s+month\b/g, function () { ks.push(now); });
  eat(/\b(?:last|previous|past)\s+month\b/g, function () { ks.push(kadd(now, -1)); });
  var ys = [], Y = Math.floor(now / 100);
  eat(/\b(?:this|current)\s+year\b/g, function () { ys.push(Y); });
  eat(/\b(?:last|previous|past)\s+year\b/g, function () { ys.push(Y - 1); });
  // exact dates
  function day(y, m, d) { if (m < 1 || m > 12 || d < 1 || d > new Date(y, m, 0).getDate()) return false; var iso = y + '-' + p2(m) + '-' + p2(d); if (f.from && f.from === f.to && f.from !== iso) { if (iso < f.from) f.from = iso; else f.to = iso; } else f.from = f.to = iso; }
  function yearFor(m, d) { var y = Y; if (y + '-' + p2(m) + '-' + p2(d) > today) y--; return y; }
  eat(/\b(20\d\d)-(\d{1,2})-(\d{1,2})\b/g, function (_, y, m, d) { return day(+y, +m, +d); });
  eat(/\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})\b/g, function (_, d, m, y) { return day(+y < 100 ? 2000 + +y : +y, +m, +d); });
  eat(new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?' + MRE + "\\b(?:\\s*,?\\s*'?(20\\d\\d))?", 'g'), function (_, d, m, y) { m = mnum(m); return day(y ? +y : yearFor(m, +d), m, +d); });
  eat(new RegExp('\\b' + MRE + '\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!\\d)(?:\\s*,?\\s*(20\\d\\d))?', 'g'), function (_, m, d, y) { m = mnum(m); if (!y && d >= 20 && has((2000 + +d) * 100 + m)) return false; return day(y ? +y : yearFor(m, +d), m, +d); });
  // months and years
  var bare = [];
  eat(new RegExp('\\b' + MRE + "\\b\\s*,?\\s*(?:(20\\d\\d)|'?(\\d\\d))?(?!\\d)", 'g'), function (m0, m, y, yy) {
    if (m === 'may' && !y && !yy && !/\b(in|of|for|since|from|to|and|vs|versus|last|during|is|was|about|with)\s+may\b|\bmay\s*(?:[?.!,]|$|vs|and|to|expense|entries|spen|total)/.test(full.trim())) return false;
    if (m === 'mar' && !/\bmar\b/.test(full)) return false;
    var n = mnum(m), yr = y ? +y : yy ? 2000 + +yy : 0;
    if (yr) ks.push(yr * 100 + n); else { bare.push(ks.length); ks.push(n); }
  });
  eat(/\b(?:in\s+|of\s+|for\s+|year\s+)?(20\d\d)\b/g, function (_, y) { ys.push(+y); });
  if (bare.length) {
    var given = ys.length === 1 ? ys[0] : 0, late = ks.filter(function (k) { return k > 12; })[0];
    bare.forEach(function (i) {
      var n = ks[i], yr = given || (late ? Math.floor(late / 100) - (n > late % 100 && /\b(from|between|since)\b/.test(full) ? 1 : 0) : 0), all = keys.filter(function (k) { return k % 100 === n; }).sort(function (a, b) { return b - a; });
      ks[i] = yr ? yr * 100 + n : all[0] || (Y * 100 + n > now ? Y - 1 : Y) * 100 + n;
    });
    if (given) ys = [];
  }
  if (ks.length === 1 && /\b(since|from)\b/.test(full) && !/\bto\b/.test(full)) { f.k0 = ks[0]; f.k1 = now; f.when = 'since ' + kname(ks[0]); }
  else if (ks.length === 2 && /\b(from|between|to|till|until|se)\b/.test(full) && !/compare|\bvs\b|versus|difference/.test(full)) { f.k0 = Math.min(ks[0], ks[1]); f.k1 = Math.max(ks[0], ks[1]); f.when = 'from ' + kname(f.k0) + ' to ' + kname(f.k1); }
  else if (ks.length) f.keys = ks.filter(function (k, i) { return ks.indexOf(k) === i; });
  if (ys.length === 2 && /\b(from|between|to)\b/.test(full) && !/compare|\bvs\b|versus|difference/.test(full)) { f.k0 = Math.min(ys[0], ys[1]) * 100 + 1; f.k1 = Math.max(ys[0], ys[1]) * 100 + 12; f.when = 'from ' + f.k0 / 100 + ' to ' + Math.floor(f.k1 / 100); f.when = 'from ' + Math.floor(f.k0 / 100) + ' to ' + Math.floor(f.k1 / 100); }
  else if (ys.length === 1 && /\bsince\b/.test(full)) { f.k0 = ys[0] * 100 + 1; f.k1 = now; f.when = 'since ' + ys[0]; }
  else if (ys.length) f.years = ys;
  eat(/\b(?:on\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)s?\b/, function (_, d) { f.dow = DAY.indexOf(d); });
  eat(/\b(?:on\s+)?weekends?\b/, function () { f.weekend = true; });
  // a plain leftover number is an exact amount
  eat(/\b(\d{2,7})\b/, function (_, n) { if (f.min != null || f.max != null) return false; f.min = f.max = +n; });

  // categories
  var cats = [], left = [], low = s;
  D.cats.slice().sort(function (a, b) { return b.length - a.length; }).forEach(function (c) { var i = low.indexOf(c.toLowerCase()); if (i >= 0 && c.toLowerCase() !== 'other') { cats.push(c); low = low.slice(0, i) + ' ' + low.slice(i + c.length); } });
  if (/\bother\s+(category|expenses?|entries)\b|\b(in|on|category)\s+other\b/.test(low) && D.cats.indexOf('Other') >= 0) cats.push('Other');
  var toks = low.split(/[^a-z0-9\u0600-\u06ff']+/).map(function (w) { return w.replace(/'s$|'/g, ''); }).filter(Boolean), inBr = [];
  function hit(t, w) {
    var o = D.tiers[t]; w = stem(w); if (o[w]) return o[w];
    if (t > 1) return null;
    for (var k in o) if (near(k, w)) return o[k]; return null;
  }
  toks.forEach(function (w) {
    if (STOP[w]) return;
    var c = hit(0, w) || hit(1, w) || hit(2, w);
    if (c) { c.forEach(function (x) { if (cats.indexOf(x) < 0) inBr.push({ c: x, w: stem(w) }); }); return; }
    c = !D.entries.some(function (e) { return e.hay.indexOf(stem(w)) >= 0; }) && hit(3, w);
    if (c) { c.forEach(function (x) { if (cats.indexOf(x) < 0) cats.push(x); }); return; }
    left.push(w);
  });
  // "petrol for bike" means the Petrol (Car/Bike) category, not Petrol plus Vehicle
  var first = cats.concat(inBr.map(function (x) { return x.c; }));
  inBr.forEach(function (x) {
    var covered = first.some(function (c) { return c !== x.c && ((D.tiers[3][x.w] || []).indexOf(c) >= 0) && (cats.indexOf(c) >= 0 || inBr.some(function (y) { return y.c === c && y.w !== x.w; })); });
    if (!covered && cats.indexOf(x.c) < 0) cats.push(x.c);
  });
  if (/\bpersonal\b/.test(full) && cats.length > 1) { var nar = cats.filter(function (c) { return (c.match(/\((.*?)\)/) || ['', ''])[1].toLowerCase().split(/[^a-z]+/).some(function (w) { return w && toks.map(stem).indexOf(stem(w)) >= 0; }); }); if (nar.length) { cats = nar; left = left.filter(function (w) { return !nar.some(function (c) { return words(c).map(stem).indexOf(stem(w)) >= 0; }); }); } }
  if (cats.length) f.cats = cats;
  return { f: f, left: left, full: full, notes: notes, strong: STRONG.test(full) };
}

function filter(D, f, skipTime) {
  return D.entries.filter(function (e) {
    if (f.cats && f.cats.indexOf(e.category) < 0) return false;
    if (f.text && !f.text.every(function (w) { return e.hay.indexOf(w) >= 0; })) return false;
    if (f.min != null && (f.minEx ? e.amount <= f.min : e.amount < f.min)) return false;
    if (f.max != null && (f.maxEx ? e.amount >= f.max : e.amount > f.max)) return false;
    if (skipTime) return true;
    if (f.keys && f.keys.indexOf(e.key) < 0) return false;
    if (f.years && f.years.indexOf(Math.floor(e.key / 100)) < 0) return false;
    if (f.k0 && (e.key < f.k0 || e.key > f.k1)) return false;
    if (f.from && (!e.date || e.date < f.from || e.date > f.to)) return false;
    if (f.dow != null && (!e.date || dow(e.date) !== f.dow)) return false;
    if (f.weekend && (!e.date || dow(e.date) % 6)) return false;
    return true;
  });
}

/* ---------- answering: returns { html, list, bars, note, oos } ---------- */
var OOS = 'That’s out of my scope. I can only answer questions about the expenses in your Hisaab sheets, like “How much did I spend on petrol this year?”';
function answer(q, D, H, ctx) {
  q = window.HisaabLang.question(q, function (w) { return D.entries.some(function (e) { return e.hay.indexOf(w) >= 0; }); });
  var esc = H.esc, money = function (n) { return '<b>' + H.money(n).replace(' ', '\u00a0') + '</b>'; }, B = function (x) { return '<b>' + esc(x) + '</b>'; };
  var t = q.trim().toLowerCase().replace(/[!.?]+$/, '');
  if (/^(hi+|hey+|hello|salam|aoa|assalam.*|good (morning|evening|afternoon))( hisaab| there)?$/.test(t)) return { html: 'Hello! Ask me anything about your expenses.', chips: true };
  if (/^(thanks?|thank you|thankyou|shukriya|jazak.*|great|nice|ok(ay)?|good|cool|perfect)( so much| a lot| you)?$/.test(t)) return { html: 'You’re welcome. Anything else about your expenses?' };
  if (/^(help|what can (you|i) (do|ask).*|who are you|what are you|how (do|does) (this|you) work.*)$/.test(t)) return { html: 'I read your expense sheets and answer from them: totals, lists of entries, highest and lowest, averages, comparisons, income and money in hand. You can name a category, a month or year, a date, an amount, or a word from your comments.', chips: true };
  if (/^(please |can you |could you )?(add|insert|record|delete|remove|edit|update|change|rename|modify)\b/.test(t)) return { html: 'I can only read your expenses here, not change them. Close this chat and use ' + (/^(\w+ ){0,2}(add|insert|record)/.test(t) ? '<b>Add entry</b> on the home screen.' : 'the month’s <b>Daily expenses</b> tab: tap an entry to edit or delete it.') };

  if (/\bwho (has |had )?(added|entered|recorded|made|spent)\b|\badded by\b/.test(t)) return { html: 'I can’t tell who added an entry here. Open the month, tap <b>Daily expenses</b>, then tap the entry: it shows who added it, if it was added in Hisaab.' };

  var P = parse(q, D, H), f = P.f, s = P.full, notes = P.notes.slice(), is = function (re) { return re.test(s); };
  var intent =
    is(/\b(where|how) (can|could|should|do|to)( i| we)?\b.*\b(save|cut|reduce|spend less)\b|\b(cut|reduce)\b.*\b(spending|expenses?)\b/) ? 'cut' :
    is(/\b(income|salary|earn\w*|in hand|savings?|saved|balance|overspen\w*|in minus|left|left over|remaining)\b|\bother incomes?\b/) ? 'income' :
    is(/\b(average|avg|mean)\b/) ? 'avg' :
    is(/\bcompare\b|\bvs\b|\bversus\b|\bdifference between\b|\bcompared (to|with)\b/) ? 'compare' :
    is(/\bwhich (week ?)?day\b|\bday of the week\b|\bweekday\b|\bday wise\b/) ? 'days' :
    is(/\b(which|what) month\b|\bmonth[- ]?wise\b|\b(each|every|per|by) month\b|\bmonthly (breakdown|trend|report|total|spending|expense)\w*|\btrend\b|\bpriciest month\b|\b(most expensive|highest|lowest|cheapest|biggest|best|worst) (spending |spent |expense )?months?\b|\bmonths?\b.*\b(highest|lowest|most|least)\b/) ? 'months' :
    is(/\b(which|what) year\b|\byear[- ]?wise\b|\byearly\b|\b(each|every|per|by) year\b/) ? 'years' :
    is(/\bcategor(y|ies)\b.*\b(highest|lowest|most|least|biggest|smallest|top|maximum|minimum|wise|breakdown)\b|\b(highest|lowest|most|least|biggest|smallest|top|maximum|minimum|which|what|each|every|by|per|all)( \w+){0,3} categor(y|ies)\b|\bcategory[- ]?wise\b|\bbreakdown\b|\bspend(ing)? (the )?(most|least)\b|\b(most|least) (on|of my money|money)\b|\bwhere (did|does|is|has|do) (all )?(my|the|our)?\s*money\b|\bwhere (do|did) (i|we) spend\b/) && !(f.cats && f.cats.length === 1) ? 'cats' :
    is(/\bpercent\w*\b|\bshare of\b|%/) ? 'share' :
    is(/\baverage\b|\bavg\b|\bmean\b|\btypical\w*\b|\busually\b/) ? 'avg' :
    is(/\bhow many\b|\bhow often\b|\bnumber of\b|\bcount\b/) ? 'count' :
    is(/\b(highest|biggest|largest|maximum|max|most expensive|top|costliest)\b/) ? 'max' :
    is(/\b(lowest|smallest|minimum|min|cheapest|least)\b/) ? 'min' :
    is(/\b(latest|recent\w*|newest)\b|\blast (time|entry|entries|expenses?|transactions?)\b|\bwhen (did|was)\b/) || (f.limit && /\blast\b/.test(s)) ? 'recent' :
    is(/\b(show|list|display|see|view|dikhao|find|which|give)\b|\b(all|the) (entries|records|transactions)\b|\b(entries|records|transactions)\b/) && !is(/\btotal\b|\bhow much\b|\bsum\b|\bsummar\w*|\boverview\b/) ? 'list' :
    is(/\bhow much\b|\btotal\w*\b|\bspen[dt]\w*\b|\bsum\b|\bexpenses?\b|\bcost\w*\b|\bpaid\b|\bsummar\w*\b|\boverview\b|\breport\b|\bkitn[aie]\b|\bkharch\w*\b/) ? 'total' : '';
  var hasF = !!(f.cats || f.keys || f.years || f.k0 || f.from || f.min != null || f.max != null || f.dow != null || f.weekend);

  // Other income is listed by source
  var srcs = D.sources.filter(function (o) { return (!f.keys || f.keys.indexOf(o.key) >= 0) && (!f.years || f.years.indexOf(Math.floor(o.key / 100)) >= 0) && (!f.k0 || o.key >= f.k0 && o.key <= f.k1); });
  var named = P.left.length && !f.cats ? srcs.filter(function (o) { return P.left.some(function (w) { return words(o.label).some(function (x) { return near(stem(x), stem(w)); }); }); }) : [];
  var inComments = P.left.length && D.entries.some(function (e) { return P.left.map(stem).every(function (w) { return e.hay.indexOf(w) >= 0; }); });
  if (!P.left.length && is(/\bother incomes?\b|\bincome sources?\b|\bsources? of income\b/) || named.length && (!inComments || is(/\bincome\b/)) && P.left.every(function (w) { return D.sources.some(function (o) { return near(stem(words(o.label)[0] || ''), stem(w)) || o.label.toLowerCase().indexOf(w) >= 0; }); })) {
    var ol = named.length ? named : srcs, ot = ol.reduce(function (a, o) { return a + o.value; }, 0), og = {};
    if (!ol.length) return { html: 'There’s no other income recorded for that time.' };
    ol.forEach(function (o) { var k = named.length ? kname(o.key) : cap(o.label); og[k] = (og[k] || 0) + o.value; });
    return { html: (named.length ? 'As other income, ' + B(P.left.join(' and ')) + ' added up to ' : 'Your other income adds up to ') + money(ot) + '.', bars: Object.keys(og).map(function (k) { return { label: k, value: og[k] }; }), plain: true };
  }
  // Words I don't know: either they appear in comments, or the question isn't about these sheets.
  if (P.left.length && P.left.every(function (w) { return /^\d$/.test(w); })) return { html: OOS, oos: true, chips: true };
  if (P.left.length && intent === 'cut') return { html: OOS, oos: true, chips: true };
  if (P.left.length) {
    var ls = P.left.map(stem), all = D.entries.filter(function (e) { return ls.every(function (w) { return e.hay.indexOf(w) >= 0; }); });
    if (all.length && (P.strong || f.cats || hasF && intent || P.left.length === words(q).filter(function (w) { return !STOP[w]; }).length)) f.text = ls;
    else if (P.strong && STRONG.test(s.replace(/\b(categor\w*|sheets?|hisaab)\b/g, ' ')) && ls.length <= 2 && !is(/\b(weather|news|score|match|joke|poem|recipe|capital|president|minister|code|translate|movie|song|price|rate|stock|crypto|bitcoin)\b/)) return { html: 'I couldn’t find any entry mentioning ' + B(P.left.join(' ')) + '. I search your categories and comments, so try another spelling.' };
    else return { html: OOS, oos: true, chips: true };
  }
  if (!intent && !hasF && !f.text) {
    if (!(ctx.f && is(/\b(show|list|see|those|them|more|all)\b/))) return { html: OOS, oos: true, chips: true };
    intent = 'list';
  }
  // "Which day is it today?" and the like name a time but don't ask about money
  if (!P.strong && !f.cats && !f.text && f.min == null && f.max == null) {
    if (!intent && is(/\b(what|which|when|who|why) (is|are|was|day|date|time|year)\b/) || intent === 'count' || /^(days|months|years)$/.test(intent) && !is(/\b(highest|lowest|most|least|biggest|smallest|top|best|worst|wise|trend|breakdown)\b/)) if (!ctx.f || !is(/^\s*(what about|how about|and|also)\b/)) { if (!(intent === 'count' && ctx.f)) return { html: OOS, oos: true, chips: true }; }
  }
  // follow-ups: "what about November?", "show them", "and medical?"
  var follow = ctx.f && (is(/^\s*(what about|how about|and|also|same|only|just)\b/) || is(/\b(them|those|these)\b/) || (!hasF && !f.text && !is(/\b(all|ever|overall|entire|sheets?|expenses?|spen\w+|categor\w+)\b/) && (intent === 'list' || words(q).length <= 4)));
  if (follow) {
    var o = ctx.f, timed = f.keys || f.years || f.k0 || f.from;
    if (!f.cats && !f.text) { if (o.cats) f.cats = o.cats; if (o.text) f.text = o.text; }
    if (!timed) ['keys', 'years', 'k0', 'k1', 'from', 'to', 'when'].forEach(function (k) { if (o[k] != null) f[k] = o[k]; });
    if (f.min == null && f.max == null) ['min', 'max', 'minEx', 'maxEx'].forEach(function (k) { if (o[k] != null) f[k] = o[k]; });
    if (!intent) intent = ctx.intent;
  }
  if (!intent) intent = f.text || f.min != null || f.max != null || f.from ? 'list' : 'total';
  ctx.f = f; ctx.intent = intent;

  function when() {
    if (f.when) return ' ' + f.when;
    if (f.from) return f.from === f.to ? (f.from === H.today() ? ' today' : ' on ' + nice(f.from)) : ' from ' + nice(f.from) + ' to ' + nice(f.to);
    var w = f.keys ? ' in ' + f.keys.map(kname).join(' and ') : f.years ? ' in ' + f.years.join(' and ') : '';
    if (f.dow != null) w += ' on ' + cap(DAY[f.dow]) + 's'; if (f.weekend) w += ' at weekends';
    return w;
  }
  function what(tot) {
    var w = f.cats ? ' on ' + f.cats.map(B).join(' and ') : '';
    if (f.text) w += (tot && !f.cats ? ' on entries' : '') + ' mentioning ' + B(f.text.join(' '));
    if (f.min != null && f.min === f.max) w += ' of exactly ' + money(f.min); else if (f.min != null && f.max != null) w += ' between ' + money(f.min) + ' and ' + money(f.max);
    else if (f.min != null) w += (f.minEx ? ' above ' : ' of at least ') + money(f.min); else if (f.max != null) w += (f.maxEx ? ' below ' : ' up to ') + money(f.max);
    return w;
  }
  var E = filter(D, f), T = sum(E), n = E.length, now = H.now(), en = function (k) { return k + ' entr' + (k === 1 ? 'y' : 'ies'); };
  var time = when(), every = time || ' so far, across all your sheets', desc = what() + time;
  if (f.keys || f.years || f.k0) D.unread.forEach(function (u) { var k = window.HisaabDB.monthKey(u); if (k && (f.keys && f.keys.indexOf(k) >= 0 || f.years && f.years.indexOf(Math.floor(k / 100)) >= 0 || f.k0 && k >= f.k0 && k <= f.k1)) notes.push(u + ' isn’t included, because that tab couldn’t be read.'); });
  else if (!f.from && D.unread.length) notes.push('Not included: ' + D.unread.join(', ') + ', because that tab couldn’t be read.');
  if (f.from && f.from !== f.to || f.dow != null || f.weekend) notes.push('Only entries with a clear date are counted.');
  function done(html, x) { x = x || {}; x.html = html; x.note = notes.join(' '); return x; }
  function rank(g) { return Object.keys(g).map(function (k) { return { label: k, value: sum(g[k]), n: g[k].length }; }).sort(function (a, b) { return b.value - a.value; }); }

  if (intent === 'income') {
    if (f.cats || f.text) notes.push('Income is recorded per month, not per category.');
    var ms = Object.keys(D.months).map(Number).sort(function (a, b) { return a - b; }).filter(function (k) { return (!f.keys || f.keys.indexOf(k) >= 0) && (!f.years || f.years.indexOf(Math.floor(k / 100)) >= 0) && (!f.k0 || k >= f.k0 && k <= f.k1); }).map(function (k) { return D.months[k]; }).filter(function (m) { return m.left != null; });
    if (!ms.length) return done('There’s no income recorded' + time + '.');
    var wantInc = is(/\b(income|salary|earn\w*)\b/), minus = is(/\b(overspen\w*|minus)\b/), allT = !(f.keys || f.years || f.k0);
    if (ms.length === 1 || (allT && !minus && is(/\b(in hand|balance|left|left over|remaining)\b/))) {
      var m = ms[ms.length - 1], extra = m.total - (m.income || 0), sp = m.total - m.left;
      return done((wantInc ? 'Your income in ' + B(kname(m.key)) + (m.key === now ? ' so far' : '') + ' is ' + money(m.total) + (Math.round(extra) > 0 && m.income != null ? ', made up of ' + money(m.income) + ' ' + esc(m.label) + ' and ' + money(extra) + ' from other sources' : '') + '. ' : '') +
        (m.left < 0 ? 'You’re ' + money(-m.left) + ' over your income' : 'You have ' + money(m.left) + ' in hand') + (wantInc ? '' : ' for ' + B(kname(m.key)) + ': ' + money(m.total) + ' income and ' + money(sp) + ' spent') + '.');
    }
    if (is(/\b(highest|most|best|maximum|lowest|least|worst)\b/) && wantInc) { var so = ms.slice().sort(function (a, b) { return (is(/\b(lowest|least|worst)\b/) ? 1 : -1) * (a.total - b.total); })[0]; return done('Your ' + (is(/\b(lowest|least|worst)\b/) ? 'lowest' : 'highest') + ' income was ' + money(so.total) + ' in ' + B(kname(so.key)) + '.'); }
    var inc = ms.reduce(function (a, m) { return a + m.total; }, 0), l = ms.reduce(function (a, m) { return a + m.left; }, 0), neg = ms.filter(function (m) { return m.left < 0; });
    if (minus && neg.some(function (m) { return m.key === now; })) notes.push(kname(now) + ' is still in progress.');
    if (minus) return done('You overspent in ' + B(neg.length + ' of ' + ms.length) + ' months' + time + (neg.length ? ':' : '.'), { bars: neg.slice().sort(function (a, b) { return a.left - b.left; }).map(function (m) { return { label: kname(m.key), value: -m.left }; }) });
    return done('Across ' + ms.length + ' months' + time + ', your income was ' + money(inc) + ' and you spent ' + money(inc - l) + '. That leaves you ' + (l < 0 ? money(-l) + ' over' : money(l) + ' ahead') + '.', wantInc ? { bars: ms.slice().reverse().map(function (m) { return { label: kname(m.key), value: m.total }; }), plain: true } : null);
  }
  if (!D.entries.length) return done('There are no expenses in your sheets yet.');
  if (intent === 'compare') {
    var parts = f.cats && f.cats.length > 1 ? f.cats.map(function (c) { return { label: c, value: sum(E.filter(function (e) { return e.category === c; })) }; }) :
      f.keys && f.keys.length > 1 ? f.keys.map(function (k) { return { label: kname(k), value: sum(E.filter(function (e) { return e.key === k; })) }; }) :
      f.years && f.years.length > 1 ? f.years.map(function (y) { return { label: String(y), value: sum(E.filter(function (e) { return Math.floor(e.key / 100) === y; })) }; }) :
      f.keys && f.keys.length === 1 ? [f.keys[0], f.keys[0] === now || f.keys[0] > kadd(now, -1) ? kadd(now, -1) : now].map(function (k) { return { label: kname(k), value: sum(filter(D, f, true).filter(function (e) { return e.key === k; })) }; }) : null;
    if (!parts) return done('Tell me two things to compare, like “compare grocery and medical” or “compare November and December”.');
    if (parts.some(function (p) { return p.label === kname(now); })) notes.push(kname(now) + ' is still in progress.');
    parts.sort(function (a, b) { return b.value - a.value; });
    var a0 = parts[0], a1 = parts[1], w = f.cats && f.cats.length > 1 ? time : f.cats ? ' on ' + f.cats.map(B).join(' and ') : '';
    return done(a0.value === a1.value ? 'They’re equal' + w + ', at ' + money(a0.value) + ' each.' : B(a0.label) + ' is higher' + w + ', by ' + money(a0.value - a1.value) + (a1.value ? ' (' + Math.round((a0.value / a1.value - 1) * 100) + '% more)' : '') + '.', { bars: parts });
  }
  if (intent === 'cut') {
    var full = Object.keys(D.months).map(Number).filter(function (k) { return k < now; }).sort(function (a, b) { return b - a; }).slice(0, 6), cur = f.keys && f.keys.length === 1 ? f.keys[0] : now, up = [];
    var g = groupBy(D.entries.filter(function (e) { return e.key === cur; }), function (e) { return e.category; });
    Object.keys(g).forEach(function (c) { var av = sum(D.entries.filter(function (e) { return e.category === c && full.indexOf(e.key) >= 0 && e.key !== cur; })) / Math.max(1, full.filter(function (k) { return k !== cur; }).length), v = sum(g[c]); if (av && v > av * 1.1) up.push({ label: c, value: v - av }); });
    up.sort(function (a, b) { return b.value - a.value; });
    if (!up.length) return done('Nothing in ' + B(kname(cur)) + ' is running above your usual level, so there’s no obvious place to cut.');
    return done('Start with ' + B(up[0].label) + '. In ' + kname(cur) + ' it’s ' + money(up[0].value) + ' above your usual month. These are over your average of recent months:', { bars: up.slice(0, 6) });
  }
  if (!n) return done('I found no entries' + (desc || ' for that') + '.');
  if (intent === 'cats') {
    var rc = rank(groupBy(E, function (e) { return e.category; })), low = is(/\b(lowest|least|smallest|minimum)\b/), c0 = low ? rc[rc.length - 1] : rc[0];
    return done('Your ' + (low ? 'lowest' : 'highest') + ' category' + time + ' is ' + B(c0.label) + ' at ' + money(c0.value) + ', from ' + en(c0.n) + (low ? '' : '. That’s ' + Math.max(1, Math.round(c0.value / T * 100)) + '% of ' + money(T)) + '.', { bars: low ? rc.slice().reverse() : rc });
  }
  if (intent === 'months' || intent === 'years' || intent === 'days') {
    var gk = groupBy(E, function (e) { return intent === 'months' ? e.key : intent === 'years' ? Math.floor(e.key / 100) : e.date ? dow(e.date) : ''; });
    var nm = function (k) { return intent === 'months' ? kname(+k) : intent === 'years' ? String(k) : cap(DAY[k]); }, r = rank(gk), lo = is(/\b(lowest|least|cheapest|smallest|minimum|best)\b/);
    if (!r.length) return done('Those entries have no clear dates, so I can’t tell.');
    var fin = intent === 'months' && lo ? r.filter(function (x) { return +x.label < now; }) : r; if (!fin.length) fin = r;
    var pick = lo ? fin[fin.length - 1] : fin[0], seq = is(/\b(wise|each|every|per|by|trend|breakdown|monthly|yearly)\b/) && !is(/\b(highest|lowest|most|least|biggest|expensive|cheapest)\b/);
    var bars = (seq || intent === 'days' ? r.slice().sort(function (a, b) { return intent === 'days' ? (+a.label + 6) % 7 - (+b.label + 6) % 7 : b.label - a.label; }) : lo ? r.slice().reverse() : r).map(function (x) { return { label: nm(x.label), value: x.value }; });
    if (intent === 'days' && !/clear date/.test(notes.join())) notes.push('Only entries with a clear date are counted.');
    return done(B(nm(pick.label)) + ' was your ' + (lo ? 'lowest' : 'highest') + (intent === 'days' ? ' spending day' : intent === 'years' ? ' year' : ' month') + what() + (intent === 'days' ? time : f.years || f.k0 ? time : '') + ', at ' + money(pick.value) + '.', { bars: bars, plain: seq });
  }
  if (intent === 'share') { var base = sum(filter(D, { keys: f.keys, years: f.years, k0: f.k0, k1: f.k1, from: f.from, to: f.to })); var pc = T / base * 100; return done(cap((what() || ' everything').trim().replace(/^on /, '')) + ' is ' + B((pc < 1 ? pc.toFixed(1) : Math.round(pc)) + '%') + ' of your spending' + (time || ' overall') + ': ' + money(T) + ' out of ' + money(base) + '.'); }
  if (intent === 'avg') {
    var ks = Object.keys(groupBy(E, function (e) { return e.key; })), fu = Object.keys(D.months).map(Number).filter(function (k) { return k !== now && (!f.years || f.years.indexOf(Math.floor(k / 100)) >= 0) && (!f.k0 || k >= f.k0 && k <= f.k1); });
    var single = f.keys && f.keys.length === 1 || f.from, fe = E.filter(function (e) { return e.key !== now; });
    return done(single || !fu.length ? 'You averaged ' + money(T / n) + ' per entry' + desc + ', over ' + en(n) + '.' : 'You spend about ' + money(sum(fe) / fu.length) + ' a month' + what(true) + (f.years || f.k0 ? time : '') + ', averaged over ' + fu.length + ' finished months. Each entry is about ' + money(T / n) + '.');
  }
  if (intent === 'count') return done('You have ' + B(en(n)) + desc + ', adding up to ' + money(T) + '.', { offer: true, list: E, closed: true });
  if (intent === 'max' || intent === 'min') {
    var o2 = E.slice().sort(function (a, b) { return intent === 'max' ? b.amount - a.amount : a.amount - b.amount; }), top = o2[0], html;
    html = 'Your ' + (intent === 'max' ? 'biggest' : 'smallest') + ' single expense' + desc + ' is ' + money(top.amount) + (f.cats && f.cats.length === 1 ? '' : ' on ' + B(top.category)) + (top.comment ? ' (' + esc(top.comment) + ')' : '') + ', ' + (top.date ? 'on ' + nice(top.date) : 'in ' + kname(top.key)) + '.';
    if (intent === 'max' && !f.cats && !f.text) { var rr = rank(groupBy(E, function (e) { return e.category; })); html += ' By category, ' + B(rr[0].label) + ' is highest at ' + money(rr[0].value) + '.'; }
    return done(html, { list: o2.slice(0, f.limit || 5), ranked: true });
  }
  if (intent === 'recent') { var L = E.slice(0, f.limit || 5), z = L[0]; return done((L.length === 1 ? 'Your latest entry' : 'Your latest entry') + desc + ' is ' + money(z.amount) + (f.cats && f.cats.length === 1 ? '' : ' on ' + B(z.category)) + ', ' + (z.date ? 'on ' + nice(z.date) : 'in ' + kname(z.key)) + '.', { list: L }); }
  if (intent === 'list') return done('Here ' + (n === 1 ? 'is' : 'are') + ' ' + B(en(n)) + desc + ', adding up to ' + money(T) + '.', { list: f.limit ? E.slice(0, f.limit) : E });
  // total
  var rt = rank(groupBy(E, function (e) { return e.category; })), x = { list: E, closed: true };
  if (rt.length > 1) x.bars = rt.slice(0, 5);
  return done('You spent ' + money(T) + what(true) + (f.keys && f.keys.length === 1 && f.keys[0] === now ? time + ' so far' : every) + ', from ' + en(n) + '.' + (rt.length > 5 ? ' Your top five categories:' : ''), x);
}

/* ---------- window ---------- */
var CHIPS = ['Show all entries in petrol category', 'How much did I spend this month?', 'Which category is the highest?', 'Compare last month and this month'];
function open(H) {
  if (document.getElementById('askWin')) return;
  var esc = H.esc, D = null, ctx = {}, waiting = [], el = document.createElement('div'), closed = false;
  el.id = 'askWin'; el.className = 'ask'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Ask Hisaab');
  el.innerHTML = '<header><div class="ask-av">' + H.ic('spark') + '</div><div class="txt"><div class="title-m">Ask Hisaab</div><div class="body-s muted">Answers from your expense sheets only</div></div><button class="iconbtn rp on-surface" data-x aria-label="Close chat">' + H.ic('close') + '</button></header>' +
    '<div class="ask-log" data-log aria-live="polite"></div><form><input type="text" autocomplete="off" enterkeyhint="send" maxlength="200" placeholder="Ask about your expenses" aria-label="Your question"><button class="ask-send rp" aria-label="Send">' + H.ic('send') + '</button></form>';
  H.root.appendChild(el); H.fab.classList.add('gone');
  var log = el.querySelector('[data-log]'), inp = el.querySelector('input'), vv = window.visualViewport;
  function fit() { if (!vv) return; var kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop); el.style.bottom = kb > 80 ? kb + 8 + 'px' : ''; el.style.maxHeight = kb > 80 ? vv.height - 16 + 'px' : ''; log.scrollTop = log.scrollHeight; }
  if (vv) vv.addEventListener('resize', fit);
  // Closing ends the session: the conversation and the loaded data are dropped.
  function close() { if (closed) return; closed = true; if (vv) vv.removeEventListener('resize', fit); D = null; ctx = {}; H.fab.classList.remove('gone'); inp.blur(); el.classList.add('out'); setTimeout(function () { el.remove(); }, 200); window.HisaabAsk.close = null; }
  window.HisaabAsk.close = close;
  el.querySelector('[data-x]').onclick = close;
  function bubble(cls, html) { var b = document.createElement('div'); b.className = 'ask-m ' + cls; b.innerHTML = html; log.appendChild(b); return b; }
  function toView(b) { log.scrollTop = Math.min(log.scrollHeight, Math.max(0, b.offsetTop - 64)); }
  function chips() {
    var c = document.createElement('div'); c.className = 'ask-chips'; var cs = H.cats(), fuel = cs.some(function (x) { return window.HisaabDB.guessIcon(x) === 'fuel'; }); c.innerHTML = [fuel || !cs.length ? CHIPS[0] : 'Show all entries in ' + cs[0]].concat(CHIPS.slice(1)).map(function (t) { return '<button class="rp label-l">' + esc(t) + '</button>'; }).join('');
    Array.prototype.forEach.call(c.children, function (b) { b.onclick = function () { send(b.textContent); }; }); log.appendChild(c);
  }
  function rowsHtml(list, from, ranked) {
    return list.slice(from, from + 25).map(function (e, i) { return '<div class="ask-e"><div class="txt"><div class="body-m" translate="no">' + (ranked ? from + i + 1 + '. ' : '') + esc(e.comment || e.category) + '</div><div class="body-s muted">' + esc((e.comment ? e.category + ' · ' : '') + (e.date ? nice(e.date) : kname(e.key))) + '</div></div><div class="title-s num">' + H.money(e.amount) + '</div></div>'; }).join('');
  }
  function render(a) {
    var h = '<p>' + a.html + '</p>';
    if (a.bars && a.bars.length) {
      var mx = Math.max.apply(null, a.bars.map(function (b) { return b.value; })) || 1, hi = a.plain ? null : a.bars[0];
      h += '<div class="ins-bars">' + a.bars.map(function (b, i) { return '<div class="ins-bar' + (b === hi ? ' top' : '') + (i > 7 && a.bars.length > 9 ? ' hidden' : '') + '"><div class="body-m">' + esc(b.label) + '</div><div class="title-s num">' + H.money(b.value) + '</div><div class="ins-track"><i style="width:' + b.value / mx * 100 + '%"></i></div></div>'; }).join('') + '</div>' + (a.bars.length > 9 ? '<button type="button" class="textbtn rp label-l" data-bars>Show all ' + a.bars.length + '</button>' : '');
    }
    if (a.list && a.list.length) h += '<div data-list></div><button type="button" class="textbtn rp label-l" data-more></button>';
    if (a.note) h += '<p class="body-s muted">' + esc(a.note) + '</p>';
    var b = bubble('bot', h), ab = b.querySelector('[data-bars]');
    if (ab) ab.onclick = function () { Array.prototype.forEach.call(b.querySelectorAll('.ins-bar.hidden'), function (x) { x.classList.remove('hidden'); }); ab.remove(); };
    if (a.list && a.list.length) {
      var box = b.querySelector('[data-list]'), more = b.querySelector('[data-more]'), at = 0;
      var label = function () { var left = a.list.length - at; more.textContent = !at ? 'Show ' + (a.list.length === 1 ? 'the entry' : 'all ' + a.list.length + ' entries') : 'Show ' + Math.min(25, left) + ' more of ' + left; more.classList.toggle('hidden', !left); };
      var add = function () { box.insertAdjacentHTML('beforeend', rowsHtml(a.list, at, a.ranked)); at = Math.min(a.list.length, at + 25); label(); };
      more.onclick = add; if (a.closed) label(); else add();
    }
    requestAnimationFrame(function () { requestAnimationFrame(function () { b.classList.add('in'); }); });
    if (a.chips) chips();
    return b;
  }
  function reply(q, me) {
    var t = bubble('bot typing', '<i></i><i></i><i></i>'); log.scrollTop = log.scrollHeight;
    setTimeout(function () {
      if (closed) return; t.remove(); var a;
      try { a = answer(q, D, H, ctx); } catch (e) { a = { html: 'Sorry, I couldn’t work that one out. Try asking it another way.' }; }
      render(a); toView(me);
    }, 450);
  }
  function send(q) {
    q = q.trim(); if (!q) return; H.haptic(); inp.value = '';
    var me = bubble('me', esc(q)); log.scrollTop = log.scrollHeight;
    if (D) reply(q, me); else waiting.push([q, me]);
  }
  el.querySelector('form').onsubmit = function (e) { e.preventDefault(); send(inp.value); };
  bubble('bot', '<p>Hi! Ask me anything about the expenses in your sheets. This chat clears when you close it.</p>'); chips();
  function load() {
    var l = bubble('bot typing', '<i></i><i></i><i></i>');
    H.fetch().then(function (raw) {
      if (closed) return; l.remove(); D = prepare(raw, H.cats(), H.pending());
      waiting.splice(0).forEach(function (w) { reply(w[0], w[1]); });
    }).catch(function (e) {
      if (closed) return; l.remove();
      var b = bubble('bot', '<p>I couldn’t read your sheets: ' + esc(e.auth ? 'please sign in again.' : e.message) + '</p><button type="button" class="textbtn rp label-l">Try again</button>');
      b.querySelector('button').onclick = function () { b.remove(); load(); };
    });
  }
  load();
}
window.HisaabAsk = { open: open, close: null, prepare: prepare, answer: answer };
})();
