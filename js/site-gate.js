/* ============================================================================
   Unbranded Full-Site Password Gate
   Verifies password client-side via salted SHA-256 (WebCrypto + pure-JS fallback).
   Keeps the entire site hidden and unbranded until unlocked for this session.
   ============================================================================ */

(function () {
  const SESSION_KEY = 'site-access-granted-v1';
  const GATE_SALT = 'dexora-site-gate-v1:';
  const GATE_HASH = 'b50bd4b9f7cfc3d63a20d2da3542a40dbfcc1489baee309ae394fc13162e4418';

  const UNLOCKED_TITLE = 'Dexora — Interactive National Pokédex (All 1,025 Pokémon)';
  const UNLOCKED_ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 36 36'%3E%3Ccircle cx='18' cy='18' r='16' fill='%23fff' stroke='%2314161a' stroke-width='2.4'/%3E%3Cpath d='M2 18a16 16 0 0 1 32 0H2Z' fill='%23c83b2e'/%3E%3Cpath d='M2 18h32' stroke='%2314161a' stroke-width='2.4'/%3E%3Ccircle cx='18' cy='18' r='5.5' fill='%23fff' stroke='%2314161a' stroke-width='2.4'/%3E%3Ccircle cx='18' cy='18' r='2.2' fill='%2314161a'/%3E%3C/svg%3E";

  async function sha256Hex(str) {
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    const K = [
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
    ];
    const H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const bytes = Array.from(unescape(encodeURIComponent(str))).map(c => c.charCodeAt(0));
    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while ((bytes.length % 64) !== 56) bytes.push(0);
    const hi = Math.floor(bitLen / 0x100000000), lo = bitLen >>> 0;
    for (let i = 3; i >= 0; i--) bytes.push((hi >>> (i * 8)) & 255);
    for (let i = 3; i >= 0; i--) bytes.push((lo >>> (i * 8)) & 255);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < bytes.length; off += 64) {
      const w = new Array(64);
      for (let i = 0; i < 16; i++) {
        w[i] = (bytes[off + i * 4] << 24) | (bytes[off + i * 4 + 1] << 16) | (bytes[off + i * 4 + 2] << 8) | bytes[off + i * 4 + 3];
      }
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + w[i]) | 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
  }

  function applyUnlockedBranding() {
    document.title = UNLOCKED_TITLE;
    const icon = document.getElementById('site-favicon');
    if (icon) icon.setAttribute('href', UNLOCKED_ICON);
  }

  function unlockSite(immediate) {
    const gate = document.getElementById('site-gate');
    document.documentElement.classList.remove('site-locked');
    applyUnlockedBranding();
    if (!gate) return;
    if (immediate) {
      gate.hidden = true;
      return;
    }
    gate.classList.add('is-leaving');
    setTimeout(() => {
      gate.hidden = true;
    }, 220);
  }

  function isSessionUnlocked() {
    try {
      return sessionStorage.getItem(SESSION_KEY) === '1';
    } catch {
      return false;
    }
  }

  function saveSessionUnlocked() {
    try {
      sessionStorage.setItem(SESSION_KEY, '1');
    } catch {}
  }

  const gate = document.getElementById('site-gate');
  if (!gate) return;

  if (isSessionUnlocked()) {
    unlockSite(true);
    return;
  }

  const form = document.getElementById('site-gate-form');
  const input = document.getElementById('site-gate-input');
  const error = document.getElementById('site-gate-error');
  const toggleBtn = document.getElementById('site-gate-toggle');
  const card = document.getElementById('site-gate-card');
  const submitBtn = document.getElementById('site-gate-submit');

  if (input) {
    setTimeout(() => {
      try { input.focus(); } catch {}
    }, 60);
    input.addEventListener('input', () => {
      if (error && error.textContent) error.textContent = '';
      if (input.classList.contains('is-error')) input.classList.remove('is-error');
    });
  }

  if (toggleBtn && input) {
    toggleBtn.addEventListener('click', () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      toggleBtn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      toggleBtn.classList.toggle('is-showing', show);
      input.focus();
    });
  }

  let checking = false;
  if (form && input) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (checking) return;
      const val = input.value;
      if (!val) {
        if (error) error.textContent = 'Please enter the password.';
        input.classList.add('is-error');
        input.focus();
        return;
      }
      checking = true;
      if (submitBtn) submitBtn.disabled = true;
      try {
        const digest = await sha256Hex(GATE_SALT + val);
        if (digest === GATE_HASH) {
          saveSessionUnlocked();
          input.value = '';
          unlockSite(false);
        } else {
          if (error) error.textContent = 'Incorrect password. Please try again.';
          input.classList.add('is-error');
          if (card) {
            card.classList.remove('is-shake');
            void card.offsetWidth;
            card.classList.add('is-shake');
          }
          input.select();
        }
      } finally {
        checking = false;
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }
})();
