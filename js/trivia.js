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

  const MODES = ['easy', 'medium', 'hard'];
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

    return {
      data, byId, megaMap, gmaxMap, starterSet, allRegionNames,
      easyPool, iconicPool, evoParents, dualTypes,
      megaList, dualMegaList, gmaxList, typeShiftMegas,
      uniqueGenusPool, abilityCount, quadWeakPool, immunePool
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
      uniqueGenusPool, abilityCount, quadWeakPool, immunePool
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

    return { easy: easyGens, medium: medGens, hard: hardGens };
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
  // High Score Storage (localStorage + optional Firestore sync)
  // ------------------------------------------------------------------
  function emptyScores() {
    return { easy: null, medium: null, hard: null };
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

  function loadScores() {
    const out = emptyScores();
    try {
      const raw = localStorage.getItem(SCORES_KEY);
      if (!raw) return out;
      const parsed = JSON.parse(raw);
      for (const m of MODES) {
        out[m] = sanitizeScoreEntry(parsed && parsed[m]);
      }
    } catch {}
    return out;
  }

  function saveScores(scores) {
    try {
      localStorage.setItem(SCORES_KEY, JSON.stringify(scores));
    } catch {}
  }

  class TriviaScoreManager {
    constructor() {
      this.scores = loadScores();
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

    getAll() {
      return {
        easy: this.scores.easy ? { ...this.scores.easy } : null,
        medium: this.scores.medium ? { ...this.scores.medium } : null,
        hard: this.scores.hard ? { ...this.scores.hard } : null
      };
    }

    getModeScore(mode) {
      return this.scores[mode] ? { ...this.scores[mode] } : null;
    }

    mergeRemote(remote) {
      if (!remote || typeof remote !== 'object') return false;
      let changed = false;
      for (const m of MODES) {
        const inc = sanitizeScoreEntry(remote[m]);
        if (!inc) continue;
        const cur = this.scores[m];
        if (!cur || inc.score > cur.score || (inc.score === cur.score && inc.at < cur.at)) {
          this.scores[m] = inc;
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
        return { outcome: 'none', prev: null, current: null };
      }
      const prev = this.getModeScore(mode);
      const entry = {
        score: Math.max(0, Math.min(QUESTIONS_PER_ROUND, Number(score) || 0)),
        profileId: profile.id,
        name: profile.name,
        avatarId: profile.avatarId,
        at: Date.now()
      };

      if (!prev) {
        this.scores[mode] = entry;
        saveScores(this.scores);
        if (this.cloudSync && this.cloudSync.saveTriviaScores) {
          this.cloudSync.saveTriviaScores(this.getAll());
        }
        this.emit();
        return { outcome: 'first', prev: null, current: entry };
      }

      if (entry.score > prev.score) {
        const beatOther = prev.profileId !== profile.id;
        this.scores[mode] = entry;
        saveScores(this.scores);
        if (this.cloudSync && this.cloudSync.saveTriviaScores) {
          this.cloudSync.saveTriviaScores(this.getAll());
        }
        this.emit();
        return { outcome: beatOther ? 'beat_other' : 'beat_self', prev, current: entry };
      }

      if (entry.score === prev.score) {
        return { outcome: 'tied', prev, current: prev };
      }

      return { outcome: 'below', prev, current: prev };
    }
  }

  window.DEX_TRIVIA = {
    MODES,
    MODE_META,
    QUESTIONS_PER_ROUND,
    generateQuiz,
    TriviaScoreManager
  };
})();
