export type GamePhase = 'title' | 'playing' | 'paused' | 'stage_clear' | 'victory' | 'gameover';

export type PlatformKind = 'solid' | 'oneway' | 'wall' | 'hazard';

export interface PlatformDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: PlatformKind;
  climbable?: boolean;
  label?: string;
}

export interface MovingPlatformDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  speed: number;
}

export interface MovingPlatformState extends MovingPlatformDef {
  dx: number;
  dy: number;
  t: number;
  dir: 1 | -1;
}

export type EnemyKind = 'striker' | 'drone' | 'heavy' | 'turret' | 'warden';

export type EnemyState =
  | 'idle'
  | 'patrol'
  | 'telegraph'
  | 'attack'
  | 'recover'
  | 'stunned'
  | 'ko';

export interface EnemySpawn {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
  patrolMinX?: number;
  patrolMaxX?: number;
  facing?: 1 | -1;
}

export interface EnemyEntity {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  baseX: number;
  baseY: number;
  patrolMinX: number;
  patrolMaxX: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  state: EnemyState;
  stateTimer: number;
  attackCooldown: number;
  hitFlash: number;
  koTimer: number;
  aimAngle: number;
  hasShield: boolean;
  shieldBroken: boolean;
  attackPhase: number;
  hasToken: boolean;
  hitByAttackId: number;
  bobPhase: number;
}

export interface ShardDef {
  id: string;
  x: number;
  y: number;
}

export interface ShardState extends ShardDef {
  collected: boolean;
  bobPhase: number;
}

export interface CheckpointDef {
  id: string;
  x: number;
  y: number;
}

export interface CheckpointState extends CheckpointDef {
  activated: boolean;
}

export interface SignProp {
  x: number;
  y: number;
  w: number;
  h: number;
  color: 'cyan' | 'amber' | 'crimson' | 'emerald';
  text: string;
}

export type WeaponKind = 'blaster' | 'scatter' | 'rail' | 'emp';

export interface WeaponSpec {
  kind: WeaponKind;
  name: string;
  shortLabel: string;
  role: string;
  maxAmmo: number;
  cooldown: number;
  color: string;
}

export const WEAPON_SPECS: Record<WeaponKind, WeaponSpec> = {
  blaster: {
    kind: 'blaster',
    name: 'Pulse Rifle',
    shortLabel: 'RIFLE',
    role: 'Rapid Bolts',
    maxAmmo: 10,
    cooldown: 0.16,
    color: '#22d3ee',
  },
  scatter: {
    kind: 'scatter',
    name: 'Scattergun',
    shortLabel: 'BLAST',
    role: '5-Pellet Spread',
    maxAmmo: 6,
    cooldown: 0.36,
    color: '#fbbf24',
  },
  rail: {
    kind: 'rail',
    name: 'Rail Lance',
    shortLabel: 'RAIL',
    role: 'Shield-Piercing Beam',
    maxAmmo: 4,
    cooldown: 0.55,
    color: '#38bdf8',
  },
  emp: {
    kind: 'emp',
    name: 'EMP Charge',
    shortLabel: 'EMP',
    role: 'Shockwave Stun',
    maxAmmo: 3,
    cooldown: 0.45,
    color: '#34d399',
  },
};

export interface WeaponPickupDef {
  id: string;
  kind: WeaponKind;
  x: number;
  y: number;
}

export interface WeaponPickupState extends WeaponPickupDef {
  collected: boolean;
  respawnTimer: number;
  bobPhase: number;
}

export interface HeldWeaponSlot {
  kind: WeaponKind;
  ammo: number;
  maxAmmo: number;
}

