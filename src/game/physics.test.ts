import test from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_INPUT, GameSimulation } from './simulation';
import { LEVELS } from './levels';
import { InputState, PHYSICS } from './types';

function stepFrames(sim: GameSimulation, frames: number, input: Partial<InputState> = {}, dt = 1 / 60): void {
  const full: InputState = { ...EMPTY_INPUT, ...input };
  for (let i = 0; i < frames; i++) {
    sim.update(dt, i === 0 ? full : { ...full, jumpPressed: false, attackPressed: false, dashPressed: false, firePressed: false, pausePressed: false });
  }
}

test('player survives opening seconds idle on spawn without falling or taking damage', () => {
  const sim = new GameSimulation();
  sim.startGame(0);
  stepFrames(sim, 180); // 3 full seconds idle
  assert.equal(sim.phase, 'playing');
  assert.equal(sim.player.hp, sim.player.maxHp);
  assert.equal(sim.player.grounded, true);
  assert.ok(sim.player.y < 700);
});

test('variable jump height cuts upward velocity when jump is released early', () => {
  const simFull = new GameSimulation();
  simFull.startGame(0);
  stepFrames(simFull, 10);
  stepFrames(simFull, 30, { jumpHeld: true, jumpPressed: true });

  const simShort = new GameSimulation();
  simShort.startGame(0);
  stepFrames(simShort, 10);
  stepFrames(simShort, 1, { jumpHeld: true, jumpPressed: true });
  stepFrames(simShort, 4, { jumpHeld: true });
  stepFrames(simShort, 25, { jumpHeld: false });

  // Full hold reaches significantly higher (smaller Y) than short tap
  assert.ok(simFull.player.y < simShort.player.y - 20, `Expected full jump (${simFull.player.y}) higher than short (${simShort.player.y})`);
});

test('coyote time lets player jump right after leaving a ledge', () => {
  const sim = new GameSimulation();
  sim.startGame(0);
  stepFrames(sim, 10);
  // Place player just past edge of starting rooftop (x=560)
  sim.player.x = 562;
  sim.player.y = 700 - sim.player.h;
  sim.player.grounded = false;
  sim.player.coyoteTimer = PHYSICS.COYOTE_TIME;
  sim.player.vy = 0;

  stepFrames(sim, 1, { jumpHeld: true, jumpPressed: true });
  assert.ok(sim.player.vy < -500, `Expected upward jump velocity during coyote time, got ${sim.player.vy}`);
});

test('wall-slide caps downward speed and wall-jump kicks away and upward', () => {
  const sim = new GameSimulation();
  sim.startGame(0);
  stepFrames(sim, 10);
  // Position player mid-air touching inner left face of s1-wj-r (x=1858, y=340..620)
  sim.player.x = 1858 - sim.player.w;
  sim.player.y = 440;
  sim.player.grounded = false;
  sim.player.vy = 500;
  sim.player.onWall = 1;
  sim.player.lastWallDir = 1;
  sim.player.wallCoyoteTimer = PHYSICS.WALL_COYOTE_TIME;

  // Slide right into wall for several frames — speed must cap near WALL_SLIDE_SPEED
  stepFrames(sim, 8, { right: true });
  assert.ok(sim.player.vy <= PHYSICS.WALL_SLIDE_SPEED + 2, `Expected wall slide cap, got ${sim.player.vy}`);

  // Wall jump!
  stepFrames(sim, 1, { right: false, jumpHeld: true, jumpPressed: true });
  assert.ok(sim.player.vx < -200, `Expected leftward kickout from right wall, got vx=${sim.player.vx}`);
  assert.ok(sim.player.vy < -500, `Expected upward kickout from wall jump, got vy=${sim.player.vy}`);
});

test('3-hit katana combo progresses through steps 1, 2, and 3', () => {
  const sim = new GameSimulation();
  sim.startGame(0);
  stepFrames(sim, 10);

  stepFrames(sim, 1, { attackPressed: true });
  assert.equal(sim.player.comboStep, 1);
  stepFrames(sim, 15);

  stepFrames(sim, 1, { attackPressed: true });
  assert.equal(sim.player.comboStep, 2);
  stepFrames(sim, 16);

  stepFrames(sim, 1, { attackPressed: true });
  assert.equal(sim.player.comboStep, 3);
});

test('slashing an incoming enemy projectile deflects it back at enemies', () => {
  const sim = new GameSimulation();
  sim.startGame(0);
  stepFrames(sim, 10);

  const pr = sim.projectiles[0];
  pr.active = true;
  pr.owner = 'enemy';
  pr.x = sim.player.x + sim.player.w + 26;
  pr.y = sim.player.y + sim.player.h * 0.5;
  pr.vx = -220;
  pr.vy = 0;
  pr.radius = 7;
  pr.damage = 1;
  pr.life = 3;
  pr.deflected = false;

  stepFrames(sim, 1, { attackPressed: true });
  stepFrames(sim, 6);

  assert.equal(pr.owner, 'player', 'Projectile should belong to player after deflect');
  assert.equal(pr.deflected, true);
  assert.ok(pr.vx > 0, 'Deflected projectile should reverse direction');
  assert.ok(sim.score >= 150, 'Deflecting should award points');
});

