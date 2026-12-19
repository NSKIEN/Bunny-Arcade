// Game 5: 🕵️ Giải Cứu Bé Ngọc (Top-down Grid Stealth Co-op — Distract Guards, Unlock Cage, Escape!)

// Map legend: '.' floor, '#' wall/furniture, 'K' key, 'C' cage(Ngọc), 'E' exit, '1' P1 start, '2' P2 start
const STAGES = [
  {
    name: 'Màn 1 • Phòng Khách',
    grid: [
      '#######',
      '#E...K#',
      '#.#.#.#',
      '#.....#',
      '#..#..#',
      '#.#C#.#',
      '#.....#',
      '#1...2#',
      '#######',
    ],
    guards: [
      { path: [[3, 1], [3, 2], [3, 3], [3, 4], [3, 5], [3, 4], [3, 3], [3, 2]] },
    ],
    decoys: 3,
  },
  {
    name: 'Màn 2 • Hành Lang Tắm',
    grid: [
      '#######',
      '#E.#.C#',
      '#..#..#',
      '#.....#',
      '#.#.#.#',
      '#..K..#',
      '#.#.#.#',
      '#1...2#',
      '#######',
    ],
    guards: [
      { path: [[3, 1], [3, 2], [3, 3], [3, 4], [3, 5], [3, 4], [3, 3], [3, 2]] },
      { path: [[5, 5], [5, 4], [5, 3], [5, 2], [5, 1], [5, 2], [5, 3], [5, 4]] },
    ],
    decoys: 4,
  },
  {
    name: 'Màn 3 • Kho Cà Rốt',
    grid: [
      '########',
      '#E..#C.#',
      '#.#....#',
      '#...##.#',
      '#.#....#',
      '#....#.#',
      '#.##.K.#',
      '#......#',
      '#1....2#',
      '########',
    ],
    guards: [
      { path: [[2, 3], [2, 4], [2, 5], [2, 6], [2, 5], [2, 4]] },
      { path: [[5, 1], [5, 2], [5, 3], [5, 4], [5, 3], [5, 2]] },
      { path: [[7, 6], [7, 5], [7, 4], [7, 3], [7, 2], [7, 1], [7, 2], [7, 3], [7, 4], [7, 5]] },
    ],
    decoys: 5,
  },
];

