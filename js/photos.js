// Manages Ngọc's real photos from assets/photos/manifest.json with graceful SVG fallback

const FALLBACK_BUNNY_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160">
  <rect width="160" height="160" fill="#ffeef5"/>
  <ellipse cx="56" cy="48" rx="15" ry="38" transform="rotate(-10 56 48)" fill="#fff" stroke="#f0c8d8" stroke-width="4"/>
  <ellipse cx="56" cy="50" rx="8" ry="26" transform="rotate(-10 56 50)" fill="#ffc5d9"/>
  <ellipse cx="104" cy="48" rx="15" ry="38" transform="rotate(10 104 48)" fill="#fff" stroke="#f0c8d8" stroke-width="4"/>
  <ellipse cx="104" cy="50" rx="8" ry="26" transform="rotate(10 104 50)" fill="#ffc5d9"/>
  <circle cx="80" cy="96" r="44" fill="#fff" stroke="#f0c8d8" stroke-width="4"/>
  <circle cx="64" cy="92" r="5" fill="#4a373b"/>
  <circle cx="96" cy="92" r="5" fill="#4a373b"/>
  <ellipse cx="54" cy="102" rx="7" ry="4" fill="#ffb3cb"/>
  <ellipse cx="106" cy="102" rx="7" ry="4" fill="#ffb3cb"/>
  <ellipse cx="80" cy="101" rx="5" ry="3.5" fill="#ff89ad"/>
  <path d="M73 109 Q80 116 87 109" fill="none" stroke="#4a373b" stroke-width="3" stroke-linecap="round"/>
</svg>
`)}`;

class PhotoLibrary {
  constructor() {
    this.bunnyName = 'Ngọc';
    this.photos = [];
    this.daiPhotos = [];
    this.loaded = false;
    this.imageCache = new Map();
    this.readyQueue = [];   // Pre-decoded medium photos ready for 0ms instant switching!
    this.readyHistory = []; // Already-decoded fallback pool when mashing super fast
    this._inFlight = 0;
  }

  async init() {
    if (this.loaded) return this.photos;
    try {
      const res = await fetch('assets/photos/manifest.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error('Manifest not found');
      const data = await res.json();
      this.bunnyName = data.bunnyName || 'Ngọc';
      this.photos = Array.isArray(data.photos) ? data.photos : [];
    } catch (err) {
      console.warn('Could not load photo manifest, using fallback:', err);
      this.photos = [];
    }
    try {
      const resDai = await fetch('assets/dai/manifest.json', { cache: 'no-cache' });
      if (resDai.ok) {
        const dataDai = await resDai.json();
        this.daiPhotos = Array.isArray(dataDai.photos) ? dataDai.photos : [];
      }
    } catch {
      this.daiPhotos = [];
    }
    this.loaded = true;
    this.warmUpQueue(12);
    return this.photos;
  }

  warmUpQueue(target = 12) {
    if (this.photos.length === 0) return;
    while (this.readyQueue.length + this._inFlight < target) {
      this._prefetchOne();
    }
  }

  _prefetchOne() {
    if (this.photos.length === 0) return;
    const item = this.getRandom('medium');
    if (this.imageCache.has(item.src)) {
      // Already decoded in browser cache -> push straight into readyQueue
      this.readyQueue.push(item);
      return;
    }
    this._inFlight++;
    const img = new Image();
    img.decoding = 'async';
    const done = (ok) => {
      this._inFlight = Math.max(0, this._inFlight - 1);
      if (ok) {
        this.imageCache.set(item.src, img);
        this.readyQueue.push(item);
        if (this.readyHistory.length < 40) this.readyHistory.push(item);
      }
    };
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(() => done(true)).catch(() => done(true));
      } else {
        done(true);
      }
    };
    img.onerror = () => done(false);
    img.src = item.src;
  }

  // Returns an ALREADY-DECODED random photo of Ngọc for 0ms lag-free mascot petting & album browsing!
  getInstantRandom(excludeId = null) {
    let picked = null;
    while (this.readyQueue.length > 0) {
      const cand = this.readyQueue.shift();
      if (!excludeId || cand.id !== excludeId || this.readyQueue.length === 0) {
        picked = cand;
        break;
      }
    }
    // Refill background preload queue immediately
    this.warmUpQueue(12);

    if (picked) {
      if (!this.readyHistory.some((p) => p.id === picked.id) && this.readyHistory.length < 40) {
        this.readyHistory.push(picked);
      }
      return picked;
    }

    // If user mashed faster than 12 clicks in <0.5s, serve instantly from already-decoded history!
    if (this.readyHistory.length > 1) {
      const candidates = this.readyHistory.filter((p) => p.id !== excludeId);
      const pool = candidates.length > 0 ? candidates : this.readyHistory;
      return pool[Math.floor(Math.random() * pool.length)];
    }

    return this.getRandom('medium');
  }

  getDaiRandom(size = 'medium') {
    if (!this.daiPhotos || this.daiPhotos.length === 0) return null;
    const p = this.daiPhotos[Math.floor(Math.random() * this.daiPhotos.length)];
    return {
      id: p.id,
      src: size === 'thumb' ? p.thumb : p.medium,
    };
  }

  count() {
    return this.photos.length;
  }

  getById(id, size = 'medium') {
    const found = this.photos.find((p) => p.id === id);
    if (!found) return this.getRandom(size).src;
    return size === 'thumb' ? found.thumb : found.medium;
  }

  getRandom(size = 'medium') {
    if (this.photos.length === 0) {
      return { id: 'fallback', src: FALLBACK_BUNNY_SVG };
    }
    const p = this.photos[Math.floor(Math.random() * this.photos.length)];
    return {
      id: p.id,
      src: size === 'thumb' ? p.thumb : p.medium,
      thumb: p.thumb,
      medium: p.medium,
    };
  }

  sampleDistinct(n, size = 'thumb', seedRng = Math.random) {
    if (this.photos.length === 0) {
      return Array.from({ length: n }, (_, i) => ({
        id: `fallback_${i}`,
        src: FALLBACK_BUNNY_SVG,
      }));
    }
    const pool = [...this.photos];
    // Fisher-Yates shuffle with optional deterministic RNG
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(seedRng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const picked = [];
    for (let i = 0; i < n; i++) {
      const p = pool[i % pool.length];
      picked.push({
        id: p.id,
        src: size === 'thumb' ? p.thumb : p.medium,
        thumb: p.thumb,
        medium: p.medium,
      });
    }
    return picked;
  }

  loadImageElement(src) {
    if (this.imageCache.has(src)) {
      return Promise.resolve(this.imageCache.get(src));
    }
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        this.imageCache.set(src, img);
        resolve(img);
      };
      img.onerror = () => {
        const fb = new Image();
        fb.src = FALLBACK_BUNNY_SVG;
        resolve(fb);
      };
      img.src = src;
    });
  }

  fallbackSrc() {
    return FALLBACK_BUNNY_SVG;
  }
}

export const photos = new PhotoLibrary();
