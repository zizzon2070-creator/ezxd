/**
 * Pure deterministic game rules: stat aggregation, weapon level scaling,
 * elemental reaction resolution, critical hit tiers, XP curve,
 * level-up tactical draft generation, chest roulette, and mastery grading.
 */

import { CONSTELLATION_MAP } from './data/talents_forge';
import {
  ELEMENTAL_REACTIONS,
  PASSIVE_DEFINITIONS,
  PASSIVE_MAP,
  RELIC_DEFINITIONS,
  RELIC_MAP,
  RUNE_MAP,
} from './data/passives_relics';
import { BASE_WEAPONS, WEAPON_MAP } from './data/weapons';
import { clamp } from './math';
import type { SeededRNG } from './rng';
import type {
  ActivePassiveState,
  ActiveRelicState,
  ActiveWeaponState,
  ChestRewardItem,
  ChestRollResult,
  DamageEventSummary,
  DraftOption,
  ElementalReactionDefinition,
  ElementType,
  HeroDefinition,
  MasteryRank,
  RarityTier,
  StatBlock,
  StatModifier,
} from './types';

export interface EffectiveWeaponStats {
  damage: number;
  cooldown: number;
  amount: number;
  area: number;
  pierce: number;
  speed: number;
  duration: number;
  knockback: number;
  critChanceBonus: number;
}

export function cloneStatBlock(stats: StatBlock): StatBlock {
  return { ...stats };
}

export function applyStatModifiers(target: StatBlock, modifiers: readonly StatModifier[], stacks: number = 1): void {
  for (let i = 0; i < modifiers.length; i++) {
    const mod = modifiers[i];
    if (mod.op === 'add') {
      target[mod.stat] += mod.value * stacks;
    } else if (mod.op === 'mul') {
      target[mod.stat] *= Math.pow(mod.value, stacks);
    }
  }
}

export function computeFinalStats(params: {
  hero: HeroDefinition;
  constellationRanks: Record<string, number>;
  equippedRuneIds: string[];
  passives: ActivePassiveState[];
  relics: ActiveRelicState[];
  hpFraction: number;
  feverActive: boolean;
  reaperKills: number;
  tormentLevel: number;
  dailyCritBonus?: number;
  dailyCooldownMult?: number;
  dailyXpMult?: number;
  dailyGoldMult?: number;
}): StatBlock {
  const stats = cloneStatBlock(params.hero.baseStats);

  // 1. Astral Constellation permanent upgrades
  for (const [nodeId, rank] of Object.entries(params.constellationRanks)) {
    if (rank <= 0) continue;
    const node = CONSTELLATION_MAP[nodeId];
    if (node) {
      applyStatModifiers(stats, node.modifiersPerRank, rank);
    }
  }

  // 2. Equipped Aether Forge Runes
  for (const runeId of params.equippedRuneIds) {
    const rune = RUNE_MAP[runeId];
    if (rune) {
      applyStatModifiers(stats, rune.modifiers, 1);
    }
  }

  // 3. In-run Passives
  for (const activePassive of params.passives) {
    const def = PASSIVE_MAP[activePassive.definitionId];
    if (def && activePassive.level > 0) {
      applyStatModifiers(stats, def.perLevelModifiers, activePassive.level);
    }
  }

  // 4. In-run Relics
  let hasBloodPact = false;
  let hasReaperHourglass = false;
  let hasBerserkerTotem = false;
  for (const activeRelic of params.relics) {
    const def = RELIC_MAP[activeRelic.definitionId];
    if (!def) continue;
    applyStatModifiers(stats, def.modifiers, activeRelic.stacks);
    if (def.hookId === 'blood_pact') hasBloodPact = true;
    if (def.hookId === 'reaper_hourglass') hasReaperHourglass = true;
    if (def.hookId === 'berserker_totem') hasBerserkerTotem = true;
  }

  // 5. Hero class passive traits
  if (params.hero.id === 'kaelen') {
    const missingPct = Math.max(0, 1 - clamp(params.hpFraction, 0, 1)) * 100;
    const bonusSteps = Math.floor(missingPct / 5);
    stats.might += bonusSteps * 0.01;
    stats.area += bonusSteps * 0.01;
  } else if (params.hero.id === 'bram') {
    stats.area += Math.max(0, stats.armor) * 0.012;
  }

  // 6. Reaper Hourglass scaling (+2% Might per 100 kills, cap +40%)
  if (hasReaperHourglass) {
    const stacks = Math.min(20, Math.floor(params.reaperKills / 100));
    stats.might += stacks * 0.02;
  }

  // 7. Combo Fever Overdrive burst
  if (params.feverActive) {
    stats.might += 0.3;
    stats.attackSpeed += hasBerserkerTotem ? 0.55 : 0.3;
    stats.moveSpeed += 35;
    stats.critChance += 0.12;
  }

  // 8. Daily Mutator modifiers
  if (params.dailyCritBonus) stats.critChance += params.dailyCritBonus;
  if (params.dailyCooldownMult && params.dailyCooldownMult < 1) {
    stats.attackSpeed += (1 - params.dailyCooldownMult);
  }
  if (params.dailyXpMult) stats.xpGain *= params.dailyXpMult;
  if (params.dailyGoldMult) stats.goldGain *= params.dailyGoldMult;

  // 9. Torment Gold/Reward bonus
  if (params.tormentLevel > 0) {
    stats.goldGain *= 1 + params.tormentLevel * 0.18;
  }

  // 10. Safety clamps
  if (hasBloodPact) {
    stats.hpRegen = 0;
  }
  stats.maxHp = Math.max(25, Math.round(stats.maxHp));
  stats.armor = Math.max(0, stats.armor);
  stats.moveSpeed = clamp(stats.moveSpeed, 110, 520);
  stats.might = Math.max(0.4, stats.might);
  stats.attackSpeed = clamp(stats.attackSpeed, 0.5, 4.0);
  stats.area = clamp(stats.area, 0.5, 3.5);
  stats.projectileSpeed = clamp(stats.projectileSpeed, 0.5, 3.0);
  stats.duration = clamp(stats.duration, 0.4, 3.5);
  stats.critChance = clamp(stats.critChance, 0, 2.0);
  stats.critDamage = Math.max(1.2, stats.critDamage);
  stats.dodgeChance = clamp(stats.dodgeChance, 0, 0.65);
  stats.dashCooldownMult = clamp(stats.dashCooldownMult, 0.35, 1.5);
  stats.pickupRadius = Math.max(48, stats.pickupRadius);

  return stats;
}

