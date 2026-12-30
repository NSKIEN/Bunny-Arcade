// Manages Ngọc's real video clips from assets/videos/manifest.json
// Uses a Fisher-Yates shuffle bag so random playback never repeats until the full cycle completes.

class VideoLibrary {
  constructor() {
    this.bunnyName = 'Ngọc';
    this.videos = [];
    this.loaded = false;
    this.bag = [];
  }

  async init() {
    if (this.loaded) return this.videos;
    try {
      const res = await fetch('assets/videos/manifest.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error('Video manifest not found');
      const data = await res.json();
      this.bunnyName = data.bunnyName || 'Ngọc';
      this.videos = Array.isArray(data.videos) ? data.videos : [];
    } catch (err) {
      console.warn('Could not load video manifest:', err);
      this.videos = [];
    }
    this.loaded = true;
    this._refillBag();
    return this.videos;
  }

  count() {
    return this.videos.length;
  }

  _refillBag(excludeId = null) {
    if (this.videos.length === 0) {
      this.bag = [];
      return;
    }
    const pool = [...this.videos];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    // Avoid immediate back-to-back repeat across bag boundary
    if (excludeId && pool.length > 1 && pool[0].id === excludeId) {
      const swapIdx = 1 + Math.floor(Math.random() * (pool.length - 1));
      [pool[0], pool[swapIdx]] = [pool[swapIdx], pool[0]];
    }
    this.bag = pool;
  }

  getNextRandom(excludeId = null) {
    if (this.videos.length === 0) return null;
    if (this.bag.length === 0) {
      this._refillBag(excludeId);
    }
    let picked = this.bag.shift();
    if (excludeId && picked.id === excludeId && this.videos.length > 1) {
      if (this.bag.length === 0) this._refillBag(excludeId);
      const next = this.bag.shift();
      this.bag.push(picked);
      picked = next;
    }
    return picked;
  }

  getById(id) {
    if (!id || this.videos.length === 0) return null;
    return this.videos.find((v) => v.id === id) || null;
  }

  getIndex(id) {
    if (!id) return -1;
    return this.videos.findIndex((v) => v.id === id);
  }

  formatDuration(seconds) {
    const total = Math.max(0, Math.round(Number(seconds) || 0));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }
}

export const videos = new VideoLibrary();
