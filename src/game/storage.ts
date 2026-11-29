import { ACHIEVEMENT_DEFINITIONS, getDailyBounties } from './data/achievements_quests';
import { CONSTELLATION_NODES, getConstellationNodeCost, isConstellationNodeUnlocked } from './data/talents_forge';
import { getTodayUtcKey } from './rng';
import type { PersistentSaveState, RunSummarySnapshot } from './types';

const STORAGE_KEY = 'aetherforge_chronicle_save_v1';

export function createDefaultSaveState(today: string = getTodayUtcKey()): PersistentSaveState {
  return {
    version: 1,
    gold: 180,
    shards: 15,
    selectedHeroId: 'kaelen',
    selectedBiomeId: 'ashen_forge',
    selectedTorment: 0,
    unlockedHeroIds: ['kaelen', 'lyra'],
    unlockedBiomeIds: ['ashen_forge'],
    clearedBiomeIds: [],
    unlockedRelicIds: ['vampiric_goblet', 'static_battery', 'iron_maiden_ward', 'magnet_singularity', 'soul_lantern_charm', 'glass_cannon_sigil'],
    constellationRanks: {},
    ownedRuneIds: [],
    equippedRuneIds: [],
    discoveredWeaponIds: ['ember_greatsword', 'chrono_bolts'],
    discoveredEvolutionIds: [],
    discoveredEnemyIds: {},
    claimedAchievementIds: [],
    dailyCompletedDate: null,
    dailyBountyProgress: {},
    dailyBountyClaimedIds: [],
    dailyBountyDate: today,
    bestRunByBiome: {},
    recentRuns: [],
    stats: {
      totalRuns: 0,
      totalWins: 0,
      totalKills: 0,
      elitesSlain: 0,
      bossesDefeated: 0,
      evolutionsForged: 0,
      reactionsTriggered: 0,
      chestsOpened: 0,
      highestLevel: 1,
      highestFever: 0,
      highestScore: 0,
      goldCollected: 0,
    },
    settings: {
      muted: false,
      masterVolume: 0.65,
      sfxVolume: 0.8,
      musicVolume: 0.45,
      autoAimDefault: true,
      screenShakeScale: 1,
      showDamageNumbers: true,
      highContrastTelegraphs: true,
    },
  };
}

export function loadSaveState(): PersistentSaveState {
  const defaults = createDefaultSaveState();
  if (typeof window === 'undefined' || !window.localStorage) {
    return defaults;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistentSaveState>;
    const today = getTodayUtcKey();
    const sameBountyDay = parsed.dailyBountyDate === today;

    return {
      ...defaults,
      ...parsed,
      stats: {
        ...defaults.stats,
        ...(parsed.stats ?? {}),
      },
      settings: {
        ...defaults.settings,
        ...(parsed.settings ?? {}),
      },
      dailyBountyDate: today,
      dailyBountyProgress: sameBountyDay ? (parsed.dailyBountyProgress ?? {}) : {},
      dailyBountyClaimedIds: sameBountyDay ? (parsed.dailyBountyClaimedIds ?? []) : [],
    };
  } catch {
    return defaults;
  }
}