export function computeWeaponStats(
  weaponId: string,
  level: number,
  playerStats: StatBlock
): EffectiveWeaponStats {
  const def = WEAPON_MAP[weaponId];
  if (!def) {
    return {
      damage: 10,
      cooldown: 1,
      amount: 1,
      area: 40,
      pierce: 0,
      speed: 300,
      duration: 1,
      knockback: 50,
      critChanceBonus: 0,
    };
  }

  let damage = def.baseDamage;
  let cooldown = def.baseCooldown;
  let amount = def.baseAmount;
  let area = def.baseArea;
  let pierce = def.basePierce;
  let speed = def.baseSpeed;
  let duration = def.baseDuration;

  const appliedLevels = Math.min(level, def.maxLevel) - 1;
  for (let i = 0; i < appliedLevels && i < def.levelScaling.length; i++) {
    const step = def.levelScaling[i];
    damage += step.damageDelta;
    cooldown += step.cooldownDelta;
    amount += step.amountDelta;
    area += step.areaDelta;
    pierce += step.pierceDelta;
    speed += step.speedDelta;
    duration += step.durationDelta;
  }

  const finalDamage = Math.max(1, damage * playerStats.might);
  const finalCooldown = Math.max(0.14, cooldown / playerStats.attackSpeed);
  const finalAmount = Math.max(1, Math.round(amount + (def.tags.includes('aura') ? 0 : playerStats.amount)));
  const finalArea = Math.max(8, area * playerStats.area);
  const finalPierce = Math.max(0, pierce + (def.tags.includes('projectile') ? playerStats.pierce : 0));
  const finalSpeed = speed > 0 ? speed * playerStats.projectileSpeed : 0;
  const finalDuration = Math.max(0.12, duration * playerStats.duration);

  return {
    damage: finalDamage,
    cooldown: finalCooldown,
    amount: finalAmount,
    area: finalArea,
    pierce: finalPierce,
    speed: finalSpeed,
    duration: finalDuration,
    knockback: def.knockback,
    critChanceBonus: def.critBonus,
  };
}

