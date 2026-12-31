/* ============================================================================
   DEXORA — Adventure Mode UI Controller
   Renders the ongoing 100-stage horizontal SVG world map, Biome quick-jump
   bar, Stage opponent preview, dedicated per-stage Party Builder (3v3–6v6 +
   single Mega Evolution), 3D/2D Battle Simulator integration, and Victory /
   100-Stage Completion celebration.
   ============================================================================ */

(function () {
  const {
    TYPES, TYPE_COLORS, getBST, getDefensiveProfile, artworkUrl,
    miniSpriteUrl, formatDex, capitalize, escapeHtml
  } = window.DEX_CONST;
  const { BIOMES, TOTAL_STAGES } = window.DEX_ADVENTURE;
  const { applyMegaForm, simulatePartyBattle, PartyBattleRenderer } = window.DEX_PARTY_BATTLE;

  const CROWN_SVG = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14v2H5v2z"/></svg>`;
  const LOCK_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
  const CHECK_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`;

  function typeBadgesHtml(types) {
    return (types || []).map(t =>
      `<span class="type-badge" style="--t-color:${TYPE_COLORS[t] || '#888'}"><span class="t-dot"></span>${escapeHtml(t)}</span>`
    ).join('');
  }

  function playVictoryFanfare(isGrand) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const notes = isGrand
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]
        : [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = isGrand ? 'triangle' : 'sine';
        osc.frequency.value = freq;
        const t = ctx.currentTime + i * (isGrand ? 0.095 : 0.085);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.08, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + (isGrand ? 0.52 : 0.36));
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.58);
      });
      setTimeout(() => { try { ctx.close(); } catch {} }, 1200);
    } catch {}
  }

  function topWeaknesses(enemyTeam) {
    const counts = new Map();
    for (const p of enemyTeam) {
      const prof = getDefensiveProfile(p.t) || {};
      for (const [atkType, mult] of Object.entries(prof)) {
        if (mult >= 2) {
          counts.set(atkType, (counts.get(atkType) || 0) + (mult >= 4 ? 1.5 : 1));
        }
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 4)
      .map(([type, score]) => ({ type, count: Math.round(score) }));
  }

  // Geometric layout of all 100 nodes on the continuous horizontal world map
  const STEP_X = 104;
  const MAP_PAD_X = 90;
  const MAP_HEIGHT = 360;
  const MAP_WIDTH = MAP_PAD_X * 2 + (TOTAL_STAGES - 1) * STEP_X;

  function nodeCoords(stageNum) {
    const idx = stageNum - 1;
    const x = MAP_PAD_X + idx * STEP_X;
    // Gentle scenic winding road with varied peaks every biome
    const waveA = Math.sin(idx * 0.42) * 58;
    const waveB = Math.cos(idx * 0.16) * 26;
    const y = Math.round(196 + waveA + waveB);
    return { x, y };
  }

  function buildRoadPath(fromStage, toStage) {
    if (toStage < fromStage) return '';
    const pts = [];
    for (let s = fromStage; s <= toStage; s++) pts.push(nodeCoords(s));
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const cur = pts[i];
      const cx = (prev.x + cur.x) / 2;
      d += ` C ${cx} ${prev.y}, ${cx} ${cur.y}, ${cur.x} ${cur.y}`;
    }
    return d;
  }

  function biomeDecorSvg(biome, startX, width) {
    const cx = (frac) => Math.round(startX + width * frac);
    const id = biome.id;
    let shapes = '';
    if (id === 'meadow') {
      for (let i = 0; i < 6; i++) {
        const tx = cx(0.08 + i * 0.16);
        const ty = i % 2 === 0 ? 112 : 292;
        shapes += `<g opacity="0.55"><rect x="${tx - 4}" y="${ty + 18}" width="8" height="18" rx="3" fill="#6d4c3d"/><circle cx="${tx}" cy="${ty + 6}" r="22" fill="#3a9d5d"/><circle cx="${tx - 12}" cy="${ty + 14}" r="14" fill="#4ab86c"/><circle cx="${tx + 12}" cy="${ty + 14}" r="14" fill="#2f854d"/></g>`;
      }
    } else if (id === 'canyon') {
      for (let i = 0; i < 5; i++) {
        const tx = cx(0.1 + i * 0.2);
        const h = i % 2 === 0 ? 64 : 46;
        shapes += `<path d="M ${tx - 58} ${MAP_HEIGHT} L ${tx - 32} ${MAP_HEIGHT - h} L ${tx + 32} ${MAP_HEIGHT - h} L ${tx + 58} ${MAP_HEIGHT} Z" fill="rgba(168,94,42,0.28)"/>`;
        shapes += `<path d="M ${tx - 42} 145 L ${tx - 18} ${105 - (i % 2) * 16} L ${tx + 26} ${105 - (i % 2) * 16} L ${tx + 48} 145 Z" fill="rgba(186,112,56,0.22)"/>`;
      }
    } else if (id === 'coast') {
      for (let i = 0; i < 4; i++) {
        const wx = cx(0.12 + i * 0.24);
        shapes += `<path d="M ${wx - 60} 308 Q ${wx - 30} 294 ${wx} 308 T ${wx + 60} 308" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="5" stroke-linecap="round"/>`;
        shapes += `<ellipse cx="${wx + 24}" cy="108" rx="34" ry="12" fill="rgba(255,255,255,0.38)"/>`;
      }
    } else if (id === 'mistwood') {
      for (let i = 0; i < 6; i++) {
        const tx = cx(0.07 + i * 0.17);
        shapes += `<polygon points="${tx},68 ${tx - 24},138 ${tx + 24},138" fill="rgba(85,68,145,0.28)"/><circle cx="${tx + 12}" cy="${i % 2 ? 286 : 112}" r="4" fill="rgba(214,200,255,0.75)"/>`;
      }
    } else if (id === 'frostbite') {
      for (let i = 0; i < 5; i++) {
        const tx = cx(0.1 + i * 0.2);
        shapes += `<polygon points="${tx},64 ${tx - 64},178 ${tx + 64},178" fill="rgba(110,168,200,0.28)"/><polygon points="${tx},64 ${tx - 20},102 ${tx},96 ${tx + 22},104" fill="rgba(255,255,255,0.68)"/>`;
      }
    } else if (id === 'caldera') {
      for (let i = 0; i < 4; i++) {
        const tx = cx(0.13 + i * 0.25);
        shapes += `<path d="M ${tx - 68} 190 L ${tx - 22} 84 L ${tx + 22} 84 L ${tx + 68} 190 Z" fill="rgba(115,38,32,0.28)"/><ellipse cx="${tx}" cy="84" rx="22" ry="6" fill="rgba(255,112,48,0.45)"/>`;
      }
    } else if (id === 'stormspire') {
      for (let i = 0; i < 5; i++) {
        const tx = cx(0.09 + i * 0.2);
        shapes += `<path d="M ${tx - 34} 98 Q ${tx} 70 ${tx + 34} 98 Z" fill="rgba(255,255,255,0.45)"/><path d="M ${tx} 102 L ${tx - 8} 122 L ${tx + 3} 122 L ${tx - 6} 142" fill="none" stroke="rgba(245,190,42,0.6)" stroke-width="3" stroke-linecap="round"/>`;
      }
    } else if (id === 'astral') {
      for (let i = 0; i < 7; i++) {
        const tx = cx(0.07 + i * 0.145);
        const ty = i % 2 === 0 ? 86 : 300;
        shapes += `<polygon points="${tx},${ty - 14} ${tx + 10},${ty} ${tx},${ty + 14} ${tx - 10},${ty}" fill="rgba(176,130,235,0.42)"/>`;
      }
    } else if (id === 'circuit') {
      for (let i = 0; i < 4; i++) {
        const tx = cx(0.12 + i * 0.25);
        shapes += `<path d="M ${tx - 46} 146 A 46 46 0 0 1 ${tx + 46} 146" fill="none" stroke="rgba(200,59,46,0.24)" stroke-width="10"/>`;
      }
    } else if (id === 'summit') {
      const tx = cx(0.9);
      shapes += `<polygon points="${tx},34 ${tx - 95},220 ${tx + 95},220" fill="rgba(212,154,8,0.24)"/><circle cx="${tx}" cy="92" r="56" fill="rgba(242,188,46,0.18)"/>`;
      for (let i = 0; i < 6; i++) {
        const sx = cx(0.08 + i * 0.14);
        shapes += `<circle cx="${sx}" cy="${82 + (i % 3) * 28}" r="${3 + (i % 2) * 2}" fill="rgba(242,188,46,0.65)"/>`;
      }
    }
    return shapes;
  }

  function createAdventureUI(ctx) {
    const {
      data, byId, specialForms, profileMgr, advMgr, showToast,
      getBattleDim, setBattleDim, switchView
    } = ctx;

    const ui = {
      screen: 'map', // 'map' | 'stage'
      selectedStage: null,
      pickerQuery: '',
      pickerType: 'all',
      pickerSort: 'match',
      pickerLimit: 32,
      result: null,
      battleOutcome: null, // { won, isNewClear, justCompletedAll, stageNum }
      battleSfx: true,
      lastScrollX: null,
      renderer: null,
      renderer2d: null,
      renderer3d: null,
      battleEnded: false
    };

    function getRoot() {
      return document.getElementById('adventure-container');
    }

    function stopRenderers() {
      if (ui.renderer2d && ui.renderer2d.playing) ui.renderer2d.pause();
      if (ui.renderer3d && ui.renderer3d.playing) ui.renderer3d.pause();
    }

    function dispose3d() {
      stopRenderers();
      if (ui.renderer3d && typeof ui.renderer3d.dispose === 'function') {
        try { ui.renderer3d.dispose(); } catch {}
      }
      ui.renderer3d = null;
      ui.renderer2d = null;
      ui.renderer = null;
    }

    function scrollMapToStage(stageNum, behavior = 'smooth') {
      const vp = document.querySelector('.adv-map-viewport');
      if (!vp) return;
      const { x } = nodeCoords(stageNum);
      const target = Math.max(0, x - vp.clientWidth * 0.45);
      vp.scrollTo({ left: target, behavior });
    }

    function openStage(stageNum) {
      const prof = profileMgr.getProfile();
      if (!advMgr.isStageUnlocked(prof.id, stageNum)) {
        const prog = advMgr.getProgress(prof.id);
        showToast(`Clear Stage ${prog.nextStage} first to unlock Stage ${stageNum}!`);
        return;
      }
      dispose3d();
      ui.screen = 'stage';
      ui.selectedStage = stageNum;
      ui.result = null;
      ui.battleOutcome = null;
      ui.battleEnded = false;
      ui.pickerQuery = '';
      ui.pickerType = 'all';
      ui.pickerSort = 'match';
      ui.pickerLimit = 32;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function backToMap(focusStage = null) {
      const vp = document.querySelector('.adv-map-viewport');
      if (vp) ui.lastScrollX = vp.scrollLeft;
      dispose3d();
      ui.screen = 'map';
      ui.result = null;
      ui.battleOutcome = null;
      ui.battleEnded = false;
      render();
      requestAnimationFrame(() => {
        const prof = profileMgr.getProfile();
        const target = focusStage || advMgr.getProgress(prof.id).nextStage;
        scrollMapToStage(target, focusStage ? 'smooth' : 'auto');
      });
    }

    function renderMap() {
      const root = getRoot();
      if (!root) return;
      const prof = profileMgr.getProfile();
      const prog = advMgr.getProgress(prof.id);
      const pct = Math.round((prog.highestCleared / TOTAL_STAGES) * 100);
      const nextStageObj = advMgr.getStage(prog.nextStage);
      const nextBiome = BIOMES[nextStageObj.world - 1] || BIOMES[0];

      // World background bands + decor
      const biomeBandsSvg = BIOMES.map((b, i) => {
        const sx = i === 0 ? 0 : nodeCoords(b.range[0]).x - STEP_X / 2;
        const ex = i === BIOMES.length - 1 ? MAP_WIDTH : nodeCoords(b.range[1]).x + STEP_X / 2;
        const w = Math.max(0, ex - sx);
        return `
          <g class="adv-biome-band" data-biome="${b.id}">
            <rect x="${sx}" y="0" width="${w}" height="${MAP_HEIGHT}" fill="url(#grad-${b.id})" />
            ${i > 0 ? `<line x1="${sx}" y1="0" x2="${sx}" y2="${MAP_HEIGHT}" stroke="rgba(255,255,255,0.28)" stroke-width="2" stroke-dasharray="6 8" />` : ''}
            ${biomeDecorSvg(b, sx, w)}
          </g>`;
      }).join('');

      const gradientsSvg = BIOMES.map(b => `
        <linearGradient id="grad-${b.id}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--adv-${b.id}-sky, ${b.skyTop})" />
          <stop offset="56%" stop-color="var(--adv-${b.id}-mid, ${b.skyBottom})" />
          <stop offset="100%" stop-color="var(--adv-${b.id}-gnd, ${b.groundTop})" />
        </linearGradient>`).join('');

      const fullRoadD = buildRoadPath(1, TOTAL_STAGES);
      const clearedRoadD = prog.highestCleared >= 2 ? buildRoadPath(1, prog.highestCleared) : '';
      const activeSegD = prog.highestCleared >= 1 && prog.highestCleared < TOTAL_STAGES
        ? buildRoadPath(prog.highestCleared, prog.highestCleared + 1)
        : '';

      const biomeBannersHtml = BIOMES.map(b => {
        const pos = nodeCoords(b.range[0]);
        const leftPx = pos.x - 14;
        return `
          <div class="adv-world-banner" style="left:${leftPx}px; --b-accent:${b.accent}">
            <span class="adv-wb-tag">World ${b.world} · ${b.size}v${b.size}</span>
            <span class="adv-wb-name">${escapeHtml(b.name)}</span>
          </div>`;
      }).join('');

      const nodesHtml = advMgr.stages.map(st => {
        const { x, y } = nodeCoords(st.stage);
        const cleared = st.stage <= prog.highestCleared;
        const isNext = !prog.completed && st.stage === prog.nextStage;
        const unlocked = cleared || isNext;
        const cls = [
          'adv-node',
          cleared ? 'is-cleared' : '',
          isNext ? 'is-next' : '',
          !unlocked ? 'is-locked' : '',
          st.isBoss ? 'is-boss' : '',
          st.isMiniBoss ? 'is-miniboss' : '',
          st.stage === 100 ? 'is-finale' : ''
        ].filter(Boolean).join(' ');

        const formatTag = '';
        const inner = !unlocked
          ? `<span class="adv-node-lock">${LOCK_SVG}</span><span class="adv-node-num">${st.stage}</span>`
          : st.stage === 100
            ? `<span class="adv-node-crown">${CROWN_SVG}</span><span class="adv-node-num">100</span>`
            : st.isBoss
              ? `<span class="adv-node-crown">${CROWN_SVG}</span><span class="adv-node-num">${st.stage}</span>`
              : cleared
                ? `<span class="adv-node-check">${CHECK_SVG}</span><span class="adv-node-num">${st.stage}</span>`
                : `<span class="adv-node-num is-big">${st.stage}</span>`;

        const spriteBubble = (st.isBoss || isNext || st.stage === 100)
          ? `<img class="adv-node-sprite" src="${miniSpriteUrl(st.aceId)}" alt="${escapeHtml(st.aceName)}" loading="lazy" />`
          : '';
        const nextChip = isNext ? `<span class="adv-next-chip">NEXT</span>` : '';
        const megaDot = st.hasMega ? `<span class="adv-mega-pip" title="Mega Boss">✦</span>` : '';
        const title = `${st.stage === 100 ? 'GRAND FINALE · ' : ''}Stage ${st.stage} (${st.size}v${st.size}) — ${st.trainerName}${st.hasMega ? ' [Mega]' : ''} · Avg BST ${st.avgBst}`;

        return `
          <button class="${cls}" type="button" data-stage="${st.stage}" style="left:${x}px; top:${y}px; --n-accent:${st.biomeAccent}" title="${escapeHtml(title)}" aria-label="${escapeHtml(title)}">
            ${formatTag}
            ${nextChip}
            ${spriteBubble}
            <span class="adv-node-disc">${inner}${megaDot}</span>
            <span class="adv-node-caption">${st.stage === 100 ? 'Finale' : st.isBoss ? `Boss ${st.stage}` : `${st.size}v${st.size}`}</span>
          </button>`;
      }).join('');

      const biomePillsHtml = BIOMES.map(b => {
        const clearedInBiome = Math.max(0, Math.min(10, prog.highestCleared - b.range[0] + 1));
        const isCurrent = nextStageObj.world === b.world;
        const isDone = clearedInBiome >= 10;
        return `
          <button class="adv-biome-pill${isCurrent ? ' is-current' : ''}${isDone ? ' is-done' : ''}" type="button" data-jump-stage="${b.range[0]}" style="--b-accent:${b.accent}">
            <span class="abp-dot"></span>
            <span class="abp-name">W${b.world} ${escapeHtml(b.name.split(' ')[0])}</span>
            <span class="abp-meta">${b.size}v${b.size} · ${clearedInBiome}/10</span>
          </button>`;
      }).join('');

      root.innerHTML = `
        <div class="adv-hero" style="--p-accent:${prof.accent}; --b-accent:${nextBiome.accent}">
          <div class="adv-hero-left">
            <div class="adv-trainer-avatar${prog.completed ? ' is-champion' : ''}">
              <img src="${artworkUrl(prof.avatarId)}" alt="${escapeHtml(prof.avatarName)}" />
              ${prog.completed ? `<span class="adv-crown-badge is-md" title="Adventure Master — Beat all 100 stages!">${CROWN_SVG}</span>` : ''}
            </div>
            <div class="adv-hero-copy">
              <div class="adv-eyebrow">
                <span>Adventure Mode</span>
                <span class="dot-sep" aria-hidden="true"></span>
                <span>100 Stages · 10 Worlds</span>
                ${prog.completed ? `<span class="adv-master-tag">${CROWN_SVG} Champion</span>` : ''}
              </div>
              <h1>${escapeHtml(prof.name)}’s World Journey</h1>
              <p class="adv-hero-sub">Build a custom counter party for each stage. Stages 1–10 are 3v3, 11–20 are 4v4, 21–30 are 5v5, and 31–100 are full 6v6 battles.</p>
              <div class="adv-progress-wrap">
                <div class="adv-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${prog.highestCleared}">
                  <div class="adv-progress-fill" style="width:${pct}%"></div>
                  <span class="adv-tick" style="left:10%" title="Stage 10: 3v3 → 4v4"></span>
                  <span class="adv-tick" style="left:20%" title="Stage 20: 4v4 → 5v5"></span>
                  <span class="adv-tick" style="left:30%" title="Stage 30: 5v5 → 6v6"></span>
                </div>
                <div class="adv-progress-meta">
                  <strong>${prog.highestCleared} / ${TOTAL_STAGES} cleared</strong>
                  <span>${prog.completed ? 'Crown badge unlocked on your profile!' : `Next: Stage ${prog.nextStage} · ${nextStageObj.size}v${nextStageObj.size} (${nextStageObj.biomeName})`}</span>
                </div>
              </div>
            </div>
          </div>
          <div class="adv-hero-actions">
            <button class="btn btn-primary" id="adv-play-next" type="button">
              ${prog.completed ? `${CROWN_SVG} Replay Stage 100` : `Play Stage ${prog.nextStage} →`}
            </button>
            <button class="btn btn-secondary btn-sm" id="adv-jump-current" type="button">Center Map</button>
          </div>
        </div>

        <div class="adv-biome-strip" aria-label="Jump to world">
          ${biomePillsHtml}
        </div>

        <div class="adv-map-shell">
          <button class="adv-map-arrow is-left" id="adv-pan-left" type="button" aria-label="Scroll map left">‹</button>
          <button class="adv-map-arrow is-right" id="adv-pan-right" type="button" aria-label="Scroll map right">›</button>
          <div class="adv-map-viewport" id="adv-map-viewport" tabindex="0" aria-label="100-stage horizontal Adventure world map">
            <div class="adv-map-track" style="width:${MAP_WIDTH}px; height:${MAP_HEIGHT}px;">
              <svg class="adv-map-svg" viewBox="0 0 ${MAP_WIDTH} ${MAP_HEIGHT}" width="${MAP_WIDTH}" height="${MAP_HEIGHT}" aria-hidden="true">
                <defs>${gradientsSvg}</defs>
                ${biomeBandsSvg}
                <path d="${fullRoadD}" fill="none" stroke="rgba(40,32,20,0.2)" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" />
                <path d="${fullRoadD}" fill="none" stroke="rgba(255,250,234,0.85)" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" />
                <path d="${fullRoadD}" fill="none" stroke="rgba(160,130,85,0.45)" stroke-width="2" stroke-dasharray="8 9" stroke-linecap="round" />
                ${clearedRoadD ? `<path d="${clearedRoadD}" fill="none" stroke="#22c55e" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" opacity="0.88" />` : ''}
                ${activeSegD ? `<path d="${activeSegD}" fill="none" stroke="${prof.accent}" stroke-width="7" stroke-dasharray="10 8" stroke-linecap="round" />` : ''}
              </svg>
              ${biomeBannersHtml}
              ${nodesHtml}
            </div>
          </div>
          <div class="adv-map-footer">
            <span>Drag or swipe horizontally to explore all 10 worlds · Beat Stage 100 to earn the golden crown badge on your profile photo.</span>
            <div class="adv-legend">
              <span><i class="leg-dot is-cleared"></i>Cleared</span>
              <span><i class="leg-dot is-next" style="--p-accent:${prof.accent}"></i>Next</span>
              <span><i class="leg-dot is-boss"></i>Boss / Mega</span>
              <span><i class="leg-dot is-locked"></i>Locked</span>
            </div>
          </div>
        </div>
      `;

      // Bind map interactions
      root.querySelectorAll('.adv-node').forEach(btn => {
        btn.addEventListener('click', () => {
          if (dragMoved) return;
          openStage(Number(btn.dataset.stage));
        });
      });

      root.querySelectorAll('[data-jump-stage]').forEach(btn => {
        btn.addEventListener('click', () => scrollMapToStage(Number(btn.dataset.jumpStage), 'smooth'));
      });

      const playNextBtn = root.querySelector('#adv-play-next');
      if (playNextBtn) {
        playNextBtn.addEventListener('click', () => openStage(prog.completed ? 100 : prog.nextStage));
      }
      const jumpCurBtn = root.querySelector('#adv-jump-current');
      if (jumpCurBtn) {
        jumpCurBtn.addEventListener('click', () => scrollMapToStage(prog.nextStage, 'smooth'));
      }

      const vp = root.querySelector('#adv-map-viewport');
      const panLeft = root.querySelector('#adv-pan-left');
      const panRight = root.querySelector('#adv-pan-right');
      if (panLeft && vp) panLeft.addEventListener('click', () => vp.scrollBy({ left: -620, behavior: 'smooth' }));
      if (panRight && vp) panRight.addEventListener('click', () => vp.scrollBy({ left: 620, behavior: 'smooth' }));

      // Drag-to-scroll on desktop
      let isDown = false;
      let startX = 0;
      let startScroll = 0;
      let dragMoved = false;
      if (vp) {
        vp.addEventListener('pointerdown', (e) => {
          if (e.pointerType !== 'mouse') return;
          isDown = true;
          dragMoved = false;
          startX = e.clientX;
          startScroll = vp.scrollLeft;
        });
        vp.addEventListener('pointermove', (e) => {
          if (!isDown) return;
          const dx = e.clientX - startX;
          if (Math.abs(dx) > 6) {
            dragMoved = true;
            vp.classList.add('is-dragging');
          }
          if (dragMoved) vp.scrollLeft = startScroll - dx;
        });
        const endDrag = () => {
          isDown = false;
          vp.classList.remove('is-dragging');
          setTimeout(() => { dragMoved = false; }, 0);
        };
        vp.addEventListener('pointerup', endDrag);
        vp.addEventListener('pointerleave', endDrag);
      }

      // Auto-center on next stage first load
      requestAnimationFrame(() => {
        if (ui.lastScrollX != null && vp) {
          vp.scrollLeft = ui.lastScrollX;
          ui.lastScrollX = null;
        } else {
          scrollMapToStage(prog.nextStage, 'auto');
        }
      });
    }

    function getFilteredPickerList(stage, playerIds, enemyTeam) {
      const q = ui.pickerQuery.trim().toLowerCase().replace(/^#/, '');
      const chooseBestMove = window.DEX_BATTLE.chooseBestMove;
      let list = data.filter(p => {
        if (ui.pickerType !== 'all' && !p.t.includes(ui.pickerType)) return false;
        if (q) {
          const matchName = p.n.toLowerCase().includes(q) || (p.slug || '').includes(q);
          const matchId = String(p.id) === q || String(p.id).padStart(4, '0').includes(q);
          if (!matchName && !matchId) return false;
        }
        return true;
      });

      if (ui.pickerSort === 'bst-desc') {
        list = list.slice().sort((a, b) => getBST(b) - getBST(a) || a.id - b.id);
      } else if (ui.pickerSort === 'spe-desc') {
        list = list.slice().sort((a, b) => b.s[5] - a.s[5] || a.id - b.id);
      } else if (ui.pickerSort === 'id-asc') {
        list = list.slice().sort((a, b) => a.id - b.id);
      } else {
        // 'match': score by STAB advantage against enemy party
        const scored = list.map(p => {
          let edge = 0;
          for (const e of enemyTeam) {
            const mA = chooseBestMove(p, e);
            const mB = chooseBestMove(e, p);
            edge += (mA.primary.mult - mB.primary.mult) * 26 + ((mA.atkStat / Math.max(30, mA.defStat)) - (mB.atkStat / Math.max(30, mB.defStat))) * 16;
          }
          edge /= Math.max(1, enemyTeam.length);
          const bstBoost = (getBST(p) - stage.avgBst) * 0.08;
          return { p, s: edge + bstBoost };
        });
        scored.sort((a, b) => b.s - a.s);
        list = scored.map(x => x.p);
      }
      return list;
    }

    function renderStage() {
      const root = getRoot();
      if (!root) return;
      const prof = profileMgr.getProfile();
      const prog = advMgr.getProgress(prof.id);
      const stage = advMgr.getStage(ui.selectedStage || prog.nextStage);
      const biome = BIOMES[stage.world - 1] || BIOMES[0];
      const enemyTeam = advMgr.buildEnemyTeam(stage.stage);
      const draft = advMgr.getStageTeam(prof.id, stage.stage);
      const playerTeam = advMgr.buildPlayerTeam(prof.id, stage.stage);
      const isCleared = advMgr.isStageCleared(prof.id, stage.stage);
      const isFull = draft.ids.length === stage.size;
      const canPrev = stage.stage > 1;
      const canNext = stage.stage < TOTAL_STAGES && advMgr.isStageUnlocked(prof.id, stage.stage + 1);

      const playerBst = playerTeam.reduce((s, p) => s + getBST(p), 0);
      const enemyBst = enemyTeam.reduce((s, p) => s + getBST(p), 0);
      const playerCov = new Set(playerTeam.flatMap(p => p.t)).size;
      const enemyCov = new Set(enemyTeam.flatMap(p => p.t)).size;
      const weaks = topWeaknesses(enemyTeam);

      const enemyCardsHtml = enemyTeam.map((p, idx) => `
        <div class="adv-enemy-slot${p.isMega ? ' is-mega' : ''}" style="--c-tint:${TYPE_COLORS[p.t[0]] || '#888'}">
          <span class="adv-slot-index">#${idx + 1}</span>
          ${p.isMega ? `<span class="adv-mega-badge">✦ MEGA</span>` : ''}
          <img src="${artworkUrl(p.artId || p.id)}" alt="${escapeHtml(p.n)}" loading="lazy" />
          <strong>${escapeHtml(p.n)}</strong>
          <div class="type-list">${typeBadgesHtml(p.t)}</div>
          <span class="adv-slot-stats">BST ${getBST(p)} · SPE ${p.s[5]}</span>
        </div>`).join('');

      const playerSlotsHtml = Array.from({ length: stage.size }, (_, i) => {
        const baseId = draft.ids[i];
        if (!baseId) {
          return `
            <button class="adv-player-slot is-empty" type="button" data-focus-picker="1">
              <span class="adv-empty-plus">+</span>
              <span class="adv-empty-label">Slot ${i + 1}</span>
              <span class="adv-empty-sub">Tap to pick</span>
            </button>`;
        }
        const p = playerTeam[i];
        const baseP = byId.get(baseId);
        const megaOpts = advMgr.getMegaOptionsFor(baseId);
        const activeMegaId = p.isMega ? p.megaFormId : null;
        const bstDelta = p.isMega ? (getBST(p) - getBST(baseP)) : 0;

        let megaControlHtml = '';
        if (megaOpts.length === 1) {
          const f = megaOpts[0];
          megaControlHtml = `
            <button class="party-mega-btn${activeMegaId === f.id ? ' is-active' : ''}" type="button" data-adv-mega="${f.id}">
              ✦ ${activeMegaId === f.id ? 'Mega Active' : `Mega Evolve`}
            </button>`;
        } else if (megaOpts.length > 1) {
          megaControlHtml = `
            <div class="party-mega-multi">
              ${megaOpts.map(f => {
                const shortLbl = f.n.replace(/^Mega\s+/i, '').replace(new RegExp(`^${baseP.n}\\s*`, 'i'), '').trim() || 'Mega';
                return `<button class="party-mega-btn is-sm${activeMegaId === f.id ? ' is-active' : ''}" type="button" data-adv-mega="${f.id}">✦ ${escapeHtml(shortLbl)}</button>`;
              }).join('')}
            </div>`;
        }

        return `
          <div class="adv-player-slot is-filled${p.isMega ? ' is-mega' : ''}" style="--c-tint:${TYPE_COLORS[p.t[0]] || '#888'}">
            <span class="adv-slot-index">${i === 0 ? 'LEAD' : `#${i + 1}`}</span>
            ${p.isMega ? `<span class="adv-mega-badge">✦ MEGA</span>` : ''}
            <img src="${artworkUrl(p.artId || p.id)}" alt="${escapeHtml(p.n)}" loading="lazy" />
            <strong>${escapeHtml(p.n)}</strong>
            <div class="type-list">${typeBadgesHtml(p.t)}</div>
            <span class="adv-slot-stats">BST ${getBST(p)}${bstDelta > 0 ? ` <em class="mega-delta">(+${bstDelta})</em>` : ''} · SPE ${p.s[5]}</span>
            ${megaControlHtml}
            <div class="adv-slot-actions">
              <div class="mini-icon-group">
                ${i > 0 ? `<button class="mini-action-btn" data-adv-move="${i},-1" type="button" title="Move left">←</button>` : ''}
                ${i < draft.ids.length - 1 ? `<button class="mini-action-btn" data-adv-move="${i},1" type="button" title="Move right">→</button>` : ''}
              </div>
              <button class="mini-action-btn is-danger" data-adv-remove="${i}" type="button">×</button>
            </div>
          </div>`;
      }).join('');

      const fullList = getFilteredPickerList(stage, draft.ids, enemyTeam);
      const shownList = fullList.slice(0, ui.pickerLimit);
      const pickerCardsHtml = shownList.length
        ? shownList.map(p => {
            const inTeam = draft.ids.includes(p.id);
            const hasMega = advMgr.getMegaOptionsFor(p.id).length > 0;
            return `
              <button class="adv-pick-card${inTeam ? ' is-added' : ''}" type="button" data-adv-add="${p.id}" style="--c-tint:${TYPE_COLORS[p.t[0]] || '#888'}"${inTeam ? ' title="Already in your stage party"' : ''}>
                <img src="${miniSpriteUrl(p.id)}" alt="${escapeHtml(p.n)}" loading="lazy" />
                <div class="adv-pick-copy">
                  <span class="adv-pick-name">${escapeHtml(p.n)}${hasMega ? ' <em class="adv-pick-mega" title="Can Mega Evolve">✦</em>' : ''}</span>
                  <span class="adv-pick-meta">${p.t.map(capitalize).join('/')} · BST ${getBST(p)} · SPE ${p.s[5]}</span>
                </div>
                <span class="adv-pick-flag">${inTeam ? '✓' : '+'}</span>
              </button>`;
          }).join('')
        : `<div class="adv-picker-empty">No Pokémon match your search.</div>`;

      const weakChips = weaks.map(w =>
        `<span class="type-badge" style="--t-color:${TYPE_COLORS[w.type] || '#888'}"><span class="t-dot"></span>${escapeHtml(w.type)} ×${w.count}</span>`
      ).join('');

      const dim = getBattleDim();
      const showArena = !!ui.result;
      const outcome = ui.battleOutcome;

      root.innerHTML = `
        <div class="adv-stage-topbar">
          <button class="btn btn-ghost btn-sm" id="adv-back-map" type="button">← World Map</button>
          <div class="adv-stage-title-pills">
            <span class="adv-pill" style="--b-accent:${biome.accent}">World ${stage.world} · ${escapeHtml(biome.name)}</span>
            <span class="adv-pill is-format">${stage.size}v${stage.size}</span>
            ${stage.isBoss ? `<span class="adv-pill is-boss">${stage.stage === 100 ? 'Grand Finale' : 'Boss Stage'}</span>` : ''}
            ${isCleared ? `<span class="adv-pill is-cleared">✓ Cleared</span>` : ''}
          </div>
          <div class="adv-stage-nav">
            <button class="btn btn-ghost btn-sm" id="adv-prev-stage" type="button"${canPrev ? '' : ' disabled'}>← Prev</button>
            <button class="btn btn-ghost btn-sm" id="adv-next-stage-top" type="button"${canNext ? '' : ' disabled'}>Next →</button>
          </div>
        </div>

        <section class="adv-enemy-card" style="--b-accent:${biome.accent}">
          <div class="adv-enemy-head">
            <div>
              <div class="adv-eyebrow">
                <span>Stage ${stage.stage} of ${TOTAL_STAGES}</span>
                <span class="dot-sep" aria-hidden="true"></span>
                <span>${escapeHtml(stage.tierLabel)} Tier</span>
                ${stage.hasMega ? `<span class="dot-sep" aria-hidden="true"></span><span class="adv-mega-text">✦ Mega Boss</span>` : ''}
              </div>
              <h2>${escapeHtml(stage.trainerName)}’s Party</h2>
              <p>Study their lineup and weaknesses below, then assemble a ${stage.size}-Pokémon team to defeat them.</p>
            </div>
            <div class="adv-enemy-stats">
              <div class="pa-card"><span class="k">Total BST</span><span class="v">${enemyBst.toLocaleString()}</span></div>
              <div class="pa-card"><span class="k">Avg BST</span><span class="v">${stage.avgBst}</span></div>
              <div class="pa-card"><span class="k">Types</span><span class="v">${enemyCov}</span></div>
            </div>
          </div>
          <div class="adv-team-grid size-${stage.size}">
            ${enemyCardsHtml}
          </div>
          ${weakChips ? `<div class="adv-weak-row"><span class="adv-weak-label">Best attack types vs this team:</span>${weakChips}</div>` : ''}
        </section>

        <section class="adv-builder-card" id="adv-builder-section" style="--p-accent:${prof.accent}">
          <div class="adv-builder-head">
            <div>
              <h2>Your Party for Stage ${stage.stage}</h2>
              <p>Saved separately from your main family party · You may Mega Evolve <strong>1 Pokémon</strong>.</p>
            </div>
            <div class="adv-builder-tools">
              <button class="btn btn-secondary btn-sm" id="adv-import-party" type="button">Import My Party</button>
              <button class="btn btn-secondary btn-sm" id="adv-autofill" type="button">Auto-Fill Counters</button>
              ${draft.ids.length ? `<button class="btn btn-ghost btn-sm" id="adv-clear-team" type="button">Clear</button>` : ''}
            </div>
          </div>

          <div class="adv-team-grid size-${stage.size}">
            ${playerSlotsHtml}
          </div>

          <div class="adv-launch-bar">
            <div class="adv-launch-stats">
              <span class="adv-count-chip${isFull ? ' is-ready' : ''}">${draft.ids.length} / ${stage.size} Pokémon</span>
              <span>Your BST: <strong>${playerBst.toLocaleString()}</strong> <em class="${playerBst >= enemyBst ? 'is-pos' : 'is-neg'}">(${playerBst >= enemyBst ? '+' : ''}${(playerBst - enemyBst).toLocaleString()} vs enemy)</em></span>
              <span>Coverage: <strong>${playerCov} types</strong></span>
            </div>
            <button class="btn btn-primary adv-start-btn" id="adv-start-battle" type="button"${isFull ? '' : ' disabled'}>
              ${isFull ? `⚔ Start Stage ${stage.stage} Battle` : `Pick ${stage.size - draft.ids.length} More Pokémon`}
            </button>
          </div>

          <div class="adv-picker">
            <div class="adv-picker-controls">
              <input id="adv-picker-search" class="combo-input" type="text" placeholder="Search Pokémon name or #…" value="${escapeHtml(ui.pickerQuery)}" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" />
              <select id="adv-picker-type" class="adv-select" aria-label="Filter by type">
                <option value="all"${ui.pickerType === 'all' ? ' selected' : ''}>All Types</option>
                ${TYPES.map(t => `<option value="${t}"${ui.pickerType === t ? ' selected' : ''}>${escapeHtml(capitalize(t))}</option>`).join('')}
              </select>
              <select id="adv-picker-sort" class="adv-select" aria-label="Sort candidates">
                <option value="match"${ui.pickerSort === 'match' ? ' selected' : ''}>Sort: Best Counters</option>
                <option value="bst-desc"${ui.pickerSort === 'bst-desc' ? ' selected' : ''}>Sort: Highest BST</option>
                <option value="spe-desc"${ui.pickerSort === 'spe-desc' ? ' selected' : ''}>Sort: Fastest (SPE)</option>
                <option value="id-asc"${ui.pickerSort === 'id-asc' ? ' selected' : ''}>Sort: Pokédex #</option>
              </select>
            </div>
            <div class="adv-picker-grid" id="adv-picker-grid">
              ${pickerCardsHtml}
            </div>
            ${fullList.length > shownList.length ? `<div class="adv-picker-more"><button class="btn btn-ghost btn-sm" id="adv-picker-more-btn" type="button">Show more (${fullList.length - shownList.length} remaining)</button></div>` : ''}
          </div>
        </section>

        ${showArena ? `
          <section class="adv-arena-wrap" id="adv-arena-wrap">
            ${outcome ? renderOutcomeBanner(stage, outcome, ui.result, prof) : ''}
            <div class="cinema-card">
              <div class="cinema-head">
                <div>
                  <h2>Stage ${stage.stage} · ${stage.size}v${stage.size} Battle</h2>
                  <p>${escapeHtml(prof.name)} vs ${escapeHtml(stage.trainerName)} · ${escapeHtml(biome.name)}</p>
                </div>
                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                  <div class="b3d-dim-switch" role="group" aria-label="Adventure battle visual mode">
                    <button class="b3d-dim-btn${dim === '3d' ? ' is-active' : ''}" data-adv-dim="3d" type="button">3D</button>
                    <button class="b3d-dim-btn${dim === '2d' ? ' is-active' : ''}" data-adv-dim="2d" type="button">2D</button>
                  </div>
                  <button class="pill-toggle${ui.battleSfx ? ' is-on' : ''}" id="btn-adv-sfx" type="button">Battle SFX</button>
                  ${!ui.battleEnded ? `<button class="btn btn-secondary btn-sm" id="btn-adv-skip" type="button">Skip to Result</button>` : ''}
                </div>
              </div>

              <div class="cinema-frame" id="cinema-frame-adv">
                <div class="battle-3d-host" id="adv-3d-host"${dim === '3d' ? '' : ' hidden'} aria-label="Interactive 3D Adventure battle"></div>
                <canvas id="adv-battle-canvas" width="1280" height="720"${dim === '3d' ? ' hidden' : ''} aria-label="Animated Adventure battle"></canvas>
                <div class="cinema-overlay-start" id="adv-overlay">
                  <button class="play-big-btn" id="btn-adv-start" type="button">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 3 20 12 6 21 6 3"/></svg>
                    View Battle Simulation
                  </button>
                  <span class="cinema-overlay-note">${stage.size}v${stage.size} Adventure Battle</span>
                </div>
              </div>

              <div class="cinema-controls">
                <button class="btn btn-secondary btn-sm" id="btn-adv-play-pause" type="button">Play</button>
                <button class="btn btn-ghost btn-sm" id="btn-adv-replay" type="button">Replay</button>
                <div class="scrubber-wrap">
                  <input id="adv-scrubber" class="scrubber" type="range" min="0" max="40" step="0.05" value="0" aria-label="Adventure battle timeline" />
                  <span class="time-code" id="adv-time">0.0s</span>
                </div>
              </div>

              <div class="pb-round-log" id="adv-round-log" aria-label="Adventure battle play-by-play log">
                ${(ui.result.events || []).map(ev => `
                  <div class="log-step">
                    <span class="log-time">${ev.start.toFixed(1)}s</span>
                    <span class="log-text">${escapeHtml(ev.caption)}</span>
                  </div>`).join('')}
              </div>
            </div>
          </section>` : ''}
      `;

      bindStageEvents(stage, draft, playerTeam, enemyTeam);

      if (showArena) {
        initArenaRenderer(stage, ui.result);
      }
    }

    function renderOutcomeBanner(stage, outcome, res, prof) {
      const won = outcome.won;
      const isGrand = outcome.justCompletedAll;
      const cls = isGrand ? 'is-grand' : won ? 'is-win' : 'is-loss';
      const title = isGrand
        ? 'All 100 Stages Conquered!'
        : won
          ? `Stage ${stage.stage} Cleared!`
          : `Defeated on Stage ${stage.stage}`;
      const sub = isGrand
        ? `Congratulations, ${prof.name}! The golden Adventure Master crown badge is now permanently unlocked on your profile photo.`
        : won
          ? `${prof.name} finished with ${res.winnerAlive} of ${res.winnerTotal} Pokémon standing (${res.probA}% win odds). MVP: ${res.mvp.p.n} (${res.mvp.kos} KO${res.mvp.kos === 1 ? '' : 's'}).`
          : `${stage.trainerName} held on with ${res.winnerAlive} of ${res.winnerTotal} Pokémon left (${res.probA}% player win odds). Adjust your counters or slot order and retry!`;
      return `
        <div class="adv-outcome-banner ${cls}" role="status" aria-live="polite">
          <div class="adv-outcome-icon" aria-hidden="true">${isGrand || won ? CROWN_SVG : '⚔'}</div>
          <div class="adv-outcome-copy">
            <h3>${escapeHtml(title)}</h3>
            <p>${escapeHtml(sub)}</p>
          </div>
          <div class="adv-outcome-actions">
            ${won && stage.stage < TOTAL_STAGES ? `<button class="btn btn-primary" id="adv-outcome-next" type="button">Stage ${stage.stage + 1} →</button>` : ''}
            ${!won ? `<button class="btn btn-primary" id="adv-outcome-retry" type="button">Edit Team &amp; Retry</button>` : ''}
            <button class="btn btn-secondary btn-sm" id="adv-outcome-map" type="button">World Map</button>
          </div>
        </div>`;
    }

    function bindStageEvents(stage, draft) {
      const root = getRoot();
      const prof = profileMgr.getProfile();

      const backBtn = root.querySelector('#adv-back-map');
      if (backBtn) backBtn.addEventListener('click', () => backToMap(stage.stage));

      const prevBtn = root.querySelector('#adv-prev-stage');
      if (prevBtn && !prevBtn.disabled) prevBtn.addEventListener('click', () => openStage(stage.stage - 1));
      const nextBtn = root.querySelector('#adv-next-stage-top');
      if (nextBtn && !nextBtn.disabled) nextBtn.addEventListener('click', () => openStage(stage.stage + 1));

      // Builder actions
      root.querySelectorAll('[data-focus-picker]').forEach(btn => {
        btn.addEventListener('click', () => {
          const inp = root.querySelector('#adv-picker-search');
          if (inp) { inp.focus(); inp.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        });
      });

      const importBtn = root.querySelector('#adv-import-party');
      if (importBtn) {
        importBtn.addEventListener('click', () => {
          const myIds = profileMgr.getParty(prof.id).slice(0, stage.size);
          if (!myIds.length) {
            showToast(`Your main party is empty — pick Pokémon below or tap Auto-Fill Counters.`);
            return;
          }
          const myMega = profileMgr.getMegaFormId(prof.id);
          advMgr.setStageTeam(prof.id, stage.stage, myIds, myMega);
          ui.result = null; ui.battleOutcome = null; dispose3d();
          renderStage();
          showToast(`Imported ${myIds.length} Pokémon from ${prof.name}’s party.`);
        });
      }

      const autoBtn = root.querySelector('#adv-autofill');
      if (autoBtn) {
        autoBtn.addEventListener('click', () => {
          const sug = advMgr.suggestCounterTeam(stage.stage, draft.ids, draft.megaFormId);
          advMgr.setStageTeam(prof.id, stage.stage, sug.ids, sug.megaFormId);
          ui.result = null; ui.battleOutcome = null; dispose3d();
          renderStage();
          showToast(`Auto-filled a ${stage.size}-Pokémon counter party!`);
        });
      }

      const clearBtn = root.querySelector('#adv-clear-team');
      if (clearBtn) {
        clearBtn.addEventListener('click', () => {
          advMgr.setStageTeam(prof.id, stage.stage, [], null);
          ui.result = null; ui.battleOutcome = null; dispose3d();
          renderStage();
        });
      }

      root.querySelectorAll('[data-adv-remove]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.advRemove);
          const next = draft.ids.slice();
          next.splice(idx, 1);
          advMgr.setStageTeam(prof.id, stage.stage, next, draft.megaFormId);
          ui.result = null; ui.battleOutcome = null; dispose3d();
          renderStage();
        });
      });

      root.querySelectorAll('[data-adv-move]').forEach(btn => {
        btn.addEventListener('click', () => {
          const [iStr, dStr] = btn.dataset.advMove.split(',');
          const i = Number(iStr), j = i + Number(dStr);
          const next = draft.ids.slice();
          if (j < 0 || j >= next.length) return;
          [next[i], next[j]] = [next[j], next[i]];
          advMgr.setStageTeam(prof.id, stage.stage, next, draft.megaFormId);
          ui.result = null; ui.battleOutcome = null; dispose3d();
          renderStage();
        });
      });

      root.querySelectorAll('[data-adv-mega]').forEach(btn => {
        btn.addEventListener('click', () => {
          const fid = Number(btn.dataset.advMega);
          const nextMega = draft.megaFormId === fid ? null : fid;
          advMgr.setStageTeam(prof.id, stage.stage, draft.ids, nextMega);
          ui.result = null; ui.battleOutcome = null; dispose3d();
          renderStage();
        });
      });

      root.querySelectorAll('[data-adv-add]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = Number(btn.dataset.advAdd);
          if (draft.ids.includes(id)) {
            showToast('Already in your stage party.');
            return;
          }
          if (draft.ids.length >= stage.size) {
            showToast(`Stage ${stage.stage} allows ${stage.size} Pokémon — remove one first.`);
            return;
          }
          const next = [...draft.ids, id];
          advMgr.setStageTeam(prof.id, stage.stage, next, draft.megaFormId);
          ui.result = null; ui.battleOutcome = null; dispose3d();
          renderStage();
        });
      });

      // Search & filters
      const searchInput = root.querySelector('#adv-picker-search');
      if (searchInput) {
        let timer = null;
        searchInput.addEventListener('input', () => {
          ui.pickerQuery = searchInput.value;
          ui.pickerLimit = 32;
          clearTimeout(timer);
          timer = setTimeout(() => {
            const pos = searchInput.selectionStart;
            renderStage();
            const again = document.getElementById('adv-picker-search');
            if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch {} }
          }, 120);
        });
      }
      const typeSel = root.querySelector('#adv-picker-type');
      if (typeSel) {
        typeSel.addEventListener('change', () => {
          ui.pickerType = typeSel.value;
          ui.pickerLimit = 32;
          renderStage();
        });
      }
      const sortSel = root.querySelector('#adv-picker-sort');
      if (sortSel) {
        sortSel.addEventListener('change', () => {
          ui.pickerSort = sortSel.value;
          ui.pickerLimit = 32;
          renderStage();
        });
      }
      const moreBtn = root.querySelector('#adv-picker-more-btn');
      if (moreBtn) {
        moreBtn.addEventListener('click', () => {
          ui.pickerLimit += 40;
          renderStage();
        });
      }

      // Launch Battle
      const startBtn = root.querySelector('#adv-start-battle');
      if (startBtn) {
        startBtn.addEventListener('click', () => launchStageBattle(stage));
      }

      // Outcome banner buttons
      const outNext = root.querySelector('#adv-outcome-next');
      if (outNext) outNext.addEventListener('click', () => openStage(stage.stage + 1));
      const outRetry = root.querySelector('#adv-outcome-retry');
      if (outRetry) {
        outRetry.addEventListener('click', () => {
          const b = document.getElementById('adv-builder-section');
          if (b) b.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
      const outMap = root.querySelector('#adv-outcome-map');
      if (outMap) outMap.addEventListener('click', () => backToMap(stage.stage));
    }

    function finishBattle(stage, res) {
      if (ui.battleOutcome) return;
      const prof = profileMgr.getProfile();
      const won = res.winnerSide === 'left';
      let record = { isNewClear: false, justCompletedAll: false };
      if (won) {
        record = advMgr.recordVictory(prof.id, stage.stage);
        if (ui.battleSfx) playVictoryFanfare(record.justCompletedAll);
        if (record.justCompletedAll) {
          showToast(`🏆 ${prof.name} beat all 100 stages! Crown badge unlocked on your profile!`);
        } else if (record.isNewClear) {
          showToast(`Stage ${stage.stage} cleared! Stage ${Math.min(TOTAL_STAGES, stage.stage + 1)} unlocked.`);
        }
      }
      ui.battleEnded = true;
      ui.battleOutcome = {
        won,
        isNewClear: record.isNewClear,
        justCompletedAll: record.justCompletedAll,
        stageNum: stage.stage
      };
      // Re-inject outcome banner right above arena without tearing down the 3D scene
      const wrap = document.getElementById('adv-arena-wrap');
      if (wrap) {
        const existing = wrap.querySelector('.adv-outcome-banner');
        if (existing) existing.remove();
        wrap.insertAdjacentHTML('afterbegin', renderOutcomeBanner(stage, ui.battleOutcome, res, prof));
        const skipBtn = document.getElementById('btn-adv-skip');
        if (skipBtn) skipBtn.remove();
        const outNext = wrap.querySelector('#adv-outcome-next');
        if (outNext) outNext.addEventListener('click', () => openStage(stage.stage + 1));
        const outRetry = wrap.querySelector('#adv-outcome-retry');
        if (outRetry) {
          outRetry.addEventListener('click', () => {
            const b = document.getElementById('adv-builder-section');
            if (b) b.scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
        }
        const outMap = wrap.querySelector('#adv-outcome-map');
        if (outMap) outMap.addEventListener('click', () => backToMap(stage.stage));
        wrap.querySelector('.adv-outcome-banner')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }

    function launchStageBattle(stage) {
      const prof = profileMgr.getProfile();
      const playerTeam = advMgr.buildPlayerTeam(prof.id, stage.stage);
      const enemyTeam = advMgr.buildEnemyTeam(stage.stage);
      if (playerTeam.length !== stage.size) {
        showToast(`Select all ${stage.size} Pokémon first.`);
        return;
      }
      dispose3d();
      const profEnemy = { id: `adv_stage_${stage.stage}`, name: stage.trainerName };
      const res = simulatePartyBattle(playerTeam, enemyTeam, prof, profEnemy);
      ui.result = res;
      ui.battleOutcome = null;
      ui.battleEnded = false;
      renderStage();
      requestAnimationFrame(() => {
        const arena = document.getElementById('adv-arena-wrap');
        if (arena) arena.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (ui.renderer) {
          setTimeout(() => {
            try { ui.renderer.play(true); } catch {}
          }, 220);
        }
      });
    }

    function initArenaRenderer(stage, res) {
      const canvas = document.getElementById('adv-battle-canvas');
      const host = document.getElementById('adv-3d-host');
      const overlay = document.getElementById('adv-overlay');
      const playBtn = document.getElementById('btn-adv-play-pause');
      const startBigBtn = document.getElementById('btn-adv-start');
      const scrub = document.getElementById('adv-scrubber');
      const timeEl = document.getElementById('adv-time');
      if (!canvas || !res) return;

      const callbacks = {
        onTime: (t) => {
          if (scrub) scrub.value = t.toFixed(2);
          if (timeEl) timeEl.textContent = `${t.toFixed(1)}s`;
          const events = res.events || [];
          document.querySelectorAll('#adv-round-log .log-step').forEach((el, idx) => {
            const ev = events[idx];
            el.classList.toggle('is-now', !!ev && t >= ev.start && t <= ev.end);
          });
        },
        onState: (st) => {
          if (st === 'playing') {
            if (overlay) overlay.classList.add('is-hidden');
            if (playBtn) playBtn.textContent = 'Pause';
          } else if (st === 'paused') {
            if (playBtn) playBtn.textContent = 'Resume';
          } else if (st === 'ended') {
            if (playBtn) playBtn.textContent = 'Replay';
            if (overlay) overlay.classList.remove('is-hidden');
            if (startBigBtn) startBigBtn.textContent = 'Watch Again';
            finishBattle(stage, res);
          } else {
            if (playBtn) playBtn.textContent = 'Play';
            if (overlay) overlay.classList.remove('is-hidden');
          }
        },
        onFallback: () => {
          setBattleDim('2d');
          syncDim();
        }
      };

      ui.renderer2d = new PartyBattleRenderer(canvas, callbacks);
      if (window.DEX_BATTLE_3D && host) {
        ui.renderer3d = new window.DEX_BATTLE_3D.Battle3DRenderer(host, {
          mode: 'party',
          callbacks
        });
      }

      const syncDim = () => {
        const use3d = getBattleDim() === '3d' && !!ui.renderer3d;
        document.querySelectorAll('[data-adv-dim]').forEach(b => {
          b.classList.toggle('is-active', b.dataset.advDim === (use3d ? '3d' : '2d'));
        });
        if (host) host.hidden = !use3d;
        canvas.hidden = use3d;
        ui.renderer = use3d ? ui.renderer3d : ui.renderer2d;
        ui.renderer.setSfx(ui.battleSfx);
        if (use3d && typeof ui.renderer3d.setArena === 'function') {
          ui.renderer3d.setArena(stage.arena);
        }
        ui.renderer.setBattle(res, { hideLeft: false, hideRight: false });
      };

      syncDim();

      document.querySelectorAll('[data-adv-dim]').forEach(btn => {
        btn.addEventListener('click', () => {
          stopRenderers();
          setBattleDim(btn.dataset.advDim);
          syncDim();
          if (ui.renderer3d && getBattleDim() === '3d') {
            setTimeout(() => { try { ui.renderer3d.resize(); } catch {} }, 60);
          }
        });
      });

      if (startBigBtn) startBigBtn.addEventListener('click', () => ui.renderer && ui.renderer.play(true));
      if (playBtn) {
        playBtn.addEventListener('click', () => {
          if (!ui.renderer) return;
          if (ui.renderer.playing) ui.renderer.pause();
          else ui.renderer.play(ui.renderer.time >= (ui.renderer.DURATION || 40) - 0.1);
        });
      }
      const replayBtn = document.getElementById('btn-adv-replay');
      if (replayBtn) replayBtn.addEventListener('click', () => ui.renderer && ui.renderer.play(true));
      if (scrub) {
        scrub.addEventListener('input', () => {
          if (!ui.renderer) return;
          if (ui.renderer.playing) ui.renderer.pause();
          if (overlay) overlay.classList.add('is-hidden');
          ui.renderer.seek(Number(scrub.value));
        });
      }
      const sfxBtn = document.getElementById('btn-adv-sfx');
      if (sfxBtn) {
        sfxBtn.addEventListener('click', () => {
          ui.battleSfx = !ui.battleSfx;
          sfxBtn.classList.toggle('is-on', ui.battleSfx);
          if (ui.renderer) ui.renderer.setSfx(ui.battleSfx);
        });
      }
      const skipBtn = document.getElementById('btn-adv-skip');
      if (skipBtn) {
        skipBtn.addEventListener('click', () => {
          if (!ui.renderer) return;
          if (ui.renderer.playing) ui.renderer.pause();
          ui.renderer.seek(ui.renderer.DURATION || 40);
          if (overlay) overlay.classList.add('is-hidden');
          finishBattle(stage, res);
        });
      }
    }

    function render() {
      if (ui.screen === 'stage' && ui.selectedStage) renderStage();
      else renderMap();
    }

    function resetForProfile() {
      dispose3d();
      ui.screen = 'map';
      ui.selectedStage = null;
      ui.result = null;
      ui.battleOutcome = null;
      ui.lastScrollX = null;
    }

    return {
      render,
      pause: stopRenderers,
      resetForProfile,
      getScreen: () => ui.screen
    };
  }

  window.DEX_ADVENTURE_UI = {
    create: createAdventureUI,
    CROWN_SVG
  };
})();
