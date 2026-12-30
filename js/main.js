import { photos } from './photos.js?v=4';
import { videos } from './videos.js?v=1';
import { sound } from './sound.js';
import { net } from './network.js?v=8';
import { emotes } from './emotes.js?v=8';

import { createMischiefGame } from './games/mischief.js?v=6';
import { createBathEscapeGame } from './games/bathEscape.js?v=9';
import { createPikachuNgocGame } from './games/pikachuNgoc.js?v=11';
import { createFeedCarrotGame } from './games/feedCarrot.js?v=2';
import { createRescueNgocGame } from './games/rescueNgoc.js?v=2';
import { createPipePathGame } from './games/pipePath.js?v=2';
import { createMochiJarGame } from './games/mochiJar.js?v=3';
import { createBungeeFlyGame } from './games/bungeeFly.js?v=2';
import { createPetGardenGame } from './games/petGarden.js?v=3';

// Full 9-game roadmap catalog (Phase 1 = 3 playable games, Phases 2-3 previewed cleanly)
const GAME_CATALOG = [
  {
    id: 'mischief',
    title: 'Thỏ Phá Phách',
    emoji: '⚡',
    color: 'pink',
    tags: ['1-2 Người', 'Đèn Đỏ Đèn Xanh', 'Siêu hài'],
    desc: 'Tranh thủ lúc chị Đài không nhìn để cắn dây điện, tè bậy, gặm dép... và đứng im giả nai đúng lúc!',
    ready: true,
    factory: createMischiefGame,
  },
  {
    id: 'bath-escape',
    title: 'Trốn Khỏi Bồn Tắm',
    emoji: '🫧',
    color: 'sky',
    tags: ['1-2 Người', 'Co-op Cứu Bồ', 'Né 4 phía'],
    desc: 'Chạy trốn xà phòng, vòi sen và máy sấy bay tứ phía! Dính bọt là đứng hình chờ người ấy lại ôm lau khô!',
    ready: true,
    factory: createBathEscapeGame,
  },
  {
    id: 'pikachu-ngoc',
    title: 'Pikachu Ảnh Thỏ Ngọc',
    emoji: '🧩',
    color: 'butter',
    tags: ['1-2 Người', '125+ Ảnh Ngọc', 'Cổ điển'],
    desc: 'Nối 2 bức ảnh bé Ngọc giống nhau (tối đa 3 đoạn gấp khúc). Chơi đơn, Co-op dọn bảng hoặc đua tốc độ!',
    ready: true,
    factory: createPikachuNgocGame,
  },
  {
    id: 'feed-carrot',
    title: 'Đút Cà Rốt Cho Ngọc',
    emoji: '🥕',
    color: 'peach',
    tags: ['1-2 Người', 'Canh thời điểm', 'Vật lý nảy'],
    desc: 'Thả cà rốt từ trên cao lách qua mây, chong chóng, nấm nảy rơi trúng miệng bé Ngọc há to bên dưới!',
    ready: true,
    factory: createFeedCarrotGame,
  },
  {
    id: 'rescue-ngoc',
    title: 'Giải Cứu Bé Ngọc',
    emoji: '🕵️',
    color: 'lavender',
    tags: ['1-2 Người', 'Lén lút Co-op', 'Đánh lạc hướng'],
    desc: 'Bé Ngọc bị nhốt trong lồng! Ném đồ đánh lạc hướng lính canh, lẻn vào mở lồng bế Ngọc tẩu thoát!',
    ready: true,
    factory: createRescueNgocGame,
  },
  {
    id: 'pipe-path',
    title: 'Nối Đường Cho Thỏ Đói',
    emoji: '🛤️',
    color: 'mint',
    tags: ['1-2 Người', 'Giải đố vô tận', 'Xoay đường'],
    desc: 'Xoay các đoạn đường cỏ và cầu gỗ để dẫn bé Ngọc tới đĩa cà rốt trước khi bé đi vào ngõ cụt ăn vạ!',
    ready: true,
    factory: createPipePathGame,
  },
  {
    id: 'mochi-jar',
    title: 'Hũ Thỏ Mochi',
    emoji: '🍡',
    color: 'pink',
    tags: ['1-2 Người', 'Suika Game', 'Hợp thể'],
    desc: 'Thả các bé thỏ tròn vo nảy tưng tưng hợp thể thành Thỏ Trùm Khổng Lồ mang mặt bé Ngọc!',
    ready: true,
    factory: createMochiJarGame,
  },
  {
    id: 'bungee-fly',
    title: 'Thỏ Đu Dây (Pico Park)',
    emoji: '🎀',
    color: 'sky',
    tags: ['1-2 Người', 'Pico Park', 'Vô hạn màn'],
    desc: 'Vượt địa hình vô hạn (dốc, hố, cầu gỗ, mây bay) — 2 người buộc chung ruy-băng, neo chân cứu nhau hoặc lôi nhau xuống vực!',
    ready: true,
    factory: createBungeeFlyGame,
  },
  {
    id: 'pet-garden',
    title: 'Khu Vườn Nựng Thỏ',
    emoji: '🕳️',
    color: 'mint',
    tags: ['1-2 Người', 'Phản xạ nhanh', 'Nựng thỏ'],
    desc: 'Nựng nhanh các bé Ngọc thò đầu lên từ hang cỏ và tránh bấm nhầm bẫy bồn tắm hay thỏ đang quạu!',
    ready: true,
    factory: createPetGardenGame,
  },
];

