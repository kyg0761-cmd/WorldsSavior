/**
 * Lightweight offline Web Audio retro RPG sound synthesizer.
 */
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, endFreq, dur, type = 'square', gainVal = 0.08, delay = 0) {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    }
    gain.gain.setValueAtTime(gainVal, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.01);
  }

  play(name) {
    if (this.muted) return;
    this.unlock();
    switch (name) {
      case 'swing':
        this.tone(360, 140, 0.09, 'triangle', 0.08);
        break;
      case 'bow':
        this.tone(580, 220, 0.08, 'sine', 0.07);
        break;
      case 'magic':
        this.tone(420, 880, 0.14, 'sine', 0.08);
        this.tone(620, 1020, 0.12, 'triangle', 0.05, 0.04);
        break;
      case 'hit':
        this.tone(180, 70, 0.08, 'sawtooth', 0.08);
        break;
      case 'crit':
        this.tone(240, 600, 0.07, 'square', 0.09);
        this.tone(600, 920, 0.09, 'triangle', 0.08, 0.05);
        break;
      case 'miss':
        this.tone(440, 320, 0.07, 'sine', 0.04);
        break;
      case 'dodge':
        this.tone(260, 520, 0.11, 'sine', 0.07);
        break;
      case 'hurt':
        this.tone(150, 65, 0.14, 'sawtooth', 0.11);
        break;
      case 'kill':
        this.tone(320, 480, 0.08, 'square', 0.06);
        this.tone(480, 640, 0.1, 'square', 0.06, 0.07);
        break;
      case 'coin':
        this.tone(880, 1320, 0.09, 'sine', 0.07);
        break;
      case 'potion':
        this.tone(400, 740, 0.16, 'sine', 0.08);
        this.tone(550, 960, 0.14, 'triangle', 0.06, 0.08);
        break;
      case 'chest':
        this.tone(523, 659, 0.1, 'triangle', 0.09);
        this.tone(659, 784, 0.1, 'triangle', 0.09, 0.09);
        this.tone(784, 1046, 0.18, 'triangle', 0.09, 0.18);
        break;
      case 'levelUp':
        this.tone(440, 554, 0.11, 'square', 0.07);
        this.tone(554, 659, 0.11, 'square', 0.07, 0.1);
        this.tone(659, 880, 0.22, 'square', 0.08, 0.2);
        break;
      case 'perk':
        this.tone(520, 1040, 0.18, 'triangle', 0.08);
        break;
      case 'bossAlert':
        this.tone(160, 110, 0.28, 'sawtooth', 0.11);
        this.tone(130, 80, 0.35, 'sawtooth', 0.11, 0.22);
        break;
      case 'victory':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, f, 0.18, 'triangle', 0.09, i * 0.12));
        break;
      case 'gameOver':
        [330, 294, 247, 196].forEach((f, i) => this.tone(f, f * 0.92, 0.22, 'sawtooth', 0.08, i * 0.16));
        break;
    }
  }
}
