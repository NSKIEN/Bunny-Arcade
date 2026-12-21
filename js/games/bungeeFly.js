// Game 8: 🎀 Thỏ Đu Dây (Pico Park–style Infinite Tethered 2D Bunny Platformer!)
// Features: Infinite procedural terrain (hills, slopes, pits, wooden bridges, moving clouds),
// 2P tethered ribbon rope (Anchor to rescue partner from pits OR get dragged in together!),
// Pico Park head-boost stacking, key + goal door, and 1P rope-hook mode!

const VIEW_W = 540;
const VIEW_H = 360;
const GRAVITY = 940;
const MOVE_SPD = 195;
const JUMP_VY = -410;
const BUNNY_W = 28;
const BUNNY_H = 30;
const MAX_ROPE = 128;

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

function generateStage(stageNum, baseSeed) {
  const rng = mulberry32((baseSeed ^ (stageNum * 2654435761)) >>> 0);
  const plats = [];   // { x, y, w, h, kind: 'grass'|'bridge'|'stone'|'cloud', moveAxis?, moveAmp?, moveSpd?, baseX?, baseY? }
  const hooks = [];   // { x, y } overhead carrot rope hooks for 1P & fun 2P swings
  const carrots = []; // { id, x, y, taken }
  let nextCarrotId = 1;

  // Start safe grassy meadow
  plats.push({ x: 0, y: 270, w: 220, h: 120, kind: 'grass' });
  let curX = 220;
  let curY = 270;

  const segCount = 4 + Math.min(stageNum, 6);
  let checkpoint = { x: 110, y: 235, reached: false };
  let keyPos = null;

  for (let s = 0; s < segCount; s++) {
    const pick = Math.floor(rng() * 5);

    if (pick === 0) {
      // Stepping hills / sloped stairs up or down
      const steps = 2 + Math.floor(rng() * 2);
      const dir = curY < 175 ? 1 : (curY > 265 ? -1 : (rng() < 0.5 ? -1 : 1));
      for (let k = 0; k < steps; k++) {
        curX += 24 + Math.floor(rng() * 28);
        curY = Math.max(135, Math.min(285, curY + dir * (28 + Math.floor(rng() * 18))));
        const w = 95 + Math.floor(rng() * 55);
        plats.push({ x: curX, y: curY, w, h: 420 - curY, kind: 'grass' });
        carrots.push({ id: nextCarrotId++, x: curX + w / 2, y: curY - 30, taken: false });
        curX += w;
      }
    } else if (pick === 1) {
      // Deep pit with narrow wooden plank bridge + gap
      const gap1 = 56 + Math.floor(rng() * 26);
      curX += gap1;
      const bw = 115 + Math.floor(rng() * 45);
      plats.push({ x: curX, y: curY + 4, w: bw, h: 16, kind: 'bridge' });
      carrots.push({ id: nextCarrotId++, x: curX + bw / 2, y: curY - 34, taken: false });
      curX += bw + 56 + Math.floor(rng() * 24);
      const landW = 110 + Math.floor(rng() * 40);
      plats.push({ x: curX, y: curY, w: landW, h: 420 - curY, kind: 'grass' });
      curX += landW;
    } else if (pick === 2) {
      // High stone platform (great for Pico Park head-boost or step jump!)
      curX += 20;
      const lowW = 90;
      plats.push({ x: curX, y: curY, w: lowW, h: 420 - curY, kind: 'grass' });
      const highY = Math.max(125, curY - 72);
      const highW = 120 + Math.floor(rng() * 40);
      // Small helper step stone so solo is always 100% fair while 2P can head-boost too!
      plats.push({ x: curX + 42, y: curY - 36, w: 38, h: 14, kind: 'stone' });
      plats.push({ x: curX + lowW - 6, y: highY, w: highW, h: 420 - highY, kind: 'stone' });
      carrots.push({ id: nextCarrotId++, x: curX + lowW + highW / 2, y: highY - 30, taken: false });
      curX += lowW - 6 + highW;
      curY = highY;
    } else if (pick === 3) {
      // Moving pastel cloud platform across a pit!
      const pitStart = curX + 45;
      const cloudW = 86;
      const cloudY = Math.max(150, Math.min(265, curY - 10));
      plats.push({
        x: pitStart + 55,
        y: cloudY,
        baseX: pitStart + 55,
        baseY: cloudY,
        w: cloudW,
        h: 18,
        kind: 'cloud',
        moveAxis: rng() < 0.65 ? 'x' : 'y',
        moveAmp: 46,
        moveSpd: 1.35 + rng() * 0.45,
      });
      carrots.push({ id: nextCarrotId++, x: pitStart + 95, y: cloudY - 46, taken: false });
      curX = pitStart + 210;
      const landW = 115;
      plats.push({ x: curX, y: curY, w: landW, h: 420 - curY, kind: 'grass' });
      curX += landW;
    } else {
      // Wide pit with overhead carrot rope-swing hook + stepping plank!
      const pitW = 148 + Math.floor(rng() * 26);
      const hookX = curX + pitW / 2;
      const hookY = Math.max(70, curY - 105);
      hooks.push({ x: hookX, y: hookY });
      plats.push({ x: hookX - 28, y: curY + 18, w: 56, h: 14, kind: 'bridge' });
      carrots.push({ id: nextCarrotId++, x: hookX, y: curY - 36, taken: false });
      curX += pitW;
      const landW = 115 + Math.floor(rng() * 35);
      plats.push({ x: curX, y: curY, w: landW, h: 420 - curY, kind: 'grass' });
      curX += landW;
    }

    // Place mid-stage checkpoint flag
    if (s === Math.floor(segCount / 2) - 1) {
      checkpoint = { x: curX - 55, y: curY - 34, reached: false };
    }

    // Place the Golden Key near the final third of the stage!
    if (s === segCount - 2) {
      keyPos = { x: curX - 50, y: curY - 48, taken: false };
    }
  }

  // Final Victory Plateau & Goal Door
  curX += 46;
  const endY = Math.max(170, Math.min(270, curY));
  plats.push({ x: curX, y: endY, w: 220, h: 420 - endY, kind: 'grass' });
  const doorPos = { x: curX + 145, y: endY };

  if (!keyPos) {
    keyPos = { x: curX + 45, y: endY - 48, taken: false };
  }

  return {
    stageNum,
    worldW: curX + 240,
    plats,
    hooks,
    carrots,
    checkpoint,
    keyPos,
    doorPos,
    spawnX: 70,
    spawnY: 230,
  };
}

