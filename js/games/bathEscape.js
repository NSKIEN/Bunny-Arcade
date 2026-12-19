// Game 2: 🫧 Thỏ Chạy Trốn Bồn Tắm (1-Screen Bounded 4-Way Dodge Arena + Co-op Rescue)

const ARENA_W = 400;
const ARENA_H = 560;
const BUNNY_R = 23;

const HAZARD_TYPES = [
  { id: 'bubble', emoji: '🫧', r: 17, speed: 125, wave: 26, bounce: false, bg: 'rgba(130, 212, 255, 0.35)' },
  { id: 'shower', emoji: '🚿', r: 16, speed: 195, wave: 0, bounce: false, bg: 'rgba(92, 184, 255, 0.4)' },
  { id: 'dryer', emoji: '💨', r: 18, speed: 165, wave: 0, bounce: false, bg: 'rgba(255, 200, 140, 0.42)' },
  { id: 'soap', emoji: '🧼', r: 16, speed: 150, wave: 0, bounce: true, bg: 'rgba(255, 165, 205, 0.45)' },
];

export function createBathEscapeGame(container, ctx) {
  const { photos, sound, net, showToast, saveBest, awardSessionPoint } = ctx;

  let mode = net.isConnected() ? 'coop' : 'solo'; // 'solo' | 'coop'
  let running = false;
  let rafId = null;
  let lastTs = 0;

  // Load real photos of Ngọc for P1 and P2 bunnies
  const pic1Meta = photos.getRandom('medium');
  const pic2Meta = photos.getRandom('medium');
  let img1 = null;
  let img2 = null;
  photos.loadImageElement(pic1Meta.src).then((im) => { img1 = im; });
  photos.loadImageElement(pic2Meta.src).then((im) => { img2 = im; });

  container.innerHTML = `
    <div class="mg-shell">
      <div class="mg-hud">
        <span class="hud-pill sky" id="be-time">⏱️ 0.0s</span>
        <span class="hud-pill carrot" id="be-score">🥕 0 điểm</span>
        <span class="hud-pill danger" id="be-status">❤️❤️❤️</span>
      </div>

      <div class="arena-wrap" id="be-wrap">
        <canvas class="arena-canvas" id="be-canvas"></canvas>
      </div>

      <div class="arena-hint" id="be-hint">
        👆 Vuốt kéo bất kỳ đâu trên sân để chạy (hoặc phím WASD / Mũi tên)
      </div>

      <div class="mg-overlay" id="be-overlay">
        <img class="mg-overlay-photo" id="be-ov-photo" src="${pic1Meta.src}" alt="Bé Ngọc" />
        <h2 id="be-ov-title">🫧 Trốn Khỏi Bồn Tắm!</h2>
        <p id="be-ov-desc">
          Né bong bóng xà phòng, vòi sen, máy sấy bay từ <strong>4 phía</strong>! Ăn 🥕 để tăng điểm. Chơi 2 người bị dính bọt sẽ đứng hình — người kia chạy lại <strong>ôm lau khô</strong> để cứu!
        </p>
        <div class="result-stats hidden" id="be-ov-stats"></div>
        <div class="mode-pills" id="be-mode-pills"></div>
        <button class="btn btn-sky btn-lg" id="be-btn-start">▶ Chạy trốn ngay!</button>
      </div>
    </div>
  `;

  const wrap = container.querySelector('#be-wrap');
  const canvas = container.querySelector('#be-canvas');
  const g = canvas.getContext('2d');

  const hudTime = container.querySelector('#be-time');
  const hudScore = container.querySelector('#be-score');
  const hudStatus = container.querySelector('#be-status');
  const overlay = container.querySelector('#be-overlay');
  const ovPhoto = container.querySelector('#be-ov-photo');
  const ovTitle = container.querySelector('#be-ov-title');
  const ovDesc = container.querySelector('#be-ov-desc');
  const ovStats = container.querySelector('#be-ov-stats');
  const modePills = container.querySelector('#be-mode-pills');
  const btnStart = container.querySelector('#be-btn-start');

  // Dynamic viewport scaling to keep 400x560 crisp and centered inside any phone/PC screen
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  function resizeCanvas() {
    const rect = wrap.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    scale = Math.min(rect.width / ARENA_W, rect.height / ARENA_H);
    offsetX = (rect.width - ARENA_W * scale) / 2;
    offsetY = (rect.height - ARENA_H * scale) / 2;
  }

  const ro = new ResizeObserver(resizeCanvas);
  ro.observe(wrap);
  resizeCanvas();

  // Game state
  let state = null;
  let particles = [];
  let floatTexts = [];
  let syncAccum = 0;
  let hostPosAccum = 0;
  let guestSendAccum = 0;
  let lastSentHostX = null;
  let lastSentHostY = null;
  let lastSentGuestX = null;
  let lastSentGuestY = null;
  let prevLocalX = null;
  let prevLocalY = null;
  let endRetryTimer = null;

  // Smooth remote bunny entity interpolation buffer (eliminates velocity overshoot & jitter snap)
  let remoteBuffer = []; // [{ x, y, t }]

  function pushRemoteSample(x, y) {
    const t = performance.now();
    const cx = clamp(x, BUNNY_R + 4, ARENA_W - BUNNY_R - 4);
    const cy = clamp(y, BUNNY_R + 4, ARENA_H - BUNNY_R - 4);
    if (remoteBuffer.length > 0 && t - remoteBuffer[remoteBuffer.length - 1].t < 8) {
      remoteBuffer[remoteBuffer.length - 1] = { x: cx, y: cy, t };
    } else {
      remoteBuffer.push({ x: cx, y: cy, t });
      if (remoteBuffer.length > 8) remoteBuffer.shift();
    }
  }

  function r1(v) {
    return Math.round(v * 10) / 10;
  }

  function buildCompactSnap(st) {
    return {
      mode: st.mode,
      elapsed: r1(st.elapsed),
      score: Math.floor(st.score),
      carrotsEaten: st.carrotsEaten,
      rescues: st.rescues,
      lives: st.lives,
      ended: st.ended,
      players: st.players.map((p) => ({
        x: r1(p.x),
        y: r1(p.y),
        vx: r1(p.vx || 0),
        vy: r1(p.vy || 0),
        trapped: p.trapped,
        invuln: r1(p.invuln),
        rescueProg: Math.round(p.rescueProg * 100) / 100,
      })),
      warnings: st.warnings.map((w) => ({
        id: w.id,
        x: r1(w.x),
        y: r1(w.y),
        side: w.side,
        typeIdx: w.typeIdx,
        timer: Math.round(w.timer * 100) / 100,
      })),
      hazards: st.hazards.map((h) => ({
        id: h.id,
        x: r1(h.x),
        y: r1(h.y),
        vx: r1(h.vx),
        vy: r1(h.vy),
        r: h.r,
        typeIdx: h.typeIdx,
        age: Math.round(h.age * 100) / 100,
        bounced: h.bounced,
        side: h.side,
      })),
      carrot: st.carrot
        ? { x: r1(st.carrot.x), y: r1(st.carrot.y), pulse: r1(st.carrot.pulse) }
        : null,
    };
  }

  function smoothRemotePlayer(dt) {
    if (!state || remoteBuffer.length === 0 || mode !== 'coop') return;
    const remoteIdx = isAuthority() ? 1 : 0;
    const rp = state.players[remoteIdx];
    if (!rp || rp.trapped) return;

    // Entity interpolation: render smoothly behind latest sample (zero overshoot / rubber-banding)
    const interpDelay = net.isP2PActive() ? 45 : 95;
    const renderT = performance.now() - interpDelay;

    let targetX, targetY;
    const last = remoteBuffer[remoteBuffer.length - 1];
    if (remoteBuffer.length === 1 || renderT >= last.t) {
      targetX = last.x;
      targetY = last.y;
    } else if (renderT <= remoteBuffer[0].t) {
      targetX = remoteBuffer[0].x;
      targetY = remoteBuffer[0].y;
    } else {
      let a = remoteBuffer[0];
      let b = last;
      for (let i = 0; i < remoteBuffer.length - 1; i++) {
        if (remoteBuffer[i].t <= renderT && remoteBuffer[i + 1].t >= renderT) {
          a = remoteBuffer[i];
          b = remoteBuffer[i + 1];
          break;
        }
      }
      const span = Math.max(1, b.t - a.t);
      const u = clamp((renderT - a.t) / span, 0, 1);
      targetX = a.x + (b.x - a.x) * u;
      targetY = a.y + (b.y - a.y) * u;
    }

    const dist = Math.hypot(targetX - rp.x, targetY - rp.y);
    if (dist > 170) {
      rp.x = targetX;
      rp.y = targetY;
    } else {
      const alpha = 1 - Math.exp(-22 * dt);
      rp.x += (targetX - rp.x) * alpha;
      rp.y += (targetY - rp.y) * alpha;
    }
  }

  function stepGuestVisuals(dt) {
    if (!state || state.ended) return;
    state.elapsed += dt;
    if (state.carrot) state.carrot.pulse += dt * 5;

    state.players.forEach((p) => {
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    });

    // Locally animate the red rescue progress ring at 60fps so it never skips or flickers
    if (mode === 'coop' && state.players.length === 2) {
      const [p1, p2] = state.players;
      const dist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      const RESCUE_DIST = BUNNY_R * 2.55;
      if (p1.trapped && !p2.trapped) {
        p1.rescueProg = dist < RESCUE_DIST
          ? Math.min(0.98, p1.rescueProg + dt / 0.55)
          : Math.max(0, p1.rescueProg - dt * 0.8);
      } else if (p2.trapped && !p1.trapped) {
        p2.rescueProg = dist < RESCUE_DIST
          ? Math.min(0.98, p2.rescueProg + dt / 0.55)
          : Math.max(0, p2.rescueProg - dt * 0.8);
      }
    }

    for (let i = state.warnings.length - 1; i >= 0; i--) {
      state.warnings[i].timer -= dt;
      if (state.warnings[i].timer <= 0) {
        state.warnings.splice(i, 1);
      }
    }

    for (let i = state.hazards.length - 1; i >= 0; i--) {
      const h = state.hazards[i];
      const def = HAZARD_TYPES[h.typeIdx];
      h.age += dt;
      h.x += h.vx * dt;
      h.y += h.vy * dt;

      if (def.wave > 0) {
        if (h.side === 0 || h.side === 1) {
          h.y += Math.sin(h.age * 5.2) * def.wave * dt * 2.2;
        } else {
          h.x += Math.sin(h.age * 5.2) * def.wave * dt * 2.2;
        }
      }

      if (def.bounce && !h.bounced && h.age > 0.35) {
        if ((h.x < h.r && h.vx < 0) || (h.x > ARENA_W - h.r && h.vx > 0)) {
          h.vx *= -1;
          h.bounced = true;
        } else if ((h.y < h.r && h.vy < 0) || (h.y > ARENA_H - h.r && h.vy > 0)) {
          h.vy *= -1;
          h.bounced = true;
        }
      }

      if (h.x < -70 || h.x > ARENA_W + 70 || h.y < -70 || h.y > ARENA_H + 70) {
        state.hazards.splice(i, 1);
      }
    }
  }

  // Input state
  const keys = new Set();
  let pointerActive = false;
  let lastPointerX = 0;
  let lastPointerY = 0;

  function isAuthority() {
    return !net.isConnected() || net.isHost();
  }

  function myPlayerIdx() {
    return (mode === 'coop' && net.role === 'guest') ? 1 : 0;
  }

  function renderModeSelector() {
    const conn = net.isConnected();
    if (!conn && mode !== 'solo') mode = 'solo';

    const opts = [
      { id: 'solo', label: '🐰 1 Người', sub: '3 tim • Né càng lâu càng tốt', enabled: true },
      { id: 'coop', label: '💕 2P Co-op Cứu Bồ', sub: 'Ôm lau khô cứu nhau!', enabled: conn },
    ];

    modePills.innerHTML = '';
    opts.forEach((o) => {
      const b = document.createElement('button');
      b.className = `mode-chip ${mode === o.id ? 'active' : ''}`;
      b.disabled = !o.enabled;
      b.innerHTML = `<span>${o.label}</span><small>${o.enabled ? o.sub : 'Cần kết nối 2 máy'}</small>`;
      b.addEventListener('click', () => {
        if (!o.enabled) return;
        sound.pop();
        mode = o.id;
        renderModeSelector();
        if (net.isConnected()) net.send('be:mode', { mode });
      });
      modePills.appendChild(b);
    });

    btnStart.textContent = (conn && !net.isHost())
      ? '⏳ Báo chủ phòng sẵn sàng!'
      : '▶ Chạy trốn ngay!';
  }

  function createInitialState() {
    const players = [
      { x: mode === 'coop' ? ARENA_W * 0.34 : ARENA_W * 0.5, y: ARENA_H * 0.55, trapped: false, invuln: 1.0, rescueProg: 0, vx: 0, vy: 0 },
    ];
    if (mode === 'coop') {
      players.push({ x: ARENA_W * 0.66, y: ARENA_H * 0.55, trapped: false, invuln: 1.0, rescueProg: 0, vx: 0, vy: 0 });
    }
    return {
      mode,
      elapsed: 0,
      score: 0,
      carrotsEaten: 0,
      rescues: 0,
      lives: 3, // used in solo mode
      players,
      warnings: [], // { id, x, y, side, timer, typeIdx }
      hazards: [],  // { x, y, vx, vy, r, typeIdx, age, bounced }
      carrot: spawnCarrotObj(),
      spawnTimer: 0.7,
      nextId: 1,
      ended: false,
    };
  }

  function spawnCarrotObj() {
    return {
      x: 50 + Math.random() * (ARENA_W - 100),
      y: 60 + Math.random() * (ARENA_H - 120),
      pulse: 0,
    };
  }

  function addParticles(x, y, color, count = 10, emoji = null) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 45 + Math.random() * 90;
      particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.55 + Math.random() * 0.25,
        maxLife: 0.8,
        r: 4 + Math.random() * 4,
        color,
        emoji,
      });
    }
  }

  function addFloatText(x, y, text, color = '#e25380') {
    floatTexts.push({ x, y, text, color, life: 0.9 });
  }

  function startGame(fromRemote = false, remoteInit = null) {
    sound.boing();
    ovStats.classList.add('hidden');
    overlay.classList.add('hidden');
    particles = [];
    floatTexts = [];
    syncAccum = 0;
    hostPosAccum = 0;
    guestSendAccum = 0;
    lastSentHostX = null;
    lastSentHostY = null;
    lastSentGuestX = null;
    lastSentGuestY = null;
    prevLocalX = null;
    prevLocalY = null;
    remoteBuffer = [];
    if (endRetryTimer) {
      clearTimeout(endRetryTimer);
      endRetryTimer = null;
    }

    if (fromRemote && remoteInit) {
      mode = remoteInit.mode;
      state = remoteInit;
      state.ended = false;
      if (state.players[0]) {
        pushRemoteSample(state.players[0].x, state.players[0].y);
      }
    } else {
      state = createInitialState();
      if (state.players[1]) {
        pushRemoteSample(state.players[1].x, state.players[1].y);
      }
      if (net.isConnected()) net.sendReliable('be:start', buildCompactSnap(state));
    }

    running = true;
    lastTs = performance.now();
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
  }

  function spawnWarning() {
    // 4 sides: 0=left, 1=right, 2=top, 3=bottom
    const side = Math.floor(Math.random() * 4);
    const typeIdx = Math.floor(Math.random() * HAZARD_TYPES.length);
    let x = 0, y = 0;
    const pad = 32;
    if (side === 0) { x = 14; y = pad + Math.random() * (ARENA_H - pad * 2); }
    else if (side === 1) { x = ARENA_W - 14; y = pad + Math.random() * (ARENA_H - pad * 2); }
    else if (side === 2) { x = pad + Math.random() * (ARENA_W - pad * 2); y = 14; }
    else { x = pad + Math.random() * (ARENA_W - pad * 2); y = ARENA_H - 14; }

    const w = {
      id: state.nextId++,
      x, y, side, typeIdx,
      timer: 0.58,
    };
    state.warnings.push(w);
    if (net.isConnected()) {
      net.sendFast('be:warn', {
        id: w.id, x: r1(w.x), y: r1(w.y), side: w.side, typeIdx: w.typeIdx, timer: 0.58,
      });
    }
  }

  function promoteWarningToHazard(w) {
    const def = HAZARD_TYPES[w.typeIdx];
    // Speed scales gently over time
    const diffMul = 1 + Math.min(state.elapsed / 55, 0.9);
    const spd = def.speed * diffMul;
    const spread = (Math.random() - 0.5) * 0.32;

    let vx = 0, vy = 0, x = w.x, y = w.y;
    if (w.side === 0) { x = -def.r; vx = spd; vy = spd * spread; }
    else if (w.side === 1) { x = ARENA_W + def.r; vx = -spd; vy = spd * spread; }
    else if (w.side === 2) { y = -def.r; vy = spd; vx = spd * spread; }
    else { y = ARENA_H + def.r; vy = -spd; vx = spd * spread; }

    const h = {
      id: state.nextId++,
      x, y, vx, vy,
      r: def.r,
      typeIdx: w.typeIdx,
      age: 0,
      bounced: false,
      side: w.side,
    };
    state.hazards.push(h);
    if (net.isConnected()) {
      net.sendFast('be:haz', {
        id: h.id, wid: w.id, x: r1(h.x), y: r1(h.y), vx: r1(h.vx), vy: r1(h.vy),
        r: h.r, typeIdx: h.typeIdx, side: h.side,
      });
    }
  }

  function applyLocalKeyboard(dt) {
    const p = state.players[myPlayerIdx()];
    if (!p || p.trapped) return;
    let dx = 0, dy = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) dx -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) dx += 1;
    if (keys.has('ArrowUp') || keys.has('KeyW')) dy -= 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) dy += 1;
    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      const speed = 250;
      p.x = clamp(p.x + (dx / len) * speed * dt, BUNNY_R + 4, ARENA_W - BUNNY_R - 4);
      p.y = clamp(p.y + (dy / len) * speed * dt, BUNNY_R + 4, ARENA_H - BUNNY_R - 4);
    }
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function updateAuthority(dt) {
    state.elapsed += dt;
    state.score += dt * 10;

    // Update invulnerability timers
    state.players.forEach((p) => {
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    });

    // Spawn obstacles from 4 sides
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnWarning();
      // Occasional double-spawn after 15s
      if (state.elapsed > 15 && Math.random() < 0.35) spawnWarning();
      const baseInterval = Math.max(0.36, 1.05 - state.elapsed * 0.013);
      state.spawnTimer = baseInterval * (0.8 + Math.random() * 0.4);
    }

    // Update warnings
    for (let i = state.warnings.length - 1; i >= 0; i--) {
      const w = state.warnings[i];
      w.timer -= dt;
      if (w.timer <= 0) {
        promoteWarningToHazard(w);
        state.warnings.splice(i, 1);
      }
    }

    // Update hazards
    for (let i = state.hazards.length - 1; i >= 0; i--) {
      const h = state.hazards[i];
      const def = HAZARD_TYPES[h.typeIdx];
      h.age += dt;
      h.x += h.vx * dt;
      h.y += h.vy * dt;

      // Bubble wavy drift perpendicular to travel
      if (def.wave > 0) {
        if (h.side === 0 || h.side === 1) {
          h.y += Math.sin(h.age * 5.2) * def.wave * dt * 2.2;
        } else {
          h.x += Math.sin(h.age * 5.2) * def.wave * dt * 2.2;
        }
      }

      // Soap bounces once off walls!
      if (def.bounce && !h.bounced && h.age > 0.35) {
        if ((h.x < h.r && h.vx < 0) || (h.x > ARENA_W - h.r && h.vx > 0)) {
          h.vx *= -1;
          h.bounced = true;
        } else if ((h.y < h.r && h.vy < 0) || (h.y > ARENA_H - h.r && h.vy > 0)) {
          h.vy *= -1;
          h.bounced = true;
        }
      }

      // Remove off-screen
      if (h.x < -60 || h.x > ARENA_W + 60 || h.y < -60 || h.y > ARENA_H + 60) {
        state.hazards.splice(i, 1);
        continue;
      }

      // Collide with players
      for (let pi = 0; pi < state.players.length; pi++) {
        const p = state.players[pi];
        if (p.trapped || p.invuln > 0) continue;
        const dist = Math.hypot(p.x - h.x, p.y - h.y);
        if (dist < BUNNY_R + h.r - 7) {
          // Hit!
          sound.splash();
          addParticles(p.x, p.y, '#7cc4ff', 12);
          state.hazards.splice(i, 1);

          if (mode === 'solo') {
            state.lives--;
            p.invuln = 1.65;
            addFloatText(p.x, p.y - 24, '🫧 ƯỚT RỒI!', '#ff5c6c');
            if (state.lives <= 0) {
              finishGame();
              return;
            }
          } else {
            p.trapped = true;
            p.rescueProg = 0;
            addFloatText(p.x, p.y - 28, '🫧 CỨU NGỌC VỚI!', '#489ce3');
            if (state.players.every((pl) => pl.trapped)) {
              finishGame();
              return;
            }
            if (net.isConnected()) net.sendReliable('be:snap', buildCompactSnap(state));
          }
          break;
        }
      }
    }

    // Carrot pickup
    if (state.carrot) {
      state.carrot.pulse += dt * 5;
      for (const p of state.players) {
        if (p.trapped) continue;
        if (Math.hypot(p.x - state.carrot.x, p.y - state.carrot.y) < BUNNY_R + 18) {
          sound.munch();
          state.score += 50;
          state.carrotsEaten++;
          addParticles(state.carrot.x, state.carrot.y, '#ff944d', 10);
          addFloatText(state.carrot.x, state.carrot.y - 16, '+50 🥕', '#df6d22');
          state.carrot = spawnCarrotObj();
          if (net.isConnected()) net.sendReliable('be:snap', buildCompactSnap(state));
          break;
        }
      }
    }

    // Co-op Rescue Hug Mechanic!
    if (mode === 'coop' && state.players.length === 2) {
      const [p1, p2] = state.players;
      const dist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      const RESCUE_DIST = BUNNY_R * 2.55;

      if (p1.trapped && !p2.trapped) {
        if (dist < RESCUE_DIST) {
          p1.rescueProg += dt / 0.55;
          if (p1.rescueProg >= 1) {
            p1.trapped = false;
            p1.rescueProg = 0;
            p1.invuln = 2.0;
            state.rescues++;
            state.score += 80;
            sound.rescue();
            addParticles(p1.x, p1.y, '#ff7aa2', 14, '💕');
            addFloatText(p1.x, p1.y - 30, '💕 ĐÃ LAU KHÔ! +80', '#e25380');
            if (net.isConnected()) net.sendReliable('be:snap', buildCompactSnap(state));
          }
        } else {
          p1.rescueProg = Math.max(0, p1.rescueProg - dt * 0.8);
        }
      } else if (p2.trapped && !p1.trapped) {
        if (dist < RESCUE_DIST) {
          p2.rescueProg += dt / 0.55;
          if (p2.rescueProg >= 1) {
            p2.trapped = false;
            p2.rescueProg = 0;
            p2.invuln = 2.0;
            state.rescues++;
            state.score += 80;
            sound.rescue();
            addParticles(p2.x, p2.y, '#ff7aa2', 14, '💕');
            addFloatText(p2.x, p2.y - 30, '💕 ĐÃ LAU KHÔ! +80', '#e25380');
            if (net.isConnected()) net.sendReliable('be:snap', buildCompactSnap(state));
          }
        } else {
          p2.rescueProg = Math.max(0, p2.rescueProg - dt * 0.8);
        }
      }
    }

    // Stream tiny P1 position packet via fast channel (P2P ~25Hz or MQTT ~14Hz)
    if (net.isConnected() && state.players[0]) {
      hostPosAccum += dt;
      const p1 = state.players[0];
      const rescuing = p1.rescueProg > 0 || (state.players[1]?.rescueProg || 0) > 0;
      const moved = rescuing || lastSentHostX === null || Math.hypot(p1.x - lastSentHostX, p1.y - lastSentHostY) >= 0.8;
      const posInterval = moved ? (net.isP2PActive() ? 0.04 : 0.07) : 0.25;
      if (hostPosAccum >= posInterval) {
        hostPosAccum = 0;
        lastSentHostX = p1.x;
        lastSentHostY = p1.y;
        net.sendFast('be:p1', {
          x: r1(p1.x),
          y: r1(p1.y),
          vx: r1(p1.vx || 0),
          vy: r1(p1.vy || 0),
          rp1: Math.round(p1.rescueProg * 100) / 100,
          rp2: state.players[1] ? Math.round(state.players[1].rescueProg * 100) / 100 : 0,
        });
      }

      // Lightweight authoritative reconciliation only at 2Hz (prevents broker throttling)
      syncAccum += dt;
      if (syncAccum >= 0.5) {
        syncAccum = 0;
        net.sendFast('be:snap', buildCompactSnap(state));
      }
    }
  }

  function finishGame() {
    if (!state || state.ended) return;
    state.ended = true;
    running = false;
    cancelAnimationFrame(rafId);

    if (net.isConnected() && isAuthority()) {
      const endSnap = buildCompactSnap(state);
      endSnap.ended = true;
      net.sendReliable('be:end', endSnap);
      if (endRetryTimer) clearTimeout(endRetryTimer);
      endRetryTimer = setTimeout(() => {
        if (state && state.ended && net.isConnected()) {
          net.sendReliable('be:end', endSnap);
        }
      }, 450);
    }
    showResult();
  }

  function handleRemoteEnd(finalSnap) {
    if (!finalSnap) return;
    if (!running && state?.ended) return;
    state = finalSnap;
    state.ended = true;
    running = false;
    cancelAnimationFrame(rafId);
    showResult();
  }

  function showResult() {
    const finalScore = Math.floor(state.score);
    saveBest(finalScore, `${finalScore}đ (${state.elapsed.toFixed(1)}s)`);

    if (state.elapsed >= 25) {
      sound.win();
      if (isAuthority()) awardSessionPoint(mode === 'coop' ? 'both' : 'p1');
    } else {
      sound.caught();
    }

    ovPhoto.src = photos.getRandom('medium').src;
    ovTitle.textContent = mode === 'coop' ? '🫧 Cả Hai Bé Ngọc Đều Ướt Nhẹp!' : '🫧 Ngọc Bị Lôi Đi Tắm Rồi!';
    ovDesc.textContent = state.elapsed >= 35
      ? 'Đỉnh quá! Bé Ngọc lạng lách đánh võng như siêu sao thoát bồn tắm! 🏆'
      : 'Ái chà bọt xà phòng nhiều quá! Chạy lại ván nữa phá kỷ lục nhé 🐰';

    ovStats.classList.remove('hidden');
    ovStats.innerHTML = `
      <div class="stat-box"><span>Điểm số</span><strong>${finalScore}</strong></div>
      <div class="stat-box"><span>Sống sót</span><strong>${state.elapsed.toFixed(1)}s</strong></div>
      <div class="stat-box"><span>${mode === 'coop' ? 'Số lần cứu' : 'Cà rốt ăn'}</span><strong>${mode === 'coop' ? state.rescues : state.carrotsEaten}</strong></div>
    `;

    renderModeSelector();
    overlay.classList.remove('hidden');
  }

  function drawBunny(p, idx) {
    g.save();
    g.translate(p.x, p.y);

    // Invulnerability blink
    if (p.invuln > 0 && Math.floor(p.invuln * 14) % 2 === 0) {
      g.globalAlpha = 0.55;
    }

    // Shiver if trapped
    if (p.trapped) {
      g.translate(Math.sin(performance.now() * 0.04) * 2.5, 0);
    }

    const r = BUNNY_R;
    const earWobble = Math.sin(performance.now() * 0.008 + idx * 2) * 0.08;

    // Cute white bunny ears behind head
    const earStroke = idx === 0 ? '#ff7aa2' : '#489ce3';
    [-1, 1].forEach((dir) => {
      g.save();
      g.translate(dir * 10, -r + 2);
      g.rotate(dir * (0.24 + earWobble));
      g.fillStyle = '#ffffff';
      g.strokeStyle = earStroke;
      g.lineWidth = 2.5;
      g.beginPath();
      g.ellipse(0, -10, 6.5, 14, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();

      g.fillStyle = '#ffc3d7';
      g.beginPath();
      g.ellipse(0, -10, 3.3, 9, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    });

    // Drop shadow
    g.fillStyle = 'rgba(74, 55, 59, 0.14)';
    g.beginPath();
    g.ellipse(0, r + 3, r * 0.8, 6, 0, 0, Math.PI * 2);
    g.fill();

    // Clipped real photo of Ngọc!
    const img = idx === 0 ? img1 : img2;
    g.save();
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.clip();
    if (img) {
      g.drawImage(img, -r, -r, r * 2, r * 2);
    } else {
      g.fillStyle = '#fff';
      g.fillRect(-r, -r, r * 2, r * 2);
    }
    g.restore();

    // Ring border
    g.strokeStyle = idx === 0 ? '#ff7aa2' : '#489ce3';
    g.lineWidth = 3.5;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.stroke();

    // Cute accessory badge
    g.font = '15px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(idx === 0 ? '🎀' : '🧣', 0, r - 2);

    // Trapped inside giant soap bubble!
    if (p.trapped) {
      const pulse = 1 + Math.sin(performance.now() * 0.008) * 0.06;
      g.fillStyle = 'rgba(130, 212, 255, 0.42)';
      g.strokeStyle = '#489ce3';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(0, 0, (r + 11) * pulse, 0, Math.PI * 2);
      g.fill();
      g.stroke();

      // Bubble shine
      g.fillStyle = 'rgba(255,255,255,0.75)';
      g.beginPath();
      g.ellipse(-11, -13, 6, 3.5, -0.6, 0, Math.PI * 2);
      g.fill();

      // Rescue progress arc
      if (p.rescueProg > 0) {
        g.strokeStyle = '#ff5d8f';
        g.lineWidth = 5;
        g.beginPath();
        g.arc(0, 0, r + 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.rescueProg);
        g.stroke();
      }

      // Label
      g.fillStyle = '#ffffff';
      g.font = '900 11px Nunito, sans-serif';
      g.fillText('💕 Ôm cứu!', 0, -r - 18);
    }

    g.restore();
  }

  function renderFrame(dt) {
    const rect = wrap.getBoundingClientRect();
    g.clearRect(0, 0, rect.width, rect.height);

    g.save();
    g.translate(offsetX, offsetY);
    g.scale(scale, scale);

    // Cute bathroom/garden pastel tile floor
    g.fillStyle = '#eef9ff';
    g.fillRect(0, 0, ARENA_W, ARENA_H);

    const tileSize = 40;
    g.fillStyle = '#e0f3ff';
    for (let r = 0; r < ARENA_H / tileSize; r++) {
      for (let c = 0; c < ARENA_W / tileSize; c++) {
        if ((r + c) % 2 === 0) {
          g.fillRect(c * tileSize, r * tileSize, tileSize, tileSize);
        }
      }
    }

    // Arena inner border
    g.strokeStyle = '#a8dbf7';
    g.lineWidth = 4;
    g.strokeRect(2, 2, ARENA_W - 4, ARENA_H - 4);

    if (state) {
      // Carrot collectible
      if (state.carrot) {
        const c = state.carrot;
        const bob = Math.sin(c.pulse) * 3.5;
        g.fillStyle = 'rgba(255, 195, 110, 0.35)';
        g.beginPath();
        g.arc(c.x, c.y, 20 + Math.sin(c.pulse) * 2, 0, Math.PI * 2);
        g.fill();
        g.font = '26px sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('🥕', c.x, c.y + bob);
      }

      // Edge Warnings (!)
      state.warnings.forEach((w) => {
        const blink = 0.5 + 0.5 * Math.sin(performance.now() * 0.025);
        g.save();
        g.fillStyle = `rgba(255, 92, 108, ${0.35 + blink * 0.55})`;
        g.beginPath();
        g.arc(w.x, w.y, 13, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#fff';
        g.font = '900 15px Nunito, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('!', w.x, w.y + 1);
        g.restore();
      });

      // Hazards
      state.hazards.forEach((h) => {
        const def = HAZARD_TYPES[h.typeIdx];
        g.save();
        g.translate(h.x, h.y);
        g.fillStyle = def.bg;
        g.beginPath();
        g.arc(0, 0, h.r, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.85)';
        g.lineWidth = 2;
        g.stroke();

        g.font = `${Math.round(h.r * 1.45)}px sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(def.emoji, 0, 1);
        g.restore();
      });

      // Players
      state.players.forEach((p, idx) => drawBunny(p, idx));

      // HUD updates
      hudTime.textContent = `⏱️ ${state.elapsed.toFixed(1)}s`;
      hudScore.textContent = `🥕 ${Math.floor(state.score)} điểm`;
      if (mode === 'solo') {
        hudStatus.textContent = '❤️'.repeat(state.lives) + '🤍'.repeat(Math.max(0, 3 - state.lives));
      } else {
        const trappedCount = state.players.filter((p) => p.trapped).length;
        hudStatus.textContent = trappedCount === 0
          ? '💕 Cả hai đều khô ráo!'
          : '🫧 Mau lại ôm cứu bồ!';
      }
    }

    // Particles & Floating Texts
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      if (pt.life <= 0) { particles.splice(i, 1); continue; }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      g.save();
      g.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      if (pt.emoji) {
        g.font = '16px sans-serif';
        g.textAlign = 'center';
        g.fillText(pt.emoji, pt.x, pt.y);
      } else {
        g.fillStyle = pt.color;
        g.beginPath();
        g.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }

    for (let i = floatTexts.length - 1; i >= 0; i--) {
      const ft = floatTexts[i];
      ft.life -= dt;
      ft.y -= 28 * dt;
      if (ft.life <= 0) { floatTexts.splice(i, 1); continue; }
      g.save();
      g.globalAlpha = Math.min(1, ft.life * 1.4);
      g.font = '900 14px Nunito, sans-serif';
      g.textAlign = 'center';
      g.fillStyle = '#fff';
      g.lineWidth = 4;
      g.strokeStyle = '#fff';
      g.strokeText(ft.text, ft.x, ft.y);
      g.fillStyle = ft.color;
      g.fillText(ft.text, ft.x, ft.y);
      g.restore();
    }

    g.restore();
  }

  function loop(ts) {
    if (!running) return;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    applyLocalKeyboard(dt);

    // Estimate local player velocity for smooth dead-reckoning on the other device
    if (state) {
      const me = state.players[myPlayerIdx()];
      if (me) {
        if (prevLocalX !== null && dt > 0.001) {
          const instVx = (me.x - prevLocalX) / dt;
          const instVy = (me.y - prevLocalY) / dt;
          me.vx = (me.vx || 0) * 0.45 + instVx * 0.55;
          me.vy = (me.vy || 0) * 0.45 + instVy * 0.55;
        }
        prevLocalX = me.x;
        prevLocalY = me.y;
      }
    }

    if (isAuthority()) {
      smoothRemotePlayer(dt);
      updateAuthority(dt);
    } else if (state) {
      stepGuestVisuals(dt);
      smoothRemotePlayer(dt);

      // Guest sends its own tiny position packet via fast channel (P2P ~25Hz or MQTT ~14Hz)
      guestSendAccum += dt;
      const me = state.players[1];
      if (me && !me.trapped) {
        const moved = lastSentGuestX === null || Math.hypot(me.x - lastSentGuestX, me.y - lastSentGuestY) >= 0.8;
        const interval = moved ? (net.isP2PActive() ? 0.04 : 0.07) : 0.25;
        if (guestSendAccum >= interval) {
          guestSendAccum = 0;
          lastSentGuestX = me.x;
          lastSentGuestY = me.y;
          net.sendFast('be:pos', {
            x: r1(me.x),
            y: r1(me.y),
            vx: r1(me.vx || 0),
            vy: r1(me.vy || 0),
          });
        }
      }
    }

    renderFrame(dt);
    if (running) rafId = requestAnimationFrame(loop);
  }

  // Smooth relative touch/mouse drag anywhere on arena (thumb never covers Ngọc!)
  canvas.addEventListener('pointerdown', (e) => {
    if (!running || !state) return;
    e.preventDefault();
    pointerActive = true;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    canvas.setPointerCapture?.(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!pointerActive || !running || !state) return;
    e.preventDefault();
    const p = state.players[myPlayerIdx()];
    if (!p || p.trapped) {
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      return;
    }
    const dx = ((e.clientX - lastPointerX) / scale) * 1.25;
    const dy = ((e.clientY - lastPointerY) / scale) * 1.25;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;

    p.x = clamp(p.x + dx, BUNNY_R + 4, ARENA_W - BUNNY_R - 4);
    p.y = clamp(p.y + dy, BUNNY_R + 4, ARENA_H - BUNNY_R - 4);
  });

  const endPointer = () => { pointerActive = false; };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  const onKeyDown = (e) => keys.add(e.code);
  const onKeyUp = (e) => keys.delete(e.code);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  btnStart.addEventListener('click', () => {
    if (net.isConnected() && !net.isHost()) {
      net.send('be:request_start', {});
      showToast('Đã báo chủ phòng sẵn sàng chạy trốn! 🫧');
      return;
    }
    startGame(false);
  });

  renderModeSelector();
  renderFrame(0.016);

  return {
    onNetMessage(msg) {
      if (msg.type === 'be:mode') {
        mode = msg.payload.mode;
        renderModeSelector();
      } else if (msg.type === 'be:request_start' && net.isHost() && !running) {
        startGame(false);
      } else if (msg.type === 'be:start') {
        startGame(true, msg.payload);
      } else if (msg.type === 'be:pos' && isAuthority() && state && state.players[1]) {
        if (!state.players[1].trapped) {
          pushRemoteSample(msg.payload.x, msg.payload.y);
        }
      } else if (msg.type === 'be:p1' && !isAuthority() && state && state.players[0]) {
        if (!state.players[0].trapped) {
          pushRemoteSample(msg.payload.x, msg.payload.y);
        }
        if (typeof msg.payload.rp1 === 'number' && Math.abs(state.players[0].rescueProg - msg.payload.rp1) > 0.28) {
          state.players[0].rescueProg = msg.payload.rp1;
        }
        if (typeof msg.payload.rp2 === 'number' && state.players[1] && Math.abs(state.players[1].rescueProg - msg.payload.rp2) > 0.28) {
          state.players[1].rescueProg = msg.payload.rp2;
        }
      } else if (msg.type === 'be:warn' && !isAuthority() && state && !state.ended) {
        if (!state.warnings.some((w) => w.id === msg.payload.id)) {
          state.warnings.push({ ...msg.payload });
        }
      } else if (msg.type === 'be:haz' && !isAuthority() && state && !state.ended) {
        if (msg.payload.wid) {
          state.warnings = state.warnings.filter((w) => w.id !== msg.payload.wid);
        }
        if (!state.hazards.some((h) => h.id === msg.payload.id)) {
          state.hazards.push({
            id: msg.payload.id,
            x: msg.payload.x,
            y: msg.payload.y,
            vx: msg.payload.vx,
            vy: msg.payload.vy,
            r: msg.payload.r,
            typeIdx: msg.payload.typeIdx,
            age: 0,
            bounced: false,
            side: msg.payload.side,
          });
        }
      } else if (msg.type === 'be:snap' && !isAuthority() && state) {
        const snap = msg.payload;
        if (snap.ended) {
          handleRemoteEnd(snap);
          return;
        }
        const myLocal = state.players[1];
        const hostLocal = state.players[0];
        const prevTrapped = myLocal?.trapped;
        const prevHostTrapped = hostLocal?.trapped;
        const prevRescues = state.rescues;
        const prevCarrots = state.carrotsEaten;
        const prevHazardsById = new Map(state.hazards.map((h) => [h.id, h]));

        // Update host bunny sample buffer for smooth entity interpolation instead of snapping
        if (snap.players[0]) {
          pushRemoteSample(snap.players[0].x, snap.players[0].y);
          if (hostLocal && !snap.players[0].trapped) {
            snap.players[0].x = hostLocal.x;
            snap.players[0].y = hostLocal.y;
          }
          if (hostLocal && snap.players[0].trapped && Math.abs(hostLocal.rescueProg - snap.players[0].rescueProg) < 0.35) {
            snap.players[0].rescueProg = hostLocal.rescueProg;
          }
        }
        if (myLocal && snap.players[1] && snap.players[1].trapped && Math.abs(myLocal.rescueProg - snap.players[1].rescueProg) < 0.35) {
          snap.players[1].rescueProg = myLocal.rescueProg;
        }

        // Smoothly blend existing hazards toward authoritative snapshot to eliminate micro-stutter
        if (Array.isArray(snap.hazards)) {
          snap.hazards.forEach((h) => {
            const prev = prevHazardsById.get(h.id);
            if (prev && Math.hypot(h.x - prev.x, h.y - prev.y) < 55) {
              h.x = prev.x + (h.x - prev.x) * 0.4;
              h.y = prev.y + (h.y - prev.y) * 0.4;
            }
          });
        }

        state = snap;
        if (myLocal && state.players[1] && !state.players[1].trapped) {
          state.players[1].x = myLocal.x;
          state.players[1].y = myLocal.y;
          state.players[1].vx = myLocal.vx;
          state.players[1].vy = myLocal.vy;
        }
        if ((!prevTrapped && state.players[1]?.trapped) || (!prevHostTrapped && state.players[0]?.trapped)) {
          sound.splash();
        }
        if (state.rescues > prevRescues) sound.rescue();
        if (state.carrotsEaten > prevCarrots) sound.munch();
      } else if (msg.type === 'be:end' && !isAuthority()) {
        handleRemoteEnd(msg.payload);
      }
    },
    destroy() {
      running = false;
      if (endRetryTimer) {
        clearTimeout(endRetryTimer);
        endRetryTimer = null;
      }
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    },
  };
}
