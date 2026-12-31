/* Contact us: emails the developer through FormSubmit, the same service as the portfolio's contact form. */
(function () {
'use strict';
var TO = 'hammad18495@gmail.com', POST = 'https://formsubmit.co/';
var TOPICS = [['Report an issue', 'alert', 'What went wrong, and what were you doing when it happened?'], ['Request a feature', 'spark', 'What would you like Hisaab to do?'], ['Help and support', 'info', 'What do you need help with?'], ['Share feedback', 'comment', 'What do you like, or what could be better?'], ['Something else', 'more', 'Write your message']];

/** Shrinks the picture and turns it into a JPEG, which also proves it's an image and drops hidden photo details. */
function toJpeg(file) {
  return new Promise(function (ok, no) {
    if (!/^image\//.test(file.type)) { no(new Error('Please choose a picture')); return; }
    var url = URL.createObjectURL(file), img = new Image();
    img.onerror = function () { URL.revokeObjectURL(url); no(new Error('That picture couldn’t be opened. Try a PNG or JPG')); };
    img.onload = function () {
      URL.revokeObjectURL(url);
      var s = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
      var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(function (b) { b ? ok(new File([b], 'hisaab-screenshot.jpg', { type: 'image/jpeg' })) : no(new Error('That picture couldn’t be opened')); }, 'image/jpeg', 0.88);
    };
    img.src = url;
  });
}
/** Text only: same request as the portfolio form. */
function sendText(d) {
  return fetch(POST + 'ajax/' + TO, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(d) })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || String(j.success) === 'false') throw new Error(j.message || 'send failed'); }); });
}
/** With a picture: a normal form post inside a hidden frame. FormSubmit sends the frame on to sent.html once it has accepted the message. */
function sendFile(d, file) {
  return new Promise(function (ok, no) {
    var name = 'cf' + Date.now(), box = document.createElement('div'), sent = new URL('sent.html', location.href).href;
    box.hidden = true; box.innerHTML = '<iframe name="' + name + '" title=""></iframe><form method="POST" enctype="multipart/form-data" target="' + name + '" action="' + POST + TO + '"><input type="file" name="attachment" accept="image/*"></form>';
    var form = box.querySelector('form'), frame = box.querySelector('iframe');
    Object.keys(d).concat('_next').forEach(function (k) { var i = document.createElement('textarea'); i.name = k; i.value = k === '_next' ? sent : d[k]; form.appendChild(i); });
    try { var dt = new DataTransfer(); dt.items.add(file); form.querySelector('[type=file]').files = dt.files; } catch (e) { no(new Error('attach')); return; }
    document.body.appendChild(box);
    var over = false, t = setTimeout(function () { end(new Error('timeout')); }, 60000);
    function end(err) { if (over) return; over = true; clearTimeout(t); setTimeout(function () { box.remove(); }, 500); err ? no(err) : ok(); }
    frame.onload = function () {
      var at = null; try { at = frame.contentWindow.location.href; } catch (e) { at = 'other'; }
      if (at === 'about:blank') return;
      if (at.split(/[?#]/)[0] === sent) { end(); return; }
      // Some other page: it may only be passing through, so give it a moment before giving up.
      clearTimeout(t); t = setTimeout(function () { end(new Error('not confirmed')); }, 12000);
    };
    form.submit();
  });
}

function open(H) {
  var esc = H.esc, topic = null, shot = null, busy = false, preview = '';
  var el = H.pushPage('<header class="appbar"><button class="iconbtn rp on-surface" data-back aria-label="Close"><svg class="i" data-i="close"></svg></button><div class="title title-l" style="padding-inline-start:4px">Contact us</div></header>' +
    '<div class="scroller"><div class="section-h"><div class="title-s" id="ctT">What is it about?</div></div><div class="ct-topics" role="radiogroup" aria-labelledby="ctT">' +
    TOPICS.map(function (t, i) { return '<button class="rp" role="radio" aria-checked="false" data-t="' + i + '">' + H.ic(t[1]) + '<span class="label-l">' + t[0] + '</span></button>'; }).join('') + '</div><div class="ct-err" data-e="topic"></div>' +
    '<div class="section-h"><label class="title-s" for="ctMsg">Your message</label></div><div class="ct-pad"><textarea id="ctMsg" maxlength="3000" rows="6" placeholder="Write your message"></textarea><div class="ct-err" data-e="msg"></div></div>' +
    '<div class="section-h"><div class="title-s">Screenshot (optional)</div></div><div class="ct-pad"><input type="file" accept="image/*" id="ctFile" hidden><div data-shot></div><div class="ct-err" data-e="shot"></div></div>' +
    '<div class="ct-pad body-s muted" style="padding-top:16px">Sent as ' + esc(H.user.email || 'you') + ', so we can reply. Your phone type and app version are included. The email goes through a service called FormSubmit. A screenshot can show your expenses, so check it first.</div>' +
    '<div data-fail></div><div style="height:16px"></div></div><div class="page-foot"><button class="btn filled block rp" data-send>Submit</button></div>', { up: true, name: 'contact', onClose: function () { if (preview) URL.revokeObjectURL(preview); } });
  var q = function (s) { return el.querySelector(s); }, msg = q('#ctMsg'), file = q('#ctFile'), btn = q('[data-send]');
  function err(k, t) { q('[data-e=' + k + ']').textContent = t || ''; }
  Array.prototype.forEach.call(el.querySelectorAll('[data-t]'), function (b) {
    b.onclick = function () { H.haptic(); topic = +b.getAttribute('data-t'); err('topic'); msg.placeholder = TOPICS[topic][2]; Array.prototype.forEach.call(el.querySelectorAll('[data-t]'), function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); }); };
  });
  msg.oninput = function () { err('msg'); };
  function drawShot() {
    var s = q('[data-shot]');
    if (preview) { URL.revokeObjectURL(preview); preview = ''; }
    if (!shot) { s.innerHTML = '<button class="btn outlined block rp" type="button">' + H.ic('plus') + 'Attach a screenshot</button>'; s.firstChild.onclick = function () { if (!busy) file.click(); }; return; }
    preview = URL.createObjectURL(shot);
    s.innerHTML = '<div class="ct-shot"><img src="' + preview + '" alt="Your screenshot"><div class="txt body-m">Screenshot attached</div><button class="iconbtn rp" type="button" aria-label="Remove screenshot">' + H.ic('del') + '</button></div>';
    s.querySelector('button').onclick = function () { if (!busy) { shot = null; drawShot(); } };
  }
  file.onchange = function () {
    var f = file.files[0]; file.value = ''; if (!f) return; err('shot');
    toJpeg(f).then(function (j) { shot = j; drawShot(); }, function (e) { err('shot', e.message); });
  };
  drawShot();
  function fail(e, d) {
    var body = d.message + '\n\n— ' + d.name + '\n' + d.app, unsure = shot && !/attach/.test(e.message), box = q('[data-fail]');
    box.innerHTML = '<div class="ct-fail" role="alert"><div class="title-s">' + (unsure ? 'We couldn’t confirm this was sent' : 'Your message wasn’t sent') + '</div><div class="body-m">Your text is still here. Try again, or send it from Gmail.' + (shot ? ' You’ll need to attach the screenshot again there.' : '') + '</div><a class="btn tonal rp" target="_blank" rel="noopener">Open Gmail</a></div>';
    box.querySelector('a').href = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + TO + '&su=' + encodeURIComponent(d._subject) + '&body=' + encodeURIComponent(body);
    box.scrollIntoView({ block: 'nearest' });
  }
  btn.onclick = function () {
    var text = msg.value.trim(); if (busy) return;
    if (topic === null) err('topic', 'Choose one'); if (!text) err('msg', 'Write a short message');
    if (topic === null || !text) { if (topic === null) q('.scroller').scrollTop = 0; else msg.focus(); return; }
    if (!navigator.onLine) { H.snack('You’re offline. Try again when you’re connected'); return; }
    var d = { name: H.user.name || 'Hisaab user', email: H.user.email || '', topic: TOPICS[topic][0], message: text, app: 'Hisaab ' + H.version + ' · ' + navigator.userAgent, _subject: '[Hisaab] ' + TOPICS[topic][0] + ' — ' + (H.user.name || 'Hisaab user'), _replyto: H.user.email || '', _template: 'table', _captcha: 'false' };
    busy = true; btn.disabled = msg.readOnly = true; btn.textContent = 'Sending…'; q('[data-fail]').innerHTML = '';
    (shot ? sendFile(d, shot) : sendText(d)).then(function () {
      H.haptic(); if (!el.isConnected) return;
      q('.page-foot').remove();
      q('.scroller').innerHTML = '<div class="ct-done"><div>' + H.ic('check') + '</div><div class="headline-s">Message sent</div><div class="body-l muted">Thank you. We’ll reply to ' + esc(d.email || 'you') + ' if an answer is needed.</div><button class="btn tonal rp">Done</button></div>';
      q('.ct-done button').onclick = H.popPage;
    }).catch(function (e) { busy = false; btn.disabled = msg.readOnly = false; btn.textContent = 'Submit'; if (el.isConnected) fail(e, d); });
  };
}
window.HisaabContact = { open: open };
})();
