/* ============================================================================
   DEXORA — Elemental Move Special Effects Renderer (All 18 Pokémon Types)
   Shared by both 1v1 and Party Battle HTML5 Canvas simulators.
   ============================================================================ */

(function () {
  function hexToRgba(hex, a) {
    const h = (hex || '#888888').replace('#', '');
    const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
    const n = parseInt(full, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  function easeOutCubic(x) {
    x = Math.max(0, Math.min(1, x));
    return 1 - Math.pow(1 - x, 3);
  }

  function drawStar(ctx, x, y, outerR, innerR, pts, rot, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < pts * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i / (pts * 2)) * Math.PI * 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawBolt(ctx, x1, y1, x2, y2, w, color, t, seed, steps = 8) {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    for (let s = 1; s < steps; s++) {
      const f = s / steps;
      const amp = Math.sin(f * Math.PI);
      const jx = Math.sin(t * 62 + s * 4.3 + seed * 1.9) * 26 * amp;
      const jy = Math.cos(t * 54 + s * 3.1 + seed * 2.7) * 18 * amp;
      ctx.lineTo(x1 + (x2 - x1) * f + jx, y1 + (y2 - y1) * f + jy);
    }
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function drawCrystal(ctx, x, y, r, angle, color, edgeColor) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.strokeStyle = edgeColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.55);
    ctx.lineTo(r * 0.65, 0);
    ctx.lineTo(0, r * 1.55);
    ctx.lineTo(-r * 0.65, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawLeaf(ctx, x, y, len, angle, color, veinColor) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-len, 0);
    ctx.quadraticCurveTo(0, -len * 0.72, len, 0);
    ctx.quadraticCurveTo(0, len * 0.72, -len, 0);
    ctx.fill();
    ctx.strokeStyle = veinColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-len * 0.75, 0);
    ctx.lineTo(len * 0.75, 0);
    ctx.stroke();
    ctx.restore();
  }

  function drawSnowflake(ctx, x, y, r, rot, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const ex = Math.cos(a) * r;
      const ey = Math.sin(a) * r;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSlash(ctx, cx, cy, len, angle, thick, cOuter, cInner) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = cOuter;
    ctx.beginPath();
    ctx.moveTo(-len, 0);
    ctx.quadraticCurveTo(0, -thick, len, 0);
    ctx.quadraticCurveTo(0, thick * 0.25, -len, 0);
    ctx.fill();
    ctx.fillStyle = cInner;
    ctx.beginPath();
    ctx.moveTo(-len * 0.78, 0);
    ctx.quadraticCurveTo(0, -thick * 0.45, len * 0.78, 0);
    ctx.quadraticCurveTo(0, thick * 0.12, -len * 0.78, 0);
    ctx.fill();
    ctx.restore();
  }

  function drawMoveEffect(ctx, ev, fromX, fromY, toX, toY, t, travelStart, fadeDuration) {
    if (t < travelStart || t > ev.impact + fadeDuration) return;
    const span = Math.max(0.08, ev.impact - travelStart);
    const p = (t - travelStart) / span;
    const cp = Math.max(0, Math.min(1, p));
    const fade = t > ev.impact ? Math.max(0, 1 - (t - ev.impact) / Math.max(0.12, fadeDuration)) : 1;
    const dx = toX - fromX;
    const dy = toY - fromY;
    const dir = dx >= 0 ? 1 : -1;
    const angle = Math.atan2(dy, dx);
    const mType = (ev.moveType || 'normal').toLowerCase();
    const c1 = ev.c1 || '#ffffff';
    const c2 = ev.c2 || '#94a3b8';
    const isHeavy = ev.isKO || (ev.mult && ev.mult >= 2);

    ctx.save();
    ctx.globalAlpha = fade;

    // Type-specific elemental choreography
    switch (mType) {
      case 'fire': {
        const endX = fromX + dx * cp;
        const endY = fromY + dy * cp;
        // Heat aura glow behind flame stream
        ctx.lineCap = 'round';
        ctx.strokeStyle = hexToRgba('#f97316', 0.34);
        ctx.lineWidth = 72;
        ctx.beginPath(); ctx.moveTo(fromX, fromY); ctx.lineTo(endX, endY); ctx.stroke();

        // Swirling flame tongue ribbon
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 34;
        ctx.beginPath();
        for (let i = 0; i <= 14; i++) {
          const f = i / 14;
          const fx = fromX + (endX - fromX) * f;
          const fy = fromY + (endY - fromY) * f + Math.sin(t * 24 + f * 9) * 18;
          if (i === 0) ctx.moveTo(fx, fy); else ctx.lineTo(fx, fy);
        }
        ctx.stroke();

        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 14;
        ctx.beginPath();
        for (let i = 0; i <= 14; i++) {
          const f = i / 14;
          const fx = fromX + (endX - fromX) * f;
          const fy = fromY + (endY - fromY) * f + Math.cos(t * 26 + f * 10) * 10;
          if (i === 0) ctx.moveTo(fx, fy); else ctx.lineTo(fx, fy);
        }
        ctx.stroke();

        // Fireball head + rising embers
        const fg = ctx.createRadialGradient(endX, endY, 6, endX, endY, 62);
        fg.addColorStop(0, '#ffffff');
        fg.addColorStop(0.32, '#fde047');
        fg.addColorStop(0.68, '#f97316');
        fg.addColorStop(1, 'transparent');
        ctx.fillStyle = fg;
        ctx.beginPath(); ctx.arc(endX, endY, 62, 0, Math.PI * 2); ctx.fill();

        for (let i = 0; i < 18; i++) {
          const sp = ((i / 18) + t * 2.1) % 1;
          const ex = fromX + (endX - fromX) * sp + Math.sin(t * 15 + i * 2.1) * 14;
          const ey = fromY + (endY - fromY) * sp - (sp * 36) + Math.cos(t * 19 + i) * 18;
          ctx.fillStyle = i % 3 === 0 ? '#fef08a' : (i % 2 === 0 ? '#fb923c' : '#dc2626');
          ctx.beginPath(); ctx.arc(ex, ey, 3.5 + (i % 4) * 2, 0, Math.PI * 2); ctx.fill();
        }
        break;
      }

      case 'water': {
        const endX = fromX + dx * cp;
        const endY = fromY + dy * cp;
        // High-pressure hydro stream with foamy rings
        ctx.lineCap = 'round';
        ctx.strokeStyle = hexToRgba('#0284c7', 0.45);
        ctx.lineWidth = 64;
        ctx.beginPath(); ctx.moveTo(fromX, fromY); ctx.lineTo(endX, endY); ctx.stroke();

        for (let w = 0; w < 2; w++) {
          ctx.strokeStyle = w === 0 ? '#0ea5e9' : '#bae6fd';
          ctx.lineWidth = w === 0 ? 28 : 11;
          ctx.beginPath();
          for (let i = 0; i <= 16; i++) {
            const f = i / 16;
            const wx = fromX + (endX - fromX) * f;
            const wy = fromY + (endY - fromY) * f + Math.sin(t * 22 + f * 10 + w * Math.PI) * (16 - w * 6);
            if (i === 0) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
          }
          ctx.stroke();
        }
        // Foam spiral rings
        for (let i = 0; i < 4; i++) {
          const rp = ((i / 4) + t * 2.2) % 1;
          const rx = fromX + (endX - fromX) * rp;
          const ry = fromY + (endY - fromY) * rp;
          ctx.strokeStyle = hexToRgba('#e0f2fe', 0.78);
          ctx.lineWidth = 4;
          ctx.beginPath(); ctx.ellipse(rx, ry, 14, 34, angle, 0, Math.PI * 2); ctx.stroke();
        }
        // Droplets
        for (let i = 0; i < 16; i++) {
          const dp = ((i / 16) + t * 2.6) % 1;
          const sx = fromX + (endX - fromX) * dp;
          const sy = fromY + (endY - fromY) * dp + Math.sin(i * 3.7 + t * 18) * 32;
          ctx.fillStyle = i % 2 === 0 ? '#e0f2fe' : '#38bdf8';
          ctx.beginPath(); ctx.arc(sx, sy, 3 + (i % 4) * 2.2, 0, Math.PI * 2); ctx.fill();
        }
        break;
      }

      case 'electric': {
        // Sky thunderbolt + twin jagged arcs + spark halo
        const endX = fromX + dx * cp;
        const endY = fromY + dy * cp;
        if (cp >= 0.35) {
          drawBolt(ctx, toX, 30, toX, toY + 36, 26, hexToRgba('#facc15', 0.42), t, 1, 10);
          drawBolt(ctx, toX, 30, toX, toY + 36, 11, '#facc15', t, 2, 10);
          drawBolt(ctx, toX, 30, toX, toY + 36, 4.5, '#ffffff', t, 2, 10);
        }
        drawBolt(ctx, fromX, fromY, endX, endY, 16, hexToRgba('#fde047', 0.45), t, 3, 9);
        drawBolt(ctx, fromX, fromY, endX, endY, 7, '#facc15', t, 4, 9);
        drawBolt(ctx, fromX, fromY, endX, endY, 3, '#ffffff', t, 4, 9);
        if (cp >= 0.5) {
          drawBolt(ctx, fromX, fromY - 14, endX, endY + 12, 4, '#38bdf8', t, 5, 7);
        }
        // Crackling electric spark stars
        for (let i = 0; i < 8; i++) {
          const a = t * 14 + (i / 8) * Math.PI * 2;
          const r = 34 + (i % 3) * 22;
          drawStar(ctx, endX + Math.cos(a) * r, endY + Math.sin(a) * r, 8, 2.5, 4, a, i % 2 === 0 ? '#ffffff' : '#fde047');
        }
        break;
      }

      case 'grass': {
        // Thorny vine sweep + swirling razor leaves + spores
        ctx.strokeStyle = '#15803d';
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i <= 14; i++) {
          const f = i / 14;
          const vx = fromX + dx * cp * f;
          const vy = fromY + dy * cp * f + Math.sin(f * Math.PI * 2.5 + t * 10) * 34;
          if (i === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
        }
        ctx.stroke();

        for (let i = 0; i < 11; i++) {
          const lag = i * 0.06;
          const lp = Math.max(0, Math.min(1, (cp - lag * 0.7) / 0.85));
          const lx = fromX + dx * lp;
          const ly = fromY + dy * lp + Math.sin(lp * Math.PI * 3 + i * 1.4) * 48;
          drawLeaf(ctx, lx, ly, 15 + (i % 3) * 4, t * 12 + i, i % 2 === 0 ? '#4ade80' : '#22c55e', '#14532d');
        }
        for (let i = 0; i < 10; i++) {
          const sp = ((i / 10) + t * 1.8) % 1;
          ctx.fillStyle = hexToRgba('#bef264', 0.85);
          ctx.beginPath();
          ctx.arc(fromX + dx * cp * sp, fromY + Math.sin(i * 2.3 + t * 9) * 58, 4, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case 'ice': {
        // Crystal icicle barrage + frost mist + spinning snowflakes
        const mist = ctx.createRadialGradient(fromX + dx * cp, toY, 10, fromX + dx * cp, toY, 110);
        mist.addColorStop(0, hexToRgba('#e0f2fe', 0.55));
        mist.addColorStop(0.6, hexToRgba('#67e8f9', 0.22));
        mist.addColorStop(1, 'transparent');
        ctx.fillStyle = mist;
        ctx.beginPath(); ctx.arc(fromX + dx * cp, toY, 110, 0, Math.PI * 2); ctx.fill();

        for (let i = 0; i < 8; i++) {
          const lag = i * 0.065;
          const sp = Math.max(0, Math.min(1, (cp - lag * 0.65) / 0.75));
          const sx = fromX + dx * sp + (i - 3.5) * 14 * (1 - sp);
          const sy = (fromY - 125 - (i % 3) * 28) + (toY - (fromY - 125)) * sp;
          drawCrystal(ctx, sx, sy, 14 + (i % 3) * 3, angle + Math.PI / 2, i % 2 === 0 ? '#a5f3fc' : '#e0f2fe', '#0284c7');
        }
        for (let i = 0; i < 5; i++) {
          const fp = Math.max(0, Math.min(1, cp - i * 0.1));
          drawSnowflake(ctx, fromX + dx * fp, fromY + Math.sin(i * 2.1 + t * 5) * 52, 12 + (i % 2) * 5, t * 4 + i, '#ffffff');
        }
        break;
      }

      case 'fighting': {
        // Heavy anime impact rings + directional speed lines + glowing aura strike
        const fx = fromX + dx * cp;
        const fy = fromY + dy * cp;
        for (let i = 0; i < 10; i++) {
          const oy = (i - 4.5) * 18;
          ctx.strokeStyle = i % 2 === 0 ? hexToRgba('#ffffff', 0.72) : hexToRgba('#f97316', 0.72);
          ctx.lineWidth = i % 3 === 0 ? 5 : 2.5;
          ctx.beginPath();
          ctx.moveTo(fx - dir * 130, fy + oy);
          ctx.lineTo(fx + dir * 24, fy + oy);
          ctx.stroke();
        }
        if (cp >= 0.42) {
          for (let r = 0; r < 3; r++) {
            const rp = Math.min(1, (cp - 0.42 + r * 0.08) * 1.8);
            ctx.strokeStyle = r === 0 ? '#fde047' : '#ef4444';
            ctx.lineWidth = 10 - r * 2.5;
            ctx.beginPath(); ctx.ellipse(toX - dir * r * 18, toY, 22 + rp * 48, 56 + rp * 64, 0, 0, Math.PI * 2); ctx.stroke();
          }
          drawStar(ctx, toX, toY, 64, 22, 8, t * 6, '#fef08a');
        }
        break;
      }

      case 'poison': {
        // Bubbling toxic sludge arc + rising violet acid clouds
        for (let i = 0; i < 9; i++) {
          const lag = i * 0.06;
          const sp = Math.max(0, Math.min(1, (cp - lag * 0.5) / 0.8));
          const px = fromX + dx * sp;
          const py = fromY + dy * sp - Math.sin(sp * Math.PI) * (58 + (i % 3) * 26);
          const pr = 12 + (i % 4) * 5;
          const pg = ctx.createRadialGradient(px - 3, py - 3, 2, px, py, pr);
          pg.addColorStop(0, '#f0abfc');
          pg.addColorStop(0.55, '#a855f7');
          pg.addColorStop(1, '#581c87');
          ctx.fillStyle = pg;
          ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill();
        }
        // Vapor clouds around target
        if (cp >= 0.45) {
          for (let i = 0; i < 5; i++) {
            const a = t * 3 + (i / 5) * Math.PI * 2;
            const vr = 36 + Math.sin(t * 6 + i) * 14;
            ctx.fillStyle = hexToRgba(i % 2 === 0 ? '#9333ea' : '#c084fc', 0.36);
            ctx.beginPath(); ctx.arc(toX + Math.cos(a) * 42, toY + Math.sin(a) * 28, vr, 0, Math.PI * 2); ctx.fill();
          }
        }
        break;
      }

      case 'ground': {
        // Seismic floor fissure + erupting earth spikes + dust plumes
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(fromX, 578);
        for (let i = 1; i <= 8; i++) {
          const f = i / 8;
          ctx.lineTo(fromX + dx * cp * f, 578 + Math.sin(i * 4.1) * 10);
        }
        ctx.stroke();

        for (let i = 0; i < 7; i++) {
          const rp = Math.max(0, Math.min(1, cp * 1.3 - i * 0.1));
          const sx = fromX + dx * ((i + 1) / 7);
          const h = Math.sin(rp * Math.PI) * (120 + (i % 3) * 32);
          if (h > 4) {
            ctx.fillStyle = i % 2 === 0 ? '#b45309' : '#d97706';
            ctx.strokeStyle = '#451a03';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(sx - 28, 580);
            ctx.lineTo(sx - 6, 580 - h);
            ctx.lineTo(sx + 28, 580);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            // Dust cloud puff at base
            ctx.fillStyle = hexToRgba('#fde68a', 0.28 * rp);
            ctx.beginPath(); ctx.arc(sx, 570 - rp * 20, 26 + rp * 16, 0, Math.PI * 2); ctx.fill();
          }
        }
        break;
      }

      case 'flying': {
        // Sweeping wind-slash crescents + spiraling cyclone funnel
        for (let i = 0; i < 4; i++) {
          const rp = Math.max(0, Math.min(1, cp - i * 0.14));
          const cx = fromX + dx * rp;
          const cy = toY + Math.sin(t * 14 + i * 2) * 28;
          drawSlash(ctx, cx, cy, 78 + rp * 24, angle + (i % 2 === 0 ? 0.35 : -0.35), 26, hexToRgba('#7dd3fc', 0.65), '#ffffff');
        }
        for (let i = 0; i < 5; i++) {
          const rp = Math.max(0, Math.min(1, cp - i * 0.1));
          const ry = toY + 72 - i * 34;
          ctx.strokeStyle = hexToRgba('#e0f2fe', 0.65 - i * 0.08);
          ctx.lineWidth = 4;
          ctx.beginPath(); ctx.ellipse(toX - (1 - rp) * 180 * dir, ry, 28 + i * 16, 11, 0, 0, Math.PI * 2); ctx.stroke();
        }
        break;
      }

      case 'psychic': {
        // Concentric telekinetic rings + orbiting luminous orbs
        for (let i = 0; i < 5; i++) {
          const rp = Math.max(0, Math.min(1, cp - i * 0.12));
          const rx = fromX + dx * rp;
          ctx.strokeStyle = i % 2 === 0 ? '#f472b6' : '#c084fc';
          ctx.lineWidth = 9 - i * 1.4;
          ctx.beginPath();
          ctx.ellipse(rx, toY, 24 + rp * 48, 56 + rp * 76, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        for (let i = 0; i < 6; i++) {
          const a = t * 8 + (i / 6) * Math.PI * 2;
          const ox = toX + Math.cos(a) * (72 * (1 - cp * 0.3));
          const oy = toY + Math.sin(a) * 44;
          ctx.fillStyle = i % 2 === 0 ? '#fdf2f8' : '#e879f9';
          ctx.beginPath(); ctx.arc(ox, oy, 7.5, 0, Math.PI * 2); ctx.fill();
        }
        break;
      }

      case 'bug': {
        // Swarming glowing pips + emerald X-scissor slashes
        for (let i = 0; i < 16; i++) {
          const lag = (i % 6) * 0.07;
          const sp = Math.max(0, Math.min(1, (cp - lag * 0.5) / 0.8));
          const bx = fromX + dx * sp + Math.sin(t * 24 + i * 1.7) * 26;
          const by = fromY + dy * sp + Math.cos(t * 21 + i * 2.3) * 44;
          ctx.fillStyle = i % 2 === 0 ? '#bef264' : '#65a30d';
          ctx.beginPath(); ctx.arc(bx, by, 4.5 + (i % 3) * 1.8, 0, Math.PI * 2); ctx.fill();
        }
        if (cp >= 0.45) {
          drawSlash(ctx, toX, toY, 108, 0.72, 22, '#84cc16', '#ecfccb');
          drawSlash(ctx, toX, toY, 108, -0.72, 22, '#84cc16', '#ecfccb');
        }
        break;
      }

      case 'rock': {
        // Tumbling faceted stone meteors + dusty impact cloud
        for (let i = 0; i < 6; i++) {
          const lag = i * 0.08;
          const sp = Math.max(0, Math.min(1, (cp - lag * 0.6) / 0.78));
          const rx = fromX + dx * sp;
          const ry = (fromY - 150 - (i % 3) * 32) + (toY - (fromY - 150)) * sp;
          ctx.save();
          ctx.translate(rx, ry);
          ctx.rotate(t * 7 + i);
          ctx.fillStyle = i % 2 === 0 ? '#a8a29e' : '#78716c';
          ctx.strokeStyle = '#292524';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          for (let v = 0; v < 7; v++) {
            const va = (v / 7) * Math.PI * 2;
            const vr = (16 + (i % 3) * 5) * (v % 2 === 0 ? 1.15 : 0.85);
            if (v === 0) ctx.moveTo(Math.cos(va) * vr, Math.sin(va) * vr);
            else ctx.lineTo(Math.cos(va) * vr, Math.sin(va) * vr);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        break;
      }

      case 'ghost': {
        // Swirling spectral shadow wisps + lantern orbs + phantom claw rift
        for (let i = 0; i < 7; i++) {
          const lag = i * 0.06;
          const sp = Math.max(0, Math.min(1, (cp - lag * 0.45) / 0.85));
          const gx = fromX + dx * sp;
          const gy = fromY + dy * sp + Math.sin(t * 10 + i * 1.5) * 48;
          const gg = ctx.createRadialGradient(gx, gy, 3, gx, gy, 34);
          gg.addColorStop(0, '#f3e8ff');
          gg.addColorStop(0.42, '#9333ea');
          gg.addColorStop(1, 'transparent');
          ctx.fillStyle = gg;
          ctx.beginPath(); ctx.arc(gx, gy, 34, 0, Math.PI * 2); ctx.fill();
        }
        if (cp >= 0.42) {
          for (let c = -1; c <= 1; c++) {
            drawSlash(ctx, toX, toY + c * 28, 102, dir * 0.5, 18, '#581c87', '#e9d5ff');
          }
        }
        break;
      }

      case 'dragon': {
        // Ferocious twin-ribbon draconic comet + halo shockwave
        const endX = fromX + dx * cp;
        const endY = fromY + dy * cp;
        for (let r = 0; r < 2; r++) {
          ctx.strokeStyle = r === 0 ? '#6366f1' : '#22d3ee';
          ctx.lineWidth = r === 0 ? 28 : 14;
          ctx.lineCap = 'round';
          ctx.beginPath();
          for (let i = 0; i <= 16; i++) {
            const f = i / 16;
            const ox = fromX + (endX - fromX) * f;
            const oy = fromY + (endY - fromY) * f + Math.sin(f * Math.PI * 3.5 + t * 18 + r * Math.PI) * 26;
            if (i === 0) ctx.moveTo(ox, oy); else ctx.lineTo(ox, oy);
          }
          ctx.stroke();
        }
        const dg = ctx.createRadialGradient(endX, endY, 8, endX, endY, 72);
        dg.addColorStop(0, '#ffffff');
        dg.addColorStop(0.32, '#818cf8');
        dg.addColorStop(0.7, '#4338ca');
        dg.addColorStop(1, 'transparent');
        ctx.fillStyle = dg;
        ctx.beginPath(); ctx.arc(endX, endY, 72, 0, Math.PI * 2); ctx.fill();
        break;
      }

      case 'dark': {
        // Void eclipse ring + jagged dark-matter crescent slashes
        if (cp >= 0.25) {
          const eg = ctx.createRadialGradient(toX, toY, 18, toX, toY, 120);
          eg.addColorStop(0, 'rgba(9, 6, 18, 0.9)');
          eg.addColorStop(0.55, hexToRgba('#581c87', 0.45));
          eg.addColorStop(1, 'transparent');
          ctx.fillStyle = eg;
          ctx.beginPath(); ctx.arc(toX, toY, 120, 0, Math.PI * 2); ctx.fill();
        }
        const mx = fromX + dx * cp;
        drawSlash(ctx, mx, toY - 12, 118, dir * 0.58, 28, '#1e1b4b', '#c084fc');
        drawSlash(ctx, mx, toY + 14, 112, -dir * 0.58, 24, '#0f0a1e', '#e9d5ff');
        break;
      }

      case 'steel': {
        // Chrome flash beam + gleaming cross-glints + anvil sparks
        const endX = fromX + dx * cp;
        const endY = fromY + dy * cp;
        ctx.lineCap = 'round';
        ctx.strokeStyle = hexToRgba('#64748b', 0.5);
        ctx.lineWidth = 44;
        ctx.beginPath(); ctx.moveTo(fromX, fromY); ctx.lineTo(endX, endY); ctx.stroke();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 22;
        ctx.beginPath(); ctx.moveTo(fromX, fromY); ctx.lineTo(endX, endY); ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 8;
        ctx.beginPath(); ctx.moveTo(fromX, fromY); ctx.lineTo(endX, endY); ctx.stroke();
        drawStar(ctx, endX, endY, 34, 6, 4, t * 8, '#ffffff');
        if (cp >= 0.45) {
          drawStar(ctx, toX - 38, toY - 40, 22, 4, 4, -t * 6, '#e2e8f0');
          drawStar(ctx, toX + 44, toY + 26, 18, 3.5, 4, t * 5, '#ffffff');
        }
        break;
      }

      case 'fairy': {
        // Radiant pink/gold crescent ribbon + twinkling 4-point star sparkles
        const endX = fromX + dx * cp;
        const endY = fromY + dy * cp;
        ctx.strokeStyle = hexToRgba('#f9a8d4', 0.58);
        ctx.lineWidth = 36;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i <= 14; i++) {
          const f = i / 14;
          const fx = fromX + (endX - fromX) * f;
          const fy = fromY + (endY - fromY) * f - Math.sin(f * Math.PI) * 58;
          if (i === 0) ctx.moveTo(fx, fy); else ctx.lineTo(fx, fy);
        }
        ctx.stroke();
        for (let i = 0; i < 12; i++) {
          const sp = ((i / 12) + t * 1.9) % 1;
          const sx = fromX + (endX - fromX) * sp + Math.sin(i * 2.5 + t * 8) * 18;
          const sy = fromY + (endY - fromY) * sp - Math.sin(sp * Math.PI) * 58 + Math.cos(i * 3.1 + t * 7) * 26;
          drawStar(ctx, sx, sy, 10 + (i % 3) * 4, 3.2, 4, t * 4 + i, i % 3 === 0 ? '#fef08a' : (i % 2 === 0 ? '#ffffff' : '#f472b6'));
        }
        break;
      }

      default: {
        // Normal — crisp kinetic burst + concentric air rings + streaks
        const endX = fromX + dx * cp;
        const endY = fromY + dy * cp;
        ctx.lineCap = 'round';
        ctx.strokeStyle = hexToRgba(c2, 0.52);
        ctx.lineWidth = 42;
        ctx.beginPath(); ctx.moveTo(fromX, fromY); ctx.lineTo(endX, endY); ctx.stroke();
        ctx.strokeStyle = c1;
        ctx.lineWidth = 14;
        ctx.beginPath(); ctx.moveTo(fromX, fromY); ctx.lineTo(endX, endY); ctx.stroke();
        for (let i = 0; i < 3; i++) {
          const rp = Math.max(0, Math.min(1, cp - i * 0.14));
          ctx.strokeStyle = hexToRgba('#ffffff', 0.7 - i * 0.18);
          ctx.lineWidth = 5 - i;
          ctx.beginPath(); ctx.ellipse(fromX + dx * rp, toY, 16 + rp * 34, 48 + rp * 54, 0, 0, Math.PI * 2); ctx.stroke();
        }
        break;
      }
    }

    // Type-matched impact burst & particle explosion
    if (t >= ev.impact) {
      const bp = Math.min(1, (t - ev.impact) / Math.max(0.18, fadeDuration));
      const eb = easeOutCubic(bp);
      const maxR = isHeavy ? 210 : 155;

      // Primary expanding shockwave ring
      ctx.strokeStyle = hexToRgba(c1, (1 - bp) * 0.92);
      ctx.lineWidth = (isHeavy ? 14 : 10) * (1 - bp);
      ctx.beginPath();
      ctx.arc(toX, toY, 24 + eb * maxR, 0, Math.PI * 2);
      ctx.stroke();

      // Secondary inner colored ring
      ctx.strokeStyle = hexToRgba(c2, (1 - bp) * 0.85);
      ctx.lineWidth = 6 * (1 - bp);
      ctx.beginPath();
      ctx.arc(toX, toY, 14 + eb * maxR * 0.72, 0, Math.PI * 2);
      ctx.stroke();

      // Debris / sparks shaped to match move type
      const count = isHeavy ? 18 : 13;
      for (let k = 0; k < count; k++) {
        const ang = (k / count) * Math.PI * 2 + 0.2;
        const dist = 20 + eb * ((isHeavy ? 185 : 135) + (k % 3) * 32);
        const px = toX + Math.cos(ang) * dist;
        const py = toY + Math.sin(ang) * dist;
        const sz = (isHeavy ? 9 : 7) * (1 - bp) + 1.5;

        if (mType === 'fairy' || mType === 'electric' || mType === 'steel') {
          drawStar(ctx, px, py, sz * 1.4, sz * 0.45, 4, ang + t * 5, k % 2 === 0 ? c1 : c2);
        } else if (mType === 'ice') {
          drawCrystal(ctx, px, py, sz * 0.95, ang, k % 2 === 0 ? '#e0f2fe' : '#67e8f9', '#0284c7');
        } else if (mType === 'grass') {
          drawLeaf(ctx, px, py, sz * 1.5, ang + t * 6, k % 2 === 0 ? '#86efac' : '#22c55e', '#14532d');
        } else {
          ctx.fillStyle = k % 2 === 0 ? c1 : c2;
          ctx.beginPath();
          ctx.arc(px, py, sz, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    ctx.restore();
  }

  window.MOVE_VFX = {
    drawMoveEffect
  };
})();
