/**
 * Pure 2D math, easing, collision geometry, and zero-allocation Spatial Hash Grid
 * for broadphase enemy/projectile queries at 60fps.
 */

import type { Vector2 } from './types';

export const TAU = Math.PI * 2;

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy;
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

export function normalize(x: number, y: number): Vector2 {
  const len = Math.hypot(x, y);
  if (len <= 1e-6) {
    return { x: 0, y: 0 };
  }
  return { x: x / len, y: y / len };
}

export function wrapAngle(angle: number): number {
  let a = angle % TAU;
  if (a > Math.PI) a -= TAU;
  if (a < -Math.PI) a += TAU;
  return a;
}

export function lerpAngle(a: number, b: number, t: number): number {
  const diff = wrapAngle(b - a);
  return a + diff * t;
}

export function easeOutCubic(t: number): number {
  const u = 1 - clamp(t, 0, 1);
  return 1 - u * u * u;
}

export function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const x = clamp(t, 0, 1) - 1;
  return 1 + c3 * x * x * x + c1 * x * x;
}

export function circlesOverlap(
  ax: number,
  ay: number,
  ar: number,
  bx: number,
  by: number,
  br: number
): boolean {
  const rSum = ar + br;
  return distSq(ax, ay, bx, by) <= rSum * rSum;
}

/**
 * Shortest distance squared from point P to segment AB.
 */
export function pointToSegmentDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 1e-6) {
    return distSq(px, py, ax, ay);
  }
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
  const projX = ax + abx * t;
  const projY = ay + aby * t;
  return distSq(px, py, projX, projY);
}

/**
 * Checks if a segment (e.g. laser beam or melee dash) intersects a circle.
 */
export function segmentIntersectsCircle(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  radius: number
): boolean {
  return pointToSegmentDistSq(cx, cy, ax, ay, bx, by) <= radius * radius;
}

/**
 * Checks if target point is within a directional cone/arc.
 */
export function pointInCone(
  originX: number,
  originY: number,
  dirAngle: number,
  halfArcRad: number,
  maxRadius: number,
  targetX: number,
  targetY: number,
  targetRadius: number = 0
): boolean {
  const dx = targetX - originX;
  const dy = targetY - originY;
  const dSq = dx * dx + dy * dy;
  const limit = maxRadius + targetRadius;
  if (dSq > limit * limit) {
    return false;
  }
  if (dSq <= targetRadius * targetRadius + 16) {
    return true;
  }
  const angleToTarget = Math.atan2(dy, dx);
  const diff = Math.abs(wrapAngle(angleToTarget - dirAngle));
  const angularMargin = Math.atan2(targetRadius, Math.max(12, Math.sqrt(dSq)));
  return diff <= halfArcRad + angularMargin;
}

export interface SpatialEntry {
  index: number;
  x: number;
  y: number;
  radius: number;
}

/**
 * Reusable Spatial Hash Grid to keep enemy/projectile queries fast even with 450+ units.
 */
export class SpatialHashGrid {
  private readonly cellSize: number;
  private readonly buckets: Map<number, number[]> = new Map();
  private readonly pool: number[][] = [];
  private poolCursor = 0;

  constructor(cellSize: number = 96) {
    this.cellSize = cellSize;
  }

  private hashCell(cx: number, cy: number): number {
    // Cantor-safe integer pairing for bounded arena coordinates
    return ((cx + 2048) << 12) ^ (cy + 2048);
  }

  clear(): void {
    this.buckets.clear();
    this.poolCursor = 0;
  }

  private allocBucket(): number[] {
    if (this.poolCursor < this.pool.length) {
      const b = this.pool[this.poolCursor++];
      b.length = 0;
      return b;
    }
    const fresh: number[] = [];
    this.pool.push(fresh);
    this.poolCursor++;
    return fresh;
  }

  insert(index: number, x: number, y: number, radius: number = 0): void {
    const minCx = Math.floor((x - radius) / this.cellSize);
    const maxCx = Math.floor((x + radius) / this.cellSize);
    const minCy = Math.floor((y - radius) / this.cellSize);
    const maxCy = Math.floor((y + radius) / this.cellSize);

    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const key = this.hashCell(cx, cy);
        let bucket = this.buckets.get(key);
        if (!bucket) {
          bucket = this.allocBucket();
          this.buckets.set(key, bucket);
        }
        bucket.push(index);
      }
    }
  }

  /**
   * Collects candidate indices within an axis-aligned bounding box around (x, y, radius).
   * Writes into `out` array (cleared at start) to minimize allocations.
   */
  query(x: number, y: number, radius: number, out: number[], seenStamp?: Int32Array, stampId?: number): void {
    out.length = 0;
    const minCx = Math.floor((x - radius) / this.cellSize);
    const maxCx = Math.floor((x + radius) / this.cellSize);
    const minCy = Math.floor((y - radius) / this.cellSize);
    const maxCy = Math.floor((y + radius) / this.cellSize);

    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const bucket = this.buckets.get(this.hashCell(cx, cy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const idx = bucket[i];
          if (seenStamp && stampId !== undefined) {
            if (seenStamp[idx] === stampId) continue;
            seenStamp[idx] = stampId;
          }
          out.push(idx);
        }
      }
    }
  }
}
