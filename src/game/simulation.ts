import { LEVELS } from './levels';
import {
  Afterimage,
  BeamVisual,
  CheckpointState,
  EmpBlastVisual,
  EnemyEntity,
  FloatingText,
  GamePhase,
  GrenadeProjectile,
  HudSnapshot,
  InputState,
  LevelDef,
  MovingPlatformState,
  PHYSICS,
  Particle,
  PlayerState,
  Projectile,
  ShardState,
  SimCallbacks,
  SlashVisual,
  SoundEvent,
  WEAPON_SPECS,
  WeaponKind,
  WeaponPickupState,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function approach(current: number, target: number, maxDelta: number): number {
  if (current < target) return Math.min(current + maxDelta, target);
  if (current > target) return Math.max(current - maxDelta, target);
  return target;
}

function aabbOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const EMPTY_INPUT: InputState = {
  left: false,
  right: false,
  down: false,
  up: false,
  jumpHeld: false,
  jumpPressed: false,
  attackPressed: false,
  dashPressed: false,
  firePressed: false,
  switchWeaponPressed: false,
  pausePressed: false,
};

const COMBO_SPECS = {
  1: { windup: 0.04, active: 0.095, recovery: 0.1, damage: 2, w: 66, h: 46, knockX: 230, knockY: -120, hitstop: 0.032, shake: 0.22, breaksShield: false },
  2: { windup: 0.04, active: 0.1, recovery: 0.11, damage: 2, w: 72, h: 52, knockX: 265, knockY: -155, hitstop: 0.038, shake: 0.28, breaksShield: false },
  3: { windup: 0.068, active: 0.125, recovery: 0.155, damage: 4, w: 88, h: 60, knockX: 410, knockY: -230, hitstop: 0.062, shake: 0.48, breaksShield: true },
} as const;

export function getAttackHitbox(player: PlayerState): Rect | null {
  if (player.attackPhase !== 'active' && !player.isPlunging) return null;
  if (player.isPlunging) {
    return { x: player.x - 12, y: player.y + player.h - 16, w: player.w + 24, h: 28 };
  }
  const step = player.comboStep === 0 ? 1 : player.comboStep;
  const spec = COMBO_SPECS[step];
  const x = player.facing === 1 ? player.x + player.w - 10 : player.x - spec.w + 10;
  const y = player.y + (player.h - spec.h) * 0.5 - 2;
  return { x, y, w: spec.w, h: spec.h };
}

function createEnemy(spawn: LevelDef['enemies'][number]): EnemyEntity {
  let w = 32;
  let h = 48;
  let hp = 4;
  let hasShield = false;

  switch (spawn.kind) {
    case 'striker':
      w = 30;
      h = 48;
      hp = 4;
      break;
    case 'drone':
      w = 36;
      h = 26;
      hp = 4;
      break;
    case 'heavy':
      w = 38;
      h = 56;
      hp = 8;
      hasShield = true;
      break;
    case 'turret':
      w = 36;
      h = 44;
      hp = 5;
      break;
    case 'warden':
      w = 78;
      h = 92;
      hp = 38;
      break;
  }

  return {
    id: spawn.id,
    kind: spawn.kind,
    x: spawn.x,
    y: spawn.y,
    w,
    h,
    vx: 0,
    vy: 0,
    baseX: spawn.x,
    baseY: spawn.y,
    patrolMinX: spawn.patrolMinX ?? spawn.x - 100,
    patrolMaxX: spawn.patrolMaxX ?? spawn.x + 100,
    facing: spawn.facing ?? -1,
    hp,
    maxHp: hp,
    state: 'patrol',
    stateTimer: 0,
    attackCooldown: 0.7 + (spawn.x % 7) * 0.12,
    hitFlash: 0,
    koTimer: 0,
    aimAngle: Math.PI,
    hasShield,
    shieldBroken: false,
    attackPhase: 0,
    hasToken: false,
    hitByAttackId: -1,
    bobPhase: (spawn.x * 0.03) % (Math.PI * 2),
  };
}

function createScarf(x: number, y: number) {
  return Array.from({ length: 7 }, (_, i) => ({ x: x - i * 6, y }));
}

export class GameSimulation {
  phase: GamePhase = 'title';
  stageIndex = 0;
  level: LevelDef = LEVELS[0];
  player: PlayerState;
  movingPlatforms: MovingPlatformState[] = [];
  enemies: EnemyEntity[] = [];
  shards: ShardState[] = [];
  weaponPickups: WeaponPickupState[] = [];
  checkpoints: CheckpointState[] = [];
  projectiles: Projectile[] = [];
  grenades: GrenadeProjectile[] = [];
  beams: BeamVisual[] = [];
  empBlasts: EmpBlastVisual[] = [];
  particles: Particle[] = [];
  floatingTexts: FloatingText[] = [];
  afterimages: Afterimage[] = [];
  slashVisuals: SlashVisual[] = [];

  score = 0;
  bestScore = 0;
  combo = 0;
  comboTimer = 0;
  kills = 0;
  damageTaken = 0;
  elapsedTime = 0;
  worldTime = 0;
  hitstopTimer = 0;
  shakeTrauma = 0;
  shakeX = 0;
  shakeY = 0;
  cameraX = 0;
  cameraY = 0;
  bossActivated = false;
  bossDefeated = false;
  checkpointReached = false;
  muted = false;
  private accumulator = 0;
  private particleCursor = 0;
  private projectileCursor = 0;
  private textCursor = 0;
  private afterimageCursor = 0;
  private stepDistAccum = 0;
  private afterimageSpawnTimer = 0;
  private deathPending = false;
  private prevJumpHeld = false;
  private soundCb?: (event: SoundEvent) => void;
  private rngState = 1337;

  constructor(callbacks?: SimCallbacks, initialBestScore = 0) {
    this.soundCb = callbacks?.onSound;
    this.bestScore = initialBestScore;

    // Pre-allocate zero-GC ring buffers
    for (let i = 0; i < PHYSICS.PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        life: 0,
        maxLife: 1,
        color: '#22d3ee',
        gravity: 0,
        kind: 'spark',
      });
    }
    for (let i = 0; i < PHYSICS.PROJECTILE_POOL_SIZE; i++) {
      this.projectiles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 6,
        owner: 'enemy',
        damage: 1,
        life: 0,
        deflected: false,
        color: '#f43f5e',
      });
    }
    for (let i = 0; i < PHYSICS.FLOATING_TEXT_POOL_SIZE; i++) {
      this.floatingTexts.push({
        active: false,
        x: 0,
        y: 0,
        vy: -40,
        text: '',
        color: '#fbbf24',
        life: 0,
        maxLife: 0.8,
        scale: 1,
      });
    }
    for (let i = 0; i < PHYSICS.AFTERIMAGE_POOL_SIZE; i++) {
      this.afterimages.push({
        x: 0,
        y: 0,
        w: PHYSICS.PLAYER_W,
        h: PHYSICS.PLAYER_H,
        facing: 1,
        alpha: 0,
        color: '#22d3ee',
      });
    }

    this.player = this.createPlayer(LEVELS[0].spawnX, LEVELS[0].spawnY);
    this.loadStage(0, true);
  }

  private rand(): number {
    // Deterministic LCG so unit tests and particle aesthetics stay clean
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  private emit(ev: SoundEvent): void {
    this.soundCb?.(ev);
  }

  private createPlayer(x: number, y: number): PlayerState {
    return {
      x,
      y,
      w: PHYSICS.PLAYER_W,
      h: PHYSICS.PLAYER_H,
      vx: 0,
      vy: 0,
      facing: 1,
      grounded: false,
      onWall: 0,
      wallSlideTimer: 0,
      coyoteTimer: 0,
      wallCoyoteTimer: 0,
      lastWallDir: 0,
      jumpBufferTimer: 0,
      attackBufferTimer: 0,
      dashBufferTimer: 0,
      wallJumpLockTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashAirAvailable: true,
      dashDir: 1,
      hp: 6,
      maxHp: 6,
      invulnTimer: 0,
      hitFlash: 0,
      energy: 3,
      maxEnergy: 3,
      weaponInventory: [],
      equippedWeaponIndex: -1,
      fireCooldown: 0,
      comboStep: 0,
      attackPhase: 'none',
      attackTimer: 0,
      comboResetTimer: 0,
      attackId: 0,
      isPlunging: false,
      plungeRecovery: 0,
      scaleX: 1,
      scaleY: 1,
      strideDist: 0,
      scarf: createScarf(x + PHYSICS.PLAYER_W * 0.5, y + 14),
      spawnX: x,
      spawnY: y,
      deadTimer: 0,
    };
  }

  loadStage(index: number, resetRunStats = false): void {
    this.stageIndex = clamp(index, 0, LEVELS.length - 1);
    this.level = LEVELS[this.stageIndex];
    this.player = this.createPlayer(this.level.spawnX, this.level.spawnY);
    this.movingPlatforms = this.level.movingPlatforms.map((mp) => ({
      ...mp,
      dx: 0,
      dy: 0,
      t: 0,
      dir: 1,
    }));
    this.enemies = this.level.enemies.map(createEnemy);
    this.shards = this.level.shards.map((s, i) => ({
      ...s,
      collected: false,
      bobPhase: i * 0.7,
    }));
    this.weaponPickups = this.level.weaponPickups.map((wp, i) => ({
      ...wp,
      collected: false,
      respawnTimer: 0,
      bobPhase: i * 1.1,
    }));
    this.checkpoints = this.level.checkpoints.map((cp) => ({
      ...cp,
      activated: false,
    }));
    this.clearTransientPools();
    this.hitstopTimer = 0;
    this.shakeTrauma = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.accumulator = 0;
    this.bossActivated = false;
    this.bossDefeated = false;
    this.checkpointReached = false;
    this.deathPending = false;
    this.prevJumpHeld = false;
    this.cameraX = Math.max(0, this.player.x - 280);
    this.cameraY = Math.max(0, this.player.y - 420);

    if (resetRunStats) {
      this.score = 0;
      this.combo = 0;
      this.comboTimer = 0;
      this.kills = 0;
      this.damageTaken = 0;
      this.elapsedTime = 0;
    }
  }

  private clearTransientPools(): void {
    for (const p of this.projectiles) p.active = false;
    for (const pt of this.particles) pt.active = false;
    for (const ft of this.floatingTexts) ft.active = false;
    for (const ai of this.afterimages) ai.alpha = 0;
    this.slashVisuals.length = 0;
    this.grenades.length = 0;
    this.beams.length = 0;
    this.empBlasts.length = 0;
  }

  startGame(stageIndex = 0): void {
    this.loadStage(stageIndex, true);
    this.phase = 'playing';
  }

  restartStage(): void {
    this.loadStage(this.stageIndex, false);
    this.phase = 'playing';
  }

  nextStage(): void {
    if (this.stageIndex + 1 < LEVELS.length) {
      this.loadStage(this.stageIndex + 1, false);
      this.phase = 'playing';
    } else {
      this.startGame(0);
    }
  }

  togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
    }
  }

  returnToTitle(): void {
    this.loadStage(0, true);
    this.phase = 'title';
  }

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    maxLife: number,
    color: string,
    gravity = 500,
    kind: Particle['kind'] = 'spark',
  ): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.particles.length;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.color = color;
    p.gravity = gravity;
    p.kind = kind;
  }

  private spawnBurst(
    x: number,
    y: number,
    count: number,
    color: string,
    speedMin: number,
    speedMax: number,
    size = 3.5,
    life = 0.35,
    gravity = 480,
    kind: Particle['kind'] = 'spark',
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = this.rand() * Math.PI * 2;
      const spd = speedMin + this.rand() * (speedMax - speedMin);
      this.spawnParticle(
        x,
        y,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - 40,
        size * (0.7 + this.rand() * 0.6),
        life * (0.7 + this.rand() * 0.55),
        color,
        gravity,
        kind,
      );
    }
  }

  private spawnRing(x: number, y: number, color: string, size = 18): void {
    this.spawnParticle(x, y, 0, 0, size, 0.24, color, 0, 'ring');
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string, scale = 1): void {
    const ft = this.floatingTexts[this.textCursor];
    this.textCursor = (this.textCursor + 1) % this.floatingTexts.length;
    ft.active = true;
    ft.x = x;
    ft.y = y;
    ft.vy = -68;
    ft.text = text;
    ft.color = color;
    ft.life = 0.72;
    ft.maxLife = 0.72;
    ft.scale = scale;
  }

  private spawnAfterimage(color = '#22d3ee'): void {
    const ai = this.afterimages[this.afterimageCursor];
    this.afterimageCursor = (this.afterimageCursor + 1) % this.afterimages.length;
    ai.x = this.player.x;
    ai.y = this.player.y;
    ai.w = this.player.w;
    ai.h = this.player.h;
    ai.facing = this.player.facing;
    ai.alpha = 0.55;
    ai.color = color;
  }

  private spawnProjectile(
    x: number,
    y: number,
    vx: number,
    vy: number,
    owner: 'player' | 'enemy',
    damage: number,
    radius = 6,
    color = owner === 'player' ? '#22d3ee' : '#f43f5e',
  ): void {
    const pr = this.projectiles[this.projectileCursor];
    this.projectileCursor = (this.projectileCursor + 1) % this.projectiles.length;
    pr.active = true;
    pr.x = x;
    pr.y = y;
    pr.vx = vx;
    pr.vy = vy;
    pr.radius = radius;
    pr.owner = owner;
    pr.damage = damage;
    pr.life = 3.2;
    pr.deflected = false;
    pr.color = color;
  }

  private addScore(points: number, incrementCombo = false): void {
    if (incrementCombo) {
      this.combo += 1;
      this.comboTimer = PHYSICS.COMBO_DURATION;
    }
    const mult = Math.max(1, Math.min(8, 1 + Math.floor(this.combo / 2)));
    this.score += points * mult;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
    }
  }

  private triggerHitstop(duration: number, shake: number): void {
    this.hitstopTimer = Math.max(this.hitstopTimer, duration);
    this.shakeTrauma = Math.min(1, this.shakeTrauma + shake);
  }

  /**
   * Main frame advance entry point. Always clamps rawDt to <= 0.05s.
   */
  update(rawDt: number, input: InputState): void {
    const dt = Math.min(Math.max(rawDt, 0), PHYSICS.MAX_DT);
    this.worldTime += dt;

    // Update decaying camera shake & hit flashes in real dt (even during hitstop)
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.6);
    const shakePow = this.shakeTrauma * this.shakeTrauma;
    this.shakeX = (this.rand() * 2 - 1) * 11 * shakePow;
    this.shakeY = (this.rand() * 2 - 1) * 9 * shakePow;

    if (this.phase === 'title') {
      this.updateTitleAmbient(dt);
      return;
    }

    if (input.pausePressed && (this.phase === 'playing' || this.phase === 'paused')) {
      this.togglePause();
      return;
    }

    if (this.phase !== 'playing') {
      this.updateParticles(dt);
      this.updateFloatingTexts(dt);
      return;
    }

    // Visual effects tick smoothly during hitstop
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.updateAfterimages(dt);
    this.updateSlashVisuals(dt);
    this.updateBeamsAndBlasts(dt);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      // Preserve buffered edge inputs through hitstop!
      if (input.jumpPressed) this.player.jumpBufferTimer = PHYSICS.JUMP_BUFFER;
      if (input.attackPressed) this.player.attackBufferTimer = PHYSICS.ATTACK_BUFFER;
      if (input.dashPressed) this.player.dashBufferTimer = PHYSICS.DASH_BUFFER;
      return;
    }

    this.elapsedTime += dt;

    // Edge-trigger buffers
    if (input.jumpPressed) this.player.jumpBufferTimer = PHYSICS.JUMP_BUFFER;
    if (input.attackPressed) this.player.attackBufferTimer = PHYSICS.ATTACK_BUFFER;
    if (input.dashPressed) this.player.dashBufferTimer = PHYSICS.DASH_BUFFER;

    const jumpJustReleased = this.prevJumpHeld && !input.jumpHeld;
    this.prevJumpHeld = input.jumpHeld;

    this.accumulator += dt;
    let firstSub = true;
    while (this.accumulator >= PHYSICS.FIXED_STEP) {
      this.stepSimulation(
        PHYSICS.FIXED_STEP,
        input,
        firstSub && jumpJustReleased,
        firstSub && input.firePressed,
        firstSub && input.switchWeaponPressed,
      );
      this.accumulator -= PHYSICS.FIXED_STEP;
      firstSub = false;
    }
  }

  private updateTitleAmbient(dt: number): void {
    // Gentle atmospheric idling on the starting rooftop
    const p = this.player;
    p.grounded = true;
    p.y = 700 - p.h;
    p.x = 185;
    p.facing = 1;
    this.updateScarf(dt, 45 + Math.sin(this.worldTime * 2.2) * 28);
    // Ambient patrolling enemies in background
    for (const mp of this.movingPlatforms) {
      this.updateMovingPlatform(mp, dt);
    }
    this.cameraX = 24 + Math.sin(this.worldTime * 0.28) * 18;
    this.cameraY = 250 + Math.cos(this.worldTime * 0.22) * 10;
  }

  private updateMovingPlatform(mp: MovingPlatformState, dt: number): void {
    const prevX = mp.x;
    const prevY = mp.y;
    mp.t += dt * mp.speed * mp.dir;
    if (mp.t >= 1) {
      mp.t = 1;
      mp.dir = -1;
    } else if (mp.t <= 0) {
      mp.t = 0;
      mp.dir = 1;
    }
    const eased = 0.5 - 0.5 * Math.cos(mp.t * Math.PI);
    mp.x = mp.ax + (mp.bx - mp.ax) * eased;
    mp.y = mp.ay + (mp.by - mp.ay) * eased;
    mp.dx = mp.x - prevX;
    mp.dy = mp.y - prevY;
  }

  private stepSimulation(
    dt: number,
    input: InputState,
    jumpJustReleased: boolean,
    firePressed: boolean,
    switchWeaponPressed: boolean,
  ): void {
    const p = this.player;

    // Handle defeat delay beat before modal
    if (this.deathPending) {
      p.deadTimer -= dt;
      if (p.deadTimer <= 0) {
        this.deathPending = false;
        this.phase = 'gameover';
      }
      return;
    }

    // Update moving platforms
    for (const mp of this.movingPlatforms) {
      this.updateMovingPlatform(mp, dt);
    }

    // Timers
    p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    p.wallCoyoteTimer = Math.max(0, p.wallCoyoteTimer - dt);
    p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    p.attackBufferTimer = Math.max(0, p.attackBufferTimer - dt);
    p.dashBufferTimer = Math.max(0, p.dashBufferTimer - dt);
    p.wallJumpLockTimer = Math.max(0, p.wallJumpLockTimer - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt);
    p.plungeRecovery = Math.max(0, p.plungeRecovery - dt);

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.comboTimer = 0;
      }
    }

    if (p.comboResetTimer > 0) {
      p.comboResetTimer -= dt;
      if (p.comboResetTimer <= 0 && p.attackPhase === 'none') {
        p.comboStep = 0;
      }
    }

    // Smooth squash-and-stretch damping back to 1,1
    const damp = 1 - Math.exp(-16 * dt);
    p.scaleX += (1 - p.scaleX) * damp;
    p.scaleY += (1 - p.scaleY) * damp;

    // Cycle picked-up weapons/specials
    if (switchWeaponPressed) {
      this.cycleWeapon();
    }

    // Fire equipped level-found weapon / special ability (NOT an innate player skill!)
    if (firePressed && p.dashTimer <= 0 && p.fireCooldown <= 0) {
      this.fireEquippedWeapon();
    }

    // Handle buffered Dash
    if (p.dashBufferTimer > 0 && p.dashCooldown <= 0 && (p.grounded || p.dashAirAvailable)) {
      p.dashBufferTimer = 0;
      p.dashTimer = PHYSICS.DASH_DURATION;
      p.dashCooldown = PHYSICS.DASH_COOLDOWN;
      if (!p.grounded) p.dashAirAvailable = false;
      p.dashDir = input.left && !input.right ? -1 : input.right && !input.left ? 1 : p.facing;
      p.facing = p.dashDir;
      p.vx = p.dashDir * PHYSICS.DASH_SPEED;
      p.vy = 0;
      p.isPlunging = false;
      p.invulnTimer = Math.max(p.invulnTimer, PHYSICS.DASH_DURATION + 0.04);
      p.scaleX = 1.32;
      p.scaleY = 0.72;
      this.spawnBurst(p.x + p.w * 0.5, p.y + p.h * 0.5, 8, '#22d3ee', 80, 240, 3, 0.28, 0);
      this.spawnAfterimage('#22d3ee');
      this.emit('dash');
    }

    // Handle Attack Buffer & Plunge Attack
    if (p.attackBufferTimer > 0 && p.dashTimer <= 0) {
      if (!p.grounded && input.down && !p.isPlunging && p.attackPhase === 'none') {
        p.attackBufferTimer = 0;
        p.isPlunging = true;
        p.vy = PHYSICS.PLUNGE_SPEED;
        p.vx *= 0.25;
        p.scaleX = 0.72;
        p.scaleY = 1.3;
        p.attackId += 1;
        this.emit('plunge');
      } else if (p.attackPhase === 'none' || (p.attackPhase === 'recovery' && p.attackTimer <= 0.06)) {
        p.attackBufferTimer = 0;
        p.comboStep = p.comboStep === 3 ? 1 : ((p.comboStep + 1) as 1 | 2 | 3);
        const spec = COMBO_SPECS[p.comboStep];
        p.attackPhase = 'windup';
        p.attackTimer = spec.windup;
        p.comboResetTimer = 0.55;
        p.attackId += 1;
        if (input.left && !input.right) p.facing = -1;
        else if (input.right && !input.left) p.facing = 1;
        // Slight forward combat lunge for satisfying momentum
        if (p.grounded) {
          p.vx += p.facing * (p.comboStep === 3 ? 210 : 105);
        }
        this.emit(p.comboStep === 1 ? 'slash1' : p.comboStep === 2 ? 'slash2' : 'slash3');
      }
    }

    // Advance active attack state machine
    if (p.attackPhase !== 'none') {
      p.attackTimer -= dt;
      const spec = COMBO_SPECS[p.comboStep === 0 ? 1 : p.comboStep];
      if (p.attackPhase === 'windup' && p.attackTimer <= 0) {
        p.attackPhase = 'active';
        p.attackTimer = spec.active;
        const box = getAttackHitbox(p);
        if (box) {
          this.slashVisuals.push({
            x: box.x,
            y: box.y,
            w: box.w,
            h: box.h,
            facing: p.facing,
            step: (p.comboStep === 0 ? 1 : p.comboStep) as 1 | 2 | 3,
            life: 0.16,
            maxLife: 0.16,
          });
        }
      } else if (p.attackPhase === 'active' && p.attackTimer <= 0) {
        p.attackPhase = 'recovery';
        p.attackTimer = spec.recovery;
      } else if (p.attackPhase === 'recovery' && p.attackTimer <= 0) {
        p.attackPhase = 'none';
        p.attackTimer = 0;
      }
    }

    // Physics integration: Dash vs Normal
    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.vx = p.dashDir * PHYSICS.DASH_SPEED;
      p.vy = 0;
      this.afterimageSpawnTimer -= dt;
      if (this.afterimageSpawnTimer <= 0) {
        this.afterimageSpawnTimer = 0.04;
        this.spawnAfterimage('#22d3ee');
      }
      if (p.dashTimer <= 0) {
        p.vx *= 0.48;
      }
    } else if (p.isPlunging) {
      p.vy = PHYSICS.PLUNGE_SPEED;
      p.vx = approach(p.vx, 0, 1200 * dt);
      this.afterimageSpawnTimer -= dt;
      if (this.afterimageSpawnTimer <= 0) {
        this.afterimageSpawnTimer = 0.035;
        this.spawnAfterimage('#fbbf24');
      }
    } else {
      // Horizontal movement with crisp Mario-inspired acceleration & turnaround grip
      const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (p.wallJumpLockTimer <= 0 && p.plungeRecovery <= 0) {
        if (moveDir !== 0) {
          if (p.attackPhase === 'none') {
            p.facing = moveDir as 1 | -1;
          }
          const targetVx = moveDir * PHYSICS.MAX_RUN_SPEED;
          const turning = p.vx !== 0 && Math.sign(p.vx) !== moveDir;
          const accel = p.grounded
            ? turning
              ? PHYSICS.GROUND_TURN_ACCEL
              : PHYSICS.GROUND_ACCEL
            : PHYSICS.AIR_ACCEL;
          p.vx = approach(p.vx, targetVx, accel * dt);
        } else {
          const decel = p.grounded ? PHYSICS.GROUND_DECEL : PHYSICS.AIR_DECEL;
          p.vx = approach(p.vx, 0, decel * dt);
        }
      }

      // Gravity with Mario apex hang & heavier fall
      const isApex = !p.grounded && Math.abs(p.vy) < PHYSICS.APEX_THRESHOLD;
      let grav = p.vy < 0 ? PHYSICS.GRAVITY_UP : PHYSICS.GRAVITY_DOWN;
      if (isApex) grav *= PHYSICS.APEX_GRAVITY_MULT;
      p.vy += grav * dt;

      // Wall slide cap when touching a climbable/solid wall and falling
      if (!p.grounded && p.onWall !== 0 && p.vy > 0) {
        const pushingIntoWall = (p.onWall === -1 && input.left) || (p.onWall === 1 && input.right);
        const slideCap = pushingIntoWall ? PHYSICS.WALL_SLIDE_SPEED * 0.72 : PHYSICS.WALL_SLIDE_SPEED;
        if (p.vy > slideCap) {
          p.vy = slideCap;
        }
        p.wallSlideTimer += dt;
        if (p.wallSlideTimer > 0.08) {
          p.wallSlideTimer = 0;
          const wx = p.onWall === 1 ? p.x + p.w : p.x;
          this.spawnParticle(
            wx,
            p.y + p.h * 0.35,
            -p.onWall * (25 + this.rand() * 40),
            -40 - this.rand() * 50,
            2.2,
            0.22,
            '#fbbf24',
            260,
          );
        }
      } else {
        p.wallSlideTimer = 0;
      }

      if (p.vy > PHYSICS.MAX_FALL_SPEED) {
        p.vy = PHYSICS.MAX_FALL_SPEED;
      }
    }

    // Handle Jump / Wall-Jump with Coyote Time & Buffering
    if (p.jumpBufferTimer > 0 && p.dashTimer <= 0) {
      if (p.coyoteTimer > 0) {
        // Normal Jump
        p.vy = PHYSICS.JUMP_SPEED;
        p.grounded = false;
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
        p.isPlunging = false;
        p.scaleX = 0.8;
        p.scaleY = 1.24;
        this.spawnBurst(p.x + p.w * 0.5, p.y + p.h, 6, '#94a3b8', 35, 110, 3, 0.25, 120, 'dust');
        this.emit('jump');
      } else if (p.wallCoyoteTimer > 0 && p.lastWallDir !== 0) {
        // Crisp Wall Jump!
        const kickDir = (-p.lastWallDir) as 1 | -1;
        p.vx = kickDir * PHYSICS.WALL_JUMP_VX;
        p.vy = PHYSICS.WALL_JUMP_VY;
        p.facing = kickDir;
        p.wallJumpLockTimer = PHYSICS.WALL_JUMP_LOCK;
        p.wallCoyoteTimer = 0;
        p.onWall = 0;
        p.jumpBufferTimer = 0;
        p.dashAirAvailable = true;
        p.isPlunging = false;
        p.scaleX = 0.78;
        p.scaleY = 1.26;
        const wx = kickDir === 1 ? p.x : p.x + p.w;
        this.spawnBurst(wx, p.y + p.h * 0.5, 9, '#fbbf24', 80, 220, 3, 0.3, 280);
        this.spawnRing(wx, p.y + p.h * 0.5, '#22d3ee', 20);
        this.emit('wallJump');
      }
    }

    // Variable jump height cut on early release
    if (jumpJustReleased && p.vy < -160) {
      p.vy *= PHYSICS.JUMP_CUT_MULT;
    }

    // Move & collide against level geometry
    const wasGrounded = p.grounded;
    const prevVy = p.vy;
    this.moveAndCollidePlayer(dt);

    // Landing feedback & Plunge shockwave
    if (!wasGrounded && p.grounded) {
      p.dashAirAvailable = true;
      p.coyoteTimer = PHYSICS.COYOTE_TIME;
      if (p.isPlunging) {
        p.isPlunging = false;
        p.plungeRecovery = 0.14;
        p.scaleX = 1.38;
        p.scaleY = 0.62;
        this.triggerHitstop(0.055, 0.45);
        this.spawnBurst(p.x + p.w * 0.5, p.y + p.h, 16, '#fbbf24', 120, 320, 4, 0.36, 400);
        this.spawnRing(p.x + p.w * 0.5, p.y + p.h, '#22d3ee', 44);
        this.slashVisuals.push({
          x: p.x - 42,
          y: p.y + p.h - 26,
          w: p.w + 84,
          h: 30,
          facing: p.facing,
          step: 4,
          life: 0.22,
          maxLife: 0.22,
        });
        this.applyPlungeShockwave();
        this.emit('bossSlam');
      } else if (prevVy > 220) {
        const weight = clamp(prevVy / 750, 0.35, 1);
        p.scaleX = 1 + 0.24 * weight;
        p.scaleY = 1 - 0.22 * weight;
        this.spawnBurst(p.x + p.w * 0.5, p.y + p.h, 5, '#64748b', 30, 95, 2.8, 0.22, 100, 'dust');
        this.emit('land');
      }
    }

    // Walk cycle gait sync (tied to distance traveled, never skating!)
    if (p.grounded && Math.abs(p.vx) > 25) {
      const dist = Math.abs(p.vx) * dt;
      p.strideDist += dist;
      this.stepDistAccum += dist;
      if (this.stepDistAccum >= 68) {
        this.stepDistAccum = 0;
        this.emit('step');
      }
    }

    // Update flowing cyber-scarf
    this.updateScarf(dt, -p.vx * 0.14);

    // Activate boss when player crosses arena threshold
    if (this.level.hasBoss && !this.bossActivated && !this.bossDefeated && this.level.bossArenaMinX !== undefined) {
      if (p.x >= this.level.bossArenaMinX + 40) {
        this.bossActivated = true;
      }
    }

    // Check melee hits & projectile deflection
    this.resolvePlayerAttacks();

    // Update enemies & attack token pool
    this.updateEnemies(dt);

    // Update projectiles
    this.updateProjectiles(dt);

    // Pickups, checkpoints, exit gate, hazards
    this.checkPickupsAndTriggers();

    // Smooth camera tracking with look-ahead
    this.updateCamera(dt);
  }

  private moveAndCollidePlayer(dt: number): void {
    const p = this.player;
    const prevBottom = p.y + p.h;
    const solids = this.level.platforms;

    // Horizontal move
    p.x += p.vx * dt;
    p.onWall = 0;
    for (const plat of solids) {
      if (plat.kind === 'oneway' || plat.kind === 'hazard') continue;
      if (aabbOverlap(p.x, p.y, p.w, p.h, plat.x, plat.y, plat.w, plat.h)) {
        if (p.vx > 0) {
          p.x = plat.x - p.w;
          p.vx = 0;
          if (!p.grounded) {
            p.onWall = 1;
            p.lastWallDir = 1;
            p.wallCoyoteTimer = PHYSICS.WALL_COYOTE_TIME;
          }
        } else if (p.vx < 0) {
          p.x = plat.x + plat.w;
          p.vx = 0;
          if (!p.grounded) {
            p.onWall = -1;
            p.lastWallDir = -1;
            p.wallCoyoteTimer = PHYSICS.WALL_COYOTE_TIME;
          }
        }
      }
    }

    // Also detect touching a wall within 2px for generous wall-jump feel
    if (p.onWall === 0 && !p.grounded) {
      for (const plat of solids) {
        if (plat.kind === 'oneway' || plat.kind === 'hazard') continue;
        if (p.y + p.h > plat.y + 6 && p.y < plat.y + plat.h - 6) {
          if (Math.abs(p.x + p.w - plat.x) <= 2.5) {
            p.onWall = 1;
            p.lastWallDir = 1;
            p.wallCoyoteTimer = PHYSICS.WALL_COYOTE_TIME;
          } else if (Math.abs(p.x - (plat.x + plat.w)) <= 2.5) {
            p.onWall = -1;
            p.lastWallDir = -1;
            p.wallCoyoteTimer = PHYSICS.WALL_COYOTE_TIME;
          }
        }
      }
    }

    // Vertical move
    p.y += p.vy * dt;
    let groundedNow = false;
    for (const plat of solids) {
      if (plat.kind === 'hazard') continue;
      if (!aabbOverlap(p.x, p.y, p.w, p.h, plat.x, plat.y, plat.w, plat.h)) continue;
      if (plat.kind === 'oneway') {
        if (p.vy >= 0 && prevBottom <= plat.y + 10) {
          p.y = plat.y - p.h;
          p.vy = 0;
          groundedNow = true;
        }
      } else {
        if (p.vy >= 0) {
          p.y = plat.y - p.h;
          p.vy = 0;
          groundedNow = true;
        } else if (p.vy < 0) {
          p.y = plat.y + plat.h;
          p.vy = 0;
        }
      }
    }

    // Moving platforms (one-way rideable!)
    for (const mp of this.movingPlatforms) {
      if (
        p.vy >= 0 &&
        prevBottom <= mp.y + 14 &&
        aabbOverlap(p.x, p.y, p.w, p.h + 2, mp.x, mp.y, mp.w, mp.h)
      ) {
        p.y = mp.y - p.h;
        p.vy = 0;
        p.x += mp.dx;
        groundedNow = true;
      }
    }

    // Lock player inside boss arena once boss activates
    if (this.bossActivated && !this.bossDefeated && this.level.bossArenaMinX !== undefined) {
      if (p.x < this.level.bossArenaMinX) {
        p.x = this.level.bossArenaMinX;
        if (p.vx < 0) p.vx = 0;
      }
    }

    p.grounded = groundedNow;
    if (groundedNow) {
      p.coyoteTimer = PHYSICS.COYOTE_TIME;
      p.onWall = 0;
    }

    // Clamp to level horizontal bounds
    p.x = clamp(p.x, 0, this.level.width - p.w);
  }

  private updateScarf(dt: number, windX: number): void {
    const p = this.player;
    if (p.scarf.length === 0) return;
    p.scarf[0].x = p.x + p.w * 0.5 - p.facing * 4;
    p.scarf[0].y = p.y + 15;
    const segLen = 6.5;
    for (let i = 1; i < p.scarf.length; i++) {
      const prev = p.scarf[i - 1];
      const cur = p.scarf[i];
      cur.x += (-p.facing * 55 + windX) * dt;
      cur.y += (Math.sin(this.worldTime * 8 + i * 0.85) * 42 + 12) * dt;
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      if (dist > segLen) {
        cur.x = prev.x + (dx / dist) * segLen;
        cur.y = prev.y + (dy / dist) * segLen;
      }
    }
  }

  private applyPlungeShockwave(): void {
    const p = this.player;
    const box: Rect = { x: p.x - 48, y: p.y + p.h - 46, w: p.w + 96, h: 52 };
    for (const e of this.enemies) {
      if (e.state === 'ko') continue;
      if (aabbOverlap(box.x, box.y, box.w, box.h, e.x, e.y, e.w, e.h)) {
        const dir: 1 | -1 = e.x + e.w * 0.5 >= p.x + p.w * 0.5 ? 1 : -1;
        this.damageEnemy(e, 4, dir * 280, -240, true, 'CRUSH');
      }
    }
  }

  private resolvePlayerAttacks(): void {
    const p = this.player;
    const box = getAttackHitbox(p);
    if (!box) return;

    const step = p.comboStep === 0 ? 1 : p.comboStep;
    const spec = COMBO_SPECS[step];
    const breaksShield = p.isPlunging || spec.breaksShield;

    // 1. Deflect incoming enemy projectiles!
    for (const pr of this.projectiles) {
      if (!pr.active || pr.owner !== 'enemy') continue;
      if (
        aabbOverlap(
          box.x - 6,
          box.y - 6,
          box.w + 12,
          box.h + 12,
          pr.x - pr.radius,
          pr.y - pr.radius,
          pr.radius * 2,
          pr.radius * 2,
        )
      ) {
        pr.owner = 'player';
        pr.deflected = true;
        pr.damage = 5;
        pr.color = '#fbbf24';
        const spd = Math.hypot(pr.vx, pr.vy) * 1.45;
        pr.vx = -pr.vx * 1.45;
        pr.vy = -pr.vy * 1.45;
        if (Math.hypot(pr.vx, pr.vy) < 420 && spd < 420) {
          pr.vx = p.facing * 560;
          pr.vy = 0;
        }
        pr.life = 2.4;
        p.energy = Math.min(p.maxEnergy, p.energy + 1);
        this.addScore(150, true);
        this.triggerHitstop(0.068, 0.42);
        this.spawnBurst(pr.x, pr.y, 14, '#fbbf24', 100, 290, 3.5, 0.34, 150);
        this.spawnRing(pr.x, pr.y, '#22d3ee', 28);
        this.spawnFloatingText(pr.x, pr.y - 18, 'DEFLECT!', '#fbbf24', 1.15);
        this.emit('deflect');
      }
    }

    // 2. Hit enemies
    for (const e of this.enemies) {
      if (e.state === 'ko' || e.hitByAttackId === p.attackId) continue;
      if (!aabbOverlap(box.x, box.y, box.w, box.h, e.x, e.y, e.w, e.h)) continue;

      e.hitByAttackId = p.attackId;

      if (p.isPlunging) {
        p.isPlunging = false;
        p.vy = PHYSICS.STOMP_BOUNCE_VY;
        p.dashAirAvailable = true;
        this.damageEnemy(e, 4, p.facing * 200, -240, true, 'SLAM');
        return;
      }

      // Check heavy Riot Bot directional shield block
      const attackingFromFront =
        e.hasShield &&
        !e.shieldBroken &&
        ((e.facing === -1 && p.x + p.w * 0.5 < e.x + e.w * 0.5) ||
          (e.facing === 1 && p.x + p.w * 0.5 > e.x + e.w * 0.5));

      if (attackingFromFront && !breaksShield) {
        e.vx = p.facing * 75;
        e.hitFlash = 0.08;
        p.vx = -p.facing * 180;
        this.triggerHitstop(0.035, 0.18);
        this.spawnBurst(e.x + e.w * 0.5, e.y + e.h * 0.45, 9, '#94a3b8', 90, 220, 3, 0.25, 320);
        this.spawnFloatingText(e.x + e.w * 0.5, e.y - 10, 'BLOCKED', '#cbd5e1', 0.9);
        this.emit('shieldBlock');
        continue;
      }

      if (attackingFromFront && breaksShield) {
        e.shieldBroken = true;
        e.state = 'stunned';
        e.stateTimer = 1.1;
        this.spawnBurst(e.x + e.w * 0.5, e.y + e.h * 0.45, 16, '#22d3ee', 120, 320, 4, 0.4, 300);
        this.spawnFloatingText(e.x + e.w * 0.5, e.y - 16, 'SHIELD BREAK', '#22d3ee', 1.1);
        this.emit('shieldBreak');
      }

      this.damageEnemy(
        e,
        spec.damage,
        p.facing * spec.knockX,
        spec.knockY,
        breaksShield,
        spec.damage >= 4 ? `${spec.damage}!` : `${spec.damage}`,
      );
      p.energy = Math.min(p.maxEnergy, p.energy + 0.5);
      this.triggerHitstop(spec.hitstop, spec.shake);
    }
  }

  private damageEnemy(
    e: EnemyEntity,
    dmg: number,
    knockX: number,
    knockY: number,
    heavy: boolean,
    label?: string,
  ): void {
    e.hp -= dmg;
    e.hitFlash = 0.085;
    if (e.kind !== 'turret') {
      const resist = e.kind === 'warden' ? 0.2 : e.kind === 'heavy' ? 0.55 : 1;
      e.vx = knockX * resist;
      if (e.kind !== 'drone' && e.kind !== 'warden') {
        e.vy = knockY * resist;
      }
    }
    if (e.kind === 'striker' && e.state !== 'attack') {
      e.state = 'stunned';
      e.stateTimer = 0.24;
    }

    const cx = e.x + e.w * 0.5;
    const cy = e.y + e.h * 0.4;
    this.spawnBurst(cx, cy, heavy ? 16 : 9, '#f43f5e', 90, 290, heavy ? 4 : 3, 0.34, 420);
    if (heavy) {
      this.spawnRing(cx, cy, '#f43f5e', 28);
    }
    this.spawnFloatingText(cx, e.y - 12, label ?? `${dmg}`, heavy ? '#fbbf24' : '#f8fafc', heavy ? 1.15 : 0.95);

    if (e.hp <= 0) {
      e.hp = 0;
      e.state = 'ko';
      e.koTimer = e.kind === 'warden' ? 0.85 : 0.34;
      e.hasToken = false;
      e.vx = knockX * 0.7;
      e.vy = -210;
      this.kills += 1;
      this.player.dashAirAvailable = true;
      this.player.energy = Math.min(this.player.maxEnergy, this.player.energy + 0.75);
      const pts = e.kind === 'warden' ? 2000 : e.kind === 'heavy' ? 350 : 200;
      this.addScore(pts, true);
      this.triggerHitstop(e.kind === 'warden' ? 0.14 : 0.055, e.kind === 'warden' ? 0.9 : 0.42);
      this.spawnBurst(cx, cy, e.kind === 'warden' ? 36 : 18, '#fbbf24', 110, 360, 4.5, 0.48, 380);
      this.emit('ko');

      if (e.kind === 'warden') {
        this.bossDefeated = true;
        this.spawnFloatingText(cx, e.y - 24, 'WARDEN OFFLINE', '#10b981', 1.4);
      }
    } else {
      this.addScore(25, true);
      this.emit('hit');
    }
  }

  private damagePlayer(dmg: number, knockFromX: number): void {
    const p = this.player;
    if (p.invulnTimer > 0 || p.deadTimer > 0 || this.deathPending) return;

    p.hp = Math.max(0, p.hp - dmg);
    this.damageTaken += dmg;
    p.invulnTimer = 1.05;
    p.hitFlash = 0.14;
    p.isPlunging = false;
    p.attackPhase = 'none';
    const dir = p.x + p.w * 0.5 >= knockFromX ? 1 : -1;
    p.vx = dir * 290;
    p.vy = -340;
    p.scaleX = 1.25;
    p.scaleY = 0.78;
    this.combo = 0;
    this.comboTimer = 0;
    this.triggerHitstop(0.055, 0.58);
    this.spawnBurst(p.x + p.w * 0.5, p.y + p.h * 0.5, 14, '#f43f5e', 90, 280, 3.8, 0.36, 420);
    this.spawnFloatingText(p.x + p.w * 0.5, p.y - 12, `-${dmg}`, '#f43f5e', 1.1);
    this.emit('hurt');

    if (p.hp <= 0) {
      this.deathPending = true;
      p.deadTimer = 0.55;
      this.emit('gameOver');
    }
  }

  private countActiveTokens(): number {
    let n = 0;
    for (const e of this.enemies) {
      if (e.hasToken && e.state !== 'ko') n++;
    }
    return n;
  }

  private requestToken(e: EnemyEntity): boolean {
    if (e.kind === 'warden') return true;
    if (e.hasToken) return true;
    if (this.countActiveTokens() < PHYSICS.MAX_ATTACK_TOKENS) {
      e.hasToken = true;
      return true;
    }
    return false;
  }

  private releaseToken(e: EnemyEntity): void {
    e.hasToken = false;
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    const pCx = p.x + p.w * 0.5;
    const pCy = p.y + p.h * 0.5;

    for (const e of this.enemies) {
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      e.bobPhase += dt * 3.1;

      if (e.state === 'ko') {
        e.koTimer -= dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.vy += 900 * dt;
        continue;
      }

      const eCx = e.x + e.w * 0.5;
      const eCy = e.y + e.h * 0.5;
      const dx = pCx - eCx;
      const dy = pCy - eCy;
      const dist = Math.hypot(dx, dy);

      // Mario-style stomp bounce check on non-turret enemies (great feel!)
      if (
        p.vy > 110 &&
        !p.grounded &&
        e.kind !== 'turret' &&
        e.kind !== 'warden' &&
        aabbOverlap(p.x, p.y + p.h - 14, p.w, 18, e.x, e.y, e.w, 20)
      ) {
        p.vy = p.isPlunging ? PHYSICS.STOMP_BOUNCE_VY * 1.08 : PHYSICS.STOMP_BOUNCE_VY;
        p.isPlunging = false;
        p.dashAirAvailable = true;
        p.scaleX = 0.78;
        p.scaleY = 1.28;
        this.damageEnemy(e, 3, 0, 0, true, 'STOMP!');
        this.triggerHitstop(0.048, 0.34);
        this.emit('stomp');
        continue;
      }

      switch (e.kind) {
        case 'striker':
          this.updateStriker(e, dt, dx, dy, dist);
          break;
        case 'drone':
          this.updateDrone(e, dt, dx, dy, dist);
          break;
        case 'heavy':
          this.updateHeavy(e, dt, dx, dy, dist);
          break;
        case 'turret':
          this.updateTurret(e, dt, dx, dy, dist);
          break;
        case 'warden':
          this.updateWarden(e, dt, dx, dy);
          break;
      }

      // Apply gravity to ground enemies
      if (e.kind === 'striker' || e.kind === 'heavy') {
        e.vy += 1700 * dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.x = clamp(e.x, e.patrolMinX, e.patrolMaxX);
        // Resolve floor collision
        for (const plat of this.level.platforms) {
          if (plat.kind === 'hazard') continue;
          if (aabbOverlap(e.x, e.y, e.w, e.h, plat.x, plat.y, plat.w, plat.h)) {
            if (e.vy >= 0) {
              e.y = plat.y - e.h;
              e.vy = 0;
            }
          }
        }
      }

      // Contact damage (skip while stunned or player dashing/invuln)
      if (
        e.state !== 'stunned' &&
        p.invulnTimer <= 0 &&
        p.dashTimer <= 0 &&
        aabbOverlap(p.x + 3, p.y + 4, p.w - 6, p.h - 6, e.x + 3, e.y + 3, e.w - 6, e.h - 6)
      ) {
        this.damagePlayer(1, eCx);
      }
    }

    // Prune finished KO actors after dissolve transition completes
    this.enemies = this.enemies.filter((e) => !(e.state === 'ko' && e.koTimer <= 0));
  }

  private updateStriker(e: EnemyEntity, dt: number, dx: number, dy: number, dist: number): void {
    if (e.state === 'stunned') {
      e.vx = approach(e.vx, 0, 900 * dt);
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'patrol';
        this.releaseToken(e);
      }
      return;
    }

    if (e.state === 'patrol') {
      e.vx = e.facing * 92;
      if (e.x <= e.patrolMinX + 2) e.facing = 1;
      if (e.x >= e.patrolMaxX - 2) e.facing = -1;

      if (Math.abs(dy) < 90 && dist < 210 && e.attackCooldown <= 0 && this.requestToken(e)) {
        e.facing = dx >= 0 ? 1 : -1;
        e.state = 'telegraph';
        e.stateTimer = 0.44;
        e.vx = 0;
        this.emit('telegraph');
      }
    } else if (e.state === 'telegraph') {
      e.vx = 0;
      e.facing = dx >= 0 ? 1 : -1;
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'attack';
        e.stateTimer = 0.24;
        e.vx = e.facing * 350;
      }
    } else if (e.state === 'attack') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'recover';
        e.stateTimer = 0.42;
        e.attackCooldown = 1.25;
        e.vx = 0;
        this.releaseToken(e);
      }
    } else if (e.state === 'recover') {
      e.vx = approach(e.vx, 0, 1200 * dt);
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'patrol';
      }
    }
  }

  private updateHeavy(e: EnemyEntity, dt: number, dx: number, dy: number, dist: number): void {
    if (e.state === 'stunned') {
      e.vx = approach(e.vx, 0, 1000 * dt);
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'patrol';
        this.releaseToken(e);
      }
      return;
    }

    if (e.state === 'patrol') {
      e.vx = e.facing * 56;
      if (e.x <= e.patrolMinX + 2) e.facing = 1;
      if (e.x >= e.patrolMaxX - 2) e.facing = -1;
      if (Math.abs(dy) < 110 && dist < 240 && e.attackCooldown <= 0 && this.requestToken(e)) {
        e.facing = dx >= 0 ? 1 : -1;
        e.state = 'telegraph';
        e.stateTimer = 0.62;
        e.vx = 0;
        this.emit('telegraph');
      }
    } else if (e.state === 'telegraph') {
      e.vx = 0;
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'attack';
        e.stateTimer = 0.3;
        e.vx = e.facing * 260;
        // Short plasma shockwave pulse
        this.spawnProjectile(
          e.x + (e.facing === 1 ? e.w + 6 : -6),
          e.y + e.h * 0.55,
          e.facing * 320,
          0,
          'enemy',
          1,
          8,
          '#f43f5e',
        );
        this.emit('enemyFire');
      }
    } else if (e.state === 'attack') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'recover';
        e.stateTimer = 0.58;
        e.attackCooldown = 1.85;
        e.vx = 0;
        this.releaseToken(e);
      }
    } else if (e.state === 'recover') {
      e.vx = approach(e.vx, 0, 1200 * dt);
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'patrol';
      }
    }
  }

  private updateDrone(e: EnemyEntity, dt: number, dx: number, dy: number, dist: number): void {
    e.x = e.baseX + Math.sin(e.bobPhase * 0.45) * ((e.patrolMaxX - e.patrolMinX) * 0.4);
    e.y = e.baseY + Math.cos(e.bobPhase) * 16;
    e.facing = dx >= 0 ? 1 : -1;

    if (e.state === 'patrol') {
      e.aimAngle = Math.atan2(dy, dx);
      if (dist < 460 && e.attackCooldown <= 0 && this.requestToken(e)) {
        e.state = 'telegraph';
        e.stateTimer = 0.65;
        e.aimAngle = Math.atan2(dy, dx);
        this.emit('telegraph');
      }
    } else if (e.state === 'telegraph') {
      // Soft track during first half of windup, then lock for fair dodge/deflect
      if (e.stateTimer > 0.28) {
        e.aimAngle = Math.atan2(dy, dx);
      }
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        const speed = 340;
        this.spawnProjectile(
          e.x + e.w * 0.5,
          e.y + e.h * 0.5,
          Math.cos(e.aimAngle) * speed,
          Math.sin(e.aimAngle) * speed,
          'enemy',
          1,
          7,
          '#f43f5e',
        );
        this.emit('enemyFire');
        e.state = 'recover';
        e.stateTimer = 0.45;
        e.attackCooldown = 1.9;
        this.releaseToken(e);
      }
    } else if (e.state === 'recover') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'patrol';
      }
    }
  }

  private updateTurret(e: EnemyEntity, dt: number, dx: number, dy: number, dist: number): void {
    e.facing = dx >= 0 ? 1 : -1;
    if (e.state === 'patrol') {
      e.aimAngle = Math.atan2(dy, dx);
      if (dist < 500 && e.attackCooldown <= 0 && this.requestToken(e)) {
        e.state = 'telegraph';
        e.stateTimer = 0.72;
        e.aimAngle = Math.atan2(dy, dx);
        this.emit('telegraph');
      }
    } else if (e.state === 'telegraph') {
      if (e.stateTimer > 0.3) {
        e.aimAngle = Math.atan2(dy, dx);
      }
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        const speed = 360;
        this.spawnProjectile(
          e.x + e.w * 0.5 + Math.cos(e.aimAngle) * 18,
          e.y + 18 + Math.sin(e.aimAngle) * 18,
          Math.cos(e.aimAngle) * speed,
          Math.sin(e.aimAngle) * speed,
          'enemy',
          1,
          7,
          '#f43f5e',
        );
        this.emit('enemyFire');
        e.state = 'recover';
        e.stateTimer = 0.55;
        e.attackCooldown = 2.0;
        this.releaseToken(e);
      }
    } else if (e.state === 'recover') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) e.state = 'patrol';
    }
  }

  private updateWarden(e: EnemyEntity, dt: number, dx: number, dy: number): void {
    if (!this.bossActivated) {
      e.y = e.baseY + Math.sin(e.bobPhase) * 12;
      return;
    }

    e.facing = dx >= 0 ? 1 : -1;
    const enraged = e.hp <= e.maxHp * 0.5;
    const speedScale = enraged ? 1.32 : 1.0;

    if (e.state === 'patrol' || e.state === 'idle') {
      // Smooth tactical hover keeping mid-distance
      const targetX = clamp(this.player.x + (dx > 0 ? -240 : 240), e.patrolMinX, e.patrolMaxX);
      const targetY = 470 + Math.sin(e.bobPhase * 0.9) * 55;
      e.x += clamp(targetX - e.x, -210 * speedScale, 210 * speedScale) * dt;
      e.y += clamp(targetY - e.y, -150 * speedScale, 150 * speedScale) * dt;

      if (e.attackCooldown <= 0) {
        e.attackPhase = (e.attackPhase + 1) % 3;
        e.state = 'telegraph';
        e.stateTimer = enraged ? 0.56 : 0.72;
        e.aimAngle = Math.atan2(dy, dx);
        this.emit('telegraph');
      }
    } else if (e.state === 'telegraph') {
      e.stateTimer -= dt;
      e.aimAngle = Math.atan2(dy, dx);
      if (e.stateTimer <= 0) {
        e.state = 'attack';
        if (e.attackPhase === 0) {
          // Volley of 3 deflectable plasma orbs!
          const count = enraged ? 4 : 3;
          const spread = 0.24;
          for (let i = 0; i < count; i++) {
            const ang = e.aimAngle + (i - (count - 1) * 0.5) * spread;
            this.spawnProjectile(
              e.x + e.w * 0.5,
              e.y + e.h * 0.42,
              Math.cos(ang) * (enraged ? 380 : 320),
              Math.sin(ang) * (enraged ? 380 : 320),
              'enemy',
              1,
              9,
              '#f43f5e',
            );
          }
          e.stateTimer = 0.3;
          this.emit('enemyFire');
        } else if (e.attackPhase === 1) {
          // Low sweeping dash slam!
          e.vx = e.facing * (enraged ? 490 : 390);
          e.vy = 0;
          e.stateTimer = 0.65;
          this.emit('dash');
        } else {
          // Vertical drop shockwave firing twin floor waves
          e.vx = 0;
          e.vy = 540;
          e.stateTimer = 0.65;
        }
      }
    } else if (e.state === 'attack') {
      e.stateTimer -= dt;
      if (e.attackPhase === 1) {
        e.x = clamp(e.x + e.vx * dt, e.patrolMinX, e.patrolMaxX);
      } else if (e.attackPhase === 2) {
        e.y += e.vy * dt;
        if (e.y + e.h >= 680) {
          e.y = 680 - e.h;
          e.vy = 0;
          e.stateTimer = 0;
          this.triggerHitstop(0.05, 0.55);
          this.spawnBurst(e.x + e.w * 0.5, 680, 18, '#f43f5e', 120, 320, 4, 0.4, 320);
          this.spawnProjectile(e.x, 660, -340, 0, 'enemy', 1, 9, '#f43f5e');
          this.spawnProjectile(e.x + e.w, 660, 340, 0, 'enemy', 1, 9, '#f43f5e');
          this.emit('bossSlam');
        }
      }
      if (e.stateTimer <= 0) {
        e.state = 'recover';
        e.stateTimer = enraged ? 0.85 : 1.15;
        e.attackCooldown = enraged ? 1.05 : 1.4;
        e.vx = 0;
      }
    } else if (e.state === 'recover') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'patrol';
      }
    }
  }

  private updateProjectiles(dt: number): void {
    const p = this.player;
    for (const pr of this.projectiles) {
      if (!pr.active) continue;
      pr.life -= dt;
      if (pr.life <= 0) {
        pr.active = false;
        continue;
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      // Collide with walls
      let hitWall = false;
      for (const plat of this.level.platforms) {
        if (plat.kind === 'oneway' || plat.kind === 'hazard') continue;
        if (aabbOverlap(pr.x - pr.radius, pr.y - pr.radius, pr.radius * 2, pr.radius * 2, plat.x, plat.y, plat.w, plat.h)) {
          hitWall = true;
          break;
        }
      }
      if (hitWall) {
        this.spawnBurst(pr.x, pr.y, 6, pr.color, 50, 150, 2.5, 0.2, 200);
        pr.active = false;
        continue;
      }

      if (pr.owner === 'player') {
        for (const e of this.enemies) {
          if (e.state === 'ko') continue;
          if (aabbOverlap(pr.x - pr.radius, pr.y - pr.radius, pr.radius * 2, pr.radius * 2, e.x, e.y, e.w, e.h)) {
            const frontShield =
              e.hasShield &&
              !e.shieldBroken &&
              !pr.deflected &&
              ((e.facing === -1 && pr.vx > 0) || (e.facing === 1 && pr.vx < 0));
            if (frontShield) {
              this.spawnBurst(pr.x, pr.y, 7, '#cbd5e1', 70, 190, 2.5, 0.22, 240);
              this.emit('shieldBlock');
            } else {
              this.damageEnemy(
                e,
                pr.damage,
                Math.sign(pr.vx || 1) * 180,
                -80,
                pr.deflected,
                pr.deflected ? `REFLECT ${pr.damage}!` : `${pr.damage}`,
              );
              this.triggerHitstop(pr.deflected ? 0.06 : 0.025, pr.deflected ? 0.4 : 0.16);
            }
            pr.active = false;
            break;
          }
        }
      } else {
        if (
          p.dashTimer <= 0 &&
          aabbOverlap(pr.x - pr.radius, pr.y - pr.radius, pr.radius * 2, pr.radius * 2, p.x, p.y, p.w, p.h)
        ) {
          this.damagePlayer(pr.damage, pr.x);
          this.spawnBurst(pr.x, pr.y, 8, pr.color, 60, 180, 3, 0.25, 220);
          pr.active = false;
        }
      }
    }
    this.updateGrenades(dt);
  }

  private cycleWeapon(): void {
    const p = this.player;
    if (p.weaponInventory.length <= 1) return;
    p.equippedWeaponIndex = (p.equippedWeaponIndex + 1) % p.weaponInventory.length;
    const slot = p.weaponInventory[p.equippedWeaponIndex];
    const spec = WEAPON_SPECS[slot.kind];
    this.spawnFloatingText(p.x + p.w * 0.5, p.y - 14, spec.name.toUpperCase(), spec.color, 0.9);
    this.emit('weaponSwitch');
  }

  private pickupWeapon(kind: WeaponKind): void {
    const p = this.player;
    const spec = WEAPON_SPECS[kind];
    const existingIdx = p.weaponInventory.findIndex((slot) => slot.kind === kind);
    if (existingIdx >= 0) {
      p.weaponInventory[existingIdx].ammo = spec.maxAmmo;
      p.equippedWeaponIndex = existingIdx;
      this.spawnFloatingText(p.x + p.w * 0.5, p.y - 18, `${spec.name.toUpperCase()} FULL`, spec.color, 1.0);
    } else {
      p.weaponInventory.push({ kind, ammo: spec.maxAmmo, maxAmmo: spec.maxAmmo });
      p.equippedWeaponIndex = p.weaponInventory.length - 1;
      this.spawnFloatingText(p.x + p.w * 0.5, p.y - 18, `+ ${spec.name.toUpperCase()}`, spec.color, 1.1);
    }
    this.addScore(150, false);
    this.spawnBurst(p.x + p.w * 0.5, p.y + p.h * 0.4, 14, spec.color, 70, 220, 3.2, 0.36, 120);
    this.spawnRing(p.x + p.w * 0.5, p.y + p.h * 0.4, spec.color, 26);
    this.emit('weaponPickup');
  }

  private fireEquippedWeapon(): void {
    const p = this.player;
    if (p.equippedWeaponIndex < 0 || p.equippedWeaponIndex >= p.weaponInventory.length) {
      this.spawnFloatingText(p.x + p.w * 0.5, p.y - 14, 'NO GEAR', '#94a3b8', 0.85);
      this.emit('emptyClick');
      return;
    }

    const slot = p.weaponInventory[p.equippedWeaponIndex];
    if (slot.ammo <= 0) {
      this.emit('emptyClick');
      return;
    }

    const spec = WEAPON_SPECS[slot.kind];
    const muzzleX = p.facing === 1 ? p.x + p.w + 8 : p.x - 8;
    const muzzleY = p.y + p.h * 0.42;

    if (slot.kind === 'blaster') {
      this.spawnProjectile(muzzleX, muzzleY, p.facing * 760, 0, 'player', 2, 7, spec.color);
      this.spawnBurst(muzzleX, muzzleY, 6, spec.color, 70, 190, 2.6, 0.22, 60);
      p.scaleX = 1.14;
      p.scaleY = 0.88;
      this.emit('fire');
    } else if (slot.kind === 'scatter') {
      const angles = [-0.22, -0.11, 0, 0.11, 0.22];
      for (const a of angles) {
        const vx = Math.cos(a) * 620 * p.facing;
        const vy = Math.sin(a) * 620;
        this.spawnProjectile(muzzleX, muzzleY, vx, vy, 'player', 1.6, 5.5, spec.color);
      }
      // Crisp recoil kickback
      p.vx -= p.facing * 145;
      p.scaleX = 1.24;
      p.scaleY = 0.8;
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.28);
      this.spawnBurst(muzzleX, muzzleY, 12, spec.color, 100, 280, 3.2, 0.26, 120);
      this.emit('scatterFire');
    } else if (slot.kind === 'rail') {
      this.fireRailLance(muzzleX, muzzleY, p.facing);
      p.vx -= p.facing * 185;
      p.scaleX = 1.28;
      p.scaleY = 0.78;
      this.triggerHitstop(0.062, 0.56);
      this.emit('railFire');
    } else if (slot.kind === 'emp') {
      this.grenades.push({
        active: true,
        x: muzzleX,
        y: muzzleY - 4,
        vx: p.facing * 395,
        vy: -310,
        life: 1.5,
        radius: 8,
      });
      p.scaleX = 0.9;
      p.scaleY = 1.12;
      this.emit('empThrow');
    }

    p.fireCooldown = spec.cooldown;
    slot.ammo -= 1;

    if (slot.ammo <= 0) {
      this.spawnFloatingText(p.x + p.w * 0.5, p.y - 26, `${spec.shortLabel} EMPTY`, '#fda4af', 0.92);
      p.weaponInventory.splice(p.equippedWeaponIndex, 1);
      if (p.weaponInventory.length === 0) {
        p.equippedWeaponIndex = -1;
      } else {
        p.equippedWeaponIndex = Math.min(p.equippedWeaponIndex, p.weaponInventory.length - 1);
      }
    }
  }

  private fireRailLance(originX: number, originY: number, facing: 1 | -1): void {
    const maxLen = 780;
    let endX = originX + facing * maxLen;

    // Stop beam at first thick solid wall in front
    for (const plat of this.level.platforms) {
      if (plat.kind === 'oneway' || plat.kind === 'hazard') continue;
      if (originY < plat.y || originY > plat.y + plat.h) continue;
      if (facing === 1 && plat.x >= originX && plat.x < endX) {
        endX = plat.x;
      } else if (facing === -1 && plat.x + plat.w <= originX && plat.x + plat.w > endX) {
        endX = plat.x + plat.w;
      }
    }

    this.beams.push({
      x1: originX,
      y1: originY,
      x2: endX,
      y2: originY,
      color: '#38bdf8',
      life: 0.28,
      maxLife: 0.28,
    });

    const minX = Math.min(originX, endX);
    const maxX = Math.max(originX, endX);

    // Pierce every enemy along the beam line AND break shields!
    for (const e of this.enemies) {
      if (e.state === 'ko') continue;
      if (e.x + e.w >= minX && e.x <= maxX && e.y + e.h >= originY - 12 && e.y <= originY + 12) {
        if (e.hasShield && !e.shieldBroken) {
          e.shieldBroken = true;
          this.spawnFloatingText(e.x + e.w * 0.5, e.y - 24, 'PIERCED!', '#38bdf8', 1.15);
          this.emit('shieldBreak');
        }
        this.damageEnemy(e, 6, facing * 340, -140, true, '6!');
      }
    }

    this.spawnBurst(endX, originY, 14, '#e0f2fe', 90, 290, 3.2, 0.3, 180);
  }

  private updateGrenades(dt: number): void {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      if (!g.active) {
        this.grenades.splice(i, 1);
        continue;
      }
      g.life -= dt;
      g.vy += 1050 * dt;
      g.x += g.vx * dt;
      g.y += g.vy * dt;

      let detonate = g.life <= 0;

      if (!detonate) {
        for (const plat of this.level.platforms) {
          if (plat.kind === 'hazard') continue;
          if (aabbOverlap(g.x - g.radius, g.y - g.radius, g.radius * 2, g.radius * 2, plat.x, plat.y, plat.w, plat.h)) {
            if (plat.kind !== 'oneway' || g.vy > 0) {
              detonate = true;
              break;
            }
          }
        }
      }

      if (!detonate) {
        for (const e of this.enemies) {
          if (e.state === 'ko') continue;
          if (aabbOverlap(g.x - g.radius, g.y - g.radius, g.radius * 2, g.radius * 2, e.x, e.y, e.w, e.h)) {
            detonate = true;
            break;
          }
        }
      }

      if (detonate) {
        this.detonateEmp(g.x, g.y);
        this.grenades.splice(i, 1);
      }
    }
  }

  private detonateEmp(x: number, y: number): void {
    const blastRadius = 155;
    this.empBlasts.push({
      x,
      y,
      radius: 16,
      maxRadius: blastRadius,
      color: '#34d399',
      life: 0.42,
      maxLife: 0.42,
    });
    this.spawnBurst(x, y, 22, '#34d399', 120, 340, 3.8, 0.4, 90);
    this.triggerHitstop(0.055, 0.5);
    this.emit('empBlast');

    // Clear nearby enemy projectiles!
    for (const pr of this.projectiles) {
      if (pr.active && pr.owner === 'enemy' && Math.hypot(pr.x - x, pr.y - y) <= blastRadius) {
        pr.active = false;
        this.spawnBurst(pr.x, pr.y, 4, '#34d399', 40, 120, 2.2, 0.2, 80);
      }
    }

    // Damage, break shields, and stun nearby enemies!
    for (const e of this.enemies) {
      if (e.state === 'ko') continue;
      const dist = Math.hypot(e.x + e.w * 0.5 - x, e.y + e.h * 0.5 - y);
      if (dist <= blastRadius) {
        if (e.hasShield && !e.shieldBroken) {
          e.shieldBroken = true;
          this.emit('shieldBreak');
        }
        const dir = e.x + e.w * 0.5 >= x ? 1 : -1;
        this.damageEnemy(e, 4, dir * 200, -160, true, 'STUN!');
        if (e.hp > 0 && e.kind !== 'warden') {
          e.state = 'stunned';
          e.stateTimer = 2.2;
          this.releaseToken(e);
        }
      }
    }
  }

  private checkPickupsAndTriggers(): void {
    const p = this.player;

    // Weapon & special ability pedestals
    for (const wp of this.weaponPickups) {
      if (wp.collected) {
        if (this.level.hasBoss && wp.respawnTimer > 0) {
          wp.respawnTimer -= PHYSICS.FIXED_STEP;
          if (wp.respawnTimer <= 0) {
            wp.collected = false;
          }
        }
        continue;
      }
      if (Math.abs(p.x + p.w * 0.5 - wp.x) < 32 && Math.abs(p.y + p.h - wp.y) < 58) {
        wp.collected = true;
        wp.respawnTimer = this.level.hasBoss ? 14 : 0;
        this.pickupWeapon(wp.kind);
      }
    }

    // Data shards
    for (const s of this.shards) {
      if (s.collected) continue;
      if (Math.hypot(p.x + p.w * 0.5 - s.x, p.y + p.h * 0.5 - s.y) < 30) {
        s.collected = true;
        p.energy = Math.min(p.maxEnergy, p.energy + 0.6);
        this.addScore(100, false);
        this.spawnBurst(s.x, s.y, 10, '#fbbf24', 60, 190, 3, 0.35, 160, 'shard');
        this.spawnFloatingText(s.x, s.y - 16, '+100', '#fbbf24', 0.9);
        this.emit('shard');
      }
    }

    // Checkpoints
    for (const cp of this.checkpoints) {
      if (cp.activated) continue;
      if (Math.abs(p.x + p.w * 0.5 - cp.x) < 36 && Math.abs(p.y + p.h - cp.y) < 70) {
        cp.activated = true;
        p.spawnX = cp.x - p.w * 0.5;
        p.spawnY = cp.y - p.h - 4;
        p.hp = Math.min(p.maxHp, p.hp + 2);
        this.checkpointReached = true;
        this.spawnBurst(cp.x, cp.y - 40, 18, '#10b981', 70, 220, 3.5, 0.45, -80);
        this.spawnFloatingText(cp.x, cp.y - 78, 'CHECKPOINT', '#10b981', 1.1);
        this.emit('checkpoint');
      }
    }

    // Hazards & pit falls (respawn cleanly at last checkpoint or take damage)
    let hitHazard = false;
    for (const plat of this.level.platforms) {
      if (plat.kind !== 'hazard') continue;
      if (aabbOverlap(p.x + 2, p.y + 4, p.w - 4, p.h - 4, plat.x, plat.y, plat.w, plat.h)) {
        hitHazard = true;
        break;
      }
    }

    if (hitHazard || p.y > this.level.height + 120) {
      this.damagePlayer(1, p.x);
      if (p.hp > 0 && !this.deathPending) {
        p.x = p.spawnX;
        p.y = p.spawnY;
        p.vx = 0;
        p.vy = 0;
        p.isPlunging = false;
      }
    }

    // Exit Gate
    const canExit = !this.level.hasBoss || this.bossDefeated;
    if (
      canExit &&
      aabbOverlap(p.x, p.y, p.w, p.h, this.level.exitX - 24, this.level.exitY, 64, this.level.exitH)
    ) {
      this.addScore(500, false);
      if (this.stageIndex + 1 >= LEVELS.length) {
        this.phase = 'victory';
        this.emit('victory');
      } else {
        this.phase = 'stage_clear';
        this.emit('stageClear');
      }
    }
  }

  private updateCamera(dt: number): void {
    const p = this.player;
    const targetX = p.x + p.facing * 95 - 420;
    const targetY = p.y - 310;
    const damp = 1 - Math.exp(-6.5 * dt);
    this.cameraX += (targetX - this.cameraX) * damp;
    this.cameraY += (targetY - this.cameraY) * damp;
  }

  private updateParticles(dt: number): void {
    for (const pt of this.particles) {
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (const ft of this.floatingTexts) {
      if (!ft.active) continue;
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.active = false;
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
    }
  }

  private updateAfterimages(dt: number): void {
    for (const ai of this.afterimages) {
      if (ai.alpha <= 0) continue;
      ai.alpha = Math.max(0, ai.alpha - dt * 2.8);
    }
  }

  private updateSlashVisuals(dt: number): void {
    for (let i = this.slashVisuals.length - 1; i >= 0; i--) {
      this.slashVisuals[i].life -= dt;
      if (this.slashVisuals[i].life <= 0) {
        this.slashVisuals.splice(i, 1);
      }
    }
  }

  private updateBeamsAndBlasts(dt: number): void {
    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) this.beams.splice(i, 1);
    }
    for (let i = this.empBlasts.length - 1; i >= 0; i--) {
      const b = this.empBlasts[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.empBlasts.splice(i, 1);
        continue;
      }
      const progress = 1 - b.life / b.maxLife;
      b.radius = 16 + (b.maxRadius - 16) * (1 - (1 - progress) * (1 - progress));
    }
  }

  getHudSnapshot(): HudSnapshot {
    const collected = this.shards.reduce((acc, s) => acc + (s.collected ? 1 : 0), 0);
    const boss = this.enemies.find((e) => e.kind === 'warden');
    const activeSlot =
      this.player.equippedWeaponIndex >= 0
        ? this.player.weaponInventory[this.player.equippedWeaponIndex] ?? null
        : null;
    return {
      phase: this.phase,
      stageIndex: this.stageIndex,
      stageCount: LEVELS.length,
      stageName: this.level.name,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      equippedWeapon: activeSlot ? activeSlot.kind : null,
      equippedAmmo: activeSlot ? activeSlot.ammo : 0,
      equippedMaxAmmo: activeSlot ? activeSlot.maxAmmo : 0,
      weaponCount: this.player.weaponInventory.length,
      shards: collected,
      totalShards: this.shards.length,
      score: Math.round(this.score),
      bestScore: Math.round(this.bestScore),
      combo: this.combo,
      comboTimerRatio: this.comboTimer / PHYSICS.COMBO_DURATION,
      kills: this.kills,
      damageTaken: this.damageTaken,
      elapsedTime: this.elapsedTime,
      dashReady: this.player.dashCooldown <= 0,
      bossName: boss && this.bossActivated && boss.state !== 'ko' ? 'AEGIS WARDEN' : null,
      bossHp: boss ? boss.hp : 0,
      bossMaxHp: boss ? boss.maxHp : 0,
      muted: this.muted,
      checkpointReached: this.checkpointReached,
    };
  }
}
