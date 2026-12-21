/* ============================================================================
   DEXORA — Cinematic 10-Second HTML5 Canvas Battle Simulator & Video Exporter
   Time-deterministic 1280×720 animation + Web Audio SFX + MediaRecorder (.webm)
   ============================================================================ */

(function () {
  const { TYPE_COLORS, artworkUrl, capitalize } = window.DEX_CONST;

  class BattleSFX {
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
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    playLaunch(style) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = style === 'bolt' ? 'sawtooth' : (style === 'beam' ? 'triangle' : 'sine');
      osc.frequency.setValueAtTime(style === 'beam' ? 240 : 180, now);
      osc.frequency.exponentialRampToValueAtTime(style === 'bolt' ? 920 : 520, now + 0.16);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    }

    playImpact(isHeavy = false) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Low punch
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isHeavy ? 150 : 120, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + (isHeavy ? 0.34 : 0.2));
      gain.gain.setValueAtTime(isHeavy ? 0.24 : 0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (isHeavy ? 0.36 : 0.22));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.38);

      // Filtered noise burst
      const len = Math.floor(ctx.sampleRate * (isHeavy ? 0.28 : 0.16));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = isHeavy ? 1400 : 900;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(isHeavy ? 0.14 : 0.08, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + (isHeavy ? 0.28 : 0.16));
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
    }

    playVictory() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const t = now + i * 0.095;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.11, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.58);
      });
    }
  }

  class BattleRenderer {
    constructor(canvas, callbacks = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.W = 1280;
      this.H = 720;
      this.cb = callbacks;
      this.sfx = new BattleSFX();

      this.prediction = null;
      this.imgLeft = null;
      this.imgRight = null;
      this.imgCache = new Map();

      this.time = 0;
      this.playing = false;
      this.rafId = null;
      this.lastTs = 0;
      this.triggeredSfx = new Set();
      this.recording = false;
      this.mediaRecorder = null;

      // Ambient arena particles
      this.motes = Array.from({ length: 42 }, (_, i) => ({
        x: (i * 97) % 1280,
        y: (i * 151) % 720,
        r: 1.5 + (i % 4) * 1.1,
        sp: 12 + (i % 5) * 9,
        alpha: 0.14 + (i % 3) * 0.12
      }));
    }

    loadImage(id) {
      if (this.imgCache.has(id)) return this.imgCache.get(id);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const entry = { img, loaded: false };
      img.onload = () => {
        entry.loaded = true;
        if (!this.playing) this.render();
      };
      img.onerror = () => {
        // Fallback to regular sprite if artwork fails
        if (!img.dataset.fb) {
          img.dataset.fb = '1';
          img.src = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;
        }
      };
      img.src = artworkUrl(id, false);
      this.imgCache.set(id, entry);
      return entry;
    }

    setMatchup(prediction) {
      this.stop();
      this.prediction = prediction;
      this.time = 0;
      this.triggeredSfx.clear();
      this.imgLeft = this.loadImage(prediction.a.id);
      this.imgRight = this.loadImage(prediction.b.id);
      this.render();
      if (this.cb.onTime) this.cb.onTime(0, 10);
      if (this.cb.onState) this.cb.onState('idle');
    }

    play(fromStart = false) {
      if (!this.prediction) return;
      if (fromStart || this.time >= 9.95) {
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
        this.time = Math.min(10.0, this.time + dt);
        this.checkSfx();
        this.render();
        if (this.cb.onTime) this.cb.onTime(this.time, 10);
        if (this.time >= 10.0) {
          this.playing = false;
          if (this.cb.onState) this.cb.onState('ended');
          if (this.recording && this.mediaRecorder && this.mediaRecorder.state === 'recording') {
            this.mediaRecorder.stop();
          }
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
      this.time = Math.max(0, Math.min(10, Number(t)));
      this.render();
      if (this.cb.onTime) this.cb.onTime(this.time, 10);
    }

    setSfx(on) {
      this.sfx.enabled = !!on;
    }

    checkSfx() {
      if (!this.prediction) return;
      for (const ev of this.prediction.script.events) {
        if (this.time >= ev.start + 0.15 && !this.triggeredSfx.has(`l-${ev.id}`)) {
          this.triggeredSfx.add(`l-${ev.id}`);
          this.sfx.playLaunch(ev.style);
        }
        if (this.time >= ev.impact && !this.triggeredSfx.has(`i-${ev.id}`)) {
          this.triggeredSfx.add(`i-${ev.id}`);
          this.sfx.playImpact(ev.isKO || ev.mult >= 2);
        }
      }
      if (this.time >= 8.4 && !this.triggeredSfx.has('victory')) {
        this.triggeredSfx.add('victory');
        this.sfx.playVictory();
      }
    }

    recordVideo(onStatus) {
      if (!this.prediction || this.recording) return;
      if (typeof MediaRecorder === 'undefined' || !this.canvas.captureStream) {
        if (onStatus) onStatus('error', 'Your browser does not support canvas video recording.');
        return;
      }

      const mimeCandidates = [
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm'
      ];
      const mimeType = mimeCandidates.find(m => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';

      let stream;
      try {
        stream = this.canvas.captureStream(30);
      } catch (err) {
        if (onStatus) onStatus('error', 'Unable to capture canvas stream.');
        return;
      }

      const chunks = [];
      let recorder;
      try {
        recorder = mimeType ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4500000 }) : new MediaRecorder(stream);
      } catch (e) {
        if (onStatus) onStatus('error', 'Video encoder could not initialize.');
        return;
      }

      this.mediaRecorder = recorder;
      this.recording = true;
      if (onStatus) onStatus('recording', 'Recording 10s HD battle (.webm)…');

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = () => {
        this.recording = false;
        const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
        const url = URL.createObjectURL(blob);
        const aSlug = this.prediction.a.slug;
        const bSlug = this.prediction.b.slug;
        const link = document.createElement('a');
        link.href = url;
        link.download = `dexora-${aSlug}-vs-${bSlug}-10s.webm`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        if (onStatus) onStatus('done', `Saved dexora-${aSlug}-vs-${bSlug}-10s.webm`);
      };

      recorder.start(120);
      this.play(true);
    }

    // ------------------------------------------------------------------------
    // Rendering helpers
    // ------------------------------------------------------------------------
    easeOutCubic(x) { return 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3); }
    easeInOut(x) {
      x = Math.max(0, Math.min(1, x));
      return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
    }

    hexToRgba(hex, a) {
      const h = (hex || '#888888').replace('#', '');
      const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
      const n = parseInt(full, 16);
      const r = (n >> 16) & 255;
      const g = (n >> 8) & 255;
      const b = n & 255;
      return `rgba(${r},${g},${b},${a})`;
    }

    render() {
      const ctx = this.ctx;
      const W = this.W;
      const H = this.H;
      const t = this.time;

      if (!this.prediction) {
        ctx.fillStyle = '#11151d';
        ctx.fillRect(0, 0, W, H);
        return;
      }

      const { a, b, script, probA, probB } = this.prediction;
      const cLeft = TYPE_COLORS[a.t[0]] || '#e05a2b';
      const cRight = TYPE_COLORS[b.t[0]] || '#2e86de';

      // Determine active attack event & HP state deterministically at time t
      let hpLeft = 100;
      let hpRight = 100;
      let activeEv = null;
      let shake = 0;
      let flashLeft = 0;
      let flashRight = 0;
      let screenFlash = 0;

      for (const ev of script.events) {
        if (t >= ev.start && t <= ev.end) activeEv = ev;

        if (t >= ev.impact) {
          const hitProgress = Math.min(1, (t - ev.impact) / 0.45);
          const loss = ev.hpLossPct * this.easeOutCubic(hitProgress);
          if (ev.defender === 'left') hpLeft -= loss;
          else hpRight -= loss;

          const dtImp = t - ev.impact;
          if (dtImp < 0.36) {
            const amp = (1 - dtImp / 0.36);
            shake = Math.max(shake, amp * (ev.isKO ? 22 : (ev.mult >= 2 ? 15 : 9)));
            if (ev.defender === 'left') flashLeft = Math.max(flashLeft, amp);
            else flashRight = Math.max(flashRight, amp);
            if (ev.isKO && dtImp < 0.22) screenFlash = (1 - dtImp / 0.22) * 0.45;
          }
        }
      }
      hpLeft = Math.max(0, hpLeft);
      hpRight = Math.max(0, hpRight);

      // Camera shake transform
      ctx.save();
      if (shake > 0.2) {
        const sx = Math.sin(t * 95) * shake;
        const sy = Math.cos(t * 112) * shake * 0.6;
        ctx.translate(sx, sy);
      }

      // 1. Dynamic Elemental Arena Backdrop
      this.drawArena(ctx, W, H, cLeft, cRight, t);

      // 2. Fighter Base Positions + Entrance / Lunge / Recoil / KO Physics
      const introP = this.easeOutCubic(t / 0.85);
      let lx = 315 - (1 - introP) * 260;
      let ly = 445 + Math.sin(t * 2.8) * 7;
      let rx = 965 + (1 - introP) * 260;
      let ry = 445 + Math.sin(t * 2.8 + 1.6) * 7;
      let lScale = 1;
      let rScale = 1;
      let lAlpha = 1;
      let rAlpha = 1;
      let lRot = 0;
      let rRot = 0;

      if (activeEv) {
        const p = (t - activeEv.start) / (activeEv.end - activeEv.start);
        const isAtkLeft = activeEv.attacker === 'left';

        // Attacker windup & lunge
        let atkOffset = 0;
        let atkScale = 1;
        if (p < 0.35) {
          atkOffset = -Math.sin((p / 0.35) * Math.PI * 0.5) * 38;
          atkScale = 1 + (p / 0.35) * 0.06;
        } else if (p < 0.62) {
          const lp = (p - 0.35) / 0.27;
          const dist = activeEv.style === 'dash' || activeEv.style === 'slam' || activeEv.style === 'flurry' ? 390 : 120;
          atkOffset = -38 + Math.sin(lp * Math.PI) * (dist + 38);
          atkScale = 1.06;
        } else {
          const rp = (p - 0.62) / 0.38;
          atkOffset = -38 * (1 - rp) * 0.2;
        }

        if (isAtkLeft) { lx += atkOffset; lScale = atkScale; }
        else { rx -= atkOffset; rScale = atkScale; }

        // Defender knockback on impact
        if (t >= activeEv.impact) {
          const dt = t - activeEv.impact;
          if (dt < 0.55) {
            const kb = Math.sin((dt / 0.55) * Math.PI) * (activeEv.isKO ? 72 : 42);
            if (isAtkLeft) { rx += kb; rRot = (kb / 72) * 0.14; }
            else { lx -= kb; lRot = -(kb / 72) * 0.14; }
          }
        }
      }

      // KO & Victory animation (8.2s → 10.0s)
      if (t >= 8.2) {
        const koP = this.easeOutCubic((t - 8.2) / 0.7);
        const bounce = Math.abs(Math.sin((t - 8.2) * 6)) * 18 * Math.max(0, 1 - (t - 8.2) * 0.4);
        if (script.loserSide === 'left') {
          lAlpha = Math.max(0.14, 1 - koP * 0.86);
          ly += koP * 48;
          lRot = -koP * 0.38;
          ry -= bounce;
          rScale = 1.08;
        } else {
          rAlpha = Math.max(0.14, 1 - koP * 0.86);
          ry += koP * 48;
          rRot = koP * 0.38;
          ly -= bounce;
          lScale = 1.08;
        }
      }

      // 3. Draw Arena Ground Pedestals & Shadows
      this.drawPedestal(ctx, 315, 578, 175, cLeft, lAlpha);
      this.drawPedestal(ctx, 965, 578, 175, cRight, rAlpha);

      // 4. Subtle Attack Windup Aura behind Attacker
      if (activeEv && t < activeEv.impact + 0.1) {
        const p = (t - activeEv.start) / (activeEv.impact - activeEv.start);
        const ax = activeEv.attacker === 'left' ? lx : rx;
        const ay = activeEv.attacker === 'left' ? ly : ry;
        const auraR = 135 + Math.sin(t * 24) * 14;
        const grad = ctx.createRadialGradient(ax, ay, 20, ax, ay, auraR);
        grad.addColorStop(0, this.hexToRgba(activeEv.c1, 0.42 * Math.min(1, p * 1.4)));
        grad.addColorStop(0.6, this.hexToRgba(activeEv.c2, 0.25 * Math.min(1, p * 1.4)));
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ax, ay, auraR, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. Draw Fighters (flip left fighter to face right)
      this.drawFighter(ctx, this.imgLeft, lx, ly, 265 * lScale, true, lAlpha, lRot, flashLeft, a.n);
      this.drawFighter(ctx, this.imgRight, rx, ry, 265 * rScale, false, rAlpha, rRot, flashRight, b.n);

      // 6. Active Elemental Attack VFX
      if (activeEv) {
        this.drawAttackVFX(ctx, activeEv, lx, ly, rx, ry, t);
      }

      // 7. Floating Damage & Effectiveness Callouts
      for (const ev of script.events) {
        if (t >= ev.impact && t <= ev.impact + 1.15) {
          const dp = (t - ev.impact) / 1.15;
          const dx = ev.defender === 'left' ? 315 : 965;
          const dy = 310 - this.easeOutCubic(dp) * 58;
          const alpha = dp > 0.72 ? (1 - dp) / 0.28 : 1;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.textAlign = 'center';
          ctx.font = '800 50px "Space Grotesk", sans-serif';
          ctx.lineWidth = 7;
          ctx.strokeStyle = 'rgba(0,0,0,0.75)';
          const dmgText = `-${ev.damageNum}`;
          ctx.strokeText(dmgText, dx, dy);
          ctx.fillStyle = ev.mult >= 2 ? '#fde047' : '#ffffff';
          ctx.fillText(dmgText, dx, dy);

          if (ev.effLabel) {
            ctx.font = '700 21px "Plus Jakarta Sans", sans-serif';
            const fill = ev.mult >= 2 ? '#fb923c' : (ev.mult === 0 ? '#cbd5e1' : '#93c5fd');
            ctx.strokeText(ev.effLabel, dx, dy - 42);
            ctx.fillStyle = fill;
            ctx.fillText(ev.effLabel, dx, dy - 42);
          } else if (ev.isCrit) {
            ctx.font = '700 21px "Plus Jakarta Sans", sans-serif';
            ctx.strokeText('CRITICAL HIT!', dx, dy - 42);
            ctx.fillStyle = '#fde047';
            ctx.fillText('CRITICAL HIT!', dx, dy - 42);
          }
          ctx.restore();
        }
      }

      // 8. Screen flash on KO hit
      if (screenFlash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${screenFlash})`;
        ctx.fillRect(-40, -40, W + 80, H + 80);
      }

      ctx.restore(); // end shake

      // 9. Broadcast HUD (Top Health Bars, Names, Move Ticker)
      this.drawHUD(ctx, W, H, a, b, hpLeft, hpRight, cLeft, cRight, probA, probB, activeEv, t);

      // 10. Intro VS Flash (0.0 – 1.1s)
      if (t < 1.15) {
        const ip = t < 0.25 ? t / 0.25 : (t > 0.85 ? (1.15 - t) / 0.3 : 1);
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, ip));
        ctx.translate(W / 2, H / 2 - 20);
        const sc = 0.82 + this.easeOutCubic(Math.min(1, t / 0.35)) * 0.18;
        ctx.scale(sc, sc);
        ctx.fillStyle = 'rgba(12, 14, 20, 0.78)';
        this.roundRect(ctx, -195, -52, 390, 104, 24);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 44px "Space Grotesk", sans-serif';
        ctx.fillText('VS BATTLE', 0, 10);
        ctx.font = '600 16px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.fillText(`${a.n.toUpperCase()}  ×  ${b.n.toUpperCase()}`, 0, 36);
        ctx.restore();
      }

      // 11. Victory Banner (8.35 – 10.0s)
      if (t >= 8.35) {
        const vp = this.easeOutCubic((t - 8.35) / 0.45);
        const winHp = Math.round(script.winnerSide === 'left' ? hpLeft : hpRight);
        const winProb = script.winnerSide === 'left' ? probA : probB;
        ctx.save();
        ctx.globalAlpha = vp;
        ctx.translate(W / 2, 345 + (1 - vp) * 32);

        const grad = ctx.createLinearGradient(-290, 0, 290, 0);
        grad.addColorStop(0, 'rgba(10,12,18,0.88)');
        grad.addColorStop(0.5, this.hexToRgba(script.winnerColor, 0.38));
        grad.addColorStop(1, 'rgba(10,12,18,0.88)');

        ctx.fillStyle = 'rgba(10,12,18,0.86)';
        this.roundRect(ctx, -310, -78, 620, 156, 26);
        ctx.fill();
        ctx.fillStyle = grad;
        this.roundRect(ctx, -310, -78, 620, 156, 26);
        ctx.fill();
        ctx.strokeStyle = this.hexToRgba(script.winnerColor, 0.85);
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = '#fde047';
        ctx.font = '700 18px "JetBrains Mono", monospace';
        ctx.fillText('SIMULATION COMPLETE · K.O.', 0, -34);

        ctx.fillStyle = '#ffffff';
        ctx.font = '700 48px "Space Grotesk", sans-serif';
        ctx.fillText(`${script.winnerName} Wins!`, 0, 18);

        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(`${winHp}% HP Remaining  ·  ${winProb}% Predicted Win Odds`, 0, 52);
        ctx.restore();
      }
    }

    drawArena(ctx, W, H, cLeft, cRight, t) {
      // Base sky
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#0d111a');
      sky.addColorStop(0.58, '#171d2c');
      sky.addColorStop(1, '#0b0e15');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // Left & Right elemental ambient washes
      const gL = ctx.createRadialGradient(240, 290, 40, 240, 290, 560);
      gL.addColorStop(0, this.hexToRgba(cLeft, 0.34));
      gL.addColorStop(1, 'transparent');
      ctx.fillStyle = gL;
      ctx.fillRect(0, 0, W, H);

      const gR = ctx.createRadialGradient(1040, 290, 40, 1040, 290, 560);
      gR.addColorStop(0, this.hexToRgba(cRight, 0.34));
      gR.addColorStop(1, 'transparent');
      ctx.fillStyle = gR;
      ctx.fillRect(0, 0, W, H);

      // Arena floor horizon
      const floorY = 505;
      const floorGrad = ctx.createLinearGradient(0, floorY, 0, H);
      floorGrad.addColorStop(0, 'rgba(255,255,255,0.06)');
      floorGrad.addColorStop(0.18, 'rgba(15,18,26,0.92)');
      floorGrad.addColorStop(1, '#07090d');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, floorY, W, H - floorY);

      // Horizon energy line
      const lineGrad = ctx.createLinearGradient(0, 0, W, 0);
      lineGrad.addColorStop(0, this.hexToRgba(cLeft, 0.65));
      lineGrad.addColorStop(0.5, 'rgba(255,255,255,0.35)');
      lineGrad.addColorStop(1, this.hexToRgba(cRight, 0.65));
      ctx.fillStyle = lineGrad;
      ctx.fillRect(0, floorY, W, 2);

      // Center stadium ring
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(W / 2, 578, 170, 36, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(W / 2, 578, 42, 10, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Diagonal stadium light shafts
      ctx.save();
      ctx.globalAlpha = 0.045;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(140, 0); ctx.lineTo(340, 0); ctx.lineTo(440, H); ctx.lineTo(80, H);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(940, 0); ctx.lineTo(1140, 0); ctx.lineTo(1200, H); ctx.lineTo(840, H);
      ctx.fill();
      ctx.restore();

      // Subtle floating ambient motes
      for (let i = 0; i < this.motes.length; i++) {
        const m = this.motes[i];
        const y = ((m.y - t * m.sp) % H + H) % H;
        const x = m.x + Math.sin(t * 0.8 + i) * 16;
        ctx.fillStyle = i % 2 === 0 ? this.hexToRgba(cLeft, m.alpha) : this.hexToRgba(cRight, m.alpha);
        ctx.beginPath();
        ctx.arc(x, y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawPedestal(ctx, cx, cy, rx, color, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, rx);
      g.addColorStop(0, this.hexToRgba(color, 0.34));
      g.addColorStop(0.65, this.hexToRgba(color, 0.08));
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, 36, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = this.hexToRgba(color, 0.45);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * 0.72, 22, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Contact shadow
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 92, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawFighter(ctx, entry, cx, cy, size, flipX, alpha, rot, flash, name) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.rotate(rot);

      if (entry && entry.loaded) {
        ctx.save();
        if (flipX) ctx.scale(-1, 1);
        ctx.shadowColor = flash > 0.1 ? 'rgba(255,255,255,0.9)' : 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = flash > 0.1 ? 36 : 24;
        ctx.shadowOffsetY = 14;
        if (flash > 0.15) {
          ctx.filter = `brightness(${1 + flash * 1.4})`;
        }
        ctx.drawImage(entry.img, -size / 2, -size / 2, size, size);
        ctx.restore();
      } else {
        // Clean loading silhouette ring
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.beginPath();
        ctx.arc(0, 0, 82, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.font = '600 18px "Space Grotesk", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(name, 0, 6);
      }

      ctx.restore();
    }

    drawAttackVFX(ctx, ev, lx, ly, rx, ry, t) {
      const fromX = ev.attacker === 'left' ? lx + 70 : rx - 70;
      const fromY = ev.attacker === 'left' ? ly - 15 : ry - 15;
      const toX = ev.defender === 'left' ? lx : rx;
      const toY = ev.defender === 'left' ? ly - 10 : ry - 10;
      const dir = toX >= fromX ? 1 : -1;

      const travelStart = ev.start + 0.25;
      const travelEnd = ev.impact + 0.35;
      if (t < travelStart || t > travelEnd) return;

      const p = (t - travelStart) / (ev.impact - travelStart);
      const cp = Math.max(0, Math.min(1, p));
      const fade = t > ev.impact ? Math.max(0, 1 - (t - ev.impact) / 0.35) : 1;

      ctx.save();
      ctx.globalAlpha = fade;

      if (ev.style === 'beam' || ev.style === 'stream') {
        const endX = fromX + (toX - fromX) * cp;
        const endY = fromY + (toY - fromY) * cp;
        const thick = ev.style === 'beam' ? 42 : 34;

        ctx.lineCap = 'round';
        ctx.strokeStyle = this.hexToRgba(ev.c2, 0.55);
        ctx.lineWidth = thick * 1.65;
        ctx.beginPath(); ctx.moveTo(fromX, fromY); ctx.lineTo(endX, endY); ctx.stroke();

        ctx.strokeStyle = ev.c2;
        ctx.lineWidth = thick;
        ctx.beginPath(); ctx.moveTo(fromX, fromY); ctx.lineTo(endX, endY); ctx.stroke();

        ctx.strokeStyle = ev.c1;
        ctx.lineWidth = thick * 0.42;
        ctx.beginPath(); ctx.moveTo(fromX, fromY); ctx.lineTo(endX, endY); ctx.stroke();

        // Flying sparks along stream
        for (let i = 0; i < 16; i++) {
          const sp = ((i / 16) + t * 2.5) % 1;
          const sx = fromX + (endX - fromX) * sp;
          const sy = fromY + (endY - fromY) * sp + Math.sin(t * 28 + i * 2.1) * (ev.style === 'stream' ? 28 : 14);
          ctx.fillStyle = i % 2 === 0 ? ev.c1 : ev.c2;
          ctx.beginPath();
          ctx.arc(sx, sy, 4 + (i % 4) * 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (ev.style === 'bolt') {
        // Jagged lightning bolt from sky + arc between fighters
        const drawBolt = (x1, y1, x2, y2, w, color) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = w;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          const steps = 8;
          for (let s = 1; s < steps; s++) {
            const frac = s / steps;
            const jx = (Math.sin(t * 60 + s * 4.7) * 26);
            const jy = (Math.cos(t * 50 + s * 3.1) * 18);
            ctx.lineTo(x1 + (x2 - x1) * frac + jx, y1 + (y2 - y1) * frac + jy);
          }
          ctx.lineTo(x2, y2);
          ctx.stroke();
        };
        if (p >= 0.4) {
          drawBolt(toX, 40, toX, toY + 30, 22, this.hexToRgba(ev.c2, 0.5));
          drawBolt(toX, 40, toX, toY + 30, 10, ev.c2);
          drawBolt(toX, 40, toX, toY + 30, 4, '#ffffff');
        }
        drawBolt(fromX, fromY, fromX + (toX - fromX) * cp, toY, 8, ev.c2);
        drawBolt(fromX, fromY, fromX + (toX - fromX) * cp, toY, 3, '#ffffff');
      } else if (ev.style === 'orb') {
        const ox = fromX + (toX - fromX) * this.easeInOut(cp);
        const oy = fromY + (toY - fromY) * this.easeInOut(cp) - Math.sin(cp * Math.PI) * 55;
        const r = t >= ev.impact ? 48 + (t - ev.impact) * 280 : 48;
        const g = ctx.createRadialGradient(ox, oy, 8, ox, oy, r * 1.4);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.35, ev.c1);
        g.addColorStop(0.7, this.hexToRgba(ev.c2, 0.85));
        g.addColorStop(1, 'transparent');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ox, oy, r * 1.4, 0, Math.PI * 2);
        ctx.fill();
      } else if (ev.style === 'shards') {
        for (let i = 0; i < 7; i++) {
          const lag = i * 0.07;
          const sp = Math.max(0, Math.min(1, (cp - lag) / (1 - lag * 0.4)));
          const sx = (fromX + (toX - fromX) * sp) + (i - 3) * 18 * (1 - sp);
          const sy = (fromY - 120 - (i % 3) * 35) + (toY - (fromY - 120)) * sp;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(dir * 0.65);
          ctx.fillStyle = i % 2 === 0 ? ev.c1 : ev.c2;
          ctx.beginPath();
          ctx.moveTo(0, -18); ctx.lineTo(12, 0); ctx.lineTo(0, 18); ctx.lineTo(-12, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      } else if (ev.style === 'ring' || ev.style === 'wave') {
        for (let i = 0; i < 3; i++) {
          const rp = Math.max(0, Math.min(1, cp - i * 0.16));
          const x = fromX + (toX - fromX) * rp;
          ctx.strokeStyle = i % 2 === 0 ? ev.c2 : ev.c1;
          ctx.lineWidth = 10 - i * 2;
          ctx.beginPath();
          ctx.ellipse(x, toY, 26 + rp * 55, 68 + rp * 65, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (ev.style === 'quake') {
        // Seismic ground fissure & rising rock spikes
        for (let i = 0; i < 6; i++) {
          const rp = Math.max(0, Math.min(1, cp * 1.25 - i * 0.1));
          const x = fromX + (toX - fromX) * ((i + 1) / 6);
          const h = Math.sin(rp * Math.PI) * 130;
          ctx.fillStyle = i % 2 === 0 ? ev.c2 : ev.c1;
          ctx.beginPath();
          ctx.moveTo(x - 24, 578);
          ctx.lineTo(x, 578 - h);
          ctx.lineTo(x + 24, 578);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        // dash / slam / flurry slash bursts
        const cx = toX;
        const cy = toY;
        const count = ev.style === 'flurry' ? 5 : 3;
        if (p >= 0.45) {
          for (let i = 0; i < count; i++) {
            const ang = (i / count) * Math.PI + t * 5;
            ctx.strokeStyle = i % 2 === 0 ? '#ffffff' : ev.c2;
            ctx.lineWidth = 9;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(ang) * -95, cy + Math.sin(ang) * -95);
            ctx.lineTo(cx + Math.cos(ang) * 95, cy + Math.sin(ang) * 95);
            ctx.stroke();
          }
        }
      }

      // Impact radial shockwave burst
      if (t >= ev.impact) {
        const bp = Math.min(1, (t - ev.impact) / 0.35);
        ctx.strokeStyle = this.hexToRgba(ev.c1, (1 - bp) * 0.9);
        ctx.lineWidth = 10 * (1 - bp);
        ctx.beginPath();
        ctx.arc(toX, toY, 28 + bp * 155, 0, Math.PI * 2);
        ctx.stroke();

        // Spark particles
        for (let k = 0; k < 14; k++) {
          const ang = (k / 14) * Math.PI * 2 + 0.25;
          const dist = 25 + this.easeOutCubic(bp) * (120 + (k % 3) * 38);
          ctx.fillStyle = k % 2 === 0 ? ev.c1 : ev.c2;
          ctx.beginPath();
          ctx.arc(toX + Math.cos(ang) * dist, toY + Math.sin(ang) * dist, 7 * (1 - bp) + 1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }

    drawHUD(ctx, W, H, a, b, hpL, hpR, cL, cR, probA, probB, activeEv, t) {
      // Top Fighter Bars
      const drawPanel = (x, y, w, name, types, hp, color, prob, alignRight) => {
        ctx.save();
        ctx.fillStyle = 'rgba(10, 13, 20, 0.78)';
        this.roundRect(ctx, x, y, w, 92, 18);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.textAlign = alignRight ? 'right' : 'left';
        const tx = alignRight ? x + w - 22 : x + 22;
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 24px "Space Grotesk", sans-serif';
        ctx.fillText(name, tx, y + 36);

        ctx.textAlign = alignRight ? 'left' : 'right';
        const px = alignRight ? x + 22 : x + w - 22;
        ctx.fillStyle = 'rgba(255,255,255,0.68)';
        ctx.font = '600 16px "JetBrains Mono", monospace';
        ctx.fillText(`${Math.round(hp)}% HP`, px, y + 35);

        // HP bar track
        const bx = x + 22;
        const bw = w - 44;
        const by = y + 52;
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        this.roundRect(ctx, bx, by, bw, 12, 6);
        ctx.fill();

        const hpColor = hp > 50 ? '#34d399' : (hp > 22 ? '#fbbf24' : '#f87171');
        const fillW = Math.max(0, (bw * hp) / 100);
        if (fillW > 0) {
          ctx.fillStyle = hpColor;
          this.roundRect(ctx, alignRight ? bx + bw - fillW : bx, by, fillW, 12, 6);
          ctx.fill();
        }

        // Subline: type + odds
        ctx.textAlign = alignRight ? 'right' : 'left';
        ctx.fillStyle = this.hexToRgba(color, 1);
        ctx.font = '700 12px "JetBrains Mono", monospace';
        ctx.fillText(types.map(capitalize).join(' / ').toUpperCase(), tx, y + 81);

        ctx.textAlign = alignRight ? 'left' : 'right';
        ctx.fillStyle = 'rgba(255,255,255,0.48)';
        ctx.fillText(`${prob}% ODDS`, px, y + 81);
        ctx.restore();
      };

      drawPanel(36, 26, 470, a.n, a.t, hpL, cL, probA, false);
      drawPanel(W - 506, 26, 470, b.n, b.t, hpR, cR, probB, true);

      // Center Timer Badge
      ctx.save();
      ctx.fillStyle = 'rgba(10, 13, 20, 0.82)';
      this.roundRect(ctx, W / 2 - 58, 38, 116, 46, 23);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 20px "JetBrains Mono", monospace';
      ctx.fillText(`${t.toFixed(1)}s`, W / 2, 68);
      ctx.restore();

      // Bottom Commentary Strip
      let caption = `${a.n} and ${b.n} face off across the arena.`;
      let accent = '#ffffff';
      if (activeEv) {
        caption = activeEv.caption;
        accent = activeEv.c2;
      } else if (t >= 8.35) {
        caption = `${this.prediction.script.winnerName} claims victory after a fierce 10-second exchange!`;
        accent = this.prediction.script.winnerColor;
      }

      ctx.save();
      ctx.fillStyle = 'rgba(8, 10, 16, 0.82)';
      this.roundRect(ctx, 180, H - 76, W - 360, 48, 24);
      ctx.fill();
      ctx.strokeStyle = this.hexToRgba(accent, 0.5);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 19px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(caption, W / 2, H - 45);
      ctx.restore();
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
  }

  window.BattleRenderer = BattleRenderer;
})();
