import { audioEngine } from './audio';
import { GameRenderer } from './renderer';
import { GameSimulation } from './simulation';
import { HudSnapshot, InputState } from './types';

const BEST_SCORE_KEY = 'neon_stride_best_score_v1';
const UNLOCKED_KEY = 'neon_stride_unlocked_stage_v1';

export class GameEngine {
  readonly sim: GameSimulation;
  private readonly renderer: GameRenderer;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private lastTs = 0;
  private width = 1280;
  private height = 720;
  private resizeObserver: ResizeObserver | null = null;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private lastHudPush = 0;
  private lastPhase = '';

  // Keyboard & touch unified input state
  private keys = new Set<string>();
  private touchHeld = {
    left: false,
    right: false,
    down: false,
    jump: false,
  };
  private queued = {
    jump: false,
    attack: false,
    dash: false,
    fire: false,
    switchWeapon: false,
    pause: false,
  };

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.onHudUpdate = onHudUpdate;

    const savedBest = this.loadBestScore();
    this.sim = new GameSimulation(
      {
        onSound: (ev) => audioEngine.play(ev),
      },
      savedBest,
    );
    this.renderer = new GameRenderer();

    this.handleResize = this.handleResize.bind(this);
    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleKeyUp = this.handleKeyUp.bind(this);
    this.handleBlur = this.handleBlur.bind(this);
    this.handleVisibility = this.handleVisibility.bind(this);
    this.loop = this.loop.bind(this);
  }

  private loadBestScore(): number {
    try {
      const raw = localStorage.getItem(BEST_SCORE_KEY);
      return raw ? Math.max(0, parseInt(raw, 10) || 0) : 0;
    } catch {
      return 0;
    }
  }

  private saveProgress(): void {
    try {
      localStorage.setItem(BEST_SCORE_KEY, String(Math.round(this.sim.bestScore)));
      const prev = parseInt(localStorage.getItem(UNLOCKED_KEY) || '0', 10) || 0;
      const unlocked = Math.max(prev, this.sim.stageIndex + (this.sim.phase === 'stage_clear' ? 1 : 0));
      localStorage.setItem(UNLOCKED_KEY, String(Math.min(2, unlocked)));
    } catch {
      // Ignore storage quota errors
    }
  }

  mount(container: HTMLElement): void {
    this.resizeObserver = new ResizeObserver(this.handleResize);
    this.resizeObserver.observe(container);
    this.handleResize();

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibility);

    this.syncBodyState();
    this.pushHud(true);

    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  unmount(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibility);
  }

  private handleResize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = w;
    this.height = h;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private handleBlur(): void {
    this.keys.clear();
    this.touchHeld.left = false;
    this.touchHeld.right = false;
    this.touchHeld.down = false;
    this.touchHeld.jump = false;
  }

  private handleVisibility(): void {
    if (document.hidden) {
      this.handleBlur();
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    audioEngine.unlock();

    if (code === 'KeyM' && !e.repeat) {
      this.toggleMute();
      return;
    }

    if (this.sim.phase === 'title') {
      if ((code === 'Enter' || code === 'Space') && !e.repeat) {
        this.startGame(0);
      }
      return;
    }

    if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
      if (this.sim.phase === 'playing' || this.sim.phase === 'paused') {
        this.queued.pause = true;
      }
      return;
    }

    if (code === 'KeyR' && !e.repeat && (this.sim.phase === 'playing' || this.sim.phase === 'paused')) {
      this.restartStage();
      return;
    }

    if (!e.repeat) {
      if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
        this.queued.jump = true;
      }
      if (code === 'KeyJ' || code === 'KeyX' || code === 'KeyF') {
        this.queued.attack = true;
      }
      if (code === 'KeyL' || code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyZ') {
        this.queued.dash = true;
      }
      if (code === 'KeyK' || code === 'KeyC' || code === 'KeyE') {
        this.queued.fire = true;
      }
      if (code === 'KeyQ' || code === 'Tab') {
        e.preventDefault();
        this.queued.switchWeapon = true;
      }
    }

    this.keys.add(code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  // Public actions wired to React HUD & Touch Controls
  startGame(stageIndex = 0): void {
    audioEngine.unlock();
    this.clearInputs();
    this.sim.startGame(stageIndex);
    this.syncBodyState();
    this.pushHud(true);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  restartStage(): void {
    audioEngine.unlock();
    this.clearInputs();
    this.sim.restartStage();
    this.syncBodyState();
    this.pushHud(true);
  }

  nextStage(): void {
    audioEngine.unlock();
    this.clearInputs();
    this.sim.nextStage();
    this.syncBodyState();
    this.pushHud(true);
  }

  togglePause(): void {
    audioEngine.unlock();
    this.clearInputs();
    this.sim.togglePause();
    this.syncBodyState();
    this.pushHud(true);
  }

  returnToTitle(): void {
    this.clearInputs();
    this.sim.returnToTitle();
    this.syncBodyState();
    this.pushHud(true);
  }

  toggleMute(): void {
    audioEngine.unlock();
    audioEngine.muted = !audioEngine.muted;
    this.sim.muted = audioEngine.muted;
    this.pushHud(true);
  }

  triggerPointerAttack(): void {
    if (this.sim.phase !== 'playing') return;
    audioEngine.unlock();
    this.queued.attack = true;
  }

  // Smooth Touch Input Bridge
  setTouchMove(left: boolean, right: boolean, down: boolean): void {
    audioEngine.unlock();
    this.touchHeld.left = left;
    this.touchHeld.right = right;
    this.touchHeld.down = down;
  }

  setTouchJump(held: boolean): void {
    audioEngine.unlock();
    if (held && !this.touchHeld.jump) {
      this.queued.jump = true;
    }
    this.touchHeld.jump = held;
  }

  triggerTouchAttack(): void {
    audioEngine.unlock();
    this.queued.attack = true;
  }

  triggerTouchDash(): void {
    audioEngine.unlock();
    this.queued.dash = true;
  }

  triggerTouchFire(): void {
    audioEngine.unlock();
    this.queued.fire = true;
  }

  triggerSwitchWeapon(): void {
    audioEngine.unlock();
    this.queued.switchWeapon = true;
  }

  private clearInputs(): void {
    this.keys.clear();
    this.touchHeld.left = false;
    this.touchHeld.right = false;
    this.touchHeld.down = false;
    this.touchHeld.jump = false;
    this.queued.jump = false;
    this.queued.attack = false;
    this.queued.dash = false;
    this.queued.fire = false;
    this.queued.switchWeapon = false;
    this.queued.pause = false;
  }

  private readInput(): InputState {
    const input: InputState = {
      left: this.keys.has('ArrowLeft') || this.keys.has('KeyA') || this.touchHeld.left,
      right: this.keys.has('ArrowRight') || this.keys.has('KeyD') || this.touchHeld.right,
      down: this.keys.has('ArrowDown') || this.keys.has('KeyS') || this.touchHeld.down,
      up: this.keys.has('ArrowUp') || this.keys.has('KeyW'),
      jumpHeld:
        this.keys.has('Space') ||
        this.keys.has('ArrowUp') ||
        this.keys.has('KeyW') ||
        this.touchHeld.jump,
      jumpPressed: this.queued.jump,
      attackPressed: this.queued.attack,
      dashPressed: this.queued.dash,
      firePressed: this.queued.fire,
      switchWeaponPressed: this.queued.switchWeapon,
      pausePressed: this.queued.pause,
    };
    this.queued.jump = false;
    this.queued.attack = false;
    this.queued.dash = false;
    this.queued.fire = false;
    this.queued.switchWeapon = false;
    this.queued.pause = false;
    return input;
  }

  private syncBodyState(): void {
    const p = this.sim.phase;
    const mapped =
      p === 'title' ? 'title' : p === 'playing' ? 'playing' : p === 'paused' ? 'paused' : 'gameover';
    document.body.dataset.state = mapped;
  }

  private pushHud(force = false): void {
    const now = performance.now();
    if (!force && this.sim.phase === this.lastPhase && now - this.lastHudPush < 75) return;
    this.lastHudPush = now;
    if (this.sim.phase !== this.lastPhase) {
      this.lastPhase = this.sim.phase;
      this.syncBodyState();
      if (
        this.sim.phase === 'stage_clear' ||
        this.sim.phase === 'victory' ||
        this.sim.phase === 'gameover'
      ) {
        this.saveProgress();
      }
    }
    this.onHudUpdate(this.sim.getHudSnapshot());
  }

  private loop(ts: number): void {
    const rawDt = Math.min((ts - this.lastTs) / 1000, 0.05);
    this.lastTs = ts;

    const input = this.readInput();
    this.sim.update(rawDt, input);
    this.renderer.render(this.ctx, this.sim, this.width, this.height, rawDt);
    this.pushHud(false);

    this.rafId = requestAnimationFrame(this.loop);
  }
}
