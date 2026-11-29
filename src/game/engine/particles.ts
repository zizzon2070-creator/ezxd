/**
 * Zero-GC Pre-allocated Ring Buffers for:
 * - 2,048 Spark/Ember/Smoke Particles
 * - 512 Floating Damage / Reaction / Heal Popups
 * - 128 Expanding Shockwave / Warning Rings
 * - 96 Dash / Speed Afterimage Ghosts
 */

export interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  endSize: number;
  life: number;
  maxLife: number;
  color: string;
  alpha: number;
  drag: number;
  additive: boolean;
}

export interface FloatingTextSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
  isCrit: boolean;
  isReaction: boolean;
}

export interface ShockwaveSlot {
  active: boolean;
  x: number;
  y: number;
  startRadius: number;
  endRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
  fillAlpha: number;
}

export interface AfterimageSlot {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  angle: number;
  color: string;
  life: number;
  maxLife: number;
}

const PARTICLE_CAP = 2048;
const TEXT_CAP = 512;
const RING_CAP = 128;
const GHOST_CAP = 96;

export class PooledVfxManager {
  public readonly particles: ParticleSlot[] = [];
  public readonly floatingTexts: FloatingTextSlot[] = [];
  public readonly shockwaves: ShockwaveSlot[] = [];
  public readonly afterimages: AfterimageSlot[] = [];

  private pCursor = 0;
  private tCursor = 0;
  private rCursor = 0;
  private gCursor = 0;

  constructor() {
    for (let i = 0; i < PARTICLE_CAP; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        endSize: 0,
        life: 0,
        maxLife: 0.5,
        color: '#F59E0B',
        alpha: 1,
        drag: 0.92,
        additive: true,
      });
    }
    for (let i = 0; i < TEXT_CAP; i++) {
      this.floatingTexts.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: -40,
        text: '',
        color: '#FFFFFF',
        scale: 1,
        life: 0,
        maxLife: 0.7,
        isCrit: false,
        isReaction: false,
      });
    }
    for (let i = 0; i < RING_CAP; i++) {
      this.shockwaves.push({
        active: false,
        x: 0,
        y: 0,
        startRadius: 10,
        endRadius: 100,
        life: 0,
        maxLife: 0.4,
        color: '#F59E0B',
        lineWidth: 3,
        fillAlpha: 0.12,
      });
    }
    for (let i = 0; i < GHOST_CAP; i++) {
      this.afterimages.push({
        active: false,
        x: 0,
        y: 0,
        radius: 14,
        angle: 0,
        color: '#38BDF8',
        life: 0,
        maxLife: 0.25,
      });
    }
  }

  public clear(): void {
    for (let i = 0; i < PARTICLE_CAP; i++) this.particles[i].active = false;
    for (let i = 0; i < TEXT_CAP; i++) this.floatingTexts[i].active = false;
    for (let i = 0; i < RING_CAP; i++) this.shockwaves[i].active = false;
    for (let i = 0; i < GHOST_CAP; i++) this.afterimages[i].active = false;
  }

  public spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    color: string,
    size: number = 4,
    maxLife: number = 0.4,
    drag: number = 0.9,
    additive: boolean = true,
    endSize: number = 0
  ): void {
    const slot = this.particles[this.pCursor];
    this.pCursor = (this.pCursor + 1) % PARTICLE_CAP;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vx = vx;
    slot.vy = vy;
    slot.color = color;
    slot.size = size;
    slot.endSize = endSize;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.alpha = 1;
    slot.drag = drag;
    slot.additive = additive;
  }

  public spawnBurst(
    x: number,
    y: number,
    count: number,
    color: string,
    minSpeed: number = 45,
    maxSpeed: number = 210,
    size: number = 4.5,
    life: number = 0.42
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = minSpeed + Math.random() * (maxSpeed - minSpeed);
      this.spawnParticle(
        x,
        y,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd,
        color,
        size * (0.7 + Math.random() * 0.6),
        life * (0.75 + Math.random() * 0.5),
        0.9,
        true,
        0.2
      );
    }
  }

  public spawnDirectionalBurst(
    x: number,
    y: number,
    dirAngle: number,
    spreadRad: number,
    count: number,
    color: string,
    speed: number = 220
  ): void {
    for (let i = 0; i < count; i++) {
      const a = dirAngle + (Math.random() - 0.5) * spreadRad;
      const s = speed * (0.65 + Math.random() * 0.7);
      this.spawnParticle(
        x,
        y,
        Math.cos(a) * s,
        Math.sin(a) * s,
        color,
        3.5 + Math.random() * 2.5,
        0.28 + Math.random() * 0.18,
        0.88,
        true
      );
    }
  }

  public spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    isCrit: boolean = false,
    isReaction: boolean = false
  ): void {
    const slot = this.floatingTexts[this.tCursor];
    this.tCursor = (this.tCursor + 1) % TEXT_CAP;
    slot.active = true;
    slot.x = x + (Math.random() - 0.5) * 18;
    slot.y = y - 10;
    slot.vx = (Math.random() - 0.5) * 24;
    slot.vy = isReaction ? -72 : isCrit ? -64 : -48;
    slot.text = text;
    slot.color = color;
    slot.scale = isReaction ? 1.35 : isCrit ? 1.25 : 1.0;
    slot.maxLife = isReaction ? 1.05 : isCrit ? 0.8 : 0.62;
    slot.life = slot.maxLife;
    slot.isCrit = isCrit;
    slot.isReaction = isReaction;
  }

  public spawnShockwave(
    x: number,
    y: number,
    startRadius: number,
    endRadius: number,
    color: string,
    maxLife: number = 0.36,
    lineWidth: number = 3.5,
    fillAlpha: number = 0.14
  ): void {
    const slot = this.shockwaves[this.rCursor];
    this.rCursor = (this.rCursor + 1) % RING_CAP;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.startRadius = startRadius;
    slot.endRadius = endRadius;
    slot.color = color;
    slot.maxLife = maxLife;
    slot.life = maxLife;
    slot.lineWidth = lineWidth;
    slot.fillAlpha = fillAlpha;
  }

  public spawnAfterimage(
    x: number,
    y: number,
    radius: number,
    angle: number,
    color: string
  ): void {
    const slot = this.afterimages[this.gCursor];
    this.gCursor = (this.gCursor + 1) % GHOST_CAP;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.radius = radius;
    slot.angle = angle;
    slot.color = color;
    slot.maxLife = 0.24;
    slot.life = 0.24;
  }

  public update(dt: number): void {
    const dragPow = dt * 60;
    for (let i = 0; i < PARTICLE_CAP; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      const d = Math.pow(p.drag, dragPow);
      p.vx *= d;
      p.vy *= d;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.alpha = p.life / p.maxLife;
    }

    for (let i = 0; i < TEXT_CAP; i++) {
      const t = this.floatingTexts[i];
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        continue;
      }
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      t.vy *= Math.pow(0.94, dragPow);
    }

    for (let i = 0; i < RING_CAP; i++) {
      const r = this.shockwaves[i];
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
      }
    }

    for (let i = 0; i < GHOST_CAP; i++) {
      const g = this.afterimages[i];
      if (!g.active) continue;
      g.life -= dt;
      if (g.life <= 0) {
        g.active = false;
      }
    }
  }
}