export function createRescueNgocGame(container, ctx) {
  const { photos, sound, net, showToast, saveBest, awardSessionPoint } = ctx;

  let mode = net.isConnected() ? 'coop' : 'solo'; // 'solo' | 'coop'
  let running = false;
  let rafId = null;
  let lastTs = 0;

  const ngocMeta = photos.getRandom('medium');
  let ngocImg = null;
  photos.loadImageElement(ngocMeta.src).then((im) => { ngocImg = im; });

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
        <button class="btn btn-carrot btn-sm" id="rn-btn-decoy">🥕 Ném mồi (3)</button>
        <span class="arena-hint" id="rn-hint" style="margin:0">Chạm hướng cần đi (hoặc phím WASD)</span>
      </div>

      <div class="mg-overlay" id="rn-overlay">
        <img class="mg-overlay-photo" id="rn-ov-photo" src="${ngocMeta.src}" alt="Bé Ngọc" />
        <h2 id="rn-ov-title">🕵️ Giải Cứu Bé Ngọc!</h2>
        <p id="rn-ov-desc">
          Bé Ngọc bị nhốt trong lồng! Tránh ánh đèn đỏ của <strong>lính canh</strong>, bấm <strong>🥕 Ném mồi</strong> để dụ lính ra chỗ khác, nhặt <strong>🔑 Chìa khóa</strong> → mở lồng bế Ngọc chạy ra <strong>🚪 Cửa thoát</strong>!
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
  const btnDecoy = container.querySelector('#rn-btn-decoy');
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
  let decoyAiming = false;
  let guardAccum = 0;
  let stepCooldown = 0;
  let floatTexts = [];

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
    const cols = state ? state.cols : 7;
    tileSize = Math.floor(Math.min((rect.width - 12) / cols, (rect.height - 12) / rows));
    tileSize = Math.max(28, Math.min(68, tileSize));
    offsetX = Math.floor((rect.width - cols * tileSize) / 2);
    offsetY = Math.floor((rect.height - rows * tileSize) / 2);
  }

  const ro = new ResizeObserver(resizeCanvas);
  ro.observe(wrap);

  function addFloatText(c, r, text, color = '#e25380') {
    floatTexts.push({ x: (c + 0.5) * tileSize, y: (r + 0.3) * tileSize, text, color, life: 1.0 });
  }

  function renderModeSelector() {
    const conn = net.isConnected();
    if (!conn && mode !== 'solo') mode = 'solo';

    const opts = [
      { id: 'solo', label: '🐰 1 Người', sub: '3 màn lén lút • Ném cà rốt dụ lính', enabled: true },
      { id: 'coop', label: '💕 2P Lén Lút Co-op', sub: '1 người dụ lính • 1 người cứu Ngọc!', enabled: conn },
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
    let p1Start = { r: rows - 2, c: 1 };
    let p2Start = { r: rows - 2, c: cols - 2 };
    let keyPos = { r: 1, c: cols - 2 };
    let cagePos = { r: 3, c: 3 };
    let exitPos = { r: 1, c: 1 };

    const grid = def.grid.map((rowStr, r) =>
      rowStr.split('').map((ch, c) => {
        if (ch === '1') { p1Start = { r, c }; return '.'; }
        if (ch === '2') { p2Start = { r, c }; return '.'; }
        if (ch === 'K') { keyPos = { r, c }; return '.'; }
        if (ch === 'C') { cagePos = { r, c }; return '.'; }
        if (ch === 'E') { exitPos = { r, c }; return '.'; }
        return ch;
      })
    );

    const players = [
      { r: p1Start.r, c: p1Start.c, vr: p1Start.r, vc: p1Start.c, startR: p1Start.r, startC: p1Start.c, carrying: false },
    ];
    if (mode === 'coop') {
      players.push({ r: p2Start.r, c: p2Start.c, vr: p2Start.r, vc: p2Start.c, startR: p2Start.r, startC: p2Start.c, carrying: false });
    }

    const guards = def.guards.map((gd) => {
      const [r0, c0] = gd.path[0];
      const [r1, c1] = gd.path[1] || gd.path[0];
      return {
        path: gd.path,
        idx: 0,
        r: r0,
        c: c0,
        vr: r0,
        vc: c0,
        dr: Math.sign(r1 - r0),
        dc: Math.sign(c1 - c0),
        lureTicks: 0,
        lureR: -1,
        lureC: -1,
      };
    });

    return {
      mode,
      stageIdx,
      rows,
      cols,
      grid,
      players,
      guards,
      keyPos,
      hasKey: false,
      cagePos,
      ngocRescued: false,
      exitPos,
      decoysLeft: def.decoys,
      activeDecoy: null, // { r, c, ticks }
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
    decoyAiming = false;
    guardAccum = 0;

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
    return state.grid[r][c] === '#';
  }

  function updateHud() {
    if (!state) return;
    hudStage.textContent = `🕵️ Màn ${state.stageIdx + 1}/${STAGES.length}`;
    if (!state.hasKey) hudObj.textContent = '🔑 Nhặt chìa khóa';
    else if (!state.ngocRescued) hudObj.textContent = '🐰 Mở lồng cứu Ngọc!';
    else hudObj.textContent = '🚪 Bế Ngọc ra cửa thoát!';

    hudLives.textContent = '❤️'.repeat(Math.max(0, state.lives)) + '🤍'.repeat(Math.max(0, 3 - state.lives));

    btnDecoy.textContent = decoyAiming
      ? '🎯 Chọn ô để ném!'
      : `🥕 Ném mồi (${state.decoysLeft})`;
    btnDecoy.classList.toggle('btn-pink', decoyAiming);
    btnDecoy.classList.toggle('btn-carrot', !decoyAiming);
    btnDecoy.disabled = state.decoysLeft <= 0 && !decoyAiming;
    hintEl.textContent = decoyAiming
      ? 'Chạm vào 1 ô sàn trống để ném cà rốt dụ lính canh!'
      : 'Chạm hướng muốn đi (hoặc phím WASD)';
  }

  function getGuardVisionCells(gd) {
    const cells = [];
    const dr = gd.dr || 0;
    const dc = gd.dc || 0;
    if (dr === 0 && dc === 0) return cells;
    for (let step = 1; step <= 2; step++) {
      const nr = gd.r + dr * step;
      const nc = gd.c + dc * step;
      if (isWall(nr, nc)) break;
      cells.push([nr, nc]);
    }
    return cells;
  }

  function checkObjectivesAndCapture(broadcast = true) {
    if (!state || state.ended) return;

    for (let pi = 0; pi < state.players.length; pi++) {
      const p = state.players[pi];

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
        addFloatText(state.cagePos.c, state.cagePos.r, '🐰 BẾ NGỌC CHẠY THÔI!', '#e25380');
        updateHud();
      }

      // Reach Exit while carrying Ngọc!
      if (state.ngocRescued && p.carrying && p.r === state.exitPos.r && p.c === state.exitPos.c) {
        if (state.stageIdx + 1 < STAGES.length) {
          sound.win();
          const nextIdx = state.stageIdx + 1;
          showToast(`🎉 Qua ${STAGES[state.stageIdx].name}! Sang màn tiếp theo!`);
          state = buildStageState(nextIdx, state.lives, state.elapsed);
          decoyAiming = false;
          guardAccum = 0;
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

    // Only Authority checks guard capture to keep both devices 100% consistent
    if (!isAuthority()) return;

    for (const gd of state.guards) {
      const vision = [[gd.r, gd.c], ...getGuardVisionCells(gd)];
      for (const p of state.players) {
        if (vision.some(([vr, vc]) => vr === p.r && vc === p.c)) {
          handleCaught();
          if (isMultiplayer()) {
            net.sendReliable('rn:caught', { lives: state.lives, ended: state.ended });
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
    addFloatText(state.players[0].c, state.players[0].r, '🚨 BỊ PHÁT HIỆN!', '#ff5c6c');
    if (state.lives <= 0) {
      finishGame(false);
      return;
    }
    // Reset players to start (keep key if already grabbed, return Ngọc to cage if carrying)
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
    updateHud();
    showToast('🚨 Lính canh thấy rồi! Lẻn lại từ cửa nhé!');
  }

  function stepGuards() {
    if (!state || state.ended) return;

    if (state.activeDecoy) {
      state.activeDecoy.ticks--;
      if (state.activeDecoy.ticks <= 0) state.activeDecoy = null;
    }

    for (const gd of state.guards) {
      const prevR = gd.r;
      const prevC = gd.c;

      if (gd.lureTicks > 0) {
        gd.lureTicks--;
        // Walk 1 step closer to decoy
        const dr = Math.sign(gd.lureR - gd.r);
        const dc = Math.sign(gd.lureC - gd.c);
        if (dr !== 0 && !isWall(gd.r + dr, gd.c)) {
          gd.r += dr;
        } else if (dc !== 0 && !isWall(gd.r, gd.c + dc)) {
          gd.c += dc;
        }
        if (gd.r !== prevR || gd.c !== prevC) {
          gd.dr = Math.sign(gd.r - prevR);
          gd.dc = Math.sign(gd.c - prevC);
        }
      } else {
        // Patrol along fixed path (or walk back toward path[idx])
        const [tr, tc] = gd.path[gd.idx];
        if (gd.r === tr && gd.c === tc) {
          gd.idx = (gd.idx + 1) % gd.path.length;
        }
        const [nr, nc] = gd.path[gd.idx];
        const dr = Math.sign(nr - gd.r);
        const dc = Math.sign(nc - gd.c);
        if (dr !== 0 && !isWall(gd.r + dr, gd.c)) gd.r += dr;
        else if (dc !== 0 && !isWall(gd.r, gd.c + dc)) gd.c += dc;
        if (gd.r !== prevR || gd.c !== prevC) {
          gd.dr = Math.sign(gd.r - prevR);
          gd.dc = Math.sign(gd.c - prevC);
        }
      }
    }

    checkObjectivesAndCapture(true);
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
    // Cannot walk directly onto locked cage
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
    checkObjectivesAndCapture(true);
  }

  function tossDecoy(r, c, isLocal = true) {
    if (!state || state.ended) return;
    if (state.decoysLeft <= 0 || isWall(r, c)) return;
    state.decoysLeft--;
    state.activeDecoy = { r, c, ticks: 6 };
    decoyAiming = false;
    sound.boing();
    addFloatText(c, r, '🥕 CÀ RỐT ĐÂY!', '#df6d22');

    // Lure the closest guard!
    let bestGuard = null;
    let bestDist = 999;
    for (const gd of state.guards) {
      const d = Math.abs(gd.r - r) + Math.abs(gd.c - c);
      if (d < bestDist) {
        bestDist = d;
        bestGuard = gd;
      }
    }
    if (bestGuard) {
      bestGuard.lureR = r;
      bestGuard.lureC = c;
      bestGuard.lureTicks = 6;
    }

    if (isLocal && isMultiplayer()) {
      net.sendReliable('rn:decoy', { r, c });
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
      const score = Math.max(100, 1000 - sec * 6 + state.lives * 150);
      saveBest(score, `3/3 Màn • ${sec}s`);
      if (isAuthority()) awardSessionPoint(mode === 'coop' ? 'both' : 'p1');
    } else {
      sound.caught();
    }

    ovPhoto.src = photos.getRandom('medium').src;
    ovStats.classList.remove('hidden');
    ovTitle.textContent = won ? '🎉 Giải Cứu Bé Ngọc Thành Công!' : '🚨 Bị Lính Canh Tóm Mất Rồi!';
    ovDesc.textContent = won
      ? 'Siêu điệp viên! Hai bạn đã bế bé Ngọc tẩu thoát an toàn khỏi 3 màn lén lút! 🐰✨'
      : 'Đừng quên bấm 🥕 Ném mồi dụ lính canh quay đi chỗ khác rồi hãy lẻn qua nhé!';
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

    // Smooth visual interpolation of players & guards between tiles
    const lerp = 1 - Math.exp(-18 * dt);
    state.players.forEach((p) => {
      p.vr += (p.r - p.vr) * lerp;
      p.vc += (p.c - p.vc) * lerp;
    });
    state.guards.forEach((gd) => {
      gd.vr += (gd.r - gd.vr) * lerp;
      gd.vc += (gd.c - gd.vc) * lerp;
    });

    // Draw floor & walls
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const x = c * tileSize;
        const y = r * tileSize;
        if (state.grid[r][c] === '#') {
          g.fillStyle = '#d9c8e6';
          g.fillRect(x + 1, y + 1, tileSize - 2, tileSize - 2);
          g.fillStyle = '#c4aed6';
          g.fillRect(x + 1, y + tileSize - 6, tileSize - 2, 5);
        } else {
          g.fillStyle = (r + c) % 2 === 0 ? '#fcf8ff' : '#f4ecfb';
          g.fillRect(x, y, tileSize, tileSize);
          if (decoyAiming) {
            g.strokeStyle = 'rgba(255, 148, 77, 0.35)';
            g.lineWidth = 1;
            g.strokeRect(x + 2, y + 2, tileSize - 4, tileSize - 4);
          }
        }
      }
    }

    // Draw guard vision cones (soft red spotlight)
    for (const gd of state.guards) {
      const cells = getGuardVisionCells(gd);
      g.fillStyle = gd.lureTicks > 0 ? 'rgba(255, 196, 92, 0.34)' : 'rgba(255, 92, 108, 0.28)';
      for (const [vr, vc] of cells) {
        g.fillRect(vc * tileSize + 2, vr * tileSize + 2, tileSize - 4, tileSize - 4);
      }
    }

    g.textAlign = 'center';
    g.textBaseline = 'middle';

    // Exit Door
    const ex = (state.exitPos.c + 0.5) * tileSize;
    const ey = (state.exitPos.r + 0.5) * tileSize;
    g.fillStyle = state.ngocRescued ? 'rgba(92, 209, 152, 0.35)' : 'rgba(180, 180, 200, 0.22)';
    g.beginPath();
    g.arc(ex, ey, tileSize * 0.42, 0, Math.PI * 2);
    g.fill();
    g.font = `${Math.round(tileSize * 0.55)}px sans-serif`;
    g.fillText('🚪', ex, ey + 1);

    // Key
    if (!state.hasKey) {
      const kx = (state.keyPos.c + 0.5) * tileSize;
      const ky = (state.keyPos.r + 0.5) * tileSize + Math.sin(state.elapsed * 5) * 3;
      g.fillStyle = 'rgba(255, 215, 102, 0.38)';
      g.beginPath();
      g.arc(kx, ky, tileSize * 0.36, 0, Math.PI * 2);
      g.fill();
      g.font = `${Math.round(tileSize * 0.52)}px sans-serif`;
      g.fillText('🔑', kx, ky + 1);
    }

    // Active decoy carrot
    if (state.activeDecoy) {
      const dx = (state.activeDecoy.c + 0.5) * tileSize;
      const dy = (state.activeDecoy.r + 0.5) * tileSize;
      g.fillStyle = 'rgba(255, 148, 77, 0.32)';
      g.beginPath();
      g.arc(dx, dy, tileSize * 0.38, 0, Math.PI * 2);
      g.fill();
      g.font = `${Math.round(tileSize * 0.5)}px sans-serif`;
      g.fillText('🥕', dx, dy + 1);
    }

    // Cage + Bé Ngọc (if not yet rescued)
    if (!state.ngocRescued) {
      const cx = (state.cagePos.c + 0.5) * tileSize;
      const cy = (state.cagePos.r + 0.5) * tileSize;
      const r = tileSize * 0.38;
      g.save();
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.clip();
      if (ngocImg) g.drawImage(ngocImg, cx - r, cy - r, r * 2, r * 2);
      else { g.fillStyle = '#fff'; g.fillRect(cx - r, cy - r, r * 2, r * 2); }
      g.restore();

      // Cage bars overlay
      g.strokeStyle = state.hasKey ? '#50c878' : '#7b6888';
      g.lineWidth = 2.5;
      g.strokeRect(cx - r, cy - r, r * 2, r * 2);
      g.beginPath();
      g.moveTo(cx - r * 0.35, cy - r);
      g.lineTo(cx - r * 0.35, cy + r);
      g.moveTo(cx + r * 0.35, cy - r);
      g.lineTo(cx + r * 0.35, cy + r);
      g.stroke();
    }

    // Guards
    for (const gd of state.guards) {
      const gx = (gd.vc + 0.5) * tileSize;
      const gy = (gd.vr + 0.5) * tileSize;
      g.fillStyle = gd.lureTicks > 0 ? '#ffe7a8' : '#ffd1d8';
      g.strokeStyle = gd.lureTicks > 0 ? '#e09b00' : '#ff5c6c';
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(gx, gy, tileSize * 0.36, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.font = `${Math.round(tileSize * 0.48)}px sans-serif`;
      g.fillText(gd.lureTicks > 0 ? '❓' : '👮', gx, gy + 1);
    }

    // Players (🎀 Em = Pink, 🧣 Anh = Blue)
    const hostIsAnh = (net.role === 'guest') ? (net.peerName === 'Anh') : (net.playerName === 'Anh');
    state.players.forEach((p, idx) => {
      const px = (p.vc + 0.5) * tileSize;
      const py = (p.vr + 0.5) * tileSize;
      const isAnh = idx === 0 ? hostIsAnh : !hostIsAnh;
      const col = isAnh ? '#489ce3' : '#ff7aa2';

      g.fillStyle = '#fff';
      g.strokeStyle = col;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(px, py, tileSize * 0.36, 0, Math.PI * 2);
      g.fill();
      g.stroke();

      g.font = `${Math.round(tileSize * 0.46)}px sans-serif`;
      g.fillText(isAnh ? '🧣' : '🎀', px, py + 1);

      // Tiny Bé Ngọc badge riding along when carrying!
      if (p.carrying) {
        const nr = tileSize * 0.22;
        g.save();
        g.beginPath();
        g.arc(px + tileSize * 0.24, py - tileSize * 0.24, nr, 0, Math.PI * 2);
        g.clip();
        if (ngocImg) g.drawImage(ngocImg, px + tileSize * 0.24 - nr, py - tileSize * 0.24 - nr, nr * 2, nr * 2);
        g.restore();
        g.strokeStyle = '#ff7aa2';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(px + tileSize * 0.24, py - tileSize * 0.24, nr, 0, Math.PI * 2);
        g.stroke();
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

      guardAccum += dt;
      if (guardAccum >= 0.65) {
        guardAccum -= 0.65;
        stepGuards();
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

    if (decoyAiming) {
      if (isWall(row, col)) {
        sound.wrong();
        showToast('Hãy chọn 1 ô sàn trống để ném cà rốt nhé!');
        return;
      }
      tossDecoy(row, col, true);
      return;
    }

    if (stepCooldown > 0) return;
    const pi = myPlayerIdx();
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

  btnDecoy.addEventListener('click', () => {
    if (!running || !state || state.ended) return;
    if (state.decoysLeft <= 0) return;
    sound.pop();
    decoyAiming = !decoyAiming;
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
          checkObjectivesAndCapture(false);
        }
      } else if (msg.type === 'rn:decoy' && isMultiplayer() && state && !state.ended) {
        tossDecoy(msg.payload.r, msg.payload.c, false);
      } else if (msg.type === 'rn:caught' && isMultiplayer() && !isAuthority() && state && !state.ended) {
        handleCaught();
      } else if (msg.type === 'rn:next_stage' && isMultiplayer() && !isAuthority() && state) {
        sound.win();
        state = buildStageState(msg.payload.stageIdx, msg.payload.lives, msg.payload.elapsed);
        decoyAiming = false;
        guardAccum = 0;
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
