// Game 5: 🕵️ Giải Cứu Bé Ngọc (Robbery Bob–style Top-Down Floor-Plan Stealth Co-op)
// Features: Custom 2D SVG sprites (Thief, Em, Anh, Ngọc), random thief AI, raycasted fan vision cones,
// outdoor front-door entry & extraction, and scattered throwable noise items (stones/bottles/cans)!

// Legend:
// '#' = thick hideout wall, '.' = warm wood floor, 't' = tiled corridor, 'g' = outdoor grass porch (safe zone)
// 'D' = front entrance/exit door (enter here & escape back out here!), 'K' = key, 'C' = Bé Ngọc's cage
// '1' = P1 start (outside door), '2' = P2 start (outside door)
// 's' = stone (🪨), 'b' = glass bottle (🍾), 'n' = tin can (🥫), 'T' = thief spawn
const STAGES = [
  {
    name: 'Màn 1 • Nhà Hoang Ven Rừng',
    grid: [
      '#########',
      '#..#C#K.#',
      '#...t...#',
      '#.#.t.#.#',
      '#s..T..b#',
      '#.#...#.#',
      '#..t.t..#',
      '####D####',
      'ggg1g2ggg',
    ],
  },
  {
    name: 'Màn 2 • Hang Ổ Bọn Trộm',
    grid: [
      '#########',
      '#K.#C#.n#',
      '#..t.t..#',
      '#.#...#.#',
      '#b.T.T.s#',
      '#.#.#.#.#',
      '#..t.t..#',
      '####D####',
      'ggg1g2ggg',
    ],
  },
  {
    name: 'Màn 3 • Hầm Kho Cà Rốt',
    grid: [
      '#########',
      '#C..#..K#',
      '#.#.t.#.#',
      '#n..T..b#',
      '#.#.#.#.#',
      '#..T.T..#',
      '#s.t.t.n#',
      '####D####',
      'ggg1g2ggg',
    ],
  },
];

const NOISE_META = {
  s: { id: 'stone', emoji: '🪨', name: 'Hòn đá', soundText: '💥 CỘC!' },
  b: { id: 'bottle', emoji: '🍾', name: 'Chai thủy tinh', soundText: '💥 CHOANG!' },
  n: { id: 'can', emoji: '🥫', name: 'Lon rỗng', soundText: '💥 KENG!' },
};

const DIR_VEC = [
  { dr: -1, dc: 0, angle: -Math.PI / 2 },
  { dr: 0, dc: 1, angle: 0 },
  { dr: 1, dc: 0, angle: Math.PI / 2 },
  { dr: 0, dc: -1, angle: Math.PI },
];

function loadSvgImg(src) {
  const im = new Image();
  im.src = src;
  return im;
}

