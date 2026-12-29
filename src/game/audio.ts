import { SoundEvent } from './types';

class AudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  muted = false;

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.buildNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 0.4;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  private vary(freq: number, spread = 0.08): number {
    return freq * (1 + (Math.random() * 2 - 1) * spread);
  }

  private tone(
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    gainVal: number,
    delay = 0,
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, startFreq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + Math.min(0.012, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  private noise(duration: number, filterFreq: number, q: number, gainVal: number): void {
    if (this.muted || !this.ctx || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(q, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  play(event: SoundEvent): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    switch (event) {
      case 'jump':
        this.tone('triangle', this.vary(210), this.vary(480), 0.14, 0.12);
        this.noise(0.08, 1200, 1.2, 0.05);
        break;
      case 'wallJump':
        this.tone('triangle', this.vary(290), this.vary(640), 0.13, 0.14);
        this.noise(0.09, 1800, 2.0, 0.07);
        break;
      case 'land':
        this.tone('sine', this.vary(130), 55, 0.08, 0.09);
        this.noise(0.06, 480, 1.0, 0.05);
        break;
      case 'step':
        this.noise(0.035, this.vary(900, 0.12), 2.2, 0.028);
        break;
      case 'dash':
        this.noise(0.16, 2200, 1.5, 0.11);
        this.tone('sawtooth', this.vary(420), 120, 0.16, 0.06);
        break;
      case 'slash1':
        this.noise(0.11, this.vary(2400), 1.8, 0.1);
        this.tone('triangle', this.vary(520), 180, 0.1, 0.07);
        break;
      case 'slash2':
        this.noise(0.12, this.vary(2900), 1.9, 0.11);
        this.tone('triangle', this.vary(640), 210, 0.11, 0.08);
        break;
      case 'slash3':
        this.noise(0.18, this.vary(1900), 1.4, 0.14);
        this.tone('sawtooth', this.vary(380), 95, 0.18, 0.1);
        break;
      case 'plunge':
        this.tone('sawtooth', 480, 110, 0.2, 0.08);
        this.noise(0.18, 1600, 1.2, 0.08);
        break;
      case 'hit':
        this.tone('square', this.vary(190), 65, 0.09, 0.09);
        this.noise(0.07, 1100, 1.4, 0.09);
        break;
      case 'shieldBlock':
        this.tone('square', this.vary(920), 640, 0.09, 0.07);
        this.tone('triangle', this.vary(1450), 980, 0.12, 0.06);
        break;
      case 'shieldBreak':
        this.tone('sawtooth', 780, 160, 0.28, 0.12);
        this.noise(0.24, 2400, 1.0, 0.14);
        break;
      case 'deflect':
        this.tone('sine', 1240, 1860, 0.16, 0.14);
        this.tone('triangle', 880, 1480, 0.22, 0.09, 0.03);
        break;
      case 'ko':
        this.tone('sawtooth', this.vary(240), 48, 0.26, 0.13);
        this.noise(0.22, 720, 0.9, 0.13);
        break;
      case 'hurt':
        this.tone('sawtooth', 180, 62, 0.22, 0.15);
        this.noise(0.14, 520, 1.1, 0.12);
        break;
      case 'fire':
        this.tone('triangle', this.vary(820), 280, 0.11, 0.09);
        break;
      case 'scatterFire':
        this.noise(0.18, 950, 0.8, 0.16);
        this.tone('sawtooth', this.vary(220), 55, 0.16, 0.14);
        break;
      case 'railFire':
        this.tone('sawtooth', 1420, 140, 0.28, 0.14);
        this.tone('sine', 960, 220, 0.32, 0.12, 0.02);
        this.noise(0.22, 2600, 1.1, 0.11);
        break;
      case 'empThrow':
        this.tone('triangle', this.vary(320), 560, 0.11, 0.09);
        break;
      case 'empBlast':
        this.tone('sine', 540, 48, 0.38, 0.18);
        this.noise(0.32, 1800, 0.9, 0.14);
        this.tone('triangle', 1200, 320, 0.22, 0.08, 0.04);
        break;
      case 'weaponPickup':
        this.tone('triangle', 587, 784, 0.1, 0.11, 0);
        this.tone('triangle', 784, 1046, 0.16, 0.11, 0.08);
        break;
      case 'weaponSwitch':
        this.tone('square', 640, 840, 0.05, 0.05);
        break;
      case 'emptyClick':
        this.noise(0.03, 2800, 3.0, 0.05);
        this.tone('square', 190, 120, 0.04, 0.04);
        break;
      case 'enemyFire':
        this.tone('sawtooth', this.vary(520), 170, 0.12, 0.07);
        break;
      case 'telegraph':
        this.tone('sine', 420, 920, 0.22, 0.06);
        break;
      case 'shard':
        this.tone('sine', this.vary(880), 1320, 0.11, 0.09);
        this.tone('triangle', this.vary(1320), 1760, 0.12, 0.06, 0.05);
        break;
      case 'checkpoint':
        this.tone('triangle', 523, 659, 0.14, 0.1);
        this.tone('triangle', 659, 784, 0.16, 0.1, 0.09);
        this.tone('sine', 1046, 1046, 0.26, 0.09, 0.18);
        break;
      case 'stomp':
        this.tone('triangle', 170, 420, 0.12, 0.12);
        this.noise(0.08, 900, 1.5, 0.08);
        break;
      case 'bossSlam':
        this.tone('sawtooth', 120, 38, 0.3, 0.18);
        this.noise(0.28, 320, 0.8, 0.16);
        break;
      case 'stageClear':
      case 'victory':
        this.tone('triangle', 523, 523, 0.14, 0.11, 0);
        this.tone('triangle', 659, 659, 0.14, 0.11, 0.11);
        this.tone('triangle', 784, 784, 0.16, 0.11, 0.22);
        this.tone('sine', 1046, 1046, 0.42, 0.12, 0.34);
        break;
      case 'gameOver':
        this.tone('sawtooth', 330, 260, 0.22, 0.1, 0);
        this.tone('sawtooth', 240, 110, 0.45, 0.12, 0.18);
        break;
    }
  }
}

export const audioEngine = new AudioEngine();
