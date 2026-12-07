// Game 1: ⚡ Thỏ Phá Phách — Real 2D Room + Doorway Chị Đài + Per-Action Sprites + 3 Real-Photo Meme Bubbles!
// Custom assets folders (drop your files & run sync-sprites.bat or update-photos.bat):
//   assets/sprites/ngoc/  -> idle.png, run.png, chew_cord.png, pee.png, dig_laundry.png, jump_scale.png, flip_veggie.png, caught.png
//   assets/sprites/dai/   -> away.svg/.png, warning.svg/.png, watching.svg/.png, scolding.svg/.png
//   assets/memes/         -> meme_idle, meme_action, meme_innocent, meme_caught, dai_away, dai_warning, dai_watching, dai_scolding

const SCENE_W = 600;
const SCENE_H = 448;

// Chị Đài stands right in the left hallway doorway with feet planted firmly on the floor at y=338!
const DOOR_WATCHER = { x: 96, footY: 338, height: 206 };

// Exact foreground computer monitor + desk + legs occlusion polygon on 600x448
// Drawn OVER Chị Đài so her body naturally sits behind the desk while her feet stand on the floor!
function clipForegroundDesk(ctx2d) {
  ctx2d.beginPath();
  ctx2d.moveTo(0, 186);
  ctx2d.lineTo(62, 196);
  ctx2d.lineTo(62, 293);
  ctx2d.lineTo(126, 293);
  ctx2d.lineTo(126, 304);
  ctx2d.lineTo(122, 311);
  ctx2d.lineTo(122, 418);
  ctx2d.lineTo(114, 418);
  ctx2d.lineTo(114, 319);
  ctx2d.lineTo(74, 353);
  ctx2d.lineTo(74, 416);
  ctx2d.lineTo(64, 416);
  ctx2d.lineTo(64, 366);
  ctx2d.lineTo(0, 448);
  ctx2d.closePath();
  ctx2d.clip();
}

// Opening lying-down position where Ngọc watches Chị Đài before the first mischief tap
const START_SPOT = { x: 264, y: 368 };

// 6 real-room missions mapped to exact spots in assets/art/ngoc_room_2d.jpg (600x448)
const MISSIONS = [
  {
    id: 'pc_cable',
    spriteKey: 'chew_cord',
    icon: '🔌',
    name: 'Cắn dây điện',
    fx: '⚡',
    color: '#ffbb33',
    excuse: 'Dây máy tính tự đứt á chị Đài!',
    bunnyX: 146, bunnyY: 386, facing: -1,
    propX: 56, propY: 392,
  },
  {
    id: 'green_mat',
    spriteKey: 'pee',
    icon: '💦',
    name: 'Tè bậy lên thảm',
    fx: '💧',
    color: '#5cc4ff',
    excuse: 'Nhà WC tràn nước đó chị Đài!',
    bunnyX: 468, bunnyY: 378, facing: 1,
    propX: 506, propY: 382,
  },
  {
    id: 'fan_cord',
    spriteKey: 'chew_cord',
    icon: '🔌',
    name: 'Cắn dây điện',
    fx: '⚡',
    color: '#ff8844',
    excuse: 'Ngọc nằm cho mát có cắn đâu!',
    bunnyX: 344, bunnyY: 314, facing: 1,
    propX: 376, propY: 266,
  },
  {
    id: 'laundry',
    spriteKey: 'dig_laundry',
    icon: '🧺',
    name: 'Bới tung sọt quần áo',
    fx: '🧦',
    color: '#9aa8ff',
    excuse: 'Ngọc phụ chị Đài gấp đồ mà!',
    bunnyX: 422, bunnyY: 328, facing: 1,
    propX: 472, propY: 294,
  },
  {
    id: 'scale',
    spriteKey: 'jump_scale',
    icon: '⚖️',
    name: 'Phá cân điện tử',
    fx: '💥',
    color: '#ff7aa2',
    excuse: 'Cân hư rồi Ngọc nhẹ hều à!',
    bunnyX: 304, bunnyY: 286, facing: 1,
    propX: 304, propY: 288,
  },
  {
    id: 'veggies',
    spriteKey: 'flip_veggie',
    icon: '🥬',
    name: 'Lật úp dĩa rau',
    fx: '🥕',
    color: '#56c48a',
    excuse: 'Cái đĩa nó tự lật úp á chị Đài!',
    bunnyX: 256, bunnyY: 356, facing: -1,
    propX: 212, propY: 354,
  },
];

