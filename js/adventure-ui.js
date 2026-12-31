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
  const { BIOMES, TOTAL_STAGES } = window.DEX_ADVENTURE;
  const { GBABattleView } = window.DEX_GBA_BATTLE;

  const CROWN_SVG = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14v2H5v2z"/></svg>`;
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

  // Authentic GBA FireRed/LeafGreen rich pixel tile palettes for all 10 worlds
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
    summit:     { base: '#4E3E26', alt: '#42341E', speck: '#F8D860', road: '#FFF2B4', road2: '#E8CC70', roadBdr: '#785814', tree1: '#6E4E16', tree2: '#D8A028', tree3: '#FFF8B8', trunk: '#462E0E', water1: '#383058', water2: '#F8D878', accent: '#FFFFFF' }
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
    } else if (kind === 'summit') {
      if (seed < 0.5) {
        // Golden shrine pillar
        ctx.fillStyle = '#583E10'; ctx.fillRect(tx - 4, ty - 5, 8, 10);
        ctx.fillStyle = '#E0A828'; ctx.fillRect(tx - 3, ty - 9, 6, 12);
        ctx.fillStyle = '#FFF8B8'; ctx.fillRect(tx - 1, ty - 12, 2, 4);
      } else {
        // Celestial starlight shimmer
        ctx.fillStyle = '#FFF098';
        ctx.fillRect(tx, ty - 4, 1, 9); ctx.fillRect(tx - 4, ty, 9, 1);
        ctx.fillStyle = '#FFFFFF'; ctx.fillRect(tx - 1, ty - 1, 3, 3);
      }
    }
  }

  function paintGbaWorldMap(canvas, highestCleared) {
    if (!canvas) return;
    canvas.width = MAP_PIX_W;
    canvas.height = MAP_PIX_H;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    // 1. Rich 8×8 GBA tiled terrain + natural variation + ambient streams
    for (let i = 0; i < BIOMES.length; i++) {
      const b = BIOMES[i];
      const pal = TILE_PAL[b.id] || TILE_PAL.meadow;
      const sx = i === 0 ? 0 : nodePix(b.range[0]).x - Math.floor(STEP_PIX / 2);
      const ex = i === BIOMES.length - 1 ? MAP_PIX_W : nodePix(b.range[1]).x + Math.ceil(STEP_PIX / 2);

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
          } else if (n < 0.16 && b.id === 'summit') {
            ctx.fillStyle = '#FFF0A0'; ctx.fillRect(x + 4, y + 3, 1, 1);
          }
        }
      }

      // Scenic winding river / lava river / frozen stream slicing vertically per biome!
      if (['meadow', 'frostbite', 'caldera'].includes(b.id)) {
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

      // Carpet edges in Champion Circuit
      if (b.id === 'circuit') {
        ctx.fillStyle = '#F8C848'; ctx.fillRect(sx, 10, ex - sx, 3); ctx.fillRect(sx, MAP_PIX_H - 13, ex - sx, 3);
      }

      // World divider posts
      if (i > 0) {
        for (let y = 0; y < MAP_PIX_H; y += 6) {
          ctx.fillStyle = 'rgba(255,255,240,0.48)';
          ctx.fillRect(sx, y, 1, 3);
        }
      }

      // Dense, handcrafted pixel props framing BOTH top & bottom of the route!
      for (let s = b.range[0]; s <= b.range[1]; s++) {
        const pt = nodePix(s);
        const topSeed = hash2(s, 11);
        const botSeed = hash2(s, 29);
        const topY = Math.max(14, Math.min(34, pt.y - 36));
        const botY = Math.min(MAP_PIX_H - 12, Math.max(96, pt.y + 34));
        drawBiomeProp(ctx, pt.x - 10, topY, pal, b.id, topSeed);
        drawBiomeProp(ctx, pt.x + 11, botY, pal, b.id, botSeed);
        // Extra dense tree/detail row at far edges
        if (s % 2 === 0) {
          drawBiomeProp(ctx, pt.x + 10, 14 + (s % 2) * 4, pal, b.id, hash2(s, 47));
          drawBiomeProp(ctx, pt.x - 11, MAP_PIX_H - 10 - (s % 2) * 3, pal, b.id, hash2(s, 59));
        }
      }

      // Grand gilded Summit Citadel behind Stage 100!
      if (b.id === 'summit') {
        const f = nodePix(100);
        // Radiant halo
        ctx.fillStyle = 'rgba(255,240,140,0.22)'; ctx.fillRect(f.x - 28, f.y - 46, 56, 40);
        // Base castle
        ctx.fillStyle = '#382408'; ctx.fillRect(f.x - 24, f.y - 36, 48, 28);
        ctx.fillStyle = '#D89E24'; ctx.fillRect(f.x - 22, f.y - 34, 44, 24);
        ctx.fillStyle = '#FFF098'; ctx.fillRect(f.x - 16, f.y - 41, 32, 7);
        ctx.fillRect(f.x - 8, f.y - 49, 16, 8);
        // Side spires & crimson banners
        ctx.fillStyle = '#E04038'; ctx.fillRect(f.x - 18, f.y - 28, 4, 10); ctx.fillRect(f.x + 14, f.y - 28, 4, 10);
        // Gate doorway
        ctx.fillStyle = '#503410'; ctx.fillRect(f.x - 6, f.y - 22, 12, 12);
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

    // Border & clearing shadow
    for (let s = 1; s < TOTAL_STAGES; s++) {
      const pal = TILE_PAL[BIOMES[Math.floor((s - 1) / 10)].id] || TILE_PAL.meadow;
      drawPixelSegment(nodePix(s), nodePix(s + 1), pal.roadBdr, 5);
    }
    // Inner cobblestone road
    for (let s = 1; s < TOTAL_STAGES; s++) {
      const pal = TILE_PAL[BIOMES[Math.floor((s - 1) / 10)].id] || TILE_PAL.meadow;
      drawPixelSegment(nodePix(s), nodePix(s + 1), pal.road, 3);
      // Cobble speckle detail
      const p0 = nodePix(s), p1 = nodePix(s + 1);
      ctx.fillStyle = pal.road2;
      ctx.fillRect(Math.round((p0.x + p1.x) / 2) - 4, Math.round((p0.y + p1.y) / 2), 2, 1);
      ctx.fillRect(Math.round((p0.x + p1.x) / 2) + 3, Math.round((p0.y + p1.y) / 2) + 1, 2, 1);
    }
    // Circular paved plazas around Boss nodes
    for (let s = 10; s <= TOTAL_STAGES; s += 10) {
      const p = nodePix(s);
      ctx.fillStyle = '#382E20'; ctx.fillRect(p.x - 13, p.y - 10, 26, 20);
      ctx.fillStyle = s === 100 ? '#F8D860' : '#EAE2C8'; ctx.fillRect(p.x - 11, p.y - 8, 22, 16);
    }
    // Cleared emerald road highlight
    for (let s = 1; s < highestCleared && s < TOTAL_STAGES; s++) {
      drawPixelSegment(nodePix(s), nodePix(s + 1), '#209E42', 2);
      drawPixelSegment(nodePix(s), nodePix(s + 1), '#80F070', 1);
    }
    // Dashed golden path toward next stage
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

  function createAdventureUI(ctx) {
    const { data, byId, profileMgr, advMgr, showToast } = ctx;

    const ui = {
      screen: 'map', // 'map' | 'stage'
      selectedStage: null,
      pickerQuery: '',
      pickerType: 'all',
      pickerSort: 'match',
      pickerLimit: 32,
      activeBattle: null, // GBABattleView instance
      inBattle: false,
      lastScrollX: null
    };

    function getRoot() {
      return document.getElementById('adventure-container');
    }

    function destroyBattle() {
      if (ui.activeBattle) {
        try { ui.activeBattle.destroy(); } catch {}
        ui.activeBattle = null;
      }
      ui.inBattle = false;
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
      destroyBattle();
      ui.screen = 'stage';
      ui.selectedStage = stageNum;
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
      destroyBattle();
      ui.screen = 'map';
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

      const biomeBannersHtml = BIOMES.map(b => {
        const pos = nodeCoords(b.range[0]);
        return `
          <div class="adv-gba-sign" style="left:${Math.max(10, pos.x - 16)}px; --b-accent:${b.accent}">
            <span class="adv-wb-tag">W${b.world} · ${b.size}v${b.size}</span>
            <span class="adv-wb-name">${escapeHtml(b.name.toUpperCase())}</span>
          </div>`;
      }).join('');

      const nodesHtml = advMgr.stages.map(st => {
        const { x, y } = nodeCoords(st.stage);
        const cleared = st.stage <= prog.highestCleared;
        const isNext = !prog.completed && st.stage === prog.nextStage;
        const unlocked = cleared || isNext;
        const cls = [
          'adv-gba-node',
          cleared ? 'is-cleared' : '',
          isNext ? 'is-next' : '',
          !unlocked ? 'is-locked' : '',
          st.isBoss ? 'is-boss' : '',
          st.stage === 100 ? 'is-finale' : ''
        ].filter(Boolean).join(' ');

        const inner = !unlocked
          ? `<span class="adv-gn-lock">${LOCK_SVG}</span><span class="adv-gn-num">${st.stage}</span>`
          : st.stage === 100
            ? `<span class="adv-gn-crown">${CROWN_SVG}</span><span class="adv-gn-num">100</span>`
            : st.isBoss
              ? `<span class="adv-gn-crown">${CROWN_SVG}</span><span class="adv-gn-num">${st.stage}</span>`
              : cleared
                ? `<span class="adv-gn-check">${CHECK_SVG}</span><span class="adv-gn-num">${st.stage}</span>`
                : `<span class="adv-gn-num is-big">${st.stage}</span>`;

        const spriteBubble = (st.isBoss || isNext || st.stage === 100)
          ? `<img class="adv-gn-sprite" src="${miniSpriteUrl(st.aceId)}" alt="${escapeHtml(st.aceName)}" loading="lazy" />`
          : '';
        const nextChip = isNext ? `<span class="adv-gn-next">▼ NEXT</span>` : '';
        const megaDot = st.hasMega ? `<span class="adv-mega-pip" title="Mega Boss">✦</span>` : '';
        const title = `${st.stage === 100 ? 'GRAND FINALE · ' : ''}Stage ${st.stage} (${st.size}v${st.size}) — ${st.trainerName}${st.hasMega ? ' [Mega]' : ''} · Avg BST ${st.avgBst}`;

        return `
          <button class="${cls}" type="button" data-stage="${st.stage}" style="left:${x}px; top:${y}px; --n-accent:${st.biomeAccent}" title="${escapeHtml(title)}" aria-label="${escapeHtml(title)}">
            ${nextChip}
            ${spriteBubble}
            <span class="adv-gn-tile">${inner}${megaDot}</span>
          </button>`;
      }).join('');

      const biomePillsHtml = BIOMES.map(b => {
        const clearedInBiome = Math.max(0, Math.min(10, prog.highestCleared - b.range[0] + 1));
        const isCurrent = nextStageObj.world === b.world;
        const isDone = clearedInBiome >= 10;
        return `
          <button class="adv-biome-pill is-gba${isCurrent ? ' is-current' : ''}${isDone ? ' is-done' : ''}" type="button" data-jump-stage="${b.range[0]}" style="--b-accent:${b.accent}">
            <span class="abp-dot"></span>
            <span class="abp-name">W${b.world} ${escapeHtml(b.name.split(' ')[0])}</span>
            <span class="abp-meta">${b.size}v${b.size} · ${clearedInBiome}/10</span>
          </button>`;
      }).join('');

      root.innerHTML = `
        <div class="adv-hero is-gba-hero" style="--p-accent:${prof.accent}; --b-accent:${nextBiome.accent}">
          <div class="adv-hero-left">
            <div class="adv-trainer-avatar${prog.completed ? ' is-champion' : ''}">
              <img class="is-pixel-art" src="${miniSpriteUrl(prof.avatarId)}" alt="${escapeHtml(prof.avatarName)}" />
              ${prog.completed ? `<span class="adv-crown-badge is-md" title="Adventure Master — Beat all 100 stages!">${CROWN_SVG}</span>` : ''}
            </div>
            <div class="adv-hero-copy">
              <div class="adv-eyebrow">
                <span class="adv-gba-eyebrow">GBA ADVENTURE MAP</span>
                <span class="dot-sep" aria-hidden="true"></span>
                <span>100 STAGES · 10 WORLDS</span>
                ${prog.completed ? `<span class="adv-master-tag">${CROWN_SVG} CHAMPION</span>` : ''}
              </div>
              <h1>${escapeHtml(prof.name)}’s World Journey</h1>
              <p class="adv-hero-sub">Build your team for each stage, then battle turn-by-turn FireRed &amp; LeafGreen style! Stages 1–10: 3v3 · 11–20: 4v4 · 21–30: 5v5 · 31–100: 6v6.</p>
              <div class="adv-progress-wrap">
                <div class="adv-progress-track is-gba-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${prog.highestCleared}">
                  <div class="adv-progress-fill" style="width:${pct}%"></div>
                  <span class="adv-tick" style="left:10%"></span>
                  <span class="adv-tick" style="left:20%"></span>
                  <span class="adv-tick" style="left:30%"></span>
                </div>
                <div class="adv-progress-meta">
                  <strong>${prog.highestCleared} / ${TOTAL_STAGES} cleared</strong>
                  <span>${prog.completed ? 'Crown badge unlocked on your profile!' : `Next: Stage ${prog.nextStage} · ${nextStageObj.size}v${nextStageObj.size}`}</span>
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

        <div class="adv-map-shell is-gba-frame">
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
            <span>TOWN MAP · Drag or swipe to explore Worlds 1–10 · Beat Stage 100 for the profile Crown Badge</span>
            <div class="adv-legend">
              <span><i class="leg-dot is-cleared"></i>Cleared</span>
              <span><i class="leg-dot is-next" style="--p-accent:${prof.accent}"></i>Next</span>
              <span><i class="leg-dot is-boss"></i>Boss / Mega</span>
              <span><i class="leg-dot is-locked"></i>Locked</span>
            </div>
          </div>
        </div>
      `;

      paintGbaWorldMap(root.querySelector('#adv-gba-map-canvas'), prog.highestCleared);

      // Bind interactions
      let isDown = false, startX = 0, startScroll = 0, dragMoved = false;
      root.querySelectorAll('.adv-gba-node').forEach(btn => {
        btn.addEventListener('click', () => {
          if (dragMoved) return;
          openStage(Number(btn.dataset.stage));
        });
      });
      root.querySelectorAll('[data-jump-stage]').forEach(btn => {
        btn.addEventListener('click', () => scrollMapToStage(Number(btn.dataset.jumpStage), 'smooth'));
      });
      const playNextBtn = root.querySelector('#adv-play-next');
      if (playNextBtn) playNextBtn.addEventListener('click', () => openStage(prog.completed ? 100 : prog.nextStage));
      const jumpCurBtn = root.querySelector('#adv-jump-current');
      if (jumpCurBtn) jumpCurBtn.addEventListener('click', () => scrollMapToStage(prog.nextStage, 'smooth'));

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

    function getFilteredPickerList(stage, enemyTeam) {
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
        // Keep Sort: Best Counters as requested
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

      const fullList = getFilteredPickerList(stage, enemyTeam);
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

        <section class="adv-arena-host-wrap" id="adv-arena-wrap" ${ui.inBattle ? '' : 'hidden'}></section>

        <section class="adv-enemy-card" style="--b-accent:${biome.accent}"${ui.inBattle ? ' hidden' : ''}>
          <div class="adv-enemy-head">
            <div>
              <div class="adv-eyebrow">
                <span>Stage ${stage.stage} of ${TOTAL_STAGES}</span>
                <span class="dot-sep" aria-hidden="true"></span>
                <span>${escapeHtml(stage.tierLabel)} Tier</span>
                ${stage.hasMega ? `<span class="dot-sep" aria-hidden="true"></span><span class="adv-mega-text">✦ Mega Boss</span>` : ''}
              </div>
              <h2>${escapeHtml(stage.trainerName)}’s Party</h2>
              <p>Study their lineup and weaknesses, then assemble a ${stage.size}-Pokémon team to battle them turn-by-turn.</p>
            </div>
            <div class="adv-enemy-stats">
              <div class="pa-card"><span class="k">Total BST</span><span class="v">${enemyBst.toLocaleString()}</span></div>
              <div class="pa-card"><span class="k">Avg BST</span><span class="v">${stage.avgBst}</span></div>
              <div class="pa-card"><span class="k">Types</span><span class="v">${enemyCov}</span></div>
            </div>
          </div>
          <div class="adv-team-grid size-${stage.size}">${enemyCardsHtml}</div>
          ${weakChips ? `<div class="adv-weak-row"><span class="adv-weak-label">Best attack types vs this team:</span>${weakChips}</div>` : ''}
        </section>

        <section class="adv-builder-card" id="adv-builder-section" style="--p-accent:${prof.accent}"${ui.inBattle ? ' hidden' : ''}>
          <div class="adv-builder-head">
            <div>
              <h2>Your Party for Stage ${stage.stage}</h2>
              <p>Saved separately from your main family party · You may Mega Evolve <strong>1 Pokémon</strong>.</p>
            </div>
            <div class="adv-builder-tools">
              <button class="btn btn-secondary btn-sm" id="adv-import-party" type="button">Import My Party</button>
              ${draft.ids.length ? `<button class="btn btn-ghost btn-sm" id="adv-clear-team" type="button">Clear</button>` : ''}
            </div>
          </div>

          <div class="adv-team-grid size-${stage.size}">${playerSlotsHtml}</div>

          <div class="adv-launch-bar">
            <div class="adv-launch-stats">
              <span class="adv-count-chip${isFull ? ' is-ready' : ''}">${draft.ids.length} / ${stage.size} Pokémon</span>
              <span>Your BST: <strong>${playerBst.toLocaleString()}</strong> <em class="${playerBst >= enemyBst ? 'is-pos' : 'is-neg'}">(${playerBst >= enemyBst ? '+' : ''}${(playerBst - enemyBst).toLocaleString()} vs enemy)</em></span>
              <span>Coverage: <strong>${playerCov} types</strong></span>
            </div>
            <button class="btn btn-primary adv-start-btn" id="adv-start-battle" type="button"${isFull ? '' : ' disabled'}>
              ${isFull ? `⚔ Battle Stage ${stage.stage}!` : `Pick ${stage.size - draft.ids.length} More Pokémon`}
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
            <div class="adv-picker-grid">${pickerCardsHtml}</div>
            ${fullList.length > shownList.length ? `<div class="adv-picker-more"><button class="btn btn-ghost btn-sm" id="adv-picker-more-btn" type="button">Show more (${fullList.length - shownList.length} remaining)</button></div>` : ''}
          </div>
        </section>
      `;

      bindStageEvents(stage, draft);
    }

    function getEnemyBagForStage(stageNum) {
      if (stageNum <= 20) return { potion: 0, super: 0, hyper: 0, revive: 0 };
      if (stageNum <= 70) return { potion: 2, super: 1, hyper: 0, revive: 0 };
      if (stageNum <= 90) return { potion: 2, super: 1, hyper: 1, revive: 0 };
      return { potion: 2, super: 1, hyper: 1, revive: 1 };
    }

    function launchInteractiveBattle(stage) {
      const prof = profileMgr.getProfile();
      const playerTeam = advMgr.buildPlayerTeam(prof.id, stage.stage);
      const enemyTeam = advMgr.buildEnemyTeam(stage.stage);
      if (playerTeam.length !== stage.size) {
        showToast(`Select all ${stage.size} Pokémon first.`);
        return;
      }

      destroyBattle();
      ui.inBattle = true;
      renderStage();

      const host = document.getElementById('adv-arena-wrap');
      if (!host) return;
      host.hidden = false;

      ui.activeBattle = new GBABattleView(host, {
        bgId: stage.biomeId || stage.arena || 'stadium',
        playerProfile: prof,
        enemyProfile: { name: stage.trainerName },
        playerTeam,
        enemyTeam,
        playerBag: { potion: 3, super: 2, hyper: 1, revive: 1 },
        enemyBag: getEnemyBagForStage(stage.stage),
        hideEnemyBench: false,
        onRun: () => {
          destroyBattle();
          renderStage();
          showToast('Returned to team setup.');
        },
        onFinish: (summary, actionsEl) => {
          if (summary.won) {
            const rec = advMgr.recordVictory(prof.id, stage.stage);
            if (rec.justCompletedAll) {
              showToast(`🏆 ${prof.name} beat all 100 stages! Golden crown badge unlocked!`);
              const titleEl = host.querySelector('.gba-result-title');
              const subEl = host.querySelector('.gba-result-sub');
              if (titleEl) titleEl.textContent = '100/100 CHAMPION!';
              if (subEl) subEl.textContent = 'Golden Crown Badge unlocked on your profile photo!';
            } else if (rec.isNewClear) {
              showToast(`Stage ${stage.stage} cleared! Stage ${Math.min(TOTAL_STAGES, stage.stage + 1)} unlocked.`);
            }
            if (stage.stage < TOTAL_STAGES) {
              const nextBtn = document.createElement('button');
              nextBtn.className = 'gba-res-btn is-primary';
              nextBtn.type = 'button';
              nextBtn.textContent = `STAGE ${stage.stage + 1} →`;
              nextBtn.addEventListener('click', () => openStage(stage.stage + 1));
              actionsEl.appendChild(nextBtn);
            }
            const mapBtn = document.createElement('button');
            mapBtn.className = 'gba-res-btn';
            mapBtn.type = 'button';
            mapBtn.textContent = 'WORLD MAP';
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

    function bindStageEvents(stage, draft) {
      const root = getRoot();
      const prof = profileMgr.getProfile();

      root.querySelector('#adv-back-map')?.addEventListener('click', () => backToMap(stage.stage));
      root.querySelector('#adv-prev-stage')?.addEventListener('click', () => openStage(stage.stage - 1));
      root.querySelector('#adv-next-stage-top')?.addEventListener('click', () => openStage(stage.stage + 1));

      root.querySelectorAll('[data-focus-picker]').forEach(btn => {
        btn.addEventListener('click', () => {
          const inp = root.querySelector('#adv-picker-search');
          if (inp) { inp.focus(); inp.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        });
      });

      root.querySelector('#adv-import-party')?.addEventListener('click', () => {
        const myIds = profileMgr.getParty(prof.id).slice(0, stage.size);
        if (!myIds.length) {
          showToast('Your main party is empty — pick Pokémon below.');
          return;
        }
        const myMega = profileMgr.getMegaFormId(prof.id);
        advMgr.setStageTeam(prof.id, stage.stage, myIds, myMega);
        renderStage();
        showToast(`Imported ${myIds.length} Pokémon from ${prof.name}’s party.`);
      });

      root.querySelector('#adv-clear-team')?.addEventListener('click', () => {
        advMgr.setStageTeam(prof.id, stage.stage, [], null);
        renderStage();
      });

      root.querySelectorAll('[data-adv-remove]').forEach(btn => {
        btn.addEventListener('click', () => {
          const next = draft.ids.slice();
          next.splice(Number(btn.dataset.advRemove), 1);
          advMgr.setStageTeam(prof.id, stage.stage, next, draft.megaFormId);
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
          renderStage();
        });
      });

      root.querySelectorAll('[data-adv-mega]').forEach(btn => {
        btn.addEventListener('click', () => {
          const fid = Number(btn.dataset.advMega);
          const nextMega = draft.megaFormId === fid ? null : fid;
          advMgr.setStageTeam(prof.id, stage.stage, draft.ids, nextMega);
          renderStage();
        });
      });

      root.querySelectorAll('[data-adv-add]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = Number(btn.dataset.advAdd);
          if (draft.ids.includes(id)) { showToast('Already in your stage party.'); return; }
          if (draft.ids.length >= stage.size) { showToast(`Stage ${stage.stage} allows ${stage.size} Pokémon — remove one first.`); return; }
          advMgr.setStageTeam(prof.id, stage.stage, [...draft.ids, id], draft.megaFormId);
          renderStage();
        });
      });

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
      root.querySelector('#adv-picker-type')?.addEventListener('change', (e) => { ui.pickerType = e.target.value; ui.pickerLimit = 32; renderStage(); });
      root.querySelector('#adv-picker-sort')?.addEventListener('change', (e) => { ui.pickerSort = e.target.value; ui.pickerLimit = 32; renderStage(); });
      root.querySelector('#adv-picker-more-btn')?.addEventListener('click', () => { ui.pickerLimit += 40; renderStage(); });
      root.querySelector('#adv-start-battle')?.addEventListener('click', () => launchInteractiveBattle(stage));
    }

    function render() {
      if (ui.screen === 'stage' && ui.selectedStage) renderStage();
      else renderMap();
    }

    function resetForProfile() {
      destroyBattle();
      ui.screen = 'map';
      ui.selectedStage = null;
      ui.lastScrollX = null;
    }

    return {
      render,
      pause: () => {},
      resetForProfile,
      getScreen: () => ui.screen
    };
  }

  window.DEX_ADVENTURE_UI = {
    create: createAdventureUI,
    CROWN_SVG
  };
})();