const NGOC_QUOTES = [
  'Nựng nữa đi chị Đài ơi, Ngọc thích lắm! 🤍',
  'Chị Đài ơi hôm nay có cà rốt hay rau muống hong ạ? 🥕',
  'Ngọc thề Ngọc không cắn dây sạc của chị Đài đâu... (chắc thế) ⚡',
  'Chị Đài đừng bắt Ngọc đi tắm nha, Ngọc dỗi đó! 🫧',
  'Ai thua game nhớ mua thêm rau xanh cho Ngọc nha chị Đài! 🥬',
  'Ngọc là cục bông trắng tròn xinh nhất nhà chị Đài! ✨',
  'Ê chị Đài nựng nhẹ tay thôi, rụng hết lông xinh của Ngọc! 🐰',
  'Chị Đài đi đâu nãy giờ để Ngọc ngồi chờ dài cả hai tai luôn nè! 🥺',
  'Ngọc đang nằm dáng bánh mì rồi, chị Đài khen Ngọc ngoan đi 🍞',
  'Cái dép bông kia nó tự nhảy vô miệng Ngọc á chị Đài! 👟',
  'Chị Đài nhớ uống nước đầy đủ nha, đừng để Ngọc nhắc hoài đó 💧',
  'Chị Đài ơi, sờ má Ngọc một cái là hết mệt liền nè! 💕',
  'Hôm nay chị Đài xinh quá, cho Ngọc xin thêm miếng táo đi ạ 🍎',
  'Đố chị Đài tìm ra chỗ Ngọc giấu mấy cục "sô-cô-la" tròn tròn 🤭',
  'Ngọc không mập nha chị Đài, tại lông Ngọc nó phồng thui! ☁️',
  'Ngọc ngủ một xíu thui, có đồ ăn chị Đài nhớ gọi Ngọc dậy nha 😴',
  'Chị Đài đừng nhìn chằm chằm nữa, Ngọc ngại đỏ hết hai tai rồi! 🩷',
  'Chị Đài có thương Ngọc nhất nhà hong? Nói "có" đi Ngọc nghe nè! 🥰',
  'Hộp ship hàng mới về đâu rồi chị Đài, để Ngọc unbox phụ cho 📦',
  'Bụng Ngọc đang kêu ột ột đòi ăn vặt rồi đó chị Đài ơi! 🌿',
  'Chị Đài cười lên một cái đi, Ngọc nhảy vòng vòng cho xem nè 🎶',
  'Ngọc là bé thỏ ngoan nhất quả đất (trừ lúc chị Đài quay lưng đi) 😇',
  'Mấy cái dây điện nhìn giống cọng rau quá chị Đài ơi... cho Ngọc cắn miếng! 🔌',
];

