// Game 9: 🕳️ Khu Vườn Nựng Thỏ (4×4 Calm Reflex Garden — Preloaded Zero-Flicker Photos + Clear Trap Art!)

const GAME_DURATION = 60;
const HOLE_COUNT = 16; // 4x4 grid!
const TRAP_BATH_SRC = 'assets/sprites/garden/trap_bath.svg';
const TRAP_GRUMPY_SRCS = [
  'assets/memes/meme_innocent.jpg',
  'assets/memes/meme_action.jpg',
];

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

export function createPetGardenGame(container, ctx) {
  const { photos, sound, net, showToast, saveBest, awardSessionPoint } = ctx;

  let mode = net.isConnected() ? 'coop' : 'solo'; // 'solo' | 'coop' | 'versus'
  let running = false;
  let rafId = null;
  let lastTs = 0;
  let timerId = null;

  const coverMeta = photos.getRandom('medium');

  // Preload & decode a dedicated pool of Ngọc photos + trap SVGs so pop-ups NEVER flicker or show 2 images!
  const readyNgocSrcs = [];
  let preloadDone = false;

  async function preloadGardenAssets() {
    const sampled = photos.sampleDistinct(16, 'thumb');
    const tasks = sampled.map((p) =>
      photos.loadImageElement(p.src).then(() => {
        if (!readyNgocSrcs.includes(p.src)) readyNgocSrcs.push(p.src);
      })
    );
    tasks.push(photos.loadImageElement(TRAP_BATH_SRC));
    TRAP_GRUMPY_SRCS.forEach((src) => tasks.push(photos.loadImageElement(src)));
    await Promise.allSettled(tasks);
    preloadDone = true;
  }
  const preloadPromise = preloadGardenAssets();

  container.innerHTML = `
    <div class="mg-shell">
      <div class="mg-hud">
        <span class="hud-pill sky" id="pg-timer">⏳ 01:00</span>
        <span class="hud-pill pink" id="pg-score">💕 0đ</span>
        <span class="hud-pill mint hidden" id="pg-vs">🎀 0 - 0 🧣</span>
        <span class="hud-pill carrot" id="pg-combo">🔥 x1</span>
      </div>

      <div class="garden-stage" id="pg-stage">
        <div class="garden-grid grid-4x4" id="pg-grid"></div>
      </div>

      <div class="arena-hint">
        🩷 Khung Hồng: Nựng (+10) • 💛 Khung Vàng: Ngọc Vàng (+35) • 🔵 Bồn Tắm / 🔴 Thỏ Quạu: NÉ!
      </div>

      <div class="mg-overlay" id="pg-overlay">
        <img class="mg-overlay-photo" id="pg-ov-photo" src="${coverMeta.src}" alt="Bé Ngọc" />
        <h2 id="pg-ov-title">🕳️ Khu Vườn Nựng Thỏ!</h2>
        <p id="pg-ov-desc">
          Khu vườn <strong>4×4 (16 hang cỏ)</strong> trong <strong>60 giây</strong>! Chạm nựng <strong>bé Ngọc khung Hồng</strong> (+10đ) & <strong>khung Vàng phát sáng</strong> (+35đ), tuyệt đối né <strong>Bồn Tắm Xanh</strong> và <strong>Thỏ Quạu Đỏ</strong> nhé!
        </p>
        <div class="result-stats hidden" id="pg-ov-stats"></div>
        <div class="mode-pills" id="pg-mode-pills"></div>
        <button class="btn btn-mint btn-lg" id="pg-btn-start">🕳️ Vào vườn nựng Ngọc!</button>
      </div>
    </div>
  `;

  const hudTimer = container.querySelector('#pg-timer');
  const hudScore = container.querySelector('#pg-score');
  const hudVs = container.querySelector('#pg-vs');
  const hudCombo = container.querySelector('#pg-combo');
  const gridEl = container.querySelector('#pg-grid');

  const overlay = container.querySelector('#pg-overlay');
  const ovPhoto = container.querySelector('#pg-ov-photo');
  const ovTitle = container.querySelector('#pg-ov-title');
  const ovDesc = container.querySelector('#pg-ov-desc');
  const ovStats = container.querySelector('#pg-ov-stats');
  const modePills = container.querySelector('#pg-mode-pills');
  const btnStart = container.querySelector('#pg-btn-start');

  let state = null;
  let rng = Math.random;
  let holeEls = [];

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

  function formatTime(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function renderModeSelector() {
    const conn = net.isConnected();
    if (!conn && mode !== 'solo') mode = 'solo';

    const opts = [
      { id: 'solo', label: '🐰 1 Người', sub: '60s • 16 hang cỏ nhịp vừa phải', enabled: true },
      { id: 'coop', label: '💕 2P Nựng Chung', sub: 'Cùng nựng chung khu vườn!', enabled: conn },
      { id: 'versus', label: '🏆 2P Đua Phản Xạ', sub: 'Ai nựng được nhiều Ngọc hơn thắng!', enabled: conn },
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
        if (net.isConnected() && mode !== 'solo') net.send('pg:mode', { mode });
      });
      modePills.appendChild(b);
    });

    btnStart.textContent = (isMultiplayer() && !net.isHost())
      ? '⏳ Báo chủ phòng sẵn sàng!'
      : '🕳️ Vào vườn nựng Ngọc!';
  }

  function buildGardenDOM() {
    gridEl.innerHTML = '';
    holeEls = [];
    for (let i = 0; i < HOLE_COUNT; i++) {
      const cell = document.createElement('button');
      cell.className = 'garden-hole';
      cell.type = 'button';
      cell.innerHTML = `
        <div class="hole-burrow"></div>
        <div class="hole-pop">
          <span class="hole-crown">👑</span>
          <img class="hole-img" alt="Bé Ngọc" />
        </div>
        <div class="hole-grass"></div>
        <div class="hole-fx"></div>
      `;
      cell.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        handleHoleTap(i, myOwnerTag(), true);
      });
      gridEl.appendChild(cell);
      holeEls.push({
        cell,
        pop: cell.querySelector('.hole-pop'),
        img: cell.querySelector('.hole-img'),
        fx: cell.querySelector('.hole-fx'),
      });
    }
  }

  function createInitialState(seed) {
    rng = mulberry32(seed);
    return {
      mode,
      seed,
      timeLeft: GAME_DURATION,
      emScore: 0,
      anhScore: 0,
      totalScore: 0,
      pets: 0,
      trapsHit: 0,
      combo: 0,
      maxCombo: 0,
      spawnAccum: 0.55,
      nextSpawnId: 1,
      holes: Array.from({ length: HOLE_COUNT }, () => ({
        active: false,
        spawnId: 0,
        kind: 'ngoc', // 'ngoc' | 'golden' | 'bath' | 'grumpy'
        ttl: 0,
        cooldown: 0, // Rest time after hiding so image never swaps mid-transition!
        whacked: false,
      })),
      ended: false,
    };
  }

  function updateHud() {
    if (!state) return;
    hudTimer.textContent = `⏳ ${formatTime(state.timeLeft)}`;
    hudTimer.classList.toggle('danger', state.timeLeft <= 10);
    hudScore.textContent = `💕 ${state.totalScore}đ`;
    hudCombo.textContent = `🔥 x${Math.max(1, state.combo)}`;
    hudVs.classList.toggle('hidden', mode !== 'versus');
    if (mode === 'versus') {
      hudVs.textContent = `🎀 ${state.emScore} - ${state.anhScore} 🧣`;
    }
  }

  function renderHole(idx) {
    const h = state.holes[idx];
    const el = holeEls[idx];
    if (!el) return;

    el.cell.classList.toggle('up', h.active && !h.whacked);
    el.cell.classList.remove('kind-ngoc', 'kind-golden', 'kind-bath', 'kind-grumpy');
    if (h.active) {
      el.cell.classList.add(`kind-${h.kind}`);
    }
  }

  function showHoleFx(idx, text, colorClass) {
    const el = holeEls[idx];
    if (!el) return;
    const span = document.createElement('span');
    span.className = `hole-fx-pop ${colorClass}`;
    span.textContent = text;
    el.fx.appendChild(span);
    setTimeout(() => span.remove(), 650);
  }

  function pickPreloadedNgocSrc() {
    if (readyNgocSrcs.length > 0) {
      return readyNgocSrcs[Math.floor(rng() * readyNgocSrcs.length)];
    }
    return photos.getRandom('thumb').src;
  }

  function spawnInFreeHole() {
    // Only pick holes that are hidden AND finished their pop-down transition (cooldown <= 0)
    const free = [];
    state.holes.forEach((h, i) => {
      if (!h.active && h.cooldown <= 0) free.push(i);
    });
    if (free.length === 0) return;

    const idx = free[Math.floor(rng() * free.length)];
    const r = rng();
    let kind = 'ngoc';
    if (r < 0.14) kind = 'golden';
    else if (r < 0.28) kind = 'bath';
    else if (r < 0.40) kind = 'grumpy';

    // Slightly brisker stay duration (1.95s -> 1.25s normal, 1.50s -> 1.0s golden)
    const progress = (GAME_DURATION - state.timeLeft) / GAME_DURATION;
    const baseTtl = kind === 'golden' ? 1.50 : 1.95;
    const ttl = Math.max(0.95, baseTtl - progress * 0.70);

    const h = state.holes[idx];
    h.active = true;
    h.spawnId = state.nextSpawnId++;
    h.kind = kind;
    h.ttl = ttl;
    h.whacked = false;

    const el = holeEls[idx];
    let targetSrc;
    if (kind === 'bath') targetSrc = TRAP_BATH_SRC;
    else if (kind === 'grumpy') targetSrc = TRAP_GRUMPY_SRCS[Math.floor(rng() * TRAP_GRUMPY_SRCS.length)];
    else targetSrc = pickPreloadedNgocSrc();

    if (el.img.getAttribute('src') !== targetSrc) {
      el.img.src = targetSrc;
    }

    renderHole(idx);
  }

  function handleHoleTap(idx, owner, isLocal = true, expectedSpawnId = null) {
    if (!running || !state || state.ended) return;
    const h = state.holes[idx];
    if (!h || !h.active || h.whacked) return;
    if (expectedSpawnId !== null && h.spawnId !== expectedSpawnId) return;

    h.whacked = true;
    h.active = false;
    h.ttl = 0;
    h.cooldown = 0.35; // Guarantee pop-down animation finishes before reusing hole!
    renderHole(idx);

    const colorCls = owner === 'anh' ? 'fx-anh' : 'fx-em';

    if (h.kind === 'bath' || h.kind === 'grumpy') {
      const pen = h.kind === 'bath' ? -20 : -15;
      state.trapsHit++;
      state.combo = 0;
      if (owner === 'em') state.emScore = Math.max(0, state.emScore + pen);
      else state.anhScore = Math.max(0, state.anhScore + pen);
      state.totalScore = Math.max(0, state.totalScore + pen);
      sound.splash();
      showHoleFx(idx, h.kind === 'bath' ? '🛁 -20' : '😤 -15', 'fx-bad');
    } else {
      state.pets++;
      state.combo++;
      state.maxCombo = Math.max(state.maxCombo, state.combo);
      const base = h.kind === 'golden' ? 35 : 10;
      const pts = base + Math.min(state.combo - 1, 6) * 2;
      if (owner === 'em') state.emScore += pts;
      else state.anhScore += pts;
      state.totalScore += pts;
      if (h.kind === 'golden') sound.match(5);
      else sound.boing();
      showHoleFx(idx, `${owner === 'anh' ? '💙' : '💕'} +${pts}`, colorCls);
    }

    if (isLocal && isMultiplayer()) {
      net.sendReliable('pg:tap', { idx, spawnId: h.spawnId, owner });
    }
    updateHud();
  }

  async function startGame(fromRemote = false, remoteInit = null) {
    if (!preloadDone) {
      btnStart.disabled = true;
      btnStart.textContent = '⏳ Đang tải ảnh Ngọc...';
      await Promise.race([preloadPromise, new Promise((r) => setTimeout(r, 1500))]);
      btnStart.disabled = false;
    }

    sound.boing();
    ovStats.classList.add('hidden');
    overlay.classList.add('hidden');

    const seed = (fromRemote && remoteInit?.seed)
      ? remoteInit.seed
      : Math.floor(Math.random() * 1e9);

    if (fromRemote && remoteInit) {
      mode = remoteInit.mode;
    }

    state = createInitialState(seed);
    for (let i = 0; i < HOLE_COUNT; i++) renderHole(i);

    if (!fromRemote && isMultiplayer()) {
      net.sendReliable('pg:start', { mode, seed });
    }

    clearInterval(timerId);
    timerId = setInterval(() => {
      if (!running || !state || state.ended) return;
      state.timeLeft = Math.max(0, state.timeLeft - 1);
      updateHud();
      if (state.timeLeft <= 0) {
        finishGame();
      }
    }, 1000);

    running = true;
    lastTs = performance.now();
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
    updateHud();
  }

  function finishGame() {
    if (!state || state.ended) return;
    state.ended = true;
    running = false;
    clearInterval(timerId);
    cancelAnimationFrame(rafId);

    for (let i = 0; i < HOLE_COUNT; i++) {
      state.holes[i].active = false;
      renderHole(i);
    }

    sound.win();
    if (mode !== 'versus') {
      saveBest(state.totalScore, `${state.totalScore}đ (${state.pets} lượt)`);
      if (state.totalScore >= 180 && isAuthority()) {
        awardSessionPoint(mode === 'coop' ? 'both' : 'p1');
      }
    }

    ovPhoto.src = photos.getRandom('medium').src;
    ovStats.classList.remove('hidden');

    if (mode === 'versus') {
      const myTag = myOwnerTag();
      const myScore = myTag === 'em' ? state.emScore : state.anhScore;
      const peerScore = myTag === 'em' ? state.anhScore : state.emScore;
      const tie = myScore === peerScore;
      const iWon = myScore > peerScore;
      if (isAuthority()) {
        if (state.emScore === state.anhScore) awardSessionPoint('both');
        else {
          const hostIsAnh = net.playerName === 'Anh';
          const hostWon = hostIsAnh ? (state.anhScore > state.emScore) : (state.emScore > state.anhScore);
          awardSessionPoint(hostWon ? 'p1' : 'p2');
        }
      }
      ovTitle.textContent = tie ? '🤝 Tay Nhanh Ngang Tài!' : (iWon ? `🏆 ${net.getMyBadge()} Nựng Đỉnh Nhất!` : `🐰 ${net.getPeerBadge()} Nhanh Tay Quá!`);
      ovDesc.textContent = 'Bé Ngọc được nựng tới mức lông phồng tròn vo luôn rồi! 💕';
      ovStats.innerHTML = `
        <div class="stat-box"><span>🎀 Em</span><strong>${state.emScore}đ</strong></div>
        <div class="stat-box"><span>🧣 Anh</span><strong>${state.anhScore}đ</strong></div>
        <div class="stat-box"><span>Tổng nựng</span><strong>${state.pets} lần</strong></div>
      `;
    } else {
      ovTitle.textContent = '🎉 Kết Thúc Giờ Nựng Thỏ!';
      ovDesc.textContent = state.totalScore >= 250
        ? 'Phản xạ siêu chuẩn xác! Cả khu vườn bé Ngọc cười tít mắt luôn ✨'
        : 'Chơi thêm ván nữa săn thật nhiều 👑 Ngọc khung Vàng nhé 🐰';
      ovStats.innerHTML = `
        <div class="stat-box"><span>Tổng điểm</span><strong>${state.totalScore}</strong></div>
        <div class="stat-box"><span>Đã nựng</span><strong>${state.pets} bé</strong></div>
        <div class="stat-box"><span>Combo tối đa</span><strong>x${Math.max(1, state.maxCombo)}</strong></div>
      `;
    }

    renderModeSelector();
    overlay.classList.remove('hidden');
  }

  function loop(ts) {
    if (!running || !state || state.ended) return;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    // Update active hole lifetimes & hide cooldowns
    for (let i = 0; i < HOLE_COUNT; i++) {
      const h = state.holes[i];
      if (h.cooldown > 0) h.cooldown = Math.max(0, h.cooldown - dt);
      if (h.active) {
        h.ttl -= dt;
        if (h.ttl <= 0) {
          h.active = false;
          h.cooldown = 0.35;
          renderHole(i);
        }
      }
    }

    // Slightly brisker 1-by-1 spawn pace across 16 holes (0.90s -> 0.52s)
    const progress = (GAME_DURATION - state.timeLeft) / GAME_DURATION;
    const interval = Math.max(0.52, 0.90 - progress * 0.38);
    state.spawnAccum -= dt;
    if (state.spawnAccum <= 0) {
      state.spawnAccum = interval;
      spawnInFreeHole();
    }

    rafId = requestAnimationFrame(loop);
  }

  btnStart.addEventListener('click', () => {
    if (isMultiplayer() && !net.isHost()) {
      net.sendReliable('pg:req_start', {});
      showToast('Đã báo chủ phòng sẵn sàng nựng thỏ! 🕳️');
      return;
    }
    startGame(false);
  });

  buildGardenDOM();
  renderModeSelector();

  return {
    onNetMessage(msg) {
      if (msg.type === 'pg:mode') {
        if (running && mode === 'solo') return;
        mode = msg.payload.mode;
        renderModeSelector();
      } else if (msg.type === 'pg:req_start' && isMultiplayer() && net.isHost() && !running) {
        startGame(false);
      } else if (msg.type === 'pg:start') {
        if (msg.payload?.mode === 'solo') return;
        if (running && mode === 'solo') return;
        startGame(true, msg.payload);
      } else if (msg.type === 'pg:tap' && isMultiplayer() && running && state && !state.ended) {
        handleHoleTap(msg.payload.idx, msg.payload.owner, false, msg.payload.spawnId);
      }
    },
    destroy() {
      running = false;
      clearInterval(timerId);
      cancelAnimationFrame(rafId);
    },
  };
}
