// Game 4: 🥕 Đút Cà Rốt Cho Ngọc (Pachinko-style Timing & Physics Dropper — 1P / 2P Co-op / 2P Versus)

const ARENA_W = 400;
const ARENA_H = 560;
const GRAVITY = 490;
const CARROT_R = 13;

const STAGE_LAYOUTS = [
  {
    name: 'Màn 1 • Ván Nảy Tính Toán',
    // Clean angled bounce boards (x1,y1 -> x2,y2) for deliberate bank shots!
    boards: [
      { x1: 42, y1: 185, x2: 132, y2: 235 },
      { x1: 358, y1: 185, x2: 268, y2: 235 },
    ],
    clouds: [
      { x: 200, y: 175, r: 24, moveAmp: 58, moveSpd: 1.35 },
    ],
    pinwheels: [],
    mushrooms: [
      { x: 125, y: 355, r: 22 },
      { x: 275, y: 355, r: 22 },
    ],
  },
  {
    name: 'Màn 2 • Cổng Mây Nhịp Điệu',
    boards: [
      { x1: 50, y1: 300, x2: 135, y2: 345 },
      { x1: 350, y1: 300, x2: 265, y2: 345 },
    ],
    clouds: [
      { x: 120, y: 195, r: 24, moveAmp: 46, moveSpd: 1.5 },
      { x: 280, y: 195, r: 24, moveAmp: -46, moveSpd: 1.5 },
    ],
    pinwheels: [],
    mushrooms: [
      { x: 200, y: 295, r: 22 },
    ],
  },
  {
    name: 'Màn 3 • Cối Xay Chong Chóng',
    boards: [
      { x1: 36, y1: 240, x2: 112, y2: 292 },
      { x1: 364, y1: 240, x2: 288, y2: 292 },
    ],
    clouds: [
      { x: 200, y: 145, r: 22, moveAmp: 70, moveSpd: 1.45 },
    ],
    pinwheels: [
      { x: 200, y: 265, r: 30, speed: 1.75 },
    ],
    mushrooms: [
      { x: 135, y: 375, r: 21 },
      { x: 265, y: 375, r: 21 },
    ],
  },
];

function getCloudPos(cl, elapsed) {
  const amp = cl.moveAmp || 0;
  const spd = cl.moveSpd || 0;
  return {
    x: cl.x + (amp ? Math.sin(elapsed * spd) * amp : 0),
    y: cl.y,
    r: cl.r,
  };
}

function bounceOffSegment(c, b, bounceFactor = 0.86) {
  const vx = b.x2 - b.x1;
  const vy = b.y2 - b.y1;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1) return false;
  let t = ((c.x - b.x1) * vx + (c.y - b.y1) * vy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const px = b.x1 + t * vx;
  const py = b.y1 + t * vy;
  const dx = c.x - px;
  const dy = c.y - py;
  const dist = Math.hypot(dx, dy);
  const minDist = CARROT_R + 6;
  if (dist < minDist && dist > 0.01) {
    const nx = dx / dist;
    const ny = dy / dist;
    c.x = px + nx * minDist;
    c.y = py + ny * minDist;
    const dot = c.vx * nx + c.vy * ny;
    if (dot < 0) {
      c.vx = (c.vx - (1 + bounceFactor) * dot * nx);
      c.vy = (c.vy - (1 + bounceFactor) * dot * ny);
      return true;
    }
  }
  return false;
}

