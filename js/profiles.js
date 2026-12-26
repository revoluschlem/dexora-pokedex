/* ============================================================================
   DEXORA — Trainer Profiles & Party Storage (Link, Rylo, Daddy, Mommy, Big Fella)
   Persists parties in Cloud Firestore (via FirestoreSync) with localStorage
   caching, max 6 Pokémon per trainer, and per-trainer rematch detection.
   ============================================================================ */

(function () {
  const MAX_PARTY = 6;
  const STORAGE_KEY = 'dexora-parties-v1';
  const PROFILE_KEY = 'dexora-active-profile-v1';
  const LAST_BATTLE_KEY = 'dexora-last-battle-v2';
  const MEGA_STORAGE_KEY = 'dexora-mega-v1';

  const ALL_PROFILE_IDS = ['link', 'rylo', 'daddy', 'mommy', 'bigfella'];

  const PROFILES = {
    link: {
      id: 'link',
      name: 'Link',
      avatarId: 25, // Pikachu
      avatarName: 'Pikachu',
      accent: '#D49A08',
      accentDark: '#F2BC2E',
      tagline: 'Electric tactician',
      pinHash: '365bf25c8356409cbe19702c666ebffbc250b2b84669267181d8d297f8ea0ff9',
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
      pinHash: '6324eee5ef36be81d8ff9d1b464fbccc08e5457cb4ae029893b4c1c4504d76a1',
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
      pinHash: '23162ac19abf798885c5b08bcad849e1e00426fa38be20a19113e9484c2f388b',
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
      pinHash: '6f1285c9951066c335cb6157a399bb49917194517e0d647daa281e19c5d3bdbe',
      sampleParty: [678, 700, 350, 196, 428, 763] // Meowstic, Sylveon, Milotic, Espeon, Lopunny, Tsareena
    },
    bigfella: {
      id: 'bigfella',
      name: 'Big Fella',
      avatarId: 321, // Wailord
      avatarName: 'Wailord',
      accent: '#1E78B4',
      accentDark: '#4EA8DE',
      tagline: 'Water titan',
      pinHash: '1a6c03d1447076cdc4e618785e00036b615e2b531a105c4f1365ebc7fc4fc2c9',
      sampleParty: [321, 143, 306, 248, 389, 130], // Wailord, Snorlax, Aggron, Tyranitar, Torterra, Gyarados
      hidden: true // Set to false (or remove) to show Big Fella again
    }
  };

  // Visible profiles shown throughout the app (hidden profiles keep their saved data)
  const PROFILE_ORDER = ALL_PROFILE_IDS.filter(id => PROFILES[id] && !PROFILES[id].hidden);

  async function sha256Hex(str) {
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    // Compact pure-JS SHA-256 fallback for environments without crypto.subtle (e.g. insecure file://)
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

  async function verifyPin(profileId, pin) {
    const prof = PROFILES[profileId];
    if (!prof || !/^\d{4}$/.test(String(pin || ''))) return false;
    const digest = await sha256Hex(`dexora-pin-v1:${profileId}:${pin}`);
    return digest === prof.pinHash;
  }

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
      bigfella: [],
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

  function findMegaSpeciesAndForm(formId) {
    const num = Number(formId);
    if (!Number.isInteger(num) || num <= 0) return null;
    const megaMap = (window.SPECIAL_FORMS && window.SPECIAL_FORMS.mega) || {};
    for (const [spId, forms] of Object.entries(megaMap)) {
      const match = (forms || []).find(f => Number(f.id) === num);
      if (match) return { speciesId: Number(spId), form: match };
    }
    return null;
  }

  function isValidMegaForParty(partyIds, formId) {
    const hit = findMegaSpeciesAndForm(formId);
    if (!hit) return false;
    return Array.isArray(partyIds) && partyIds.includes(hit.speciesId);
  }

  function loadMegaMap() {
    const out = {};
    for (const id of ALL_PROFILE_IDS) out[id] = null;
    try {
      const raw = localStorage.getItem(MEGA_STORAGE_KEY);
      if (!raw) return out;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        for (const id of ALL_PROFILE_IDS) {
          const val = Number(parsed[id]);
          out[id] = Number.isInteger(val) && val > 0 ? val : null;
        }
      }
    } catch {}
    return out;
  }

  function saveMegaMap(map) {
    try {
      localStorage.setItem(MEGA_STORAGE_KEY, JSON.stringify(map));
    } catch {}
  }

  function partySignature(ids, megaFormId) {
    return `${Array.isArray(ids) ? ids.join(',') : ''}|${megaFormId || ''}`;
  }

  function snapSignature(snap) {
    if (Array.isArray(snap)) return partySignature(snap, null);
    if (snap && Array.isArray(snap.ids)) return partySignature(snap.ids, snap.mega || null);
    return null;
  }

  class ProfileManager {
    constructor(dataList) {
      this.validIds = new Set(dataList.map(p => p.id));
      this.store = loadFromStorage(this.validIds);
      this.mega = loadMegaMap();
      for (const id of ALL_PROFILE_IDS) {
        if (this.mega[id] && !isValidMegaForParty(this.store[id], this.mega[id])) {
          this.mega[id] = null;
        }
      }
      this.activeId = this.readSavedProfile();
      this.lastBattle = loadLastBattle();
      this.listeners = new Set();
      this.cloudSync = null;
    }

    readSavedProfile() {
      try {
        const id = localStorage.getItem(PROFILE_KEY);
        return PROFILES[id] && !PROFILES[id].hidden ? id : null;
      } catch {
        return null;
      }
    }

    attachCloudSync(sync) {
      this.cloudSync = sync;
    }

    pushCloud(key) {
      if (!this.cloudSync) return;
      this.cloudSync.saveParty(key, this.store[key], this.getMegaFormId(key));
    }

    autoClearInvalidMega(key) {
      const cur = this.mega[key];
      if (cur && !isValidMegaForParty(this.store[key], cur)) {
        this.mega[key] = null;
        saveMegaMap(this.mega);
        return true;
      }
      return false;
    }

    applyRemoteParty(profileId, pokemonIds, megaFormId = undefined) {
      if (!PROFILES[profileId]) return;
      const clean = sanitizeIds(pokemonIds, this.validIds);
      const prev = this.store[profileId];
      const idsChanged = !(prev.length === clean.length && prev.every((v, i) => v === clean[i]));
      let megaChanged = false;
      if (idsChanged) {
        this.store[profileId] = clean;
        saveToStorage(this.store);
      }
      if (megaFormId !== undefined) {
        const nextMega = megaFormId && isValidMegaForParty(this.store[profileId], megaFormId) ? Number(megaFormId) : null;
        if (this.mega[profileId] !== nextMega) {
          this.mega[profileId] = nextMega;
          saveMegaMap(this.mega);
          megaChanged = true;
        }
      } else {
        megaChanged = this.autoClearInvalidMega(profileId);
      }
      if (idsChanged || megaChanged) {
        this.emit('party');
      }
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
      if (!PROFILES[id] || PROFILES[id].hidden) return;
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

    getMegaFormId(id = this.activeId) {
      const key = PROFILES[id] ? id : 'link';
      const cur = this.mega[key] || null;
      if (!cur) return null;
      return isValidMegaForParty(this.store[key], cur) ? cur : null;
    }

    getPartySignature(id = this.activeId) {
      const key = PROFILES[id] ? id : 'link';
      return partySignature(this.store[key], this.getMegaFormId(key));
    }

    setMegaForm(formId, id = this.activeId) {
      const key = PROFILES[id] ? id : 'link';
      const cur = this.getMegaFormId(key);
      if (formId == null || Number(formId) === cur) {
        if (cur === null) return { ok: true, megaFormId: null };
        this.mega[key] = null;
        saveMegaMap(this.mega);
        this.pushCloud(key);
        this.emit('party');
        return { ok: true, megaFormId: null };
      }
      const next = Number(formId);
      if (!isValidMegaForParty(this.store[key], next)) {
        return { ok: false, reason: 'invalid' };
      }
      this.mega[key] = next;
      saveMegaMap(this.mega);
      this.pushCloud(key);
      this.emit('party');
      return { ok: true, megaFormId: next };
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
      this.autoClearInvalidMega(key);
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
      this.mega[key] = null;
      saveMegaMap(this.mega);
      saveToStorage(this.store);
      this.pushCloud(key);
      this.emit('party');
    }

    loadSampleParties(ids = PROFILE_ORDER) {
      for (const id of ids) {
        if (!PROFILES[id]) continue;
        this.store[id] = PROFILES[id].sampleParty.slice();
        this.autoClearInvalidMega(id);
        this.pushCloud(id);
      }
      saveToStorage(this.store);
      this.emit('party');
    }

    recordPartyBattle(idA, idB) {
      if (!PROFILES[idA] || !PROFILES[idB] || idA === idB) return;
      const snapA = { ids: this.store[idA].slice(), mega: this.getMegaFormId(idA) };
      const snapB = { ids: this.store[idB].slice(), mega: this.getMegaFormId(idB) };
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
      const prevSig = snapSignature(snap);
      if (prevSig === null) return false;
      return this.getPartySignature(id) !== prevSig;
    }

    getPairRematchStatus(idA, idB) {
      const pk = pairKey(idA, idB);
      const pairSnap = this.lastBattle.byPair[pk];
      const sigA = pairSnap ? snapSignature(pairSnap[idA]) : null;
      const sigB = pairSnap ? snapSignature(pairSnap[idB]) : null;
      if (sigA !== null && sigB !== null) {
        const aUpdated = this.getPartySignature(idA) !== sigA;
        const bUpdated = this.getPartySignature(idB) !== sigB;
        return { hasBattled: true, aUpdated, bUpdated, anyUpdated: aUpdated || bUpdated };
      }
      // Fall back to each trainer's global last battle snapshot
      const aUpdated = this.isTrainerUpdated(idA);
      const bUpdated = this.isTrainerUpdated(idB);
      return {
        hasBattled: snapSignature(this.lastBattle.byTrainer[idA]) !== null || snapSignature(this.lastBattle.byTrainer[idB]) !== null,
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
    ProfileManager,
    verifyPin,
    findMegaSpeciesAndForm
  };
})();