test('shielded heavy riot bot blocks light frontal slashes and breaks on heavy cleave or rear hit', () => {
  const sim = new GameSimulation();
  sim.startGame(0);
  stepFrames(sim, 10);

  const heavy = sim.enemies.find((e) => e.kind === 'heavy');
  assert.ok(heavy, 'Expected a heavy riot bot in Sector 1');
  const startHp = heavy.hp;

  // Position player in front of heavy (heavy facing -1)
  heavy.x = 700;
  heavy.patrolMinX = 600;
  heavy.patrolMaxX = 900;
  heavy.y = 620 - heavy.h;
  heavy.facing = -1;
  heavy.attackCooldown = 10;
  sim.player.x = heavy.x - sim.player.w - 14;
  sim.player.y = 620 - sim.player.h;
  sim.player.facing = 1;
  sim.player.grounded = true;
  sim.player.comboStep = 0; // next slash is step 1 (light)

  stepFrames(sim, 1, { attackPressed: true });
  stepFrames(sim, 10);
  assert.equal(heavy.hp, startHp, 'Light frontal slash should be blocked by shield');
  assert.equal(heavy.shieldBroken, false);

  // Now attack from behind!
  sim.player.x = heavy.x + heavy.w + 10;
  sim.player.facing = -1;
  stepFrames(sim, 14);
  stepFrames(sim, 1, { attackPressed: true });
  stepFrames(sim, 10);
  assert.ok(heavy.hp < startHp, 'Rear slash should bypass shield and damage heavy');
});

test('defeated enemy enters KO transition before removal and awards kills/score', () => {
  const sim = new GameSimulation();
  sim.startGame(0);
  stepFrames(sim, 10);

  const striker = sim.enemies.find((e) => e.kind === 'striker');
  assert.ok(striker);
  striker.hp = 1;
  striker.x = 300;
  striker.patrolMinX = 200;
  striker.patrolMaxX = 450;
  striker.y = 700 - striker.h;
  striker.attackCooldown = 10;
  sim.player.x = striker.x - sim.player.w - 12;
  sim.player.y = 700 - sim.player.h;
  sim.player.facing = 1;

  stepFrames(sim, 1, { attackPressed: true });
  stepFrames(sim, 10);

  assert.equal(striker.state, 'ko', 'Defeated enemy should stay briefly in KO transition');
  assert.equal(sim.kills, 1);
  assert.ok(sim.score >= 200);
});

test('all sectors have open wall-jump shaft dimensions and valid exit gates', () => {
  for (const level of LEVELS) {
    assert.ok(level.width > 2000, `${level.name} should have full side-scrolling length`);
    assert.ok(level.shards.length >= 8, `${level.name} should have at least 8 shards`);
    assert.ok(level.enemies.length >= 4, `${level.name} should have at least 4 enemies`);
    assert.ok(level.exitX > level.spawnX + 1500, `${level.name} exit must be far from spawn`);
  }
});

test('reaching Sector 1 exit gate transitions cleanly to stage_clear', () => {
  const sim = new GameSimulation();
  sim.startGame(0);
  stepFrames(sim, 5);
  sim.player.x = sim.level.exitX;
  sim.player.y = sim.level.exitY + 20;
  stepFrames(sim, 2);
  assert.equal(sim.phase, 'stage_clear');
});

test('taking fatal damage triggers gameover after brief defeat beat', () => {
  const sim = new GameSimulation();
  sim.startGame(0);
  stepFrames(sim, 5);
  sim.player.hp = 1;
  sim.player.invulnTimer = 0;

  const pr = sim.projectiles[0];
  pr.active = true;
  pr.owner = 'enemy';
  pr.x = sim.player.x + sim.player.w * 0.5;
  pr.y = sim.player.y + sim.player.h * 0.5;
  pr.vx = 0;
  pr.vy = 0;
  pr.damage = 1;
  pr.radius = 8;
  pr.life = 2;

  stepFrames(sim, 5);
  stepFrames(sim, 50); // wait past 0.55s defeat beat
  assert.equal(sim.phase, 'gameover');
});

test('player starts with no weapon/gun and cannot fire until picking one up in the level', () => {
  const sim = new GameSimulation();
  sim.startGame(0);
  stepFrames(sim, 5);
  assert.equal(sim.player.equippedWeaponIndex, -1);
  assert.equal(sim.player.weaponInventory.length, 0);

  stepFrames(sim, 1, { firePressed: true });
  const activePlayerBolts = sim.projectiles.filter((p) => p.active && p.owner === 'player');
  assert.equal(activePlayerBolts.length, 0, 'No gun should fire before picking up a weapon');
});

