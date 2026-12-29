import { LevelDef } from './types';

export const LEVELS: LevelDef[] = [
  // SECTOR 1: RAINLINE ROOFS — Teaches movement, stomp, melee combo, wall-jump chimney, projectile deflect
  {
    index: 0,
    name: 'Sector 01 · Rainline Roofs',
    subtitle: 'Wall-Jump & Deflect Corridor',
    width: 3480,
    height: 980,
    spawnX: 110,
    spawnY: 640,
    exitX: 3320,
    exitY: 420,
    exitH: 120,
    platforms: [
      // Left boundary wall
      { id: 's1-wall-l', x: -60, y: 0, w: 60, h: 1000, kind: 'wall' },
      // Opening rooftop deck (wide, calm first 10s)
      { id: 's1-p1', x: 0, y: 700, w: 560, h: 280, kind: 'solid' },
      // Raised ledge hop (gap = 80px, step = 80px)
      { id: 's1-p2', x: 640, y: 620, w: 420, h: 360, kind: 'solid' },
      // Upper neon catwalk optional shard path
      { id: 's1-ow1', x: 740, y: 500, w: 180, h: 16, kind: 'oneway' },
      // Mid rooftop bridge extending smoothly into the wall-jump chimney floor (x=1190..1914)
      { id: 's1-p3', x: 1190, y: 620, w: 724, h: 360, kind: 'solid' },
      // Wall-jump chimney intro! Open walk-under doorway (y=500..620 = 120px tall)
      { id: 's1-wj-l', x: 1620, y: 120, w: 48, h: 380, kind: 'wall', climbable: true },
      { id: 's1-wj-r', x: 1858, y: 340, w: 56, h: 280, kind: 'wall', climbable: true },
      // Upper deck after exiting chimney (flush with top of s1-wj-r at y=340)
      { id: 's1-p4', x: 1914, y: 340, w: 440, h: 640, kind: 'solid' },
      // Pit plasma hazard beneath gap (y=780)
      { id: 's1-hz1', x: 2354, y: 780, w: 106, h: 40, kind: 'hazard' },
      // Step-down combat balcony
      { id: 's1-p5', x: 2460, y: 460, w: 420, h: 520, kind: 'solid' },
      // Optional high rail above combat deck
      { id: 's1-ow2', x: 2560, y: 350, w: 180, h: 16, kind: 'oneway' },
      // Final climb & exit rooftop
      { id: 's1-p6', x: 2990, y: 540, w: 490, h: 440, kind: 'solid' },
      { id: 's1-wall-r', x: 3480, y: 0, w: 60, h: 1000, kind: 'wall' },
    ],
    movingPlatforms: [
      { id: 's1-mp1', x: 1060, y: 575, w: 110, h: 18, ax: 1070, ay: 590, bx: 1070, by: 480, speed: 1.0 },
    ],
    enemies: [
      { id: 's1-e1', kind: 'striker', x: 840, y: 572, patrolMinX: 670, patrolMaxX: 1020, facing: -1 },
      { id: 's1-e2', kind: 'striker', x: 1380, y: 572, patrolMinX: 1210, patrolMaxX: 1580, facing: -1 },
      { id: 's1-e3', kind: 'drone', x: 1470, y: 430, patrolMinX: 1280, patrolMaxX: 1560, facing: -1 },
      { id: 's1-e4', kind: 'striker', x: 2150, y: 292, patrolMinX: 1960, patrolMaxX: 2310, facing: -1 },
      { id: 's1-e5', kind: 'drone', x: 2660, y: 280, patrolMinX: 2500, patrolMaxX: 2840, facing: -1 },
      { id: 's1-e6', kind: 'heavy', x: 2740, y: 404, patrolMinX: 2520, patrolMaxX: 2840, facing: -1 },
      { id: 's1-e7', kind: 'striker', x: 3160, y: 492, patrolMinX: 3020, patrolMaxX: 3290, facing: -1 },
    ],
    shards: [
      { id: 's1-c1', x: 340, y: 650 },
      { id: 's1-c2', x: 410, y: 650 },
      { id: 's1-c3', x: 780, y: 455 },
      { id: 's1-c4', x: 860, y: 455 },
      { id: 's1-c5', x: 1762, y: 530 },
      { id: 's1-c6', x: 1762, y: 425 },
      { id: 's1-c7', x: 1762, y: 315 },
      { id: 's1-c8', x: 2645, y: 305 },
      { id: 's1-c9', x: 2935, y: 420 },
      { id: 's1-c10', x: 3120, y: 485 },
    ],
    weaponPickups: [
      { id: 's1-wp1', kind: 'blaster', x: 485, y: 700 },
      { id: 's1-wp2', kind: 'scatter', x: 1300, y: 620 },
      { id: 's1-wp3', kind: 'emp', x: 2180, y: 340 },
      { id: 's1-wp4', kind: 'rail', x: 2645, y: 350 },
    ],
    checkpoints: [
      { id: 's1-cp1', x: 1985, y: 340 },
    ],
    signs: [
      { x: 240, y: 575, w: 120, h: 42, color: 'cyan', text: 'SECTOR 01' },
      { x: 1705, y: 545, w: 112, h: 36, color: 'amber', text: 'WALL JUMP' },
      { x: 2110, y: 215, w: 110, h: 34, color: 'emerald', text: 'CHECKPOINT' },
      { x: 3260, y: 350, w: 100, h: 34, color: 'emerald', text: 'EXIT GATE' },
    ],
  },

  // SECTOR 2: VERTICAL FOUNDRY — Double chimneys, turrets, riot shields, moving lifts
  {
    index: 1,
    name: 'Sector 02 · Vertical Foundry',
    subtitle: 'Ascent Shafts & Heavy Patrols',
    width: 3720,
    height: 1120,
    spawnX: 96,
    spawnY: 820,
    exitX: 3540,
    exitY: 320,
    exitH: 120,
    platforms: [
      { id: 's2-wl', x: -60, y: 0, w: 60, h: 1120, kind: 'wall' },
      // Entry bay
      { id: 's2-p1', x: 0, y: 880, w: 460, h: 240, kind: 'solid' },
      // Hazard trench
      { id: 's2-hz1', x: 460, y: 960, w: 120, h: 40, kind: 'hazard' },
      // Second deck running directly into Chimney #1 floor (x=580..1336)
      { id: 's2-p2', x: 580, y: 840, w: 756, h: 280, kind: 'solid' },
      { id: 's2-ow1', x: 690, y: 710, w: 190, h: 16, kind: 'oneway' },
      // Tall foundry chimney #1 — doorway y=710..840 (130px tall), inner gap = 192px
      { id: 's2-ch1-l', x: 1040, y: 180, w: 50, h: 530, kind: 'wall', climbable: true },
      { id: 's2-ch1-r', x: 1282, y: 400, w: 54, h: 440, kind: 'wall', climbable: true },
      // High catwalk after chimney (flush with s2-ch1-r top at y=400)
      { id: 's2-p3', x: 1336, y: 400, w: 540, h: 720, kind: 'solid' },
      // Gap with moving lift + hazard floor below
      { id: 's2-hz2', x: 1876, y: 920, w: 440, h: 40, kind: 'hazard' },
      // Mid deck with climbable right face inside shaft #2
      { id: 's2-p4', x: 2316, y: 580, w: 440, h: 540, kind: 'solid', climbable: true },
      { id: 's2-ow2', x: 2410, y: 450, w: 210, h: 16, kind: 'oneway' },
      // Chimney #2: upper left kick plate (clearance y=440..580 = 140px), floor y=760
      { id: 's2-ch2-l', x: 2756, y: 180, w: 48, h: 260, kind: 'wall', climbable: true },
      { id: 's2-ch2-r', x: 2996, y: 440, w: 50, h: 680, kind: 'wall', climbable: true },
      { id: 's2-ch2-floor', x: 2756, y: 760, w: 240, h: 360, kind: 'solid' },
      // Final upper deck (flush with s2-ch2-r top at y=440)
      { id: 's2-p5', x: 3046, y: 440, w: 674, h: 680, kind: 'solid' },
      { id: 's2-wr', x: 3720, y: 0, w: 60, h: 1120, kind: 'wall' },
    ],
    movingPlatforms: [
      { id: 's2-mp1', x: 1940, y: 500, w: 120, h: 18, ax: 1915, ay: 455, bx: 2165, by: 555, speed: 0.72 },
    ],
    enemies: [
      { id: 's2-e1', kind: 'striker', x: 340, y: 832, patrolMinX: 160, patrolMaxX: 430, facing: -1 },
      { id: 's2-e2', kind: 'heavy', x: 840, y: 784, patrolMinX: 620, patrolMaxX: 980, facing: -1 },
      { id: 's2-e3', kind: 'turret', x: 1470, y: 356, facing: -1 },
      { id: 's2-e4', kind: 'striker', x: 1680, y: 352, patrolMinX: 1520, patrolMaxX: 1840, facing: -1 },
      { id: 's2-e5', kind: 'drone', x: 2100, y: 310, patrolMinX: 1930, patrolMaxX: 2260, facing: -1 },
      { id: 's2-e6', kind: 'heavy', x: 2560, y: 524, patrolMinX: 2350, patrolMaxX: 2720, facing: -1 },
      { id: 's2-e7', kind: 'drone', x: 2540, y: 320, patrolMinX: 2380, patrolMaxX: 2700, facing: -1 },
      { id: 's2-e8', kind: 'turret', x: 3260, y: 396, facing: -1 },
      { id: 's2-e9', kind: 'heavy', x: 3390, y: 384, patrolMinX: 3160, patrolMaxX: 3480, facing: -1 },
      { id: 's2-e10', kind: 'striker', x: 3190, y: 392, patrolMinX: 3060, patrolMaxX: 3320, facing: -1 },
    ],
    shards: [
      { id: 's2-c1', x: 785, y: 665 },
      { id: 's2-c2', x: 1185, y: 720 },
      { id: 's2-c3', x: 1185, y: 580 },
      { id: 's2-c4', x: 1185, y: 450 },
      { id: 's2-c5', x: 2040, y: 395 },
      { id: 's2-c6', x: 2120, y: 395 },
      { id: 's2-c7', x: 2515, y: 405 },
      { id: 's2-c8', x: 2900, y: 560 },
      { id: 's2-c9', x: 2900, y: 390 },
      { id: 's2-c10', x: 3440, y: 375 },
    ],
    weaponPickups: [
      { id: 's2-wp1', kind: 'scatter', x: 270, y: 880 },
      { id: 's2-wp2', kind: 'emp', x: 785, y: 710 },
      { id: 's2-wp3', kind: 'blaster', x: 1620, y: 400 },
      { id: 's2-wp4', kind: 'rail', x: 2515, y: 450 },
      { id: 's2-wp5', kind: 'emp', x: 3140, y: 440 },
    ],
    checkpoints: [
      { id: 's2-cp1', x: 1390, y: 400 },
      { id: 's2-cp2', x: 2375, y: 580 },
    ],
    signs: [
      { x: 190, y: 760, w: 120, h: 40, color: 'amber', text: 'FOUNDRY' },
      { x: 1125, y: 760, w: 116, h: 34, color: 'cyan', text: 'ASCENT' },
      { x: 2835, y: 650, w: 124, h: 34, color: 'crimson', text: 'CHIMNEY' },
      { x: 3490, y: 255, w: 100, h: 34, color: 'emerald', text: 'TO CORE' },
    ],
  },

  // SECTOR 3: CITADEL CORE — High-tempo gauntlet + AEGIS WARDEN Boss Arena
  {
    index: 2,
    name: 'Sector 03 · Citadel Core',
    subtitle: 'Gauntlet & Aegis Warden Arena',
    width: 3160,
    height: 980,
    spawnX: 100,
    spawnY: 620,
    exitX: 3000,
    exitY: 560,
    exitH: 120,
    hasBoss: true,
    bossArenaMinX: 1860,
    platforms: [
      { id: 's3-wl', x: -60, y: 0, w: 60, h: 980, kind: 'wall' },
      // Approach rooftop
      { id: 's3-p1', x: 0, y: 680, w: 500, h: 300, kind: 'solid' },
      // Wall-jump bridge pillars (easy step-up to y=580, rebound to y=520)
      { id: 's3-wj1', x: 630, y: 580, w: 52, h: 400, kind: 'wall', climbable: true },
      { id: 's3-wj-top', x: 630, y: 260, w: 52, h: 170, kind: 'wall', climbable: true },
      { id: 's3-wj2', x: 870, y: 520, w: 52, h: 460, kind: 'wall', climbable: true },
      { id: 's3-hz1', x: 500, y: 840, w: 130, h: 40, kind: 'hazard' },
      { id: 's3-hz2', x: 682, y: 840, w: 188, h: 40, kind: 'hazard' },
      // Mid citadel bridge
      { id: 's3-p2', x: 922, y: 520, w: 560, h: 460, kind: 'solid' },
      { id: 's3-ow1', x: 1070, y: 390, w: 190, h: 16, kind: 'oneway' },
      // Drop into Boss Arena
      { id: 's3-p3', x: 1580, y: 620, w: 280, h: 360, kind: 'solid' },
      // Boss Arena floor + climbable side wall for vertical dodging
      { id: 's3-arena', x: 1860, y: 680, w: 1300, h: 300, kind: 'solid' },
      { id: 's3-boss-ow-l', x: 2040, y: 520, w: 190, h: 16, kind: 'oneway' },
      { id: 's3-boss-ow-r', x: 2630, y: 520, w: 190, h: 16, kind: 'oneway' },
      { id: 's3-boss-ow-c', x: 2330, y: 400, w: 200, h: 16, kind: 'oneway' },
      // Arena right climbable wall
      { id: 's3-wr', x: 3160, y: 0, w: 60, h: 980, kind: 'wall', climbable: true },
    ],
    movingPlatforms: [],
    enemies: [
      { id: 's3-e1', kind: 'striker', x: 380, y: 632, patrolMinX: 160, patrolMaxX: 470, facing: -1 },
      { id: 's3-e2', kind: 'turret', x: 1020, y: 476, facing: -1 },
      { id: 's3-e3', kind: 'heavy', x: 1290, y: 464, patrolMinX: 1050, patrolMaxX: 1440, facing: -1 },
      { id: 's3-e4', kind: 'drone', x: 1380, y: 310, patrolMinX: 1120, patrolMaxX: 1450, facing: -1 },
      { id: 's3-boss', kind: 'warden', x: 2620, y: 540, patrolMinX: 1960, patrolMaxX: 2980, facing: -1 },
    ],
    shards: [
      { id: 's3-c1', x: 565, y: 575 },
      { id: 's3-c2', x: 775, y: 500 },
      { id: 's3-c3', x: 775, y: 380 },
      { id: 's3-c4', x: 1165, y: 340 },
      { id: 's3-c5', x: 1690, y: 565 },
      { id: 's3-c6', x: 2135, y: 470 },
      { id: 's3-c7', x: 2430, y: 350 },
      { id: 's3-c8', x: 2725, y: 470 },
    ],
    weaponPickups: [
      { id: 's3-wp1', kind: 'blaster', x: 280, y: 680 },
      { id: 's3-wp2', kind: 'rail', x: 1165, y: 390 },
      { id: 's3-wp3', kind: 'scatter', x: 2135, y: 520 },
      { id: 's3-wp4', kind: 'emp', x: 2725, y: 520 },
      { id: 's3-wp5', kind: 'rail', x: 2430, y: 400 },
    ],
    checkpoints: [
      { id: 's3-cp1', x: 1670, y: 620 },
    ],
    signs: [
      { x: 190, y: 555, w: 126, h: 40, color: 'crimson', text: 'CITADEL' },
      { x: 1610, y: 495, w: 134, h: 36, color: 'crimson', text: 'BOSS AHEAD' },
      { x: 2945, y: 495, w: 110, h: 34, color: 'emerald', text: 'EXTRACTION' },
    ],
  },
];