export function createMischiefGame(container, ctx) {
  const { photos, sound, net, showToast, saveBest, awardSessionPoint } = ctx;

  let mode = net.isConnected() ? 'coop' : 'solo'; // 'solo' | 'coop' | 'versus'
  let versusSwap = false;

  let running = false;
  let rafId = null;
  let lastTs = 0;

  let state = null;
  let syncAccum = 0;

  // Visual animation state
  let animTime = 0;
  let lookBlend = 0; // 0 = looking out hallway, 0.38 = warning peek, 1 = facing inward into room!
  let propShake = 0;
  let screenShake = 0;
  let particles = [];
  let popups = [];
  let excuseBubble = { text: '', timer: 0, x: SCENE_W / 2, y: 260 };

  // Smooth hopping positions for Ngọc (P1 & P2) across the wood floor
  const bunnyPos = [
    { x: START_SPOT.x, y: START_SPOT.y, hopPhase: 0, moving: false, moveDir: -1 },
    { x: START_SPOT.x + 68, y: START_SPOT.y + 8, hopPhase: 0, moving: false, moveDir: -1 },
  ];

  // Loaded image assets (room + custom sprites + 3 meme frames + optional Chị Đài real photo)
  let imgRoom = null;
  let imgDaiReal = null;
  const ngocSprites = {}; // { idle, run, chew_cord, pee, dig_laundry, jump_scale, flip_veggie, caught }
  const daiSprites = {};  // { away, warning, watching, scolding }
  const memeImgs = {
    meme_idle: null,
    meme_action: null,
    meme_innocent: null,
    meme_caught: null,
    dai_away: null,
    dai_warning: null,
    dai_watching: null,
    dai_scolding: null,
  };

  const coverPic = photos.getRandom('medium');
  const daiRealMeta = photos.getDaiRandom('medium');

  photos.loadImageElement('assets/art/ngoc_room_2d.jpg').then((im) => { imgRoom = im; });
  if (daiRealMeta) {
    photos.loadImageElement(daiRealMeta.src).then((im) => { imgDaiReal = im; });
  }

  // Load custom sprite & meme manifest cleanly with cache-busting query string so overwritten images ALWAYS refresh!
  fetch(`assets/sprites/manifest.json?t=${Date.now()}`, { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((manifest) => {
      if (!manifest) return;
      const ver = Date.now();
      Object.entries(manifest.ngoc || {}).forEach(([k, src]) => {
        photos.loadImageElement(`${src}?v=${ver}`).then((im) => { ngocSprites[k] = im; });
      });
      Object.entries(manifest.dai || {}).forEach(([k, src]) => {
        photos.loadImageElement(`${src}?v=${ver}`).then((im) => { daiSprites[k] = im; });
      });
      Object.entries(manifest.memes || {}).forEach(([k, src]) => {
        photos.loadImageElement(`${src}?v=${ver}`).then((im) => { memeImgs[k] = im; });
      });
    })
    .catch(() => {});

  // Fallback meme photos from Ngọc's 125-photo library if any meme slot is empty
  const fbMemeIdle = photos.getRandom('medium');
  const fbMemeAction = photos.getRandom('medium');
  const fbMemeInnocent = photos.getRandom('medium');
  const fbMemeCaught = photos.getRandom('medium');
  photos.loadImageElement(fbMemeIdle.src).then((im) => { if (!memeImgs.meme_idle) memeImgs.meme_idle = im; });
  photos.loadImageElement(fbMemeAction.src).then((im) => { if (!memeImgs.meme_action) memeImgs.meme_action = im; });
  photos.loadImageElement(fbMemeInnocent.src).then((im) => { if (!memeImgs.meme_innocent) memeImgs.meme_innocent = im; });
  photos.loadImageElement(fbMemeCaught.src).then((im) => { if (!memeImgs.meme_caught) memeImgs.meme_caught = im; });

  container.innerHTML = `
    <div class="mg-shell">
      <div class="mg-hud">
        <span class="hud-pill carrot" id="ms-missions">⚡ Đã phá: 0</span>
        <span class="hud-pill" id="ms-timer">⏱️ 45s</span>
        <span class="hud-pill danger" id="ms-lives">❤️❤️❤️</span>
      </div>

      <div class="mischief-stage">
        <div class="mischief-top-bar" id="ms-top-bar">
          <div class="mission-card">
            <div class="mission-header">
              <span id="ms-mission-title">🔌 Cắn dây điện</span>
              <span id="ms-progress-pct">0%</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill" id="ms-progress-fill"></div>
            </div>
            <div class="mission-partner-row hidden" id="ms-partner-row">
              <div class="mission-header partner">
                <span id="ms-mission-title-2">💦 Tè bậy lên thảm</span>
                <span id="ms-progress-pct-2">0%</span>
              </div>
              <div class="progress-track mini">
                <div class="progress-fill p2" id="ms-progress-fill-2"></div>
              </div>
            </div>
          </div>
        </div>

        <div class="mischief-room" id="ms-room">
          <canvas class="mischief-canvas" id="ms-canvas"></canvas>
        </div>

        <!-- Controls for Bunny Role -->
        <div class="mischief-controls" id="ms-ctrl-bunny">
          <button class="btn btn-pink tap-mash-btn" id="ms-btn-mash">
            <span id="ms-mash-label">BẮT ĐẦU QUẬY</span>
          </button>
        </div>

        <!-- Controls for Chị Đài Role (2P Versus) -->
        <div class="mischief-controls hidden" id="ms-ctrl-gf">
          <button class="btn btn-carrot tap-mash-btn" id="ms-btn-look">
            <span>👀 QUAY VÀO PHÒNG BẮT!</span>
            <small id="ms-look-cd">Sẵn sàng bắt quả tang Ngọc</small>
          </button>
          <button class="btn btn-sky tap-mash-btn" id="ms-btn-feint" style="flex:0.75">
            <span>😏 GIẢ VỜ HO</span>
            <small id="ms-feint-cd">Nhử cho Ngọc giật mình!</small>
          </button>
        </div>
      </div>

      <!-- Setup / Result Overlay -->
      <div class="mg-overlay" id="ms-overlay">
        <img class="mg-overlay-photo" id="ms-ov-photo" src="${coverPic.src}" alt="Bé Ngọc" />
        <h2 id="ms-ov-title">⚡ Thỏ Phá Phách</h2>
        <p id="ms-ov-desc">
          <strong>Chị Đài</strong> đang đứng ngay khuôn cửa nhìn ra hành lang bấm điện thoại. Lúc đầu Ngọc nằm rình yên tĩnh — chỉ khi Ngọc bắt đầu chạy đi phá đồ mới dễ bị nghe tiếng động và quay vào kiểm tra!
        </p>
        <div class="result-stats hidden" id="ms-ov-stats"></div>
        <div class="mode-pills" id="ms-mode-pills"></div>
        <button class="btn btn-soft btn-sm hidden" id="ms-btn-swap-role">🔄 Đổi vai</button>
        <button class="btn btn-pink btn-lg" id="ms-btn-start">▶ Vào phòng thôi!</button>
      </div>
    </div>
  `;

  const topBarEl = container.querySelector('#ms-top-bar');
  const roomEl = container.querySelector('#ms-room');
  const canvas = container.querySelector('#ms-canvas');
  const g = canvas.getContext('2d');

  const watcherBanner = container.querySelector('#ms-watcher-banner');
  const missionTitleEl = container.querySelector('#ms-mission-title');
  const progressPctEl = container.querySelector('#ms-progress-pct');
  const progressFillEl = container.querySelector('#ms-progress-fill');
  const partnerRowEl = container.querySelector('#ms-partner-row');
  const missionTitle2El = container.querySelector('#ms-mission-title-2');
  const progressPct2El = container.querySelector('#ms-progress-pct-2');
  const progressFill2El = container.querySelector('#ms-progress-fill-2');
  const hudMissions = container.querySelector('#ms-missions');
  const hudTimer = container.querySelector('#ms-timer');
  const hudLives = container.querySelector('#ms-lives');

  const ctrlBunny = container.querySelector('#ms-ctrl-bunny');
  const ctrlGf = container.querySelector('#ms-ctrl-gf');
  const btnMash = container.querySelector('#ms-btn-mash');
  const mashLabel = container.querySelector('#ms-mash-label');
  const btnLook = container.querySelector('#ms-btn-look');
  const lookCdEl = container.querySelector('#ms-look-cd');
  const btnFeint = container.querySelector('#ms-btn-feint');
  const feintCdEl = container.querySelector('#ms-feint-cd');

  const overlay = container.querySelector('#ms-overlay');
  const ovPhoto = container.querySelector('#ms-ov-photo');
  const ovTitle = container.querySelector('#ms-ov-title');
  const ovDesc = container.querySelector('#ms-ov-desc');
  const ovStats = container.querySelector('#ms-ov-stats');
  const modePills = container.querySelector('#ms-mode-pills');
  const btnSwapRole = container.querySelector('#ms-btn-swap-role');
  const btnStart = container.querySelector('#ms-btn-start');

  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  function resizeCanvas() {
    const rect = roomEl.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    scale = Math.min(rect.width / SCENE_W, rect.height / SCENE_H);
    offsetX = (rect.width - SCENE_W * scale) / 2;
    offsetY = (rect.height - SCENE_H * scale) / 2;
  }

  const ro = new ResizeObserver(resizeCanvas);
  ro.observe(roomEl);
  resizeCanvas();

  function isAuthority() {
    return !net.isConnected() || net.isHost();
  }

  function getMyRole() {
    if (mode !== 'versus' || !net.isConnected()) {
      return net.role === 'guest' ? 'bunny2' : 'bunny1';
    }
    const hostIsGf = versusSwap;
    if (net.isHost()) return hostIsGf ? 'gf' : 'bunny1';
    return hostIsGf ? 'bunny1' : 'gf';
  }

  function renderModeSelector() {
    const conn = net.isConnected();
    if (!conn && mode !== 'solo') mode = 'solo';

    const opts = [
      { id: 'solo', label: '🐰 1 Người', sub: 'Ngọc vs AI Chị Đài', enabled: true },
      { id: 'coop', label: '👯 2P Cùng Phá', sub: '2 thỏ vs AI Chị Đài', enabled: conn },
      { id: 'versus', label: '👀 2P 1v1', sub: 'Thỏ Ngọc vs Chị Đài', enabled: conn },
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
        if (net.isConnected()) net.send('ms:mode', { mode, versusSwap });
      });
      modePills.appendChild(b);
    });

    if (mode === 'versus' && conn) {
      btnSwapRole.classList.remove('hidden');
      const role = getMyRole();
      btnSwapRole.textContent = role === 'gf'
        ? '🔄 Đổi vai (Bạn đang làm: 👀 Chị Đài đứng cửa)'
        : '🔄 Đổi vai (Bạn đang làm: 🐰 Thỏ Ngọc phá phách)';
    } else {
      btnSwapRole.classList.add('hidden');
    }

    btnStart.textContent = (conn && !net.isHost())
      ? '⏳ Báo chủ phòng sẵn sàng!'
      : '▶ Vào phòng thôi!';
  }

  btnSwapRole.addEventListener('click', () => {
    sound.pop();
    versusSwap = !versusSwap;
    renderModeSelector();
    if (net.isConnected()) net.send('ms:mode', { mode, versusSwap });
  });

  function rollSuspicionThreshold(completed = 0) {
    const baseMin = Math.max(36, 54 - completed * 4);
    const baseMax = Math.max(66, 98 - completed * 5);
    return baseMin + Math.random() * (baseMax - baseMin);
  }

  function pickDistinctMission(excludeIdx1, excludeIdx2 = -1) {
    const candidates = [];
    for (let i = 0; i < MISSIONS.length; i++) {
      if (i !== excludeIdx1 && i !== excludeIdx2) candidates.push(i);
    }
    if (candidates.length === 0) return (excludeIdx1 + 1) % MISSIONS.length;
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  function createInitialState() {
    const m1 = Math.floor(Math.random() * MISSIONS.length);
    const m2 = pickDistinctMission(m1);
    return {
      mode,
      versusSwap,
      startedAction: false, // Timer & Chị Đài suspicion DO NOT run until Ngọc's first mischief tap!
      missionIdx: m1,
      missionIdx2: m2,
      progress: 0,
      progress2: 0,
      completed: 0,
      targetMissions: mode === 'versus' ? 10 : 999,
      timeLeft: mode === 'versus' ? 90 : 45,
      lives: mode === 'coop' ? 5 : 3,
      maxLives: mode === 'coop' ? 5 : 3,
      watcher: 'away', // 'away' | 'warning' | 'watching'
      watcherTimer: 0,
      suspicion: 0,
      suspicionThreshold: rollSuspicionThreshold(0),
      recentNoiseTimer: 0, // Only triggers turn-around when Ngọc recently made mischief!
      lookCooldown: 0,
      feintCooldown: 0,
      feintFlash: 0,
      b1Active: 0,
      b2Active: 0,
      b1Stun: 0,
      b2Stun: 0,
      tapsTotal: 0,
      ended: false,
      winReason: '',
    };
  }

  function spawnParticles(x, y, color, count = 8, emoji = null) {
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * (0.12 + Math.random() * 0.76);
      const spd = 65 + Math.random() * 115;
      particles.push({
        x, y,
        vx: Math.cos(ang) * spd + (Math.random() - 0.5) * 55,
        vy: Math.sin(ang) * spd - 25,
        g: 270,
        life: 0.5 + Math.random() * 0.35,
        maxLife: 0.85,
        r: 4 + Math.random() * 4.5,
        color,
        emoji,
      });
    }
  }

  function spawnPopup(x, y, text, color = '#e25380') {
    popups.push({ x, y, text, color, life: 0.8 });
  }

  function getTargetBunnyPos(mission, idx) {
    if (!state || !state.startedAction) {
      return {
        x: START_SPOT.x + (idx === 1 ? 66 : 0),
        y: START_SPOT.y + (idx === 1 ? 10 : 0),
      };
    }
    // In 2P Co-op, each bunny goes to its OWN separate mission object!
    return { x: mission.bunnyX, y: mission.bunnyY };
  }

  function startGame(fromRemote = false, remoteInit = null) {
    sound.boing();
    ovStats.classList.add('hidden');
    overlay.classList.add('hidden');
    particles = [];
    popups = [];
    excuseBubble = { text: '', timer: 0, x: SCENE_W / 2, y: 260 };

    if (fromRemote && remoteInit) {
      mode = remoteInit.mode;
      versusSwap = remoteInit.versusSwap;
      state = remoteInit;
    } else {
      state = createInitialState();
      if (net.isConnected()) net.send('ms:start', state);
    }

    // Place Ngọc calmly lying down at the start spot watching Chị Đài!
    bunnyPos[0].x = START_SPOT.x; bunnyPos[0].y = START_SPOT.y; bunnyPos[0].moving = false;
    bunnyPos[1].x = START_SPOT.x + 66; bunnyPos[1].y = START_SPOT.y + 10; bunnyPos[1].moving = false;

    const myRole = getMyRole();
    ctrlBunny.classList.toggle('hidden', myRole === 'gf');
    ctrlGf.classList.toggle('hidden', myRole !== 'gf');

    running = true;
    lastTs = performance.now();
    renderHud();
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
  }

  function applyBunnyTap(which) {
    if (!running || !state || state.ended) return;
    if (which === 1 && state.b1Stun > 0) return;
    if (which === 2 && state.b2Stun > 0) return;

    const isP2Coop = mode === 'coop' && which === 2;
    const mIdx = isP2Coop ? state.missionIdx2 : state.missionIdx;
    const mission = MISSIONS[mIdx];
    const bPos = bunnyPos[which - 1];

    // First mischief tap activates the countdown timer and sends Ngọc hopping to the first target!
    if (!state.startedAction) {
      state.startedAction = true;
    }

    if (state.watcher === 'watching') {
      sound.caught();
      state.lives = Math.max(0, state.lives - 1);
      if (isP2Coop) {
        state.progress2 = Math.max(0, state.progress2 - 16);
      } else {
        state.progress = Math.max(0, state.progress - 16);
      }
      if (which === 1) state.b1Stun = 2.2;
      else state.b2Stun = 2.2;
      // Keep Chị Đài facing inward scolding for the full stun duration!
      state.watcherTimer = Math.max(state.watcherTimer, 2.2);

      screenShake = 0.35;
      spawnParticles(bPos.x, bPos.y - 16, '#ff5c6c', 12, '💥');
      spawnPopup(bPos.x, bPos.y - 54, 'BỊ BẮT!', '#d93849');
      excuseBubble = { text: mission.excuse, timer: 2.2, x: bPos.x, y: bPos.y - 102 };
      showToast(`😱 Chị Đài bắt quả tang! "${mission.excuse}"`);

      if (state.lives <= 0) {
        finishGame(mode === 'versus' ? 'gf_wins' : 'caught_out');
      }
      if (net.isConnected() && isAuthority()) net.send('ms:state', state);
      return;
    }

    // Safe mischief tap! Generates noise -> builds Chị Đài's suspicion!
    sound.munch();
    const gain = 6.8;
    if (isP2Coop) {
      state.progress2 = Math.min(100, state.progress2 + gain);
    } else {
      state.progress = Math.min(100, state.progress + gain);
    }
    state.tapsTotal++;
    if (which === 1) state.b1Active = 0.28;
    else state.b2Active = 0.28;

    // Noise/suspicion trigger (ONLY mischief causes Chị Đài to hear and check!)
    state.recentNoiseTimer = 1.4;
    state.suspicion += (mode === 'coop' ? 7 : 10) + Math.random() * 10;

    propShake = 0.18;
    spawnParticles(mission.propX, mission.propY, mission.color, 6);
    spawnPopup(mission.propX + (Math.random() - 0.5) * 28, mission.propY - 22, mission.fx, '#df6d22');

    const curProg = isP2Coop ? state.progress2 : state.progress;
    if (curProg >= 100) {
      sound.rescue();
      state.completed++;
      if (isP2Coop) state.progress2 = 0;
      else state.progress = 0;

      spawnParticles(mission.propX, mission.propY - 10, '#ff7aa2', 18, '🎉');

      if (mode !== 'versus') {
        const bonusSec = mode === 'coop' ? 5 : 7;
        state.timeLeft = Math.min(60, state.timeLeft + bonusSec);
        showToast(`🎉 Phá xong "${mission.name}"! (+${bonusSec} giây)`);
      } else {
        showToast(`😈 Ngọc đã phá xong món ${state.completed}/${state.targetMissions}!`);
      }

      if (isP2Coop) {
        state.missionIdx2 = pickDistinctMission(state.missionIdx2, state.missionIdx);
      } else {
        state.missionIdx = pickDistinctMission(state.missionIdx, mode === 'coop' ? state.missionIdx2 : -1);
      }

      if (mode === 'versus' && state.completed >= state.targetMissions) {
        finishGame('bunny_wins');
      }
    }

    if (net.isConnected() && isAuthority()) net.send('ms:state', state);
  }

  function triggerGfLook() {
    if (!running || !state || state.ended) return;
    if (!state.startedAction) {
      showToast('Chờ bé Ngọc bắt đầu quậy đã nha chị Đài! 🐰');
      return;
    }
    if (state.watcher !== 'away' || state.lookCooldown > 0) return;
    sound.warn();
    state.watcher = 'warning';
    state.watcherTimer = 0.36;
    state.lookCooldown = 3.6;
    if (net.isConnected() && isAuthority()) net.send('ms:state', state);
  }

  function triggerGfFeint() {
    if (!running || !state || state.ended) return;
    if (!state.startedAction) return;
    if (state.watcher !== 'away' || state.feintCooldown > 0) return;
    sound.warn();
    state.feintFlash = 0.55;
    state.feintCooldown = 1.6;
    showToast('😏 Chị Đài giả vờ ho ngoài khuôn cửa...');
    if (net.isConnected() && isAuthority()) net.send('ms:state', state);
  }

  function finishGame(reason) {
    if (!state || state.ended) return;
    state.ended = true;
    state.winReason = reason;
    running = false;
    cancelAnimationFrame(rafId);

    if (net.isConnected() && isAuthority()) {
      net.send('ms:end', { state, reason });
    }
    showResultScreen(reason);
  }

  function showResultScreen(reason) {
    const score = state.completed;
    if (mode !== 'versus') {
      saveBest(score, `${score} món phá`);
    }

    ovPhoto.src = photos.getRandom('medium').src;
    ovStats.classList.remove('hidden');

    if (mode === 'versus') {
      const myRole = getMyRole();
      const bunnyWon = reason === 'bunny_wins';
      const iWon = (bunnyWon && myRole !== 'gf') || (!bunnyWon && myRole === 'gf');
      if (iWon) sound.win();
      else sound.caught();

      if (isAuthority()) {
        const hostWon = (bunnyWon && !versusSwap) || (!bunnyWon && versusSwap);
        awardSessionPoint(hostWon ? 'p1' : 'p2');
      }

      ovTitle.textContent = bunnyWon ? '😈 Thỏ Ngọc Quậy Thành Công!' : '👀 Chị Đài Bắt Quả Tang!';
      ovDesc.textContent = bunnyWon
        ? 'Bé Ngọc đã phá tan nát 10 món đồ trong phòng mà vẫn giả ngơ trót lọt!'
        : (reason === 'caught_out'
          ? 'Ngọc bị chị Đài bắt tại trận hết mạng rồi, chuẩn bị nghe giảng đạo nha!'
          : 'Hết giờ! Chị Đài canh gác quá xuất sắc, phòng an toàn!');
    } else {
      if (score >= 3) {
        sound.win();
        if (isAuthority()) awardSessionPoint(mode === 'coop' ? 'both' : 'p1');
      } else {
        sound.caught();
      }
      ovTitle.textContent = reason === 'caught_out' ? '😱 Chị Đài Bắt Hết Mạng Rồi!' : '⏰ Hết Giờ Quậy Phá!';
      ovDesc.textContent = score >= 4
        ? 'Quá dữ! Bé Ngọc chính thức thành trùm phá hoại phòng chị Đài! 🏆'
        : 'Khá lắm nhưng chị Đài vẫn thính tai lắm nha — phục thù ván nữa nào!';
    }

    ovStats.innerHTML = `
      <div class="stat-box"><span>Món đã phá</span><strong>${score}</strong></div>
      <div class="stat-box"><span>Số lần quậy</span><strong>${state.tapsTotal}</strong></div>
      <div class="stat-box"><span>Tim còn lại</span><strong>${state.lives}/${state.maxLives}</strong></div>
    `;

    renderModeSelector();
    overlay.classList.remove('hidden');
  }

  function updateAuthority(dt) {
    // Pause countdown & Chị Đài AI until Ngọc actually starts making mischief!
    if (state.startedAction) {
      state.timeLeft = Math.max(0, state.timeLeft - dt);
      if (state.timeLeft <= 0) {
        finishGame(mode === 'versus' ? 'gf_wins' : 'time_up');
        return;
      }
    }

    if (state.b1Active > 0) state.b1Active = Math.max(0, state.b1Active - dt);
    if (state.b2Active > 0) state.b2Active = Math.max(0, state.b2Active - dt);
    if (state.b1Stun > 0) state.b1Stun = Math.max(0, state.b1Stun - dt);
    if (state.b2Stun > 0) state.b2Stun = Math.max(0, state.b2Stun - dt);
    if (state.lookCooldown > 0) state.lookCooldown = Math.max(0, state.lookCooldown - dt);
    if (state.feintCooldown > 0) state.feintCooldown = Math.max(0, state.feintCooldown - dt);
    if (state.feintFlash > 0) state.feintFlash = Math.max(0, state.feintFlash - dt);
    if (state.recentNoiseTimer > 0) state.recentNoiseTimer = Math.max(0, state.recentNoiseTimer - dt);

    // Chị Đài AI ONLY reacts when Ngọc has actually been making noise/mischief!
    if (mode !== 'versus') {
      if (state.watcher === 'away') {
        if (state.startedAction && state.recentNoiseTimer > 0 && state.suspicion >= state.suspicionThreshold) {
          // 18% chance of funny fake-out cough once Ngọc has broken at least 1 item
          if (Math.random() < 0.18 && state.completed >= 1) {
            sound.warn();
            state.feintFlash = 0.52;
            state.suspicion *= 0.45;
          } else {
            sound.warn();
            state.watcher = 'warning';
            state.watcherTimer = Math.max(0.48, 0.78 - state.completed * 0.035);
          }
        } else if (state.recentNoiseTimer <= 0 && state.suspicion > 0) {
          // Quiet bunny -> suspicion gently cools off!
          state.suspicion = Math.max(0, state.suspicion - dt * 10);
        }
      } else if (state.watcher === 'warning') {
        state.watcherTimer -= dt;
        if (state.watcherTimer <= 0) {
          state.watcher = 'watching';
          state.watcherTimer = 1.45 + Math.random() * 1.1;
        }
      } else if (state.watcher === 'watching') {
        state.watcherTimer -= dt;
        if (state.watcherTimer <= 0) {
          state.watcher = 'away';
          state.suspicion = 0;
          state.suspicionThreshold = rollSuspicionThreshold(state.completed);
        }
      }
    } else {
      // 2P Human Chị Đài transitions
      if (state.watcher === 'warning') {
        state.watcherTimer -= dt;
        if (state.watcherTimer <= 0) {
          state.watcher = 'watching';
          state.watcherTimer = 1.75;
        }
      } else if (state.watcher === 'watching') {
        state.watcherTimer -= dt;
        if (state.watcherTimer <= 0) {
          state.watcher = 'away';
        }
      }
    }

    syncAccum += dt;
    if (net.isConnected() && syncAccum >= 0.08) {
      syncAccum = 0;
      net.send('ms:state', state);
    }
  }

  function renderHud() {
    if (!state) return;
    const myRole = getMyRole();
    const isGuestCoop = mode === 'coop' && myRole === 'bunny2';

    const myMission = MISSIONS[isGuestCoop ? state.missionIdx2 : state.missionIdx];
    const myProg = isGuestCoop ? state.progress2 : state.progress;
    const partnerMission = MISSIONS[isGuestCoop ? state.missionIdx : state.missionIdx2];
    const partnerProg = isGuestCoop ? state.progress : state.progress2;

    hudMissions.textContent = mode === 'versus'
      ? `⚡ Phá: ${state.completed}/${state.targetMissions}`
      : `⚡ Đã phá: ${state.completed}`;
    hudTimer.textContent = state.startedAction
      ? `⏱️ ${Math.ceil(state.timeLeft)}s`
      : `⏱️ ${Math.ceil(state.timeLeft)}s (Chờ)`;
    hudLives.textContent = '❤️'.repeat(state.lives) + '🤍'.repeat(Math.max(0, state.maxLives - state.lives));

    missionTitleEl.textContent = mode === 'coop'
      ? `${net.getMyBadge()}: ${myMission.icon} ${myMission.name}`
      : `${myMission.icon} ${myMission.name}`;
    progressPctEl.textContent = `${Math.round(myProg)}%`;
    progressFillEl.style.width = `${myProg}%`;

    partnerRowEl.classList.toggle('hidden', mode !== 'coop');
    if (mode === 'coop') {
      missionTitle2El.textContent = `${net.getPeerBadge()}: ${partnerMission.icon} ${partnerMission.name}`;
      progressPct2El.textContent = `${Math.round(partnerProg)}%`;
      progressFill2El.style.width = `${partnerProg}%`;
    }

    const isWarningVis = state.watcher === 'warning' || state.feintFlash > 0;
    const isWatching = state.watcher === 'watching';

    roomEl.classList.toggle('state-warning', isWarningVis && !isWatching);
    roomEl.classList.toggle('state-watching', isWatching);
    topBarEl.classList.toggle('state-warning', isWarningVis && !isWatching);
    topBarEl.classList.toggle('state-watching', isWatching);

    if (myRole !== 'gf') {
      const myStun = myRole === 'bunny2' ? state.b2Stun : state.b1Stun;
      btnMash.disabled = myStun > 0;
      if (!state.startedAction) {
        mashLabel.textContent = 'BẮT ĐẦU QUẬY';
      } else {
        mashLabel.textContent = myStun > 0 ? 'ĐANG BỊ MẮNG' : 'NHẤN LIÊN TỤC';
      }
    } else {
      btnLook.disabled = !state.startedAction || state.watcher !== 'away' || state.lookCooldown > 0;
      lookCdEl.textContent = !state.startedAction
        ? 'Chờ Ngọc bắt đầu phá đã!'
        : (state.watcher === 'watching'
          ? '👀 Đang soi bé Ngọc...'
          : (state.lookCooldown > 0 ? `Hồi chiêu: ${state.lookCooldown.toFixed(1)}s` : 'Sẵn sàng quay vào phòng bắt!'));
      btnFeint.disabled = !state.startedAction || state.watcher !== 'away' || state.feintCooldown > 0;
      feintCdEl.textContent = state.feintCooldown > 0
        ? `Chờ ${state.feintCooldown.toFixed(1)}s`
        : 'Nhử cho Ngọc giật mình!';
    }
  }

  // ==============================================================
  // 2D CANVAS RENDERER — REAL ROOM + DOORWAY CHỊ ĐÀI + SPRITES + 3 MEMES
  // ==============================================================
  function drawRoundRect(x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function drawRoomPhoto(isWatching, isWarning) {
    if (imgRoom) {
      g.drawImage(imgRoom, 0, 0, SCENE_W, SCENE_H);
    } else {
      g.fillStyle = '#fff4df';
      g.fillRect(0, 0, SCENE_W, SCENE_H);
    }
    if (isWatching) {
      g.fillStyle = 'rgba(255, 70, 95, 0.13)';
      g.fillRect(0, 0, SCENE_W, SCENE_H);
    } else if (isWarning) {
      g.fillStyle = 'rgba(255, 200, 60, 0.09)';
      g.fillRect(0, 0, SCENE_W, SCENE_H);
    }
  }

  function drawChiDaiAtDoorway(isWatching, isWarning, isScolding, targetX, targetY) {
    const cx = DOOR_WATCHER.x;
    const footY = DOOR_WATCHER.footY;
    const H = DOOR_WATCHER.height; // ~206px realistic human proportion inside ~275px doorway!
    const eyeY = footY - H + 22;

    // Dramatic red/pink vision spotlight cone sweeping FROM left doorway INTO the room toward Ngọc!
    if (lookBlend > 0.55 || isScolding) {
      const alpha = isScolding ? 1 : (lookBlend - 0.55) / 0.45;
      const sweepY = isScolding ? targetY : (targetY + Math.sin(animTime * 4.5) * 16);
      const beam = g.createLinearGradient(cx + 12, eyeY, targetX, sweepY);
      beam.addColorStop(0, `rgba(255, 86, 110, ${0.42 * alpha})`);
      beam.addColorStop(1, `rgba(255, 86, 110, ${0.07 * alpha})`);
      g.fillStyle = beam;
      g.beginPath();
      g.moveTo(cx + 10, eyeY - 10);
      g.lineTo(cx + 10, eyeY + 12);
      g.lineTo(targetX + 85, sweepY + 75);
      g.lineTo(targetX + 85, sweepY - 85);
      g.closePath();
      g.fill();
    }

    // Determine Chị Đài's exact state key across all 4 actions: away | warning | watching | scolding
    const daiState = isScolding
      ? 'scolding'
      : (isWatching ? 'watching' : (isWarning ? 'warning' : 'away'));

    const customSprite = daiSprites[daiState]
      || (daiState === 'scolding' ? daiSprites.watching : null)
      || daiSprites.away;

    g.save();
    // Planted 100% solidly at (cx, footY) — ZERO floating/bobbing!
    g.translate(cx, footY);

    // Subtle grounded floor shadow directly beneath her shoes
    g.fillStyle = 'rgba(74, 55, 59, 0.22)';
    g.beginPath();
    g.ellipse(0, 0, 18, 4.5, 0, 0, Math.PI * 2);
    g.fill();

    if (customSprite) {
      // Scale full-body custom sprite cleanly so feet rest solidly on the doorway floor (y = 0 -> footY)!
      const sprH = Math.round(H * 1.12);
      const sprW = sprH * (customSprite.naturalWidth / Math.max(1, customSprite.naturalHeight));
      g.drawImage(customSprite, -sprW / 2, -sprH + 5, sprW, sprH);
    } else {
      // Realistic human-proportioned illustrated 2D Chị Đài (total height ~206px, head ~1:6.3 ratio, feet at y=0)
      const ink = '#5c4338';
      g.lineJoin = 'round';
      g.lineCap = 'round';

      // --- Legs & Shoes planted firmly on the hallway floor at y = 0 ---
      // Slippers / indoor shoes
      g.fillStyle = '#ff9ebb';
      g.strokeStyle = ink;
      g.lineWidth = 1.6;
      g.beginPath(); g.ellipse(-8, -3, 8, 3.8, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(7, -3, 8, 3.8, 0, 0, Math.PI * 2); g.fill(); g.stroke();

      // Slender realistic lower legs / calves (y = -4 to -62)
      g.fillStyle = '#fce0ce';
      g.strokeStyle = ink;
      g.lineWidth = 1.6;
      drawRoundRect(-12, -62, 9.5, 58, 4); g.fill(); g.stroke();
      drawRoundRect(2.5, -62, 9.5, 58, 4); g.fill(); g.stroke();

      // --- Midi Skirt / Home Shorts (y = -114 to -56) ---
      g.fillStyle = '#6c5a6e';
      g.strokeStyle = ink;
      g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(-14, -114);
      g.lineTo(14, -114);
      g.lineTo(19, -56);
      g.lineTo(-19, -56);
      g.closePath();
      g.fill(); g.stroke();

      // --- Torso / Cozy Pastel Top (y = -164 to -112) ---
      g.fillStyle = isWatching ? '#ff7d9e' : '#ffa6c1';
      g.strokeStyle = ink;
      g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(-15, -162);
      g.quadraticCurveTo(0, -167, 15, -162);
      g.lineTo(17, -112);
      g.lineTo(-17, -112);
      g.closePath();
      g.fill(); g.stroke();

      // Neck
      g.fillStyle = '#fce0ce';
      g.fillRect(-4.5, -173, 9, 12);

      // Long dark brown hair flowing down upper back (y = -196 to -130)
      g.fillStyle = '#473034';
      g.beginPath();
      g.ellipse(lookBlend < 0.5 ? 5 : -3, -164, 17, 30, 0, 0, Math.PI * 2);
      g.fill();

      if (lookBlend < 0.5) {
        // Looking LEFT out into the hallway scrolling her phone!
        // Left arm bent forward holding smartphone out toward hallway
        g.fillStyle = '#ffa6c1';
        g.strokeStyle = ink;
        g.lineWidth = 1.7;
        g.beginPath();
        g.moveTo(-12, -156);
        g.lineTo(-24, -138);
        g.lineTo(-19, -132);
        g.lineTo(-8, -148);
        g.closePath();
        g.fill(); g.stroke();

        // Hand + glowing phone
        g.fillStyle = '#fce0ce';
        g.beginPath(); g.arc(-25, -137, 4, 0, Math.PI * 2); g.fill();
        g.save();
        g.translate(-29, -141);
        g.rotate(-0.28);
        drawRoundRect(-4, -9, 8, 16, 2.5);
        g.fillStyle = '#4a373b'; g.fill();
        g.fillStyle = '#a8e4ff'; g.fillRect(-2.8, -7, 5.6, 12);
        g.restore();

        // Profile head facing LEFT (realistic proportion: radius 15)
        g.fillStyle = '#fce0ce';
        g.strokeStyle = ink;
        g.lineWidth = 1.7;
        g.beginPath(); g.arc(-4, -184, 14.5, 0, Math.PI * 2); g.fill(); g.stroke();
        // Hair covering right/back of head
        g.fillStyle = '#473034';
        g.beginPath();
        g.arc(1, -186, 15.5, -Math.PI * 0.65, Math.PI * 0.55);
        g.fill();
        // Cute pink hair clip
        g.fillStyle = '#ff7aa2';
        g.beginPath(); g.ellipse(7, -192, 5, 3.2, 0.3, 0, Math.PI * 2); g.fill();
        // Side-profile eye looking down at phone
        g.fillStyle = '#3b2428';
        g.beginPath(); g.arc(-11, -183, 1.8, 0, Math.PI * 2); g.fill();
      } else {
        // Turned RIGHT facing directly INTO the room to check Ngọc!
        // Right arm on hip
        g.fillStyle = '#ff7d9e';
        g.strokeStyle = ink;
        g.lineWidth = 1.7;
        g.beginPath();
        g.moveTo(-14, -155);
        g.lineTo(-22, -134);
        g.lineTo(-14, -120);
        g.lineTo(-10, -124);
        g.lineTo(-16, -135);
        g.lineTo(-10, -149);
        g.closePath();
        g.fill(); g.stroke();

        if (imgDaiReal) {
          g.save();
          g.beginPath(); g.arc(1, -184, 17, 0, Math.PI * 2); g.clip();
          g.drawImage(imgDaiReal, -16, -201, 34, 34);
          g.restore();
          g.strokeStyle = '#ff4d62';
          g.lineWidth = 2.2;
          g.beginPath(); g.arc(1, -184, 17, 0, Math.PI * 2); g.stroke();
        } else {
          g.fillStyle = '#fce0ce';
          g.strokeStyle = ink;
          g.lineWidth = 1.7;
          g.beginPath(); g.arc(1, -184, 15, 0, Math.PI * 2); g.fill(); g.stroke();
          // Hair bangs
          g.fillStyle = '#473034';
          g.beginPath();
          g.arc(0, -187, 16, Math.PI * 0.9, Math.PI * 2.02);
          g.lineTo(12, -185);
          g.quadraticCurveTo(1, -193, -10, -185);
          g.closePath();
          g.fill();
          // Sharp glaring eyes looking RIGHT into the room
          [1, 10].forEach((ex) => {
            g.fillStyle = '#ffffff';
            g.beginPath(); g.ellipse(ex, -183, 3.4, 2.8, 0, 0, Math.PI * 2); g.fill();
            g.fillStyle = '#3b2428';
            g.beginPath(); g.arc(ex + 1.2, -183, 1.7, 0, Math.PI * 2); g.fill();
          });
          g.strokeStyle = '#473034';
          g.lineWidth = 1.6;
          g.beginPath();
          g.moveTo(-2.5, -188); g.lineTo(3.5, -186.5);
          g.moveTo(13, -188); g.lineTo(7.5, -186.5);
          g.stroke();
          g.strokeStyle = '#a8445c';
          g.lineWidth = 1.5;
          g.beginPath();
          g.moveTo(2.5, -176); g.quadraticCurveTo(5.5, -178, 8.5, -176);
          g.stroke();
        }
      }
    }

    g.restore();

    // Circular Meme Frame directly over Chị Đài's head matching all 4 states!
    const DAI_MEME_META = {
      away:     { img: memeImgs.dai_away || imgDaiReal,     color: '#ff9ebb', dx: 1 },
      warning:  { img: memeImgs.dai_warning || imgDaiReal,  color: '#ffaa22', dx: 5 },
      watching: { img: memeImgs.dai_watching || imgDaiReal, color: '#ff5c6c', dx: 6 },
      scolding: { img: memeImgs.dai_scolding || imgDaiReal, color: '#e63950', dx: 7 },
    };
    const dm = DAI_MEME_META[daiState];
    if (dm && dm.img) {
      drawMemeHeadCircle(cx + dm.dx, footY - 183, dm.img, dm.color);
    }

    // Minimal comic alert icon ("?!" / "👀" / "💢") crisp on top of the circular meme frame edge
    if (isWarning || isWatching || isScolding) {
      g.save();
      g.translate(cx + (dm?.dx || 5) + 22, footY - 199);
      g.fillStyle = isScolding ? '#e63950' : (isWatching ? '#ff4d62' : '#ffaa22');
      g.beginPath(); g.arc(0, 0, 12.5, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#fff';
      g.font = '900 11px Nunito, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(isScolding ? '💢' : (isWatching ? '👀' : '?!'), 0, 1);
      g.restore();
    }

    // CRITICAL DEPTH LAYER: Re-draw the foreground computer desk + monitor from ngoc_room_2d.jpg
    // RIGHT ON TOP OF Chị Đài so the desk cleanly occludes her legs/hips while her shoes stand on the floor!
    if (imgRoom) {
      g.save();
      clipForegroundDesk(g);
      g.drawImage(imgRoom, 0, 0, SCENE_W, SCENE_H);
      if (isWatching) {
        g.fillStyle = 'rgba(255, 70, 95, 0.13)';
        g.fillRect(0, 0, SCENE_W, SCENE_H);
      } else if (isWarning) {
        g.fillStyle = 'rgba(255, 200, 60, 0.09)';
        g.fillRect(0, 0, SCENE_W, SCENE_H);
      }
      g.restore();
    }
  }

  function drawHotspotFX(mission, progress) {
    if (!state || !state.startedAction) return;
    const pct = progress / 100;
    const px = mission.propX;
    const py = mission.propY;

    g.save();
    const ringPulse = 1 + Math.sin(animTime * 5) * 0.08;
    g.strokeStyle = 'rgba(255, 122, 162, 0.72)';
    g.lineWidth = 2.4;
    g.setLineDash([6, 5]);
    g.beginPath();
    g.ellipse(px, py + 4, 26 * ringPulse, 13 * ringPulse, 0, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);

    if (mission.id === 'pc_cable' || mission.id === 'fan_cord') {
      if (pct > 0.04 || propShake > 0) {
        const bolts = 2 + Math.floor(pct * 5);
        g.strokeStyle = '#ffbb22';
        g.lineWidth = 2.4;
        for (let i = 0; i < bolts; i++) {
          const ang = animTime * 9 + i * 1.5;
          const len = 10 + pct * 18;
          g.beginPath();
          g.moveTo(px, py);
          g.lineTo(px + Math.cos(ang) * len * 0.5, py + Math.sin(ang) * len * 0.5 - 4);
          g.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len);
          g.stroke();
        }
      }
    } else if (mission.id === 'green_mat') {
      if (pct > 0.04) {
        const rx = 10 + pct * 38;
        const ry = 5 + pct * 18;
        g.fillStyle = 'rgba(110, 210, 255, 0.72)';
        g.strokeStyle = '#4fb3ea';
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(px, py, rx, ry, 0.25, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        if (pct > 0.55) {
          g.font = '18px sans-serif';
          g.textAlign = 'center';
          g.fillText('🐤', px + 4, py - 2 + Math.sin(animTime * 6) * 2);
        }
      }
    } else if (mission.id === 'laundry') {
      const items = Math.floor(pct * 5);
      const colors = ['#ff8db0', '#ffe27a', '#7cc4ff', '#6be0b6', '#ffa86a'];
      for (let i = 0; i < items; i++) {
        const ox = (i - 2) * 11;
        const oy = -14 - (i % 2) * 8 + Math.sin(animTime * 5 + i) * 2;
        g.fillStyle = colors[i % colors.length];
        g.strokeStyle = '#ffffff';
        g.lineWidth = 1.5;
        g.beginPath();
        g.ellipse(px + ox, py + oy, 9, 6, (i - 2) * 0.3, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
    } else if (mission.id === 'scale') {
      if (pct > 0.06) {
        const labels = ['3.2 kg', '5.8 kg!', '9.9 kg?!', '18.5 kg!!', '99.9 kg 💥'];
        const txt = labels[Math.min(labels.length - 1, Math.floor(pct * labels.length))];
        drawRoundRect(px - 36, py - 58, 72, 22, 10);
        g.fillStyle = '#3b2428';
        g.fill();
        g.strokeStyle = '#ff944d';
        g.lineWidth = 2;
        g.stroke();
        g.fillStyle = '#7dffb3';
        g.font = '900 11px monospace';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(txt, px, py - 47);
      }
    } else if (mission.id === 'veggies') {
      const bits = Math.floor(pct * 6);
      for (let i = 0; i < bits; i++) {
        const ang = i * 1.1 + 0.4;
        const dist = 16 + pct * 22;
        g.fillStyle = i % 2 === 0 ? '#56c48a' : '#ff944d';
        g.beginPath();
        g.ellipse(px + Math.cos(ang) * dist, py + Math.sin(ang) * dist * 0.45, 7, 3, ang, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.restore();
  }

  // Draws the circular real-photo meme frame sized to cover ONLY Ngọc's head (no text, no bobbing!)
  function drawMemeHeadCircle(x, y, memeImg, borderColor) {
    const r = 21;
    const bx = Math.max(r + 6, Math.min(SCENE_W - r - 6, x));
    const by = Math.max(r + 6, Math.min(SCENE_H - r - 6, y));

    g.save();
    g.translate(bx, by);

    // Subtle soft drop shadow behind circular meme frame
    g.fillStyle = 'rgba(74, 55, 59, 0.2)';
    g.beginPath();
    g.arc(0, 2, r + 3, 0, Math.PI * 2);
    g.fill();

    // Clean crisp white outer ring
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(0, 0, r + 3, 0, Math.PI * 2);
    g.fill();

    // Clipped real-photo meme covering ONLY Ngọc's head!
    g.save();
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.clip();
    if (memeImg) {
      g.drawImage(memeImg, -r, -r, r * 2, r * 2);
    } else {
      g.fillStyle = '#ffeef4';
      g.fillRect(-r, -r, r * 2, r * 2);
    }
    g.restore();

    g.strokeStyle = borderColor;
    g.lineWidth = 2.8;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.stroke();

    g.restore();
  }

  // Expressive hand-drawn 2D fallback bunny sprite (used automatically for any pose lacking a custom .png)
  function drawFallback2DBunny(poseKey, facing, isP2) {
    const strokeCol = isP2 ? '#489ce3' : '#6c4d44';
    const accentCol = isP2 ? '#9fd3ff' : '#ffb8cf';
    const w = animTime;

    g.save();
    g.scale(facing, 1);
    g.lineJoin = 'round';
    g.lineCap = 'round';

    if (poseKey === 'idle') {
      // Lying flat bread-loaf bunny peeking sideways toward Chị Đài!
      // Tail
      g.fillStyle = '#ffffff'; g.strokeStyle = strokeCol; g.lineWidth = 2.2;
      g.beginPath(); g.arc(-30, 8, 8, 0, Math.PI * 2); g.fill(); g.stroke();
      // Long stretched loaf body
      g.beginPath(); g.ellipse(-4, 10, 29, 15, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      // Folded front paws
      g.beginPath(); g.ellipse(22, 19, 8, 4.5, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      // Head resting low
      g.beginPath(); g.ellipse(18, 2, 16, 13, -0.1, 0, Math.PI * 2); g.fill(); g.stroke();
      // Long ears relaxed back slightly
      [-1, 1].forEach((e) => {
        g.save();
        g.translate(10, -7);
        g.rotate(-0.85 + e * 0.16 + Math.sin(w * 2.5) * 0.04);
        g.fillStyle = '#ffffff'; g.strokeStyle = strokeCol; g.lineWidth = 2;
        g.beginPath(); g.ellipse(-12, 0, 15, 5.5, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = accentCol;
        g.beginPath(); g.ellipse(-12, 0, 10, 2.8, 0, 0, Math.PI * 2); g.fill();
        g.restore();
      });
      // Cute side-eye & pink nose
      g.fillStyle = '#4a3236';
      g.beginPath(); g.arc(24, 0, 2.6, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ff98b8';
      g.beginPath(); g.arc(32, 4, 2.5, 0, Math.PI * 2); g.fill();
    } else if (poseKey === 'run') {
      // Mid-hop dynamic running bunny!
      const stretch = Math.sin(w * 18) * 0.12;
      g.rotate(-0.18 + stretch);
      g.fillStyle = '#ffffff'; g.strokeStyle = strokeCol; g.lineWidth = 2.2;
      // Hind leg kicking back
      g.beginPath(); g.ellipse(-28, 12, 12, 5.5, 0.35, 0, Math.PI * 2); g.fill(); g.stroke();
      // Tail
      g.beginPath(); g.arc(-28, 0, 7.5, 0, Math.PI * 2); g.fill(); g.stroke();
      // Sleek leaping body
      g.beginPath(); g.ellipse(-2, 4, 25, 13, -0.1, 0, Math.PI * 2); g.fill(); g.stroke();
      // Front paws reaching forward
      g.beginPath(); g.ellipse(24, 10, 10, 4.5, -0.25, 0, Math.PI * 2); g.fill(); g.stroke();
      // Head
      g.beginPath(); g.ellipse(20, -6, 14, 12, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      // Ears streaming back in the wind
      [-1, 1].forEach((e) => {
        g.save();
        g.translate(12, -14);
        g.rotate(-0.55 + e * 0.14);
        g.fillStyle = '#ffffff'; g.strokeStyle = strokeCol; g.lineWidth = 2;
        g.beginPath(); g.ellipse(-13, 0, 15, 5, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = accentCol;
        g.beginPath(); g.ellipse(-13, 0, 10, 2.5, 0, 0, Math.PI * 2); g.fill();
        g.restore();
      });
      g.fillStyle = '#4a3236';
      g.beginPath(); g.arc(26, -8, 2.4, 0, Math.PI * 2); g.fill();
    } else if (poseKey === 'caught') {
      // Startled jumping bunny with ears straight up!
      g.fillStyle = '#ffffff'; g.strokeStyle = '#d93849'; g.lineWidth = 2.3;
      g.beginPath(); g.ellipse(0, 6, 20, 22, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      // Flailing paws
      g.beginPath(); g.ellipse(-18, -2, 8, 5, -0.5, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(18, -2, 8, 5, 0.5, 0, Math.PI * 2); g.fill(); g.stroke();
      // Head
      g.beginPath(); g.arc(0, -14, 16, 0, Math.PI * 2); g.fill(); g.stroke();
      // Shocked ears straight up wide!
      [-1, 1].forEach((dir) => {
        g.save();
        g.translate(dir * 9, -26);
        g.rotate(dir * 0.35);
        g.fillStyle = '#ffffff'; g.strokeStyle = '#d93849'; g.lineWidth = 2;
        g.beginPath(); g.ellipse(0, -13, 6, 15, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = '#ffc5d8';
        g.beginPath(); g.ellipse(0, -13, 3, 10, 0, 0, Math.PI * 2); g.fill();
        g.restore();
      });
      // Wide O_O eyes & tiny O mouth
      [-6, 6].forEach((ex) => {
        g.fillStyle = '#ffffff'; g.strokeStyle = '#3b2428'; g.lineWidth = 1.6;
        g.beginPath(); g.arc(ex, -15, 4, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = '#3b2428';
        g.beginPath(); g.arc(ex, -15, 1.5, 0, Math.PI * 2); g.fill();
      });
      g.fillStyle = '#ff6b82';
      g.beginPath(); g.ellipse(0, -7, 3, 4, 0, 0, Math.PI * 2); g.fill();
    } else {
      // Mischievous action poses (chew_cord, pee, dig_laundry, jump_scale, flip_veggie)!
      const chomp = Math.sin(w * 34) * 4;
      g.fillStyle = '#ffffff'; g.strokeStyle = strokeCol; g.lineWidth = 2.2;
      if (poseKey === 'dig_laundry' || poseKey === 'jump_scale') {
        // Upright bouncy / digging bunny
        g.beginPath(); g.ellipse(0, 6, 19, 22, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        g.beginPath(); g.ellipse(16, -2 + chomp, 9, 5, 0.2, 0, Math.PI * 2); g.fill(); g.stroke();
        g.beginPath(); g.ellipse(14, 6 - chomp, 9, 5, -0.2, 0, Math.PI * 2); g.fill(); g.stroke();
        g.beginPath(); g.arc(4, -14, 15, 0, Math.PI * 2); g.fill(); g.stroke();
        [-1, 1].forEach((e) => {
          g.save(); g.translate(2 + e * 6, -26); g.rotate(e * 0.22 + chomp * 0.03);
          g.fillStyle = '#ffffff'; g.strokeStyle = strokeCol; g.lineWidth = 2;
          g.beginPath(); g.ellipse(0, -12, 5.5, 14, 0, 0, Math.PI * 2); g.fill(); g.stroke();
          g.fillStyle = accentCol; g.beginPath(); g.ellipse(0, -12, 2.8, 9, 0, 0, Math.PI * 2); g.fill();
          g.restore();
        });
        g.fillStyle = '#4a3236'; g.beginPath(); g.arc(11, -16, 2.5, 0, Math.PI * 2); g.fill();
      } else if (poseKey === 'pee') {
        // Cheeky squat with lifted cotton tail!
        g.beginPath(); g.arc(-24, 4, 9, 0, Math.PI * 2); g.fill(); g.stroke();
        g.beginPath(); g.ellipse(-2, 10, 24, 16, -0.2, 0, Math.PI * 2); g.fill(); g.stroke();
        g.beginPath(); g.arc(16, -4, 15, 0, Math.PI * 2); g.fill(); g.stroke();
        [-1, 1].forEach((e) => {
          g.save(); g.translate(12, -16); g.rotate(-0.3 + e * 0.2);
          g.fillStyle = '#ffffff'; g.strokeStyle = strokeCol; g.lineWidth = 2;
          g.beginPath(); g.ellipse(0, -12, 5.5, 14, 0, 0, Math.PI * 2); g.fill(); g.stroke();
          g.fillStyle = accentCol; g.beginPath(); g.ellipse(0, -12, 2.8, 9, 0, 0, Math.PI * 2); g.fill();
          g.restore();
        });
        g.fillStyle = '#4a3236'; g.beginPath(); g.arc(21, -6, 2.4, 0, Math.PI * 2); g.fill();
      } else {
        // Low leaning chomp / flip pose (chew_cord, flip_veggie)
        g.beginPath(); g.arc(-26, 8, 8, 0, Math.PI * 2); g.fill(); g.stroke();
        g.beginPath(); g.ellipse(-4, 10, 25, 15, 0.12, 0, Math.PI * 2); g.fill(); g.stroke();
        g.beginPath(); g.ellipse(18, 20 + chomp * 0.4, 8, 4.5, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        g.beginPath(); g.ellipse(20, 4 + chomp * 0.5, 15, 13, 0.15, 0, Math.PI * 2); g.fill(); g.stroke();
        [-1, 1].forEach((e) => {
          g.save(); g.translate(12, -6); g.rotate(-0.65 + e * 0.18 + chomp * 0.03);
          g.fillStyle = '#ffffff'; g.strokeStyle = strokeCol; g.lineWidth = 2;
          g.beginPath(); g.ellipse(-11, 0, 14, 5.5, 0, 0, Math.PI * 2); g.fill(); g.stroke();
          g.fillStyle = accentCol; g.beginPath(); g.ellipse(-11, 0, 9, 2.6, 0, 0, Math.PI * 2); g.fill();
          g.restore();
        });
        g.fillStyle = '#4a3236'; g.beginPath(); g.arc(27, 2 + chomp * 0.4, 2.5, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ff98b8'; g.beginPath(); g.arc(34, 8 + chomp * 0.4, 2.4, 0, Math.PI * 2); g.fill();
      }
    }

    g.restore();
  }

  function drawBunnyCharacter(pos, mission, activeTimer, stunTimer, isP2, isWatching) {
    const isCaught = stunTimer > 0;
    const isMoving = pos.moving;
    const isPreStart = !state || !state.startedAction;
    const isActing = activeTimer > 0 && !isCaught && !isMoving && !isPreStart;
    const isFakeInnocent = !isPreStart && isWatching && !isCaught && !isActing;

    // Determine exact sprite pose key & facing direction
    let poseKey = 'idle';
    let facing = -1; // default peeking left toward Chị Đài at the doorway!

    if (isCaught) {
      poseKey = 'caught';
      facing = -1;
    } else if (isMoving) {
      poseKey = 'run';
      facing = pos.moveDir;
    } else if (isActing) {
      poseKey = mission.spriteKey;
      facing = mission.facing;
    } else {
      // Both pre-start idle & fake-innocent use the lying-down `idle` sprite!
      poseKey = 'idle';
      facing = -1;
    }

    // ZERO idle bobbing/floating! Only subtle hop arc while physically running across the floor.
    const hopArc = isMoving ? Math.abs(Math.sin(pos.hopPhase)) * 12 : 0;
    const yOffset = -hopArc;

    g.save();
    g.translate(pos.x, pos.y + yOffset);

    // Render custom sprite (assets/sprites/ngoc/*.svg or user .png) if present, else Canvas fallback!
    const customImg = ngocSprites[poseKey];
    if (customImg) {
      g.save();
      g.scale(facing, 1);
      const sprH = 88;
      const sprW = sprH * (customImg.naturalWidth / Math.max(1, customImg.naturalHeight));
      g.drawImage(customImg, -sprW / 2, -sprH + 33, sprW, sprH);
      g.restore();
    } else {
      g.fillStyle = 'rgba(74, 55, 59, 0.22)';
      g.beginPath();
      g.ellipse(0, 24 - yOffset, isCaught ? 22 : 33, 8, 0, 0, Math.PI * 2);
      g.fill();
      drawFallback2DBunny(poseKey, facing, isP2);
    }

    g.restore();

    // Circular Real-Photo Meme Frame covering ONLY Ngọc's head in EVERY state,
    // precisely calibrated to each of the 8 real-Ngọc sprite poses!
    const HEAD_ANCHORS = {
      idle:        { dx: 25, dy: -2 },
      run:         { dx: 28, dy: -16 },
      chew_cord:   { dx: 26, dy: 3 },
      pee:         { dx: 18, dy: -14 },
      dig_laundry: { dx: 8,  dy: -24 },
      jump_scale:  { dx: 4,  dy: -25 },
      flip_veggie: { dx: 28, dy: 2 },
      caught:      { dx: 0,  dy: -20 },
    };
    const anc = HEAD_ANCHORS[poseKey] || HEAD_ANCHORS.idle;
    const headX = pos.x + facing * anc.dx;
    const headY = pos.y + anc.dy + yOffset;

    if (isCaught) {
      drawMemeHeadCircle(headX, headY, memeImgs.meme_caught, '#ff5c6c');
    } else if (isMoving || isActing) {
      drawMemeHeadCircle(headX, headY, memeImgs.meme_action, '#ff7aa2');
    } else if (isFakeInnocent) {
      drawMemeHeadCircle(headX, headY, memeImgs.meme_innocent, '#5bd3a8');
    } else {
      drawMemeHeadCircle(headX, headY, memeImgs.meme_idle, '#ff944d');
    }
  }

  function renderCanvas(dt) {
    animTime += dt;
    if (propShake > 0) propShake = Math.max(0, propShake - dt);
    if (screenShake > 0) screenShake = Math.max(0, screenShake - dt);
    if (excuseBubble.timer > 0) excuseBubble.timer = Math.max(0, excuseBubble.timer - dt);

    const mission1 = state ? MISSIONS[state.missionIdx] : MISSIONS[0];
    const mission2 = state ? MISSIONS[state.missionIdx2 ?? ((state.missionIdx + 1) % MISSIONS.length)] : MISSIONS[1];

    // Smoothly hop bunnies toward their OWN separate mission spots!
    [0, 1].forEach((idx) => {
      const m = (mode === 'coop' && idx === 1) ? mission2 : mission1;
      const tgt = getTargetBunnyPos(m, idx);
      const bp = bunnyPos[idx];
      const dx = tgt.x - bp.x;
      const dy = tgt.y - bp.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 3) {
        bp.moving = true;
        bp.moveDir = dx >= 0 ? 1 : -1;
        const moveStep = Math.min(dist, dt * 340);
        bp.x += (dx / dist) * moveStep;
        bp.y += (dy / dist) * moveStep;
        bp.hopPhase += dt * 16;
      } else {
        bp.x = tgt.x;
        bp.y = tgt.y;
        bp.hopPhase = 0;
        bp.moving = false;
      }
    });

    const isScolding = !!(state && (state.b1Stun > 0 || state.b2Stun > 0));
    const isWatching = state?.watcher === 'watching' || isScolding;
    const isWarning = state?.watcher === 'warning' || (state?.feintFlash || 0) > 0;
    const targetLook = isWatching ? 1 : (isWarning ? 0.36 : 0);
    lookBlend += (targetLook - lookBlend) * Math.min(1, dt * 14);

    const rect = roomEl.getBoundingClientRect();
    g.clearRect(0, 0, rect.width, rect.height);

    g.save();
    const sx = screenShake > 0 ? (Math.random() - 0.5) * 9 : 0;
    const sy = screenShake > 0 ? (Math.random() - 0.5) * 9 : 0;
    g.translate(offsetX + sx, offsetY + sy);
    g.scale(scale, scale);

    g.beginPath();
    g.rect(0, 0, SCENE_W, SCENE_H);
    g.clip();

    drawRoomPhoto(isWatching, isWarning);
    drawChiDaiAtDoorway(isWatching, isWarning, isScolding, bunnyPos[0].x, bunnyPos[0].y);
    drawHotspotFX(mission1, state ? state.progress : 0);
    if (mode === 'coop' && state) {
      drawHotspotFX(mission2, state.progress2 || 0);
    }

    if (state) {
      if (mode === 'coop') {
        drawBunnyCharacter(bunnyPos[0], mission1, state.b1Active, state.b1Stun, false, isWatching);
        drawBunnyCharacter(bunnyPos[1], mission2, state.b2Active, state.b2Stun, true, isWatching);
      } else {
        drawBunnyCharacter(bunnyPos[0], mission1, state.b1Active, state.b1Stun, false, isWatching);
      }
    } else {
      drawBunnyCharacter(bunnyPos[0], mission1, 0, 0, false, false);
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      g.save();
      g.globalAlpha = Math.max(0, p.life / p.maxLife);
      if (p.emoji) {
        g.font = '18px sans-serif';
        g.textAlign = 'center';
        g.fillText(p.emoji, p.x, p.y);
      } else {
        g.fillStyle = p.color;
        g.beginPath();
        g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }

    // Floating popups
    for (let i = popups.length - 1; i >= 0; i--) {
      const pp = popups[i];
      pp.life -= dt;
      pp.y -= 34 * dt;
      if (pp.life <= 0) { popups.splice(i, 1); continue; }
      g.save();
      g.globalAlpha = Math.min(1, pp.life * 1.5);
      g.font = '900 16px Nunito, sans-serif';
      g.textAlign = 'center';
      g.strokeStyle = '#ffffff';
      g.lineWidth = 4;
      g.strokeText(pp.text, pp.x, pp.y);
      g.fillStyle = pp.color;
      g.fillText(pp.text, pp.x, pp.y);
      g.restore();
    }

    g.restore();
  }

  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    if (running) {
      if (isAuthority()) {
        updateAuthority(dt);
      } else if (state) {
        if (state.b1Active > 0) state.b1Active = Math.max(0, state.b1Active - dt);
        if (state.b2Active > 0) state.b2Active = Math.max(0, state.b2Active - dt);
      }
      renderHud();
    }

    renderCanvas(dt);
    rafId = requestAnimationFrame(loop);
  }

  function handleLocalMash() {
    if (!running || !state || state.ended) return;
    const myRole = getMyRole();
    if (myRole === 'gf') return;
    const which = myRole === 'bunny2' ? 2 : 1;

    if (isAuthority()) {
      applyBunnyTap(which);
    } else {
      if ((which === 1 ? state.b1Stun : state.b2Stun) <= 0) {
        sound.munch();
        propShake = 0.16;
        net.send('ms:tap', { which });
      }
    }
  }

  btnMash.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    handleLocalMash();
  });

  btnLook.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (isAuthority()) triggerGfLook();
    else net.send('ms:gf_look', {});
  });

  btnFeint.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (isAuthority()) triggerGfFeint();
    else net.send('ms:gf_feint', {});
  });

  const onKeyDown = (e) => {
    if (!running || e.repeat) return;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      if (getMyRole() === 'gf') {
        if (isAuthority()) triggerGfLook();
        else net.send('ms:gf_look', {});
      } else {
        handleLocalMash();
      }
    } else if (e.code === 'KeyF' && getMyRole() === 'gf') {
      if (isAuthority()) triggerGfFeint();
      else net.send('ms:gf_feint', {});
    }
  };
  window.addEventListener('keydown', onKeyDown);

  btnStart.addEventListener('click', () => {
    if (net.isConnected() && !net.isHost()) {
      net.send('ms:request_start', {});
      showToast('Đã báo chủ phòng sẵn sàng! 🐰');
      return;
    }
    startGame(false);
  });

  renderModeSelector();
  lastTs = performance.now();
  rafId = requestAnimationFrame(loop);

  return {
    onNetMessage(msg) {
      if (msg.type === 'ms:mode') {
        mode = msg.payload.mode;
        versusSwap = msg.payload.versusSwap;
        renderModeSelector();
      } else if (msg.type === 'ms:request_start' && net.isHost() && !running) {
        startGame(false);
      } else if (msg.type === 'ms:start') {
        startGame(true, msg.payload);
      } else if (msg.type === 'ms:state' && !isAuthority()) {
        const prevLives = state?.lives ?? 3;
        const prevWatcher = state?.watcher;
        const prevProg = state?.progress ?? 0;
        state = msg.payload;
        if (state.lives < prevLives) {
          sound.caught();
          screenShake = 0.35;
        }
        if (state.progress > prevProg) propShake = 0.14;
        if (state.watcher === 'warning' && prevWatcher === 'away') sound.warn();
        renderHud();
      } else if (msg.type === 'ms:tap' && isAuthority()) {
        applyBunnyTap(msg.payload?.which || 2);
      } else if (msg.type === 'ms:gf_look' && isAuthority()) {
        triggerGfLook();
      } else if (msg.type === 'ms:gf_feint' && isAuthority()) {
        triggerGfFeint();
      } else if (msg.type === 'ms:end' && !isAuthority()) {
        state = msg.payload.state;
        running = false;
        showResultScreen(msg.payload.reason);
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
