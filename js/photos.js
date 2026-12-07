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
    return this.photos;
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
