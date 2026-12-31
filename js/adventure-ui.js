/* ============================================================================
   DEXORA — Adventure Mode UI Controller (GBA FireRed / LeafGreen Style)
   - Authentic pixel-art horizontal GBA overworld map across 10 worlds (100 stages)
   - Stages 1–10: 3v3 | 11–20: 4v4 | 21–30: 5v5 | 31–100: 6v6
   - Stage preview & dedicated counter team builder (NO Auto-Fill button; Sort by
     Best Counters kept in dropdown)
   - Interactive GBA FireRed/LeafGreen turn-based battle engine (FIGHT / POKéMON)
   - 100/100 Completion golden crown badge celebration
   ============================================================================ */

(function () {
  const {
    TYPES, TYPE_COLORS, getBST, getDefensiveProfile, artworkUrl,
    miniSpriteUrl, capitalize, escapeHtml
  } = window.DEX_CONST;
  const { BIOMES, EXTREME_BIOMES, TOTAL_STAGES, getBagConfig } = window.DEX_ADVENTURE;
  const { GBABattleView } = window.DEX_GBA_BATTLE;

  const CROWN_SVG = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14v2H5v-2z"/></svg>`;
  const LOCK_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
  const CHECK_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`;

  function typeBadgesHtml(types) {
    return (types || []).map(t =>
      `<span class="type-badge" style="--t-color:${TYPE_COLORS[t] || '#888'}"><span class="t-dot"></span>${escapeHtml(t)}</span>`
    ).join('');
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

  // GBA pixel-map logical coordinates (scaled cleanly 3x with image-rendering: pixelated)
  const PIX_SCALE = 3;
  const STEP_PIX = 34;
  const PAD_PIX = 28;
  const MAP_PIX_H = 128;
  const MAP_PIX_W = PAD_PIX * 2 + (TOTAL_STAGES - 1) * STEP_PIX;
  const MAP_W = MAP_PIX_W * PIX_SCALE;
  const MAP_H = MAP_PIX_H * PIX_SCALE;

  function nodePix(stageNum) {
    const idx = stageNum - 1;
    const x = PAD_PIX + idx * STEP_PIX;
    const y = Math.round(69 + Math.sin(idx * 0.44) * 18 + Math.cos(idx * 0.17) * 9);
    return { x, y };
  }

  function nodeCoords(stageNum) {
    const p = nodePix(stageNum);
    return { x: p.x * PIX_SCALE, y: p.y * PIX_SCALE };
  }

  // Authentic GBA FireRed/LeafGreen rich pixel tile palettes for Normal & Extreme worlds
  const TILE_PAL = {
    meadow:     { base: '#6AC258', alt: '#5DB44C', speck: '#4A9C38', road: '#E8C884', road2: '#D8B46C', roadBdr: '#7A5A30', tree1: '#23682A', tree2: '#3E9A42', tree3: '#68C656', trunk: '#784828', water1: '#3888D8', water2: '#68B8F0', accent: '#E84848' },
    canyon:     { base: '#DC9F5E', alt: '#CE8F4E', speck: '#A86E34', road: '#F2DAA6', road2: '#E4C484', roadBdr: '#784A24', tree1: '#7E4624', tree2: '#B46834', tree3: '#DC8C50', trunk: '#5C2C14', water1: '#4298C8', water2: '#7CD0EC', accent: '#48A048' },
    coast:      { base: '#348ED4', alt: '#2A80C4', speck: '#68BEF0', road: '#F2D898', road2: '#E0BE74', roadBdr: '#8E6A3C', tree1: '#1E66A4', tree2: '#4EB0E8', tree3: '#E4F8FF', trunk: '#B88448', water1: '#2068A8', water2: '#50AEE8', accent: '#E84038' },
    mistwood:   { base: '#443B74', alt: '#3A3264', speck: '#6254A0', road: '#B4A4D4', road2: '#9E8EC0', roadBdr: '#241C42', tree1: '#241B44', tree2: '#503C88', tree3: '#8870C2', trunk: '#302038', water1: '#344878', water2: '#6880B8', accent: '#F8D860' },
    frostbite:  { base: '#BEE4F4', alt: '#AED6E8', speck: '#FFFFFF', road: '#EAF6FC', road2: '#D0E8F4', roadBdr: '#4E7E9E', tree1: '#346484', tree2: '#62A4C4', tree3: '#F0FAFF', trunk: '#4E5C68', water1: '#58B0DC', water2: '#9AE0F8', accent: '#D85838' },
    caldera:    { base: '#62342C', alt: '#542A24', speck: '#3A1A16', road: '#B67856', road2: '#9A6042', roadBdr: '#301410', tree1: '#2E1412', tree2: '#E8581E', tree3: '#F8B830', trunk: '#261010', water1: '#D84018', water2: '#F8B028', accent: '#FFF080' },
    stormspire: { base: '#64769E', alt: '#56688E', speck: '#94A6C8', road: '#E4DCA8', road2: '#CFC488', roadBdr: '#343E5C', tree1: '#3E4C6E', tree2: '#A0B2D4', tree3: '#F8D848', trunk: '#283450', water1: '#8CA0C4', water2: '#D8E4F8', accent: '#FFF070' },
    astral:     { base: '#422C62', alt: '#382454', speck: '#70529E', road: '#C8B0E6', road2: '#B098D2', roadBdr: '#1E0E34', tree1: '#24143C', tree2: '#7848B8', tree3: '#DCAEFF', trunk: '#341E4E', water1: '#2C1C52', water2: '#9870D8', accent: '#F8A0FF' },
    circuit:    { base: '#963434', alt: '#862C2E', speck: '#C65E4E', road: '#F2D296', road2: '#E0B872', roadBdr: '#541E1E', tree1: '#54161E', tree2: '#C83E36', tree3: '#F8C860', trunk: '#3E0E16', water1: '#3858A8', water2: '#78A0E8', accent: '#FFF090' },
    summit:     { base: '#4E3E26', alt: '#42341E', speck: '#F8D860', road: '#FFF2B4', road2: '#E8CC70', roadBdr: '#785814', tree1: '#6E4E16', tree2: '#D8A028', tree3: '#FFF8B8', trunk: '#462E0E', water1: '#383058', water2: '#F8D878', accent: '#FFFFFF' },
    // Extreme Mode palettes (rich crimson/obsidian/solar/void)
    e_ember:    { base: '#4E1A18', alt: '#401412', speck: '#C84820', road: '#9C4834', road2: '#7A3020', roadBdr: '#200808', tree1: '#240808', tree2: '#E84818', tree3: '#FFC040', trunk: '#180606', water1: '#D83010', water2: '#FFA828', accent: '#FFF080' },
    e_abyss:    { base: '#0C2844', alt: '#081F36', speck: '#2878A8', road: '#2C5C84', road2: '#1E4468', roadBdr: '#040C1C', tree1: '#08182C', tree2: '#1E6498', tree3: '#78D8FF', trunk: '#0C2038', water1: '#082040', water2: '#3898D8', accent: '#80F0FF' },
    e_iron:     { base: '#343A44', alt: '#2A3038', speck: '#707884', road: '#78808C', road2: '#5A626C', roadBdr: '#161A20', tree1: '#1C2028', tree2: '#586270', tree3: '#B0BCC8', trunk: '#14181E', water1: '#284458', water2: '#6898B8', accent: '#F8A020' },
    e_dusk:     { base: '#3A142C', alt: '#2E0E22', speck: '#A83058', road: '#7C304E', road2: '#5E203A', roadBdr: '#140610', tree1: '#1C0818', tree2: '#982048', tree3: '#F87098', trunk: '#140610', water1: '#481430', water2: '#C84878', accent: '#FFE080' },
    e_glacier:  { base: '#244A66', alt: '#1C3E58', speck: '#88D8F8', road: '#78B0CE', road2: '#588EB0', roadBdr: '#0E2434', tree1: '#143048', tree2: '#3888B4', tree3: '#E0F8FF', trunk: '#1A3448', water1: '#206898', water2: '#88E0FF', accent: '#FFFFFF' },
    e_tempest:  { base: '#262854', alt: '#1E2044', speck: '#7868D8', road: '#6C64A8', road2: '#50488C', roadBdr: '#101028', tree1: '#141434', tree2: '#5848B8', tree3: '#F8D848', trunk: '#101028', water1: '#2C2868', water2: '#9888F8', accent: '#FFF070' },
    e_prism:    { base: '#401C58', alt: '#341448', speck: '#E878D8', road: '#9850B4', road2: '#783894', roadBdr: '#1C0828', tree1: '#240C38', tree2: '#C848B8', tree3: '#FFD8F8', trunk: '#1C0828', water1: '#482078', water2: '#F898F8', accent: '#FFFFFF' },
    e_void:     { base: '#181028', alt: '#100A1E', speck: '#6838A8', road: '#3C2860', road2: '#2C1C48', roadBdr: '#08040E', tree1: '#0C0818', tree2: '#482878', tree3: '#B880FF', trunk: '#080410', water1: '#201038', water2: '#8048D8', accent: '#E8A8FF' },
    e_solar:    { base: '#5A2210', alt: '#4A1A0C', speck: '#F8A028', road: '#B85820', road2: '#904014', roadBdr: '#280C04', tree1: '#301008', tree2: '#E86818', tree3: '#FFE060', trunk: '#280C04', water1: '#A83810', water2: '#FFD048', accent: '#FFF8B0' },
    e_zenith:   { base: '#34121C', alt: '#280C14', speck: '#F8C848', road: '#B88424', road2: '#8C5C14', roadBdr: '#18060C', tree1: '#200810', tree2: '#C82838', tree3: '#FFE878', trunk: '#1C080C', water1: '#481428', water2: '#F8D050', accent: '#FFFFFF' }
  };

  function hash2(x, y) {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function drawOakTree(ctx, tx, ty, pal) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(tx - 6, ty + 3, 13, 3);
    ctx.fillStyle = pal.trunk; ctx.fillRect(tx - 2, ty + 1, 4, 4);
    ctx.fillStyle = '#18381E'; ctx.fillRect(tx - 7, ty - 7, 14, 9);
    ctx.fillStyle = pal.tree1; ctx.fillRect(tx - 6, ty - 8, 12, 9);
    ctx.fillStyle = pal.tree2; ctx.fillRect(tx - 5, ty - 10, 10, 8);
    ctx.fillStyle = pal.tree3; ctx.fillRect(tx - 4, ty - 9, 5, 3); ctx.fillRect(tx + 2, ty - 6, 2, 2);
  }

  function drawTallGrassPatch(ctx, gx, gy, c1, c2) {
    for (let i = 0; i < 3; i++) {
      const bx = gx + i * 5;
      ctx.fillStyle = c1;
      ctx.fillRect(bx, gy, 1, 4); ctx.fillRect(bx + 2, gy + 1, 1, 3); ctx.fillRect(bx + 4, gy, 1, 4);
      ctx.fillStyle = c2;
      ctx.fillRect(bx + 1, gy + 2, 1, 2); ctx.fillRect(bx + 3, gy + 2, 1, 2);
    }
  }

  function drawCottage(ctx, cx, cy, roofColor = '#D84038') {
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(cx - 10, cy + 7, 21, 3);
    // Roof
    ctx.fillStyle = '#302020'; ctx.fillRect(cx - 10, cy - 5, 20, 7);
    ctx.fillStyle = roofColor; ctx.fillRect(cx - 9, cy - 4, 18, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(cx - 8, cy - 4, 16, 2);
    // Walls
    ctx.fillStyle = '#302820'; ctx.fillRect(cx - 8, cy + 2, 16, 7);
    ctx.fillStyle = '#F8F0DC'; ctx.fillRect(cx - 7, cy + 2, 14, 6);
    // Door + windows
    ctx.fillStyle = '#684028'; ctx.fillRect(cx - 2, cy + 4, 4, 4);
    ctx.fillStyle = '#68C8F0'; ctx.fillRect(cx - 6, cy + 4, 3, 2); ctx.fillRect(cx + 3, cy + 4, 3, 2);
  }

  function drawPalmTree(ctx, tx, ty) {
    ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(tx - 3, ty + 3, 8, 2);
    ctx.fillStyle = '#885828';
    ctx.fillRect(tx - 1, ty, 3, 4); ctx.fillRect(tx, ty - 4, 2, 4); ctx.fillRect(tx + 1, ty - 8, 2, 4);
    ctx.fillStyle = '#2A8838';
    ctx.fillRect(tx - 5, ty - 10, 6, 2); ctx.fillRect(tx + 3, ty - 10, 6, 2);
    ctx.fillRect(tx - 3, ty - 12, 8, 2);
    ctx.fillStyle = '#62C850';
    ctx.fillRect(tx - 4, ty - 10, 4, 1); ctx.fillRect(tx + 3, ty - 11, 5, 1);
  }

  function drawBiomeProp(ctx, tx, ty, pal, kind, seed) {
    if (kind === 'meadow') {
      if (seed < 0.14) drawCottage(ctx, tx, ty, '#D84038');
      else if (seed < 0.65) drawOakTree(ctx, tx, ty, pal);
      else if (seed < 0.85) {
        drawTallGrassPatch(ctx, tx - 6, ty - 1, '#2E7830', '#6AD058');
        ctx.fillStyle = '#F8D848'; ctx.fillRect(tx - 3, ty - 2, 2, 2);
        ctx.fillStyle = '#F05858'; ctx.fillRect(tx + 4, ty + 2, 2, 2);
      } else {
        // Wooden fence + bush
        ctx.fillStyle = '#784828'; ctx.fillRect(tx - 8, ty, 16, 2); ctx.fillRect(tx - 7, ty - 2, 2, 6); ctx.fillRect(tx + 5, ty - 2, 2, 6);
        ctx.fillStyle = '#388E3C'; ctx.fillRect(tx - 3, ty - 3, 6, 4);
      }
    } else if (kind === 'canyon') {
      if (seed < 0.45) {
        // Layered sandstone mesa with shadow
        ctx.fillStyle = 'rgba(60,30,10,0.28)'; ctx.fillRect(tx - 10, ty + 3, 22, 4);
        ctx.fillStyle = '#5C3018'; ctx.fillRect(tx - 10, ty - 4, 20, 8);
        ctx.fillStyle = pal.tree1; ctx.fillRect(tx - 9, ty - 3, 18, 6);
        ctx.fillStyle = pal.tree2; ctx.fillRect(tx - 7, ty - 7, 14, 5);
        ctx.fillStyle = pal.tree3; ctx.fillRect(tx - 6, ty - 7, 12, 2);
      } else if (seed < 0.72) {
        // Saguaro cactus
        ctx.fillStyle = '#286830'; ctx.fillRect(tx - 2, ty - 9, 4, 13);
        ctx.fillRect(tx - 5, ty - 6, 3, 2); ctx.fillRect(tx - 5, ty - 8, 2, 3);
        ctx.fillRect(tx + 2, ty - 5, 3, 2); ctx.fillRect(tx + 3, ty - 8, 2, 4);
        ctx.fillStyle = '#50B048'; ctx.fillRect(tx - 1, ty - 8, 1, 10);
      } else {
        // Oasis / boulders
        ctx.fillStyle = pal.water1; ctx.fillRect(tx - 7, ty - 2, 14, 6);
        ctx.fillStyle = pal.water2; ctx.fillRect(tx - 5, ty - 1, 8, 3);
        ctx.fillStyle = '#886848'; ctx.fillRect(tx + 5, ty - 3, 4, 3);
      }
    } else if (kind === 'coast') {
      if (seed < 0.36) {
        // Sand island + palm tree
        ctx.fillStyle = '#E8CC88'; ctx.fillRect(tx - 11, ty - 2, 22, 8);
        ctx.fillStyle = '#F8E4A8'; ctx.fillRect(tx - 8, ty - 4, 16, 6);
        drawPalmTree(ctx, tx, ty - 1);
      } else if (seed < 0.48) {
        // Coastal lighthouse!
        ctx.fillStyle = '#E8CC88'; ctx.fillRect(tx - 10, ty, 20, 6);
        ctx.fillStyle = '#FFFFFF'; ctx.fillRect(tx - 3, ty - 11, 6, 12);
        ctx.fillStyle = '#E84038'; ctx.fillRect(tx - 3, ty - 8, 6, 3); ctx.fillRect(tx - 3, ty - 2, 6, 2);
        ctx.fillStyle = '#FFF080'; ctx.fillRect(tx - 2, ty - 13, 4, 2);
      } else {
        // Wave crests & reef shadow
        ctx.fillStyle = pal.water1; ctx.fillRect(tx - 8, ty + 1, 16, 3);
        ctx.fillStyle = '#FFFFFF'; ctx.fillRect(tx - 6, ty - 1, 5, 1); ctx.fillRect(tx + 1, ty, 6, 1);
        ctx.fillStyle = '#88D8F8'; ctx.fillRect(tx - 2, ty + 2, 5, 1);
      }
    } else if (kind === 'mistwood') {
      if (seed < 0.52) drawOakTree(ctx, tx, ty, pal);
      else if (seed < 0.74) {
        // Glowing lantern post + fireflies
        ctx.fillStyle = '#282038'; ctx.fillRect(tx - 1, ty - 6, 2, 10); ctx.fillRect(tx - 3, ty - 7, 6, 2);
        ctx.fillStyle = '#F8D860'; ctx.fillRect(tx - 1, ty - 5, 3, 3);
        ctx.fillStyle = 'rgba(248,224,96,0.32)'; ctx.fillRect(tx - 4, ty - 8, 9, 9);
      } else {
        // Purple mushrooms & fog tuft
        ctx.fillStyle = '#9070D0'; ctx.fillRect(tx - 4, ty - 1, 5, 3); ctx.fillRect(tx + 3, ty + 1, 4, 2);
        ctx.fillStyle = '#D8C8FF'; ctx.fillRect(tx - 3, ty - 1, 2, 1); ctx.fillRect(tx + 4, ty + 1, 1, 1);
      }
    } else if (kind === 'frostbite') {
      if (seed < 0.12) drawCottage(ctx, tx, ty, '#4078A8');
      else if (seed < 0.55) {
        // Snow-capped pine
        ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(tx - 5, ty + 4, 11, 2);
        ctx.fillStyle = pal.trunk; ctx.fillRect(tx - 1, ty + 1, 3, 4);
        ctx.fillStyle = pal.tree1; ctx.fillRect(tx - 7, ty - 2, 14, 4); ctx.fillRect(tx - 5, ty - 6, 10, 4); ctx.fillRect(tx - 3, ty - 10, 6, 4);
        ctx.fillStyle = '#FFFFFF'; ctx.fillRect(tx - 2, ty - 10, 4, 2); ctx.fillRect(tx - 4, ty - 6, 4, 1); ctx.fillRect(tx + 1, ty - 2, 4, 1);
      } else if (seed < 0.8) {
        // Jagged alpine mountain peak
        ctx.fillStyle = '#6898B8'; ctx.fillRect(tx - 10, ty - 3, 20, 8); ctx.fillRect(tx - 7, ty - 8, 14, 5); ctx.fillRect(tx - 3, ty - 12, 6, 4);
        ctx.fillStyle = '#FFFFFF'; ctx.fillRect(tx - 3, ty - 12, 6, 4); ctx.fillRect(tx - 5, ty - 8, 3, 2);
      } else {
        // Frozen pond glint
        ctx.fillStyle = pal.water1; ctx.fillRect(tx - 9, ty - 2, 18, 6);
        ctx.fillStyle = '#FFFFFF'; ctx.fillRect(tx - 6, ty - 1, 6, 1); ctx.fillRect(tx + 1, ty + 1, 5, 1);
      }
    } else if (kind === 'caldera') {
      if (seed < 0.36) {
        // Smoking volcano peak
        ctx.fillStyle = '#2A1010'; ctx.fillRect(tx - 10, ty - 2, 20, 7); ctx.fillRect(tx - 7, ty - 7, 14, 5);
        ctx.fillStyle = '#E85820'; ctx.fillRect(tx - 4, ty - 8, 8, 2);
        ctx.fillStyle = '#F8D040'; ctx.fillRect(tx - 2, ty - 8, 4, 1);
        ctx.fillStyle = 'rgba(200,190,190,0.45)'; ctx.fillRect(tx - 2, ty - 12, 4, 2); ctx.fillRect(tx + 1, ty - 15, 5, 2);
      } else if (seed < 0.72) {
        // Bubbling lava pool
        ctx.fillStyle = '#2E1412'; ctx.fillRect(tx - 9, ty - 3, 18, 7);
        ctx.fillStyle = '#E84818'; ctx.fillRect(tx - 7, ty - 2, 14, 5);
        ctx.fillStyle = '#F8C030'; ctx.fillRect(tx - 4, ty - 1, 5, 2); ctx.fillRect(tx + 2, ty + 1, 3, 1);
      } else {
        // Charred basalt rocks + ember
        ctx.fillStyle = '#381C18'; ctx.fillRect(tx - 6, ty - 2, 12, 5);
        ctx.fillStyle = '#FF9030'; ctx.fillRect(tx - 1, ty - 6, 2, 2);
      }
    } else if (kind === 'stormspire') {
      if (seed < 0.48) {
        // Fluffy layered cumulus cloud
        ctx.fillStyle = '#687898'; ctx.fillRect(tx - 9, ty + 1, 18, 3);
        ctx.fillStyle = '#DCE4F4'; ctx.fillRect(tx - 8, ty - 2, 16, 4); ctx.fillRect(tx - 5, ty - 5, 10, 4);
        ctx.fillStyle = '#FFFFFF'; ctx.fillRect(tx - 4, ty - 5, 7, 2);
      } else {
        // Lightning tower + spark
        ctx.fillStyle = '#283448'; ctx.fillRect(tx - 2, ty - 10, 4, 15);
        ctx.fillStyle = '#90A4C8'; ctx.fillRect(tx - 1, ty - 9, 2, 13);
        ctx.fillStyle = '#F8E040'; ctx.fillRect(tx - 2, ty - 12, 4, 2); ctx.fillRect(tx + 3, ty - 7, 2, 2);
      }
    } else if (kind === 'astral') {
      if (seed < 0.45) {
        // Floating amethyst crystal spire
        ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(tx - 3, ty + 4, 6, 2);
        ctx.fillStyle = '#502888'; ctx.fillRect(tx - 4, ty - 4, 8, 7);
        ctx.fillStyle = '#A068E8'; ctx.fillRect(tx - 2, ty - 8, 5, 9);
        ctx.fillStyle = '#F0C8FF'; ctx.fillRect(tx - 1, ty - 10, 2, 5);
      } else {
        // Broken ancient temple pillar + star
        ctx.fillStyle = '#D8CEF0'; ctx.fillRect(tx - 3, ty - 6, 6, 10);
        ctx.fillStyle = '#8874A8'; ctx.fillRect(tx - 2, ty - 5, 1, 8); ctx.fillRect(tx + 1, ty - 5, 1, 8);
        ctx.fillStyle = '#F8A0FF'; ctx.fillRect(tx - 7, ty - 8, 2, 2);
      }
    } else if (kind === 'circuit') {
      if (seed < 0.45) {
        // Stadium banner & cheering stripes
        ctx.fillStyle = '#40141A'; ctx.fillRect(tx - 1, ty - 10, 3, 15);
        ctx.fillStyle = '#F8C848'; ctx.fillRect(tx + 2, ty - 9, 8, 5);
        ctx.fillStyle = '#FFFFFF'; ctx.fillRect(tx + 4, ty - 8, 2, 3);
      } else {
        // Glowing arena brazier
        ctx.fillStyle = '#483830'; ctx.fillRect(tx - 4, ty, 8, 5);
        ctx.fillStyle = '#F87020'; ctx.fillRect(tx - 3, ty - 4, 6, 4);
        ctx.fillStyle = '#FFF070'; ctx.fillRect(tx - 1, ty - 6, 3, 3);
      }
    } else if (kind === 'summit' || kind === 'e_zenith' || kind === 'e_solar') {
      if (seed < 0.5) {
        // Golden / crimson shrine pillar
        ctx.fillStyle = kind === 'e_zenith' ? '#380C18' : '#583E10'; ctx.fillRect(tx - 4, ty - 5, 8, 10);
        ctx.fillStyle = kind === 'e_zenith' ? '#C82838' : '#E0A828'; ctx.fillRect(tx - 3, ty - 9, 6, 12);
        ctx.fillStyle = '#FFF8B8'; ctx.fillRect(tx - 1, ty - 12, 2, 4);
      } else {
        // Celestial starlight shimmer
        ctx.fillStyle = '#FFF098';
        ctx.fillRect(tx, ty - 4, 1, 9); ctx.fillRect(tx - 4, ty, 9, 1);
        ctx.fillStyle = '#FFFFFF'; ctx.fillRect(tx - 1, ty - 1, 3, 3);
      }
    } else if (kind === 'e_ember') {
      drawBiomeProp(ctx, tx, ty, pal, 'caldera', seed);
    } else if (kind === 'e_abyss') {
      drawBiomeProp(ctx, tx, ty, pal, 'coast', seed);
    } else if (kind === 'e_iron') {
      drawBiomeProp(ctx, tx, ty, pal, 'circuit', seed);
    } else if (kind === 'e_dusk' || kind === 'e_void') {
      drawBiomeProp(ctx, tx, ty, pal, 'mistwood', seed);
    } else if (kind === 'e_glacier') {
      drawBiomeProp(ctx, tx, ty, pal, 'frostbite', seed);
    } else if (kind === 'e_tempest') {
      drawBiomeProp(ctx, tx, ty, pal, 'stormspire', seed);
    } else if (kind === 'e_prism') {
      drawBiomeProp(ctx, tx, ty, pal, 'astral', seed);
    }
  }

  function paintGbaWorldMap(canvas, highestCleared, mode = 'normal') {
    if (!canvas) return;
    canvas.width = MAP_PIX_W;
    canvas.height = MAP_PIX_H;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const biomeList = mode === 'extreme' ? EXTREME_BIOMES : BIOMES;

    // 1. Rich 8×8 GBA tiled terrain + natural variation + ambient streams
    for (let i = 0; i < biomeList.length; i++) {
      const b = biomeList[i];
      const pal = TILE_PAL[b.id] || TILE_PAL.meadow;
      const sx = i === 0 ? 0 : nodePix(b.range[0]).x - Math.floor(STEP_PIX / 2);
      const ex = i === biomeList.length - 1 ? MAP_PIX_W : nodePix(b.range[1]).x + Math.ceil(STEP_PIX / 2);

      for (let y = 0; y < MAP_PIX_H; y += 8) {
        for (let x = sx; x < ex; x += 8) {
          const w = Math.min(8, ex - x);
          const n = hash2(x >> 3, y >> 3);
          ctx.fillStyle = (((x >> 3) + (y >> 3)) % 2 === 0) ? pal.base : pal.alt;
          ctx.fillRect(x, y, w, 8);
          if (n > 0.62) {
            ctx.fillStyle = pal.speck;
            ctx.fillRect(x + 1, y + 2, 2, 1);
            ctx.fillRect(x + 4, y + 5, 2, 1);
          } else if (n < 0.12 && b.id === 'meadow') {
            ctx.fillStyle = '#F8E050'; ctx.fillRect(x + 3, y + 3, 1, 1);
            ctx.fillStyle = '#F06060'; ctx.fillRect(x + 6, y + 2, 1, 1);
          } else if (n < 0.18 && (b.id === 'summit' || b.id === 'e_zenith' || b.id === 'e_void')) {
            ctx.fillStyle = b.id === 'e_void' ? '#B880FF' : '#FFF0A0'; ctx.fillRect(x + 4, y + 3, 1, 1);
          }
        }
      }

      // Scenic winding river / lava river / frozen stream slicing vertically per biome!
      if (['meadow', 'frostbite', 'caldera', 'e_ember', 'e_glacier', 'e_solar'].includes(b.id)) {
        const riverCenter = sx + Math.floor((ex - sx) * 0.56);
        for (let ry = 0; ry < MAP_PIX_H; ry += 2) {
          const rx = riverCenter + Math.round(Math.sin(ry * 0.08) * 9);
          ctx.fillStyle = pal.roadBdr; ctx.fillRect(rx - 8, ry, 17, 2);
          ctx.fillStyle = pal.water1; ctx.fillRect(rx - 6, ry, 13, 2);
          if (ry % 8 === 0) {
            ctx.fillStyle = pal.water2; ctx.fillRect(rx - 3, ry, 5, 2);
          }
        }
      }

      // Soft sandy shoreline transition into Azure Coast
      if (b.id === 'coast') {
        ctx.fillStyle = '#E8C884'; ctx.fillRect(sx, 0, 8, MAP_PIX_H);
        ctx.fillStyle = '#F8E6AC'; ctx.fillRect(sx + 2, 0, 4, MAP_PIX_H);
        ctx.fillStyle = '#E8C884'; ctx.fillRect(ex - 8, 0, 8, MAP_PIX_H);
      }

      // Carpet edges in Champion Circuit / Iron Foundry
      if (b.id === 'circuit' || b.id === 'e_iron') {
        ctx.fillStyle = b.id === 'e_iron' ? '#F8A020' : '#F8C848';
        ctx.fillRect(sx, 10, ex - sx, 3); ctx.fillRect(sx, MAP_PIX_H - 13, ex - sx, 3);
      }

      // World divider posts
      if (i > 0) {
        for (let y = 0; y < MAP_PIX_H; y += 6) {
          ctx.fillStyle = mode === 'extreme' ? 'rgba(255,190,120,0.42)' : 'rgba(255,255,240,0.48)';
          ctx.fillRect(sx, y, 1, 3);
        }
      }

      // Dense, handcrafted pixel props framing BOTH top & bottom of the route!
      for (let s = b.range[0]; s <= b.range[1]; s++) {
        const pt = nodePix(s);
        const topSeed = hash2(s, mode === 'extreme' ? 71 : 11);
        const botSeed = hash2(s, mode === 'extreme' ? 97 : 29);
        const topY = Math.max(14, Math.min(34, pt.y - 36));
        const botY = Math.min(MAP_PIX_H - 12, Math.max(96, pt.y + 34));
        drawBiomeProp(ctx, pt.x - 10, topY, pal, b.id, topSeed);
        drawBiomeProp(ctx, pt.x + 11, botY, pal, b.id, botSeed);
        if (s % 2 === 0) {
          drawBiomeProp(ctx, pt.x + 10, 14 + (s % 2) * 4, pal, b.id, hash2(s, 47));
          drawBiomeProp(ctx, pt.x - 11, MAP_PIX_H - 10 - (s % 2) * 3, pal, b.id, hash2(s, 59));
        }
      }

      // Grand gilded Summit Citadel / Crimson-Gold Zenith Citadel behind Stage 100!
      if (b.id === 'summit' || b.id === 'e_zenith') {
        const f = nodePix(100);
        const isExt = b.id === 'e_zenith';
        ctx.fillStyle = isExt ? 'rgba(255,80,60,0.28)' : 'rgba(255,240,140,0.22)'; ctx.fillRect(f.x - 28, f.y - 46, 56, 40);
        ctx.fillStyle = isExt ? '#20060C' : '#382408'; ctx.fillRect(f.x - 24, f.y - 36, 48, 28);
        ctx.fillStyle = isExt ? '#A8182C' : '#D89E24'; ctx.fillRect(f.x - 22, f.y - 34, 44, 24);
        ctx.fillStyle = isExt ? '#FFE068' : '#FFF098'; ctx.fillRect(f.x - 16, f.y - 41, 32, 7);
        ctx.fillRect(f.x - 8, f.y - 49, 16, 8);
        ctx.fillStyle = isExt ? '#FFE068' : '#E04038'; ctx.fillRect(f.x - 18, f.y - 28, 4, 10); ctx.fillRect(f.x + 14, f.y - 28, 4, 10);
        ctx.fillStyle = '#380C10'; ctx.fillRect(f.x - 6, f.y - 22, 12, 12);
        ctx.fillStyle = '#FFF8C8'; ctx.fillRect(f.x - 2, f.y - 46, 4, 4);
      }
    }

    // 2. Stepped cobblestone pixel route road + plazas under every Boss node
    const drawPixelSegment = (p0, p1, color, half) => {
      const steps = Math.max(Math.abs(p1.x - p0.x), Math.abs(p1.y - p0.y));
      ctx.fillStyle = color;
      for (let i = 0; i <= steps; i++) {
        const t = i / Math.max(1, steps);
        const rx = Math.round(p0.x + (p1.x - p0.x) * t);
        const ry = Math.round(p0.y + (p1.y - p0.y) * t);
        ctx.fillRect(rx - half, ry - half, half * 2 + 1, half * 2 + 1);
      }
    };

    for (let s = 1; s < TOTAL_STAGES; s++) {
      const pal = TILE_PAL[biomeList[Math.floor((s - 1) / 10)].id] || TILE_PAL.meadow;
      drawPixelSegment(nodePix(s), nodePix(s + 1), pal.roadBdr, 5);
    }
    for (let s = 1; s < TOTAL_STAGES; s++) {
      const pal = TILE_PAL[biomeList[Math.floor((s - 1) / 10)].id] || TILE_PAL.meadow;
      drawPixelSegment(nodePix(s), nodePix(s + 1), pal.road, 3);
      const p0 = nodePix(s), p1 = nodePix(s + 1);
      ctx.fillStyle = pal.road2;
      ctx.fillRect(Math.round((p0.x + p1.x) / 2) - 4, Math.round((p0.y + p1.y) / 2), 2, 1);
      ctx.fillRect(Math.round((p0.x + p1.x) / 2) + 3, Math.round((p0.y + p1.y) / 2) + 1, 2, 1);
    }
    for (let s = 10; s <= TOTAL_STAGES; s += 10) {
      const p = nodePix(s);
      ctx.fillStyle = mode === 'extreme' ? '#1C060C' : '#382E20'; ctx.fillRect(p.x - 13, p.y - 10, 26, 20);
      ctx.fillStyle = s === 100 ? '#F8D860' : (mode === 'extreme' ? '#D04850' : '#EAE2C8');
      ctx.fillRect(p.x - 11, p.y - 8, 22, 16);
    }
    for (let s = 1; s < highestCleared && s < TOTAL_STAGES; s++) {
      drawPixelSegment(nodePix(s), nodePix(s + 1), mode === 'extreme' ? '#DC2626' : '#209E42', 2);
      drawPixelSegment(nodePix(s), nodePix(s + 1), mode === 'extreme' ? '#FDE047' : '#80F070', 1);
    }
    if (highestCleared >= 1 && highestCleared < TOTAL_STAGES) {
      const p0 = nodePix(highestCleared), p1 = nodePix(highestCleared + 1);
      const steps = Math.max(Math.abs(p1.x - p0.x), Math.abs(p1.y - p0.y));
      for (let i = 0; i <= steps; i += 4) {
        const t = i / Math.max(1, steps);
        ctx.fillStyle = '#F8D030';
        ctx.fillRect(Math.round(p0.x + (p1.x - p0.x) * t) - 1, Math.round(p0.y + (p1.y - p0.y) * t) - 1, 3, 3);
      }
    }
  }

  function bagSummaryText(bag) {
    const parts = [];
    if (bag.potion) parts.push(`${bag.potion}× Potion`);
    if (bag.super) parts.push(`${bag.super}× Super`);
    if (bag.hyper) parts.push(`${bag.hyper}× Hyper`);
    if (bag.revive) parts.push(`${bag.revive}× Revive`);
    return parts.length ? parts.join(' · ') : 'No items';
  }

  function playCelebrationAudio() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const tone = (type, f, dur, vol, delay) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(f, ctx.currentTime + delay);
        g.gain.setValueAtTime(vol, ctx.currentTime + delay);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + dur);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(ctx.currentTime + delay);
        osc.stop(ctx.currentTime + delay + dur + 0.03);
      };
      // Joyful 8-bit champion fanfare!
      const fanfare = [
        [523.25, 0.14, 0.0], [659.25, 0.14, 0.13], [783.99, 0.14, 0.26], [1046.5, 0.45, 0.4],
        [783.99, 0.14, 0.88], [1046.5, 0.55, 1.04],
        [587.33, 0.14, 1.75], [739.99, 0.14, 1.9], [880, 0.14, 2.05], [1174.66, 0.65, 2.2]
      ];
      fanfare.forEach(([f, d, t]) => tone('square', f, d, 0.04, t));
      // Dramatic Secret Extreme Mode reveal sting at ~6.8s!
      [220, 207.65, 196, 261.63, 392, 523.25].forEach((f, i) => {
        tone(i < 3 ? 'sawtooth' : 'square', f, i === 5 ? 0.8 : 0.22, 0.045, 6.8 + i * 0.16);
      });
    } catch {}
  }

  function createAdventureUI(ctx) {
    const { data, byId, profileMgr, advMgr, showToast } = ctx;

    const ui = {
      screen: 'map', // 'map' | 'stage'
      mode: 'normal', // 'normal' | 'extreme'
      selectedStage: null,
      pickerQuery: '',
      pickerType: 'all',
      pickerSort: 'match',
      pickerLimit: 32,
      activeBattle: null,
      inBattle: false,
      lastScrollX: null,
      pendingCelebration: false,
      celebCleanup: null
    };

    function getRoot() {
      return document.getElementById('adventure-container');
    }

    function stopCelebration() {
      if (ui.celebCleanup) {
        try { ui.celebCleanup(); } catch {}
        ui.celebCleanup = null;
      }
      const existing = document.getElementById('adv-celebration-overlay');
      if (existing) existing.remove();
    }

    function destroyBattle() {
      if (ui.activeBattle) {
        try { ui.activeBattle.destroy(); } catch {}
        ui.activeBattle = null;
      }
      ui.inBattle = false;
    }

    function setMode(nextMode) {
      const prof = profileMgr.getProfile();
      if (nextMode === 'extreme' && !advMgr.isExtremeUnlocked(prof.id)) {
        showToast('Beat Stage 100 to unlock Extreme Mode!');
        return;
      }
      destroyBattle();
      stopCelebration();
      ui.mode = nextMode;
      ui.screen = 'map';
      ui.selectedStage = null;
      ui.lastScrollX = null;
      render();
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
      if (!advMgr.isStageUnlocked(prof.id, stageNum, ui.mode)) {
        const prog = advMgr.getProgress(prof.id, ui.mode);
        showToast(`Clear ${ui.mode === 'extreme' ? 'Extreme ' : ''}Stage ${prog.nextStage} first to unlock Stage ${stageNum}!`);
        return;
      }
      destroyBattle();
      stopCelebration();
      ui.screen = 'stage';
      ui.selectedStage = stageNum;
      ui.pickerQuery = '';
      ui.pickerType = 'all';
      ui.pickerSort = ui.mode === 'extreme' ? 'bst-desc' : 'match';
      ui.pickerLimit = 32;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function backToMap(focusStage = null, celebrate = false) {
      const vp = document.querySelector('.adv-map-viewport');
      if (vp) ui.lastScrollX = vp.scrollLeft;
      destroyBattle();
      ui.screen = 'map';
      ui.pendingCelebration = !!celebrate;
      render();
      requestAnimationFrame(() => {
        const prof = profileMgr.getProfile();
        const target = celebrate ? 100 : (focusStage || advMgr.getProgress(prof.id, ui.mode).nextStage);
        scrollMapToStage(target, focusStage || celebrate ? 'smooth' : 'auto');
        if (celebrate) {
          ui.pendingCelebration = false;
          playStage100Celebration(prof);
        }
      });
    }

    // 10-second celebratory World Map animation + Secret Extreme Mode Reveal!
    function playStage100Celebration(prof) {
      stopCelebration();
      const DURATION = 10000;
      const REVEAL_AT = 6800;

      const overlay = document.createElement('div');
      overlay.id = 'adv-celebration-overlay';
      overlay.className = 'adv-celeb-overlay';
      overlay.innerHTML = `
        <canvas class="adv-celeb-canvas"></canvas>
        <button class="adv-celeb-skip" type="button">Skip ›</button>
        <div class="adv-celeb-content">
          <div class="adv-celeb-phase is-champ">
            <div class="adv-celeb-crown">${CROWN_SVG}</div>
            <div class="adv-celeb-kicker">100 / 100 STAGES CLEARED!</div>
            <h2 class="adv-celeb-title">CONGRATULATIONS, ${escapeHtml(prof.name.toUpperCase())}!</h2>
            <p class="adv-celeb-sub">You conquered every world and defeated Grand Champion Aurelia!<br/>Your Golden Crown Badge now shines on your profile!</p>
          </div>
          <div class="adv-celeb-phase is-secret" hidden>
            <div class="adv-secret-badge">🔥 SECRET UNLOCKED!</div>
            <h2 class="adv-secret-title">EXTREME MODE</h2>
            <p class="adv-secret-sub">
              <strong>100 more brutal 6v6 stages</strong> have appeared beyond the Summit!<br/>
              ALL opponent Pokémon are <strong>hidden before battle</strong>.<br/>
              Both trainers get <strong>1 Potion · 1 Super · 1 Hyper · 1 Revive</strong>.
            </p>
          </div>
          <div class="adv-celeb-bar-wrap">
            <div class="adv-celeb-bar-fill"></div>
          </div>
          <div class="adv-celeb-actions" hidden>
            <button class="btn adv-btn-extreme" id="adv-celeb-enter-ext" type="button">🔥 Enter Extreme Mode</button>
            <button class="btn btn-secondary" id="adv-celeb-stay" type="button">Stay on Map</button>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);

      const canvas = overlay.querySelector('.adv-celeb-canvas');
      const ctx2 = canvas.getContext('2d');
      const phaseChamp = overlay.querySelector('.adv-celeb-phase.is-champ');
      const phaseSecret = overlay.querySelector('.adv-celeb-phase.is-secret');
      const barFill = overlay.querySelector('.adv-celeb-bar-fill');
      const actions = overlay.querySelector('.adv-celeb-actions');

      const resize = () => {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
      };
      resize();
      window.addEventListener('resize', resize);

      playCelebrationAudio();

      const particles = [];
      const confetti = [];
      const colorsChamp = ['#fde047', '#f59e0b', '#38bdf8', '#4ade80', '#f472b6', '#ffffff'];
      const colorsExt = ['#ef4444', '#f97316', '#fde047', '#a855f7', '#ffffff'];

      for (let i = 0; i < 95; i++) {
        confetti.push({
          x: Math.random() * canvas.width,
          y: -Math.random() * canvas.height,
          vx: (Math.random() - 0.5) * 1.8,
          vy: 1.8 + Math.random() * 2.8,
          size: 5 + Math.floor(Math.random() * 6),
          color: colorsChamp[i % colorsChamp.length],
          rot: Math.random() * 6.28
        });
      }

      const spawnBurst = (isExt) => {
        const bx = canvas.width * (0.14 + Math.random() * 0.72);
        const by = canvas.height * (0.14 + Math.random() * 0.44);
        const pal = isExt ? colorsExt : colorsChamp;
        const c = pal[Math.floor(Math.random() * pal.length)];
        for (let i = 0; i < 24; i++) {
          const ang = (i / 24) * Math.PI * 2 + Math.random() * 0.15;
          const spd = 2.0 + Math.random() * 4.4;
          particles.push({
            x: bx, y: by,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            life: 1,
            decay: 0.014 + Math.random() * 0.012,
            size: 4 + (i % 3) * 2,
            color: i % 3 === 0 ? '#ffffff' : c
          });
        }
      };

      let revealed = false;
      let finished = false;
      let rafId = null;
      let lastBurst = 0;
      const start = performance.now();

      const finishReveal = () => {
        if (finished) return;
        finished = true;
        revealed = true;
        overlay.classList.add('is-extreme-reveal', 'is-done');
        phaseChamp.hidden = true;
        phaseSecret.hidden = false;
        barFill.style.width = '100%';
        actions.hidden = false;
      };

      const tick = (now) => {
        const elapsed = now - start;
        const pct = Math.min(100, (elapsed / DURATION) * 100);
        barFill.style.width = `${pct}%`;

        if (!revealed && elapsed >= REVEAL_AT) {
          revealed = true;
          overlay.classList.add('is-extreme-reveal');
          phaseChamp.hidden = true;
          phaseSecret.hidden = false;
          spawnBurst(true);
          spawnBurst(true);
          spawnBurst(true);
        }
        if (!finished && elapsed >= DURATION) {
          finishReveal();
        }

        if (now - lastBurst > (revealed ? 420 : 520)) {
          lastBurst = now;
          spawnBurst(revealed);
        }

        ctx2.clearRect(0, 0, canvas.width, canvas.height);

        // Confetti rain (crisp pixel squares)
        for (const cf of confetti) {
          cf.x += cf.vx + Math.sin(now * 0.002 + cf.rot) * 0.7;
          cf.y += cf.vy;
          if (cf.y > canvas.height + 12) {
            cf.y = -12;
            cf.x = Math.random() * canvas.width;
          }
          ctx2.fillStyle = revealed && Math.random() < 0.04 ? '#ef4444' : cf.color;
          ctx2.fillRect(Math.round(cf.x), Math.round(cf.y), cf.size, Math.round(cf.size * 0.7));
        }

        // Fireworks bursts
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.07;
          p.life -= p.decay;
          if (p.life <= 0) { particles.splice(i, 1); continue; }
          ctx2.globalAlpha = Math.max(0, p.life);
          ctx2.fillStyle = p.color;
          ctx2.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
        }
        ctx2.globalAlpha = 1;

        if (overlay.isConnected) rafId = requestAnimationFrame(tick);
      };
      spawnBurst(false);
      spawnBurst(false);
      rafId = requestAnimationFrame(tick);

      overlay.querySelector('.adv-celeb-skip').addEventListener('click', finishReveal);
      overlay.querySelector('#adv-celeb-stay').addEventListener('click', () => {
        stopCelebration();
        renderMap();
      });
      overlay.querySelector('#adv-celeb-enter-ext').addEventListener('click', () => {
        setMode('extreme');
      });

      ui.celebCleanup = () => {
        if (rafId) cancelAnimationFrame(rafId);
        window.removeEventListener('resize', resize);
      };
    }

    function renderMap() {
      const root = getRoot();
      if (!root) return;
      const prof = profileMgr.getProfile();
      const isExt = ui.mode === 'extreme';
      const extUnlocked = advMgr.isExtremeUnlocked(prof.id);
      if (isExt && !extUnlocked) ui.mode = 'normal';

      const activeMode = ui.mode;
      const modeIsExt = activeMode === 'extreme';
      const biomeList = modeIsExt ? EXTREME_BIOMES : BIOMES;
      const stageList = advMgr.getStages(activeMode);
      const prog = advMgr.getProgress(prof.id, activeMode);
      const normProg = advMgr.getProgress(prof.id, 'normal');
      const pct = Math.round((prog.highestCleared / TOTAL_STAGES) * 100);
      const nextStageObj = advMgr.getStage(prog.nextStage, activeMode);
      const nextBiome = biomeList[nextStageObj.world - 1] || biomeList[0];

      const biomeBannersHtml = biomeList.map(b => {
        const pos = nodeCoords(b.range[0]);
        return `
          <div class="adv-gba-sign${modeIsExt ? ' is-extreme' : ''}" style="left:${Math.max(10, pos.x - 16)}px; --b-accent:${b.accent}">
            <span class="adv-wb-tag">${modeIsExt ? 'E' : 'W'}${b.world} · ${b.size}v${b.size}</span>
            <span class="adv-wb-name">${escapeHtml(b.name.toUpperCase())}</span>
          </div>`;
      }).join('');

      const nodesHtml = stageList.map(st => {
        const { x, y } = nodeCoords(st.stage);
        const cleared = st.stage <= prog.highestCleared;
        const isNext = !prog.completed && st.stage === prog.nextStage;
        const unlocked = cleared || isNext;
        const cls = [
          'adv-gba-node',
          modeIsExt ? 'is-extreme' : '',
          cleared ? 'is-cleared' : '',
          isNext ? 'is-next' : '',
          !unlocked ? 'is-locked' : '',
          st.isBoss ? 'is-boss' : '',
          st.stage === 100 ? 'is-finale' : ''
        ].filter(Boolean).join(' ');

        const inner = !unlocked
          ? `<span class="adv-gn-lock">${LOCK_SVG}</span><span class="adv-gn-num">${modeIsExt ? 'E' : ''}${st.stage}</span>`
          : st.stage === 100
            ? `<span class="adv-gn-crown">${CROWN_SVG}</span><span class="adv-gn-num">${modeIsExt ? 'E' : ''}100</span>`
            : st.isBoss
              ? `<span class="adv-gn-crown">${CROWN_SVG}</span><span class="adv-gn-num">${modeIsExt ? 'E' : ''}${st.stage}</span>`
              : cleared
                ? `<span class="adv-gn-check">${CHECK_SVG}</span><span class="adv-gn-num">${modeIsExt ? 'E' : ''}${st.stage}</span>`
                : `<span class="adv-gn-num is-big">${modeIsExt ? 'E' : ''}${st.stage}</span>`;

        // Never leak unbeaten Extreme Pokémon via boss sprite bubbles or tooltips!
        const showSprite = modeIsExt
          ? (cleared && (st.isBoss || st.stage === 100))
          : (st.isBoss || isNext || st.stage === 100);
        const spriteBubble = showSprite
          ? `<img class="adv-gn-sprite" src="${miniSpriteUrl(st.aceId)}" alt="${escapeHtml(st.aceName)}" loading="lazy" />`
          : (modeIsExt && isNext ? `<span class="adv-gn-mystery">?</span>` : '');
        const nextChip = isNext ? `<span class="adv-gn-next${modeIsExt ? ' is-extreme' : ''}">▼ NEXT</span>` : '';
        const megaDot = (!modeIsExt || cleared) && st.hasMega ? `<span class="adv-mega-pip" title="Mega Boss">✦</span>` : '';
        const title = modeIsExt && !cleared
          ? `EXTREME Stage ${st.stage} (6v6) — ${st.trainerName} · All 6 Pokémon hidden!`
          : `${st.stage === 100 ? 'GRAND FINALE · ' : ''}${modeIsExt ? 'EXTREME ' : ''}Stage ${st.stage} (${st.size}v${st.size}) — ${st.trainerName}${st.hasMega ? ' [Mega]' : ''} · Avg BST ${st.avgBst}`;

        return `
          <button class="${cls}" type="button" data-stage="${st.stage}" style="left:${x}px; top:${y}px; --n-accent:${st.biomeAccent}" title="${escapeHtml(title)}" aria-label="${escapeHtml(title)}">
            ${nextChip}
            ${spriteBubble}
            <span class="adv-gn-tile">${inner}${megaDot}</span>
          </button>`;
      }).join('');

      const biomePillsHtml = biomeList.map(b => {
        const clearedInBiome = Math.max(0, Math.min(10, prog.highestCleared - b.range[0] + 1));
        const isCurrent = nextStageObj.world === b.world;
        const isDone = clearedInBiome >= 10;
        return `
          <button class="adv-biome-pill is-gba${modeIsExt ? ' is-extreme' : ''}${isCurrent ? ' is-current' : ''}${isDone ? ' is-done' : ''}" type="button" data-jump-stage="${b.range[0]}" style="--b-accent:${b.accent}">
            <span class="abp-dot"></span>
            <span class="abp-name">${modeIsExt ? 'E' : 'W'}${b.world} ${escapeHtml(b.name.split(' ')[0])}</span>
            <span class="abp-meta">${b.size}v${b.size} · ${clearedInBiome}/10</span>
          </button>`;
      }).join('');

      const modeToggleHtml = extUnlocked ? `
        <div class="adv-mode-switch" role="tablist" aria-label="Adventure Mode difficulty">
          <button class="adv-mode-btn${!modeIsExt ? ' is-active' : ''}" type="button" data-adv-mode="normal" role="tab" aria-selected="${!modeIsExt}">
            ${CROWN_SVG} Normal (${normProg.highestCleared}/100)
          </button>
          <button class="adv-mode-btn is-extreme${modeIsExt ? ' is-active' : ''}" type="button" data-adv-mode="extreme" role="tab" aria-selected="${modeIsExt}">
            🔥 Extreme (${advMgr.getProgress(prof.id, 'extreme').highestCleared}/100)
          </button>
        </div>` : '';

      root.innerHTML = `
        ${modeToggleHtml}
        <div class="adv-hero is-gba-hero${modeIsExt ? ' is-extreme-hero' : ''}" style="--p-accent:${prof.accent}; --b-accent:${nextBiome.accent}">
          <div class="adv-hero-left">
            <div class="adv-trainer-avatar${prog.completed || normProg.completed ? ' is-champion' : ''}">
              <img class="is-pixel-art" src="${miniSpriteUrl(prof.avatarId)}" alt="${escapeHtml(prof.avatarName)}" />
              ${normProg.completed ? `<span class="adv-crown-badge is-md" title="Adventure Master — Beat all 100 stages!">${CROWN_SVG}</span>` : ''}
            </div>
            <div class="adv-hero-copy">
              <div class="adv-eyebrow">
                <span class="adv-gba-eyebrow${modeIsExt ? ' is-extreme' : ''}">${modeIsExt ? '🔥 SECRET EXTREME MODE' : 'GBA ADVENTURE MAP'}</span>
                <span class="dot-sep" aria-hidden="true"></span>
                <span>100 STAGES · 10 WORLDS</span>
                ${modeIsExt && prog.completed ? `<span class="adv-master-tag is-extreme">🔥 EXTREME MASTER</span>` : (normProg.completed ? `<span class="adv-master-tag">${CROWN_SVG} CHAMPION</span>` : '')}
              </div>
              <h1>${modeIsExt ? `${escapeHtml(prof.name)}’s Extreme Gauntlet` : `${escapeHtml(prof.name)}’s World Journey`}</h1>
              <p class="adv-hero-sub">${modeIsExt
                ? '100 brutal 6v6 stages! All 6 opponent Pokémon are hidden before battle. Both trainers get 1 Potion · 1 Super · 1 Hyper · 1 Revive.'
                : 'Build your team for each stage, then battle turn-by-turn FireRed &amp; LeafGreen style! Later stages hide opponent Pokémon before battle.'}</p>
              <div class="adv-progress-wrap">
                <div class="adv-progress-track is-gba-track${modeIsExt ? ' is-extreme' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${prog.highestCleared}">
                  <div class="adv-progress-fill" style="width:${pct}%"></div>
                  ${!modeIsExt ? `<span class="adv-tick" style="left:10%"></span><span class="adv-tick" style="left:20%"></span><span class="adv-tick" style="left:30%"></span>` : ''}
                </div>
                <div class="adv-progress-meta">
                  <strong>${prog.highestCleared} / ${TOTAL_STAGES} ${modeIsExt ? 'extreme ' : ''}cleared</strong>
                  <span>${prog.completed
                    ? (modeIsExt ? 'You conquered the Extreme Gauntlet!' : 'Extreme Mode unlocked!')
                    : `Next: ${modeIsExt ? 'E' : ''}Stage ${prog.nextStage} · ${nextStageObj.size}v${nextStageObj.size}`}</span>
                </div>
              </div>
            </div>
          </div>
          <div class="adv-hero-actions">
            <button class="btn ${modeIsExt ? 'adv-btn-extreme' : 'btn-primary'}" id="adv-play-next" type="button">
              ${prog.completed ? `${CROWN_SVG} Replay ${modeIsExt ? 'E' : ''}100` : `Play ${modeIsExt ? 'E' : 'Stage '}${prog.nextStage} →`}
            </button>
            <button class="btn btn-secondary btn-sm" id="adv-jump-current" type="button">Center Map</button>
            ${normProg.completed && !modeIsExt ? `<button class="btn btn-ghost btn-sm" id="adv-replay-celeb" type="button">🎉 Replay Finale</button>` : ''}
          </div>
        </div>

        <div class="adv-biome-strip" aria-label="Jump to world">
          ${biomePillsHtml}
        </div>

        <div class="adv-map-shell is-gba-frame${modeIsExt ? ' is-extreme' : ''}">
          <button class="adv-map-arrow is-left" id="adv-pan-left" type="button" aria-label="Scroll map left">‹</button>
          <button class="adv-map-arrow is-right" id="adv-pan-right" type="button" aria-label="Scroll map right">›</button>
          <div class="adv-map-viewport" id="adv-map-viewport" tabindex="0" aria-label="100-stage pixel-art Adventure world map">
            <div class="adv-map-track" style="width:${MAP_W}px; height:${MAP_H}px;">
              <canvas class="adv-gba-map-canvas" id="adv-gba-map-canvas" style="width:${MAP_W}px; height:${MAP_H}px;"></canvas>
              ${biomeBannersHtml}
              ${nodesHtml}
            </div>
          </div>
          <div class="adv-map-footer is-gba-footer">
            <span>${modeIsExt ? 'EXTREME MAP · All 6 foes hidden before battle · 1P / 1S / 1H / 1R each' : 'TOWN MAP · Drag or swipe to explore Worlds 1–10 · Hidden foes increase after Stage 10'}</span>
            <div class="adv-legend">
              <span><i class="leg-dot is-cleared"></i>Cleared</span>
              <span><i class="leg-dot is-next" style="--p-accent:${modeIsExt ? '#ef4444' : prof.accent}"></i>Next</span>
              <span><i class="leg-dot is-boss"></i>Boss / Mega</span>
              <span><i class="leg-dot is-locked"></i>Locked</span>
            </div>
          </div>
        </div>
      `;

      paintGbaWorldMap(root.querySelector('#adv-gba-map-canvas'), prog.highestCleared, activeMode);

      let isDown = false, startX = 0, startScroll = 0, dragMoved = false;
      root.querySelectorAll('[data-adv-mode]').forEach(btn => {
        btn.addEventListener('click', () => setMode(btn.dataset.advMode));
      });
      root.querySelectorAll('.adv-gba-node').forEach(btn => {
        btn.addEventListener('click', () => {
          if (dragMoved) return;
          openStage(Number(btn.dataset.stage));
        });
      });
      root.querySelectorAll('[data-jump-stage]').forEach(btn => {
        btn.addEventListener('click', () => scrollMapToStage(Number(btn.dataset.jumpStage), 'smooth'));
      });
      root.querySelector('#adv-play-next')?.addEventListener('click', () => openStage(prog.completed ? 100 : prog.nextStage));
      root.querySelector('#adv-jump-current')?.addEventListener('click', () => scrollMapToStage(prog.nextStage, 'smooth'));
      root.querySelector('#adv-replay-celeb')?.addEventListener('click', () => playStage100Celebration(prof));

      const vp = root.querySelector('#adv-map-viewport');
      root.querySelector('#adv-pan-left')?.addEventListener('click', () => vp && vp.scrollBy({ left: -620, behavior: 'smooth' }));
      root.querySelector('#adv-pan-right')?.addEventListener('click', () => vp && vp.scrollBy({ left: 620, behavior: 'smooth' }));
      if (vp) {
        vp.addEventListener('pointerdown', (e) => {
          if (e.pointerType !== 'mouse') return;
          isDown = true; dragMoved = false; startX = e.clientX; startScroll = vp.scrollLeft;
        });
        vp.addEventListener('pointermove', (e) => {
          if (!isDown) return;
          const dx = e.clientX - startX;
          if (Math.abs(dx) > 6) { dragMoved = true; vp.classList.add('is-dragging'); }
          if (dragMoved) vp.scrollLeft = startScroll - dx;
        });
        const endDrag = () => {
          isDown = false; vp.classList.remove('is-dragging');
          setTimeout(() => { dragMoved = false; }, 0);
        };
        vp.addEventListener('pointerup', endDrag);
        vp.addEventListener('pointerleave', endDrag);
      }

      requestAnimationFrame(() => {
        if (ui.lastScrollX != null && vp) { vp.scrollLeft = ui.lastScrollX; ui.lastScrollX = null; }
        else scrollMapToStage(prog.nextStage, 'auto');
      });
    }

    function getFilteredPickerList(stage, visibleEnemyTeam) {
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
        // Strictly score against REVEALED enemy Pokémon only (never leak hidden slots!)
        if (!visibleEnemyTeam.length) {
          list = list.slice().sort((a, b) => getBST(b) - getBST(a) || a.id - b.id);
        } else {
          const visAvgBst = visibleEnemyTeam.reduce((s, e) => s + getBST(e), 0) / visibleEnemyTeam.length;
          const scored = list.map(p => {
            let edge = 0;
            for (const e of visibleEnemyTeam) {
              const mA = chooseBestMove(p, e);
              const mB = chooseBestMove(e, p);
              edge += (mA.primary.mult - mB.primary.mult) * 26 + ((mA.atkStat / Math.max(30, mA.defStat)) - (mB.atkStat / Math.max(30, mB.defStat))) * 16;
            }
            edge /= visibleEnemyTeam.length;
            const bstBoost = (getBST(p) - visAvgBst) * 0.08;
            return { p, s: edge + bstBoost };
          });
          scored.sort((a, b) => b.s - a.s);
          list = scored.map(x => x.p);
        }
      }
      return list;
    }

    function renderStage() {
      const root = getRoot();
      if (!root) return;
      const prof = profileMgr.getProfile();
      const mode = ui.mode;
      const modeIsExt = mode === 'extreme';
      const biomeList = modeIsExt ? EXTREME_BIOMES : BIOMES;
      const prog = advMgr.getProgress(prof.id, mode);
      const stage = advMgr.getStage(ui.selectedStage || prog.nextStage, mode);
      const biome = biomeList[stage.world - 1] || biomeList[0];
      const enemyTeam = advMgr.buildEnemyTeam(stage.stage, mode);
      const hiddenCount = Math.min(enemyTeam.length, stage.hiddenCount || 0);
      const visibleCount = Math.max(0, enemyTeam.length - hiddenCount);
      const visibleEnemyTeam = enemyTeam.slice(0, visibleCount);
      const hasHidden = hiddenCount > 0;
      const bags = getBagConfig(stage.stage, mode);

      const draft = advMgr.getStageTeam(prof.id, stage.stage, mode);
      const playerTeam = advMgr.buildPlayerTeam(prof.id, stage.stage, mode);
      const isCleared = advMgr.isStageCleared(prof.id, stage.stage, mode);
      const isFull = draft.ids.length === stage.size;
      const canPrev = stage.stage > 1;
      const canNext = stage.stage < TOTAL_STAGES && advMgr.isStageUnlocked(prof.id, stage.stage + 1, mode);

      const playerBst = playerTeam.reduce((s, p) => s + getBST(p), 0);
      const enemyBst = enemyTeam.reduce((s, p) => s + getBST(p), 0);
      const playerCov = new Set(playerTeam.flatMap(p => p.t)).size;
      const visibleCov = new Set(visibleEnemyTeam.flatMap(p => p.t)).size;
      const weaks = topWeaknesses(visibleEnemyTeam);

      const enemyCardsHtml = enemyTeam.map((p, idx) => {
        if (idx >= visibleCount) {
          return `
            <div class="adv-enemy-slot is-hidden-slot${modeIsExt ? ' is-extreme' : ''}">
              <span class="adv-slot-index">#${idx + 1}</span>
              <div class="adv-mystery-ball" aria-hidden="true">?</div>
              <strong>HIDDEN</strong>
              <span class="adv-slot-stats">Revealed in battle</span>
            </div>`;
        }
        return `
          <div class="adv-enemy-slot${p.isMega ? ' is-mega' : ''}" style="--c-tint:${TYPE_COLORS[p.t[0]] || '#888'}">
            <span class="adv-slot-index">${idx === 0 ? 'LEAD' : `#${idx + 1}`}</span>
            ${p.isMega ? `<span class="adv-mega-badge">✦ MEGA</span>` : ''}
            <img src="${artworkUrl(p.artId || p.id)}" alt="${escapeHtml(p.n)}" loading="lazy" />
            <strong>${escapeHtml(p.n)}</strong>
            <div class="type-list">${typeBadgesHtml(p.t)}</div>
            <span class="adv-slot-stats">BST ${getBST(p)} · SPE ${p.s[5]}</span>
          </div>`;
      }).join('');

      const playerSlotsHtml = buildPlayerSlotsMarkup(stage, draft, playerTeam);

      const fullList = getFilteredPickerList(stage, visibleEnemyTeam);
      const shownList = fullList.slice(0, ui.pickerLimit);
      const pickerCardsHtml = shownList.length
        ? shownList.map(p => {
            const inTeam = draft.ids.includes(p.id);
            const hasMega = advMgr.getMegaOptionsFor(p.id).length > 0;
            return `
              <button class="adv-pick-card${inTeam ? ' is-added' : ''}" type="button" data-adv-add="${p.id}" style="--c-tint:${TYPE_COLORS[p.t[0]] || '#888'}">
                <img src="${miniSpriteUrl(p.id)}" alt="${escapeHtml(p.n)}" loading="lazy" />
                <div class="adv-pick-copy">
                  <span class="adv-pick-name">${escapeHtml(p.n)}${hasMega ? ' <em class="adv-pick-mega">✦</em>' : ''}</span>
                  <span class="adv-pick-meta">${p.t.map(capitalize).join('/')} · BST ${getBST(p)} · SPE ${p.s[5]}</span>
                </div>
                <span class="adv-pick-flag">${inTeam ? '✓' : '+'}</span>
              </button>`;
          }).join('')
        : `<div class="adv-picker-empty">No Pokémon match your search.</div>`;

      const weakChips = weaks.map(w =>
        `<span class="type-badge" style="--t-color:${TYPE_COLORS[w.type] || '#888'}"><span class="t-dot"></span>${escapeHtml(w.type)} ×${w.count}</span>`
      ).join('');

      const bstCompareText = hasHidden
        ? ''
        : ` <em class="${playerBst >= enemyBst ? 'is-pos' : 'is-neg'}">(${playerBst >= enemyBst ? '+' : ''}${(playerBst - enemyBst).toLocaleString()} vs enemy)</em>`;

      root.innerHTML = `
        <div class="adv-stage-topbar">
          <button class="btn btn-ghost btn-sm" id="adv-back-map" type="button">← ${modeIsExt ? 'Extreme Map' : 'World Map'}</button>
          <div class="adv-stage-title-pills">
            ${modeIsExt ? `<span class="adv-pill is-extreme">🔥 EXTREME</span>` : ''}
            <span class="adv-pill" style="--b-accent:${biome.accent}">${modeIsExt ? 'E' : 'W'}${stage.world} · ${escapeHtml(biome.name)}</span>
            <span class="adv-pill is-format">${stage.size}v${stage.size}</span>
            ${hasHidden ? `<span class="adv-pill is-hidden-count">${hiddenCount === stage.size ? 'ALL HIDDEN' : `${hiddenCount} HIDDEN`}</span>` : ''}
            ${stage.isBoss ? `<span class="adv-pill is-boss">${stage.stage === 100 ? (modeIsExt ? 'Extreme Finale' : 'Grand Finale') : 'Boss Stage'}</span>` : ''}
            ${isCleared ? `<span class="adv-pill is-cleared">✓ Cleared</span>` : ''}
          </div>
          <div class="adv-stage-nav">
            <button class="btn btn-ghost btn-sm" id="adv-prev-stage" type="button"${canPrev ? '' : ' disabled'}>← Prev</button>
            <button class="btn btn-ghost btn-sm" id="adv-next-stage-top" type="button"${canNext ? '' : ' disabled'}>Next →</button>
          </div>
        </div>

        <section class="adv-arena-host-wrap" id="adv-arena-wrap" ${ui.inBattle ? '' : 'hidden'}></section>

        <section class="adv-enemy-card${modeIsExt ? ' is-extreme' : ''}" style="--b-accent:${biome.accent}"${ui.inBattle ? ' hidden' : ''}>
          <div class="adv-enemy-head">
            <div>
              <div class="adv-eyebrow">
                <span>${modeIsExt ? 'Extreme ' : ''}Stage ${stage.stage} of ${TOTAL_STAGES}</span>
                <span class="dot-sep" aria-hidden="true"></span>
                <span>${escapeHtml(stage.tierLabel)} Tier</span>
                ${(!hasHidden || modeIsExt === false) && stage.hasMega && !hasHidden ? `<span class="dot-sep" aria-hidden="true"></span><span class="adv-mega-text">✦ Mega Boss</span>` : ''}
              </div>
              <h2>${escapeHtml(stage.trainerName)}’s Party</h2>
              <p>${modeIsExt
                ? 'All 6 opponent Pokémon are hidden until battle — build a versatile, powerhouse team!'
                : hasHidden
                  ? `${hiddenCount} of ${stage.size} opponent Pokémon ${hiddenCount === 1 ? 'is' : 'are'} hidden until battle — stay ready for surprises!`
                  : `Study their lineup and weaknesses, then assemble a ${stage.size}-Pokémon team to battle them turn-by-turn.`}</p>
            </div>
            <div class="adv-enemy-stats">
              <div class="pa-card"><span class="k">Total BST</span><span class="v">${hasHidden ? '???' : enemyBst.toLocaleString()}</span></div>
              <div class="pa-card"><span class="k">Avg BST</span><span class="v">${hasHidden ? '???' : stage.avgBst}</span></div>
              <div class="pa-card"><span class="k">${hasHidden ? 'Shown' : 'Types'}</span><span class="v">${hasHidden ? `${visibleCount}/${stage.size}` : visibleCov}</span></div>
            </div>
          </div>
          <div class="adv-team-grid size-${stage.size}">${enemyCardsHtml}</div>
          <div class="adv-bag-preview-row">
            <span>🎒 Your Bag: <strong>${bagSummaryText(bags.playerBag)}</strong></span>
            <span>⚔ Opponent Bag: <strong>${bagSummaryText(bags.enemyBag)}</strong></span>
          </div>
          ${weakChips ? `<div class="adv-weak-row"><span class="adv-weak-label">${hasHidden ? 'Best attack types vs revealed foes:' : 'Best attack types vs this team:'}</span>${weakChips}</div>` : ''}
        </section>

        <section class="adv-builder-card" id="adv-builder-section" style="--p-accent:${prof.accent}"${ui.inBattle ? ' hidden' : ''}>
          <div class="adv-builder-head">
            <div>
              <h2>Your Party for ${modeIsExt ? 'Extreme ' : ''}Stage ${stage.stage}</h2>
              <p>Saved separately from your main family party · You may Mega Evolve <strong>1 Pokémon</strong>.</p>
            </div>
            <div class="adv-builder-tools">
              <button class="btn btn-secondary btn-sm" id="adv-import-party" type="button">Import My Party</button>
              <button class="btn btn-ghost btn-sm" id="adv-clear-team" type="button"${draft.ids.length ? '' : ' disabled'}>Clear</button>
            </div>
          </div>

          <div class="adv-team-grid size-${stage.size}" id="adv-player-slots-grid">${playerSlotsHtml}</div>

          <div class="adv-launch-bar">
            <div class="adv-launch-stats" id="adv-launch-stats">
              <span class="adv-count-chip${isFull ? ' is-ready' : ''}">${draft.ids.length} / ${stage.size} Pokémon</span>
              <span>Your BST: <strong>${playerBst.toLocaleString()}</strong>${bstCompareText}</span>
              <span>Coverage: <strong>${playerCov} types</strong></span>
            </div>
            <button class="btn ${modeIsExt ? 'adv-btn-extreme' : 'btn-primary'} adv-start-btn" id="adv-start-battle" type="button"${isFull ? '' : ' disabled'}>
              ${isFull ? `⚔ Battle ${modeIsExt ? 'E' : 'Stage '}${stage.stage}!` : `Pick ${stage.size - draft.ids.length} More Pokémon`}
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
                ${!modeIsExt ? `<option value="match"${ui.pickerSort === 'match' ? ' selected' : ''}>Sort: Best Counters</option>` : ''}
                <option value="bst-desc"${ui.pickerSort === 'bst-desc' ? ' selected' : ''}>Sort: Highest BST</option>
                <option value="spe-desc"${ui.pickerSort === 'spe-desc' ? ' selected' : ''}>Sort: Fastest (SPE)</option>
                <option value="id-asc"${ui.pickerSort === 'id-asc' ? ' selected' : ''}>Sort: Pokédex #</option>
              </select>
            </div>
            <div class="adv-picker-grid" id="adv-picker-grid">${pickerCardsHtml}</div>
            <div class="adv-picker-more" id="adv-picker-more-wrap"${fullList.length > shownList.length ? '' : ' hidden'}>${fullList.length > shownList.length ? `<button class="btn btn-ghost btn-sm" id="adv-picker-more-btn" type="button">Show more (${fullList.length - shownList.length} remaining)</button>` : ''}</div>
          </div>
        </section>
      `;

      bindStageEvents(stage, draft);
    }

    function launchInteractiveBattle(stage) {
      const prof = profileMgr.getProfile();
      const mode = ui.mode;
      const modeIsExt = mode === 'extreme';
      const playerTeam = advMgr.buildPlayerTeam(prof.id, stage.stage, mode);
      const enemyTeam = advMgr.buildEnemyTeam(stage.stage, mode);
      if (playerTeam.length !== stage.size) {
        showToast(`Select all ${stage.size} Pokémon first.`);
        return;
      }

      const bags = getBagConfig(stage.stage, mode);

      destroyBattle();
      ui.inBattle = true;
      renderStage();

      const host = document.getElementById('adv-arena-wrap');
      if (!host) return;
      host.hidden = false;

      ui.activeBattle = new GBABattleView(host, {
        bgId: stage.biomeId || stage.arena || 'meadow',
        playerProfile: prof,
        enemyProfile: { name: stage.trainerName },
        playerTeam,
        enemyTeam,
        playerBag: bags.playerBag,
        enemyBag: bags.enemyBag,
        hideEnemyBench: (stage.hiddenCount || 0) > 0,
        aiSmart: !!stage.aiSmart,
        onRun: () => {
          destroyBattle();
          renderStage();
          showToast('Returned to team setup.');
        },
        onFinish: (summary, actionsEl) => {
          if (summary.won) {
            const rec = advMgr.recordVictory(prof.id, stage.stage, mode);
            if (!modeIsExt && rec.justCompletedAll) {
              showToast(`🏆 ${prof.name} beat all 100 stages! Golden crown badge unlocked!`);
              const titleEl = host.querySelector('.gba-result-title');
              const subEl = host.querySelector('.gba-result-sub');
              if (titleEl) titleEl.textContent = '100/100 CHAMPION!';
              if (subEl) subEl.textContent = 'Golden Crown Badge unlocked! Head to the World Map for a surprise!';

              const celebBtn = document.createElement('button');
              celebBtn.className = 'gba-res-btn is-primary';
              celebBtn.type = 'button';
              celebBtn.textContent = '🎉 CELEBRATE ON MAP →';
              celebBtn.addEventListener('click', () => backToMap(100, true));
              actionsEl.appendChild(celebBtn);
              return;
            }
            if (modeIsExt && rec.justCompletedAll) {
              showToast(`🔥 ${prof.name} conquered ALL 100 EXTREME stages!`);
              const titleEl = host.querySelector('.gba-result-title');
              const subEl = host.querySelector('.gba-result-sub');
              if (titleEl) titleEl.textContent = 'EXTREME MASTER!';
              if (subEl) subEl.textContent = 'You defeated all 100 Extreme stages!';
            } else if (rec.isNewClear) {
              showToast(`${modeIsExt ? 'Extreme ' : ''}Stage ${stage.stage} cleared! Stage ${Math.min(TOTAL_STAGES, stage.stage + 1)} unlocked.`);
            }
            if (stage.stage < TOTAL_STAGES) {
              const nextBtn = document.createElement('button');
              nextBtn.className = 'gba-res-btn is-primary';
              nextBtn.type = 'button';
              nextBtn.textContent = `${modeIsExt ? 'EXTREME ' : 'STAGE '}${stage.stage + 1} →`;
              nextBtn.addEventListener('click', () => openStage(stage.stage + 1));
              actionsEl.appendChild(nextBtn);
            }
            const mapBtn = document.createElement('button');
            mapBtn.className = 'gba-res-btn';
            mapBtn.type = 'button';
            mapBtn.textContent = modeIsExt ? 'EXTREME MAP' : 'WORLD MAP';
            mapBtn.addEventListener('click', () => backToMap(stage.stage));
            actionsEl.appendChild(mapBtn);
          } else {
            const editBtn = document.createElement('button');
            editBtn.className = 'gba-res-btn is-primary';
            editBtn.type = 'button';
            editBtn.textContent = 'EDIT TEAM';
            editBtn.addEventListener('click', () => { destroyBattle(); renderStage(); });
            actionsEl.appendChild(editBtn);

            const retryBtn = document.createElement('button');
            retryBtn.className = 'gba-res-btn';
            retryBtn.type = 'button';
            retryBtn.textContent = 'REMATCH';
            retryBtn.addEventListener('click', () => launchInteractiveBattle(stage));
            actionsEl.appendChild(retryBtn);
          }
        }
      });

      host.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    function buildPlayerSlotsMarkup(stage, curDraft, curPlayerTeam) {
      return Array.from({ length: stage.size }, (_, i) => {
        const baseId = curDraft.ids[i];
        if (!baseId) {
          return `
            <button class="adv-player-slot is-empty" type="button" data-focus-picker="1">
              <span class="adv-empty-plus">+</span>
              <span class="adv-empty-label">Slot ${i + 1}</span>
              <span class="adv-empty-sub">Tap to pick</span>
            </button>`;
        }
        const p = curPlayerTeam[i];
        const baseP = byId.get(baseId);
        const megaOpts = advMgr.getMegaOptionsFor(baseId);
        const activeMegaId = p.isMega ? p.megaFormId : null;
        const bstDelta = p.isMega ? (getBST(p) - getBST(baseP)) : 0;

        let megaControlHtml = '';
        if (megaOpts.length === 1) {
          const f = megaOpts[0];
          megaControlHtml = `<button class="party-mega-btn${activeMegaId === f.id ? ' is-active' : ''}" type="button" data-adv-mega="${f.id}">✦ ${activeMegaId === f.id ? 'Mega Active' : 'Mega Evolve'}</button>`;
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
            <img src="${artworkUrl(p.artId || p.id)}" alt="${escapeHtml(p.n)}" />
            <strong>${escapeHtml(p.n)}</strong>
            <div class="type-list">${typeBadgesHtml(p.t)}</div>
            <span class="adv-slot-stats">BST ${getBST(p)}${bstDelta > 0 ? ` <em class="mega-delta">(+${bstDelta})</em>` : ''} · SPE ${p.s[5]}</span>
            <div class="adv-slot-mega-wrap">${megaControlHtml}</div>
            <div class="adv-slot-actions">
              <div class="mini-icon-group">
                ${i > 0 ? `<button class="mini-action-btn" data-adv-move="${i},-1" type="button" title="Move left">←</button>` : ''}
                ${i < curDraft.ids.length - 1 ? `<button class="mini-action-btn" data-adv-move="${i},1" type="button" title="Move right">→</button>` : ''}
              </div>
              <button class="mini-action-btn is-danger" data-adv-remove="${i}" type="button">×</button>
            </div>
          </div>`;
      }).join('');
    }

    function bindPlayerSlotButtons(stage) {
      const root = getRoot();
      if (!root) return;
      const prof = profileMgr.getProfile();
      const mode = ui.mode;
      const grid = root.querySelector('#adv-player-slots-grid');
      if (!grid) return;

      grid.querySelectorAll('[data-focus-picker]').forEach(btn => {
        btn.addEventListener('click', () => {
          const inp = root.querySelector('#adv-picker-search');
          if (inp) { inp.focus(); inp.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        });
      });

      grid.querySelectorAll('[data-adv-remove]').forEach(btn => {
        btn.addEventListener('click', () => {
          const cur = advMgr.getStageTeam(prof.id, stage.stage, mode);
          const next = cur.ids.slice();
          next.splice(Number(btn.dataset.advRemove), 1);
          advMgr.setStageTeam(prof.id, stage.stage, next, cur.megaFormId, mode);
          patchStageTeamUI(stage);
        });
      });

      grid.querySelectorAll('[data-adv-move]').forEach(btn => {
        btn.addEventListener('click', () => {
          const cur = advMgr.getStageTeam(prof.id, stage.stage, mode);
          const [iStr, dStr] = btn.dataset.advMove.split(',');
          const i = Number(iStr), j = i + Number(dStr);
          const next = cur.ids.slice();
          if (j < 0 || j >= next.length) return;
          [next[i], next[j]] = [next[j], next[i]];
          advMgr.setStageTeam(prof.id, stage.stage, next, cur.megaFormId, mode);
          patchStageTeamUI(stage);
        });
      });

      grid.querySelectorAll('[data-adv-mega]').forEach(btn => {
        btn.addEventListener('click', () => {
          const cur = advMgr.getStageTeam(prof.id, stage.stage, mode);
          const fid = Number(btn.dataset.advMega);
          const nextMega = cur.megaFormId === fid ? null : fid;
          advMgr.setStageTeam(prof.id, stage.stage, cur.ids, nextMega, mode);
          patchStageTeamUI(stage);
        });
      });
    }

    function patchStageTeamUI(stage) {
      const root = getRoot();
      if (!root) return;
      const prof = profileMgr.getProfile();
      const mode = ui.mode;
      const modeIsExt = mode === 'extreme';
      const curDraft = advMgr.getStageTeam(prof.id, stage.stage, mode);
      const curPlayerTeam = advMgr.buildPlayerTeam(prof.id, stage.stage, mode);
      const enemyTeam = advMgr.buildEnemyTeam(stage.stage, mode);
      const hasHidden = Math.min(enemyTeam.length, stage.hiddenCount || 0) > 0;
      const isFull = curDraft.ids.length === stage.size;
      const playerBst = curPlayerTeam.reduce((s, p) => s + getBST(p), 0);
      const enemyBst = enemyTeam.reduce((s, p) => s + getBST(p), 0);
      const playerCov = new Set(curPlayerTeam.flatMap(p => p.t)).size;
      const bstCompareText = hasHidden
        ? ''
        : ` <em class="${playerBst >= enemyBst ? 'is-pos' : 'is-neg'}">(${playerBst >= enemyBst ? '+' : ''}${(playerBst - enemyBst).toLocaleString()} vs enemy)</em>`;

      const grid = root.querySelector('#adv-player-slots-grid');
      if (grid) {
        grid.innerHTML = buildPlayerSlotsMarkup(stage, curDraft, curPlayerTeam);
        bindPlayerSlotButtons(stage);
      }

      const clearBtn = root.querySelector('#adv-clear-team');
      if (clearBtn) clearBtn.disabled = curDraft.ids.length === 0;

      const statsEl = root.querySelector('#adv-launch-stats');
      if (statsEl) {
        statsEl.innerHTML = `
          <span class="adv-count-chip${isFull ? ' is-ready' : ''}">${curDraft.ids.length} / ${stage.size} Pokémon</span>
          <span>Your BST: <strong>${playerBst.toLocaleString()}</strong>${bstCompareText}</span>
          <span>Coverage: <strong>${playerCov} types</strong></span>`;
      }

      const startBtn = root.querySelector('#adv-start-battle');
      if (startBtn) {
        startBtn.disabled = !isFull;
        startBtn.textContent = isFull
          ? `⚔ Battle ${modeIsExt ? 'E' : 'Stage '}${stage.stage}!`
          : `Pick ${stage.size - curDraft.ids.length} More Pokémon`;
      }

      // Update checkmarks in picker grid in-place without reloading images or scrolling
      root.querySelectorAll('[data-adv-add]').forEach(btn => {
        const id = Number(btn.dataset.advAdd);
        const added = curDraft.ids.includes(id);
        btn.classList.toggle('is-added', added);
        const flag = btn.querySelector('.adv-pick-flag');
        if (flag) flag.textContent = added ? '✓' : '+';
      });
    }

    function bindStageEvents(stage) {
      const root = getRoot();
      const prof = profileMgr.getProfile();
      const mode = ui.mode;

      root.querySelector('#adv-back-map')?.addEventListener('click', () => backToMap(stage.stage));
      root.querySelector('#adv-prev-stage')?.addEventListener('click', () => openStage(stage.stage - 1));
      root.querySelector('#adv-next-stage-top')?.addEventListener('click', () => openStage(stage.stage + 1));

      bindPlayerSlotButtons(stage);

      root.querySelector('#adv-import-party')?.addEventListener('click', () => {
        const myIds = profileMgr.getParty(prof.id).slice(0, stage.size);
        if (!myIds.length) {
          showToast('Your main party is empty — pick Pokémon below.');
          return;
        }
        const myMega = profileMgr.getMegaFormId(prof.id);
        advMgr.setStageTeam(prof.id, stage.stage, myIds, myMega, mode);
        patchStageTeamUI(stage);
        showToast(`Imported ${myIds.length} Pokémon from ${prof.name}’s party.`);
      });

      root.querySelector('#adv-clear-team')?.addEventListener('click', () => {
        advMgr.setStageTeam(prof.id, stage.stage, [], null, mode);
        patchStageTeamUI(stage);
      });

      function bindPickerAddButtons(scope) {
        scope.querySelectorAll('[data-adv-add]').forEach(btn => {
          btn.addEventListener('click', () => {
            const cur = advMgr.getStageTeam(prof.id, stage.stage, mode);
            const id = Number(btn.dataset.advAdd);
            if (cur.ids.includes(id)) { showToast('Already in your stage party.'); return; }
            if (cur.ids.length >= stage.size) { showToast(`Stage ${stage.stage} allows ${stage.size} Pokémon — remove one first.`); return; }
            advMgr.setStageTeam(prof.id, stage.stage, [...cur.ids, id], cur.megaFormId, mode);
            patchStageTeamUI(stage);
          });
        });
      }

      function patchPickerGrid() {
        const pickerGrid = root.querySelector('#adv-picker-grid');
        const moreWrap = root.querySelector('#adv-picker-more-wrap');
        if (!pickerGrid) return;
        const curDraft = advMgr.getStageTeam(prof.id, stage.stage, mode);
        const enemyTeam = advMgr.buildEnemyTeam(stage.stage, mode);
        const hiddenCount = Math.min(enemyTeam.length, stage.hiddenCount || 0);
        const visibleEnemyTeam = hiddenCount > 0 ? enemyTeam.slice(0, enemyTeam.length - hiddenCount) : enemyTeam;
        const fullList = getFilteredPickerList(stage, visibleEnemyTeam);
        const shownList = fullList.slice(0, ui.pickerLimit);
        pickerGrid.innerHTML = shownList.length
          ? shownList.map(p => {
              const inTeam = curDraft.ids.includes(p.id);
              const hasMega = advMgr.getMegaOptionsFor(p.id).length > 0;
              return `
                <button class="adv-pick-card${inTeam ? ' is-added' : ''}" type="button" data-adv-add="${p.id}" style="--c-tint:${TYPE_COLORS[p.t[0]] || '#888'}">
                  <img src="${miniSpriteUrl(p.id)}" alt="${escapeHtml(p.n)}" loading="lazy" />
                  <div class="adv-pick-copy">
                    <span class="adv-pick-name">${escapeHtml(p.n)}${hasMega ? ' <em class="adv-pick-mega">✦</em>' : ''}</span>
                    <span class="adv-pick-meta">${p.t.map(capitalize).join('/')} · BST ${getBST(p)} · SPE ${p.s[5]}</span>
                  </div>
                  <span class="adv-pick-flag">${inTeam ? '✓' : '+'}</span>
                </button>`;
            }).join('')
          : `<div class="adv-picker-empty">No Pokémon match your search.</div>`;
        bindPickerAddButtons(pickerGrid);
        if (moreWrap) {
          const remaining = fullList.length - shownList.length;
          if (remaining > 0) {
            moreWrap.hidden = false;
            moreWrap.innerHTML = `<button class="btn btn-ghost btn-sm" id="adv-picker-more-btn" type="button">Show more (${remaining} remaining)</button>`;
            moreWrap.querySelector('#adv-picker-more-btn')?.addEventListener('click', () => { ui.pickerLimit += 40; patchPickerGrid(); });
          } else {
            moreWrap.hidden = true;
            moreWrap.innerHTML = '';
          }
        }
      }

      bindPickerAddButtons(root);

      const searchInput = root.querySelector('#adv-picker-search');
      if (searchInput) {
        let timer = null;
        searchInput.addEventListener('input', () => {
          ui.pickerQuery = searchInput.value;
          ui.pickerLimit = 32;
          clearTimeout(timer);
          timer = setTimeout(() => {
            patchPickerGrid();
          }, 100);
        });
      }
      root.querySelector('#adv-picker-type')?.addEventListener('change', (e) => { ui.pickerType = e.target.value; ui.pickerLimit = 32; patchPickerGrid(); });
      root.querySelector('#adv-picker-sort')?.addEventListener('change', (e) => { ui.pickerSort = e.target.value; ui.pickerLimit = 32; patchPickerGrid(); });
      root.querySelector('#adv-picker-more-btn')?.addEventListener('click', () => { ui.pickerLimit += 40; patchPickerGrid(); });
      root.querySelector('#adv-start-battle')?.addEventListener('click', () => launchInteractiveBattle(stage));
    }

    function render() {
      if (ui.screen === 'stage' && ui.selectedStage) renderStage();
      else renderMap();
    }

    function resetForProfile() {
      destroyBattle();
      stopCelebration();
      ui.screen = 'map';
      ui.mode = 'normal';
      ui.selectedStage = null;
      ui.lastScrollX = null;
    }

    return {
      render,
      pause: () => stopCelebration(),
      resetForProfile,
      getScreen: () => ui.screen,
      getMode: () => ui.mode,
      playCelebration: () => playStage100Celebration(profileMgr.getProfile())
    };
  }

  window.DEX_ADVENTURE_UI = {
    create: createAdventureUI,
    CROWN_SVG
  };
})();
