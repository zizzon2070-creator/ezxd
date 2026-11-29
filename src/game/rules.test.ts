import test from 'node:test';
import assert from 'node:assert/strict';

import { HERO_MAP } from './data/heroes';
import { WEAPON_MAP } from './data/weapons';
import { CONSTELLATION_NODES } from './data/talents_forge';
import { SpatialHashGrid, circlesOverlap, pointInCone, segmentIntersectsCircle } from './math';
import { SeededRNG, generateDailyMutator } from './rng';
import {
  calculateHitDamage,
  calculateMasteryRank,
  computeFinalStats,
  computeWeaponStats,
  computeXpForNextLevel,
  findElementalReaction,
  generateChestRoll,
  generateDraftOptions,
  getReadyEvolutions,
} from './rules';
import {
  applyRunResultToSave,
  createDefaultSaveState,
  refundAllConstellations,
  upgradeConstellationNode,
} from './storage';

test('SeededRNG is deterministic for identical seeds and daily mutators', () => {
  const a = new SeededRNG('daily-2026-11-28');
  const b = new SeededRNG('daily-2026-11-28');
  for (let i = 0; i < 12; i++) {
    assert.equal(a.next(), b.next());
  }
  const mut1 = generateDailyMutator('2026-11-28');
  const mut2 = generateDailyMutator('2026-11-28');
  assert.deepEqual(mut1, mut2);
});

test('SpatialHashGrid returns colliding entities accurately', () => {
  const grid = new SpatialHashGrid(96);
  grid.insert(0, 100, 100, 14);
  grid.insert(1, 130, 115, 14);
  grid.insert(2, 650, 650, 14);

  const out: number[] = [];
  const seen = new Int32Array(10);
  grid.query(110, 110, 45, out, seen, 1);

  assert.equal(out.includes(0), true);
  assert.equal(out.includes(1), true);
  assert.equal(out.includes(2), false);
});

test('2D geometry helpers detect cones, circles, and segments', () => {
  assert.equal(circlesOverlap(0, 0, 10, 15, 0, 6), true);
  assert.equal(circlesOverlap(0, 0, 10, 25, 0, 6), false);
  assert.equal(segmentIntersectsCircle(0, 0, 100, 0, 50, 8, 10), true);
  assert.equal(segmentIntersectsCircle(0, 0, 100, 0, 50, 25, 10), false);
  assert.equal(pointInCone(0, 0, 0, Math.PI / 4, 120, 80, 10, 12), true);
  assert.equal(pointInCone(0, 0, 0, Math.PI / 4, 120, -80, 0, 12), false);
});

test('Elemental reactions trigger symmetrically between paired elements', () => {
  const r1 = findElementalReaction('pyro', 'cryo');
  const r2 = findElementalReaction('cryo', 'pyro');
  assert.ok(r1);
  assert.equal(r1.id, 'thermal_shatter');
  assert.equal(r2?.id, 'thermal_shatter');

  const same = findElementalReaction('pyro', 'pyro');
  assert.equal(same, undefined);
});

test('Stat aggregation applies Hero, Constellation, Passives, Relics, and Fever', () => {
  const kaelen = HERO_MAP.kaelen;
  const base = computeFinalStats({
    hero: kaelen,
    constellationRanks: { core_spark: 5 }, // +20% Might
    equippedRuneIds: ['rune_ember_1'], // +6% Might, +5% Area
    passives: [{ definitionId: 'war_tome', level: 2 }], // +24% Might
    relics: [{ definitionId: 'glass_cannon_sigil', stacks: 1 }], // +45% Might, 0.7x MaxHP
    hpFraction: 1.0,
    feverActive: true, // +30% Might
    reaperKills: 0,
    tormentLevel: 0,
  });

  // Base 1.08 + 0.20 + 0.06 + 0.24 + 0.45 + 0.30 = 2.33
  assert.ok(Math.abs(base.might - 2.33) < 0.01);
  assert.ok(base.maxHp < kaelen.baseStats.maxHp);
});

test('Weapon scaling and Evolution readiness trigger properly at Lv.8 + Catalyst', () => {
  const kaelen = HERO_MAP.kaelen;
  const stats = computeFinalStats({
    hero: kaelen,
    constellationRanks: {},
    equippedRuneIds: [],
    passives: [{ definitionId: 'war_tome', level: 1 }],
    relics: [],
    hpFraction: 1,
    feverActive: false,
    reaperKills: 0,
    tormentLevel: 0,
  });

  const lv1 = computeWeaponStats('ember_greatsword', 1, stats);
  const lv8 = computeWeaponStats('ember_greatsword', 8, stats);
  assert.ok(lv8.damage > lv1.damage);
  assert.ok(lv8.cooldown < lv1.cooldown);
  assert.ok(lv8.amount > lv1.amount);

  const notReady = getReadyEvolutions(
    [{ definitionId: 'ember_greatsword', level: 7, cooldownTimer: 0, totalDamage: 0, kills: 0, orbitAngle: 0 }],
    [{ definitionId: 'war_tome', level: 1 }]
  );
  assert.equal(notReady.length, 0);

  const ready = getReadyEvolutions(
    [{ definitionId: 'ember_greatsword', level: 8, cooldownTimer: 0, totalDamage: 0, kills: 0, orbitAngle: 0 }],
    [{ definitionId: 'war_tome', level: 1 }]
  );
  assert.deepEqual(ready, ['solaris_cleaver']);
});

