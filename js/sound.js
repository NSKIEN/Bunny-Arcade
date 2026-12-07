// Cute zero-dependency Web Audio synthesizer (iOS Safari & mobile friendly)
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('ngoc_muted') === '1';
    this._setupUnlock();
  }

  _setupUnlock() {
    const unlock = () => {
      this._ensureCtx();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  _ensureCtx() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem('ngoc_muted', this.muted ? '1' : '0');
    if (!this.muted) this.pop();
    return this.muted;
  }

  _tone(freq, endFreq, dur, type = 'sine', vol = 0.16, delay = 0) {
    if (this.muted) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  pop() {
    this._tone(420, 740, 0.09, 'sine', 0.15);
  }

  boing() {
    this._tone(260, 580, 0.16, 'triangle', 0.18);
    this._tone(580, 460, 0.1, 'sine', 0.12, 0.1);
  }

  munch() {
    this._tone(320, 210, 0.06, 'triangle', 0.14);
    this._tone(460, 620, 0.07, 'sine', 0.12, 0.05);
  }

  match(combo = 1) {
    const base = 440 + Math.min(combo, 8) * 45;
    this._tone(base, base * 1.25, 0.11, 'sine', 0.16);
    this._tone(base * 1.25, base * 1.5, 0.14, 'triangle', 0.14, 0.08);
  }

  wrong() {
    this._tone(230, 150, 0.16, 'sawtooth', 0.1);
  }

  warn() {
    this._tone(680, 760, 0.09, 'triangle', 0.13);
    this._tone(680, 760, 0.09, 'triangle', 0.13, 0.12);
  }

  caught() {
    this._tone(420, 140, 0.28, 'sawtooth', 0.16);
    this._tone(220, 110, 0.3, 'square', 0.1, 0.12);
  }

  splash() {
    this._tone(520, 190, 0.18, 'sine', 0.16);
    this._tone(340, 620, 0.12, 'triangle', 0.11, 0.08);
  }

  rescue() {
    this._tone(523, 659, 0.12, 'sine', 0.16, 0);
    this._tone(659, 784, 0.12, 'sine', 0.16, 0.09);
    this._tone(784, 1046, 0.22, 'triangle', 0.18, 0.18);
  }

  win() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => {
      this._tone(n, n * 1.02, 0.18, 'triangle', 0.16, i * 0.09);
    });
  }

  emote() {
    this._tone(500, 880, 0.12, 'sine', 0.14);
  }
}

export const sound = new SoundEngine();
