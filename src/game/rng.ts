/**
 * Deterministic seeded PRNG (Mulberry32) and string hashing utilities
 * for Daily Mutator runs, procedural biome layouts, and loot tables.
 */

export function hashStringFNV1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function getTodayUtcKey(now: Date = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface DailyMutatorConfig {
  dateKey: string;
  seed: number;
  title: string;
  description: string;
  biomeId: string;
  heroId: string;
  enemySpeedMult: number;
  enemyHpMult: number;
  xpMult: number;
  goldMult: number;
  critBonus: number;
  cooldownMult: number;
}

export class SeededRNG {
  private state: number;

  constructor(seed: number | string) {
    this.state = typeof seed === 'string' ? hashStringFNV1a(seed) : seed >>> 0;
    if (this.state === 0) {
      this.state = 0x6d2b79f5;
    }
  }

  /** Returns float in [0, 1). */
  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Returns float in [min, max). */
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** Returns integer in [min, max] inclusive. */
  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }

  /** Returns true with probability p in [0, 1]. */
  chance(p: number): boolean {
    return this.next() < p;
  }

  /** Picks a random element from a non-empty array. */
  pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new Error('Cannot pick from empty array');
    }
    return items[Math.floor(this.next() * items.length)];
  }

  /** Picks N unique elements using partial Fisher-Yates shuffle. */
  sample<T>(items: readonly T[], count: number): T[] {
    const copy = items.slice();
    const limit = Math.min(count, copy.length);
    for (let i = 0; i < limit; i++) {
      const j = i + Math.floor(this.next() * (copy.length - i));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy.slice(0, limit);
  }

  /** Picks one item using positive weights. */
  weightedPick<T>(items: readonly T[], weightFn: (item: T) => number): T {
    let total = 0;
    for (let i = 0; i < items.length; i++) {
      total += Math.max(0, weightFn(items[i]));
    }
    if (total <= 0) {
      return items[0];
    }
    let roll = this.next() * total;
    for (let i = 0; i < items.length; i++) {
      const w = Math.max(0, weightFn(items[i]));
      roll -= w;
      if (roll <= 0) {
        return items[i];
      }
    }
    return items[items.length - 1];
  }

  /** Random unit vector on the 2D circle. */
  unitCircle(): { x: number; y: number } {
    const angle = this.next() * Math.PI * 2;
    return { x: Math.cos(angle), y: Math.sin(angle) };
  }
}

const DAILY_MUTATOR_PRESETS: Array<Omit<DailyMutatorConfig, 'dateKey' | 'seed'>> = [
  {
    title: 'Bloodglass Frenzy',
    description: '+40% Crit Chance and -20% Weapon Cooldowns, but foes surge 25% faster.',
    biomeId: 'ashen_forge',
    heroId: 'kaelen',
    enemySpeedMult: 1.25,
    enemyHpMult: 1.05,
    xpMult: 1.35,
    goldMult: 1.4,
    critBonus: 0.4,
    cooldownMult: 0.8,
  },
  {
    title: 'Chrono Cascade',
    description: 'Rapid cooldown cycling (-30% cooldowns) against fortified Abyssal legions.',
    biomeId: 'astral_spire',
    heroId: 'lyra',
    enemySpeedMult: 1.1,
    enemyHpMult: 1.35,
    xpMult: 1.45,
    goldMult: 1.3,
    critBonus: 0.15,
    cooldownMult: 0.7,
  },
  {
    title: 'Gilded Tempest',
    description: '+80% Gold & +50% XP yields, high-density elites with volatile bursts.',
    biomeId: 'sunken_sanctum',
    heroId: 'vex',
    enemySpeedMult: 1.18,
    enemyHpMult: 1.2,
    xpMult: 1.5,
    goldMult: 1.8,
    critBonus: 0.2,
    cooldownMult: 0.9,
  },
  {
    title: 'Titan Crucible',
    description: 'Armored juggernaut skirmish with +35% enemy HP and massive Shard rewards.',
    biomeId: 'crimson_catacombs',
    heroId: 'bram',
    enemySpeedMult: 1.08,
    enemyHpMult: 1.35,
    xpMult: 1.4,
    goldMult: 1.5,
    critBonus: 0.25,
    cooldownMult: 0.88,
  },
];

export function generateDailyMutator(dateKey: string = getTodayUtcKey()): DailyMutatorConfig {
  const seed = hashStringFNV1a(`aetherforge-daily-${dateKey}`);
  const rng = new SeededRNG(seed);
  const preset = rng.pick(DAILY_MUTATOR_PRESETS);
  return {
    ...preset,
    dateKey,
    seed,
  };
}