test('Critical and Super-Crit hit damage math respects armor mitigation', () => {
  const normal = calculateHitDamage({
    baseDamage: 100,
    element: 'pyro',
    critChance: 0.2,
    critDamage: 2.0,
    targetArmor: 10,
    targetHpRatio: 0.8,
    isBoss: false,
    isChilled: false,
    hasExecutionerSeal: false,
    hasFrostbiteIdol: false,
    hasVenomGland: false,
    rngRoll: 0.9,
  });
  assert.equal(normal.isCrit, false);
  assert.equal(normal.amount, 93); // 100 - 7.5 = 92.5 -> 93

  const superCrit = calculateHitDamage({
    baseDamage: 100,
    element: 'volt',
    critChance: 1.5,
    critDamage: 2.0,
    targetArmor: 0,
    targetHpRatio: 0.2,
    isBoss: true,
    isChilled: false,
    hasExecutionerSeal: true,
    hasFrostbiteIdol: false,
    hasVenomGland: false,
    rngRoll: 0.1,
  });
  assert.equal(superCrit.isSuperCrit, true);
  assert.ok(superCrit.amount > 400);
});

test('Draft generator and Chest roulette produce valid choices and evolutions', () => {
  const rng = new SeededRNG(42);
  const weapons = [
    { definitionId: 'ember_greatsword', level: 8, cooldownTimer: 0, totalDamage: 100, kills: 5, orbitAngle: 0 },
  ];
  const passives = [{ definitionId: 'war_tome', level: 1 }];

  const draft = generateDraftOptions({
    weapons,
    passives,
    relics: [],
    banishedIds: new Set(),
    unlockedRelicIds: ['vampiric_goblet'],
    luck: 1.2,
    rng,
  });

  assert.equal(draft.length, 3);
  assert.equal(new Set(draft.map((d) => d.uid)).size, 3);

  const chest = generateChestRoll({
    weapons,
    passives,
    relics: [],
    unlockedRelicIds: ['vampiric_goblet'],
    luck: 1.2,
    rng,
  });
  assert.ok(chest.items.length >= 1);
  assert.equal(chest.items[0].id, 'solaris_cleaver');
  assert.equal(chest.items[0].isEvolution, true);
});

test('Constellation upgrade, refund, XP curve, Mastery Rank, and Save persistence work end-to-end', () => {
  assert.ok(computeXpForNextLevel(10) > computeXpForNextLevel(2));
  assert.equal(CONSTELLATION_NODES.length, 42);
  assert.ok(WEAPON_MAP.solaris_cleaver.isEvolution);

  let save = createDefaultSaveState('2026-11-28');
  save.gold = 500;
  const upgraded = upgradeConstellationNode(save, 'core_spark');
  assert.ok(upgraded);
  assert.equal(upgraded.constellationRanks.core_spark, 1);
  assert.equal(upgraded.gold, 440);

  const refunded = refundAllConstellations(upgraded);
  assert.equal(refunded.gold, 500);
  assert.deepEqual(refunded.constellationRanks, {});

  const rank = calculateMasteryRank({
    victory: true,
    kills: 1100,
    maxCombo: 260,
    evolutionsForged: 3,
    damageTaken: 60,
    tormentLevel: 2,
  });
  assert.equal(rank, 'S+');

  const updated = applyRunResultToSave(
    save,
    {
      victory: true,
      heroId: 'kaelen',
      heroName: 'Kaelen',
      biomeId: 'ashen_forge',
      biomeName: 'Ashen Obsidian Forge',
      tormentLevel: 0,
      isDailyRun: false,
      durationSeconds: 300,
      levelReached: 24,
      kills: 820,
      elitesSlain: 9,
      bossesSlain: 1,
      maxCombo: 140,
      reactionsTriggered: 32,
      evolutionsForged: 2,
      damageDealt: 185000,
      damageTaken: 95,
      goldEarned: 340,
      shardsEarned: 38,
      score: 12450,
      masteryRank: 'S',
      bossHpRemainingPercent: 0,
      weaponBreakdown: [],
      relicIds: [],
      passiveIds: [],
    },
    {
      chestsOpened: 4,
      shrinesCaptured: 1,
      discoveredWeapons: ['ember_greatsword', 'chrono_bolts'],
      discoveredEvolutions: ['solaris_cleaver'],
      enemyKillsMap: { ash_crawler: 400 },
    }
  );

  assert.equal(updated.clearedBiomeIds.includes('ashen_forge'), true);
  assert.equal(updated.unlockedBiomeIds.includes('sunken_sanctum'), true);
  assert.equal(updated.stats.totalWins, 1);
  assert.equal(updated.shards, save.shards + 38);
});
