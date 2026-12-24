/* ============================================================================
   DEXORA — Trainer Profiles & Party Storage (Link, Rylo, Daddy, Mommy)
   Persists parties in Cloud Firestore (via FirestoreSync) with localStorage
   caching, max 6 Pokémon per trainer, and per-trainer rematch detection.
   ============================================================================ */

(function () {
  const MAX_PARTY = 6;
  const STORAGE_KEY = 'dexora-parties-v1';
  const PROFILE_KEY = 'dexora-active-profile-v1';
  const LAST_BATTLE_KEY = 'dexora-last-battle-v2';

  const PROFILE_ORDER = ['link', 'rylo', 'daddy', 'mommy'];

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
    },
    daddy: {
      id: 'daddy',
      name: 'Daddy',
      avatarId: 59, // Arcanine
      avatarName: 'Arcanine',
      accent: '#D95B26',
      accentDark: '#F07B42',
      tagline: 'Fire powerhouse',
      sampleParty: [59, 448, 130, 389, 248, 466] // Arcanine, Lucario, Gyarados, Torterra, Tyranitar, Electivire
    },
    mommy: {
      id: 'mommy',
      name: 'Mommy',
      avatarId: 677, // Espurr
      avatarName: 'Espurr',
      accent: '#B85A8F',
      accentDark: '#DB7EB2',
      tagline: 'Psychic strategist',
      sampleParty: [678, 700, 350, 196, 428, 763] // Meowstic, Sylveon, Milotic, Espeon, Lopunny, Tsareena
    }
  };

  function arraysEqual(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    return a.length === b.length && a.every((v, i) => v === b[i]);
  }

  function pairKey(idA, idB) {
    return [idA, idB].sort().join('__');
  }

  function defaultStore() {
    return {
      link: [],
      rylo: [],
      daddy: [],
      mommy: [],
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
      const out = defaultStore();
      for (const id of PROFILE_ORDER) {
        out[id] = sanitizeIds(parsed[id], validSet);
      }
      out.updatedAt = parsed.updatedAt || null;
      return out;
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

  function loadLastBattle() {
    try {
      const raw = localStorage.getItem(LAST_BATTLE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            byTrainer: parsed.byTrainer && typeof parsed.byTrainer === 'object' ? parsed.byTrainer : {},
            byPair: parsed.byPair && typeof parsed.byPair === 'object' ? parsed.byPair : {}
          };
        }
      }
      // Migrate v1 Link vs Rylo snapshot cleanly if present
      const legacy = localStorage.getItem('dexora-last-battle-v1');
      if (legacy) {
        const p = JSON.parse(legacy);
        if (p && Array.isArray(p.link) && Array.isArray(p.rylo)) {
          return {
            byTrainer: { link: p.link.map(Number), rylo: p.rylo.map(Number) },
            byPair: { link__rylo: { link: p.link.map(Number), rylo: p.rylo.map(Number), at: p.at || null } }
          };
        }
      }
    } catch {}
    return { byTrainer: {}, byPair: {} };
  }

  function saveLastBattle(data) {
    try {
      localStorage.setItem(LAST_BATTLE_KEY, JSON.stringify(data));
    } catch {}
  }

  class ProfileManager {
    constructor(dataList) {
      this.validIds = new Set(dataList.map(p => p.id));
      this.store = loadFromStorage(this.validIds);
      this.activeId = this.readSavedProfile();
      this.lastBattle = loadLastBattle();
      this.listeners = new Set();
      this.cloudSync = null;
    }

    readSavedProfile() {
      try {
        const id = localStorage.getItem(PROFILE_KEY);
        return PROFILES[id] ? id : null;
      } catch {
        return null;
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
      this.emit('party');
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
      this.emit('profile');
    }

    getProfile(id = this.activeId) {
      return PROFILES[id] || PROFILES.link;
    }

    getOtherProfiles(id = this.activeId) {
      const active = PROFILES[id] ? id : 'link';
      return PROFILE_ORDER.filter(k => k !== active).map(k => PROFILES[k]);
    }

    getParty(id = this.activeId) {
      const key = PROFILES[id] ? id : 'link';
      return (this.store[key] || []).slice();
    }

    isInParty(pokemonId, id = this.activeId) {
      const key = PROFILES[id] ? id : 'link';
      return (this.store[key] || []).includes(Number(pokemonId));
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
      this.emit('party');
      return { ok: true, reason: 'added', party: list.slice() };
    }

    removeByIndex(index, id = this.activeId) {
      const key = PROFILES[id] ? id : 'link';
      const list = this.store[key];
      if (index < 0 || index >= list.length) return false;
      list.splice(index, 1);
      saveToStorage(this.store);
      this.pushCloud(key);
      this.emit('party');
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
      this.emit('party');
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
      this.emit('party');
    }

    loadSampleParties(ids = PROFILE_ORDER) {
      for (const id of ids) {
        if (!PROFILES[id]) continue;
        this.store[id] = PROFILES[id].sampleParty.slice();
        this.pushCloud(id);
      }
      saveToStorage(this.store);
      this.emit('party');
    }

    recordPartyBattle(idA, idB) {
      if (!PROFILES[idA] || !PROFILES[idB] || idA === idB) return;
      const snapA = this.store[idA].slice();
      const snapB = this.store[idB].slice();
      const at = Date.now();
      this.lastBattle.byTrainer[idA] = snapA;
      this.lastBattle.byTrainer[idB] = snapB;
      this.lastBattle.byPair[pairKey(idA, idB)] = {
        [idA]: snapA,
        [idB]: snapB,
        at
      };
      saveLastBattle(this.lastBattle);
      this.emit('battle');
    }

    isTrainerUpdated(id) {
      const snap = this.lastBattle.byTrainer[id];
      if (!Array.isArray(snap)) return false;
      return !arraysEqual(this.store[id], snap);
    }

    getPairRematchStatus(idA, idB) {
      const pk = pairKey(idA, idB);
      const pairSnap = this.lastBattle.byPair[pk];
      if (pairSnap && Array.isArray(pairSnap[idA]) && Array.isArray(pairSnap[idB])) {
        const aUpdated = !arraysEqual(this.store[idA], pairSnap[idA]);
        const bUpdated = !arraysEqual(this.store[idB], pairSnap[idB]);
        return { hasBattled: true, aUpdated, bUpdated, anyUpdated: aUpdated || bUpdated };
      }
      // Fall back to each trainer's global last battle snapshot
      const aUpdated = this.isTrainerUpdated(idA);
      const bUpdated = this.isTrainerUpdated(idB);
      return {
        hasBattled: Array.isArray(this.lastBattle.byTrainer[idA]) || Array.isArray(this.lastBattle.byTrainer[idB]),
        aUpdated,
        bUpdated,
        anyUpdated: aUpdated || bUpdated
      };
    }

    getRematchStatus() {
      const updated = {};
      let anyUpdated = false;
      for (const id of PROFILE_ORDER) {
        const flag = this.isTrainerUpdated(id);
        updated[id] = flag;
        if (flag) anyUpdated = true;
      }
      return {
        updated,
        anyUpdated,
        hasBattled: Object.keys(this.lastBattle.byTrainer).length > 0
      };
    }
  }

  window.DEX_PROFILES = {
    MAX_PARTY,
    PROFILE_ORDER,
    PROFILES,
    ProfileManager
  };
})();
