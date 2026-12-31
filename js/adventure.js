/* ============================================================================
   DEXORA — Adventure Mode (100-Stage Horizontal World Map Campaign)
   Stages 1–10:   3v3 Party Battles
   Stages 11–20:  4v4 Party Battles
   Stages 21–30:  5v5 Party Battles
   Stages 31–100: 6v6 Party Battles
   Deterministic seeded stages across 10 themed biomes, progressive difficulty
   scaling, Mega Evolution bosses, local + Cloud Firestore progress sync, and
   the 100/100 Adventure Master profile badge.
   ============================================================================ */

(function () {
  const TOTAL_STAGES = 100;
  const STORAGE_KEY = 'dexora-adventure-v1';
  const TEAMS_KEY = 'dexora-adventure-teams-v1';
  const EXTREME_STORAGE_KEY = 'dexora-adventure-extreme-v1';
  const EXTREME_TEAMS_KEY = 'dexora-adventure-extreme-teams-v1';
  const ALL_PROFILE_IDS = ['link', 'rylo', 'daddy', 'mommy', 'bigfella'];

  const BIOMES = [
    {
      id: 'meadow',
      world: 1,
      name: 'Emerald Meadow',
      subtitle: 'Sunlit starter trail',
      range: [1, 10],
      size: 3,
      arena: 'stadium',
      accent: '#2f9e5b',
      skyTop: '#d7f2e3',
      skyBottom: '#f2f9ea',
      groundTop: '#9be08a',
      groundBottom: '#6cc067',
      pathColor: '#e8d7a8',
      darkSkyTop: '#142a22',
      darkSkyBottom: '#1c3b2c',
      darkGroundTop: '#244d33',
      darkGroundBottom: '#1a3825',
      preferredTypes: ['grass', 'bug', 'normal', 'flying', 'water', 'electric'],
      bossName: 'Meadow Captain Fern',
      bossTitle: 'World 1 Boss',
      bossAvatarId: 3, // Venusaur
      trainers: ['Scout Pip', 'Hiker Bram', 'Bug Catcher Leo', 'Camper Nora', 'Lass Mia', 'Ranger Eli', 'Collector Tess', 'Breezer Kai', 'Twins Ivy & Jo', 'Meadow Captain Fern']
    },
    {
      id: 'canyon',
      world: 2,
      name: 'Amber Canyon',
      subtitle: 'Sandstone switchbacks',
      range: [11, 20],
      size: 4,
      arena: 'stadium',
      accent: '#d97724',
      skyTop: '#fde8cb',
      skyBottom: '#f8efe0',
      groundTop: '#e7b57c',
      groundBottom: '#c9884c',
      pathColor: '#f5e4c2',
      darkSkyTop: '#2d1e15',
      darkSkyBottom: '#3e291b',
      darkGroundTop: '#563621',
      darkGroundBottom: '#3d2516',
      preferredTypes: ['ground', 'rock', 'fire', 'fighting', 'normal', 'poison'],
      bossName: 'Canyon Warden Grant',
      bossTitle: 'World 2 Boss',
      bossAvatarId: 76, // Golem
      trainers: ['Digger Gus', 'Runner Zola', 'Hiker Colm', 'Firebreather Jax', 'Backpacker Rue', 'Biker Dax', 'Geologist Bea', 'Blackbelt Oren', 'Nomad Tessa', 'Canyon Warden Grant']
    },
    {
      id: 'coast',
      world: 3,
      name: 'Azure Coast',
      subtitle: 'Island reefs & piers',
      range: [21, 30],
      size: 5,
      arena: 'stadium',
      accent: '#1f88c9',
      skyTop: '#cfefff',
      skyBottom: '#eaf7fb',
      groundTop: '#7ccbf0',
      groundBottom: '#439fd4',
      pathColor: '#f3e5c0',
      darkSkyTop: '#102438',
      darkSkyBottom: '#173752',
      darkGroundTop: '#1d4c70',
      darkGroundBottom: '#133550',
      preferredTypes: ['water', 'flying', 'electric', 'ice', 'grass', 'fairy'],
      bossName: 'Tide Master Marina',
      bossTitle: 'World 3 Boss',
      bossAvatarId: 131, // Lapras
      trainers: ['Swimmer Finn', 'Fisher Sal', 'Surfer Kora', 'Sailor Pete', 'Diver Nia', 'Parasol Faye', 'Breeder Milo', 'Capt. Briggs', 'Pearl Ace Cora', 'Tide Master Marina']
    },
    {
      id: 'mistwood',
      world: 4,
      name: 'Mistwood Hollow',
      subtitle: 'Twilight enchanted forest',
      range: [31, 40],
      size: 6,
      arena: 'night',
      accent: '#6d5bd0',
      skyTop: '#e3def7',
      skyBottom: '#eceaf6',
      groundTop: '#9c92d3',
      groundBottom: '#6f66a6',
      pathColor: '#ddd6ee',
      darkSkyTop: '#1a1630',
      darkSkyBottom: '#261f42',
      darkGroundTop: '#332a57',
      darkGroundBottom: '#231d3d',
      preferredTypes: ['ghost', 'poison', 'grass', 'dark', 'fairy', 'psychic'],
      bossName: 'Hollow Sage Vesper',
      bossTitle: 'World 4 Boss · Mega',
      bossAvatarId: 94, // Gengar
      bossMegaBaseId: 302, // Mega Sableye
      trainers: ['Hexer Willow', 'Herbalist Wren', 'Shadow Kip', 'Medium Opal', 'Forager Bram', 'Witch Iris', 'Lantern Jude', 'Mystic Sable', 'Nightshade Val', 'Hollow Sage Vesper']
    },
    {
      id: 'frostbite',
      world: 5,
      name: 'Frostbite Ridge',
      subtitle: 'Glacial alpine peaks',
      range: [41, 50],
      size: 6,
      arena: 'glacier',
      accent: '#2898b5',
      skyTop: '#dbf4fa',
      skyBottom: '#f2f9fc',
      groundTop: '#a8dcee',
      groundBottom: '#78b8d6',
      pathColor: '#e8f5fa',
      darkSkyTop: '#102530',
      darkSkyBottom: '#1a3847',
      darkGroundTop: '#264d61',
      darkGroundBottom: '#1b3847',
      preferredTypes: ['ice', 'water', 'steel', 'rock', 'flying', 'dragon'],
      bossName: 'Glacier Marshal Freya',
      bossTitle: 'World 5 Boss · Mega',
      bossAvatarId: 460, // Abomasnow
      bossMegaBaseId: 460, // Mega Abomasnow
      trainers: ['Skier Arne', 'Mountaineer Liv', 'Rime Scout Tor', 'Climber Soren', 'Ice Guard Astrid', 'Tundra Vet Knut', 'Frost Ace Ylva', 'Summit Scout Rolf', 'Avalanche Sigrid', 'Glacier Marshal Freya']
    },
    {
      id: 'caldera',
      world: 6,
      name: 'Obsidian Caldera',
      subtitle: 'Magma basin & forge',
      range: [51, 60],
      size: 6,
      arena: 'volcano',
      accent: '#c9402e',
      skyTop: '#fbe0d6',
      skyBottom: '#f5d2c1',
      groundTop: '#d7846c',
      groundBottom: '#9f4a3c',
      pathColor: '#e7c9b8',
      darkSkyTop: '#2d1414',
      darkSkyBottom: '#421e1a',
      darkGroundTop: '#592822',
      darkGroundBottom: '#3b1915',
      preferredTypes: ['fire', 'ground', 'rock', 'steel', 'dark', 'dragon'],
      bossName: 'Caldera Baron Vulcan',
      bossTitle: 'World 6 Boss · Mega',
      bossAvatarId: 229, // Houndoom
      bossMegaBaseId: 229, // Mega Houndoom
      trainers: ['Smith Ignis', 'Ember Scout Cyra', 'Forgehand Tal', 'Basalt Vet Rhea', 'Pyre Ace Zane', 'Ash Tracker Kade', 'Magma Guard Pyra', 'Lava Rider Orin', 'Cinder Lord Blaise', 'Caldera Baron Vulcan']
    },
    {
      id: 'stormspire',
      world: 7,
      name: 'Stormspire Peaks',
      subtitle: 'Skyward thunder citadel',
      range: [61, 70],
      size: 6,
      arena: 'sky',
      accent: '#d69e18',
      skyTop: '#f5f0cf',
      skyBottom: '#e7eff7',
      groundTop: '#b7c7df',
      groundBottom: '#8198be',
      pathColor: '#f6ecc9',
      darkSkyTop: '#161f33',
      darkSkyBottom: '#222d47',
      darkGroundTop: '#2e3c5c',
      darkGroundBottom: '#202b42',
      preferredTypes: ['electric', 'flying', 'dragon', 'fighting', 'steel', 'psychic'],
      bossName: 'Tempest Ace Skylar',
      bossTitle: 'World 7 Boss · Mega',
      bossAvatarId: 181, // Ampharos
      miniBossMegaBaseId: 18, // Mega Pidgeot
      bossMegaBaseId: 6, // Mega Charizard (Y/X picked deterministically)
      trainers: ['Volt Cadet Remy', 'Pilot Tessa', 'Storm Chaser Nico', 'Bolt Ace Kira', 'Cloud Guard Dane', 'Zephyr Vet Juno', 'Thunder Tactician Pax', 'Gale Knight Lyra', 'Sky Monarch Zephy', 'Tempest Ace Skylar']
    },
    {
      id: 'astral',
      world: 8,
      name: 'Astral Ruins',
      subtitle: 'Ancient cosmic sanctum',
      range: [71, 80],
      size: 6,
      arena: 'night',
      accent: '#9c4dca',
      skyTop: '#f1dff9',
      skyBottom: '#e6e3f8',
      groundTop: '#b59cd4',
      groundBottom: '#8465ad',
      pathColor: '#e8dff4',
      darkSkyTop: '#1e132c',
      darkSkyBottom: '#2d1c42',
      darkGroundTop: '#3e265a',
      darkGroundBottom: '#29193c',
      preferredTypes: ['psychic', 'ghost', 'fairy', 'dragon', 'dark', 'steel'],
      bossName: 'Oracle Celestine',
      bossTitle: 'World 8 Boss · Mega',
      bossAvatarId: 282, // Gardevoir
      miniBossMegaBaseId: 65, // Mega Alakazam
      bossMegaBaseId: 282, // Mega Gardevoir
      trainers: ['Rune Keeper Sol', 'Seer Astrid', 'Relic Hunter Dex', 'Comet Ace Vera', 'Starlight Monk Tao', 'Eclipse Guard Nyx', 'Nebula Scholar Elia', 'Chrono Vet Orion', 'Aegis Master Rhea', 'Oracle Celestine']
    },
    {
      id: 'circuit',
      world: 9,
      name: 'Champion Circuit',
      subtitle: 'Grand League colosseum',
      range: [81, 90],
      size: 6,
      arena: 'stadium',
      accent: '#c83b2e',
      skyTop: '#f9e2de',
      skyBottom: '#f4efe6',
      groundTop: '#d7a89f',
      groundBottom: '#b07569',
      pathColor: '#f6ebd4',
      darkSkyTop: '#261419',
      darkSkyBottom: '#351c22',
      darkGroundTop: '#47252d',
      darkGroundBottom: '#30181e',
      preferredTypes: ['dragon', 'steel', 'fire', 'water', 'dark', 'fairy', 'fighting', 'electric'],
      bossName: 'League Sovereign Marcus',
      bossTitle: 'World 9 Boss · Mega',
      bossAvatarId: 376, // Metagross
      miniBossMegaBaseId: 373, // Mega Salamence
      bossMegaBaseId: 376, // Mega Metagross
      trainers: ['Ace Trainer Kenji', 'Elite Rival Maya', 'Veteran Darius', 'Prodigy Elena', 'Strategist Victor', 'Tactician Serena', 'Finalist Leon', 'Vanguard Cynthia', 'Grand Ace Lance', 'League Sovereign Marcus']
    },
    {
      id: 'summit',
      world: 10,
      name: 'Summit of Legends',
      subtitle: 'Mythic apex finale',
      range: [91, 100],
      size: 6,
      arena: 'sky',
      accent: '#d49a08',
      skyTop: '#fbf2ce',
      skyBottom: '#eee9fa',
      groundTop: '#d7c38a',
      groundBottom: '#a68d52',
      pathColor: '#fff3cc',
      darkSkyTop: '#1f1c14',
      darkSkyBottom: '#2b2416',
      darkGroundTop: '#3e331f',
      darkGroundBottom: '#2a2214',
      preferredTypes: ['dragon', 'psychic', 'steel', 'ghost', 'dark', 'fairy', 'fire', 'electric'],
      bossName: 'Grand Champion Aurelia',
      bossTitle: 'Stage 100 Finale',
      bossAvatarId: 384, // Rayquaza
      miniBossMegaBaseId: 445, // Mega Garchomp
      bossMegaBaseId: 384, // Mega Rayquaza
      trainers: ['Myth Keeper Alaric', 'Sentinel Iona', 'Sovereign Drakon', 'Warden Celest', 'Apex Rival Kael', 'Archon Lyanna', 'Titan Lord Borin', 'Prime Ace Selene', 'Crown Keeper Theo', 'Grand Champion Aurelia']
    }
  ];

  // Secret Extreme Mode — 10 brutal worlds unlocked after clearing Stage 100!
  const EXTREME_BIOMES = [
    {
      id: 'e_ember', world: 1, name: 'Ashen Wastes', subtitle: 'Scorched obsidian frontier',
      range: [1, 10], size: 6, arena: 'e_ember', accent: '#dc2626',
      preferredTypes: ['fire', 'dark', 'ground', 'dragon', 'fighting'],
      bossName: 'Ember Reaver Vex', bossTitle: 'Extreme W1 Boss', bossAvatarId: 248,
      trainers: ['Cinder Stalker', 'Ash Duelist', 'Basalt Warden', 'Pyre Herald', 'Scorch Ace', 'Slag Knight', 'Magma Tactician', 'Flame Paragon', 'Furnace Lord', 'Ember Reaver Vex']
    },
    {
      id: 'e_abyss', world: 2, name: 'Abyssal Trench', subtitle: 'Crushing oceanic depths',
      range: [11, 20], size: 6, arena: 'e_abyss', accent: '#0284c7',
      preferredTypes: ['water', 'ice', 'dark', 'dragon', 'ghost'],
      bossName: 'Leviathan Lady Mara', bossTitle: 'Extreme W2 Boss', bossAvatarId: 382,
      trainers: ['Depth Hunter', 'Trench Mystic', 'Riptide Vet', 'Maelstrom Ace', 'Kraken Guard', 'Vortex Sage', 'Coral Sovereign', 'Abyss Knight', 'Tsunami Regent', 'Leviathan Lady Mara']
    },
    {
      id: 'e_iron', world: 3, name: 'Iron Foundry', subtitle: 'Relentless steel citadel',
      range: [21, 30], size: 6, arena: 'e_iron', accent: '#64748b',
      preferredTypes: ['steel', 'electric', 'fighting', 'ground', 'rock'],
      bossName: 'Steel Tyrant Korr', bossTitle: 'Extreme W3 Boss', bossAvatarId: 376,
      trainers: ['Forge Sentry', 'Alloy Duelist', 'Gear Tactician', 'Cobalt Ace', 'Anvil Warden', 'Chrome Knight', 'Dynamo Master', 'Tungsten Lord', 'Aegis General', 'Steel Tyrant Korr']
    },
    {
      id: 'e_dusk', world: 4, name: 'Eclipse Vale', subtitle: 'Crimson twilight ruins',
      range: [31, 40], size: 6, arena: 'e_dusk', accent: '#be123c',
      preferredTypes: ['ghost', 'dark', 'poison', 'psychic', 'fairy'],
      bossName: 'Dusk Sovereign Nyx', bossTitle: 'Extreme W4 Boss', bossAvatarId: 491,
      trainers: ['Shade Stalker', 'Blight Seer', 'Umbra Ace', 'Nightfall Mage', 'Hex Paragon', 'Phantom Duke', 'Moonless Sage', 'Obsidian Witch', 'Eclipse Archon', 'Dusk Sovereign Nyx']
    },
    {
      id: 'e_glacier', world: 5, name: 'Absolute Zero', subtitle: 'Frozen diamond peaks',
      range: [41, 50], size: 6, arena: 'e_glacier', accent: '#06b6d4',
      preferredTypes: ['ice', 'steel', 'water', 'dragon', 'flying'],
      bossName: 'Frost Empress Isolde', bossTitle: 'Extreme W5 Boss', bossAvatarId: 646,
      trainers: ['Cryo Duelist', 'Glacier Guard', 'Permafrost Ace', 'Blizzard Vet', 'Rime Tactician', 'Polar Knight', 'Shiver Sage', 'Hailstorm Lord', 'Aurora Warden', 'Frost Empress Isolde']
    },
    {
      id: 'e_tempest', world: 6, name: 'Chaos Tempest', subtitle: 'Storm-wracked sky spire',
      range: [51, 60], size: 6, arena: 'e_tempest', accent: '#7c3aed',
      preferredTypes: ['electric', 'flying', 'dragon', 'fighting', 'steel'],
      bossName: 'Storm Deity Zael', bossTitle: 'Extreme W6 Boss', bossAvatarId: 644,
      trainers: ['Gale Phantom', 'Thunder Ace', 'Cyclone Guard', 'Volt Paragon', 'Static Master', 'Squall General', 'Fulminant Lord', 'Ion Archon', 'Tempest Regent', 'Storm Deity Zael']
    },
    {
      id: 'e_prism', world: 7, name: 'Prism Nexus', subtitle: 'Fractured light labyrinth',
      range: [61, 70], size: 6, arena: 'e_prism', accent: '#c026d3',
      preferredTypes: ['fairy', 'psychic', 'dragon', 'ghost', 'steel'],
      bossName: 'Prism Oracle Lyra', bossTitle: 'Extreme W7 Boss', bossAvatarId: 716,
      trainers: ['Refract Seer', 'Quartz Ace', 'Mirror Sage', 'Crystal Guard', 'Radiant Monk', 'Aurora Knight', 'Nova Tactician', 'Chroma Archon', 'Spectrum Lord', 'Prism Oracle Lyra']
    },
    {
      id: 'e_void', world: 8, name: 'Null Horizon', subtitle: 'Edge of cosmic darkness',
      range: [71, 80], size: 6, arena: 'e_void', accent: '#6d28d9',
      preferredTypes: ['ghost', 'dark', 'dragon', 'poison', 'psychic'],
      bossName: 'Void Harbinger Mal', bossTitle: 'Extreme W8 Boss', bossAvatarId: 487,
      trainers: ['Rift Stalker', 'Warp Duelist', 'Entropy Ace', 'Singularity Vet', 'Abyssal Seer', 'Null Knight', 'Oblivion Sage', 'Event Warden', 'Dark Star Lord', 'Void Harbinger Mal']
    },
    {
      id: 'e_solar', world: 9, name: 'Solar Pantheon', subtitle: 'Blazing mythic colosseum',
      range: [81, 90], size: 6, arena: 'e_solar', accent: '#ea580c',
      preferredTypes: ['fire', 'dragon', 'steel', 'electric', 'fighting', 'fairy'],
      bossName: 'Solar Emperor Helios', bossTitle: 'Extreme W9 Boss', bossAvatarId: 1007,
      trainers: ['Corona Guard', 'Flare Champion', 'Sunforge Ace', 'Helios Knight', 'Nova General', 'Supernova Sage', 'Plasma Archon', 'Zenith Marshal', 'Radiant Titan', 'Solar Emperor Helios']
    },
    {
      id: 'e_zenith', world: 10, name: 'Crown Zenith', subtitle: 'Final trial of legends',
      range: [91, 100], size: 6, arena: 'e_zenith', accent: '#f59e0b',
      preferredTypes: ['dragon', 'psychic', 'steel', 'ghost', 'dark', 'fairy', 'poison', 'electric'],
      bossName: 'Ultimate Sovereign Aurelia', bossTitle: 'Extreme Stage 100', bossAvatarId: 384,
      trainers: ['Apex Sentinel', 'Mythic Paragon', 'Prime Arbiter', 'Celestial Lord', 'Infinite Ace', 'Eternal Warden', 'Omega Champion', 'Godslayer Kael', 'Origin Keeper', 'Ultimate Sovereign Aurelia']
    }
  ];

  // Deterministic PRNG (Mulberry32)
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function getStageSize(stage, mode = 'normal') {
    if (mode === 'extreme') return 6;
    if (stage <= 10) return 3;
    if (stage <= 20) return 4;
    if (stage <= 30) return 5;
    return 6;
  }

  function getHiddenCount(stage, mode = 'normal') {
    if (mode === 'extreme') return 6;
    if (stage <= 10) return 0;
    if (stage <= 20) return 1;
    if (stage <= 30) return 2;
    if (stage <= 40) return 3;
    if (stage <= 50) return 4;
    return 5;
  }

  function getBagConfig(stageNum, mode = 'normal') {
    if (mode === 'extreme') {
      return {
        playerBag: { potion: 1, super: 1, hyper: 1, revive: 1 },
        enemyBag:  { potion: 1, super: 1, hyper: 1, revive: 1 }
      };
    }
    let enemyBag;
    if (stageNum <= 20) enemyBag = { potion: 0, super: 0, hyper: 0, revive: 0 };
    else if (stageNum <= 70) enemyBag = { potion: 2, super: 1, hyper: 0, revive: 0 };
    else if (stageNum <= 90) enemyBag = { potion: 2, super: 1, hyper: 1, revive: 0 };
    else enemyBag = { potion: 2, super: 1, hyper: 1, revive: 1 };
    return {
      playerBag: { potion: 3, super: 2, hyper: 1, revive: 1 },
      enemyBag
    };
  }

  function getBiomeForStage(stage, mode = 'normal') {
    const list = mode === 'extreme' ? EXTREME_BIOMES : BIOMES;
    const idx = Math.max(0, Math.min(list.length - 1, Math.floor((stage - 1) / 10)));
    return list[idx];
  }

  function pickWeighted(rng, pool, preferTypes, usedIds) {
    const avail = pool.filter(p => !usedIds.has(p.id));
    const list = avail.length ? avail : pool;
    const weights = list.map(p => {
      const hasPref = p.t && p.t.some(t => preferTypes.includes(t));
      return hasPref ? 2.8 : 1.0;
    });
    const total = weights.reduce((s, w) => s + w, 0);
    let roll = rng() * total;
    for (let i = 0; i < list.length; i++) {
      roll -= weights[i];
      if (roll <= 0) return list[i];
    }
    return list[list.length - 1];
  }

  function pickMegaForm(megaMap, baseId, preferHighest = false) {
    const forms = megaMap[String(baseId)] || [];
    if (!forms.length) return null;
    if (forms.length === 1) return forms[0];
    if (preferHighest) {
      return forms.slice().sort((a, b) =>
        b.s.reduce((x, y) => x + y, 0) - a.s.reduce((x, y) => x + y, 0)
      )[0];
    }
    return forms[0];
  }

  // Smooth target BST range for every stage 1..100
  function getStageTargetBand(stage) {
    // Easy curve early (230–360) scaling steadily into Mythic finale (630–720)
    const t = (stage - 1) / 99;
    let center;
    if (stage <= 10) center = 265 + ((stage - 1) / 9) * 105;          // 265 → 370
    else if (stage <= 20) center = 355 + ((stage - 11) / 9) * 85;     // 355 → 440
    else if (stage <= 30) center = 415 + ((stage - 21) / 9) * 75;     // 415 → 490
    else if (stage <= 40) center = 460 + ((stage - 31) / 9) * 55;     // 460 → 515
    else if (stage <= 50) center = 490 + ((stage - 41) / 9) * 45;     // 490 → 535
    else if (stage <= 60) center = 515 + ((stage - 51) / 9) * 40;     // 515 → 555
    else if (stage <= 70) center = 535 + ((stage - 61) / 9) * 45;     // 535 → 580
    else if (stage <= 80) center = 560 + ((stage - 71) / 9) * 42;     // 560 → 602
    else if (stage <= 90) center = 585 + ((stage - 81) / 9) * 50;     // 585 → 635
    else center = 618 + ((stage - 91) / 9) * 74;                      // 618 → 692

    const isBoss = stage % 10 === 0;
    const isMiniBoss = stage % 5 === 0 && !isBoss;
    if (isBoss) center += 14;
    else if (isMiniBoss) center += 7;

    const spread = stage <= 30 ? 48 : stage <= 70 ? 42 : stage <= 90 ? 40 : 48;
    return {
      min: Math.round(center - spread),
      max: Math.round(center + spread),
      center: Math.round(center),
      allowLeg: stage >= 76,
      allowMyth: stage >= 91,
      progress: t
    };
  }

  // Late-game curated Mega bosses so Worlds 9 & 10 feel unforgettable
  const FIXED_MEGA_BOSSES = {
    40: 302, // Mega Sableye
    50: 460, // Mega Abomasnow
    60: 229, // Mega Houndoom
    65: 18,  // Mega Pidgeot
    70: 181, // Mega Ampharos
    75: 65,  // Mega Alakazam
    80: 282, // Mega Gardevoir
    85: 373, // Mega Salamence
    90: 376, // Mega Metagross
    95: 445, // Mega Garchomp
    96: 248, // Mega Tyranitar
    97: 149, // Mega Dragonite
    98: 485, // Mega Heatran
    99: 150, // Mega Mewtwo X
    100: 384 // Mega Rayquaza (Stage 100 Finale!)
  };

  // Brutal curated Legendary/Mythical + Mega teams for ALL of Stages 91–100
  const CURATED_FINALES = {
    91:  { ids: [487, 383, 644, 716, 485, 376], megaBaseId: 376, megaFormId: 10076, arena: 'sky' },      // Mega Metagross
    92:  { ids: [250, 643, 382, 1007, 792, 445], megaBaseId: 445, megaFormId: 10058, arena: 'volcano' }, // Mega Garchomp
    93:  { ids: [646, 382, 483, 1008, 717, 998], megaBaseId: 998, megaFormId: 10325, arena: 'glacier' }, // Mega Baxcalibur
    94:  { ids: [249, 791, 484, 716, 383, 491], megaBaseId: 491, megaFormId: 10312, arena: 'night' },    // Mega Darkrai
    95:  { ids: [1007, 792, 382, 483, 888, 373], megaBaseId: 373, megaFormId: 10089, arena: 'sky' },     // Mega Salamence
    96:  { ids: [383, 250, 644, 717, 890, 248], megaBaseId: 248, megaFormId: 10049, arena: 'volcano' },  // Mega Tyranitar
    97:  { ids: [487, 483, 1008, 716, 382, 801], megaBaseId: 801, megaFormId: 10317, arena: 'glacier' }, // Mega Magearna
    98:  { ids: [791, 792, 1007, 1008, 493, 718], megaBaseId: 718, megaFormId: 10301, arena: 'night' },  // Mega Zygarde
    99:  { ids: [150, 484, 487, 382, 383, 890], megaBaseId: 150, megaFormId: 10044, arena: 'night' },    // Mega Mewtwo Y
    100: { ids: [483, 384, 792, 717, 493, 890], megaBaseId: 384, megaFormId: 10079, arena: 'sky' }       // Mega Rayquaza (Grand Champion!)
  };

  function buildAdventureStages(data, specialForms) {
    const getBST = window.DEX_CONST.getBST;
    const byId = new Map(data.map(p => [p.id, p]));
    const megaMap = (specialForms && specialForms.mega) || {};
    const applyMega = window.DEX_PARTY_BATTLE.applyMegaForm;

    const stages = [];

    for (let stage = 1; stage <= TOTAL_STAGES; stage++) {
      const biome = getBiomeForStage(stage, 'normal');
      const localIdx = (stage - 1) % 10;
      const size = getStageSize(stage, 'normal');
      const hiddenCount = getHiddenCount(stage, 'normal');
      const isBoss = stage % 10 === 0;
      const isMiniBoss = stage % 5 === 0 && !isBoss;
      const trainerName = biome.trainers[localIdx] || `Trainer #${stage}`;
      const band = getStageTargetBand(stage);
      const rng = mulberry32(0xde04a100 + stage * 7919);

      let enemyIds = [];
      let enemyMegaFormId = null;
      let arena = biome.arena;

      if (CURATED_FINALES[stage]) {
        const c = CURATED_FINALES[stage];
        enemyIds = c.ids.filter(id => byId.has(id)).slice(0, size);
        enemyMegaFormId = c.megaFormId || null;
        if (c.arena) arena = c.arena;
      } else {
        // Reserve Mega boss Pokémon if applicable
        const fixedMegaBase = FIXED_MEGA_BOSSES[stage];
        let megaBasePoke = null;
        let megaForm = null;
        if (fixedMegaBase && byId.has(fixedMegaBase)) {
          megaBasePoke = byId.get(fixedMegaBase);
          megaForm = pickMegaForm(megaMap, fixedMegaBase, stage >= 95);
        }

        // Build candidate pool around target BST band
        let pool = data.filter(p => {
          const bst = getBST(p);
          if (bst < band.min || bst > band.max) return false;
          if (!band.allowLeg && p.leg) return false;
          if (!band.allowMyth && p.myth) return false;
          return true;
        });
        if (pool.length < size * 2) {
          pool = data.filter(p => {
            const bst = getBST(p);
            if (!band.allowLeg && p.leg) return false;
            if (!band.allowMyth && p.myth) return false;
            return Math.abs(bst - band.center) <= 95;
          });
        }
        if (pool.length < size) {
          pool = data.slice().sort((a, b) => Math.abs(getBST(a) - band.center) - Math.abs(getBST(b) - band.center)).slice(0, 40);
        }

        const used = new Set();
        if (megaBasePoke && megaForm) {
          used.add(megaBasePoke.id);
          enemyIds.push(megaBasePoke.id);
          enemyMegaFormId = megaForm.id;
        }

        // Avoid repeating same type excessively while keeping biome flavor
        const usedTypeCount = new Map();
        while (enemyIds.length < size) {
          let subPool = pool.filter(p => !used.has(p.id));
          if (stage >= 20) {
            const diverse = subPool.filter(p => p.t.every(tp => (usedTypeCount.get(tp) || 0) < 2));
            if (diverse.length >= 3) subPool = diverse;
          }
          const picked = pickWeighted(rng, subPool, biome.preferredTypes, used);
          used.add(picked.id);
          enemyIds.push(picked.id);
          for (const tp of picked.t) usedTypeCount.set(tp, (usedTypeCount.get(tp) || 0) + 1);
        }

        // Keep Mega near end/middle for dramatic pacing
        if (megaBasePoke && enemyIds.length > 2) {
          const acePos = isBoss ? enemyIds.length - 1 : Math.floor(enemyIds.length / 2);
          const idx = enemyIds.indexOf(megaBasePoke.id);
          if (idx >= 0 && idx !== acePos) {
            [enemyIds[idx], enemyIds[acePos]] = [enemyIds[acePos], enemyIds[idx]];
          }
        }
      }

      // Compute effective enemy team stats (accounting for Mega)
      const teamObjs = enemyIds.map(id => {
        const base = byId.get(id);
        const isMegaOwner = enemyMegaFormId && megaMap[String(id)] && megaMap[String(id)].some(f => Number(f.id) === Number(enemyMegaFormId));
        return applyMega(base, isMegaOwner ? enemyMegaFormId : null);
      }).filter(Boolean);

      const totalBst = teamObjs.reduce((s, p) => s + getBST(p), 0);
      const avgBst = Math.round(totalBst / Math.max(1, teamObjs.length));
      const ace = teamObjs.slice().sort((a, b) => getBST(b) - getBST(a))[0] || teamObjs[0];

      // Difficulty tier label
      let tierLabel = 'Beginner';
      if (stage >= 91) tierLabel = 'Nightmare';
      else if (stage >= 81) tierLabel = 'Champion';
      else if (stage >= 66) tierLabel = 'Master';
      else if (stage >= 51) tierLabel = 'Elite';
      else if (stage >= 31) tierLabel = 'Veteran';
      else if (stage >= 16) tierLabel = 'Challenger';
      else if (stage >= 6) tierLabel = 'Rookie';

      stages.push({
        stage,
        mode: 'normal',
        size,
        hiddenCount,
        world: biome.world,
        biomeId: biome.id,
        biomeName: biome.name,
        biomeAccent: biome.accent,
        arena,
        trainerName,
        badgeLabel: stage === 100 ? 'Grand Finale' : isBoss ? biome.bossTitle : isMiniBoss ? 'Mini-Boss' : `World ${biome.world}`,
        isBoss,
        isMiniBoss,
        tierLabel,
        aiSmart: stage >= 91,
        enemyIds,
        enemyMegaFormId,
        avgBst,
        totalBst,
        aceId: ace ? (ace.baseId || ace.id) : enemyIds[0],
        aceArtId: ace ? (ace.artId || ace.id) : enemyIds[0],
        aceName: ace ? ace.n : '',
        hasMega: !!enemyMegaFormId
      });
    }

    return stages;
  }

  // Secret Extreme Mode: 100 brutal 6v6 stages — ALL 6 opponent Pokémon hidden before battle!
  const EXTREME_MEGA_POOL = [
    150, 384, 718, 376, 373, 445, 248, 149, 485, 491, 801, 807, 998, 719, 380, 381, 130, 260, 254, 257, 448, 282, 65, 94, 6, 3, 9, 306, 212
  ];

  const EXTREME_FINALES = {
    98:  { ids: [493, 718, 1007, 1008, 791, 792], megaBaseId: 718, megaFormId: 10301 }, // Mega Zygarde
    99:  { ids: [150, 493, 890, 382, 383, 487],   megaBaseId: 150, megaFormId: 10044 }, // Mega Mewtwo Y
    100: { ids: [493, 384, 890, 1008, 1007, 717], megaBaseId: 384, megaFormId: 10079 }  // Mega Rayquaza (Ultimate!)
  };

  function buildExtremeStages(data, specialForms) {
    const getBST = window.DEX_CONST.getBST;
    const byId = new Map(data.map(p => [p.id, p]));
    const megaMap = (specialForms && specialForms.mega) || {};
    const applyMega = window.DEX_PARTY_BATTLE.applyMegaForm;

    const eliteBasePool = data.filter(p => getBST(p) >= 570);
    const megaEligible = EXTREME_MEGA_POOL.filter(id => byId.has(id) && (megaMap[String(id)] || []).length > 0);
    const stages = [];

    for (let stage = 1; stage <= TOTAL_STAGES; stage++) {
      const biome = getBiomeForStage(stage, 'extreme');
      const localIdx = (stage - 1) % 10;
      const isBoss = stage % 10 === 0;
      const isMiniBoss = stage % 5 === 0 && !isBoss;
      const trainerName = biome.trainers[localIdx] || `Extreme Trainer #${stage}`;
      const rng = mulberry32(0xe878e100 + stage * 9311);

      let enemyIds = [];
      let enemyMegaFormId = null;

      if (EXTREME_FINALES[stage]) {
        const c = EXTREME_FINALES[stage];
        enemyIds = c.ids.filter(id => byId.has(id));
        enemyMegaFormId = c.megaFormId;
      } else {
        // Brutal BST floor: starts ~580–640 at E1, climbs to 650–720+ titans in E51–E100!
        const minBst = stage <= 15 ? 570 : stage <= 35 ? 595 : stage <= 60 ? 600 : stage <= 80 ? 630 : 660;
        const target = 605 + ((stage - 1) / 99) * 85;
        let pool = eliteBasePool.filter(p => getBST(p) >= minBst);
        if (pool.length < 18) pool = eliteBasePool.filter(p => getBST(p) >= 600);

        // Give every Extreme stage (except E1-E4 non-bosses, or actually ALL Extreme E5+ and bosses!) a real Mega powerhouse
        const useMega = stage >= 5 || isBoss;
        const used = new Set();
        let megaBasePoke = null;
        if (useMega && megaEligible.length) {
          // Stronger Megas as stages rise!
          const sortedMegas = megaEligible.slice().sort((a, b) => {
            const ba = Math.max(...(megaMap[String(a)] || []).map(f => f.s.reduce((x, y) => x + y, 0)));
            const bb = Math.max(...(megaMap[String(b)] || []).map(f => f.s.reduce((x, y) => x + y, 0)));
            return stage >= 50 ? bb - ba : ba - bb;
          });
          const windowLen = Math.min(sortedMegas.length, stage >= 70 ? 8 : 14);
          const pickId = sortedMegas[Math.floor(rng() * windowLen)];
          const form = pickMegaForm(megaMap, pickId, stage >= 40);
          if (form) {
            megaBasePoke = byId.get(pickId);
            enemyMegaFormId = form.id;
            enemyIds.push(pickId);
            used.add(pickId);
          }
        }

        // Fill remaining slots weighted toward high BST + biome types + diverse types
        const usedTypes = new Map();
        if (megaBasePoke) megaBasePoke.t.forEach(tp => usedTypes.set(tp, 1));
        while (enemyIds.length < 6) {
          let sub = pool.filter(p => !used.has(p.id));
          const diverse = sub.filter(p => p.t.every(tp => (usedTypes.get(tp) || 0) < 2));
          if (diverse.length >= 6) sub = diverse;
          // Strongly bias toward the strongest titans near target BST
          const ranked = sub.slice().sort((a, b) => Math.abs(getBST(a) - target) - Math.abs(getBST(b) - target));
          const shortlist = ranked.slice(0, Math.max(8, Math.min(22, ranked.length)));
          const picked = pickWeighted(rng, shortlist, biome.preferredTypes, used);
          used.add(picked.id);
          enemyIds.push(picked.id);
          picked.t.forEach(tp => usedTypes.set(tp, (usedTypes.get(tp) || 0) + 1));
        }

        // Keep Mega shuffled unpredictably among the 6 hidden slots!
        for (let i = enemyIds.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          [enemyIds[i], enemyIds[j]] = [enemyIds[j], enemyIds[i]];
        }
      }

      const teamObjs = enemyIds.map(id => {
        const base = byId.get(id);
        const isMegaOwner = enemyMegaFormId && megaMap[String(id)] && megaMap[String(id)].some(f => Number(f.id) === Number(enemyMegaFormId));
        return applyMega(base, isMegaOwner ? enemyMegaFormId : null);
      }).filter(Boolean);

      const totalBst = teamObjs.reduce((s, p) => s + getBST(p), 0);
      const avgBst = Math.round(totalBst / Math.max(1, teamObjs.length));
      const ace = teamObjs.slice().sort((a, b) => getBST(b) - getBST(a))[0] || teamObjs[0];

      stages.push({
        stage,
        mode: 'extreme',
        size: 6,
        hiddenCount: 6, // ALL 6 opponent Pokémon hidden before battle!
        world: biome.world,
        biomeId: biome.id,
        biomeName: biome.name,
        biomeAccent: biome.accent,
        arena: biome.arena,
        trainerName,
        badgeLabel: stage === 100 ? 'Extreme Finale' : isBoss ? biome.bossTitle : isMiniBoss ? 'Extreme Mini-Boss' : `Extreme W${biome.world}`,
        isBoss,
        isMiniBoss,
        tierLabel: stage >= 81 ? 'Apex' : stage >= 51 ? 'Abyssal' : 'Extreme',
        aiSmart: true,
        enemyIds,
        enemyMegaFormId,
        avgBst,
        totalBst,
        aceId: ace ? (ace.baseId || ace.id) : enemyIds[0],
        aceArtId: ace ? (ace.artId || ace.id) : enemyIds[0],
        aceName: ace ? ace.n : '',
        hasMega: !!enemyMegaFormId
      });
    }

    return stages;
  }

  function defaultProgressMap() {
    const out = {};
    for (const id of ALL_PROFILE_IDS) {
      out[id] = { highestCleared: 0, completedAt: null, updatedAt: 0 };
    }
    return out;
  }

  class AdventureManager {
    constructor(data, specialForms) {
      this.data = data || [];
      this.byId = new Map(this.data.map(p => [p.id, p]));
      this.specialForms = specialForms || { mega: {} };
      this.stages = buildAdventureStages(this.data, this.specialForms);
      this.extremeStages = buildExtremeStages(this.data, this.specialForms);
      this.progress = this._loadProgressFrom(STORAGE_KEY);
      this.extremeProgress = this._loadProgressFrom(EXTREME_STORAGE_KEY);
      this.draftTeams = this._loadTeamsFrom(TEAMS_KEY);
      this.extremeDraftTeams = this._loadTeamsFrom(EXTREME_TEAMS_KEY);
      this.cloudSync = null;
      this.listeners = new Set();
    }

    attachCloudSync(sync) {
      this.cloudSync = sync;
    }

    onChange(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    _emit() {
      for (const fn of this.listeners) {
        try { fn(); } catch {}
      }
    }

    _loadProgressFrom(key) {
      const base = defaultProgressMap();
      try {
        const raw = localStorage.getItem(key);
        if (!raw) return base;
        const parsed = JSON.parse(raw);
        for (const id of ALL_PROFILE_IDS) {
          const entry = parsed && parsed[id];
          if (entry && typeof entry === 'object') {
            const hc = Math.max(0, Math.min(TOTAL_STAGES, Math.floor(Number(entry.highestCleared) || 0)));
            base[id] = {
              highestCleared: hc,
              completedAt: entry.completedAt ? Number(entry.completedAt) : null,
              updatedAt: entry.updatedAt ? Number(entry.updatedAt) : 0
            };
          }
        }
      } catch {}
      return base;
    }

    _saveProgress(mode = 'normal') {
      try {
        const key = mode === 'extreme' ? EXTREME_STORAGE_KEY : STORAGE_KEY;
        const map = mode === 'extreme' ? this.extremeProgress : this.progress;
        localStorage.setItem(key, JSON.stringify(map));
      } catch {}
    }

    _loadTeamsFrom(key) {
      try {
        const raw = localStorage.getItem(key);
        const parsed = raw ? JSON.parse(raw) : {};
        return parsed && typeof parsed === 'object' ? parsed : {};
      } catch {
        return {};
      }
    }

    _saveTeams(mode = 'normal') {
      try {
        const key = mode === 'extreme' ? EXTREME_TEAMS_KEY : TEAMS_KEY;
        const map = mode === 'extreme' ? this.extremeDraftTeams : this.draftTeams;
        localStorage.setItem(key, JSON.stringify(map));
      } catch {}
    }

    getStages(mode = 'normal') {
      return mode === 'extreme' ? this.extremeStages : this.stages;
    }

    getStage(stageNum, mode = 'normal') {
      const list = this.getStages(mode);
      return list[Math.max(0, Math.min(TOTAL_STAGES - 1, Number(stageNum) - 1))] || list[0];
    }

    getProgress(profileId, mode = 'normal') {
      const map = mode === 'extreme' ? this.extremeProgress : this.progress;
      const entry = map[profileId] || { highestCleared: 0, completedAt: null, updatedAt: 0 };
      const highestCleared = Math.max(0, Math.min(TOTAL_STAGES, entry.highestCleared || 0));
      return {
        highestCleared,
        nextStage: Math.min(TOTAL_STAGES, highestCleared + 1),
        completed: highestCleared >= TOTAL_STAGES,
        completedAt: entry.completedAt || null,
        updatedAt: entry.updatedAt || 0
      };
    }

    isCompleted(profileId, mode = 'normal') {
      return this.getProgress(profileId, mode).completed;
    }

    isExtremeUnlocked(profileId) {
      return this.getProgress(profileId, 'normal').completed;
    }

    isStageUnlocked(profileId, stageNum, mode = 'normal') {
      if (mode === 'extreme' && !this.isExtremeUnlocked(profileId)) return false;
      const prog = this.getProgress(profileId, mode);
      return Number(stageNum) <= prog.highestCleared + 1;
    }

    isStageCleared(profileId, stageNum, mode = 'normal') {
      const prog = this.getProgress(profileId, mode);
      return Number(stageNum) <= prog.highestCleared;
    }

    recordVictory(profileId, stageNum, mode = 'normal') {
      if (!ALL_PROFILE_IDS.includes(profileId)) return { isNewClear: false, justCompletedAll: false };
      const isExt = mode === 'extreme';
      const sNum = Math.max(1, Math.min(TOTAL_STAGES, Math.floor(Number(stageNum))));
      const map = isExt ? this.extremeProgress : this.progress;
      const cur = map[profileId] || { highestCleared: 0, completedAt: null, updatedAt: 0 };
      const prevHighest = cur.highestCleared || 0;
      const isNewClear = sNum > prevHighest;
      const nextHighest = Math.max(prevHighest, sNum);
      const justCompletedAll = prevHighest < TOTAL_STAGES && nextHighest >= TOTAL_STAGES;

      if (isNewClear || justCompletedAll) {
        cur.highestCleared = nextHighest;
        if (justCompletedAll && !cur.completedAt) {
          cur.completedAt = Date.now();
        }
        cur.updatedAt = Date.now();
        map[profileId] = cur;
        this._saveProgress(mode);
        // Keep Normal Adventure Firestore write strictly matching existing published rules
        if (!isExt && this.cloudSync && typeof this.cloudSync.saveAdventureProgress === 'function') {
          this.cloudSync.saveAdventureProgress(profileId, cur.highestCleared, cur.completedAt);
        }
        this._emit();
      }
      return { isNewClear, justCompletedAll, highestCleared: cur.highestCleared };
    }

    applyRemoteProgress(profileId, remote) {
      if (!ALL_PROFILE_IDS.includes(profileId) || !remote || typeof remote !== 'object') return false;
      const remoteHC = Math.max(0, Math.min(TOTAL_STAGES, Math.floor(Number(remote.highestCleared) || 0)));
      const remoteCompletedAt = remote.completedAt ? Number(remote.completedAt) : null;
      const cur = this.progress[profileId] || { highestCleared: 0, completedAt: null, updatedAt: 0 };

      let changed = false;
      if (remoteHC > (cur.highestCleared || 0)) {
        cur.highestCleared = remoteHC;
        changed = true;
      }
      if (remoteCompletedAt && (!cur.completedAt || remoteCompletedAt < cur.completedAt)) {
        cur.completedAt = remoteCompletedAt;
        changed = true;
      }
      if (changed) {
        cur.updatedAt = Date.now();
        this.progress[profileId] = cur;
        this._saveProgress('normal');
        this._emit();
      }
      return changed;
    }

    // Per-stage draft team (never alters trainer's main Party)
    getStageTeam(profileId, stageNum, mode = 'normal') {
      const stage = this.getStage(stageNum, mode);
      const store = mode === 'extreme' ? this.extremeDraftTeams : this.draftTeams;
      const profMap = store[profileId];
      const saved = profMap && profMap[String(stage.stage)];
      if (!saved || !Array.isArray(saved.ids)) {
        return { ids: [], megaFormId: null };
      }
      const validIds = saved.ids
        .map(Number)
        .filter(id => this.byId.has(id))
        .slice(0, stage.size);
      const megaFormId = this._sanitizeMega(validIds, saved.megaFormId);
      return { ids: validIds, megaFormId };
    }

    setStageTeam(profileId, stageNum, ids, megaFormId = null, mode = 'normal') {
      const stage = this.getStage(stageNum, mode);
      const store = mode === 'extreme' ? this.extremeDraftTeams : this.draftTeams;
      if (!store[profileId]) store[profileId] = {};
      const validIds = (ids || [])
        .map(Number)
        .filter(id => this.byId.has(id))
        .slice(0, stage.size);
      const cleanMega = this._sanitizeMega(validIds, megaFormId);
      store[profileId][String(stage.stage)] = { ids: validIds, megaFormId: cleanMega };
      this._saveTeams(mode);
      return { ids: validIds, megaFormId: cleanMega };
    }

    _sanitizeMega(ids, formId) {
      const num = Number(formId);
      if (!Number.isInteger(num) || num <= 0) return null;
      const megaMap = this.specialForms.mega || {};
      for (const spId of ids) {
        const forms = megaMap[String(spId)] || [];
        if (forms.some(f => Number(f.id) === num)) return num;
      }
      return null;
    }

    getMegaOptionsFor(speciesId) {
      const megaMap = this.specialForms.mega || {};
      return megaMap[String(speciesId)] || [];
    }

    buildEnemyTeam(stageNum, mode = 'normal') {
      const stage = this.getStage(stageNum, mode);
      const megaMap = this.specialForms.mega || {};
      const applyMega = window.DEX_PARTY_BATTLE.applyMegaForm;
      return stage.enemyIds.map(id => {
        const base = this.byId.get(id);
        const isMegaOwner = stage.enemyMegaFormId && megaMap[String(id)] && megaMap[String(id)].some(f => Number(f.id) === Number(stage.enemyMegaFormId));
        return applyMega(base, isMegaOwner ? stage.enemyMegaFormId : null);
      }).filter(Boolean);
    }

    buildPlayerTeam(profileId, stageNum, mode = 'normal') {
      const { ids, megaFormId } = this.getStageTeam(profileId, stageNum, mode);
      const megaMap = this.specialForms.mega || {};
      const applyMega = window.DEX_PARTY_BATTLE.applyMegaForm;
      return ids.map(id => {
        const base = this.byId.get(id);
        const isMegaOwner = megaFormId && megaMap[String(id)] && megaMap[String(id)].some(f => Number(f.id) === Number(megaFormId));
        return applyMega(base, isMegaOwner ? megaFormId : null);
      }).filter(Boolean);
    }

    // Helpful smart counter builder (respects exact stage size + picks 1 Mega on later stages)
    suggestCounterTeam(stageNum, existingIds = [], existingMega = null, mode = 'normal') {
      const stage = this.getStage(stageNum, mode);
      const enemyTeam = this.buildEnemyTeam(stageNum, mode);
      const visibleCount = Math.max(0, enemyTeam.length - (stage.hiddenCount || 0));
      const visibleTeam = enemyTeam.slice(0, visibleCount);
      const getBST = window.DEX_CONST.getBST;
      const chooseBestMove = window.DEX_BATTLE.chooseBestMove;
      const applyMega = window.DEX_PARTY_BATTLE.applyMegaForm;
      const megaMap = this.specialForms.mega || {};

      const chosen = existingIds.filter(id => this.byId.has(id)).slice(0, stage.size);
      const used = new Set(chosen);

      const allowAutoLeg = mode === 'extreme' || stage.stage >= 65;
      const maxAutoBst = mode === 'extreme' ? 999 : (stage.stage <= 15 ? stage.avgBst + 110 : stage.stage <= 35 ? stage.avgBst + 130 : stage.stage <= 60 ? stage.avgBst + 150 : 999);
      let pool = this.data.filter(p => !used.has(p.id) && (allowAutoLeg || (!p.leg && !p.myth)) && getBST(p) <= maxAutoBst);
      if (pool.length < stage.size * 3) {
        pool = this.data.filter(p => !used.has(p.id));
      }
      const candidates = pool
        .map(p => {
          let edge = 0;
          if (visibleTeam.length) {
            for (const e of visibleTeam) {
              const mA = chooseBestMove(p, e);
              const mB = chooseBestMove(e, p);
              edge += (mA.primary.mult - mB.primary.mult) * 28;
              const atkRatio = mA.atkStat / Math.max(30, mA.defStat);
              const defRatio = mB.atkStat / Math.max(30, mB.defStat);
              edge += (atkRatio - defRatio) * 18;
            }
            edge /= visibleTeam.length;
          }
          const target = Math.min(720, Math.max(360, stage.avgBst + 45));
          const bstBonus = (getBST(p) - target) * 0.12;
          return { p, score: edge + bstBonus };
        })
        .sort((a, b) => b.score - a.score);

      const usedTypes = new Set(chosen.flatMap(id => (this.byId.get(id)?.t || [])));
      for (const c of candidates) {
        if (chosen.length >= stage.size) break;
        const freshTypeCount = c.p.t.filter(t => !usedTypes.has(t)).length;
        if (freshTypeCount === 0 && usedTypes.size < 8 && candidates.length > stage.size * 2) continue;
        chosen.push(c.p.id);
        used.add(c.p.id);
        c.p.t.forEach(t => usedTypes.add(t));
      }
      for (const c of candidates) {
        if (chosen.length >= stage.size) break;
        if (used.has(c.p.id)) continue;
        chosen.push(c.p.id);
        used.add(c.p.id);
      }

      let megaFormId = this._sanitizeMega(chosen, existingMega);
      if (!megaFormId && (mode === 'extreme' || stage.hasMega || stage.stage >= 40)) {
        let best = null;
        for (const id of chosen) {
          const forms = megaMap[String(id)] || [];
          for (const f of forms) {
            const mObj = applyMega(this.byId.get(id), f.id);
            const bst = getBST(mObj);
            if (!best || bst > best.bst) best = { id: f.id, bst };
          }
        }
        if (best) megaFormId = best.id;
      }

      return { ids: chosen, megaFormId };
    }
  }

  window.DEX_ADVENTURE = {
    TOTAL_STAGES,
    BIOMES,
    EXTREME_BIOMES,
    AdventureManager,
    getStageSize,
    getHiddenCount,
    getBagConfig,
    getBiomeForStage
  };
})();
