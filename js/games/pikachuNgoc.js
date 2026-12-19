// Game 3: 🧩 Pikachu Ảnh Thỏ Ngọc (Classic Onet Connect using 125+ real photos of Ngọc!)

const BOARD_SIZES = {
  easy: { label: '🌱 6×6 (36 ô)', rows: 6, cols: 6, soloTime: 90, coopTime: 60 },
  medium: { label: '🥕 6×10 (60 ô)', rows: 10, cols: 6, soloTime: 165, coopTime: 105 },
  hard: { label: '🔥 8×10 (80 ô)', rows: 10, cols: 8, soloTime: 225, coopTime: 150 },
};

const HINT_COOLDOWN_SEC = 15;

const DIRS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

// Classic Onet / Pikachu pathfinder: max 2 turns (<= 3 straight segments) on padded grid
function findConnectPath(grid, rows, cols, r1, c1, r2, c2) {
  if (r1 === r2 && c1 === c2) return null;
  if (!grid[r1][c1] || grid[r1][c1] !== grid[r2][c2]) return null;

  const H = rows + 2;
  const W = cols + 2;

  // best[r][c][dir] = min turns used to reach (r,c) moving in direction dir
  const best = Array.from({ length: H }, () =>
    Array.from({ length: W }, () => [9, 9, 9, 9])
  );

  // Queue items: { r, c, dir, turns, path }
  const q = [];
  for (let d = 0; d < 4; d++) {
    const nr = r1 + DIRS[d][0];
    const nc = c1 + DIRS[d][1];
    if (nr < 0 || nr >= H || nc < 0 || nc >= W) continue;
    if (nr === r2 && nc === c2) {
      return [[r1, c1], [r2, c2]];
    }
    if (grid[nr][nc] === null) {
      best[nr][nc][d] = 0;
      q.push({ r: nr, c: nc, dir: d, turns: 0, path: [[r1, c1], [nr, nc]] });
    }
  }

  let head = 0;
  let winningPath = null;
  let winningTurns = 9;

  while (head < q.length) {
    const cur = q[head++];
    if (cur.turns >= winningTurns) continue;

    for (let d = 0; d < 4; d++) {
      const nextTurns = d === cur.dir ? cur.turns : cur.turns + 1;
      if (nextTurns > 2 || nextTurns >= winningTurns) continue;

      const nr = cur.r + DIRS[d][0];
      const nc = cur.c + DIRS[d][1];
      if (nr < 0 || nr >= H || nc < 0 || nc >= W) continue;

      const nextPath = d === cur.dir
        ? [...cur.path.slice(0, -1), [nr, nc]]
        : [...cur.path, [nr, nc]];

      if (nr === r2 && nc === c2) {
        winningTurns = nextTurns;
        winningPath = nextPath;
        continue;
      }

      if (grid[nr][nc] === null && nextTurns < best[nr][nc][d]) {
        best[nr][nc][d] = nextTurns;
        q.push({ r: nr, c: nc, dir: d, turns: nextTurns, path: nextPath });
      }
    }
  }

  return winningPath;
}

function findAnyValidPair(grid, rows, cols) {
  const byId = new Map();
  for (let r = 1; r <= rows; r++) {
    for (let c = 1; c <= cols; c++) {
      const val = grid[r][c];
      if (!val) continue;
      if (!byId.has(val)) byId.set(val, []);
      byId.get(val).push([r, c]);
    }
  }
  for (const coords of byId.values()) {
    for (let i = 0; i < coords.length; i++) {
      for (let j = i + 1; j < coords.length; j++) {
        const [r1, c1] = coords[i];
        const [r2, c2] = coords[j];
        const path = findConnectPath(grid, rows, cols, r1, c1, r2, c2);
        if (path) return { r1, c1, r2, c2, path };
      }
    }
  }
  return null;
}

function countValidPairs(grid, rows, cols) {
  const byId = new Map();
  for (let r = 1; r <= rows; r++) {
    for (let c = 1; c <= cols; c++) {
      const val = grid[r][c];
      if (!val) continue;
      if (!byId.has(val)) byId.set(val, []);
      byId.get(val).push([r, c]);
    }
  }
  let count = 0;
  for (const coords of byId.values()) {
    for (let i = 0; i < coords.length; i++) {
      for (let j = i + 1; j < coords.length; j++) {
        const [r1, c1] = coords[i];
        const [r2, c2] = coords[j];
        if (findConnectPath(grid, rows, cols, r1, c1, r2, c2)) count++;
      }
    }
  }
  return count;
}