export function computeXpForNextLevel(level: number): number {
  if (level <= 1) return 14;
  if (level <= 10) return Math.round(14 + (level - 1) * 11 + Math.pow(level - 1, 1.35) * 2.5);
  if (level <= 25) return Math.round(145 + (level - 10) * 26 + Math.pow(level - 10, 1.45) * 4);
  return Math.round(680 + (level - 25) * 52);
}

export function findElementalReaction(
  existingElement: ElementType | null,
  incomingElement: ElementType
): ElementalReactionDefinition | undefined {
  if (!existingElement || existingElement === incomingElement) return undefined;
  return ELEMENTAL_REACTIONS.find(
    (r) =>
      (r.elements[0] === existingElement && r.elements[1] === incomingElement) ||
      (r.elements[1] === existingElement && r.elements[0] === incomingElement)
  );
}

export function calculateHitDamage(params: {
  baseDamage: number;
  element: ElementType;
  critChance: number;
  critDamage: number;
  targetArmor: number;
  targetHpRatio: number;
  isBoss: boolean;
  isChilled: boolean;
  hasExecutionerSeal: boolean;
  hasFrostbiteIdol: boolean;
  hasVenomGland: boolean;
  rngRoll: number;
}): DamageEventSummary {
  let dmg = params.baseDamage;

  if (params.hasExecutionerSeal && (params.targetHpRatio <= 0.35 || params.isBoss)) {
    dmg *= 1.35;
  }
  if (params.hasFrostbiteIdol && params.isChilled) {
    dmg *= 1.25;
  }
  if (params.hasVenomGland && params.element === 'venom') {
    dmg *= 1.3;
  }

  let isCrit = false;
  let isSuperCrit = false;

  if (params.critChance > 1.0 && params.rngRoll < params.critChance - 1.0) {
    isCrit = true;
    isSuperCrit = true;
    dmg *= params.critDamage * 1.55;
  } else if (params.rngRoll < params.critChance) {
    isCrit = true;
    dmg *= params.critDamage;
  }

  // Armor reduces flat damage up to max 60% mitigation
  const mitigation = Math.min(dmg * 0.6, params.targetArmor * 0.75);
  const finalAmount = Math.max(1, Math.round(dmg - mitigation));

  return {
    amount: finalAmount,
    isCrit,
    isSuperCrit,
    element: params.element,
  };
}

export function getReadyEvolutions(
  weapons: ActiveWeaponState[],
  passives: ActivePassiveState[]
): string[] {
  const passiveIds = new Set(passives.filter((p) => p.level > 0).map((p) => p.definitionId));
  const ownedWeaponIds = new Set(weapons.map((w) => w.definitionId));
  const ready: string[] = [];

  for (const w of weapons) {
    const def = WEAPON_MAP[w.definitionId];
    if (!def || def.isEvolution || !def.evolvedId || !def.catalystPassiveId) continue;
    if (w.level >= def.maxLevel && passiveIds.has(def.catalystPassiveId) && !ownedWeaponIds.has(def.evolvedId)) {
      ready.push(def.evolvedId);
    }
  }
  return ready;
}