export interface BeamVisual {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface EmpBlastVisual {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface GrenadeProjectile {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  radius: number;
}

export interface LevelDef {
  index: number;
  name: string;
  subtitle: string;
  width: number;
  height: number;
  spawnX: number;
  spawnY: number;
  exitX: number;
  exitY: number;
  exitH: number;
  platforms: PlatformDef[];
  movingPlatforms: MovingPlatformDef[];
  enemies: EnemySpawn[];
  shards: ShardDef[];
  weaponPickups: WeaponPickupDef[];
  checkpoints: CheckpointDef[];
  signs: SignProp[];
  hasBoss?: boolean;
  bossArenaMinX?: number;
}

export interface InputState {
  left: boolean;
  right: boolean;
  down: boolean;
  up: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  attackPressed: boolean;
  dashPressed: boolean;
  firePressed: boolean;
  switchWeaponPressed: boolean;
  pausePressed: boolean;
}

export interface ScarfNode {
  x: number;
  y: number;
}

export interface Afterimage {
  x: number;
  y: number;
  w: number;
  h: number;
  facing: 1 | -1;
  alpha: number;
  color: string;
}

export interface SlashVisual {
  x: number;
  y: number;
  w: number;
  h: number;
  facing: 1 | -1;
  step: 1 | 2 | 3 | 4; // 4 = plunge shockwave
  life: number;
  maxLife: number;
}

export interface PlayerState {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  onWall: -1 | 0 | 1;
  wallSlideTimer: number;
  coyoteTimer: number;
  wallCoyoteTimer: number;
  lastWallDir: -1 | 0 | 1;
  jumpBufferTimer: number;
  attackBufferTimer: number;
  dashBufferTimer: number;
  wallJumpLockTimer: number;
  dashTimer: number;
  dashCooldown: number;
  dashAirAvailable: boolean;
  dashDir: 1 | -1;
  hp: number;
  maxHp: number;
  invulnTimer: number;
  hitFlash: number;
  energy: number;
  maxEnergy: number;
  weaponInventory: HeldWeaponSlot[];
  equippedWeaponIndex: number;
  fireCooldown: number;
  comboStep: 0 | 1 | 2 | 3;
  attackPhase: 'none' | 'windup' | 'active' | 'recovery';
  attackTimer: number;
  comboResetTimer: number;
  attackId: number;
  isPlunging: boolean;
  plungeRecovery: number;
  scaleX: number;
  scaleY: number;
  strideDist: number;
  scarf: ScarfNode[];
  spawnX: number;
  spawnY: number;
  deadTimer: number;
}

export interface Projectile {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  owner: 'player' | 'enemy';
  damage: number;
  life: number;
  deflected: boolean;
  color: string;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
  kind: 'spark' | 'dust' | 'ring' | 'shard' | 'slash';
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export type SoundEvent =
  | 'jump'
  | 'wallJump'
  | 'land'
  | 'step'
  | 'dash'
  | 'slash1'
  | 'slash2'
  | 'slash3'
  | 'plunge'
  | 'hit'
  | 'shieldBlock'
  | 'shieldBreak'
  | 'deflect'
  | 'ko'
  | 'hurt'
  | 'fire'
  | 'scatterFire'
  | 'railFire'
  | 'empThrow'
  | 'empBlast'
  | 'weaponPickup'
  | 'weaponSwitch'
  | 'emptyClick'
  | 'enemyFire'
  | 'telegraph'
  | 'shard'
  | 'checkpoint'
  | 'stomp'
  | 'bossSlam'
  | 'stageClear'
  | 'victory'
  | 'gameOver';

export interface HudSnapshot {
  phase: GamePhase;
  stageIndex: number;
  stageCount: number;
  stageName: string;
  hp: number;
  maxHp: number;
  equippedWeapon: WeaponKind | null;
  equippedAmmo: number;
  equippedMaxAmmo: number;
  weaponCount: number;
  shards: number;
  totalShards: number;
  score: number;
  bestScore: number;
  combo: number;
  comboTimerRatio: number;
  kills: number;
  damageTaken: number;
  elapsedTime: number;
  dashReady: boolean;
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;
  muted: boolean;
  checkpointReached: boolean;
}

export interface SimCallbacks {
  onSound?: (event: SoundEvent) => void;
}

export const PHYSICS = {
  PLAYER_W: 26,
  PLAYER_H: 44,
  MAX_RUN_SPEED: 330,
  GROUND_ACCEL: 2700,
  GROUND_DECEL: 2900,
  GROUND_TURN_ACCEL: 4400,
  AIR_ACCEL: 2050,
  AIR_DECEL: 900,
  GRAVITY_UP: 1650,
  GRAVITY_DOWN: 2350,
  APEX_THRESHOLD: 95,
  APEX_GRAVITY_MULT: 0.58,
  MAX_FALL_SPEED: 920,
  JUMP_SPEED: -665,
  JUMP_CUT_MULT: 0.45,
  WALL_SLIDE_SPEED: 130,
  WALL_JUMP_VX: 370,
  WALL_JUMP_VY: -645,
  WALL_JUMP_LOCK: 0.125,
  COYOTE_TIME: 0.11,
  WALL_COYOTE_TIME: 0.12,
  JUMP_BUFFER: 0.13,
  ATTACK_BUFFER: 0.14,
  DASH_BUFFER: 0.11,
  DASH_SPEED: 740,
  DASH_DURATION: 0.18,
  DASH_COOLDOWN: 0.52,
  PLUNGE_SPEED: 820,
  STOMP_BOUNCE_VY: -560,
  MAX_DT: 0.05,
  FIXED_STEP: 1 / 120,
  PARTICLE_POOL_SIZE: 220,
  PROJECTILE_POOL_SIZE: 64,
  FLOATING_TEXT_POOL_SIZE: 24,
  AFTERIMAGE_POOL_SIZE: 12,
  COMBO_DURATION: 3.4,
  MAX_ATTACK_TOKENS: 3,
} as const;
