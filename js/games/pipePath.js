// Game 6: 🛤️ Nối Đường Cho Thỏ Đói (Endless Guaranteed-Solvable Pipe Puzzle — 1P & 2P Co-op)

// Directions: 0=North, 1=East, 2=South, 3=West
const DR = [-1, 0, 1, 0];
const DC = [0, 1, 0, -1];
const OPP = [2, 3, 0, 1];

// Base open ports at rotation = 0
const BASE_PORTS = {
  straight: [1, 3],      // East - West
  corner: [1, 2],        // East - South
  tee: [1, 2, 3],        // East - South - West
  start: [1],            // Always exits East
  goal: [3],             // Always enters West
  rock: [],
};

function getPorts(tile) {
  if (!tile) return [];
  const base = BASE_PORTS[tile.type] || [];
  if (tile.type === 'start' || tile.type === 'goal' || tile.type === 'rock') return base;
  return base.map((d) => (d + tile.rot) % 4);
}

function carveRandomPath(rows, cols, startR, goalR) {
  // Randomized DFS from (startR, 1) to (goalR, cols - 2) so start (0) & goal (cols-1) connect cleanly
  const targetR = goalR;
  const targetC = cols - 2;
  const visited = Array.from({ length: rows }, () => Array(cols).fill(false));
  visited[startR][0] = true;
  visited[goalR][cols - 1] = true;

  const path = [[startR, 0]];

  function dfs(r, c) {
    visited[r][c] = true;
    path.push([r, c]);
    if (r === targetR && c === targetC) {
      path.push([goalR, cols - 1]);
      return true;
    }

    const dirs = [0, 1, 2, 3];
    // Shuffle directions with slight rightward bias so paths are windy yet natural
    for (let i = dirs.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [dirs[i], dirs[j]] = [dirs[j], dirs[i]];
    }

    for (const d of dirs) {
      const nr = r + DR[d];
      const nc = c + DC[d];
      if (nr < 0 || nr >= rows || nc < 1 || nc >= cols - 1) continue;
      if (visited[nr][nc]) continue;
      if (dfs(nr, nc)) return true;
    }

    path.pop();
    return false;
  }

  if (dfs(startR, 1)) return path;

  // Fallback guaranteed L-path if DFS ever backtracked
  const fb = [[startR, 0]];
  let r = startR;
  for (let c = 1; c <= cols - 2; c++) fb.push([r, c]);
  while (r !== goalR) {
    r += Math.sign(goalR - r);
    fb.push([r, cols - 2]);
  }
  fb.push([goalR, cols - 1]);
  return fb;
}

function generateLevel(level) {
  const size = level <= 2 ? 5 : (level <= 5 ? 6 : 7);
  const rows = size;
  const cols = size;
  const startR = Math.floor(Math.random() * rows);
  const goalR = Math.floor(Math.random() * rows);
  const solPath = carveRandomPath(rows, cols, startR, goalR);

  const grid = Array.from({ length: rows }, () => Array(cols).fill(null));

  // Place solution path tiles with exact matching geometry, then scramble rotations
  for (let i = 0; i < solPath.length; i++) {
    const [r, c] = solPath[i];
    if (i === 0) {
      grid[r][c] = { type: 'start', rot: 0, locked: true };
      continue;
    }
    if (i === solPath.length - 1) {
      grid[r][c] = { type: 'goal', rot: 0, locked: true };
      continue;
    }
    const [pr, pc] = solPath[i - 1];
    const [nr, nc] = solPath[i + 1];
    const d1 = DR.findIndex((dr, idx) => r + dr === pr && c + DC[idx] === pc);
    const d2 = DR.findIndex((dr, idx) => r + dr === nr && c + DC[idx] === nc);
    const isStraight = OPP[d1] === d2;
    const type = isStraight ? 'straight' : 'corner';
    const rot = Math.floor(Math.random() * 4);
    grid[r][c] = { type, rot, locked: false, flashOwner: null, flashUntil: 0 };
  }

  // Fill remaining cells with distractors & cute garden obstacles
  const decoEmojis = ['🪨', '🌷', '🌼', '🍄'];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c]) continue;
      if (Math.random() < 0.28) {
        grid[r][c] = {
          type: 'rock',
          rot: 0,
          locked: true,
          emoji: decoEmojis[Math.floor(Math.random() * decoEmojis.length)],
        };
      } else {
        const types = ['straight', 'corner', 'corner', 'tee'];
        grid[r][c] = {
          type: types[Math.floor(Math.random() * types.length)],
          rot: Math.floor(Math.random() * 4),
          locked: false,
          flashOwner: null,
          flashUntil: 0,
        };
      }
    }
  }

  const prepTime = Math.max(16, 26 - Math.min(level, 6) + (size - 5) * 4);

  return {
    level,
    rows,
    cols,
    startR,
    goalR,
    grid,
    prepTime,
    timeLeft: prepTime,
  };
}

