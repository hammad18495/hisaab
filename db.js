/* Hisaab — Google Sheets / Drive data layer (runs in the browser with the user's OAuth token) */
(function () {
'use strict';

var CFG = window.HISAAB_CONFIG;
var SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
var DRIVE = 'https://www.googleapis.com/drive/v3/files';
var SETTINGS_TAB = '_Hisaab', TRASH_TAB = '_HisaabTrash', TRASH_DAYS = 30;
var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
var DEFAULT_CATEGORIES = [
  ['Grocery', 'cart'], ['Bills', 'bills'], ['Medical', 'medical'], ['Fruits and Vegetables', 'fruit'], ['Milk/Yogurt', 'milk'],
  ['Food & Dining', 'food'], ['Kids', 'kids'], ['Clothing & Shopping', 'shirt'], ['Vehicle', 'car'], ['Fuel', 'fuel'],
  ['Rent', 'rent'], ['Loan', 'loan'], ['Miscellaneous', 'misc'], ['Other', 'other']
].map(function (c) { return { name: c[0], icon: c[1] }; });
var ICON_GUESS = [
  [/grocery/i, 'cart'], [/bill/i, 'bills'], [/medic/i, 'medical'], [/fruit|vegetable|chicken/i, 'fruit'],
  [/milk|yog/i, 'milk'], [/breakfast/i, 'breakfast'], [/wife/i, 'wife'], [/kid|abo\w*b\w*k|haana|child/i, 'kids'],
  [/\(food|food|dining/i, 'food'], [/cloth|shopping/i, 'shirt'], [/petrol|fuel/i, 'fuel'], [/vehicle|bike|car|wash|tuning/i, 'car'],
  [/loan/i, 'loan'], [/misc/i, 'misc'], [/qurbani/i, 'qurbani'], [/other/i, 'other'], [/rent/i, 'rent'], [/internet/i, 'internet'], [/fitness|gym/i, 'fitness']
];
function guessIcon(name) { for (var i = 0; i < ICON_GUESS.length; i++) if (ICON_GUESS[i][0].test(name)) return ICON_GUESS[i][1]; return 'tag'; }

/* ================= auth ================= */
var AUTH_KEY = 'hisaab.auth', PICK_KEY = 'hisaab.pick', FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
function getAuth() { try { return JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); } catch (e) { return null; } }
function setAuth(a) { try { if (a) localStorage.setItem(AUTH_KEY, JSON.stringify(a)); else localStorage.removeItem(AUTH_KEY); } catch (e) {} }
function tokenValid() { var a = getAuth(); return !!(a && a.token && a.exp > Date.now() + 60000); }

function login(opts) {
  opts = opts || {};
  var state = Math.random().toString(36).slice(2);
  try { sessionStorage.setItem('hisaab.oauthState', state); localStorage.setItem('hisaab.oauthState', state); } catch (e) {}
  var a = getAuth() || {};
  // No include_granted_scopes: older versions asked for all of Drive, and that must not come back with a new sign-in.
  var p = {
    client_id: CFG.clientId, redirect_uri: CFG.redirectUri, response_type: 'token',
    scope: CFG.scopes.join(' '), state: state
  };
  try { if (opts.pick) localStorage.setItem(PICK_KEY, JSON.stringify(opts.pick)); else localStorage.removeItem(PICK_KEY); } catch (e) {}
  if (opts.pick) { // Google's own file chooser, shown inside its consent page. It allows this one permission and nothing beside it.
    p.scope = FILE_SCOPE; p.prompt = 'consent'; p.trigger_onepick = 'true'; p.mimetypes = 'application/vnd.google-apps.spreadsheet';
    if (opts.pick.id) p.file_ids = opts.pick.id;
    if (a.email) p.login_hint = a.email;
  } else if (opts.silent) { p.prompt = 'none'; if (a.email) p.login_hint = a.email; }
  else p.prompt = opts.consent ? 'consent select_account' : 'select_account';
  var q = Object.keys(p).map(function (k) { return k + '=' + encodeURIComponent(p[k]); }).join('&');
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + q);
}
/** Sends the user to Google to choose a sheet. pick = {why: 'connect' | 'shared' | 'locked', id: only this file (optional)} */
function pickSheet(pick) { login({ pick: pick }); }
/** True for a sign-in from before 2.5, which could reach every file in Drive. */
function broadToken() { var a = getAuth(); return !!(a && (a.scopes || []).some(function (s) { return /auth\/(drive|spreadsheets)$/.test(s); })); }
/** Call once on page load. Returns {ok} | {error} | null (no oauth response in URL). After the chooser also {pick, picked: [ids]}. */
function handleRedirect() {
  // The chooser may answer after "?" or after "#".
  var raw = [location.hash.slice(1), location.search.slice(1)].filter(function (s) { return /(^|&)(access_token|error|picked_file_ids|code)=/.test(s) && /(^|&)state=/.test(s); }).join('&');
  if (!raw) return null;
  var h = {}; raw.split('&').forEach(function (kv) { var i = kv.indexOf('='); if (i > 0) h[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' ')); });
  history.replaceState(null, '', location.pathname);
  var pick = null; try { pick = JSON.parse(localStorage.getItem(PICK_KEY) || 'null'); localStorage.removeItem(PICK_KEY); } catch (e) {}
  var saved = null; try { saved = localStorage.getItem('hisaab.oauthState'); } catch (e) {}
  if (h.state && saved && h.state !== saved) return { error: 'state_mismatch' };
  if (h.error) return { error: h.error, pick: pick };
  if (pick) {
    var ids = (h.picked_file_ids || '').split(',').filter(Boolean);
    // The choice belongs to the Google account, not to this token: a sign-in that still works is kept.
    if (!(tokenValid() && !broadToken()) && h.access_token) {
      var b = getAuth() || {};
      b.token = h.access_token; b.exp = Date.now() + (Number(h.expires_in) || 3600) * 1000; b.scopes = [FILE_SCOPE]; b.check = 1; setAuth(b);
    }
    return { ok: true, missingScopes: [], pick: pick, picked: ids };
  }
  if (!h.access_token) return { error: 'no_token' };
  var granted = (h.scope || '').split(' ');
  var a = getAuth() || {};
  a.token = h.access_token; a.exp = Date.now() + (Number(h.expires_in) || 3600) * 1000; a.scopes = granted;
  setAuth(a);
  var missing = CFG.scopes.filter(function (s) { return /googleapis/.test(s) && granted.indexOf(s) < 0; });
  return { ok: true, missingScopes: missing };
}
/** Forgets the sign-in on this phone. Revoking it would also undo the choice of sheets, for all of the user's phones. */
function logout() { setAuth(null); }

/* ================= HTTP ================= */
function AuthError(msg) { var e = new Error(msg || 'Signed out'); e.auth = true; return e; }
function api(method, url, body, opts) {
  opts = opts || {};
  var a = getAuth();
  if (!a || !a.token) return Promise.reject(AuthError());
  if (a.exp < Date.now() + 30000) return Promise.reject(AuthError('Session expired'));
  var init = { method: method, headers: { Authorization: 'Bearer ' + a.token } };
  if (body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
  return fetch(url, init).then(function (r) {
    if (r.status === 401) throw AuthError('Session expired');
    return r.text().then(function (t) {
      var data = null; try { data = t ? JSON.parse(t) : {}; } catch (e) { data = { raw: t }; }
      if (!r.ok) {
        var msg = (data && data.error && (data.error.message || data.error)) || ('HTTP ' + r.status);
        var err = new Error(typeof msg === 'string' ? msg : JSON.stringify(msg)); err.status = r.status; err.reason = String((((data && data.error && data.error.errors) || [])[0] || {}).reason || ''); 
        // Google refuses to save to a full account with a bare "no permission": find out, and say it plainly
        if (method === 'GET' || r.status !== 403 || opts.plain) throw err;
        return (/storage/i.test(err.reason + err.message) ? Promise.resolve(true) : driveFull()).then(function (full) { if (full) { err.why = 'full'; err.message = FULL; } throw err; });
      }
      return data;
    });
  }, function () { var e = new Error('No internet connection'); e.offline = true; throw e; });
}
function qs(o) { return Object.keys(o).filter(function (k) { return o[k] != null; }).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(o[k]); }).join('&'); }
function a1(tab) { return "'" + String(tab).replace(/'/g, "''") + "'"; }

/* ================= helpers ================= */
function num(v) { if (typeof v === 'number') return v; var n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isNaN(n) ? null : n; }
function pad2(n) { return ('0' + n).slice(-2); }
function isoOf(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function serialToIso(s) { var d = new Date(Math.round((s - 25569) * 86400000)); return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate()); }
function monthKey(name) {
  var n = String(name).toLowerCase();
  var names = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'ju', 'aug', 'sep', 'oct', 'nov', 'dec'], mon = -1;
  for (var i = 0; i < names.length; i++) {
    if (i === 6) { if (/\bjul|\bjuy/.test(n)) { mon = 6; break; } continue; }
    if (new RegExp('\\b' + names[i]).test(n) || n.indexOf(names[i]) === 0) { mon = i; break; }
  }
  var y = n.match(/(20\d\d)/) ? Number(n.match(/(20\d\d)/)[1]) : (n.match(/(\d\d)\s*$/) ? 2000 + Number(n.match(/(\d\d)\s*$/)[1]) : 0);
  return (mon < 0 || !y) ? 0 : y * 100 + mon + 1;
}
function monthName(year, m) { return MONTHS[m - 1] + " '" + String(year).slice(-2); }
function parseTextDate(s, key) {
  var m = String(s).trim().match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
  if (!m) { var iso = String(s).trim().match(/^(\d{4})-(\d{2})-(\d{2})/); return iso ? iso[0] : null; }
  var a = +m[1], b = +m[2], y = +m[3]; if (y < 100) y += 2000;
  var dm = (b >= 1 && b <= 12 && a <= 31) ? [y, b, a] : null, md = (a >= 1 && a <= 12 && b <= 31) ? [y, a, b] : null;
  var pick = dm || md;
  if (dm && md && key) {
    var t = Math.floor(key / 100) * 12 + key % 100;
    if (Math.abs(md[0] * 12 + md[1] - t) < Math.abs(dm[0] * 12 + dm[1] - t)) pick = md;
  }
  return pick ? pick[0] + '-' + pad2(pick[1]) + '-' + pad2(pick[2]) : null;
}
/** Note on column A: "Added by Name <email>\n2026-10-08 14:05" */
function addedByNote(user, at) {
  var d = new Date();
  return 'Added by ' + (user && user.name || 'Someone') + ' <' + (user && user.email || '') + '>\n' + (at || isoOf(d) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes())) + '\n(via Hisaab)';
}
function parseAddedBy(note) {
  var m = /Added by (.*?) <([^>]*)>(?:\s*\n\s*(\d{4}-\d{2}-\d{2} \d{2}:\d{2}))?/.exec(note || '');
  return m ? { name: m[1], email: m[2], at: m[3] || '' } : null;
}
function headerRow(rows) { for (var r = 0; r < Math.min(rows.length, 15); r++) if (String((rows[r] || [])[0] || '').trim().toUpperCase() === 'DATE') return r; return -1; }
function cell(rows, r, c) { return ((rows[r] || [])[c]); }
function str(v) { return v == null ? '' : String(v).trim(); }

