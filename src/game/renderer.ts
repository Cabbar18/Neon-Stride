import { GameSimulation } from './simulation';
import { EnemyEntity, PlatformDef, SignProp, WEAPON_SPECS, WeaponKind } from './types';

interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

interface BuildingLayer {
  x: number;
  w: number;
  h: number;
  litWindows: Array<{ ox: number; oy: number; color: string }>;
  antennaH: number;
}

const SIGN_COLORS = {
  cyan: { bg: '#08202c', border: '#22d3ee', text: '#67e8f9' },
  amber: { bg: '#261b08', border: '#f59e0b', text: '#fcd34d' },
  crimson: { bg: '#2a0d16', border: '#f43f5e', text: '#fda4af' },
  emerald: { bg: '#06241b', border: '#10b981', text: '#6ee7b7' },
} as const;

export class GameRenderer {
  private rain: RainDrop[] = [];
  private farBuildings: BuildingLayer[] = [];
  private midBuildings: BuildingLayer[] = [];
  private smoothCamX = 0;
  private smoothCamY = 0;
  private camInitialized = false;

  constructor() {
    let seed = 4201;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < 85; i++) {
      this.rain.push({
        x: rand() * 1800,
        y: rand() * 1100,
        len: 14 + rand() * 20,
        speed: 620 + rand() * 340,
        alpha: 0.1 + rand() * 0.18,
      });
    }

    const genSkyline = (count: number, minW: number, maxW: number, minH: number, maxH: number) => {
      const arr: BuildingLayer[] = [];
      let cursor = -120;
      for (let i = 0; i < count; i++) {
        const w = minW + rand() * (maxW - minW);
        const h = minH + rand() * (maxH - minH);
        const litWindows: Array<{ ox: number; oy: number; color: string }> = [];
        for (let wy = 24; wy < h - 40; wy += 24) {
          for (let wx = 12; wx < w - 16; wx += 18) {
            if (rand() < 0.18) {
              const r = rand();
              const color = r < 0.62 ? 'rgba(251, 191, 36, 0.32)' : r < 0.9 ? 'rgba(34, 211, 238, 0.28)' : 'rgba(244, 63, 94, 0.28)';
              litWindows.push({ ox: wx, oy: wy, color });
            }
          }
        }
        arr.push({
          x: cursor,
          w,
          h,
          litWindows,
          antennaH: rand() < 0.45 ? 25 + rand() * 48 : 0,
        });
        cursor += w - 8 + rand() * 28;
      }
      return arr;
    };