function normAngleDiff(target, cur) {
  let d = target - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function createRescueNgocGame(container, ctx) {
  const { photos, sound, net, showToast, saveBest, awardSessionPoint } = ctx;

  let mode = net.isConnected() ? 'coop' : 'solo'; // 'solo' | 'coop'
  let running = false;
  let rafId = null;
  let lastTs = 0;

  // Custom 2D SVG sprites
  const sprThief = loadSvgImg('assets/sprites/rescue/thief.svg');
  const sprEm = loadSvgImg('assets/sprites/rescue/rescuer_em.svg');
  const sprAnh = loadSvgImg('assets/sprites/rescue/rescuer_anh.svg');
  const sprNgoc = loadSvgImg('assets/sprites/rescue/ngoc_chibi.svg');

  const coverMeta = photos.getRandom('medium');

  container.innerHTML = `
    <div class="mg-shell">
      <div class="mg-hud">
        <span class="hud-pill lavender" id="rn-stage">🕵️ Màn 1/3</span>
        <span class="hud-pill carrot" id="rn-obj">🔑 Tìm chìa khóa</span>
        <span class="hud-pill danger" id="rn-lives">❤️❤️❤️</span>
      </div>

      <div class="arena-wrap" id="rn-wrap">
        <canvas class="arena-canvas" id="rn-canvas"></canvas>
      </div>

      <div class="rn-controls">
        <button class="btn btn-carrot btn-sm" id="rn-btn-throw" disabled>🎒 Chưa có đồ ném</button>
        <span class="arena-hint" id="rn-hint" style="margin:0">Chạm hướng đi (hoặc WASD) • Nhặt 🪨🍾🥫 để dụ trộm!</span>
      </div>

      <div class="mg-overlay" id="rn-overlay">
        <img class="mg-overlay-photo" id="rn-ov-photo" src="${coverMeta.src}" alt="Bé Ngọc" />
        <h2 id="rn-ov-title">🕵️ Giải Cứu Bé Ngọc!</h2>
        <p id="rn-ov-desc">
          Bọn <strong>ăn trộm</strong> đã bắt bé Ngọc vào hang ổ! Lẻn từ ngoài cửa vào trong, tránh <strong>vùng đèn pin cánh quạt</strong>, nhặt <strong>🪨 đá / 🍾 chai / 🥫 lon</strong> ném gây tiếng động dụ trộm, lấy <strong>🔑</strong> mở lồng rồi bế Ngọc chạy ngược ra <strong>🚪 cửa chính</strong>!
        </p>
        <div class="result-stats hidden" id="rn-ov-stats"></div>
        <div class="mode-pills" id="rn-mode-pills"></div>
        <button class="btn btn-pink btn-lg" id="rn-btn-start">🕵️ Bắt đầu đột nhập!</button>
      </div>
    </div>
  `;

  const wrap = container.querySelector('#rn-wrap');
  const canvas = container.querySelector('#rn-canvas');
  const g = canvas.getContext('2d');

  const hudStage = container.querySelector('#rn-stage');
  const hudObj = container.querySelector('#rn-obj');
  const hudLives = container.querySelector('#rn-lives');
  const btnThrow = container.querySelector('#rn-btn-throw');
  const hintEl = container.querySelector('#rn-hint');

  const overlay = container.querySelector('#rn-overlay');
  const ovPhoto = container.querySelector('#rn-ov-photo');
  const ovTitle = container.querySelector('#rn-ov-title');
  const ovDesc = container.querySelector('#rn-ov-desc');
  const ovStats = container.querySelector('#rn-ov-stats');
  const modePills = container.querySelector('#rn-mode-pills');
  const btnStart = container.querySelector('#rn-btn-start');

  let tileSize = 44;
  let offsetX = 0;
  let offsetY = 0;

  let state = null;
  let throwAiming = false;
  let thiefAccum = 0;
  let stepCooldown = 0;
  let floatTexts = [];
  let noiseRipples = []; // { x, y, r, maxR, life }

  function isMultiplayer() {
    return net.isConnected() && mode !== 'solo';
  }

  function isAuthority() {
    return !isMultiplayer() || net.isHost();
  }

  function myPlayerIdx() {
    return (isMultiplayer() && net.role === 'guest') ? 1 : 0;
  }

  function resizeCanvas() {
    const rect = wrap.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    const rows = state ? state.rows : 9;
    const cols = state ? state.cols : 9;
    tileSize = Math.floor(Math.min((rect.width - 10) / cols, (rect.height - 10) / rows));
    tileSize = Math.max(28, Math.min(72, tileSize));
    offsetX = Math.floor((rect.width - cols * tileSize) / 2);
    offsetY = Math.floor((rect.height - rows * tileSize) / 2);
  }

  const ro = new ResizeObserver(resizeCanvas);
  ro.observe(wrap);

  function addFloatText(c, r, text, color = '#e25380') {
    floatTexts.push({ x: (c + 0.5) * tileSize, y: (r + 0.3) * tileSize, text, color, life: 1.05 });
  }

  function renderModeSelector() {
    const conn = net.isConnected();
    if (!conn && mode !== 'solo') mode = 'solo';

    const opts = [
      { id: 'solo', label: '🐰 1 Người', sub: '3 hang ổ • Lẻn cứu Ngọc', enabled: true },
      { id: 'coop', label: '💕 2P Lén Lút Co-op', sub: '1 người ném chai dụ trộm • 1 người cứu Ngọc!', enabled: conn },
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
        if (net.isConnected() && mode !== 'solo') net.send('rn:mode', { mode });
      });
      modePills.appendChild(b);
    });

    btnStart.textContent = (isMultiplayer() && !net.isHost())
      ? '⏳ Báo chủ phòng sẵn sàng!'
      : '🕵️ Bắt đầu đột nhập!';
  }

  function buildStageState(stageIdx, lives = 3, elapsed = 0) {
    const def = STAGES[stageIdx];
    const rows = def.grid.length;
    const cols = def.grid[0].length;
    let p1Start = { r: rows - 1, c: Math.floor(cols / 2) - 1 };
    let p2Start = { r: rows - 1, c: Math.floor(cols / 2) + 1 };
    let doorPos = { r: rows - 2, c: Math.floor(cols / 2) };
    let keyPos = { r: 1, c: cols - 2 };
    let cagePos = { r: 1, c: Math.floor(cols / 2) };
    const thieves = [];
    const pickups = [];
    let nextItemId = 1;

    const floor = def.grid.map((rowStr, r) =>
      rowStr.split('').map((ch, c) => {
        if (ch === '1') { p1Start = { r, c }; return 'g'; }
        if (ch === '2') { p2Start = { r, c }; return 'g'; }
        if (ch === 'D') { doorPos = { r, c }; return 'D'; }
        if (ch === 'K') { keyPos = { r, c }; return '.'; }
        if (ch === 'C') { cagePos = { r, c }; return '.'; }
        if (ch === 'T') {
          const initDir = Math.floor(Math.random() * 4);
          thieves.push({
            id: thieves.length,
            r, c,
            vr: r, vc: c,
            dir: initDir,
            angle: DIR_VEC[initDir].angle,
            visAngle: DIR_VEC[initDir].angle,
            pauseTicks: 0,
            lureTicks: 0,
            lureR: -1,
            lureC: -1,
          });
          return '.';
        }
        if (NOISE_META[ch]) {
          pickups.push({ id: nextItemId++, r, c, kind: ch, taken: false });
          return '.';
        }
        return ch;
      })
    );

    const players = [
      { r: p1Start.r, c: p1Start.c, vr: p1Start.r, vc: p1Start.c, startR: p1Start.r, startC: p1Start.c, carrying: false, itemKind: null },
    ];
    if (mode === 'coop') {
      players.push({ r: p2Start.r, c: p2Start.c, vr: p2Start.r, vc: p2Start.c, startR: p2Start.r, startC: p2Start.c, carrying: false, itemKind: null });
    }

    return {
      mode,
      stageIdx,
      rows,
      cols,
      floor,
      players,
      thieves,
      pickups,
      doorPos,
      keyPos,
      hasKey: false,
      cagePos,
      ngocRescued: false,
      lives,
      elapsed,
      ended: false,
      won: false,
    };
  }

  function startGame(fromRemote = false, remoteInit = null) {
    sound.boing();
    ovStats.classList.add('hidden');
    overlay.classList.add('hidden');
    floatTexts = [];
    noiseRipples = [];
    throwAiming = false;
    thiefAccum = 0;

    if (fromRemote && remoteInit) {
      mode = remoteInit.mode;
      state = buildStageState(remoteInit.stageIdx || 0, 3, 0);
    } else {
      state = buildStageState(0, 3, 0);
      if (isMultiplayer()) {
        net.sendReliable('rn:start', { mode, stageIdx: 0 });
      }
    }

    resizeCanvas();
    updateHud();
    running = true;
    lastTs = performance.now();
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
  }

  function isWall(r, c) {
    if (!state || r < 0 || r >= state.rows || c < 0 || c >= state.cols) return true;
    return state.floor[r][c] === '#';
  }

  function isOutdoor(r, c) {
    if (!state || r < 0 || r >= state.rows || c < 0 || c >= state.cols) return false;
    return state.floor[r][c] === 'g';
  }

  // Raycast in tile-space from (ox, oy) along angle up to maxDistTiles; stops cleanly at walls!
  function castVisionRay(ox, oy, angle, maxDistTiles) {
    const step = 0.08;
    const dx = Math.cos(angle) * step;
    const dy = Math.sin(angle) * step;
    let x = ox;
    let y = oy;
    for (let d = step; d <= maxDistTiles; d += step) {
      x += dx;
      y += dy;
      const r = Math.floor(y);
      const c = Math.floor(x);
      if (isWall(r, c) || isOutdoor(r, c)) {
        return { x: x - dx, y: y - dy, dist: d - step };
      }
    }
    return { x, y, dist: maxDistTiles };
  }

  function hasLineOfSight(x1, y1, x2, y2) {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(2, Math.ceil(dist / 0.1));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const r = Math.floor(y1 + (y2 - y1) * t);
      const c = Math.floor(x1 + (x2 - x1) * t);
      if (isWall(r, c)) return false;
    }
    return true;
  }

  function isPlayerInThiefCone(p, th) {
    // Players outside on the porch are safe
    if (isOutdoor(p.r, p.c)) return false;
    const px = p.vc + 0.5;
    const py = p.vr + 0.5;
    const tx = th.vc + 0.5;
    const ty = th.vr + 0.5;
    const dx = px - tx;
    const dy = py - ty;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.55) return true; // Bumped right into thief!
    const maxRange = 2.75;
    if (dist > maxRange) return false;
    const angToPlayer = Math.atan2(dy, dx);
    const halfCone = (31 * Math.PI) / 180; // 62° fan cone
    if (Math.abs(normAngleDiff(angToPlayer, th.visAngle)) > halfCone) return false;
    return hasLineOfSight(tx, ty, px, py);
  }

  function updateHud() {
    if (!state) return;
    hudStage.textContent = `🕵️ Màn ${state.stageIdx + 1}/${STAGES.length}`;
    if (!state.hasKey) hudObj.textContent = '🔑 Tìm chìa khóa';
    else if (!state.ngocRescued) hudObj.textContent = '🐰 Vào mở lồng cứu Ngọc!';
    else hudObj.textContent = '🚪 Bế Ngọc chạy ra cửa chính!';

    hudLives.textContent = '❤️'.repeat(Math.max(0, state.lives)) + '🤍'.repeat(Math.max(0, 3 - state.lives));

    const me = state.players[myPlayerIdx()];
    const held = me?.itemKind ? NOISE_META[me.itemKind] : null;
    if (throwAiming && held) {
      btnThrow.textContent = `🎯 Chọn ô ném ${held.emoji}!`;
      btnThrow.disabled = false;
      btnThrow.classList.add('btn-pink');
      btnThrow.classList.remove('btn-carrot');
      hintEl.textContent = `Chạm 1 ô sàn bên trong để ném ${held.name} gây tiếng động!`;
    } else if (held) {
      btnThrow.textContent = `📢 Ném ${held.emoji} ${held.name}`;
      btnThrow.disabled = false;
      btnThrow.classList.remove('btn-pink');
      btnThrow.classList.add('btn-carrot');
      hintEl.textContent = 'Chạm hướng đi (hoặc WASD) • Có đồ ném sẵn sàng dụ trộm!';
    } else {
      btnThrow.textContent = '🎒 Nhặt 🪨🍾🥫 trên sàn';
      btnThrow.disabled = true;
      btnThrow.classList.remove('btn-pink');
      btnThrow.classList.add('btn-carrot');
      hintEl.textContent = 'Chạm hướng đi (hoặc WASD) • Nhặt 🪨🍾🥫 để dụ trộm!';
    }
  }

  function checkObjectives(broadcast = true) {
    if (!state || state.ended) return;

    for (let pi = 0; pi < state.players.length; pi++) {
      const p = state.players[pi];

      // Pick up scattered noise-maker (if hands empty)
      if (!p.itemKind) {
        const item = state.pickups.find((it) => !it.taken && it.r === p.r && it.c === p.c);
        if (item) {
          item.taken = true;
          p.itemKind = item.kind;
          sound.pop();
          const meta = NOISE_META[item.kind];
          addFloatText(p.c, p.r, `Nhặt ${meta.emoji}`, '#df6d22');
          updateHud();
        }
      }

      // Pick up Key
      if (!state.hasKey && p.r === state.keyPos.r && p.c === state.keyPos.c) {
        state.hasKey = true;
        sound.match(3);
        addFloatText(p.c, p.r, '🔑 ĐÃ LẤY CHÌA!', '#e09b00');
        updateHud();
      }

      // Unlock Cage & rescue Bé Ngọc
      if (state.hasKey && !state.ngocRescued && Math.abs(p.r - state.cagePos.r) + Math.abs(p.c - state.cagePos.c) <= 1) {
        state.ngocRescued = true;
        p.carrying = true;
        sound.rescue();
        addFloatText(state.cagePos.c, state.cagePos.r, '🐰 BẾ NGỌC CHẠY RA CỬA!', '#e25380');
        updateHud();
      }

      // Escape back out through the SAME front door (or porch outside it)!
      if (state.ngocRescued && p.carrying && ((p.r === state.doorPos.r && p.c === state.doorPos.c) || isOutdoor(p.r, p.c))) {
        if (state.stageIdx + 1 < STAGES.length) {
          sound.win();
          const nextIdx = state.stageIdx + 1;
          showToast(`🎉 Giải cứu thành công ${STAGES[state.stageIdx].name}!`);
          state = buildStageState(nextIdx, state.lives, state.elapsed);
          throwAiming = false;
          thiefAccum = 0;
          resizeCanvas();
          updateHud();
          if (broadcast && isMultiplayer() && isAuthority()) {
            net.sendReliable('rn:next_stage', { stageIdx: nextIdx, lives: state.lives, elapsed: state.elapsed });
          }
          return;
        } else {
          finishGame(true);
          if (broadcast && isMultiplayer() && isAuthority()) {
            net.sendReliable('rn:end', { won: true, elapsed: state.elapsed, lives: state.lives });
          }
          return;
        }
      }
    }
  }

  function handleCaught() {
    if (!state || state.ended) return;
    sound.caught();
    state.lives--;
    addFloatText(state.players[0].c, state.players[0].r, '🚨 TRỘM PHÁT HIỆN!', '#ff5c6c');
    if (state.lives <= 0) {
      finishGame(false);
      return;
    }
    state.players.forEach((p) => {
      p.r = p.startR;
      p.c = p.startC;
      p.vr = p.startR;
      p.vc = p.startC;
      if (p.carrying) {
        p.carrying = false;
        state.ngocRescued = false;
      }
    });
    throwAiming = false;
    updateHud();
    showToast('🚨 Bị bọn trộm chiếu đèn thấy! Lẻn lại từ ngoài cửa nhé!');
  }

  // Random unpredictable thief roaming (Authority decides, syncs cleanly to Guest!)
  function stepThievesAuthority() {
    if (!state || state.ended) return;

    for (const th of state.thieves) {
      const prevR = th.r;
      const prevC = th.c;

      if (th.lureTicks > 0) {
        th.lureTicks--;
        const dr = Math.sign(th.lureR - th.r);
        const dc = Math.sign(th.lureC - th.c);
        if (dr !== 0 && !isWall(th.r + dr, th.c) && !isOutdoor(th.r + dr, th.c)) {
          th.r += dr;
          th.dir = dr < 0 ? 0 : 2;
        } else if (dc !== 0 && !isWall(th.r, th.c + dc) && !isOutdoor(th.r, th.c + dc)) {
          th.c += dc;
          th.dir = dc > 0 ? 1 : 3;
        } else {
          // Arrived near noise: look around curiously!
          th.dir = (th.dir + 1) % 4;
        }
        th.angle = DIR_VEC[th.dir].angle;
        continue;
      }

      if (th.pauseTicks > 0) {
        th.pauseTicks--;
        // Sweep flashlight to a random direction while pausing
        th.dir = (th.dir + (Math.random() < 0.5 ? 1 : 3)) % 4;
        th.angle = DIR_VEC[th.dir].angle;
        continue;
      }

      // 20% chance to pause briefly and look around unpredictably
      if (Math.random() < 0.2) {
        th.pauseTicks = 1 + Math.floor(Math.random() * 2);
        th.dir = Math.floor(Math.random() * 4);
        th.angle = DIR_VEC[th.dir].angle;
        continue;
      }

      // Gather valid indoor floor moves (thieves stay inside hideout, never walk out onto porch)
      const validDirs = [];
      for (let d = 0; d < 4; d++) {
        const nr = th.r + DIR_VEC[d].dr;
        const nc = th.c + DIR_VEC[d].dc;
        if (!isWall(nr, nc) && !isOutdoor(nr, nc) && state.floor[nr][nc] !== 'D') {
          validDirs.push(d);
        }
      }
      if (validDirs.length > 0) {
        const reverseDir = (th.dir + 2) % 4;
        const nonReverse = validDirs.filter((d) => d !== reverseDir);
        const pool = nonReverse.length > 0 ? nonReverse : validDirs;
        const chosen = pool[Math.floor(Math.random() * pool.length)];
        th.dir = chosen;
        th.r += DIR_VEC[chosen].dr;
        th.c += DIR_VEC[chosen].dc;
        th.angle = DIR_VEC[chosen].angle;
      }
    }

    if (isMultiplayer()) {
      net.sendFast('rn:thieves', state.thieves.map((t) => ({
        r: t.r, c: t.c, dir: t.dir, lureTicks: t.lureTicks,
      })));
    }
  }

  function tryMovePlayer(pi, dr, dc, isLocal = true) {
    if (!state || state.ended) return;
    const p = state.players[pi];
    if (!p) return;
    const nr = p.r + dr;
    const nc = p.c + dc;
    if (isWall(nr, nc)) {
      if (isLocal) sound.wrong();
      return;
    }
    if (!state.ngocRescued && !state.hasKey && nr === state.cagePos.r && nc === state.cagePos.c) {
      if (isLocal) {
        sound.wrong();
        showToast('🔒 Cần nhặt chìa khóa 🔑 trước mới mở lồng được!');
      }
      return;
    }

    p.r = nr;
    p.c = nc;
    if (isLocal) {
      sound.pop();
      stepCooldown = 0.13;
      if (isMultiplayer()) {
        net.sendReliable('rn:move', { pi, r: nr, c: nc });
      }
    }
    checkObjectives(true);
  }

  function throwNoiseItem(pi, r, c, isLocal = true) {
    if (!state || state.ended) return;
    const p = state.players[pi];
    if (!p || !p.itemKind || isWall(r, c) || isOutdoor(r, c)) return;

    const meta = NOISE_META[p.itemKind];
    p.itemKind = null;
    throwAiming = false;
    sound.boing();
    addFloatText(c, r, `${meta.emoji} ${meta.soundText}`, '#df6d22');
    noiseRipples.push({
      x: (c + 0.5) * tileSize,
      y: (r + 0.5) * tileSize,
      r: 6,
      maxR: tileSize * 3.2,
      life: 0.75,
    });

    // Alert all thieves within 5 tiles (closest investigates longest)
    let closest = null;
    let bestD = 999;
    for (const th of state.thieves) {
      const d = Math.abs(th.r - r) + Math.abs(th.c - c);
      if (d < bestD) { bestD = d; closest = th; }
    }
    if (closest) {
      closest.lureR = r;
      closest.lureC = c;
      closest.lureTicks = 6;
      closest.pauseTicks = 0;
    }

    if (isLocal && isMultiplayer()) {
      net.sendReliable('rn:throw', { pi, r, c });
    }
    updateHud();
  }

  function finishGame(won) {
    if (!state || state.ended) return;
    state.ended = true;
    state.won = won;
    running = false;
    cancelAnimationFrame(rafId);

    const sec = Math.max(1, Math.round(state.elapsed));
    if (won) {
      sound.win();
      const score = Math.max(100, 1200 - sec * 6 + state.lives * 150);
      saveBest(score, `3/3 Hang ổ • ${sec}s`);
      if (isAuthority()) awardSessionPoint(mode === 'coop' ? 'both' : 'p1');
    } else {
      sound.caught();
    }

    ovPhoto.src = photos.getRandom('medium').src;
    ovStats.classList.remove('hidden');
    ovTitle.textContent = won ? '🎉 Giải Cứu Bé Ngọc Thành Công!' : '🚨 Bị Bọn Trộm Tóm Mất Rồi!';
    ovDesc.textContent = won
      ? 'Đỉnh cao lén lút! Hai bạn đã bế bé Ngọc thoát khỏi hang ổ bọn trộm an toàn! 🐰✨'
      : 'Nhớ nhặt 🪨 đá / 🍾 chai / 🥫 lon trên sàn ném dụ bọn trộm quay đi chỗ khác nhé!';
    ovStats.innerHTML = `
      <div class="stat-box"><span>Tiến độ</span><strong>${won ? '3/3 Màn' : `Màn ${state.stageIdx + 1}/3`}</strong></div>
      <div class="stat-box"><span>Thời gian</span><strong>${sec}s</strong></div>
      <div class="stat-box"><span>Tim còn lại</span><strong>${Math.max(0, state.lives)} ❤️</strong></div>
    `;

    renderModeSelector();
    overlay.classList.remove('hidden');
  }

  function drawScene(dt) {
    const rect = wrap.getBoundingClientRect();
    g.clearRect(0, 0, rect.width, rect.height);
    if (!state) return;

    g.save();
    g.translate(offsetX, offsetY);

    // Smooth visual interpolation
    const lerp = 1 - Math.exp(-16 * dt);
    state.players.forEach((p) => {
      p.vr += (p.r - p.vr) * lerp;
      p.vc += (p.c - p.vc) * lerp;
    });
    state.thieves.forEach((th) => {
      th.vr += (th.r - th.vr) * lerp;
      th.vc += (th.c - th.vc) * lerp;
      th.visAngle += normAngleDiff(th.angle, th.visAngle) * Math.min(1, dt * 10);
    });

    // 1. Robbery Bob–style Top-Down Floor-Plan Tiles
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const ch = state.floor[r][c];
        const x = c * tileSize;
        const y = r * tileSize;

        if (ch === 'g') {
          // Outdoor grass porch (safe area outside front door)
          g.fillStyle = (r + c) % 2 === 0 ? '#cbecc0' : '#c0e5b4';
          g.fillRect(x, y, tileSize, tileSize);
        } else if (ch === '#') {
          // Thick architectural wall with 3D top bevel
          g.fillStyle = '#53435c';
          g.fillRect(x, y, tileSize, tileSize);
          g.fillStyle = '#6c5a77';
          g.fillRect(x + 2, y + 2, tileSize - 4, tileSize - 7);
          g.fillStyle = '#3f3247';
          g.fillRect(x, y + tileSize - 5, tileSize, 5);
        } else if (ch === 'D') {
          // Front Doorway threshold mat
          g.fillStyle = '#e8cda5';
          g.fillRect(x, y, tileSize, tileSize);
          g.fillStyle = state.ngocRescued ? '#6be09a' : '#c48f5a';
          g.fillRect(x + 4, y + tileSize * 0.36, tileSize - 8, tileSize * 0.28);
        } else if (ch === 't') {
          // Checkered hallway carpet/tiles
          g.fillStyle = (r + c) % 2 === 0 ? '#f4e6eb' : '#ecd9e1';
          g.fillRect(x, y, tileSize, tileSize);
        } else {
          // Warm wooden floorboards
          g.fillStyle = (r + c) % 2 === 0 ? '#f7ebd8' : '#f1e1c8';
          g.fillRect(x, y, tileSize, tileSize);
          g.strokeStyle = 'rgba(145, 108, 72, 0.14)';
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(x, y + tileSize * 0.5);
          g.lineTo(x + tileSize, y + tileSize * 0.5);
          g.stroke();
        }

        if (throwAiming && ch !== '#' && ch !== 'g') {
          g.strokeStyle = 'rgba(255, 148, 77, 0.42)';
          g.lineWidth = 1.5;
          g.strokeRect(x + 2, y + 2, tileSize - 4, tileSize - 4);
        }
      }
    }

    // 2. Raycasted Fan-Shaped Flashlight Vision Cones (cánh quạt, clipped cleanly by walls!)
    for (const th of state.thieves) {
      const ox = th.vc + 0.5;
      const oy = th.vr + 0.5;
      const halfCone = (31 * Math.PI) / 180;
      const maxRange = 2.75;
      const rays = 24;

      g.save();
      g.beginPath();
      g.moveTo(ox * tileSize, oy * tileSize);
      for (let i = 0; i <= rays; i++) {
        const a = th.visAngle - halfCone + (halfCone * 2 * i) / rays;
        const hit = castVisionRay(ox, oy, a, maxRange);
        g.lineTo(hit.x * tileSize, hit.y * tileSize);
      }
      g.closePath();

      const grad = g.createRadialGradient(
        ox * tileSize, oy * tileSize, tileSize * 0.15,
        ox * tileSize, oy * tileSize, maxRange * tileSize
      );
      if (th.lureTicks > 0) {
        grad.addColorStop(0, 'rgba(255, 196, 66, 0.48)');
        grad.addColorStop(1, 'rgba(255, 196, 66, 0.05)');
      } else {
        grad.addColorStop(0, 'rgba(255, 78, 96, 0.48)');
        grad.addColorStop(1, 'rgba(255, 78, 96, 0.05)');
      }
      g.fillStyle = grad;
      g.fill();
      g.strokeStyle = th.lureTicks > 0 ? 'rgba(230, 155, 0, 0.35)' : 'rgba(255, 78, 96, 0.35)';
      g.lineWidth = 1.5;
      g.stroke();
      g.restore();
    }

    // 3. Sound Wave Ripples from thrown noise items
    for (let i = noiseRipples.length - 1; i >= 0; i--) {
      const rp = noiseRipples[i];
      rp.life -= dt;
      if (rp.life <= 0) { noiseRipples.splice(i, 1); continue; }
      rp.r += (rp.maxR - rp.r) * Math.min(1, dt * 6);
      g.save();
      g.globalAlpha = Math.max(0, rp.life / 0.75);
      g.strokeStyle = '#ff944d';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }

    g.textAlign = 'center';
    g.textBaseline = 'middle';

    // 4. Front Door badge
    const dx = (state.doorPos.c + 0.5) * tileSize;
    const dy = (state.doorPos.r + 0.5) * tileSize;
    g.font = `${Math.round(tileSize * 0.52)}px sans-serif`;
    g.fillText('🚪', dx, dy);

    // 5. Scattered Noise Items (🪨 / 🍾 / 🥫)
    for (const it of state.pickups) {
      if (it.taken) continue;
      const ix = (it.c + 0.5) * tileSize;
      const iy = (it.r + 0.5) * tileSize;
      g.fillStyle = 'rgba(255, 255, 255, 0.75)';
      g.beginPath();
      g.arc(ix, iy, tileSize * 0.28, 0, Math.PI * 2);
      g.fill();
      g.font = `${Math.round(tileSize * 0.44)}px sans-serif`;
      g.fillText(NOISE_META[it.kind].emoji, ix, iy + 1);
    }

    // 6. Key
    if (!state.hasKey) {
      const kx = (state.keyPos.c + 0.5) * tileSize;
      const ky = (state.keyPos.r + 0.5) * tileSize + Math.sin(state.elapsed * 5) * 3;
      g.fillStyle = 'rgba(255, 215, 102, 0.45)';
      g.beginPath();
      g.arc(kx, ky, tileSize * 0.34, 0, Math.PI * 2);
      g.fill();
      g.font = `${Math.round(tileSize * 0.5)}px sans-serif`;
      g.fillText('🔑', kx, ky + 1);
    }

    // 7. Bé Ngọc inside Cage (2D SVG sprite!)
    if (!state.ngocRescued) {
      const cx = (state.cagePos.c + 0.5) * tileSize;
      const cy = (state.cagePos.r + 0.5) * tileSize;
      const s = tileSize * 0.86;
      if (sprNgoc.complete && sprNgoc.naturalWidth > 0) {
        g.drawImage(sprNgoc, cx - s / 2, cy - s / 2, s, s);
      }
      // Cage bars
      const half = tileSize * 0.42;
      g.strokeStyle = state.hasKey ? '#45c47a' : '#5e506b';
      g.lineWidth = 2.6;
      g.strokeRect(cx - half, cy - half, half * 2, half * 2);
      g.beginPath();
      g.moveTo(cx - half * 0.35, cy - half);
      g.lineTo(cx - half * 0.35, cy + half);
      g.moveTo(cx + half * 0.35, cy - half);
      g.lineTo(cx + half * 0.35, cy + half);
      g.stroke();
    }

    // 8. Thieves (2D Burglar SVG Sprite rotated along facing angle!)
    for (const th of state.thieves) {
      const gx = (th.vc + 0.5) * tileSize;
      const gy = (th.vr + 0.5) * tileSize;
      const s = tileSize * 0.92;
      g.save();
      g.translate(gx, gy);
      g.rotate(th.visAngle);
      if (sprThief.complete && sprThief.naturalWidth > 0) {
        g.drawImage(sprThief, -s / 2, -s / 2, s, s);
      }
      g.restore();

      if (th.lureTicks > 0) {
        g.font = `900 ${Math.round(tileSize * 0.38)}px Nunito, sans-serif`;
        g.fillStyle = '#e09b00';
        g.fillText('❓', gx, gy - tileSize * 0.45);
      }
    }

    // 9. Rescuers (2D SVG sprites: 🎀 Em & 🧣 Anh!)
    const hostIsAnh = (net.role === 'guest') ? (net.peerName === 'Anh') : (net.playerName === 'Anh');
    state.players.forEach((p, idx) => {
      const px = (p.vc + 0.5) * tileSize;
      const py = (p.vr + 0.5) * tileSize;
      const isAnh = idx === 0 ? hostIsAnh : !hostIsAnh;
      const spr = isAnh ? sprAnh : sprEm;
      const s = tileSize * 0.9;

      if (spr.complete && spr.naturalWidth > 0) {
        g.drawImage(spr, px - s / 2, py - s / 2, s, s);
      }

      // Carried Bé Ngọc 2D sprite hopping right beside rescuer!
      if (p.carrying && sprNgoc.complete && sprNgoc.naturalWidth > 0) {
        const ns = tileSize * 0.52;
        g.drawImage(sprNgoc, px + tileSize * 0.08, py - tileSize * 0.46, ns, ns);
      }
    });

    // Floating texts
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

  function loop(ts) {
    if (!running) return;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    if (state && !state.ended) {
      state.elapsed += dt;
      if (stepCooldown > 0) stepCooldown = Math.max(0, stepCooldown - dt);

      if (isAuthority()) {
        thiefAccum += dt;
        if (thiefAccum >= 0.72) {
          thiefAccum -= 0.72;
          stepThievesAuthority();
        }
        // Continuous fan-cone vision detection!
        for (const th of state.thieves) {
          for (const p of state.players) {
            if (isPlayerInThiefCone(p, th)) {
              handleCaught();
              if (isMultiplayer()) {
                net.sendReliable('rn:caught', { lives: state.lives, ended: state.ended });
              }
              break;
            }
          }
          if (state.ended) break;
        }
      }
    }

    drawScene(dt);
    if (running) rafId = requestAnimationFrame(loop);
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!running || !state || state.ended) return;
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const col = Math.floor((e.clientX - rect.left - offsetX) / tileSize);
    const row = Math.floor((e.clientY - rect.top - offsetY) / tileSize);
    if (row < 0 || row >= state.rows || col < 0 || col >= state.cols) return;

    const pi = myPlayerIdx();
    if (throwAiming) {
      if (isWall(row, col) || isOutdoor(row, col)) {
        sound.wrong();
        showToast('Hãy chọn 1 ô sàn bên trong hang ổ để ném gây tiếng động!');
        return;
      }
      throwNoiseItem(pi, row, col, true);
      return;
    }

    if (stepCooldown > 0) return;
    const me = state.players[pi];
    if (!me) return;

    const dr = row - me.r;
    const dc = col - me.c;
    if (dr === 0 && dc === 0) return;
    if (Math.abs(dr) >= Math.abs(dc)) {
      tryMovePlayer(pi, Math.sign(dr), 0, true);
    } else {
      tryMovePlayer(pi, 0, Math.sign(dc), true);
    }
  });

  const onKeyDown = (e) => {
    if (!running || !state || state.ended || stepCooldown > 0) return;
    const pi = myPlayerIdx();
    if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); tryMovePlayer(pi, -1, 0, true); }
    else if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); tryMovePlayer(pi, 1, 0, true); }
    else if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); tryMovePlayer(pi, 0, -1, true); }
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); tryMovePlayer(pi, 0, 1, true); }
  };
  window.addEventListener('keydown', onKeyDown);

  btnThrow.addEventListener('click', () => {
    if (!running || !state || state.ended) return;
    const me = state.players[myPlayerIdx()];
    if (!me?.itemKind) return;
    sound.pop();
    throwAiming = !throwAiming;
    updateHud();
  });

  btnStart.addEventListener('click', () => {
    if (isMultiplayer() && !net.isHost()) {
      net.sendReliable('rn:req_start', {});
      showToast('Đã báo chủ phòng sẵn sàng đột nhập! 🕵️');
      return;
    }
    startGame(false);
  });

  renderModeSelector();
  state = buildStageState(0);
  resizeCanvas();
  drawScene(0.016);

  return {
    onNetMessage(msg) {
      if (msg.type === 'rn:mode') {
        if (running && mode === 'solo') return;
        mode = msg.payload.mode;
        renderModeSelector();
      } else if (msg.type === 'rn:req_start' && isMultiplayer() && net.isHost() && !running) {
        startGame(false);
      } else if (msg.type === 'rn:start') {
        if (msg.payload?.mode === 'solo') return;
        if (running && mode === 'solo') return;
        startGame(true, msg.payload);
      } else if (msg.type === 'rn:move' && isMultiplayer() && state && !state.ended) {
        const p = state.players[msg.payload.pi];
        if (p) {
          p.r = msg.payload.r;
          p.c = msg.payload.c;
          checkObjectives(false);
        }
      } else if (msg.type === 'rn:thieves' && isMultiplayer() && !isAuthority() && state && Array.isArray(msg.payload)) {
        msg.payload.forEach((td, i) => {
          const th = state.thieves[i];
          if (th) {
            th.r = td.r;
            th.c = td.c;
            th.dir = td.dir;
            th.angle = DIR_VEC[td.dir]?.angle ?? th.angle;
            th.lureTicks = td.lureTicks;
          }
        });
      } else if (msg.type === 'rn:throw' && isMultiplayer() && state && !state.ended) {
        throwNoiseItem(msg.payload.pi, msg.payload.r, msg.payload.c, false);
      } else if (msg.type === 'rn:caught' && isMultiplayer() && !isAuthority() && state && !state.ended) {
        handleCaught();
      } else if (msg.type === 'rn:next_stage' && isMultiplayer() && !isAuthority() && state) {
        sound.win();
        state = buildStageState(msg.payload.stageIdx, msg.payload.lives, msg.payload.elapsed);
        throwAiming = false;
        thiefAccum = 0;
        resizeCanvas();
        updateHud();
        showToast(`🎉 Sang ${STAGES[state.stageIdx].name}!`);
      } else if (msg.type === 'rn:end' && isMultiplayer() && !isAuthority() && state) {
        state.elapsed = msg.payload.elapsed;
        state.lives = msg.payload.lives;
        finishGame(Boolean(msg.payload.won));
      }
    },
    destroy() {
      running = false;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
    },
  };
}
