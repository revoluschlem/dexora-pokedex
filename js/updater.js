/* ============================================================================
   DEXORA — Live Version Checker & Cache-Busting Updater
   Checks version.json (no-store) against <meta name="dexora-version">.
   Shows #btn-app-update ONLY when the cached build is older than the live build.
   Tapping clears Cache Storage, unregisters any Service Workers, refreshes the
   bare HTML HTTP cache entry, and reloads Dexora with the latest version.
   ============================================================================ */

(function () {
  const CHECK_THROTTLE_MS = 60 * 1000;
  const POLL_INTERVAL_MS = 5 * 60 * 1000;
  const RELOAD_TIMEOUT_MS = 2500;
  const QUERY_PARAM = 'dv';

  const metaEl = document.querySelector('meta[name="dexora-version"]');
  const CURRENT_VERSION = (metaEl && metaEl.getAttribute('content') || '').trim();

  let latestVersion = CURRENT_VERSION;
  let lastCheckAt = 0;
  let checking = false;
  let updating = false;
  let hasCheckedOnce = false;
  let observer = null;

  function getButton() {
    return document.getElementById('btn-app-update');
  }

  function isLocked() {
    return document.documentElement.classList.contains('site-locked');
  }

  function isCheckableProtocol() {
    const p = window.location && window.location.protocol;
    return p === 'http:' || p === 'https:';
  }

  function setButtonVisible(visible, remoteVer) {
    const btn = getButton();
    if (!btn) return;
    if (visible) {
      btn.hidden = false;
      btn.classList.add('is-available');
      const tip = remoteVer
        ? `A newer version of SchlemDex (${remoteVer}) is ready — tap to clear cache and reload.`
        : 'A newer version of SchlemDex is ready — tap to clear cache and reload.';
      btn.title = tip;
      btn.setAttribute('aria-label', tip);
    } else {
      btn.hidden = true;
      btn.classList.remove('is-available', 'is-busy');
      btn.disabled = false;
      const lbl = btn.querySelector('.update-pill-label');
      if (lbl) lbl.textContent = 'Update';
    }
  }

  function cleanBustParamIfCurrent() {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has(QUERY_PARAM)) {
        const dv = url.searchParams.get(QUERY_PARAM);
        if (!CURRENT_VERSION || dv === CURRENT_VERSION) {
          url.searchParams.delete(QUERY_PARAM);
          const clean = url.pathname + (url.search || '') + (url.hash || '');
          window.history.replaceState(null, '', clean);
        }
      }
    } catch {}
  }

  function parseMetaVersionFromHtml(html) {
    const m = html && html.match(/<meta\s+name=["']dexora-version["']\s+content=["']([^"']+)["']/i);
    return m ? m[1].trim() : '';
  }

  async function fetchRemoteVersion() {
    const stamp = Date.now();
    // Primary: lightweight version.json bypassing HTTP cache
    try {
      const res = await fetch(`version.json?t=${stamp}`, {
        cache: 'no-store',
        credentials: 'same-origin'
      });
      if (res.ok) {
        const data = await res.json();
        if (data && typeof data.version === 'string' && data.version.trim()) {
          return data.version.trim();
        }
      }
    } catch {}

    // Fallback: parse <meta name="dexora-version"> from live index HTML
    try {
      const basePath = window.location.pathname.endsWith('/')
        ? window.location.pathname
        : window.location.pathname.replace(/[^/]*$/, '');
      const res = await fetch(`${basePath}?t=${stamp}`, {
        cache: 'no-store',
        credentials: 'same-origin'
      });
      if (res.ok) {
        const html = await res.text();
        const ver = parseMetaVersionFromHtml(html);
        if (ver) return ver;
      }
    } catch {}

    return null;
  }

  async function checkForUpdate(force = false) {
    if (!CURRENT_VERSION || !isCheckableProtocol() || isLocked()) return false;
    if (checking || updating) return false;

    const now = Date.now();
    if (!force && hasCheckedOnce && now - lastCheckAt < CHECK_THROTTLE_MS) {
      return latestVersion !== CURRENT_VERSION;
    }

    checking = true;
    lastCheckAt = now;
    try {
      const remote = await fetchRemoteVersion();
      if (!remote) return false;
      hasCheckedOnce = true;
      latestVersion = remote;
      const outdated = remote !== CURRENT_VERSION;
      setButtonVisible(outdated, remote);
      return outdated;
    } finally {
      checking = false;
    }
  }

  async function clearSiteCachesAndWarmFresh() {
    const tasks = [];

    // 1. Clear Cache Storage API entries for this origin
    if (typeof window.caches !== 'undefined' && window.caches.keys) {
      tasks.push(
        window.caches.keys()
          .then(keys => Promise.all(keys.map(k => window.caches.delete(k))))
          .catch(() => {})
      );
    }

    // 2. Unregister any Service Workers on this origin
    if (typeof navigator !== 'undefined' && navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
      tasks.push(
        navigator.serviceWorker.getRegistrations()
          .then(regs => Promise.all(regs.map(r => r.unregister())))
          .catch(() => {})
      );
    }

    // 3. Force-refresh the bare HTML HTTP cache entry for this path
    try {
      const path = window.location.pathname || './';
      tasks.push(fetch(path, { cache: 'reload', credentials: 'same-origin' }).catch(() => {}));
      if (!path.endsWith('index.html')) {
        const dir = path.endsWith('/') ? path : path.replace(/[^/]*$/, '');
        tasks.push(fetch(`${dir}index.html`, { cache: 'reload', credentials: 'same-origin' }).catch(() => {}));
      }
    } catch {}

    // 4. Force-refresh currently referenced local CSS/JS URLs in the HTTP cache
    try {
      const refs = [];
      document.querySelectorAll('link[rel="stylesheet"][href], script[src]').forEach(el => {
        const raw = el.getAttribute('href') || el.getAttribute('src') || '';
        if (!raw || /^https?:\/\//i.test(raw) || /^data:/i.test(raw)) return;
        refs.push(raw);
      });
      for (const ref of refs) {
        tasks.push(fetch(ref, { cache: 'reload', credentials: 'same-origin' }).catch(() => {}));
      }
    } catch {}

    // Cap wait time so slow connections never stall the reload
    await Promise.race([
      Promise.all(tasks),
      new Promise(resolve => setTimeout(resolve, RELOAD_TIMEOUT_MS))
    ]);
  }

  async function applyUpdate() {
    if (updating) return;
    updating = true;

    const btn = getButton();
    if (btn) {
      btn.disabled = true;
      btn.classList.add('is-busy');
      const lbl = btn.querySelector('.update-pill-label');
      if (lbl) lbl.textContent = 'Updating…';
    }

    await clearSiteCachesAndWarmFresh();

    // Navigate with a cache-busting query string matching the new version
    try {
      const url = new URL(window.location.href);
      const token = (latestVersion && latestVersion !== CURRENT_VERSION)
        ? latestVersion
        : String(Date.now());
      url.searchParams.set(QUERY_PARAM, token);
      window.location.replace(url.toString());
    } catch {
      window.location.reload();
    }
  }

  function watchForUnlock() {
    if (!isLocked() || typeof MutationObserver === 'undefined') return;
    observer = new MutationObserver(() => {
      if (!isLocked()) {
        if (observer) {
          observer.disconnect();
          observer = null;
        }
        setTimeout(() => checkForUpdate(true), 600);
      }
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }

  function init() {
    cleanBustParamIfCurrent();
    setButtonVisible(false);

    const btn = getButton();
    if (btn) {
      btn.addEventListener('click', () => {
        applyUpdate();
      });
    }

    if (!CURRENT_VERSION || !isCheckableProtocol()) return;

    if (isLocked()) {
      watchForUnlock();
    } else {
      setTimeout(() => checkForUpdate(true), 1200);
    }

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && !isLocked()) {
        checkForUpdate(false);
      }
    });

    window.addEventListener('focus', () => {
      if (!isLocked()) checkForUpdate(false);
    });

    window.addEventListener('online', () => {
      if (!isLocked()) checkForUpdate(true);
    });

    setInterval(() => {
      if (!document.hidden && !isLocked()) checkForUpdate(false);
    }, POLL_INTERVAL_MS);
  }

  window.DEX_UPDATER = {
    currentVersion: CURRENT_VERSION,
    getLatestVersion: () => latestVersion,
    checkForUpdate,
    applyUpdate
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