export function generateDraftOptions(params: {
  weapons: ActiveWeaponState[];
  passives: ActivePassiveState[];
  relics: ActiveRelicState[];
  banishedIds: Set<string>;
  unlockedRelicIds: string[];
  luck: number;
  rng: SeededRNG;
  maxWeapons?: number;
  maxPassives?: number;
}): DraftOption[] {
  const maxWeapons = params.maxWeapons ?? 6;
  const maxPassives = params.maxPassives ?? 6;

  const ownedWeaponMap = new Map(params.weapons.map((w) => [w.definitionId, w]));
  const ownedPassiveMap = new Map(params.passives.map((p) => [p.definitionId, p]));
  const ownedRelicSet = new Set(params.relics.map((r) => r.definitionId));

  const candidates: Array<{ option: DraftOption; weight: number }> = [];

  // 1. Check ready Evolutions (highest priority if unlocked!)
  const readyEvolutions = getReadyEvolutions(params.weapons, params.passives);
  for (const evoId of readyEvolutions) {
    if (params.banishedIds.has(evoId)) continue;
    const evo = WEAPON_MAP[evoId];
    if (!evo) continue;
    candidates.push({
      option: {
        uid: `evo-${evo.id}`,
        kind: 'evolution',
        id: evo.id,
        name: evo.name,
        subtitle: evo.subtitle,
        description: evo.description,
        currentLevel: 0,
        nextLevel: 1,
        maxLevel: 1,
        rarity: 'mythic',
        element: evo.element,
        color: evo.color,
        isNew: true,
        isEvolution: true,
        synergyHints: [`Replaces ${WEAPON_MAP[evo.evolvesFrom ?? '']?.name ?? 'Base Weapon'}`],
      },
      weight: 45,
    });
  }

  // 2. Weapon upgrades & new weapons
  for (const w of BASE_WEAPONS) {
    if (params.banishedIds.has(w.id)) continue;
    const active = ownedWeaponMap.get(w.id);
    if (active) {
      if (active.level < w.maxLevel) {
        const nextStep = w.levelScaling[active.level - 1];
        const hints: string[] = [];
        if (w.catalystPassiveId) {
          const cat = PASSIVE_MAP[w.catalystPassiveId];
          if (cat) {
            const hasCat = ownedPassiveMap.has(cat.id);
            hints.push(
              hasCat
                ? `Catalyst Ready: ${cat.name} (Evolves at Lv.${w.maxLevel})`
                : `Evolves with ${cat.name}`
            );
          }
        }
        candidates.push({
          option: {
            uid: `w-up-${w.id}`,
            kind: 'weapon',
            id: w.id,
            name: w.name,
            subtitle: w.subtitle,
            description: nextStep ? nextStep.summary : w.description,
            currentLevel: active.level,
            nextLevel: active.level + 1,
            maxLevel: w.maxLevel,
            rarity: active.level >= w.maxLevel - 1 ? 'epic' : w.rarity,
            element: w.element,
            color: w.color,
            isNew: false,
            isEvolution: false,
            synergyHints: hints,
          },
          weight: 18 + active.level * 1.5,
        });
      }
    } else if (params.weapons.length < maxWeapons) {
      const hints: string[] = [];
      if (w.catalystPassiveId && ownedPassiveMap.has(w.catalystPassiveId)) {
        hints.push(`Synergizes with owned ${PASSIVE_MAP[w.catalystPassiveId]?.name}`);
      }
      // Check elemental reaction synergy with owned weapons
      for (const owned of params.weapons) {
        const ownedDef = WEAPON_MAP[owned.definitionId];
        if (ownedDef) {
          const reaction = findElementalReaction(ownedDef.element, w.element);
          if (reaction) {
            hints.push(`Triggers ${reaction.name} with ${ownedDef.name}`);
            break;
          }
        }
      }
      candidates.push({
        option: {
          uid: `w-new-${w.id}`,
          kind: 'weapon',
          id: w.id,
          name: w.name,
          subtitle: w.subtitle,
          description: w.description,
          currentLevel: 0,
          nextLevel: 1,
          maxLevel: w.maxLevel,
          rarity: w.rarity,
          element: w.element,
          color: w.color,
          isNew: true,
          isEvolution: false,
          synergyHints: hints,
        },
        weight: 10 * (w.rarity === 'epic' ? 0.65 * params.luck : w.rarity === 'rare' ? 0.85 * params.luck : 1),
      });
    }
  }

  // 3. Passives
  for (const p of PASSIVE_DEFINITIONS) {
    if (params.banishedIds.has(p.id)) continue;
    const active = ownedPassiveMap.get(p.id);
    if (active) {
      if (active.level < p.maxLevel) {
        const evoTarget = BASE_WEAPONS.find(
          (w) => w.catalystPassiveId === p.id && ownedWeaponMap.has(w.id)
        );
        candidates.push({
          option: {
            uid: `p-up-${p.id}`,
            kind: 'passive',
            id: p.id,
            name: p.name,
            subtitle: p.subtitle,
            description: p.description,
            currentLevel: active.level,
            nextLevel: active.level + 1,
            maxLevel: p.maxLevel,
            rarity: p.rarity,
            element: p.element,
            color: p.color,
            isNew: false,
            isEvolution: false,
            synergyHints: evoTarget ? [`Catalyst for ${evoTarget.name}`] : [],
          },
          weight: 14,
        });
      }
    } else if (params.passives.length < maxPassives) {
      const evoTarget = BASE_WEAPONS.find(
        (w) => w.catalystPassiveId === p.id && ownedWeaponMap.has(w.id)
      );
      candidates.push({
        option: {
          uid: `p-new-${p.id}`,
          kind: 'passive',
          id: p.id,
          name: p.name,
          subtitle: p.subtitle,
          description: p.description,
          currentLevel: 0,
          nextLevel: 1,
          maxLevel: p.maxLevel,
          rarity: p.rarity,
          element: p.element,
          color: p.color,
          isNew: true,
          isEvolution: false,
          synergyHints: evoTarget ? [`Evolves owned ${evoTarget.name}!`] : [],
        },
        weight: evoTarget ? 15 : 8,
      });
    }
  }

  // 4. Relics (appear periodically as exciting rare/mythic choices)
  const unlockedSet = new Set(params.unlockedRelicIds);
  const availableRelics = RELIC_DEFINITIONS.filter(
    (r) =>
      !ownedRelicSet.has(r.id) &&
      !params.banishedIds.has(r.id) &&
      (r.unlockCostShards === 0 || unlockedSet.has(r.id))
  );
  if (availableRelics.length > 0 && params.rng.chance(clamp(0.28 * params.luck, 0.22, 0.65))) {
    const relic = params.rng.pick(availableRelics);
    candidates.push({
      option: {
        uid: `r-${relic.id}`,
        kind: 'relic',
        id: relic.id,
        name: relic.name,
        subtitle: relic.subtitle,
        description: relic.tradeoffText ? `${relic.description} (${relic.tradeoffText})` : relic.description,
        currentLevel: 0,
        nextLevel: 1,
        maxLevel: 1,
        rarity: relic.rarity,
        element: relic.element,
        color: relic.color,
        isNew: true,
        isEvolution: false,
        synergyHints: [relic.rarity === 'cursed' ? 'High-Risk Cursed Pact' : 'Unique Passive Relic'],
      },
      weight: 12 * params.luck,
    });
  }

  // Pick 3 unique options using weighted sampling
  const picked: DraftOption[] = [];
  const pool = candidates.slice();
  while (picked.length < 3 && pool.length > 0) {
    const chosen = params.rng.weightedPick(pool, (c) => c.weight);
    picked.push(chosen.option);
    const idx = pool.indexOf(chosen);
    if (idx >= 0) pool.splice(idx, 1);
  }

  // Fallback heal + gold option if everything is maxed out
  while (picked.length < 3) {
    picked.push({
      uid: `fallback-${picked.length}`,
      kind: 'heal_gold',
      id: 'aether_elixir',
      name: 'Molten Elixir & Bullion',
      subtitle: 'Maxed Arsenal Bonus',
      description: 'Restores 35 HP immediately and grants +45 Gold.',
      currentLevel: 0,
      nextLevel: 1,
      maxLevel: 1,
      rarity: 'rare',
      element: 'pyro',
      color: '#FBBF24',
      isNew: false,
      isEvolution: false,
      synergyHints: ['All equipment slots saturated'],
    });
  }

  return picked;
}