/* ================= user & sheet discovery ================= */
function me() {
  return api('GET', 'https://www.googleapis.com/oauth2/v3/userinfo').then(function (u) {
    var a = getAuth() || {}; a.email = u.email; a.name = u.name || u.email; a.picture = u.picture; setAuth(a);
    return { email: u.email, name: u.name || u.email, picture: u.picture };
  });
}
/** Whose sign-in this is, asked in the one way that also works with the chooser's token. */
function who() {
  return api('GET', 'https://www.googleapis.com/drive/v3/about?' + qs({ fields: 'user(displayName,emailAddress,photoLink)' })).then(function (r) {
    var u = r.user || {}; return { email: u.emailAddress, name: u.displayName || u.emailAddress, picture: u.photoLink };
  });
}
var FILE_FIELDS = 'id,name,owners(displayName,emailAddress,photoLink,me),capabilities(canEdit,canShare),sharingUser(displayName,emailAddress),sharedWithMeTime,modifiedTime,appProperties';
function findOwnSheet() {
  var q = "appProperties has { key='hisaab' and value='sheet' } and 'me' in owners and trashed=false";
  return api('GET', DRIVE + '?' + qs({ q: q, fields: 'files(' + FILE_FIELDS + ')', pageSize: 10, orderBy: 'modifiedTime desc' }))
    .then(function (r) { return (r.files || [])[0] || null; });
}
function fileInfo(id) { return api('GET', DRIVE + '/' + id + '?' + qs({ fields: FILE_FIELDS, supportsAllDrives: true })); }
function markSheet(id) {
  return api('PATCH', DRIVE + '/' + id + '?' + qs({ fields: 'id' }), { appProperties: { hisaab: 'sheet' }, description: 'Expenses sheet used by the Hisaab app (hisaab-app-sheet).' });
}
/** Shared sheets this user has already opened with Hisaab, on any phone. Google shows the app no others. */
function sharedWithMe() {
  // Two simple queries (Drive can't sort fullText queries), merged and sorted here.
  var base = "sharedWithMe = true and trashed = false and mimeType = 'application/vnd.google-apps.spreadsheet'";
  var q1 = base + " and appProperties has { key='hisaab' and value='sheet' }";
  var q2 = base + " and fullText contains 'hisaab-app-sheet'";
  function list(q) { return api('GET', DRIVE + '?' + qs({ q: q, fields: 'files(' + FILE_FIELDS + ')', pageSize: 50 })).then(function (r) { return r.files || []; }, function () { return []; }); }
  return Promise.all([list(q1), list(q2)]).then(function (res) {
    var seen = {}, out = [];
    res[0].concat(res[1]).forEach(function (f) { if (!seen[f.id]) { seen[f.id] = 1; out.push(f); } });
    out.sort(function (a, b) { return String(b.sharedWithMeTime || '').localeCompare(String(a.sharedWithMeTime || '')); });
    return out;
  });
}
function shareLink(id) { return CFG.redirectUri + '?sheet=' + id; }
/** Google's own email is left out: its "Open" button leads to the spreadsheet instead of Hisaab. People get the Hisaab link from the owner. */
function share(id, email, role, fromName) {
  var add = function (q) { return api('POST', DRIVE + '/' + id + '/permissions?' + qs(q), { type: 'user', role: role === 'edit' ? 'writer' : 'reader', emailAddress: email }); };
  return add({ sendNotificationEmail: false }).catch(function (e) {
    if (e.status !== 400) throw e;   // an address without a Google account: Google only accepts it with an email
    return add({ sendNotificationEmail: true, emailMessage: (fromName || 'Someone') + ' shared their expenses with you on Hisaab. Don’t use the Open button below. Copy this link into your browser and sign in with ' + email + ': ' + shareLink(id) });
  });
}
function listPermissions(id) {
  return api('GET', DRIVE + '/' + id + '/permissions?' + qs({ fields: 'permissions(id,emailAddress,displayName,role,type)' })).then(function (r) { return r.permissions || []; });
}
function removePermission(id, permId) { return api('DELETE', DRIVE + '/' + id + '/permissions/' + permId); }

/* ================= spreadsheet structure ================= */
function meta(id) {
  return api('GET', SHEETS + '/' + id + '?' + qs({ fields: 'developerMetadata(metadataId),properties(title,timeZone),sheets(properties(sheetId,title,index,hidden,gridProperties(rowCount,columnCount)))' }));
}
function readSettings(id, m) {
  var has = m.sheets.some(function (s) { return s.properties.title === SETTINGS_TAB; });
  if (!has) return Promise.resolve(null);
  return api('GET', SHEETS + '/' + id + '/values/' + encodeURIComponent(a1(SETTINGS_TAB) + '!A1:B40')).then(function (r) {
    var o = {}; (r.values || []).forEach(function (row) { if (row[0]) o[row[0]] = row[1]; });
    try { o.categories = JSON.parse(o.categories || '[]'); } catch (e) { o.categories = []; }
    return o;
  });
}
/** Categories and country in one read. */
function sheetSettings(id, t) {
  return readSettings(id, t.meta).then(function (s) {
    var country = s && s.country && s.currency ? { country: String(s.country), currency: String(s.currency) } : null;
    return (s && s.categories && s.categories.length ? Promise.resolve(s.categories) : getCategories(id, t)).then(function (cats) { return { cats: cats, country: country }; });
  });
}
/** Kept under the rows writeSettings() rewrites, so saving categories (also from older app versions) never removes it. */
function saveCountry(id, t, rec, user) {
  return ensureSettings(id, t, user).then(function () {
    return api('PUT', SHEETS + '/' + id + '/values/' + encodeURIComponent(a1(SETTINGS_TAB) + '!A8:B9') + '?valueInputOption=RAW', { values: [['country', rec.country], ['currency', rec.currency]] });
  });
}
function writeSettings(id, m, s) {
  var rows = [['key', 'value'], ['app', 'Hisaab'], ['version', '2'], ['owner_name', s.owner_name || ''], ['owner_email', s.owner_email || ''], ['categories', JSON.stringify(s.categories || [])],
    ['note', 'Used by the Hisaab app. Please do not edit.']];
  var has = m.sheets.some(function (x) { return x.properties.title === SETTINGS_TAB; });
  var p = has ? Promise.resolve() : api('POST', SHEETS + '/' + id + ':batchUpdate', { requests: [{ addSheet: { properties: { title: SETTINGS_TAB, hidden: m.sheets.length > 0 } } }] })
    .then(function (r) { m.sheets.push({ properties: r.replies[0].addSheet.properties }); });
  return p.then(function () {
    return api('PUT', SHEETS + '/' + id + '/values/' + encodeURIComponent(a1(SETTINGS_TAB) + '!A1:B7') + '?valueInputOption=RAW', { values: rows });
  });
}

