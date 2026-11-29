import test from 'node:test';
import assert from 'node:assert/strict';
import { GameInputHub } from './engine/input';
import { ProceduralAudioEngine } from './engine/audio';
import { PooledVfxManager } from './engine/particles';
import { GameSimulation } from './engine/simulation';
import {
  applyRunResultToSave,
  createDefaultSaveState,
  refundAllConstellations,
  upgradeConstellationNode,
} from './storage';
import type { DraftOption, GameScreenState, HudSnapshot, RunSummarySnapshot } from './types';

function createHeadlessSim() {
  const audio = new ProceduralAudioEngine(true);
  const vfx = new PooledVfxManager();
  const input = new GameInputHub();
  const states: GameScreenState[] = [];
  const huds: HudSnapshot[] = [];
  let latestDraft: DraftOption[] = [];
  let gameOverCalled = false;

  const sim = new GameSimulation(audio, vfx, input, {
    onScreenStateChange: (next) => states.push(next),
    onHudUpdate: (snap) => huds.push(snap),
    onOpenLevelUp: (opts) => {
      latestDraft = opts;
    },
    onOpenChest: () => {},
    onGameOver: () => {
      gameOverCalled = true;
    },
  });

  return {
    sim,
    vfx,
    input,
    states,
    huds,
    getLatestDraft: () => latestDraft,
    wasGameOverCalled: () => gameOverCalled,
  };
}

test('PooledVfxManager reuses fixed-capacity ring buffers without growing', () => {
  const vfx = new PooledVfxManager();
  const initialParticleCount = vfx.particles.length;
  for (let i = 0; i < initialParticleCount + 120; i++) {
    vfx.spawnParticle(i, i * 2, 10, -10, '#F59E0B', 4, 0.5);
  }
  assert.equal(vfx.particles.length, initialParticleCount);
  vfx.update(0.1);
  assert.equal(vfx.particles[0].active, true);
  vfx.clear();
  assert.equal(vfx.particles.every((p) => !p.active), true);
});

test('GameSimulation starts cleanly, clamps dt, and survives initial seconds with zero input', () => {
  const { sim, huds } = createHeadlessSim();
  const save = createDefaultSaveState('2026-11-28');
  sim.startNewRun(save);

  assert.equal(sim.screenState, 'playing');
  // Simulate 3 full seconds (180 frames at 60Hz) without input
  for (let i = 0; i < 180; i++) {
    sim.step(1 / 60);
  }
  assert.equal(sim.screenState, 'playing');
  assert.ok(huds.length > 0);
  const lastHud = huds[huds.length - 1];
  assert.ok(lastHud.hp > 0);
  assert.ok(lastHud.elapsedSeconds >= 2.9 && lastHud.elapsedSeconds <= 3.1);

  // dt clamping safety check: huge delta spike must never advance elapsedSeconds by more than 0.05s
  const before = sim.getRenderView().time;
  sim.step(10.0);
  const after = sim.getRenderView().time;
  assert.ok(after - before <= 0.0501);
});

test('GameSimulation pause toggle freezes simulation time and draft reroll decrements counter', () => {
  const { sim, huds } = createHeadlessSim();
  const save = createDefaultSaveState('2026-11-28');
  sim.startNewRun(save);

  sim.step(0.04);
  const timeBeforePause = huds[huds.length - 1]?.elapsedSeconds ?? 0;

  sim.togglePause();
  assert.equal(sim.screenState, 'paused');

  for (let i = 0; i < 20; i++) {
    sim.step(0.05);
  }
  // Elapsed combat seconds must not advance while paused
  assert.equal(sim.getRenderView().time > 0, true);
  sim.togglePause();
  assert.equal(sim.screenState, 'playing');
  assert.ok(Math.abs(huds[huds.length - 1].elapsedSeconds - timeBeforePause) < 0.02);

  const rerolled = sim.rerollDraft();
  assert.ok(rerolled && rerolled.length === 3);
  assert.equal(huds[huds.length - 1].rerollsRemaining, 1);
});

test('Constellation upgrade and refund cycle preserves gold conservation', () => {
  const base = createDefaultSaveState('2026-11-28');
  const startingGold = base.gold;
  const upgraded = upgradeConstellationNode(base, 'core_spark');
  assert.ok(upgraded !== null);
  assert.equal(upgraded.constellationRanks.core_spark, 1);
  assert.ok(upgraded.gold < startingGold);

  const refunded = refundAllConstellations(upgraded);
  assert.equal(refunded.gold, startingGold);
  assert.deepEqual(refunded.constellationRanks, {});
});

test('applyRunResultToSave unlocks next biome on victory and updates bounties', () => {
  const base = createDefaultSaveState('2026-11-28');
  const summary: RunSummarySnapshot = {
    victory: true,
    heroId: 'kaelen',
    heroName: 'Kaelen',
    biomeId: 'ashen_forge',
    biomeName: 'Ashen Forge',
    tormentLevel: 1,
    isDailyRun: false,
    durationSeconds: 420,
    levelReached: 24,
    kills: 640,
    elitesSlain: 8,
    bossesSlain: 1,
    maxCombo: 120,
    reactionsTriggered: 32,
    evolutionsForged: 2,
    damageDealt: 185000,
    damageTaken: 90,
    goldEarned: 520,
    shardsEarned: 35,
    score: 18400,
    masteryRank: 'S',
    bossHpRemainingPercent: 0,
    weaponBreakdown: [],
    relicIds: [],
    passiveIds: [],
  };

  const next = applyRunResultToSave(base, summary, {
    chestsOpened: 3,
    shrinesCaptured: 2,
    discoveredWeapons: ['ember_greatsword', 'frost_nova_orb'],
    discoveredEvolutions: ['surtr_cataclysm'],
    enemyKillsMap: { cinder_imp: 250 },
  });

  assert.ok(next.clearedBiomeIds.includes('ashen_forge'));
  assert.ok(next.unlockedBiomeIds.includes('sunken_sanctum'));
  assert.equal(next.gold, base.gold + 520);
  assert.equal(next.shards, base.shards + 35);
  assert.equal(next.stats.totalWins, 1);
  assert.equal(next.discoveredEnemyIds.cinder_imp, 250);
  assert.equal(next.recentRuns.length, 1);
});