export function generateChestRoll(params: {
  weapons: ActiveWeaponState[];
  passives: ActivePassiveState[];
  relics: ActiveRelicState[];
  unlockedRelicIds: string[];
  luck: number;
  rng: SeededRNG;
}): ChestRollResult {
  const roll = params.rng.next() * params.luck;
  const itemCount = roll > 0.88 ? 5 : roll > 0.56 ? 3 : 1;
  const tier: ChestRollResult['tier'] =
    itemCount === 5 ? 'mythic_penta' : itemCount === 3 ? 'gold' : 'silver';

  const items: ChestRewardItem[] = [];
  const readyEvos = getReadyEvolutions(params.weapons, params.passives);

  // Guaranteed Evolution if ready!
  if (readyEvos.length > 0) {
    const evoId = readyEvos[0];
    const evo = WEAPON_MAP[evoId];
    if (evo) {
      items.push({
        kind: 'evolution',
        id: evo.id,
        name: evo.name,
        subtitle: evo.subtitle,
        rarity: 'mythic',
        color: evo.color,
        amountText: 'MYTHIC EVOLUTION',
        isEvolution: true,
      });
    }
  }

  const ownedWeaponUpgrades = params.weapons.filter((w) => {
    const def = WEAPON_MAP[w.definitionId];
    return def && !def.isEvolution && w.level < def.maxLevel;
  });
  const ownedPassiveUpgrades = params.passives.filter((p) => {
    const def = PASSIVE_MAP[p.definitionId];
    return def && p.level < def.maxLevel;
  });
  const ownedRelicSet = new Set(params.relics.map((r) => r.definitionId));
  const unlockedSet = new Set(params.unlockedRelicIds);
  const availRelics = RELIC_DEFINITIONS.filter(
    (r) => !ownedRelicSet.has(r.id) && (r.unlockCostShards === 0 || unlockedSet.has(r.id))
  );

  // Simulate tracking levels within multi-item chest so we don't exceed max level
  const simWeaponLevels = new Map(ownedWeaponUpgrades.map((w) => [w.definitionId, w.level]));
  const simPassiveLevels = new Map(ownedPassiveUpgrades.map((p) => [p.definitionId, p.level]));
  const simRelicsPicked = new Set<string>();

  while (items.length < itemCount) {
    const upgradeableW = Array.from(simWeaponLevels.entries()).filter(([id, lvl]) => {
      const def = WEAPON_MAP[id];
      return def && lvl < def.maxLevel;
    });
    const upgradeableP = Array.from(simPassiveLevels.entries()).filter(([id, lvl]) => {
      const def = PASSIVE_MAP[id];
      return def && lvl < def.maxLevel;
    });
    const remainingRelics = availRelics.filter((r) => !simRelicsPicked.has(r.id));

    const choice = params.rng.next();
    if (remainingRelics.length > 0 && choice < 0.34) {
      const relic = params.rng.pick(remainingRelics);
      simRelicsPicked.add(relic.id);
      items.push({
        kind: 'relic',
        id: relic.id,
        name: relic.name,
        subtitle: relic.subtitle,
        rarity: relic.rarity,
        color: relic.color,
        amountText: 'NEW RELIC',
        isEvolution: false,
      });
    } else if (upgradeableW.length > 0 && choice < 0.72) {
      const [id, lvl] = params.rng.pick(upgradeableW);
      const def = WEAPON_MAP[id]!;
      simWeaponLevels.set(id, lvl + 1);
      items.push({
        kind: 'weapon_upgrade',
        id,
        name: def.name,
        subtitle: `Rank ${lvl} -> ${lvl + 1}`,
        rarity: lvl + 1 >= def.maxLevel ? 'epic' : 'rare',
        color: def.color,
        amountText: `LV.${lvl + 1}`,
        isEvolution: false,
      });
    } else if (upgradeableP.length > 0) {
      const [id, lvl] = params.rng.pick(upgradeableP);
      const def = PASSIVE_MAP[id]!;
      simPassiveLevels.set(id, lvl + 1);
      items.push({
        kind: 'passive_upgrade',
        id,
        name: def.name,
        subtitle: `Rank ${lvl} -> ${lvl + 1}`,
        rarity: def.rarity,
        color: def.color,
        amountText: `LV.${lvl + 1}`,
        isEvolution: false,
      });
    } else {
      items.push({
        kind: 'shards',
        id: 'aether_shards',
        name: 'Aether Shard Cache',
        subtitle: 'Refined Forge Crystals',
        rarity: 'rare',
        color: '#38BDF8',
        amountText: '+6 SHARDS',
        isEvolution: false,
      });
    }
  }

  return {
    tier,
    goldBonus: Math.round((25 + itemCount * 18) * (1 + (params.luck - 1) * 0.4)),
    shardBonus: itemCount === 5 ? 12 : itemCount === 3 ? 6 : 3,
    items,
  };
}

export function calculateMasteryRank(params: {
  victory: boolean;
  kills: number;
  maxCombo: number;
  evolutionsForged: number;
  damageTaken: number;
  tormentLevel: number;
}): MasteryRank {
  if (!params.victory) {
    if (params.kills >= 450 && params.evolutionsForged >= 1) return 'B';
    return 'C';
  }
  let points = 50 + params.tormentLevel * 12;
  points += Math.min(25, Math.floor(params.kills / 40));
  points += Math.min(15, params.evolutionsForged * 6);
  points += Math.min(10, Math.floor(params.maxCombo / 25));
  if (params.damageTaken < 120) points += 10;

  if (points >= 100) return 'S+';
  if (points >= 85) return 'S';
  if (points >= 70) return 'A';
  if (points >= 55) return 'B';
  return 'C';
}

export function getRarityColor(rarity: RarityTier): string {
  switch (rarity) {
    case 'mythic':
      return '#F59E0B';
    case 'epic':
      return '#C084FC';
    case 'rare':
      return '#38BDF8';
    case 'cursed':
      return '#F43F5E';
    default:
      return '#94A3B8';
  }
}
