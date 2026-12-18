import { ENEMY_BASE_X, ERAS, GROUND_Y_RATIO, PLAYER_BASE_X, WORLD_WIDTH } from './data';
import { isTideLow } from './rules';
import { BattleSimulation } from './simulation';
import { BattleUnitEntity, TerrainZone } from './types';

export class BattleRenderer {
  private bgCache: Partial<Record<string, HTMLImageElement>> = {};
  private rainDrops: { x: number; y: number; len: number; speed: number }[] = [];
  private clouds: { x: number; y: number; w: number; speed: number }[] = [];
  private birds: { x: number; y: number; flap: number; speed: number }[] = [];
  private vigGrad: CanvasGradient | null = null;
  private vigW = 0;
  private vigH = 0;

  constructor() {
    for (let i = 0; i < 48; i++) {
      this.rainDrops.push({
        x: Math.random() * 1400,
        y: Math.random() * 800,
        len: 12 + Math.random() * 16,
        speed: 480 + Math.random() * 260,
      });
    }
    for (let i = 0; i < 5; i++) {
      this.clouds.push({
        x: Math.random() * WORLD_WIDTH,
        y: 55 + Math.random() * 120,
        w: 110 + Math.random() * 120,
        speed: 12 + Math.random() * 16,
      });
    }
    for (let i = 0; i < 4; i++) {
      this.birds.push({
        x: Math.random() * WORLD_WIDTH,
        y: 70 + Math.random() * 120,
        flap: Math.random() * Math.PI * 2,
        speed: 28 + Math.random() * 24,
      });
    }
  }

  private getBgImage(url: string): HTMLImageElement | null {
    if (typeof Image === 'undefined') return null;
    if (!this.bgCache[url]) {
      const img = new Image();
      img.src = url;
      this.bgCache[url] = img;
    }
    const img = this.bgCache[url]!;
    return img.complete && img.naturalWidth > 0 ? img : null;
  }

  public render(ctx: CanvasRenderingContext2D, sim: BattleSimulation, width: number, height: number) {
    const era = ERAS[sim.stage.era];
    const groundY = Math.round(height * GROUND_Y_RATIO);
    sim.viewportWorldW = width;

    ctx.save();
    ctx.translate(sim.shakeX, sim.shakeY);

    // 1. Background image / parallax layer
    const bgImg = this.getBgImage(era.bgImage);
    if (bgImg) {
      const scale = Math.max(height / bgImg.naturalHeight, (width + 320) / bgImg.naturalWidth);
      const drawW = bgImg.naturalWidth * scale;
      const drawH = bgImg.naturalHeight * scale;
      const maxCam = Math.max(1, WORLD_WIDTH - width);
      const panRatio = sim.cameraX / maxCam;
      const bgX = -panRatio * Math.max(0, drawW - width);
      ctx.drawImage(bgImg, bgX, height - drawH, drawW, drawH);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, '#3a2b1d');
      grad.addColorStop(0.65, '#8a6842');
      grad.addColorStop(1, '#2c1e12');
      ctx.fillStyle = grad;
      ctx.fillRect(-20, -20, width + 40, height + 40);
    }

    // Weather / Boss atmospheric overlay
    if (sim.stage.weather === 'storm' || sim.bossWarningTimer > 0) {
      ctx.fillStyle = sim.bossWarningTimer > 0 ? 'rgba(65, 16, 12, 0.28)' : 'rgba(20, 32, 42, 0.28)';
      ctx.fillRect(-20, -20, width + 40, height + 40);
    } else if (sim.stage.weather === 'mist') {
      ctx.fillStyle = 'rgba(232, 224, 200, 0.14)';
      ctx.fillRect(-20, -20, width + 40, height + 40);
    }

    // Ambient clouds & Lac birds
    this.drawSkyLife(ctx, sim, width);

    // 2. World space camera transform
    ctx.save();
    ctx.translate(-sim.cameraX, 0);

    // Ground battle lane (woodblock earth strip with texture lines)
    ctx.fillStyle = era.groundColor;
    ctx.fillRect(-40, groundY, WORLD_WIDTH + 80, height - groundY + 60);
    ctx.fillStyle = era.groundLineColor;
    ctx.fillRect(-40, groundY, WORLD_WIDTH + 80, 5);
    // Subtle woodblock earth striations
    ctx.strokeStyle = 'rgba(28, 19, 12, 0.28)';
    ctx.lineWidth = 2;
    for (let x = 0; x < WORLD_WIDTH; x += 68) {
      ctx.beginPath();
      ctx.moveTo(x, groundY + 18 + (x % 3) * 8);
      ctx.lineTo(x + 36, groundY + 18 + (x % 3) * 8);
      ctx.stroke();
    }