    this.farBuildings = genSkyline(28, 70, 150, 180, 460);
    this.midBuildings = genSkyline(24, 95, 195, 140, 380);
  }

  render(ctx: CanvasRenderingContext2D, sim: GameSimulation, width: number, height: number, dt: number): void {
    ctx.save();

    // Responsive zoom so the playfield reads beautifully on BOTH 390px mobile and 1440px desktop!
    const isNarrow = width < 700;
    const zoom = isNarrow ? Math.max(0.68, Math.min(0.95, width / 560)) : Math.max(0.92, Math.min(1.22, height / 720));
    const viewW = width / zoom;
    const viewH = height / zoom;

    // Camera target in world space
    const p = sim.player;
    let targetX: number;
    let targetY: number;

    if (sim.phase === 'title') {
      targetX = Math.sin(sim.worldTime * 0.22) * 32;
      targetY = 700 - viewH * 0.72;
    } else {
      const lookAhead = p.facing * (isNarrow ? 40 : 105);
      targetX = p.x + p.w * 0.5 + lookAhead - viewW * 0.46;
      targetY = p.y + p.h * 0.5 - viewH * 0.54;
    }

    const maxCamX = Math.max(0, sim.level.width - viewW);
    const maxCamY = Math.max(0, sim.level.height - viewH);
    targetX = Math.max(0, Math.min(maxCamX, targetX));
    targetY = Math.max(0, Math.min(maxCamY, targetY));

    if (!this.camInitialized) {
      this.smoothCamX = targetX;
      this.smoothCamY = targetY;
      this.camInitialized = true;
    } else {
      const damp = 1 - Math.exp(-7.5 * Math.min(dt, 0.05));
      this.smoothCamX += (targetX - this.smoothCamX) * damp;
      this.smoothCamY += (targetY - this.smoothCamY) * damp;
    }

    const camX = this.smoothCamX + sim.shakeX;
    const camY = this.smoothCamY + sim.shakeY;

    // 1. Sky backdrop (60% calm deep nocturnal atmosphere)
    this.drawSkyAndParallax(ctx, width, height, camX, sim.worldTime, dt);

    // 2. Enter world camera transform
    ctx.save();
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);

    // Subtle rain-lit atmosphere beams behind rooftops
    this.drawSigns(ctx, sim.level.signs, sim.worldTime);
    this.drawCheckpoints(ctx, sim);
    this.drawExitGate(ctx, sim);

    // Platforms & hazard strips
    for (const plat of sim.level.platforms) {
      if (plat.x + plat.w < camX - 60 || plat.x > camX + viewW + 60) continue;
      this.drawPlatform(ctx, plat, sim.worldTime, camY + viewH + 240);
    }

    // Moving lifts
    for (const mp of sim.movingPlatforms) {
      this.drawMovingPlatform(ctx, mp.x, mp.y, mp.w, mp.h, mp.ax, mp.ay, mp.bx, mp.by, sim.worldTime);
    }

    // Data shards
    this.drawShards(ctx, sim);

    // World-found special weapons / ability pedestals
    this.drawWeaponPickups(ctx, sim);

    // Dash afterimages
    for (const ai of sim.afterimages) {
      if (ai.alpha <= 0) continue;
      ctx.save();
      ctx.globalAlpha = ai.alpha * 0.45;
      ctx.fillStyle = ai.color;
      ctx.beginPath();
      ctx.roundRect(ai.x + 2, ai.y + 4, ai.w - 4, ai.h - 4, 6);
      ctx.fill();
      ctx.restore();
    }

    // Enemies
    for (const e of sim.enemies) {
      if (e.x + e.w < camX - 120 || e.x > camX + viewW + 120) continue;
      this.drawEnemy(ctx, e, sim.worldTime);
    }

    // Player
    this.drawPlayer(ctx, sim);

    // Slash crescent visuals
    this.drawSlashVisuals(ctx, sim);

    // Projectiles & thrown EMP grenades
    this.drawProjectiles(ctx, sim);
    this.drawGrenades(ctx, sim);

    // Rail Lance beams & EMP shockwaves
    this.drawBeams(ctx, sim);
    this.drawEmpBlasts(ctx, sim);

    // Pooled particles
    this.drawParticles(ctx, sim);

    // Floating combat numbers
    this.drawFloatingTexts(ctx, sim);

    ctx.restore();

    // 3. Subtle diagonal rain foreground overlay
    this.drawRain(ctx, width, height, dt);

    // 4. Low HP subtle crimson edge vignette
    if (sim.phase === 'playing' && sim.player.hp <= 2 && sim.player.hp > 0) {
      const pulse = 0.14 + Math.sin(sim.worldTime * 6) * 0.06;
      const vGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.34,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.72,
      );
      vGrad.addColorStop(0, 'rgba(244, 63, 94, 0)');
      vGrad.addColorStop(1, `rgba(244, 63, 94, ${pulse})`);
      ctx.fillStyle = vGrad;
      ctx.fillRect(0, 0, width, height);
    }

    ctx.restore();
  }

  private drawSkyAndParallax(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    camX: number,
    time: number,
    _dt: number,
  ): void {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#090d16');
    grad.addColorStop(0.55, '#121828');
    grad.addColorStop(0.84, '#1e1c2f');
    grad.addColorStop(1, '#261f33');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Distant overcast moon halo (soft calm anchor in upper-right sky)
    const moonX = w * 0.78 - (camX * 0.018) % 60;
    const moonY = h * 0.22;
    const halo = ctx.createRadialGradient(moonX, moonY, 18, moonX, moonY, 160);
    halo.addColorStop(0, 'rgba(186, 230, 253, 0.2)');
    halo.addColorStop(0.5, 'rgba(56, 189, 248, 0.05)');
    halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(moonX - 160, moonY - 160, 320, 320);

    // Faint horizon smog glow
    const smog = ctx.createLinearGradient(0, h * 0.62, 0, h);
    smog.addColorStop(0, 'rgba(244, 63, 94, 0)');
    smog.addColorStop(0.6, 'rgba(245, 158, 11, 0.04)');
    smog.addColorStop(1, 'rgba(34, 211, 238, 0.07)');
    ctx.fillStyle = smog;
    ctx.fillRect(0, h * 0.62, w, h * 0.38);

    // Far skyline (parallax 0.12)
    this.drawBuildingLayer(ctx, this.farBuildings, w, h, camX * 0.12, '#0d1320', '#182136', time, true);

    // Mid skyline (parallax 0.28)
    this.drawBuildingLayer(ctx, this.midBuildings, w, h, camX * 0.28, '#131a2b', '#222d47', time, false);

    // Distant flying traffic beacons along sky lanes
    for (let i = 0; i < 6; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      const spd = 55 + i * 18;
      const span = w + 260;
      const raw = ((i * 290 + time * spd * dir) % span + span) % span - 130;
      const ly = h * (0.38 + (i % 3) * 0.11);
      ctx.fillStyle = dir === 1 ? 'rgba(34, 211, 238, 0.45)' : 'rgba(244, 63, 94, 0.45)';
      ctx.fillRect(raw, ly, 16, 2);
      ctx.fillStyle = dir === 1 ? 'rgba(34, 211, 238, 0.12)' : 'rgba(244, 63, 94, 0.12)';
      ctx.fillRect(dir === 1 ? raw - 28 : raw + 16, ly, 28, 2);
    }
  }

  private drawBuildingLayer(
    ctx: CanvasRenderingContext2D,
    buildings: BuildingLayer[],
    w: number,
    h: number,
    scroll: number,
    fill: string,
    rim: string,
    time: number,
    isFar: boolean,
  ): void {
    const loopW = 2800;
    const offset = -(scroll % loopW);
    for (let pass = 0; pass < 2; pass++) {
      const base = offset + pass * loopW;
      for (const b of buildings) {
        const bx = base + b.x;
        if (bx + b.w < -40 || bx > w + 40) continue;
        const by = h - b.h * (isFar ? 0.92 : 0.72);
        ctx.fillStyle = fill;
        ctx.fillRect(bx, by, b.w, h - by);
        ctx.fillStyle = rim;
        ctx.fillRect(bx, by, b.w, 2);

        if (b.antennaH > 0) {
          const ax = bx + b.w * 0.5;
          ctx.fillStyle = rim;
          ctx.fillRect(ax - 1, by - b.antennaH, 2, b.antennaH);
          const blink = Math.sin(time * 2.4 + b.x * 0.1) > 0.35;
          if (blink) {
            ctx.fillStyle = isFar ? 'rgba(244, 63, 94, 0.6)' : 'rgba(34, 211, 238, 0.6)';
            ctx.beginPath();
            ctx.arc(ax, by - b.antennaH, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        for (const win of b.litWindows) {
          ctx.fillStyle = win.color;
          ctx.fillRect(bx + win.ox, by + win.oy, 7, 10);
        }
      }
    }
  }

  private drawRain(ctx: CanvasRenderingContext2D, w: number, h: number, dt: number): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const drop of this.rain) {
      drop.y += drop.speed * Math.min(dt, 0.05);
      drop.x -= drop.speed * 0.22 * Math.min(dt, 0.05);
      if (drop.y > h + 30) {
        drop.y = -20;
        drop.x = Math.random() * (w + 220);
      }
      if (drop.x < -30) {
        drop.x = w + 20;
      }
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - drop.len * 0.22, drop.y + drop.len);
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawPlatform(ctx: CanvasRenderingContext2D, plat: PlatformDef, time: number, bottomEdge: number): void {
    if (plat.kind === 'hazard') {
      // Glowing plasma hazard trench with pulsing warning chevrons
      const pulse = 0.72 + Math.sin(time * 8) * 0.25;
      const g = ctx.createLinearGradient(0, plat.y, 0, plat.y + plat.h);
      g.addColorStop(0, `rgba(244, 63, 94, ${pulse})`);
      g.addColorStop(0.5, 'rgba(190, 18, 60, 0.9)');
      g.addColorStop(1, 'rgba(76, 5, 25, 0.95)');
      ctx.fillStyle = g;
      ctx.fillRect(plat.x, plat.y + 8, plat.w, plat.h);
      // Energy spikes along top
      ctx.fillStyle = '#fda4af';
      for (let sx = plat.x + 4; sx < plat.x + plat.w - 8; sx += 16) {
        ctx.beginPath();
        ctx.moveTo(sx, plat.y + 10);
        ctx.lineTo(sx + 6, plat.y);
        ctx.lineTo(sx + 12, plat.y + 10);
        ctx.closePath();
        ctx.fill();
      }
      return;
    }

    if (plat.kind === 'oneway') {
      // Industrial steel catwalk with subtle amber trim
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(plat.x, plat.y, plat.w, 3);
      ctx.fillStyle = '#0f172a';
      for (let ox = plat.x + 12; ox < plat.x + plat.w - 10; ox += 20) {
        ctx.fillRect(ox, plat.y + 6, 10, 4);
      }
      // Subtle support brackets
      ctx.fillStyle = '#334155';
      ctx.fillRect(plat.x + 8, plat.y + plat.h, 8, 8);
      ctx.fillRect(plat.x + plat.w - 16, plat.y + plat.h, 8, 8);
      return;
    }

    // Solid rooftop extends cleanly downward on tall portrait viewports
    const drawH = plat.kind === 'solid' ? Math.max(plat.h, bottomEdge - plat.y) : plat.h;
    const bodyGrad = ctx.createLinearGradient(0, plat.y, 0, plat.y + Math.min(drawH, 280));
    bodyGrad.addColorStop(0, '#232e44');
    bodyGrad.addColorStop(0.22, '#171f30');
    bodyGrad.addColorStop(1, '#0d121d');
    ctx.fillStyle = bodyGrad;
    ctx.fillRect(plat.x, plat.y, plat.w, drawH);

    // Subtle recessed steel panel seams & cyberpunk structural window bays
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
    ctx.lineWidth = 1;
    for (let px = plat.x + 64; px < plat.x + plat.w - 10; px += 64) {
      ctx.beginPath();
      ctx.moveTo(px, plat.y + 12);
      ctx.lineTo(px, plat.y + drawH);
      ctx.stroke();
    }

    if (plat.kind === 'solid' && plat.w >= 160 && plat.h >= 120) {
      // Recessed horizontal beam
      ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
      ctx.fillRect(plat.x + 12, plat.y + 42, plat.w - 24, 6);
      // Sparse warm/cyan architectural vent windows for rich Neo-Industrial depth
      for (let wy = plat.y + 62; wy < plat.y + Math.min(drawH - 24, 420); wy += 44) {
        for (let wx = plat.x + 28; wx < plat.x + plat.w - 36; wx += 72) {
          const hash = Math.abs(Math.sin(wx * 0.13 + wy * 0.07));
          if (hash > 0.36) {
            ctx.fillStyle = '#0c1220';
            ctx.fillRect(wx, wy, 28, 16);
            ctx.fillStyle =
              hash > 0.82
                ? 'rgba(34, 211, 238, 0.24)'
                : hash > 0.58
                  ? 'rgba(251, 191, 36, 0.2)'
                  : 'rgba(100, 116, 139, 0.18)';
            ctx.fillRect(wx + 3, wy + 3, 22, 10);
          }
        }
      }
      // Wet rooftop reflection band just along the deck top
      ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
      ctx.fillRect(plat.x, plat.y + 2, plat.w, 3);
    }

    // Crisp concrete/metal top deck cap (high readability!)
    ctx.fillStyle = '#3b4963';
    ctx.fillRect(plat.x, plat.y, plat.w, 7);
    ctx.fillStyle = plat.climbable ? '#22d3ee' : '#64748b';
    ctx.fillRect(plat.x, plat.y, plat.w, 2);

    // Industrial hazard stripe trim just below deck on solids
    if (plat.kind === 'solid' && plat.w >= 140) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(plat.x + 8, plat.y + 12, plat.w - 16, 8);
      ctx.clip();
      ctx.fillStyle = '#101622';
      ctx.fillRect(plat.x + 8, plat.y + 12, plat.w - 16, 8);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.45)';
      for (let sx = plat.x; sx < plat.x + plat.w + 20; sx += 20) {
        ctx.beginPath();
        ctx.moveTo(sx, plat.y + 20);
        ctx.lineTo(sx + 8, plat.y + 12);
        ctx.lineTo(sx + 14, plat.y + 12);
        ctx.lineTo(sx + 6, plat.y + 20);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Distinct glowing cyan grip ribs on climbable wall-jump faces!
    if (plat.climbable) {
      ctx.fillStyle = '#0891b2';
      ctx.fillRect(plat.x, plat.y + 8, 5, plat.h - 16);
      ctx.fillRect(plat.x + plat.w - 5, plat.y + 8, 5, plat.h - 16);
      for (let gy = plat.y + 18; gy < plat.y + plat.h - 18; gy += 28) {
        ctx.fillStyle = '#67e8f9';
        ctx.fillRect(plat.x - 1, gy, 6, 10);
        ctx.fillRect(plat.x + plat.w - 5, gy, 6, 10);
      }
    }
  }

  private drawMovingPlatform(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    time: number,
  ): void {
    // Faint guide rail
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ax + w * 0.5, ay + h * 0.5);
    ctx.lineTo(bx + w * 0.5, by + h * 0.5);
    ctx.stroke();
    ctx.restore();

    // Lift deck
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(x, y, w, 4);
    // Thruster underside glow
    const glow = 0.55 + Math.sin(time * 18) * 0.2;
    ctx.fillStyle = `rgba(34, 211, 238, ${glow})`;
    ctx.fillRect(x + 12, y + h, 18, 4);
    ctx.fillRect(x + w - 30, y + h, 18, 4);
  }

  private drawSigns(ctx: CanvasRenderingContext2D, signs: SignProp[], time: number): void {
    for (const s of signs) {
      const palette = SIGN_COLORS[s.color];
      // Support pole
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(s.x + s.w * 0.5 - 2, s.y + s.h, 4, 86);
      // Sign panel
      ctx.fillStyle = palette.bg;
      ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.strokeStyle = palette.border;
      ctx.globalAlpha = 0.8 + Math.sin(time * 3 + s.x) * 0.15;
      ctx.lineWidth = 2;
      ctx.strokeRect(s.x + 1, s.y + 1, s.w - 2, s.h - 2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = palette.text;
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.text, s.x + s.w * 0.5, s.y + s.h * 0.5 + 1);
    }
  }

  private drawCheckpoints(ctx: CanvasRenderingContext2D, sim: GameSimulation): void {
    for (const cp of sim.checkpoints) {
      const col = cp.activated ? '#10b981' : '#64748b';
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(cp.x - 10, cp.y - 8, 20, 8);
      ctx.fillStyle = '#334155';
      ctx.fillRect(cp.x - 3, cp.y - 68, 6, 62);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(cp.x, cp.y - 78);
      ctx.lineTo(cp.x + 10, cp.y - 66);
      ctx.lineTo(cp.x, cp.y - 54);
      ctx.lineTo(cp.x - 10, cp.y - 66);
      ctx.closePath();
      ctx.fill();
      if (cp.activated) {
        const g = ctx.createRadialGradient(cp.x, cp.y - 66, 2, cp.x, cp.y - 66, 28);
        g.addColorStop(0, 'rgba(16, 185, 129, 0.45)');
        g.addColorStop(1, 'rgba(16, 185, 129, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(cp.x - 28, cp.y - 94, 56, 56);
      }
    }
  }

  private drawExitGate(ctx: CanvasRenderingContext2D, sim: GameSimulation): void {
    const locked = Boolean(sim.level.hasBoss && !sim.bossDefeated);
    const x = sim.level.exitX;
    const y = sim.level.exitY;
    const h = sim.level.exitH;
    const col = locked ? '#f43f5e' : '#10b981';

    // Frame arch
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x - 28, y - 10, 66, h + 10);
    ctx.fillStyle = locked ? 'rgba(244, 63, 94, 0.16)' : `rgba(16, 185, 129, ${0.22 + Math.sin(sim.worldTime * 4) * 0.08})`;
    ctx.fillRect(x - 18, y, 46, h);
    ctx.strokeStyle = col;
    ctx.lineWidth = 3;
    ctx.strokeRect(x - 18, y, 46, h);

    // Inner portal chevrons
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    const shift = (sim.worldTime * 28) % 18;
    for (let cy = y + 18; cy < y + h - 8; cy += 22) {
      const yy = cy - shift * 0.5;
      if (yy < y + 8) continue;
      ctx.beginPath();
      ctx.moveTo(x - 6, yy + 6);
      ctx.lineTo(x + 5, yy);
      ctx.lineTo(x + 16, yy + 6);
      ctx.stroke();
    }
  }

  private drawShards(ctx: CanvasRenderingContext2D, sim: GameSimulation): void {
    for (const s of sim.shards) {
      if (s.collected) continue;
      const by = s.y + Math.sin(sim.worldTime * 4 + s.bobPhase) * 5;
      ctx.save();
      ctx.translate(s.x, by);
      // Soft halo
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 20);
      g.addColorStop(0, 'rgba(251, 191, 36, 0.45)');
      g.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(-20, -20, 40, 40);
      // Faceted diamond shard
      ctx.rotate(Math.sin(sim.worldTime * 2 + s.bobPhase) * 0.12);
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(8, 0);
      ctx.lineTo(0, 11);
      ctx.lineTo(-8, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(3.5, 0);
      ctx.lineTo(0, 3);
      ctx.lineTo(-3.5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  private drawWeaponIconCanvas(ctx: CanvasRenderingContext2D, kind: WeaponKind, color: string): void {
    ctx.strokeStyle = '#070a12';
    ctx.lineWidth = 3;
    ctx.fillStyle = color;

    if (kind === 'blaster') {
      // Sleek Pulse Rifle silhouette
      ctx.beginPath();
      ctx.roundRect(-14, -5, 28, 8, 2);
      ctx.stroke();
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-10, 3, 6, 7);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(6, -3, 8, 3);
    } else if (kind === 'scatter') {
      // Chunky heavy Scattergun silhouette
      ctx.beginPath();
      ctx.roundRect(-14, -6, 26, 10, 2);
      ctx.stroke();
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-12, 4, 7, 7);
      ctx.fillRect(0, -1, 10, 4);
    } else if (kind === 'rail') {
      // Long twin-rail Lance silhouette
      ctx.beginPath();
      ctx.roundRect(-17, -4, 34, 4, 1);
      ctx.roundRect(-17, 2, 30, 3, 1);
      ctx.stroke();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-8, -1, 22, 2);
    } else {
      // Hexagonal EMP Charge core
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(10, -5);
      ctx.lineTo(10, 5);
      ctx.lineTo(0, 11);
      ctx.lineTo(-10, 5);
      ctx.lineTo(-10, -5);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
      ctx.fillStyle = '#064e3b';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a7f3d0';
      ctx.beginPath();
      ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawWeaponPickups(ctx: CanvasRenderingContext2D, sim: GameSimulation): void {
    for (const wp of sim.weaponPickups) {
      if (wp.collected) continue;
      const spec = WEAPON_SPECS[wp.kind];
      const by = wp.y - 30 + Math.sin(sim.worldTime * 3.8 + wp.bobPhase) * 5;

      // Industrial supply pedestal base
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(wp.x - 18, wp.y - 8, 36, 8);
      ctx.fillStyle = spec.color;
      ctx.fillRect(wp.x - 14, wp.y - 10, 28, 3);

      // Soft vertical beacon column
      ctx.save();
      const beam = ctx.createLinearGradient(0, wp.y - 10, 0, wp.y - 72);
      beam.addColorStop(0, `${spec.color}44`);
      beam.addColorStop(1, `${spec.color}00`);
      ctx.fillStyle = beam;
      ctx.fillRect(wp.x - 16, wp.y - 72, 32, 62);

      // Bobbing weapon icon
      ctx.translate(wp.x, by);
      this.drawWeaponIconCanvas(ctx, wp.kind, spec.color);
      ctx.restore();

      // Clear micro label above pedestal
      ctx.save();
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#070a12';
      ctx.fillText(spec.shortLabel, wp.x + 1, wp.y - 52);
      ctx.fillStyle = spec.color;
      ctx.fillText(spec.shortLabel, wp.x, wp.y - 53);
      ctx.restore();
    }
  }

  private drawGrenades(ctx: CanvasRenderingContext2D, sim: GameSimulation): void {
    for (const g of sim.grenades) {
      if (!g.active) continue;
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(sim.worldTime * 12);
      ctx.fillStyle = '#34d399';
      ctx.strokeStyle = '#070a12';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, g.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d1fae5';
      ctx.beginPath();
      ctx.arc(-2, -2, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawBeams(ctx: CanvasRenderingContext2D, sim: GameSimulation): void {
    for (const b of sim.beams) {
      const t = b.life / b.maxLife;
      ctx.save();
      ctx.globalAlpha = t;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 18 * t;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6 * t;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawEmpBlasts(ctx: CanvasRenderingContext2D, sim: GameSimulation): void {
    for (const b of sim.empBlasts) {
      const t = b.life / b.maxLife;
      ctx.save();
      ctx.globalAlpha = t * 0.25;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = t * 0.9;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 6 * t;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, sim: GameSimulation): void {
    const p = sim.player;
    if (p.deadTimer > 0 && Math.floor(p.deadTimer * 20) % 2 === 0) return;

    // Flowing cyber-scarf behind body
    if (p.scarf.length > 1) {
      ctx.save();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < p.scarf.length - 1; i++) {
        ctx.lineWidth = Math.max(2, 6.5 - i * 0.75);
        ctx.globalAlpha = Math.max(0.28, 0.92 - i * 0.1);
        ctx.beginPath();
        ctx.moveTo(p.scarf[i].x, p.scarf[i].y);
        ctx.lineTo(p.scarf[i + 1].x, p.scarf[i + 1].y);
        ctx.stroke();
      }
      ctx.restore();
    }

    const blinkSkip = p.invulnTimer > 0 && p.dashTimer <= 0 && Math.floor(p.invulnTimer * 18) % 2 === 0;
    if (blinkSkip) return;

    // Grounded contact shadow for crisp visual anchoring
    if (p.grounded) {
      ctx.fillStyle = 'rgba(7, 10, 18, 0.48)';
      ctx.beginPath();
      ctx.ellipse(p.x + p.w * 0.5, p.y + p.h + 1, 15, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    const cx = p.x + p.w * 0.5;
    const by = p.y + p.h;
    ctx.translate(cx, by);
    ctx.scale(p.scaleX * p.facing, p.scaleY);

    const flash = p.hitFlash > 0;
    const runSwing = p.grounded && Math.abs(p.vx) > 25 ? Math.sin(p.strideDist * 0.13) : 0;

    // Lean forward slightly while running
    const tilt = p.grounded ? Math.min(0.18, (Math.abs(p.vx) / 330) * 0.14) : p.onWall !== 0 ? -0.14 : 0.06;
    ctx.rotate(tilt);

    // Legs (gait-synced!)
    ctx.fillStyle = flash ? '#ffffff' : '#0f172a';
    if (p.grounded) {
      ctx.save();
      ctx.translate(-3, -14);
      ctx.rotate(runSwing * 0.55);
      ctx.fillRect(-3.5, 0, 7, 14);
      ctx.fillStyle = flash ? '#ffffff' : '#22d3ee';
      ctx.fillRect(-3.5, 11, 8, 3);
      ctx.restore();

      ctx.save();
      ctx.translate(3, -14);
      ctx.rotate(-runSwing * 0.55);
      ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
      ctx.fillRect(-3.5, 0, 7, 14);
      ctx.fillStyle = flash ? '#ffffff' : '#22d3ee';
      ctx.fillRect(-3.5, 11, 8, 3);
      ctx.restore();
    } else {
      // Dynamic air tuck legs
      ctx.fillRect(-8, -14, 7, 11);
      ctx.fillRect(1, -17, 7, 11);
    }

    // Armored jacket torso
    ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-10, -32, 20, 20, 4);
    ctx.fill();
    ctx.fillStyle = flash ? '#ffffff' : '#334155';
    ctx.fillRect(-8, -30, 16, 6);
    // Cyan chest energy core strip
    ctx.fillStyle = flash ? '#ffffff' : '#22d3ee';
    ctx.fillRect(2, -26, 4, 8);

    // Helmet head + electric cyan visor
    ctx.fillStyle = flash ? '#ffffff' : '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-9, -45, 19, 15, 5);
    ctx.fill();
    ctx.strokeStyle = flash ? '#ffffff' : '#475569';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Glowing visor slit
    ctx.fillStyle = p.isPlunging ? '#fbbf24' : '#22d3ee';
    ctx.fillRect(0, -40, 10, 4);

    // Cyber-Katana held at side / raised during windup
    ctx.save();
    ctx.translate(4, -22);
    if (p.attackPhase === 'windup') {
      ctx.rotate(-1.35);
    } else if (p.attackPhase === 'active') {
      ctx.rotate(0.45);
    } else if (p.isPlunging) {
      ctx.rotate(Math.PI * 0.5);
    } else {
      ctx.rotate(-0.4);
    }
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-2, -2, 8, 4);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(6, -1.5, 22, 3);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(6, -2, 22, 1);
    ctx.restore();

    ctx.restore();
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: EnemyEntity, time: number): void {
    ctx.save();
    const cx = e.x + e.w * 0.5;
    const cy = e.y + e.h * 0.5;

    if (e.state === 'ko') {
      const alpha = Math.max(0, e.koTimer / (e.kind === 'warden' ? 0.85 : 0.34));
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.rotate((1 - alpha) * e.facing * 2.2);
      ctx.translate(-cx, -cy);
    }

    const flash = e.hitFlash > 0;
    const tele = e.state === 'telegraph';

    // Draw laser sightline telegraph for ranged enemies!
    if (tele && (e.kind === 'drone' || e.kind === 'turret' || (e.kind === 'warden' && e.attackPhase === 0))) {
      ctx.save();
      const pulse = 0.45 + Math.sin(time * 40) * 0.3;
      ctx.strokeStyle = `rgba(244, 63, 94, ${pulse})`;
      ctx.lineWidth = e.stateTimer < 0.25 ? 2.5 : 1.4;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(e.aimAngle) * 520, cy + Math.sin(e.aimAngle) * 520);
      ctx.stroke();
      ctx.restore();
    }

    // Mini health bar above damaged normal enemies
    if (e.kind !== 'warden' && e.state !== 'ko' && e.hp < e.maxHp) {
      const bw = Math.max(28, e.w);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(cx - bw * 0.5, e.y - 11, bw, 4);
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(cx - bw * 0.5, e.y - 11, bw * (e.hp / e.maxHp), 4);
    }

    ctx.translate(cx, e.y + e.h);
    ctx.scale(e.facing, 1);

    if (e.kind === 'striker') {
      const crouch = tele ? 5 : 0;
      ctx.fillStyle = flash ? '#ffffff' : '#2b1925';
      ctx.fillRect(-9, -15 + crouch, 7, 15 - crouch);
      ctx.fillRect(2, -15 + crouch, 7, 15 - crouch);
      ctx.fillStyle = flash ? '#ffffff' : '#334155';
      ctx.beginPath();
      ctx.roundRect(-12, -35 + crouch, 24, 22, 4);
      ctx.fill();
      // Shoulder warning pauldrons
      ctx.fillStyle = tele ? '#fda4af' : '#be123c';
      ctx.fillRect(-13, -34 + crouch, 26, 6);
      // Helmet & visor
      ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
      ctx.beginPath();
      ctx.roundRect(-9, -48 + crouch, 18, 14, 4);
      ctx.fill();
      ctx.fillStyle = tele ? '#ffffff' : '#f43f5e';
      ctx.fillRect(0, -43 + crouch, 9, 4);
      // Shock baton
      ctx.fillStyle = tele ? '#fbbf24' : '#f43f5e';
      ctx.fillRect(8, -28 + crouch, tele ? 22 : 16, 4);
    } else if (e.kind === 'heavy') {
      // Tall Riot Enforcer
      ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
      ctx.fillRect(-12, -16, 9, 16);
      ctx.fillRect(3, -16, 9, 16);
      ctx.fillStyle = flash ? '#ffffff' : '#334155';
      ctx.beginPath();
      ctx.roundRect(-16, -42, 32, 28, 5);
      ctx.fill();
      ctx.fillStyle = tele ? '#fbbf24' : '#9f1239';
      ctx.fillRect(-15, -40, 30, 8);
      ctx.fillStyle = flash ? '#ffffff' : '#0f172a';
      ctx.beginPath();
      ctx.roundRect(-10, -56, 20, 15, 4);
      ctx.fill();
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(0, -50, 9, 4);
      // Frontal glowing riot shield!
      if (e.hasShield && !e.shieldBroken) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.fillRect(14, -50, 7, 46);
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(14, -50, 7, 46);
      }
    } else if (e.kind === 'drone') {
      ctx.translate(0, -e.h * 0.5);
      // Side rotor fins
      ctx.fillStyle = '#334155';
      ctx.fillRect(-22, -4, 44, 6);
      ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
      ctx.beginPath();
      ctx.roundRect(-16, -11, 32, 22, 8);
      ctx.fill();
      ctx.strokeStyle = tele ? '#fbbf24' : '#f43f5e';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Glowing eye core
      ctx.fillStyle = tele ? '#fef08a' : '#f43f5e';
      ctx.beginPath();
      ctx.arc(6, 0, tele ? 6.5 : 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === 'turret') {
      // Base mount
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-16, -14, 32, 14);
      ctx.fillStyle = '#334155';
      ctx.fillRect(-10, -28, 20, 16);
      // Rotating cannon barrel
      ctx.save();
      ctx.translate(0, -26);
      ctx.scale(e.facing, 1); // undo facing flip so aimAngle draws cleanly
      ctx.rotate(e.aimAngle);
      ctx.fillStyle = flash ? '#ffffff' : '#475569';
      ctx.fillRect(0, -6, 26, 12);
      ctx.fillStyle = tele ? '#fef08a' : '#f43f5e';
      ctx.fillRect(20, -4, 7, 8);
      ctx.restore();
    } else if (e.kind === 'warden') {
      // AEGIS WARDEN BOSS MECH
      const enraged = e.hp <= e.maxHp * 0.5;
      const accent = tele ? '#fbbf24' : enraged ? '#f43f5e' : '#38bdf8';
      ctx.translate(0, -e.h * 0.5);
      // Thruster wings
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(-48, -28);
      ctx.lineTo(-18, -36);
      ctx.lineTo(-18, 24);
      ctx.lineTo(-42, 34);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(48, -28);
      ctx.lineTo(18, -36);
      ctx.lineTo(18, 24);
      ctx.lineTo(42, 34);
      ctx.closePath();
      ctx.fill();
      // Main armored chassis
      ctx.fillStyle = flash ? '#ffffff' : '#0f172a';
      ctx.beginPath();
      ctx.roundRect(-34, -42, 68, 84, 12);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.stroke();
      // Reactor core chest
      const coreR = tele ? 15 + Math.sin(time * 36) * 3 : 12;
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(0, -2, coreR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, -2, coreR * 0.45, 0, Math.PI * 2);
      ctx.fill();
      // Visor crown
      ctx.fillStyle = enraged ? '#f43f5e' : '#fbbf24';
      ctx.fillRect(-20, -30, 40, 6);
    }

    // Telegraph "!" warning marker above melee attackers
    if (tele && e.state !== 'ko') {
      ctx.scale(e.facing, 1); // keep text unflipped
      ctx.fillStyle = '#fbbf24';
      ctx.font = '800 18px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', 0, -e.h - 14);
    }

    ctx.restore();
  }

  private drawSlashVisuals(ctx: CanvasRenderingContext2D, sim: GameSimulation): void {
    for (const s of sim.slashVisuals) {
      const t = s.life / s.maxLife;
      ctx.save();
      ctx.globalAlpha = t;
      const cx = s.x + s.w * 0.5;
      const cy = s.y + s.h * 0.5;
      if (s.step === 4) {
        // Plunge shockwave arc
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 6 * t;
        ctx.beginPath();
        ctx.ellipse(cx, cy + 8, s.w * (0.65 + (1 - t) * 0.35), 14 * t, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.translate(cx, cy);
        ctx.scale(s.facing, s.step === 2 ? -1 : 1);
        ctx.strokeStyle = s.step === 3 ? '#fbbf24' : '#22d3ee';
        ctx.lineWidth = (s.step === 3 ? 13 : 9) * t;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-s.w * 0.25, 0, s.w * 0.58, -1.05, 0.95);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = (s.step === 3 ? 5 : 3) * t;
        ctx.beginPath();
        ctx.arc(-s.w * 0.22, 0, s.w * 0.55, -0.85, 0.78);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, sim: GameSimulation): void {
    for (const pr of sim.projectiles) {
      if (!pr.active) continue;
      ctx.save();
      const ang = Math.atan2(pr.vy, pr.vx);
      ctx.translate(pr.x, pr.y);
      ctx.rotate(ang);
      // Outer energy glow
      ctx.fillStyle = pr.color;
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.ellipse(-4, 0, pr.radius * 2.2, pr.radius * 1.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      // Bright core bolt
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, pr.radius * 1.35, pr.radius * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(1, 0, pr.radius * 0.7, pr.radius * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, sim: GameSimulation): void {
    for (const pt of sim.particles) {
      if (!pt.active) continue;
      const ratio = pt.life / pt.maxLife;
      ctx.save();
      ctx.globalAlpha = ratio;
      if (pt.kind === 'ring') {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 3 * ratio;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (1 + (1 - ratio) * 1.4), 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = pt.color;
        const sz = pt.size * (pt.kind === 'dust' ? 1 + (1 - ratio) * 0.6 : ratio);
        ctx.fillRect(pt.x - sz * 0.5, pt.y - sz * 0.5, sz, sz);
      }
      ctx.restore();
    }
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, sim: GameSimulation): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ft of sim.floatingTexts) {
      if (!ft.active) continue;
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.8);
      ctx.globalAlpha = alpha;
      const px = Math.round(14 * ft.scale);
      ctx.font = `800 ${px}px "Barlow Condensed", sans-serif`;
      ctx.fillStyle = '#070a12';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1.5);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }
}
