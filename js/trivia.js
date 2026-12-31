/* ============================================================================
   DEXORA — Randomized Pokémon Trivia Engine & High Score Manager
   Generates 10 unique, factually verified multiple-choice questions per round
   across Easy, Medium, and Hard modes using all 1,025 species + special forms.
   ============================================================================ */

(function () {
  const {
    TYPES, REGIONS, STAT_LABELS, STARTER_IDS,
    getDefensiveProfile, getBST, formatDex, formatSlug, capitalize
  } = window.DEX_CONST;

  const MODES = ['easy', 'medium', 'hard', 'extreme'];
  const QUESTIONS_PER_ROUND = 10;
  const SCORES_KEY = 'dexora-trivia-scores-v1';

  const MODE_META = {
    easy: {
      id: 'easy',
      label: 'Easy',
      subtitle: 'Silhouettes, starters, classic types & iconic Pokémon',
      accent: '#16a34a',
      badge: 'Trainer'
    },
    medium: {
      id: 'medium',
      label: 'Medium',
      subtitle: 'All 9 regions, evolutions, matchups & Mega/G-Max trivia',
      accent: '#d97706',
      badge: 'Ace Trainer'
    },
    hard: {
      id: 'hard',
      label: 'Hard',
      subtitle: 'Base stats, abilities, Pokédex numbers & entry clues',
      accent: '#dc2626',
      badge: 'Champion'
    },
    extreme: {
      id: 'extreme',
      label: 'Extreme',
      subtitle: 'Exact stats, Dex #±5, evo levels, weights, Hidden Abilities & growth rates',
      accent: '#7c3aed',
      badge: 'Grandmaster'
    }
  };

  function shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function pickDistinct(arr, count, excludeFn) {
    const pool = shuffle(arr.filter(item => !excludeFn || !excludeFn(item)));
    return pool.slice(0, count);
  }

  function maskNameInText(text, name) {
    if (!text) return '';
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return text.replace(new RegExp(escaped, 'gi'), '_____');
  }

  function buildIndices(data) {
    const byId = new Map(data.map(p => [p.id, p]));
    const megaMap = (window.SPECIAL_FORMS && window.SPECIAL_FORMS.mega) || {};
    const gmaxMap = (window.SPECIAL_FORMS && window.SPECIAL_FORMS.gmax) || {};
    const starterSet = new Set(STARTER_IDS || []);
    const allRegionNames = Object.values(REGIONS).map(r => r.name);

    const easyPool = data.filter(p =>
      p.g <= 3 || starterSet.has(p.id) || p.leg || p.myth || getBST(p) >= 525
    );
    const iconicIds = [
      1, 4, 6, 7, 9, 25, 26, 39, 52, 54, 59, 65, 68, 94, 129, 130, 131, 133, 143, 149, 150, 151,
      152, 155, 158, 175, 197, 212, 248, 249, 250, 252, 255, 258, 282, 306, 321, 376, 384,
      387, 390, 393, 445, 448, 493, 495, 498, 501, 571, 650, 653, 656, 658, 677, 700, 722, 725, 728, 778, 810, 813, 816, 887, 906, 909, 912
    ];
    const iconicPool = iconicIds.map(id => byId.get(id)).filter(Boolean);

    const evoChildren = data.filter(p => p.pf && byId.has(p.pf));
    const evoParents = evoChildren.map(c => ({ child: c, parent: byId.get(c.pf) }));

    const dualTypes = data.filter(p => p.t.length === 2);
    const megaList = Object.keys(megaMap).map(id => byId.get(Number(id))).filter(Boolean);
    const dualMegaList = megaList.filter(p => (megaMap[String(p.id)] || []).length >= 2);
    const gmaxList = Object.keys(gmaxMap).map(id => byId.get(Number(id))).filter(Boolean);

    // Mega evolutions whose types differ from their base form
    const typeShiftMegas = [];
    for (const [spId, forms] of Object.entries(megaMap)) {
      const base = byId.get(Number(spId));
      if (!base) continue;
      const baseKey = base.t.slice().sort().join('/');
      for (const f of forms) {
        if (f.t.slice().sort().join('/') !== baseKey) {
          typeShiftMegas.push({ base, form: f });
        }
      }
    }

    // Unique genus strings (exactly 1 species has that genus)
    const genusCount = new Map();
    for (const p of data) {
      if (!p.gn) continue;
      genusCount.set(p.gn, (genusCount.get(p.gn) || 0) + 1);
    }
    const uniqueGenusPool = data.filter(p => p.gn && genusCount.get(p.gn) === 1 && p.d);

    // Unique abilities map (ability slug -> count of species that have it)
    const abilityCount = new Map();
    for (const p of data) {
      for (const [slug] of (p.ab || [])) {
        abilityCount.set(slug, (abilityCount.get(slug) || 0) + 1);
      }
    }

    // Quad weaknesses & immunities
    const quadWeakPool = [];
    const immunePool = [];
    for (const p of data) {
      const prof = getDefensiveProfile(p.t);
      const quads = Object.entries(prof).filter(([, m]) => m >= 4).map(([t]) => t);
      const imms = Object.entries(prof).filter(([, m]) => m === 0).map(([t]) => t);
      if (quads.length) quadWeakPool.push({ p, quads, prof });
      if (imms.length) immunePool.push({ p, imms, prof });
    }

    // Rare Hidden Abilities (owned as a Hidden Ability by 1..6 species)
    const hiddenAbilityCount = new Map();
    for (const p of data) {
      for (const [slug, isHidden] of (p.ab || [])) {
        if (isHidden) hiddenAbilityCount.set(slug, (hiddenAbilityCount.get(slug) || 0) + 1);
      }
    }
    const rareHiddenAbilityPool = [];
    for (const p of data) {
      for (const [slug, isHidden] of (p.ab || [])) {
        if (isHidden && (hiddenAbilityCount.get(slug) || 0) <= 6) {
          rareHiddenAbilityPool.push({ p, slug });
        }
      }
    }

    // Mega forms that gain a NEW ability not present on the base form
    const megaNewAbility = [];
    const allMegaAbilities = new Set();
    for (const [spId, forms] of Object.entries(megaMap)) {
      const base = byId.get(Number(spId));
      if (!base) continue;
      const baseAbs = new Set((base.ab || []).map(a => a[0]));
      for (const f of forms) {
        if (!f.ab || !f.ab[0]) continue;
        allMegaAbilities.add(f.ab[0]);
        if (!baseAbs.has(f.ab[0])) {
          megaNewAbility.push({ base, form: f, slug: f.ab[0] });
        }
      }
    }

    // Exact evolution conditions (pure level-up & specific non-level methods)
    const lvEvos = evoParents.filter(e => e.child.ed && /^Lv\. \d+$/.test(e.child.ed));
    const specificEvos = evoParents.filter(e => e.child.ed && !/^Lv\. \d+$/.test(e.child.ed) && e.child.ed !== 'Special');
    const allSpecificEvoLabels = Array.from(new Set(specificEvos.map(e => e.child.ed)));

    // Growth rate display labels
    const growthLabels = {
      'slow-then-very-fast': 'Erratic',
      'fast': 'Fast',
      'medium': 'Medium Fast',
      'medium-slow': 'Medium Slow',
      'slow': 'Slow',
      'fast-then-very-slow': 'Fluctuating'
    };

    // Real capture-rate tiers across all species
    const capRateTiers = Array.from(new Set(data.map(p => p.cap).filter(v => Number.isFinite(v)))).sort((a, b) => a - b);

    // Real base happiness values across all species
    const hapValues = Array.from(new Set(data.map(p => p.hap).filter(v => Number.isFinite(v)))).sort((a, b) => a - b);

    return {
      data, byId, megaMap, gmaxMap, starterSet, allRegionNames,
      easyPool, iconicPool, evoParents, dualTypes,
      megaList, dualMegaList, gmaxList, typeShiftMegas,
      uniqueGenusPool, abilityCount, quadWeakPool, immunePool,
      rareHiddenAbilityPool, megaNewAbility, allMegaAbilities: Array.from(allMegaAbilities),
      lvEvos, specificEvos, allSpecificEvoLabels, growthLabels, capRateTiers, hapValues
    };
  }

  function makeQuestion(opts) {
    // opts: { category, prompt, subtext, artId, artAlt, silhouette, quote, options, answer, explanation }
    const unique = [];
    const seen = new Set();
    for (const o of opts.options) {
      if (!o || seen.has(o)) continue;
      seen.add(o);
      unique.push(o);
    }
    if (unique.length !== 4 || !seen.has(opts.answer)) return null;
    return {
      category: opts.category || 'Trivia',
      prompt: opts.prompt,
      subtext: opts.subtext || '',
      artId: opts.artId || null,
      artAlt: opts.artAlt || 'Pokémon',
      silhouette: !!opts.silhouette,
      quote: opts.quote || '',
      options: shuffle(unique),
      answer: opts.answer,
      explanation: opts.explanation || ''
    };
  }

  function buildGenerators(idx) {
    const {
      data, byId, megaMap, gmaxMap, starterSet, allRegionNames,
      easyPool, iconicPool, evoParents, dualTypes,
      megaList, dualMegaList, gmaxList, typeShiftMegas,
      uniqueGenusPool, abilityCount, quadWeakPool, immunePool,
      rareHiddenAbilityPool, megaNewAbility, allMegaAbilities,
      lvEvos, specificEvos, allSpecificEvoLabels, growthLabels, capRateTiers, hapValues
    } = idx;

    // ------------------------------------------------------------------
    // EASY generators
    // ------------------------------------------------------------------
    const easyGens = [
      // Silhouette ("Who's That Pokémon?")
      () => {
        const p = pick(iconicPool);
        const wrong = pickDistinct(easyPool, 3, x => x.id === p.id || x.ec === p.ec).map(x => x.n);
        return makeQuestion({
          category: 'Silhouette',
          prompt: "Who's that Pokémon?",
          artId: p.id,
          artAlt: p.n,
          silhouette: true,
          options: [p.n, ...wrong],
          answer: p.n,
          explanation: `It's ${p.n} (${formatDex(p.id)}), the ${p.gn} from ${REGIONS[p.g].name}!`
        });
      },
      // Primary type
      () => {
        const p = pick(iconicPool);
        const ans = capitalize(p.t[0]);
        const wrong = pickDistinct(TYPES, 3, t => p.t.includes(t)).map(capitalize);
        return makeQuestion({
          category: 'Types',
          prompt: `Which type is ${p.n}?`,
          artId: p.id,
          artAlt: p.n,
          options: [ans, ...wrong],
          answer: ans,
          explanation: `${p.n} is a ${p.t.map(capitalize).join(' / ')}-type Pokémon.`
        });
      },
      // Simple evolution
      () => {
        const easyEvos = evoParents.filter(e => e.parent.g <= 3 && !e.child.leg);
        const { child, parent } = pick(easyEvos.length ? easyEvos : evoParents);
        const wrong = pickDistinct(easyPool, 3, x => x.id === child.id || x.ec === child.ec).map(x => x.n);
        return makeQuestion({
          category: 'Evolution',
          prompt: `What does ${parent.n} evolve into?`,
          artId: parent.id,
          artAlt: parent.n,
          options: [child.n, ...wrong],
          answer: child.n,
          explanation: `${parent.n} evolves into ${child.n}${child.ed ? ` (${child.ed})` : ''}.`
        });
      },
      // Region of origin
      () => {
        const p = pick(iconicPool.filter(x => x.g <= 4));
        const ans = REGIONS[p.g].name;
        const wrong = pickDistinct(allRegionNames, 3, r => r === ans);
        return makeQuestion({
          category: 'Regions',
          prompt: `Which region did ${p.n} originate from?`,
          artId: p.id,
          artAlt: p.n,
          options: [ans, ...wrong],
          answer: ans,
          explanation: `${p.n} first appeared in the ${ans} region (${REGIONS[p.g].gen}).`
        });
      },
      // Which can Mega Evolve?
      () => {
        const p = pick(megaList.filter(x => x.g <= 4));
        const wrong = pickDistinct(easyPool, 3, x => megaMap[String(x.id)] || x.id === p.id).map(x => x.n);
        return makeQuestion({
          category: 'Mega Evolution',
          prompt: 'Which of these Pokémon can Mega Evolve?',
          options: [p.n, ...wrong],
          answer: p.n,
          explanation: `${p.n} can Mega Evolve into ${megaMap[String(p.id)].map(f => f.n).join(' or ')}!`
        });
      },
      // Which has a Gigantamax form?
      () => {
        const p = pick(gmaxList);
        const wrong = pickDistinct(easyPool, 3, x => gmaxMap[String(x.id)] || x.id === p.id).map(x => x.n);
        return makeQuestion({
          category: 'Gigantamax',
          prompt: 'Which of these Pokémon has a Gigantamax form?',
          options: [p.n, ...wrong],
          answer: p.n,
          explanation: `${p.n} can transform into ${gmaxMap[String(p.id)][0].n}!`
        });
      },
      // Legendary check
      () => {
        const legs = data.filter(p => p.leg && p.g <= 4);
        const p = pick(legs);
        const wrong = pickDistinct(easyPool, 3, x => x.leg || x.myth || getBST(x) >= 580).map(x => x.n);
        return makeQuestion({
          category: 'Legendaries',
          prompt: 'Which of these is a Legendary Pokémon?',
          options: [p.n, ...wrong],
          answer: p.n,
          explanation: `${p.n} (${formatDex(p.id)}) is a Legendary Pokémon from ${REGIONS[p.g].name}.`
        });
      }
    ];

    // ------------------------------------------------------------------
    // MEDIUM generators
    // ------------------------------------------------------------------
    const medGens = [
      // Silhouette across all regions
      () => {
        const p = pick(data.filter(x => getBST(x) >= 400));
        const wrong = pickDistinct(data, 3, x => x.id === p.id || x.ec === p.ec || x.t[0] !== p.t[0]).map(x => x.n);
        return makeQuestion({
          category: 'Silhouette',
          prompt: "Who's that Pokémon?",
          artId: p.id,
          artAlt: p.n,
          silhouette: true,
          options: [p.n, ...wrong],
          answer: p.n,
          explanation: `That silhouette is ${p.n} (${formatDex(p.id)}) from ${REGIONS[p.g].name}.`
        });
      },
      // Secondary type
      () => {
        const p = pick(dualTypes);
        const ans = capitalize(p.t[1]);
        const wrong = pickDistinct(TYPES, 3, t => p.t.includes(t)).map(capitalize);
        return makeQuestion({
          category: 'Dual Types',
          prompt: `Besides ${capitalize(p.t[0])}, what is ${p.n}'s second type?`,
          artId: p.id,
          artAlt: p.n,
          options: [ans, ...wrong],
          answer: ans,
          explanation: `${p.n} is a ${p.t.map(capitalize).join(' / ')} Pokémon.`
        });
      },
      // Pre-evolution
      () => {
        const { child, parent } = pick(evoParents);
        const wrong = pickDistinct(data, 3, x => x.id === parent.id || x.ec === child.ec).map(x => x.n);
        return makeQuestion({
          category: 'Evolution',
          prompt: `Which Pokémon evolves directly into ${child.n}?`,
          artId: child.id,
          artAlt: child.n,
          options: [parent.n, ...wrong],
          answer: parent.n,
          explanation: `${parent.n} evolves into ${child.n}${child.ed ? ` (${child.ed})` : ''}.`
        });
      },
      // Origin region (all 9 regions)
      () => {
        const p = pick(data);
        const ans = REGIONS[p.g].name;
        const wrong = pickDistinct(allRegionNames, 3, r => r === ans);
        return makeQuestion({
          category: 'Regions',
          prompt: `Which region is ${p.n} originally from?`,
          artId: p.id,
          artAlt: p.n,
          options: [ans, ...wrong],
          answer: ans,
          explanation: `${p.n} (${formatDex(p.id)}) debuted in ${ans} (${REGIONS[p.g].gen}).`
        });
      },
      // Super-effective matchup
      () => {
        const p = pick(data);
        const prof = getDefensiveProfile(p.t);
        const weaks = Object.entries(prof).filter(([, m]) => m >= 2).map(([t]) => t);
        const nonWeaks = Object.entries(prof).filter(([, m]) => m < 2).map(([t]) => t);
        if (!weaks.length || nonWeaks.length < 3) return null;
        const ansT = pick(weaks);
        const mult = prof[ansT];
        const wrong = pickDistinct(nonWeaks, 3).map(capitalize);
        return makeQuestion({
          category: 'Type Matchup',
          prompt: `Which type is super effective against ${p.n}?`,
          artId: p.id,
          artAlt: p.n,
          options: [capitalize(ansT), ...wrong],
          answer: capitalize(ansT),
          explanation: `${capitalize(ansT)} deals ${mult}× damage to ${p.n} (${p.t.map(capitalize).join(' / ')}).`
        });
      },
      // Genus / Category
      () => {
        const p = pick(uniqueGenusPool);
        const wrong = pickDistinct(data, 3, x => x.id === p.id || x.gn === p.gn).map(x => x.n);
        return makeQuestion({
          category: 'Pokédex',
          prompt: `Which Pokémon is known as the "${p.gn}"?`,
          options: [p.n, ...wrong],
          answer: p.n,
          explanation: `${p.n} (${formatDex(p.id)}) is classified as the ${p.gn}.`
        });
      },
      // Dual Mega Evolution
      () => {
        if (!dualMegaList.length) return null;
        const p = pick(dualMegaList);
        const wrong = pickDistinct(megaList, 3, x => (megaMap[String(x.id)] || []).length >= 2 || x.id === p.id).map(x => x.n);
        const forms = megaMap[String(p.id)].map(f => f.n).join(' & ');
        return makeQuestion({
          category: 'Mega Evolution',
          prompt: 'Which of these Pokémon has more than one Mega Evolution?',
          options: [p.n, ...wrong],
          answer: p.n,
          explanation: `${p.n} has multiple Mega Evolutions: ${forms}!`
        });
      },
      // Exact type combo
      () => {
        const p = pick(dualTypes);
        const combo = p.t.map(capitalize).join(' / ');
        const wrong = pickDistinct(data, 3, x =>
          x.t.length === 2 && x.t.slice().sort().join('/') === p.t.slice().sort().join('/')
        ).map(x => x.n);
        return makeQuestion({
          category: 'Dual Types',
          prompt: `Which Pokémon has the exact type combination ${combo}?`,
          options: [p.n, ...wrong],
          answer: p.n,
          explanation: `${p.n} is a ${combo}-type Pokémon from ${REGIONS[p.g].name}.`
        });
      }
    ];

    // ------------------------------------------------------------------
    // HARD generators
    // ------------------------------------------------------------------
    const hardGens = [
      // Base Stat Showdown (strict gap >= 10)
      () => {
        const statIdx = Math.floor(Math.random() * 6);
        const statName = STAT_LABELS[statIdx];
        const useBst = Math.random() < 0.28;
        const scoreFn = p => useBst ? getBST(p) : p.s[statIdx];
        const label = useBst ? 'Base Stat Total (BST)' : `Base ${statName}`;
        const picked = pickDistinct(data, 4);
        picked.sort((a, b) => scoreFn(b) - scoreFn(a));
        if (scoreFn(picked[0]) - scoreFn(picked[1]) < 10) return null;
        return makeQuestion({
          category: 'Base Stats',
          prompt: `Which Pokémon has the highest ${label}?`,
          options: picked.map(x => x.n),
          answer: picked[0].n,
          explanation: `${picked[0].n} leads with ${scoreFn(picked[0])} ${label} (runner-up: ${picked[1].n} at ${scoreFn(picked[1])}).`
        });
      },
      // Ability identification
      () => {
        const p = pick(data.filter(x => (x.ab || []).length > 0));
        const [abSlug, isHidden] = pick(p.ab);
        const abLabel = formatSlug(abSlug);
        const wrong = pickDistinct(data, 3, x =>
          x.id === p.id || (x.ab || []).some(([s]) => s === abSlug)
        ).map(x => x.n);
        return makeQuestion({
          category: 'Abilities',
          prompt: `Which Pokémon can have the ${isHidden ? 'Hidden ' : ''}Ability "${abLabel}"?`,
          options: [p.n, ...wrong],
          answer: p.n,
          explanation: `${p.n} can have ${abLabel}${isHidden ? ' as its Hidden Ability' : ''}.`
        });
      },
      // National Pokédex number
      () => {
        const p = pick(data);
        const ans = formatDex(p.id);
        const candidates = new Set();
        let tries = 0;
        while (candidates.size < 3 && tries < 30) {
          tries++;
          const delta = (Math.floor(Math.random() * 60) + 7) * (Math.random() < 0.5 ? -1 : 1);
          const num = p.id + delta;
          if (num >= 1 && num <= 1025 && num !== p.id) candidates.add(formatDex(num));
        }
        if (candidates.size < 3) return null;
        return makeQuestion({
          category: 'Pokédex #',
          prompt: `What is ${p.n}'s National Pokédex number?`,
          artId: p.id,
          artAlt: p.n,
          options: [ans, ...candidates],
          answer: ans,
          explanation: `${p.n} is ${ans} in the National Pokédex (${REGIONS[p.g].name}).`
        });
      },
      // Pokédex flavor text clue
      () => {
        const p = pick(data.filter(x => x.d && x.d.length >= 45 && x.d.length <= 180));
        const masked = maskNameInText(p.d, p.n);
        if (masked.toLowerCase().includes(p.n.toLowerCase())) return null;
        const wrong = pickDistinct(data, 3, x => x.id === p.id || x.ec === p.ec).map(x => x.n);
        return makeQuestion({
          category: 'Dex Entry',
          prompt: 'Which Pokémon is described by this Pokédex entry?',
          quote: masked,
          options: [p.n, ...wrong],
          answer: p.n,
          explanation: `That Pokédex entry describes ${p.n} (${formatDex(p.id)}).`
        });
      },
      // Mega Evolution type shift
      () => {
        if (!typeShiftMegas.length) return null;
        const { base, form } = pick(typeShiftMegas);
        const ans = form.t.map(capitalize).join(' / ');
        const wrongSet = new Set();
        wrongSet.add(base.t.map(capitalize).join(' / '));
        let tries = 0;
        while (wrongSet.size < 3 && tries < 30) {
          tries++;
          const t1 = pick(TYPES);
          const t2 = Math.random() < 0.7 ? pick(TYPES.filter(t => t !== t1)) : null;
          const combo = t2 ? [t1, t2].map(capitalize).join(' / ') : capitalize(t1);
          if (combo !== ans) wrongSet.add(combo);
        }
        return makeQuestion({
          category: 'Mega Types',
          prompt: `What type(s) does ${form.n} have?`,
          artId: form.id,
          artAlt: form.n,
          options: [ans, ...Array.from(wrongSet).slice(0, 3)],
          answer: ans,
          explanation: `${base.n} changes from ${base.t.map(capitalize).join(' / ')} to ${ans} as ${form.n}!`
        });
      },
      // 4× Weakness
      () => {
        const { p, quads, prof } = pick(quadWeakPool);
        const ansT = pick(quads);
        const nonQuad = Object.entries(prof).filter(([, m]) => m < 4).map(([t]) => t);
        const wrong = pickDistinct(nonQuad, 3).map(capitalize);
        return makeQuestion({
          category: '4× Weakness',
          prompt: `Which type deals 4× damage to ${p.n}?`,
          artId: p.id,
          artAlt: p.n,
          options: [capitalize(ansT), ...wrong],
          answer: capitalize(ansT),
          explanation: `Because ${p.n} is ${p.t.map(capitalize).join(' / ')}, ${capitalize(ansT)} hits it for 4× damage.`
        });
      },
      // Immunity (0× damage)
      () => {
        const { p, imms, prof } = pick(immunePool);
        const ansT = pick(imms);
        const nonImm = Object.entries(prof).filter(([, m]) => m > 0).map(([t]) => t);
        const wrong = pickDistinct(nonImm, 3).map(capitalize);
        return makeQuestion({
          category: 'Immunity',
          prompt: `Which attacking type deals 0× damage to ${p.n}?`,
          artId: p.id,
          artAlt: p.n,
          options: [capitalize(ansT), ...wrong],
          answer: capitalize(ansT),
          explanation: `${p.n} (${p.t.map(capitalize).join(' / ')}) is completely immune to ${capitalize(ansT)}-type moves.`
        });
      },
      // Obscure silhouette (Gen 4-9)
      () => {
        const pool = data.filter(x => x.g >= 4);
        const p = pick(pool);
        const wrong = pickDistinct(pool, 3, x => x.id === p.id || x.ec === p.ec).map(x => x.n);
        return makeQuestion({
          category: 'Silhouette',
          prompt: "Who's that Pokémon?",
          artId: p.id,
          artAlt: p.n,
          silhouette: true,
          options: [p.n, ...wrong],
          answer: p.n,
          explanation: `It's ${p.n} (${formatDex(p.id)}) from the ${REGIONS[p.g].name} region!`
        });
      },
      // Capture rate showdown
      () => {
        const picked = pickDistinct(data, 4);
        picked.sort((a, b) => a.cap - b.cap);
        if (picked[1].cap - picked[0].cap < 30) return null;
        return makeQuestion({
          category: 'Capture Rate',
          prompt: 'Which of these Pokémon is the HARDEST to catch (lowest Capture Rate)?',
          options: picked.map(x => x.n),
          answer: picked[0].n,
          explanation: `${picked[0].n} has a Capture Rate of ${picked[0].cap}/255 (next lowest: ${picked[1].n} at ${picked[1].cap}/255).`
        });
      }
    ];

    // ------------------------------------------------------------------
    // EXTREME generators (no artwork, exact numbers & obscure mechanics)
    // ------------------------------------------------------------------
    function tightNumericOptions(val, min, max, minStep, maxStep, fmt = v => String(v)) {
      const vals = new Set([val]);
      let tries = 0;
      while (vals.size < 4 && tries < 60) {
        tries++;
        const step = minStep + Math.floor(Math.random() * (maxStep - minStep + 1));
        const sign = Math.random() < 0.5 ? -1 : 1;
        const cand = val + sign * step;
        if (cand >= min && cand <= max && cand !== val) vals.add(cand);
      }
      if (vals.size < 4) return null;
      return Array.from(vals).map(fmt);
    }

    const extremeGens = [
      // 1. Exact Base Stat value (tight ±2..±12 distractors, no artwork)
      () => {
        const p = pick(data);
        const statIdx = Math.floor(Math.random() * 6);
        const statName = STAT_LABELS[statIdx];
        const val = p.s[statIdx];
        const spread = Math.max(4, Math.min(12, Math.round(val * 0.14)));
        const opts = tightNumericOptions(val, Math.max(1, val - spread - 6), val + spread + 6, 2, spread);
        if (!opts) return null;
        return makeQuestion({
          category: 'Exact Base Stat',
          prompt: `What is ${p.n}'s exact Base ${statName} stat?`,
          options: opts,
          answer: String(val),
          explanation: `${p.n} has a Base ${statName} of ${val} (BST: ${getBST(p)}).`
        });
      },
      // 2. Razor-close Base Stat Showdown (gap 1..5 points only, no artwork)
      () => {
        const statIdx = Math.floor(Math.random() * 6);
        const statName = STAT_LABELS[statIdx];
        for (let attempt = 0; attempt < 10; attempt++) {
          const anchor = pick(data);
          const closePool = data.filter(x => x.id !== anchor.id && Math.abs(x.s[statIdx] - anchor.s[statIdx]) <= 12);
          if (closePool.length < 3) continue;
          const others = pickDistinct(closePool, 3);
          const group = [anchor, ...others].sort((a, b) => b.s[statIdx] - a.s[statIdx]);
          const gap = group[0].s[statIdx] - group[1].s[statIdx];
          if (gap < 1 || gap > 5) continue;
          return makeQuestion({
            category: 'Stat Photo-Finish',
            prompt: `Which Pokémon has the HIGHEST Base ${statName}? (Top two are within 5 points!)`,
            options: group.map(x => x.n),
            answer: group[0].n,
            explanation: `${group[0].n} wins by just ${gap} point${gap === 1 ? '' : 's'}: ${group[0].s[statIdx]} vs ${group[1].n}'s ${group[1].s[statIdx]}.`
          });
        }
        return null;
      },
      // 3. Exact National Pokédex # (±1 to ±5 neighbors, no artwork)
      () => {
        const p = pick(data);
        const ans = formatDex(p.id);
        const vals = new Set([p.id]);
        let tries = 0;
        while (vals.size < 4 && tries < 40) {
          tries++;
          const delta = (Math.floor(Math.random() * 5) + 1) * (Math.random() < 0.5 ? -1 : 1);
          const num = p.id + delta;
          if (num >= 1 && num <= 1025 && num !== p.id) vals.add(num);
        }
        if (vals.size < 4) return null;
        return makeQuestion({
          category: 'Dex # ±5',
          prompt: `What is ${p.n}'s exact National Pokédex number?`,
          options: Array.from(vals).map(formatDex),
          answer: ans,
          explanation: `${p.n} is ${ans} in the National Pokédex (${REGIONS[p.g].name}).`
        });
      },
      // 4. Exact Evolution Level (Lv. N with ±1..±4 distractors, no artwork)
      () => {
        if (!lvEvos.length) return null;
        const { child, parent } = pick(lvEvos);
        const lv = Number(child.ed.replace('Lv. ', ''));
        if (!Number.isInteger(lv) || lv < 2) return null;
        const opts = tightNumericOptions(lv, Math.max(2, lv - 6), Math.min(100, lv + 6), 1, 4, v => `Lv. ${v}`);
        if (!opts) return null;
        return makeQuestion({
          category: 'Exact Evo Level',
          prompt: `At what exact level does ${parent.n} evolve into ${child.n}?`,
          options: opts,
          answer: `Lv. ${lv}`,
          explanation: `${parent.n} evolves into ${child.n} at Lv. ${lv}.`
        });
      },
      // 5. Exact Non-Level Evolution Condition (items, trade, friendship, time, etc.)
      () => {
        if (specificEvos.length < 4) return null;
        const { child, parent } = pick(specificEvos);
        const ans = child.ed;
        const wrong = pickDistinct(allSpecificEvoLabels, 3, lbl => lbl === ans);
        return makeQuestion({
          category: 'Evo Condition',
          prompt: `What exact method evolves ${parent.n} into ${child.n}?`,
          options: [ans, ...wrong],
          answer: ans,
          explanation: `${parent.n} evolves into ${child.n} via: ${ans}.`
        });
      },
      // 6. Obscure Hidden Ability (owned as Hidden by 1..6 species, no artwork)
      () => {
        if (!rareHiddenAbilityPool.length) return null;
        const { p, slug } = pick(rareHiddenAbilityPool);
        const abLabel = formatSlug(slug);
        const wrong = pickDistinct(data, 3, x =>
          x.id === p.id || (x.ab || []).some(([s]) => s === slug)
        ).map(x => x.n);
        return makeQuestion({
          category: 'Hidden Ability',
          prompt: `Which Pokémon has "${abLabel}" as its Hidden Ability?`,
          options: [p.n, ...wrong],
          answer: p.n,
          explanation: `${p.n} (${formatDex(p.id)}) has ${abLabel} as its Hidden Ability.`
        });
      },
      // 7. Mega Evolution New Ability (72 Megas with brand-new ability, no artwork)
      () => {
        if (!megaNewAbility.length) return null;
        const { base, form, slug } = pick(megaNewAbility);
        const ans = formatSlug(slug);
        const baseAbs = new Set((base.ab || []).map(a => a[0]));
        const wrong = pickDistinct(allMegaAbilities, 3, s => s === slug || baseAbs.has(s)).map(formatSlug);
        return makeQuestion({
          category: 'Mega Ability',
          prompt: `What new Ability does ${form.n} gain when Mega Evolving?`,
          options: [ans, ...wrong],
          answer: ans,
          explanation: `${base.n} gains the Ability ${ans} upon Mega Evolving into ${form.n}.`
        });
      },
      // 8. Exact Weight in kilograms (tightly clustered, no artwork)
      () => {
        const p = pick(data.filter(x => x.w >= 5));
        const kg = p.w; // hectograms (divide by 10 for kg)
        const minStep = Math.max(1, Math.round(kg * 0.04));
        const maxStep = Math.max(minStep + 5, Math.round(kg * 0.18));
        const fmt = hg => `${(hg / 10).toFixed(1)} kg`;
        const opts = tightNumericOptions(kg, Math.max(1, kg - maxStep - 5), kg + maxStep + 10, minStep, maxStep, fmt);
        if (!opts) return null;
        return makeQuestion({
          category: 'Exact Weight',
          prompt: `How much does ${p.n} weigh (according to the Pokédex)?`,
          options: opts,
          answer: fmt(kg),
          explanation: `${p.n} weighs ${fmt(kg)} (${(kg * 0.220462).toFixed(1)} lbs).`
        });
      },
      // 9. Exact Height in meters (tightly clustered, no artwork)
      () => {
        const p = pick(data.filter(x => x.h >= 3));
        const dm = p.h; // decimeters (divide by 10 for m)
        const minStep = Math.max(1, Math.round(dm * 0.08));
        const maxStep = Math.max(minStep + 2, Math.round(dm * 0.3));
        const fmt = v => `${(v / 10).toFixed(1)} m`;
        const opts = tightNumericOptions(dm, Math.max(1, dm - maxStep - 2), dm + maxStep + 4, minStep, maxStep, fmt);
        if (!opts) return null;
        return makeQuestion({
          category: 'Exact Height',
          prompt: `How tall is ${p.n} (according to the Pokédex)?`,
          options: opts,
          answer: fmt(dm),
          explanation: `${p.n} stands ${fmt(dm)} tall.`
        });
      },
      // 10. Base Experience Yield (bx, tightly clustered, no artwork)
      () => {
        const p = pick(data.filter(x => x.bx > 0));
        const bx = p.bx;
        const spread = Math.max(8, Math.min(28, Math.round(bx * 0.16)));
        const opts = tightNumericOptions(bx, Math.max(20, bx - spread - 12), bx + spread + 16, 3, spread);
        if (!opts) return null;
        return makeQuestion({
          category: 'Base Exp Yield',
          prompt: `What is ${p.n}'s Base Experience yield?`,
          options: opts,
          answer: String(bx),
          explanation: `Defeating ${p.n} yields a base of ${bx} Experience points.`
        });
      },
      // 11. Experience Growth Rate Group (no artwork)
      () => {
        const keys = Object.keys(growthLabels);
        // Prefer rarer growth rates 40% of the time for extra difficulty
        const rarePool = data.filter(x => ['fast-then-very-slow', 'slow-then-very-fast', 'fast'].includes(x.gr));
        const p = (Math.random() < 0.4 && rarePool.length) ? pick(rarePool) : pick(data.filter(x => growthLabels[x.gr]));
        const ans = growthLabels[p.gr];
        const wrong = pickDistinct(keys, 3, k => k === p.gr).map(k => growthLabels[k]);
        return makeQuestion({
          category: 'Growth Rate',
          prompt: `Which Experience Growth Rate group does ${p.n} belong to?`,
          options: [ans, ...wrong],
          answer: ans,
          explanation: `${p.n} levels up using the ${ans} growth rate group.`
        });
      },
      // 12. Exact Capture Rate / Base Friendship (no artwork)
      () => {
        if (Math.random() < 0.6) {
          const p = pick(data.filter(x => x.cap > 3 && x.cap < 255));
          const ans = String(p.cap);
          const idxCap = capRateTiers.indexOf(p.cap);
          const nearby = capRateTiers.filter((v, i) => v !== p.cap && Math.abs(i - idxCap) <= 5);
          const wrong = (nearby.length >= 3 ? pickDistinct(nearby, 3) : pickDistinct(capRateTiers, 3, v => v === p.cap)).map(String);
          return makeQuestion({
            category: 'Exact Capture Rate',
            prompt: `What is ${p.n}'s exact Capture Rate (out of 255)?`,
            options: [ans, ...wrong],
            answer: ans,
            explanation: `${p.n} has a Capture Rate of ${ans}/255.`
          });
        }
        const nonDefault = data.filter(x => x.hap !== 70);
        const p = (Math.random() < 0.65 && nonDefault.length) ? pick(nonDefault) : pick(data);
        const ans = String(p.hap);
        const wrong = pickDistinct(hapValues, 3, v => v === p.hap).map(String);
        return makeQuestion({
          category: 'Base Friendship',
          prompt: `What is ${p.n}'s Base Friendship (Happiness) value?`,
          options: [ans, ...wrong],
          answer: ans,
          explanation: `${p.n} starts with a Base Friendship of ${ans}.`
        });
      }
    ];

    return { easy: easyGens, medium: medGens, hard: hardGens, extreme: extremeGens };
  }

  function generateQuiz(mode, data, count = QUESTIONS_PER_ROUND) {
    const safeMode = MODES.includes(mode) ? mode : 'easy';
    const idx = buildIndices(data);
    const gens = shuffle(buildGenerators(idx)[safeMode]);
    const questions = [];
    const seenPrompts = new Set();
    const seenArt = new Set();
    let attempts = 0;

    while (questions.length < count && attempts < 140) {
      attempts++;
      const gen = gens[attempts % gens.length];
      let q = null;
      try { q = gen(); } catch { q = null; }
      if (!q) continue;
      if (seenPrompts.has(q.prompt)) continue;
      if (q.artId && seenArt.has(q.artId) && attempts < 90) continue;
      seenPrompts.add(q.prompt);
      if (q.artId) seenArt.add(q.artId);
      questions.push(q);
    }
    return shuffle(questions).slice(0, count);
  }

  // ------------------------------------------------------------------
  // Top 3 High Score Storage (localStorage + optional Firestore sync)
  // ------------------------------------------------------------------
  const MAX_TOP = 3;

  function emptyScores() {
    return { easy: [], medium: [], hard: [], extreme: [] };
  }

  function sanitizeScoreEntry(e) {
    if (!e || typeof e !== 'object') return null;
    const score = Number(e.score);
    if (!Number.isInteger(score) || score < 0 || score > QUESTIONS_PER_ROUND) return null;
    if (typeof e.profileId !== 'string' || !e.profileId) return null;
    return {
      score,
      profileId: e.profileId,
      name: String(e.name || e.profileId).slice(0, 40),
      avatarId: Number(e.avatarId) || 25,
      at: Number(e.at) || Date.now()
    };
  }

  function sortAndTrimTop(list) {
    const seen = new Set();
    const cleaned = [];
    for (const raw of (Array.isArray(list) ? list : [list])) {
      const e = sanitizeScoreEntry(raw);
      if (!e) continue;
      // Deduplicate identical synced entries
      const key = `${e.profileId}|${e.score}|${Math.floor(e.at / 1000)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      cleaned.push(e);
    }
    cleaned.sort((a, b) => b.score - a.score || a.at - b.at);
    return cleaned.slice(0, MAX_TOP);
  }

  function loadScores() {
    const out = emptyScores();
    try {
      const raw = localStorage.getItem(SCORES_KEY);
      if (!raw) return out;
      const parsed = JSON.parse(raw);
      for (const m of MODES) {
        const topVal = parsed && parsed[`${m}Top`];
        const legacyVal = parsed && parsed[m];
        const combined = [];
        if (Array.isArray(topVal)) combined.push(...topVal);
        if (Array.isArray(legacyVal)) combined.push(...legacyVal);
        else if (legacyVal && typeof legacyVal === 'object') combined.push(legacyVal);
        out[m] = sortAndTrimTop(combined);
      }
    } catch {}
    return out;
  }

  function saveScores(scores) {
    try {
      const payload = {};
      for (const m of MODES) {
        const arr = sortAndTrimTop(scores[m]);
        payload[m] = arr[0] || null; // Legacy #1 compatibility
        payload[`${m}Top`] = arr;
      }
      localStorage.setItem(SCORES_KEY, JSON.stringify(payload));
    } catch {}
  }

  class TriviaScoreManager {
    constructor() {
      this.scores = loadScores(); // { easy: [...], medium: [...], hard: [...], extreme: [...] }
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

    emit() {
      for (const fn of this.listeners) {
        try { fn(this.getAll()); } catch {}
      }
    }

    // Returns #1 entry per mode (backward compatible)
    getAll() {
      return {
        easy: this.scores.easy[0] ? { ...this.scores.easy[0] } : null,
        medium: this.scores.medium[0] ? { ...this.scores.medium[0] } : null,
        hard: this.scores.hard[0] ? { ...this.scores.hard[0] } : null,
        extreme: this.scores.extreme[0] ? { ...this.scores.extreme[0] } : null
      };
    }

    // Returns Top 3 array per mode
    getAllTop() {
      const out = {};
      for (const m of MODES) {
        out[m] = (this.scores[m] || []).map(e => ({ ...e }));
      }
      return out;
    }

    getModeScore(mode) {
      return this.scores[mode] && this.scores[mode][0] ? { ...this.scores[mode][0] } : null;
    }

    getModeTop(mode) {
      return (this.scores[mode] || []).map(e => ({ ...e }));
    }

    mergeRemote(remote) {
      if (!remote || typeof remote !== 'object') return false;
      let changed = false;
      for (const m of MODES) {
        const cur = this.scores[m] || [];
        const candidates = [...cur];
        if (Array.isArray(remote[`${m}Top`])) candidates.push(...remote[`${m}Top`]);
        if (Array.isArray(remote[m])) candidates.push(...remote[m]);
        else if (remote[m] && typeof remote[m] === 'object') candidates.push(remote[m]);
        const merged = sortAndTrimTop(candidates);
        if (JSON.stringify(merged) !== JSON.stringify(cur)) {
          this.scores[m] = merged;
          changed = true;
        }
      }
      if (changed) {
        saveScores(this.scores);
        this.emit();
      }
      return changed;
    }

    recordResult(mode, score, profile) {
      if (!MODES.includes(mode) || !profile) {
        return { outcome: 'none', rank: 0, prev: null, current: null, top: [] };
      }
      const prevTop = this.getModeTop(mode);
      const prevBest = prevTop[0] || null;
      const entry = {
        score: Math.max(0, Math.min(QUESTIONS_PER_ROUND, Number(score) || 0)),
        profileId: profile.id,
        name: profile.name,
        avatarId: profile.avatarId,
        at: Date.now()
      };

      const merged = sortAndTrimTop([...prevTop, entry]);
      const rank = merged.findIndex(e => e.profileId === entry.profileId && e.score === entry.score && Math.abs(e.at - entry.at) <= 1000) + 1;
      const madeTop3 = rank >= 1 && rank <= MAX_TOP;

      if (madeTop3) {
        this.scores[mode] = merged;
        saveScores(this.scores);
        if (this.cloudSync && this.cloudSync.saveTriviaScores) {
          this.cloudSync.saveTriviaScores(this.getAll(), this.getAllTop());
        }
        this.emit();
      }

      if (!prevBest) {
        return { outcome: 'first', rank: 1, prev: null, current: entry, top: merged };
      }
      if (rank === 1 && entry.score > prevBest.score) {
        const beatOther = prevBest.profileId !== profile.id;
        return { outcome: beatOther ? 'beat_other' : 'beat_self', rank: 1, prev: prevBest, current: entry, top: merged };
      }
      if (entry.score === prevBest.score) {
        return { outcome: 'tied', rank: Math.max(1, rank), prev: prevBest, current: entry, top: merged };
      }
      if (madeTop3) {
        return { outcome: 'top3', rank, prev: prevBest, current: entry, top: merged };
      }
      return { outcome: 'below', rank: 0, prev: prevBest, current: prevBest, top: prevTop };
    }
  }

  window.DEX_TRIVIA = {
    MODES,
    MODE_META,
    QUESTIONS_PER_ROUND,
    MAX_TOP,
    generateQuiz,
    TriviaScoreManager
  };
})();
