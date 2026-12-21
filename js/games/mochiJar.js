// Game 7: 🍡 Hũ Thỏ Mochi (Suika / Watermelon Bunny Merge — 1P / 2P Co-op / 2P Versus)

const ARENA_W = 400;
const ARENA_H = 560;
const JAR_L = 26;
const JAR_R = 374;
const JAR_B = 536;
const DANGER_Y = 128;
const GRAVITY = 720;

const MOCHI_TIERS = [
  { name: 'Thỏ Dâu', r: 17, color: '#ffd6e4', stroke: '#ff7aa2', pts: 2 },
  { name: 'Thỏ Đào', r: 23, color: '#ffe0c7', stroke: '#ff944d', pts: 6 },
  { name: 'Thỏ Bạc Hà', r: 29, color: '#d4f5e5', stroke: '#45b884', pts: 14 },
  { name: 'Thỏ Bơ Sữa', r: 36, color: '#fff1b8', stroke: '#e0a526', pts: 28 },
  { name: 'Thỏ Oải Hương', r: 44, color: '#e8dcff', stroke: '#936ce0', pts: 52 },
  { name: 'Thỏ Mây Xanh', r: 53, color: '#d4eeff', stroke: '#489ce3', pts: 90 },
  { name: 'Thỏ Hồng Ngọc', r: 63, color: '#ffc2d7', stroke: '#e25380', pts: 160 },
  { name: '👑 Thỏ Trùm Ngọc!', r: 74, color: '#fff3c4', stroke: '#f09424', pts: 320, boss: true },
];