export function createPipePathGame(container, ctx) {
  const { photos, sound, net, showToast, saveBest, awardSessionPoint } = ctx;

  let mode = net.isConnected() ? 'coop' : 'solo'; // 'solo' | 'coop'
  let running = false;
  let rafId = null;
  let lastTs = 0;
  let tickTimer = null;

  const ngocMeta = photos.getRandom('medium');
  const sprNgoc = new Image();
  sprNgoc.src = 'assets/sprites/rescue/ngoc_chibi.svg';
  const sprDaiCarrot = new Image();
  sprDaiCarrot.src = 'assets/sprites/dai/carrot_basket.svg';

  container.innerHTML = `
    <div class="mg-shell">
      <div class="mg-hud">
        <span class="hud-pill mint" id="pp-level">🛤️ Màn 1</span>
        <span class="hud-pill carrot" id="pp-score">⭐ 0đ</span>
        <span class="hud-pill sky" id="pp-timer">⏳ 25s</span>
        <span class="hud-pill danger" id="pp-lives">❤️❤️❤️</span>
      </div>

      <div class="arena-wrap" id="pp-wrap">
        <canvas class="arena-canvas" id="pp-canvas"></canvas>
      </div>

      <div class="rn-controls">
        <button class="btn btn-mint btn-sm" id="pp-btn-go">▶ Cho Ngọc đi ngay!</button>
        <span class="arena-hint" style="margin:0">👆 Chạm vào ô đường cỏ để xoay 90°</span>
      </div>

      <div class="mg-overlay" id="pp-overlay">
        <img class="mg-overlay-photo" id="pp-ov-photo" src="${ngocMeta.src}" alt="Bé Ngọc" />
        <h2 id="pp-ov-title">🛤️ Nối Đường Cho Thỏ Đói!</h2>
        <p id="pp-ov-desc">
          Chạm để <strong>xoay các đoạn đường cỏ và cầu gỗ</strong> dẫn bé Ngọc tới đĩa cà rốt 🥕 bên phải trước khi hết giờ! Nối xong sớm bấm <strong>Cho Ngọc đi ngay</strong> để nhận điểm thưởng!
        </p>
        <div class="result-stats hidden" id="pp-ov-stats"></div>
        <div class="mode-pills" id="pp-mode-pills"></div>
        <button class="btn btn-mint btn-lg" id="pp-btn-start">🛤️ Bắt đầu nối đường!</button>
      </div>
    </div>
  `;

  const wrap = container.querySelector('#pp-wrap');
  const canvas = container.querySelector('#pp-canvas');
  const g = canvas.getContext('2d');

  const hudLevel = container.querySelector('#pp-level');
  const hudScore = container.querySelector('#pp-score');
  const hudTimer = container.querySelector('#pp-timer');
  const hudLives = container.querySelector('#pp-lives');
  const btnGo = container.querySelector('#pp-btn-go');

  const overlay = container.querySelector('#pp-overlay');
  const ovPhoto = container.querySelector('#pp-ov-photo');
  const ovTitle = container.querySelector('#pp-ov-title');
  const ovDesc = container.querySelector('#pp-ov-desc');
  const ovStats = container.querySelector('#pp-ov-stats');
  const modePills = container.querySelector('#pp-mode-pills');
  const btnStart = container.querySelector('#pp-btn-start');

  let tileSize = 56;
  let offsetX = 0;
  let offsetY = 0;

  let state = null;
  let floatTexts = [];

  function isMultiplayer() {
    return net.isConnected() && mode !== 'solo';
  }

  function isAuthority() {
    return !isMultiplayer() || net.isHost();
  }

  function myOwnerTag() {
    if (!isMultiplayer()) return 'em';
    return net.playerName === 'Anh' ? 'anh' : 'em';
  }

  function resizeCanvas() {
    const rect = wrap.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    const rows = state ? state.rows : 5;
    const cols = state ? state.cols : 5;
    // Fill maximum available screen space cleanly without leaving huge empty margins!
    tileSize = Math.floor(Math.min((rect.width - 8) / cols, (rect.height - 8) / rows));
    tileSize = Math.max(40, Math.min(160, tileSize));
    offsetX = Math.floor((rect.width - cols * tileSize) / 2);
    offsetY = Math.floor((rect.height - rows * tileSize) / 2);
  }

  const ro = new ResizeObserver(resizeCanvas);
  ro.observe(wrap);

  function addFloatText(c, r, text, color = '#2a9d63') {
    floatTexts.push({ x: (c + 0.5) * tileSize, y: (r + 0.35) * tileSize, text, color, life: 1.0 });
  }

  function renderModeSelector() {
    const conn = net.isConnected();
    if (!conn && mode !== 'solo') mode = 'solo';

    const opts = [
      { id: 'solo', label: '🐰 1 Người', sub: 'Giải đố vô tận • 3 tim', enabled: true },
      { id: 'coop', label: '💕 2P Co-op Xoay Đường', sub: 'Cùng nhau nối đường thật nhanh!', enabled: conn },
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
        if (net.isConnected() && mode !== 'solo') net.send('pp:mode', { mode });
      });
      modePills.appendChild(b);
    });

    btnStart.textContent = (isMultiplayer() && !net.isHost())
      ? '⏳ Báo chủ phòng sẵn sàng!'
      : '🛤️ Bắt đầu nối đường!';
  }

  function traceConnectedFromStart() {
    const visited = new Set();
    const walkPath = [];
    if (!state) return { visited, walkPath, reachedGoal: false };

    let r = state.startR;
    let c = 0;
    let enterDir = 3; // Came from West
    let reachedGoal = false;

    for (let step = 0; step < state.rows * state.cols + 2; step++) {
      const key = `${r},${c}`;
      if (visited.has(key)) break;
      visited.add(key);
      walkPath.push([r, c]);

      const tile = state.grid[r][c];
      if (!tile) break;
      if (tile.type === 'goal') {
        reachedGoal = true;
        break;
      }

      const ports = getPorts(tile);
      const outDir = tile.type === 'start'
        ? 1
        : ports.find((d) => d !== enterDir);
      if (outDir === undefined) break;

      const nr = r + DR[outDir];
      const nc = c + DC[outDir];
      if (nr < 0 || nr >= state.rows || nc < 0 || nc >= state.cols) break;

      const nextTile = state.grid[nr][nc];
      const nextPorts = getPorts(nextTile);
      if (!nextPorts.includes(OPP[outDir])) break;

      r = nr;
      c = nc;
      enterDir = OPP[outDir];
    }

    return { visited, walkPath, reachedGoal };
  }

  function createGameState(levelObj, score = 0, lives = 3) {
    return {
      mode,
      ...levelObj,
      score,
      lives,
      phase: 'prep', // 'prep' | 'walking' | 'pout' | 'celebrate'
      walkPath: [],
      walkIdx: 0,
      walkProg: 0,
      reachedGoal: false,
      bunnyR: levelObj.startR,
      bunnyC: 0,
      ended: false,
    };
  }

  function startGame(fromRemote = false, remoteInit = null) {
    sound.boing();
    ovStats.classList.add('hidden');
    overlay.classList.add('hidden');
    floatTexts = [];

    if (fromRemote && remoteInit) {
      mode = remoteInit.mode;
      state = createGameState(remoteInit.levelObj, remoteInit.score || 0, remoteInit.lives || 3);
    } else {
      const lvl = generateLevel(1);
      state = createGameState(lvl, 0, 3);
      if (isMultiplayer()) {
        net.sendReliable('pp:start', { mode, levelObj: lvl, score: 0, lives: 3 });
      }
    }

    resizeCanvas();
    updateHud();
    startPrepTimer();
    running = true;
    lastTs = performance.now();
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
  }

  function startPrepTimer() {
    clearInterval(tickTimer);
    tickTimer = setInterval(() => {
      if (!running || !state || state.ended || state.phase !== 'prep') return;
      state.timeLeft = Math.max(0, state.timeLeft - 1);
      updateHud();
      if (state.timeLeft <= 0 && isAuthority()) {
        launchBunny(true);
      }
    }, 1000);
  }

  function launchBunny(broadcast = true) {
    if (!state || state.ended || state.phase !== 'prep') return;
    const { walkPath, reachedGoal } = traceConnectedFromStart();
    state.phase = 'walking';
    state.walkPath = walkPath;
    state.walkIdx = 0;
    state.walkProg = 0;
    state.reachedGoal = reachedGoal;
    state.bunnyR = state.startR;
    state.bunnyC = 0;
    sound.boing();
    updateHud();
    if (broadcast && isMultiplayer()) {
      net.sendReliable('pp:go', {});
    }
  }

  function updateHud() {
    if (!state) return;
    hudLevel.textContent = `🛤️ Màn ${state.level}`;
    hudScore.textContent = `⭐ ${state.score}đ`;
    hudTimer.textContent = state.phase === 'prep' ? `⏳ ${state.timeLeft}s` : '🐰 Đang đi!';
    hudTimer.classList.toggle('danger', state.phase === 'prep' && state.timeLeft <= 5);
    hudLives.textContent = '❤️'.repeat(Math.max(0, state.lives)) + '🤍'.repeat(Math.max(0, 3 - state.lives));
    btnGo.disabled = state.phase !== 'prep';
  }

  function finishGame() {
    if (!state || state.ended) return;
    state.ended = true;
    running = false;
    clearInterval(tickTimer);
    cancelAnimationFrame(rafId);

    sound.caught();
    saveBest(state.score, `Màn ${state.level} • ${state.score}đ`);
    if (state.level >= 3 && isAuthority()) {
      awardSessionPoint(mode === 'coop' ? 'both' : 'p1');
    }

    ovPhoto.src = photos.getRandom('medium').src;
    ovStats.classList.remove('hidden');
    ovTitle.textContent = '😤 Bé Ngọc Ăn Vạ Mất Rồi!';
    ovDesc.textContent = state.level >= 4
      ? 'Giỏi quá! Hai bạn đã dẫn bé Ngọc ăn no qua biết bao nhiêu con đường luôn!'
      : 'Bé Ngọc đi lạc vào ngõ cụt nên dỗi rồi! Nối lại ván mới dỗ bé Ngọc nhé 🥕';
    ovStats.innerHTML = `
      <div class="stat-box"><span>Điểm số</span><strong>${state.score}</strong></div>
      <div class="stat-box"><span>Đạt tới</span><strong>Màn ${state.level}</strong></div>
    `;

    renderModeSelector();
    overlay.classList.remove('hidden');
  }

  function handleWalkComplete() {
    if (!state || state.ended) return;
    if (state.reachedGoal) {
      state.phase = 'celebrate';
      const bonus = state.timeLeft * 10;
      const pts = 200 + bonus;
      state.score += pts;
      sound.win();
      addFloatText(state.cols - 1, state.goalR, `+${pts} 🥕✨`, '#2a9d63');
      updateHud();

      if (isAuthority()) {
        setTimeout(() => {
          if (!running || !state || state.ended) return;
          const nextLvl = generateLevel(state.level + 1);
          state = createGameState(nextLvl, state.score, state.lives);
          if (isMultiplayer()) {
            net.sendReliable('pp:next', { levelObj: nextLvl, score: state.score, lives: state.lives });
          }
          resizeCanvas();
          updateHud();
          showToast(`🎉 Màn ${state.level}! Dẫn Ngọc tới đĩa cà rốt nào!`);
        }, 900);
      }
    } else {
      state.phase = 'pout';
      state.lives--;
      sound.caught();
      const [lr, lc] = state.walkPath[state.walkPath.length - 1] || [state.startR, 0];
      addFloatText(lc, lr, '😤 ĂN VẠ!', '#ff5c6c');
      updateHud();

      if (state.lives <= 0) {
        setTimeout(() => finishGame(), 750);
      } else {
        setTimeout(() => {
          if (!running || !state || state.ended) return;
          state.phase = 'prep';
          state.timeLeft = Math.max(12, Math.floor(state.prepTime * 0.7));
          state.bunnyR = state.startR;
          state.bunnyC = 0;
          updateHud();
          showToast('🐰 Ngọc quay lại vạch xuất phát — xoay tiếp đoạn bị đứt nhé!');
        }, 950);
      }
    }
  }

  function drawTile(r, c, tile, isLit) {
    const x = c * tileSize;
    const y = r * tileSize;
    const cx = x + tileSize / 2;
    const cy = y + tileSize / 2;
    const pad = 2;

    // Meadow tile base
    g.fillStyle = isLit ? '#e4f9e8' : ((r + c) % 2 === 0 ? '#f4fbf2' : '#eaf7e8');
    g.fillRect(x + pad, y + pad, tileSize - pad * 2, tileSize - pad * 2);

    // Owner tap flash border (🎀 Em = Pink, 🧣 Anh = Blue)
    const now = performance.now();
    if (tile.flashUntil && now < tile.flashUntil) {
      g.strokeStyle = tile.flashOwner === 'anh' ? '#489ce3' : '#ff7aa2';
      g.lineWidth = 3;
    } else {
      g.strokeStyle = isLit ? '#7ad498' : '#d2ead0';
      g.lineWidth = 1.5;
    }
    g.strokeRect(x + pad, y + pad, tileSize - pad * 2, tileSize - pad * 2);

    if (tile.type === 'rock') {
      g.font = `${Math.round(tileSize * 0.5)}px sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(tile.emoji || '🪨', cx, cy + 1);
      return;
    }

    // Draw wooden/golden path segments
    const ports = getPorts(tile);
    const roadW = Math.max(10, Math.round(tileSize * 0.28));
    g.lineCap = 'round';
    g.lineJoin = 'round';

    const drawRoadStroke = (color, width) => {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      for (const d of ports) {
        g.moveTo(cx, cy);
        g.lineTo(cx + DC[d] * (tileSize / 2 - pad), cy + DR[d] * (tileSize / 2 - pad));
      }
      g.stroke();
    };

    // Wood border + warm inner trail (brightens gold/mint when connected to Ngọc!)
    drawRoadStroke(isLit ? '#e09b3d' : '#c99b6d', roadW + 4);
    drawRoadStroke(isLit ? '#ffe08a' : '#f3d7b0', roadW);

    // Center hub dot
    g.fillStyle = isLit ? '#ffd166' : '#e8c496';
    g.beginPath();
    g.arc(cx, cy, roadW * 0.42, 0, Math.PI * 2);
    g.fill();

    // Goal sprite: Chị Đài cầm giỏ cà rốt 🥕🧺!
    if (tile.type === 'goal') {
      g.fillStyle = 'rgba(255, 200, 120, 0.35)';
      g.beginPath();
      g.arc(cx, cy, tileSize * 0.42, 0, Math.PI * 2);
      g.fill();
      if (sprDaiCarrot.complete && sprDaiCarrot.naturalWidth > 0) {
        const ds = tileSize * 0.9;
        g.drawImage(sprDaiCarrot, cx - ds / 2, cy - ds / 2, ds, ds);
      } else {
        g.font = `${Math.round(tileSize * 0.52)}px sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('🥕', cx, cy + 1);
      }
    }
  }

  function drawScene(dt) {
    const rect = wrap.getBoundingClientRect();
    g.clearRect(0, 0, rect.width, rect.height);
    if (!state) return;

    g.save();
    g.translate(offsetX, offsetY);

    const { visited } = traceConnectedFromStart();

    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const isLit = visited.has(`${r},${c}`);
        drawTile(r, c, state.grid[r][c], isLit);
      }
    }

    // Draw Bé Ngọc 2D SVG sprite hopping along the path!
    const bx = (state.bunnyC + 0.5) * tileSize;
    const by = (state.bunnyR + 0.5) * tileSize;
    const hop = state.phase === 'walking' ? Math.abs(Math.sin(state.walkProg * Math.PI)) * 9 : 0;
    const bs = tileSize * 0.84;

    g.save();
    g.translate(bx, by - hop);
    if (sprNgoc.complete && sprNgoc.naturalWidth > 0) {
      g.drawImage(sprNgoc, -bs / 2, -bs / 2, bs, bs);
    } else {
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(0, 0, tileSize * 0.32, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();

    if (state.phase === 'pout') {
      g.font = `${Math.round(tileSize * 0.36)}px sans-serif`;
      g.textAlign = 'center';
      g.fillText('😤', bx + tileSize * 0.25, by - tileSize * 0.25);
    }

    // Floating texts
    for (let i = floatTexts.length - 1; i >= 0; i--) {
      const ft = floatTexts[i];
      ft.life -= dt;
      ft.y -= 28 * dt;
      if (ft.life <= 0) { floatTexts.splice(i, 1); continue; }
      g.save();
      g.globalAlpha = Math.min(1, ft.life * 1.3);
      g.font = '900 15px Nunito, sans-serif';
      g.textAlign = 'center';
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

    if (state && state.phase === 'walking') {
      state.walkProg += dt * 4.2;
      if (state.walkProg >= 1) {
        state.walkProg = 0;
        state.walkIdx++;
        sound.pop();
        if (state.walkIdx >= state.walkPath.length - 1) {
          const [lr, lc] = state.walkPath[state.walkPath.length - 1] || [state.startR, 0];
          state.bunnyR = lr;
          state.bunnyC = lc;
          handleWalkComplete();
        }
      }
      if (state.phase === 'walking' && state.walkIdx < state.walkPath.length - 1) {
        const [r1, c1] = state.walkPath[state.walkIdx];
        const [r2, c2] = state.walkPath[state.walkIdx + 1];
        state.bunnyR = r1 + (r2 - r1) * state.walkProg;
        state.bunnyC = c1 + (c2 - c1) * state.walkProg;
      }
    }

    drawScene(dt);
    if (running) rafId = requestAnimationFrame(loop);
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!running || !state || state.ended || state.phase !== 'prep') return;
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const c = Math.floor((e.clientX - rect.left - offsetX) / tileSize);
    const r = Math.floor((e.clientY - rect.top - offsetY) / tileSize);
    if (r < 0 || r >= state.rows || c < 0 || c >= state.cols) return;

    const tile = state.grid[r][c];
    if (!tile || tile.locked) return;

    tile.rot = (tile.rot + 1) % 4;
    tile.flashOwner = myOwnerTag();
    tile.flashUntil = performance.now() + 350;
    sound.pop();

    if (isMultiplayer()) {
      net.sendReliable('pp:rot', { r, c, rot: tile.rot, owner: myOwnerTag() });
    }
  });

  btnGo.addEventListener('click', () => {
    if (!running || !state || state.ended || state.phase !== 'prep') return;
    launchBunny(true);
  });

  btnStart.addEventListener('click', () => {
    if (isMultiplayer() && !net.isHost()) {
      net.sendReliable('pp:req_start', {});
      showToast('Đã báo chủ phòng sẵn sàng nối đường! 🛤️');
      return;
    }
    startGame(false);
  });

  renderModeSelector();
  state = createGameState(generateLevel(1));
  resizeCanvas();
  drawScene(0.016);

  return {
    onNetMessage(msg) {
      if (msg.type === 'pp:mode') {
        if (running && mode === 'solo') return;
        mode = msg.payload.mode;
        renderModeSelector();
      } else if (msg.type === 'pp:req_start' && isMultiplayer() && net.isHost() && !running) {
        startGame(false);
      } else if (msg.type === 'pp:start') {
        if (msg.payload?.mode === 'solo') return;
        if (running && mode === 'solo') return;
        startGame(true, msg.payload);
      } else if (msg.type === 'pp:rot' && isMultiplayer() && state && state.phase === 'prep') {
        const tile = state.grid[msg.payload.r]?.[msg.payload.c];
        if (tile && !tile.locked) {
          tile.rot = msg.payload.rot;
          tile.flashOwner = msg.payload.owner;
          tile.flashUntil = performance.now() + 350;
          sound.pop();
        }
      } else if (msg.type === 'pp:go' && isMultiplayer() && state && state.phase === 'prep') {
        launchBunny(false);
      } else if (msg.type === 'pp:next' && isMultiplayer() && !isAuthority() && state) {
        state = createGameState(msg.payload.levelObj, msg.payload.score, msg.payload.lives);
        resizeCanvas();
        updateHud();
        showToast(`🎉 Màn ${state.level}! Dẫn Ngọc tới đĩa cà rốt nào!`);
      }
    },
    destroy() {
      running = false;
      clearInterval(tickTimer);
      cancelAnimationFrame(rafId);
      ro.disconnect();
    },
  };
}
