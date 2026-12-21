// Game 8: 🎀 Thỏ Bay Đu Dây (1-Tap Endless Carrot Forest Flight + 2P Elastic Ribbon Tether!)

const ARENA_W = 400;
const ARENA_H = 560;
const GRAVITY = 780;
const FLAP_VY = -295;
const PIPE_W = 56;
const PIPE_GAP = 148;
const PIPE_SPEED = 142;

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
        <span class="hud-pill sky" id="bf-score">🎀 0 cổng</span>
        <span class="hud-pill carrot" id="bf-carrots">🥕 0 củ</span>
        <span class="hud-pill pink" id="bf-mode-badge">🐰 1 Người</span>
      </div>

      <div class="arena-wrap" id="bf-wrap">
        <canvas class="arena-canvas" id="bf-canvas"></canvas>
      </div>

      <div class="arena-hint" id="bf-hint">
        👆 Chạm màn hình (hoặc phím Space / Mũi tên lên) để vỗ tai bay lên!
      </div>

      <div class="mg-overlay" id="bf-overlay">
        <img class="mg-overlay-photo" id="bf-ov-photo" src="${coverMeta.src}" alt="Bé Ngọc" />
        <h2 id="bf-ov-title">🎀 Thỏ Bay Đu Dây!</h2>
        <p id="bf-ov-desc">
          Vỗ tai bay qua rừng cột cà rốt vô tận! Chế độ <strong>2 Người</strong> sẽ buộc chung <strong>dây ruy-băng co giãn</strong> — ai rớt thấp quá là kéo người kia xuống cùng luôn nha!
        </p>
        <div class="result-stats hidden" id="bf-ov-stats"></div>
        <div class="mode-pills" id="bf-mode-pills"></div>
        <button class="btn btn-sky btn-lg" id="bf-btn-start">🎀 Cất cánh bay ngay!</button>
      </div>
    </div>
  `;

  const wrap = container.querySelector('#bf-wrap');
  const canvas = container.querySelector('#bf-canvas');
  const g = canvas.getContext('2d');

  const hudScore = container.querySelector('#bf-score');
  const hudCarrots = container.querySelector('#bf-carrots');
  const hudBadge = container.querySelector('#bf-mode-badge');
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

    scale = Math.min(rect.width / ARENA_W, rect.height / ARENA_H);
    offsetX = (rect.width - ARENA_W * scale) / 2;
    offsetY = (rect.height - ARENA_H * scale) / 2;
  }

  const ro = new ResizeObserver(resizeCanvas);
  ro.observe(wrap);
  resizeCanvas();

  let state = null;
  let rng = Math.random;
  let particles = [];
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

  function renderModeSelector() {
    const conn = net.isConnected();
    if (!conn && mode !== 'solo') mode = 'solo';

    const opts = [
      { id: 'solo', label: '🐰 1 Người', sub: '1 chạm bay qua rừng cà rốt', enabled: true },
      { id: 'coop', label: '🎀 2P Buộc Dây Co-op', sub: 'Buộc chung ruy-băng • Cùng sống cùng rớt!', enabled: conn },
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
      : '🎀 Cất cánh bay ngay!';
  }

  function addParticles(x, y, color, count = 8, emoji = null) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 40 + Math.random() * 85;
      particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.45 + Math.random() * 0.2,
        maxLife: 0.65,
        r: 4 + Math.random() * 3,
        color,
        emoji,
      });
    }
  }

  function addFloatText(x, y, text, color = '#df6d22') {
    floatTexts.push({ x, y, text, color, life: 0.85 });
  }

  function makePipe(x) {
    const gap = mode === 'coop' ? PIPE_GAP + 22 : PIPE_GAP;
    const minTop = 78;
    const maxTop = ARENA_H - 96 - gap;
    const gapTop = minTop + rng() * (maxTop - minTop);
    const hasCarrot = rng() < 0.72;
    return {
      x,
      gapTop,
      gap,
      passed: false,
      carrot: hasCarrot ? { y: gapTop + gap / 2 + (rng() - 0.5) * 44, eaten: false } : null,
    };
  }

  function createInitialState(seed) {
    rng = mulberry32(seed);
    const players = mode === 'coop'
      ? [
          { x: 112, y: ARENA_H * 0.46, vy: 0, flapAnim: 0 },
          { x: 162, y: ARENA_H * 0.50, vy: 0, flapAnim: 0 },
        ]
      : [
          { x: 132, y: ARENA_H * 0.46, vy: 0, flapAnim: 0 },
        ];

    return {
      mode,
      seed,
      elapsed: 0,
      scroll: 0,
      score: 0,
      carrots: 0,
      players,
      pipes: [makePipe(ARENA_W + 90), makePipe(ARENA_W + 315)],
      ended: false,
    };
  }

  function updateHud() {
    if (!state) return;
    hudScore.textContent = `🎀 ${state.score} cổng`;
    hudCarrots.textContent = `🥕 ${state.carrots} củ`;
    hudBadge.textContent = mode === 'coop' ? '💕 2P Đu Dây' : '🐰 1 Người';
  }

  function startGame(fromRemote = false, remoteInit = null) {
    sound.boing();
    ovStats.classList.add('hidden');
    overlay.classList.add('hidden');
    particles = [];
    floatTexts = [];

    const seed = (fromRemote && remoteInit?.seed)
      ? remoteInit.seed
      : Math.floor(Math.random() * 1e9);

    if (fromRemote && remoteInit) {
      mode = remoteInit.mode;
    }

    state = createInitialState(seed);
    if (!fromRemote && isMultiplayer()) {
      net.sendReliable('bf:start', { mode, seed });
    }

    running = true;
    lastTs = performance.now();
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
    updateHud();
  }

  function flap(idx, isLocal = true, remoteY = null, remoteVy = null) {
    if (!state || state.ended) return;
    const p = state.players[idx];
    if (!p) return;

    if (isLocal) {
      p.vy = FLAP_VY;
      p.flapAnim = 1;
      sound.pop();
      addParticles(p.x - 10, p.y + 8, '#ffffff', 4);
      if (isMultiplayer()) {
        net.sendFast('bf:flap', { idx, y: Math.round(p.y * 10) / 10, vy: FLAP_VY });
      }
    } else {
      if (typeof remoteY === 'number' && Math.abs(p.y - remoteY) < 120) {
        p.y = p.y * 0.4 + remoteY * 0.6;
      } else if (typeof remoteY === 'number') {
        p.y = remoteY;
      }
      p.vy = typeof remoteVy === 'number' ? remoteVy : FLAP_VY;
      p.flapAnim = 1;
    }
  }

  function finishGame(broadcast = true) {
    if (!state || state.ended) return;
    state.ended = true;
    running = false;
    cancelAnimationFrame(rafId);
    sound.caught();

    if (broadcast && isMultiplayer() && isAuthority()) {
      net.sendReliable('bf:end', { score: state.score, carrots: state.carrots });
    }

    const total = state.score + state.carrots;
    saveBest(total, `${state.score} cổng • ${state.carrots} 🥕`);
    if (state.score >= 8 && isAuthority()) {
      awardSessionPoint(mode === 'coop' ? 'both' : 'p1');
    }

    ovPhoto.src = photos.getRandom('medium').src;
    ovStats.classList.remove('hidden');
    ovTitle.textContent = mode === 'coop' ? '🎀 Dây Ruy-Băng Lôi Nhau Rớt Rồi!' : '🐰 Bé Ngọc Đụng Hàng Rào Cà Rốt!';
    ovDesc.textContent = state.score >= 10
      ? 'Bay lượn siêu mượt! Đôi tai bé Ngọc vẫy như trực thăng luôn 🚁✨'
      : 'Nhấp nhẹ nhịp đều tay để giữ độ cao ổn định nha 🐰';
    ovStats.innerHTML = `
      <div class="stat-box"><span>Vượt cổng</span><strong>${state.score}</strong></div>
      <div class="stat-box"><span>Cà rốt ăn</span><strong>${state.carrots} 🥕</strong></div>
    `;

    renderModeSelector();
    overlay.classList.remove('hidden');
  }

  function stepPhysics(dt) {
    state.elapsed += dt;
    state.scroll += PIPE_SPEED * dt;

    // Gentle speed ramp
    const speed = PIPE_SPEED + Math.min(state.score * 2.5, 55);

    // Update bunnies
    for (const p of state.players) {
      p.vy += GRAVITY * dt;
      p.y += p.vy * dt;
      if (p.flapAnim > 0) p.flapAnim = Math.max(0, p.flapAnim - dt * 5);
      if (p.y < 22) {
        p.y = 22;
        p.vy = Math.max(0, p.vy);
      }
    }

    // 2P Elastic Ribbon Spring Tether! (Pulls bunnies together if they drift too far apart)
    if (mode === 'coop' && state.players.length === 2) {
      const [p1, p2] = state.players;
      const dy = p2.y - p1.y;
      const slack = 42;
      if (Math.abs(dy) > slack) {
        const stretch = Math.abs(dy) - slack;
        const pull = Math.sign(dy) * stretch * 5.2 * dt;
        p1.vy += pull * 6.5;
        p2.vy -= pull * 6.5;
      }
    }

    // Move pipes & check collisions
    const lastPipe = state.pipes[state.pipes.length - 1];
    if (lastPipe && lastPipe.x < ARENA_W - 180) {
      state.pipes.push(makePipe(ARENA_W + 60));
    }

    for (let i = state.pipes.length - 1; i >= 0; i--) {
      const pipe = state.pipes[i];
      pipe.x -= speed * dt;

      if (!pipe.passed && pipe.x + PIPE_W < state.players[0].x) {
        pipe.passed = true;
        state.score++;
        sound.match(Math.min(state.score, 6));
        updateHud();
      }

      // Bonus carrot pickup
      if (pipe.carrot && !pipe.carrot.eaten) {
        const cx = pipe.x + PIPE_W / 2;
        const cy = pipe.carrot.y;
        for (const p of state.players) {
          if (Math.hypot(p.x - cx, p.y - cy) < 28) {
            pipe.carrot.eaten = true;
            state.carrots++;
            sound.munch();
            addParticles(cx, cy, '#ff944d', 8, '✨');
            addFloatText(cx, cy - 16, '+1 🥕', '#df6d22');
            updateHud();
            break;
          }
        }
      }

      if (pipe.x + PIPE_W < -30) {
        state.pipes.splice(i, 1);
      }
    }

    // Authority checks crash (or solo)
    if (isAuthority()) {
      for (const p of state.players) {
        if (p.y > ARENA_H - 36) {
          finishGame(true);
          return;
        }
        const hitR = 14;
        for (const pipe of state.pipes) {
          if (p.x + hitR > pipe.x + 4 && p.x - hitR < pipe.x + PIPE_W - 4) {
            if (p.y - hitR < pipe.gapTop || p.y + hitR > pipe.gapTop + pipe.gap) {
              finishGame(true);
              return;
            }
          }
        }
      }
    }
  }

  function drawScene(dt) {
    const rect = wrap.getBoundingClientRect();
    g.clearRect(0, 0, rect.width, rect.height);

    g.save();
    g.translate(offsetX, offsetY);
    g.scale(scale, scale);

    // Pastel sky gradient
    const grad = g.createLinearGradient(0, 0, 0, ARENA_H);
    grad.addColorStop(0, '#dff3ff');
    grad.addColorStop(0.85, '#fff6fa');
    grad.addColorStop(1, '#d3f2cc');
    g.fillStyle = grad;
    g.fillRect(0, 0, ARENA_W, ARENA_H);

    // Drifting background clouds
    const sc = state ? state.scroll : 0;
    g.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 135 - (sc * 0.25) % 540) + 540) % 540 - 60;
      const cy = 70 + (i % 3) * 65;
      g.beginPath();
      g.arc(cx, cy, 22, 0, Math.PI * 2);
      g.arc(cx + 18, cy - 6, 18, 0, Math.PI * 2);
      g.arc(cx + 34, cy, 16, 0, Math.PI * 2);
      g.fill();
    }

    if (state) {
      // Carrot forest pillars
      for (const pipe of state.pipes) {
        // Top pillar
        g.fillStyle = '#ff9d5c';
        g.strokeStyle = '#c96024';
        g.lineWidth = 3;
        g.fillRect(pipe.x, 0, PIPE_W, pipe.gapTop);
        g.strokeRect(pipe.x, -2, PIPE_W, pipe.gapTop + 2);
        // Green leafy rim on top pillar
        g.fillStyle = '#6ed18d';
        g.fillRect(pipe.x - 4, pipe.gapTop - 14, PIPE_W + 8, 14);
        g.strokeRect(pipe.x - 4, pipe.gapTop - 14, PIPE_W + 8, 14);

        // Bottom pillar
        const botY = pipe.gapTop + pipe.gap;
        g.fillStyle = '#ff9d5c';
        g.fillRect(pipe.x, botY, PIPE_W, ARENA_H - botY);
        g.strokeRect(pipe.x, botY, PIPE_W, ARENA_H - botY + 2);
        // Leafy rim on bottom pillar
        g.fillStyle = '#6ed18d';
        g.fillRect(pipe.x - 4, botY, PIPE_W + 8, 14);
        g.strokeRect(pipe.x - 4, botY, PIPE_W + 8, 14);

        // Bonus carrot in the gap
        if (pipe.carrot && !pipe.carrot.eaten) {
          const cx = pipe.x + PIPE_W / 2;
          const cy = pipe.carrot.y + Math.sin(state.elapsed * 5) * 4;
          g.fillStyle = 'rgba(255, 215, 102, 0.35)';
          g.beginPath();
          g.arc(cx, cy, 18, 0, Math.PI * 2);
          g.fill();
          g.font = '22px sans-serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText('🥕', cx, cy + 1);
        }
      }

      // Elastic Ribbon Tether between P1 and P2 in 2P Co-op!
      if (mode === 'coop' && state.players.length === 2) {
        const [p1, p2] = state.players;
        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2 + Math.max(0, 20 - Math.abs(p2.y - p1.y) * 0.2);
        g.save();
        g.strokeStyle = '#ff6b9d';
        g.lineWidth = 5;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(p1.x, p1.y);
        g.quadraticCurveTo(midX, midY, p2.x, p2.y);
        g.stroke();
        g.strokeStyle = '#ffd1e3';
        g.lineWidth = 2;
        g.setLineDash([4, 4]);
        g.stroke();
        g.restore();
      }

      // Draw Bunny player(s) using 2D SVG sprite!
      const hostIsAnh = (net.role === 'guest') ? (net.peerName === 'Anh') : (net.playerName === 'Anh');
      state.players.forEach((p, idx) => {
        const isAnh = idx === 0 ? hostIsAnh : !hostIsAnh;
        const tilt = Math.max(-0.45, Math.min(0.65, p.vy / 420));
        g.save();
        g.translate(p.x, p.y);
        g.rotate(tilt);

        // Soft aura ring matching persona (🎀 Em = Pink, 🧣 Anh = Blue)
        g.fillStyle = isAnh ? 'rgba(72, 156, 227, 0.25)' : 'rgba(255, 122, 162, 0.25)';
        g.beginPath();
        g.arc(0, 0, 22, 0, Math.PI * 2);
        g.fill();

        if (sprNgoc.complete && sprNgoc.naturalWidth > 0) {
          const s = 44 + p.flapAnim * 5;
          g.drawImage(sprNgoc, -s / 2, -s / 2, s, s);
        }
        g.font = '14px sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(isAnh ? '🧣' : '🎀', 0, 18);
        g.restore();
      });
    }

    // Grassy ground strip
    g.fillStyle = '#9fe096';
    g.fillRect(0, ARENA_H - 22, ARENA_W, 22);
    g.strokeStyle = '#6ec268';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, ARENA_H - 22);
    g.lineTo(ARENA_W, ARENA_H - 22);
    g.stroke();

    // Particles & floating texts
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
      g.globalAlpha = Math.min(1, ft.life * 1.3);
      g.font = '900 14px Nunito, sans-serif';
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

  canvas.addEventListener('pointerdown', (e) => {
    if (!running || !state || state.ended) return;
    e.preventDefault();
    flap(myPlayerIdx(), true);
  });

  const onKeyDown = (e) => {
    if (!running || !state || state.ended) return;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      flap(myPlayerIdx(), true);
    }
  };
  window.addEventListener('keydown', onKeyDown);

  btnStart.addEventListener('click', () => {
    if (isMultiplayer() && !net.isHost()) {
      net.sendReliable('bf:req_start', {});
      showToast('Đã báo chủ phòng sẵn sàng cất cánh! 🎀');
      return;
    }
    startGame(false);
  });

  renderModeSelector();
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
      } else if (msg.type === 'bf:flap' && isMultiplayer() && running && state && !state.ended) {
        flap(msg.payload.idx, false, msg.payload.y, msg.payload.vy);
      } else if (msg.type === 'bf:end' && isMultiplayer() && !isAuthority() && state && !state.ended) {
        state.score = msg.payload.score;
        state.carrots = msg.payload.carrots;
        finishGame(false);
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
