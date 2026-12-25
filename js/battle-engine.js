/* ============================================================================
   DEXORA — Who Would Win? Matchup Predictor & 10-Second Battle Script
   Calculates realistic advantage using STAB typing, effective bulk,
   physical/special split, speed initiative, and base stat totals.
   ============================================================================ */

(function () {
  const { TYPE_COLORS, BATTLE_MOVES, getTypeMultiplier, getBST, capitalize } = window.DEX_CONST;

  function chooseBestMove(attacker, defender) {
    const isPhysical = attacker.s[1] >= attacker.s[3];
    const atkStat = isPhysical ? attacker.s[1] : attacker.s[3];
    const defStat = isPhysical ? defender.s[2] : defender.s[4];
    const cls = isPhysical ? 'phys' : 'spec';

    let best = null;
    for (const type of attacker.t) {
      const mult = getTypeMultiplier(type, defender.t);
      const specMove = BATTLE_MOVES[type][cls];
      const altMove = BATTLE_MOVES[type][isPhysical ? 'spec' : 'phys'];
      const cand = {
        ...specMove,
        type,
        kind: isPhysical ? 'Physical' : 'Special',
        mult,
        effScore: specMove.power * 1.5 * mult * (atkStat / Math.max(30, defStat))
      };
      if (!best || cand.effScore > best.effScore) best = cand;
      // Keep alt reference for variety in battle choreography
      if (!best.alt) best.alt = { ...altMove, type, mult };
    }

    // Also include a secondary type move for richer 10-second battle exchanges
    let secondary = null;
    if (attacker.t.length > 1) {
      const otherType = attacker.t.find(t => t !== best.type);
      const om = BATTLE_MOVES[otherType][attacker.s[1] > attacker.s[3] ? 'phys' : 'spec'];
      secondary = { ...om, type: otherType, mult: getTypeMultiplier(otherType, defender.t) };
    } else {
      const altCls = isPhysical ? 'spec' : 'phys';
      const om = BATTLE_MOVES[best.type][altCls];
      secondary = { ...om, type: best.type, mult: best.mult };
    }

    return { primary: best, secondary, atkStat, defStat, isPhysical };
  }

  function effDamageRatio(attacker, defender, moveObj) {
    // Simplified Level 100 Pokémon damage formula normalized against target HP
    const level = 100;
    const hp = Math.floor((2 * defender.s[0] + 31) * level / 100) + level + 10;
    const atk = Math.floor((2 * moveObj.atkStat + 31) * level / 100) + 5;
    const def = Math.floor((2 * moveObj.defStat + 31) * level / 100) + 5;
    const stab = 1.5;
    const raw = (((2 * level / 5 + 2) * moveObj.primary.power * (atk / Math.max(1, def))) / 50 + 2) * stab * moveObj.primary.mult;
    return {
      raw: Math.round(raw),
      hp,
      pct: raw / Math.max(1, hp),
      koHits: raw <= 0 ? 99 : Math.max(1, Math.ceil(hp / raw))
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

  function predictMatchup(a, b) {
    const bstA = getBST(a);
    const bstB = getBST(b);

    const moveA = chooseBestMove(a, b);
    const moveB = chooseBestMove(b, a);

    const dmgA = effDamageRatio(a, b, moveA);
    const dmgB = effDamageRatio(b, a, moveB);

    // Core strength independent of who strikes first
    const offenseScoreA = Math.min(2.6, dmgA.pct) * 58;
    const offenseScoreB = Math.min(2.6, dmgB.pct) * 58;

    const bulkA = (a.s[0] * 1.1 + (a.s[2] + a.s[4]) * 0.55) * 0.16;
    const bulkB = (b.s[0] * 1.1 + (b.s[2] + b.s[4]) * 0.55) * 0.16;

    const bstScoreA = bstA * 0.085;
    const bstScoreB = bstB * 0.085;

    const coreDiff = (offenseScoreA + bulkA + bstScoreA) - (offenseScoreB + bulkB + bstScoreB);

    // Symmetric first-strike bonus evaluated under BOTH scenarios (going first & going second)
    const firstBonus = (dmgA.koHits <= 2 || dmgB.koHits <= 2) ? 10 : 6;
    const rawWhenAFirst = 1 / (1 + Math.exp(-(coreDiff + firstBonus) / 18.5));
    const rawWhenASecond = 1 / (1 + Math.exp(-(coreDiff - firstBonus) / 18.5));
    const combinedRawA = (rawWhenAFirst + rawWhenASecond) / 2;

    // Symmetric rounding so swapping A and B produces exact mirrored odds
    const signedDelta = combinedRawA - 0.5;
    const probA = Math.max(5, Math.min(95, 50 + Math.sign(signedDelta) * Math.round(Math.abs(signedDelta) * 100)));
    const probB = 100 - probA;

    // Order-independent winner selection (never depends on left/right slot)
    let winnerSide;
    if (probA !== probB) winnerSide = probA > probB ? 'left' : 'right';
    else if (coreDiff !== 0) winnerSide = coreDiff > 0 ? 'left' : 'right';
    else if (a.s[5] !== b.s[5]) winnerSide = a.s[5] > b.s[5] ? 'left' : 'right';
    else winnerSide = a.id <= b.id ? 'left' : 'right';

    const winner = winnerSide === 'left' ? a : b;
    const loser = winnerSide === 'left' ? b : a;
    const winProb = winnerSide === 'left' ? probA : probB;

    const wWhenFirst = Math.max(5, Math.min(95, Math.round((winnerSide === 'left' ? rawWhenAFirst : (1 - rawWhenASecond)) * 100)));
    const wWhenSecond = Math.max(5, Math.min(95, Math.round((winnerSide === 'left' ? rawWhenASecond : (1 - rawWhenAFirst)) * 100)));

    const wMove = winnerSide === 'left' ? moveA : moveB;
    const lMove = winnerSide === 'left' ? moveB : moveA;
    const wDmg = winnerSide === 'left' ? dmgA : dmgB;
    const lDmg = winnerSide === 'left' ? dmgB : dmgA;

    let confidenceLabel = 'Toss-up / Close Duel';
    if (winProb >= 80) confidenceLabel = 'Decisive Advantage';
    else if (winProb >= 66) confidenceLabel = 'Clear Favorite';
    else if (winProb >= 56) confidenceLabel = 'Slight Edge';

    // Build clear, factual reasoning cards
    const reasons = [];

    // 1. Dual-scenario balance (Going First + Going Second)
    reasons.push({
      icon: '⚖',
      title: 'Both Turn Orders Averaged',
      text: `Going first: ${winner.n} ${wWhenFirst}% · Going second: ${winner.n} ${wWhenSecond}% → Combined ${winProb}% win odds, regardless of who moves first.`
    });

    // 2. Type Advantage
    if (wMove.primary.mult >= 2 || lMove.primary.mult <= 0.5) {
      let msg = `${winner.n} threatens with STAB ${wMove.primary.name} (${wMove.primary.mult}× effectiveness vs ${loser.n}).`;
      if (lMove.primary.mult === 0) {
        msg = `${winner.n} is completely immune to ${loser.n}’s ${capitalize(lMove.primary.type)} STAB attacks, shutting down its primary offense.`;
      } else if (lMove.primary.mult <= 0.5) {
        msg += ` Meanwhile, ${loser.n}’s strongest STAB (${lMove.primary.name}) is resisted at ${lMove.primary.mult}×.`;
      }
      reasons.push({ icon: '⚡', title: 'Type Matchup Edge', text: msg });
    } else if (lMove.primary.mult >= 2) {
      reasons.push({
        icon: '🛡',
        title: 'Overcoming Type Disadvantage',
        text: `${loser.n} actually hits super effectively with ${lMove.primary.name} (${lMove.primary.mult}×), but ${winner.n} compensates with stronger overall stats and bulk.`
      });
    } else {
      reasons.push({
        icon: '🧬',
        title: 'Neutral Elemental Exchange',
        text: `Neither Pokémon holds a major STAB type multiplier (${winner.n}: ${wMove.primary.mult}×, ${loser.n}: ${lMove.primary.mult}×), making damage output and bulk decisive.`
      });
    }

    // 3. Damage / KO Pace
    reasons.push({
      icon: '🎯',
      title: 'KO Pressure & Offense',
      text: `${winner.n} projects ~${Math.min(100, Math.round(wDmg.pct * 100))}% HP per hit with ${wMove.primary.name} (${wMove.primary.kind}), threatening a ${wDmg.koHits}-hit KO vs ${loser.n}’s ${lDmg.koHits}-hit pace.`
    });

    // 4. Base Stat Total / Speed note
    const bstDiff = getBST(winner) - getBST(loser);
    if (bstDiff >= 30) {
      reasons.push({
        icon: '📊',
        title: 'Overall Stat Superiority',
        text: `${winner.n} carries a ${getBST(winner)} Base Stat Total — ${bstDiff} points higher than ${loser.n} (${getBST(loser)} BST).`
      });
    } else if (bstDiff <= -30) {
      reasons.push({
        icon: '🧠',
        title: 'Punching Above Its Weight',
        text: `${winner.n} trails by ${Math.abs(bstDiff)} BST (${getBST(winner)} vs ${getBST(loser)}), yet leverages a sharper matchup profile to take the edge.`
      });
    } else {
      reasons.push({
        icon: '📊',
        title: 'Matched Stat Pedigree',
        text: `Both sit in a similar power tier (${winner.n}: ${getBST(winner)} BST, ${loser.n}: ${getBST(loser)} BST), keeping both turn-order scenarios close.`
      });
    }

    // Build choreographed 10-second battle script (0.0s → 10.0s)
    const script = buildBattleScript(a, b, moveA, moveB, dmgA, dmgB, winnerSide, winProb);

    return {
      a, b, bstA, bstB,
      probA, probB,
      probAWhenFirst: Math.round(rawWhenAFirst * 100),
      probAWhenSecond: Math.round(rawWhenASecond * 100),
      winnerSide, winner, loser, winProb,
      confidenceLabel,
      moveA, moveB,
      dmgA, dmgB,
      reasons,
      script
    };
  }

  function buildBattleScript(a, b, moveA, moveB, dmgA, dmgB, winnerSide, winProb) {
    const first = a.s[5] > b.s[5] ? 'left' : (b.s[5] > a.s[5] ? 'right' : winnerSide);
    const second = first === 'left' ? 'right' : 'left';
    const loseSide = winnerSide === 'left' ? 'right' : 'left';

    const fighter = side => (side === 'left' ? a : b);
    const mv = side => (side === 'left' ? moveA : moveB);
    const dm = side => (side === 'left' ? dmgA : dmgB);

    // Build 4 dramatic, paced exchanges across 10.0 seconds:
    // 0.0 - 1.2s : Intro / Face-off
    // 1.2 - 2.9s : Exchange 1 (faster attacks)
    // 3.0 - 4.7s : Exchange 2 (slower counters)
    // 4.8 - 6.4s : Exchange 3 (loser lands desperation hit)
    // 6.5 - 8.4s : Finisher (winner delivers decisive KO move)
    // 8.4 - 10.0s: KO & Victory Banner
    const events = [];

    // Compute believable HP drops so winner ends between 14% and 58% HP
    const winnerEndHp = Math.max(12, Math.min(62, Math.round(14 + (winProb - 50) * 0.95)));
    const loserHit1 = Math.round(44 + Math.min(18, mv(winnerSide).primary.mult * 7));
    const winnerHit1 = Math.round((100 - winnerEndHp) * (first === loseSide ? 0.56 : 0.45));
    const winnerHit2 = Math.max(6, (100 - winnerEndHp) - winnerHit1);

    const makeEvent = (id, start, end, attackerSide, moveData, hpLoss, isKO, isCrit, label) => ({
      id,
      start,
      end,
      impact: +(start + (end - start) * 0.52).toFixed(2),
      attacker: attackerSide,
      defender: attackerSide === 'left' ? 'right' : 'left',
      attackerName: fighter(attackerSide).n,
      defenderName: fighter(attackerSide === 'left' ? 'right' : 'left').n,
      moveName: moveData.name,
      moveType: moveData.type,
      style: moveData.style,
      c1: moveData.c1 || '#ffffff',
      c2: moveData.c2 || TYPE_COLORS[moveData.type],
      mult: moveData.mult,
      effLabel: effText(moveData.mult),
      hpLossPct: hpLoss,
      damageNum: Math.max(18, Math.round(dm(attackerSide).hp * (hpLoss / 100))),
      isKO,
      isCrit,
      caption: label
    });

    if (first === winnerSide) {
      // Winner opens fast
      const m1 = mv(winnerSide).secondary;
      events.push(makeEvent(1, 1.15, 2.85, winnerSide, m1, loserHit1, false, false, `${fighter(winnerSide).n} opens with ${m1.name}!`));
      const m2 = mv(loseSide).primary;
      events.push(makeEvent(2, 2.95, 4.65, loseSide, m2, winnerHit1, false, false, `${fighter(loseSide).n} counters with ${m2.name}!`));
      const m3 = mv(loseSide).secondary;
      events.push(makeEvent(3, 4.75, 6.25, loseSide, m3, winnerHit2, false, winProb < 60, `${fighter(loseSide).n} pushes back with ${m3.name}!`));
      const m4 = mv(winnerSide).primary;
      events.push(makeEvent(4, 6.35, 8.25, winnerSide, m4, 100 - loserHit1, true, m4.mult >= 2 || winProb >= 72, `${fighter(winnerSide).n} finishes it with ${m4.name}!`));
    } else {
      // Loser opens fast, winner tanks & finishes
      const m1 = mv(loseSide).secondary;
      events.push(makeEvent(1, 1.15, 2.85, loseSide, m1, winnerHit1, false, false, `${fighter(loseSide).n} strikes first with ${m1.name}!`));
      const m2 = mv(winnerSide).secondary;
      events.push(makeEvent(2, 2.95, 4.65, winnerSide, m2, loserHit1, false, false, `${fighter(winnerSide).n} answers with ${m2.name}!`));
      const m3 = mv(loseSide).primary;
      events.push(makeEvent(3, 4.75, 6.25, loseSide, m3, winnerHit2, false, false, `${fighter(loseSide).n} fires off ${m3.name}!`));
      const m4 = mv(winnerSide).primary;
      events.push(makeEvent(4, 6.35, 8.25, winnerSide, m4, 100 - loserHit1, true, true, `${fighter(winnerSide).n} seals victory with ${m4.name}!`));
    }

    return {
      duration: 10.0,
      winnerSide,
      loserSide: loseSide,
      winnerName: fighter(winnerSide).n,
      winnerColor: TYPE_COLORS[fighter(winnerSide).t[0]],
      events
    };
  }

  window.DEX_BATTLE = {
    predictMatchup,
    chooseBestMove
  };
})();
