/* Hisaab and the phone: the fingerprint or face lock, and the reminder after five quiet days. Both work on the phone alone; nothing is sent anywhere. */
(function () {
'use strict';
/* ================= lock =================
   Uses the phone's own screen-lock check (WebAuthn). Hisaab never sees a fingerprint or face, only "yes, it was the owner". */
var SEEN = 'hisaab.unlocked', GRACE = 60000, GOOGLE_TRIP = 600000;
function bytes(n) { return crypto.getRandomValues(new Uint8Array(n)); }
function b64(buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))); }
function unb64(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
function lockReady() {
  if (!window.PublicKeyCredential || !navigator.credentials || !PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) return Promise.resolve(false);
  return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(function () { return false; });
}
/** Sets up the lock. Resolves with what to remember on this phone. */
function enroll(label) {
  return navigator.credentials.create({ publicKey: {
    challenge: bytes(32), rp: { name: 'Hisaab' }, user: { id: bytes(16), name: label || 'Hisaab', displayName: 'Hisaab lock' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], timeout: 60000, attestation: 'none',
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }
  } }).then(function (c) { if (!c) throw new Error('No answer from the phone'); return { id: b64(c.rawId) }; });
}
function verify(rec) {
  return navigator.credentials.get({ publicKey: {
    challenge: bytes(32), timeout: 60000, userVerification: 'required', allowCredentials: [{ type: 'public-key', id: unb64(rec.id), transports: ['internal'] }]
  } }).then(function (c) {
    // byte 32 holds the flags; bit 4 means the phone checked the person, not only a tap
    if (!c || !(new Uint8Array(c.response.authenticatorData)[32] & 4)) throw new Error('Not verified');
  });
}
function markOpen() { try { sessionStorage.setItem(SEEN, String(Date.now())); } catch (e) {} }
function forget() { try { sessionStorage.removeItem(SEEN); } catch (e) {} }
/** True just after an unlock on this same screen: a quick look at another app, or the trip to Google's sign-in and back. */
function stillOpen(fromGoogle) { var t = 0; try { t = Number(sessionStorage.getItem(SEEN)) || 0; } catch (e) {} var age = Date.now() - t; return !!t && age >= 0 && age < (fromGoogle ? GOOGLE_TRIP : GRACE); }

/* ================= reminder =================
   The page notes when an entry was last seen; the service worker reads that note about twice a day and speaks up after five days. */
var BOX = 'hisaab-remind', NOTE = '/hisaab-remind-note', TAG = 'hisaab-remind';
function reg() { return 'serviceWorker' in navigator ? navigator.serviceWorker.getRegistration().catch(function () { return null; }) : Promise.resolve(null); }
function remindReady() { return reg().then(function (r) { return !!(r && r.periodicSync && window.Notification && window.caches); }); }
function allowed() { return !!window.Notification && Notification.permission === 'granted'; }
function writeNote(rec) { rec = Object.assign({}, rec, { lang: window.HisaabLang.ur ? 'ur' : 'en' }); if (!window.caches) return Promise.resolve(); return caches.open(BOX).then(function (c) { return c.put(NOTE, new Response(JSON.stringify(rec))); }).catch(function () {}); }
/** Call from a tap. Resolves true, or with the reason it can't work: 'blocked' or 'install'. */
function remindOn(last) {
  return Promise.resolve(Notification.requestPermission()).then(function (p) {
    if (p !== 'granted') return 'blocked';
    return reg().then(function (r) { return r.periodicSync.register(TAG, { minInterval: 12 * 36e5 }); })
      .then(function () { return writeNote({ on: true, last: last }); }).then(function () { return true; }, function () { return 'install'; });
  });
}
function remindOff() {
  return reg().then(function (r) { return r && r.periodicSync ? r.periodicSync.unregister(TAG) : null; }).catch(function () {}).then(function () { return window.caches ? caches.delete(BOX) : null; }).catch(function () {});
}
window.HisaabPhone = { lockReady: lockReady, enroll: enroll, verify: verify, markOpen: markOpen, forget: forget, stillOpen: stillOpen, remindReady: remindReady, allowed: allowed, remindOn: remindOn, remindOff: remindOff, writeNote: writeNote };
})();
