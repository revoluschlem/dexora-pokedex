/* ============================================================================
   DEXORA — Main Application Controller
   All 1,025 Pokémon · Instant Search & Filters · Pokémon of the Day
   Interactive Detail Modal + Evolution Chains · Who Would Win Arena
   ============================================================================ */

(function () {
  const {
    TYPES, TYPE_COLORS, REGIONS, STAT_LABELS, STAT_SHORT, STAT_COLORS,
    STARTER_IDS, getDefensiveProfile, artworkUrl, specialFormArtworkUrl, miniSpriteUrl, cryUrl,
    formatDex, formatSlug, getBST, capitalize, escapeHtml
  } = window.DEX_CONST;

  const DATA = window.POKEDEX_DATA || [];
  const SPECIAL_FORMS = window.SPECIAL_FORMS || { mega: {}, gmax: {} };
  const BY_ID = new Map(DATA.map(p => [p.id, p]));
  const EVO_CHAINS = new Map();
  for (const p of DATA) {
    if (!p.ec) continue;
    if (!EVO_CHAINS.has(p.ec)) EVO_CHAINS.set(p.ec, []);
    EVO_CHAINS.get(p.ec).push(p);
  }

  // Precompute BST percentiles across all 1,025 species
  const SORTED_BSTS = DATA.map(p => getBST(p)).sort((a, b) => a - b);
  function getBstPercentile(bst) {
    let lo = 0, hi = SORTED_BSTS.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (SORTED_BSTS[mid] < bst) lo = mid + 1;
      else hi = mid;
    }
    return Math.round((lo / SORTED_BSTS.length) * 100);
  }

  // Moves & TCG caches (lazy-fetched when opening a detail entry)
  const MOVES_CACHE = new Map();
  const TCG_CACHE = new Map();
  let tcgSetsPromise = null;

  // Application State
  const state = {
    view: 'explore',
    query: '',
    region: 'all',
    category: 'all',
    sort: 'id-asc',
    types: [], // up to 2 selected types
    pageSize: 48,
    visibleCount: 48,
    filtered: DATA,
    potdPokemon: null,
    potdShiny: false,
    modalId: null,
    modalShiny: false,
    modalStatView: 'bar',
    battleLeftId: 6,   // Charizard
    battleRightId: 9,  // Blastoise
    battleMode: '1v1',
    pbLeftId: 'link',
    pbRightId: 'rylo',
    pendingAddId: null,
    trivia: {
      screen: 'menu',
      mode: null,
      questions: [],
      index: 0,
      score: 0,
      answers: [],
      answered: false,
      lastOutcome: null,
      sfx: true
    }
  };

  const { PROFILES, PROFILE_ORDER, MAX_PARTY, ProfileManager, verifyPin } = window.DEX_PROFILES;
  const profileMgr = new ProfileManager(DATA);
  const triviaScores = window.DEX_TRIVIA ? new window.DEX_TRIVIA.TriviaScoreManager() : null;
  const advMgr = window.DEX_ADVENTURE ? new window.DEX_ADVENTURE.AdventureManager(DATA, SPECIAL_FORMS) : null;
  let advUI = null;
  let cloudSync = null;
  let cloudStatus = { code: 'unconfigured', message: 'Cloud sync pending Firebase setup — saved locally.' };

  let currentAudio = null;
  let toastTimer = null;
  let renderer = null;
  let renderer2d = null;
  let renderer3d = null;
  let partyRenderer = null;
  let partyRenderer2d = null;
  let partyRenderer3d = null;
  let lastPrediction = null;
  let lastPartyBattle = null;
  let battleDim = (() => {
    try {
      const saved = localStorage.getItem('dexora-battle-dim-v1');
      if (saved === '2d' || saved === '3d') return saved;
    } catch {}
    return (window.DEX_BATTLE_3D && window.DEX_BATTLE_3D.hasWebGL()) ? '3d' : '2d';
  })();

  // Helpers
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function showToast(msg) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-open');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-open'), 2800);
  }

  function playCry(id) {
    try {
      if (currentAudio) {
        currentAudio.pause();
        currentAudio.currentTime = 0;
      }
      const audio = new Audio(cryUrl(id));
      audio.volume = 0.45;
      currentAudio = audio;
      audio.play().catch(() => showToast('Cry audio could not play right now.'));
    } catch {
      showToast('Cry audio is unavailable in this browser.');
    }
  }

  function typeBadgesHtml(types, lg = false) {
    return types.map(t =>
      `<span class="type-badge${lg ? ' lg' : ''}" style="--t-color:${TYPE_COLORS[t] || '#888'}"><span class="t-dot"></span>${escapeHtml(t)}</span>`
    ).join('');
  }

  // Deterministic daily seed from user's local calendar date (YYYY-MM-DD)
  function getDailyPokemon() {
    const now = new Date();
    const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    let hash = 2166136261;
    for (let i = 0; i < key.length; i++) {
      hash ^= key.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const idx = Math.abs(hash) % DATA.length;
    return {
      pokemon: DATA[idx],
      dateLabel: now.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    };
  }

  // ==========================================================================
  // Theme & Navigation
  // ==========================================================================
  function toggleTheme() {
    const cur = document.documentElement.getAttribute('data-theme') || 'light';
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('dexora-theme', next); } catch {}
  }

  function initTheme() {
    $('#btn-theme-toggle').addEventListener('click', toggleTheme);
    const gateBtn = $('#gate-theme-toggle');
    if (gateBtn) gateBtn.addEventListener('click', toggleTheme);
  }

  function switchView(view) {
    state.view = view;
    $$('.view-panel').forEach(p => p.classList.toggle('is-active', p.id === `view-${view}`));
    $$('.nav-btn').forEach(b => b.classList.toggle('is-active', b.dataset.view === view));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (view === 'party') {
      renderPartyView();
    }
    if (view === 'trivia') {
      renderTriviaView();
    }
    if (view === 'adventure') {
      if (advUI) advUI.render();
    } else if (advUI) {
      advUI.pause();
    }
    if (view === 'battle') {
      ensureBattleInit();
      setBattleMode(state.battleMode);
    } else {
      if (renderer && renderer.playing) renderer.pause();
      if (partyRenderer && partyRenderer.playing) partyRenderer.pause();
    }
  }

  function initNav() {
    $$('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    $('#brand-home').addEventListener('click', () => switchView('explore'));
    $('#ribbon-go-battle').addEventListener('click', () => switchView('battle'));
    $('#btn-random-pokemon').addEventListener('click', () => {
      const pick = DATA[Math.floor(Math.random() * DATA.length)];
      openModal(pick.id);
    });
  }

  // ==========================================================================
  // Pokémon of the Day Spotlight
  // ==========================================================================
  function renderPotd(p, dateLabel, isPreview = false) {
    state.potdPokemon = p;
    const tint = TYPE_COLORS[p.t[0]] || '#c83b2e';
    const card = $('#potd-card');
    card.style.setProperty('--potd-tint', tint);

    $('#potd-watermark').textContent = formatDex(p.id);
    if (dateLabel) $('#potd-date').textContent = isPreview ? 'Spotlight Preview' : dateLabel;
    const reg = REGIONS[p.g] || { name: 'Unknown', gen: `Gen ${p.g}` };
    $('#potd-region').textContent = `${reg.name} · ${reg.gen}`;
    $('#potd-name').textContent = p.n;
    $('#potd-id').textContent = formatDex(p.id);
    $('#potd-genus').textContent = p.gn || '';
    $('#potd-types').innerHTML = typeBadgesHtml(p.t, true);
    $('#potd-desc').textContent = p.d || 'No Pokédex entry recorded yet.';
    $('#potd-bst').textContent = getBST(p);
    $('#potd-hp').textContent = p.s[0];
    $('#potd-atk').textContent = p.s[1];
    $('#potd-spe').textContent = p.s[5];

    const img = $('#potd-img');
    img.style.opacity = '0.2';
    img.alt = `${p.n} official artwork`;
    img.onload = () => { img.style.opacity = '1'; };
    img.src = artworkUrl(p.id, state.potdShiny);

    $('#potd-shiny').classList.toggle('is-on', state.potdShiny);
  }

  function initPotd() {
    const daily = getDailyPokemon();
    renderPotd(daily.pokemon, daily.dateLabel, false);

    $('#potd-inspect').addEventListener('click', () => openModal(state.potdPokemon.id));
    $('#potd-stage').addEventListener('click', () => openModal(state.potdPokemon.id));
    $('#potd-battle').addEventListener('click', () => {
      state.battleLeftId = state.potdPokemon.id;
      // Pick a worthy rival with similar BST
      const myBst = getBST(state.potdPokemon);
      const rivals = DATA.filter(x => x.id !== state.potdPokemon.id && Math.abs(getBST(x) - myBst) <= 60);
      const rival = rivals.length ? rivals[Math.floor(Math.random() * rivals.length)] : BY_ID.get(6);
      state.battleRightId = rival.id;
      switchView('battle');
      updateBattleMatchup();
    });
    $('#potd-reroll').addEventListener('click', () => {
      state.potdShiny = false;
      const pick = DATA[Math.floor(Math.random() * DATA.length)];
      renderPotd(pick, 'Preview', true);
    });
    $('#potd-shiny').addEventListener('click', () => {
      state.potdShiny = !state.potdShiny;
      renderPotd(state.potdPokemon, null, $('#potd-date').textContent === 'Spotlight Preview');
    });
    $('#potd-cry').addEventListener('click', () => playCry(state.potdPokemon.id));

    // Subtle 3D tilt hover on spotlight artwork
    const stage = $('#potd-stage');
    stage.addEventListener('mousemove', (e) => {
      const r = stage.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      stage.style.transform = `rotateY(${px * 12}deg) rotateX(${-py * 10}deg)`;
    });
    stage.addEventListener('mouseleave', () => {
      stage.style.transform = 'rotateY(0deg) rotateX(0deg)';
    });
  }

  // ==========================================================================
  // Database Explorer: Search, Filters, Sorting, Card Grid
  // ==========================================================================
  function initTypeFilters() {
    const row = $('#type-filter-row');
    const html = TYPES.map(t =>
      `<button class="type-chip" data-type="${t}" style="--chip-color:${TYPE_COLORS[t]}" type="button">
        <span class="swatch"></span>${escapeHtml(t)}
      </button>`
    ).join('');
    row.insertAdjacentHTML('beforeend', html);

    row.addEventListener('click', (e) => {
      const chip = e.target.closest('.type-chip');
      if (!chip) return;
      const t = chip.dataset.type;
      const idx = state.types.indexOf(t);
      if (idx >= 0) {
        state.types.splice(idx, 1);
      } else {
        if (state.types.length >= 2) {
          state.types.shift();
          showToast('Filtering up to 2 combined types.');
        }
        state.types.push(t);
      }
      syncTypeChips();
      state.visibleCount = state.pageSize;
      applyFilters();
    });
  }

  function syncTypeChips() {
    $$('.type-chip').forEach(chip => {
      chip.classList.toggle('is-active', state.types.includes(chip.dataset.type));
    });
  }

  function applyFilters() {
    const q = state.query.trim().toLowerCase().replace(/^#/, '');
    const reg = state.region;
    const cat = state.category;
    const types = state.types;

    let res = DATA.filter(p => {
      if (reg !== 'all' && String(p.g) !== reg) return false;
      if (cat === 'legendary' && !p.leg) return false;
      if (cat === 'mythical' && !p.myth) return false;
      if (cat === 'starter' && !STARTER_IDS.has(p.id)) return false;
      if (cat === 'baby' && !p.baby) return false;
      if (types.length && !types.every(t => p.t.includes(t))) return false;
      if (q) {
        const idStr = String(p.id);
        const padId = idStr.padStart(4, '0');
        const matchName = p.n.toLowerCase().includes(q) || p.slug.includes(q);
        const matchId = idStr === q || padId.includes(q);
        const matchGenus = (p.gn || '').toLowerCase().includes(q);
        const matchAbility = p.ab.some(a => a[0].replace(/-/g, ' ').includes(q));
        if (!matchName && !matchId && !matchGenus && !matchAbility) return false;
      }
      return true;
    });

    // Sort
    const s = state.sort;
    res = res.slice();
    if (s === 'id-asc') res.sort((a, b) => a.id - b.id);
    else if (s === 'id-desc') res.sort((a, b) => b.id - a.id);
    else if (s === 'name-asc') res.sort((a, b) => a.n.localeCompare(b.n));
    else if (s === 'bst-desc') res.sort((a, b) => getBST(b) - getBST(a) || a.id - b.id);
    else if (s === 'hp-desc') res.sort((a, b) => b.s[0] - a.s[0] || a.id - b.id);
    else if (s === 'atk-desc') res.sort((a, b) => b.s[1] - a.s[1] || a.id - b.id);
    else if (s === 'def-desc') res.sort((a, b) => b.s[2] - a.s[2] || a.id - b.id);
    else if (s === 'spa-desc') res.sort((a, b) => b.s[3] - a.s[3] || a.id - b.id);
    else if (s === 'spe-desc') res.sort((a, b) => b.s[5] - a.s[5] || a.id - b.id);

    state.filtered = res;
    renderGrid();
  }

  function renderGrid() {
    const grid = $('#pokemon-grid');
    const empty = $('#empty-state');
    const wrap = $('#load-more-wrap');
    const total = state.filtered.length;
    const shown = Math.min(total, state.visibleCount);

    $('#results-counter').textContent = `Showing ${shown.toLocaleString()} of ${total.toLocaleString()}${total < DATA.length ? ` (${DATA.length.toLocaleString()} total)` : ''}`;

    if (total === 0) {
      grid.innerHTML = '';
      empty.hidden = false;
      wrap.style.display = 'none';
      return;
    }

    empty.hidden = true;
    const slice = state.filtered.slice(0, shown);
    grid.innerHTML = slice.map((p, i) => {
      const tint = TYPE_COLORS[p.t[0]] || '#888';
      const flag = p.myth
        ? `<span class="poke-card-flag is-myth">Mythical</span>`
        : (p.leg ? `<span class="poke-card-flag is-leg">Legendary</span>` : (STARTER_IDS.has(p.id) ? `<span class="poke-card-flag">Starter</span>` : ''));
      const delay = Math.min(i % 24, 12) * 18;
      return `
        <button class="poke-card" data-id="${p.id}" type="button" style="--c-tint:${tint}; animation-delay:${delay}ms">
          <div class="poke-card-top">
            <span class="poke-card-num">${formatDex(p.id)}</span>
            ${flag}
          </div>
          <div class="poke-card-media">
            <img class="poke-card-img" loading="lazy" decoding="async" src="${artworkUrl(p.id)}" alt="${escapeHtml(p.n)}" />
          </div>
          <h3 class="poke-card-name">${escapeHtml(p.n)}</h3>
          <div class="poke-card-meta">
            <div class="type-list">${typeBadgesHtml(p.t)}</div>
            <span class="poke-card-bst">${getBST(p)}</span>
          </div>
        </button>`;
    }).join('');

    if (shown < total) {
      wrap.style.display = 'flex';
      const rem = total - shown;
      $('#btn-load-more').textContent = `Load ${Math.min(state.pageSize, rem)} more Pokémon`;
      $('#load-more-meta').textContent = `${rem.toLocaleString()} remaining`;
    } else {
      wrap.style.display = 'none';
    }
  }

  function resetFilters() {
    state.query = '';
    state.region = 'all';
    state.category = 'all';
    state.sort = 'id-asc';
    state.types = [];
    state.visibleCount = state.pageSize;
    $('#search-input').value = '';
    $('#search-clear').classList.remove('is-visible');
    $('#filter-region').value = 'all';
    $('#filter-class').value = 'all';
    $('#sort-by').value = 'id-asc';
    syncTypeChips();
    applyFilters();
  }

  function initExplorer() {
    initTypeFilters();
    const input = $('#search-input');
    const clearBtn = $('#search-clear');
    let debounce = null;

    input.addEventListener('input', () => {
      state.query = input.value;
      clearBtn.classList.toggle('is-visible', !!state.query);
      clearTimeout(debounce);
      debounce = setTimeout(() => {
        state.visibleCount = state.pageSize;
        applyFilters();
      }, 90);
    });

    clearBtn.addEventListener('click', () => {
      input.value = '';
      state.query = '';
      clearBtn.classList.remove('is-visible');
      state.visibleCount = state.pageSize;
      applyFilters();
      input.focus();
    });

    $('#filter-region').addEventListener('change', (e) => {
      state.region = e.target.value;
      state.visibleCount = state.pageSize;
      applyFilters();
    });

    $('#filter-class').addEventListener('change', (e) => {
      state.category = e.target.value;
      state.visibleCount = state.pageSize;
      applyFilters();
    });

    $('#sort-by').addEventListener('change', (e) => {
      state.sort = e.target.value;
      state.visibleCount = state.pageSize;
      applyFilters();
    });

    $('#btn-reset-filters').addEventListener('click', resetFilters);
    $('#empty-reset').addEventListener('click', resetFilters);

    $('#btn-load-more').addEventListener('click', () => {
      state.visibleCount += state.pageSize;
      renderGrid();
    });

    $('#pokemon-grid').addEventListener('click', (e) => {
      const card = e.target.closest('.poke-card');
      if (card) openModal(Number(card.dataset.id));
    });

    $('#ribbon-total').textContent = DATA.length.toLocaleString();
    applyFilters();
  }

  // ==========================================================================
  // Detailed Pokémon Modal (Stats, Radar, Matchups, Evolution Chain, Moves)
  // ==========================================================================
  function openModal(id) {
    const p = BY_ID.get(id);
    if (!p) return;
    state.modalId = id;
    state.modalShiny = false;

    const modal = $('#detail-modal');
    modal.hidden = false;
    requestAnimationFrame(() => modal.classList.add('is-open'));
    document.body.style.overflow = 'hidden';

    renderModalContent(p);
  }

  function closeModal() {
    const modal = $('#detail-modal');
    modal.classList.remove('is-open');
    document.body.style.overflow = '';
    setTimeout(() => {
      if (!modal.classList.contains('is-open')) modal.hidden = true;
    }, 240);
    state.modalId = null;
  }

  function buildEvolutionTreeHtml(p) {
    const chainMembers = (EVO_CHAINS.get(p.ec) || [p]).slice().sort((a, b) => a.id - b.id);
    if (chainMembers.length <= 1) {
      return `<div class="evo-tree"><span style="font-size:0.88rem; color:var(--ink-muted);">${escapeHtml(p.n)} does not evolve into or from any other Pokémon.</span></div>`;
    }

    // Build parent -> children map
    const memberIds = new Set(chainMembers.map(m => m.id));
    const childrenMap = new Map();
    const roots = [];
    for (const m of chainMembers) {
      if (!m.pf || !memberIds.has(m.pf)) {
        roots.push(m);
      } else {
        if (!childrenMap.has(m.pf)) childrenMap.set(m.pf, []);
        childrenMap.get(m.pf).push(m);
      }
    }

    const nodeHtml = (m) => `
      <button class="evo-node${m.id === p.id ? ' is-current' : ''}" data-evo-id="${m.id}" type="button">
        <img src="${artworkUrl(m.id)}" alt="${escapeHtml(m.n)}" loading="lazy" />
        <div>
          <span class="evo-node-id">${formatDex(m.id)}</span>
          <span class="evo-node-name">${escapeHtml(m.n)}</span>
          ${m.ed ? `<span class="evo-node-cond">${escapeHtml(m.ed)}</span>` : ''}
        </div>
      </button>`;

    // Check for wide branching (like Eevee with 8 evolutions)
    const root = roots[0];
    const stage2 = childrenMap.get(root.id) || [];
    if (stage2.length >= 4) {
      return `
        <div class="evo-tree" style="flex-direction:column; align-items:stretch;">
          <div style="display:flex; justify-content:flex-start;">${nodeHtml(root)}</div>
          <div style="font-size:0.74rem; font-weight:700; text-transform:uppercase; letter-spacing:0.06em; color:var(--ink-muted);">Branches into ${stage2.length} evolutions</div>
          <div class="evo-branch-grid">${stage2.map(nodeHtml).join('')}</div>
        </div>`;
    }

    // Standard BFS stages (1 → 2 → 3)
    const stages = [roots];
    let frontier = roots;
    for (let depth = 0; depth < 3; depth++) {
      const next = [];
      for (const f of frontier) {
        const kids = childrenMap.get(f.id) || [];
        next.push(...kids);
      }
      if (!next.length) break;
      stages.push(next);
      frontier = next;
    }

    return `<div class="evo-tree">` + stages.map((st, idx) => {
      const arrow = idx > 0 ? `<div class="evo-arrow">→</div>` : '';
      return `${arrow}<div class="evo-stage-group">${st.map(nodeHtml).join('')}</div>`;
    }).join('') + `</div>`;
  }

  function buildRadarSvg(stats, color) {
    const cx = 135, cy = 122, R = 88;
    const angles = STAT_SHORT.map((_, i) => -Math.PI / 2 + (i * Math.PI * 2) / 6);
    const pt = (r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];

    const rings = [0.25, 0.5, 0.75, 1].map(f => {
      const coords = angles.map(a => pt(R * f, a).map(v => v.toFixed(1)).join(',')).join(' ');
      return `<polygon points="${coords}" fill="none" stroke="var(--border-strong)" stroke-width="1" />`;
    }).join('');

    const spokes = angles.map(a => {
      const [x, y] = pt(R, a);
      return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-width="1" />`;
    }).join('');

    const dataPts = stats.map((v, i) => {
      const norm = Math.max(0.08, Math.min(1, v / 180));
      return pt(R * norm, angles[i]).map(n => n.toFixed(1)).join(',');
    }).join(' ');

    const labels = angles.map((a, i) => {
      const [x, y] = pt(R + 22, a);
      return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle" fill="var(--ink-muted)" font-size="11" font-weight="700" font-family="JetBrains Mono, monospace">${STAT_SHORT[i]} ${stats[i]}</text>`;
    }).join('');

    return `
      <svg viewBox="0 0 270 244" width="270" height="244" aria-label="Base stat radar chart">
        ${rings}
        ${spokes}
        <polygon points="${dataPts}" fill="${color}" fill-opacity="0.26" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" />
        ${stats.map((v, i) => {
          const [x, y] = pt(R * Math.max(0.08, Math.min(1, v / 180)), angles[i]);
          return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="${color}" />`;
        }).join('')}
        ${labels}
      </svg>`;
  }

  function renderEffectivenessHtml(types) {
    const profile = getDefensiveProfile(types);
    const buckets = {
      quadWeak: [], weak: [], resist: [], quadResist: [], immune: []
    };
    for (const [t, m] of Object.entries(profile)) {
      if (m === 0) buckets.immune.push(t);
      else if (m >= 4) buckets.quadWeak.push(t);
      else if (m >= 2) buckets.weak.push(t);
      else if (m <= 0.25) buckets.quadResist.push(t);
      else if (m <= 0.5) buckets.resist.push(t);
    }

    const row = (label, cls, list) => list.length
      ? `<div class="eff-group"><span class="eff-label ${cls}">${label}</span>${typeBadgesHtml(list)}</div>`
      : '';

    return `
      <div class="eff-groups">
        ${row('4× Weak', 'is-weak', buckets.quadWeak)}
        ${row('2× Weak', 'is-weak', buckets.weak)}
        ${row('½× Resist', 'is-resist', buckets.resist)}
        ${row('¼× Resist', 'is-resist', buckets.quadResist)}
        ${row('0× Immune', 'is-immune', buckets.immune)}
      </div>`;
  }

  function buildSpecialFormsHtml(p) {
    const key = String(p.id);
    const megas = (SPECIAL_FORMS.mega && SPECIAL_FORMS.mega[key]) || [];
    const gmaxs = (SPECIAL_FORMS.gmax && SPECIAL_FORMS.gmax[key]) || [];
    const baseBst = getBST(p);

    const statusPills = `
      <span class="sf-status-row">
        <span class="sf-status-pill ${megas.length ? 'is-mega' : 'is-no'}">
          ${megas.length ? `✦ Mega: Yes${megas.length > 1 ? ` (${megas.length})` : ''}` : 'Mega: No'}
        </span>
        <span class="sf-status-pill ${gmaxs.length ? 'is-gmax' : 'is-no'}">
          ${gmaxs.length ? `◈ G-Max: Yes${gmaxs.length > 1 ? ` (${gmaxs.length})` : ''}` : 'G-Max: No'}
        </span>
      </span>`;

    const renderFormCard = (f, kind) => {
      const fTint = TYPE_COLORS[f.t[0]] || (kind === 'mega' ? '#7c3aed' : '#e11d48');
      const fBst = getBST(f);
      const delta = fBst - baseBst;
      const heightM = (f.h / 10).toFixed(1);
      const weightKg = (f.w / 10).toFixed(1);
      const isGmax = kind === 'gmax';
      const abilityLabel = (f.ab && f.ab.length) ? f.ab.map(formatSlug).join(' / ') : '';
      const imgSrc = specialFormArtworkUrl(f, state.modalShiny);
      const statChips = STAT_SHORT.map((lbl, i) => {
        const diff = f.s[i] - p.s[i];
        const cls = diff > 0 ? ' is-up' : (diff < 0 ? ' is-down' : '');
        return `<span class="sf-stat${cls}"><em>${lbl}</em><strong>${f.s[i]}</strong></span>`;
      }).join('');

      return `
        <article class="sf-card is-${kind}" style="--sf-tint:${fTint}">
          <div class="sf-stage">
            <span class="sf-badge is-${kind}">${isGmax ? 'Gigantamax' : 'Mega Evolution'}</span>
            <img
              class="sf-img"
              data-form-id="${f.id}"
              data-form-home="${f.home ? '1' : '0'}"
              data-form-no-shiny="${f.noShiny ? '1' : '0'}"
              src="${imgSrc}"
              alt="${escapeHtml(f.n)}"
              loading="lazy"
            />
          </div>
          <div class="sf-info">
            <h5 class="sf-name">${escapeHtml(f.n)}</h5>
            <div class="type-list">${typeBadgesHtml(f.t)}</div>
            <div class="sf-meta">
              <span>${isGmax ? `${heightM} m+` : `${heightM} m`}</span>
              <span>·</span>
              <span>${isGmax ? '??? kg' : `${weightKg} kg`}</span>
              ${!isGmax ? `<span>·</span><span class="sf-bst">BST ${fBst}${delta ? ` (${delta > 0 ? '+' : ''}${delta})` : ''}</span>` : ''}
            </div>
            ${abilityLabel ? `<div class="sf-ability">Ability: <strong>${escapeHtml(abilityLabel)}</strong></div>` : ''}
            ${!isGmax ? `<div class="sf-stats">${statChips}</div>` : `<div class="sf-gmax-note">Enormous Dynamax form with a unique signature G-Max Move and heightened HP in battle.</div>`}
            ${f.noShiny ? `<div class="sf-note">Shiny artwork not yet published for this form.</div>` : ''}
          </div>
        </article>`;
    };

    let bodyHtml = '';
    if (!megas.length && !gmaxs.length) {
      bodyHtml = `
        <div class="sf-empty">
          <span><strong>${escapeHtml(p.n)}</strong> cannot Mega Evolve and does not have a Gigantamax form.</span>
        </div>`;
    } else {
      const cards = [
        ...megas.map(f => renderFormCard(f, 'mega')),
        ...gmaxs.map(f => renderFormCard(f, 'gmax')),
      ].join('');
      const missingNote = [];
      if (!megas.length) missingNote.push('cannot Mega Evolve');
      if (!gmaxs.length) missingNote.push('has no Gigantamax form');
      bodyHtml = `
        <div class="sf-grid">${cards}</div>
        ${missingNote.length ? `<p class="sf-partial-note">${escapeHtml(p.n)} ${missingNote.join(' and ')}.</p>` : ''}`;
    }

    return `
      <div class="detail-block">
        <h4 class="sf-heading">
          <span>Mega Evolution &amp; Gigantamax</span>
          ${statusPills}
        </h4>
        ${bodyHtml}
      </div>`;
  }

  function renderModalContent(p) {
    const tint = TYPE_COLORS[p.t[0]] || '#c83b2e';
    const reg = REGIONS[p.g] || { name: 'Unknown', gen: `Gen ${p.g}` };
    const bst = getBST(p);
    const pct = getBstPercentile(bst);
    const heightM = (p.h / 10).toFixed(1);
    const weightKg = (p.w / 10).toFixed(1);
    const heightFtIn = (() => {
      const inches = Math.round((p.h / 10) * 39.3701);
      return `${Math.floor(inches / 12)}'${String(inches % 12).padStart(2, '0')}"`;
    })();
    const weightLbs = ((p.w / 10) * 2.20462).toFixed(1);

    const scroll = $('#modal-scroll');
    scroll.style.setProperty('--m-tint', tint);
    syncModalPartyBtn(p.id);

    scroll.innerHTML = `
      <div class="modal-hero">
        <div class="modal-art-box">
          <div class="modal-art-stage">
            <img class="modal-art-img" id="modal-art-img" src="${artworkUrl(p.id, state.modalShiny)}" alt="${escapeHtml(p.n)}" />
          </div>
          <div style="display:flex; gap:8px;">
            <button class="pill-toggle${state.modalShiny ? ' is-on' : ''}" id="modal-shiny-btn" type="button">✦ Shiny</button>
            <button class="pill-toggle" id="modal-cry-btn" type="button">♪ Play Cry</button>
          </div>
        </div>
        <div>
          <div class="modal-title-row">
            <h2 class="modal-name" id="modal-name">${escapeHtml(p.n)}</h2>
            <span class="dex-code" style="font-size:1.05rem;">${formatDex(p.id)}</span>
          </div>
          <div class="modal-region-line">${escapeHtml(p.gn || 'Pokémon')} · ${reg.name} Region (${reg.gen})${p.myth ? ' · Mythical' : (p.leg ? ' · Legendary' : '')}</div>
          <div class="type-list" style="margin-top:12px;">${typeBadgesHtml(p.t, true)}</div>
          <p class="modal-flavor">${escapeHtml(p.d || 'No Pokédex description available for this entry.')}</p>
          <div class="modal-quick-specs">
            <div class="spec-tile"><span class="spec-label">Height</span><span class="spec-val">${heightM} m <small style="color:var(--ink-muted); font-weight:500;">(${heightFtIn})</small></span></div>
            <div class="spec-tile"><span class="spec-label">Weight</span><span class="spec-val">${weightKg} kg <small style="color:var(--ink-muted); font-weight:500;">(${weightLbs} lb)</small></span></div>
            <div class="spec-tile"><span class="spec-label">Habitat</span><span class="spec-val is-cap">${escapeHtml(p.hab ? formatSlug(p.hab) : 'Unknown')}</span></div>
            <div class="spec-tile"><span class="spec-label">Base Exp</span><span class="spec-val">${p.bx || '—'}</span></div>
          </div>
        </div>
      </div>

      <div class="modal-body">
        <div class="detail-grid-2">
          <div class="detail-block">
            <h4>
              <span>Base Stats</span>
              <span class="stat-view-switch">
                <button type="button" data-sv="bar" class="${state.modalStatView === 'bar' ? 'is-active' : ''}">Bars</button>
                <button type="button" data-sv="radar" class="${state.modalStatView === 'radar' ? 'is-active' : ''}">Radar</button>
              </span>
            </h4>
            <div id="modal-stats-area">
              ${renderStatsArea(p, tint)}
            </div>
            <div class="stat-total-row">
              <span><strong>Base Stat Total:</strong> <span style="font-family:var(--font-mono); font-weight:700;">${bst}</span></span>
              <span style="color:var(--ink-muted); font-size:0.78rem;">Stronger than ${pct}% of all species</span>
            </div>
          </div>

          <div class="detail-block">
            <h4>Abilities &amp; Profile</h4>
            <div class="ability-list">
              ${p.ab.map(([slug, hidden]) => `
                <span class="ability-chip">
                  ${escapeHtml(formatSlug(slug))}
                  ${hidden ? `<span class="hid-tag">Hidden</span>` : ''}
                </span>`).join('')}
            </div>
            <div class="kv-list">
              <div class="kv-item"><span class="k">Capture Rate</span><span class="v">${p.cap} / 255</span></div>
              <div class="kv-item"><span class="k">Base Happiness</span><span class="v">${p.hap}</span></div>
              <div class="kv-item"><span class="k">Growth Rate</span><span class="v">${escapeHtml(formatSlug(p.gr))}</span></div>
              <div class="kv-item"><span class="k">Dex Color</span><span class="v">${escapeHtml(capitalize(p.col))}</span></div>
            </div>
          </div>
        </div>

        <div class="detail-block">
          <h4>Defensive Type Matchups</h4>
          ${renderEffectivenessHtml(p.t)}
        </div>

        <div class="detail-block">
          <h4>Evolution Line</h4>
          ${buildEvolutionTreeHtml(p)}
        </div>

        ${window.REGION_MAPS ? window.REGION_MAPS.renderRegionMapHtml(p, BY_ID) : ''}

        ${buildSpecialFormsHtml(p)}

        <div class="detail-block">
          <h4>
            <span>Latest Pokémon Cards</span>
            <span style="font-size:0.74rem; color:var(--ink-muted); font-weight:500;">9 newest TCG releases · live via TCGdex</span>
          </h4>
          <div class="tcg-grid" id="modal-tcg-area">
            ${Array.from({ length: 9 }, () => `
              <div class="tcg-skeleton">
                <div class="tcg-skel-art"></div>
                <div class="tcg-skel-line"></div>
                <div class="tcg-skel-line is-short"></div>
              </div>`).join('')}
          </div>
        </div>

        <div class="detail-block">
          <h4>
            <span>Notable Level-Up Moves</span>
            <span style="font-size:0.74rem; color:var(--ink-muted); font-weight:500;">Live from PokéAPI</span>
          </h4>
          <div class="moves-list" id="modal-moves-area">
            <span style="font-size:0.84rem; color:var(--ink-muted);">Loading moveset…</span>
          </div>
        </div>
      </div>
    `;

    scroll.scrollTop = 0;

    // Animate stat bars in
    if (state.modalStatView === 'bar') {
      requestAnimationFrame(() => {
        $$('#modal-stats-area .stat-fill').forEach(bar => {
          bar.style.width = bar.dataset.w;
        });
      });
    }

    // Wire modal internal controls
    $('#modal-shiny-btn').addEventListener('click', (e) => {
      state.modalShiny = !state.modalShiny;
      e.currentTarget.classList.toggle('is-on', state.modalShiny);
      $('#modal-art-img').src = artworkUrl(p.id, state.modalShiny);
      $$('#modal-scroll .sf-img').forEach(img => {
        img.src = specialFormArtworkUrl({
          id: Number(img.dataset.formId),
          home: img.dataset.formHome === '1',
          noShiny: img.dataset.formNoShiny === '1'
        }, state.modalShiny);
      });
    });
    $('#modal-cry-btn').addEventListener('click', () => playCry(p.id));

    $$('.stat-view-switch button').forEach(btn => {
      btn.addEventListener('click', () => {
        state.modalStatView = btn.dataset.sv;
        $$('.stat-view-switch button').forEach(b => b.classList.toggle('is-active', b === btn));
        $('#modal-stats-area').innerHTML = renderStatsArea(p, tint);
        if (state.modalStatView === 'bar') {
          requestAnimationFrame(() => {
            $$('#modal-stats-area .stat-fill').forEach(bar => { bar.style.width = bar.dataset.w; });
          });
        }
      });
    });

    $$('#modal-scroll .evo-node').forEach(node => {
      node.addEventListener('click', () => openModal(Number(node.dataset.evoId)));
    });

    if (window.REGION_MAPS) {
      window.REGION_MAPS.bindRegionMapInteractions(scroll, (evoId) => openModal(evoId));
    }
    loadLatestTcgCards(p.id, p.n);
    loadLiveMoves(p.id);
  }

  function renderStatsArea(p, tint) {
    if (state.modalStatView === 'radar') {
      return `<div class="radar-wrap">${buildRadarSvg(p.s, tint)}</div>`;
    }
    return `<div class="stat-rows">` + p.s.map((val, i) => {
      const pct = Math.min(100, Math.round((val / 200) * 100));
      return `
        <div class="stat-row">
          <span class="stat-name">${STAT_LABELS[i]}</span>
          <span class="stat-num">${val}</span>
          <div class="stat-track">
            <div class="stat-fill" data-w="${pct}%" style="background:${STAT_COLORS[i]}"></div>
          </div>
        </div>`;
    }).join('') + `</div>`;
  }

  async function loadLiveMoves(id) {
    const area = $('#modal-moves-area');
    if (!area) return;
    if (MOVES_CACHE.has(id)) {
      renderMoves(MOVES_CACHE.get(id));
      return;
    }
    try {
      const resp = await fetch(`https://pokeapi.co/api/v2/pokemon/${id}`);
      if (!resp.ok) throw new Error('API error');
      const data = await resp.json();
      const lvMoves = [];
      for (const entry of (data.moves || [])) {
        const lvDetail = (entry.version_group_details || []).find(d => d.move_learn_method && d.move_learn_method.name === 'level-up');
        if (lvDetail) {
          lvMoves.push({ name: entry.move.name, lv: lvDetail.level_learned_at });
        }
      }
      lvMoves.sort((a, b) => a.lv - b.lv || a.name.localeCompare(b.name));
      const trimmed = lvMoves.slice(0, 12);
      MOVES_CACHE.set(id, trimmed);
      if (state.modalId === id) renderMoves(trimmed);
    } catch {
      if (state.modalId === id) {
        area.innerHTML = `<span style="font-size:0.84rem; color:var(--ink-muted);">Moves could not be loaded right now.</span>`;
      }
    }
  }

  function renderMoves(list) {
    const area = $('#modal-moves-area');
    if (!area) return;
    if (!list.length) {
      area.innerHTML = `<span style="font-size:0.84rem; color:var(--ink-muted);">No standard level-up moves listed.</span>`;
      return;
    }
    area.innerHTML = list.map(m =>
      `<div class="move-pill"><span>${escapeHtml(formatSlug(m.name))}</span><span class="m-lv">Lv. ${m.lv || '—'}</span></div>`
    ).join('');
  }

  function formatTcgDate(iso) {
    if (!iso) return '';
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    if (!m) return iso;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const mo = months[Number(m[2]) - 1] || m[2];
    return `${mo} ${Number(m[3])}, ${m[1]}`;
  }

  async function fetchTcgSets() {
    if (tcgSetsPromise) return tcgSetsPromise;
    tcgSetsPromise = (async () => {
      const resp = await fetch('https://api.tcgdex.net/v2/graphql', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: 'query { sets { id name releaseDate serie { id name } } }'
        })
      });
      if (!resp.ok) throw new Error('TCGdex sets error');
      const json = await resp.json();
      const map = new Map();
      for (const s of (json?.data?.sets || [])) {
        map.set(s.id, {
          name: s.name || s.id,
          releaseDate: s.releaseDate || '',
          serieId: s.serie?.id || '',
          serieName: s.serie?.name || ''
        });
      }
      return map;
    })();
    try {
      return await tcgSetsPromise;
    } catch (err) {
      tcgSetsPromise = null;
      throw err;
    }
  }

  async function loadLatestTcgCards(id, name) {
    const area = $('#modal-tcg-area');
    if (!area) return;
    if (TCG_CACHE.has(id)) {
      renderTcgCards(TCG_CACHE.get(id), name);
      return;
    }
    try {
      const [setMap, resp] = await Promise.all([
        fetchTcgSets(),
        fetch('https://api.tcgdex.net/v2/graphql', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: `query { cards(filters: { dexId: ${Number(id)} }) { id name localId image rarity set { id name } } }`
          })
        })
      ]);
      if (!resp.ok) throw new Error('TCGdex cards error');
      const json = await resp.json();
      const raw = json?.data?.cards || [];
      const enriched = raw
        .filter(c => c && c.image)
        .map(c => {
          const sm = setMap.get(c.set?.id) || {};
          return {
            id: c.id,
            name: c.name || name,
            localId: c.localId || '',
            imageBase: c.image,
            rarity: c.rarity && c.rarity !== 'None' ? c.rarity : '',
            setName: sm.name || c.set?.name || 'Pokémon TCG',
            releaseDate: sm.releaseDate || '',
            isPocket: sm.serieId === 'tcgp'
          };
        })
        .sort((a, b) => (b.releaseDate.localeCompare(a.releaseDate)) || b.id.localeCompare(a.id));

      // Prefer physical TCG cards; fall back to TCG Pocket if fewer than 9 exist
      const physical = enriched.filter(c => !c.isPocket);
      const pocket = enriched.filter(c => c.isPocket);
      const latest = [...physical.slice(0, 9)];
      if (latest.length < 9) {
        latest.push(...pocket.slice(0, 9 - latest.length));
      }

      TCG_CACHE.set(id, latest);
      if (state.modalId === id) renderTcgCards(latest, name);
    } catch {
      if (state.modalId === id) {
        area.innerHTML = `<div class="tcg-empty">Latest TCG cards could not be loaded right now. Check your connection and try again.</div>`;
      }
    }
  }

  function renderTcgCards(cards, name) {
    const area = $('#modal-tcg-area');
    if (!area) return;
    if (!cards.length) {
      area.innerHTML = `<div class="tcg-empty">No imaged Pokémon TCG cards found for <strong>${escapeHtml(name)}</strong> yet.</div>`;
      return;
    }
    area.innerHTML = cards.map((c, idx) => `
      <button class="tcg-card" type="button" data-tcg-idx="${idx}" aria-label="View larger image of ${escapeHtml(c.name)} card from ${escapeHtml(c.setName)}">
        <div class="tcg-art-wrap">
          <img
            src="${escapeHtml(c.imageBase)}/low.webp"
            alt="${escapeHtml(c.name)} — ${escapeHtml(c.setName)}"
            loading="lazy"
          />
          ${c.isPocket ? `<span class="tcg-pocket-tag">TCG Pocket</span>` : ''}
        </div>
        <div class="tcg-meta">
          <span class="tcg-name">${escapeHtml(c.name)}</span>
          <span class="tcg-set">${escapeHtml(c.setName)}${c.localId ? ` · #${escapeHtml(c.localId)}` : ''}</span>
          <div class="tcg-sub-row">
            ${c.releaseDate ? `<span class="tcg-date">${escapeHtml(formatTcgDate(c.releaseDate))}</span>` : ''}
            ${c.rarity ? `<span class="tcg-rarity">${escapeHtml(c.rarity)}</span>` : ''}
          </div>
        </div>
      </button>`).join('');

    // Fallback to high.webp or remove broken image shimmer
    $$('#modal-tcg-area .tcg-art-wrap img').forEach((img, idx) => {
      const c = cards[idx];
      img.addEventListener('error', () => {
        if (!img.dataset.fallback) {
          img.dataset.fallback = '1';
          img.src = `${c.imageBase}/high.webp`;
        } else {
          img.parentElement.classList.add('is-broken');
        }
      });
    });

    $$('#modal-tcg-area .tcg-card').forEach(btn => {
      btn.addEventListener('click', () => {
        const card = cards[Number(btn.dataset.tcgIdx)];
        if (card) openCardLightbox(card);
      });
    });
  }

  function openCardLightbox(card) {
    const lb = $('#card-lightbox');
    const img = $('#card-lightbox-img');
    img.dataset.fallback = '';
    img.src = `${card.imageBase}/high.webp`;
    img.alt = `${card.name} — ${card.setName}`;
    img.onerror = () => {
      if (!img.dataset.fallback) {
        img.dataset.fallback = '1';
        img.src = `${card.imageBase}/low.webp`;
      }
    };
    $('#card-lightbox-title').textContent = card.name;
    const parts = [card.setName];
    if (card.localId) parts.push(`#${card.localId}`);
    if (card.rarity) parts.push(card.rarity);
    if (card.releaseDate) parts.push(formatTcgDate(card.releaseDate));
    if (card.isPocket) parts.push('TCG Pocket');
    $('#card-lightbox-sub').textContent = parts.join(' · ');
    lb.hidden = false;
    requestAnimationFrame(() => lb.classList.add('is-open'));
  }

  function closeCardLightbox() {
    const lb = $('#card-lightbox');
    if (!lb || lb.hidden) return;
    lb.classList.remove('is-open');
    setTimeout(() => {
      if (!lb.classList.contains('is-open')) lb.hidden = true;
    }, 200);
  }

  function initModal() {
    $('#modal-close').addEventListener('click', closeModal);
    $('#detail-modal').addEventListener('click', (e) => {
      if (e.target.id === 'detail-modal') closeModal();
    });
    $('#card-lightbox-close').addEventListener('click', closeCardLightbox);
    $('#card-lightbox').addEventListener('click', (e) => {
      if (e.target.id === 'card-lightbox') closeCardLightbox();
    });
    $('#modal-prev').addEventListener('click', () => {
      if (!state.modalId) return;
      openModal(state.modalId <= 1 ? DATA.length : state.modalId - 1);
    });
    $('#modal-next').addEventListener('click', () => {
      if (!state.modalId) return;
      openModal(state.modalId >= DATA.length ? 1 : state.modalId + 1);
    });
    $('#modal-party-btn').addEventListener('click', () => {
      if (!state.modalId) return;
      togglePokemonInParty(state.modalId);
    });
    $('#modal-send-battle').addEventListener('click', () => {
      if (!state.modalId) return;
      state.battleLeftId = state.modalId;
      state.battleMode = '1v1';
      closeModal();
      switchView('battle');
      updateBattleMatchup();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!$('#card-lightbox').hidden) { closeCardLightbox(); return; }
        if (!$('#party-full-modal').hidden) { closePartyFullModal(); return; }
      }
      if (state.modalId == null) return;
      if (e.key === 'Escape') closeModal();
      else if (e.key === 'ArrowLeft') openModal(state.modalId <= 1 ? DATA.length : state.modalId - 1);
      else if (e.key === 'ArrowRight') openModal(state.modalId >= DATA.length ? 1 : state.modalId + 1);
    });
  }

  // ==========================================================================
  // Who Would Win — Battle Predictor & 10-Second Animated Video Arena
  // ==========================================================================
  let battleInitialized = false;

  function ensureBattleInit() {
    if (!battleInitialized) {
      battleInitialized = true;
      initBattleControls();
    }
    updateBattleMatchup();
  }

  function bindCombo(side) {
    const input = $(`#input-${side}`);
    const dropdown = $(`#dropdown-${side}`);

    const renderOpts = (query) => {
      const q = query.trim().toLowerCase().replace(/^#/, '');
      const list = q
        ? DATA.filter(p => p.n.toLowerCase().includes(q) || String(p.id) === q || String(p.id).padStart(4, '0').includes(q)).slice(0, 18)
        : DATA.slice(0, 18);
      if (!list.length) {
        dropdown.innerHTML = `<div style="padding:10px; font-size:0.84rem; color:var(--ink-muted);">No Pokémon found</div>`;
      } else {
        dropdown.innerHTML = list.map(p => `
          <button class="combo-opt" data-id="${p.id}" type="button" role="option">
            <img src="${miniSpriteUrl(p.id)}" alt="" loading="lazy" />
            <span class="combo-opt-name">${escapeHtml(p.n)}</span>
            <span class="combo-opt-num">${formatDex(p.id)}</span>
          </button>`).join('');
      }
      dropdown.classList.add('is-open');
    };

    input.addEventListener('focus', () => {
      input.select();
      renderOpts('');
    });
    input.addEventListener('input', () => renderOpts(input.value));
    dropdown.addEventListener('mousedown', (e) => {
      const opt = e.target.closest('.combo-opt');
      if (!opt) return;
      e.preventDefault();
      const id = Number(opt.dataset.id);
      if (side === 'left') state.battleLeftId = id;
      else state.battleRightId = id;
      dropdown.classList.remove('is-open');
      input.blur();
      updateBattleMatchup();
    });
    input.addEventListener('blur', () => {
      setTimeout(() => {
        dropdown.classList.remove('is-open');
        const cur = BY_ID.get(side === 'left' ? state.battleLeftId : state.battleRightId);
        if (cur) input.value = cur.n;
      }, 130);
    });
  }

  function initBattleControls() {
    bindCombo('left');
    bindCombo('right');

    const oneVoneCallbacks = {
      onTime: (t, dur) => {
        $('#battle-scrubber').value = t.toFixed(2);
        $('#battle-time').textContent = `${t.toFixed(1)}s`;
        // Highlight current timeline log step
        const events = renderer && renderer.prediction ? renderer.prediction.script.events : [];
        $$('#battle-log-strip .log-step').forEach((el, idx) => {
          const ev = events[idx];
          if (!ev) return;
          const active = idx < events.length
            ? (t >= ev.start && t <= ev.end)
            : false;
          el.classList.toggle('is-now', active);
        });
      },
      onState: (st) => {
        const overlay = $('#cinema-overlay');
        const playBtn = $('#btn-play-pause');
        if (st === 'playing') {
          overlay.classList.add('is-hidden');
          playBtn.textContent = 'Pause';
        } else if (st === 'paused') {
          playBtn.textContent = 'Resume';
        } else if (st === 'ended') {
          playBtn.textContent = 'Replay';
          overlay.classList.remove('is-hidden');
          $('#btn-cinema-start').innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg> Watch Again`;
        } else {
          playBtn.textContent = 'Play';
          overlay.classList.remove('is-hidden');
          $('#btn-cinema-start').innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 3 20 12 6 21 6 3"/></svg> View Battle Simulation`;
        }
      },
      onFallback: () => {
        setBattleDim('2d', { silentFallback: true });
      }
    };

    renderer2d = new window.BattleRenderer($('#battle-canvas'), oneVoneCallbacks);
    if (window.DEX_BATTLE_3D && $('#battle-3d-host')) {
      renderer3d = new window.DEX_BATTLE_3D.Battle3DRenderer($('#battle-3d-host'), {
        mode: '1v1',
        callbacks: oneVoneCallbacks
      });
    }
    renderer = (battleDim === '3d' && renderer3d) ? renderer3d : renderer2d;
    syncBattleDimDom();

    $$('[data-battle-dim]').forEach(btn => {
      btn.addEventListener('click', () => setBattleDim(btn.dataset.battleDim));
    });

    $('#btn-swap-fighters').addEventListener('click', () => {
      [state.battleLeftId, state.battleRightId] = [state.battleRightId, state.battleLeftId];
      updateBattleMatchup();
    });

    $('#btn-random-matchup').addEventListener('click', () => {
      const a = DATA[Math.floor(Math.random() * DATA.length)];
      let b = DATA[Math.floor(Math.random() * DATA.length)];
      if (b.id === a.id) b = DATA[(a.id + 42) % DATA.length];
      state.battleLeftId = a.id;
      state.battleRightId = b.id;
      updateBattleMatchup();
    });

    $$('.preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const [a, b] = btn.dataset.pair.split(',').map(Number);
        state.battleLeftId = a;
        state.battleRightId = b;
        updateBattleMatchup();
      });
    });

    $('#btn-cinema-start').addEventListener('click', () => renderer.play(true));
    $('#btn-play-pause').addEventListener('click', () => {
      if (renderer.playing) renderer.pause();
      else renderer.play(renderer.time >= 9.95);
    });
    $('#btn-replay').addEventListener('click', () => renderer.play(true));

    $('#battle-scrubber').addEventListener('input', (e) => {
      if (renderer.playing) renderer.pause();
      $('#cinema-overlay').classList.add('is-hidden');
      renderer.seek(Number(e.target.value));
    });

    $('#btn-sfx-toggle').addEventListener('click', (e) => {
      const on = !e.currentTarget.classList.contains('is-on');
      e.currentTarget.classList.toggle('is-on', on);
      renderer.setSfx(on);
    });
  }

  function renderFighterCard(side, p, isWinner) {
    const slot = $(`#slot-${side}`);
    const tint = TYPE_COLORS[p.t[0]] || '#888';
    slot.style.setProperty('--f-tint', tint);
    slot.classList.toggle('is-winner', isWinner);
    $(`#input-${side}`).value = p.n;

    const reg = REGIONS[p.g] || { name: 'Unknown' };
    $(`#preview-${side}`).innerHTML = `
      <div class="fighter-art-wrap">
        <img src="${artworkUrl(p.id)}" alt="${escapeHtml(p.n)}" />
      </div>
      <div class="fighter-info">
        <span class="dex-code">${formatDex(p.id)} · ${reg.name}</span>
        <h3>${escapeHtml(p.n)}</h3>
        <div class="type-list">${typeBadgesHtml(p.t)}</div>
        <div class="fighter-bst">BST ${getBST(p)} · SPE ${p.s[5]}</div>
      </div>`;
  }

  function updateBattleMatchup() {
    const a = BY_ID.get(state.battleLeftId) || BY_ID.get(6);
    const b = BY_ID.get(state.battleRightId) || BY_ID.get(9);
    const pred = window.DEX_BATTLE.predictMatchup(a, b);

    renderFighterCard('left', a, pred.winnerSide === 'left');
    renderFighterCard('right', b, pred.winnerSide === 'right');

    const cL = TYPE_COLORS[a.t[0]] || '#e05a2b';
    const cR = TYPE_COLORS[b.t[0]] || '#2e86de';

    $('#prediction-verdict').innerHTML = `<span>${escapeHtml(pred.winner.n)}</span> holds the edge`;
    $('#prediction-confidence').textContent = `${pred.confidenceLabel} · ${pred.winProb}% Win Odds`;

    $('#prob-label-left').innerHTML = `${escapeHtml(a.n)} <span class="pct" style="color:${cL}">${pred.probA}%</span>`;
    $('#prob-label-right').innerHTML = `<span class="pct" style="color:${cR}">${pred.probB}%</span> ${escapeHtml(b.n)}`;

    $('#prob-seg-left').style.width = `${pred.probA}%`;
    $('#prob-seg-left').style.background = cL;
    $('#prob-seg-right').style.width = `${pred.probB}%`;
    $('#prob-seg-right').style.background = cR;

    $('#reasons-list').innerHTML = pred.reasons.map(r => `
      <li class="reason-item">
        <span class="reason-icon" aria-hidden="true">${r.icon}</span>
        <div>
          <strong>${escapeHtml(r.title)}</strong>
          <p>${escapeHtml(r.text)}</p>
        </div>
      </li>`).join('');

    $('#compare-bars').innerHTML = STAT_SHORT.map((lbl, i) => {
      const va = a.s[i], vb = b.s[i];
      const max = Math.max(va, vb, 100);
      return `
        <div class="cmp-row">
          <span class="cmp-val left${va > vb ? ' is-lead' : ''}">${va}</span>
          <div class="cmp-track left"><div class="cmp-fill" style="width:${Math.round((va / max) * 100)}%; background:${cL}"></div></div>
          <span class="cmp-label">${lbl}</span>
          <div class="cmp-track right"><div class="cmp-fill" style="width:${Math.round((vb / max) * 100)}%; background:${cR}"></div></div>
          <span class="cmp-val right${vb > va ? ' is-lead' : ''}">${vb}</span>
        </div>`;
    }).join('');

    // Render battle script timeline steps
    $('#battle-log-strip').innerHTML = pred.script.events.map(ev => `
      <div class="log-step">
        <span class="lt">${ev.start.toFixed(1)}s – ${ev.end.toFixed(1)}s</span>
        <strong>${escapeHtml(ev.attackerName)} · ${escapeHtml(ev.moveName)}</strong>
        <span style="color:var(--ink-muted);">${ev.effLabel ? escapeHtml(ev.effLabel) : `-${ev.damageNum} HP`}</span>
      </div>`).join('');

    lastPrediction = pred;
    if (renderer) renderer.setMatchup(pred);
  }

  // ==========================================================================
  // Profile Selection Gate (Link & Rylo)
  // ==========================================================================
  function rematchBadgeHtml(text) {
    return `<span class="rematch-badge"><span class="rb-dot" aria-hidden="true"></span>${escapeHtml(text)}</span>`;
  }

  function advCrownHtml(size = 'md') {
    const svg = window.DEX_ADVENTURE_UI ? window.DEX_ADVENTURE_UI.CROWN_SVG : '★';
    return `<span class="adv-crown-badge is-${size}" title="Adventure Master — Beat all 100 stages!" aria-label="Adventure Master badge">${svg}</span>`;
  }

  function renderProfileGate() {
    const wrap = $('#profile-cards');
    if (!wrap) return;
    const rematch = profileMgr.getRematchStatus();
    wrap.innerHTML = PROFILE_ORDER.map(id => {
      const prof = PROFILES[id];
      const isUpdated = !!rematch.updated[id];
      const advProg = advMgr ? advMgr.getProgress(id) : { highestCleared: 0, completed: false };
      return `
        <button class="profile-card${isUpdated ? ' has-update' : ''}${advProg.completed ? ' is-adv-champion' : ''}" data-profile="${id}" type="button" style="--p-accent:${prof.accent}">
          <div class="profile-avatar-ring${advProg.completed ? ' is-champion' : ''}">
            <img src="${artworkUrl(prof.avatarId)}" alt="${escapeHtml(prof.avatarName)}" />
            ${advProg.completed ? advCrownHtml('lg') : ''}
          </div>
          <h2 class="profile-card-name">${escapeHtml(prof.name)}</h2>
          <span class="profile-card-sub">Partner: ${escapeHtml(prof.avatarName)} · ${escapeHtml(prof.tagline)}</span>
          ${advProg.completed
            ? `<span class="adv-profile-pill is-done">${window.DEX_ADVENTURE_UI ? window.DEX_ADVENTURE_UI.CROWN_SVG : '★'} Adventure Master · 100/100</span>`
            : (advProg.highestCleared > 0 ? `<span class="adv-profile-pill">Adventure: ${advProg.highestCleared}/100</span>` : '')}
          ${isUpdated ? rematchBadgeHtml('Party updated · Time for a rematch!') : ''}
        </button>`;
    }).join('');
  }

  function showProfileGate() {
    renderProfileGate();
    $('#profile-gate').classList.remove('is-hidden');
    document.body.style.overflow = 'hidden';
  }

  function hideProfileGate() {
    $('#profile-gate').classList.add('is-hidden');
    if (state.modalId == null) document.body.style.overflow = '';
  }

  function syncTrainerChrome() {
    const prof = profileMgr.getProfile();
    const party = profileMgr.getParty();
    const rematch = profileMgr.getRematchStatus();
    const advDone = advMgr ? advMgr.isCompleted(prof.id) : false;
    const pill = $('#btn-switch-profile');
    if (pill) {
      pill.style.setProperty('--p-accent', prof.accent);
      pill.classList.toggle('has-update', rematch.anyUpdated);
      pill.classList.toggle('is-adv-champion', advDone);
      pill.title = advDone
        ? `${prof.name} · Adventure Master (100/100) — tap to switch profile`
        : rematch.anyUpdated
          ? 'A party was updated since the last battle — time for a rematch!'
          : 'Switch trainer profile';
      $('#active-avatar-img').src = miniSpriteUrl(prof.avatarId);
      $('#active-avatar-img').alt = prof.avatarName;
      $('#active-trainer-name').textContent = prof.name;
      const advBadge = $('#active-adv-badge');
      if (advBadge) advBadge.hidden = !advDone;
    }
    $$('.nav-party-badge').forEach(badge => {
      badge.textContent = `${party.length}/${MAX_PARTY}`;
    });
    if (state.modalId != null) syncModalPartyBtn(state.modalId);
  }

  let pinTargetId = null;
  let pinBuffer = '';
  let pinBusy = false;

  function unlockProfile(picked) {
    profileMgr.setActiveProfile(picked);
    state.pbLeftId = picked;
    if (state.pbRightId === picked) {
      state.pbRightId = PROFILE_ORDER.find(id => id !== picked) || 'rylo';
    }
    syncTrainerChrome();
    hideProfileGate();
    if (state.view === 'party') renderPartyView();
    if (state.view === 'battle' && state.battleMode === 'party') renderPartyBattleView();
    state.trivia.screen = 'menu';
    state.trivia.questions = [];
    state.trivia.answers = [];
    state.trivia.lastOutcome = null;
    if (state.view === 'trivia') renderTriviaView();
    if (advUI) {
      advUI.resetForProfile();
      if (state.view === 'adventure') advUI.render();
    }
    showToast(`Welcome, ${profileMgr.getProfile().name}!`);
  }

  let pinEls = null;
  function getPinEls() {
    if (!pinEls) {
      const dotsWrap = $('#pin-dots');
      pinEls = {
        modal: $('#pin-modal'),
        dialog: $('#pin-dialog'),
        avatar: $('#pin-avatar-img'),
        title: $('#pin-title'),
        sub: $('#pin-sub'),
        error: $('#pin-error'),
        dotsWrap,
        dots: Array.from(dotsWrap.querySelectorAll('.pin-dot'))
      };
    }
    return pinEls;
  }

  function updatePinDots(isError = false) {
    const { dotsWrap, dots } = getPinEls();
    if (dotsWrap.classList.contains('is-error') !== isError) {
      dotsWrap.classList.toggle('is-error', isError);
    }
    const len = pinBuffer.length;
    for (let i = 0; i < dots.length; i++) {
      const filled = i < len;
      if (dots[i].classList.contains('is-filled') !== filled) {
        dots[i].classList.toggle('is-filled', filled);
      }
    }
  }

  function clearPinError() {
    const { error } = getPinEls();
    if (error.textContent !== '') error.textContent = '';
  }

  function openPinModal(profileId) {
    const prof = PROFILES[profileId];
    if (!prof) return;
    pinTargetId = profileId;
    pinBuffer = '';
    pinBusy = false;
    const els = getPinEls();
    els.dialog.style.setProperty('--p-accent', prof.accent);
    els.dialog.classList.remove('is-shaking');
    const nextSrc = artworkUrl(prof.avatarId);
    if (els.avatar.getAttribute('src') !== nextSrc) {
      els.avatar.src = nextSrc;
    }
    els.avatar.alt = prof.avatarName;
    const pinAdvBadge = $('#pin-adv-badge');
    if (pinAdvBadge) pinAdvBadge.hidden = !(advMgr && advMgr.isCompleted(profileId));
    els.title.textContent = `Enter ${prof.name}’s PIN`;
    els.sub.textContent = 'Enter your 4-digit PIN to unlock this profile.';
    clearPinError();
    updatePinDots(false);
    els.modal.hidden = false;
    requestAnimationFrame(() => els.modal.classList.add('is-open'));
  }

  function closePinModal() {
    const { modal } = getPinEls();
    modal.classList.remove('is-open');
    setTimeout(() => { if (!modal.classList.contains('is-open')) modal.hidden = true; }, 180);
    pinTargetId = null;
    pinBuffer = '';
    pinBusy = false;
  }

  async function handlePinDigit(digit) {
    if (!pinTargetId || pinBusy || pinBuffer.length >= 4) return;
    pinBuffer += digit;
    clearPinError();
    updatePinDots(false);

    if (pinBuffer.length === 4) {
      pinBusy = true;
      const target = pinTargetId;
      const entered = pinBuffer;
      const ok = await verifyPin(target, entered);
      if (target !== pinTargetId) return;
      if (ok) {
        closePinModal();
        unlockProfile(target);
      } else {
        const els = getPinEls();
        updatePinDots(true);
        els.error.textContent = 'Incorrect PIN — please try again.';
        els.dialog.classList.remove('is-shaking');
        requestAnimationFrame(() => {
          if (pinTargetId === target) els.dialog.classList.add('is-shaking');
        });
        setTimeout(() => {
          if (pinTargetId === target) {
            pinBuffer = '';
            pinBusy = false;
            updatePinDots(false);
          }
        }, 420);
      }
    }
  }

  function handlePinAction(action) {
    if (!pinTargetId || pinBusy) return;
    if (action === 'clear') {
      if (!pinBuffer.length) { clearPinError(); return; }
      pinBuffer = '';
      clearPinError();
      updatePinDots(false);
    } else if (action === 'back') {
      if (!pinBuffer.length) { clearPinError(); return; }
      pinBuffer = pinBuffer.slice(0, -1);
      clearPinError();
      updatePinDots(false);
    }
  }

  function initProfileGate() {
    renderProfileGate();
    $('#profile-cards').addEventListener('click', (e) => {
      const card = e.target.closest('.profile-card');
      if (!card) return;
      openPinModal(card.dataset.profile);
    });

    const keypad = $('#pin-keypad');
    const triggerPinBtn = (btn) => {
      if (btn.dataset.pinKey != null) handlePinDigit(btn.dataset.pinKey);
      else if (btn.dataset.pinAction) handlePinAction(btn.dataset.pinAction);
    };
    keypad.addEventListener('pointerdown', (e) => {
      const btn = e.target.closest('.pin-key');
      if (!btn || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      btn.classList.add('is-pressed');
      triggerPinBtn(btn);
      setTimeout(() => btn.classList.remove('is-pressed'), 100);
    });
    // Support keyboard activation (Enter/Space) without double-firing on pointer taps
    keypad.addEventListener('click', (e) => {
      if (e.detail !== 0) return;
      const btn = e.target.closest('.pin-key');
      if (btn) triggerPinBtn(btn);
    });

    $('#pin-cancel').addEventListener('click', closePinModal);
    $('#pin-modal').addEventListener('click', (e) => {
      if (e.target.id === 'pin-modal') closePinModal();
    });

    document.addEventListener('keydown', (e) => {
      if ($('#pin-modal').hidden) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handlePinDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handlePinAction('back');
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closePinModal();
      }
    });

    $('#btn-switch-profile').addEventListener('click', showProfileGate);

    profileMgr.onChange((_id, _store, reason) => {
      syncTrainerChrome();
      if (state.view === 'party') renderPartyView();
      if (state.view === 'battle' && state.battleMode === 'party' && reason !== 'battle') {
        renderPartyBattleView();
      }
      if (reason === 'battle') {
        $$('.pb-team-card .rematch-badge').forEach(el => el.remove());
        $$('.pb-trainer-btn .pb-btn-dot').forEach(el => el.remove());
      }
    });

    // Always show the profile selection screen FIRST when opening the app
    showProfileGate();
  }

  // ==========================================================================
  // Party Helpers, Detail Modal Button & Party Full Warning Dialog
  // ==========================================================================
  function syncModalPartyBtn(pokemonId) {
    const btn = $('#modal-party-btn');
    if (!btn) return;
    const prof = profileMgr.getProfile();
    const inParty = profileMgr.isInParty(pokemonId);
    if (inParty) {
      btn.textContent = `✓ In ${prof.name}’s Party (Remove)`;
      btn.classList.add('is-in-party');
      btn.classList.remove('btn-primary');
      btn.classList.add('btn-secondary');
    } else {
      btn.textContent = `+ Add to ${prof.name}’s Party`;
      btn.classList.remove('is-in-party');
      btn.classList.remove('btn-secondary');
      btn.classList.add('btn-primary');
    }
  }

  function tryAddToParty(pokemonId) {
    const p = BY_ID.get(Number(pokemonId));
    if (!p) return;
    const prof = profileMgr.getProfile();
    const res = profileMgr.addToParty(p.id);
    if (res.ok) {
      showToast(`Added ${p.n} to ${prof.name}’s party (${res.party.length}/${MAX_PARTY})!`);
      return;
    }
    if (res.reason === 'duplicate') {
      showToast(`${p.n} is already in ${prof.name}’s party.`);
      return;
    }
    if (res.reason === 'full') {
      openPartyFullModal(p);
    }
  }

  function togglePokemonInParty(pokemonId) {
    const p = BY_ID.get(Number(pokemonId));
    if (!p) return;
    const prof = profileMgr.getProfile();
    if (profileMgr.isInParty(p.id)) {
      profileMgr.removeByPokemonId(p.id);
      showToast(`Removed ${p.n} from ${prof.name}’s party.`);
    } else {
      tryAddToParty(p.id);
    }
  }

  function openPartyFullModal(pokemonToAdd) {
    state.pendingAddId = pokemonToAdd.id;
    const prof = profileMgr.getProfile();
    const party = profileMgr.getParty();
    $('#pf-title').textContent = `${prof.name}’s party is full (6/6)`;
    $('#pf-desc').textContent = `To add ${pokemonToAdd.n}, you need to remove one of the Pokémon from ${prof.name}’s party first. Remove one below to swap it in, or manage the full team.`;

    $('#pf-list').innerHTML = party.map((id, idx) => {
      const m = BY_ID.get(id);
      if (!m) return '';
      return `
        <div class="full-party-row">
          <img src="${miniSpriteUrl(m.id)}" alt="" />
          <div class="fp-info">
            <span class="fp-name">${escapeHtml(m.n)}</span>
            <span class="fp-meta">${formatDex(m.id)} · BST ${getBST(m)}</span>
          </div>
          <button class="mini-action-btn is-danger" data-pf-remove="${idx}" type="button">Remove</button>
        </div>`;
    }).join('');

    const modal = $('#party-full-modal');
    modal.hidden = false;
    requestAnimationFrame(() => modal.classList.add('is-open'));
  }

  function closePartyFullModal() {
    const modal = $('#party-full-modal');
    modal.classList.remove('is-open');
    setTimeout(() => { if (!modal.classList.contains('is-open')) modal.hidden = true; }, 220);
    state.pendingAddId = null;
  }

  function initPartyDialogs() {
    $('#pf-cancel').addEventListener('click', closePartyFullModal);
    $('#pf-go-party').addEventListener('click', () => {
      closePartyFullModal();
      if (state.modalId != null) closeModal();
      switchView('party');
    });
    $('#party-full-modal').addEventListener('click', (e) => {
      if (e.target.id === 'party-full-modal') closePartyFullModal();
      const rmBtn = e.target.closest('[data-pf-remove]');
      if (!rmBtn) return;
      const idx = Number(rmBtn.dataset.pfRemove);
      const pending = state.pendingAddId;
      const prof = profileMgr.getProfile();
      const removedPoke = BY_ID.get(profileMgr.getParty()[idx]);
      profileMgr.removeByIndex(idx);
      if (pending) {
        profileMgr.addToParty(pending);
        const addedPoke = BY_ID.get(pending);
        showToast(`Swapped ${removedPoke ? removedPoke.n : 'Pokémon'} for ${addedPoke ? addedPoke.n : 'Pokémon'} in ${prof.name}’s party!`);
      }
      closePartyFullModal();
    });
  }

  // ==========================================================================
  // Dedicated Party Section View
  // ==========================================================================
  const revealedBattles = new Map();

  function pairRevealKey(idA, idB) {
    return `${profileMgr.activeId || 'anon'}::${[idA, idB].sort().join('__')}`;
  }

  function pairRevealSig(idA, idB) {
    const first = idA <= idB ? idA : idB;
    const second = idA <= idB ? idB : idA;
    return `${profileMgr.getPartySignature(first)}||${profileMgr.getPartySignature(second)}`;
  }

  function isPairRevealed(idA, idB) {
    const saved = revealedBattles.get(pairRevealKey(idA, idB));
    return !!saved && saved === pairRevealSig(idA, idB);
  }

  function getMegaShortLabel(baseName, formName, totalForms) {
    if (totalForms <= 1) return 'Mega';
    const xMatch = / ([XYZ])$/.exec(formName);
    if (xMatch) return `Mega ${xMatch[1]}`;
    const pMatch = /\(([^)]+)\)/.exec(formName);
    if (pMatch) {
      return pMatch[1].replace('Original Color', 'Orig.');
    }
    return formName.replace(`Mega ${baseName}`, 'Mega').replace('Mega ', '').replace(` ${baseName}`, '').trim() || 'Mega';
  }

  function renderPartyView() {
    const container = $('#party-container');
    if (!container) return;

    const prof = profileMgr.getProfile();
    const others = profileMgr.getOtherProfiles(prof.id);
    const ids = profileMgr.getParty(prof.id);
    const party = ids.map(id => BY_ID.get(id)).filter(Boolean);
    const activeMegaId = profileMgr.getMegaFormId(prof.id);
    const applyMega = (window.DEX_PARTY_BATTLE && window.DEX_PARTY_BATTLE.applyMegaForm) || (p => ({ ...p, artId: p.id, isMega: false }));
    const effParty = party.map(p => applyMega(p, activeMegaId));
    const megaFormsMap = (window.SPECIAL_FORMS && window.SPECIAL_FORMS.mega) || {};
    const activeMegaFighter = effParty.find(e => e.isMega) || null;
    const hasAnyMegaOption = party.some(p => (megaFormsMap[String(p.id)] || []).length > 0);

    const totalBst = effParty.reduce((s, p) => s + getBST(p), 0);
    const avgSpd = effParty.length ? Math.round(effParty.reduce((s, p) => s + p.s[5], 0) / effParty.length) : 0;
    const covTypes = Array.from(new Set(effParty.flatMap(p => p.t)));

    // Find top shared weaknesses (using active Mega's types)
    const weakCount = {};
    for (const p of effParty) {
      const def = getDefensiveProfile(p.t);
      for (const [atkT, mult] of Object.entries(def)) {
        if (mult >= 2) weakCount[atkT] = (weakCount[atkT] || 0) + 1;
      }
    }
    const topWeak = Object.entries(weakCount)
      .filter(([, c]) => c >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([t]) => t);

    const slotsHtml = Array.from({ length: MAX_PARTY }, (_, i) => {
      const base = party[i];
      if (!base) {
        return `
          <div class="party-slot-card is-empty">
            <span class="slot-badge">Slot ${i + 1}</span>
            <span style="font-size:0.88rem; font-weight:600;">Empty Slot</span>
            <button class="btn btn-secondary btn-sm" data-empty-add type="button">+ Browse Pokédex</button>
          </div>`;
      }
      const p = effParty[i];
      const megaForms = megaFormsMap[String(base.id)] || [];
      const baseBst = getBST(base);
      const curBst = getBST(p);
      const bstDelta = curBst - baseBst;

      const megaPickerHtml = megaForms.length ? `
        <div class="party-mega-row" aria-label="Mega Evolution option">
          ${megaForms.map(f => {
            const isSel = Number(activeMegaId) === Number(f.id);
            const lbl = getMegaShortLabel(base.n, f.n, megaForms.length);
            return `<button class="party-mega-btn${isSel ? ' is-selected' : ''}" data-mega-form="${f.id}" type="button" title="${isSel ? `Turn off ${escapeHtml(f.n)}` : `Select ${escapeHtml(f.n)} (1 Mega per party)`}">✦ ${escapeHtml(isSel && megaForms.length === 1 ? 'Mega Active' : lbl)}</button>`;
          }).join('')}
        </div>` : '';

      return `
        <div class="party-slot-card${p.isMega ? ' is-mega' : ''}" style="--c-tint:${p.isMega ? '#7c3aed' : (TYPE_COLORS[p.t[0]] || '#888')}">
          <div class="party-slot-head">
            <span class="slot-badge${i === 0 ? ' is-lead' : ''}">${i === 0 ? '★ Lead · #1' : `Slot ${i + 1}`}</span>
            ${p.isMega ? `<span class="party-mega-chip">✦ MEGA</span>` : `<span class="dex-code">${formatDex(base.id)}</span>`}
          </div>
          <div class="party-slot-art" data-inspect-id="${base.id}" title="Inspect ${escapeHtml(base.n)}">
            <img src="${artworkUrl(p.artId || base.id)}" alt="${escapeHtml(p.n)}" />
          </div>
          <h3 class="party-slot-name">${escapeHtml(p.n)}</h3>
          <div class="type-list" style="margin-top:6px;">${typeBadgesHtml(p.t)}</div>
          <div style="font-family:var(--font-mono); font-size:0.74rem; color:var(--ink-muted); margin-top:6px;">
            BST ${curBst}${bstDelta > 0 ? ` <strong class="mega-delta">(+${bstDelta})</strong>` : ''} · SPE ${p.s[5]}
          </div>
          ${megaPickerHtml}
          <div class="party-slot-actions">
            <div class="mini-icon-group">
              ${i > 0 ? `<button class="mini-action-btn" data-move="${i},-1" type="button" title="Move left">←</button>` : ''}
              ${i < party.length - 1 ? `<button class="mini-action-btn" data-move="${i},1" type="button" title="Move right">→</button>` : ''}
              ${i > 0 ? `<button class="mini-action-btn" data-lead="${i}" type="button" title="Set as lead">Lead</button>` : ''}
            </div>
            <button class="mini-action-btn is-danger" data-remove="${i}" type="button">Remove</button>
          </div>
        </div>`;
    }).join('');

    const rematch = profileMgr.getRematchStatus();
    const selfUpdated = !!rematch.updated[prof.id];
    const anyOtherUpdated = others.some(o => rematch.updated[o.id]);

    const rivalsHtml = others.map(r => {
      const rCount = profileMgr.getParty(r.id).length;
      const rUpdated = !!rematch.updated[r.id];
      const rAdvDone = advMgr ? advMgr.isCompleted(r.id) : false;
      const pips = Array.from({ length: MAX_PARTY }, (_, idx) =>
        `<span class="rival-pip${idx < rCount ? ' is-filled' : ''}" aria-hidden="true"></span>`
      ).join('');
      return `
        <div class="rival-row${rUpdated ? ' has-update' : ''}" style="--p-accent:${r.accent}">
          <div class="rival-row-left">
            <span class="trainer-avatar-wrap">
              <img class="rival-row-avatar" src="${artworkUrl(r.avatarId)}" alt="${escapeHtml(r.avatarName)}" />
              ${rAdvDone ? advCrownHtml('mini') : ''}
            </span>
            <div class="rival-row-info">
              <div class="rival-row-name">
                <span>${escapeHtml(r.name)}</span>
                <span class="rival-row-count">${rCount}/${MAX_PARTY}</span>
                ${rUpdated ? rematchBadgeHtml('Updated · Rematch!') : ''}
              </div>
              <div class="rival-hidden-row">
                <span class="rival-pips" aria-label="${rCount} of ${MAX_PARTY} Pokémon ready">${pips}</span>
                <span class="rival-hidden-note">${rCount ? 'Team hidden until battle' : 'Empty party'}</span>
              </div>
            </div>
          </div>
          <div class="rival-row-actions">
            <button class="mini-action-btn" data-switch-to="${r.id}" type="button">Switch</button>
            <button class="btn btn-primary btn-sm" data-battle-vs="${r.id}" type="button">${rUpdated ? 'Rematch' : 'Battle'}</button>
          </div>
        </div>`;
    }).join('');

    const selfAdvDone = advMgr ? advMgr.isCompleted(prof.id) : false;
    container.innerHTML = `
      <div class="party-hero" style="--p-accent:${prof.accent}">
        <div class="party-hero-left">
          <div class="party-avatar-lg${selfAdvDone ? ' is-champion' : ''}">
            <img src="${artworkUrl(prof.avatarId)}" alt="${escapeHtml(prof.avatarName)}" />
            ${selfAdvDone ? advCrownHtml('md') : ''}
          </div>
          <div>
            <h1>${escapeHtml(prof.name)}’s Party</h1>
            <div class="party-hero-meta">${party.length} of ${MAX_PARTY} Pokémon · Saved to ${escapeHtml(prof.name)}’s profile</div>
            <div class="party-rematch-row">
              <div class="cloud-pill is-${escapeHtml(cloudStatus.code)}" id="party-cloud-pill" style="margin-top:0;">
                <span class="cp-dot" aria-hidden="true"></span>
                <span>${escapeHtml(cloudStatus.message)}</span>
              </div>
              ${activeMegaFighter ? `<span class="party-mega-chip">✦ Mega: ${escapeHtml(activeMegaFighter.n)}</span>` : (hasAnyMegaOption ? `<span class="party-mega-hint">1 Mega slot available</span>` : '')}
              ${selfUpdated ? rematchBadgeHtml('Updated since last battle — ready for a rematch!') : ''}
            </div>
          </div>
        </div>
        <div class="party-hero-actions">
          <button class="btn btn-primary btn-sm" id="party-launch-battle" type="button">${selfUpdated || anyOtherUpdated ? '⚔ Party Battle Rematch' : '⚔ Party Battle'}</button>
          ${party.length ? `<button class="btn btn-ghost btn-sm" id="party-clear-btn" type="button">Clear Party</button>` : ''}
        </div>
      </div>

      <div class="party-analytics">
        <div class="pa-card"><span class="k">Party Size</span><span class="v">${party.length} / ${MAX_PARTY}</span></div>
        <div class="pa-card"><span class="k">Total BST</span><span class="v">${totalBst.toLocaleString()}</span></div>
        <div class="pa-card"><span class="k">Avg Speed</span><span class="v">${avgSpd || '—'}</span></div>
        <div class="pa-card"><span class="k">Type Coverage</span><span class="v">${covTypes.length} Types</span></div>
      </div>

      <div class="party-grid-6">${slotsHtml}</div>

      <div class="party-lower-grid">
        <div class="party-box">
          <h3>Quick Add to ${escapeHtml(prof.name)}’s Party</h3>
          <p>Search any of the 1,025 Pokémon to add right here, or add from any Pokémon’s detail page.</p>
          <div class="combo-wrap">
            <input id="party-quick-input" class="combo-input" type="text" placeholder="Search name or #0025 to add…" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" />
            <div id="party-quick-dropdown" class="combo-dropdown" role="listbox"></div>
          </div>
          ${topWeak.length ? `<div style="margin-top:14px; display:flex; align-items:center; gap:8px; flex-wrap:wrap;"><span style="font-size:0.74rem; font-weight:700; text-transform:uppercase; color:var(--danger);">Shared Weaknesses:</span>${typeBadgesHtml(topWeak)}</div>` : ''}
        </div>

        <div class="party-box">
          <h3>Other Trainers</h3>
          <p>Other trainers’ Pokémon stay hidden until you battle so every matchup is a surprise.</p>
          <div class="party-rivals-list">${rivalsHtml}</div>
          <div style="margin-top:12px;">
            <button class="btn btn-ghost btn-sm" id="party-load-samples" type="button">Load Sample Teams</button>
          </div>
        </div>
      </div>
    `;

    // Wire events
    container.querySelectorAll('[data-inspect-id]').forEach(el => {
      el.addEventListener('click', () => openModal(Number(el.dataset.inspectId)));
    });
    container.querySelectorAll('[data-empty-add]').forEach(el => {
      el.addEventListener('click', () => switchView('explore'));
    });
    container.querySelectorAll('[data-mega-form]').forEach(el => {
      el.addEventListener('click', () => {
        const fid = Number(el.dataset.megaForm);
        const res = profileMgr.setMegaForm(fid);
        if (res.ok) {
          if (res.megaFormId) {
            const hit = window.DEX_PROFILES.findMegaSpeciesAndForm(res.megaFormId);
            showToast(`Mega Evolution set to ${hit ? hit.form.n : 'Mega Form'}!`);
          } else {
            showToast('Mega Evolution cleared.');
          }
        }
      });
    });
    container.querySelectorAll('[data-move]').forEach(el => {
      el.addEventListener('click', () => {
        const [idx, dir] = el.dataset.move.split(',').map(Number);
        profileMgr.moveMember(idx, idx + dir);
      });
    });
    container.querySelectorAll('[data-lead]').forEach(el => {
      el.addEventListener('click', () => {
        profileMgr.setLead(Number(el.dataset.lead));
        showToast('Updated Lead Pokémon!');
      });
    });
    container.querySelectorAll('[data-remove]').forEach(el => {
      el.addEventListener('click', () => {
        const idx = Number(el.dataset.remove);
        const removed = party[idx];
        profileMgr.removeByIndex(idx);
        if (removed) showToast(`Removed ${removed.n} from ${prof.name}’s party.`);
      });
    });
    container.querySelectorAll('[data-switch-to]').forEach(el => {
      el.addEventListener('click', () => {
        openPinModal(el.dataset.switchTo);
      });
    });
    container.querySelectorAll('[data-battle-vs]').forEach(el => {
      el.addEventListener('click', () => {
        state.pbLeftId = prof.id;
        state.pbRightId = el.dataset.battleVs;
        state.battleMode = 'party';
        switchView('battle');
      });
    });

    $('#party-launch-battle').addEventListener('click', () => {
      state.pbLeftId = prof.id;
      if (state.pbRightId === prof.id) {
        state.pbRightId = PROFILE_ORDER.find(id => id !== prof.id) || 'rylo';
      }
      state.battleMode = 'party';
      switchView('battle');
    });
    const clearBtn = $('#party-clear-btn');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        profileMgr.clearParty();
        showToast(`Cleared ${prof.name}’s party.`);
      });
    }
    $('#party-load-samples').addEventListener('click', () => {
      profileMgr.loadSampleParties();
      showToast('Loaded sample 6-Pokémon teams for Link, Rylo, Daddy & Mommy!');
    });

    // Inline quick-add autocomplete
    const qInput = $('#party-quick-input');
    const qDrop = $('#party-quick-dropdown');
    const renderQuick = (query) => {
      const q = query.trim().toLowerCase().replace(/^#/, '');
      const list = q
        ? DATA.filter(p => p.n.toLowerCase().includes(q) || String(p.id) === q || String(p.id).padStart(4, '0').includes(q)).slice(0, 14)
        : DATA.slice(0, 14);
      qDrop.innerHTML = list.length
        ? list.map(p => `
          <button class="combo-opt" data-qa-id="${p.id}" type="button" role="option">
            <img src="${miniSpriteUrl(p.id)}" alt="" loading="lazy" />
            <span class="combo-opt-name">${escapeHtml(p.n)}</span>
            <span class="combo-opt-num">${profileMgr.isInParty(p.id) ? 'In party' : formatDex(p.id)}</span>
          </button>`).join('')
        : `<div style="padding:10px; font-size:0.84rem; color:var(--ink-muted);">No Pokémon found</div>`;
      qDrop.classList.add('is-open');
    };
    qInput.addEventListener('focus', () => renderQuick(qInput.value));
    qInput.addEventListener('input', () => renderQuick(qInput.value));
    qDrop.addEventListener('mousedown', (e) => {
      const opt = e.target.closest('[data-qa-id]');
      if (!opt) return;
      e.preventDefault();
      qDrop.classList.remove('is-open');
      qInput.value = '';
      tryAddToParty(Number(opt.dataset.qaId));
    });
    qInput.addEventListener('blur', () => {
      setTimeout(() => qDrop.classList.remove('is-open'), 130);
    });
  }

  // ==========================================================================
  // Battle Mode Tabs & 20-Second Party Battle Controller
  // ==========================================================================
  let partyBattleInited = false;

  function setBattleMode(mode) {
    state.battleMode = mode;
    const isParty = mode === 'party';
    $('#battle-mode-1v1').classList.toggle('is-active', !isParty);
    $('#battle-mode-1v1').setAttribute('aria-selected', String(!isParty));
    $('#battle-mode-party').classList.toggle('is-active', isParty);
    $('#battle-mode-party').setAttribute('aria-selected', String(isParty));
    $('#battle-panel-1v1').hidden = isParty;
    $('#battle-panel-party').hidden = !isParty;
    $('#btn-random-matchup').style.display = isParty ? 'none' : '';

    if (isParty) {
      if (renderer && renderer.playing) renderer.pause();
      ensurePartyBattleInit();
      renderPartyBattleView();
    } else {
      if (partyRenderer && partyRenderer.playing) partyRenderer.pause();
      updateBattleMatchup();
    }
  }

  function syncBattleDimDom() {
    const is3d = battleDim === '3d' && !!(renderer3d || partyRenderer3d);
    $$('[data-battle-dim]').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.battleDim === (is3d ? '3d' : '2d'));
    });
    const host1 = $('#battle-3d-host');
    const c1 = $('#battle-canvas');
    if (host1) host1.hidden = !is3d;
    if (c1) c1.hidden = is3d;
    const host2 = $('#pb-3d-host');
    const c2 = $('#party-battle-canvas');
    if (host2) host2.hidden = !is3d;
    if (c2) c2.hidden = is3d;
  }

  function setBattleDim(dim, opts = {}) {
    const target = (dim === '3d' && (renderer3d || partyRenderer3d || (window.DEX_BATTLE_3D && window.DEX_BATTLE_3D.hasWebGL()))) ? '3d' : '2d';
    battleDim = target;
    try { localStorage.setItem('dexora-battle-dim-v1', target); } catch {}
    if (renderer2d && renderer2d.playing) renderer2d.pause();
    if (renderer3d && renderer3d.playing) renderer3d.pause();
    if (partyRenderer2d && partyRenderer2d.playing) partyRenderer2d.pause();
    if (partyRenderer3d && partyRenderer3d.playing) partyRenderer3d.pause();

    renderer = (target === '3d' && renderer3d) ? renderer3d : renderer2d;
    partyRenderer = (target === '3d' && partyRenderer3d) ? partyRenderer3d : partyRenderer2d;
    syncBattleDimDom();

    if (renderer && lastPrediction) {
      renderer.setSfx($('#btn-sfx-toggle').classList.contains('is-on'));
      renderer.setMatchup(lastPrediction);
    }
    if (partyRenderer && lastPartyBattle) {
      partyRenderer.setSfx($('#btn-pb-sfx').classList.contains('is-on'));
      partyRenderer.setBattle(lastPartyBattle.res, { hideLeft: lastPartyBattle.hideLeft, hideRight: lastPartyBattle.hideRight });
    }
    if (target === '3d') {
      setTimeout(() => {
        if (renderer3d && renderer3d.resize) renderer3d.resize();
        if (partyRenderer3d && partyRenderer3d.resize) partyRenderer3d.resize();
      }, 60);
    }
    if (opts.silentFallback) {
      showToast('Switched to 2D Battle mode (3D WebGL unavailable on this device).');
    }
  }

  function ensurePartyBattleInit() {
    if (partyBattleInited) return;
    partyBattleInited = true;

    const partyCallbacks = {
      onTime: (t, dur) => {
        $('#pb-scrubber').value = t.toFixed(2);
        $('#pb-time').textContent = `${t.toFixed(1)}s`;
        const events = partyRenderer && partyRenderer.result ? partyRenderer.result.events : [];
        $$('#pb-round-log .log-step').forEach((el, idx) => {
          const ev = events[idx];
          el.classList.toggle('is-now', !!ev && t >= ev.start && t <= ev.end);
        });
      },
      onState: (st) => {
        const overlay = $('#pb-overlay');
        const playBtn = $('#btn-pb-play-pause');
        if (st === 'playing') {
          overlay.classList.add('is-hidden');
          playBtn.textContent = 'Pause';
        } else if (st === 'paused') {
          playBtn.textContent = 'Resume';
        } else if (st === 'ended') {
          playBtn.textContent = 'Replay';
          overlay.classList.remove('is-hidden');
          $('#btn-pb-start').innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg> Watch Again`;
          revealedBattles.set(pairRevealKey(state.pbLeftId, state.pbRightId), pairRevealSig(state.pbLeftId, state.pbRightId));
          profileMgr.recordPartyBattle(state.pbLeftId, state.pbRightId);
          if (partyRenderer2d) partyRenderer2d.revealAll();
          if (partyRenderer3d) partyRenderer3d.revealAll();
          if (lastPartyBattle) { lastPartyBattle.hideLeft = false; lastPartyBattle.hideRight = false; }
          renderPartyBattleView({ preserveRenderer: true });
        } else {
          playBtn.textContent = 'Play';
          overlay.classList.remove('is-hidden');
          $('#btn-pb-start').innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 3 20 12 6 21 6 3"/></svg> View Battle Simulation`;
        }
      },
      onFallback: () => {
        setBattleDim('2d', { silentFallback: true });
      }
    };

    partyRenderer2d = new window.DEX_PARTY_BATTLE.PartyBattleRenderer($('#party-battle-canvas'), partyCallbacks);
    if (window.DEX_BATTLE_3D && $('#pb-3d-host')) {
      partyRenderer3d = new window.DEX_BATTLE_3D.Battle3DRenderer($('#pb-3d-host'), {
        mode: 'party',
        callbacks: partyCallbacks
      });
    }
    partyRenderer = (battleDim === '3d' && partyRenderer3d) ? partyRenderer3d : partyRenderer2d;
    syncBattleDimDom();

    $('#btn-pb-start').addEventListener('click', () => partyRenderer.play(true));
    $('#btn-pb-play-pause').addEventListener('click', () => {
      if (partyRenderer.playing) partyRenderer.pause();
      else partyRenderer.play(partyRenderer.time >= partyRenderer.DURATION - 0.1);
    });
    $('#btn-pb-replay').addEventListener('click', () => partyRenderer.play(true));
    $('#pb-scrubber').addEventListener('input', (e) => {
      if (partyRenderer.playing) partyRenderer.pause();
      $('#pb-overlay').classList.add('is-hidden');
      partyRenderer.seek(Number(e.target.value));
    });
    $('#btn-pb-sfx').addEventListener('click', (e) => {
      const on = !e.currentTarget.classList.contains('is-on');
      e.currentTarget.classList.toggle('is-on', on);
      partyRenderer.setSfx(on);
    });

    let pbGba = null;
    const gbaBtn = $('#btn-pb-play-gba');
    const gbaHost = $('#pb-gba-host');
    const frameParty = $('#cinema-frame-party');
    const closePbGba = () => {
      if (pbGba) { try { pbGba.destroy(); } catch {} pbGba = null; }
      if (gbaHost) { gbaHost.hidden = true; gbaHost.innerHTML = ''; }
      if (frameParty) frameParty.hidden = false;
      if (gbaBtn) gbaBtn.textContent = '▶ Play GBA Battle';
    };
    if (gbaBtn && gbaHost) {
      gbaBtn.addEventListener('click', () => {
        if (pbGba) { closePbGba(); return; }
        if (!window.DEX_GBA_BATTLE || !lastPartyBattle) return;
        if (partyRenderer && partyRenderer.playing) partyRenderer.pause();
        const profA = PROFILES[state.pbLeftId];
        const profB = PROFILES[state.pbRightId];
        const res = lastPartyBattle.res;
        if (frameParty) frameParty.hidden = true;
        gbaHost.hidden = false;
        gbaBtn.textContent = '✕ Close GBA Battle';
        pbGba = new window.DEX_GBA_BATTLE.GBABattleView(gbaHost, {
          bgId: 'stadium',
          playerProfile: profA,
          enemyProfile: profB,
          playerTeam: res.teamA,
          enemyTeam: res.teamB,
          hideEnemyBench: lastPartyBattle.hideRight,
          sfx: $('#btn-pb-sfx').classList.contains('is-on'),
          onRun: closePbGba,
          onFinish: (_summary, actionsEl) => {
            revealedBattles.set(pairRevealKey(state.pbLeftId, state.pbRightId), pairRevealSig(state.pbLeftId, state.pbRightId));
            profileMgr.recordPartyBattle(state.pbLeftId, state.pbRightId);
            if (lastPartyBattle) { lastPartyBattle.hideLeft = false; lastPartyBattle.hideRight = false; }
            const doneBtn = document.createElement('button');
            doneBtn.className = 'gba-res-btn is-primary';
            doneBtn.type = 'button';
            doneBtn.textContent = 'BACK TO ARENA';
            doneBtn.addEventListener('click', () => {
              closePbGba();
              renderPartyBattleView({ preserveRenderer: true });
            });
            actionsEl.appendChild(doneBtn);
          }
        });
        gbaHost.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
  }

  function renderPartyBattlePicker(pairRematch) {
    const picker = $('#pb-picker');
    if (!picker) return;
    const renderSide = (side, selectedId, otherId, label) => {
      const buttons = PROFILE_ORDER.map(id => {
        const p = PROFILES[id];
        const count = profileMgr.getParty(id).length;
        const isSel = id === selectedId;
        const isDisabled = id === otherId;
        const isUpd = (side === 'left' && isSel && pairRematch.aUpdated) || (side === 'right' && isSel && pairRematch.bUpdated);
        const pAdvDone = advMgr ? advMgr.isCompleted(id) : false;
        return `
          <button class="pb-trainer-btn${isSel ? ' is-selected' : ''}" data-pb-side="${side}" data-pb-id="${id}" type="button" style="--p-accent:${p.accent}"${isDisabled ? ' disabled' : ''}>
            <span class="trainer-avatar-wrap">
              <img src="${artworkUrl(p.avatarId)}" alt="${escapeHtml(p.avatarName)}" />
              ${pAdvDone ? advCrownHtml('mini') : ''}
            </span>
            <span class="pb-trainer-btn-text">
              <strong>${escapeHtml(p.name)}</strong>
              <span>${count}/${MAX_PARTY} Pokémon</span>
            </span>
            ${isUpd ? '<span class="pb-btn-dot" title="Party updated — rematch ready!"></span>' : ''}
          </button>`;
      }).join('');
      return `
        <div class="pb-pick-slot">
          <span class="pb-pick-label">${label}</span>
          <div class="pb-pick-pills">${buttons}</div>
        </div>`;
    };

    picker.innerHTML = `
      ${renderSide('left', state.pbLeftId, state.pbRightId, 'Challenger A')}
      <div class="versus-center">
        <div class="vs-emblem" aria-hidden="true">VS</div>
        <button class="icon-btn" id="btn-pb-swap" type="button" title="Swap challengers" aria-label="Swap Party Battle challengers">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/></svg>
        </button>
      </div>
      ${renderSide('right', state.pbRightId, state.pbLeftId, 'Challenger B')}
    `;

    picker.querySelectorAll('.pb-trainer-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const side = btn.dataset.pbSide;
        const id = btn.dataset.pbId;
        if (side === 'left') state.pbLeftId = id;
        else state.pbRightId = id;
        renderPartyBattleView();
      });
    });

    $('#btn-pb-swap').addEventListener('click', () => {
      [state.pbLeftId, state.pbRightId] = [state.pbRightId, state.pbLeftId];
      renderPartyBattleView();
    });
  }

  function renderPartyBattleView(opts = {}) {
    if (!PROFILE_ORDER.includes(state.pbLeftId)) state.pbLeftId = PROFILE_ORDER[0] || 'link';
    if (!PROFILE_ORDER.includes(state.pbRightId) || state.pbRightId === state.pbLeftId) {
      state.pbRightId = PROFILE_ORDER.find(id => id !== state.pbLeftId) || 'rylo';
    }

    const profA = PROFILES[state.pbLeftId];
    const profB = PROFILES[state.pbRightId];
    const pairRematch = profileMgr.getPairRematchStatus(profA.id, profB.id);

    renderPartyBattlePicker(pairRematch);

    const applyMega = window.DEX_PARTY_BATTLE.applyMegaForm;
    const megaA = profileMgr.getMegaFormId(profA.id);
    const megaB = profileMgr.getMegaFormId(profB.id);
    const teamA = profileMgr.getParty(profA.id).map(id => BY_ID.get(id)).filter(Boolean).map(p => applyMega(p, megaA));
    const teamB = profileMgr.getParty(profB.id).map(id => BY_ID.get(id)).filter(Boolean).map(p => applyMega(p, megaB));
    const emptyEl = $('#party-battle-empty');
    const arenaEl = $('#party-battle-arena');

    if (!teamA.length || !teamB.length) {
      arenaEl.hidden = true;
      const missing = !teamA.length && !teamB.length
        ? `Both ${profA.name} and ${profB.name} need at least 1 Pokémon`
        : (!teamA.length ? `${profA.name} needs at least 1 Pokémon` : `${profB.name} needs at least 1 Pokémon`);
      emptyEl.innerHTML = `
        <div class="pb-empty-card">
          <h3>${escapeHtml(missing)} to start a Party Battle</h3>
          <p>Add up to 6 Pokémon to each trainer’s party from any Pokémon detail page or the Party tab—or load balanced sample 6-Pokémon teams right now to try a Party Battle!</p>
          <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" id="pb-go-build" type="button">Build My Party</button>
            <button class="btn btn-secondary btn-sm" id="pb-load-samples" type="button">Load Sample Parties (6v6)</button>
          </div>
        </div>`;
      $('#pb-go-build').addEventListener('click', () => switchView('party'));
      $('#pb-load-samples').addEventListener('click', () => {
        profileMgr.loadSampleParties([profA.id, profB.id]);
        showToast(`Loaded sample 6v6 parties for ${profA.name} & ${profB.name}!`);
        renderPartyBattleView();
      });
      return;
    }

    emptyEl.innerHTML = '';
    arenaEl.hidden = false;

    const noteEl = $('#pb-overlay-note');
    if (noteEl) noteEl.textContent = `${profA.name}’s Party vs ${profB.name}’s Party`;

    const res = window.DEX_PARTY_BATTLE.simulatePartyBattle(teamA, teamB, profA, profB);
    const activeId = profileMgr.activeId;
    const isRevealed = isPairRevealed(profA.id, profB.id);
    const showA = isRevealed || profA.id === activeId;
    const showB = isRevealed || profB.id === activeId;

    const renderTeamBox = (prof, teamState, bst, isWinner, isUpdated, showRoster) => {
      const metaText = showRoster
        ? (isRevealed ? `${teamState.length} Pokémon · ${bst.toLocaleString()} Total BST` : `${teamState.length} Pokémon · Ready for battle`)
        : `${teamState.length} Pokémon · Hidden until battle`;

      const rosterHtml = showRoster
        ? teamState.map(u => {
            const imgSrc = u.p.isMega ? artworkUrl(u.p.artId) : miniSpriteUrl(u.p.id);
            const statusText = isRevealed
              ? `${u.fainted ? 'Fainted' : `${Math.round(u.hp)}% HP`}${u.kos ? ` · ${u.kos} KO` : ''}`
              : (u.p.isMega ? '✦ Mega Ready' : 'Ready');
            return `
              <div class="pb-mon${isRevealed && u.fainted ? ' is-fainted' : ''}${u.p.isMega ? ' is-mega' : ''}">
                <img src="${imgSrc}" alt="${escapeHtml(u.p.n)}" />
                <strong>${escapeHtml(u.p.n)}</strong>
                <span>${escapeHtml(statusText)}</span>
              </div>`;
          }).join('')
        : teamState.map((_, idx) => `
            <div class="pb-mon is-hidden">
              <div class="pb-mystery-orb" aria-hidden="true">?</div>
              <strong>Slot ${idx + 1}</strong>
              <span>Hidden</span>
            </div>`).join('');

      return `
        <div class="pb-team-card${isRevealed && isWinner ? ' is-winner' : ''}" style="--p-accent:${prof.accent}">
          <div class="pb-team-head">
            <img src="${artworkUrl(prof.avatarId)}" alt="${escapeHtml(prof.avatarName)}" />
            <div style="flex:1; min-width:0;">
              <h3>${escapeHtml(prof.name)}’s Party</h3>
              <div class="pb-meta">${escapeHtml(metaText)}</div>
            </div>
            <div style="display:flex; flex-direction:column; align-items:flex-end; gap:5px;">
              ${isRevealed && isWinner ? `<span class="winner-ribbon" style="display:inline-flex;">Winner</span>` : ''}
              ${isUpdated ? rematchBadgeHtml('Updated — Rematch!') : ''}
            </div>
          </div>
          <div class="pb-roster">${rosterHtml}</div>
        </div>`;
    };

    $('#party-versus-grid').innerHTML = `
      ${renderTeamBox(profA, res.teamA, res.bstA, res.winnerSide === 'left', pairRematch.aUpdated, showA)}
      <div class="versus-center"><div class="vs-emblem" aria-hidden="true">VS</div></div>
      ${renderTeamBox(profB, res.teamB, res.bstB, res.winnerSide === 'right', pairRematch.bUpdated, showB)}
    `;

    if (isRevealed) {
      $('#pb-verdict').innerHTML = `<span>${escapeHtml(res.winnerProfile.name)}</span> wins the party battle!`;
      $('#pb-confidence').textContent = `${res.winnerAlive}/${res.winnerTotal} Surviving · ${res.winnerSide === 'left' ? res.probA : res.probB}% Win Odds`;

      $('#pb-prob-left').innerHTML = `${escapeHtml(profA.name)} <span class="pct" style="color:${profA.accent}">${res.probA}%</span>`;
      $('#pb-prob-right').innerHTML = `<span class="pct" style="color:${profB.accent}">${res.probB}%</span> ${escapeHtml(profB.name)}`;
      $('#pb-seg-left').style.width = `${res.probA}%`;
      $('#pb-seg-left').style.background = profA.accent;
      $('#pb-seg-right').style.width = `${res.probB}%`;
      $('#pb-seg-right').style.background = profB.accent;

      $('#pb-reasons-list').innerHTML = res.reasons.map(r => `
        <li class="reason-item">
          <span class="reason-icon" aria-hidden="true">${r.icon}</span>
          <div>
            <strong>${escapeHtml(r.title)}</strong>
            <p>${escapeHtml(r.text)}</p>
          </div>
        </li>`).join('');

      $('#pb-round-log').innerHTML = res.events.map(ev => `
        <div class="log-step">
          <span class="lt">${ev.start.toFixed(1)}s – ${ev.end.toFixed(1)}s</span>
          <strong>${escapeHtml(ev.atkOwner)}’s ${escapeHtml(ev.atkName)} · ${escapeHtml(ev.moveName)}</strong>
          <span style="color:var(--ink-muted);">${ev.isKO ? `K.O. ${escapeHtml(ev.defName)}` : `-${ev.damageNum} HP`}</span>
        </div>`).join('');
    } else {
      $('#pb-verdict').textContent = 'Lineups & Results Hidden';
      $('#pb-confidence').textContent = 'Ready to Battle';
      $('#pb-prob-left').innerHTML = `${escapeHtml(profA.name)} <span class="pct" style="color:var(--ink-muted)">??%</span>`;
      $('#pb-prob-right').innerHTML = `<span class="pct" style="color:var(--ink-muted)">??%</span> ${escapeHtml(profB.name)}`;
      $('#pb-seg-left').style.width = '50%';
      $('#pb-seg-left').style.background = profA.accent;
      $('#pb-seg-right').style.width = '50%';
      $('#pb-seg-right').style.background = profB.accent;
      $('#pb-reasons-list').innerHTML = `
        <li class="reason-item pb-hidden-banner">
          <span class="reason-icon" aria-hidden="true">🔒</span>
          <div>
            <strong>No Peeking Before Battle!</strong>
            <p>Opposing Pokémon, Mega Evolutions, win odds, and the breakdown unlock automatically once you watch the battle simulation below.</p>
          </div>
        </li>`;
      $('#pb-round-log').innerHTML = `<div class="pb-log-locked">Play-by-play log unlocks once the battle simulation finishes.</div>`;
    }

    lastPartyBattle = { res, hideLeft: !showA, hideRight: !showB };
    if (partyRenderer && !opts.preserveRenderer) {
      partyRenderer.setBattle(res, { hideLeft: !showA, hideRight: !showB });
    }
  }

  function initBattleModeTabs() {
    $('#battle-mode-1v1').addEventListener('click', () => setBattleMode('1v1'));
    $('#battle-mode-party').addEventListener('click', () => setBattleMode('party'));
  }

  // ==========================================================================
  // Pokémon Trivia Controller (Easy / Medium / Hard + Family High Scores)
  // ==========================================================================
  let triviaAudioCtx = null;

  function playTriviaSfx(kind) {
    if (!state.trivia.sfx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!triviaAudioCtx) triviaAudioCtx = new AC();
      const ctx = triviaAudioCtx;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      const tone = (freq, start, dur, type = 'sine', gain = 0.08) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + start);
        g.gain.setValueAtTime(0.0001, now + start);
        g.gain.exponentialRampToValueAtTime(gain, now + start + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + start);
        osc.stop(now + start + dur + 0.02);
      };
      if (kind === 'correct') {
        tone(523.25, 0, 0.14, 'triangle', 0.09);
        tone(659.25, 0.08, 0.2, 'triangle', 0.09);
      } else if (kind === 'wrong') {
        tone(220, 0, 0.16, 'sawtooth', 0.045);
        tone(174.61, 0.1, 0.24, 'sawtooth', 0.04);
      } else if (kind === 'record') {
        tone(523.25, 0, 0.14, 'triangle', 0.09);
        tone(659.25, 0.1, 0.14, 'triangle', 0.09);
        tone(783.99, 0.2, 0.16, 'triangle', 0.09);
        tone(1046.5, 0.31, 0.38, 'triangle', 0.11);
      } else if (kind === 'fanfare') {
        tone(440, 0, 0.14, 'triangle', 0.075);
        tone(554.37, 0.1, 0.14, 'triangle', 0.075);
        tone(659.25, 0.2, 0.28, 'triangle', 0.085);
      }
    } catch {}
  }

  function triviaProfileAvatar(entry) {
    if (!entry) return miniSpriteUrl(25);
    const known = PROFILES[entry.profileId];
    return miniSpriteUrl(known ? known.avatarId : (entry.avatarId || 25));
  }

  function triviaProfileAccent(entry) {
    const known = entry && PROFILES[entry.profileId];
    return known ? known.accent : 'var(--accent)';
  }

  function renderTriviaView() {
    const root = $('#trivia-container');
    if (!root) return;
    if (!window.DEX_TRIVIA || !triviaScores) {
      root.innerHTML = `<div class="empty-state"><h3>Trivia unavailable</h3><p>Could not load the trivia engine. Please refresh the page.</p></div>`;
      return;
    }
    if (state.trivia.screen === 'quiz') {
      renderTriviaQuestion(root);
    } else if (state.trivia.screen === 'results') {
      renderTriviaResults(root);
    } else {
      renderTriviaMenu(root);
    }
  }

  function startTriviaRound(mode) {
    if (!window.DEX_TRIVIA) return;
    const questions = window.DEX_TRIVIA.generateQuiz(mode, DATA, window.DEX_TRIVIA.QUESTIONS_PER_ROUND);
    state.trivia = {
      ...state.trivia,
      screen: 'quiz',
      mode,
      questions,
      index: 0,
      score: 0,
      answers: [],
      answered: false,
      lastOutcome: null
    };
    window.scrollTo({ top: 0, behavior: 'smooth' });
    renderTriviaView();
  }

  function renderTriviaMenu(root) {
    const { MODES, MODE_META, QUESTIONS_PER_ROUND } = window.DEX_TRIVIA;
    const active = profileMgr.getProfile();
    const scores = triviaScores.getAll();
    const cloudReady = !!(cloudSync && cloudSync.triviaSyncSupported === true);

    const cardsHtml = MODES.map(modeId => {
      const meta = MODE_META[modeId];
      const hs = scores[modeId];
      const isOwner = hs && hs.profileId === active.id;
      const hsHtml = hs
        ? `
          <div class="trivia-hs-pill${isOwner ? ' is-mine' : ''}" style="--hs-accent:${triviaProfileAccent(hs)}">
            <img class="trivia-hs-avatar" src="${triviaProfileAvatar(hs)}" alt="" />
            <div class="trivia-hs-info">
              <span class="trivia-hs-label">${isOwner ? 'Your High Score' : 'High Score'}</span>
              <strong class="trivia-hs-holder">${escapeHtml(hs.name)}</strong>
            </div>
            <span class="trivia-hs-score">${hs.score}/${QUESTIONS_PER_ROUND}</span>
          </div>`
        : `
          <div class="trivia-hs-pill is-empty">
            <span class="trivia-hs-empty-icon" aria-hidden="true">🏆</span>
            <div class="trivia-hs-info">
              <span class="trivia-hs-label">High Score</span>
              <strong class="trivia-hs-holder">No record yet</strong>
            </div>
            <span class="trivia-hs-score">—/${QUESTIONS_PER_ROUND}</span>
          </div>`;

      const stars = modeId === 'easy' ? '★☆☆☆' : modeId === 'medium' ? '★★☆☆' : modeId === 'hard' ? '★★★☆' : '★★★★';
      return `
        <article class="trivia-mode-card${modeId === 'extreme' ? ' is-extreme' : ''}" data-mode="${modeId}" style="--mode-accent:${meta.accent}">
          <div class="trivia-mode-top">
            <span class="trivia-mode-badge">${escapeHtml(meta.badge)}</span>
            <span class="trivia-mode-stars" aria-label="Difficulty">${stars}</span>
          </div>
          <h3 class="trivia-mode-title">${escapeHtml(meta.label)}</h3>
          <p class="trivia-mode-sub">${escapeHtml(meta.subtitle)}</p>
          <p class="trivia-mode-meta">${QUESTIONS_PER_ROUND} randomized questions · Multiple choice</p>
          ${hsHtml}
          <button class="btn btn-primary trivia-start-btn" type="button" data-trivia-start="${modeId}">
            Play ${escapeHtml(meta.label)} →
          </button>
        </article>`;
    }).join('');

    const extremeNeedsRules = cloudReady && cloudSync.extremeTriviaSyncSupported === false;
    const syncNoteText = !cloudReady
      ? 'Trivia high scores save immediately on this device. To share high scores across devices, publish the updated Firestore rules.'
      : extremeNeedsRules
        ? 'Easy, Medium & Hard high scores sync live across devices. Publish the updated Firestore rules to sync Extreme high scores too.'
        : 'Trivia high scores are synced live across all family devices.';

    root.innerHTML = `
      <div class="trivia-hero">
        <div class="trivia-eyebrow">
          <span class="trivia-eyebrow-pill">Pokémon Challenge</span>
          <span class="trivia-player-chip" style="--p-accent:${active.accent}">
            <img src="${miniSpriteUrl(active.avatarId)}" alt="" />
            Playing as <strong>${escapeHtml(active.name)}</strong>
          </span>
        </div>
        <h1 class="trivia-title">Pokémon Trivia</h1>
        <p class="trivia-subtitle">Choose your difficulty and answer ${QUESTIONS_PER_ROUND} randomized questions drawn from all 1,025 Pokémon, Mega Evolutions, Gigantamax forms, and Pokédex entries. Beat the family high score to claim the crown!</p>
      </div>

      <div class="trivia-mode-grid">
        ${cardsHtml}
      </div>

      <div class="trivia-sync-note${cloudReady && !extremeNeedsRules ? ' is-cloud' : ''}">
        <span class="trivia-sync-dot" aria-hidden="true"></span>
        <span>${syncNoteText}</span>
      </div>
    `;

    root.querySelectorAll('[data-trivia-start]').forEach(btn => {
      btn.addEventListener('click', () => startTriviaRound(btn.dataset.triviaStart));
    });
  }

  function renderTriviaQuestion(root) {
    const { MODE_META } = window.DEX_TRIVIA;
    const t = state.trivia;
    const q = t.questions[t.index];
    const total = t.questions.length;
    const meta = MODE_META[t.mode] || MODE_META.easy;
    if (!q) {
      state.trivia.screen = 'menu';
      renderTriviaView();
      return;
    }

    const lastAns = t.answered ? t.answers[t.answers.length - 1] : null;
    const isCorrect = !!(lastAns && lastAns.correct);
    const pct = Math.round(((t.index + (t.answered ? 1 : 0)) / total) * 100);
    const letters = ['A', 'B', 'C', 'D'];

    let visualHtml = '';
    if (q.artId) {
      const revealClass = t.answered ? 'is-revealed' : '';
      const silClass = q.silhouette ? 'is-silhouette' : '';
      const altText = (q.silhouette && !t.answered) ? 'Mystery Pokémon silhouette' : q.artAlt;
      visualHtml = `
        <div class="trivia-stage${q.silhouette ? ' is-mystery' : ''}">
          <div class="trivia-stage-glow" aria-hidden="true"></div>
          <img class="trivia-art ${silClass} ${revealClass}" src="${artworkUrl(q.artId, false)}" alt="${escapeHtml(altText)}" loading="eager" decoding="async" />
        </div>`;
    } else if (q.quote) {
      visualHtml = `
        <blockquote class="trivia-quote">
          <span class="trivia-quote-mark" aria-hidden="true">“</span>
          <p>${escapeHtml(q.quote)}</p>
        </blockquote>`;
    }

    const optionsHtml = q.options.map((opt, idx) => {
      let cls = 'trivia-opt';
      if (t.answered) {
        if (opt === q.answer) cls += ' is-correct';
        else if (lastAns && opt === lastAns.chosen) cls += ' is-wrong';
        else cls += ' is-dim';
      }
      const marker = t.answered && opt === q.answer
        ? '✓'
        : (t.answered && lastAns && opt === lastAns.chosen && !isCorrect ? '✕' : letters[idx]);
      return `
        <button class="${cls}" type="button" data-trivia-opt="${idx}" ${t.answered ? 'disabled' : ''}>
          <span class="trivia-opt-key">${marker}</span>
          <span class="trivia-opt-text">${escapeHtml(opt)}</span>
        </button>`;
    }).join('');

    const feedbackHtml = t.answered ? `
      <div class="trivia-feedback ${isCorrect ? 'is-correct' : 'is-wrong'}" role="status" aria-live="polite">
        <div class="trivia-feedback-copy">
          <strong>${isCorrect ? 'Correct!' : `Not quite — it’s ${escapeHtml(q.answer)}!`}</strong>
          <p>${escapeHtml(q.explanation)}</p>
        </div>
        <button class="btn btn-primary trivia-next-btn" id="trivia-next-btn" type="button">
          ${t.index + 1 >= total ? 'See My Score →' : 'Next Question →'}
        </button>
      </div>` : `
      <p class="trivia-kbd-hint">Tip: Press <kbd>1</kbd>–<kbd>4</kbd> to answer${q.silhouette ? ' · Reveal the silhouette!' : ''}</p>`;

    root.innerHTML = `
      <div class="trivia-quiz-shell" style="--mode-accent:${meta.accent}">
        <div class="trivia-topbar">
          <div class="trivia-topbar-left">
            <span class="trivia-mode-pill">${escapeHtml(meta.label)}</span>
            <span class="trivia-counter">Question <strong>${t.index + 1}</strong> of ${total}</span>
          </div>
          <div class="trivia-topbar-right">
            <span class="trivia-live-score">Score: <strong>${t.score}</strong></span>
            <button class="btn btn-ghost btn-sm trivia-sfx-btn" id="trivia-sfx-toggle" type="button" aria-pressed="${t.sfx}" title="Toggle sound effects">
              ${t.sfx ? '🔊' : '🔇'}
            </button>
            <button class="btn btn-ghost btn-sm" id="trivia-quit-btn" type="button">Quit</button>
          </div>
        </div>

        <div class="trivia-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${t.index + (t.answered ? 1 : 0)}">
          <div class="trivia-progress-fill" style="width:${pct}%"></div>
        </div>

        <article class="trivia-card">
          <div class="trivia-card-head">
            <span class="trivia-cat-pill">${escapeHtml(q.category)}</span>
          </div>
          ${visualHtml}
          <h2 class="trivia-prompt">${escapeHtml(q.prompt)}</h2>
          <div class="trivia-options">
            ${optionsHtml}
          </div>
          ${feedbackHtml}
        </article>
      </div>
    `;

    const artImg = root.querySelector('.trivia-art');
    if (artImg) {
      artImg.addEventListener('error', () => {
        const stage = artImg.closest('.trivia-stage');
        if (stage) stage.style.display = 'none';
      });
    }

    root.querySelectorAll('[data-trivia-opt]').forEach(btn => {
      btn.addEventListener('click', () => selectTriviaAnswer(Number(btn.dataset.triviaOpt)));
    });

    const nextBtn = $('#trivia-next-btn');
    if (nextBtn) nextBtn.addEventListener('click', advanceTrivia);

    const sfxBtn = $('#trivia-sfx-toggle');
    if (sfxBtn) {
      sfxBtn.addEventListener('click', () => {
        state.trivia.sfx = !state.trivia.sfx;
        sfxBtn.textContent = state.trivia.sfx ? '🔊' : '🔇';
        sfxBtn.setAttribute('aria-pressed', String(state.trivia.sfx));
      });
    }

    const quitBtn = $('#trivia-quit-btn');
    if (quitBtn) {
      quitBtn.addEventListener('click', () => {
        state.trivia.screen = 'menu';
        state.trivia.questions = [];
        state.trivia.answers = [];
        state.trivia.answered = false;
        renderTriviaView();
      });
    }
  }

  function selectTriviaAnswer(optionIdx) {
    const t = state.trivia;
    if (t.screen !== 'quiz' || t.answered) return;
    const q = t.questions[t.index];
    if (!q || optionIdx < 0 || optionIdx >= q.options.length) return;
    const chosen = q.options[optionIdx];
    const correct = chosen === q.answer;
    t.answered = true;
    if (correct) t.score += 1;
    t.answers.push({ question: q, chosen, correct });
    playTriviaSfx(correct ? 'correct' : 'wrong');
    renderTriviaView();
  }

  function advanceTrivia() {
    const t = state.trivia;
    if (t.screen !== 'quiz' || !t.answered) return;
    if (t.index + 1 >= t.questions.length) {
      const profile = profileMgr.getProfile();
      t.lastOutcome = triviaScores.recordResult(t.mode, t.score, profile);
      t.screen = 'results';
      t.answered = false;
      const oc = t.lastOutcome && t.lastOutcome.outcome;
      if (oc === 'first' || oc === 'beat_other' || oc === 'beat_self' || t.score === t.questions.length) {
        playTriviaSfx('record');
      } else {
        playTriviaSfx('fanfare');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      renderTriviaView();
      return;
    }
    t.index += 1;
    t.answered = false;
    renderTriviaView();
  }

  function renderTriviaResults(root) {
    const { MODES, MODE_META, QUESTIONS_PER_ROUND } = window.DEX_TRIVIA;
    const t = state.trivia;
    const meta = MODE_META[t.mode] || MODE_META.easy;
    const total = t.questions.length || QUESTIONS_PER_ROUND;
    const pct = Math.round((t.score / total) * 100);
    const active = profileMgr.getProfile();
    const res = t.lastOutcome || { outcome: 'none', prev: null, current: null };
    const scores = triviaScores.getAll();

    let headline = 'Keep Training!';
    if (t.score === total) headline = 'Perfect Score! Pokémon Master!';
    else if (t.score >= 8) headline = 'Champion-Level Run!';
    else if (t.score >= 6) headline = 'Solid Trainer Knowledge!';
    else if (t.score >= 4) headline = 'Nice Effort!';

    let bannerClass = 'is-below';
    let bannerIcon = '🎯';
    let bannerTitle = '';
    let bannerSub = '';
    let bannerAvatars = '';

    if (res.outcome === 'first') {
      bannerClass = 'is-record';
      bannerIcon = '🏆';
      bannerTitle = `You set the first ${meta.label} High Score!`;
      bannerSub = `${active.name} claimed the ${meta.label} crown with ${t.score}/${total}.`;
      bannerAvatars = `<img class="trivia-outcome-avatar" src="${miniSpriteUrl(active.avatarId)}" alt="${escapeHtml(active.name)}" />`;
    } else if (res.outcome === 'beat_other' && res.prev) {
      bannerClass = 'is-record';
      bannerIcon = '👑';
      bannerTitle = `New High Score! You beat ${res.prev.name}!`;
      bannerSub = `You scored ${t.score}/${total} to pass ${res.prev.name}’s previous ${meta.label} record of ${res.prev.score}/${total}.`;
      bannerAvatars = `
        <img class="trivia-outcome-avatar is-prev" src="${triviaProfileAvatar(res.prev)}" alt="${escapeHtml(res.prev.name)}" />
        <span class="trivia-outcome-arrow" aria-hidden="true">→</span>
        <img class="trivia-outcome-avatar is-winner" src="${miniSpriteUrl(active.avatarId)}" alt="${escapeHtml(active.name)}" />`;
    } else if (res.outcome === 'beat_self' && res.prev) {
      bannerClass = 'is-record';
      bannerIcon = '⭐';
      bannerTitle = `New High Score! You beat your own best!`;
      bannerSub = `You climbed from ${res.prev.score}/${total} up to ${t.score}/${total} in ${meta.label} mode.`;
      bannerAvatars = `<img class="trivia-outcome-avatar is-winner" src="${miniSpriteUrl(active.avatarId)}" alt="${escapeHtml(active.name)}" />`;
    } else if (res.outcome === 'tied' && res.prev) {
      bannerClass = 'is-tied';
      bannerIcon = '🤝';
      const selfTie = res.prev.profileId === active.id;
      bannerTitle = selfTie
        ? `Tied your own ${meta.label} High Score!`
        : `Tied ${res.prev.name}’s ${meta.label} High Score!`;
      bannerSub = selfTie
        ? `You matched your record of ${res.prev.score}/${total}. Just 1 more to set a new high score!`
        : `You matched ${res.prev.name} at ${res.prev.score}/${total} — try again to take the lead!`;
      bannerAvatars = `<img class="trivia-outcome-avatar" src="${triviaProfileAvatar(res.prev)}" alt="${escapeHtml(res.prev.name)}" />`;
    } else if (res.prev) {
      bannerClass = 'is-below';
      bannerIcon = '🎯';
      const diff = res.prev.score - t.score;
      const selfHold = res.prev.profileId === active.id;
      bannerTitle = selfHold
        ? `Your ${meta.label} High Score is still ${res.prev.score}/${total}`
        : `High Score to beat: ${res.prev.score}/${total} by ${res.prev.name}`;
      bannerSub = `You were just ${diff} point${diff === 1 ? '' : 's'} away from ${selfHold ? 'beating your record' : `passing ${res.prev.name}`}.`;
      bannerAvatars = `<img class="trivia-outcome-avatar" src="${triviaProfileAvatar(res.prev)}" alt="${escapeHtml(res.prev.name)}" />`;
    }

    const scoreboardHtml = MODES.map(modeId => {
      const m = MODE_META[modeId];
      const hs = scores[modeId];
      return `
        <div class="trivia-sb-cell${modeId === t.mode ? ' is-current' : ''}" style="--mode-accent:${m.accent}">
          <span class="trivia-sb-mode">${escapeHtml(m.label)}</span>
          ${hs ? `
            <div class="trivia-sb-holder">
              <img src="${triviaProfileAvatar(hs)}" alt="" />
              <span>${escapeHtml(hs.name)}</span>
            </div>
            <strong class="trivia-sb-score">${hs.score}/${QUESTIONS_PER_ROUND}</strong>` : `
            <div class="trivia-sb-holder"><span style="color:var(--ink-muted)">Unclaimed</span></div>
            <strong class="trivia-sb-score" style="color:var(--ink-muted)">—/${QUESTIONS_PER_ROUND}</strong>`}
        </div>`;
    }).join('');

    const reviewHtml = t.answers.map((a, idx) => `
      <li class="trivia-review-item ${a.correct ? 'is-correct' : 'is-wrong'}">
        <span class="trivia-review-mark" aria-hidden="true">${a.correct ? '✓' : '✕'}</span>
        <div class="trivia-review-body">
          <div class="trivia-review-meta">
            <span>Q${idx + 1}</span>
            <span>·</span>
            <span>${escapeHtml(a.question.category)}</span>
          </div>
          <p class="trivia-review-q">${escapeHtml(a.question.prompt)}</p>
          <p class="trivia-review-a">
            ${a.correct
              ? `<strong>${escapeHtml(a.chosen)}</strong>`
              : `You answered <span class="trivia-rev-wrong">${escapeHtml(a.chosen)}</span> · Correct: <strong>${escapeHtml(a.question.answer)}</strong>`}
          </p>
          ${a.question.explanation ? `<p class="trivia-review-exp">${escapeHtml(a.question.explanation)}</p>` : ''}
        </div>
      </li>`).join('');

    root.innerHTML = `
      <div class="trivia-results-shell" style="--mode-accent:${meta.accent}">
        <div class="trivia-results-hero">
          <div class="trivia-score-ring" style="--score-pct:${pct}%">
            <div class="trivia-score-ring-inner">
              <span class="trivia-score-big">${t.score}</span>
              <span class="trivia-score-den">/ ${total}</span>
            </div>
          </div>
          <div class="trivia-results-copy">
            <div class="trivia-results-tags">
              <span class="trivia-mode-pill">${escapeHtml(meta.label)} Mode</span>
              <span class="trivia-player-chip" style="--p-accent:${active.accent}">
                <img src="${miniSpriteUrl(active.avatarId)}" alt="" />
                <strong>${escapeHtml(active.name)}</strong>
              </span>
            </div>
            <h1 class="trivia-results-title">${headline}</h1>
            <p class="trivia-results-pct">${pct}% accuracy · ${t.score} right, ${total - t.score} missed</p>
          </div>
        </div>

        ${bannerTitle ? `
          <div class="trivia-outcome-banner ${bannerClass}">
            <div class="trivia-outcome-icon" aria-hidden="true">${bannerIcon}</div>
            <div class="trivia-outcome-copy">
              <strong>${escapeHtml(bannerTitle)}</strong>
              <p>${escapeHtml(bannerSub)}</p>
            </div>
            ${bannerAvatars ? `<div class="trivia-outcome-avatars">${bannerAvatars}</div>` : ''}
          </div>` : ''}

        <div class="trivia-results-actions">
          <button class="btn btn-primary" id="trivia-play-again" type="button">Play ${escapeHtml(meta.label)} Again</button>
          <button class="btn btn-secondary" id="trivia-pick-mode" type="button">Choose Mode</button>
          <button class="btn btn-ghost" id="trivia-go-explore" type="button">Back to Pokédex</button>
        </div>

        <section class="trivia-scoreboard-card">
          <h2>Family High Scores</h2>
          <div class="trivia-scoreboard-grid">${scoreboardHtml}</div>
        </section>

        <section class="trivia-review-card">
          <h2>Question Review</h2>
          <ol class="trivia-review-list">${reviewHtml}</ol>
        </section>
      </div>
    `;

    $('#trivia-play-again').addEventListener('click', () => startTriviaRound(t.mode));
    $('#trivia-pick-mode').addEventListener('click', () => {
      state.trivia.screen = 'menu';
      renderTriviaView();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    $('#trivia-go-explore').addEventListener('click', () => switchView('explore'));
  }

  function initTriviaKeyboard() {
    document.addEventListener('keydown', (e) => {
      if (state.view !== 'trivia' || state.trivia.screen !== 'quiz') return;
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!$('#detail-modal').hidden || !$('#pin-modal').hidden || !$('#party-full-modal').hidden) return;
      const lb = $('#card-lightbox');
      if (lb && !lb.hidden) return;

      if (!state.trivia.answered && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        selectTriviaAnswer(Number(e.key) - 1);
      } else if (state.trivia.answered && (e.key === 'Enter' || e.key === ' ')) {
        if (document.activeElement && document.activeElement.id === 'trivia-quit-btn') return;
        if (document.activeElement && document.activeElement.id === 'trivia-sfx-toggle') return;
        e.preventDefault();
        advanceTrivia();
      }
    });
  }

  // Boot
  function init() {
    if (!DATA.length) {
      $('#potd-name').textContent = 'Dataset unavailable';
      return;
    }
    initTheme();
    initNav();
    initPotd();
    initExplorer();
    initModal();
    initPartyDialogs();
    initBattleModeTabs();
    initTriviaKeyboard();
    initProfileGate();
    syncTrainerChrome();

    if (triviaScores) {
      triviaScores.onChange(() => {
        if (state.view === 'trivia' && state.trivia.screen !== 'quiz') {
          renderTriviaView();
        }
      });
    }

    if (advMgr && window.DEX_ADVENTURE_UI) {
      advUI = window.DEX_ADVENTURE_UI.create({
        data: DATA,
        byId: BY_ID,
        specialForms: SPECIAL_FORMS,
        profileMgr,
        advMgr,
        showToast,
        getBattleDim: () => battleDim,
        setBattleDim: (dim) => setBattleDim(dim),
        switchView
      });
      advMgr.onChange(() => {
        syncTrainerChrome();
        renderProfileGate();
        if (state.view === 'party') renderPartyView();
        if (state.view === 'adventure' && advUI && advUI.getScreen() === 'map') advUI.render();
      });
    }

    if (window.DEX_FIREBASE && window.DEX_FIREBASE.FirestoreSync) {
      cloudSync = new window.DEX_FIREBASE.FirestoreSync(window.DEX_FIREBASE_CONFIG, {
        onRemoteParty: (profileId, pokemonIds, _updatedAt, megaFormId) => {
          profileMgr.applyRemoteParty(profileId, pokemonIds, megaFormId);
          renderProfileGate();
        },
        onTriviaScores: (remote) => {
          if (triviaScores) triviaScores.mergeRemote(remote);
        },
        onAdventureProgress: (profileId, remote) => {
          if (advMgr) advMgr.applyRemoteProgress(profileId, remote);
        },
        onStatus: (code, message) => {
          cloudStatus = { code, message };
          const pill = $('#party-cloud-pill');
          if (pill) {
            pill.className = `cloud-pill is-${code}`;
            const span = pill.querySelector('span:last-child');
            if (span) span.textContent = message;
          }
        }
      });
      profileMgr.attachCloudSync(cloudSync);
      if (triviaScores) triviaScores.attachCloudSync(cloudSync);
      if (advMgr) advMgr.attachCloudSync(cloudSync);
      cloudSync.init();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