/** Lists month tabs (DATE header) and summary tabs, newest month first. */
function tabs(id) {
  return meta(id).then(function (m) {
    var sheets = m.sheets.map(function (s) { return s.properties; }).filter(function (p) { return p.title !== SETTINGS_TAB && p.title !== TRASH_TAB; });
    if (!sheets.length) return { meta: m, months: [], summaries: [], current: null };
    var ranges = sheets.map(function (p) { return a1(p.title) + '!A1:F15'; });
    return api('GET', SHEETS + '/' + id + '/values:batchGet?' + ranges.map(function (r) { return 'ranges=' + encodeURIComponent(r); }).join('&') + '&valueRenderOption=UNFORMATTED_VALUE&majorDimension=ROWS')
      .then(function (res) {
        var months = [], summaries = [];
        res.valueRanges.forEach(function (vr, i) {
          var p = sheets[i], rows = vr.values || [];
          var info = { name: p.title, sheetId: p.sheetId, hidden: !!p.hidden, index: p.index, rowCount: p.gridProperties.rowCount };
          var h = headerRow(rows);
          if (h >= 0) {
            info.header = h; info.key = monthKey(p.title);
            for (var r = 0; r < Math.min(4, rows.length); r++) {
              var lab = str(cell(rows, r, 0)).toLowerCase(), v = num(cell(rows, r, 1));
              if (v === null) continue;
              if (/income/.test(lab)) info.income = v; else if (/expense/.test(lab)) info.expenses = v; else if (/hand|balance/.test(lab)) info.inHand = v;
            }
            months.push(info);
          } else if (rows.some(function (row) { return /category expenses review/i.test((row || []).join(' ')); })) summaries.push(info);
        });
        months.sort(function (x, y) { return ((y.key || 0) - (x.key || 0)) || (x.index - y.index); });
        var cur = months.filter(function (t) { return t.key; })[0] || months[0] || null;
        return { meta: m, months: months, summaries: summaries, current: cur ? cur.name : null };
      });
  });
}

