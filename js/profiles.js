/* ============================================================================
   DEXORA — Trainer Profiles & Party Storage (Link & Rylo)
   Persists parties in localStorage with max 6 Pokémon per trainer,
   plus shareable URL-hash sync links to move parties across devices.
   ============================================================================ */

(function () {
  const MAX_PARTY = 6;
  const STORAGE_KEY = 'dexora-parties-v1';
  const PROFILE_KEY = 'dexora-active-profile-v1';
  const LAST_BATTLE_KEY = 'dexora-last-battle-v1';

  function arraysEqual(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    return a.length === b.length && a.every((v, i) => v === b[i]);
  }

  function loadLastBattle() {
    try {
      const raw = localStorage.getItem(LAST_BATTLE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.link) || !Array.isArray(parsed.rylo)) return null;
      return {
        link: parsed.link.map(Number),
        rylo: parsed.rylo.map(Number),
        at: parsed.at || null
      };
    } catch {
      return null;
    }
  }

  function saveLastBattle(snap) {
    try {
      localStorage.setItem(LAST_BATTLE_KEY, JSON.stringify(snap));
    } catch {}
  }

  const PROFILES = {
    link: {
      id: 'link',
      name: 'Link',
      avatarId: 25, // Pikachu
      avatarName: 'Pikachu',
      accent: '#D49A08',
      accentDark: '#F2BC2E',
      tagline: 'Electric tactician',
      sampleParty: [25, 6, 448, 131, 94, 445] // Pikachu, Charizard, Lucario, Lapras, Gengar, Garchomp
    },
    rylo: {
      id: 'rylo',
      name: 'Rylo',
      avatarId: 810, // Grookey
      avatarName: 'Grookey',
      accent: '#2B9354',
      accentDark: '#47C478',
      tagline: 'Grass powerhouse',
      sampleParty: [812, 658, 282, 376, 149, 468] // Rillaboom, Greninja, Gardevoir, Metagross, Dragonite, Togekiss
    }
  };

  function defaultStore() {
    return {
      link: [],
      rylo: [],
      updatedAt: null
    };
  }

  function sanitizeIds(arr, validSet) {
    if (!Array.isArray(arr)) return [];
    const out = [];
    for (const raw of arr) {
      const id = Number(raw);
      if (Number.isInteger(id) && validSet.has(id) && out.length < MAX_PARTY) {
        out.push(id);
      }
    }
    return out;
  }

  function loadFromStorage(validSet) {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultStore();
      const parsed = JSON.parse(raw);
      return {
        link: sanitizeIds(parsed.link, validSet),
        rylo: sanitizeIds(parsed.rylo, validSet),
        updatedAt: parsed.updatedAt || null
      };
    } catch {
      return defaultStore();
    }
  }

  function saveToStorage(store) {
    try {
      store.updatedAt = new Date().toISOString();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
      return true;
    } catch {
      return false;
    }
  }

  function encodeShareCode(store) {
    const payload = {
      l: store.link,
      r: store.rylo
    };
    const json = JSON.stringify(payload);
    return btoa(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeShareCode(code, validSet) {
    try {
      let clean = String(code || '').trim();
      // Allow pasting a full share URL containing #parties=...
      const m = clean.match(/parties=([A-Za-z0-9\-_]+)/);
      if (m) clean = m[1];
      clean = clean.replace(/-/g, '+').replace(/_/g, '/');
      while (clean.length % 4) clean += '=';
      const parsed = JSON.parse(atob(clean));
      if (!parsed || (!Array.isArray(parsed.l) && !Array.isArray(parsed.r))) return null;
      return {
        link: sanitizeIds(parsed.l || [], validSet),
        rylo: sanitizeIds(parsed.r || [], validSet)
      };
    } catch {
      return null;
    }
  }

  class ProfileManager {
    constructor(dataList) {
      this.validIds = new Set(dataList.map(p => p.id));
      this.store = loadFromStorage(this.validIds);
      this.activeId = this.readSavedProfile();
      this.lastBattle = loadLastBattle();
      this.listeners = new Set();

      // Auto-import if opened via a shared #parties=... link
      this.importedFromUrl = this.tryImportHash();
    }

    readSavedProfile() {
      try {
        const id = localStorage.getItem(PROFILE_KEY);
        return PROFILES[id] ? id : null;
      } catch {
        return null;
      }
    }

    tryImportHash() {
      try {
        const hash = window.location.hash || '';
        const match = hash.match(/parties=([A-Za-z0-9\-_]+)/);
        if (!match) return false;
        const decoded = decodeShareCode(match[1], this.validIds);
        if (!decoded) return false;
        this.store.link = decoded.link;
        this.store.rylo = decoded.rylo;
        saveToStorage(this.store);
        // Clean hash cleanly without losing page state
        if (history.replaceState) {
          history.replaceState(null, '', window.location.pathname + window.location.search);
        }
        return true;
      } catch {
        return false;
      }
    }

    attachCloudSync(sync) {
      this.cloudSync = sync;
    }

    pushCloud(key) {
      if (!this.cloudSync) return;
      this.cloudSync.saveParty(key, this.store[key]);
    }

    applyRemoteParty(profileId, pokemonIds) {
      if (!PROFILES[profileId]) return;
      const clean = sanitizeIds(pokemonIds, this.validIds);
      const prev = this.store[profileId];
      if (prev.length === clean.length && prev.every((v, i) => v === clean[i])) {
        return;
      }
      this.store[profileId] = clean;
      saveToStorage(this.store);
      this.emit();
    }

    onChange(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    emit(reason = 'party') {
      for (const fn of this.listeners) {
        try { fn(this.activeId, this.store, reason); } catch {}
      }
    }

    setActiveProfile(id) {
      if (!PROFILES[id]) return;
      this.activeId = id;
      try { localStorage.setItem(PROFILE_KEY, id); } catch {}
      this.emit();
    }

    getProfile(id = this.activeId) {
      return PROFILES[id] || PROFILES.link;
    }

    getRivalProfile(id = this.activeId) {
      return id === 'link' ? PROFILES.rylo : PROFILES.link;
    }

    getParty(id = this.activeId) {
      const key = PROFILES[id] ? id : 'link';
      return this.store[key].slice();
    }

    isInParty(pokemonId, id = this.activeId) {
      const key = PROFILES[id] ? id : 'link';
      return this.store[key].includes(Number(pokemonId));
    }

    addToParty(pokemonId, id = this.activeId) {
      const key = PROFILES[id] ? id : 'link';
      const pid = Number(pokemonId);
      if (!this.validIds.has(pid)) return { ok: false, reason: 'invalid' };
      const list = this.store[key];
      if (list.includes(pid)) {
        return { ok: false, reason: 'duplicate', party: list.slice() };
      }
      if (list.length >= MAX_PARTY) {
        return { ok: false, reason: 'full', party: list.slice() };
      }
      list.push(pid);
      saveToStorage(this.store);
      this.pushCloud(key);
      this.emit();
      return { ok: true, reason: 'added', party: list.slice() };
    }

    removeByIndex(index, id = this.activeId) {
      const key = PROFILES[id] ? id : 'link';
      const list = this.store[key];
      if (index < 0 || index >= list.length) return false;
      list.splice(index, 1);
      saveToStorage(this.store);
      this.pushCloud(key);
      this.emit();
      return true;
    }

    removeByPokemonId(pokemonId, id = this.activeId) {
      const key = PROFILES[id] ? id : 'link';
      const idx = this.store[key].indexOf(Number(pokemonId));
      if (idx < 0) return false;
      return this.removeByIndex(idx, key);
    }

    moveMember(fromIdx, toIdx, id = this.activeId) {
      const key = PROFILES[id] ? id : 'link';
      const list = this.store[key];
      if (
        fromIdx < 0 || fromIdx >= list.length ||
        toIdx < 0 || toIdx >= list.length ||
        fromIdx === toIdx
      ) return false;
      const [item] = list.splice(fromIdx, 1);
      list.splice(toIdx, 0, item);
      saveToStorage(this.store);
      this.pushCloud(key);
      this.emit();
      return true;
    }

    setLead(index, id = this.activeId) {
      return this.moveMember(index, 0, id);
    }

    clearParty(id = this.activeId) {
      const key = PROFILES[id] ? id : 'link';
      this.store[key] = [];
      saveToStorage(this.store);
      this.pushCloud(key);
      this.emit();
    }

    loadSampleParties() {
      this.store.link = PROFILES.link.sampleParty.slice();
      this.store.rylo = PROFILES.rylo.sampleParty.slice();
      saveToStorage(this.store);
      this.pushCloud('link');
      this.pushCloud('rylo');
      this.emit();
    }

    getShareUrl() {
      const code = encodeShareCode(this.store);
      return `${window.location.origin}${window.location.pathname}#parties=${code}`;
    }

    getShareCode() {
      return encodeShareCode(this.store);
    }

    importFromCode(input) {
      const decoded = decodeShareCode(input, this.validIds);
      if (!decoded) return false;
      this.store.link = decoded.link;
      this.store.rylo = decoded.rylo;
      saveToStorage(this.store);
      this.pushCloud('link');
      this.pushCloud('rylo');
      this.emit();
      return true;
    }

    recordPartyBattle() {
      const snap = {
        link: this.store.link.slice(),
        rylo: this.store.rylo.slice(),
        at: Date.now()
      };
      this.lastBattle = snap;
      saveLastBattle(snap);
      this.emit('battle');
    }

    getRematchStatus() {
      if (!this.lastBattle) {
        return {
          hasBattled: false,
          linkUpdated: false,
          ryloUpdated: false,
          anyUpdated: false
        };
      }
      const linkUpdated = !arraysEqual(this.store.link, this.lastBattle.link);
      const ryloUpdated = !arraysEqual(this.store.rylo, this.lastBattle.rylo);
      return {
        hasBattled: true,
        linkUpdated,
        ryloUpdated,
        anyUpdated: linkUpdated || ryloUpdated
      };
    }
  }

  window.DEX_PROFILES = {
    MAX_PARTY,
    PROFILES,
    ProfileManager
  };
})();
