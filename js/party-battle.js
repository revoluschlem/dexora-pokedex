/* ============================================================================
   DEXORA — Full Party Battle Predictor & 20-Second Animated Canvas Simulator
   Simulates Link vs Rylo (1–6 vs 1–6 Pokémon) with sequential KO rounds,
   remaining HP carry-over, team Pokéball HUD, switch-in animations, & SFX.
   ============================================================================ */

(function () {
  const { TYPE_COLORS, getBST, artworkUrl, capitalize } = window.DEX_CONST;
  const { chooseBestMove } = window.DEX_BATTLE;

  function applyMegaForm(p, megaFormId) {
    if (!p) return null;
    const megaMap = (window.SPECIAL_FORMS && window.SPECIAL_FORMS.mega) || {};
    const forms = megaMap[String(p.id)] || [];
    const match = megaFormId ? forms.find(f => Number(f.id) === Number(megaFormId)) : null;
    if (!match) {
      return {
        ...p,
        baseId: p.id,
        baseName: p.n,
        artId: p.id,
        isMega: false,
        megaFormId: null
      };
    }
    return {
      ...p,
      baseId: p.id,
      baseName: p.n,
      artId: match.id,
      n: match.n,
      t: match.t.slice(),
      s: match.s.slice(),
      h: match.h,
      w: match.w,
      isMega: true,
      megaFormId: match.id
    };
  }

  function calcMoveDamagePct(attacker, defender, moveObj) {
    const level = 100;
    const defHp = Math.floor((2 * defender.s[0] + 31) * level / 100) + level + 10;
    const atk = Math.floor((2 * moveObj.atkStat + 31) * level / 100) + 5;
    const def = Math.floor((2 * moveObj.defStat + 31) * level / 100) + 5;
    const stab = 1.5;
    const raw = (((2 * level / 5 + 2) * moveObj.primary.power * (atk / Math.max(1, def))) / 50 + 2) * stab * moveObj.primary.mult;
    return {
      raw: Math.round(raw),
      defHp,
      pct: Math.max(8, Math.min(100, (raw / Math.max(1, defHp)) * 100))
    };
  }

  function effText(mult) {
    if (mult === 0) return 'NO EFFECT';
    if (mult >= 4) return '4× SUPER EFFECTIVE!';
    if (mult >= 2) return 'SUPER EFFECTIVE!';
    if (mult <= 0.25) return 'BARELY EFFECTIVE';
    if (mult <= 0.5) return 'NOT VERY EFFECTIVE';
    return '';
  }

  function computeTeamWinOdds(teamA, teamB) {
    const bstA = teamA.reduce((s, p) => s + getBST(p), 0);
    const bstB = teamB.reduce((s, p) => s + getBST(p), 0);

    // Pairwise matchup matrix average — symmetric across both turn orders
    let pairEdge = 0;
    for (const a of teamA) {
      for (const b of teamB) {
        const mA = chooseBestMove(a, b);
        const mB = chooseBestMove(b, a);
        const dA = calcMoveDamagePct(a, b, mA).pct;
        const dB = calcMoveDamagePct(b, a, mB).pct;
        pairEdge += (dA - dB) * 0.55;
      }
    }
    const avgPairEdge = pairEdge / Math.max(1, teamA.length * teamB.length);

    // Type coverage diversity bonus
    const covA = new Set(teamA.flatMap(p => p.t)).size;
    const covB = new Set(teamB.flatMap(p => p.t)).size;

    // Combine team size/BST, pairwise type effectiveness, and coverage
    const bstDiff = (bstA - bstB) / 14;
    const covDiff = (covA - covB) * 3.0;
    const score = avgPairEdge + bstDiff + covDiff;
    return 1 / (1 + Math.exp(-score / 28));
  }

  function runSequentialSim(teamA, teamB, profileA, profileB, firstPolicy) {
    const stateA = teamA.map((p, idx) => ({ p, idx, hp: 100, fainted: false, kos: 0 }));
    const stateB = teamB.map((p, idx) => ({ p, idx, hp: 100, fainted: false, kos: 0 }));

    let ia = 0;
    let ib = 0;
    const exchanges = [];
    const maxSteps = 26;
    let step = 0;

    while (ia < stateA.length && ib < stateB.length && step < maxSteps) {
      step++;
      const fA = stateA[ia];
      const fB = stateB[ib];

      const mvA = chooseBestMove(fA.p, fB.p);
      const mvB = chooseBestMove(fB.p, fA.p);
      const dmgA = calcMoveDamagePct(fA.p, fB.p, mvA);
      const dmgB = calcMoveDamagePct(fB.p, fA.p, mvB);

      // firstPolicy decides who gets the opening strike in Bout 1 (and breaks ties)
      // Thereafter, each bout checks Speed so slower tanks aren't endlessly ambushed
      let aFirst;
      if (step === 1) {
        if (firstPolicy === 'a_first') aFirst = true;
        else if (firstPolicy === 'b_first') aFirst = false;
        else aFirst = fA.p.s[5] > fB.p.s[5] ? true : (fB.p.s[5] > fA.p.s[5] ? false : profileA.id <= profileB.id);
      } else if (fA.p.s[5] !== fB.p.s[5]) {
        aFirst = fA.p.s[5] > fB.p.s[5];
      } else {
        if (firstPolicy === 'a_first') aFirst = step % 2 === 1;
        else if (firstPolicy === 'b_first') aFirst = step % 2 === 0;
        else aFirst = (profileA.id <= profileB.id) ? step % 2 === 1 : step % 2 === 0;
      }

      const attackerSide = aFirst ? 'left' : 'right';
      const first = aFirst ? fA : fB;
      const second = aFirst ? fB : fA;
      const firstMv = aFirst ? mvA : mvB;
      const firstDmg = aFirst ? dmgA : dmgB;
      const secondMv = aFirst ? mvB : mvA;
      const secondDmg = aFirst ? dmgB : dmgA;

      const hit1Pct = Math.round(Math.max(30, Math.min(100, firstDmg.pct * 0.85)));
      const before1 = second.hp;
      second.hp = Math.max(0, +(second.hp - hit1Pct).toFixed(1));
      const ko1 = second.hp <= 0;
      if (ko1) {
        second.fainted = true;
        first.kos++;
      }

      const prevIA = ia;
      const prevIB = ib;
      if (ko1) {
        if (attackerSide === 'left') ib++;
        else ia++;
      }

      exchanges.push({
        type: 'attack',
        attacker: attackerSide,
        defender: attackerSide === 'left' ? 'right' : 'left',
        atkIdx: aFirst ? prevIA : prevIB,
        defIdx: aFirst ? prevIB : prevIA,
        atkName: first.p.n,
        defName: second.p.n,
        atkOwner: aFirst ? profileA.name : profileB.name,
        defOwner: aFirst ? profileB.name : profileA.name,
        moveName: firstMv.primary.name,
        moveType: firstMv.primary.type,
        style: firstMv.primary.style,
        c1: firstMv.primary.c1 || '#fff',
        c2: firstMv.primary.c2 || TYPE_COLORS[firstMv.primary.type],
        mult: firstMv.primary.mult,
        effLabel: effText(firstMv.primary.mult),
        damageNum: Math.max(20, Math.round(firstDmg.defHp * ((before1 - second.hp) / 100))),
        isKO: ko1,
        hpLeftAfter: fA.hp,
        hpRightAfter: fB.hp,
        activeLeftIdx: prevIA,
        activeRightIdx: prevIB,
        nextLeftIdx: ia,
        nextRightIdx: ib,
        caption: ko1
          ? `${aFirst ? profileA.name : profileB.name}’s ${first.p.n} KOs ${second.p.n} with ${firstMv.primary.name}!`
          : `${aFirst ? profileA.name : profileB.name}’s ${first.p.n} uses ${firstMv.primary.name} on ${second.p.n}!`
      });

      if (ko1) continue;

      const hit2Pct = Math.round(Math.max(30, Math.min(100, secondDmg.pct * 0.85)));
      const before2 = first.hp;
      first.hp = Math.max(0, +(first.hp - hit2Pct).toFixed(1));
      const ko2 = first.hp <= 0;
      if (ko2) {
        first.fainted = true;
        second.kos++;
      }

      const prevIA2 = ia;
      const prevIB2 = ib;
      if (ko2) {
        if (attackerSide === 'left') ia++;
        else ib++;
      }

      exchanges.push({
        type: 'attack',
        attacker: attackerSide === 'left' ? 'right' : 'left',
        defender: attackerSide,
        atkIdx: aFirst ? prevIB2 : prevIA2,
        defIdx: aFirst ? prevIA2 : prevIB2,
        atkName: second.p.n,
        defName: first.p.n,
        atkOwner: aFirst ? profileB.name : profileA.name,
        defOwner: aFirst ? profileA.name : profileB.name,
        moveName: secondMv.primary.name,
        moveType: secondMv.primary.type,
        style: secondMv.primary.style,
        c1: secondMv.primary.c1 || '#fff',
        c2: secondMv.primary.c2 || TYPE_COLORS[secondMv.primary.type],
        mult: secondMv.primary.mult,
        effLabel: effText(secondMv.primary.mult),
        damageNum: Math.max(20, Math.round(secondDmg.defHp * ((before2 - first.hp) / 100))),
        isKO: ko2,
        hpLeftAfter: fA.hp,
        hpRightAfter: fB.hp,
        activeLeftIdx: prevIA2,
        activeRightIdx: prevIB2,
        nextLeftIdx: ia,
        nextRightIdx: ib,
        caption: ko2
          ? `${aFirst ? profileB.name : profileA.name}’s ${second.p.n} KOs ${first.p.n} with ${secondMv.primary.name}!`
          : `${aFirst ? profileB.name : profileA.name}’s ${second.p.n} counters with ${secondMv.primary.name}!`
      });
    }

    const aliveA = stateA.filter(s => !s.fainted);
    const aliveB = stateB.filter(s => !s.fainted);
    const hpSumA = stateA.reduce((s, x) => s + x.hp, 0);
    const hpSumB = stateB.reduce((s, x) => s + x.hp, 0);
    const winnerSide = aliveA.length > aliveB.length
      ? 'left'
      : (aliveB.length > aliveA.length ? 'right' : (hpSumA >= hpSumB ? 'left' : 'right'));

    // Continuous symmetric outcome score from remaining Pokémon + HP margin
    const avgLen = Math.max(1, (teamA.length + teamB.length) / 2);
    const margin = (aliveA.length - aliveB.length) * (36 / avgLen) + ((hpSumA - hpSumB) / (avgLen * 100)) * 22;
    const simProbA = 1 / (1 + Math.exp(-margin / 14));

    return { stateA, stateB, aliveA, aliveB, hpSumA, hpSumB, winnerSide, simProbA, exchanges };
  }

  function simulatePartyBattle(teamA, teamB, profileA, profileB) {
    // Evaluate BOTH opening turn-order scenarios + symmetric full-team matchup strength
    const simAFirst = runSequentialSim(teamA, teamB, profileA, profileB, 'a_first');
    const simBFirst = runSequentialSim(teamA, teamB, profileA, profileB, 'b_first');
    const simSpeed = runSequentialSim(teamA, teamB, profileA, profileB, 'speed');
    const staticRawProbA = computeTeamWinOdds(teamA, teamB);

    const dualSimProbA = (simAFirst.simProbA + simBFirst.simProbA) / 2;
    const combinedRawProbA = dualSimProbA * 0.6 + staticRawProbA * 0.4;

    const signedDelta = combinedRawProbA - 0.5;
    const probA = Math.max(5, Math.min(95, 50 + Math.sign(signedDelta) * Math.round(Math.abs(signedDelta) * 100)));
    const probB = 100 - probA;

    const bstA = teamA.reduce((s, p) => s + getBST(p), 0);
    const bstB = teamB.reduce((s, p) => s + getBST(p), 0);

    // Order-independent winner selection (never depends on left/right slot)
    let winnerSide;
    if (probA !== probB) winnerSide = probA > probB ? 'left' : 'right';
    else if (Math.abs(signedDelta) > 1e-9) winnerSide = signedDelta > 0 ? 'left' : 'right';
    else if (bstA !== bstB) winnerSide = bstA > bstB ? 'left' : 'right';
    else winnerSide = profileA.id <= profileB.id ? 'left' : 'right';

    // Choose a real simulation replay that matches the consistent winner
    let chosenSim = simSpeed;
    if (chosenSim.winnerSide !== winnerSide) {
      if (simAFirst.winnerSide === winnerSide) chosenSim = simAFirst;
      else if (simBFirst.winnerSide === winnerSide) chosenSim = simBFirst;
    }

    const { stateA, stateB, aliveA, aliveB, exchanges } = chosenSim;

    // Assign exact timestamps across 1.9s → 36.2s (duration 40.0s total)
    const ACTION_START = 1.9;
    const ACTION_END = 36.2;
    const span = ACTION_END - ACTION_START;
    const perStep = span / Math.max(1, exchanges.length);

    const events = exchanges.map((ex, i) => {
      const start = +(ACTION_START + i * perStep).toFixed(3);
      const end = +(start + perStep).toFixed(3);
      return {
        ...ex,
        id: i + 1,
        start,
        end,
        impact: +(start + perStep * 0.52).toFixed(3)
      };
    });

    // Find MVP (most KOs, tiebreak by BST)
    const allUnits = [
      ...stateA.map(u => ({ ...u, side: 'left', owner: profileA.name })),
      ...stateB.map(u => ({ ...u, side: 'right', owner: profileB.name }))
    ];
    allUnits.sort((x, y) => y.kos - x.kos || (y.fainted ? 0 : 1) - (x.fainted ? 0 : 1) || getBST(y.p) - getBST(x.p));
    const mvp = allUnits[0];

    const avgSpdA = Math.round(teamA.reduce((s, p) => s + p.s[5], 0) / teamA.length);
    const avgSpdB = Math.round(teamB.reduce((s, p) => s + p.s[5], 0) / teamB.length);
    const covA = new Set(teamA.flatMap(p => p.t)).size;
    const covB = new Set(teamB.flatMap(p => p.t)).size;

    const winnerProfile = winnerSide === 'left' ? profileA : profileB;
    const loserProfile = winnerSide === 'left' ? profileB : profileA;
    const winnerAlive = winnerSide === 'left' ? aliveA.length : aliveB.length;
    const winnerTotal = winnerSide === 'left' ? stateA.length : stateB.length;
    const winProb = winnerSide === 'left' ? probA : probB;
    const rawFirstA = simAFirst.simProbA * 0.6 + staticRawProbA * 0.4;
    const rawSecondA = simBFirst.simProbA * 0.6 + staticRawProbA * 0.4;
    const wWhenFirst = Math.max(5, Math.min(95, Math.round((winnerSide === 'left' ? rawFirstA : (1 - rawSecondA)) * 100)));
    const wWhenSecond = Math.max(5, Math.min(95, Math.round((winnerSide === 'left' ? rawSecondA : (1 - rawFirstA)) * 100)));

    const reasons = [
      {
        icon: '⚖',
        title: 'Both Turn Orders Averaged',
        text: `Going first: ${winnerProfile.name} ${wWhenFirst}% · Going second: ${winnerProfile.name} ${wWhenSecond}% → Combined ${winProb}% win odds, so the winner stays consistent.`
      },
      {
        icon: '🏆',
        title: `${winnerProfile.name} Takes the Team Battle`,
        text: `${winnerProfile.name} finishes with ${winnerAlive} of ${winnerTotal} Pokémon still standing, outlasting ${loserProfile.name} across ${exchanges.length} exchanges.`
      },
      {
        icon: '⭐',
        title: `MVP: ${mvp.owner}’s ${mvp.p.n}`,
        text: `${mvp.p.n} led the match with ${mvp.kos} knockout${mvp.kos === 1 ? '' : 's'} and anchored ${mvp.owner}’s offensive pressure.`
      },
      {
        icon: '📊',
        title: 'Team Power & Coverage',
        text: `${profileA.name}: ${bstA.toLocaleString()} BST (${covA} types, ${avgSpdA} avg SPE) vs ${profileB.name}: ${bstB.toLocaleString()} BST (${covB} types, ${avgSpdB} avg SPE).`
      }
    ];

    const megaA = teamA.find(p => p.isMega);
    const megaB = teamB.find(p => p.isMega);
    if (megaA || megaB) {
      const parts = [];
      if (megaA) parts.push(`${profileA.name}: ${megaA.n} (${getBST(megaA)} BST)`);
      if (megaB) parts.push(`${profileB.name}: ${megaB.n} (${getBST(megaB)} BST)`);
      reasons.push({
        icon: '✦',
        title: 'Mega Evolution Active',
        text: `${parts.join(' · ')} — Mega stats and types are factored into win odds and battle moves.`
      });
    }

    return {
      duration: 40.0,
      profileA,
      profileB,
      teamA: stateA,
      teamB: stateB,
      winnerSide,
      winnerProfile,
      winnerAlive,
      winnerTotal,
      probA,
      probB,
      probAWhenFirst: Math.round(rawFirstA * 100),
      probAWhenSecond: Math.round(rawSecondA * 100),
      bstA,
      bstB,
      avgSpdA,
      avgSpdB,
      covA,
      covB,
      mvp,
      reasons,
      events
    };
  }

  class PartySFX {
    constructor() {
      this.ctx = null;
      this.enabled = true;
    }

    ensure() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    }

    playLaunch(style) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = style === 'bolt' ? 'sawtooth' : (style === 'beam' ? 'triangle' : 'sine');
      osc.frequency.setValueAtTime(200, now);
      osc.frequency.exponentialRampToValueAtTime(style === 'bolt' ? 880 : 480, now + 0.14);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.22);
    }

    playImpact(isKO) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isKO ? 165 : 120, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + (isKO ? 0.32 : 0.16));
      gain.gain.setValueAtTime(isKO ? 0.22 : 0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (isKO ? 0.34 : 0.18));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    }

    playVictory() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const t = now + i * 0.1;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.1, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.52);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.55);
      });
    }
  }

  class PartyBattleRenderer {
    constructor(canvas, callbacks = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.W = 1280;
      this.H = 720;
      this.DURATION = 40.0;
      this.cb = callbacks;
      this.sfx = new PartySFX();

      this.result = null;
      this.imgCache = new Map();
      this.hideLeft = false;
      this.hideRight = false;
      this.time = 0;
      this.playing = false;
      this.rafId = null;
      this.lastTs = 0;
      this.triggeredSfx = new Set();

      this.motes = Array.from({ length: 44 }, (_, i) => ({
        x: (i * 89) % 1280,
        y: (i * 149) % 720,
        r: 1.5 + (i % 4) * 1.1,
        sp: 14 + (i % 5) * 8,
        alpha: 0.12 + (i % 3) * 0.1
      }));
    }

    getImg(id) {
      if (this.imgCache.has(id)) return this.imgCache.get(id);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const entry = { img, loaded: false };
      img.onload = () => {
        entry.loaded = true;
        if (!this.playing) this.render();
      };
      img.onerror = () => {
        if (!img.dataset.fb) {
          img.dataset.fb = '1';
          img.src = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;
        }
      };
      img.src = artworkUrl(id, false);
      this.imgCache.set(id, entry);
      return entry;
    }

    setBattle(result, opts = {}) {
      this.stop();
      this.result = result;
      this.hideLeft = !!opts.hideLeft;
      this.hideRight = !!opts.hideRight;
      this.time = 0;
      this.triggeredSfx.clear();
      // Preload all team artworks (using Mega form artwork when selected) + trainer avatars
      this.getImg(result.profileA.avatarId);
      this.getImg(result.profileB.avatarId);
      result.teamA.forEach(u => this.getImg(u.p.artId || u.p.id));
      result.teamB.forEach(u => this.getImg(u.p.artId || u.p.id));
      this.render();
      if (this.cb.onTime) this.cb.onTime(0, this.DURATION);
      if (this.cb.onState) this.cb.onState('idle');
    }

    revealAll() {
      this.hideLeft = false;
      this.hideRight = false;
      this.render();
    }

    play(fromStart = false) {
      if (!this.result) return;
      if (fromStart || this.time >= this.DURATION - 0.05) {
        this.time = 0;
        this.triggeredSfx.clear();
      }
      this.sfx.ensure();
      this.playing = true;
      this.lastTs = performance.now();
      if (this.cb.onState) this.cb.onState('playing');
      const tick = (now) => {
        if (!this.playing) return;
        const dt = Math.min(0.05, (now - this.lastTs) / 1000);
        this.lastTs = now;
        this.time = Math.min(this.DURATION, this.time + dt);
        this.checkSfx();
        this.render();
        if (this.cb.onTime) this.cb.onTime(this.time, this.DURATION);
        if (this.time >= this.DURATION) {
          this.playing = false;
          if (this.cb.onState) this.cb.onState('ended');
          return;
        }
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    pause() {
      this.playing = false;
      if (this.rafId) cancelAnimationFrame(this.rafId);
      if (this.cb.onState) this.cb.onState('paused');
    }

    stop() {
      this.playing = false;
      if (this.rafId) cancelAnimationFrame(this.rafId);
    }

    seek(t) {
      this.time = Math.max(0, Math.min(this.DURATION, Number(t)));
      this.render();
      if (this.cb.onTime) this.cb.onTime(this.time, this.DURATION);
    }

    setSfx(on) { this.sfx.enabled = !!on; }

    checkSfx() {
      if (!this.result) return;
      for (const ev of this.result.events) {
        if (this.time >= ev.start + 0.12 && !this.triggeredSfx.has(`l-${ev.id}`)) {
          this.triggeredSfx.add(`l-${ev.id}`);
          this.sfx.playLaunch(ev.style);
        }
        if (this.time >= ev.impact && !this.triggeredSfx.has(`i-${ev.id}`)) {
          this.triggeredSfx.add(`i-${ev.id}`);
          this.sfx.playImpact(ev.isKO);
        }
      }
      if (this.time >= 36.4 && !this.triggeredSfx.has('victory')) {
        this.triggeredSfx.add('victory');
        this.sfx.playVictory();
      }
    }

    easeOutCubic(x) { return 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3); }
    hexToRgba(hex, a) {
      const h = (hex || '#888888').replace('#', '');
      const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
      const n = parseInt(full, 16);
      return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
    }

    roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }

    render() {
      const ctx = this.ctx;
      const W = this.W, H = this.H, t = this.time;
      if (!this.result) {
        ctx.fillStyle = '#0e1118';
        ctx.fillRect(0, 0, W, H);
        return;
      }

      const res = this.result;
      const { profileA, profileB, teamA, teamB, events } = res;
      const accentA = profileA.accentDark || '#F2BC2E';
      const accentB = profileB.accentDark || '#47C478';

      // Determine exact active Pokémon, HP, fainted count at time t
      let activeL = 0;
      let activeR = 0;
      let hpL = 100;
      let hpR = 100;
      let faintedL = 0;
      let faintedR = 0;
      let activeEv = null;
      let shake = 0;
      let flashL = 0;
      let flashR = 0;
      let screenFlash = 0;
      let switchPopL = 1;
      let switchPopR = 1;

      for (const ev of events) {
        if (t >= ev.start && t <= ev.end) activeEv = ev;

        if (t >= ev.impact) {
          const hitP = Math.min(1, (t - ev.impact) / Math.min(0.32, (ev.end - ev.impact) * 0.65));
          const easeHit = this.easeOutCubic(hitP);
          if (t >= ev.end) {
            hpL = ev.hpLeftAfter;
            hpR = ev.hpRightAfter;
            if (ev.isKO) {
              if (ev.defender === 'left') {
                faintedL++;
                if (ev.nextLeftIdx < teamA.length) { activeL = ev.nextLeftIdx; hpL = 100; }
                else { activeL = teamA.length - 1; hpL = 0; }
              } else {
                faintedR++;
                if (ev.nextRightIdx < teamB.length) { activeR = ev.nextRightIdx; hpR = 100; }
                else { activeR = teamB.length - 1; hpR = 0; }
              }
            }
          } else {
            // Interpolate HP drop inside current event
            const startHpL = ev.id === 1 ? 100 : (events[ev.id - 2].isKO && events[ev.id - 2].defender === 'left' ? 100 : events[ev.id - 2].hpLeftAfter);
            const startHpR = ev.id === 1 ? 100 : (events[ev.id - 2].isKO && events[ev.id - 2].defender === 'right' ? 100 : events[ev.id - 2].hpRightAfter);
            hpL = startHpL + (ev.hpLeftAfter - startHpL) * easeHit;
            hpR = startHpR + (ev.hpRightAfter - startHpR) * easeHit;
            if (ev.isKO) {
              if (ev.defender === 'left') flashL = Math.max(flashL, 1 - hitP * 0.6);
              else flashR = Math.max(flashR, 1 - hitP * 0.6);
            }
          }

          const dtImp = t - ev.impact;
          if (dtImp < 0.28) {
            const amp = 1 - dtImp / 0.28;
            shake = Math.max(shake, amp * (ev.isKO ? 20 : 10));
            if (ev.defender === 'left') flashL = Math.max(flashL, amp);
            else flashR = Math.max(flashR, amp);
            if (ev.isKO && dtImp < 0.16) screenFlash = Math.max(screenFlash, (1 - dtImp / 0.16) * 0.36);
          }
        } else if (t >= ev.start) {
          // Subtle switch-in pop if previous exchange knocked someone out
          const prev = ev.id > 1 ? events[ev.id - 2] : null;
          if (prev && prev.isKO) {
            const sp = Math.min(1, (t - ev.start) / 0.32);
            if (prev.defender === 'left') switchPopL = this.easeOutCubic(sp);
            else switchPopR = this.easeOutCubic(sp);
          }
        }
      }

      const unitL = teamA[Math.min(activeL, teamA.length - 1)];
      const unitR = teamB[Math.min(activeR, teamB.length - 1)];
      const cL = TYPE_COLORS[unitL.p.t[0]] || accentA;
      const cR = TYPE_COLORS[unitR.p.t[0]] || accentB;

      ctx.save();
      if (shake > 0.2) {
        ctx.translate(Math.sin(t * 98) * shake, Math.cos(t * 115) * shake * 0.55);
      }

      // 1. Arena backdrop
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#0d111a');
      sky.addColorStop(0.58, '#171f2e');
      sky.addColorStop(1, '#0a0d14');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      const gL = ctx.createRadialGradient(250, 310, 40, 250, 310, 560);
      gL.addColorStop(0, this.hexToRgba(accentA, 0.28));
      gL.addColorStop(1, 'transparent');
      ctx.fillStyle = gL; ctx.fillRect(0, 0, W, H);

      const gR = ctx.createRadialGradient(1030, 310, 40, 1030, 310, 560);
      gR.addColorStop(0, this.hexToRgba(accentB, 0.28));
      gR.addColorStop(1, 'transparent');
      ctx.fillStyle = gR; ctx.fillRect(0, 0, W, H);

      // Floor
      const floorGrad = ctx.createLinearGradient(0, 505, 0, H);
      floorGrad.addColorStop(0, 'rgba(255,255,255,0.06)');
      floorGrad.addColorStop(0.2, 'rgba(13,16,24,0.94)');
      floorGrad.addColorStop(1, '#07090e');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, 505, W, H - 505);

      const horizonGrad = ctx.createLinearGradient(0, 0, W, 0);
      horizonGrad.addColorStop(0, this.hexToRgba(accentA, 0.72));
      horizonGrad.addColorStop(0.5, 'rgba(255,255,255,0.35)');
      horizonGrad.addColorStop(1, this.hexToRgba(accentB, 0.72));
      ctx.fillStyle = horizonGrad;
      ctx.fillRect(0, 505, W, 2);

      // Center stadium ring
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(W / 2, 578, 175, 36, 0, 0, Math.PI * 2); ctx.stroke();

      // Ambient motes
      for (let i = 0; i < this.motes.length; i++) {
        const m = this.motes[i];
        const y = ((m.y - t * m.sp) % H + H) % H;
        const x = m.x + Math.sin(t * 0.9 + i) * 14;
        ctx.fillStyle = i % 2 === 0 ? this.hexToRgba(accentA, m.alpha) : this.hexToRgba(accentB, m.alpha);
        ctx.beginPath(); ctx.arc(x, y, m.r, 0, Math.PI * 2); ctx.fill();
      }

      // 2. Fighter positions & animations
      const introP = this.easeOutCubic(t / 0.9);
      let lx = 315 - (1 - introP) * 260;
      let ly = 445 + Math.sin(t * 3) * 6;
      let rx = 965 + (1 - introP) * 260;
      let ry = 445 + Math.sin(t * 3 + 1.5) * 6;
      let lScale = 0.2 + 0.8 * switchPopL;
      let rScale = 0.2 + 0.8 * switchPopR;
      let lAlpha = 1;
      let rAlpha = 1;
      let lRot = 0;
      let rRot = 0;

      if (activeEv) {
        const p = (t - activeEv.start) / (activeEv.end - activeEv.start);
        const atkL = activeEv.attacker === 'left';
        let offset = 0;
        if (p < 0.34) offset = -Math.sin((p / 0.34) * Math.PI * 0.5) * 32;
        else if (p < 0.62) {
          const lp = (p - 0.34) / 0.28;
          const dist = activeEv.style === 'dash' || activeEv.style === 'slam' || activeEv.style === 'flurry' ? 350 : 115;
          offset = -32 + Math.sin(lp * Math.PI) * (dist + 32);
        }
        if (atkL) lx += offset;
        else rx -= offset;

        if (t >= activeEv.impact) {
          const dp = (t - activeEv.impact) / (activeEv.end - activeEv.impact);
          const kb = Math.sin(Math.min(1, dp) * Math.PI) * (activeEv.isKO ? 65 : 34);
          if (atkL) {
            rx += kb; rRot = (kb / 65) * 0.14;
            if (activeEv.isKO) { rAlpha = Math.max(0.12, 1 - dp * 1.15); ry += dp * 38; }
          } else {
            lx -= kb; lRot = -(kb / 65) * 0.14;
            if (activeEv.isKO) { lAlpha = Math.max(0.12, 1 - dp * 1.15); ly += dp * 38; }
          }
        }
      }

      // Final victory pose (36.4 → 40.0s)
      if (t >= 36.4) {
        const bounce = Math.abs(Math.sin((t - 36.4) * 6.5)) * 16;
        if (res.winnerSide === 'left') { rAlpha = 0.1; ly -= bounce; lScale = 1.08; }
        else { lAlpha = 0.1; ry -= bounce; rScale = 1.08; }
      }

      // Mask unrevealed opponent lead Pokémon on the pre-battle idle frame
      const hideL = this.hideLeft && t < 0.05;
      const hideR = this.hideRight && t < 0.05;

      // Pedestals
      this.drawPedestal(ctx, 315, 578, 175, hideL ? '#64748b' : cL, lAlpha);
      this.drawPedestal(ctx, 965, 578, 175, hideR ? '#64748b' : cR, rAlpha);

      // Fighters (draw Mega Evolution official artwork when selected)
      this.drawFighter(ctx, hideL ? null : this.getImg(unitL.p.artId || unitL.p.id), lx, ly, 255 * lScale, true, lAlpha, lRot, flashL, unitL.p.n, hideL);
      this.drawFighter(ctx, hideR ? null : this.getImg(unitR.p.artId || unitR.p.id), rx, ry, 255 * rScale, false, rAlpha, rRot, flashR, unitR.p.n, hideR);

      // Elemental VFX
      if (activeEv) this.drawVFX(ctx, activeEv, lx, ly, rx, ry, t);

      // Damage callouts
      if (activeEv && t >= activeEv.impact) {
        const dp = (t - activeEv.impact) / Math.max(0.35, activeEv.end - activeEv.impact);
        if (dp <= 1) {
          const dx = activeEv.defender === 'left' ? 315 : 965;
          const dy = 315 - this.easeOutCubic(dp) * 48;
          ctx.save();
          ctx.globalAlpha = dp > 0.72 ? (1 - dp) / 0.28 : 1;
          ctx.textAlign = 'center';
          ctx.lineWidth = 7;
          ctx.strokeStyle = 'rgba(0,0,0,0.78)';
          ctx.font = '800 44px "Space Grotesk", sans-serif';
          const text = activeEv.isKO ? `K.O.! -${activeEv.damageNum}` : `-${activeEv.damageNum}`;
          ctx.strokeText(text, dx, dy);
          ctx.fillStyle = activeEv.isKO ? '#f87171' : (activeEv.mult >= 2 ? '#fde047' : '#ffffff');
          ctx.fillText(text, dx, dy);
          if (activeEv.effLabel) {
            ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
            ctx.strokeText(activeEv.effLabel, dx, dy - 38);
            ctx.fillStyle = activeEv.mult >= 2 ? '#fb923c' : '#cbd5e1';
            ctx.fillText(activeEv.effLabel, dx, dy - 38);
          }
          ctx.restore();
        }
      }

      if (screenFlash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${screenFlash})`;
        ctx.fillRect(-40, -40, W + 80, H + 80);
      }

      ctx.restore(); // end shake

      // 3. Team Battle HUD (Trainer Name + 6 Pokéball slots + Active Pokémon HP)
      this.drawTrainerHUD(ctx, 32, 22, 476, profileA, unitL.p, hpL, teamA.length, faintedL, accentA, false, hideL);
      this.drawTrainerHUD(ctx, W - 508, 22, 476, profileB, unitR.p, hpR, teamB.length, faintedR, accentB, true, hideR);

      // Center Timer
      ctx.save();
      ctx.fillStyle = 'rgba(10,13,20,0.85)';
      this.roundRect(ctx, W / 2 - 58, 36, 116, 46, 23);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1.5; ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 20px "JetBrains Mono", monospace';
      ctx.fillText(`${t.toFixed(1)}s`, W / 2, 66);
      ctx.restore();

      // Commentary bar
      let caption = `${profileA.name} (${teamA.length}) vs ${profileB.name} (${teamB.length}) — Get ready!`;
      let capColor = '#ffffff';
      if (activeEv) { caption = activeEv.caption; capColor = activeEv.c2; }
      else if (t >= 36.4) {
        caption = `${res.winnerProfile.name} wins with ${res.winnerAlive}/${res.winnerTotal} Pokémon remaining!`;
        capColor = res.winnerSide === 'left' ? accentA : accentB;
      }
      ctx.save();
      ctx.fillStyle = 'rgba(8,10,16,0.84)';
      this.roundRect(ctx, 130, H - 74, W - 260, 46, 23);
      ctx.fill();
      ctx.strokeStyle = this.hexToRgba(capColor, 0.55);
      ctx.lineWidth = 1.5; ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(caption, W / 2, H - 44);
      ctx.restore();

      // 4. Intro Banner (0.0 – 1.85s)
      if (t < 1.85) {
        const ip = t < 0.35 ? t / 0.35 : (t > 1.45 ? (1.85 - t) / 0.4 : 1);
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, ip));
        ctx.translate(W / 2, H / 2 - 20);
        ctx.fillStyle = 'rgba(10,13,20,0.86)';
        this.roundRect(ctx, -250, -64, 500, 128, 28);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 2; ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fde047';
        ctx.font = '700 14px "JetBrains Mono", monospace';
        ctx.fillText('PARTY BATTLE SIMULATION', 0, -24);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 44px "Space Grotesk", sans-serif';
        ctx.fillText(`${profileA.name}  vs  ${profileB.name}`, 0, 20);
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.font = '600 16px "JetBrains Mono", monospace';
        ctx.fillText(`${teamA.length} POKÉMON   ×   ${teamB.length} POKÉMON`, 0, 48);
        ctx.restore();
      }

      // 5. Victory Banner (36.4 – 40.0s)
      if (t >= 36.4) {
        const vp = this.easeOutCubic((t - 36.4) / 0.5);
        const wColor = res.winnerSide === 'left' ? accentA : accentB;
        const winProb = res.winnerSide === 'left' ? res.probA : res.probB;
        ctx.save();
        ctx.globalAlpha = vp;
        ctx.translate(W / 2, 258 + (1 - vp) * 26);
        ctx.fillStyle = 'rgba(10,13,20,0.9)';
        this.roundRect(ctx, -320, -88, 640, 176, 28);
        ctx.fill();
        ctx.strokeStyle = this.hexToRgba(wColor, 0.9);
        ctx.lineWidth = 2.5; ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = wColor;
        ctx.font = '700 16px "JetBrains Mono", monospace';
        ctx.fillText('PARTY BATTLE COMPLETE', 0, -44);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 50px "Space Grotesk", sans-serif';
        ctx.fillText(`${res.winnerProfile.name} Wins!`, 0, 8);
        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(`${res.winnerAlive}/${res.winnerTotal} Surviving  ·  ${winProb}% Win Odds`, 0, 42);
        ctx.fillStyle = 'rgba(255,255,255,0.62)';
        ctx.font = '600 14px "JetBrains Mono", monospace';
        ctx.fillText(`MVP: ${res.mvp.owner.toUpperCase()}’S ${res.mvp.p.n.toUpperCase()} (${res.mvp.kos} KO)`, 0, 69);
        ctx.restore();
      }
    }

    drawTrainerHUD(ctx, x, y, w, profile, activePoke, hp, total, fainted, accent, alignRight, isHidden = false) {
      ctx.save();
      ctx.fillStyle = 'rgba(10,13,20,0.8)';
      this.roundRect(ctx, x, y, w, 108, 18);
      ctx.fill();
      ctx.strokeStyle = this.hexToRgba(accent, 0.42);
      ctx.lineWidth = 1.5; ctx.stroke();

      const tx = alignRight ? x + w - 20 : x + 20;
      const oppX = alignRight ? x + 20 : x + w - 20;

      // Trainer name + Pokéball party pips
      ctx.textAlign = alignRight ? 'right' : 'left';
      ctx.fillStyle = accent;
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.fillText(`${profile.name.toUpperCase()}’S PARTY`, tx, y + 25);

      const pipStart = alignRight ? x + 22 : x + w - 22 - (total - 1) * 18;
      for (let i = 0; i < total; i++) {
        const px = pipStart + i * 18;
        const isFainted = alignRight ? i >= total - fainted : i < fainted;
        ctx.beginPath();
        ctx.arc(px, y + 21, 6, 0, Math.PI * 2);
        ctx.fillStyle = isFainted ? 'rgba(255,255,255,0.12)' : accent;
        ctx.fill();
        ctx.strokeStyle = isFainted ? 'rgba(255,255,255,0.2)' : '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // Active Pokémon name & HP (or masked pre-battle)
      const displayName = isHidden ? 'Hidden Lead' : activePoke.n;
      ctx.textAlign = alignRight ? 'right' : 'left';
      ctx.fillStyle = isHidden ? 'rgba(255,255,255,0.62)' : '#ffffff';
      ctx.font = '700 22px "Space Grotesk", sans-serif';
      ctx.fillText(displayName, tx, y + 58);

      ctx.textAlign = alignRight ? 'left' : 'right';
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.font = '600 15px "JetBrains Mono", monospace';
      ctx.fillText(isHidden ? '??? HP' : `${Math.round(Math.max(0, hp))}% HP`, oppX, y + 57);

      // HP Bar
      const bx = x + 20, bw = w - 40, by = y + 70;
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      this.roundRect(ctx, bx, by, bw, 11, 6);
      ctx.fill();
      if (!isHidden) {
        const fillW = Math.max(0, (bw * Math.max(0, hp)) / 100);
        if (fillW > 0) {
          ctx.fillStyle = hp > 50 ? '#34d399' : (hp > 22 ? '#fbbf24' : '#f87171');
          this.roundRect(ctx, alignRight ? bx + bw - fillW : bx, by, fillW, 11, 6);
          ctx.fill();
        }
      }

      ctx.textAlign = alignRight ? 'right' : 'left';
      if (!isHidden && activePoke.isMega) {
        ctx.fillStyle = '#c4b5fd';
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.fillText(`✦ MEGA  ·  ${activePoke.t.map(capitalize).join(' / ').toUpperCase()}  ·  ${total - fainted}/${total} LEFT`, tx, y + 98);
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.fillText(isHidden ? `REVEALED ON BATTLE  ·  ${total} READY` : `${activePoke.t.map(capitalize).join(' / ').toUpperCase()}  ·  ${total - fainted}/${total} LEFT`, tx, y + 98);
      }
      ctx.restore();
    }

    drawPedestal(ctx, cx, cy, rx, color, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, rx);
      g.addColorStop(0, this.hexToRgba(color, 0.34));
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(cx, cy, rx, 34, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath(); ctx.ellipse(cx, cy, 88, 17, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    drawFighter(ctx, entry, cx, cy, size, flipX, alpha, rot, flash, name, isHidden = false) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      if (isHidden) {
        ctx.fillStyle = 'rgba(148,163,184,0.14)';
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.beginPath(); ctx.arc(0, 0, 84, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        ctx.font = '800 58px "Space Grotesk", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('?', 0, 14);
        ctx.font = '700 13px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(255,255,255,0.58)';
        ctx.fillText('HIDDEN TEAM', 0, 44);
      } else if (entry && entry.loaded) {
        ctx.save();
        if (flipX) ctx.scale(-1, 1);
        ctx.shadowColor = flash > 0.1 ? 'rgba(255,255,255,0.9)' : 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = flash > 0.1 ? 32 : 22;
        if (flash > 0.15) ctx.filter = `brightness(${1 + flash * 1.3})`;
        ctx.drawImage(entry.img, -size / 2, -size / 2, size, size);
        ctx.restore();
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.1)';
        ctx.beginPath(); ctx.arc(0, 0, 74, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.font = '600 17px "Space Grotesk", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(name, 0, 6);
      }
      ctx.restore();
    }

    drawVFX(ctx, ev, lx, ly, rx, ry, t) {
      const fromX = ev.attacker === 'left' ? lx + 65 : rx - 65;
      const fromY = ev.attacker === 'left' ? ly - 10 : ry - 10;
      const toX = ev.defender === 'left' ? lx : rx;
      const toY = ev.defender === 'left' ? ly - 10 : ry - 10;
      const dur = ev.end - ev.start;
      const travelStart = ev.start + Math.min(0.45, dur * 0.2);
      const fadeDur = Math.min(0.68, (ev.end - ev.impact) * 0.72);
      if (t < travelStart) return;

      if (window.MOVE_VFX && typeof window.MOVE_VFX.drawMoveEffect === 'function') {
        window.MOVE_VFX.drawMoveEffect(ctx, ev, fromX, fromY, toX, toY, t, travelStart, fadeDur);
        return;
      }

      const p = Math.min(1, (t - travelStart) / Math.max(0.1, ev.impact - travelStart));
      const fade = t > ev.impact ? Math.max(0, 1 - (t - ev.impact) / Math.max(0.12, fadeDur)) : 1;

      ctx.save();
      ctx.globalAlpha = fade;
      if (ev.style === 'bolt') {
        const drawBolt = (x1, y1, x2, y2, w, color) => {
          ctx.strokeStyle = color; ctx.lineWidth = w;
          ctx.beginPath(); ctx.moveTo(x1, y1);
          for (let s = 1; s < 7; s++) {
            const f = s / 7;
            ctx.lineTo(x1 + (x2 - x1) * f + Math.sin(t * 62 + s * 4) * 20, y1 + (y2 - y1) * f + Math.cos(t * 54 + s * 3) * 14);
          }
          ctx.lineTo(x2, y2); ctx.stroke();
        };
        drawBolt(fromX, fromY, fromX + (toX - fromX) * p, toY, 10, ev.c2);
        drawBolt(fromX, fromY, fromX + (toX - fromX) * p, toY, 4, '#fff');
      } else if (ev.style === 'orb' || ev.style === 'ring' || ev.style === 'wave') {
        const ox = fromX + (toX - fromX) * p;
        const oy = fromY + (toY - fromY) * p;
        const r = t >= ev.impact ? 40 + (t - ev.impact) * 220 : 40;
        const g = ctx.createRadialGradient(ox, oy, 6, ox, oy, r * 1.3);
        g.addColorStop(0, '#fff'); g.addColorStop(0.4, ev.c1); g.addColorStop(0.75, this.hexToRgba(ev.c2, 0.85)); g.addColorStop(1, 'transparent');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(ox, oy, r * 1.3, 0, Math.PI * 2); ctx.fill();
      } else {
        const ex = fromX + (toX - fromX) * p;
        const ey = fromY + (toY - fromY) * p;
        ctx.lineCap = 'round';
        ctx.strokeStyle = this.hexToRgba(ev.c2, 0.55); ctx.lineWidth = 48;
        ctx.beginPath(); ctx.moveTo(fromX, fromY); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.strokeStyle = ev.c2; ctx.lineWidth = 28;
        ctx.beginPath(); ctx.moveTo(fromX, fromY); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.strokeStyle = ev.c1; ctx.lineWidth = 11;
        ctx.beginPath(); ctx.moveTo(fromX, fromY); ctx.lineTo(ex, ey); ctx.stroke();
      }

      if (t >= ev.impact) {
        const bp = Math.min(1, (t - ev.impact) / 0.28);
        ctx.strokeStyle = this.hexToRgba(ev.c1, (1 - bp) * 0.9);
        ctx.lineWidth = 9 * (1 - bp);
        ctx.beginPath(); ctx.arc(toX, toY, 24 + bp * 135, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }
  }

  window.DEX_PARTY_BATTLE = {
    applyMegaForm,
    simulatePartyBattle,
    PartyBattleRenderer
  };
})();