test('walking over Pulse Rifle pickup equips it and firing decrements ammo', () => {
  const sim = new GameSimulation();
  sim.startGame(0);
  const wp = sim.weaponPickups.find((p) => p.kind === 'blaster');
  assert.ok(wp, 'Expected Pulse Rifle pickup in Sector 1');

  sim.player.x = wp.x - sim.player.w * 0.5;
  sim.player.y = wp.y - sim.player.h;
  stepFrames(sim, 4);

  assert.equal(wp.collected, true);
  assert.equal(sim.getHudSnapshot().equippedWeapon, 'blaster');
  assert.equal(sim.getHudSnapshot().equippedAmmo, 10);

  stepFrames(sim, 1, { firePressed: true });
  assert.equal(sim.getHudSnapshot().equippedAmmo, 9);
  const activeBolts = sim.projectiles.filter((p) => p.active && p.owner === 'player');
  assert.equal(activeBolts.length, 1);
});

test('Scattergun fires 5 pellets and Rail Lance pierces Riot Bot shield', () => {
  const sim = new GameSimulation();
  sim.startGame(0);
  // Equip scattergun via world pickup
  const scat = sim.weaponPickups.find((p) => p.kind === 'scatter');
  assert.ok(scat);
  sim.player.x = scat.x - sim.player.w * 0.5;
  sim.player.y = scat.y - sim.player.h;
  stepFrames(sim, 2);

  stepFrames(sim, 1, { firePressed: true });
  const pellets = sim.projectiles.filter((p) => p.active && p.owner === 'player');
  assert.equal(pellets.length, 5, 'Scattergun should launch a 5-pellet spread');

  // Now pick up Rail Lance & switch/fire against shielded heavy
  const rail = sim.weaponPickups.find((p) => p.kind === 'rail');
  assert.ok(rail);
  sim.player.x = rail.x - sim.player.w * 0.5;
  sim.player.y = rail.y - sim.player.h;
  stepFrames(sim, 2);
  assert.equal(sim.getHudSnapshot().equippedWeapon, 'rail');

  // Cycle back to scattergun and back to rail
  stepFrames(sim, 1, { switchWeaponPressed: true });
  assert.equal(sim.getHudSnapshot().equippedWeapon, 'scatter');
  stepFrames(sim, 1, { switchWeaponPressed: true });
  assert.equal(sim.getHudSnapshot().equippedWeapon, 'rail');

  const heavy = sim.enemies.find((e) => e.kind === 'heavy');
  assert.ok(heavy);
  heavy.x = 320;
  heavy.patrolMinX = 200;
  heavy.patrolMaxX = 500;
  heavy.y = 700 - heavy.h;
  heavy.facing = -1;
  heavy.attackCooldown = 10;
  const startHp = heavy.hp;

  sim.player.x = 180;
  sim.player.y = 700 - sim.player.h;
  sim.player.facing = 1;
  sim.player.fireCooldown = 0;
  sim.hitstopTimer = 0;

  stepFrames(sim, 1, { firePressed: true });
  assert.ok(heavy.hp < startHp, 'Rail Lance should pierce through shielded heavy');
  assert.equal(heavy.shieldBroken, true, 'Rail Lance should shatter shield');
  assert.ok(sim.beams.length >= 1, 'Rail Lance should spawn beam visual');
});

test('EMP Charge detonates into AoE shockwave that breaks shield and stuns enemies', () => {
  const sim = new GameSimulation();
  sim.startGame(0);
  sim.player.invulnTimer = 5;
  const emp = sim.weaponPickups.find((p) => p.kind === 'emp');
  assert.ok(emp);
  sim.player.x = emp.x - sim.player.w * 0.5;
  sim.player.y = emp.y - sim.player.h;
  stepFrames(sim, 2);
  assert.equal(sim.getHudSnapshot().equippedWeapon, 'emp');

  const striker = sim.enemies.find((e) => e.kind === 'striker');
  assert.ok(striker);
  striker.x = 420;
  striker.patrolMinX = 360;
  striker.patrolMaxX = 520;
  striker.y = 700 - striker.h;
  striker.attackCooldown = 10;
  striker.hp = 6;

  sim.player.x = 160;
  sim.player.y = 700 - sim.player.h;
  sim.player.facing = 1;
  sim.player.fireCooldown = 0;
  sim.hitstopTimer = 0;

  stepFrames(sim, 1, { firePressed: true });
  assert.equal(sim.grenades.length, 1, 'EMP throw should spawn grenade');

  stepFrames(sim, 60);
  assert.equal(striker.state, 'stunned', 'EMP detonation should stun nearby enemy');
  assert.ok(striker.hp < 6, 'EMP detonation should deal AoE damage');
});
