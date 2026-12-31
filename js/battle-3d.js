/* ============================================================================
   DEXORA — Real-Time 3D WebGL Battle Simulator (Three.js + Draco GLB Models)
   Supports both 1v1 and Party Battles using the exact deterministic battle
   scripts produced by battle-engine.js and party-battle.js.
   Features:
   - Real 3D Pokémon models (regular, Mega X, Mega Y, Mega) from Pokemon-3D-api
     with automatic bounding-box normalization & graceful 2D billboard fallback
   - 5 selectable 3D arena environments (+ Auto type-matching)
   - Procedural 3D battle animations (idle bob/hover, lunge, recoil, hit flash,
     Pokéball swap-in beam, faint collapse, victory hop)
   - Type-specific 3D VFX (beams, bolts, orbs, waves, slashes, meteors, flashes)
   - Interactive camera presets + drag-to-orbit + hidden-opponent mystery orb
   - Frosted-glass HTML HUD synced at 60 FPS with zero canvas resolution spoilers
   ============================================================================ */

(function () {
  const { TYPE_COLORS, artworkUrl, capitalize, escapeHtml } = window.DEX_CONST;

  const MODEL_BASE = 'https://raw.githubusercontent.com/Pokemon-3D-api/assets/main/models/opt';
  const DRACO_DECODER_URL = 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/';

  const ARENAS = [
    { id: 'auto', label: 'Auto Arena', icon: '✦', dark: false },
    { id: 'stadium', label: 'Sunlit Stadium', icon: '☀', dark: false },
    { id: 'night', label: 'Night Arena', icon: '☾', dark: true },
    { id: 'volcano', label: 'Volcanic Crater', icon: '🔥', dark: true },
    { id: 'glacier', label: 'Glacial Cavern', icon: '❄', dark: true },
    { id: 'sky', label: 'Sky Sanctuary', icon: '☁', dark: false }
  ];

  const CAM_MODES = [
    { id: 'cinema', label: 'Cinema' },
    { id: 'side', label: 'Side' },
    { id: 'hero', label: 'Close' },
    { id: 'high', label: 'High' }
  ];

  const HOVER_TYPES = new Set(['flying', 'ghost', 'psychic']);
  const ARENA_LEFT_X = -3.65;
  const ARENA_RIGHT_X = 3.65;

  // Lazy-load Three.js + GLTFLoader + DRACOLoader once
  let threePromise = null;
  function loadThree() {
    if (threePromise) return threePromise;
    threePromise = (async () => {
      const [THREE, gltfMod, dracoMod] = await Promise.all([
        import('three'),
        import('three/addons/loaders/GLTFLoader.js'),
        import('three/addons/loaders/DRACOLoader.js')
      ]);
      const draco = new dracoMod.DRACOLoader();
      draco.setDecoderPath(DRACO_DECODER_URL);
      const gltf = new gltfMod.GLTFLoader();
      gltf.setDRACOLoader(draco);
      return { THREE, gltf, draco };
    })().catch((err) => {
      threePromise = null;
      throw err;
    });
    return threePromise;
  }

  function hasWebGL() {
    try {
      const c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch {
      return false;
    }
  }

  function pickAutoArena(leftTypes = [], rightTypes = []) {
    const all = [...leftTypes, ...rightTypes];
    const has = (...ts) => ts.some(t => all.includes(t));
    if (has('fire', 'ground') && !has('water', 'ice')) return 'volcano';
    if (has('ice')) return 'glacier';
    if (has('ghost', 'dark', 'poison') || (has('electric') && has('steel'))) return 'night';
    if (has('dragon', 'fairy') && (has('flying') || has('psychic'))) return 'sky';
    return 'stadium';
  }

  function easeOutCubic(x) {
    x = Math.max(0, Math.min(1, x));
    return 1 - Math.pow(1 - x, 3);
  }

  function easeInOut(x) {
    x = Math.max(0, Math.min(1, x));
    return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  }

  function candidateGlbUrls(poke) {
    if (!poke) return [];
    const baseId = Number(poke.baseId || poke.id);
    const urls = [];
    if (poke.isMega) {
      const name = String(poke.n || '');
      if (/\bX$/i.test(name)) {
        urls.push(`${MODEL_BASE}/x/${baseId}.glb`);
        urls.push(`${MODEL_BASE}/mega/${baseId}.glb`);
      } else if (/\bY$/i.test(name)) {
        urls.push(`${MODEL_BASE}/y/${baseId}.glb`);
        urls.push(`${MODEL_BASE}/mega/${baseId}.glb`);
      } else {
        urls.push(`${MODEL_BASE}/mega/${baseId}.glb`);
      }
    }
    if (baseId >= 1 && baseId <= 1025) {
      urls.push(`${MODEL_BASE}/regular/${baseId}.glb`);
    }
    return urls;
  }

  // Procedural canvas textures for rich arenas without extra network downloads
  function makeCourtTexture(THREE, theme) {
    const size = 1024;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const cx = size / 2;
    const cy = size / 2;

    if (theme === 'stadium') {
      const g = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.5);
      g.addColorStop(0, '#d8c9b0');
      g.addColorStop(0.75, '#bfa989');
      g.addColorStop(1, '#7d9260');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      // Stone grain speckles
      for (let i = 0; i < 4200; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(60,45,25,0.07)';
        const x = (i * 197) % size;
        const y = (i * 353) % size;
        ctx.fillRect(x, y, 3, 3);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.72)';
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.arc(cx, cy, 390, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(cx, 122); ctx.lineTo(cx, size - 122); ctx.stroke();
      ctx.fillStyle = 'rgba(220,74,58,0.28)';
      ctx.beginPath(); ctx.arc(cx, cy, 118, Math.PI, 0); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.beginPath(); ctx.arc(cx, cy, 118, 0, Math.PI); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.88)';
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.arc(cx, cy, 118, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.fillStyle = '#e5e7eb'; ctx.fill(); ctx.stroke();
    } else if (theme === 'night') {
      const g = ctx.createRadialGradient(cx, cy, 30, cx, cy, size * 0.5);
      g.addColorStop(0, '#1e293b');
      g.addColorStop(0.8, '#0f172a');
      g.addColorStop(1, '#090d16');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      // Hex tiles
      ctx.strokeStyle = 'rgba(56,189,248,0.2)';
      ctx.lineWidth = 2;
      const r = 38;
      for (let row = -2; row < size / (r * 1.5) + 2; row++) {
        for (let col = -2; col < size / (r * 1.73) + 2; col++) {
          const hx = col * r * 1.732 + (row % 2 ? r * 0.866 : 0);
          const hy = row * r * 1.5;
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (Math.PI / 3) * k + Math.PI / 6;
            const px = hx + Math.cos(a) * r;
            const py = hy + Math.sin(a) * r;
            if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
        }
      }
      ctx.strokeStyle = 'rgba(56,189,248,0.85)';
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.arc(cx, cy, 390, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(192,132,252,0.85)';
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(cx, cy, 128, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 36, 0, Math.PI * 2); ctx.stroke();
    } else if (theme === 'volcano') {
      const g = ctx.createRadialGradient(cx, cy, 30, cx, cy, size * 0.5);
      g.addColorStop(0, '#3a2d28');
      g.addColorStop(0.7, '#221a19');
      g.addColorStop(1, '#120d0d');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      // Glowing magma fissures
      ctx.strokeStyle = '#ff6b1a';
      ctx.lineWidth = 6;
      for (let k = 0; k < 10; k++) {
        const ang = (k / 10) * Math.PI * 2;
        ctx.beginPath();
        let rad = 110;
        ctx.moveTo(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad);
        for (let s = 1; s <= 5; s++) {
          rad += 68;
          const j = Math.sin(k * 7 + s * 3.1) * 0.12;
          ctx.lineTo(cx + Math.cos(ang + j) * rad, cy + Math.sin(ang + j) * rad);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,146,43,0.92)';
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.arc(cx, cy, 375, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 112, 0, Math.PI * 2); ctx.stroke();
    } else if (theme === 'glacier') {
      const g = ctx.createRadialGradient(cx, cy, 30, cx, cy, size * 0.5);
      g.addColorStop(0, '#e0f2fe');
      g.addColorStop(0.65, '#bae6fd');
      g.addColorStop(1, '#38bdf8');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 60, cy + Math.sin(a) * 60);
        ctx.lineTo(cx + Math.cos(a + 0.12) * 460, cy + Math.sin(a + 0.12) * 460);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 9;
      ctx.beginPath(); ctx.arc(cx, cy, 382, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(14,165,233,0.65)';
      ctx.beginPath(); ctx.arc(cx, cy, 120, 0, Math.PI * 2); ctx.stroke();
    } else {
      // sky sanctuary marble
      const g = ctx.createRadialGradient(cx, cy, 30, cx, cy, size * 0.5);
      g.addColorStop(0, '#f8fafc');
      g.addColorStop(0.7, '#e2e8f0');
      g.addColorStop(1, '#cbd5e1');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = 'rgba(217,119,6,0.55)';
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(cx, cy, 392, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(cx, cy, 358, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(59,130,246,0.45)';
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(cx, cy, 128, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 380, cy); ctx.lineTo(cx + 380, cy); ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function makeSkyDome(THREE, topHex, midHex, botHex) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 512;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, topHex);
    g.addColorStop(0.52, midHex);
    g.addColorStop(1, botHex);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 512);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(90, 24, 16),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
    );
    return mesh;
  }

  function makeSoftSpriteTexture(THREE, hexColor = '#ffffff') {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, hexColor);
    g.addColorStop(0.45, hexColor);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // SFX helper (mirrors existing Web Audio battle feel)
  class AudioFX {
    constructor() { this.ctx = null; this.enabled = true; }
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
      osc.frequency.setValueAtTime(style === 'beam' ? 240 : 185, now);
      osc.frequency.exponentialRampToValueAtTime(style === 'bolt' ? 920 : 520, now + 0.16);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.085, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(now); osc.stop(now + 0.26);
    }
    playImpact(isHeavy) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isHeavy ? 150 : 120, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + (isHeavy ? 0.34 : 0.2));
      gain.gain.setValueAtTime(isHeavy ? 0.22 : 0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (isHeavy ? 0.36 : 0.22));
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(now); osc.stop(now + 0.38);
      const len = Math.floor(ctx.sampleRate * (isHeavy ? 0.26 : 0.14));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const noise = ctx.createBufferSource(); noise.buffer = buf;
      const filter = ctx.createBiquadFilter(); filter.type = 'lowpass';
      filter.frequency.value = isHeavy ? 1400 : 900;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(isHeavy ? 0.12 : 0.075, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + (isHeavy ? 0.26 : 0.14));
      noise.connect(filter); filter.connect(nGain); nGain.connect(ctx.destination);
      noise.start(now);
    }
    playVictory() {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const t = now + i * 0.095;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.11, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(t); osc.stop(t + 0.58);
      });
    }
  }

  // Global GLB binary/scene cache so repeat views load instantly
  const glbFailCache = new Set();

  class Battle3DRenderer {
    constructor(hostEl, opts = {}) {
      this.host = hostEl;
      this.mode = opts.mode || '1v1'; // '1v1' | 'party'
      this.cb = opts.callbacks || {};
      this.sfx = new AudioFX();

      this.DURATION = this.mode === 'party' ? 40.0 : 10.0;
      this.prediction = null;
      this.result = null;
      this.hideLeft = false;
      this.hideRight = false;

      this.time = 0;
      this.playing = false;
      this.rafId = null;
      this.lastTs = 0;
      this.triggeredSfx = new Set();

      this.arenaChoice = 'auto';
      this.activeArena = 'stadium';
      this.camMode = 'cinema';
      this.orbitYaw = 0;
      this.orbitPitch = 0;
      this.isDragging = false;
      this.lastPtr = { x: 0, y: 0 };

      this.three = null;
      this.renderer = null;
      this.scene = null;
      this.camera = null;
      this.arenaGroup = null;
      this.ambientPts = null;
      this.vfxGroup = null;
      this.impactLight = null;
      this.leftRoot = null;
      this.rightRoot = null;
      this.leftBaseY = 0;
      this.rightBaseY = 0;
      this.leftIsHover = false;
      this.rightIsHover = false;
      this.leftModelKey = null;
      this.rightModelKey = null;
      this.leftLoadToken = 0;
      this.rightLoadToken = 0;
      this.pendingLoads = 0;

      this.modelCache = new Map(); // url -> cloned-ready template? we store scene per key
      this.resizeObs = null;
      this.disposed = false;
      this.ready = false;
      this.initError = null;

      this.buildHud();
      this.initPromise = this.initScene();
    }

    buildHud() {
      this.host.innerHTML = `
        <div class="b3d-canvas-wrap"></div>
        <div class="b3d-hud" aria-hidden="true">
          <div class="b3d-top-row">
            <div class="b3d-card is-left" data-b3d="left-card">
              <div class="b3d-card-head">
                <span class="b3d-owner" data-b3d="left-owner"></span>
                <span class="b3d-name" data-b3d="left-name">—</span>
                <span class="b3d-mega" data-b3d="left-mega" hidden>MEGA</span>
              </div>
              <div class="b3d-hp-row">
                <div class="b3d-hp-track"><div class="b3d-hp-fill" data-b3d="left-hp" style="width:100%"></div></div>
                <span class="b3d-hp-pct" data-b3d="left-pct">100%</span>
              </div>
              <div class="b3d-meta-row">
                <div class="b3d-types" data-b3d="left-types"></div>
                <div class="b3d-balls" data-b3d="left-balls"></div>
              </div>
            </div>

            <div class="b3d-clock" data-b3d="clock">0.0s</div>

            <div class="b3d-card is-right" data-b3d="right-card">
              <div class="b3d-card-head">
                <span class="b3d-owner" data-b3d="right-owner"></span>
                <span class="b3d-name" data-b3d="right-name">—</span>
                <span class="b3d-mega" data-b3d="right-mega" hidden>MEGA</span>
              </div>
              <div class="b3d-hp-row">
                <div class="b3d-hp-track"><div class="b3d-hp-fill" data-b3d="right-hp" style="width:100%"></div></div>
                <span class="b3d-hp-pct" data-b3d="right-pct">100%</span>
              </div>
              <div class="b3d-meta-row">
                <div class="b3d-types" data-b3d="right-types"></div>
                <div class="b3d-balls" data-b3d="right-balls"></div>
              </div>
            </div>
          </div>

          <div class="b3d-move-banner" data-b3d="move-banner" hidden>
            <span class="b3d-move-type" data-b3d="move-type"></span>
            <strong data-b3d="move-title"></strong>
            <span class="b3d-move-eff" data-b3d="move-eff"></span>
          </div>

          <div class="b3d-float-dmg" data-b3d="dmg-left" hidden></div>
          <div class="b3d-float-dmg" data-b3d="dmg-right" hidden></div>

          <div class="b3d-victory" data-b3d="victory" hidden>
            <span class="b3d-victory-kicker" data-b3d="victory-kicker">VICTORY</span>
            <strong data-b3d="victory-title"></strong>
            <span data-b3d="victory-sub"></span>
          </div>
        </div>

        <div class="b3d-dock">
          <div class="b3d-dock-group">
            <label class="b3d-select-wrap" title="Switch 3D battle arena">
              <span class="b3d-dock-ico" aria-hidden="true">🏟</span>
              <select class="b3d-select" data-b3d="arena-select" aria-label="3D Arena Environment">
                ${ARENAS.map(a => `<option value="${a.id}">${a.label}</option>`).join('')}
              </select>
            </label>
            <label class="b3d-select-wrap" title="Camera angle">
              <span class="b3d-dock-ico" aria-hidden="true">🎥</span>
              <select class="b3d-select" data-b3d="cam-select" aria-label="3D Camera Angle">
                ${CAM_MODES.map(c => `<option value="${c.id}">${c.label} Cam</option>`).join('')}
              </select>
            </label>
          </div>
          <span class="b3d-orbit-hint">Drag to orbit</span>
        </div>

        <div class="b3d-loading" data-b3d="loading" hidden>
          <span class="b3d-spinner" aria-hidden="true"></span>
          <span data-b3d="loading-text">Loading 3D arena…</span>
        </div>
      `;

      const q = (k) => this.host.querySelector(`[data-b3d="${k}"]`);
      this.el = {
        wrap: this.host.querySelector('.b3d-canvas-wrap'),
        leftCard: q('left-card'), rightCard: q('right-card'),
        leftOwner: q('left-owner'), rightOwner: q('right-owner'),
        leftName: q('left-name'), rightName: q('right-name'),
        leftMega: q('left-mega'), rightMega: q('right-mega'),
        leftHp: q('left-hp'), rightHp: q('right-hp'),
        leftPct: q('left-pct'), rightPct: q('right-pct'),
        leftTypes: q('left-types'), rightTypes: q('right-types'),
        leftBalls: q('left-balls'), rightBalls: q('right-balls'),
        clock: q('clock'),
        moveBanner: q('move-banner'), moveType: q('move-type'), moveTitle: q('move-title'), moveEff: q('move-eff'),
        dmgLeft: q('dmg-left'), dmgRight: q('dmg-right'),
        victory: q('victory'), victoryKicker: q('victory-kicker'), victoryTitle: q('victory-title'), victorySub: q('victory-sub'),
        arenaSelect: q('arena-select'), camSelect: q('cam-select'),
        loading: q('loading'), loadingText: q('loading-text')
      };

      this.el.arenaSelect.addEventListener('change', (e) => {
        this.arenaChoice = e.target.value;
        this.applyResolvedArena();
      });
      this.el.camSelect.addEventListener('change', (e) => {
        this.camMode = e.target.value;
        this.orbitYaw = 0;
        this.orbitPitch = 0;
        if (!this.playing) this.renderFrame();
      });

      // Drag to orbit camera
      this.el.wrap.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        this.isDragging = true;
        this.lastPtr = { x: e.clientX, y: e.clientY };
        this.el.wrap.setPointerCapture && this.el.wrap.setPointerCapture(e.pointerId);
      });
      this.el.wrap.addEventListener('pointermove', (e) => {
        if (!this.isDragging) return;
        const dx = e.clientX - this.lastPtr.x;
        const dy = e.clientY - this.lastPtr.y;
        this.lastPtr = { x: e.clientX, y: e.clientY };
        this.orbitYaw = Math.max(-1.45, Math.min(1.45, this.orbitYaw - dx * 0.008));
        this.orbitPitch = Math.max(-0.28, Math.min(0.65, this.orbitPitch + dy * 0.006));
        if (!this.playing) this.renderFrame();
      });
      const endDrag = () => { this.isDragging = false; };
      this.el.wrap.addEventListener('pointerup', endDrag);
      this.el.wrap.addEventListener('pointercancel', endDrag);
    }

    async initScene() {
      if (!hasWebGL()) {
        this.initError = new Error('WebGL unavailable');
        if (this.cb.onFallback) this.cb.onFallback('webgl-unavailable');
        return false;
      }
      this.setLoading(true, 'Initializing 3D engine…');
      try {
        this.three = await loadThree();
      } catch (err) {
        console.warn('3D engine failed to load:', err);
        this.initError = err;
        this.setLoading(false);
        if (this.cb.onFallback) this.cb.onFallback('three-load-failed');
        return false;
      }
      if (this.disposed) return false;

      const { THREE } = this.three;
      const w = Math.max(320, this.el.wrap.clientWidth || 800);
      const h = Math.max(180, this.el.wrap.clientHeight || 450);

      this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', alpha: false });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(w, h);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      this.el.wrap.appendChild(this.renderer.domElement);

      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(42, w / h, 0.2, 160);
      this.camera.position.set(0, 4.4, 13.8);

      this.arenaGroup = new THREE.Group();
      this.scene.add(this.arenaGroup);

      this.vfxGroup = new THREE.Group();
      this.scene.add(this.vfxGroup);

      this.impactLight = new THREE.PointLight(0xffffff, 0, 18, 1.4);
      this.scene.add(this.impactLight);

      // Fighter anchor containers
      this.leftRoot = new THREE.Group();
      this.leftRoot.position.set(ARENA_LEFT_X, 0, 0);
      this.scene.add(this.leftRoot);

      this.rightRoot = new THREE.Group();
      this.rightRoot.position.set(ARENA_RIGHT_X, 0, 0);
      this.scene.add(this.rightRoot);

      this.softTex = makeSoftSpriteTexture(THREE, '#ffffff');
      this.buildArena(this.activeArena);

      // Pre-allocate reusable VFX particles pool
      this.initVfxPool();

      this.resizeObs = new ResizeObserver(() => this.resize());
      this.resizeObs.observe(this.el.wrap);

      this.ready = true;
      this.setLoading(false);

      // Render queued battle if set before Three finished loading
      if (this.mode === '1v1' && this.prediction) {
        this.applyResolvedArena();
        this.syncFighterModels();
      } else if (this.mode === 'party' && this.result) {
        this.applyResolvedArena();
        this.syncFighterModels();
      }
      this.renderFrame();
      return true;
    }

    initVfxPool() {
      const { THREE } = this.three;
      const count = 84;
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(count * 3);
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        map: this.softTex,
        color: 0xffffff,
        size: 0.72,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      this.burstPts = new THREE.Points(geo, mat);
      this.burstPts.visible = false;
      this.vfxGroup.add(this.burstPts);

      this.burstSeeds = Array.from({ length: count }, (_, i) => {
        const phi = Math.acos(1 - 2 * ((i + 0.5) / count));
        const theta = Math.PI * (1 + Math.sqrt(5)) * i;
        return {
          dx: Math.sin(phi) * Math.cos(theta),
          dy: Math.abs(Math.cos(phi)) * 0.9 + 0.15,
          dz: Math.sin(phi) * Math.sin(theta),
          sp: 2.8 + (i % 7) * 0.65
        };
      });

      // Beam core + outer glow sheath
      const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true);
      cylGeo.rotateZ(Math.PI / 2);
      this.beamCore = new THREE.Mesh(
        cylGeo,
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
      );
      this.beamOuter = new THREE.Mesh(
        cylGeo,
        new THREE.MeshBasicMaterial({ color: 0xff6b1a, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
      );
      this.beamCore.visible = false;
      this.beamOuter.visible = false;
      this.vfxGroup.add(this.beamOuter);
      this.vfxGroup.add(this.beamCore);

      // Projectile orb + halo
      this.projOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.62, 20, 16),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      this.projHalo = new THREE.Mesh(
        new THREE.SphereGeometry(1.05, 20, 16),
        new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      this.projOrb.visible = false;
      this.projHalo.visible = false;
      this.vfxGroup.add(this.projHalo);
      this.vfxGroup.add(this.projOrb);

      // Impact shockwave ring
      this.shockRing = new THREE.Mesh(
        new THREE.RingGeometry(0.72, 1.0, 40),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
      );
      this.shockRing.rotation.x = -Math.PI / 2;
      this.shockRing.position.y = 0.08;
      this.shockRing.visible = false;
      this.vfxGroup.add(this.shockRing);

      // Lightning bolt line segments (8 jagged nodes)
      this.boltGeo = new THREE.BufferGeometry();
      this.boltGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12 * 3), 3));
      this.boltLine = new THREE.Line(
        this.boltGeo,
        new THREE.LineBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending })
      );
      this.boltLine.visible = false;
      this.vfxGroup.add(this.boltLine);

      // Slash crescent arc
      this.slashArc = new THREE.Mesh(
        new THREE.TorusGeometry(1.55, 0.14, 10, 28, Math.PI * 0.9),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      this.slashArc.visible = false;
      this.vfxGroup.add(this.slashArc);

      // Ground wave ring
      this.waveMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.2, 1.4, 1.35, 28, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
      );
      this.waveMesh.visible = false;
      this.vfxGroup.add(this.waveMesh);
    }

    buildArena(id) {
      if (!this.three || !this.arenaGroup) return;
      const { THREE } = this.three;
      while (this.arenaGroup.children.length) {
        const ch = this.arenaGroup.children[0];
        this.arenaGroup.remove(ch);
      }
      this.ambientPts = null;
      this.activeArena = id;

      const meta = ARENAS.find(a => a.id === id) || ARENAS[1];
      this.host.classList.toggle('is-dark-arena', !!meta.dark);

      const courtTex = makeCourtTexture(THREE, id);
      const courtGeo = new THREE.CylinderGeometry(8.6, 9.2, 0.8, 64);
      const courtMat = new THREE.MeshStandardMaterial({
        map: courtTex,
        roughness: id === 'night' || id === 'glacier' ? 0.25 : 0.78,
        metalness: id === 'night' ? 0.35 : (id === 'glacier' ? 0.18 : 0.05)
      });
      const court = new THREE.Mesh(courtGeo, courtMat);
      court.position.y = -0.4;
      court.receiveShadow = true;
      this.arenaGroup.add(court);

      // Glowing pedestal rings under each fighter
      const pedGeo = new THREE.RingGeometry(1.55, 1.82, 48);
      const pedCol = id === 'night' ? 0x38bdf8 : id === 'volcano' ? 0xf97316 : id === 'glacier' ? 0x7dd3fc : id === 'sky' ? 0xfbbf24 : 0xffffff;
      this.pedLeft = new THREE.Mesh(pedGeo, new THREE.MeshBasicMaterial({ color: pedCol, transparent: true, opacity: 0.42, side: THREE.DoubleSide }));
      this.pedLeft.rotation.x = -Math.PI / 2;
      this.pedLeft.position.set(ARENA_LEFT_X, 0.03, 0);
      this.pedRight = this.pedLeft.clone();
      this.pedRight.position.set(ARENA_RIGHT_X, 0.03, 0);
      this.arenaGroup.add(this.pedLeft, this.pedRight);

      // Sky + fog + lighting + themed props
      let moteColor = 0xfef3c7;
      if (id === 'stadium') {
        this.scene.fog = new THREE.Fog(0xdbe7cf, 24, 72);
        this.arenaGroup.add(makeSkyDome(THREE, '#3b82f6', '#93c5fd', '#fef3c7'));
        const hemi = new THREE.HemisphereLight(0xfffbeb, 0x4d7c0f, 0.95);
        const sun = new THREE.DirectionalLight(0xfff3d1, 2.0);
        sun.position.set(-10, 16, 12);
        sun.castShadow = true;
        sun.shadow.mapSize.set(1024, 1024);
        sun.shadow.camera.left = -12; sun.shadow.camera.right = 12;
        sun.shadow.camera.top = 12; sun.shadow.camera.bottom = -12;
        this.arenaGroup.add(hemi, sun);

        // Grass skirt + curved low stadium wall + golden rim rail + multi-canopy trees + sky clouds
        const lawn = new THREE.Mesh(new THREE.CircleGeometry(36, 48), new THREE.MeshStandardMaterial({ color: 0x568943, roughness: 0.92 }));
        lawn.rotation.x = -Math.PI / 2; lawn.position.y = -0.82; lawn.receiveShadow = true;
        this.arenaGroup.add(lawn);
        const wall = new THREE.Mesh(new THREE.CylinderGeometry(16, 17, 3.2, 48, 1, true), new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.85, side: THREE.DoubleSide }));
        wall.position.y = 0.8;
        const rimRail = new THREE.Mesh(new THREE.TorusGeometry(16, 0.22, 8, 64), new THREE.MeshStandardMaterial({ color: 0xb9b0a1, roughness: 0.6 }));
        rimRail.rotation.x = Math.PI / 2; rimRail.position.y = 2.45;
        this.arenaGroup.add(wall, rimRail);
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          if (Math.sin(a) > 0.6) continue;
          const tx = Math.cos(a) * 19.8;
          const tz = Math.sin(a) * 19.8;
          const tree = new THREE.Group();
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 3.0, 8), new THREE.MeshStandardMaterial({ color: 0x6b4f3a }));
          trunk.position.y = 0.7;
          const cCol = i % 2 ? 0x3b7a38 : 0x4f9142;
          const mainCrown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.15, 1), new THREE.MeshStandardMaterial({ color: cCol, roughness: 0.88 }));
          mainCrown.position.y = 3.2;
          const sideA = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4, 1), new THREE.MeshStandardMaterial({ color: 0x5ca14c, roughness: 0.88 }));
          sideA.position.set(1.25, 2.75, 0.6);
          const sideB = new THREE.Mesh(new THREE.DodecahedronGeometry(1.3, 1), new THREE.MeshStandardMaterial({ color: 0x2f6630, roughness: 0.88 }));
          sideB.position.set(-1.1, 2.65, -0.5);
          tree.add(trunk, mainCrown, sideA, sideB);
          tree.position.set(tx, 0, tz);
          this.arenaGroup.add(tree);
        }
        // Soft sunlit clouds in the background sky
        for (let i = 0; i < 8; i++) {
          const a = -Math.PI * 0.85 + (i / 7) * Math.PI * 0.7;
          const cl = new THREE.Mesh(new THREE.SphereGeometry(3.4 + (i % 3) * 1.1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfffbeb, transparent: true, opacity: 0.55 }));
          cl.scale.set(2.2, 0.52, 1.1);
          cl.position.set(Math.cos(a) * 44, 12 + (i % 3) * 2.8, Math.sin(a) * 44);
          this.arenaGroup.add(cl);
        }
        moteColor = 0xfef3c7;
      } else if (id === 'night') {
        this.scene.fog = new THREE.Fog(0x090d19, 20, 62);
        this.arenaGroup.add(makeSkyDome(THREE, '#030712', '#0f172a', '#1e1b4b'));
        const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e1b4b, 0.82);
        const key = new THREE.DirectionalLight(0xe0f2fe, 1.45);
        key.position.set(6, 15, 10); key.castShadow = true;
        key.shadow.mapSize.set(1024, 1024);
        const rimL = new THREE.PointLight(0x38bdf8, 2.2, 26); rimL.position.set(-10, 6, -6);
        const rimR = new THREE.PointLight(0xc084fc, 2.2, 26); rimR.position.set(10, 6, -6);
        this.arenaGroup.add(hemi, key, rimL, rimR);

        // Dark outer deck + 4 floodlight towers
        const deck = new THREE.Mesh(new THREE.CircleGeometry(34, 48), new THREE.MeshStandardMaterial({ color: 0x0b101d, roughness: 0.6, metalness: 0.25 }));
        deck.rotation.x = -Math.PI / 2; deck.position.y = -0.82;
        this.arenaGroup.add(deck);
        const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(9.2, 0.14, 10, 64), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
        ringOuter.rotation.x = Math.PI / 2; ringOuter.position.y = 0.05;
        this.arenaGroup.add(ringOuter);
        for (const [tx, tz, col] of [[-12, -9, 0x38bdf8], [12, -9, 0xc084fc], [-13, 4, 0x60a5fa], [13, 4, 0xa855f7]]) {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 12, 8), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6 }));
          pole.position.set(tx, 5.2, tz);
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 0.5), new THREE.MeshBasicMaterial({ color: 0xe0f2fe }));
          lamp.position.set(tx, 11.2, tz); lamp.lookAt(0, 0, 0);
          const beam = new THREE.Mesh(new THREE.ConeGeometry(4.2, 14, 16, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
          beam.position.set(tx * 0.52, 5.6, tz * 0.52);
          beam.lookAt(0, 0, 0); beam.rotateX(Math.PI / 2);
          this.arenaGroup.add(pole, lamp, beam);
        }
        moteColor = 0x7dd3fc;
      } else if (id === 'volcano') {
        this.scene.fog = new THREE.Fog(0x230c09, 18, 56);
        this.arenaGroup.add(makeSkyDome(THREE, '#1a0605', '#6b1d0c', '#ea580c'));
        const hemi = new THREE.HemisphereLight(0xfdba74, 0x7c2d12, 0.9);
        const sun = new THREE.DirectionalLight(0xffedd5, 1.45);
        sun.position.set(0, 14, 11); sun.castShadow = true;
        sun.shadow.mapSize.set(1024, 1024);
        const lavaGlow = new THREE.PointLight(0xff5500, 3.4, 32); lavaGlow.position.set(0, -1, -7);
        this.arenaGroup.add(hemi, sun, lavaGlow);

        const lava = new THREE.Mesh(new THREE.CircleGeometry(42, 40), new THREE.MeshBasicMaterial({ color: 0xea580c }));
        lava.rotation.x = -Math.PI / 2; lava.position.y = -0.9;
        this.arenaGroup.add(lava);
        const lavaRim = new THREE.Mesh(new THREE.TorusGeometry(8.9, 0.2, 8, 64), new THREE.MeshBasicMaterial({ color: 0xff7b29 }));
        lavaRim.rotation.x = Math.PI / 2; lavaRim.position.y = -0.02;
        this.arenaGroup.add(lavaRim);
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          if (Math.sin(a) > 0.52) continue;
          const dist = 14.5 + (i % 3) * 4.2;
          const h = 5.0 + (i % 4) * 2.6;
          const peak = new THREE.Mesh(new THREE.DodecahedronGeometry(3.2 + (i % 2) * 1.4, 0), new THREE.MeshStandardMaterial({ color: 0x261a18, roughness: 0.96, flatShading: true }));
          peak.scale.set(1.25, h / 3.2, 1.0);
          peak.position.set(Math.cos(a) * dist, h * 0.28, Math.sin(a) * dist);
          peak.rotation.y = i * 1.1;
          this.arenaGroup.add(peak);
        }
        // Subtle basalt rim rocks around the arena
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          if (Math.sin(a) > 0.65) continue;
          const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85 + (i % 3) * 0.25, 0), new THREE.MeshStandardMaterial({ color: 0x332422, roughness: 0.95, flatShading: true }));
          rock.position.set(Math.cos(a) * 8.6, 0.25, Math.sin(a) * 8.6);
          this.arenaGroup.add(rock);
        }
        moteColor = 0xfb923c;
      } else if (id === 'glacier') {
        this.scene.fog = new THREE.Fog(0x0b2540, 20, 62);
        this.arenaGroup.add(makeSkyDome(THREE, '#082f49', '#0e7490', '#a5f3fc'));
        const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x0284c7, 1.05);
        const sun = new THREE.DirectionalLight(0xffffff, 1.55);
        sun.position.set(-7, 15, 11); sun.castShadow = true;
        sun.shadow.mapSize.set(1024, 1024);
        const aura = new THREE.PointLight(0x2dd4bf, 2.0, 28); aura.position.set(6, 7, -8);
        this.arenaGroup.add(hemi, sun, aura);

        const ice = new THREE.Mesh(new THREE.CircleGeometry(38, 48), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.18, metalness: 0.25 }));
        ice.rotation.x = -Math.PI / 2; ice.position.y = -0.85;
        this.arenaGroup.add(ice);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          if (Math.sin(a) > 0.6) continue;
          const crystal = new THREE.Mesh(new THREE.ConeGeometry(1.1 + (i % 3) * 0.4, 5.5 + (i % 4) * 1.8, 5), new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.72, roughness: 0.1, metalness: 0.2 }));
          crystal.position.set(Math.cos(a) * 12.2, 2.0, Math.sin(a) * 12.2);
          crystal.rotation.z = (i % 2 ? 1 : -1) * 0.14;
          this.arenaGroup.add(crystal);
        }
        moteColor = 0xe0f2fe;
      } else {
        // Sky Sanctuary
        this.scene.fog = new THREE.Fog(0xbad7f2, 22, 70);
        this.arenaGroup.add(makeSkyDome(THREE, '#1d4ed8', '#60a5fa', '#fef3c7'));
        const hemi = new THREE.HemisphereLight(0xfffbeb, 0x93c5fd, 1.12);
        const sun = new THREE.DirectionalLight(0xfff7ed, 1.9);
        sun.position.set(8, 16, 10); sun.castShadow = true;
        sun.shadow.mapSize.set(1024, 1024);
        this.arenaGroup.add(hemi, sun);

        const trim = new THREE.Mesh(new THREE.TorusGeometry(8.9, 0.25, 10, 64), new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.65, roughness: 0.28 }));
        trim.rotation.x = Math.PI / 2; trim.position.y = -0.1;
        this.arenaGroup.add(trim);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          if (Math.sin(a) > 0.5) continue;
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, i % 2 === 0 ? 5.6 : 3.2, 12), new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65 }));
          col.position.set(Math.cos(a) * 7.8, i % 2 === 0 ? 2.4 : 1.2, Math.sin(a) * 7.8);
          this.arenaGroup.add(col);
        }
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          const puff = new THREE.Mesh(new THREE.SphereGeometry(3.2 + (i % 3) * 1.6, 12, 10), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.98 }));
          puff.scale.set(1.8, 0.6, 1.3);
          puff.position.set(Math.cos(a) * (15 + (i % 4) * 3.5), -3.8 - (i % 3) * 1.4, Math.sin(a) * (15 + (i % 4) * 3.5));
          this.arenaGroup.add(puff);
        }
        moteColor = 0xfef9c3;
      }

      // Ambient drifting particles
      const mCount = 56;
      const mPos = new Float32Array(mCount * 3);
      for (let i = 0; i < mCount; i++) {
        mPos[i * 3] = (((i * 73) % 100) / 100 - 0.5) * 26;
        mPos[i * 3 + 1] = ((i * 41) % 100) / 100 * 10 + 0.5;
        mPos[i * 3 + 2] = (((i * 59) % 100) / 100 - 0.5) * 18;
      }
      const mGeo = new THREE.BufferGeometry();
      mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
      this.ambientPts = new THREE.Points(mGeo, new THREE.PointsMaterial({
        map: this.softTex, color: moteColor, size: id === 'glacier' ? 0.34 : 0.28,
        transparent: true, opacity: 0.65, depthWrite: false, blending: THREE.AdditiveBlending
      }));
      this.arenaGroup.add(this.ambientPts);
    }

    applyResolvedArena() {
      let target = this.arenaChoice;
      if (target === 'auto') {
        const left = this.getActiveFighter('left');
        const right = this.getActiveFighter('right');
        target = pickAutoArena(left && !this.hideLeft ? left.t : [], right && !this.hideRight ? right.t : []);
      }
      if (this.ready && target !== this.activeArena) {
        this.buildArena(target);
        if (!this.playing) this.renderFrame();
      }
    }

    setArena(arenaId) {
      if (!arenaId) return;
      this.arenaChoice = arenaId;
      if (this.el && this.el.arenaSelect) {
        this.el.arenaSelect.value = arenaId;
      }
      this.applyResolvedArena();
    }

    setLoading(on, text) {
      if (!this.el || !this.el.loading) return;
      if (text && this.el.loadingText) this.el.loadingText.textContent = text;
      this.el.loading.hidden = !on;
    }

    // Load real 3D GLB model or graceful 2D artwork plane fallback
    async loadFighterMesh(poke, side) {
      const { THREE, gltf } = this.three;
      const urls = candidateGlbUrls(poke).filter(u => !glbFailCache.has(u));

      const heightFactor = Math.max(0.84, Math.min(1.24, Math.pow(Math.max(4, poke.h || 12) / 14, 0.2)));
      const targetHeight = 2.95 * heightFactor;

      for (const url of urls) {
        try {
          const parsed = await new Promise((resolve, reject) => {
            gltf.load(url, resolve, undefined, reject);
          });
          const wrapper = new THREE.Group();
          const model = parsed.scene;
          model.traverse((node) => {
            if (node.isMesh) {
              node.castShadow = true;
              node.receiveShadow = true;
              const mats = Array.isArray(node.material) ? node.material : [node.material];
              for (const m of mats) {
                if (!m) continue;
                m.side = THREE.DoubleSide;
                if (typeof m.metalness === 'number' && m.metalness > 0.7) m.metalness = 0.55;
                if (typeof m.roughness === 'number' && m.roughness < 0.25) m.roughness = 0.35;
                m.needsUpdate = true;
              }
            }
          });
          wrapper.add(model);

          // Normalize bounding box cleanly onto ground (y = 0)
          const box = new THREE.Box3().setFromObject(model);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          const maxDim = Math.max(size.y, size.x * 0.5, size.z * 0.5, 0.001);
          const scale = targetHeight / maxDim;
          model.scale.setScalar(scale);
          model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

          // Face across the arena (+X for left fighter, -X for right fighter)
          wrapper.rotation.y = side === 'left' ? Math.PI / 2 : -Math.PI / 2;
          return { obj: wrapper, is3d: true };
        } catch {
          glbFailCache.add(url);
        }
      }

      // Graceful 2D official artwork billboard fallback (never breaks a battle!)
      const tex = await new Promise((resolve) => {
        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin('anonymous');
        loader.load(artworkUrl(poke.artId || poke.id, false), resolve, undefined, () => resolve(null));
      });
      const grp = new THREE.Group();
      if (tex) {
        tex.colorSpace = THREE.SRGBColorSpace;
        const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, alphaTest: 0.05 });
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(targetHeight * 1.05, targetHeight * 1.05), mat);
        plane.position.y = targetHeight * 0.52;
        if (side === 'left') plane.scale.x = -1;
        grp.add(plane);
      } else {
        const orb = new THREE.Mesh(
          new THREE.SphereGeometry(0.95, 24, 18),
          new THREE.MeshStandardMaterial({ color: TYPE_COLORS[poke.t[0]] || '#888', roughness: 0.3, metalness: 0.3 })
        );
        orb.position.y = 1.4;
        grp.add(orb);
      }
      return { obj: grp, is3d: false };
    }

    makeHiddenOrb() {
      const { THREE } = this.three;
      const grp = new THREE.Group();
      const core = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.05, 1),
        new THREE.MeshStandardMaterial({ color: 0x312e81, emissive: 0x4f46e5, emissiveIntensity: 0.65, roughness: 0.25, metalness: 0.7 })
      );
      core.position.y = 1.65;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.5, 0.06, 10, 40),
        new THREE.MeshBasicMaterial({ color: 0xa5b4fc, transparent: true, opacity: 0.75 })
      );
      ring.position.y = 1.65;
      grp.add(core, ring);
      grp.userData.isHiddenOrb = true;
      return grp;
    }

    clearGroup(grp) {
      while (grp.children.length) grp.remove(grp.children[0]);
    }

    async syncSideModel(side, poke, isHidden) {
      if (!this.ready) return;
      const root = side === 'left' ? this.leftRoot : this.rightRoot;
      const key = isHidden ? '__HIDDEN__' : (poke ? `${poke.artId || poke.id}:${poke.isMega ? 1 : 0}` : '__NONE__');
      if (side === 'left' && this.leftModelKey === key) return;
      if (side === 'right' && this.rightModelKey === key) return;

      if (side === 'left') { this.leftModelKey = key; this.leftLoadToken++; }
      else { this.rightModelKey = key; this.rightLoadToken++; }
      const token = side === 'left' ? this.leftLoadToken : this.rightLoadToken;

      this.clearGroup(root);
      if (isHidden) {
        root.add(this.makeHiddenOrb());
        if (side === 'left') { this.leftIsHover = true; this.leftBaseY = 0; }
        else { this.rightIsHover = true; this.rightBaseY = 0; }
        if (!this.playing) this.renderFrame();
        return;
      }
      if (!poke) return;

      const hovers = poke.t && poke.t.some(t => HOVER_TYPES.has(t));
      if (side === 'left') { this.leftIsHover = hovers; this.leftBaseY = hovers ? 0.55 : 0; }
      else { this.rightIsHover = hovers; this.rightBaseY = hovers ? 0.55 : 0; }

      this.pendingLoads++;
      this.setLoading(true, 'Loading 3D models…');
      try {
        const res = await this.loadFighterMesh(poke, side);
        if (this.disposed) return;
        const curToken = side === 'left' ? this.leftLoadToken : this.rightLoadToken;
        if (token !== curToken) return;
        this.clearGroup(root);
        root.add(res.obj);
      } finally {
        this.pendingLoads = Math.max(0, this.pendingLoads - 1);
        if (this.pendingLoads === 0) this.setLoading(false);
        if (!this.playing) this.renderFrame();
      }
    }

    getActiveFighter(side) {
      if (this.mode === '1v1') {
        if (!this.prediction) return null;
        return side === 'left' ? this.prediction.a : this.prediction.b;
      }
      if (!this.result) return null;
      const t = this.time;
      let idx = 0;
      for (const ev of this.result.events) {
        if (t >= ev.end) {
          idx = side === 'left' ? ev.nextLeftIdx : ev.nextRightIdx;
        } else {
          idx = side === 'left' ? ev.activeLeftIdx : ev.activeRightIdx;
          break;
        }
      }
      const team = side === 'left' ? this.result.teamA : this.result.teamB;
      const safe = Math.min(team.length - 1, Math.max(0, idx));
      return team[safe] ? team[safe].p : null;
    }

    syncFighterModels() {
      const left = this.getActiveFighter('left');
      const right = this.getActiveFighter('right');
      this.syncSideModel('left', left, this.hideLeft);
      this.syncSideModel('right', right, this.hideRight);
    }

    // Public API matching 2D BattleRenderer / PartyBattleRenderer
    setMatchup(prediction) {
      this.stop();
      this.prediction = prediction;
      this.DURATION = 10.0;
      this.time = 0;
      this.hideLeft = false;
      this.hideRight = false;
      this.triggeredSfx.clear();
      this.leftModelKey = null;
      this.rightModelKey = null;
      if (this.ready) {
        this.applyResolvedArena();
        this.syncFighterModels();
        this.renderFrame();
      }
      if (this.cb.onTime) this.cb.onTime(0, this.DURATION);
      if (this.cb.onState) this.cb.onState('idle');
    }

    setBattle(result, opts = {}) {
      this.stop();
      this.result = result;
      this.DURATION = result ? (result.duration || 40.0) : 40.0;
      this.hideLeft = !!opts.hideLeft;
      this.hideRight = !!opts.hideRight;
      this.time = 0;
      this.triggeredSfx.clear();
      this.leftModelKey = null;
      this.rightModelKey = null;
      if (this.ready) {
        this.applyResolvedArena();
        this.syncFighterModels();
        this.renderFrame();
      }
      if (this.cb.onTime) this.cb.onTime(0, this.DURATION);
      if (this.cb.onState) this.cb.onState('idle');
    }

    revealAll() {
      if (!this.hideLeft && !this.hideRight) return;
      this.hideLeft = false;
      this.hideRight = false;
      this.applyResolvedArena();
      this.syncFighterModels();
      if (!this.playing) this.renderFrame();
    }

    play(fromStart = false) {
      const hasData = this.mode === '1v1' ? !!this.prediction : !!this.result;
      if (!hasData) return;
      if (this.mode === 'party' && (this.hideLeft || this.hideRight)) {
        this.revealAll();
      }
      if (fromStart || this.time >= this.DURATION - 0.1) {
        this.time = 0;
        this.triggeredSfx.clear();
      }
      this.sfx.ensure();
      this.playing = true;
      this.lastTs = performance.now();
      if (this.cb.onState) this.cb.onState('playing');
      const tick = (now) => {
        if (!this.playing || this.disposed) return;
        const dt = Math.min(0.05, (now - this.lastTs) / 1000);
        this.lastTs = now;
        this.time = Math.min(this.DURATION, this.time + dt);
        this.checkSfx();
        this.syncFighterModels();
        this.renderFrame();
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
      if (this.mode === 'party' && t > 0.05 && (this.hideLeft || this.hideRight)) {
        this.revealAll();
      }
      this.time = Math.max(0, Math.min(this.DURATION, Number(t) || 0));
      this.syncFighterModels();
      this.renderFrame();
      if (this.cb.onTime) this.cb.onTime(this.time, this.DURATION);
    }

    setSfx(on) { this.sfx.enabled = !!on; }

    resize() {
      if (!this.renderer || !this.camera || !this.el.wrap) return;
      const w = this.el.wrap.clientWidth;
      const h = this.el.wrap.clientHeight;
      if (w < 10 || h < 10) return;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      if (!this.playing) this.renderFrame();
    }

    checkSfx() {
      const events = this.mode === '1v1'
        ? (this.prediction ? this.prediction.script.events : [])
        : (this.result ? this.result.events : []);
      const victoryT = this.mode === '1v1' ? 8.35 : 36.4;
      for (const ev of events) {
        if (this.time >= ev.start + 0.14 && !this.triggeredSfx.has(`l-${ev.id}`)) {
          this.triggeredSfx.add(`l-${ev.id}`);
          this.sfx.playLaunch(ev.style);
        }
        if (this.time >= ev.impact && !this.triggeredSfx.has(`i-${ev.id}`)) {
          this.triggeredSfx.add(`i-${ev.id}`);
          this.sfx.playImpact(ev.isKO || ev.mult >= 2);
        }
      }
      if (this.time >= victoryT && !this.triggeredSfx.has('victory')) {
        this.triggeredSfx.add('victory');
        this.sfx.playVictory();
      }
    }

    computeFrameState() {
      const t = this.time;
      let leftHp = 100, rightHp = 100;
      let leftIdx = 0, rightIdx = 0;
      let activeEv = null;
      let events = [];
      let winnerSide = 'left', loserSide = 'right';
      let victoryStart = 8.2;

      if (this.mode === '1v1' && this.prediction) {
        events = this.prediction.script.events;
        winnerSide = this.prediction.script.winnerSide;
        loserSide = this.prediction.script.loserSide;
        victoryStart = 8.2;
        for (const ev of events) {
          if (t >= ev.start && t <= ev.end) activeEv = ev;
          if (t >= ev.impact) {
            const p = easeOutCubic(Math.min(1, (t - ev.impact) / 0.35));
            const loss = ev.hpLossPct * p;
            if (ev.defender === 'left') leftHp = Math.max(0, leftHp - loss);
            else rightHp = Math.max(0, rightHp - loss);
          }
        }
      } else if (this.mode === 'party' && this.result) {
        events = this.result.events;
        winnerSide = this.result.winnerSide;
        loserSide = winnerSide === 'left' ? 'right' : 'left';
        victoryStart = 36.25;
        let lastL = 100, lastR = 100;
        for (const ev of events) {
          if (t >= ev.start && t < ev.end) {
            activeEv = ev;
            leftIdx = ev.activeLeftIdx;
            rightIdx = ev.activeRightIdx;
            if (t >= ev.impact) {
              const p = easeOutCubic(Math.min(1, (t - ev.impact) / 0.32));
              leftHp = lastL + (ev.hpLeftAfter - lastL) * p;
              rightHp = lastR + (ev.hpRightAfter - lastR) * p;
            } else {
              leftHp = lastL;
              rightHp = lastR;
            }
            break;
          } else if (t >= ev.end) {
            leftIdx = ev.nextLeftIdx;
            rightIdx = ev.nextRightIdx;
            lastL = ev.nextLeftIdx !== ev.activeLeftIdx ? 100 : ev.hpLeftAfter;
            lastR = ev.nextRightIdx !== ev.activeRightIdx ? 100 : ev.hpRightAfter;
            leftHp = lastL;
            rightHp = lastR;
          } else {
            leftIdx = ev.activeLeftIdx;
            rightIdx = ev.activeRightIdx;
            break;
          }
        }
      }

      return { t, leftHp, rightHp, leftIdx, rightIdx, activeEv, events, winnerSide, loserSide, victoryStart };
    }

    tintFlash(root, intensity) {
      root.traverse((n) => {
        if (n.isMesh && n.material && !n.userData.isHiddenOrb) {
          const mats = Array.isArray(n.material) ? n.material : [n.material];
          for (const m of mats) {
            if (!m || !m.emissive) continue;
            if (intensity > 0.02) {
              m.emissive.setHex(0xffffff);
              m.emissiveIntensity = intensity * 0.85;
            } else {
              m.emissive.setHex(0x000000);
              m.emissiveIntensity = 0;
            }
          }
        }
      });
    }

    updateVfx(activeEv, t, leftPos, rightPos) {
      const { THREE } = this.three;
      this.beamCore.visible = false;
      this.beamOuter.visible = false;
      this.projOrb.visible = false;
      this.projHalo.visible = false;
      this.shockRing.visible = false;
      this.burstPts.visible = false;
      this.boltLine.visible = false;
      this.slashArc.visible = false;
      this.waveMesh.visible = false;
      this.impactLight.intensity = 0;

      if (!activeEv) return;
      const from = activeEv.attacker === 'left' ? leftPos : rightPos;
      const to = activeEv.defender === 'left' ? leftPos : rightPos;
      const dir = new THREE.Vector3().subVectors(to, from);
      const dist = Math.max(0.5, dir.length());
      const c1 = new THREE.Color(activeEv.c1 || '#ffffff');
      const c2 = new THREE.Color(activeEv.c2 || TYPE_COLORS[activeEv.moveType] || '#f59e0b');
      const style = activeEv.style || 'orb';
      const midT = activeEv.impact;
      const endT = activeEv.end;

      const travel = t < midT ? Math.max(0, Math.min(1, (t - activeEv.start) / Math.max(0.05, midT - activeEv.start))) : 1;
      const post = t >= midT ? Math.max(0, Math.min(1, (t - midT) / Math.max(0.05, endT - midT))) : 0;

      const xDir = activeEv.attacker === 'left' ? 1 : -1;
      const startY = from.y + 2.02;
      const endY = to.y + 1.48;
      const pStart = new THREE.Vector3(from.x + xDir * 1.95, startY, from.z);
      const pEnd = new THREE.Vector3(to.x - xDir * 0.55, endY, to.z);
      const spanDist = Math.max(0.5, pStart.distanceTo(pEnd));
      const pCur = new THREE.Vector3().lerpVectors(pStart, pEnd, easeInOut(travel));

      const isStream = style === 'beam' || style === 'drain' || style === 'flame' || style === 'stream' || style === 'blast';
      if (t >= activeEv.start && t <= midT + 0.38) {
        if (isStream) {
          const beamLen = spanDist * (t < midT ? travel : 1);
          const mid = new THREE.Vector3().lerpVectors(pStart, pCur, 0.5);
          const pulse = (t >= midT ? (1 - post * 0.72) : 1) * (1 + Math.sin(t * 48) * 0.16);
          const fadeOut = t < midT ? 1 : Math.max(0, 1 - (t - midT) / 0.38);
          this.beamCore.visible = true;
          this.beamOuter.visible = true;
          this.beamCore.position.copy(mid);
          this.beamOuter.position.copy(mid);
          this.beamCore.scale.set(beamLen, 0.16 * pulse, 0.16 * pulse);
          this.beamOuter.scale.set(beamLen, 0.42 * pulse, 0.42 * pulse);
          this.beamCore.material.color.copy(c1);
          this.beamOuter.material.color.copy(c2);
          this.beamCore.material.opacity = 0.94 * fadeOut;
          this.beamOuter.material.opacity = 0.5 * fadeOut;
          // Muzzle flare glow at front of attacker
          this.projOrb.visible = true;
          this.projOrb.position.copy(pStart);
          this.projOrb.scale.setScalar(0.46 * pulse);
          this.projOrb.material.color.copy(c1);
          this.projOrb.material.opacity = 0.88 * fadeOut;
          this.projHalo.visible = true;
          this.projHalo.position.copy(pCur);
          this.projHalo.scale.setScalar(0.78 * pulse);
          this.projHalo.material.color.copy(c2);
          this.projHalo.material.opacity = 0.45 * fadeOut;
        } else if (style === 'bolt') {
          this.boltLine.visible = true;
          const attr = this.boltGeo.getAttribute('position');
          const segs = 11;
          for (let i = 0; i <= segs; i++) {
            const u = i / segs;
            const pt = new THREE.Vector3().lerpVectors(pStart, pCur, u);
            if (i > 0 && i < segs) {
              pt.y += Math.sin(t * 80 + i * 2.7) * 0.85;
              pt.z += Math.cos(t * 72 + i * 3.3) * 0.65;
            }
            attr.setXYZ(i, pt.x, pt.y, pt.z);
          }
          attr.needsUpdate = true;
          this.boltLine.material.color.copy(c2);
        } else if (style === 'slash') {
          this.slashArc.visible = true;
          const sPos = new THREE.Vector3().lerpVectors(pStart, pEnd, Math.min(1, travel * 1.15));
          this.slashArc.position.copy(sPos);
          this.slashArc.rotation.set(0.4, Math.PI * 0.25, t * 14);
          this.slashArc.scale.setScalar(0.8 + post * 0.75);
          this.slashArc.material.color.copy(c2);
          this.slashArc.material.opacity = Math.max(0, 1 - post * 1.8);
        } else if (style === 'wave') {
          this.waveMesh.visible = true;
          this.waveMesh.position.set(pCur.x, 0.7, 0);
          const sc = 0.6 + travel * 1.6 + post * 1.1;
          this.waveMesh.scale.set(sc, 0.75 + Math.sin(travel * Math.PI) * 0.5, sc);
          this.waveMesh.material.color.copy(c2);
          this.waveMesh.material.opacity = Math.max(0, (1 - post * 1.4) * 0.62);
        } else {
          // orb / blast / meteor / strike
          const arcY = style === 'meteor' ? (1 - travel) * 5.2 : Math.sin(travel * Math.PI) * 1.1;
          this.projOrb.visible = true;
          this.projHalo.visible = true;
          this.projOrb.position.set(pCur.x, pCur.y + arcY, pCur.z);
          this.projHalo.position.copy(this.projOrb.position);
          const pulse = 1 + Math.sin(t * 36) * 0.14;
          this.projOrb.scale.setScalar(0.88 * pulse);
          this.projHalo.scale.setScalar(1.08 * pulse);
          this.projOrb.material.color.copy(c1);
          this.projHalo.material.color.copy(c2);
          if (t > midT) {
            this.projOrb.material.opacity = Math.max(0, 1 - (t - midT) / 0.2);
            this.projHalo.material.opacity = Math.max(0, 0.42 * (1 - (t - midT) / 0.25));
          } else {
            this.projOrb.material.opacity = 0.96;
            this.projHalo.material.opacity = 0.44;
          }
        }
      }

      // Impact shockwave, dynamic light, and 3D particle burst
      if (t >= midT) {
        const ip = easeOutCubic(post);
        this.shockRing.visible = true;
        this.shockRing.position.set(to.x, 0.08, to.z);
        this.shockRing.scale.setScalar(0.5 + ip * (activeEv.isKO ? 5.2 : 3.6));
        this.shockRing.material.color.copy(c2);
        this.shockRing.material.opacity = Math.max(0, (1 - post) * 0.92);

        this.impactLight.position.set(to.x, 2.2, 1.5);
        this.impactLight.color.copy(c2);
        this.impactLight.intensity = (activeEv.isKO ? 8.5 : 5.5) * Math.max(0, 1 - post * 1.6);

        this.burstPts.visible = true;
        this.burstPts.material.color.copy(c2);
        this.burstPts.material.opacity = Math.max(0, 1 - post * 1.25);
        const attr = this.burstPts.geometry.getAttribute('position');
        for (let i = 0; i < this.burstSeeds.length; i++) {
          const sd = this.burstSeeds[i];
          const r = ip * sd.sp * (activeEv.isKO ? 1.45 : 1.0);
          attr.setXYZ(i, to.x + sd.dx * r, 1.35 + sd.dy * r - post * post * 1.6, to.z + sd.dz * r);
        }
        attr.needsUpdate = true;
      }
    }

    projectDmg(worldPos, el, ev, t) {
      if (!ev || t < ev.impact || t > ev.impact + 1.05) {
        el.hidden = true;
        return;
      }
      const p = (t - ev.impact) / 1.05;
      const v = worldPos.clone();
      v.y += 2.75 + easeOutCubic(p) * 0.72;
      v.project(this.camera);
      const w = this.el.wrap.clientWidth;
      const h = this.el.wrap.clientHeight;
      const sx = (v.x * 0.5 + 0.5) * w;
      const sy = (-v.y * 0.5 + 0.5) * h;
      el.hidden = false;
      el.style.left = `${sx}px`;
      el.style.top = `${sy}px`;
      el.style.opacity = String(p > 0.7 ? (1 - p) / 0.3 : 1);
      el.innerHTML = `-${ev.damageNum}${ev.isKO ? '<span class="b3d-ko-tag">K.O.!</span>' : ''}`;
    }

    updateHud(st) {
      const { t, leftHp, rightHp, leftIdx, rightIdx, activeEv, winnerSide, victoryStart } = st;
      this.el.clock.textContent = `${t.toFixed(1)}s`;

      const fillSide = (side, poke, hp, isHidden, ownerName, teamArr, activeIdx) => {
        const prefix = side;
        if (isHidden || !poke) {
          this.el[`${prefix}Owner`].textContent = ownerName || '';
          this.el[`${prefix}Name`].textContent = '???';
          this.el[`${prefix}Mega`].hidden = true;
          this.el[`${prefix}Hp`].style.width = '100%';
          this.el[`${prefix}Hp`].style.background = '#64748b';
          this.el[`${prefix}Pct`].textContent = '??%';
          this.el[`${prefix}Types`].innerHTML = '';
          this.el[`${prefix}Balls`].innerHTML = '';
          return;
        }
        this.el[`${prefix}Owner`].textContent = ownerName || '';
        this.el[`${prefix}Name`].textContent = poke.n;
        this.el[`${prefix}Mega`].hidden = !poke.isMega;
        const pct = Math.max(0, Math.min(100, Math.round(hp)));
        this.el[`${prefix}Hp`].style.width = `${pct}%`;
        this.el[`${prefix}Hp`].style.background = pct > 50 ? '#22c55e' : pct > 22 ? '#f59e0b' : '#ef4444';
        this.el[`${prefix}Pct`].textContent = `${pct}%`;
        this.el[`${prefix}Types`].innerHTML = (poke.t || []).map(tp =>
          `<span class="b3d-type" style="background:${TYPE_COLORS[tp] || '#64748b'}">${escapeHtml(capitalize(tp))}</span>`
        ).join('');
        if (this.mode === 'party' && Array.isArray(teamArr)) {
          this.el[`${prefix}Balls`].innerHTML = teamArr.map((_, i) => {
            const cls = i < activeIdx ? 'is-ko' : i === activeIdx ? (hp <= 0 ? 'is-ko' : 'is-now') : 'is-ok';
            return `<span class="b3d-ball ${cls}"></span>`;
          }).join('');
        } else {
          this.el[`${prefix}Balls`].innerHTML = '';
        }
      };

      const leftP = this.getActiveFighter('left');
      const rightP = this.getActiveFighter('right');
      const ownerL = this.mode === 'party' && this.result ? this.result.profileA.name : '';
      const ownerR = this.mode === 'party' && this.result ? this.result.profileB.name : '';
      fillSide('left', leftP, leftHp, this.hideLeft, ownerL, this.result && this.result.teamA, leftIdx);
      fillSide('right', rightP, rightHp, this.hideRight, ownerR, this.result && this.result.teamB, rightIdx);

      // Active Move callout
      if (activeEv && t < victoryStart) {
        this.el.moveBanner.hidden = false;
        this.el.moveType.style.background = TYPE_COLORS[activeEv.moveType] || '#64748b';
        this.el.moveType.textContent = capitalize(activeEv.moveType || 'Move');
        this.el.moveTitle.textContent = `${activeEv.atkName || activeEv.attackerName} used ${activeEv.moveName}!`;
        this.el.moveEff.textContent = activeEv.effLabel || (activeEv.mult >= 2 ? 'Super Effective!' : activeEv.mult <= 0.5 ? 'Not Very Effective' : '');
        this.el.moveEff.hidden = !this.el.moveEff.textContent;
      } else {
        this.el.moveBanner.hidden = true;
      }

      // Floating 3D-projected damage numbers
      if (activeEv) {
        if (activeEv.defender === 'left') {
          this.projectDmg(this.leftRoot.position, this.el.dmgLeft, activeEv, t);
          this.el.dmgRight.hidden = true;
        } else {
          this.projectDmg(this.rightRoot.position, this.el.dmgRight, activeEv, t);
          this.el.dmgLeft.hidden = true;
        }
      } else {
        this.el.dmgLeft.hidden = true;
        this.el.dmgRight.hidden = true;
      }

      // Victory banner
      if (t >= victoryStart && (this.prediction || this.result)) {
        this.el.victory.hidden = false;
        if (this.mode === '1v1' && this.prediction) {
          this.el.victoryTitle.textContent = `${this.prediction.script.winnerName} Wins!`;
          this.el.victorySub.textContent = `${this.prediction.winProb}% predicted win odds`;
        } else if (this.mode === 'party' && this.result) {
          this.el.victoryTitle.textContent = `${this.result.winnerProfile.name} Wins!`;
          this.el.victorySub.textContent = `${this.result.winnerAlive} of ${this.result.winnerTotal} Pokémon remaining`;
        }
      } else {
        this.el.victory.hidden = true;
      }
    }

    renderFrame() {
      if (!this.ready || !this.renderer || !this.scene || !this.camera) return;
      const { THREE } = this.three;
      const st = this.computeFrameState();
      const { t, activeEv, loserSide, victoryStart } = st;

      // Fighter base idle motion (living breathing + hover bob)
      let lx = ARENA_LEFT_X, rx = ARENA_RIGHT_X;
      let ly = this.leftBaseY + Math.sin(t * 2.8) * (this.leftIsHover ? 0.24 : 0.05);
      let ry = this.rightBaseY + Math.sin(t * 2.6 + 1.4) * (this.rightIsHover ? 0.24 : 0.05);
      let lTilt = 0, rTilt = 0, lScale = 1, rScale = 1;
      let lFlash = 0, rFlash = 0;
      let shake = 0;

      if (activeEv) {
        if (t < activeEv.impact) {
          const p = (t - activeEv.start) / Math.max(0.05, activeEv.impact - activeEv.start);
          const lunge = Math.sin(Math.min(1, p * 1.15) * Math.PI * 0.5) * 1.15;
          if (activeEv.attacker === 'left') { lx += lunge; lTilt = -0.14 * p; lScale = 1 + p * 0.06; }
          else { rx -= lunge; rTilt = 0.14 * p; rScale = 1 + p * 0.06; }
        } else {
          const post = (t - activeEv.impact) / Math.max(0.05, activeEv.end - activeEv.impact);
          const recoil = Math.sin(Math.min(1, post * 2.2) * Math.PI) * 0.8;
          const flash = Math.max(0, 1 - post * 3.8);
          shake = Math.max(0, (1 - post * 3.2) * (activeEv.isKO ? 0.34 : 0.18));
          if (activeEv.defender === 'left') { lx -= recoil; lTilt = recoil * 0.25; lFlash = flash; }
          else { rx += recoil; rTilt = -recoil * 0.25; rFlash = flash; }
          if (activeEv.isKO && post > 0.35) {
            const koP = easeOutCubic((post - 0.35) / 0.65);
            if (activeEv.defender === 'left') { ly -= koP * 1.1; lScale = Math.max(0.05, 1 - koP * 0.82); lTilt += koP * 0.6; }
            else { ry -= koP * 1.1; rScale = Math.max(0.05, 1 - koP * 0.82); rTilt -= koP * 0.6; }
          }
        }
      }

      if (t >= victoryStart) {
        const vp = easeOutCubic((t - victoryStart) / 0.7);
        const hop = Math.abs(Math.sin((t - victoryStart) * 6.5)) * 0.55;
        if (loserSide === 'left') {
          ly -= vp * 0.8; lScale = Math.max(0.18, 1 - vp * 0.78); lTilt = 0.55 * vp;
          ry += hop; rScale = 1.08;
        } else {
          ry -= vp * 0.8; rScale = Math.max(0.18, 1 - vp * 0.78); rTilt = -0.55 * vp;
          ly += hop; lScale = 1.08;
        }
      }

      // Spin hidden mystery orbs gently
      if (this.hideLeft && this.leftRoot.children[0]) this.leftRoot.children[0].rotation.y = t * 1.2 + performance.now() * 0.0005;
      if (this.hideRight && this.rightRoot.children[0]) this.rightRoot.children[0].rotation.y = -t * 1.2 - performance.now() * 0.0005;

      this.leftRoot.position.set(lx, ly, 0);
      this.leftRoot.rotation.z = lTilt;
      this.leftRoot.scale.setScalar(lScale);
      this.tintFlash(this.leftRoot, lFlash);

      this.rightRoot.position.set(rx, ry, 0);
      this.rightRoot.rotation.z = rTilt;
      this.rightRoot.scale.setScalar(rScale);
      this.tintFlash(this.rightRoot, rFlash);

      // Move 3D ambient motes gently
      if (this.ambientPts) {
        this.ambientPts.rotation.y = t * 0.045;
      }

      this.updateVfx(activeEv, t, this.leftRoot.position, this.rightRoot.position);

      // Dynamic camera positioning + free orbit offset
      let radius = 13.8, yaw = 0, pitch = 0.24;
      const lookAt = new THREE.Vector3(0, 1.65, 0);

      if (this.camMode === 'side') {
        radius = 13.4; yaw = 0; pitch = 0.16;
      } else if (this.camMode === 'hero') {
        radius = 10.6; yaw = activeEv ? (activeEv.attacker === 'left' ? -0.45 : 0.45) : -0.26; pitch = 0.2;
      } else if (this.camMode === 'high') {
        radius = 15.2; yaw = 0; pitch = 0.62;
      } else {
        // Cinema auto-choreography
        if (t < 1.2) {
          yaw = Math.sin(t * 1.0) * 0.28;
          radius = 14.6 - t * 0.6;
        } else if (t >= victoryStart) {
          yaw = Math.sin((t - victoryStart) * 0.75) * 0.55;
          radius = 12.2;
          lookAt.x = loserSide === 'left' ? 1.8 : -1.8;
        } else if (activeEv) {
          yaw = (activeEv.attacker === 'left' ? -0.32 : 0.32) + Math.sin(t * 0.9) * 0.08;
          radius = t >= activeEv.impact ? 12.6 : 11.8;
          lookAt.x = (activeEv.attacker === 'left' ? -0.6 : 0.6);
        } else {
          yaw = Math.sin(t * 0.6) * 0.22;
          radius = 13.4;
        }
      }

      const fy = yaw + this.orbitYaw;
      const fp = Math.max(0.06, Math.min(1.05, pitch + this.orbitPitch));
      const cx = lookAt.x + Math.sin(fy) * Math.cos(fp) * radius;
      const cy = lookAt.y + Math.sin(fp) * radius + 0.6;
      const cz = Math.cos(fy) * Math.cos(fp) * radius;

      const sx = shake ? Math.sin(t * 95) * shake : 0;
      const sy = shake ? Math.cos(t * 82) * shake * 0.75 : 0;
      this.camera.position.set(cx + sx, cy + sy, cz);
      this.camera.lookAt(lookAt);

      this.renderer.render(this.scene, this.camera);
      this.updateHud(st);
    }

    dispose() {
      this.disposed = true;
      this.stop();
      if (this.resizeObs) this.resizeObs.disconnect();
      if (this.renderer) this.renderer.dispose();
    }
  }

  window.DEX_BATTLE_3D = {
    Battle3DRenderer,
    ARENAS,
    CAM_MODES,
    hasWebGL
  };
})();