export function createBungeeFlyGame(container, ctx) {
  const { photos, sound, net, showToast, saveBest, awardSessionPoint } = ctx;

  let mode = net.isConnected() ? 'coop' : 'solo'; // 'solo' | 'coop'
  let running = false;
  let rafId = null;
  let lastTs = 0;

  const coverMeta = photos.getRandom('medium');
  const sprNgoc = new Image();
  sprNgoc.src = 'assets/sprites/rescue/ngoc_chibi.svg';

  container.innerHTML = `
    <div class="mg-shell">
      <div class="mg-hud">
        <span class="hud-pill sky" id="bf-stage">🎀 Màn 1</span>
        <span class="hud-pill carrot" id="bf-key">🔑 Tìm chìa khóa</span>
        <span class="hud-pill pink" id="bf-carrots">🥕 0</span>
        <span class="hud-pill danger" id="bf-falls">💥 0 lần rớt</span>
      </div>

      <div class="arena-wrap" id="bf-wrap">
        <canvas class="arena-canvas" id="bf-canvas"></canvas>
      </div>

      <div class="pico-controls" id="bf-controls">
        <div class="pico-ctrl-group">
          <button type="button" class="pico-btn" id="bf-btn-left">◀</button>
          <button type="button" class="pico-btn" id="bf-btn-right">▶</button>
        </div>
        <div class="pico-ctrl-group">
          <button type="button" class="pico-btn anchor" id="bf-btn-anchor">⚓ Neo</button>
          <button type="button" class="pico-btn jump" id="bf-btn-jump">⬆️ Nhảy</button>
        </div>
      </div>

      <div class="mg-overlay" id="bf-overlay">
        <img class="mg-overlay-photo" id="bf-ov-photo" src="${coverMeta.src}" alt="Bé Ngọc" />
        <h2 id="bf-ov-title">🎀 Thỏ Đu Dây (Pico Park)!</h2>
        <p id="bf-ov-desc">
          Vượt địa hình vô hạn kiểu <strong>Pico Park</strong>! Hai bé thỏ buộc chung sợi ruy-băng: có thể <strong>nhảy lên đầu nhau</strong>, giữ <strong>⚓ Neo</strong> làm điểm tựa kéo bạn khỏi vực sâu (hoặc quên neo là lôi nhau rớt cùng)! Nhặt <strong>🔑</strong> rồi cùng vào <strong>🚪 Cửa đích</strong>!
        </p>
        <div class="result-stats hidden" id="bf-ov-stats"></div>
        <div class="mode-pills" id="bf-mode-pills"></div>
        <button class="btn btn-sky btn-lg" id="bf-btn-start">🎀 Xuất phát vượt ải!</button>
      </div>
    </div>
  `;

  const wrap = container.querySelector('#bf-wrap');
  const canvas = container.querySelector('#bf-canvas');
  const g = canvas.getContext('2d');

  const hudStage = container.querySelector('#bf-stage');
  const hudKey = container.querySelector('#bf-key');
  const hudCarrots = container.querySelector('#bf-carrots');
  const hudFalls = container.querySelector('#bf-falls');

  const overlay = container.querySelector('#bf-overlay');
  const ovPhoto = container.querySelector('#bf-ov-photo');
  const ovTitle = container.querySelector('#bf-ov-title');
  const ovDesc = container.querySelector('#bf-ov-desc');
  const ovStats = container.querySelector('#bf-ov-stats');
  const modePills = container.querySelector('#bf-mode-pills');
  const btnStart = container.querySelector('#bf-btn-start');

  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  function resizeCanvas() {
    const rect = wrap.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    scale = Math.min(rect.width / VIEW_W, rect.height / VIEW_H);
    offsetX = (rect.width - VIEW_W * scale) / 2;
    offsetY = (rect.height - VIEW_H * scale) / 2;
  }

  const ro = new ResizeObserver(resizeCanvas);
  ro.observe(wrap);
  resizeCanvas();

  // Controls state (both keyboard and multi-touch buttons)
  const input = { left: false, right: false, jump: false, anchor: false };
  let jumpQueued = false;

  let state = null;
  let remoteTarget = null; // { x, y, vx, vy, anchored, facing, onGround, ts }
  let sendAccum = 0;
  let particles = [];
  let floatTexts = [];
  let camX = 0;

  function isMultiplayer() {
    return net.isConnected() && mode !== 'solo';
  }

  function isAuthority() {
    return !isMultiplayer() || net.isHost();
  }

  function myPlayerIdx() {
    return (isMultiplayer() && net.role === 'guest') ? 1 : 0;
  }

  function renderModeSelector() {
    const conn = net.isConnected();
    if (!conn && mode !== 'solo') mode = 'solo';

    const opts = [
      { id: 'solo', label: '🐰 1 Người', sub: 'Vượt màn vô hạn • Móc dây đu vực', enabled: true },
      { id: 'coop', label: '🎀 2P Pico Park Co-op', sub: 'Buộc chung dây • Neo cứu nhau hoặc "báo"!', enabled: conn },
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
        if (net.isConnected() && mode !== 'solo') net.send('bf:mode', { mode });
      });
      modePills.appendChild(b);
    });

    btnStart.textContent = (isMultiplayer() && !net.isHost())
      ? '⏳ Báo chủ phòng sẵn sàng!'
      : '🎀 Xuất phát vượt ải!';
  }

  function addParticles(x, y, color, count = 8, emoji = null) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 40 + Math.random() * 90;
      particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        life: 0.45 + Math.random() * 0.2,
        maxLife: 0.65,
        r: 4 + Math.random() * 3,
        color,
        emoji,
      });
    }
  }

  function addFloatText(x, y, text, color = '#e25380') {
    floatTexts.push({ x, y, text, color, life: 1.0 });
  }

  function createStageRuntime(stageNum, seed, carrotsTotal = 0, falls = 0) {
    const lvl = generateStage(stageNum, seed);
    const players = mode === 'coop'
      ? [
          { x: lvl.spawnX, y: lvl.spawnY, vx: 0, vy: 0, onGround: false, anchored: false, facing: 1, grappleHook: null },
          { x: lvl.spawnX + 46, y: lvl.spawnY, vx: 0, vy: 0, onGround: false, anchored: false, facing: 1, grappleHook: null },
        ]
      : [
          { x: lvl.spawnX, y: lvl.spawnY, vx: 0, vy: 0, onGround: false, anchored: false, facing: 1, grappleHook: null },
        ];

    return {
      mode,
      seed,
      elapsed: 0,
      carrotsTotal,
      falls,
      lvl,
      players,
      respawnX: lvl.spawnX,
      respawnY: lvl.spawnY,
      hasKey: false,
      stageCleared: false,
    };
  }

  function updateHud() {
    if (!state) return;
    hudStage.textContent = `🎀 Màn ${state.lvl.stageNum}`;
    hudKey.textContent = state.hasKey ? '🚪 Cửa đã mở! Vào thôi!' : '🔑 Tìm chìa khóa';
    hudCarrots.textContent = `🥕 ${state.carrotsTotal}`;
    hudFalls.textContent = `💥 ${state.falls} lần rớt`;
  }

  function startGame(fromRemote = false, remoteInit = null) {
    sound.boing();
    ovStats.classList.add('hidden');
    overlay.classList.add('hidden');
    particles = [];
    floatTexts = [];
    remoteTarget = null;
    camX = 0;

    const seed = (fromRemote && remoteInit?.seed)
      ? remoteInit.seed
      : Math.floor(Math.random() * 1e9);
    if (fromRemote && remoteInit) mode = remoteInit.mode;

    state = createStageRuntime(1, seed, 0, 0);
    if (!fromRemote && isMultiplayer()) {
      net.sendReliable('bf:start', { mode, seed });
    }

    running = true;
    lastTs = performance.now();
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
    updateHud();
  }

  function respawnAtCheckpoint(broadcast = true) {
    if (!state) return;
    state.falls++;
    sound.caught();
    state.players.forEach((p, i) => {
      p.x = state.respawnX + i * 40;
      p.y = state.respawnY - 16;
      p.vx = 0;
      p.vy = 0;
      p.anchored = false;
      p.grappleHook = null;
    });
    remoteTarget = null;
    showToast(mode === 'coop'
      ? '🎀 Lôi nhau xuống vực rồi!! Nhớ giữ ⚓ Neo để cứu nhau nha!'
      : '🐰 Hụt chân rồi! Nhảy lại từ điểm lưu nhé!');
    updateHud();
    if (broadcast && isMultiplayer()) {
      net.sendReliable('bf:respawn', { falls: state.falls });
    }
  }

  function advanceNextStage(broadcast = true) {
    if (!state || state.stageCleared) return;
    state.stageCleared = true;
    sound.win();

    const cleared = state.lvl.stageNum;
    saveBest(cleared * 100 + state.carrotsTotal * 10, `Qua Màn ${cleared} • ${state.carrotsTotal} 🥕`);
    if (isAuthority()) awardSessionPoint(mode === 'coop' ? 'both' : 'p1');
    showToast(`🎉 Qua Màn ${cleared} quá đỉnh! Sang Màn ${cleared + 1} nào! 🎀`);

    const nextNum = cleared + 1;
    const seed = state.seed;
    const carrotsTotal = state.carrotsTotal;
    const falls = state.falls;

    if (broadcast && isMultiplayer()) {
      net.sendReliable('bf:next', { stageNum: nextNum, carrotsTotal, falls });
    }

    setTimeout(() => {
      if (!running || !state) return;
      state = createStageRuntime(nextNum, seed, carrotsTotal, falls);
      remoteTarget = null;
      camX = 0;
      updateHud();
    }, 650);
  }

  function stepMovingPlatforms(dt) {
    for (const pl of state.lvl.plats) {
      pl.dx = 0;
      pl.dy = 0;
      if (pl.kind === 'cloud' && pl.moveAxis) {
        const oldX = pl.x;
        const oldY = pl.y;
        const wave = Math.sin(state.elapsed * pl.moveSpd) * pl.moveAmp;
        if (pl.moveAxis === 'x') pl.x = pl.baseX + wave;
        else pl.y = pl.baseY + wave;
        pl.dx = pl.x - oldX;
        pl.dy = pl.y - oldY;
      }
    }
  }

  function resolvePlayerCollisions(p, otherP, dt) {
    p.onGround = false;

    // Horizontal step + solid side walls
    p.x += p.vx * dt;
    p.x = Math.max(16, Math.min(state.lvl.worldW - 16, p.x));
    for (const pl of state.lvl.plats) {
      if (pl.kind === 'bridge' || pl.kind === 'cloud') continue; // One-way platforms!
      if (p.y + BUNNY_H / 2 > pl.y + 4 && p.y - BUNNY_H / 2 < pl.y + pl.h) {
        if (p.x + BUNNY_W / 2 > pl.x && p.x - BUNNY_W / 2 < pl.x + pl.w) {
          if (p.vx > 0) p.x = pl.x - BUNNY_W / 2;
          else if (p.vx < 0) p.x = pl.x + pl.w + BUNNY_W / 2;
          p.vx = 0;
        }
      }
    }

    // Vertical step + landing on platforms
    const prevBottom = p.y + BUNNY_H / 2;
    p.y += p.vy * dt;
    const newBottom = p.y + BUNNY_H / 2;

    for (const pl of state.lvl.plats) {
      const withinX = p.x + BUNNY_W / 2 - 3 > pl.x && p.x - BUNNY_W / 2 + 3 < pl.x + pl.w;
      if (!withinX) continue;

      if (p.vy >= 0 && prevBottom <= pl.y + 10 && newBottom >= pl.y) {
        p.y = pl.y - BUNNY_H / 2;
        p.vy = 0;
        p.onGround = true;
        // Ride moving cloud smoothly!
        if (pl.dx) p.x += pl.dx;
        if (pl.dy) p.y += pl.dy;
      } else if (pl.kind !== 'bridge' && pl.kind !== 'cloud' && p.vy < 0) {
        if (p.y - BUNNY_H / 2 < pl.y + pl.h && prevBottom > pl.y + pl.h) {
          p.y = pl.y + pl.h + BUNNY_H / 2;
          p.vy = 0;
        }
      }
    }

    // Classic Pico Park HEAD-BOOST: stand on your partner's head!
    if (otherP) {
      const oTop = otherP.y - BUNNY_H / 2;
      const withinOther = Math.abs(p.x - otherP.x) < BUNNY_W * 0.9;
      if (withinOther && p.vy >= 0 && prevBottom <= oTop + 10 && newBottom >= oTop) {
        p.y = oTop - BUNNY_H / 2;
        p.vy = 0;
        p.onGround = true;
      }
    }
  }

  function stepPhysics(dt) {
    state.elapsed += dt;
    stepMovingPlatforms(dt);

    const myIdx = myPlayerIdx();
    const me = state.players[myIdx];
    const other = mode === 'coop' ? state.players[1 - myIdx] : null;

    // Smoothly interpolate partner bunny in 2P
    if (other && remoteTarget) {
      const alpha = 1 - Math.exp(-18 * dt);
      other.x += (remoteTarget.x - other.x) * alpha;
      other.y += (remoteTarget.y - other.y) * alpha;
      other.vx = remoteTarget.vx;
      other.vy = remoteTarget.vy;
      other.anchored = remoteTarget.anchored;
      other.facing = remoteTarget.facing;
      other.onGround = remoteTarget.onGround;
    }

    // Local player controls (0ms instant responsiveness!)
    me.anchored = Boolean(input.anchor && me.onGround && mode === 'coop');

    // Solo Mode overhead Carrot Hook Grapple when holding ⚓ Neo!
    if (mode === 'solo') {
      if (input.anchor && !me.onGround) {
        if (!me.grappleHook) {
          let best = null;
          let bestD = 155;
          for (const hk of state.lvl.hooks) {
            const d = Math.hypot(hk.x - me.x, hk.y - me.y);
            if (d < bestD) { bestD = d; best = hk; }
          }
          if (best) {
            me.grappleHook = best;
            sound.pop();
          }
        }
      } else {
        me.grappleHook = null;
      }
    }

    if (me.anchored) {
      me.vx *= 0.6;
    } else {
      let dir = 0;
      if (input.left) dir -= 1;
      if (input.right) dir += 1;
      if (dir !== 0) {
        me.facing = dir;
        if (me.grappleHook) {
          me.vx += dir * 320 * dt;
        } else {
          me.vx = dir * MOVE_SPD;
        }
      } else {
        me.vx *= me.onGround ? 0.72 : 0.94;
      }
    }

    // Jump (allowed on ground, OR while dangling from anchored partner / grapple hook!)
    const danglingFromPartner = Boolean(
      other && other.anchored && !me.onGround && Math.hypot(me.x - other.x, me.y - other.y) >= MAX_ROPE - 12
    );
    if ((jumpQueued || input.jump) && (me.onGround || danglingFromPartner || me.grappleHook)) {
      me.vy = JUMP_VY;
      me.onGround = false;
      me.anchored = false;
      me.grappleHook = null;
      jumpQueued = false;
      sound.boing();
      addParticles(me.x, me.y + 12, '#ffffff', 5);
    }
    jumpQueued = false;

    // Gravity
    me.vy += GRAVITY * dt;

    // Solo grapple hook pendulum constraint
    if (me.grappleHook) {
      const dx = me.x - me.grappleHook.x;
      const dy = me.y - me.grappleHook.y;
      const dist = Math.hypot(dx, dy);
      const maxLen = 105;
      if (dist > maxLen && dist > 0.01) {
        const nx = dx / dist;
        const ny = dy / dist;
        me.x = me.grappleHook.x + nx * maxLen;
        me.y = me.grappleHook.y + ny * maxLen;
        const radial = me.vx * nx + me.vy * ny;
        if (radial > 0) {
          me.vx -= radial * nx;
          me.vy -= radial * ny;
        }
      }
    }

    // 2P Pico Park Rope Constraint! (Saves dangling bunny when partner anchors, drags unanchored partner!)
    if (other) {
      const dx = me.x - other.x;
      const dy = me.y - other.y;
      const dist = Math.hypot(dx, dy);
      if (dist > MAX_ROPE && dist > 0.01) {
        const nx = dx / dist;
        const ny = dy / dist;
        const stretch = dist - MAX_ROPE;

        if (me.anchored && !other.anchored) {
          // I am anchored firmly: hold my ground!
        } else if (other.anchored) {
          // Partner is anchored firmly: I swing safely on the rope and CANNOT fall past MAX_ROPE!
          me.x = other.x + nx * MAX_ROPE;
          me.y = other.y + ny * MAX_ROPE;
          const radial = me.vx * nx + me.vy * ny;
          if (radial > 0) {
            me.vx -= radial * nx * 1.05;
            me.vy -= radial * ny * 1.05;
          }
        } else {
          // Neither is anchored -> mutual tug! Falling partner drags YOU down too!
          me.x -= nx * stretch * 0.52;
          me.y -= ny * stretch * 0.52;
          me.vx -= nx * stretch * 14 * dt;
          me.vy -= ny * stretch * 16 * dt;
        }
      }
    }

    resolvePlayerCollisions(me, other, dt);

    // Stream local player position in 2P
    if (isMultiplayer()) {
      sendAccum += dt;
      if (sendAccum >= (net.isP2PActive() ? 0.035 : 0.06)) {
        sendAccum = 0;
        net.sendFast('bf:p', {
          x: Math.round(me.x * 10) / 10,
          y: Math.round(me.y * 10) / 10,
          vx: Math.round(me.vx),
          vy: Math.round(me.vy),
          anchored: me.anchored,
          facing: me.facing,
          onGround: me.onGround,
        });
      }
    }

    // Collectibles, Checkpoint, Key, Pit Fall, & Goal Door
    for (const c of state.lvl.carrots) {
      if (c.taken) continue;
      if (Math.hypot(me.x - c.x, me.y - c.y) < 26) {
        c.taken = true;
        state.carrotsTotal++;
        sound.munch();
        addParticles(c.x, c.y, '#ff944d', 8, '✨');
        addFloatText(c.x, c.y - 16, '+1 🥕', '#df6d22');
        updateHud();
        if (isMultiplayer()) net.sendReliable('bf:carrot', { id: c.id });
      }
    }

    if (!state.lvl.checkpoint.reached && Math.hypot(me.x - state.lvl.checkpoint.x, me.y - state.lvl.checkpoint.y) < 34) {
      state.lvl.checkpoint.reached = true;
      state.respawnX = state.lvl.checkpoint.x;
      state.respawnY = state.lvl.checkpoint.y;
      sound.match(3);
      addFloatText(state.lvl.checkpoint.x, state.lvl.checkpoint.y - 24, '🚩 ĐÃ LƯU ĐIỂM!', '#2a9d63');
      if (isMultiplayer()) net.sendReliable('bf:cp', {});
    }

    if (!state.hasKey && Math.hypot(me.x - state.lvl.keyPos.x, me.y - state.lvl.keyPos.y) < 28) {
      state.hasKey = true;
      state.lvl.keyPos.taken = true;
      sound.rescue();
      addParticles(state.lvl.keyPos.x, state.lvl.keyPos.y, '#ffd166', 12, '🔑');
      addFloatText(state.lvl.keyPos.x, state.lvl.keyPos.y - 22, '🔑 MỞ CỬA RỒI!', '#e09b00');
      updateHud();
      if (isMultiplayer()) net.sendReliable('bf:key', {});
    }

    // Pit fall check
    if (me.y > VIEW_H + 55) {
      respawnAtCheckpoint(true);
      return;
    }

    // Goal Door check (Solo: reach door with key; 2P Pico Park: BOTH reach door with key!)
    if (state.hasKey && !state.stageCleared) {
      const door = state.lvl.doorPos;
      const allAtDoor = state.players.every((p) =>
        Math.abs(p.x - door.x) < 38 && Math.abs(p.y - (door.y - 20)) < 46
      );
      if (allAtDoor && isAuthority()) {
        advanceNextStage(true);
      }
    }

    // Smooth camera follows player(s) midpoint
    const focusX = other ? (me.x + other.x) / 2 : me.x;
    const targetCam = Math.max(0, Math.min(state.lvl.worldW - VIEW_W, focusX - VIEW_W * 0.42));
    camX += (targetCam - camX) * Math.min(1, dt * 8);
  }

  function drawScene(dt) {
    const rect = wrap.getBoundingClientRect();
    g.clearRect(0, 0, rect.width, rect.height);

    g.save();
    g.translate(offsetX, offsetY);
    g.scale(scale, scale);

    // Clip to logical viewport
    g.beginPath();
    g.rect(0, 0, VIEW_W, VIEW_H);
    g.clip();

    // Cheerful pastel Pico-Park sky backdrop
    const grad = g.createLinearGradient(0, 0, 0, VIEW_H);
    grad.addColorStop(0, '#e3f4ff');
    grad.addColorStop(0.75, '#fff8fb');
    grad.addColorStop(1, '#ffeedb');
    g.fillStyle = grad;
    g.fillRect(0, 0, VIEW_W, VIEW_H);

    // Soft parallax clouds
    g.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (let i = 0; i < 6; i++) {
      const cx = ((i * 150 - camX * 0.25) % 760 + 760) % 760 - 80;
      const cy = 44 + (i % 3) * 34;
      g.beginPath();
      g.arc(cx, cy, 18, 0, Math.PI * 2);
      g.arc(cx + 16, cy - 5, 15, 0, Math.PI * 2);
      g.arc(cx + 30, cy, 14, 0, Math.PI * 2);
      g.fill();
    }

    if (state) {
      g.save();
      g.translate(-camX, 0);

      // 1. Platforms (grass hills, wooden bridges, stone blocks, moving clouds)
      for (const pl of state.lvl.plats) {
        if (pl.x + pl.w < camX - 40 || pl.x > camX + VIEW_W + 40) continue;
        if (pl.kind === 'grass') {
          g.fillStyle = '#d9b58c';
          g.fillRect(pl.x, pl.y + 12, pl.w, pl.h);
          g.fillStyle = '#8ad982';
          g.fillRect(pl.x, pl.y, pl.w, 16);
          g.strokeStyle = '#5eb857';
          g.lineWidth = 2.5;
          g.strokeRect(pl.x, pl.y, pl.w, 16);
        } else if (pl.kind === 'bridge') {
          g.fillStyle = '#e5a96b';
          g.strokeStyle = '#8b5a2b';
          g.lineWidth = 2.5;
          g.beginPath();
          g.roundRect(pl.x, pl.y, pl.w, pl.h, 5);
          g.fill();
          g.stroke();
          // Plank seams
          for (let px = pl.x + 18; px < pl.x + pl.w - 8; px += 20) {
            g.beginPath();
            g.moveTo(px, pl.y);
            g.lineTo(px, pl.y + pl.h);
            g.stroke();
          }
        } else if (pl.kind === 'stone') {
          g.fillStyle = '#d4cde0';
          g.strokeStyle = '#7e7094';
          g.lineWidth = 2.5;
          g.fillRect(pl.x, pl.y, pl.w, pl.h);
          g.strokeRect(pl.x, pl.y, pl.w, pl.h);
        } else if (pl.kind === 'cloud') {
          g.fillStyle = '#ffffff';
          g.strokeStyle = '#99d1f7';
          g.lineWidth = 2.5;
          g.beginPath();
          g.roundRect(pl.x, pl.y, pl.w, pl.h, 10);
          g.fill();
          g.stroke();
        }
      }

      g.textAlign = 'center';
      g.textBaseline = 'middle';

      // 2. Overhead Carrot Swing Hooks
      for (const hk of state.lvl.hooks) {
        g.strokeStyle = '#d99a6c';
        g.lineWidth = 2.5;
        g.beginPath();
        g.moveTo(hk.x, 0);
        g.lineTo(hk.x, hk.y);
        g.stroke();
        g.fillStyle = '#fff3d6';
        g.strokeStyle = '#ff944d';
        g.lineWidth = 2.5;
        g.beginPath();
        g.arc(hk.x, hk.y, 13, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.font = '15px sans-serif';
        g.fillText('⚓', hk.x, hk.y + 1);
      }

      // 3. Checkpoint Flag
      const cp = state.lvl.checkpoint;
      g.strokeStyle = '#7c5e4b';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(cp.x, cp.y + 34);
      g.lineTo(cp.x, cp.y - 8);
      g.stroke();
      g.font = '22px sans-serif';
      g.fillText(cp.reached ? '🚩' : '🏳️', cp.x + 10, cp.y - 2);

      // 4. Bonus Carrots
      for (const c of state.lvl.carrots) {
        if (c.taken) continue;
        const bob = Math.sin(state.elapsed * 5 + c.id) * 3.5;
        g.font = '20px sans-serif';
        g.fillText('🥕', c.x, c.y + bob);
      }

      // 5. Golden Key
      if (!state.hasKey) {
        const kp = state.lvl.keyPos;
        const bob = Math.sin(state.elapsed * 5) * 4;
        g.fillStyle = 'rgba(255, 215, 102, 0.42)';
        g.beginPath();
        g.arc(kp.x, kp.y + bob, 18, 0, Math.PI * 2);
        g.fill();
        g.font = '22px sans-serif';
        g.fillText('🔑', kp.x, kp.y + bob);
      }

      // 6. Goal Door
      const door = state.lvl.doorPos;
      g.fillStyle = state.hasKey ? '#7be3a0' : '#cfa680';
      g.strokeStyle = state.hasKey ? '#2d9957' : '#7a5233';
      g.lineWidth = 3;
      g.beginPath();
      g.roundRect(door.x - 22, door.y - 54, 44, 54, [18, 18, 0, 0]);
      g.fill();
      g.stroke();
      g.font = '24px sans-serif';
      g.fillText(state.hasKey ? '🚪' : '🔒', door.x, door.y - 24);

      // 7. Solo Grapple Rope OR 2P Tethered Pico Park Ribbon Rope!
      const me = state.players[myPlayerIdx()];
      if (mode === 'solo' && me?.grappleHook) {
        g.strokeStyle = '#ff6b9d';
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(me.x, me.y);
        g.lineTo(me.grappleHook.x, me.grappleHook.y);
        g.stroke();
      } else if (mode === 'coop' && state.players.length === 2) {
        const [p1, p2] = state.players;
        const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        const taut = dist > MAX_ROPE * 0.88;
        const sag = Math.max(0, (MAX_ROPE - dist) * 0.35);
        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2 + sag;
        g.save();
        g.strokeStyle = taut ? '#ff3b5c' : '#ff7aa2';
        g.lineWidth = taut ? 5 : 4;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(p1.x, p1.y);
        g.quadraticCurveTo(midX, midY, p2.x, p2.y);
        g.stroke();
        g.strokeStyle = '#ffe3ee';
        g.lineWidth = 1.8;
        g.setLineDash([5, 4]);
        g.stroke();
        g.restore();
      }

      // 8. Draw Bunnies (🎀 Em = Pink, 🧣 Anh = Blue)
      const hostIsAnh = (net.role === 'guest') ? (net.peerName === 'Anh') : (net.playerName === 'Anh');
      state.players.forEach((p, idx) => {
        const isAnh = idx === 0 ? hostIsAnh : !hostIsAnh;
        g.save();
        g.translate(p.x, p.y);

        // Anchor glow ring when holding ⚓ Neo!
        if (p.anchored) {
          g.fillStyle = 'rgba(255, 200, 70, 0.45)';
          g.strokeStyle = '#e09b00';
          g.lineWidth = 2.5;
          g.beginPath();
          g.arc(0, 2, 22, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        }

        // Persona aura ring
        g.fillStyle = isAnh ? 'rgba(72, 156, 227, 0.28)' : 'rgba(255, 122, 162, 0.28)';
        g.beginPath();
        g.arc(0, 0, 18, 0, Math.PI * 2);
        g.fill();

        g.save();
        g.scale(p.facing < 0 ? -1 : 1, p.anchored ? 0.88 : 1);
        if (sprNgoc.complete && sprNgoc.naturalWidth > 0) {
          g.drawImage(sprNgoc, -20, -22, 40, 40);
        }
        g.restore();

        g.font = '13px sans-serif';
        g.fillText(p.anchored ? '⚓' : (isAnh ? '🧣' : '🎀'), 0, -24);
        g.restore();
      });

      // Particles & floating texts in world coordinates
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life -= dt;
        if (pt.life <= 0) { particles.splice(i, 1); continue; }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        g.save();
        g.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        if (pt.emoji) {
          g.font = '15px sans-serif';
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
        ft.y -= 26 * dt;
        if (ft.life <= 0) { floatTexts.splice(i, 1); continue; }
        g.save();
        g.globalAlpha = Math.min(1, ft.life * 1.3);
        g.font = '900 13px Nunito, sans-serif';
        g.lineWidth = 4;
        g.strokeStyle = '#fff';
        g.strokeText(ft.text, ft.x, ft.y);
        g.fillStyle = ft.color;
        g.fillText(ft.text, ft.x, ft.y);
        g.restore();
      }

      g.restore();
    }

    g.restore();
  }

  function loop(ts) {
    if (!running) return;
    const dt = Math.min(0.04, (ts - lastTs) / 1000);
    lastTs = ts;
    if (state) stepPhysics(dt);
    drawScene(dt);
    if (running) rafId = requestAnimationFrame(loop);
  }

  // Bind touch/mouse hold arcade buttons
  function bindHold(btnId, keyName, onPress = null) {
    const el = container.querySelector(`#${btnId}`);
    if (!el) return;
    const down = (e) => {
      e.preventDefault();
      input[keyName] = true;
      el.classList.add('active');
      if (onPress) onPress();
    };
    const up = (e) => {
      e.preventDefault();
      input[keyName] = false;
      el.classList.remove('active');
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', up);
  }

  bindHold('bf-btn-left', 'left');
  bindHold('bf-btn-right', 'right');
  bindHold('bf-btn-anchor', 'anchor');
  bindHold('bf-btn-jump', 'jump', () => { jumpQueued = true; });

  const onKeyDown = (e) => {
    if (!running || !state) return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') input.left = true;
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') input.right = true;
    else if (e.code === 'ArrowDown' || e.code === 'KeyS' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.anchor = true;
    else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      if (!input.jump) jumpQueued = true;
      input.jump = true;
    }
  };
  const onKeyUp = (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') input.left = false;
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') input.right = false;
    else if (e.code === 'ArrowDown' || e.code === 'KeyS' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.anchor = false;
    else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') input.jump = false;
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  btnStart.addEventListener('click', () => {
    if (isMultiplayer() && !net.isHost()) {
      net.sendReliable('bf:req_start', {});
      showToast('Đã báo chủ phòng sẵn sàng vượt ải Pico Park! 🎀');
      return;
    }
    startGame(false);
  });

  renderModeSelector();
  state = createStageRuntime(1, 12345);
  drawScene(0.016);

  return {
    onNetMessage(msg) {
      if (msg.type === 'bf:mode') {
        if (running && mode === 'solo') return;
        mode = msg.payload.mode;
        renderModeSelector();
      } else if (msg.type === 'bf:req_start' && isMultiplayer() && net.isHost() && !running) {
        startGame(false);
      } else if (msg.type === 'bf:start') {
        if (msg.payload?.mode === 'solo') return;
        if (running && mode === 'solo') return;
        startGame(true, msg.payload);
      } else if (msg.type === 'bf:p' && isMultiplayer() && running && state) {
        remoteTarget = { ...msg.payload, ts: performance.now() };
      } else if (msg.type === 'bf:carrot' && isMultiplayer() && state) {
        const c = state.lvl.carrots.find((it) => it.id === msg.payload.id);
        if (c && !c.taken) {
          c.taken = true;
          state.carrotsTotal++;
          sound.munch();
          updateHud();
        }
      } else if (msg.type === 'bf:cp' && isMultiplayer() && state && !state.lvl.checkpoint.reached) {
        state.lvl.checkpoint.reached = true;
        state.respawnX = state.lvl.checkpoint.x;
        state.respawnY = state.lvl.checkpoint.y;
        sound.match(3);
      } else if (msg.type === 'bf:key' && isMultiplayer() && state && !state.hasKey) {
        state.hasKey = true;
        state.lvl.keyPos.taken = true;
        sound.rescue();
        updateHud();
      } else if (msg.type === 'bf:respawn' && isMultiplayer() && state) {
        respawnAtCheckpoint(false);
      } else if (msg.type === 'bf:next' && isMultiplayer() && !isAuthority() && state) {
        state.stageCleared = true;
        sound.win();
        const { stageNum, carrotsTotal, falls } = msg.payload;
        showToast(`🎉 Qua màn! Sang Màn ${stageNum} nào! 🎀`);
        setTimeout(() => {
          if (!running || !state) return;
          state = createStageRuntime(stageNum, state.seed, carrotsTotal, falls);
          remoteTarget = null;
          camX = 0;
          updateHud();
        }, 650);
      }
    },
    destroy() {
      running = false;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    },
  };
}