export function createMochiJarGame(container, ctx) {
  const { photos, sound, net, showToast, saveBest, awardSessionPoint } = ctx;

  let mode = net.isConnected() ? 'coop' : 'solo'; // 'solo' | 'coop' | 'versus'
  let running = false;
  let rafId = null;
  let lastTs = 0;

  // All 8 tiers display distinct real photos of Bé Ngọc, re-randomized every run!
  let tierPhotoIds = [];
  const tierImgs = Array(MOCHI_TIERS.length).fill(null);

  function loadTierPhotos(customIds = null) {
    if (Array.isArray(customIds) && customIds.length === MOCHI_TIERS.length) {
      tierPhotoIds = [...customIds];
    } else {
      const sampled = photos.sampleDistinct(MOCHI_TIERS.length, 'thumb');
      tierPhotoIds = sampled.map((p) => p.id);
    }
    tierPhotoIds.forEach((pid, idx) => {
      const src = photos.getById(pid, 'thumb');
      photos.loadImageElement(src).then((im) => { tierImgs[idx] = im; });
    });
  }
  loadTierPhotos();
  const coverPic = photos.getRandom('medium');

  container.innerHTML = `
    <div class="mg-shell">
      <div class="mg-hud">
        <span class="hud-pill pink" id="mj-score">🍡 0đ</span>
        <span class="hud-pill carrot" id="mj-next">Tiếp: Thỏ Dâu</span>
        <span class="hud-pill sky hidden" id="mj-timer">⏳ 01:30</span>
        <span class="hud-pill mint hidden" id="mj-vs">🎀 0 - 0 🧣</span>
      </div>

      <div class="arena-wrap" id="mj-wrap">
        <canvas class="arena-canvas" id="mj-canvas"></canvas>
      </div>

      <div class="arena-hint" id="mj-hint">
        👆 Kéo ngang chọn vị trí rồi thả để hợp thể thành 👑 Thỏ Trùm Ngọc!
      </div>

      <div class="mg-overlay" id="mj-overlay">
        <img class="mg-overlay-photo" id="mj-ov-photo" src="${coverPic.src}" alt="Bé Ngọc" />
        <h2 id="mj-ov-title">🍡 Hũ Thỏ Mochi!</h2>
        <p id="mj-ov-desc">
          Thả các bé thỏ Mochi tròn vo vào hũ! Hai bé cùng màu chạm nhau sẽ <strong>hợp thể to hơn</strong> cho tới khi tạo ra <strong>👑 Thỏ Trùm Khổng Lồ</strong> mang mặt bé Ngọc! Đừng để tràn vạch đỏ nhé!
        </p>
        <div class="result-stats hidden" id="mj-ov-stats"></div>
        <div class="mode-pills" id="mj-mode-pills"></div>
        <button class="btn btn-pink btn-lg" id="mj-btn-start">🍡 Bắt đầu thả Mochi!</button>
      </div>
    </div>
  `;

  const wrap = container.querySelector('#mj-wrap');
  const canvas = container.querySelector('#mj-canvas');
  const g = canvas.getContext('2d');

  const hudScore = container.querySelector('#mj-score');
  const hudNext = container.querySelector('#mj-next');
  const hudTimer = container.querySelector('#mj-timer');
  const hudVs = container.querySelector('#mj-vs');
  const overlay = container.querySelector('#mj-overlay');
  const ovPhoto = container.querySelector('#mj-ov-photo');
  const ovTitle = container.querySelector('#mj-ov-title');
  const ovDesc = container.querySelector('#mj-ov-desc');
  const ovStats = container.querySelector('#mj-ov-stats');
  const modePills = container.querySelector('#mj-mode-pills');
  const btnStart = container.querySelector('#mj-btn-start');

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

  let state = null;
  let particles = [];
  let floatTexts = [];
  let aimX = ARENA_W / 2;
  let pointerDown = false;
  let dropCooldown = 0;
  let vsTimerId = null;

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

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function randDropTier() {
    // Only drop small/medium starter tiers (0..3)
    const r = Math.random();
    if (r < 0.36) return 0;
    if (r < 0.68) return 1;
    if (r < 0.90) return 2;
    return 3;
  }

  function renderModeSelector() {
    const conn = net.isConnected();
    if (!conn && mode !== 'solo') mode = 'solo';

    const opts = [
      { id: 'solo', label: '🐰 1 Người', sub: 'Hợp thể vô tận • Phá kỷ lục', enabled: true },
      { id: 'coop', label: '💕 2P Chung Hũ', sub: 'Cùng thả vào 1 hũ tạo Thỏ Trùm!', enabled: conn },
      { id: 'versus', label: '🏆 2P Đua 90s', sub: 'Ai hợp thể điểm cao hơn thắng!', enabled: conn },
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
        if (net.isConnected() && mode !== 'solo') net.send('mj:mode', { mode });
      });
      modePills.appendChild(b);
    });

    btnStart.textContent = (isMultiplayer() && !net.isHost())
      ? '⏳ Báo chủ phòng sẵn sàng!'
      : '🍡 Bắt đầu thả Mochi!';
  }

  function addParticles(x, y, color, count = 10, emoji = null) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 45 + Math.random() * 95;
      particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 30,
        life: 0.5 + Math.random() * 0.25,
        maxLife: 0.75,
        r: 4 + Math.random() * 4,
        color,
        emoji,
      });
    }
  }

  function addFloatText(x, y, text, color = '#e25380') {
    floatTexts.push({ x, y, text, color, life: 0.9 });
  }

  function createInitialState() {
    return {
      mode,
      score: 0,
      peerScore: 0,
      maxTier: 0,
      merges: 0,
      curTier: randDropTier(),
      nextTier: randDropTier(),
      balls: [], // { id, x, y, vx, vy, tier, age, merged }
      nextId: 1,
      dangerTime: 0,
      timeLeft: mode === 'versus' ? 90 : 0,
      ended: false,
      overflowed: false,
    };
  }

  function formatTime(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function updateHud() {
    if (!state) return;
    hudScore.textContent = `🍡 ${state.score}đ`;
    hudNext.textContent = `Tiếp: ${MOCHI_TIERS[state.nextTier].name}`;
    hudTimer.classList.toggle('hidden', mode !== 'versus');
    hudVs.classList.toggle('hidden', mode !== 'versus');
    if (mode === 'versus') {
      hudTimer.textContent = `⏳ ${formatTime(state.timeLeft)}`;
      hudTimer.classList.toggle('danger', state.timeLeft <= 15);
      const myIsAnh = myOwnerTag() === 'anh';
      const emPts = myIsAnh ? state.peerScore : state.score;
      const anhPts = myIsAnh ? state.score : state.peerScore;
      hudVs.textContent = `🎀 ${emPts} - ${anhPts} 🧣`;
    }
  }

  function startGame(fromRemote = false, remoteInit = null) {
    sound.boing();
    ovStats.classList.add('hidden');
    overlay.classList.add('hidden');
    particles = [];
    floatTexts = [];
    dropCooldown = 0;
    aimX = ARENA_W / 2;

    if (fromRemote && remoteInit) {
      mode = remoteInit.mode;
      loadTierPhotos(remoteInit.photoIds);
    } else {
      loadTierPhotos(null);
    }
    state = createInitialState();
    if (!fromRemote && isMultiplayer()) {
      net.sendReliable('mj:start', { mode, photoIds: tierPhotoIds });
    }

    clearInterval(vsTimerId);
    if (mode === 'versus') {
      vsTimerId = setInterval(() => {
        if (!running || !state || state.ended) return;
        state.timeLeft = Math.max(0, state.timeLeft - 1);
        updateHud();
        if (state.timeLeft <= 0 && isAuthority()) {
          net.sendReliable('mj:vs_end', { score: state.score });
          finishGame(false);
        }
      }, 1000);
    }

    running = true;
    lastTs = performance.now();
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
    updateHud();
  }

  function dropMochi(x, tier, isLocal = true) {
    if (!state || state.ended) return;
    const def = MOCHI_TIERS[tier];
    const cx = clamp(x, JAR_L + def.r + 2, JAR_R - def.r - 2);

    if (isLocal) {
      if (dropCooldown > 0) return;
      dropCooldown = 0.42;
      sound.pop();
      state.curTier = state.nextTier;
      state.nextTier = randDropTier();
      if (mode === 'coop' && isMultiplayer()) {
        net.sendReliable('mj:drop', { x: Math.round(cx * 10) / 10, tier });
      }
    }

    state.balls.push({
      id: state.nextId++,
      x: cx,
      y: 78,
      vx: 0,
      vy: 20,
      tier,
      age: 0,
      merged: false,
    });
    updateHud();
  }

  function stepPhysics(dt) {
    if (dropCooldown > 0) dropCooldown = Math.max(0, dropCooldown - dt);

    const subSteps = 3;
    const subDt = dt / subSteps;
    let scoreChanged = false;

    for (let s = 0; s < subSteps; s++) {
      // Integrate velocity & wall boundaries
      for (const b of state.balls) {
        if (b.merged) continue;
        b.age += subDt;
        b.vy += GRAVITY * subDt;
        b.x += b.vx * subDt;
        b.y += b.vy * subDt;
        b.vx *= 0.996;

        const r = MOCHI_TIERS[b.tier].r;
        if (b.x - r < JAR_L) {
          b.x = JAR_L + r;
          b.vx = Math.abs(b.vx) * 0.35;
        } else if (b.x + r > JAR_R) {
          b.x = JAR_R - r;
          b.vx = -Math.abs(b.vx) * 0.35;
        }
        if (b.y + r > JAR_B) {
          b.y = JAR_B - r;
          b.vy = -Math.abs(b.vy) * 0.22;
          b.vx *= 0.88;
        }
      }

      // Circle-circle collisions & merges
      const newBalls = [];
      for (let i = 0; i < state.balls.length; i++) {
        const a = state.balls[i];
        if (a.merged) continue;
        for (let j = i + 1; j < state.balls.length; j++) {
          const b = state.balls[j];
          if (b.merged) continue;

          const ra = MOCHI_TIERS[a.tier].r;
          const rb = MOCHI_TIERS[b.tier].r;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          const minDist = ra + rb;

          if (dist < minDist && dist > 0.001) {
            // Merge if same tier! (Two Max-Tier Bosses touching pop together in a giant Suika celebration!)
            if (a.tier === b.tier) {
              a.merged = true;
              b.merged = true;
              const mx = (a.x + b.x) / 2;
              const my = (a.y + b.y) / 2;

              if (a.tier >= MOCHI_TIERS.length - 1) {
                // Double Boss Super-Clear: frees up huge jar space & awards +800 pts!
                const bonus = 800;
                state.score += bonus;
                state.merges++;
                scoreChanged = true;
                sound.win();
                addParticles(mx, my, '#f09424', 28, '👑');
                addParticles(mx, my, '#ff7aa2', 16, '💕');
                addFloatText(mx, my - 20, `+${bonus} 👑 SIÊU HỢP THỂ!`, '#e07b00');
                showToast('👑 HAI THỎ TRÙM HỢP THỂ BÙNG NỔ! +800đ & Trống hẳn hũ luôn!! 🎉');
                break;
              }

              const nextT = a.tier + 1;
              const nextDef = MOCHI_TIERS[nextT];
              const cx = clamp(mx, JAR_L + nextDef.r, JAR_R - nextDef.r);
              const cy = Math.min(JAR_B - nextDef.r, my);

              newBalls.push({
                id: state.nextId++,
                x: cx,
                y: cy,
                vx: (a.vx + b.vx) * 0.25,
                vy: -80,
                tier: nextT,
                age: 0.3,
                merged: false,
              });

              state.score += nextDef.pts;
              state.merges++;
              state.maxTier = Math.max(state.maxTier, nextT);
              scoreChanged = true;

              sound.match(nextT + 1);
              addParticles(cx, cy, nextDef.stroke, nextDef.boss ? 20 : 10, nextDef.boss ? '👑' : '✨');
              addFloatText(cx, cy - nextDef.r * 0.5, `+${nextDef.pts}`, nextDef.stroke);
              if (nextDef.boss) {
                showToast('👑 CHÚC MỪNG! Bạn đã hợp thể ra Thỏ Trùm Ngọc Khổng Lồ!! 🎉');
              }
              break;
            }

            // Elastic positional separation
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = minDist - dist;
            const massA = ra * ra;
            const massB = rb * rb;
            const totalM = massA + massB;
            a.x -= nx * overlap * (massB / totalM);
            a.y -= ny * overlap * (massB / totalM);
            b.x += nx * overlap * (massA / totalM);
            b.y += ny * overlap * (massA / totalM);

            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const relNorm = rvx * nx + rvy * ny;
            if (relNorm < 0) {
              const restitution = 0.2;
              const imp = -(1 + restitution) * relNorm / (1 / massA + 1 / massB);
              a.vx -= (imp / massA) * nx;
              a.vy -= (imp / massA) * ny;
              b.vx += (imp / massB) * nx;
              b.vy += (imp / massB) * ny;
            }
          }
        }
      }

      if (newBalls.length > 0) {
        state.balls = state.balls.filter((b) => !b.merged).concat(newBalls);
      }
    }

    if (scoreChanged) {
      updateHud();
      if (mode === 'versus' && isMultiplayer()) {
        net.sendFast('mj:vs_score', { score: state.score });
      }
    }

    // Check overflow above red danger line (only settled balls with age > 1.2s)
    const overflowing = state.balls.some((b) => b.age > 1.2 && b.y - MOCHI_TIERS[b.tier].r < DANGER_Y);
    if (overflowing) {
      state.dangerTime += dt;
      if (state.dangerTime >= 2.2) {
        if (mode === 'coop' && isMultiplayer() && isAuthority()) {
          net.sendReliable('mj:overflow', { score: state.score, maxTier: state.maxTier });
        }
        finishGame(true);
      }
    } else {
      state.dangerTime = Math.max(0, state.dangerTime - dt * 2);
    }
  }

  function finishGame(overflowed) {
    if (!state || state.ended) return;
    state.ended = true;
    state.overflowed = overflowed;
    running = false;
    clearInterval(vsTimerId);
    cancelAnimationFrame(rafId);

    const bestTierName = MOCHI_TIERS[state.maxTier]?.name || 'Thỏ Dâu';
    if (mode !== 'versus') {
      saveBest(state.score, `${state.score}đ (${bestTierName})`);
      if (state.score >= 400) {
        sound.win();
        if (isAuthority()) awardSessionPoint(mode === 'coop' ? 'both' : 'p1');
      } else {
        sound.caught();
      }
    }

    ovPhoto.src = photos.getRandom('medium').src;
    ovStats.classList.remove('hidden');

    if (mode === 'versus') {
      sound.win();
      const tie = state.score === state.peerScore;
      const iWon = state.score > state.peerScore;
      if (isAuthority()) {
        if (tie) awardSessionPoint('both');
        else awardSessionPoint(iWon ? 'p1' : 'p2');
      }
      ovTitle.textContent = tie ? '🤝 Hòa Nhau Siêu Dẻo!' : (iWon ? `🏆 ${net.getMyBadge()} Vua Mochi!` : `🍡 ${net.getPeerBadge()} Hợp Thể Đỉnh Quá!`);
      ovDesc.textContent = 'Hũ thỏ Mochi đầy ắp mềm mịn thơm phức luôn rồi!';
      ovStats.innerHTML = `
        <div class="stat-box"><span>${net.getMyBadge()}</span><strong>${state.score}đ</strong></div>
        <div class="stat-box"><span>${net.getPeerBadge()}</span><strong>${state.peerScore}đ</strong></div>
        <div class="stat-box"><span>To nhất</span><strong>${bestTierName}</strong></div>
      `;
    } else {
      ovTitle.textContent = state.maxTier >= MOCHI_TIERS.length - 1 ? '👑 Tạo Được Thỏ Trùm Ngọc!' : '🍡 Hũ Mochi Tràn Mất Rồi!';
      ovDesc.textContent = state.score >= 500
        ? 'Quá đỉnh! Hũ thỏ Mochi tròn vo nhìn chỉ muốn nựng liền luôn 🐰✨'
        : 'Thả khéo xếp các bé nhỏ cạnh nhau để hợp thể thành Thỏ Trùm Ngọc nha!';
      ovStats.innerHTML = `
        <div class="stat-box"><span>Tổng điểm</span><strong>${state.score}</strong></div>
        <div class="stat-box"><span>Lần hợp thể</span><strong>${state.merges}</strong></div>
        <div class="stat-box"><span>Cấp cao nhất</span><strong>${bestTierName}</strong></div>
      `;
    }

    renderModeSelector();
    overlay.classList.remove('hidden');
  }

  function drawMochiBall(x, y, tier, alpha = 1, customR = null) {
    const def = MOCHI_TIERS[tier];
    const r = customR || def.r;
    g.save();
    g.globalAlpha = alpha;
    g.translate(x, y);

    // Cute bunny ears matching tier pastel border
    [-1, 1].forEach((dir) => {
      g.save();
      g.translate(dir * r * 0.36, -r * 0.78);
      g.rotate(dir * 0.25);
      g.fillStyle = def.color;
      g.strokeStyle = def.stroke;
      g.lineWidth = Math.max(1.8, r * 0.065);
      g.beginPath();
      g.ellipse(0, -r * 0.2, r * 0.19, r * 0.34, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.restore();
    });

    // Main round mochi backdrop
    g.fillStyle = def.color;
    g.strokeStyle = def.stroke;
    g.lineWidth = Math.max(2.6, r * 0.085);
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fill();

    // EVERY tier (0..7) displays a real photo of Bé Ngọc!
    const im = tierImgs[tier];
    if (im) {
      const innerR = Math.max(4, r - Math.max(2.5, r * 0.08));
      g.save();
      g.beginPath();
      g.arc(0, 0, innerR, 0, Math.PI * 2);
      g.clip();
      g.drawImage(im, -innerR, -innerR, innerR * 2, innerR * 2);
      g.restore();
    }

    // Vibrant colored outer ring so tiers are always unmistakably distinguishable
    g.stroke();

    if (def.boss) {
      g.font = `${Math.round(r * 0.45)}px sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('👑', 0, -r * 0.84);
    }

    g.restore();
  }

  function drawScene(dt) {
    const rect = wrap.getBoundingClientRect();
    g.clearRect(0, 0, rect.width, rect.height);

    g.save();
    g.translate(offsetX, offsetY);
    g.scale(scale, scale);

    // Warm cream background
    g.fillStyle = '#fff6fa';
    g.fillRect(0, 0, ARENA_W, ARENA_H);

    // Crane top rail
    g.strokeStyle = '#e8c4d4';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(JAR_L, 26);
    g.lineTo(304, 26);
    g.stroke();

    // Glass Mochi Jar container
    g.fillStyle = 'rgba(255, 255, 255, 0.88)';
    g.fillRect(JAR_L, DANGER_Y - 12, JAR_R - JAR_L, JAR_B - DANGER_Y + 12);

    // Danger line (flashes red when close to overflowing!)
    g.save();
    const warn = state && state.dangerTime > 0.2;
    g.strokeStyle = warn ? '#ff3b5c' : 'rgba(255, 122, 162, 0.45)';
    g.lineWidth = warn ? 3 : 2;
    g.setLineDash([8, 6]);
    g.beginPath();
    g.moveTo(JAR_L + 4, DANGER_Y);
    g.lineTo(JAR_R - 4, DANGER_Y);
    g.stroke();
    g.restore();

    // Aim guide, crane grabber, current mochi, and NEXT MOCHI preview box!
    if (state && !state.ended) {
      const curDef = MOCHI_TIERS[state.curTier];
      const cx = clamp(aimX, JAR_L + curDef.r + 2, JAR_R - curDef.r - 2);
      g.strokeStyle = 'rgba(255, 122, 162, 0.32)';
      g.lineWidth = 2;
      g.setLineDash([5, 5]);
      g.beginPath();
      g.moveTo(cx, 78 + curDef.r);
      g.lineTo(cx, JAR_B);
      g.stroke();
      g.setLineDash([]);

      // Crane stem & grabber claw holding current Mochi
      g.strokeStyle = '#c88fa6';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(cx, 26);
      g.lineTo(cx, 78 - curDef.r - 6);
      g.stroke();
      g.fillStyle = '#ff8fb3';
      g.strokeStyle = '#7c4c5d';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(cx, 26, 6, 0, Math.PI * 2);
      g.fill();
      g.stroke();

      drawMochiBall(cx, 78, state.curTier, dropCooldown > 0 ? 0.45 : 1);

      // Visual "TIẾP THEO" preview card in top-right corner showing the next unit about to be picked up!
      g.save();
      g.fillStyle = '#ffffff';
      g.strokeStyle = '#f1c7d8';
      g.lineWidth = 2.5;
      g.beginPath();
      g.roundRect(310, 8, 82, 92, 14);
      g.fill();
      g.stroke();

      g.fillStyle = '#a3647c';
      g.font = '900 10px Nunito, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('TIẾP THEO', 351, 22);

      const nextPreviewR = Math.min(24, MOCHI_TIERS[state.nextTier].r * 0.78);
      drawMochiBall(351, 63, state.nextTier, 1, nextPreviewR);
      g.restore();

      // Draw all mochi balls inside jar
      for (const b of state.balls) {
        drawMochiBall(b.x, b.y, b.tier, 1);
      }
    }

    // Jar U-shape border
    g.strokeStyle = '#e8b6c8';
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(JAR_L, DANGER_Y - 18);
    g.lineTo(JAR_L, JAR_B);
    g.lineTo(JAR_R, JAR_B);
    g.lineTo(JAR_R, DANGER_Y - 18);
    g.stroke();

    // Particles & floating texts
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      if (pt.life <= 0) { particles.splice(i, 1); continue; }
      pt.vy += 150 * dt;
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
      ft.y -= 30 * dt;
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
    const dt = Math.min(0.04, (ts - lastTs) / 1000);
    lastTs = ts;
    stepPhysics(dt);
    drawScene(dt);
    if (running) rafId = requestAnimationFrame(loop);
  }

  function clientToArenaX(clientX) {
    const rect = canvas.getBoundingClientRect();
    return clamp((clientX - rect.left - offsetX) / scale, JAR_L + 20, JAR_R - 20);
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!running || !state || state.ended) return;
    e.preventDefault();
    pointerDown = true;
    aimX = clientToArenaX(e.clientX);
    canvas.setPointerCapture?.(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!running || !state || state.ended) return;
    if (pointerDown || e.pointerType === 'mouse') {
      aimX = clientToArenaX(e.clientX);
    }
  });

  const handleRelease = (e) => {
    if (!pointerDown || !running || !state || state.ended) return;
    pointerDown = false;
    aimX = clientToArenaX(e.clientX);
    dropMochi(aimX, state.curTier, true);
  };
  canvas.addEventListener('pointerup', handleRelease);
  canvas.addEventListener('pointercancel', () => { pointerDown = false; });

  btnStart.addEventListener('click', () => {
    if (isMultiplayer() && !net.isHost()) {
      net.sendReliable('mj:req_start', {});
      showToast('Đã báo chủ phòng sẵn sàng thả Mochi! 🍡');
      return;
    }
    startGame(false);
  });

  renderModeSelector();
  drawScene(0.016);

  return {
    onNetMessage(msg) {
      if (msg.type === 'mj:mode') {
        if (running && mode === 'solo') return;
        mode = msg.payload.mode;
        renderModeSelector();
      } else if (msg.type === 'mj:req_start' && isMultiplayer() && net.isHost() && !running) {
        startGame(false);
      } else if (msg.type === 'mj:start') {
        if (msg.payload?.mode === 'solo') return;
        if (running && mode === 'solo') return;
        startGame(true, msg.payload);
      } else if (msg.type === 'mj:drop' && mode === 'coop' && isMultiplayer() && running && state && !state.ended) {
        dropMochi(msg.payload.x, msg.payload.tier, false);
      } else if (msg.type === 'mj:vs_score' && mode === 'versus' && isMultiplayer() && state) {
        state.peerScore = msg.payload.score;
        updateHud();
      } else if (msg.type === 'mj:vs_end' && mode === 'versus' && isMultiplayer() && state && !state.ended) {
        state.peerScore = msg.payload.score;
        finishGame(false);
      } else if (msg.type === 'mj:overflow' && mode === 'coop' && isMultiplayer() && !isAuthority() && state && !state.ended) {
        finishGame(true);
      }
    },
    destroy() {
      running = false;
      clearInterval(vsTimerId);
      cancelAnimationFrame(rafId);
      ro.disconnect();
    },
  };
}
