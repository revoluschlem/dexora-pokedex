/* ============================================================================
   DEXORA — Constants, Type Chart, Regions & Battle Move Catalog
   ============================================================================ */

(function () {
  const TYPES = [
    'normal', 'fire', 'water', 'electric', 'grass', 'ice',
    'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug',
    'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'
  ];

  // Refined, harmonious type colors (high legibility on both light & dark)
  const TYPE_COLORS = {
    normal:   '#8A8D82',
    fire:     '#E05A2B',
    water:    '#2E86DE',
    electric: '#D9A008',
    grass:    '#389E52',
    ice:      '#38A3B8',
    fighting: '#BA3F36',
    poison:   '#8E4499',
    ground:   '#B88B4A',
    flying:   '#5F7FD9',
    psychic:  '#D6497A',
    bug:      '#7F9B25',
    rock:     '#9C8B58',
    ghost:    '#62549B',
    dragon:   '#4F5BD5',
    dark:     '#5A534E',
    steel:    '#6E8194',
    fairy:    '#CF649A'
  };

  // Official Pokémon Region / Generation metadata
  const REGIONS = {
    1: { name: 'Kanto', gen: 'Gen I', roman: 'I' },
    2: { name: 'Johto', gen: 'Gen II', roman: 'II' },
    3: { name: 'Hoenn', gen: 'Gen III', roman: 'III' },
    4: { name: 'Sinnoh', gen: 'Gen IV', roman: 'IV' },
    5: { name: 'Unova', gen: 'Gen V', roman: 'V' },
    6: { name: 'Kalos', gen: 'Gen VI', roman: 'VI' },
    7: { name: 'Alola', gen: 'Gen VII', roman: 'VII' },
    8: { name: 'Galar & Hisui', gen: 'Gen VIII', roman: 'VIII' },
    9: { name: 'Paldea', gen: 'Gen IX', roman: 'IX' }
  };

  // Standard 6-stat labels
  const STAT_LABELS = ['HP', 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'];
  const STAT_SHORT  = ['HP', 'ATK', 'DEF', 'SPA', 'SPD', 'SPE'];
  const STAT_COLORS = ['#E05A4E', '#E6833A', '#D9AD26', '#4A89DC', '#3BA370', '#C95A8E'];

  // Mainline Starter Pokémon species IDs (Generations I–IX)
  const STARTER_IDS = new Set([
    1,2,3, 4,5,6, 7,8,9,
    152,153,154, 155,156,157, 158,159,160,
    252,253,254, 255,256,257, 258,259,260,
    387,388,389, 390,391,392, 393,394,395,
    495,496,497, 498,499,500, 501,502,503,
    650,651,652, 653,654,655, 656,657,658,
    722,723,724, 725,726,727, 728,729,730,
    810,811,812, 813,814,815, 816,817,818,
    906,907,908, 909,910,911, 912,913,914
  ]);

  // Attacking type -> defending type multipliers (only non-1x listed)
  const TYPE_CHART = {
    normal:   { rock: 0.5, ghost: 0, steel: 0.5 },
    fire:     { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5, steel: 2 },
    water:    { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
    electric: { water: 2, electric: 0.5, grass: 0.5, ground: 0, flying: 2, dragon: 0.5 },
    grass:    { fire: 0.5, water: 2, grass: 0.5, poison: 0.5, ground: 2, flying: 0.5, bug: 0.5, rock: 2, dragon: 0.5, steel: 0.5 },
    ice:      { fire: 0.5, water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2, steel: 0.5 },
    fighting: { normal: 2, ice: 2, poison: 0.5, flying: 0.5, psychic: 0.5, bug: 0.5, rock: 2, ghost: 0, dark: 2, steel: 2, fairy: 0.5 },
    poison:   { grass: 2, poison: 0.5, ground: 0.5, rock: 0.5, ghost: 0.5, steel: 0, fairy: 2 },
    ground:   { fire: 2, electric: 2, grass: 0.5, poison: 2, flying: 0, bug: 0.5, rock: 2, steel: 2 },
    flying:   { electric: 0.5, grass: 2, fighting: 2, bug: 2, rock: 0.5, steel: 0.5 },
    psychic:  { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
    bug:      { fire: 0.5, grass: 2, fighting: 0.5, poison: 0.5, flying: 0.5, psychic: 2, ghost: 0.5, dark: 2, steel: 0.5, fairy: 0.5 },
    rock:     { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2, steel: 0.5 },
    ghost:    { normal: 0, psychic: 2, ghost: 2, dark: 0.5 },
    dragon:   { dragon: 2, steel: 0.5, fairy: 0 },
    dark:     { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, fairy: 0.5 },
    steel:    { fire: 0.5, water: 0.5, electric: 0.5, ice: 2, rock: 2, steel: 0.5, fairy: 2 },
    fairy:    { fire: 0.5, fighting: 2, poison: 0.5, dragon: 2, dark: 2, steel: 0.5 }
  };

  // Signature elemental battle moves for the 10-second animated battle arena
  const BATTLE_MOVES = {
    normal:   { phys: { name: 'Giga Impact', power: 100, style: 'slam', c1: '#F5F0E1', c2: '#A8A29E' }, spec: { name: 'Hyper Beam', power: 105, style: 'beam', c1: '#FFF3C4', c2: '#EAB308' } },
    fire:     { phys: { name: 'Flare Blitz', power: 105, style: 'dash', c1: '#FFE082', c2: '#EA580C' }, spec: { name: 'Flamethrower', power: 95, style: 'stream', c1: '#FFD54F', c2: '#DC2626' } },
    water:    { phys: { name: 'Waterfall', power: 85, style: 'wave', c1: '#BAE6FD', c2: '#0284C7' }, spec: { name: 'Hydro Pump', power: 105, style: 'beam', c1: '#E0F2FE', c2: '#0369A1' } },
    electric: { phys: { name: 'Volt Tackle', power: 100, style: 'bolt', c1: '#FEF9C3', c2: '#EAB308' }, spec: { name: 'Thunderbolt', power: 95, style: 'bolt', c1: '#FFFFFF', c2: '#FACC15' } },
    grass:    { phys: { name: 'Wood Hammer', power: 100, style: 'slam', c1: '#BBF7D0', c2: '#15803D' }, spec: { name: 'Solar Beam', power: 105, style: 'beam', c1: '#ECFCCB', c2: '#16A34A' } },
    ice:      { phys: { name: 'Icicle Crash', power: 85, style: 'shards', c1: '#F0F9FF', c2: '#06B6D4' }, spec: { name: 'Ice Beam', power: 95, style: 'beam', c1: '#ECFEFF', c2: '#0891B2' } },
    fighting: { phys: { name: 'Close Combat', power: 105, style: 'flurry', c1: '#FED7AA', c2: '#B91C1C' }, spec: { name: 'Aura Sphere', power: 90, style: 'orb', c1: '#DBEAFE', c2: '#2563EB' } },
    poison:   { phys: { name: 'Gunk Shot', power: 95, style: 'orb', c1: '#E9D5FF', c2: '#7E22CE' }, spec: { name: 'Sludge Wave', power: 95, style: 'wave', c1: '#F3E8FF', c2: '#9333EA' } },
    ground:   { phys: { name: 'Earthquake', power: 100, style: 'quake', c1: '#FDE68A', c2: '#92400E' }, spec: { name: 'Earth Power', power: 90, style: 'quake', c1: '#FDE68A', c2: '#B45309' } },
    flying:   { phys: { name: 'Brave Bird', power: 105, style: 'dash', c1: '#E0E7FF', c2: '#3B82F6' }, spec: { name: 'Hurricane', power: 100, style: 'stream', c1: '#F1F5F9', c2: '#6366F1' } },
    psychic:  { phys: { name: 'Zen Headbutt', power: 85, style: 'dash', c1: '#FCE7F3', c2: '#DB2777' }, spec: { name: 'Psychic', power: 95, style: 'ring', c1: '#FBCFE8', c2: '#BE185D' } },
    bug:      { phys: { name: 'Megahorn', power: 100, style: 'slam', c1: '#ECFCCB', c2: '#65A30D' }, spec: { name: 'Bug Buzz', power: 90, style: 'ring', c1: '#D9F99D', c2: '#4D7C0F' } },
    rock:     { phys: { name: 'Stone Edge', power: 100, style: 'shards', c1: '#E7E5E4', c2: '#78716C' }, spec: { name: 'Power Gem', power: 85, style: 'shards', c1: '#FEF3C7', c2: '#A16207' } },
    ghost:    { phys: { name: 'Phantom Force', power: 95, style: 'dash', c1: '#DDD6FE', c2: '#4C1D95' }, spec: { name: 'Shadow Ball', power: 90, style: 'orb', c1: '#C4B5FD', c2: '#312E81' } },
    dragon:   { phys: { name: 'Outrage', power: 105, style: 'flurry', c1: '#C7D2FE', c2: '#4338CA' }, spec: { name: 'Draco Meteor', power: 110, style: 'shards', c1: '#E0E7FF', c2: '#3730A3' } },
    dark:     { phys: { name: 'Crunch', power: 85, style: 'slam', c1: '#D6D3D1', c2: '#1C1917' }, spec: { name: 'Dark Pulse', power: 85, style: 'ring', c1: '#A8A29E', c2: '#18181B' } },
    steel:    { phys: { name: 'Iron Head', power: 90, style: 'slam', c1: '#F1F5F9', c2: '#475569' }, spec: { name: 'Flash Cannon', power: 90, style: 'beam', c1: '#FFFFFF', c2: '#64748B' } },
    fairy:    { phys: { name: 'Play Rough', power: 90, style: 'flurry', c1: '#FCE7F3', c2: '#EC4899' }, spec: { name: 'Moonblast', power: 95, style: 'orb', c1: '#FDF2F8', c2: '#DB2777' } }
  };

  function getTypeMultiplier(atkType, defTypes) {
    const chart = TYPE_CHART[atkType] || {};
    let mult = 1;
    for (const dt of defTypes) {
      if (dt in chart) mult *= chart[dt];
    }
    return mult;
  }

  function getDefensiveProfile(defTypes) {
    const map = {};
    for (const atk of TYPES) {
      map[atk] = getTypeMultiplier(atk, defTypes);
    }
    return map;
  }

  function artworkUrl(id, shiny = false) {
    return shiny
      ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/shiny/${id}.png`
      : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;
  }

  function specialFormArtworkUrl(form, shiny = false) {
    const useShiny = shiny && !form.noShiny;
    if (form.home) {
      return useShiny
        ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/home/shiny/${form.id}.png`
        : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/home/${form.id}.png`;
    }
    return artworkUrl(form.id, useShiny);
  }

  function miniSpriteUrl(id) {
    return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;
  }

  function cryUrl(id) {
    return `https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest/${id}.ogg`;
  }

  function formatDex(id) {
    return '#' + String(id).padStart(4, '0');
  }

  function formatSlug(s) {
    if (!s) return '—';
    return s.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  }

  function getBST(p) {
    return p.s[0] + p.s[1] + p.s[2] + p.s[3] + p.s[4] + p.s[5];
  }

  function capitalize(s) {
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  window.DEX_CONST = {
    TYPES,
    TYPE_COLORS,
    REGIONS,
    STAT_LABELS,
    STAT_SHORT,
    STAT_COLORS,
    STARTER_IDS,
    TYPE_CHART,
    BATTLE_MOVES,
    getTypeMultiplier,
    getDefensiveProfile,
    artworkUrl,
    specialFormArtworkUrl,
    miniSpriteUrl,
    cryUrl,
    formatDex,
    formatSlug,
    getBST,
    capitalize,
    escapeHtml
  };
})();
