/* ============================================================================
   DEXORA — Interactive GBA Pokémon FireRed / LeafGreen Battle Engine & Canvas
   - Authentic 240×160 logical pixel resolution (image-rendering: pixelated)
   - Real Gen III FireRed/LeafGreen pixel sprites (with Gen V / Gen IX / artwork fallback)
   - 4-move sets per Pokémon (physical/special split, STAB, coverage, priority, PP)
   - Real Level 50 battle math, Speed turn order, switching priority & AI opponent
   - Classic FRLG HUD, 2×2 FIGHT/POKéMON command box, move picker & green Party Screen
   - Classic GBA pixel-art move animations across all 18 types + 8-bit chiptune SFX
   ============================================================================ */

(function () {
  const { TYPE_COLORS, getTypeMultiplier, capitalize, escapeHtml } = window.DEX_CONST;

  const LOGICAL_W = 240;
  const LOGICAL_H = 160;
  const LEVEL = 50;

  // Authentic GBA FRLG type pill colors
  const GBA_TYPE_BG = {
    normal: '#A8A878', fire: '#F08030', water: '#6890F0', electric: '#F8D030',
    grass: '#78C850', ice: '#98D8D8', fighting: '#C03028', poison: '#A040A0',
    ground: '#E0C068', flying: '#A890F0', psychic: '#F85888', bug: '#A8B820',
    rock: '#B8A038', ghost: '#705898', dragon: '#7038F8', dark: '#705848',
    steel: '#B8B8D0', fairy: '#EE99AC'
  };

  // Rich move library with real power, accuracy, PP, category, priority, and pixel animation style
  const MOVE_POOL = {
    normal: {
      phys: [
        { name: 'BODY SLAM', power: 85, acc: 100, pp: 15, anim: 'slam' },
        { name: 'RETURN', power: 95, acc: 100, pp: 20, anim: 'slam' },
        { name: 'QUICK ATK', power: 40, acc: 100, pp: 30, anim: 'dash', prio: 1 },
        { name: 'EXTRM SPEED', power: 80, acc: 100, pp: 5, anim: 'dash', prio: 2 },
        { name: 'GIGA IMPACT', power: 130, acc: 90, pp: 5, anim: 'slam' },
        { name: 'SLASH', power: 70, acc: 100, pp: 20, anim: 'slash' }
      ],
      spec: [
        { name: 'HYPER BEAM', power: 130, acc: 90, pp: 5, anim: 'beam' },
        { name: 'HYPER VOICE', power: 90, acc: 100, pp: 10, anim: 'ring' },
        { name: 'SWIFT', power: 60, acc: 100, pp: 20, anim: 'shards' },
        { name: 'TRI ATTACK', power: 80, acc: 100, pp: 10, anim: 'orb' }
      ]
    },
    fire: {
      phys: [
        { name: 'FLARE BLITZ', power: 115, acc: 100, pp: 10, anim: 'fire' },
        { name: 'FIRE PUNCH', power: 75, acc: 100, pp: 15, anim: 'punch' },
        { name: 'FLAME WHEEL', power: 60, acc: 100, pp: 25, anim: 'fire' }
      ],
      spec: [
        { name: 'FLAMETHROW', power: 90, acc: 100, pp: 15, anim: 'fire' },
        { name: 'FIRE BLAST', power: 110, acc: 85, pp: 5, anim: 'fire' },
        { name: 'HEAT WAVE', power: 95, acc: 90, pp: 10, anim: 'fire' },
        { name: 'EMBER', power: 40, acc: 100, pp: 25, anim: 'fire' }
      ]
    },
    water: {
      phys: [
        { name: 'WATERFALL', power: 80, acc: 100, pp: 15, anim: 'water' },
        { name: 'AQUA TAIL', power: 90, acc: 90, pp: 10, anim: 'water' },
        { name: 'AQUA JET', power: 40, acc: 100, pp: 20, anim: 'dash', prio: 1 }
      ],
      spec: [
        { name: 'SURF', power: 90, acc: 100, pp: 15, anim: 'water' },
        { name: 'HYDRO PUMP', power: 110, acc: 80, pp: 5, anim: 'water' },
        { name: 'WATER PULSE', power: 60, acc: 100, pp: 20, anim: 'water' },
        { name: 'SCALD', power: 80, acc: 100, pp: 15, anim: 'water' }
      ]
    },
    electric: {
      phys: [
        { name: 'THUNDERPNCH', power: 75, acc: 100, pp: 15, anim: 'electric' },
        { name: 'VOLT TACKLE', power: 115, acc: 100, pp: 10, anim: 'electric' },
        { name: 'WILD CHARGE', power: 90, acc: 100, pp: 15, anim: 'electric' }
      ],
      spec: [
        { name: 'THUNDERBOLT', power: 90, acc: 100, pp: 15, anim: 'electric' },
        { name: 'THUNDER', power: 110, acc: 75, pp: 10, anim: 'electric' },
        { name: 'SHOCK WAVE', power: 60, acc: 100, pp: 20, anim: 'electric' },
        { name: 'DISCHARGE', power: 80, acc: 100, pp: 15, anim: 'electric' }
      ]
    },
    grass: {
      phys: [
        { name: 'LEAF BLADE', power: 90, acc: 100, pp: 15, anim: 'grass' },
        { name: 'WOOD HAMMER', power: 110, acc: 100, pp: 10, anim: 'slam' },
        { name: 'RAZOR LEAF', power: 55, acc: 95, pp: 25, anim: 'grass' }
      ],
      spec: [
        { name: 'ENERGY BALL', power: 90, acc: 100, pp: 10, anim: 'grass' },
        { name: 'GIGA DRAIN', power: 75, acc: 100, pp: 10, anim: 'grass', drain: 0.35 },
        { name: 'SOLAR BEAM', power: 115, acc: 95, pp: 10, anim: 'beam' },
        { name: 'MAGICALLEAF', power: 60, acc: 100, pp: 20, anim: 'grass' }
      ]
    },
    ice: {
      phys: [
        { name: 'ICE PUNCH', power: 75, acc: 100, pp: 15, anim: 'ice' },
        { name: 'ICICLE CRSH', power: 85, acc: 90, pp: 10, anim: 'ice' },
        { name: 'ICE SHARD', power: 40, acc: 100, pp: 30, anim: 'ice', prio: 1 }
      ],
      spec: [
        { name: 'ICE BEAM', power: 90, acc: 100, pp: 10, anim: 'ice' },
        { name: 'BLIZZARD', power: 110, acc: 75, pp: 5, anim: 'ice' },
        { name: 'FREEZE-DRY', power: 70, acc: 100, pp: 20, anim: 'ice' }
      ]
    },
    fighting: {
      phys: [
        { name: 'CLOSE CMBAT', power: 115, acc: 100, pp: 5, anim: 'punch' },
        { name: 'BRICK BREAK', power: 75, acc: 100, pp: 15, anim: 'punch' },
        { name: 'MACH PUNCH', power: 40, acc: 100, pp: 30, anim: 'punch', prio: 1 },
        { name: 'CROSS CHOP', power: 100, acc: 80, pp: 5, anim: 'slash' }
      ],
      spec: [
        { name: 'AURA SPHERE', power: 85, acc: 100, pp: 20, anim: 'orb' },
        { name: 'FOCUS BLAST', power: 115, acc: 75, pp: 5, anim: 'orb' },
        { name: 'VACUUM WAVE', power: 40, acc: 100, pp: 30, anim: 'dash', prio: 1 }
      ]
    },
    poison: {
      phys: [
        { name: 'POISON JAB', power: 80, acc: 100, pp: 20, anim: 'poison' },
        { name: 'GUNK SHOT', power: 110, acc: 80, pp: 5, anim: 'poison' }
      ],
      spec: [
        { name: 'SLUDGE BOMB', power: 90, acc: 100, pp: 10, anim: 'poison' },
        { name: 'SLUDGE WAVE', power: 95, acc: 100, pp: 10, anim: 'poison' }
      ]
    },
    ground: {
      phys: [
        { name: 'EARTHQUAKE', power: 100, acc: 100, pp: 10, anim: 'quake' },
        { name: 'DIG', power: 80, acc: 100, pp: 10, anim: 'quake' },
        { name: 'BULLDOZE', power: 60, acc: 100, pp: 20, anim: 'quake' }
      ],
      spec: [
        { name: 'EARTH POWER', power: 90, acc: 100, pp: 10, anim: 'quake' },
        { name: 'SCORCH SAND', power: 70, acc: 100, pp: 10, anim: 'quake' }
      ]
    },
    flying: {
      phys: [
        { name: 'BRAVE BIRD', power: 110, acc: 100, pp: 10, anim: 'flying' },
        { name: 'AERIAL ACE', power: 60, acc: 100, pp: 20, anim: 'slash' },
        { name: 'DRGN ASCENT', power: 115, acc: 100, pp: 5, anim: 'flying' },
        { name: 'DUAL WING', power: 80, acc: 90, pp: 10, anim: 'flying' }
      ],
      spec: [
        { name: 'AIR SLASH', power: 75, acc: 95, pp: 15, anim: 'flying' },
        { name: 'HURRICANE', power: 110, acc: 75, pp: 10, anim: 'flying' },
        { name: 'OBLVN WING', power: 80, acc: 100, pp: 10, anim: 'beam', drain: 0.35 }
      ]
    },
    psychic: {
      phys: [
        { name: 'ZEN HEADBUT', power: 80, acc: 90, pp: 15, anim: 'psychic' },
        { name: 'PSYCHO CUT', power: 70, acc: 100, pp: 20, anim: 'slash' }
      ],
      spec: [
        { name: 'PSYCHIC', power: 90, acc: 100, pp: 10, anim: 'psychic' },
        { name: 'PSYSHOCK', power: 80, acc: 100, pp: 10, anim: 'psychic' },
        { name: 'PSYSTRIKE', power: 100, acc: 100, pp: 10, anim: 'psychic' },
        { name: 'EXTRASNSORY', power: 80, acc: 100, pp: 20, anim: 'psychic' }
      ]
    },
    bug: {
      phys: [
        { name: 'X-SCISSOR', power: 80, acc: 100, pp: 15, anim: 'slash' },
        { name: 'MEGAHORN', power: 110, acc: 85, pp: 10, anim: 'bug' },
        { name: 'LEECH LIFE', power: 80, acc: 100, pp: 10, anim: 'bug', drain: 0.35 }
      ],
      spec: [
        { name: 'BUG BUZZ', power: 90, acc: 100, pp: 10, anim: 'bug' },
        { name: 'SIGNAL BEAM', power: 75, acc: 100, pp: 15, anim: 'beam' }
      ]
    },
    rock: {
      phys: [
        { name: 'ROCK SLIDE', power: 75, acc: 90, pp: 10, anim: 'rock' },
        { name: 'STONE EDGE', power: 100, acc: 80, pp: 5, anim: 'rock' },
        { name: 'ROCK TOMB', power: 60, acc: 95, pp: 15, anim: 'rock' }
      ],
      spec: [
        { name: 'POWER GEM', power: 80, acc: 100, pp: 20, anim: 'rock' },
        { name: 'ANCIENTPWR', power: 60, acc: 100, pp: 5, anim: 'rock' }
      ]
    },
    ghost: {
      phys: [
        { name: 'SHADOW CLAW', power: 70, acc: 100, pp: 15, anim: 'slash' },
        { name: 'PHANTM FRCE', power: 90, acc: 100, pp: 10, anim: 'ghost' },
        { name: 'SHADOW SNK', power: 40, acc: 100, pp: 30, anim: 'ghost', prio: 1 }
      ],
      spec: [
        { name: 'SHADOW BALL', power: 80, acc: 100, pp: 15, anim: 'ghost' },
        { name: 'HEX', power: 65, acc: 100, pp: 10, anim: 'ghost' }
      ]
    },
    dragon: {
      phys: [
        { name: 'DRAGON CLAW', power: 80, acc: 100, pp: 15, anim: 'dragon' },
        { name: 'OUTRAGE', power: 115, acc: 100, pp: 10, anim: 'dragon' },
        { name: 'DRAGON RUSH', power: 100, acc: 75, pp: 10, anim: 'dragon' }
      ],
      spec: [
        { name: 'DRGN PULSE', power: 85, acc: 100, pp: 10, anim: 'dragon' },
        { name: 'DRACO METER', power: 120, acc: 90, pp: 5, anim: 'dragon' },
        { name: 'SPACIAL RND', power: 100, acc: 95, pp: 5, anim: 'dragon' }
      ]
    },
    dark: {
      phys: [
        { name: 'CRUNCH', power: 80, acc: 100, pp: 15, anim: 'dark' },
        { name: 'NIGHT SLASH', power: 70, acc: 100, pp: 15, anim: 'slash' },
        { name: 'SUCKER PNCH', power: 70, acc: 100, pp: 5, anim: 'dark', prio: 1 }
      ],
      spec: [
        { name: 'DARK PULSE', power: 80, acc: 100, pp: 15, anim: 'dark' },
        { name: 'SNARL', power: 55, acc: 95, pp: 15, anim: 'dark' }
      ]
    },
    steel: {
      phys: [
        { name: 'IRON HEAD', power: 80, acc: 100, pp: 15, anim: 'steel' },
        { name: 'IRON TAIL', power: 100, acc: 75, pp: 15, anim: 'steel' },
        { name: 'BULLET PNCH', power: 40, acc: 100, pp: 30, anim: 'steel', prio: 1 }
      ],
      spec: [
        { name: 'FLASH CANON', power: 80, acc: 100, pp: 10, anim: 'steel' },
        { name: 'STEEL BEAM', power: 115, acc: 95, pp: 5, anim: 'beam' }
      ]
    },
    fairy: {
      phys: [
        { name: 'PLAY ROUGH', power: 90, acc: 90, pp: 10, anim: 'fairy' },
        { name: 'SPIRIT BRK', power: 75, acc: 100, pp: 15, anim: 'fairy' }
      ],
      spec: [
        { name: 'MOONBLAST', power: 95, acc: 100, pp: 15, anim: 'fairy' },
        { name: 'DAZZL GLEAM', power: 80, acc: 100, pp: 10, anim: 'fairy' }
      ]
    }
  };

  // Classic natural coverage pairings by primary type
  const COVERAGE_BY_TYPE = {
    normal: ['ground', 'dark', 'fighting', 'ice'],
    fire: ['ground', 'rock', 'dragon', 'electric'],
    water: ['ice', 'ground', 'dark', 'psychic'],
    electric: ['steel', 'ice', 'normal', 'flying'],
    grass: ['poison', 'ground', 'rock', 'fairy'],
    ice: ['water', 'ground', 'psychic', 'steel'],
    fighting: ['rock', 'dark', 'ice', 'steel'],
    poison: ['dark', 'ground', 'ghost', 'grass'],
    ground: ['rock', 'fire', 'steel', 'normal'],
    flying: ['fighting', 'electric', 'steel', 'normal'],
    psychic: ['ghost', 'fairy', 'electric', 'fighting'],
    bug: ['fighting', 'flying', 'ground', 'poison'],
    rock: ['ground', 'fire', 'fighting', 'normal'],
    ghost: ['poison', 'dark', 'electric', 'fairy'],
    dragon: ['fire', 'ground', 'steel', 'ice'],
    dark: ['fighting', 'ground', 'psychic', 'ice'],
    steel: ['ground', 'fighting', 'rock', 'electric'],
    fairy: ['psychic', 'fire', 'ghost', 'electric']
  };

  // Iconic signature movesets for beloved species (keeps every battle feeling authentic!)
  const SIGNATURE_MOVES = {
    25:  [{ name: 'THUNDERBOLT', type: 'electric', cat: 'spec', power: 90, acc: 100, pp: 15, anim: 'electric' }, { name: 'VOLT TACKLE', type: 'electric', cat: 'phys', power: 110, acc: 100, pp: 10, anim: 'electric' }, { name: 'IRON TAIL', type: 'steel', cat: 'phys', power: 95, acc: 80, pp: 15, anim: 'steel' }, { name: 'QUICK ATK', type: 'normal', cat: 'phys', power: 40, acc: 100, pp: 30, anim: 'dash', prio: 1 }],
    6:   [{ name: 'FLAMETHROW', type: 'fire', cat: 'spec', power: 90, acc: 100, pp: 15, anim: 'fire' }, { name: 'AIR SLASH', type: 'flying', cat: 'spec', power: 75, acc: 95, pp: 15, anim: 'flying' }, { name: 'DRAGON CLAW', type: 'dragon', cat: 'phys', power: 80, acc: 100, pp: 15, anim: 'dragon' }, { name: 'SOLAR BEAM', type: 'grass', cat: 'spec', power: 110, acc: 95, pp: 10, anim: 'beam' }],
    9:   [{ name: 'SURF', type: 'water', cat: 'spec', power: 90, acc: 100, pp: 15, anim: 'water' }, { name: 'ICE BEAM', type: 'ice', cat: 'spec', power: 90, acc: 100, pp: 10, anim: 'ice' }, { name: 'FLASH CANON', type: 'steel', cat: 'spec', power: 80, acc: 100, pp: 10, anim: 'steel' }, { name: 'DARK PULSE', type: 'dark', cat: 'spec', power: 80, acc: 100, pp: 15, anim: 'dark' }],
    3:   [{ name: 'ENERGY BALL', type: 'grass', cat: 'spec', power: 90, acc: 100, pp: 10, anim: 'grass' }, { name: 'SLUDGE BOMB', type: 'poison', cat: 'spec', power: 90, acc: 100, pp: 10, anim: 'poison' }, { name: 'EARTHQUAKE', type: 'ground', cat: 'phys', power: 100, acc: 100, pp: 10, anim: 'quake' }, { name: 'GIGA DRAIN', type: 'grass', cat: 'spec', power: 75, acc: 100, pp: 10, anim: 'grass', drain: 0.35 }],
    94:  [{ name: 'SHADOW BALL', type: 'ghost', cat: 'spec', power: 80, acc: 100, pp: 15, anim: 'ghost' }, { name: 'SLUDGE BOMB', type: 'poison', cat: 'spec', power: 90, acc: 100, pp: 10, anim: 'poison' }, { name: 'THUNDERBOLT', type: 'electric', cat: 'spec', power: 90, acc: 100, pp: 15, anim: 'electric' }, { name: 'DAZZL GLEAM', type: 'fairy', cat: 'spec', power: 80, acc: 100, pp: 10, anim: 'fairy' }],
    150: [{ name: 'PSYSTRIKE', type: 'psychic', cat: 'spec', power: 100, acc: 100, pp: 10, anim: 'psychic' }, { name: 'AURA SPHERE', type: 'fighting', cat: 'spec', power: 85, acc: 100, pp: 20, anim: 'orb' }, { name: 'SHADOW BALL', type: 'ghost', cat: 'spec', power: 80, acc: 100, pp: 15, anim: 'ghost' }, { name: 'ICE BEAM', type: 'ice', cat: 'spec', power: 90, acc: 100, pp: 10, anim: 'ice' }],
    384: [{ name: 'DRGN ASCENT', type: 'flying', cat: 'phys', power: 115, acc: 100, pp: 5, anim: 'flying' }, { name: 'OUTRAGE', type: 'dragon', cat: 'phys', power: 110, acc: 100, pp: 10, anim: 'dragon' }, { name: 'EARTHQUAKE', type: 'ground', cat: 'phys', power: 100, acc: 100, pp: 10, anim: 'quake' }, { name: 'EXTRM SPEED', type: 'normal', cat: 'phys', power: 80, acc: 100, pp: 5, anim: 'dash', prio: 2 }],
    445: [{ name: 'EARTHQUAKE', type: 'ground', cat: 'phys', power: 100, acc: 100, pp: 10, anim: 'quake' }, { name: 'DRAGON CLAW', type: 'dragon', cat: 'phys', power: 80, acc: 100, pp: 15, anim: 'dragon' }, { name: 'STONE EDGE', type: 'rock', cat: 'phys', power: 100, acc: 80, pp: 5, anim: 'rock' }, { name: 'IRON HEAD', type: 'steel', cat: 'phys', power: 80, acc: 100, pp: 15, anim: 'steel' }],
    448: [{ name: 'AURA SPHERE', type: 'fighting', cat: 'spec', power: 85, acc: 100, pp: 20, anim: 'orb' }, { name: 'FLASH CANON', type: 'steel', cat: 'spec', power: 80, acc: 100, pp: 10, anim: 'steel' }, { name: 'CLOSE CMBAT', type: 'fighting', cat: 'phys', power: 110, acc: 100, pp: 5, anim: 'punch' }, { name: 'EXTRM SPEED', type: 'normal', cat: 'phys', power: 80, acc: 100, pp: 5, anim: 'dash', prio: 2 }],
    483: [{ name: 'DRGN PULSE', type: 'dragon', cat: 'spec', power: 85, acc: 100, pp: 10, anim: 'dragon' }, { name: 'FLASH CANON', type: 'steel', cat: 'spec', power: 80, acc: 100, pp: 10, anim: 'steel' }, { name: 'EARTH POWER', type: 'ground', cat: 'spec', power: 90, acc: 100, pp: 10, anim: 'quake' }, { name: 'THUNDERBOLT', type: 'electric', cat: 'spec', power: 90, acc: 100, pp: 15, anim: 'electric' }],
    493: [{ name: 'HYPER VOICE', type: 'normal', cat: 'spec', power: 95, acc: 100, pp: 10, anim: 'ring' }, { name: 'EXTRM SPEED', type: 'normal', cat: 'phys', power: 80, acc: 100, pp: 5, anim: 'dash', prio: 2 }, { name: 'SHADOW BALL', type: 'ghost', cat: 'spec', power: 80, acc: 100, pp: 15, anim: 'ghost' }, { name: 'EARTHQUAKE', type: 'ground', cat: 'phys', power: 100, acc: 100, pp: 10, anim: 'quake' }],
    718: [{ name: 'EARTH POWER', type: 'ground', cat: 'spec', power: 90, acc: 100, pp: 10, anim: 'quake' }, { name: 'DRACO METER', type: 'dragon', cat: 'spec', power: 115, acc: 90, pp: 5, anim: 'dragon' }, { name: 'EXTRM SPEED', type: 'normal', cat: 'phys', power: 80, acc: 100, pp: 5, anim: 'dash', prio: 2 }, { name: 'STONE EDGE', type: 'rock', cat: 'phys', power: 100, acc: 80, pp: 5, anim: 'rock' }],
    890: [{ name: 'DRACO METER', type: 'dragon', cat: 'spec', power: 115, acc: 90, pp: 5, anim: 'dragon' }, { name: 'SLUDGE WAVE', type: 'poison', cat: 'spec', power: 95, acc: 100, pp: 10, anim: 'poison' }, { name: 'FLAMETHROW', type: 'fire', cat: 'spec', power: 90, acc: 100, pp: 15, anim: 'fire' }, { name: 'DRGN PULSE', type: 'dragon', cat: 'spec', power: 85, acc: 100, pp: 10, anim: 'dragon' }]
  };

  function buildMoveset(poke) {
    const baseId = Number(poke.baseId || poke.id);
    if (SIGNATURE_MOVES[baseId]) {
      return SIGNATURE_MOVES[baseId].map(m => ({ ...m, curPp: m.pp }));
    }
    const isPhys = poke.s[1] >= poke.s[3];
    const primaryCat = isPhys ? 'phys' : 'spec';
    const altCat = isPhys ? 'spec' : 'phys';
    const bst = poke.s[0] + poke.s[1] + poke.s[2] + poke.s[3] + poke.s[4] + poke.s[5];
    const isEarly = bst < 360;

    const chosen = [];
    const usedNames = new Set();
    const pick = (type, cat, preferLow = false) => {
      const bank = (MOVE_POOL[type] && MOVE_POOL[type][cat]) || (MOVE_POOL[type] && MOVE_POOL[type][altCat]) || MOVE_POOL.normal[cat];
      if (!bank || !bank.length) return null;
      const sorted = bank.slice().sort((a, b) => preferLow ? a.power - b.power : Math.abs(b.power - (isEarly ? 60 : 90)) - Math.abs(a.power - (isEarly ? 60 : 90)));
      // Choose first unused near ideal power
      let picked = bank.find(m => !usedNames.has(m.name) && (isEarly ? m.power <= 80 : m.power >= 75));
      if (!picked) picked = sorted.find(m => !usedNames.has(m.name));
      if (!picked) return null;
      usedNames.add(picked.name);
      return {
        ...picked,
        type,
        cat: (MOVE_POOL[type] && MOVE_POOL[type][cat] && MOVE_POOL[type][cat].includes(picked)) ? cat : altCat,
        curPp: picked.pp
      };
    };

    // 1. Primary STAB
    const m1 = pick(poke.t[0], primaryCat);
    if (m1) chosen.push(m1);

    // 2. Secondary STAB (or alternative primary move)
    if (poke.t[1]) {
      const m2 = pick(poke.t[1], primaryCat);
      if (m2) chosen.push(m2);
    } else {
      const m2 = pick(poke.t[0], altCat, true) || pick(poke.t[0], primaryCat, true);
      if (m2) chosen.push(m2);
    }

    // 3 & 4. Coverage moves tailored to the Pokémon's primary type
    const covTypes = (COVERAGE_BY_TYPE[poke.t[0]] || ['normal', 'ground', 'dark', 'ice']).filter(t => !poke.t.includes(t));
    for (const ct of covTypes) {
      if (chosen.length >= 4) break;
      const mv = pick(ct, primaryCat);
      if (mv) chosen.push(mv);
    }

    // Guarantee 4 moves
    while (chosen.length < 4) {
      const mv = pick('normal', primaryCat) || { name: 'TACKLE', type: 'normal', cat: 'phys', power: 50, acc: 100, pp: 35, anim: 'slam', curPp: 35 };
      if (!usedNames.has(mv.name)) {
        usedNames.add(mv.name);
        chosen.push(mv);
      } else {
        chosen.push({ name: 'SWIFT', type: 'normal', cat: 'spec', power: 60, acc: 100, pp: 20, anim: 'shards', curPp: 20 });
      }
    }
    return chosen.slice(0, 4);
  }

  function calcStat(base, isHp) {
    if (isHp) return Math.floor(((2 * base + 31) * LEVEL) / 100) + LEVEL + 10;
    return Math.floor(((2 * base + 31) * LEVEL) / 100) + 5;
  }

  function makeFighter(poke) {
    const maxHp = calcStat(poke.s[0], true);
    return {
      p: poke,
      baseId: Number(poke.baseId || poke.id),
      artId: Number(poke.artId || poke.id),
      name: poke.n.toUpperCase().slice(0, 12),
      fullName: poke.n,
      types: poke.t.slice(),
      isMega: !!poke.isMega,
      level: LEVEL,
      maxHp,
      hp: maxHp,
      atk: calcStat(poke.s[1], false),
      def: calcStat(poke.s[2], false),
      spa: calcStat(poke.s[3], false),
      spd: calcStat(poke.s[4], false),
      spe: calcStat(poke.s[5], false),
      fainted: false,
      kos: 0,
      revealed: true,
      moves: buildMoveset(poke)
    };
  }

  function computeDamage(attacker, defender, move, allowCrit = true, rng = Math.random) {
    const mult = getTypeMultiplier(move.type, defender.types);
    if (mult === 0) return { dmg: 0, mult: 0, crit: false, miss: false };
    const acc = move.acc == null ? 100 : move.acc;
    if (rng() * 100 > acc) return { dmg: 0, mult, crit: false, miss: true };

    const isPhys = move.cat === 'phys';
    const atkStat = isPhys ? attacker.atk : attacker.spa;
    const defStat = isPhys ? defender.def : defender.spd;
    const stab = attacker.types.includes(move.type) ? 1.5 : 1.0;
    const crit = allowCrit && rng() < 0.0625;
    const critMult = crit ? 1.5 : 1.0;
    const roll = 0.85 + rng() * 0.15;
    const raw = (((2 * LEVEL / 5 + 2) * move.power * (atkStat / Math.max(1, defStat))) / 50 + 2) * stab * mult * critMult * roll;
    return {
      dmg: Math.max(1, Math.round(raw)),
      mult,
      crit,
      miss: false
    };
  }

  function chooseEnemyMove(enemy, player, smart = false) {
    const usable = enemy.moves.filter(m => m.curPp > 0);
    if (!usable.length) return { name: 'STRUGGLE', type: 'normal', cat: 'phys', power: 50, acc: 100, pp: 1, curPp: 1, anim: 'slam' };
    let best = usable[0];
    let bestScore = -1;
    for (const m of usable) {
      const mult = getTypeMultiplier(m.type, player.types);
      const isPhys = m.cat === 'phys';
      const ratio = (isPhys ? enemy.atk : enemy.spa) / Math.max(1, isPhys ? player.def : player.spd);
      const stab = enemy.types.includes(m.type) ? 1.5 : 1;
      let sc = m.power * stab * mult * ratio * ((m.acc || 100) / 100);
      if (smart && mult >= 2) sc *= 1.18;
      // Favor KO-finishing priority moves!
      if (m.prio && mult > 0 && player.hp <= player.maxHp * (smart ? 0.36 : 0.3)) sc *= smart ? 1.55 : 1.35;
      // Tiny variation so AI feels alive (much tighter when smart!)
      sc *= smart ? (0.985 + Math.random() * 0.03) : (0.94 + Math.random() * 0.12);
      if (sc > bestScore) { bestScore = sc; best = m; }
    }
    return best;
  }

  // Pixel-art sprite cache with authentic Gen III FireRed/LeafGreen priority
  const IMG_CACHE = new Map();
  function candidateSpriteUrls(poke, isBack) {
    const baseId = Number(poke.baseId || poke.id);
    const urls = [];
    if (poke.isMega) {
      // Official artwork pixelated cleanly works for all Mega forms (incl. Z-A forms!)
      urls.push(`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${poke.artId || poke.id}.png`);
    }
    if (isBack) {
      urls.push(`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-iii/firered-leafgreen/back/${baseId}.png`);
      urls.push(`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/back/${baseId}.png`);
      urls.push(`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/back/${baseId}.png`);
    } else {
      urls.push(`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-iii/firered-leafgreen/${baseId}.png`);
      urls.push(`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/${baseId}.png`);
      urls.push(`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${baseId}.png`);
    }
    urls.push(`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${baseId}.png`);
    return urls;
  }

  function loadBestSprite(poke, isBack) {
    const key = `${isBack ? 'B' : 'F'}_${poke.isMega ? poke.artId : poke.baseId}`;
    if (IMG_CACHE.has(key)) return IMG_CACHE.get(key);
    const entry = { img: null, ready: false, isGen3: false };
    IMG_CACHE.set(key, entry);
    const urls = candidateSpriteUrls(poke, isBack);
    let idx = 0;
    const tryNext = () => {
      if (idx >= urls.length) return;
      const url = urls[idx++];
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = () => {
        entry.img = im;
        entry.ready = true;
        entry.isArt = url.includes('official-artwork');
      };
      im.onerror = tryNext;
      im.src = url;
    };
    tryNext();
    return entry;
  }

  function miniIconUrl(fighter) {
    return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${fighter.baseId}.png`;
  }

  // Authentic 8-bit GBA Chiptune SFX via Web Audio API
  class ChiptuneSfx {
    constructor() {
      this.enabled = true;
      this.ctx = null;
    }
    _ctx() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') {
        try { this.ctx.resume(); } catch {}
      }
      return this.ctx;
    }
    _tone(type, f1, f2, dur, vol = 0.06, delay = 0) {
      const ctx = this._ctx();
      if (!ctx) return;
      const t = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f1, t);
      if (f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + dur);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }
    _noise(dur, vol = 0.055, delay = 0) {
      const ctx = this._ctx();
      if (!ctx) return;
      const t = ctx.currentTime + delay;
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(g);
      g.connect(ctx.destination);
      src.start(t);
    }
    cursor() { this._tone('square', 1120, 1280, 0.045, 0.032); }
    select() { this._tone('square', 880, 1320, 0.075, 0.04); }
    cancel() { this._tone('square', 520, 340, 0.06, 0.035); }
    ballPop() {
      this._tone('triangle', 340, 680, 0.08, 0.06);
      this._noise(0.11, 0.05, 0.05);
      this._tone('square', 780, 1080, 0.09, 0.03, 0.07);
    }
    hit(mult = 1) {
      if (mult >= 2) {
        this._noise(0.16, 0.085);
        this._tone('square', 320, 140, 0.14, 0.06);
        this._tone('triangle', 640, 260, 0.18, 0.05, 0.04);
      } else if (mult <= 0.5 && mult > 0) {
        this._noise(0.09, 0.04);
        this._tone('triangle', 170, 95, 0.14, 0.06);
      } else {
        this._noise(0.12, 0.065);
        this._tone('square', 220, 105, 0.12, 0.05);
      }
    }
    moveCast(type) {
      if (type === 'electric') { this._noise(0.18, 0.06); this._tone('sawtooth', 980, 260, 0.18, 0.045); }
      else if (type === 'fire') { this._noise(0.28, 0.065); this._tone('sawtooth', 240, 90, 0.25, 0.035); }
      else if (type === 'water' || type === 'ice') { this._noise(0.22, 0.05); this._tone('sine', 760, 420, 0.22, 0.045); }
      else if (type === 'psychic' || type === 'ghost' || type === 'fairy') { this._tone('triangle', 440, 880, 0.16, 0.045); this._tone('triangle', 880, 520, 0.16, 0.04, 0.12); }
      else { this._tone('square', 420, 210, 0.12, 0.04); }
    }
    faint() {
      this._tone('square', 440, 110, 0.36, 0.055);
      this._noise(0.14, 0.04, 0.28);
    }
    victory() {
      [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((n, i) => {
        this._tone('square', n, n, i === 5 ? 0.38 : 0.11, 0.04, i * 0.11);
      });
    }
    defeat() {
      [392, 349.23, 329.63, 261.63].forEach((n, i) => {
        this._tone('triangle', n, n * 0.96, 0.18, 0.05, i * 0.16);
      });
    }
    heal() {
      [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => {
        this._tone('triangle', n, n * 1.01, 0.12, 0.055, i * 0.075);
      });
    }
  }

  // Authentic GBA FireRed / LeafGreen Battle Bag items
  const BAG_ITEMS = [
    { id: 'potion', name: 'POTION', short: 'POT', heal: 20, revive: false, desc: 'Restores 20 HP to one Pokémon.', color: '#8B6FD9', cap: '#4B3798' },
    { id: 'super',  name: 'SUPER POTION', short: 'S.POT', heal: 50, revive: false, desc: 'Restores 50 HP to one Pokémon.', color: '#E06050', cap: '#982C22' },
    { id: 'hyper',  name: 'HYPER POTION', short: 'H.POT', heal: 200, revive: false, desc: 'Restores 200 HP to one Pokémon.', color: '#EC68A8', cap: '#9C2862' },
    { id: 'revive', name: 'REVIVE', short: 'REV', heal: 0, revive: true, desc: 'Revives a fainted Pokémon to half HP.', color: '#F5C030', cap: '#B87800' }
  ];
  const BAG_ITEM_MAP = Object.fromEntries(BAG_ITEMS.map(it => [it.id, it]));
  const DEFAULT_PLAYER_BAG = { potion: 3, super: 2, hyper: 1, revive: 1 };
  const DEFAULT_ENEMY_BAG  = { potion: 2, super: 1, hyper: 0, revive: 0 };

  function normalizeBag(raw, fallback) {
    const src = raw && typeof raw === 'object' ? raw : fallback;
    const out = {};
    for (const it of BAG_ITEMS) {
      const val = Number(src[it.id]);
      out[it.id] = Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
    }
    return out;
  }

  function formatBagSummary(bag) {
    const parts = [];
    for (const it of BAG_ITEMS) {
      if ((bag[it.id] || 0) > 0) parts.push(`${bag[it.id]}× ${it.short}`);
    }
    return parts.length ? parts.join(' · ') : 'NONE';
  }

  // Paint crisp pixel-art FireRed/LeafGreen battle backgrounds onto a 240×160 canvas
  const BG_PALETTES = {
    stadium:    { sky1: '#78C8F0', sky2: '#B8E8F8', sky3: '#E8F8D8', far: '#78C070', mid: '#58A850', ground: '#A8D878', pad1: '#D8E898', pad2: '#70B858', edge: '#488840' },
    meadow:     { sky1: '#78C8F0', sky2: '#B8E8F8', sky3: '#E8F8D8', far: '#68B868', mid: '#489848', ground: '#98D070', pad1: '#C8E088', pad2: '#60A850', edge: '#387838' },
    canyon:     { sky1: '#E89858', sky2: '#F8C888', sky3: '#F8E8C0', far: '#B87848', mid: '#985838', ground: '#E0B878', pad1: '#F0D098', pad2: '#C89050', edge: '#885830' },
    coast:      { sky1: '#58B0F0', sky2: '#98D8F8', sky3: '#E0F8FF', far: '#3888D0', mid: '#48A0E0', ground: '#F0E0A8', pad1: '#F8F0C8', pad2: '#D8C080', edge: '#988050' },
    mistwood:   { sky1: '#383060', sky2: '#584888', sky3: '#8878B8', far: '#403868', mid: '#302850', ground: '#585080', pad1: '#7870A8', pad2: '#484068', edge: '#282040' },
    night:      { sky1: '#182040', sky2: '#283860', sky3: '#485880', far: '#202848', mid: '#182038', ground: '#404868', pad1: '#607090', pad2: '#303850', edge: '#182030' },
    frostbite:  { sky1: '#78C0E0', sky2: '#B8E8F8', sky3: '#F0F8FF', far: '#88C8E0', mid: '#60A8C8', ground: '#D0F0F8', pad1: '#F0F8FF', pad2: '#98D8E8', edge: '#5088A8' },
    glacier:    { sky1: '#68B0D8', sky2: '#A8D8F0', sky3: '#E8F8FF', far: '#78B8D8', mid: '#5898C0', ground: '#C8E8F8', pad1: '#F0F8FF', pad2: '#88C8E0', edge: '#487898' },
    caldera:    { sky1: '#582020', sky2: '#983828', sky3: '#D86838', far: '#682820', mid: '#481818', ground: '#783828', pad1: '#A85838', pad2: '#582820', edge: '#301010' },
    volcano:    { sky1: '#501818', sky2: '#903020', sky3: '#E06830', far: '#602018', mid: '#401818', ground: '#703020', pad1: '#984830', pad2: '#502018', edge: '#281010' },
    stormspire: { sky1: '#384878', sky2: '#6878A8', sky3: '#C8D0E8', far: '#586890', mid: '#485880', ground: '#8898B8', pad1: '#C0C8D8', pad2: '#687898', edge: '#384868' },
    sky:        { sky1: '#4890E8', sky2: '#88C0F8', sky3: '#E8F0FF', far: '#FFFFFF', mid: '#D0E0F8', ground: '#B0C8E8', pad1: '#F8F8FF', pad2: '#90B0D8', edge: '#5878A8' },
    astral:     { sky1: '#281848', sky2: '#583088', sky3: '#9868C8', far: '#402068', mid: '#301850', ground: '#604088', pad1: '#8868B8', pad2: '#483068', edge: '#281840' },
    circuit:    { sky1: '#482830', sky2: '#883838', sky3: '#E8A878', far: '#683030', mid: '#502020', ground: '#C85040', pad1: '#F0D098', pad2: '#983830', edge: '#581818' },
    summit:     { sky1: '#382850', sky2: '#885878', sky3: '#F8D888', far: '#684860', mid: '#503848', ground: '#D8B860', pad1: '#FFF0B0', pad2: '#B08830', edge: '#705018' },
    e_ember:    { sky1: '#280808', sky2: '#681810', sky3: '#C04818', far: '#381010', mid: '#240808', ground: '#582018', pad1: '#983828', pad2: '#481810', edge: '#1C0808' },
    e_abyss:    { sky1: '#040C20', sky2: '#0C2444', sky3: '#184870', far: '#081830', mid: '#041024', ground: '#143050', pad1: '#285880', pad2: '#0C2038', edge: '#040C1C' },
    e_iron:     { sky1: '#181C24', sky2: '#38404C', sky3: '#707884', far: '#282C36', mid: '#1C2028', ground: '#484E58', pad1: '#848C98', pad2: '#383E48', edge: '#181C22' },
    e_dusk:     { sky1: '#14081E', sky2: '#3C1438', sky3: '#882848', far: '#220C28', mid: '#14081C', ground: '#341428', pad1: '#682840', pad2: '#281020', edge: '#100412' },
    e_glacier:  { sky1: '#0C2438', sky2: '#205078', sky3: '#78C8F0', far: '#183C58', mid: '#10283E', ground: '#6098B8', pad1: '#C8ECFF', pad2: '#386C8C', edge: '#143048' },
    e_tempest:  { sky1: '#141838', sky2: '#2C3468', sky3: '#8868C8', far: '#1C2048', mid: '#121634', ground: '#3C3864', pad1: '#7868A8', pad2: '#2A284C', edge: '#101028' },
    e_prism:    { sky1: '#1E1038', sky2: '#502878', sky3: '#D868B8', far: '#341850', mid: '#221038', ground: '#502C68', pad1: '#C078D8', pad2: '#3C2050', edge: '#180C28' },
    e_void:     { sky1: '#06040C', sky2: '#180E28', sky3: '#381C58', far: '#0C0818', mid: '#060410', ground: '#1E1430', pad1: '#483068', pad2: '#181028', edge: '#06040C' },
    e_solar:    { sky1: '#381008', sky2: '#882810', sky3: '#F8A028', far: '#581C10', mid: '#381008', ground: '#884018', pad1: '#F8D060', pad2: '#A05018', edge: '#381408' },
    e_zenith:   { sky1: '#18040C', sky2: '#481024', sky3: '#F8C040', far: '#2C0C1C', mid: '#1C0812', ground: '#442028', pad1: '#FFE078', pad2: '#983028', edge: '#240810' }
  };

  function drawPixelEllipse(ctx, cx, cy, rx, ry, color) {
    ctx.fillStyle = color;
    for (let y = -ry; y <= ry; y++) {
      const span = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))));
      ctx.fillRect(Math.round(cx - span), Math.round(cy + y), span * 2, 1);
    }
  }

  const RANDOM_PARTY_BGS = [
    'meadow', 'canyon', 'coast', 'mistwood', 'frostbite',
    'caldera', 'stormspire', 'astral', 'circuit', 'summit'
  ];

  function pickRandomBg() {
    return RANDOM_PARTY_BGS[Math.floor(Math.random() * RANDOM_PARTY_BGS.length)];
  }

  function paintBattleBackground(ctx, bgId) {
    const pal = BG_PALETTES[bgId] || BG_PALETTES.meadow;
    // Striped GBA sky bands (authentic dither feel)
    ctx.fillStyle = pal.sky1; ctx.fillRect(0, 0, LOGICAL_W, 24);
    ctx.fillStyle = pal.sky2; ctx.fillRect(0, 24, LOGICAL_W, 22);
    ctx.fillStyle = pal.sky3; ctx.fillRect(0, 46, LOGICAL_W, 28);

    // Checkerboard dither transitions
    ctx.fillStyle = pal.sky2;
    for (let x = 0; x < LOGICAL_W; x += 2) ctx.fillRect(x, 22, 1, 2);
    ctx.fillStyle = pal.sky3;
    for (let x = 0; x < LOGICAL_W; x += 2) ctx.fillRect(x, 44, 1, 2);

    // Sky accents per biome
    if (['mistwood', 'night', 'astral', 'summit', 'e_dusk', 'e_void', 'e_prism', 'e_zenith'].includes(bgId)) {
      ctx.fillStyle = bgId === 'e_dusk' ? '#FCA5A5' : '#FFF8C8';
      for (let i = 0; i < 16; i++) {
        const sx = (i * 43 + 11) % LOGICAL_W;
        const sy = 5 + ((i * 17) % 34);
        ctx.fillRect(sx, sy, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
      }
      // Moon / Eclipse
      if (['mistwood', 'night', 'e_dusk'].includes(bgId)) {
        drawPixelEllipse(ctx, 46, 20, 9, 9, bgId === 'e_dusk' ? '#EF4444' : '#FEF3C7');
        if (bgId === 'e_dusk') drawPixelEllipse(ctx, 46, 20, 6, 6, '#14081E');
      }
    } else if (bgId === 'e_abyss') {
      // Diagonal underwater light shafts
      ctx.fillStyle = 'rgba(125, 211, 252, 0.14)';
      for (let i = 0; i < 5; i++) {
        const rx = 20 + i * 48;
        ctx.fillRect(rx, 0, 12, 74);
        ctx.fillRect(rx + 6, 18, 12, 56);
      }
    } else if (['stormspire', 'sky', 'e_tempest'].includes(bgId)) {
      // Layered pixel cloudbanks
      for (let i = 0; i < 5; i++) {
        const cx = 24 + i * 50;
        const cy = 20 + (i % 2) * 10;
        ctx.fillStyle = bgId === 'e_tempest' ? '#4C4A88' : '#FFFFFF';
        ctx.fillRect(cx - 14, cy, 28, 7);
        ctx.fillRect(cx - 9, cy - 5, 18, 6);
      }
    }

    // Horizon silhouettes tailored to each world!
    if (bgId === 'canyon') {
      // Stepped brown sandstone mesas
      ctx.fillStyle = pal.far;
      ctx.fillRect(0, 48, 52, 26); ctx.fillRect(6, 40, 38, 10);
      ctx.fillRect(78, 52, 62, 22); ctx.fillRect(90, 43, 36, 10);
      ctx.fillRect(164, 46, 76, 28); ctx.fillRect(178, 36, 46, 12);
      ctx.fillStyle = pal.mid;
      for (let x = 0; x < LOGICAL_W; x += 24) {
        const h = 10 + ((x * 7) % 9);
        ctx.fillRect(x, 72 - h, 20, h + 4);
        ctx.fillRect(x + 3, 68 - h, 14, 5);
      }
      // Subtle cactus silhouettes
      ctx.fillStyle = '#5B6B2E';
      [26, 118].forEach(cx => {
        ctx.fillRect(cx, 56, 3, 18);
        ctx.fillRect(cx - 3, 61, 3, 2); ctx.fillRect(cx - 3, 58, 2, 4);
        ctx.fillRect(cx + 3, 63, 3, 2); ctx.fillRect(cx + 4, 60, 2, 4);
      });
    } else if (bgId === 'coast') {
      // Wide sunlit ocean strip with shimmering wave crests!
      ctx.fillStyle = '#2578C4'; ctx.fillRect(0, 46, LOGICAL_W, 12);
      ctx.fillStyle = '#3898E0'; ctx.fillRect(0, 58, LOGICAL_W, 10);
      ctx.fillStyle = '#70C8F8'; ctx.fillRect(0, 68, LOGICAL_W, 6);
      ctx.fillStyle = '#FFFFFF';
      for (let i = 0; i < 12; i++) {
        ctx.fillRect((i * 23 + 4) % LOGICAL_W, 50 + (i % 3) * 7, 8 + (i % 2) * 4, 1);
      }
      // Distant beach island + tiny palm silhouette
      ctx.fillStyle = '#C8A868'; ctx.fillRect(16, 45, 28, 3);
      ctx.fillStyle = '#805028'; ctx.fillRect(28, 33, 2, 12);
      ctx.fillStyle = '#2E8A3C';
      ctx.fillRect(22, 31, 14, 3); ctx.fillRect(25, 29, 8, 2);
      // Wet sand shoreline band
      ctx.fillStyle = '#D8B878'; ctx.fillRect(0, 74, LOGICAL_W, 4);
    } else if (['frostbite', 'glacier', 'e_glacier'].includes(bgId)) {
      // Jagged snow-capped alpine peaks
      for (let i = 0; i < 7; i++) {
        const px = i * 38;
        ctx.fillStyle = pal.far;
        ctx.fillRect(px, 60, 38, 16);
        ctx.fillRect(px + 6, 50, 26, 12);
        ctx.fillRect(px + 12, 41, 14, 10);
        ctx.fillRect(px + 16, 34, 6, 8);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(px + 16, 34, 6, 6);
        ctx.fillRect(px + 12, 40, 14, 4);
      }
      ctx.fillStyle = pal.mid;
      for (let x = 0; x < LOGICAL_W; x += 10) {
        const h = 5 + ((x * 3) % 7);
        ctx.fillRect(x, 72 - h, 8, h + 4);
      }
    } else if (['caldera', 'volcano', 'e_ember', 'e_solar'].includes(bgId)) {
      // Smoking volcanic peaks + glowing lava horizon rim
      for (let i = 0; i < 4; i++) {
        const vx = 18 + i * 62;
        ctx.fillStyle = pal.far;
        ctx.fillRect(vx - 26, 56, 52, 20);
        ctx.fillRect(vx - 18, 46, 36, 12);
        ctx.fillRect(vx - 10, 38, 20, 9);
        ctx.fillStyle = '#F97316';
        ctx.fillRect(vx - 6, 37, 12, 3);
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(vx - 3, 37, 6, 2);
      }
      ctx.fillStyle = '#EA580C';
      ctx.fillRect(0, 71, LOGICAL_W, 3);
    } else if (['circuit', 'e_iron'].includes(bgId)) {
      // Grand colosseum wall + fluttering banners
      ctx.fillStyle = pal.far; ctx.fillRect(0, 44, LOGICAL_W, 30);
      ctx.fillStyle = pal.sky3;
      for (let x = 8; x < LOGICAL_W; x += 22) {
        ctx.fillRect(x, 50, 12, 16);
      }
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(0, 42, LOGICAL_W, 3);
      for (let x = 18; x < LOGICAL_W; x += 44) {
        ctx.fillStyle = bgId === 'e_iron' ? '#F97316' : '#EF4444';
        ctx.fillRect(x, 46, 8, 12);
        ctx.fillStyle = '#FEF08A';
        ctx.fillRect(x + 2, 48, 4, 4);
      }
    } else if (['astral', 'e_prism', 'e_void', 'summit', 'e_zenith'].includes(bgId)) {
      // Temple / crystal spires + regal silhouette peaks
      ctx.fillStyle = pal.far;
      for (let x = 0; x < LOGICAL_W; x += 12) {
        const h = 10 + Math.round(Math.sin(x * 0.06) * 7 + Math.cos(x * 0.13) * 5);
        ctx.fillRect(x, 66 - h, 12, h + 10);
      }
      const spireColor = ['summit', 'e_zenith'].includes(bgId) ? '#FDE047' : (bgId === 'e_prism' ? '#F0ABFC' : '#C4B5FD');
      [34, 96, 152, 206].forEach((sx, i) => {
        ctx.fillStyle = pal.mid;
        ctx.fillRect(sx - 4, 44 - (i % 2) * 8, 8, 30 + (i % 2) * 8);
        ctx.fillStyle = spireColor;
        ctx.fillRect(sx - 2, 40 - (i % 2) * 8, 4, 5);
      });
    } else {
      // Classic FRLG rolling green hills / mistwood treeline
      ctx.fillStyle = pal.far;
      for (let x = 0; x < LOGICAL_W; x += 8) {
        const h = 10 + Math.round(Math.sin(x * 0.05) * 6 + Math.cos(x * 0.11) * 4);
        ctx.fillRect(x, 66 - h, 8, h + 10);
      }
      ctx.fillStyle = pal.mid;
      for (let x = 0; x < LOGICAL_W; x += 6) {
        const h = 6 + Math.round(Math.abs(Math.sin(x * 0.14)) * 7);
        ctx.fillRect(x, 72 - h, 6, h + 8);
      }
    }

    // Ground plane
    ctx.fillStyle = pal.ground;
    ctx.fillRect(0, 74, LOGICAL_W, LOGICAL_H - 74);

    // Biome-specific ground details
    if (['caldera', 'volcano', 'e_ember', 'e_solar'].includes(bgId)) {
      ctx.fillStyle = '#F97316';
      for (let i = 0; i < 10; i++) {
        const lx = (i * 41 + 9) % LOGICAL_W;
        const ly = 82 + ((i * 23) % 38);
        ctx.fillRect(lx, ly, 7, 1);
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(lx + 2, ly, 3, 1);
        ctx.fillStyle = '#F97316';
      }
    } else if (['meadow', 'stadium'].includes(bgId)) {
      ctx.fillStyle = pal.edge;
      for (let i = 0; i < 24; i++) {
        const gx = (i * 37) % LOGICAL_W;
        const gy = 80 + ((i * 19) % 44);
        ctx.fillRect(gx, gy, 5, 1);
        if (i % 3 === 0) ctx.fillRect(gx + 2, gy - 1, 2, 1);
      }
      // Tiny meadow wildflowers
      for (let i = 0; i < 8; i++) {
        const fx = (i * 53 + 14) % LOGICAL_W;
        const fy = 84 + ((i * 17) % 34);
        ctx.fillStyle = i % 2 === 0 ? '#FEF08A' : '#FCA5A5';
        ctx.fillRect(fx, fy, 2, 2);
      }
    } else if (bgId === 'e_abyss') {
      // Rising pixel bubbles
      ctx.fillStyle = '#BAE6FD';
      for (let i = 0; i < 12; i++) {
        const bx = (i * 29 + 7) % LOGICAL_W;
        const by = 80 + ((i * 19) % 46);
        ctx.fillRect(bx, by, 2, 2);
      }
    } else {
      ctx.fillStyle = pal.edge;
      for (let i = 0; i < 24; i++) {
        const gx = (i * 37) % LOGICAL_W;
        const gy = 80 + ((i * 19) % 44);
        ctx.fillRect(gx, gy, 5, 1);
        if (i % 3 === 0) ctx.fillRect(gx + 2, gy - 1, 2, 1);
      }
    }

    // Enemy circular battle base (top-right, classic FRLG!)
    drawPixelEllipse(ctx, 174, 72, 46, 12, pal.edge);
    drawPixelEllipse(ctx, 174, 70, 44, 10, pal.pad2);
    drawPixelEllipse(ctx, 174, 68, 38, 7, pal.pad1);

    // Player circular battle base (bottom-left, classic FRLG!)
    drawPixelEllipse(ctx, 64, 114, 58, 14, pal.edge);
    drawPixelEllipse(ctx, 64, 111, 56, 12, pal.pad2);
    drawPixelEllipse(ctx, 64, 109, 48, 8, pal.pad1);
  }

  function hpColor(pct) {
    if (pct > 50) return '#38D048';
    if (pct > 20) return '#F8C030';
    return '#F04038';
  }

  // Interactive GBA FRLG Battle View Controller
  class GBABattleView {
    constructor(hostEl, opts = {}) {
      this.host = hostEl;
      this.bgId = opts.bgId || 'stadium';
      this.playerName = (opts.playerProfile && opts.playerProfile.name) || 'TRAINER';
      this.enemyName = (opts.enemyProfile && opts.enemyProfile.name) || 'RIVAL';
      this.hideEnemyBench = !!opts.hideEnemyBench;
      this.aiSmart = !!opts.aiSmart;
      this.onFinish = opts.onFinish || (() => {});
      this.onRun = opts.onRun || (() => {});

      this.playerTeam = (opts.playerTeam || []).map(p => makeFighter(p));
      this.enemyTeam = (opts.enemyTeam || []).map(p => makeFighter(p));
      if (this.hideEnemyBench) {
        this.enemyTeam.forEach((f, i) => { f.revealed = i === 0; });
      }
      this.pIdx = 0;
      this.eIdx = 0;

      // Battle Bags (Player: 3 Potion, 2 Super, 1 Hyper, 1 Revive by default)
      this.playerBag = normalizeBag(opts.playerBag, DEFAULT_PLAYER_BAG);
      this.enemyBag  = normalizeBag(opts.enemyBag, DEFAULT_ENEMY_BAG);

      // Display HP (smoothly animates down or up!)
      this.dispPHp = this.playerTeam[0] ? this.playerTeam[0].hp : 0;
      this.dispEHp = this.enemyTeam[0] ? this.enemyTeam[0].hp : 0;

      this.sfx = new ChiptuneSfx();
      this.sfx.enabled = opts.sfx !== false;

      // Animation state
      this.screenState = 'intro'; // intro | menu | moves | bag | bag_target | party | forced_switch | animating | ended
      this.dialogText = '';
      this.menuIdx = 0;
      this.moveIdx = 0;
      this.bagIdx = 0;
      this.pendingItemId = null;
      this.partyCursor = 0;
      this.wipeProgress = 0; // 0..1 opening wipe
      this.activeAnim = null;
      this.pSpriteState = { ox: 0, oy: 0, scale: 1, alpha: 1, flash: 0, ballPop: 0 };
      this.eSpriteState = { ox: 0, oy: 0, scale: 1, alpha: 1, flash: 0, ballPop: 0 };
      this.screenShake = 0;
      this.screenFlash = 0;
      this.screenTint = null;
      this.destroyed = false;
      this.rafId = null;
      this.lastTime = 0;
      this.pendingQueue = [];
      this.queueBusy = false;

      // Preload sprites
      this.playerTeam.forEach(f => loadBestSprite(f.p, true));
      this.enemyTeam.forEach(f => loadBestSprite(f.p, false));

      this._buildDom();
      this._bindKeys();
      this._startLoop();
      this._runIntro();
    }

    _buildDom() {
      this.host.innerHTML = `
        <div class="gba-shell" tabindex="0" aria-label="Interactive Game Boy Advance Pokémon battle">
          <div class="gba-screen">
            <canvas class="gba-canvas" width="${LOGICAL_W}" height="${LOGICAL_H}"></canvas>

            <!-- Enemy Top-Left FRLG Status Box -->
            <div class="gba-hud gba-hud-enemy" hidden>
              <div class="gba-hud-row">
                <span class="gba-hud-name"></span>
                <span class="gba-hud-lv">Lv50</span>
              </div>
              <div class="gba-hp-row">
                <span class="gba-hp-tag">HP</span>
                <div class="gba-hp-track"><div class="gba-hp-fill"></div></div>
              </div>
              <div class="gba-ball-strip is-enemy"></div>
            </div>

            <!-- Player Bottom-Right FRLG Status Box -->
            <div class="gba-hud gba-hud-player" hidden>
              <div class="gba-hud-row">
                <span class="gba-hud-name"></span>
                <span class="gba-hud-lv">Lv50</span>
              </div>
              <div class="gba-hp-row">
                <span class="gba-hp-tag">HP</span>
                <div class="gba-hp-track"><div class="gba-hp-fill"></div></div>
              </div>
              <div class="gba-hp-nums"></div>
              <div class="gba-ball-strip is-player"></div>
            </div>

            <!-- Classic FRLG Bottom Dialogue / Menu Bar -->
            <div class="gba-bottom">
              <div class="gba-msg-box"><span class="gba-msg-text"></span></div>
              <div class="gba-cmd-box" hidden>
                <button class="gba-cmd is-active" data-cmd="fight" type="button">FIGHT</button>
                <button class="gba-cmd" data-cmd="bag" type="button">BAG</button>
                <button class="gba-cmd" data-cmd="pokemon" type="button">POKéMON</button>
                <button class="gba-cmd is-run" data-cmd="run" type="button">RUN</button>
              </div>
              <div class="gba-moves-wrap" hidden>
                <div class="gba-moves-grid"></div>
                <div class="gba-moves-info">
                  <div class="gba-pp-line">PP <span class="gba-pp-val">15/15</span></div>
                  <div class="gba-type-line">TYPE/<span class="gba-type-pill">FIRE</span></div>
                  <button class="gba-back-btn" type="button">← BACK</button>
                </div>
              </div>
            </div>

            <!-- Authentic FRLG Battle Bag Overlay -->
            <div class="gba-bag-screen" hidden>
              <div class="gba-bag-head">
                <span class="gba-bag-title">MEDICINE POCKET</span>
                <button class="gba-bag-cancel" type="button">CANCEL</button>
              </div>
              <div class="gba-bag-list"></div>
              <div class="gba-bag-foot">
                <span class="gba-bag-desc"></span>
                <span class="gba-bag-foe"></span>
              </div>
            </div>

            <!-- Authentic FRLG Teal-Green Party Switch Overlay -->
            <div class="gba-party-screen" hidden>
              <div class="gba-party-head">
                <span class="gba-party-title">Choose a POKéMON</span>
                <button class="gba-party-cancel" type="button">CANCEL</button>
              </div>
              <div class="gba-party-grid"></div>
            </div>

            <!-- Crisp Result Overlay -->
            <div class="gba-result-overlay" hidden>
              <div class="gba-result-card">
                <h3 class="gba-result-title"></h3>
                <p class="gba-result-sub"></p>
                <div class="gba-result-actions"></div>
              </div>
            </div>
          </div>
          <div class="gba-toolbar">
            <span class="gba-hint">Click/tap or use Arrow keys + Enter · Esc to go back</span>
            <button class="gba-sfx-btn${this.sfx.enabled ? ' is-on' : ''}" type="button">${this.sfx.enabled ? '🔊 SFX ON' : '🔇 SFX OFF'}</button>
          </div>
        </div>
      `;

      this.el = {
        shell: this.host.querySelector('.gba-shell'),
        canvas: this.host.querySelector('.gba-canvas'),
        hudE: this.host.querySelector('.gba-hud-enemy'),
        hudP: this.host.querySelector('.gba-hud-player'),
        msgBox: this.host.querySelector('.gba-msg-box'),
        msgText: this.host.querySelector('.gba-msg-text'),
        cmdBox: this.host.querySelector('.gba-cmd-box'),
        movesWrap: this.host.querySelector('.gba-moves-wrap'),
        movesGrid: this.host.querySelector('.gba-moves-grid'),
        ppVal: this.host.querySelector('.gba-pp-val'),
        typePill: this.host.querySelector('.gba-type-pill'),
        backBtn: this.host.querySelector('.gba-back-btn'),
        bagScreen: this.host.querySelector('.gba-bag-screen'),
        bagList: this.host.querySelector('.gba-bag-list'),
        bagDesc: this.host.querySelector('.gba-bag-desc'),
        bagFoe: this.host.querySelector('.gba-bag-foe'),
        bagCancel: this.host.querySelector('.gba-bag-cancel'),
        partyScreen: this.host.querySelector('.gba-party-screen'),
        partyTitle: this.host.querySelector('.gba-party-title'),
        partyGrid: this.host.querySelector('.gba-party-grid'),
        partyCancel: this.host.querySelector('.gba-party-cancel'),
        resultOverlay: this.host.querySelector('.gba-result-overlay'),
        resultTitle: this.host.querySelector('.gba-result-title'),
        resultSub: this.host.querySelector('.gba-result-sub'),
        resultActions: this.host.querySelector('.gba-result-actions'),
        sfxBtn: this.host.querySelector('.gba-sfx-btn')
      };
      this.ctx = this.el.canvas.getContext('2d');
      this.ctx.imageSmoothingEnabled = false;

      // Bind command buttons
      this.el.cmdBox.querySelectorAll('.gba-cmd').forEach((btn, i) => {
        btn.addEventListener('mouseenter', () => {
          if (this.screenState !== 'menu') return;
          this.menuIdx = i;
          this._syncCmdCursor();
        });
        btn.addEventListener('click', () => {
          const cmd = btn.dataset.cmd;
          this._handleCommand(cmd);
        });
      });

      this.el.backBtn.addEventListener('click', () => {
        if (this.screenState === 'moves') {
          this.sfx.cancel();
          this._showMenu();
        }
      });

      this.el.bagCancel.addEventListener('click', () => {
        if (this.screenState === 'bag') {
          this.sfx.cancel();
          this._showMenu();
        }
      });

      this.el.partyCancel.addEventListener('click', () => {
        if (this.screenState === 'party') {
          this.sfx.cancel();
          this._showMenu();
        } else if (this.screenState === 'bag_target') {
          this.sfx.cancel();
          this.pendingItemId = null;
          this._showBag();
        }
      });

      this.el.sfxBtn.addEventListener('click', () => {
        this.sfx.enabled = !this.sfx.enabled;
        this.el.sfxBtn.classList.toggle('is-on', this.sfx.enabled);
        this.el.sfxBtn.textContent = this.sfx.enabled ? '🔊 SFX ON' : '🔇 SFX OFF';
      });
    }

    _bindKeys() {
      this._onKey = (e) => {
        if (this.destroyed) return;
        const tag = e.target && e.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (this.screenState === 'menu') {
          if (['ArrowRight', 'd', 'D'].includes(e.key)) { this.menuIdx = (this.menuIdx + 1) % 4; this.sfx.cursor(); this._syncCmdCursor(); e.preventDefault(); }
          else if (['ArrowLeft', 'a', 'A'].includes(e.key)) { this.menuIdx = (this.menuIdx + 3) % 4; this.sfx.cursor(); this._syncCmdCursor(); e.preventDefault(); }
          else if (['ArrowDown', 's', 'S', 'ArrowUp', 'w', 'W'].includes(e.key)) { this.menuIdx = (this.menuIdx + 2) % 4; this.sfx.cursor(); this._syncCmdCursor(); e.preventDefault(); }
          else if (['Enter', 'z', 'Z', ' '].includes(e.key)) {
            const cmds = ['fight', 'bag', 'pokemon', 'run'];
            this._handleCommand(cmds[this.menuIdx]);
            e.preventDefault();
          }
        } else if (this.screenState === 'moves') {
          if (['ArrowRight', 'd', 'D'].includes(e.key)) { this.moveIdx = (this.moveIdx + 1) % 4; this.sfx.cursor(); this._syncMoveCursor(); e.preventDefault(); }
          else if (['ArrowLeft', 'a', 'A'].includes(e.key)) { this.moveIdx = (this.moveIdx + 3) % 4; this.sfx.cursor(); this._syncMoveCursor(); e.preventDefault(); }
          else if (['ArrowDown', 's', 'S', 'ArrowUp', 'w', 'W'].includes(e.key)) { this.moveIdx = (this.moveIdx + 2) % 4; this.sfx.cursor(); this._syncMoveCursor(); e.preventDefault(); }
          else if (['Enter', 'z', 'Z', ' '].includes(e.key)) { this._usePlayerMove(this.moveIdx); e.preventDefault(); }
          else if (['Escape', 'x', 'X', 'Backspace'].includes(e.key)) { this.sfx.cancel(); this._showMenu(); e.preventDefault(); }
        } else if (this.screenState === 'bag') {
          if (['ArrowDown', 's', 'S', 'ArrowRight', 'd', 'D'].includes(e.key)) { this.bagIdx = (this.bagIdx + 1) % BAG_ITEMS.length; this.sfx.cursor(); this._syncBagCursor(); e.preventDefault(); }
          else if (['ArrowUp', 'w', 'W', 'ArrowLeft', 'a', 'A'].includes(e.key)) { this.bagIdx = (this.bagIdx + BAG_ITEMS.length - 1) % BAG_ITEMS.length; this.sfx.cursor(); this._syncBagCursor(); e.preventDefault(); }
          else if (['Enter', 'z', 'Z', ' '].includes(e.key)) { this._selectBagItem(BAG_ITEMS[this.bagIdx].id); e.preventDefault(); }
          else if (['Escape', 'x', 'X', 'Backspace'].includes(e.key)) { this.sfx.cancel(); this._showMenu(); e.preventDefault(); }
        } else if (this.screenState === 'bag_target') {
          if (['Escape', 'x', 'X', 'Backspace'].includes(e.key)) { this.sfx.cancel(); this.pendingItemId = null; this._showBag(); e.preventDefault(); }
        } else if (this.screenState === 'party') {
          if (['Escape', 'x', 'X', 'Backspace'].includes(e.key)) { this.sfx.cancel(); this._showMenu(); e.preventDefault(); }
        }
      };
      window.addEventListener('keydown', this._onKey);
    }

    _enqueue(fn) {
      this.pendingQueue.push(fn);
      if (!this.queueBusy) this._drainQueue();
    }

    async _drainQueue() {
      this.queueBusy = true;
      while (this.pendingQueue.length && !this.destroyed) {
        const fn = this.pendingQueue.shift();
        await fn();
      }
      this.queueBusy = false;
    }

    _wait(ms) {
      return new Promise(res => setTimeout(res, ms));
    }

    async _say(text, pauseMs = 680) {
      this.el.msgBox.hidden = false;
      this.el.cmdBox.hidden = true;
      this.el.movesWrap.hidden = true;
      this.el.bagScreen.hidden = true;
      this.el.partyScreen.hidden = true;
      this.dialogText = text;
      this.el.msgText.textContent = text;
      if (pauseMs > 0) await this._wait(pauseMs);
    }

    _syncHuds() {
      const pf = this.playerTeam[this.pIdx];
      const ef = this.enemyTeam[this.eIdx];
      if (ef) {
        const pct = Math.max(0, Math.min(100, (this.dispEHp / Math.max(1, ef.maxHp)) * 100));
        this.el.hudE.querySelector('.gba-hud-name').textContent = (ef.isMega ? 'M.' : '') + ef.name;
        const fill = this.el.hudE.querySelector('.gba-hp-fill');
        fill.style.width = `${pct}%`;
        fill.style.background = hpColor(pct);
        this.el.hudE.querySelector('.gba-ball-strip').innerHTML = this.enemyTeam.map(f =>
          `<span class="gba-mini-ball ${f.fainted ? 'is-ko' : f.revealed ? 'is-ok' : 'is-hid'}"></span>`
        ).join('');
      }
      if (pf) {
        const pct = Math.max(0, Math.min(100, (this.dispPHp / Math.max(1, pf.maxHp)) * 100));
        this.el.hudP.querySelector('.gba-hud-name').textContent = (pf.isMega ? 'M.' : '') + pf.name;
        const fill = this.el.hudP.querySelector('.gba-hp-fill');
        fill.style.width = `${pct}%`;
        fill.style.background = hpColor(pct);
        this.el.hudP.querySelector('.gba-hp-nums').textContent = `${Math.max(0, Math.round(this.dispPHp))}/ ${pf.maxHp}`;
        this.el.hudP.querySelector('.gba-ball-strip').innerHTML = this.playerTeam.map(f =>
          `<span class="gba-mini-ball ${f.fainted ? 'is-ko' : 'is-ok'}"></span>`
        ).join('');
      }
    }

    _runIntro() {
      this.screenState = 'intro';
      this.eSpriteState.alpha = 0;
      this.pSpriteState.alpha = 0;
      this.el.hudE.hidden = true;
      this.el.hudP.hidden = true;
      this._enqueue(async () => {
        // Horizontal wipe in
        const start = performance.now();
        while (performance.now() - start < 520 && !this.destroyed) {
          this.wipeProgress = Math.min(1, (performance.now() - start) / 520);
          await this._wait(16);
        }
        this.wipeProgress = 1;
        await this._say(`${this.enemyName.toUpperCase()} would like to battle!`, 820);
        const ef = this.enemyTeam[this.eIdx];
        await this._say(`${this.enemyName.toUpperCase()} sent out ${ef.fullName}!`, 320);
        await this._sendOutAnim('enemy');
        this.el.hudE.hidden = false;
        this._syncHuds();
        await this._wait(360);
        const pf = this.playerTeam[this.pIdx];
        await this._say(`Go! ${pf.fullName}!`, 280);
        await this._sendOutAnim('player');
        this.el.hudP.hidden = false;
        this._syncHuds();
        await this._wait(260);
        this._showMenu();
      });
    }

    async _sendOutAnim(side) {
      this.sfx.ballPop();
      const st = side === 'player' ? this.pSpriteState : this.eSpriteState;
      st.scale = 0.2;
      st.alpha = 1;
      st.flash = 1;
      st.ballPop = 1;
      const start = performance.now();
      while (performance.now() - start < 340 && !this.destroyed) {
        const p = (performance.now() - start) / 340;
        st.scale = 0.2 + p * 0.8;
        st.flash = Math.max(0, 1 - p * 1.4);
        st.ballPop = Math.max(0, 1 - p);
        await this._wait(16);
      }
      st.scale = 1; st.flash = 0; st.ballPop = 0;
    }

    async _recallAnim(side) {
      const st = side === 'player' ? this.pSpriteState : this.eSpriteState;
      this.sfx.cancel();
      const start = performance.now();
      while (performance.now() - start < 260 && !this.destroyed) {
        const p = (performance.now() - start) / 260;
        st.scale = Math.max(0.1, 1 - p * 0.9);
        st.flash = p;
        await this._wait(16);
      }
      st.alpha = 0; st.scale = 1; st.flash = 0;
    }

    async _faintAnim(side) {
      const st = side === 'player' ? this.pSpriteState : this.eSpriteState;
      this.sfx.faint();
      const start = performance.now();
      while (performance.now() - start < 460 && !this.destroyed) {
        const p = (performance.now() - start) / 460;
        st.oy = p * 28;
        st.alpha = Math.max(0, 1 - p * 1.15);
        await this._wait(16);
      }
      st.alpha = 0; st.oy = 0;
    }

    async _animateHpDrain(side, targetHp) {
      const startHp = side === 'player' ? this.dispPHp : this.dispEHp;
      const dur = Math.min(480, Math.max(180, Math.abs(startHp - targetHp) * 4));
      const t0 = performance.now();
      while (performance.now() - t0 < dur && !this.destroyed) {
        const p = (performance.now() - t0) / dur;
        const val = startHp + (targetHp - startHp) * p;
        if (side === 'player') this.dispPHp = val;
        else this.dispEHp = val;
        this._syncHuds();
        await this._wait(16);
      }
      if (side === 'player') this.dispPHp = targetHp;
      else this.dispEHp = targetHp;
      this._syncHuds();
    }

    async _playMoveAnim(attackerSide, move) {
      const atkSt = attackerSide === 'player' ? this.pSpriteState : this.eSpriteState;
      const defSt = attackerSide === 'player' ? this.eSpriteState : this.pSpriteState;
      this.sfx.moveCast(move.type);

      // Lunge forward slightly
      const dir = attackerSide === 'player' ? 1 : -1;
      atkSt.ox = dir * 10; atkSt.oy = -dir * 4;
      await this._wait(100);
      atkSt.ox = 0; atkSt.oy = 0;

      // Run 500ms elemental pixel animation
      this.activeAnim = {
        style: move.anim || 'slam',
        type: move.type,
        attackerSide,
        color: GBA_TYPE_BG[move.type] || TYPE_COLORS[move.type] || '#FFFFFF',
        t0: performance.now(),
        dur: 540
      };
      await this._wait(540);
      this.activeAnim = null;
      this.screenTint = null;
      defSt.flash = 0;
    }

    async _playHealAnim(side, isRevive = false) {
      this.sfx.heal();
      this.activeAnim = {
        style: isRevive ? 'revive' : 'heal',
        targetSide: side,
        t0: performance.now(),
        dur: 620
      };
      await this._wait(620);
      this.activeAnim = null;
    }

    _showMenu() {
      if (this.destroyed) return;
      const pf = this.playerTeam[this.pIdx];
      this.screenState = 'menu';
      this.pendingItemId = null;
      this.el.bagScreen.hidden = true;
      this.el.partyScreen.hidden = true;
      this.el.movesWrap.hidden = true;
      this.el.msgBox.hidden = false;
      this.el.cmdBox.hidden = false;
      this.el.msgText.textContent = `What will\n${pf.fullName} do?`;
      this._syncCmdCursor();
    }

    _syncCmdCursor() {
      this.el.cmdBox.querySelectorAll('.gba-cmd').forEach((btn, i) => {
        btn.classList.toggle('is-active', i === this.menuIdx);
      });
    }

    _handleCommand(cmd) {
      if (this.screenState !== 'menu') return;
      if (cmd === 'fight') {
        this.sfx.select();
        this._showMoves();
      } else if (cmd === 'pokemon') {
        this.sfx.select();
        this._showPartyScreen(false);
      } else if (cmd === 'bag') {
        this.sfx.select();
        this._showBag();
      } else if (cmd === 'run') {
        this.sfx.cancel();
        this.onRun();
      }
    }

    _showBag() {
      this.screenState = 'bag';
      this.pendingItemId = null;
      this.el.cmdBox.hidden = true;
      this.el.movesWrap.hidden = true;
      this.el.partyScreen.hidden = true;
      this.el.bagScreen.hidden = false;
      this.bagIdx = Math.min(this.bagIdx, BAG_ITEMS.length - 1);

      this.el.bagList.innerHTML = BAG_ITEMS.map((it, i) => {
        const qty = this.playerBag[it.id] || 0;
        const hasTarget = this._hasValidItemTarget(it);
        const cls = [
          'gba-bag-item',
          i === this.bagIdx ? 'is-active' : '',
          qty <= 0 ? 'is-empty' : (!hasTarget ? 'is-no-target' : '')
        ].filter(Boolean).join(' ');
        const iconHtml = it.revive
          ? `<span class="gba-item-icon is-revive" style="--it-c:${it.color};--it-cap:${it.cap}" aria-hidden="true"></span>`
          : `<span class="gba-item-icon is-potion" style="--it-c:${it.color};--it-cap:${it.cap}" aria-hidden="true"></span>`;
        const hint = qty <= 0
          ? 'EMPTY'
          : (!hasTarget ? (it.revive ? 'NO KO' : 'FULL HP') : (it.revive ? '½ HP' : `+${it.heal} HP`));
        return `
          <button class="${cls}" type="button" data-item="${it.id}" data-idx="${i}">
            ${iconHtml}
            <div class="gba-bag-meta">
              <span class="gba-bag-name">${escapeHtml(it.name)}</span>
              <span class="gba-bag-sub">${hint}</span>
            </div>
            <span class="gba-bag-qty">×${qty}</span>
          </button>`;
      }).join('');

      this.el.bagFoe.textContent = `FOE: ${formatBagSummary(this.enemyBag)}`;
      this.el.bagList.querySelectorAll('.gba-bag-item').forEach((btn, i) => {
        btn.addEventListener('mouseenter', () => {
          if (this.screenState !== 'bag') return;
          this.bagIdx = i;
          this._syncBagCursor();
        });
        btn.addEventListener('click', () => {
          this.bagIdx = i;
          this._syncBagCursor();
          this._selectBagItem(btn.dataset.item);
        });
      });
      this._syncBagCursor();
    }

    _syncBagCursor() {
      const it = BAG_ITEMS[this.bagIdx] || BAG_ITEMS[0];
      this.el.bagList.querySelectorAll('.gba-bag-item').forEach((btn, i) => {
        btn.classList.toggle('is-active', i === this.bagIdx);
      });
      if (it && this.el.bagDesc) {
        this.el.bagDesc.textContent = it.desc;
      }
    }

    _hasValidItemTarget(item) {
      if (!item) return false;
      if (item.revive) return this.playerTeam.some(f => f.fainted);
      return this.playerTeam.some(f => !f.fainted && f.hp < f.maxHp);
    }

    _selectBagItem(itemId) {
      const item = BAG_ITEM_MAP[itemId];
      if (!item) return;
      const qty = this.playerBag[itemId] || 0;
      if (qty <= 0) {
        this.sfx.cancel();
        this.el.bagDesc.textContent = `All out of ${item.name}!`;
        return;
      }
      if (!this._hasValidItemTarget(item)) {
        this.sfx.cancel();
        this.el.bagDesc.textContent = item.revive
          ? 'No fainted Pokémon to revive!'
          : 'Your party is already at full HP!';
        return;
      }
      this.sfx.select();
      this._showPartyScreenForItem(itemId);
    }

    _showPartyScreenForItem(itemId) {
      const item = BAG_ITEM_MAP[itemId];
      if (!item) return;
      this.screenState = 'bag_target';
      this.pendingItemId = itemId;
      this.el.bagScreen.hidden = true;
      this.el.partyScreen.hidden = false;
      this.el.partyCancel.hidden = false;
      this.el.partyTitle.textContent = `Use ${item.name} on who?`;

      this.el.partyGrid.innerHTML = this.playerTeam.map((f, i) => {
        const pct = Math.max(0, Math.min(100, (f.hp / Math.max(1, f.maxHp)) * 100));
        const isActive = i === this.pIdx && !f.fainted;
        const canUse = item.revive ? f.fainted : (!f.fainted && f.hp < f.maxHp);
        const tag = item.revive
          ? (f.fainted ? '<span class="gba-ps-tag is-revive">REVIVE</span>' : '<span class="gba-ps-tag">OK</span>')
          : (f.fainted
              ? '<span class="gba-ps-tag is-ko">FNT</span>'
              : (f.hp < f.maxHp ? '<span class="gba-ps-tag is-heal">HEAL</span>' : '<span class="gba-ps-tag">FULL</span>'));
        return `
          <button class="gba-party-slot${i === 0 ? ' is-lead' : ''}${isActive ? ' is-active' : ''}${f.fainted ? ' is-fainted' : ''}${canUse ? ' is-item-valid' : ''}" type="button" data-p-slot="${i}"${canUse ? '' : ' disabled'}>
            <img src="${miniIconUrl(f)}" alt="${escapeHtml(f.fullName)}" />
            <div class="gba-ps-info">
              <div class="gba-ps-top">
                <strong>${escapeHtml(f.fullName)}</strong>
                <span>Lv50</span>
              </div>
              <div class="gba-ps-bar"><div style="width:${pct}%; background:${hpColor(pct)}"></div></div>
              <div class="gba-ps-bottom">
                <span>${f.types.map(t => t.toUpperCase()).join('/')}</span>
                <span>${f.fainted ? 'FNT' : `${f.hp}/${f.maxHp}`}</span>
              </div>
            </div>
            ${tag}
          </button>`;
      }).join('');

      this.el.partyGrid.querySelectorAll('[data-p-slot]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.pSlot);
          const target = this.playerTeam[idx];
          if (!target) return;
          const canUse = item.revive ? target.fainted : (!target.fainted && target.hp < target.maxHp);
          if (!canUse) return;
          this.sfx.select();
          this.el.partyScreen.hidden = true;
          this._usePlayerItem(itemId, idx);
        });
      });
    }

    _usePlayerItem(itemId, targetIdx) {
      const item = BAG_ITEM_MAP[itemId];
      const target = this.playerTeam[targetIdx];
      if (!item || !target || (this.playerBag[itemId] || 0) <= 0) {
        this._showMenu();
        return;
      }
      this.screenState = 'animating';
      this.pendingItemId = null;
      this.playerBag[itemId] = Math.max(0, (this.playerBag[itemId] || 0) - 1);

      this._enqueue(async () => {
        await this._say(`${this.playerName.toUpperCase()} used\n${item.name}!`, 460);
        if (item.revive) {
          target.fainted = false;
          target.hp = Math.max(1, Math.floor(target.maxHp / 2));
          this.sfx.heal();
          this._syncHuds();
          await this._say(`${target.fullName} was revived\nwith ${target.hp} HP!`, 760);
        } else {
          const gained = Math.min(item.heal, target.maxHp - target.hp);
          target.hp = Math.min(target.maxHp, target.hp + gained);
          if (targetIdx === this.pIdx) {
            await Promise.all([
              this._playHealAnim('player', false),
              this._animateHpDrain('player', target.hp)
            ]);
          } else {
            this.sfx.heal();
            await this._wait(320);
          }
          await this._say(`${target.fullName}’s HP was\nrestored by ${gained}!`, 720);
        }

        // Using an item ends the player's turn: opponent takes their turn now!
        const pf = this.playerTeam[this.pIdx];
        const ef = this.enemyTeam[this.eIdx];
        const eItem = this._maybeEnemyUseItem();
        if (eItem) {
          await this._executeEnemyItem(eItem);
          this._showMenu();
          return;
        }
        const eMove = chooseEnemyMove(ef, pf, this.aiSmart);
        const pFainted = await this._executeAttack('enemy', ef, pf, eMove);
        if (pFainted) { await this._handlePlayerFaint(); return; }
        this._showMenu();
      });
    }

    _maybeEnemyUseItem() {
      const ef = this.enemyTeam[this.eIdx];
      if (!ef || ef.fainted) return null;

      // 1. Revive check (only available in last 10 stages of Adventure Mode)
      if ((this.enemyBag.revive || 0) > 0) {
        const faintedIdx = [];
        this.enemyTeam.forEach((f, i) => { if (f.fainted) faintedIdx.push(i); });
        if (faintedIdx.length > 0 && ef.hp > ef.maxHp * 0.25) {
          const aliveCount = this.enemyTeam.filter(f => !f.fainted).length;
          const chance = aliveCount === 1 ? 0.9 : 0.65;
          if (Math.random() < chance) {
            faintedIdx.sort((a, b) => {
              const sa = this.enemyTeam[a].p.s.reduce((x, y) => x + y, 0);
              const sb = this.enemyTeam[b].p.s.reduce((x, y) => x + y, 0);
              return sb - sa;
            });
            return { itemId: 'revive', targetIdx: faintedIdx[0] };
          }
        }
      }

      // 2. Potion check when active enemy drops below 45% HP
      const ratio = ef.hp / Math.max(1, ef.maxHp);
      const missing = ef.maxHp - ef.hp;
      if (ratio < 0.45 && missing >= 15) {
        let pick = null;
        if (this.enemyBag.hyper > 0 && missing >= 100) pick = 'hyper';
        else if (this.enemyBag.super > 0 && missing >= 40) pick = 'super';
        else if (this.enemyBag.potion > 0 && missing >= 15) pick = 'potion';
        else if (this.enemyBag.super > 0 && missing >= 25) pick = 'super';
        else if (this.enemyBag.hyper > 0 && missing >= 60) pick = 'hyper';
        if (pick && Math.random() < 0.62) {
          return { itemId: pick, targetIdx: this.eIdx };
        }
      }
      return null;
    }

    async _executeEnemyItem(decision) {
      const item = BAG_ITEM_MAP[decision.itemId];
      const target = this.enemyTeam[decision.targetIdx];
      if (!item || !target || (this.enemyBag[decision.itemId] || 0) <= 0) return;
      this.enemyBag[decision.itemId] = Math.max(0, (this.enemyBag[decision.itemId] || 0) - 1);

      await this._say(`Foe ${this.enemyName.toUpperCase()} used\n${item.name}!`, 480);
      if (item.revive) {
        target.fainted = false;
        target.hp = Math.max(1, Math.floor(target.maxHp / 2));
        await this._playHealAnim('enemy', true);
        this._syncHuds();
        await this._say(`Foe ${target.fullName} was\nrevived to half HP!`, 780);
      } else {
        const gained = Math.min(item.heal, target.maxHp - target.hp);
        target.hp = Math.min(target.maxHp, target.hp + gained);
        await Promise.all([
          this._playHealAnim('enemy', false),
          this._animateHpDrain('enemy', target.hp)
        ]);
        await this._say(`Foe ${target.fullName}’s HP\nwas restored!`, 720);
      }
    }

    _showMoves() {
      const pf = this.playerTeam[this.pIdx];
      const ef = this.enemyTeam[this.eIdx];
      this.screenState = 'moves';
      this.moveIdx = Math.min(this.moveIdx, pf.moves.length - 1);
      this.el.msgBox.hidden = true;
      this.el.cmdBox.hidden = true;
      this.el.bagScreen.hidden = true;
      this.el.partyScreen.hidden = true;
      this.el.movesWrap.hidden = false;
      this.el.movesGrid.innerHTML = pf.moves.map((m, i) => {
        const mult = ef ? getTypeMultiplier(m.type, ef.types) : 1;
        const isQuad = mult >= 4;
        const isSuper = mult >= 2;
        const isWeak = mult > 0 && mult <= 0.5;
        const isImmune = mult === 0;
        const effTag = isQuad
          ? `<span class="gba-eff-tag is-quad">4×</span>`
          : isSuper
            ? `<span class="gba-eff-tag is-super">2×</span>`
            : isImmune
              ? `<span class="gba-eff-tag is-none">0×</span>`
              : isWeak
                ? `<span class="gba-eff-tag is-not">½×</span>`
                : '';
        const cls = [
          'gba-move-btn',
          m.curPp <= 0 ? 'is-empty' : '',
          i === this.moveIdx ? 'is-active' : '',
          isSuper ? 'is-super-eff' : '',
          isQuad ? 'is-quad' : ''
        ].filter(Boolean).join(' ');
        return `
        <button class="${cls}" type="button" data-mv="${i}">
          <span class="gba-mv-name">${escapeHtml(m.name)}${effTag}</span>
          <span class="gba-mv-sub">${m.cat === 'phys' ? 'PHY' : 'SPC'} · PWR ${m.power}${isSuper ? ' · SUPER!' : ''}</span>
        </button>`;
      }).join('');
      this.el.movesGrid.querySelectorAll('.gba-move-btn').forEach((btn, i) => {
        btn.addEventListener('mouseenter', () => {
          this.moveIdx = i;
          this._syncMoveCursor();
        });
        btn.addEventListener('click', () => {
          this.sfx.select();
          this._usePlayerMove(i);
        });
      });
      this._syncMoveCursor();
    }

    _syncMoveCursor() {
      const pf = this.playerTeam[this.pIdx];
      const mv = pf.moves[this.moveIdx] || pf.moves[0];
      this.el.movesGrid.querySelectorAll('.gba-move-btn').forEach((btn, i) => {
        btn.classList.toggle('is-active', i === this.moveIdx);
      });
      if (mv) {
        this.el.ppVal.textContent = `${mv.curPp}/${mv.pp}`;
        this.el.typePill.textContent = mv.type.toUpperCase();
        this.el.typePill.style.background = GBA_TYPE_BG[mv.type] || '#888';
      }
    }

    _showPartyScreen(forced = false) {
      this.screenState = forced ? 'forced_switch' : 'party';
      this.pendingItemId = null;
      this.el.bagScreen.hidden = true;
      this.el.partyScreen.hidden = false;
      this.el.partyTitle.textContent = forced ? 'Send out next POKéMON!' : 'Choose a POKéMON';
      this.el.partyCancel.hidden = forced;
      this.el.partyGrid.innerHTML = this.playerTeam.map((f, i) => {
        const pct = Math.max(0, Math.min(100, (f.hp / Math.max(1, f.maxHp)) * 100));
        const isActive = i === this.pIdx && !f.fainted;
        const canSwitch = !f.fainted && i !== this.pIdx;
        return `
          <button class="gba-party-slot${i === 0 ? ' is-lead' : ''}${isActive ? ' is-active' : ''}${f.fainted ? ' is-fainted' : ''}" type="button" data-p-slot="${i}"${canSwitch ? '' : ' disabled'}>
            <img src="${miniIconUrl(f)}" alt="${escapeHtml(f.fullName)}" />
            <div class="gba-ps-info">
              <div class="gba-ps-top">
                <strong>${escapeHtml(f.fullName)}</strong>
                <span>Lv50</span>
              </div>
              <div class="gba-ps-bar"><div style="width:${pct}%; background:${hpColor(pct)}"></div></div>
              <div class="gba-ps-bottom">
                <span>${f.types.map(t => t.toUpperCase()).join('/')}</span>
                <span>${f.fainted ? 'FNT' : `${f.hp}/${f.maxHp}`}</span>
              </div>
            </div>
            ${isActive ? '<span class="gba-ps-tag">IN</span>' : (!f.fainted ? '<span class="gba-ps-tag is-go">SEND</span>' : '')}
          </button>`;
      }).join('');
      this.el.partyGrid.querySelectorAll('[data-p-slot]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.pSlot);
          if (this.playerTeam[idx].fainted || idx === this.pIdx) return;
          this.sfx.select();
          this.el.partyScreen.hidden = true;
          this._switchPlayerTo(idx, forced);
        });
      });
    }

    _usePlayerMove(idx) {
      const pf = this.playerTeam[this.pIdx];
      const ef = this.enemyTeam[this.eIdx];
      let pMove = pf.moves[idx];
      if (!pMove || pMove.curPp <= 0) {
        const anyLeft = pf.moves.some(m => m.curPp > 0);
        if (anyLeft) { this.sfx.cancel(); return; }
        pMove = { name: 'STRUGGLE', type: 'normal', cat: 'phys', power: 50, acc: 100, pp: 1, curPp: 1, anim: 'slam' };
      }
      this.screenState = 'animating';
      this.el.movesWrap.hidden = true;
      this.el.cmdBox.hidden = true;

      this._enqueue(async () => {
        // In classic GBA Pokémon, trainer items have top priority and end the opponent's turn
        const eItem = this._maybeEnemyUseItem();
        if (eItem) {
          await this._executeEnemyItem(eItem);
          const eFainted = await this._executeAttack('player', pf, ef, pMove);
          if (eFainted) { await this._handleEnemyFaint(); return; }
          this._showMenu();
          return;
        }

        const eMove = chooseEnemyMove(ef, pf, this.aiSmart);
        const pPrio = pMove.prio || 0;
        const ePrio = eMove.prio || 0;
        const playerFirst = pPrio !== ePrio
          ? pPrio > ePrio
          : pf.spe !== ef.spe ? pf.spe > ef.spe : Math.random() < 0.5;

        if (playerFirst) {
          const eFainted = await this._executeAttack('player', pf, ef, pMove);
          if (eFainted) { await this._handleEnemyFaint(); return; }
          const pFainted = await this._executeAttack('enemy', ef, pf, eMove);
          if (pFainted) { await this._handlePlayerFaint(); return; }
        } else {
          const pFainted = await this._executeAttack('enemy', ef, pf, eMove);
          if (pFainted) { await this._handlePlayerFaint(); return; }
          const eFainted = await this._executeAttack('player', pf, ef, pMove);
          if (eFainted) { await this._handleEnemyFaint(); return; }
        }
        this._showMenu();
      });
    }

    _switchPlayerTo(newIdx, forced) {
      this.screenState = 'animating';
      this._enqueue(async () => {
        const old = this.playerTeam[this.pIdx];
        if (!forced && old && !old.fainted) {
          await this._say(`${old.fullName}, come back!`, 260);
          await this._recallAnim('player');
        }
        this.pIdx = newIdx;
        const next = this.playerTeam[this.pIdx];
        this.dispPHp = next.hp;
        this._syncHuds();
        await this._say(`Go! ${next.fullName}!`, 260);
        await this._sendOutAnim('player');
        this._syncHuds();
        if (!forced) {
          // Opponent gets a free turn on switch-in (attack or item!)
          const eItem = this._maybeEnemyUseItem();
          if (eItem) {
            await this._executeEnemyItem(eItem);
            this._showMenu();
            return;
          }
          const ef = this.enemyTeam[this.eIdx];
          const eMove = chooseEnemyMove(ef, next, this.aiSmart);
          const pFainted = await this._executeAttack('enemy', ef, next, eMove);
          if (pFainted) { await this._handlePlayerFaint(); return; }
        }
        this._showMenu();
      });
    }

    async _executeAttack(side, attacker, defender, move) {
      const defSide = side === 'player' ? 'enemy' : 'player';
      const prefix = side === 'enemy' ? 'Foe ' : '';
      if (move.curPp > 0) move.curPp--;
      await this._say(`${prefix}${attacker.fullName} used\n${move.name}!`, 320);

      const res = computeDamage(attacker, defender, move);
      if (res.miss) {
        await this._say(`${prefix}${attacker.fullName}’s attack missed!`, 680);
        return false;
      }
      if (res.mult === 0) {
        await this._say(`It doesn’t affect\n${defSide === 'enemy' ? 'foe ' : ''}${defender.fullName}...`, 740);
        return false;
      }

      await this._playMoveAnim(side, move);
      this.sfx.hit(res.mult);
      this.screenShake = res.mult >= 2 ? 7 : 4;
      const defSt = defSide === 'player' ? this.pSpriteState : this.eSpriteState;
      for (let b = 0; b < 4; b++) {
        defSt.alpha = b % 2 === 0 ? 0.25 : 1;
        await this._wait(60);
      }
      defSt.alpha = 1;
      this.screenShake = 0;

      defender.hp = Math.max(0, defender.hp - res.dmg);
      await this._animateHpDrain(defSide, defender.hp);

      if (res.crit) await this._say('A critical hit!', 520);
      if (res.mult >= 2) await this._say('It’s super effective!', 600);
      else if (res.mult <= 0.5) await this._say('It’s not very effective...', 560);

      if (move.drain && res.dmg > 0 && attacker.hp < attacker.maxHp) {
        const heal = Math.max(1, Math.round(res.dmg * move.drain));
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal);
        await this._animateHpDrain(side, attacker.hp);
      }

      if (defender.hp <= 0) {
        defender.fainted = true;
        attacker.kos++;
        return true;
      }
      return false;
    }

    async _handleEnemyFaint() {
      const ef = this.enemyTeam[this.eIdx];
      await this._faintAnim('enemy');
      await this._say(`Foe ${ef.fullName} fainted!`, 680);
      const nextIdx = this.enemyTeam.findIndex(f => !f.fainted);
      if (nextIdx < 0) {
        this._finish('player');
        return;
      }
      this.eIdx = nextIdx;
      const nextE = this.enemyTeam[this.eIdx];
      nextE.revealed = true;
      this.dispEHp = nextE.hp;
      await this._say(`${this.enemyName.toUpperCase()} sent out ${nextE.fullName}!`, 280);
      await this._sendOutAnim('enemy');
      this._syncHuds();
      await this._wait(260);
      this._showMenu();
    }

    async _handlePlayerFaint() {
      const pf = this.playerTeam[this.pIdx];
      await this._faintAnim('player');
      await this._say(`${pf.fullName} fainted!`, 680);
      const anyLeft = this.playerTeam.some(f => !f.fainted);
      if (!anyLeft) {
        this._finish('enemy');
        return;
      }
      this._showPartyScreen(true);
    }

    _finish(winnerSide) {
      this.screenState = 'ended';
      const won = winnerSide === 'player';
      if (won) this.sfx.victory(); else this.sfx.defeat();
      const aliveP = this.playerTeam.filter(f => !f.fainted).length;
      const aliveE = this.enemyTeam.filter(f => !f.fainted).length;
      const mvp = [...this.playerTeam, ...this.enemyTeam].sort((a, b) => b.kos - a.kos || (b.fainted ? 0 : 1) - (a.fainted ? 0 : 1))[0];
      const summary = {
        won,
        winnerSide,
        aliveP,
        totalP: this.playerTeam.length,
        aliveE,
        totalE: this.enemyTeam.length,
        mvpName: mvp ? mvp.fullName : '',
        mvpKos: mvp ? mvp.kos : 0
      };
      this.el.msgBox.hidden = false;
      this.el.cmdBox.hidden = true;
      this.el.movesWrap.hidden = true;
      this.el.bagScreen.hidden = true;
      this.el.partyScreen.hidden = true;
      this.el.msgText.textContent = won
        ? `Player defeated ${this.enemyName.toUpperCase()}!`
        : `${this.enemyName.toUpperCase()} won the battle!`;
      this.el.resultOverlay.hidden = false;
      this.el.resultOverlay.classList.toggle('is-win', won);
      this.el.resultOverlay.classList.toggle('is-loss', !won);
      this.el.resultTitle.textContent = won ? 'VICTORY!' : 'DEFEATED!';
      this.el.resultSub.textContent = won
        ? `${aliveP}/${this.playerTeam.length} left · MVP: ${summary.mvpName} (${summary.mvpKos} KO)`
        : `${this.enemyName} had ${aliveE}/${this.enemyTeam.length} left. Switch up counters!`;
      this.el.resultActions.innerHTML = '';
      this.onFinish(summary, this.el.resultActions);
    }

    _startLoop() {
      const tick = (now) => {
        if (this.destroyed) return;
        this._render(now);
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    _render(now) {
      const ctx = this.ctx;
      const sx = this.screenShake ? Math.round(Math.sin(now * 0.09) * this.screenShake) : 0;
      const sy = this.screenShake ? Math.round(Math.cos(now * 0.08) * this.screenShake * 0.6) : 0;

      ctx.save();
      ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
      ctx.translate(sx, sy);

      // Background
      paintBattleBackground(ctx, this.bgId);

      // Active animation background tint (Psychic/Ghost/Fire drama!)
      if (this.activeAnim) {
        const p = Math.min(1, (now - this.activeAnim.t0) / this.activeAnim.dur);
        if (['ghost', 'dark', 'psychic'].includes(this.activeAnim.style)) {
          ctx.fillStyle = `rgba(24, 8, 48, ${Math.sin(p * Math.PI) * 0.42})`;
          ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
        } else if (this.activeAnim.style === 'fire') {
          ctx.fillStyle = `rgba(240, 80, 20, ${Math.sin(p * Math.PI) * 0.24})`;
          ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
        } else if (this.activeAnim.style === 'electric') {
          if (Math.floor(p * 12) % 2 === 0) {
            ctx.fillStyle = 'rgba(255, 248, 180, 0.28)';
            ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
          }
        } else if (this.activeAnim.style === 'heal') {
          ctx.fillStyle = `rgba(112, 248, 136, ${Math.sin(p * Math.PI) * 0.22})`;
          ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
        } else if (this.activeAnim.style === 'revive') {
          ctx.fillStyle = `rgba(255, 224, 96, ${Math.sin(p * Math.PI) * 0.28})`;
          ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
        }
      }

      // Draw enemy sprite (front)
      const ef = this.enemyTeam[this.eIdx];
      if (ef) {
        const eBob = this.screenState === 'menu' ? Math.round(Math.sin(now * 0.005) * 1.2) : 0;
        this._drawSprite(ctx, ef.p, false, 174, 68 + eBob, 64, this.eSpriteState);
      }

      // Draw player sprite (back)
      const pf = this.playerTeam[this.pIdx];
      if (pf) {
        const pBob = this.screenState === 'menu' ? Math.round(Math.sin(now * 0.005 + 1.4) * 1.2) : 0;
        this._drawSprite(ctx, pf.p, true, 64, 110 + pBob, 74, this.pSpriteState);
      }

      // Draw crisp pixel-art move VFX
      if (this.activeAnim) {
        this._renderMoveVfx(ctx, this.activeAnim, now);
      }

      ctx.restore();

      // Opening classic FRLG horizontal bar wipe
      if (this.wipeProgress < 1) {
        ctx.fillStyle = '#101418';
        const bars = 8;
        const bh = LOGICAL_H / bars;
        for (let i = 0; i < bars; i++) {
          const w = Math.round(LOGICAL_W * (1 - this.wipeProgress));
          const x = i % 2 === 0 ? 0 : LOGICAL_W - w;
          ctx.fillRect(x, i * bh, w, bh);
        }
      }
    }

    _drawSprite(ctx, poke, isBack, cx, baseY, maxSize, st) {
      if (st.alpha <= 0.01) return;
      const sp = loadBestSprite(poke, isBack);
      ctx.save();
      ctx.globalAlpha = st.alpha;
      const x = Math.round(cx + st.ox);
      const y = Math.round(baseY + st.oy);

      // Pokéball burst sparkle
      if (st.ballPop > 0.05) {
        ctx.fillStyle = '#FFFCE0';
        const r = Math.round(28 * st.ballPop);
        for (let i = 0; i < 6; i++) {
          const a = i * (Math.PI / 3) + (1 - st.ballPop) * 2;
          ctx.fillRect(x + Math.round(Math.cos(a) * r) - 2, y - 24 + Math.round(Math.sin(a) * r) - 2, 4, 4);
        }
      }

      if (sp.ready && sp.img) {
        const iw = sp.img.naturalWidth || maxSize;
        const ih = sp.img.naturalHeight || maxSize;
        const fit = Math.min(maxSize / iw, maxSize / ih) * (sp.isArt ? 0.92 : 1.04) * st.scale;
        const dw = Math.max(8, Math.round(iw * fit));
        const dh = Math.max(8, Math.round(ih * fit));
        const dx = Math.round(x - dw / 2);
        const dy = Math.round(y - dh + 4);
        ctx.imageSmoothingEnabled = false;
        if (poke.isMega) {
          // Subtle Mega shimmer aura behind pixel sprite
          ctx.fillStyle = 'rgba(236, 72, 153, 0.25)';
          drawPixelEllipse(ctx, x, y - Math.round(dh / 2), Math.round(dw / 2 + 4), Math.round(dh / 2 + 2), 'rgba(192,132,252,0.22)');
        }
        ctx.drawImage(sp.img, dx, dy, dw, dh);
        if (st.flash > 0.15) {
          ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.85, st.flash)})`;
          ctx.fillRect(dx, dy, dw, dh);
        }
      } else {
        // Clean pixel placeholder blob while sprite loads
        drawPixelEllipse(ctx, x, y - 16, 14, 14, TYPE_COLORS[poke.t[0]] || '#888');
      }
      ctx.restore();
    }

    _renderMoveVfx(ctx, anim, now) {
      const p = Math.min(1, (now - anim.t0) / anim.dur);
      if (anim.style === 'heal' || anim.style === 'revive') {
        const isRev = anim.style === 'revive';
        const tx = anim.targetSide === 'player' ? 64 : 174;
        const ty = anim.targetSide === 'player' ? 88 : 50;
        const primary = isRev ? '#FFE058' : '#70F888';
        const secondary = isRev ? '#FFF8D0' : '#FFFFFF';
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2 + p * 2.2;
          const r = 10 + Math.round(Math.sin(p * Math.PI) * 18);
          const sx = Math.round(tx + Math.cos(ang) * r);
          const sy = Math.round(ty + Math.sin(ang) * (r * 0.55) - p * 22 + (i % 3) * 4);
          ctx.fillStyle = i % 2 === 0 ? primary : secondary;
          ctx.fillRect(sx - 1, sy - 4, 2, 8);
          ctx.fillRect(sx - 4, sy - 1, 8, 2);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(sx - 1, sy - 1, 2, 2);
        }
        return;
      }
      const fromX = anim.attackerSide === 'player' ? 68 : 170;
      const fromY = anim.attackerSide === 'player' ? 88 : 50;
      const toX = anim.attackerSide === 'player' ? 172 : 64;
      const toY = anim.attackerSide === 'player' ? 48 : 88;
      const curX = Math.round(fromX + (toX - fromX) * p);
      const curY = Math.round(fromY + (toY - fromY) * p);
      const c = anim.color;

      if (anim.style === 'fire') {
        for (let i = 0; i < 12; i++) {
          const t = Math.max(0, Math.min(1, p * 1.4 - i * 0.06));
          const fx = Math.round(fromX + (toX - fromX) * t + Math.sin(now * 0.04 + i) * 5);
          const fy = Math.round(fromY + (toY - fromY) * t + Math.cos(now * 0.05 + i) * 5);
          ctx.fillStyle = i % 2 === 0 ? '#FFF070' : '#F85018';
          ctx.fillRect(fx - 5, fy - 5, 10 - (i % 4), 10 - (i % 4));
        }
      } else if (anim.style === 'water') {
        for (let i = 0; i < 10; i++) {
          const t = Math.max(0, Math.min(1, p * 1.3 - i * 0.05));
          const wx = Math.round(fromX + (toX - fromX) * t);
          const wy = Math.round(fromY + (toY - fromY) * t + Math.sin(t * 9 + i) * 6);
          ctx.fillStyle = i % 3 === 0 ? '#FFFFFF' : '#38A8F8';
          ctx.fillRect(wx - 4, wy - 4, 8, 8);
        }
      } else if (anim.style === 'electric') {
        ctx.fillStyle = '#FFF860';
        for (let y = 0; y < toY + 12; y += 6) {
          const bx = toX + Math.round(Math.sin(y * 0.3 + now * 0.08) * 10);
          ctx.fillRect(bx - 3, y, 6, 8);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(bx - 1, y, 2, 8);
          ctx.fillStyle = '#FFF860';
        }
      } else if (anim.style === 'beam') {
        ctx.strokeStyle = c;
        ctx.lineWidth = 8;
        ctx.beginPath(); ctx.moveTo(fromX, fromY); ctx.lineTo(curX, curY); ctx.stroke();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(fromX, fromY); ctx.lineTo(curX, curY); ctx.stroke();
      } else if (anim.style === 'quake') {
        this.screenShake = Math.sin(p * Math.PI) * 7;
        for (let i = 0; i < 8; i++) {
          const rx = toX - 24 + i * 7;
          const ry = toY + 16 - Math.round(Math.abs(Math.sin(p * Math.PI * 2 + i)) * 22);
          ctx.fillStyle = i % 2 === 0 ? '#A07038' : '#704820';
          ctx.fillRect(rx, ry, 6, 6);
        }
      } else if (anim.style === 'ice' || anim.style === 'shards' || anim.style === 'rock') {
        for (let i = 0; i < 7; i++) {
          const t = Math.max(0, Math.min(1, p * 1.4 - i * 0.09));
          const sx = anim.style === 'rock' ? toX - 18 + i * 6 : Math.round(fromX + (toX - fromX) * t);
          const sy = anim.style === 'rock' ? Math.round(-10 + (toY + 18) * t) : Math.round(fromY + (toY - fromY) * t + (i - 3) * 4);
          ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : c;
          ctx.fillRect(sx - 4, sy - 4, 8, 8);
        }
      } else if (anim.style === 'psychic' || anim.style === 'ring' || anim.style === 'fairy') {
        for (let i = 0; i < 3; i++) {
          const r = Math.round(((p * 1.5 + i * 0.33) % 1) * 32);
          ctx.strokeStyle = i % 2 === 0 ? '#FFFFFF' : c;
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(toX, toY, r, 0, Math.PI * 2); ctx.stroke();
        }
      } else if (anim.style === 'slash' || anim.style === 'flying' || anim.style === 'dragon') {
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3;
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.moveTo(toX - 18 + i * 6, toY - 14);
          ctx.lineTo(toX - 18 + i * 6 + Math.round(36 * p), toY - 14 + Math.round(30 * p));
          ctx.stroke();
        }
      } else if (anim.style === 'ghost' || anim.style === 'dark' || anim.style === 'orb' || anim.style === 'poison') {
        drawPixelEllipse(ctx, curX, curY, 10, 10, c);
        drawPixelEllipse(ctx, curX - 2, curY - 2, 5, 5, '#FFFFFF');
      } else if (anim.style === 'grass' || anim.style === 'bug') {
        for (let i = 0; i < 6; i++) {
          const t = Math.max(0, Math.min(1, p * 1.25 - i * 0.08));
          const lx = Math.round(fromX + (toX - fromX) * t);
          const ly = Math.round(fromY + (toY - fromY) * t + Math.sin(t * 10 + i) * 10);
          ctx.fillStyle = i % 2 === 0 ? '#B8F870' : c;
          ctx.fillRect(lx - 4, ly - 2, 8, 4);
        }
      } else {
        // slam / punch / dash / steel impact bursts
        const r = Math.round(Math.sin(p * Math.PI) * 20);
        for (let i = 0; i < 6; i++) {
          const a = i * (Math.PI / 3) + p * 3;
          ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : c;
          ctx.fillRect(toX + Math.round(Math.cos(a) * r) - 3, toY + Math.round(Math.sin(a) * r) - 3, 6, 6);
        }
      }
    }

    destroy() {
      this.destroyed = true;
      if (this.rafId) cancelAnimationFrame(this.rafId);
      if (this._onKey) window.removeEventListener('keydown', this._onKey);
      this.pendingQueue = [];
    }
  }

  window.DEX_GBA_BATTLE = {
    GBABattleView,
    buildMoveset,
    GBA_TYPE_BG,
    BAG_ITEMS,
    DEFAULT_PLAYER_BAG,
    DEFAULT_ENEMY_BAG,
    RANDOM_PARTY_BGS,
    pickRandomBg
  };
})();