const ALBUM_CAPTIONS = [
  'Bé Ngọc phiên bản cục bông trắng 🤍',
  'Ánh mắt ngây thơ vô (số) tội 👀',
  'Ngọc đang suy tư về ý nghĩa của củ cà rốt 🥕',
  'Dáng nằm bánh mì chuẩn không cần chỉnh 🍞',
  'Thần thái ngôi sao nhà chị Đài ✨',
  'Chị Đài ơi chụp gì chụp hoài vậy? 📷',
  'Mặt này mà đòi đi tắm là Ngọc chạy mất dép 🫧',
];

const VIDEO_CAPTIONS = [
  'Bé Ngọc lên sóng bản Full HD không che 🎬',
  'Tấu hài chuyên nghiệp nhà chị Đài 🐰✨',
  'Chuyển động mượt như cục bông di động 🤍',
  'Coi bé Ngọc quậy banh nóc kìa! ⚡',
  'Đáng yêu hết phần thiên hạ rồi Ngọc ơi 💕',
  'Camera vừa bật là Ngọc diễn sâu liền 🎥',
  'Ngọc phiên bản siêu quậy nhưng vẫn ngoan 🥕',
  'Coi clip này là nạp 100% năng lượng liền 🔋✨',
];

class AppController {
  constructor() {
    this.activeGame = null;
    this.activeGameId = null;
    this.petCount = Number(localStorage.getItem('ngoc_pet_count') || 0);
    this.sessionScores = { p1: 0, p2: 0 };
    this.currentAlbumPhoto = null;
    this.currentVideo = null;
    this.videoAutoNext = true;
    this.pendingSharedVideo = null;
    this.lanHost = null;
  }

  async init() {
    await Promise.all([photos.init(), videos.init(), this.detectLanHost()]);
    emotes.init();

    this.bindUI();
    this.setupMascot();
    this.renderGameGrid();
    this.updateSoundIcon();
    this.setupNetworkSync();
    this.checkUrlRoomParam();
  }

