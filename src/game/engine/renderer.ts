/**
 * High-DPI 2D Canvas Renderer for Aetherforge: Chronicle of the Abyss.
 * Features procedural multi-layer biome masonry/runes, articulated hero & enemy silhouettes,
 * 40-60ms hit flashes, red/amber telegraphs, dynamic weapon arcs/beams/lightning,
 * pooled particles, floating damage numbers, and peripheral low-HP vignette.
 */

import { clamp } from '../math';
import type { PooledVfxManager } from './particles';
import type { HeroDefinition } from '../types';
import type {
  EnemyEntity,
  PickupEntity,
  ProjectileEntity,
  PropEntity,
  RenderWorldView,
  ShrineEntity,
  ZoneEntity,
} from './worldTypes';

export class WorldCanvasRenderer {
  private ctx: CanvasRenderingContext2D | null = null;
  private width = 1440;
  private height = 900;
  private dpr = 1;
  private cachedFloorGrad: CanvasGradient | null = null;
  private cachedFloorKey = '';

  public attach(canvas: HTMLCanvasElement): void {
    this.ctx = canvas.getContext('2d');
    this.resize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);
  }

  public resize(cssWidth: number, cssHeight: number): void {
    if (!this.ctx) return;
    const canvas = this.ctx.canvas;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(320, cssWidth);
    this.height = Math.max(240, cssHeight);
    canvas.width = Math.floor(this.width * this.dpr);
    canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.cachedFloorGrad = null;
  }

  public render(world: RenderWorldView, vfx: PooledVfxManager): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const camX = world.cameraX + world.shakeOffsetX;
    const camY = world.cameraY + world.shakeOffsetY;
    const halfW = this.width * 0.5;
    const halfH = this.height * 0.5;

    // 1. Background biome stone/grid floor
    this.renderBiomeFloor(ctx, world, camX, camY, halfW, halfH);

    ctx.save();
    ctx.translate(halfW - camX, halfH - camY);

    // 2. Ground Zones & Telegraphs (under actors)
    for (let i = 0; i < world.zones.length; i++) {
      const z = world.zones[i];
      if (!this.isVisible(z.x, z.y, z.radius + 80, camX, camY, halfW, halfH)) continue;
      this.renderZoneUnder(ctx, z, world.time, world.highContrastTelegraphs);
    }

    // 3. Shrines
    for (let i = 0; i < world.shrines.length; i++) {
      const s = world.shrines[i];
      if (!this.isVisible(s.x, s.y, s.radius + 60, camX, camY, halfW, halfH)) continue;
      this.renderShrine(ctx, s, world.time);
    }

    // 4. Destructible Props
    for (let i = 0; i < world.props.length; i++) {
      const p = world.props[i];
      if (!this.isVisible(p.x, p.y, p.radius + 20, camX, camY, halfW, halfH)) continue;
      this.renderProp(ctx, p);
    }

    // 5. Pickups (XP gems, Gold, Meat, Magnet, Chests)
    for (let i = 0; i < world.pickups.length; i++) {
      const pk = world.pickups[i];
      if (!this.isVisible(pk.x, pk.y, 40, camX, camY, halfW, halfH)) continue;
      this.renderPickup(ctx, pk, world.time);
    }

    // 6. Pooled Afterimages
    for (let i = 0; i < vfx.afterimages.length; i++) {
      const g = vfx.afterimages[i];
      if (!g.active) continue;
      const t = g.life / g.maxLife;
      ctx.save();
      ctx.globalAlpha = t * 0.45;
      ctx.fillStyle = g.color;
      ctx.beginPath();
      ctx.arc(g.x, g.y, g.radius * (0.85 + t * 0.2), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 7. Enemies & Bosses (with telegraphs & hit flash)
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (!this.isVisible(e.x, e.y, e.radius + 90, camX, camY, halfW, halfH)) continue;
      this.renderEnemy(ctx, e, world.time, world.highContrastTelegraphs);
    }

    // 8. Player Vanguard & Aura
    this.renderPlayer(ctx, world);

    // 9. Orbital Blades & Drones
    for (let i = 0; i < world.orbitalBlades.length; i++) {
      const b = world.orbitalBlades[i];
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      ctx.fillStyle = b.color;
      ctx.strokeStyle = b.glowColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.radius, 0);
      ctx.lineTo(-b.radius * 0.5, -b.radius * 0.42);
      ctx.lineTo(-b.radius * 0.25, 0);
      ctx.lineTo(-b.radius * 0.5, b.radius * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 10. Weapon Slash Arcs & Sweeping Beams (over actors)
    for (let i = 0; i < world.zones.length; i++) {
      const z = world.zones[i];
      if (!this.isVisible(z.x, z.y, z.radius + 100, camX, camY, halfW, halfH)) continue;
      this.renderZoneOver(ctx, z);
    }

    // 11. Projectiles
    for (let i = 0; i < world.projectiles.length; i++) {
      const proj = world.projectiles[i];
      if (!this.isVisible(proj.x, proj.y, proj.radius + 40, camX, camY, halfW, halfH)) continue;
      this.renderProjectile(ctx, proj);
    }

    // 12. Chain Lightning Arcs
    for (let i = 0; i < world.lightningArcs.length; i++) {
      const arc = world.lightningArcs[i];
      if (arc.points.length < 2) continue;
      const alpha = clamp(arc.life / arc.maxLife, 0, 1);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = arc.color;
      ctx.lineWidth = arc.width * 2.1;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(arc.points[0].x, arc.points[0].y);
      for (let p = 1; p < arc.points.length; p++) {
        ctx.lineTo(arc.points[p].x, arc.points[p].y);
      }
      ctx.stroke();

      ctx.strokeStyle = arc.glowColor;
      ctx.lineWidth = Math.max(1.2, arc.width * 0.7);
      ctx.stroke();
      ctx.restore();
    }

    // 13. Shockwave Rings
    for (let i = 0; i < vfx.shockwaves.length; i++) {
      const r = vfx.shockwaves[i];
      if (!r.active) continue;
      const t = 1 - r.life / r.maxLife;
      const curR = r.startRadius + (r.endRadius - r.startRadius) * (1 - Math.pow(1 - t, 3));
      const alpha = (1 - t) * 0.9;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(1, r.lineWidth * (1 - t * 0.6));
      ctx.beginPath();
      ctx.arc(r.x, r.y, curR, 0, Math.PI * 2);
      ctx.stroke();
      if (r.fillAlpha > 0) {
        ctx.globalAlpha = alpha * r.fillAlpha;
        ctx.fillStyle = r.color;
        ctx.fill();
      }
      ctx.restore();
    }

    // 14. Pooled Particles
    ctx.save();
    for (let i = 0; i < vfx.particles.length; i++) {
      const p = vfx.particles[i];
      if (!p.active) continue;
      if (!this.isVisible(p.x, p.y, 30, camX, camY, halfW, halfH)) continue;
      const t = p.life / p.maxLife;
      const rad = p.endSize + (p.size - p.endSize) * t;
      if (rad <= 0.2) continue;
      ctx.globalCompositeOperation = p.additive ? 'lighter' : 'source-over';
      ctx.globalAlpha = clamp(p.alpha, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 15. Floating Damage / Reaction Popups
    if (world.showDamageNumbers) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < vfx.floatingTexts.length; i++) {
        const ft = vfx.floatingTexts[i];
        if (!ft.active) continue;
        if (!this.isVisible(ft.x, ft.y, 80, camX, camY, halfW, halfH)) continue;
        const t = ft.life / ft.maxLife;
        ctx.globalAlpha = clamp(t * 1.4, 0, 1);
        const fontSize = Math.round((ft.isReaction ? 16 : ft.isCrit ? 17 : 13) * ft.scale);
        ctx.font = `700 ${fontSize}px "JetBrains Mono", monospace`;
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(7, 9, 14, 0.92)';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.restore();
    }

    ctx.restore();

    // 16. Ambient Weather Dust + Blood Moon / Low-HP Peripheral Vignette
    this.renderScreenOverlays(ctx, world);
  }

  private isVisible(
    wx: number,
    wy: number,
    pad: number,
    camX: number,
    camY: number,
    halfW: number,
    halfH: number
  ): boolean {
    return (
      Math.abs(wx - camX) <= halfW + pad &&
      Math.abs(wy - camY) <= halfH + pad
    );
  }

  private renderBiomeFloor(
    ctx: CanvasRenderingContext2D,
    world: RenderWorldView,
    camX: number,
    camY: number,
    halfW: number,
    halfH: number
  ): void {
    const b = world.biome;
    const floorKey = `${b.id}-${this.width}-${this.height}`;
    if (!this.cachedFloorGrad || this.cachedFloorKey !== floorKey) {
      const grad = ctx.createRadialGradient(
        halfW,
        halfH,
        40,
        halfW,
        halfH,
        Math.max(this.width, this.height) * 0.68
      );
      grad.addColorStop(0, b.floorSecondaryColor);
      grad.addColorStop(1, b.floorPrimaryColor);
      this.cachedFloorGrad = grad;
      this.cachedFloorKey = floorKey;
    }
    ctx.fillStyle = this.cachedFloorGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    // Tile masonry & etched rune intersections
    const tileSize = 112;
    const startX = Math.floor((camX - halfW) / tileSize) * tileSize;
    const endX = camX + halfW + tileSize;
    const startY = Math.floor((camY - halfH) / tileSize) * tileSize;
    const endY = camY + halfH + tileSize;

    ctx.save();
    ctx.translate(halfW - camX, halfH - camY);
    ctx.strokeStyle = b.gridColor;
    ctx.lineWidth = 1;

    ctx.beginPath();
    for (let x = startX; x <= endX; x += tileSize) {
      ctx.moveTo(x, startY);
      ctx.lineTo(x, endY);
    }
    for (let y = startY; y <= endY; y += tileSize) {
      ctx.moveTo(startX, y);
      ctx.lineTo(endX, y);
    }
    ctx.stroke();

    // Deterministic stone runes at every 3rd tile intersection for rich spatial reference
    ctx.fillStyle = b.gridColor;
    for (let x = startX; x <= endX; x += tileSize * 2) {
      for (let y = startY; y <= endY; y += tileSize * 2) {
        const hash = ((x * 73856093) ^ (y * 19349663)) & 7;
        if (hash === 0 || hash === 3) {
          ctx.beginPath();
          ctx.arc(x + tileSize * 0.5, y + tileSize * 0.5, 16, 0, Math.PI * 2);
          ctx.stroke();
        } else if (hash === 5) {
          ctx.fillRect(x + tileSize * 0.5 - 3, y + tileSize * 0.5 - 3, 6, 6);
        }
      }
    }
    ctx.restore();
  }

  private renderPlayer(ctx: CanvasRenderingContext2D, world: RenderWorldView): void {
    const p = world.player;
    const hero = world.hero;

    // Soft ground contact shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + p.radius * 0.75, p.radius * 0.95, p.radius * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    // Fever Overdrive blazing aura
    if (world.feverActive) {
      const pulse = 1 + Math.sin(world.time * 12) * 0.08;
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.arc(p.x, p.y, (p.radius + 14) * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }

    // Shield bubble
    if (p.shield > 0) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius + 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Distance-synced walk bob + squash-and-stretch
    const bob = Math.sin(p.walkDistance * 0.14) * 2.2;
    ctx.translate(p.x, p.y + bob);
    ctx.scale(p.squashX, p.squashY);

    // Invulnerability blink
    if (p.invulnTimer > 0 && Math.floor(world.time * 24) % 2 === 0 && p.dashTimer <= 0) {
      ctx.globalAlpha = 0.55;
    }

    this.drawHeroBody(ctx, hero, p.radius, p.aimAngle, p.hitFlashTimer > 0);

    // Subtle aim direction chevron
    ctx.rotate(p.aimAngle);
    ctx.fillStyle = hero.accentColor;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.moveTo(p.radius + 12, 0);
    ctx.lineTo(p.radius + 5, -4);
    ctx.lineTo(p.radius + 5, 4);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  private drawHeroBody(
    ctx: CanvasRenderingContext2D,
    hero: HeroDefinition,
    r: number,
    aimAngle: number,
    hitFlash: boolean
  ): void {
    // Cloak silhouette
    ctx.fillStyle = hitFlash ? '#FFFFFF' : hero.cloakColor;
    ctx.strokeStyle = '#07090E';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 2, r * 0.95, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Armored torso/pauldrons
    ctx.fillStyle = hitFlash ? '#FFFFFF' : hero.primaryColor;
    ctx.beginPath();
    if (hero.silhouetteType === 'juggernaut') {
      ctx.roundRect(-r * 0.85, -r * 0.72, r * 1.7, r * 1.44, 6);
    } else if (hero.silhouetteType === 'assassin') {
      ctx.moveTo(0, -r * 0.95);
      ctx.lineTo(r * 0.85, 0);
      ctx.lineTo(0, r * 0.85);
      ctx.lineTo(-r * 0.85, 0);
      ctx.closePath();
    } else {
      ctx.arc(0, -1, r * 0.74, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();

    // Visor / Helm crest pointing slightly toward aim
    const lookX = Math.cos(aimAngle) * 3.5;
    const lookY = Math.sin(aimAngle) * 3.5;
    ctx.fillStyle = hitFlash ? '#FFFFFF' : hero.accentColor;
    ctx.beginPath();
    ctx.arc(lookX, lookY - 2, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
  }

  private renderEnemy(
    ctx: CanvasRenderingContext2D,
    e: EnemyEntity,
    time: number,
    highContrastTelegraphs: boolean
  ): void {
    ctx.save();

    // Telegraph markers BEFORE body so enemy sits cleanly on top
    if (e.state === 'windup') {
      const progress = 1 - clamp(e.stateTimer / Math.max(0.05, e.windupDuration), 0, 1);
      const warnColor = highContrastTelegraphs ? '#F43F5E' : '#FB923C';
      if (e.policy === 'charger' || e.bossId) {
        // Sight line laser telegraph for chargers/boss dashes
        ctx.save();
        ctx.strokeStyle = warnColor;
        ctx.globalAlpha = 0.35 + progress * 0.55;
        ctx.lineWidth = 2 + progress * 4;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(
          e.x + Math.cos(e.telegraphAngle) * (e.attackRange + 75),
          e.y + Math.sin(e.telegraphAngle) * (e.attackRange + 75)
        );
        ctx.stroke();
        ctx.restore();
      } else {
        // Pulsing charge ring on ranged/turret enemies
        ctx.save();
        ctx.strokeStyle = warnColor;
        ctx.globalAlpha = 0.5 + progress * 0.5;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius + 6 + (1 - progress) * 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // KO topple/dissolve animation
    let scale = 1;
    let alpha = 1;
    if (e.state === 'ko') {
      const t = clamp(e.koTimer / 0.32, 0, 1);
      alpha = t;
      scale = 0.55 + t * 0.45;
    }

    ctx.globalAlpha = alpha;
    // Contact shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(e.x, e.y + e.radius * 0.72, e.radius * 0.85, e.radius * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();

    const bob = e.state === 'ko' ? 0 : Math.sin(e.walkPhase) * 1.8;
    ctx.translate(e.x, e.y + bob);
    ctx.scale(scale, scale);

    const isFlashing = e.hitFlashTimer > 0;
    const bodyColor = isFlashing ? '#FFFFFF' : e.chillTimer > 0 ? '#7DD3FC' : e.color;
    const rimColor = e.category === 'boss' ? '#FDE047' : e.category === 'elite' ? '#F59E0B' : '#07090E';

    // Elite golden/violet ring halo
    if (e.category === 'elite' || e.category === 'boss') {
      ctx.strokeStyle = rimColor;
      ctx.lineWidth = e.category === 'boss' ? 3 : 2;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 5 + Math.sin(time * 6) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = '#07090E';
    ctx.lineWidth = 2.2;

    const r = e.radius;
    ctx.beginPath();
    if (e.silhouette === 'charger' || e.silhouette === 'golem' || e.silhouette === 'knight') {
      ctx.roundRect(-r * 0.9, -r * 0.82, r * 1.8, r * 1.64, 5);
    } else if (e.silhouette === 'turret' || e.silhouette === 'wisp') {
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2 + time * (e.silhouette === 'wisp' ? 1.5 : 0.3);
        const px = Math.cos(ang) * r;
        const py = Math.sin(ang) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else if (e.silhouette === 'imp' || e.silhouette === 'specter') {
      ctx.moveTo(0, -r * 1.08);
      ctx.lineTo(r * 0.92, r * 0.55);
      ctx.lineTo(0, r * 0.92);
      ctx.lineTo(-r * 0.92, r * 0.55);
      ctx.closePath();
    } else {
      ctx.arc(0, 0, r, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();

    // Inner core / glowing eyes
    ctx.fillStyle = isFlashing ? '#FFFFFF' : e.state === 'windup' ? '#FFFFFF' : e.accentColor;
    ctx.beginPath();
    ctx.arc(-r * 0.28, -r * 0.15, Math.max(2, r * 0.18), 0, Math.PI * 2);
    ctx.arc(r * 0.28, -r * 0.15, Math.max(2, r * 0.18), 0, Math.PI * 2);
    ctx.fill();

    // Elemental prime indicator dot above enemy
    if (e.primedElement && e.state !== 'ko') {
      ctx.fillStyle = this.getElementColor(e.primedElement);
      ctx.beginPath();
      ctx.arc(0, -r - 8, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Health bar for damaged Elites or Bosses (or heavily wounded foes)
    if (e.state !== 'ko' && (e.category === 'elite' || (e.hp < e.maxHp && e.maxHp > 70))) {
      const bw = Math.max(26, r * 1.8);
      const bh = e.category === 'elite' ? 5 : 3.5;
      const ratio = clamp(e.hp / e.maxHp, 0, 1);
      ctx.fillStyle = 'rgba(7, 9, 14, 0.85)';
      ctx.fillRect(-bw * 0.5, -r - 12, bw, bh);
      ctx.fillStyle = e.category === 'elite' ? '#F59E0B' : '#E11D48';
      ctx.fillRect(-bw * 0.5, -r - 12, bw * ratio, bh);
    }

    ctx.restore();
  }

  private renderProjectile(ctx: CanvasRenderingContext2D, p: ProjectileEntity): void {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);

    if (p.isEnemy) {
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }

    ctx.globalCompositeOperation = 'lighter';
    if (p.pattern === 'void_scythe' || p.pattern === 'boomerang_glaive') {
      ctx.strokeStyle = p.glowColor;
      ctx.fillStyle = p.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius, -Math.PI * 0.65, Math.PI * 0.65);
      ctx.arc(p.radius * 0.22, 0, p.radius * 0.72, Math.PI * 0.65, -Math.PI * 0.65, true);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (p.pattern === 'flame_wave') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-p.radius * 0.35, 0, p.radius, -0.75, 0.75);
      ctx.stroke();
      ctx.strokeStyle = p.glowColor;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    } else if (p.pattern === 'arcane_orb') {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = p.glowColor;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 0.42, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Bolt / Lance / Kunai / Dagger
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(p.radius * 1.45, 0);
      ctx.lineTo(-p.radius * 0.9, -p.radius * 0.55);
      ctx.lineTo(-p.radius * 0.5, 0);
      ctx.lineTo(-p.radius * 0.9, p.radius * 0.55);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = p.glowColor;
      ctx.beginPath();
      ctx.arc(p.radius * 0.35, 0, Math.max(2, p.radius * 0.32), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private renderZoneUnder(
    ctx: CanvasRenderingContext2D,
    z: ZoneEntity,
    time: number,
    highContrastTelegraphs: boolean
  ): void {
    const t = clamp(z.life / z.maxLife, 0, 1);

    if (z.kind === 'enemy_mortar_warn' || z.kind === 'boss_pillar_warn') {
      const fillRatio = 1 - t;
      const warnColor = highContrastTelegraphs ? '#F43F5E' : '#FB923C';
      ctx.save();
      ctx.strokeStyle = warnColor;
      ctx.lineWidth = 2.5;
      ctx.fillStyle = 'rgba(244, 63, 94, 0.16)';
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner expanding fill circle indicating exact detonation moment
      ctx.fillStyle = 'rgba(244, 63, 94, 0.35)';
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.radius * fillRatio, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (z.kind === 'boss_laser_warn') {
      const fillRatio = 1 - t;
      ctx.save();
      ctx.translate(z.x, z.y);
      ctx.rotate(z.angle);
      ctx.strokeStyle = '#F43F5E';
      ctx.fillStyle = `rgba(244, 63, 94, ${0.15 + fillRatio * 0.35})`;
      ctx.lineWidth = 2;
      ctx.fillRect(0, -14, z.radius, 28);
      ctx.strokeRect(0, -14, z.radius, 28);
      ctx.restore();
      return;
    }

    if (
      z.kind === 'acid_pool' ||
      z.kind === 'fire_trail' ||
      z.kind === 'gravity_vortex' ||
      z.kind === 'biome_hazard' ||
      z.kind === 'star_mine'
    ) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, t * 2) * (z.kind === 'gravity_vortex' ? 0.55 : 0.42);
      ctx.fillStyle = z.color;
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = z.glowColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (z.kind === 'gravity_vortex') {
        ctx.arc(z.x, z.y, z.radius * (0.35 + ((time * 1.8) % 0.65)), 0, Math.PI * 2);
      } else {
        ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderZoneOver(ctx: CanvasRenderingContext2D, z: ZoneEntity): void {
    const t = clamp(z.life / z.maxLife, 0, 1);
    if (z.kind === 'slash_arc') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = t * 0.9;
      ctx.translate(z.x, z.y);
      ctx.rotate(z.angle);

      const grad = ctx.createRadialGradient(0, 0, z.radius * 0.3, 0, 0, z.radius);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.65, z.color);
      grad.addColorStop(1, z.glowColor);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, z.radius, -z.halfArc, z.halfArc);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (z.kind === 'beam_sweep' || z.kind === 'blood_spear_thrust') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = t;
      ctx.translate(z.x, z.y);
      ctx.rotate(z.angle);
      ctx.strokeStyle = z.color;
      ctx.lineWidth = z.kind === 'blood_spear_thrust' ? 14 * t : 11;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(z.radius, 0);
      ctx.stroke();

      ctx.strokeStyle = z.glowColor;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderPickup(ctx: CanvasRenderingContext2D, pk: PickupEntity, time: number): void {
    const bob = Math.sin(time * 4.5 + pk.bobOffset) * 2.5;
    ctx.save();
    ctx.translate(pk.x, pk.y + bob);

    if (pk.kind === 'chest') {
      // Treasure chest beacon beam + golden chest icon
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grad = ctx.createLinearGradient(0, 0, 0, -110);
      grad.addColorStop(0, 'rgba(245, 158, 11, 0.55)');
      grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(-14, -110, 28, 110);
      ctx.restore();

      ctx.fillStyle = '#78350F';
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-15, -11, 30, 22, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FBBF24';
      ctx.fillRect(-4, -3, 8, 7);
    } else if (pk.kind === 'gold') {
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = '#713F12';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (pk.kind === 'meat') {
      ctx.fillStyle = '#EF4444';
      ctx.strokeStyle = '#FEE2E2';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (pk.kind === 'magnet') {
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 8, Math.PI, 0);
      ctx.stroke();
    } else if (pk.kind === 'shard') {
      ctx.fillStyle = '#38BDF8';
      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(7, 0);
      ctx.lineTo(0, 9);
      ctx.lineTo(-7, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // XP Gem diamond
      const s = pk.kind === 'xp_large' ? 8.5 : pk.kind === 'xp_medium' ? 6.5 : 5;
      ctx.fillStyle = pk.color;
      ctx.strokeStyle = '#07090E';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.78, 0);
      ctx.lineTo(0, s);
      ctx.lineTo(-s * 0.78, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private renderProp(ctx: CanvasRenderingContext2D, p: PropEntity): void {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = p.hitFlashTimer > 0 ? '#FFFFFF' : p.color;
    ctx.strokeStyle = '#07090E';
    ctx.lineWidth = 2;
    if (p.kind === 'crystal') {
      ctx.beginPath();
      ctx.moveTo(0, -p.radius);
      ctx.lineTo(p.radius * 0.7, 0);
      ctx.lineTo(p.radius * 0.45, p.radius * 0.8);
      ctx.lineTo(-p.radius * 0.45, p.radius * 0.8);
      ctx.lineTo(-p.radius * 0.7, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderShrine(ctx: CanvasRenderingContext2D, s: ShrineEntity, time: number): void {
    ctx.save();
    ctx.translate(s.x, s.y);

    // Outer capture zone ring
    ctx.strokeStyle = s.color;
    ctx.fillStyle = s.completed ? 'rgba(255,255,255,0.04)' : `${s.color}22`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, s.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Progress arc
    if (!s.completed && s.progress > 0) {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, s.radius - 4, -Math.PI * 0.5, -Math.PI * 0.5 + s.progress * Math.PI * 2);
      ctx.stroke();
    }

    // Center obelisk crystal
    const floatY = Math.sin(time * 3) * 4;
    ctx.fillStyle = s.completed ? '#475569' : s.color;
    ctx.strokeStyle = '#07090E';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -22 + floatY);
    ctx.lineTo(12, 0 + floatY);
    ctx.lineTo(0, 14 + floatY);
    ctx.lineTo(-12, 0 + floatY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!s.completed) {
      ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#F2EDE4';
      ctx.fillText(s.label, 0, s.radius + 16);
    }

    ctx.restore();
  }

  private renderScreenOverlays(ctx: CanvasRenderingContext2D, world: RenderWorldView): void {
    // Ambient weather particles in screen space
    ctx.save();
    ctx.fillStyle = world.biome.ambientGlowColor;
    for (let i = 0; i < world.ambientDust.length; i++) {
      const d = world.ambientDust[i];
      ctx.globalAlpha = d.alpha;
      ctx.beginPath();
      ctx.arc(d.x * this.width, d.y * this.height, d.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Blood Moon tint
    if (world.bloodMoonActive) {
      ctx.save();
      ctx.fillStyle = 'rgba(190, 18, 60, 0.08)';
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }

    // Critical Low HP peripheral screen vignette
    const hpRatio = world.player.hp / Math.max(1, world.stats.maxHp);
    if (hpRatio <= 0.32) {
      const pulse = 0.55 + Math.sin(world.time * 7) * 0.25;
      const intensity = (1 - hpRatio / 0.32) * 0.52 * pulse;
      const vig = ctx.createRadialGradient(
        this.width * 0.5,
        this.height * 0.5,
        Math.min(this.width, this.height) * 0.28,
        this.width * 0.5,
        this.height * 0.5,
        Math.max(this.width, this.height) * 0.72
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, `rgba(225, 29, 72, ${intensity.toFixed(3)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, this.width, this.height);
    }
  }

  private getElementColor(el: string): string {
    switch (el) {
      case 'pyro':
        return '#F59E0B';
      case 'cryo':
        return '#38BDF8';
      case 'volt':
        return '#22D3EE';
      case 'void':
        return '#C084FC';
      case 'venom':
        return '#84CC16';
      case 'arcane':
        return '#818CF8';
      default:
        return '#E2E8F0';
    }
  }
}