// Extra income block under the category table (older sheets call it "Expense claims"). Its total is added to "In hand".
var OTHER_INCOME = 'Other income', OTHER_INCOME_RE = /claim|^other income$/i;
/** Full data for one month (or summary) tab. */
function month(id, tab) {
  var range = encodeURIComponent(a1(tab.name) + '!A1:F' + Math.max(tab.rowCount || 200, 20));
  return Promise.all([
    api('GET', SHEETS + '/' + id + '/values/' + range + '?valueRenderOption=UNFORMATTED_VALUE'),
    api('GET', SHEETS + '/' + id + '/values/' + range + '?valueRenderOption=FORMATTED_VALUE'),
    api('GET', SHEETS + '/' + id + '?' + qs({ ranges: a1(tab.name) + '!A1:A' + Math.max(tab.rowCount || 200, 20), fields: 'sheets(data(startRow,rowData(values(note))))' })).catch(function () { return null; })
  ]).then(function (res) {
    var values = res[0].values || [], shown = res[1].values || [];
    var notes = [];
    try { var gd = res[2].sheets[0].data[0], st = gd.startRow || 0; (gd.rowData || []).forEach(function (rd, i) { notes[st + i] = rd && rd.values && rd.values[0] && rd.values[0].note || ''; }); } catch (e) {}
    var n = Math.max(values.length, shown.length), key = monthKey(tab.name);
    var summary = [];
    for (var r = 0; r < Math.min(4, n); r++) {
      var label = str(cell(shown, r, 0)), v = num(cell(values, r, 1));
      if (label && v !== null) summary.push({ label: label, value: v, row: r + 1 });
    }
    var entries = [], h = headerRow(shown), lastDate = '';
    if (h >= 0) {
      for (r = h + 1; r < n; r++) {
        var d = cell(values, r, 0), amt = num(cell(values, r, 2)), cat = str(cell(values, r, 1));
        if (amt === null && !cat) continue;
        if (/^#(REF|N\/A|ERROR|VALUE)/.test(str(cell(shown, r, 0)))) continue;
        var date = '';
        if (typeof d === 'number' && d > 36000) date = serialToIso(d);
        else if (typeof d === 'string' && d.trim()) date = parseTextDate(d, key) || '';
        if (date) lastDate = date; else date = lastDate;
        entries.push({ row: r + 1, date: date, category: cat, amount: amt || 0, comment: str(cell(values, r, 3)), addedBy: parseAddedBy(notes[r]), ref: refOf(notes[r]) });
      }
    }
    var categories = [], totals = [], sections = [], catHeader = -1, end = -1;
    for (r = 0; r < n; r++) if (/^category$/i.test(str(cell(shown, r, 4)))) { catHeader = r; break; }
    if (catHeader >= 0) {
      end = catHeader;
      for (r = catHeader + 1; r < n; r++) {
        var lab = str(cell(shown, r, 4));
        if (!lab) break;
        var item = { label: lab, value: num(cell(values, r, 5)) || 0, row: r + 1 };
        if (/^(total|difference)/i.test(lab)) totals.push(item); else categories.push(item);
        end = r;
      }
      for (r = end + 1; r < n; r++) {
        var tl = str(cell(shown, r, 4));
        if (/^(total|difference)/i.test(tl) && !totals.some(function (t) { return t.label === tl; })) totals.push({ label: tl, value: num(cell(values, r, 5)) || 0 });
      }
      for (r = end + 1; r < n; r++) {
        var sl = str(cell(shown, r, 4));
        if (!OTHER_INCOME_RE.test(sl)) continue;
        var sec = { title: OTHER_INCOME, total: num(cell(values, r, 5)), items: [] };
        if (sec.total === null) sec.total = num(cell(values, r + 1, 5));
        var blanks = 0, k;
        for (k = r + 1; k < n && blanks < 2; k++) {
          var il = str(cell(shown, k, 4));
          if (!il) { blanks++; continue; }
          blanks = 0; sec.items.push({ label: il, value: num(cell(values, k, 5)) || 0, row: k + 1 });
        }
        sections.push(sec); r = k;
      }
    }
    return {
      tab: tab.name, key: key, isSummary: h < 0, header: h, catHeader: catHeader, catEnd: end,
      summary: summary, entries: entries, categories: categories, totals: totals, sections: sections, fetchedAt: Date.now()
    };
  });
}

/** Every daily entry from every month tab, in one request. */
function allEntries(id, t) {
  var ms = t.months;
  if (!ms.length) return Promise.resolve({ tabs: [], unread: [] });
  return api('GET', SHEETS + '/' + id + '/values:batchGet?' + ms.map(function (m) { return 'ranges=' + encodeURIComponent(a1(m.name) + '!A1:F' + Math.max(m.rowCount || 200, 20)); }).join('&') + '&valueRenderOption=UNFORMATTED_VALUE').then(function (res) {
    var unread = [];
    var out = res.valueRanges.map(function (vr, i) {
      var rows = vr.values || [], m = ms[i], h = m.header, head = rows[h] || [], list = [], years = {}, broken = false, key = m.key, inHand = null, income = null, incomeLabel = 'Income', r;
      var com = 3; for (r = 3; r < 5; r++) if (/comment/i.test(str(head[r]))) com = r;
      for (r = h + 1; r < rows.length; r++) {
        var amt = num(cell(rows, r, 2)), cat = str(cell(rows, r, 1)), d = cell(rows, r, 0);
        if (/^#(REF|N\/A|ERROR|VALUE)/.test(str(d))) broken = true;
        if (!amt || /^#(REF|N\/A|ERROR|VALUE)/.test(cat)) continue;
        list.push({ category: cat, amount: amt, comment: com === 3 && /category/i.test(str(head[3])) ? '' : str(cell(rows, r, com)), raw: d, row: r + 1 });
        var y = typeof d === 'number' && d > 36000 ? serialToIso(d).slice(0, 4) : (str(d).match(/(20\d\d)$/) || [])[1];
        if (y) years[y] = (years[y] || 0) + 1;
      }
      if (!key && list.length) { // e.g. "Medical March": month from the name, year from its dates
        var yr = Object.keys(years).sort(function (a, b) { return years[b] - years[a]; })[0];
        key = yr ? monthKey(m.name + ' ' + yr) : 0;
        if (!key) unread.push(m.name);
      }
      list.forEach(function (e) { e.date = entryDate(e.raw, key); delete e.raw; });
      for (r = 0; r < Math.min(4, rows.length); r++) if (/hand|balance/i.test(str(cell(rows, r, 0)))) inHand = num(cell(rows, r, 1));
        else if (/income|salary/i.test(str(cell(rows, r, 0)))) { income = num(cell(rows, r, 1)); incomeLabel = str(cell(rows, r, 0)); }
      var b = otherIncomeBlock(rows), others = [];
      if (b) for (r = b.first; r < b.end; r++) if (str(cell(rows, r, 4)) && num(cell(rows, r, 5))) others.push({ label: str(cell(rows, r, 4)), value: num(cell(rows, r, 5)) });
      if (broken && !list.length) unread.push(m.name);
      return { name: m.name, key: key, inHand: inHand, income: income, incomeLabel: incomeLabel, others: others, entries: list };
    });
    return { tabs: out, unread: unread };
  });
}
/** A date only if it fits its month (older sheets mix up day and month); otherwise ''. */
function entryDate(d, key) {
  if (!key) return '';
  var y = Math.floor(key / 100), m = key % 100, iso = '';
  if (typeof d === 'number' && d >= 1 && d <= 31) return Math.floor(d) <= new Date(y, m, 0).getDate() ? y + '-' + pad2(m) + '-' + pad2(Math.floor(d)) : '';
  if (typeof d === 'number' && d > 36000) iso = serialToIso(d); else if (typeof d === 'string' && d.trim()) iso = parseTextDate(d, key) || '';
  if (!iso) return '';
  var p = iso.split('-').map(Number), off = function (a, b) { return Math.abs(a * 12 + b - y * 12 - m); };
  if (off(p[0], p[1]) === 0) return iso;
  if (p[2] === m && p[0] === y) return y + '-' + pad2(m) + '-' + pad2(p[1]);
  return off(p[0], p[1]) === 1 ? iso : '';
}

/* ================= writes ================= */
/** A date cell: a real date when the text is yyyy-mm-dd, plain text otherwise. */
function dateCell(iso) {
  var p = str(iso).split('-').map(Number);
  return p.length === 3 && p.every(function (n) { return n > 0; }) ? { userEnteredValue: { numberValue: Math.round(Date.UTC(p[0], p[1] - 1, p[2]) / 864e5) + 25569 }, userEnteredFormat: { numberFormat: { type: 'DATE', pattern: 'm/d/yyyy' } } } : textCell(iso);
}
function refLine(ref) { return ref ? '\nref ' + ref : ''; }
function refOf(note) { var m = /\nref (\S+)/.exec(note || ''); return m ? m[1] : ''; }
/* ---------- saving when several phones use the same sheet ----------
   Every save carries the next number of a hidden counter in the sheet (developer metadata, no cells). Google refuses a
   number that is already taken, and then nothing of that save is written. So if another phone saved after this one read
   the sheet, this one reads again and retries, and never writes on top of the other entry. */
var SEQ = 770000000, SEQ_KEEP = 30;
function seqOf(r) { return (r.developerMetadata || []).reduce(function (a, m) { var n = m.metadataId - SEQ; return n > a && n < 1e7 ? n : a; }, 0); }
function save(id, seq, reqs) {
  var head = [{ createDeveloperMetadata: { developerMetadata: { metadataId: SEQ + seq + 1, metadataKey: 'hisaab-save', metadataValue: String(seq + 1), location: { spreadsheet: true }, visibility: 'DOCUMENT' } } }];
  if (seq >= SEQ_KEEP) head.push({ deleteDeveloperMetadata: { dataFilter: { developerMetadataLookup: { metadataId: SEQ + seq + 1 - SEQ_KEEP } } } });
  return api('POST', SHEETS + '/' + id + ':batchUpdate', { requests: head.concat(reqs) }).catch(function (e) {
    if (e.status === 400 && /metadata.*already exists/i.test(e.message)) e.clash = true;
    throw e;
  });
}
/** Runs work() (read, then save) again whenever another phone saved in between. */
function retry(work, n) {
  n = n || 1;
  return work().catch(function (e) {
    if (!e.clash) throw e;
    if (n >= 8) throw new Error('Someone else is saving at the same time. Please try again.');
    return new Promise(function (ok) { setTimeout(ok, 80 * n + Math.random() * 250); }).then(function () { return retry(work, n + 1); });
  });
}
/** The entry rows (A:D) of a month tab, with their notes, and the save counter as it was when they were read. */
function readRows(id, tab) {
  var first = (tab.header >= 0 ? tab.header : 5) + 2; // open-ended, in case another phone made the tab longer
  return api('GET', SHEETS + '/' + id + '?' + qs({ ranges: a1(tab.name) + '!A' + first + ':D', fields: 'developerMetadata(metadataId),sheets(data(startRow,rowData(values(note,effectiveValue))))' })).then(function (r) {
    var gd = ((r.sheets || [])[0] || {}).data, d = gd && gd[0] || {}, st = d.startRow || first - 1, out = { seq: seqOf(r), rows: [], last: first - 1 };
    (d.rowData || []).forEach(function (rd, i) {
      var c = rd && rd.values || [], v = [0, 1, 2, 3].map(function (k) { var x = c[k] && c[k].effectiveValue || {}; return x.numberValue != null ? x.numberValue : x.stringValue != null ? x.stringValue : x.boolValue != null ? x.boolValue : x.errorValue ? '#ERROR' : ''; });
      var row = st + i + 1;
      if (v.some(function (x) { return x !== ''; })) out.last = row;
      out.rows.push({ row: row, v: v, ref: refOf(c[0] && c[0].note) });
    });
    return out;
  });
}
/** Where an entry is now. It may have moved up or down since this phone last looked. */
function findRow(snap, e) {
  var same = snap.rows.filter(function (x) { return str(x.v[1]) === str(e.category) && (num(x.v[2]) || 0) === (num(e.amount) || 0) && str(x.v[3]) === str(e.comment); });
  var ref = e.ref || (e.local && e.id) || '';
  var hit = ref ? same.filter(function (x) { return x.ref === ref; })[0] : same.filter(function (x) { return x.row === e.row; })[0];
  if (!hit) throw new Error('This entry changed in the sheet. Refresh and try again.');
  return hit.row;
}
/** Requests that put an entry in a row. */
function entryCells(tab, row, e, note) {
  var a = dateCell(e.date), f = 'userEnteredValue,userEnteredFormat.numberFormat';
  if (note) { a.note = note; f += ',note'; }
  return [
    { updateCells: { range: gr(tab.sheetId, row - 1, row, 0, 1), rows: [{ values: [a] }], fields: f } },
    { updateCells: { range: gr(tab.sheetId, row - 1, row, 1, 4), rows: [{ values: [textCell(e.category), { userEnteredValue: { numberValue: Number(e.amount) } }, textCell(e.comment)] }], fields: 'userEnteredValue' } }
  ];
}
/** The same, in the first free row under the last entry. */
function appendCells(tab, snap, e, note) {
  var row = snap.last + 1, grow = row > (tab.rowCount || 1000);
  return { row: row, reqs: (grow ? [{ appendDimension: { sheetId: tab.sheetId, dimension: 'ROWS', length: 50 } }] : []).concat(entryCells(tab, row, e, note)), done: function () { if (grow) tab.rowCount = (tab.rowCount || 0) + 50; } };
}
function cutRow(tab, row) { return { deleteRange: { range: gr(tab.sheetId, row - 1, row, 0, 4), shiftDimension: 'ROWS' } }; }
/**
 * Add an entry under the last one in A:D. The values and the "Added by" note (with the entry's own ref) are written
 * in one request. If the reply gets lost and the app sends the entry again, its ref is already there, so it isn't added twice.
 */
function addEntry(id, tab, e) {
  return retry(function () {
    return readRows(id, tab).then(function (snap) {
      var there = e.id && snap.rows.filter(function (x) { return x.ref === e.id; })[0];
      if (there) return { row: there.row, already: true };
      var p = appendCells(tab, snap, e, e.by ? addedByNote(e.by) + refLine(e.id) : '');
      return save(id, snap.seq, p.reqs).then(function () { p.done(); return { row: p.row }; });
    });
  });
}
function deleteEntry(id, tab, e) {
  return retry(function () { return readRows(id, tab).then(function (snap) { return save(id, snap.seq, [cutRow(tab, findRow(snap, e))]); }); });
}
/* ---------- trash ----------
   A hidden tab in the same Google Sheet, so everyone the sheet is shared with sees the same trash. */
var TRASH_HEAD = ['Deleted at', 'Deleted by', 'Deleted by email', 'Month tab', 'Tab id', 'Date', 'Category', 'Amount', 'Comments', 'Added by', 'Added by email', 'Added at', 'Id'];
function trashTab(id) {
  return meta(id).then(function (m) {
    var s = m.sheets.filter(function (x) { return x.properties.title === TRASH_TAB; })[0];
    return s ? Object.assign({ seq: seqOf(m) }, s.properties) : null;
  });
}
function textCell(v) { return { userEnteredValue: { stringValue: String(v == null ? '' : v) } }; }
function ensureTrash(id) {
  return trashTab(id).then(function (p) {
    if (p) return p;
    return api('POST', SHEETS + '/' + id + ':batchUpdate', { requests: [{ addSheet: { properties: { title: TRASH_TAB, hidden: true, gridProperties: { rowCount: 100, columnCount: TRASH_HEAD.length } } } }] }).then(function (r) {
      var np = r.replies[0].addSheet.properties;
      return api('POST', SHEETS + '/' + id + ':batchUpdate', { requests: [{ updateCells: { range: gr(np.sheetId, 0, 1, 0, TRASH_HEAD.length), rows: [{ values: TRASH_HEAD.map(textCell) }], fields: 'userEnteredValue' } }] }).then(function () { return np; });
    }, function (err) {
      if (err.auth || err.offline) throw err;
      return trashTab(id).then(function (p2) { if (p2) return p2; throw err; }); // someone else created it at the same moment
    });
  });
}
/** Delete an entry and put it in the trash. Both happen in one request, so an entry can't be lost or doubled. */
function trashEntry(id, tab, e, user) {
  var tid = 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), by = e.addedBy || {};
  return ensureTrash(id).then(function (tr) {
    return retry(function () {
      return readRows(id, tab).then(function (snap) {
        var row = findRow(snap, e);
        var c = [new Date().toISOString(), user && user.name, user && user.email, tab.name, String(tab.sheetId), e.date, e.category, null, e.comment, by.name, by.email, by.at, tid].map(textCell);
        c[7] = { userEnteredValue: { numberValue: Number(e.amount) } };
        return save(id, snap.seq, [{ appendCells: { sheetId: tr.sheetId, rows: [{ values: c }], fields: 'userEnteredValue' } }, cutRow(tab, row)]);
      });
    });
  }).then(function () { return tid; });
}
function readTrash(id) {
  return trashTab(id).then(function (p) {
    if (!p) return { tab: null, items: [] };
    return api('GET', SHEETS + '/' + id + '/values/' + encodeURIComponent(a1(TRASH_TAB) + '!A2:M') + '?valueRenderOption=UNFORMATTED_VALUE').then(function (r) {
      var now = Date.now(), items = [];
      (r.values || []).forEach(function (v, i) {
        var at = Date.parse(str(v[0])); if (!str(v[12]) || isNaN(at)) return;
        items.push({ id: str(v[12]), at: at, daysLeft: Math.ceil((at + TRASH_DAYS * 864e5 - now) / 864e5), row: i + 1, by: { name: str(v[1]), email: str(v[2]) }, tab: str(v[3]), tabId: str(v[4]), date: str(v[5]), category: str(v[6]), amount: num(v[7]) || 0, comment: str(v[8]), addedBy: str(v[9]) || str(v[10]) ? { name: str(v[9]), email: str(v[10]), at: str(v[11]) } : null });
      });
      return { tab: p, items: items };
    });
  });
}
function dropRows(sheetId, items) {
  return items.map(function (x) { return x.row; }).sort(function (a, b) { return b - a; }).map(function (r) { return { deleteDimension: { range: { sheetId: sheetId, dimension: 'ROWS', startIndex: r, endIndex: r + 1 } } }; });
}
/** The trash without anything older than 30 days. canClean: also remove those rows from the sheet for good. */
function listTrash(id, canClean) {
  return readTrash(id).then(function (t) {
    var old = t.items.filter(function (x) { return x.daysLeft <= 0; }), keep = t.items.filter(function (x) { return x.daysLeft > 0; }).sort(function (a, b) { return b.at - a.at; });
    if (!old.length || !canClean) return keep;
    // if another phone saved at the same moment, the next clean-up takes them
    return save(id, t.tab.seq, dropRows(t.tab.sheetId, old)).then(function () { return keep; }, function (e) { if (e.auth) throw e; return keep; });
  });
}
/** ids: trash ids to delete for good, or null for everything. */
function deleteTrash(id, ids) {
  return retry(function () {
    return readTrash(id).then(function (t) {
      var go = t.items.filter(function (x) { return !ids || ids.indexOf(x.id) >= 0; });
      if (go.length) return save(id, t.tab.seq, dropRows(t.tab.sheetId, go));
    });
  });
}
/** Put a trashed entry back in its month (as category, if given) and take it out of the trash, in one request. */
function restoreTrash(id, t, trashId, category) {
  return retry(function () {
    return readTrash(id).then(function (tr) {
      var x = tr.items.filter(function (i) { return i.id === trashId; })[0];
      if (!x) throw new Error('This entry is no longer in the trash. Someone may have restored or deleted it.');
      var tab = t.months.filter(function (m) { return String(m.sheetId) === x.tabId; })[0] || t.months.filter(function (m) { return m.name === x.tab; })[0];
      if (!tab) throw new Error('The month “' + x.tab + '” is no longer in your sheet, so this entry can’t go back');
      return readRows(id, tab).then(function (snap) {
        // the counter from the first read, so a change to the trash in between is noticed too
        var p = appendCells(tab, snap, { date: x.date, category: category || x.category, amount: x.amount, comment: x.comment }, x.addedBy ? addedByNote(x.addedBy, x.addedBy.at) : '');
        return save(id, tr.tab.seq, p.reqs.concat(dropRows(tr.tab.sheetId, [x]))).then(function () { p.done(); return tab.name; });
      });
    });
  });
}
/** Edit an entry in place (same month tab). Checks the row still holds the original entry first. */
function updateEntry(id, tab, e, next, user) {
  var d = new Date();
  var edited = 'Edited by ' + (user && user.name || 'Someone') + ' <' + (user && user.email || '') + '>\n' + isoOf(d) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  var note = e.addedBy ? 'Added by ' + (e.addedBy.name || '') + ' <' + (e.addedBy.email || '') + '>\n' + (e.addedBy.at ? e.addedBy.at + '\n' : '') + '(via Hisaab)\n' + edited : edited + '\n(via Hisaab)';
  note += refLine(e.ref || (e.local && e.id));
  return retry(function () {
    return readRows(id, tab).then(function (snap) { var row = findRow(snap, e); return save(id, snap.seq, entryCells(tab, row, next, note)).then(function () { return { row: row }; }); });
  });
}
/** Move an entry to another month tab. Both sides happen in one request, so it can't be lost or doubled. */
function moveEntry(id, fromTab, toTab, e, next) {
  return retry(function () {
    return readRows(id, fromTab).then(function (from) {
      var row = findRow(from, e);
      return readRows(id, toTab).then(function (to) {
        var by = e.addedBy || next.by, p = appendCells(toTab, to, next, by ? addedByNote(by) + refLine(e.ref || (e.local && e.id)) : '');
        return save(id, from.seq, p.reqs.concat([cutRow(fromTab, row)])).then(function () { p.done(); return { row: p.row }; });
      });
    });
  });
}
function setIncome(id, tab, value) {
  return api('PUT', SHEETS + '/' + id + '/values/' + encodeURIComponent(a1(tab.name) + '!B1') + '?valueInputOption=USER_ENTERED', { values: [[Number(value)]] });
}

/* ---------- other income ---------- */
/** Reads the block's position. rows = columns A:F as formulas. */
function otherIncomeBlock(rows) {
  var cat = -1, r;
  for (r = 0; r < rows.length; r++) if (/^category$/i.test(str(cell(rows, r, 4)))) { cat = r; break; }
  if (cat < 0) return null;
  for (r = cat + 1; r < rows.length && str(cell(rows, r, 4)); r++); // skip the category table itself
  for (; r < rows.length; r++) if (OTHER_INCOME_RE.test(str(cell(rows, r, 4)))) break;
  if (r >= rows.length) return null;
  // the total sits beside the title, or one row below it (next to "Amount")
  var total = /^=/.test(str(cell(rows, r, 5))) || num(cell(rows, r, 5)) !== null ? r : r + 1;
  var m = str(cell(rows, total, 5)).match(/F\$?(\d+):F\$?(\d+)/i), first = total + 1, end = m ? Number(m[2]) : first + 10;
  for (var k = first, blanks = 0; k < rows.length && blanks < 2; k++) {
    if (str(cell(rows, k, 4)) || str(cell(rows, k, 5))) { blanks = 0; end = Math.max(end, k + 1); } else blanks++;
  }
  return { title: r, total: total, first: first, end: end }; // 0-based rows, end exclusive
}
function sheetFormulas(id, tab) {
  return api('GET', SHEETS + '/' + id + '/values/' + encodeURIComponent(a1(tab.name) + '!A1:F' + Math.max(tab.rowCount || 200, 20)) + '?valueRenderOption=FORMULA').then(function (r) { return r.values || []; });
}
function put(sheetId, row, col, v) {
  var ev = typeof v === 'number' ? { numberValue: v } : /^=/.test(v) ? { formulaValue: v } : { stringValue: v };
  return { updateCells: { range: gr(sheetId, row, row + 1, col, col + 1), rows: [{ values: [{ userEnteredValue: ev }] }], fields: 'userEnteredValue' } };
}
/** Add income from another source to a month; creates the block (and counts it in "In hand") if the tab has none. */
function addOtherIncome(id, tab, source, amount) {
  source = str(source).replace(/^[=\s]+/, '');
  return sheetFormulas(id, tab).then(function (rows) {
    var b = otherIncomeBlock(rows), reqs = [], sid = tab.sheetId, r;
    if (b) {
      for (r = b.first; r < rows.length && (str(cell(rows, r, 4)) || str(cell(rows, r, 5))); r++);
      reqs.push(put(sid, b.title, 4, OTHER_INCOME));
      if (r >= b.end) reqs.push(put(sid, b.total, 5, '=SUM(F' + (b.first + 1) + ':F' + (r + 1) + ')'));
    } else {
      var last = -1, head = -1, hand = -1;
      rows.forEach(function (row, i) {
        if (str(cell(rows, i, 4)) || str(cell(rows, i, 5))) last = i;
        if (head < 0 && /^category$/i.test(str(cell(rows, i, 4)))) head = i;
        if (i < 4 && hand < 0 && /hand|balance/i.test(str(cell(rows, i, 0)))) hand = i;
      });
      var hf = hand >= 0 ? str(cell(rows, hand, 1)) : '';
      if (head < 0 || !/^=/.test(hf)) throw new Error('This sheet has a different layout, so other income can’t be added');
      var title = last + 2; r = title + 2;
      reqs.push({ copyPaste: { source: gr(sid, head, head + 1, 4, 6), destination: gr(sid, title, title + 1, 4, 6), pasteType: 'PASTE_FORMAT' } });
      reqs.push({ copyPaste: { source: gr(sid, head + 1, head + 2, 4, 6), destination: gr(sid, title + 1, title + 12, 4, 6), pasteType: 'PASTE_FORMAT' } });
      reqs.push(put(sid, title, 4, OTHER_INCOME), put(sid, title, 5, 'Amount'), put(sid, title + 1, 5, '=SUM(F' + (title + 3) + ':F' + (title + 12) + ')'));
      reqs.push(put(sid, hand, 1, '=(' + hf.slice(1) + ')+F' + (title + 2)));
    }
    reqs.push(put(sid, r, 4, source), put(sid, r, 5, Number(amount)));
    return api('POST', SHEETS + '/' + id + ':batchUpdate', { requests: reqs });
  });
}
function removeOtherIncome(id, tab, item) {
  return sheetFormulas(id, tab).then(function (rows) {
    var b = otherIncomeBlock(rows), r = item.row - 1;
    if (!b || r < b.first || r >= b.end || str(cell(rows, r, 4)) !== item.label) throw new Error('This changed in the sheet. Refresh and try again.');
    // close the gap by moving the rows below up, so the total's range keeps its size
    var reqs = [];
    for (var k = r; k < b.end; k++) [4, 5].forEach(function (c) {
      var v = k + 1 < b.end ? cell(rows, k + 1, c) : '';
      reqs.push(v === '' || v == null ? { updateCells: { range: gr(tab.sheetId, k, k + 1, c, c + 1), fields: 'userEnteredValue' } } : put(tab.sheetId, k, c, v));
    });
    return api('POST', SHEETS + '/' + id + ':batchUpdate', { requests: reqs });
  });
}

/* ---------- month creation ---------- */
var BLACK = { red: 0, green: 0, blue: 0 }, WHITE = { red: 1, green: 1, blue: 1 }, YELLOW = { red: 1, green: 1, blue: 0 }, PINK = { red: 0.96, green: 0.8, blue: 0.8 };
function gr(sheetId, r1, r2, c1, c2) { return { sheetId: sheetId, startRowIndex: r1, endRowIndex: r2, startColumnIndex: c1, endColumnIndex: c2 }; }
function fmt(range, f, fields) { return { repeatCell: { range: range, cell: { userEnteredFormat: f }, fields: 'userEnteredFormat(' + fields + ')' } }; }
var BORDER = { style: 'SOLID', color: BLACK };
function borders(range) { return { updateBorders: { range: range, top: BORDER, bottom: BORDER, left: BORDER, right: BORDER, innerHorizontal: BORDER, innerVertical: BORDER } }; }

function freshMonthRequests(sheetId, categories, income) {
  var rows = 200, firstData = 7, catStart = 8;
  var reqs = [];
  var head = { backgroundColor: BLACK, textFormat: { foregroundColor: WHITE, bold: true }, horizontalAlignment: 'CENTER' };
  reqs.push(fmt(gr(sheetId, 0, 3, 0, 1), head, 'backgroundColor,textFormat,horizontalAlignment'));
  reqs.push(fmt(gr(sheetId, 0, 3, 1, 2), { horizontalAlignment: 'CENTER' }, 'horizontalAlignment'));
  reqs.push(borders(gr(sheetId, 0, 3, 0, 2)));
  reqs.push({ mergeCells: { range: gr(sheetId, 4, 5, 0, 4), mergeType: 'MERGE_ALL' } });
  reqs.push(fmt(gr(sheetId, 4, 6, 0, 4), head, 'backgroundColor,textFormat,horizontalAlignment'));
  reqs.push(fmt(gr(sheetId, 6, rows, 0, 3), { horizontalAlignment: 'CENTER' }, 'horizontalAlignment'));
  reqs.push(fmt(gr(sheetId, 6, rows, 0, 1), { numberFormat: { type: 'DATE', pattern: 'm/d/yyyy' } }, 'numberFormat'));
  reqs.push(fmt(gr(sheetId, 5, rows, 3, 4), { backgroundColor: YELLOW, horizontalAlignment: 'CENTER' }, 'backgroundColor,horizontalAlignment'));
  reqs.push(fmt(gr(sheetId, 5, 6, 3, 4), head, 'backgroundColor,textFormat,horizontalAlignment'));
  reqs.push(borders(gr(sheetId, 5, rows, 0, 4)));
  reqs.push({ mergeCells: { range: gr(sheetId, 5, 6, 4, 6), mergeType: 'MERGE_ALL' } });
  reqs.push(fmt(gr(sheetId, 5, 7, 4, 6), head, 'backgroundColor,textFormat,horizontalAlignment'));
  reqs.push(fmt(gr(sheetId, 7, 7 + categories.length, 4, 6), { horizontalAlignment: 'CENTER' }, 'horizontalAlignment'));
  reqs.push(borders(gr(sheetId, 7, 7 + Math.max(categories.length, 1), 4, 6)));
  reqs.push({ updateDimensionProperties: { range: { sheetId: sheetId, dimension: 'COLUMNS', startIndex: 0, endIndex: 6 }, properties: { pixelSize: 150 }, fields: 'pixelSize' } });
  reqs.push({ updateDimensionProperties: { range: { sheetId: sheetId, dimension: 'COLUMNS', startIndex: 1, endIndex: 2 }, properties: { pixelSize: 230 }, fields: 'pixelSize' } });
  reqs.push({ updateDimensionProperties: { range: { sheetId: sheetId, dimension: 'COLUMNS', startIndex: 3, endIndex: 5 }, properties: { pixelSize: 220 }, fields: 'pixelSize' } });
  var data = [
    { range: 'A1:B3', values: [['Income', income || 0], ['Expenses', '=SUM(C' + firstData + ':C)'], ['In hand', '=B1-B2']] },
    { range: 'A5', values: [['Daily expenses review']] },
    { range: 'A6:D6', values: [['DATE', 'Category', 'Expense', 'Comments']] },
    { range: 'E6', values: [['Category expenses review']] },
    { range: 'E7:F7', values: [['Category', 'Expense']] }
  ];
  if (categories.length) data.push({ range: 'E' + catStart + ':F' + (catStart + categories.length - 1), values: categories.map(function (c, i) { return [c.name, '=SUMIF($B$' + firstData + ':$B,E' + (catStart + i) + ',$C$' + firstData + ':$C)']; }) });
  return { requests: reqs, data: data };
}

/** An empty file in the user's Drive. Google answers a full Drive with a bare "no permission", so a refusal is tried once more
    through Drive itself, and then explained: e.why is 'full' (no storage left), 'scope' (Drive access not allowed) or 'refused'. */
function createFile(title) {
  return api('POST', SHEETS, { properties: { title: title }, sheets: [{ properties: { title: SETTINGS_TAB } }] }).then(function (s) { return s.spreadsheetId; }, function (e) {
    if (e.status !== 403) throw e;
    if (/insufficient.*scope/i.test(e.message)) { e.why = 'scope'; throw e; }
    if (e.why === 'full') throw e;
      return api('POST', DRIVE + '?' + qs({ fields: 'id' }), { name: title, mimeType: 'application/vnd.google-apps.spreadsheet' }).then(function (f) {
        // Drive's own new file has one empty tab, which becomes the settings tab
        return meta(f.id).then(function (m) { return api('POST', SHEETS + '/' + f.id + ':batchUpdate', { requests: [{ updateSheetProperties: { properties: { sheetId: m.sheets[0].properties.sheetId, title: SETTINGS_TAB }, fields: 'title' } }] }); }).then(function () { return f.id; });
      }, function (e2) { if (e2.status === 403 && !e2.why) e2.why = 'refused'; throw e2; });
  });
}
var FULL = 'Your Google storage is full. Free up some space, then try again.';
function driveFull() {
  return api('GET', 'https://www.googleapis.com/drive/v3/about?fields=storageQuota').then(function (a) {
    var q = a.storageQuota || {}; return !!q.limit && Number(q.usage) >= Number(q.limit);
  }).catch(function () { return false; });
}
/** The user's new sheet. One that was left half made by a lost connection is finished, not made again. */
var NEW_KEY = 'hisaab.newsheet';
function createSpreadsheet(user) {
  var half = null; try { half = JSON.parse(localStorage.getItem(NEW_KEY) || 'null'); } catch (e) {}
  var keep = function (v) { try { if (v) localStorage.setItem(NEW_KEY, JSON.stringify(v)); else localStorage.removeItem(NEW_KEY); } catch (e) {} };
  var finish = function (id) {
    return markSheet(id).then(function () { return meta(id); }).then(function (m) {
      return writeSettings(id, m, { owner_name: user.name, owner_email: user.email, categories: DEFAULT_CATEGORIES });
    }).then(function () { keep(null); return id; });
  };
  var make = function () { return createFile('Hisaab – ' + (user.name || 'My') + ' expenses').then(function (id) { keep({ id: id, email: user.email }); return finish(id); }); };
  if (!half || half.email !== user.email) return make();
  return finish(half.id).catch(function (e) { if (e.status !== 404 && e.status !== 403) throw e; keep(null); return make(); });
}

/** Create a new month tab. tpl = current month tab info (or null for a brand-new sheet). */
function createMonth(id, opts) {
  var name = monthName(opts.year, opts.month);
  return tabs(id).then(function (t) {
    if (t.months.some(function (m) { return m.key === opts.year * 100 + opts.month; })) throw new Error(name + ' already exists');
    var tpl = t.months.filter(function (m) { return m.name === t.current; })[0];
    if (!tpl) {
      // brand-new sheet: build the layout from the category list
      return getCategories(id, t).then(function (cats) {
        return api('POST', SHEETS + '/' + id + ':batchUpdate', { requests: [{ addSheet: { properties: { title: name, index: 0, gridProperties: { rowCount: 200, columnCount: 8 } } } }] }).then(function (r) {
          var sid = r.replies[0].addSheet.properties.sheetId;
          var f = freshMonthRequests(sid, cats, opts.income);
          var settingsSheet = t.meta.sheets.filter(function (s) { return s.properties.title === SETTINGS_TAB; })[0];
          if (settingsSheet && !settingsSheet.properties.hidden) f.requests.push({ updateSheetProperties: { properties: { sheetId: settingsSheet.properties.sheetId, hidden: true }, fields: 'hidden' } });
          return api('POST', SHEETS + '/' + id + '/values:batchUpdate', { valueInputOption: 'USER_ENTERED', data: f.data.map(function (d) { return { range: a1(name) + '!' + d.range, values: d.values }; }) })
            .then(function () { return api('POST', SHEETS + '/' + id + ':batchUpdate', { requests: f.requests }); })
            .then(function () { return { created: name }; });
        });
      });
    }
    // copy the current month (same categories and formulas) and clear its daily entries and other income
    var first = tpl.header + 2, block = null;
    return sheetFormulas(id, tpl).then(function (rows) { block = otherIncomeBlock(rows); return api('GET', SHEETS + '/' + id + '/values/' + encodeURIComponent(a1(tpl.name) + '!A' + first) + '?valueRenderOption=FORMULA'); }).then(function (fr) {
      var f = str(((fr.values || [[]])[0] || [])[0]);
      var freeze = /IMPORTRANGE/i.test(f)
        ? api('GET', SHEETS + '/' + id + '/values/' + encodeURIComponent(a1(tpl.name) + '!A' + first + ':D' + tpl.rowCount) + '?valueRenderOption=UNFORMATTED_VALUE').then(function (vr) {
            var vals = vr.values || [];
            return api('POST', SHEETS + '/' + id + '/values/' + encodeURIComponent(a1(tpl.name) + '!A' + first + ':D' + tpl.rowCount) + ':clear', {}).then(function () {
              if (!vals.length) return;
              return api('PUT', SHEETS + '/' + id + '/values/' + encodeURIComponent(a1(tpl.name) + '!A' + first + ':D' + (first + vals.length - 1)) + '?valueInputOption=RAW', { values: vals });
            });
          })
        : Promise.resolve();
      return freeze.then(function () {
        return api('POST', SHEETS + '/' + id + ':batchUpdate', { requests: [{ duplicateSheet: { sourceSheetId: tpl.sheetId, insertSheetIndex: 0, newSheetName: name } }] });
      }).then(function (r) {
        var sid = r.replies[0].duplicateSheet.properties.sheetId, rc = r.replies[0].duplicateSheet.properties.gridProperties.rowCount;
        var reqs = [{ updateCells: { range: gr(sid, first - 1, rc, 0, 4), fields: 'userEnteredValue' } }];
        if (block) {
          reqs.push(put(sid, block.title, 4, OTHER_INCOME));
          reqs.push({ updateCells: { range: gr(sid, block.first, block.end, 4, 6), fields: 'userEnteredValue' } });
        }
        if (opts.hidePrevious !== false) reqs.push({ updateSheetProperties: { properties: { sheetId: tpl.sheetId, hidden: true }, fields: 'hidden' } });
        return api('POST', SHEETS + '/' + id + ':batchUpdate', { requests: reqs });
      }).then(function () {
        if (opts.income === '' || opts.income == null) return;
        return api('PUT', SHEETS + '/' + id + '/values/' + encodeURIComponent(a1(name) + '!B1') + '?valueInputOption=USER_ENTERED', { values: [[Number(opts.income)]] });
      }).then(function () { return { created: name, from: tpl.name }; });
    });
  });
}

/* ================= categories ================= */
/** Category list (name + icon). Uses the _Hisaab tab, or derives it from the current month for older sheets. */
function getCategories(id, t) {
  return readSettings(id, t.meta).then(function (s) {
    if (s && s.categories && s.categories.length) return s.categories;
    var cur = t.months.filter(function (m) { return m.name === t.current; })[0];
    if (!cur) return DEFAULT_CATEGORIES.slice();
    return month(id, cur).then(function (d) {
      return d.categories.filter(function (c) { return !/claim/i.test(c.label); }).map(function (c) { return { name: c.label, icon: guessIcon(c.label) }; });
    });
  });
}
function saveCategories(id, t, cats, user) {
  return readSettings(id, t.meta).then(function (s) {
    s = s || {};
    return writeSettings(id, t.meta, { owner_name: s.owner_name || (user && user.name) || '', owner_email: s.owner_email || (user && user.email) || '', categories: cats });
  });
}
function ensureSettings(id, t, user) {
  return readSettings(id, t.meta).then(function (s) {
    if (s && s.categories && s.categories.length) return s;
    return getCategories(id, t).then(function (cats) {
      return writeSettings(id, t.meta, { owner_name: (s && s.owner_name) || user.name, owner_email: (s && s.owner_email) || user.email, categories: cats }).then(function () { return readSettings(id, t.meta); });
    });
  });
}

/** Add a category: settings + a new SUMIF row at the end of the current month's category table. */
function addCategory(id, t, cat, user) {
  return getCategories(id, t).then(function (cats) {
    if (cats.some(function (c) { return c.name.toLowerCase() === cat.name.toLowerCase(); })) throw new Error('“' + cat.name + '” already exists');
    cats.push(cat);
    var cur = t.months.filter(function (m) { return m.name === t.current; })[0];
    var p = Promise.resolve();
    if (cur) p = month(id, cur).then(function (d) {
      if (d.catHeader < 0) return;
      var at = d.catEnd + 1; // 0-based row index right after last category
      var first = d.header + 2;
      return api('POST', SHEETS + '/' + id + ':batchUpdate', { requests: [
        { insertRange: { range: gr(cur.sheetId, at, at + 1, 4, 6), shiftDimension: 'ROWS' } },
        { copyPaste: { source: gr(cur.sheetId, at - 1, at, 4, 6), destination: gr(cur.sheetId, at, at + 1, 4, 6), pasteType: 'PASTE_FORMAT' } }
      ] }).then(function () {
        return api('PUT', SHEETS + '/' + id + '/values/' + encodeURIComponent(a1(cur.name) + '!E' + (at + 1) + ':F' + (at + 1)) + '?valueInputOption=USER_ENTERED',
          { values: [[cat.name, '=SUMIF($B$' + first + ':$B,E' + (at + 1) + ',$C$' + first + ':$C)']] });
      });
    });
    return p.then(function () { return saveCategories(id, t, cats, user); });
  });
}

/** How many entries use a category, across all month tabs. */
function categoryUsage(id, t, name) {
  var ms = t.months.filter(function (m) { return m.header >= 0; });
  if (!ms.length) return Promise.resolve({ count: 0, months: [] });
  var ranges = ms.map(function (m) { return a1(m.name) + '!B' + (m.header + 2) + ':B'; });
  return api('GET', SHEETS + '/' + id + '/values:batchGet?' + ranges.map(function (r) { return 'ranges=' + encodeURIComponent(r); }).join('&')).then(function (res) {
    var count = 0, months = [];
    res.valueRanges.forEach(function (vr, i) {
      var c = (vr.values || []).filter(function (row) { return str(row[0]) === name; }).length;
      if (c) { count += c; months.push({ name: ms[i].name, count: c }); }
    });
    return { count: count, months: months };
  });
}

/**
 * Remove a category.
 *  mapTo: category to move existing entries to (null = no entries / keep them)
 *  keepHistory: true = leave past months untouched (only the current month's table row is removed)
 */
function removeCategory(id, t, name, mapTo, keepHistory, user) {
  return getCategories(id, t).then(function (cats) {
    var tabsToScan = keepHistory || !mapTo ? t.months.filter(function (m) { return m.name === t.current; }) : t.months.concat(t.summaries);
    // one batched read of column E (category labels) for every tab involved
    var ranges = tabsToScan.map(function (tb) { return a1(tb.name) + '!E1:E' + Math.max(tb.rowCount || 200, 20); });
    return api('GET', SHEETS + '/' + id + '/values:batchGet?' + ranges.map(function (r) { return 'ranges=' + encodeURIComponent(r); }).join('&')).then(function (res) {
      return res.valueRanges.map(function (vr, i) {
        var col = (vr.values || []).map(function (row) { return str(row[0]); }), cats = [], start = -1;
        for (var r = 0; r < col.length; r++) if (/^category$/i.test(col[r])) { start = r; break; }
        if (start >= 0) for (r = start + 1; r < col.length && col[r]; r++) cats.push({ label: col[r], row: r + 1 });
        var tb = tabsToScan[i];
        return { tab: tb, d: { header: tb.header == null ? -1 : tb.header, categories: cats } };
      });
    }).then(function (all) {
      var requests = [];
      all.forEach(function (x) {
        var tb = x.tab, d = x.d;
        if (mapTo && !keepHistory && d.header >= 0) {
          requests.push({ findReplace: { find: name, replacement: mapTo, matchCase: true, matchEntireCell: true, range: gr(tb.sheetId, d.header + 1, tb.rowCount, 1, 2) } });
        }
        var rowX = null, rowY = null;
        d.categories.forEach(function (c) { if (c.label === name) rowX = c.row; if (mapTo && c.label === mapTo) rowY = c.row; });
        if (!rowX) return;
        if (mapTo && !keepHistory && !rowY) {
          requests.push({ updateCells: { range: gr(tb.sheetId, rowX - 1, rowX, 4, 5), rows: [{ values: [{ userEnteredValue: { stringValue: mapTo } }] }], fields: 'userEnteredValue' } });
        } else {
          requests.push({ _delete: true, sheetId: tb.sheetId, row: rowX });
        }
      });
      // row deletions bottom-up per sheet so indexes stay valid
      var dels = requests.filter(function (r) { return r._delete; }).sort(function (a, b) { return b.row - a.row; })
        .map(function (r) { return { deleteRange: { range: gr(r.sheetId, r.row - 1, r.row, 4, 6), shiftDimension: 'ROWS' } }; });
      var rest = requests.filter(function (r) { return !r._delete; });
      var all2 = rest.concat(dels);
      var p = all2.length ? api('POST', SHEETS + '/' + id + ':batchUpdate', { requests: all2 }) : Promise.resolve();
      return p.then(function () {
        var next = cats.filter(function (c) { return c.name !== name; });
        if (mapTo && !next.some(function (c) { return c.name === mapTo; })) next.push({ name: mapTo, icon: guessIcon(mapTo) });
        return saveCategories(id, t, next, user);
      });
    });
  });
}
/** Why a category name can't be used, or '' if it's fine (these would break the sheet's table or totals). */
function badCategoryName(name) {
  if (/^[=+\-@']/.test(name) || /[*~]/.test(name)) return 'Start with a letter or number, and don’t use * or ~';
  if (/^(total|difference)/i.test(name) || /^category$/i.test(name) || OTHER_INCOME_RE.test(name)) return 'That word is used by the sheet itself. Choose another name';
  return '';
}
/**
 * Rename a category (and set its icon) in every month: daily entries, category tables and any formula that
 * names it. All sheet changes go in one batchUpdate, so they apply together or not at all.
 */
function renameCategory(id, t, name, next, user) {
  var to = next.name, bad = badCategoryName(to);
  if (bad) return Promise.reject(new Error(bad));
  return getCategories(id, t).then(function (cats) {
    if (!cats.some(function (c) { return c.name === name; })) throw new Error('This category was changed on another phone. Refresh and try again.');
    if (cats.some(function (c) { return c.name !== name && c.name.toLowerCase() === to.toLowerCase(); })) throw new Error('“' + to + '” already exists');
    var all = t.months.concat(t.summaries), trash = null;
    var ranges = all.map(function (tb) { return a1(tb.name) + '!A1:F' + Math.max(tb.rowCount || 200, 20); });
    if (!all.length) return saveRenamed(cats);
    // the trash tab may have been made after this phone last read the list of tabs
    return trashTab(id).then(function (p) { trash = p; return api('GET', SHEETS + '/' + id + '/values:batchGet?' + ranges.map(function (r) { return 'ranges=' + encodeURIComponent(r); }).join('&')); }).then(function (res) {
      var requests = [], clash = '';
      res.valueRanges.forEach(function (vr, i) {
        var tb = all[i], rows = vr.values || [], start = -1, end, r;
        function replaceIn(r0, r1, col) {
          // the exact spellings found (old hand-typed cells can carry stray spaces)
          var seen = {};
          for (var k = r0; k < Math.min(r1, rows.length); k++) {
            var raw = String(cell(rows, k, col) == null ? '' : cell(rows, k, col)), v = raw.trim();
            if (v === name) seen[raw] = true;
            else if (v.toLowerCase() === to.toLowerCase() && to.toLowerCase() !== name.toLowerCase()) clash = clash || tb.name;
          }
          Object.keys(seen).forEach(function (raw) {
            requests.push({ findReplace: { find: raw, replacement: to, matchCase: true, matchEntireCell: true, range: gr(tb.sheetId, r0, r1, col, col + 1) } });
          });
        }
        if (tb.header >= 0) replaceIn(tb.header + 1, Math.max(tb.rowCount || 0, rows.length), 1);
        for (r = 0; r < rows.length; r++) if (/^category$/i.test(str(cell(rows, r, 4)))) { start = r; break; }
        if (start < 0) return;
        for (end = start + 1; end < rows.length && str(cell(rows, end, 4)); end++);
        if (end === start + 1) return;
        replaceIn(start + 1, end, 4);
        requests.push({ findReplace: { find: '"' + name.replace(/"/g, '""') + '"', replacement: '"' + to.replace(/"/g, '""') + '"', matchCase: true, includeFormulas: true, range: gr(tb.sheetId, start + 1, end, 5, 6) } });
      });
      var found = requests.some(function (q) { return q.findReplace.matchEntireCell; });
      // Merging into a name an older month already uses would count both twice. (Not found = finishing an interrupted rename.)
      if (clash && found) throw new Error('“' + to + '” is already used in ' + clash);
      // entries in the trash follow the new name too, so they still fit when restored
      if (trash && found) requests.push({ findReplace: { find: name, replacement: to, matchCase: true, matchEntireCell: true, range: gr(trash.sheetId, 1, Math.max(2, trash.gridProperties.rowCount), 6, 7) } });
      return (found ? api('POST', SHEETS + '/' + id + ':batchUpdate', { requests: requests }) : Promise.resolve()).then(function () { return saveRenamed(cats); });
    });
  });
  function saveRenamed(cats) {
    return saveCategories(id, t, cats.map(function (c) { return c.name === name ? Object.assign({}, c, { name: to, icon: next.icon || c.icon }) : c; }), user);
  }
}
function updateCategoryIcon(id, t, name, icon, user) {
  return getCategories(id, t).then(function (cats) {
    cats.forEach(function (c) { if (c.name === name) c.icon = icon; });
    return saveCategories(id, t, cats, user);
  });
}

window.HisaabDB = {
  MONTHS: MONTHS, DEFAULT_CATEGORIES: DEFAULT_CATEGORIES, guessIcon: guessIcon, monthKey: monthKey, monthName: monthName,
  login: login, handleRedirect: handleRedirect, logout: logout, getAuth: getAuth, tokenValid: tokenValid, me: me,
  pickSheet: pickSheet, broadToken: broadToken, who: who, setAuth: setAuth, findOwnSheet: findOwnSheet, shareLink: shareLink, fileInfo: fileInfo, markSheet: markSheet, sharedWithMe: sharedWithMe,
  share: share, listPermissions: listPermissions, removePermission: removePermission,
  tabs: tabs, month: month, allEntries: allEntries, addEntry: addEntry, deleteEntry: deleteEntry, trashEntry: trashEntry, listTrash: listTrash, deleteTrash: deleteTrash, restoreTrash: restoreTrash, updateEntry: updateEntry, moveEntry: moveEntry, setIncome: setIncome, addOtherIncome: addOtherIncome, removeOtherIncome: removeOtherIncome,
  createSpreadsheet: createSpreadsheet, createMonth: createMonth, ensureSettings: ensureSettings,
  getCategories: getCategories, sheetSettings: sheetSettings, saveCountry: saveCountry, addCategory: addCategory, categoryUsage: categoryUsage, removeCategory: removeCategory, renameCategory: renameCategory, badCategoryName: badCategoryName, updateCategoryIcon: updateCategoryIcon
};
})();