  bindUI() {
    document.getElementById('btn-sound').addEventListener('click', () => {
      sound.toggleMute();
      this.updateSoundIcon();
    });

    document.getElementById('btn-back-hub').addEventListener('click', () => {
      sound.pop();
      this.leaveGame(true);
    });

    const openLobby = () => {
      sound.pop();
      this.openModal('modal-lobby');
    };
    document.getElementById('btn-room-status').addEventListener('click', openLobby);
    document.getElementById('btn-open-lobby').addEventListener('click', openLobby);

    document.querySelectorAll('.modal-close').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.pop();
        this.closeModal(btn.dataset.close);
      });
    });

    document.querySelectorAll('.modal-backdrop').forEach((bg) => {
      bg.addEventListener('click', (e) => {
        if (e.target === bg) this.closeModal(bg.id);
      });
    });

    // Lobby role toggle (🎀 Em / 🧣 Anh)
    const updateRoleButtons = () => {
      document.querySelectorAll('#role-toggle-group .role-pill').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.persona === net.playerName);
      });
    };
    updateRoleButtons();
    document.querySelectorAll('#role-toggle-group .role-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.pop();
        net.setPlayerName(btn.dataset.persona);
        updateRoleButtons();
      });
    });

    document.getElementById('btn-create-room').addEventListener('click', async () => {
      sound.pop();
      const btn = document.getElementById('btn-create-room');
      btn.disabled = true;
      btn.textContent = '⏳ Đang tạo phòng...';
      try {
        const code = await net.createRoom();
        this.renderQR(code);
        this.showToast(`Đã tạo phòng ${code} (${net.getMyBadge()})! Quét QR hoặc gửi mã nhé.`);
      } catch (err) {
        this.showToast(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = '✨ Tạo phòng mới';
      }
    });

    const joinAction = async () => {
      sound.pop();
      const codeEl = document.getElementById('input-room-code');
      const btn = document.getElementById('btn-join-room');
      btn.disabled = true;
      btn.textContent = '...';
      try {
        const code = await net.joinRoom(codeEl.value);
        sound.rescue();
        this.showToast(`Đã vào phòng ${code} thành công! 💕`);
      } catch (err) {
        this.showToast(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Vào phòng';
      }
    };

    document.getElementById('btn-join-room').addEventListener('click', joinAction);
    document.getElementById('input-room-code').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') joinAction();
    });

    document.getElementById('btn-copy-link').addEventListener('click', async () => {
      const url = this.getInviteUrl(net.roomCode);
      try {
        await navigator.clipboard.writeText(url);
        sound.pop();
        this.showToast('Đã copy link mời! Dán cho người ấy hoặc mở tab mới để test nhé.');
      } catch {
        prompt('Copy link mời này:', url);
      }
    });

    document.getElementById('btn-cancel-room').addEventListener('click', () => {
      sound.pop();
      net.disconnect();
      this.showToast('Đã hủy phòng.');
    });

    document.getElementById('btn-disconnect-room').addEventListener('click', () => {
      sound.pop();
      net.disconnect();
      this.showToast('Đã chuyển về chế độ 1 người.');
    });

    // Random Photo Album Modal
    const openAlbumModal = () => {
      sound.pop();
      this.showNextAlbumPhoto();
      this.openModal('modal-album');
    };
    document.getElementById('btn-open-album').addEventListener('click', openAlbumModal);
    document.getElementById('photo-count-chip').addEventListener('click', openAlbumModal);

    document.getElementById('btn-album-next').addEventListener('click', () => {
      sound.boing();
      this.showNextAlbumPhoto();
    });

    document.getElementById('btn-album-send').addEventListener('click', () => {
      if (!this.currentAlbumPhoto) return;
      const cap = document.getElementById('album-caption').textContent;
      emotes.sendCustom(this.currentAlbumPhoto.id, this.currentAlbumPhoto.src, cap);
      this.closeModal('modal-album');
    });

    // Random Video Modal
    const openVideoAction = () => {
      sound.pop();
      this.openVideoModal();
    };
    document.getElementById('btn-open-video').addEventListener('click', openVideoAction);
    document.getElementById('video-count-chip').addEventListener('click', openVideoAction);

    document.getElementById('btn-video-next').addEventListener('click', () => {
      sound.boing();
      this.showNextVideo();
    });

    const autoNextBtn = document.getElementById('btn-video-autonext');
    autoNextBtn.addEventListener('click', () => {
      sound.pop();
      this.videoAutoNext = !this.videoAutoNext;
      autoNextBtn.classList.toggle('active', this.videoAutoNext);
      autoNextBtn.textContent = this.videoAutoNext ? '⏭️ Tự chuyển: Bật' : '⏹️ Tự chuyển: Tắt';
    });

    document.getElementById('btn-video-send').addEventListener('click', () => {
      if (!this.currentVideo) return;
      if (!net.isConnected()) {
        sound.pop();
        this.showToast('Kết nối 2 máy ở Sảnh để rủ người ấy cùng xem clip này nhé! 👯');
        return;
      }
      const cap = document.getElementById('video-caption').textContent;
      net.send('video:share', {
        videoId: this.currentVideo.id,
        caption: cap,
        sender: net.playerName,
      });
      sound.emote();
      this.showToast(`Đã rủ ${net.getPeerBadge()} cùng xem clip bé Ngọc! 🎬💕`);
    });

    const videoPlayer = document.getElementById('video-player');
    videoPlayer.addEventListener('ended', () => {
      const modal = document.getElementById('modal-video');
      if (this.videoAutoNext && modal && !modal.classList.contains('hidden')) {
        this.showNextVideo();
      }
    });
  }

  setupMascot() {
    const imgEl = document.getElementById('mascot-photo');
    const speechEl = document.getElementById('mascot-speech');
    const petChip = document.getElementById('pet-count-chip');
    const countChip = document.getElementById('photo-count-chip');
    const videoChip = document.getElementById('video-count-chip');
    const petBtn = document.getElementById('mascot-pet-btn');

    let currentMascotId = null;
    const first = photos.getInstantRandom();
    currentMascotId = first.id;
    imgEl.src = first.src;
    countChip.textContent = `📸 ${photos.count()} ảnh bé Ngọc`;
    if (videoChip) {
      videoChip.textContent = videos.count() > 0
        ? `🎬 ${videos.count()} clip bé Ngọc`
        : '🎬 Video bé Ngọc';
    }
    petChip.textContent = `🤍 Đã nựng: ${this.petCount}`;

    const petMascot = (e) => {
      sound.boing();
      this.petCount++;
      localStorage.setItem('ngoc_pet_count', String(this.petCount));
      petChip.textContent = `🤍 Đã nựng: ${this.petCount}`;

      // Switch Ngọc photo INSTANTLY from pre-decoded RAM queue + funny quote
      const next = photos.getInstantRandom(currentMascotId);
      currentMascotId = next.id;
      imgEl.src = next.src;
      speechEl.textContent = NGOC_QUOTES[Math.floor(Math.random() * NGOC_QUOTES.length)];

      petBtn.classList.remove('boing');
      void petBtn.offsetWidth;
      petBtn.classList.add('boing');

      // Spawn floating hearts
      const rect = petBtn.getBoundingClientRect();
      const cx = (e?.clientX || rect.left + rect.width / 2);
      const cy = (e?.clientY || rect.top + rect.height / 2);
      ['💕', '🥕', '✨', '🤍'].forEach((em, idx) => {
        const h = document.createElement('span');
        h.className = 'float-heart';
        h.textContent = em;
        h.style.left = `${cx + (idx - 1.5) * 18}px`;
        h.style.top = `${cy - 10}px`;
        document.body.appendChild(h);
        setTimeout(() => h.remove(), 1000);
      });
    };

    petBtn.addEventListener('click', petMascot);
  }

  renderGameGrid() {
    const grid = document.getElementById('game-grid');
    grid.innerHTML = '';

    GAME_CATALOG.forEach((g) => {
      const card = document.createElement('div');
      card.className = `game-card ${g.ready ? 'playable' : 'coming-soon'}`;
      const best = localStorage.getItem(`ngoc_best_${g.id}`);
      const badgePhoto = photos.getRandom('thumb').src;

      card.innerHTML = `
        <div class="game-card-top">
          <div class="game-icon-box ${g.color}">
            <span>${g.emoji}</span>
            ${g.ready ? `<img class="game-icon-photo" src="${badgePhoto}" alt="Ngọc" loading="lazy" />` : ''}
          </div>
          <div class="game-card-title-wrap">
            <h3 class="game-card-title">${g.title}</h3>
            <div class="game-card-tags">
              ${g.tags.map((t, i) => `<span class="tag-pill ${g.ready ? (i === 0 ? 'live' : '') : 'soon'}">${t}</span>`).join('')}
            </div>
          </div>
        </div>
        <p class="game-card-desc">${g.desc}</p>
        <div class="game-card-foot">
          <span class="best-score-label">${best ? `⭐ Kỷ lục: ${best}` : (g.ready ? '✨ Sẵn sàng chơi!' : '🛠️ Đang phát triển')}</span>
          ${g.ready ? '<span class="btn btn-pink btn-sm">Chơi ngay ▶</span>' : ''}
        </div>
      `;

      if (g.ready) {
        card.addEventListener('click', () => {
          sound.pop();
          this.openGame(g.id, true);
        });
      } else {
        card.addEventListener('click', () => {
          sound.pop();
          this.showToast(`"${g.title}" sẽ có mặt ở chặng tiếp theo nha! 🐰`);
        });
      }

      grid.appendChild(card);
    });
  }

  openGame(gameId, broadcast = false) {
    const meta = GAME_CATALOG.find((g) => g.id === gameId && g.ready);
    if (!meta) return;

    this.closeModal('modal-video');
    this.closeModal('modal-album');

    if (this.activeGame) {
      this.activeGame.destroy();
      this.activeGame = null;
    }

    this.activeGameId = gameId;
    document.getElementById('view-hub').classList.add('hidden');
    document.getElementById('view-game').classList.remove('hidden');
    document.getElementById('btn-back-hub').classList.remove('hidden');
    document.getElementById('top-title').textContent = meta.title;

    const mountEl = document.getElementById('game-mount');
    mountEl.innerHTML = '';

    const ctx = {
      photos,
      sound,
      net,
      emotes,
      showToast: (t) => this.showToast(t),
      saveBest: (val, label) => {
        const prev = Number(localStorage.getItem(`ngoc_best_num_${gameId}`) || 0);
        if (val > prev) {
          localStorage.setItem(`ngoc_best_num_${gameId}`, String(val));
          localStorage.setItem(`ngoc_best_${gameId}`, label || String(val));
        }
      },
      awardSessionPoint: (who) => this.awardSessionPoint(who),
      exitToHub: () => this.leaveGame(true),
    };

    this.activeGame = meta.factory(mountEl, ctx);

    if (broadcast && net.isConnected()) {
      net.send('hub:open_game', { gameId });
    }
  }

  leaveGame(broadcast = false) {
    if (this.activeGame) {
      this.activeGame.destroy();
      this.activeGame = null;
    }
    this.activeGameId = null;

    document.getElementById('view-game').classList.add('hidden');
    document.getElementById('view-hub').classList.remove('hidden');
    document.getElementById('btn-back-hub').classList.add('hidden');
    document.getElementById('top-title').textContent = 'Vương Quốc Thỏ Ngọc';
    this.renderGameGrid();

    if (broadcast && net.isConnected()) {
      net.send('hub:leave_game', {});
    }

    if (this.pendingSharedVideo) {
      const pending = this.pendingSharedVideo;
      this.pendingSharedVideo = null;
      const clip = videos.getById(pending.videoId);
      if (clip) {
        setTimeout(() => this.openVideoModal(clip, pending.caption), 220);
      }
    }
  }

  awardSessionPoint(who = 'p1') {
    if (who === 'both') {
      this.sessionScores.p1++;
      this.sessionScores.p2++;
    } else if (who === 'p2') {
      this.sessionScores.p2++;
    } else {
      this.sessionScores.p1++;
    }
    this.updateSessionBar();
    if (net.isConnected() && net.isHost()) {
      net.send('hub:scores', this.sessionScores);
    }
  }

  updateSessionBar() {
    const bar = document.getElementById('session-bar');
    const total = this.sessionScores.p1 + this.sessionScores.p2;
    if (net.isConnected() || total > 0) {
      bar.classList.remove('hidden');
    } else {
      bar.classList.add('hidden');
    }
    // Always display 🎀 Em on left and 🧣 Anh on right consistently on BOTH devices!
    const hostIsAnh = (net.role === 'guest') ? (net.peerName === 'Anh') : (net.playerName === 'Anh');
    const emScore = hostIsAnh ? this.sessionScores.p2 : this.sessionScores.p1;
    const anhScore = hostIsAnh ? this.sessionScores.p1 : this.sessionScores.p2;
    document.getElementById('session-label-1').textContent = '🎀 Em';
    document.getElementById('session-label-2').textContent = '🧣 Anh';
    document.getElementById('score-p1').textContent = String(emScore);
    document.getElementById('score-p2').textContent = String(anhScore);
  }

  setupNetworkSync() {
    net.onStateChange((st) => {
      const pill = document.getElementById('btn-room-status');
      const pillText = document.getElementById('room-status-text');
      const banner = document.getElementById('connect-banner');
      const bannerSub = document.getElementById('connect-banner-sub');
      const bannerBtn = document.getElementById('btn-open-lobby');

      const disc = document.getElementById('lobby-disconnected');
      const host = document.getElementById('lobby-hosting');
      const conn = document.getElementById('lobby-connected');

      pill.className = `status-pill ${st.status}`;
      disc.classList.add('hidden');
      host.classList.add('hidden');
      conn.classList.add('hidden');

      if (st.connected) {
        pillText.textContent = `2P • ${st.roomCode}`;
        banner.classList.add('connected');
        bannerSub.textContent = `Đã ghép đôi: 🎀 Em & 🧣 Anh (Phòng ${st.roomCode}) 💕`;
        bannerBtn.textContent = 'Phòng';
        conn.classList.remove('hidden');
        document.getElementById('connected-room-code').textContent = st.roomCode;
        document.getElementById('lobby-name-1').textContent = net.getMyBadge() + ' (Máy này)';
        document.getElementById('lobby-name-2').textContent = net.getPeerBadge();
        document.getElementById('lobby-av-1').src = photos.getRandom('thumb').src;
        document.getElementById('lobby-av-2').src = photos.getRandom('thumb').src;
      } else if (st.status === 'waiting') {
        pillText.textContent = `Chờ • ${st.roomCode}`;
        banner.classList.remove('connected');
        bannerSub.textContent = `Đang chờ ${net.getPeerBadge()} vào phòng ${st.roomCode}...`;
        bannerBtn.textContent = 'Xem mã';
        host.classList.remove('hidden');
        document.getElementById('display-room-code').textContent = st.roomCode;
      } else {
        pillText.textContent = '1 Người';
        banner.classList.remove('connected');
        bannerSub.textContent = 'Tạo phòng hoặc quét QR để chơi cùng nhau!';
        bannerBtn.textContent = 'Kết nối';
        disc.classList.remove('hidden');
      }

      document.querySelectorAll('#role-toggle-group .role-pill').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.persona === st.playerName);
      });

      this.updateSessionBar();
    });

    net.onMessage((msg) => {
      if (msg.type === 'hub:open_game' && msg.payload?.gameId) {
        this.closeModal('modal-lobby');
        this.openGame(msg.payload.gameId, false);
        this.showToast(`${net.peerName} đã chọn game! Vào chơi cùng nào 🐰`);
      } else if (msg.type === 'hub:leave_game') {
        if (this.activeGame) {
          this.leaveGame(false);
          this.showToast(`${net.peerName} đã quay về Sảnh chính.`);
        }
      } else if (msg.type === 'hub:scores') {
        this.sessionScores = msg.payload || this.sessionScores;
        this.updateSessionBar();
      } else if (msg.type === 'video:share') {
        const { videoId, caption, sender } = msg.payload || {};
        const clip = videos.getById(videoId) || videos.getNextRandom();
        if (!clip) return;
        const senderLabel = sender || 'Người ấy';
        const sharedCaption = `${senderLabel} rủ xem: ${caption || 'Clip bé Ngọc nè! 🎬'}`;
        if (!this.activeGame) {
          this.closeModal('modal-album');
          sound.emote();
          this.openVideoModal(clip, sharedCaption);
          this.showToast(`🎬 ${senderLabel} rủ bạn cùng xem clip bé Ngọc!`);
        } else {
          this.pendingSharedVideo = { videoId: clip.id, caption: sharedCaption, sender: senderLabel };
          sound.emote();
          this.showToast(`🎬 ${senderLabel} vừa rủ xem 1 clip bé Ngọc! Về Sảnh là mở liền nha 💕`);
        }
      } else if (msg.type === 'sys:peer_left') {
        this.showToast('Người ấy đã rời phòng. Bạn vẫn có thể chơi tiếp 1 mình nhé!');
      } else if (this.activeGame && typeof this.activeGame.onNetMessage === 'function') {
        this.activeGame.onNetMessage(msg);
      }
    });
  }

  isLoopbackHost(hostname) {
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
  }

  async detectLanHost() {
    if (!this.isLoopbackHost(window.location.hostname)) return;
    try {
      const res = await fetch('/__local_info', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.lan_ip && !this.isLoopbackHost(data.lan_ip)) {
        this.lanHost = data.lan_ip;
      }
    } catch {
      // Static hosts (e.g. GitHub Pages) or other dev servers won't have /__local_info
    }
  }

  getInviteUrl(code) {
    const url = new URL(window.location.href);
    if (this.isLoopbackHost(url.hostname) && this.lanHost) {
      url.hostname = this.lanHost;
    }
    url.searchParams.set('room', code);
    return url.toString();
  }

  renderQR(code) {
    const box = document.getElementById('qr-code-box');
    const hint = document.getElementById('qr-hint');
    box.innerHTML = '';
    const urlStr = this.getInviteUrl(code);
    const parsed = new URL(urlStr);
    if (typeof window.QRCode !== 'undefined') {
      new window.QRCode(box, {
        text: urlStr,
        width: 152,
        height: 152,
        colorDark: '#4a373b',
        colorLight: '#ffffff',
        correctLevel: window.QRCode.CorrectLevel.M,
      });
    } else {
      box.innerHTML = `<span style="font-size:0.8rem;font-weight:800;color:#856b71">Nhập mã: <strong>${code}</strong></span>`;
    }
    if (hint) {
      if (this.isLoopbackHost(parsed.hostname)) {
        hint.textContent = '⚠️ Đang dùng localhost nên máy khác sẽ bị từ chối kết nối! Hãy chạy bằng play-local.bat hoặc mở bản web online nhé.';
      } else if (this.lanHost && parsed.hostname === this.lanHost) {
        hint.textContent = `Quét mã bằng điện thoại cùng Wi-Fi (${parsed.origin}) để vào ngay!`;
      } else {
        hint.textContent = 'Dùng camera iPhone / Android quét mã để vào ngay!';
      }
    }
  }

  checkUrlRoomParam() {
    const params = new URLSearchParams(window.location.search);
    const room = params.get('room');
    if (room && room.trim().length === 4) {
      const code = room.trim().toUpperCase();
      document.getElementById('input-room-code').value = code;
      this.openModal('modal-lobby');
      // Wait briefly for MQTT deferred script to finish loading
      setTimeout(async () => {
        try {
          await net.joinRoom(code);
          sound.rescue();
          this.showToast(`Đã tự động vào phòng ${code}! 💕`);
        } catch (err) {
          this.showToast(err.message);
        }
      }, 700);
    }
  }

  showNextAlbumPhoto() {
    const pic = photos.getInstantRandom(this.currentAlbumPhoto?.id);
    this.currentAlbumPhoto = pic;
    document.getElementById('album-img').src = pic.src;
    document.getElementById('album-caption').textContent =
      ALBUM_CAPTIONS[Math.floor(Math.random() * ALBUM_CAPTIONS.length)];
  }

  openVideoModal(specificClip = null, customCaption = null) {
    if (videos.count() === 0) {
      this.showToast('Chưa có clip bé Ngọc nào! Hãy chạy update-videos.bat trước nhé 🎬');
      return;
    }
    const clip = specificClip || videos.getNextRandom(this.currentVideo?.id);
    if (!clip) return;
    this.openModal('modal-video');
    this.loadVideoClip(clip, customCaption);
  }

  showNextVideo() {
    if (videos.count() === 0) return;
    const clip = videos.getNextRandom(this.currentVideo?.id);
    if (!clip) return;
    this.loadVideoClip(clip, null);
  }

  loadVideoClip(clip, customCaption = null) {
    this.currentVideo = clip;
    const videoEl = document.getElementById('video-player');
    const counterEl = document.getElementById('video-counter');
    const captionEl = document.getElementById('video-caption');

    const idx = videos.getIndex(clip.id);
    const durText = videos.formatDuration(clip.duration);
    counterEl.textContent = `Clip #${idx >= 0 ? idx + 1 : 1}/${videos.count()} • ${durText}`;
    captionEl.textContent = customCaption || VIDEO_CAPTIONS[Math.floor(Math.random() * VIDEO_CAPTIONS.length)];

    videoEl.pause();
    videoEl.muted = false;
    if (clip.poster) {
      videoEl.poster = clip.poster;
    } else {
      videoEl.removeAttribute('poster');
    }
    videoEl.src = clip.src;
    videoEl.load();

    const playPromise = videoEl.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Fallback for strict autoplay policies (e.g. opened via remote MQTT invite)
        videoEl.muted = true;
        videoEl.play().catch(() => {});
        this.showToast('Video đang tạm tắt tiếng tự động — bấm loa trên khung để bật tiếng nha 🔊');
      });
    }
  }

  stopVideoModal() {
    const videoEl = document.getElementById('video-player');
    if (!videoEl) return;
    videoEl.pause();
    videoEl.removeAttribute('src');
    videoEl.removeAttribute('poster');
    videoEl.load();
  }

  updateSoundIcon() {
    document.getElementById('btn-sound').textContent = sound.muted ? '🔇' : '🔊';
  }

  openModal(id) {
    document.getElementById(id)?.classList.remove('hidden');
  }

  closeModal(id) {
    if (id === 'modal-video') {
      this.stopVideoModal();
    }
    document.getElementById(id)?.classList.add('hidden');
  }

  showToast(text) {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = text;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 2600);
  }
}

const app = new AppController();
app.init();