export function createFeedCarrotGame(container, ctx) {
  const { photos, sound, net, showToast, saveBest, awardSessionPoint } = ctx;

  let mode = net.isConnected() ? 'coop' : 'solo'; // 'solo' | 'coop' | 'versus'
  let running = false;
  let rafId = null;
  let lastTs = 0;

  let ngocMeta = photos.getRandom('medium');
  let ngocImg = null;
  photos.loadImageElement(ngocMeta.src).then((im) => { ngocImg = im; });

  container.innerHTML = `
    <div class="mg-shell">
      <div class="mg-hud">
        <span class="hud-pill carrot" id="fc-ammo">🥕 Còn: 15</span>
        <span class="hud-pill pink" id="fc-score">⭐ 0 điểm</span>
        <span class="hud-pill mint hidden" id="fc-vs">🎀 0 - 0 🧣</span>
        <span class="hud-pill sky" id="fc-combo">🔥 x1</span>
      </div>

      <div class="arena-wrap" id="fc-wrap">
        <canvas class="arena-canvas" id="fc-canvas"></canvas>
      </div>

      <div class="arena-hint" id="fc-hint">
        👆 Chạm hoặc kéo ngang rồi thả để thả cà rốt vào miệng bé Ngọc!
      </div>

      <div class="mg-overlay" id="fc-overlay">
        <img class="mg-overlay-photo" id="fc-ov-photo" src="${ngocMeta.src}" alt="Bé Ngọc" />
        <h2 id="fc-ov-title">🥕 Đút Cà Rốt Cho Ngọc!</h2>
        <p id="fc-ov-desc">
          Canh thời điểm thả cà rốt lách qua <strong>mây, chong chóng, nấm nảy</strong> rơi trúng miệng bé Ngọc há to bên dưới! Ăn trúng ⭐ trên đường để cộng thưởng!
        </p>
        <div class="result-stats hidden" id="fc-ov-stats"></div>
        <div class="mode-pills" id="fc-mode-pills"></div>
        <button class="btn btn-carrot btn-lg" id="fc-btn-start">🥕 Bắt đầu đút Ngọc!</button>
      </div>
    </div>
  `;

  const wrap = container.querySelector('#fc-wrap');
  const canvas = container.querySelector('#fc-canvas');
  const g = canvas.getContext('2d');

  const hudAmmo = container.querySelector('#fc-ammo');
  const hudScore = container.querySelector('#fc-score');
  const hudVs = container.querySelector('#fc-vs');
  const hudCombo = container.querySelector('#fc-combo');
  const overlay = container.querySelector('#fc-overlay');
  const ovPhoto = container.querySelector('#fc-ov-photo');
  const ovTitle = container.querySelector('#fc-ov-title');
  const ovDesc = container.querySelector('#fc-ov-desc');
  const ovStats = container.querySelector('#fc-ov-stats');
  const modePills = container.querySelector('#fc-mode-pills');
  const btnStart = container.querySelector('#fc-btn-start');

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
  let dropCooldown = 0;
  let pointerDown = false;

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

  function renderModeSelector() {
    const conn = net.isConnected();
    if (!conn && mode !== 'solo') mode = 'solo';

    const opts = [
      { id: 'solo', label: '🐰 1 Người', sub: '15 củ cà rốt • Phá kỷ lục', enabled: true },
      { id: 'coop', label: '💕 2P Chung Sức', sub: '12 củ mỗi người • Vỗ béo Ngọc', enabled: conn },
      { id: 'versus', label: '🏆 2P Đua Điểm', sub: '12 củ mỗi người • Ai đút giỏi hơn', enabled: conn },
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
        if (net.isConnected() && mode !== 'solo') net.send('fc:mode', { mode });
      });
      modePills.appendChild(b);
    });

    btnStart.textContent = (isMultiplayer() && !net.isHost())
      ? '⏳ Báo chủ phòng sẵn sàng!'
      : '🥕 Bắt đầu đút Ngọc!';
  }

  function makeStar(layoutIdx) {
    const spots = [
      { x: 200, y: 215 },
      { x: 115, y: 280 },
      { x: 285, y: 280 },
      { x: 200, y: 325 },
      { x: 150, y: 200 },
      { x: 250, y: 200 },
    ];
    const s = spots[(layoutIdx + Math.floor(Math.random() * spots.length)) % spots.length];
    return { x: s.x, y: s.y, r: 16, active: true, respawn: 0 };
  }

  function createInitialState(layoutIdx = 0) {
    const ammoPerPlayer = mode === 'solo' ? 15 : 12;
    return {
      mode,
      elapsed: 0,
      layoutIdx,
      myAmmo: ammoPerPlayer,
      peerAmmo: isMultiplayer() ? ammoPerPlayer : 0,
      emScore: 0,
      anhScore: 0,
      totalScore: 0,
      catches: 0,
      combo: 0,
      maxCombo: 0,
      ngocX: ARENA_W / 2,
      ngocHappy: 0,
      carrots: [], // { x, y, vx, vy, rot, vrot, owner, bonus, alive }
      star: makeStar(layoutIdx),
      mushSquash: [0, 0, 0],
      ended: false,
    };
  }

  function addParticles(x, y, color, count = 10, emoji = null) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 45 + Math.random() * 95;
      particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        life: 0.55 + Math.random() * 0.25,
        maxLife: 0.8,
        r: 4 + Math.random() * 4,
        color,
        emoji,
      });
    }
  }

  function addFloatText(x, y, text, color = '#df6d22') {
    floatTexts.push({ x, y, text, color, life: 0.95 });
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
      state = createInitialState(remoteInit.layoutIdx || 0);
      if (remoteInit.star) state.star = { ...remoteInit.star };
    } else {
      const layoutIdx = Math.floor(Math.random() * STAGE_LAYOUTS.length);
      state = createInitialState(layoutIdx);
      if (isMultiplayer()) {
        net.sendReliable('fc:start', {
          mode,
          layoutIdx,
          star: state.star,
        });
      }
    }

    running = true;
    lastTs = performance.now();
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
    updateHud();
  }

  function spawnCarrot(x, owner, isLocal = true) {
    if (!state || state.ended) return;
    if (isLocal) {
      if (state.myAmmo <= 0 || dropCooldown > 0) return;
      state.myAmmo--;
      dropCooldown = 0.42;
      sound.pop();
      if (isMultiplayer()) {
        net.sendReliable('fc:drop', { x: Math.round(x * 10) / 10, owner });
      }
    } else {
      state.peerAmmo = Math.max(0, state.peerAmmo - 1);
    }

    state.carrots.push({
      x: clamp(x, 32, ARENA_W - 32),
      y: 52,
      vx: 0,
      vy: 35,
      rot: (Math.random() - 0.5) * 0.3,
      vrot: (Math.random() - 0.5) * 2,
      owner,
      isLocal,
      bonus: 0,
      alive: true,
    });
    updateHud();
  }

  function updateHud() {
    if (!state) return;
    hudAmmo.textContent = `🥕 Còn: ${state.myAmmo}`;
    hudScore.textContent = `⭐ ${state.totalScore}đ`;
    hudCombo.textContent = `🔥 x${Math.max(1, state.combo)}`;
    hudVs.classList.toggle('hidden', mode !== 'versus');
    if (mode === 'versus') {
      hudVs.textContent = `🎀 ${state.emScore} - ${state.anhScore} 🧣`;
    }
  }

  function finishGame() {
    if (!state || state.ended) return;
    state.ended = true;
    running = false;
    cancelAnimationFrame(rafId);

    const score = state.totalScore;
    if (mode !== 'versus') {
      saveBest(score, `${score}đ (${state.catches} củ)`);
    }

    ovPhoto.src = photos.getRandom('medium').src;
    ovStats.classList.remove('hidden');

    if (mode === 'versus') {
      const myTag = myOwnerTag();
      const myScore = myTag === 'em' ? state.emScore : state.anhScore;
      const peerScore = myTag === 'em' ? state.anhScore : state.emScore;
      const tie = myScore === peerScore;
      const iWon = myScore > peerScore;
      sound.win();
      if (isAuthority()) {
        if (state.emScore === state.anhScore) awardSessionPoint('both');
        else {
          const hostIsAnh = net.playerName === 'Anh';
          const hostWon = hostIsAnh ? (state.anhScore > state.emScore) : (state.emScore > state.anhScore);
          awardSessionPoint(hostWon ? 'p1' : 'p2');
        }
      }
      ovTitle.textContent = tie ? '🤝 Hòa Nhau Siêu Ngọt!' : (iWon ? `🏆 ${net.getMyBadge()} Đút Đỉnh Nhất!` : `🐰 ${net.getPeerBadge()} Đút Giỏi Quá!`);
      ovDesc.textContent = 'Bé Ngọc ăn no căng bụng lăn tròn như cục bánh mì luôn rồi! 🍞🥕';
      ovStats.innerHTML = `
        <div class="stat-box"><span>🎀 Em</span><strong>${state.emScore}đ</strong></div>
        <div class="stat-box"><span>🧣 Anh</span><strong>${state.anhScore}đ</strong></div>
        <div class="stat-box"><span>Ngọc ăn được</span><strong>${state.catches} củ</strong></div>
      `;
    } else {
      const goal = mode === 'coop' ? 1400 : 800;
      if (score >= goal) {
        sound.win();
        if (isAuthority()) awardSessionPoint(mode === 'coop' ? 'both' : 'p1');
        ovTitle.textContent = '🎉 Bé Ngọc Ăn No Căng Bụng!';
      } else {
        sound.boing();
        ovTitle.textContent = '🥕 Ngọc Vẫn Còn Hơi Thòm Thèm!';
      }
      ovDesc.textContent = score >= goal
        ? 'Tuyệt vời! Hai tai bé Ngọc dựng đứng khen ngon luôn kìa ✨'
        : 'Thả thêm ván nữa canh nấm nảy cho trúng miệng Ngọc nha 🐰';
      ovStats.innerHTML = `
        <div class="stat-box"><span>Tổng điểm</span><strong>${score}</strong></div>
        <div class="stat-box"><span>Ăn trúng</span><strong>${state.catches} củ</strong></div>
        <div class="stat-box"><span>Combo tối đa</span><strong>x${Math.max(1, state.maxCombo)}</strong></div>
      `;
    }

    renderModeSelector();
    overlay.classList.remove('hidden');
  }

  function stepPhysics(dt) {
    state.elapsed += dt;
    if (dropCooldown > 0) dropCooldown = Math.max(0, dropCooldown - dt);
    if (state.ngocHappy > 0) state.ngocHappy = Math.max(0, state.ngocHappy - dt);

    // Deterministic smooth sinusoidal glide for Bé Ngọc at the bottom (identical on both devices!)
    const ngocSpeed = 1.25 + Math.min(state.catches * 0.04, 0.7);
    state.ngocX = ARENA_W / 2 + Math.sin(state.elapsed * ngocSpeed) * 128;
    const ngocY = ARENA_H - 52;

    const layout = STAGE_LAYOUTS[state.layoutIdx];

    // Decay mushroom squash animations
    for (let i = 0; i < state.mushSquash.length; i++) {
      if (state.mushSquash[i] > 0) state.mushSquash[i] = Math.max(0, state.mushSquash[i] - dt * 5);
    }

    // Star respawn
    if (state.star && !state.star.active) {
      state.star.respawn -= dt;
      if (state.star.respawn <= 0) {
        state.star.active = true;
      }
    }

    // Update falling carrots
    for (let i = state.carrots.length - 1; i >= 0; i--) {
      const c = state.carrots[i];
      c.vy += GRAVITY * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vrot * dt;

      // Side walls
      if (c.x < CARROT_R + 6) {
        c.x = CARROT_R + 6;
        c.vx = Math.abs(c.vx) * 0.72;
      } else if (c.x > ARENA_W - CARROT_R - 6) {
        c.x = ARENA_W - CARROT_R - 6;
        c.vx = -Math.abs(c.vx) * 0.72;
      }

      // Angled wooden bounce boards (100% deterministic bank shots!)
      for (const b of (layout.boards || [])) {
        if (bounceOffSegment(c, b, 0.88)) {
          c.vrot = Math.sign(c.vx || 1) * 5;
          sound.pop();
        }
      }

      // Clouds (deterministic smooth bounce — no random jitter!)
      for (const clRaw of layout.clouds) {
        const cl = getCloudPos(clRaw, state.elapsed);
        const dx = c.x - cl.x;
        const dy = c.y - cl.y;
        const dist = Math.hypot(dx, dy);
        const minDist = CARROT_R + cl.r;
        if (dist < minDist && dist > 0.01) {
          const nx = dx / dist;
          const ny = dy / dist;
          c.x = cl.x + nx * minDist;
          c.y = cl.y + ny * minDist;
          const dot = c.vx * nx + c.vy * ny;
          if (dot < 0) {
            c.vx = c.vx - 1.72 * dot * nx;
            c.vy = c.vy - 1.72 * dot * ny;
            c.vrot = nx * 5;
            sound.pop();
          }
        }
      }

      // Pinwheels (spinning kick!)
      for (const pw of layout.pinwheels) {
        const dx = c.x - pw.x;
        const dy = c.y - pw.y;
        const dist = Math.hypot(dx, dy);
        const minDist = CARROT_R + pw.r;
        if (dist < minDist && dist > 0.01) {
          const nx = dx / dist;
          const ny = dy / dist;
          c.x = pw.x + nx * minDist;
          c.y = pw.y + ny * minDist;
          const tx = -ny * Math.sign(pw.speed);
          const ty = nx * Math.sign(pw.speed);
          c.vx = nx * 120 + tx * 155;
          c.vy = ny * 110 + ty * 120 - 40;
          c.vrot = pw.speed * 4;
          sound.pop();
        }
      }

      // Bouncy Mushrooms (super bounce!)
      layout.mushrooms.forEach((m, mIdx) => {
        const dx = c.x - m.x;
        const dy = c.y - m.y;
        const dist = Math.hypot(dx, dy);
        const minDist = CARROT_R + m.r;
        if (dist < minDist && dist > 0.01) {
          const nx = dx / dist;
          const ny = dy / dist;
          c.x = m.x + nx * minDist;
          c.y = m.y + ny * minDist;
          c.vx = nx * 215;
          c.vy = Math.min(-210, ny * 260);
          c.vrot = nx * 7;
          state.mushSquash[mIdx] = 1;
          sound.boing();
          addParticles(m.x, m.y - 8, '#ff89ad', 6);
        }
      });

      // Bonus star pickup
      if (state.star && state.star.active) {
        if (Math.hypot(c.x - state.star.x, c.y - state.star.y) < CARROT_R + state.star.r) {
          state.star.active = false;
          state.star.respawn = 3.2;
          c.bonus += 40;
          sound.match(3);
          addParticles(state.star.x, state.star.y, '#ffd166', 10, '⭐');
          addFloatText(state.star.x, state.star.y - 12, '+40 ⭐', '#e09b00');
        }
      }

      // Catch in Bé Ngọc's mouth!
      const mouthDist = Math.hypot(c.x - state.ngocX, c.y - (ngocY - 8));
      if (mouthDist < 38) {
        state.carrots.splice(i, 1);
        state.ngocHappy = 0.55;
        state.catches++;
        state.combo++;
        state.maxCombo = Math.max(state.maxCombo, state.combo);
        const pts = 100 + Math.min(state.combo - 1, 5) * 20 + c.bonus;

        if (c.owner === 'em') state.emScore += pts;
        else state.anhScore += pts;
        state.totalScore += pts;

        sound.munch();
        addParticles(state.ngocX, ngocY - 10, '#ff89ad', 12, '💕');
        addFloatText(state.ngocX, ngocY - 46, `+${pts} 🥕`, c.owner === 'em' ? '#e25380' : '#2f82ca');

        // Rotate layout every 6 catches in solo/coop for fresh fun!
        if (state.catches > 0 && state.catches % 6 === 0 && !isMultiplayer()) {
          state.layoutIdx = (state.layoutIdx + 1) % STAGE_LAYOUTS.length;
          showToast(`✨ Chuyển sang ${STAGE_LAYOUTS[state.layoutIdx].name}!`);
        }

        // Refresh Ngọc photo occasionally
        if (state.catches % 4 === 0) {
          const nextPic = photos.getRandom('medium');
          photos.loadImageElement(nextPic.src).then((im) => { ngocImg = im; });
        }

        updateHud();
        continue;
      }

      // Missed (hit floor)
      if (c.y > ARENA_H + 20) {
        state.carrots.splice(i, 1);
        state.combo = 0;
        addParticles(clamp(c.x, 20, ARENA_W - 20), ARENA_H - 12, '#a8d5a2', 6);
        updateHud();
      }
    }

    // Check game end: no ammo left on both devices & no active carrots in air
    if (state.myAmmo <= 0 && state.peerAmmo <= 0 && state.carrots.length === 0) {
      finishGame();
    }
  }

  function drawScene(dt) {
    const rect = wrap.getBoundingClientRect();
    g.clearRect(0, 0, rect.width, rect.height);

    g.save();
    g.translate(offsetX, offsetY);
    g.scale(scale, scale);

    // Sky-to-meadow pastel backdrop
    const grad = g.createLinearGradient(0, 0, 0, ARENA_H);
    grad.addColorStop(0, '#eef7ff');
    grad.addColorStop(0.78, '#fff7fb');
    grad.addColorStop(1, '#dcf4d8');
    g.fillStyle = grad;
    g.fillRect(0, 0, ARENA_W, ARENA_H);

    // Soft meadow hill at bottom
    g.fillStyle = '#c8ecc2';
    g.beginPath();
    g.ellipse(ARENA_W / 2, ARENA_H + 24, ARENA_W * 0.72, 68, 0, Math.PI, Math.PI * 2);
    g.fill();

    // Arena frame
    g.strokeStyle = '#f3d2df';
    g.lineWidth = 4;
    g.strokeRect(2, 2, ARENA_W - 4, ARENA_H - 4);

    if (state) {
      const layout = STAGE_LAYOUTS[state.layoutIdx];

      // Top dropper rail
      g.strokeStyle = 'rgba(255, 148, 77, 0.28)';
      g.lineWidth = 3;
      g.setLineDash([6, 6]);
      g.beginPath();
      g.moveTo(28, 42);
      g.lineTo(ARENA_W - 28, 42);
      g.stroke();
      g.setLineDash([]);

      // Deterministic Trajectory Preview Arc (shows exact drop & first bounce for calculation!)
      if (state.myAmmo > 0 && !state.ended) {
        const sim = { x: aimX, y: 52, vx: 0, vy: 35 };
        let simT = state.elapsed;
        const stepDt = 0.025;
        let bounced = 0;
        g.fillStyle = myOwnerTag() === 'em' ? 'rgba(255, 122, 162, 0.55)' : 'rgba(72, 156, 227, 0.55)';
        for (let s = 0; s < 32; s++) {
          simT += stepDt;
          sim.vy += GRAVITY * stepDt;
          sim.x += sim.vx * stepDt;
          sim.y += sim.vy * stepDt;
          if (sim.x < CARROT_R + 6) { sim.x = CARROT_R + 6; sim.vx = Math.abs(sim.vx) * 0.72; }
          else if (sim.x > ARENA_W - CARROT_R - 6) { sim.x = ARENA_W - CARROT_R - 6; sim.vx = -Math.abs(sim.vx) * 0.72; }

          for (const b of (layout.boards || [])) {
            if (bounceOffSegment(sim, b, 0.88)) bounced++;
          }
          for (const clRaw of layout.clouds) {
            const cl = getCloudPos(clRaw, simT);
            const dx = sim.x - cl.x;
            const dy = sim.y - cl.y;
            const dist = Math.hypot(dx, dy);
            if (dist < CARROT_R + cl.r && dist > 0.01) {
              const nx = dx / dist;
              const ny = dy / dist;
              sim.x = cl.x + nx * (CARROT_R + cl.r);
              sim.y = cl.y + ny * (CARROT_R + cl.r);
              const dot = sim.vx * nx + sim.vy * ny;
              if (dot < 0) {
                sim.vx -= 1.72 * dot * nx;
                sim.vy -= 1.72 * dot * ny;
                bounced++;
              }
            }
          }
          for (const m of layout.mushrooms) {
            const dx = sim.x - m.x;
            const dy = sim.y - m.y;
            const dist = Math.hypot(dx, dy);
            if (dist < CARROT_R + m.r && dist > 0.01) {
              const nx = dx / dist;
              const ny = dy / dist;
              sim.x = m.x + nx * (CARROT_R + m.r);
              sim.y = m.y + ny * (CARROT_R + m.r);
              sim.vx = nx * 215;
              sim.vy = Math.min(-210, ny * 260);
              bounced++;
            }
          }
          if (s % 2 === 0 && sim.y < ARENA_H - 72) {
            const dotR = Math.max(2, 4.2 - s * 0.07);
            g.beginPath();
            g.arc(sim.x, sim.y, dotR, 0, Math.PI * 2);
            g.fill();
          }
          if (bounced >= 2 || sim.y >= ARENA_H - 72) break;
        }
      }

      // Aim carrot icon at top
      const myColor = myOwnerTag() === 'em' ? '#ff7aa2' : '#489ce3';
      g.fillStyle = '#fff';
      g.strokeStyle = myColor;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(aimX, 42, 18, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.font = '20px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(state.myAmmo > 0 ? '🥕' : '✨', aimX, 43);

      // Angled wooden bounce boards
      for (const b of (layout.boards || [])) {
        g.save();
        g.lineCap = 'round';
        g.strokeStyle = '#8b5e3c';
        g.lineWidth = 14;
        g.beginPath();
        g.moveTo(b.x1, b.y1);
        g.lineTo(b.x2, b.y2);
        g.stroke();
        g.strokeStyle = '#f3c68f';
        g.lineWidth = 8;
        g.beginPath();
        g.moveTo(b.x1, b.y1);
        g.lineTo(b.x2, b.y2);
        g.stroke();
        g.restore();
      }

      // Clouds (moving or static)
      for (const clRaw of layout.clouds) {
        const cl = getCloudPos(clRaw, state.elapsed);
        g.save();
        g.translate(cl.x, cl.y);
        g.fillStyle = '#ffffff';
        g.strokeStyle = '#cde6f9';
        g.lineWidth = 2.5;
        g.beginPath();
        g.arc(0, 0, cl.r, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.font = '24px sans-serif';
        g.fillText('☁️', 0, 2);
        g.restore();
      }

      // Spinning Pinwheels
      for (const pw of layout.pinwheels) {
        g.save();
        g.translate(pw.x, pw.y);
        g.rotate(state.elapsed * pw.speed);
        const bladeColors = ['#ffb3cb', '#ffe08a', '#9ee3c6', '#a8d8ff'];
        for (let b = 0; b < 4; b++) {
          g.save();
          g.rotate((Math.PI / 2) * b);
          g.fillStyle = bladeColors[b];
          g.strokeStyle = '#ffffff';
          g.lineWidth = 2;
          g.beginPath();
          g.ellipse(pw.r * 0.52, 0, pw.r * 0.48, 9, 0, 0, Math.PI * 2);
          g.fill();
          g.stroke();
          g.restore();
        }
        g.fillStyle = '#fff';
        g.strokeStyle = '#ff7aa2';
        g.lineWidth = 2.5;
        g.beginPath();
        g.arc(0, 0, 7, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.restore();
      }

      // Bouncy Mushrooms
      layout.mushrooms.forEach((m, idx) => {
        const sq = state.mushSquash[idx] || 0;
        g.save();
        g.translate(m.x, m.y);
        g.scale(1 + sq * 0.22, 1 - sq * 0.18);
        g.fillStyle = '#fff0f5';
        g.strokeStyle = '#ff7aa2';
        g.lineWidth = 2.5;
        g.beginPath();
        g.arc(0, 0, m.r, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.font = '24px sans-serif';
        g.fillText('🍄', 0, 2);
        g.restore();
      });

      // Bonus Star
      if (state.star && state.star.active) {
        const bob = Math.sin(state.elapsed * 5) * 4;
        g.save();
        g.translate(state.star.x, state.star.y + bob);
        g.fillStyle = 'rgba(255, 215, 102, 0.35)';
        g.beginPath();
        g.arc(0, 0, 20, 0, Math.PI * 2);
        g.fill();
        g.font = '22px sans-serif';
        g.fillText('⭐', 0, 1);
        g.restore();
      }

      // Falling Carrots
      for (const c of state.carrots) {
        g.save();
        g.translate(c.x, c.y);
        g.rotate(c.rot);
        g.fillStyle = c.owner === 'em' ? 'rgba(255, 122, 162, 0.28)' : 'rgba(72, 156, 227, 0.28)';
        g.beginPath();
        g.arc(0, 0, CARROT_R + 3, 0, Math.PI * 2);
        g.fill();
        g.font = '22px sans-serif';
        g.fillText('🥕', 0, 1);
        g.restore();
      }

      // Bé Ngọc at bottom catching carrots!
      const ngocY = ARENA_H - 52;
      const happyJump = state.ngocHappy > 0 ? Math.sin(state.ngocHappy * Math.PI * 4) * 6 : 0;
      g.save();
      g.translate(state.ngocX, ngocY - Math.abs(happyJump));

      // Catch zone glow ring
      g.fillStyle = state.ngocHappy > 0 ? 'rgba(255, 122, 162, 0.26)' : 'rgba(255, 180, 110, 0.2)';
      g.beginPath();
      g.arc(0, -4, 38, 0, Math.PI * 2);
      g.fill();

      // Cute ears
      [-1, 1].forEach((dir) => {
        g.save();
        g.translate(dir * 13, -24);
        g.rotate(dir * 0.24);
        g.fillStyle = '#fff';
        g.strokeStyle = '#ff7aa2';
        g.lineWidth = 2.5;
        g.beginPath();
        g.ellipse(0, -10, 7, 15, 0, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.fillStyle = '#ffc3d7';
        g.beginPath();
        g.ellipse(0, -10, 3.5, 9, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      });

      // Clipped real photo of Ngọc
      const r = 28;
      g.save();
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.clip();
      if (ngocImg) {
        g.drawImage(ngocImg, -r, -r, r * 2, r * 2);
      } else {
        g.fillStyle = '#fff';
        g.fillRect(-r, -r, r * 2, r * 2);
      }
      g.restore();

      g.strokeStyle = '#ff7aa2';
      g.lineWidth = 3.5;
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.stroke();

      // Animated mouth badge
      g.font = '18px sans-serif';
      g.fillText(state.ngocHappy > 0 ? '😋' : '😮', 0, -r - 12);
      g.restore();
    }

    // Particles & floating texts
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      if (pt.life <= 0) { particles.splice(i, 1); continue; }
      pt.vy += 120 * dt;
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
      ft.y -= 32 * dt;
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
    stepPhysics(dt);
    drawScene(dt);
    if (running) rafId = requestAnimationFrame(loop);
  }

  function clientToArenaX(clientX) {
    const rect = canvas.getBoundingClientRect();
    const lx = (clientX - rect.left - offsetX) / scale;
    return clamp(lx, 32, ARENA_W - 32);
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
    spawnCarrot(aimX, myOwnerTag(), true);
  };
  canvas.addEventListener('pointerup', handleRelease);
  canvas.addEventListener('pointercancel', () => { pointerDown = false; });

  const onKeyDown = (e) => {
    if (!running || !state || state.ended) return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') aimX = clamp(aimX - 24, 32, ARENA_W - 32);
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') aimX = clamp(aimX + 24, 32, ARENA_W - 32);
    else if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      spawnCarrot(aimX, myOwnerTag(), true);
    }
  };
  window.addEventListener('keydown', onKeyDown);

  btnStart.addEventListener('click', () => {
    if (isMultiplayer() && !net.isHost()) {
      net.sendReliable('fc:req_start', {});
      showToast('Đã báo chủ phòng sẵn sàng đút cà rốt! 🥕');
      return;
    }
    startGame(false);
  });

  renderModeSelector();
  drawScene(0.016);

  return {
    onNetMessage(msg) {
      if (msg.type === 'fc:mode') {
        if (running && mode === 'solo') return;
        mode = msg.payload.mode;
        renderModeSelector();
      } else if (msg.type === 'fc:req_start' && isMultiplayer() && net.isHost() && !running) {
        startGame(false);
      } else if (msg.type === 'fc:start') {
        if (msg.payload?.mode === 'solo') return;
        if (running && mode === 'solo') return;
        startGame(true, msg.payload);
      } else if (msg.type === 'fc:drop' && isMultiplayer() && running && state && !state.ended) {
        spawnCarrot(msg.payload.x, msg.payload.owner, false);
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