export function createPikachuNgocGame(container, ctx) {
  const { photos, sound, net, showToast, saveBest, awardSessionPoint } = ctx;

  let mode = net.isConnected() ? 'coop' : 'solo'; // 'solo' | 'coop' | 'versus'
  let sizeKey = 'medium';
  let running = false;
  let timerId = null;
  let hintCooldown = 0;
  let hintTimerId = null;

  let state = null;
  let selected = null;      // { r, c }
  let peerSelected = null;  // { r, c }
  let hintedPair = null;    // { r1, c1, r2, c2 }
  let activeLine = null;    // array of [r, c]
  let lineTimeout = null;
  const pendingMatches = new Map(); // key -> { r1, c1, r2, c2, id1, id2 } for 0ms optimistic client matching

  const coverPic = photos.getRandom('medium');

  container.innerHTML = `
    <div class="mg-shell">
      <div class="onet-toolbar">
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <span class="hud-pill" id="pk-timer">⏱️ 00:00</span>
          <span class="hud-pill carrot" id="pk-left">🧩 Còn: 0 cặp</span>
          <span class="hud-pill mint hidden" id="pk-vs-score">🎀 0 - 0 🧣</span>
        </div>
        <div class="onet-actions">
          <button class="btn btn-cream btn-sm" id="pk-btn-hint">💡 Gợi ý</button>
        </div>
      </div>

      <div class="onet-board-stage" id="pk-stage">
        <div class="onet-grid-wrapper" id="pk-grid"></div>
      </div>

      <div class="mg-overlay" id="pk-overlay">
        <img class="mg-overlay-photo" id="pk-ov-photo" src="${coverPic.src}" alt="Bé Ngọc" />
        <h2 id="pk-ov-title">🧩 Pikachu Ảnh Thỏ Ngọc</h2>
        <p id="pk-ov-desc">
          Chọn 2 bức ảnh bé Ngọc giống nhau nối được bằng tối đa <strong>3 đoạn thẳng</strong>! Mỗi ván tự bốc ngẫu nhiên từ kho <strong>${photos.count()} ảnh thật</strong> của Ngọc!
        </p>
        <div class="result-stats hidden" id="pk-ov-stats"></div>
        <div class="mode-pills" id="pk-size-pills"></div>
        <div class="mode-pills" id="pk-mode-pills"></div>
        <button class="btn btn-carrot btn-lg" id="pk-btn-start">▶ Bắt đầu nối ảnh Ngọc!</button>
      </div>
    </div>
  `;

  const hudTimer = container.querySelector('#pk-timer');
  const hudLeft = container.querySelector('#pk-left');
  const hudVs = container.querySelector('#pk-vs-score');
  const stageEl = container.querySelector('#pk-stage');
  const gridEl = container.querySelector('#pk-grid');
  const btnHint = container.querySelector('#pk-btn-hint');

  const overlay = container.querySelector('#pk-overlay');
  const ovPhoto = container.querySelector('#pk-ov-photo');
  const ovTitle = container.querySelector('#pk-ov-title');
  const ovDesc = container.querySelector('#pk-ov-desc');
  const ovStats = container.querySelector('#pk-ov-stats');
  const sizePills = container.querySelector('#pk-size-pills');
  const modePills = container.querySelector('#pk-mode-pills');
  const btnStart = container.querySelector('#pk-btn-start');

  let currentTileW = 56;
  let currentTileH = 56;
  let currentVRows = 6;
  let currentVCols = 6;
  let currentGap = 3;
  let isTransposed = false;

  function matchKey(r1, c1, r2, c2) {
    return (r1 < r2 || (r1 === r2 && c1 < c2))
      ? `${r1},${c1}-${r2},${c2}`
      : `${r2},${c2}-${r1},${c1}`;
  }

  function isMultiplayer() {
    return net.isConnected() && mode !== 'solo';
  }

  function isAuthority() {
    return !isMultiplayer() || net.isHost();
  }

  function getTimeLimit(cfg, m = mode) {
    if (m === 'versus') return 0;
    return m === 'coop' ? cfg.coopTime : cfg.soloTime;
  }

  function renderSelectors() {
    const conn = net.isConnected();
    if (!conn && mode !== 'solo') mode = 'solo';

    // Size selector (shows Solo vs Co-op countdown clearly)
    sizePills.innerHTML = '';
    Object.entries(BOARD_SIZES).forEach(([k, info]) => {
      const b = document.createElement('button');
      b.className = `mode-chip ${sizeKey === k ? 'active' : ''}`;
      const lim = getTimeLimit(info, mode);
      const sub = lim > 0 ? `⏳ ${formatTime(lim)}` : `${(info.rows * info.cols) / 2} cặp`;
      b.innerHTML = `<span>${info.label}</span><small>${sub}</small>`;
      b.addEventListener('click', () => {
        sound.pop();
        sizeKey = k;
        renderSelectors();
        if (net.isConnected() && mode !== 'solo') net.send('pk:cfg', { mode, sizeKey });
      });
      sizePills.appendChild(b);
    });

    // Mode selector
    const modes = [
      { id: 'solo', label: '🐰 1 Người', sub: 'Chơi riêng tính giờ', enabled: true },
      { id: 'coop', label: '💕 2P Co-op', sub: 'Cùng dọn chung bảng', enabled: conn },
      { id: 'versus', label: '🏆 2P Đua Tốc', sub: 'Ai nối nhiều cặp hơn', enabled: conn },
    ];
    modePills.innerHTML = '';
    modes.forEach((m) => {
      const b = document.createElement('button');
      b.className = `mode-chip ${mode === m.id ? 'active' : ''}`;
      b.disabled = !m.enabled;
      b.innerHTML = `<span>${m.label}</span><small>${m.enabled ? m.sub : 'Cần kết nối 2 máy'}</small>`;
      b.addEventListener('click', () => {
        if (!m.enabled) return;
        sound.pop();
        mode = m.id;
        renderSelectors();
        if (net.isConnected() && mode !== 'solo') net.send('pk:cfg', { mode, sizeKey });
      });
      modePills.appendChild(b);
    });

    btnStart.textContent = (isMultiplayer() && !net.isHost())
      ? '⏳ Báo chủ phòng sẵn sàng!'
      : '▶ Bắt đầu nối ảnh Ngọc!';
  }

  function updateHintButton() {
    if (hintCooldown > 0) {
      btnHint.disabled = true;
      btnHint.textContent = `💡 Gợi ý (${hintCooldown}s)`;
    } else {
      btnHint.disabled = false;
      btnHint.textContent = '💡 Gợi ý';
    }
  }

  function startHintCooldown() {
    clearInterval(hintTimerId);
    hintCooldown = HINT_COOLDOWN_SEC;
    updateHintButton();
    hintTimerId = setInterval(() => {
      hintCooldown = Math.max(0, hintCooldown - 1);
      updateHintButton();
      if (hintCooldown <= 0) {
        clearInterval(hintTimerId);
        hintTimerId = null;
      }
    }, 1000);
  }

  function resetHintCooldown() {
    clearInterval(hintTimerId);
    hintTimerId = null;
    hintCooldown = 0;
    updateHintButton();
  }

  function generateBoard(cfg) {
    const { rows, cols } = cfg;
    const timeLimit = getTimeLimit(cfg, mode);
    const totalPairs = (rows * cols) / 2;
    // Strictly 1 unique photo per pair (never 4 identical tiles / 2 duplicate pairs)
    const sampled = photos.sampleDistinct(totalPairs, 'thumb');

    const tileIds = [];
    for (let i = 0; i < totalPairs; i++) {
      const pid = sampled[i].id;
      tileIds.push(pid, pid);
    }

    const grid = Array.from({ length: rows + 2 }, () => Array(cols + 2).fill(null));
    // Try multiple candidate layouts and pick the one with the MOST initially open valid pairs
    // (greatly reduces mid-game deadlocks while keeping placements fully randomized!)
    let bestTileIds = null;
    let bestScore = -1;

    for (let attempt = 0; attempt < 28; attempt++) {
      const cand = [...tileIds];
      for (let i = cand.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [cand[i], cand[j]] = [cand[j], cand[i]];
      }
      let k = 0;
      for (let r = 1; r <= rows; r++) {
        for (let c = 1; c <= cols; c++) {
          grid[r][c] = cand[k++];
        }
      }
      const validCount = countValidPairs(grid, rows, cols);
      if (validCount > bestScore) {
        bestScore = validCount;
        bestTileIds = cand;
      }
    }

    let k = 0;
    for (let r = 1; r <= rows; r++) {
      for (let c = 1; c <= cols; c++) {
        grid[r][c] = bestTileIds[k++];
      }
    }

    if (!findAnyValidPair(grid, rows, cols)) {
      shuffleRemainingGrid(grid, rows, cols);
    }

    return {
      mode,
      sizeKey,
      rows,
      cols,
      grid,
      pairsLeft: totalPairs,
      totalPairs,
      elapsedSec: 0,
      timeLimit: mode === 'versus' ? 0 : timeLimit,
      timeLeft: mode === 'versus' ? 0 : timeLimit,
      timedOut: false,
      p1Pairs: 0,
      p2Pairs: 0,
      combo: 0,
      ended: false,
    };
  }

  function shuffleRemainingGrid(grid, rows, cols) {
    const coords = [];
    const vals = [];
    for (let r = 1; r <= rows; r++) {
      for (let c = 1; c <= cols; c++) {
        if (grid[r][c] !== null) {
          coords.push([r, c]);
          vals.push(grid[r][c]);
        }
      }
    }
    if (vals.length < 2) return;

    // Pick the shuffle with the HIGHEST number of immediately connectable pairs (prevents back-to-back deadlocks!)
    let bestVals = null;
    let bestCount = -1;

    for (let attempt = 0; attempt < 28; attempt++) {
      const cand = [...vals];
      for (let i = cand.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [cand[i], cand[j]] = [cand[j], cand[i]];
      }
      coords.forEach(([r, c], idx) => { grid[r][c] = cand[idx]; });
      const validCount = countValidPairs(grid, rows, cols);
      if (validCount > bestCount) {
        bestCount = validCount;
        bestVals = cand;
        if (validCount >= Math.min(6, Math.floor(vals.length / 4))) break;
      }
    }

    if (bestVals) {
      coords.forEach(([r, c], idx) => { grid[r][c] = bestVals[idx]; });
    }
  }

  function startGame(fromRemote = false, remoteState = null) {
    sound.boing();
    ovStats.classList.add('hidden');
    overlay.classList.add('hidden');
    selected = null;
    peerSelected = null;
    hintedPair = null;
    activeLine = null;
    pendingMatches.clear();
    resetHintCooldown();

    if (fromRemote && remoteState) {
      mode = remoteState.mode;
      sizeKey = remoteState.sizeKey;
      state = remoteState;
    } else {
      state = generateBoard(BOARD_SIZES[sizeKey]);
      if (isMultiplayer()) net.send('pk:start', state);
    }

    running = true;
    clearInterval(timerId);
    timerId = setInterval(() => {
      if (!running || !state || state.ended) return;
      state.elapsedSec++;
      if (mode !== 'versus' && state.timeLimit > 0) {
        state.timeLeft = Math.max(0, state.timeLeft - 1);
        if (state.timeLeft <= 0 && isAuthority()) {
          state.ended = true;
          state.timedOut = true;
          if (isMultiplayer()) {
            net.sendReliable('pk:timeout', {
              elapsedSec: state.elapsedSec,
              pairsLeft: state.pairsLeft,
            });
          }
          updateHud();
          finishGame();
          return;
        }
      }
      updateHud();
    }, 1000);

    updateHud();
    renderBoard();
  }

  function formatTime(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function updateHud() {
    if (!state) return;
    if (mode !== 'versus' && state.timeLimit > 0) {
      hudTimer.textContent = `⏳ ${formatTime(state.timeLeft)}`;
      hudTimer.classList.toggle('danger', state.timeLeft <= 20);
    } else {
      hudTimer.textContent = `⏱️ ${formatTime(state.elapsedSec)}`;
      hudTimer.classList.remove('danger');
    }
    hudLeft.textContent = `🧩 Còn: ${state.pairsLeft} cặp`;
    hudVs.classList.toggle('hidden', mode !== 'versus');
    if (mode === 'versus') {
      const hostIsAnh = (net.role === 'guest') ? (net.peerName === 'Anh') : (net.playerName === 'Anh');
      const emPairs = hostIsAnh ? state.p2Pairs : state.p1Pairs;
      const anhPairs = hostIsAnh ? state.p1Pairs : state.p2Pairs;
      hudVs.textContent = `🎀 Em ${emPairs} - ${anhPairs} Anh 🧣`;
    }
  }

  function computeLayout() {
    if (!state) return { tileW: 56, tileH: 56, gap: 3, vRows: 6, vCols: 6, transposed: false };
    const rect = stageEl.getBoundingClientRect();
    // Reserve 19px gutter on each side so outer connecting lines (-11px..grid+11px) NEVER clip!
    const availW = Math.max(160, rect.width - 38);
    const availH = Math.max(160, rect.height - 38);

    // Transpose board visually on landscape screens so tiles fit naturally on both PC & phone
    const transposed = availW > availH && state.rows > state.cols;
    const vRows = transposed ? state.cols : state.rows;
    const vCols = transposed ? state.rows : state.cols;
    const gap = Math.max(vRows, vCols) >= 10 || Math.min(availW, availH) < 380 ? 2 : 4;

    const maxW = Math.floor((availW - (vCols - 1) * gap) / vCols);
    const maxH = Math.floor((availH - (vRows - 1) * gap) / vRows);

    // Allow rectangular tiles (up to 1.32 ratio) to fill the rectangular frame cleanly without huge empty gaps
    let tileW = Math.max(28, Math.min(130, maxW));
    let tileH = Math.max(28, Math.min(130, maxH));
    const MAX_RATIO = 1.32;
    if (tileH > tileW * MAX_RATIO) tileH = Math.floor(tileW * MAX_RATIO);
    if (tileW > tileH * MAX_RATIO) tileW = Math.floor(tileH * MAX_RATIO);

    return { tileW, tileH, gap, vRows, vCols, transposed };
  }

  function renderBoard() {
    if (!state) return;
    const layout = computeLayout();
    currentTileW = layout.tileW;
    currentTileH = layout.tileH;
    currentVRows = layout.vRows;
    currentVCols = layout.vCols;
    currentGap = layout.gap;
    isTransposed = layout.transposed;

    gridEl.style.gridTemplateColumns = `repeat(${layout.vCols}, ${currentTileW}px)`;
    gridEl.style.gridTemplateRows = `repeat(${layout.vRows}, ${currentTileH}px)`;
    gridEl.style.gap = `${currentGap}px`;
    gridEl.innerHTML = '';

    for (let vr = 1; vr <= layout.vRows; vr++) {
      for (let vc = 1; vc <= layout.vCols; vc++) {
        const r = isTransposed ? vc : vr;
        const c = isTransposed ? vr : vc;
        const pid = state.grid[r][c];
        const btn = document.createElement('button');
        btn.className = 'onet-tile';
        btn.dataset.r = String(r);
        btn.dataset.c = String(c);
        btn.style.width = `${currentTileW}px`;
        btn.style.height = `${currentTileH}px`;

        if (!pid) {
          btn.classList.add('empty');
        } else {
          const img = document.createElement('img');
          img.src = photos.getById(pid, 'thumb');
          img.alt = 'Bé Ngọc';
          img.loading = 'eager';
          btn.appendChild(img);

          const myColorClass = net.playerName === 'Anh' ? 'sel-anh' : 'sel-em';
          const peerColorClass = net.peerName === 'Anh' ? 'sel-anh' : 'sel-em';

          if (selected && selected.r === r && selected.c === c) {
            btn.classList.add('selected', myColorClass);
          }
          if (isMultiplayer() && peerSelected && peerSelected.r === r && peerSelected.c === c) {
            btn.classList.add('peer-selected', peerColorClass);
          }
          if (hintedPair && ((hintedPair.r1 === r && hintedPair.c1 === c) || (hintedPair.r2 === r && hintedPair.c2 === c))) {
            btn.classList.add('hinted');
          }

          btn.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            handleTileTap(r, c);
          });
        }

        gridEl.appendChild(btn);
      }
    }

    if (activeLine) {
      drawConnectLine(activeLine);
    }
  }

  function cellCenterPx(r, c) {
    // Map padded logical coords (0..rows+1, 0..cols+1) to visual pixel coords inside the reserved border gutter
    const vr = isTransposed ? c : r;
    const vc = isTransposed ? r : c;
    const stepX = currentTileW + currentGap;
    const stepY = currentTileH + currentGap;
    const gridW = currentVCols * currentTileW + (currentVCols - 1) * currentGap;
    const gridH = currentVRows * currentTileH + (currentVRows - 1) * currentGap;

    let x;
    if (vc <= 0) x = -11;
    else if (vc > currentVCols) x = gridW + 11;
    else x = (vc - 1) * stepX + currentTileW / 2;

    let y;
    if (vr <= 0) y = -11;
    else if (vr > currentVRows) y = gridH + 11;
    else y = (vr - 1) * stepY + currentTileH / 2;

    return [x, y];
  }

  function drawConnectLine(path) {
    gridEl.querySelector('.onet-line-svg')?.remove();
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'onet-line-svg');
    svg.style.overflow = 'visible';

    const pts = path.map(([r, c]) => cellCenterPx(r, c).join(',')).join(' ');

    // White glow under-stroke
    const glow = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    glow.setAttribute('points', pts);
    glow.setAttribute('fill', 'none');
    glow.setAttribute('stroke', '#ffffff');
    glow.setAttribute('stroke-width', '9');
    glow.setAttribute('stroke-linecap', 'round');
    glow.setAttribute('stroke-linejoin', 'round');

    // Main vibrant carrot-pink stroke
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    line.setAttribute('points', pts);
    line.setAttribute('fill', 'none');
    line.setAttribute('stroke', '#ff5d8f');
    line.setAttribute('stroke-width', '5');
    line.setAttribute('stroke-linecap', 'round');
    line.setAttribute('stroke-linejoin', 'round');

    svg.appendChild(glow);
    svg.appendChild(line);
    gridEl.appendChild(svg);
  }

  function getTileEl(r, c) {
    return gridEl.querySelector(`.onet-tile[data-r="${r}"][data-c="${c}"]`);
  }

  function handleTileTap(r, c) {
    if (!running || !state || state.ended) return;
    if (!state.grid[r][c]) return;

    // Deselect if tapping the same tile
    if (selected && selected.r === r && selected.c === c) {
      sound.pop();
      selected = null;
      if (isMultiplayer()) net.send('pk:sel', { sel: null });
      renderBoard();
      return;
    }

    if (!selected) {
      sound.pop();
      selected = { r, c };
      if (isMultiplayer()) net.send('pk:sel', { sel: selected });
      renderBoard();
      return;
    }

    // Attempt match between selected and (r, c)
    const r1 = selected.r;
    const c1 = selected.c;
    const path = findConnectPath(state.grid, state.rows, state.cols, r1, c1, r, c);

    if (path) {
      const who = isMultiplayer() && net.role === 'guest' ? 'p2' : 'p1';
      if (isAuthority()) {
        applyMatch(r1, c1, r, c, path, who);
      } else {
        // True 0ms optimistic local execution on Client (feels identical to Host!)
        const id1 = state.grid[r1][c1];
        const id2 = state.grid[r][c];
        const key = matchKey(r1, c1, r, c);
        pendingMatches.set(key, { r1, c1, r2: r, c2: c, id1, id2 });

        state.grid[r1][c1] = null;
        state.grid[r][c] = null;
        state.pairsLeft = Math.max(0, state.pairsLeft - 1);
        state.p2Pairs++;
        state.combo++;
        selected = null;
        hintedPair = null;

        sound.match(state.combo);
        activeLine = path;
        clearTimeout(lineTimeout);
        renderBoard();
        updateHud();
        lineTimeout = setTimeout(() => {
          activeLine = null;
          gridEl.querySelector('.onet-line-svg')?.remove();
        }, 280);

        net.sendReliable('pk:try_match', { r1, c1, r2: r, c2: c });
        net.sendFast('pk:sel', { sel: null });
      }
    } else {
      // Mismatch or blocked path — switch selection or shake!
      sound.wrong();
      const el1 = getTileEl(r1, c1);
      const el2 = getTileEl(r, c);
      el1?.classList.add('wrong');
      el2?.classList.add('wrong');
      setTimeout(() => {
        el1?.classList.remove('wrong');
        el2?.classList.remove('wrong');
      }, 260);
      selected = { r, c };
      if (isMultiplayer()) net.send('pk:sel', { sel: selected });
      renderBoard();
    }
  }

  function applyMatch(r1, c1, r2, c2, path, who) {
    if (!state || state.ended) return;
    if (!state.grid[r1][c1] || !state.grid[r2][c2]) return;

    state.grid[r1][c1] = null;
    state.grid[r2][c2] = null;
    state.pairsLeft--;
    state.combo++;
    if (who === 'p1') state.p1Pairs++;
    else state.p2Pairs++;

    if (selected && ((selected.r === r1 && selected.c === c1) || (selected.r === r2 && selected.c === c2))) {
      selected = null;
    }
    if (peerSelected && ((peerSelected.r === r1 && peerSelected.c === c1) || (peerSelected.r === r2 && peerSelected.c === c2))) {
      peerSelected = null;
    }
    hintedPair = null;

    sound.match(state.combo);

    // Draw flash connecting line
    activeLine = path;
    clearTimeout(lineTimeout);
    renderBoard();
    lineTimeout = setTimeout(() => {
      activeLine = null;
      gridEl.querySelector('.onet-line-svg')?.remove();
    }, 280);

    // Check victory or deadlock
    let didShuffle = false;
    if (state.pairsLeft <= 0) {
      state.ended = true;
    } else if (isAuthority() && !findAnyValidPair(state.grid, state.rows, state.cols)) {
      shuffleRemainingGrid(state.grid, state.rows, state.cols);
      didShuffle = true;
    }

    if (isMultiplayer() && isAuthority()) {
      net.send('pk:matched', {
        r1, c1, r2, c2, path, who,
        grid: didShuffle ? state.grid : null,
        pairsLeft: state.pairsLeft,
        p1Pairs: state.p1Pairs,
        p2Pairs: state.p2Pairs,
        ended: state.ended,
      });
    }

    if (didShuffle) {
      showToast('🔀 Hết nước đi! Bé Ngọc tự xáo lại bài nha!');
      setTimeout(() => renderBoard(), 300);
    }

    updateHud();

    if (state.ended) {
      finishGame();
    }
  }

  function finishGame() {
    running = false;
    clearInterval(timerId);
    resetHintCooldown();

    const sec = Math.max(1, state.elapsedSec);
    ovPhoto.src = photos.getRandom('medium').src;
    ovStats.classList.remove('hidden');

    if (state.timedOut) {
      sound.caught();
      const cleared = state.totalPairs - state.pairsLeft;
      ovTitle.textContent = '⏰ Hết Giờ Rồi!';
      ovDesc.textContent = 'Suýt nữa là dọn sạch bảng ảnh bé Ngọc rồi! Thử lại ván nữa nhé 🐰';
      ovStats.innerHTML = `
        <div class="stat-box"><span>Đã nối được</span><strong>${cleared}/${state.totalPairs} cặp</strong></div>
        <div class="stat-box"><span>Còn lại</span><strong>${state.pairsLeft} cặp</strong></div>
      `;
    } else if (mode === 'versus') {
      sound.win();
      const myScore = net.role === 'guest' ? state.p2Pairs : state.p1Pairs;
      const peerScore = net.role === 'guest' ? state.p1Pairs : state.p2Pairs;
      const tie = myScore === peerScore;
      const iWon = myScore > peerScore;
      if (isAuthority()) {
        if (state.p1Pairs > state.p2Pairs) awardSessionPoint('p1');
        else if (state.p2Pairs > state.p1Pairs) awardSessionPoint('p2');
        else awardSessionPoint('both');
      }
      ovTitle.textContent = tie ? '🤝 Hòa Nhau Quá Đỉnh!' : (iWon ? `🏆 ${net.getMyBadge()} Chiến Thắng!` : `🐰 ${net.getPeerBadge()} Nối Nhanh Quá!`);
      ovDesc.textContent = 'Cả hai đều thuộc lòng từng biểu cảm của bé Ngọc luôn rồi!';
      ovStats.innerHTML = `
        <div class="stat-box"><span>${net.getMyBadge()}</span><strong>${myScore} cặp</strong></div>
        <div class="stat-box"><span>${net.getPeerBadge()}</span><strong>${peerScore} cặp</strong></div>
        <div class="stat-box"><span>Thời gian</span><strong>${formatTime(sec)}</strong></div>
      `;
    } else {
      sound.win();
      const speedScore = Math.max(10, Math.round((state.totalPairs * 120) / sec));
      saveBest(speedScore, `${BOARD_SIZES[sizeKey].label.split(' ')[1]} • ${formatTime(sec)}`);
      if (isAuthority()) awardSessionPoint(mode === 'coop' ? 'both' : 'p1');
      ovTitle.textContent = '🎉 Dọn Sạch Bảng Ảnh Ngọc!';
      ovDesc.textContent = mode === 'coop'
        ? 'Hai bạn phối hợp quá ăn ý! Bé Ngọc vỗ tai khen thưởng nè 🐰👏'
        : 'Đỉnh quá! Bạn vừa ngắm trọn một bộ sưu tập siêu dễ thương của bé Ngọc!';
      ovStats.innerHTML = `
        <div class="stat-box"><span>Hoàn thành</span><strong>${formatTime(sec)}</strong></div>
        <div class="stat-box"><span>Còn dư giờ</span><strong>${formatTime(state.timeLeft || 0)}</strong></div>
      `;
    }

    renderSelectors();
    overlay.classList.remove('hidden');
  }

  btnHint.addEventListener('click', () => {
    if (!running || !state || state.ended || hintCooldown > 0) return;
    const pair = findAnyValidPair(state.grid, state.rows, state.cols);
    if (pair) {
      sound.pop();
      hintedPair = pair;
      startHintCooldown();
      renderBoard();
    } else if (isAuthority()) {
      shuffleRemainingGrid(state.grid, state.rows, state.cols);
      selected = null;
      hintedPair = null;
      if (isMultiplayer()) net.send('pk:shuffle', { grid: state.grid });
      renderBoard();
      showToast('🔀 Hết nước đi! Bé Ngọc tự xáo lại bài nha!');
    }
  });

  btnStart.addEventListener('click', () => {
    if (isMultiplayer() && !net.isHost()) {
      net.send('pk:req_start', {});
      showToast('Đã báo chủ phòng sẵn sàng nối ảnh! 🧩');
      return;
    }
    startGame(false);
  });

  const ro = new ResizeObserver(() => {
    if (running && state) renderBoard();
  });
  ro.observe(stageEl);

  renderSelectors();

  return {
    onNetMessage(msg) {
      if (msg.type === 'pk:cfg') {
        if (running && mode === 'solo') return;
        mode = msg.payload.mode;
        sizeKey = msg.payload.sizeKey;
        renderSelectors();
      } else if (msg.type === 'pk:req_start' && isMultiplayer() && net.isHost() && !running) {
        startGame(false);
      } else if (msg.type === 'pk:start') {
        if (msg.payload?.mode === 'solo') return;
        if (running && mode === 'solo') return;
        startGame(true, msg.payload);
      } else if (msg.type === 'pk:sel' && isMultiplayer()) {
        peerSelected = msg.payload?.sel || null;
        if (running) renderBoard();
      } else if (msg.type === 'pk:try_match' && isMultiplayer() && isAuthority() && state && !state.ended) {
        const { r1, c1, r2, c2 } = msg.payload;
        const path = findConnectPath(state.grid, state.rows, state.cols, r1, c1, r2, c2);
        if (path) {
          applyMatch(r1, c1, r2, c2, path, 'p2');
        } else {
          // Rare race condition (Host already cleared one of these tiles): sync authoritative cells back to Client
          net.sendReliable('pk:reject_match', {
            r1, c1, r2, c2,
            v1: state.grid[r1]?.[c1] ?? null,
            v2: state.grid[r2]?.[c2] ?? null,
            pairsLeft: state.pairsLeft,
            p1Pairs: state.p1Pairs,
            p2Pairs: state.p2Pairs,
          });
        }
      } else if (msg.type === 'pk:reject_match' && isMultiplayer() && !isAuthority() && state) {
        const p = msg.payload;
        const key = matchKey(p.r1, p.c1, p.r2, p.c2);
        pendingMatches.delete(key);
        if (state.grid[p.r1]) state.grid[p.r1][p.c1] = p.v1;
        if (state.grid[p.r2]) state.grid[p.r2][p.c2] = p.v2;
        state.pairsLeft = p.pairsLeft;
        state.p1Pairs = p.p1Pairs;
        state.p2Pairs = p.p2Pairs;
        renderBoard();
        updateHud();
      } else if (msg.type === 'pk:matched' && isMultiplayer() && !isAuthority() && state) {
        const p = msg.payload;
        const key = matchKey(p.r1, p.c1, p.r2, p.c2);
        const wasOptimistic = pendingMatches.delete(key);

        state.grid[p.r1][p.c1] = null;
        state.grid[p.r2][p.c2] = null;
        state.pairsLeft = p.pairsLeft;
        state.p1Pairs = p.p1Pairs;
        state.p2Pairs = p.p2Pairs;
        state.ended = p.ended;

        if (wasOptimistic) {
          // Client already animated & played sound at 0ms — just handle deadlock shuffle or game end
          if (p.grid) {
            state.grid = p.grid;
            showToast('🔀 Hết nước đi! Bé Ngọc tự xáo lại bài nha!');
            renderBoard();
          }
          updateHud();
          if (state.ended) finishGame();
          return;
        }

        state.combo++;
        if (selected && ((selected.r === p.r1 && selected.c === p.c1) || (selected.r === p.r2 && selected.c === p.c2))) {
          selected = null;
        }
        hintedPair = null;
        sound.match(state.combo);
        activeLine = p.path;
        clearTimeout(lineTimeout);
        renderBoard();
        lineTimeout = setTimeout(() => {
          activeLine = null;
          gridEl.querySelector('.onet-line-svg')?.remove();
          if (p.grid) {
            state.grid = p.grid;
            showToast('🔀 Hết nước đi! Bé Ngọc tự xáo lại bài nha!');
            renderBoard();
          }
        }, 280);
        updateHud();
        if (state.ended) finishGame();
      } else if (msg.type === 'pk:timeout' && isMultiplayer() && !isAuthority() && state && !state.ended) {
        state.ended = true;
        state.timedOut = true;
        state.timeLeft = 0;
        if (typeof msg.payload?.pairsLeft === 'number') state.pairsLeft = msg.payload.pairsLeft;
        updateHud();
        finishGame();
      } else if (msg.type === 'pk:shuffle' && isMultiplayer() && !isAuthority() && state) {
        state.grid = msg.payload.grid;
        selected = null;
        hintedPair = null;
        renderBoard();
        showToast('🔀 Hết nước đi! Bé Ngọc tự xáo lại bài nha!');
      }
    },
    destroy() {
      running = false;
      clearInterval(timerId);
      clearInterval(hintTimerId);
      clearTimeout(lineTimeout);
      ro.disconnect();
    },
  };
}