export function persistSaveState(state: PersistentSaveState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function getAchievementCurrentValue(
  save: PersistentSaveState,
  statKey: (typeof ACHIEVEMENT_DEFINITIONS)[number]['statKey']
): number {
  switch (statKey) {
    case 'biomesCleared':
      return save.clearedBiomeIds.length;
    case 'tormentCleared': {
      let maxT = 0;
      for (const entry of Object.values(save.bestRunByBiome)) {
        if (entry.torment > maxT) maxT = entry.torment;
      }
      return maxT;
    }
    default:
      return save.stats[statKey] ?? 0;
  }
}

export function applyRunResultToSave(
  save: PersistentSaveState,
  summary: RunSummarySnapshot,
  extra: {
    chestsOpened: number;
    shrinesCaptured: number;
    discoveredWeapons: string[];
    discoveredEvolutions: string[];
    enemyKillsMap: Record<string, number>;
  }
): PersistentSaveState {
  const today = getTodayUtcKey();
  const next: PersistentSaveState = {
    ...save,
    gold: save.gold + summary.goldEarned,
    shards: save.shards + summary.shardsEarned,
    unlockedBiomeIds: save.unlockedBiomeIds.slice(),
    clearedBiomeIds: save.clearedBiomeIds.slice(),
    discoveredWeaponIds: Array.from(new Set([...save.discoveredWeaponIds, ...extra.discoveredWeapons])),
    discoveredEvolutionIds: Array.from(new Set([...save.discoveredEvolutionIds, ...extra.discoveredEvolutions])),
    discoveredEnemyIds: { ...save.discoveredEnemyIds },
    bestRunByBiome: { ...save.bestRunByBiome },
    recentRuns: [summary, ...save.recentRuns].slice(0, 12),
    dailyBountyDate: today,
    dailyBountyProgress: save.dailyBountyDate === today ? { ...save.dailyBountyProgress } : {},
    dailyBountyClaimedIds: save.dailyBountyDate === today ? save.dailyBountyClaimedIds.slice() : [],
    stats: {
      ...save.stats,
      totalRuns: save.stats.totalRuns + 1,
      totalWins: save.stats.totalWins + (summary.victory ? 1 : 0),
      totalKills: save.stats.totalKills + summary.kills,
      elitesSlain: save.stats.elitesSlain + summary.elitesSlain,
      bossesDefeated: save.stats.bossesDefeated + summary.bossesSlain,
      evolutionsForged: save.stats.evolutionsForged + summary.evolutionsForged,
      reactionsTriggered: save.stats.reactionsTriggered + summary.reactionsTriggered,
      chestsOpened: save.stats.chestsOpened + extra.chestsOpened,
      highestLevel: Math.max(save.stats.highestLevel, summary.levelReached),
      highestFever: Math.max(save.stats.highestFever, summary.maxCombo),
      highestScore: Math.max(save.stats.highestScore, summary.score),
      goldCollected: save.stats.goldCollected + summary.goldEarned,
    },
  };

  for (const [enemyId, count] of Object.entries(extra.enemyKillsMap)) {
    next.discoveredEnemyIds[enemyId] = (next.discoveredEnemyIds[enemyId] ?? 0) + count;
  }

  if (summary.victory) {
    if (!next.clearedBiomeIds.includes(summary.biomeId)) {
      next.clearedBiomeIds.push(summary.biomeId);
    }
    const biomeOrder = ['ashen_forge', 'sunken_sanctum', 'astral_spire', 'crimson_catacombs', 'void_zenith'];
    const idx = biomeOrder.indexOf(summary.biomeId);
    if (idx >= 0 && idx + 1 < biomeOrder.length) {
      const nextBiome = biomeOrder[idx + 1];
      if (!next.unlockedBiomeIds.includes(nextBiome)) {
        next.unlockedBiomeIds.push(nextBiome);
      }
    }
    if (summary.isDailyRun) {
      next.dailyCompletedDate = today;
    }
  }

  const prevBest = next.bestRunByBiome[summary.biomeId];
  if (!prevBest || summary.score > prevBest.score) {
    next.bestRunByBiome[summary.biomeId] = {
      score: summary.score,
      time: Math.round(summary.durationSeconds),
      rank: summary.masteryRank,
      torment: summary.tormentLevel,
    };
  }

  // Update Daily Bounties progress
  const activeBounties = getDailyBounties(today);
  for (const b of activeBounties) {
    let delta = 0;
    if (b.targetType === 'kills') delta = summary.kills;
    else if (b.targetType === 'elites') delta = summary.elitesSlain;
    else if (b.targetType === 'reactions') delta = summary.reactionsTriggered;
    else if (b.targetType === 'evolutions') delta = summary.evolutionsForged;
    else if (b.targetType === 'shrines') delta = extra.shrinesCaptured;
    else if (b.targetType === 'minutes') delta = Math.floor(summary.durationSeconds / 60);

    next.dailyBountyProgress[b.id] = (next.dailyBountyProgress[b.id] ?? 0) + delta;
  }

  return next;
}

export function upgradeConstellationNode(
  save: PersistentSaveState,
  nodeId: string
): PersistentSaveState | null {
  const node = CONSTELLATION_NODES.find((n) => n.id === nodeId);
  if (!node) return null;
  const currentRank = save.constellationRanks[nodeId] ?? 0;
  if (currentRank >= node.maxRank) return null;
  if (!isConstellationNodeUnlocked(node, save.constellationRanks)) return null;
  const cost = getConstellationNodeCost(node, currentRank);
  if (save.gold < cost) return null;

  return {
    ...save,
    gold: save.gold - cost,
    constellationRanks: {
      ...save.constellationRanks,
      [nodeId]: currentRank + 1,
    },
  };
}

export function refundAllConstellations(save: PersistentSaveState): PersistentSaveState {
  let refund = 0;
  for (const node of CONSTELLATION_NODES) {
    const rank = save.constellationRanks[node.id] ?? 0;
    for (let r = 0; r < rank; r++) {
      refund += getConstellationNodeCost(node, r);
    }
  }
  return {
    ...save,
    gold: save.gold + refund,
    constellationRanks: {},
  };
}