    // 3. Terrain zones (Rice Paddy, Bamboo Grove, Hills, Citadel, Bạch Đằng Stakes!)
    for (const z of sim.stage.terrainZones) {
      this.drawTerrainZone(ctx, z, groundY, sim.time, sim.tideLevel);
    }

    // 4. Bases
    this.drawBase(ctx, PLAYER_BASE_X, groundY, true, sim);
    this.drawBase(ctx, ENEMY_BASE_X, groundY, false, sim);

    // 5. Unity Aura ground resonance ring
    if (sim.unityActive) {
      const auraGrad = ctx.createRadialGradient(
        sim.cameraX + width * 0.45,
        groundY + 4,
        12,
        sim.cameraX + width * 0.45,
        groundY + 4,
        240
      );
      auraGrad.addColorStop(0, 'rgba(242, 190, 73, 0.24)');
      auraGrad.addColorStop(1, 'rgba(242, 190, 73, 0)');
      ctx.fillStyle = auraGrad;
      ctx.fillRect(sim.cameraX, groundY - 22, width, 44);
    }

    // 6. Units sorted subtly by laneOffset for natural 2.5D depth
    const sorted = [...sim.units].sort((a, b) => a.laneOffset - b.laneOffset);
    for (const u of sorted) {
      this.drawUnit(ctx, u, groundY + u.laneOffset * 0.85, sim.time);
    }

    // 7. Projectiles
    for (const p of sim.projectiles) {
      if (!p.active) continue;
      this.drawProjectile(ctx, p, groundY);
    }

    // 8. Pooled particles
    for (const pt of sim.particles) {
      if (!pt.active) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.alpha);
      if (pt.kind === 'shockwave') {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(pt.x, groundY + pt.y, pt.size, pt.size * 0.25, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pt.kind === 'water') {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, groundY + pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = pt.color;
        ctx.translate(pt.x, groundY + pt.y);
        ctx.rotate(pt.rotation);
        ctx.fillRect(-pt.size * 0.5, -pt.size * 0.5, pt.size, pt.size);
      }
      ctx.restore();
    }

