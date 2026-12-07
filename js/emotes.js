import { photos } from './photos.js?v=4';
import { net } from './network.js?v=6';
import { sound } from './sound.js';

const EMOTE_CAPTIONS = [
  { id: 'doi', label: 'Hứ! Dỗi rồi 😤' },
  { id: 'an', label: 'Đói quá cho ăn! 🥕' },
  { id: 'nhuong', label: 'Nhường tui đi 🥺' },
  { id: 'dinh', label: 'Đỉnh nóc luôn! ✨' },
  { id: 'ua', label: 'Ủa alo gì zợ? 👀' },
  { id: 'yeu', label: 'Thương nhắm 💕' },
  { id: 'cuu', label: 'Cứu Ngọc với! 🫧' },
  { id: 'gian', label: 'Ăn gian nha! 😤' },
  { id: 'random', label: 'Ảnh Ngọc ngẫu nhiên 🎲', random: true },
];

class EmoteController {
  constructor() {
    this.trayEl = null;
    this.stageEl = null;
    this.btnEl = null;
    this.presets = [];
  }

  init() {
    this.trayEl = document.getElementById('emote-tray');
    this.stageEl = document.getElementById('emote-stage');
    this.btnEl = document.getElementById('btn-toggle-emotes');

    // Assign cute distinct real photos of Ngọc to each emote preset
    const sampled = photos.sampleDistinct(EMOTE_CAPTIONS.length, 'thumb');
    this.presets = EMOTE_CAPTIONS.map((e, i) => ({
      ...e,
      photoId: sampled[i]?.id || 'fallback',
      src: sampled[i]?.src || photos.fallbackSrc(),
    }));

    this.renderTray();

    this.btnEl.addEventListener('click', (ev) => {
      ev.stopPropagation();
      sound.pop();
      this.trayEl.classList.toggle('hidden');
    });

    document.addEventListener('click', (ev) => {
      if (!this.trayEl.classList.contains('hidden') && !this.trayEl.contains(ev.target)) {
        this.trayEl.classList.add('hidden');
      }
    });

    net.onMessage((msg) => {
      if (msg.type === 'emote:show') {
        const { photoId, caption, sender } = msg.payload || {};
        const src = photoId ? photos.getById(photoId, 'medium') : photos.getRandom('medium').src;
        this.spawn(src, `${sender || 'Người ấy'}: ${caption || '🐰'}`);
      }
    });
  }

  renderTray() {
    this.trayEl.innerHTML = '';
    this.presets.forEach((item) => {
      const btn = document.createElement('button');
      btn.className = 'emote-item';
      btn.innerHTML = `
        <img src="${item.src}" alt="${item.label}" loading="lazy" />
        <span>${item.label}</span>
      `;
      btn.addEventListener('click', () => {
        this.triggerPreset(item);
        this.trayEl.classList.add('hidden');
      });
      this.trayEl.appendChild(btn);
    });
  }

  triggerPreset(item) {
    let photoId = item.photoId;
    let src = photos.getById(photoId, 'medium');
    let caption = item.label;
    if (item.random) {
      const rand = photos.getRandom('medium');
      photoId = rand.id;
      src = rand.src;
      const funLines = [
        'Nhìn mặt Ngọc nè! 🐰',
        'Ngọc dễ thương hong? 💖',
        'Tập trung chơi nha! 👀',
        'Bé Ngọc cổ vũ nè! 🥕',
        'Hihi mắc cười quá 😆',
      ];
      caption = funLines[Math.floor(Math.random() * funLines.length)];
    }
    this.sendCustom(photoId, src, caption);
  }

  sendCustom(photoId, src, caption) {
    this.spawn(src, caption);
    if (net.isConnected()) {
      net.send('emote:show', {
        photoId,
        caption,
        sender: net.playerName,
      });
    }
  }

  spawn(src, caption) {
    sound.emote();
    const el = document.createElement('div');
    el.className = 'flying-emote';
    const leftPct = 14 + Math.random() * 64;
    el.style.left = `${leftPct}%`;
    el.innerHTML = `
      <img src="${src}" alt="Bé Ngọc" />
      <div class="emote-caption">${caption}</div>
    `;
    this.stageEl.appendChild(el);
    setTimeout(() => el.remove(), 2900);
  }
}

export const emotes = new EmoteController();