    // 9. Floating damage / callout numbers
    ctx.textAlign = 'center';
    for (const ft of sim.floatingTexts) {
      if (!ft.active) continue;
      const alpha = Math.max(0, 1 - ft.life / ft.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${Math.round(14 * ft.scale)}px "Be Vietnam Pro", sans-serif`;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(20, 12, 8, 0.9)';
      ctx.strokeText(ft.text, ft.x, groundY + ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, groundY + ft.y);
      ctx.restore();
    }

    ctx.restore(); // exit world space

    // 10. Foreground rain on storm stages
    if (sim.stage.weather === 'storm' && sim.save.settings.effectQuality !== 'low') {
      ctx.strokeStyle = 'rgba(210, 228, 240, 0.35)';
      ctx.lineWidth = 1.4;
      const t = sim.time;
      ctx.beginPath();
      for (const r of this.rainDrops) {
        const rx = ((r.x - t * 140) % (width + 100) + width + 100) % (width + 100) - 50;
        const ry = ((r.y + t * r.speed) % (height + 60)) - 30;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 5, ry + r.len);
      }
      ctx.stroke();
    }

    // Subtle cached ink vignette at edges for woodblock framing
    if (!this.vigGrad || this.vigW !== width || this.vigH !== height) {
      this.vigW = width;
      this.vigH = height;
      const g = ctx.createRadialGradient(
        width * 0.5,
        height * 0.45,
        Math.min(width, height) * 0.35,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.72
      );
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(16, 10, 6, 0.36)');
      this.vigGrad = g;
    }
    ctx.fillStyle = this.vigGrad;
    ctx.fillRect(0, 0, width, height);

    ctx.restore();
  }

  private drawSkyLife(ctx: CanvasRenderingContext2D, sim: BattleSimulation, width: number) {
    ctx.fillStyle = 'rgba(255, 244, 214, 0.28)';
    for (const c of this.clouds) {
      const cx = ((c.x + sim.time * c.speed - sim.cameraX * 0.25) % (width + 300) + (width + 300)) % (width + 300) - 150;
      ctx.beginPath();
      ctx.ellipse(cx, c.y, c.w * 0.5, 16, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + c.w * 0.22, c.y - 10, c.w * 0.28, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(35, 22, 14, 0.55)';
    ctx.lineWidth = 1.6;
    for (const b of this.birds) {
      const bx = ((b.x + sim.time * b.speed - sim.cameraX * 0.35) % (width + 200) + (width + 200)) % (width + 200) - 100;
      const by = b.y + Math.sin(sim.time * 2 + b.flap) * 8;
      const wing = Math.sin(sim.time * 7 + b.flap) * 5;
      ctx.beginPath();
      ctx.moveTo(bx - 8, by + wing);
      ctx.quadraticCurveTo(bx - 3, by - 4, bx, by);
      ctx.quadraticCurveTo(bx + 3, by - 4, bx + 8, by + wing);
      ctx.stroke();
    }
  }

  private drawTerrainZone(
    ctx: CanvasRenderingContext2D,
    z: TerrainZone,
    groundY: number,
    time: number,
    tideLevel: number
  ) {
    const w = z.xEnd - z.xStart;
    if (z.type === 'rice_paddy') {
      ctx.fillStyle = 'rgba(218, 178, 52, 0.42)';
      ctx.fillRect(z.xStart, groundY - 4, w, 18);
      ctx.strokeStyle = '#6f5116';
      ctx.lineWidth = 2;
      for (let x = z.xStart + 10; x < z.xEnd - 8; x += 14) {
        const sway = Math.sin(time * 2.4 + x * 0.08) * 3.5;
        ctx.beginPath();
        ctx.moveTo(x, groundY + 2);
        ctx.quadraticCurveTo(x + sway * 0.6, groundY - 12, x + sway, groundY - 22);
        ctx.stroke();
        ctx.fillStyle = '#e8b93a';
        ctx.beginPath();
        ctx.ellipse(x + sway, groundY - 22, 2.5, 5, 0.25, 0, Math.PI * 2);
        ctx.fill();
      }
      this.drawZoneTag(ctx, z.xStart + w * 0.5, groundY + 34, z.label, '#f2be49');
    } else if (z.type === 'bamboo_grove') {
      ctx.fillStyle = 'rgba(42, 92, 62, 0.26)';
      ctx.fillRect(z.xStart, groundY - 10, w, 24);
      for (let x = z.xStart + 12; x < z.xEnd - 10; x += 22) {
        const sway = Math.sin(time * 1.8 + x * 0.06) * 4;
        ctx.strokeStyle = '#1f4d32';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(x, groundY + 2);
        ctx.quadraticCurveTo(x + sway * 0.5, groundY - 48, x + sway, groundY - 92);
        ctx.stroke();
        // bamboo leaves
        ctx.fillStyle = '#387d52';
        ctx.beginPath();
        ctx.ellipse(x + sway - 8, groundY - 76, 11, 3.5, -0.35, 0, Math.PI * 2);
        ctx.ellipse(x + sway + 9, groundY - 84, 12, 3.5, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      this.drawZoneTag(ctx, z.xStart + w * 0.5, groundY + 34, z.label, '#6ed198');
    } else if (z.type === 'hill') {
      ctx.fillStyle = 'rgba(138, 108, 68, 0.52)';
      ctx.beginPath();
      ctx.moveTo(z.xStart - 20, groundY + 6);
      ctx.quadraticCurveTo(z.xStart + w * 0.5, groundY - 38, z.xEnd + 20, groundY + 6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#3d2a16';
      ctx.lineWidth = 2;
      ctx.stroke();
      this.drawZoneTag(ctx, z.xStart + w * 0.5, groundY + 34, z.label, '#f2d388');
    } else if (z.type === 'citadel_rampart') {
      ctx.fillStyle = 'rgba(120, 82, 48, 0.45)';
      ctx.fillRect(z.xStart, groundY - 26, w, 30);
      ctx.strokeStyle = '#3d2414';
      ctx.lineWidth = 2.5;
      for (let x = z.xStart; x < z.xEnd; x += 26) {
        ctx.fillStyle = '#6e492c';
        ctx.fillRect(x, groundY - 32, 18, 10);
        ctx.strokeRect(x, groundY - 32, 18, 10);
      }
      this.drawZoneTag(ctx, z.xStart + w * 0.5, groundY + 34, z.label, '#e89d58');
    } else if (z.type === 'bach_dang_stakes') {
      const low = isTideLow(tideLevel);
      const waterRise = tideLevel * 26;
      // Wooden iron-tipped stakes sticking up higher when tide is low
      for (let x = z.xStart + 14; x < z.xEnd - 10; x += 26) {
        const lean = x % 2 === 0 ? 5 : -5;
        const stakeH = 34 + (x % 3) * 8;
        ctx.strokeStyle = low ? '#21140d' : 'rgba(33, 20, 13, 0.45)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(x, groundY + 8);
        ctx.lineTo(x + lean, groundY - stakeH + waterRise * 0.85);
        ctx.stroke();
        // Sharpened iron tip
        ctx.fillStyle = low ? '#d8e3e8' : 'rgba(160, 190, 205, 0.45)';
        ctx.beginPath();
        ctx.moveTo(x + lean - 3, groundY - stakeH + waterRise * 0.85);
        ctx.lineTo(x + lean + 1, groundY - stakeH - 10 + waterRise * 0.85);
        ctx.lineTo(x + lean + 4, groundY - stakeH + waterRise * 0.85);
        ctx.closePath();
        ctx.fill();
      }
      // Animated tide water overlay
      ctx.fillStyle = low ? 'rgba(42, 96, 118, 0.42)' : 'rgba(30, 82, 104, 0.68)';
      ctx.fillRect(z.xStart - 10, groundY - waterRise + 6, w + 20, waterRise + 18);
      ctx.strokeStyle = 'rgba(220, 240, 248, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = z.xStart - 10; x <= z.xEnd + 10; x += 18) {
        const wave = Math.sin(time * 3.8 + x * 0.06) * 3;
        const wy = groundY - waterRise + 6 + wave;
        if (x === z.xStart - 10) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
      this.drawZoneTag(
        ctx,
        z.xStart + w * 0.5,
        groundY + 34,
        low ? 'CỌC BẠCH ĐẰNG · NƯỚC RÒNG!' : 'Bãi Cọc (Đợi nước ròng)',
        low ? '#7ae4f5' : '#9eb8c4'
      );
    }
  }

  private drawZoneTag(ctx: CanvasRenderingContext2D, x: number, y: number, label: string, color: string) {
    ctx.save();
    ctx.font = '600 11px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(20, 12, 8, 0.85)';
    ctx.strokeText(label, x, y);
    ctx.fillStyle = color;
    ctx.fillText(label, x, y);
    ctx.restore();
  }

  private drawBase(ctx: CanvasRenderingContext2D, x: number, groundY: number, isPlayer: boolean, sim: BattleSimulation) {
    const flash = isPlayer ? sim.playerBaseFlash : sim.enemyBaseFlash;
    const hp = isPlayer ? sim.playerBaseHp : sim.enemyBaseHp;
    const maxHp = isPlayer ? sim.playerBaseMaxHp : sim.enemyBaseMaxHp;
    const ratio = maxHp > 0 ? Math.max(0, hp / maxHp) : 0;

    ctx.save();
    ctx.translate(x, groundY);

    // Shadow
    ctx.fillStyle = 'rgba(18, 10, 5, 0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 76, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Main wall body
    ctx.fillStyle = flash > 0.2 ? '#fff4d4' : isPlayer ? '#5e3d24' : '#332c38';
    ctx.strokeStyle = '#1b110b';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.rect(-58, -118, 116, 122);
    ctx.fill();
    ctx.stroke();

    // Wooden gate arch
    ctx.fillStyle = '#21140d';
    ctx.beginPath();
    ctx.arc(0, -18, 22, Math.PI, 0);
    ctx.lineTo(22, 4);
    ctx.lineTo(-22, 4);
    ctx.closePath();
    ctx.fill();

    // Curved traditional Vietnamese roof for Player fortress / spiky dark roof for Enemy
    ctx.fillStyle = isPlayer ? '#a82820' : '#252630';
    ctx.beginPath();
    if (isPlayer) {
      ctx.moveTo(-82, -114);
      ctx.quadraticCurveTo(0, -172, 82, -114);
      ctx.lineTo(68, -108);
      ctx.lineTo(-68, -108);
    } else {
      ctx.moveTo(-76, -112);
      ctx.lineTo(-42, -158);
      ctx.lineTo(0, -138);
      ctx.lineTo(42, -158);
      ctx.lineTo(76, -112);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dong Son Bronze Drum medallion on Player base
    if (isPlayer) {
      ctx.fillStyle = '#d99b26';
      ctx.beginPath();
      ctx.arc(0, -80, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#825014';
      ctx.beginPath();
      ctx.arc(0, -80, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fluttering war banner
    const wave = Math.sin(sim.time * 4.5 + (isPlayer ? 0 : 2)) * 8;
    ctx.strokeStyle = '#332012';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(isPlayer ? 36 : -36, -118);
    ctx.lineTo(isPlayer ? 36 : -36, -192);
    ctx.stroke();

    ctx.fillStyle = isPlayer ? '#c92e24' : '#433852';
    ctx.beginPath();
    const fx = isPlayer ? 36 : -36;
    const fdir = isPlayer ? 1 : -1;
    ctx.moveTo(fx, -192);
    ctx.quadraticCurveTo(fx + fdir * 26, -184 + wave, fx + fdir * 48, -176 - wave * 0.4);
    ctx.lineTo(fx + fdir * 38, -162 + wave * 0.3);
    ctx.lineTo(fx, -156);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // World HP bar above base
    const bw = 96;
    ctx.fillStyle = 'rgba(18, 12, 8, 0.85)';
    ctx.fillRect(-bw / 2 - 2, -214, bw + 4, 12);
    ctx.fillStyle = isPlayer ? '#3fa66c' : '#d93b30';
    ctx.fillRect(-bw / 2, -212, bw * ratio, 8);
    ctx.strokeStyle = '#d99b26';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-bw / 2 - 2, -214, bw + 4, 12);

    ctx.restore();
  }

  private drawUnit(ctx: CanvasRenderingContext2D, u: BattleUnitEntity, groundY: number, time: number) {
    ctx.save();
    ctx.translate(u.x, groundY + u.y);

    // Subtle ground contact shadow
    ctx.fillStyle = u.inBamboo ? 'rgba(14, 34, 20, 0.42)' : 'rgba(20, 12, 6, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0, 3, u.width * 0.56, Math.max(4, u.width * 0.16), 0, 0, Math.PI * 2);
    ctx.fill();

    // Unity / Buff golden halo under feet
    if (u.buffTimer > 0 || u.isHero) {
      ctx.strokeStyle = u.buffTimer > 0 ? 'rgba(242, 190, 73, 0.78)' : 'rgba(242, 190, 73, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 3, u.width * 0.68, Math.max(6, u.width * 0.2), 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Boss Telegraph warning ring
    if (u.isBoss && u.bossTelegraphTimer && u.bossTelegraphTimer > 0) {
      const pulse = 0.55 + Math.sin(time * 24) * 0.35;
      ctx.strokeStyle = `rgba(235, 64, 48, ${pulse})`;
      ctx.fillStyle = `rgba(235, 64, 48, ${pulse * 0.22})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(-65, 2, 165, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // KO topple rotation
    if (u.anim === 'death') {
      const fall = Math.min(1, (1 - u.deathTimer / (u.isBoss ? 1.2 : 0.45)) * 1.4);
      ctx.globalAlpha = Math.max(0, 1 - fall * 0.85);
      ctx.rotate(-u.facing * fall * Math.PI * 0.48);
    }

    ctx.scale(u.facing * u.squashX, u.squashY);

    // Specialized vehicle/creature renderers
    if (u.visualKey === 'elephant' || u.visualKey === 'elephant_armored') {
      this.drawElephant(ctx, u, time);
    } else if (u.visualKey === 'fire_wagon') {
      this.drawFireWagon(ctx, u, time);
    } else if (u.visualKey === 'escort_cart') {
      this.drawEscortCart(ctx, u, time);
    } else if (u.visualKey === 'boss_ma_vien') {
      this.drawBossChariot(ctx, u, time);
    } else {
      this.drawArticulatedWarrior(ctx, u, time);
    }

    ctx.restore();

    // Unit HP bar (shown when damaged, hero, or elite)
    if (u.hp > 0 && (u.hp < u.maxHp || u.isHero || u.isElite || u.isBoss || u.isEscort)) {
      const bw = u.isBoss ? 86 : u.isHero ? 50 : u.role === 'special' ? 54 : 32;
      const by = groundY + u.y - u.height - (u.isBoss ? 24 : 14);
      ctx.fillStyle = 'rgba(18, 11, 7, 0.85)';
      ctx.fillRect(u.x - bw / 2 - 1, by - 1, bw + 2, 7);
      ctx.fillStyle = u.faction === 'player' ? (u.isHero ? '#f2be49' : '#43b572') : '#d93b30';
      ctx.fillRect(u.x - bw / 2, by, bw * Math.max(0, u.hp / u.maxHp), 5);
    }

    // Stun indicator
    if (u.stunTimer > 0 && u.hp > 0) {
      ctx.save();
      ctx.font = '700 12px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd452';
      ctx.fillText('★', u.x + Math.sin(time * 9) * 8, groundY + u.y - u.height - 20);
      ctx.restore();
    }
  }

  private drawArticulatedWarrior(ctx: CanvasRenderingContext2D, u: BattleUnitEntity, time: number) {
    const s = u.height / 58;
    const isMoving = u.anim === 'walk' || u.anim === 'run';
    const swing = isMoving ? Math.sin(u.walkCycle) * 11 : 0;
    const bob = isMoving ? Math.abs(Math.sin(u.walkCycle)) * 3.5 : Math.sin(time * 3 + u.uid) * 1.4;

    // Attack pose angles
    let armAngle = 0.25;
    if (u.anim === 'attack' || u.anim === 'heavyAttack') {
      const p = Math.min(1, u.animTimer / Math.max(0.08, u.attackWindup + 0.14));
      if (p < 0.45) {
        // Anticipation windup
        armAngle = -1.25 * (p / 0.45);
      } else {
        // Strike forward
        armAngle = -1.25 + 2.35 * ((p - 0.45) / 0.55);
      }
    } else if (u.anim === 'block') {
      armAngle = -0.35;
    }

    const bodyCol = u.hitFlash > 0.25 ? '#fff6e0' : u.primaryColor;
    const accCol = u.hitFlash > 0.25 ? '#ffffff' : u.secondaryColor;
    const ink = '#1a110b';

    ctx.scale(s, s);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Flowing cape for heroes & elites & bosses
    if (u.isHero || u.isElite || u.isBoss) {
      const wave = Math.sin(time * 6 + u.uid) * 7;
      ctx.fillStyle = u.isBoss ? '#6e1d19' : '#c92e24';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-4, -38 - bob);
      ctx.quadraticCurveTo(-22, -26 + wave, -28, -8 - wave * 0.4);
      ctx.lineTo(-10, -10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Legs (articulated thighs + calves with ink outline)
    ctx.strokeStyle = ink;
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(-2, -19 - bob);
    ctx.lineTo(-2 - swing * 0.9, -2);
    ctx.moveTo(2, -19 - bob);
    ctx.lineTo(2 + swing * 0.9, -2);
    ctx.stroke();

    ctx.strokeStyle = bodyCol;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(-2, -19 - bob);
    ctx.lineTo(-2 - swing * 0.9, -2);
    ctx.moveTo(2, -19 - bob);
    ctx.lineTo(2 + swing * 0.9, -2);
    ctx.stroke();

    // Torso armor tunic (distinct silhouette!)
    ctx.fillStyle = bodyCol;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-9, -39 - bob);
    ctx.lineTo(9, -39 - bob);
    ctx.lineTo(11, -17 - bob);
    ctx.lineTo(-11, -17 - bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Waist sash / belt
    ctx.fillStyle = accCol;
    ctx.fillRect(-10, -24 - bob, 20, 5);
    ctx.strokeRect(-10, -24 - bob, 20, 5);

    // Head
    ctx.fillStyle = u.hitFlash > 0.25 ? '#ffffff' : u.faction === 'player' ? '#e5be96' : '#c9b5a6';
    ctx.beginPath();
    ctx.arc(0, -47 - bob, 8.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Era-distinctive helmet / hat
    this.drawHeadgear(ctx, u, bob, accCol, ink);

    // Weapon arm & weapon
    ctx.save();
    ctx.translate(4, -35 - bob);
    ctx.rotate(armAngle);

    if (u.role === 'farmer') {
      // Bamboo carrying pole / hoe
      ctx.strokeStyle = '#6e4f2d';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(22, 0);
      ctx.stroke();
      if ((u.farmerCarry ?? 0) > 0) {
        ctx.fillStyle = '#e8b93a';
        ctx.beginPath();
        ctx.arc(-14, 10, 6.5, 0, Math.PI * 2);
        ctx.arc(16, 10, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (u.role === 'ranged') {
      // Crossbow / bow
      ctx.strokeStyle = u.weaponColor;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(18, 0);
      ctx.moveTo(12, -10);
      ctx.quadraticCurveTo(18, 0, 12, 10);
      ctx.stroke();
    } else if (u.isHero) {
      // Thánh Gióng Iron Staff / Trần Hưng Đạo Dragon Sword
      ctx.strokeStyle = u.heroId === 'thanh_giong' ? '#3d3936' : '#e0e6eb';
      ctx.lineWidth = u.heroId === 'thanh_giong' ? 5.5 : 4;
      ctx.beginPath();
      ctx.moveTo(-6, 4);
      ctx.lineTo(36, -6);
      ctx.stroke();
      if (u.heroId === 'thanh_giong') {
        ctx.strokeStyle = '#f2be49';
        ctx.lineWidth = 2;
        ctx.strokeRect(24, -8, 6, 8);
      }
    } else if (u.isBoss) {
      // Massive trident / glaive
      ctx.strokeStyle = '#2d3b42';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-10, 6);
      ctx.lineTo(42, -8);
      ctx.stroke();
      ctx.fillStyle = u.weaponColor;
      ctx.beginPath();
      ctx.moveTo(34, -15);
      ctx.lineTo(52, -10);
      ctx.lineTo(34, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      // Spear / Halberd / Blade
      ctx.strokeStyle = '#6e4c2a';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-8, 2);
      ctx.lineTo(u.visualKey.includes('blade') ? 22 : 34, 0);
      ctx.stroke();
      ctx.fillStyle = u.weaponColor;
      ctx.beginPath();
      const tipX = u.visualKey.includes('blade') ? 22 : 34;
      ctx.moveTo(tipX - 6, -4);
      ctx.lineTo(tipX + 10, 0);
      ctx.lineTo(tipX - 6, 4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Weapon trail arc on active swing
    if (u.weaponTrailAlpha > 0.1) {
      ctx.strokeStyle = u.isHero || u.isBoss ? `rgba(242, 190, 73, ${u.weaponTrailAlpha})` : `rgba(255, 240, 200, ${u.weaponTrailAlpha * 0.7})`;
      ctx.lineWidth = u.isHero ? 5 : 3;
      ctx.beginPath();
      ctx.arc(8, 0, u.isHero ? 36 : 26, -0.9, 0.7);
      ctx.stroke();
    }
    ctx.restore();

    // Shield for defense units
    if (u.role === 'defense') {
      ctx.fillStyle = accCol;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.6;
      if (u.visualKey === 'hv_shield') {
        // Round Dong Son bronze drum shield
        ctx.beginPath();
        ctx.arc(12, -28 - bob, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#5e3c14';
        ctx.beginPath();
        ctx.arc(12, -28 - bob, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Tall wooden/metal tower shield
        ctx.beginPath();
        ctx.roundRect(6, -43 - bob, 14, 32, 4);
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  private drawHeadgear(ctx: CanvasRenderingContext2D, u: BattleUnitEntity, bob: number, accCol: string, ink: string) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    if (u.role === 'farmer') {
      // Nón lá!
      ctx.fillStyle = '#e5cf93';
      ctx.beginPath();
      ctx.moveTo(-15, -49 - bob);
      ctx.lineTo(0, -63 - bob);
      ctx.lineTo(15, -49 - bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (u.isHero && u.heroId === 'thanh_giong') {
      // Golden Sun Crest Bronze Helmet with Lac feathers
      ctx.fillStyle = '#c98a1c';
      ctx.beginPath();
      ctx.arc(0, -49 - bob, 9.5, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#b82921';
      ctx.beginPath();
      ctx.moveTo(-3, -58 - bob);
      ctx.lineTo(-10, -72 - bob);
      ctx.lineTo(0, -64 - bob);
      ctx.lineTo(4, -74 - bob);
      ctx.lineTo(6, -58 - bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (u.isHero || u.isBoss) {
      // Horned / Dragon crested commander helm
      ctx.fillStyle = accCol;
      ctx.beginPath();
      ctx.arc(0, -50 - bob, 10, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-4, -58 - bob);
      ctx.lineTo(0, -72 - bob);
      ctx.lineTo(5, -58 - bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (u.visualKey.startsWith('hv_')) {
      // Lạc Việt feather crest
      ctx.fillStyle = accCol;
      ctx.beginPath();
      ctx.moveTo(-9, -49 - bob);
      ctx.quadraticCurveTo(0, -58 - bob, 9, -49 - bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#d9a441';
      ctx.beginPath();
      ctx.moveTo(0, -55 - bob);
      ctx.lineTo(-4, -66 - bob);
      ctx.moveTo(2, -55 - bob);
      ctx.lineTo(5, -65 - bob);
      ctx.stroke();
    } else {
      // Traditional conical iron/bamboo helmet
      ctx.fillStyle = u.faction === 'player' ? accCol : '#4f4a5c';
      ctx.beginPath();
      ctx.moveTo(-10, -49 - bob);
      ctx.lineTo(0, -61 - bob);
      ctx.lineTo(10, -49 - bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  private drawElephant(ctx: CanvasRenderingContext2D, u: BattleUnitEntity, time: number) {
    const isMoving = u.anim === 'walk' || u.anim === 'run';
    const step = isMoving ? Math.sin(u.walkCycle * 0.7) * 8 : 0;
    const bodyBob = isMoving ? Math.abs(Math.sin(u.walkCycle * 0.7)) * 3 : Math.sin(time * 2) * 1.5;
    const armored = u.visualKey === 'elephant_armored';
    const ink = '#1a110b';
    const skinCol = u.hitFlash > 0.25 ? '#fff3d4' : u.primaryColor;

    // Thick legs
    ctx.fillStyle = skinCol;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.fillRect(-26 - step * 0.6, -26, 14, 28);
    ctx.strokeRect(-26 - step * 0.6, -26, 14, 28);
    ctx.fillRect(10 + step * 0.6, -26, 14, 28);
    ctx.strokeRect(10 + step * 0.6, -26, 14, 28);

    // Massive body
    ctx.beginPath();
    ctx.ellipse(-2, -46 - bodyBob, 38, 25, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Head
    ctx.beginPath();
    ctx.arc(32, -52 - bodyBob, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Ear
    ctx.fillStyle = '#5e554a';
    ctx.beginPath();
    ctx.ellipse(21, -50 - bodyBob, 11, 16, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Trunk
    const trunkLift = u.anim === 'heavyAttack' ? -18 : Math.sin(time * 3 + u.uid) * 4;
    ctx.strokeStyle = skinCol;
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(46, -46 - bodyBob);
    ctx.quadraticCurveTo(58, -32 - bodyBob + trunkLift, 52, -16 - bodyBob + trunkLift);
    ctx.stroke();

    // Tusks
    ctx.strokeStyle = '#f3e6c9';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(42, -42 - bodyBob);
    ctx.quadraticCurveTo(60, -34 - bodyBob, 66, -44 - bodyBob);
    ctx.stroke();

    // Crimson/gold war caparison blanket
    ctx.fillStyle = armored ? '#8f2c22' : u.secondaryColor;
    ctx.strokeStyle = '#f2be49';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-22, -68 - bodyBob, 42, 24, 6);
    ctx.fill();
    ctx.stroke();

    // Mahout rider silhouette + flag
    ctx.fillStyle = '#d99b26';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-2, -78 - bodyBob, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c92e24';
    ctx.fillRect(-16, -96 - bodyBob, 3, 28);
    ctx.beginPath();
    ctx.moveTo(-13, -96 - bodyBob);
    ctx.lineTo(-34, -89 - bodyBob + Math.sin(time * 6) * 3);
    ctx.lineTo(-13, -82 - bodyBob);
    ctx.closePath();
    ctx.fill();
  }

  private drawFireWagon(ctx: CanvasRenderingContext2D, u: BattleUnitEntity, time: number) {
    const ink = '#1a110b';
    const roll = u.walkCycle * 1.1;

    ctx.fillStyle = u.hitFlash > 0.2 ? '#fff4d4' : u.primaryColor;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    // Wooden carriage body
    ctx.fillRect(-32, -52, 64, 34);
    ctx.strokeRect(-32, -52, 64, 34);

    // Fire lance barrel rack
    ctx.fillStyle = u.secondaryColor;
    ctx.beginPath();
    ctx.moveTo(10, -56);
    ctx.lineTo(44, -64);
    ctx.lineTo(44, -46);
    ctx.lineTo(10, -40);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing ember tip
    ctx.fillStyle = `rgba(255, 190, 65, ${0.7 + Math.sin(time * 12) * 0.25})`;
    ctx.beginPath();
    ctx.arc(46, -55, 7, 0, Math.PI * 2);
    ctx.fill();

    // Wheels
    for (const wx of [-20, 20]) {
      ctx.save();
      ctx.translate(wx, -14);
      ctx.rotate(roll);
      ctx.fillStyle = '#3b2413';
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#d99b26';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(14, 0);
      ctx.moveTo(0, -14);
      ctx.lineTo(0, 14);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawEscortCart(ctx: CanvasRenderingContext2D, u: BattleUnitEntity, _time: number) {
    ctx.fillStyle = u.hitFlash > 0.2 ? '#fff4d4' : '#7a522a';
    ctx.strokeStyle = '#1a110b';
    ctx.lineWidth = 3;
    ctx.fillRect(-30, -44, 60, 28);
    ctx.strokeRect(-30, -44, 60, 28);
    // Golden rice sacks
    ctx.fillStyle = '#e8c468';
    ctx.beginPath();
    ctx.arc(-10, -46, 12, Math.PI, 0);
    ctx.arc(12, -46, 12, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
    // Wheels
    for (const wx of [-18, 18]) {
      ctx.fillStyle = '#3b2413';
      ctx.beginPath();
      ctx.arc(wx, -12, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  private drawBossChariot(ctx: CanvasRenderingContext2D, u: BattleUnitEntity, time: number) {
    const ink = '#140c08';
    ctx.fillStyle = u.hitFlash > 0.2 ? '#fff4d4' : u.primaryColor;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.5;
    // Armored war chariot
    ctx.beginPath();
    ctx.moveTo(-48, -18);
    ctx.lineTo(48, -18);
    ctx.lineTo(36, -68);
    ctx.lineTo(-42, -68);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bronze trim
    ctx.fillStyle = u.secondaryColor;
    ctx.fillRect(-42, -64, 78, 10);

    // Towering commander silhouette
    ctx.fillStyle = '#b82921';
    ctx.beginPath();
    ctx.moveTo(-16, -68);
    ctx.lineTo(16, -68);
    ctx.lineTo(12, -102);
    ctx.lineTo(-12, -102);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#d99b26';
    ctx.beginPath();
    ctx.arc(0, -110, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Big spoked wheel
    ctx.save();
    ctx.translate(0, -18);
    ctx.rotate(time * 2.4);
    ctx.fillStyle = '#2d1c12';
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#c99335';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-20, 0);
    ctx.lineTo(20, 0);
    ctx.moveTo(0, -20);
    ctx.lineTo(0, 20);
    ctx.stroke();
    ctx.restore();
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, p: BattleSimulation['projectiles'][number], groundY: number) {
    ctx.save();
    ctx.translate(p.x, groundY + p.y);
    const angle = Math.atan2(p.vy, p.vx);
    ctx.rotate(angle);
    if (p.kind === 'fire_lance') {
      ctx.fillStyle = '#ffdf75';
      ctx.beginPath();
      ctx.ellipse(0, 0, 14, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e04f26';
      ctx.beginPath();
      ctx.ellipse(-6, 0, 9, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();
      ctx.fillStyle = '#f3e6c9';
      ctx.beginPath();
      ctx.moveTo(10, -3);
      ctx.lineTo(16, 0);
      ctx.lineTo(10, 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}
