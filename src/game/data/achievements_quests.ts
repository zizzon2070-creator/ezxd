import type { AchievementDefinition, DailyBountyDefinition } from '../types';
import { SeededRNG, getTodayUtcKey, hashStringFNV1a } from '../rng';

export const ACHIEVEMENT_DEFINITIONS: AchievementDefinition[] = [
  // COMBAT KILLS (10)
  { id: 'kills_100', name: 'First Blood', description: 'Slay 100 Abyssal foes across all runs.', category: 'combat', targetValue: 100, rewardShards: 10, rewardGold: 150, statKey: 'totalKills' },
  { id: 'kills_500', name: 'Cinder Sweeper', description: 'Slay 500 Abyssal foes across all runs.', category: 'combat', targetValue: 500, rewardShards: 18, rewardGold: 300, statKey: 'totalKills' },
  { id: 'kills_2000', name: 'Horde Breaker', description: 'Slay 2,000 Abyssal foes across all runs.', category: 'combat', targetValue: 2000, rewardShards: 30, rewardGold: 600, statKey: 'totalKills' },
  { id: 'kills_5000', name: 'Vanguard Butcher', description: 'Slay 5,000 Abyssal foes across all runs.', category: 'combat', targetValue: 5000, rewardShards: 50, rewardGold: 1000, statKey: 'totalKills' },
  { id: 'kills_15000', name: 'Scourge of the Abyss', description: 'Slay 15,000 Abyssal foes across all runs.', category: 'combat', targetValue: 15000, rewardShards: 90, rewardGold: 2000, statKey: 'totalKills' },
  { id: 'elites_10', name: 'Champion Hunter', description: 'Slay 10 Elite monsters.', category: 'combat', targetValue: 10, rewardShards: 15, rewardGold: 250, statKey: 'elitesSlain' },
  { id: 'elites_50', name: 'Elite Executioner', description: 'Slay 50 Elite monsters.', category: 'combat', targetValue: 50, rewardShards: 35, rewardGold: 650, statKey: 'elitesSlain' },
  { id: 'elites_200', name: 'Harbinger Bane', description: 'Slay 200 Elite monsters.', category: 'combat', targetValue: 200, rewardShards: 75, rewardGold: 1500, statKey: 'elitesSlain' },
  { id: 'boss_1', name: 'Warden Toppler', description: 'Defeat your first Abyssal Boss.', category: 'combat', targetValue: 1, rewardShards: 25, rewardGold: 400, statKey: 'bossesDefeated' },
  { id: 'boss_10', name: 'Godslayer Vanguard', description: 'Defeat 10 Abyssal Bosses.', category: 'combat', targetValue: 10, rewardShards: 85, rewardGold: 1800, statKey: 'bossesDefeated' },

  // FORGE & EVOLUTIONS (12)
  { id: 'evo_1', name: 'Mythic Awakening', description: 'Forge your first Mythic Weapon Evolution.', category: 'forge', targetValue: 1, rewardShards: 25, rewardGold: 350, statKey: 'evolutionsForged' },
  { id: 'evo_5', name: 'Master Artificer', description: 'Forge 5 Weapon Evolutions across runs.', category: 'forge', targetValue: 5, rewardShards: 45, rewardGold: 750, statKey: 'evolutionsForged' },
  { id: 'evo_15', name: 'Celestial Armorer', description: 'Forge 15 Weapon Evolutions across runs.', category: 'forge', targetValue: 15, rewardShards: 80, rewardGold: 1500, statKey: 'evolutionsForged' },
  { id: 'evo_35', name: 'Mythic Architect', description: 'Forge 35 Weapon Evolutions across runs.', category: 'forge', targetValue: 35, rewardShards: 140, rewardGold: 2800, statKey: 'evolutionsForged' },
  { id: 'react_25', name: 'Alchemical Catalyst', description: 'Trigger 25 Elemental Reactions.', category: 'forge', targetValue: 25, rewardShards: 16, rewardGold: 240, statKey: 'reactionsTriggered' },
  { id: 'react_150', name: 'Tempest Alchemist', description: 'Trigger 150 Elemental Reactions.', category: 'forge', targetValue: 150, rewardShards: 40, rewardGold: 700, statKey: 'reactionsTriggered' },
  { id: 'react_600', name: 'Primordial Reactor', description: 'Trigger 600 Elemental Reactions.', category: 'forge', targetValue: 600, rewardShards: 90, rewardGold: 1800, statKey: 'reactionsTriggered' },
  { id: 'chests_5', name: 'Relic Seeker', description: 'Open 5 Treasure Chests.', category: 'forge', targetValue: 5, rewardShards: 12, rewardGold: 200, statKey: 'chestsOpened' },
  { id: 'chests_25', name: 'Vault Raider', description: 'Open 25 Treasure Chests.', category: 'forge', targetValue: 25, rewardShards: 35, rewardGold: 600, statKey: 'chestsOpened' },
  { id: 'chests_75', name: 'Hoard Sovereign', description: 'Open 75 Treasure Chests.', category: 'forge', targetValue: 75, rewardShards: 75, rewardGold: 1400, statKey: 'chestsOpened' },
  { id: 'gold_2500', name: 'Gilded Purse', description: 'Accumulate 2,500 Gold across runs.', category: 'forge', targetValue: 2500, rewardShards: 20, rewardGold: 400, statKey: 'goldCollected' },
  { id: 'gold_20000', name: 'Aether Baron', description: 'Accumulate 20,000 Gold across runs.', category: 'forge', targetValue: 20000, rewardShards: 70, rewardGold: 1500, statKey: 'goldCollected' },

  // MASTERY & COMBO (13)
  { id: 'lvl_10', name: 'Apprentice Ascendant', description: 'Reach Level 10 in a single run.', category: 'mastery', targetValue: 10, rewardShards: 12, rewardGold: 180, statKey: 'highestLevel' },
  { id: 'lvl_20', name: 'Veteran Ascendant', description: 'Reach Level 20 in a single run.', category: 'mastery', targetValue: 20, rewardShards: 28, rewardGold: 450, statKey: 'highestLevel' },
  { id: 'lvl_35', name: 'Transcendent Soul', description: 'Reach Level 35 in a single run.', category: 'mastery', targetValue: 35, rewardShards: 65, rewardGold: 1200, statKey: 'highestLevel' },
  { id: 'lvl_50', name: 'Astral Apotheosis', description: 'Reach Level 50 in a single run.', category: 'mastery', targetValue: 50, rewardShards: 120, rewardGold: 2500, statKey: 'highestLevel' },
  { id: 'fever_50', name: 'Hot Streak', description: 'Reach a 50-kill Combo Streak.', category: 'mastery', targetValue: 50, rewardShards: 14, rewardGold: 200, statKey: 'highestFever' },
  { id: 'fever_150', name: 'Unbroken Tempest', description: 'Reach a 150-kill Combo Streak.', category: 'mastery', targetValue: 150, rewardShards: 32, rewardGold: 550, statKey: 'highestFever' },
  { id: 'fever_400', name: 'Endless Carnage', description: 'Reach a 400-kill Combo Streak.', category: 'mastery', targetValue: 400, rewardShards: 75, rewardGold: 1400, statKey: 'highestFever' },
  { id: 'runs_3', name: 'Persistent Vanguard', description: 'Complete 3 expeditions.', category: 'mastery', targetValue: 3, rewardShards: 12, rewardGold: 200, statKey: 'totalRuns' },
  { id: 'runs_12', name: 'Seasoned Expeditionary', description: 'Complete 12 expeditions.', category: 'mastery', targetValue: 12, rewardShards: 35, rewardGold: 650, statKey: 'totalRuns' },
  { id: 'runs_30', name: 'Chronicle Immortal', description: 'Complete 30 expeditions.', category: 'mastery', targetValue: 30, rewardShards: 80, rewardGold: 1600, statKey: 'totalRuns' },
  { id: 'torment_1', name: 'Into the Crucible', description: 'Clear any Realm on Torment 1+.', category: 'mastery', targetValue: 1, rewardShards: 35, rewardGold: 600, statKey: 'tormentCleared' },
  { id: 'torment_3', name: 'Abyssal Challenger', description: 'Clear any Realm on Torment 3+.', category: 'mastery', targetValue: 3, rewardShards: 80, rewardGold: 1500, statKey: 'tormentCleared' },
  { id: 'torment_5', name: 'Sovereign of Torment', description: 'Clear any Realm on Torment 5.', category: 'mastery', targetValue: 5, rewardShards: 160, rewardGold: 3500, statKey: 'tormentCleared' },

  // EXPLORATION (10)
  { id: 'biome_1', name: 'Ashen Conqueror', description: 'Clear 1 distinct Biome.', category: 'exploration', targetValue: 1, rewardShards: 25, rewardGold: 450, statKey: 'biomesCleared' },
  { id: 'biome_2', name: 'Trench Diver', description: 'Clear 2 distinct Biomes.', category: 'exploration', targetValue: 2, rewardShards: 45, rewardGold: 850, statKey: 'biomesCleared' },
  { id: 'biome_3', name: 'Spire Climber', description: 'Clear 3 distinct Biomes.', category: 'exploration', targetValue: 3, rewardShards: 70, rewardGold: 1300, statKey: 'biomesCleared' },
  { id: 'biome_4', name: 'Catacomb Liberator', description: 'Clear 4 distinct Biomes.', category: 'exploration', targetValue: 4, rewardShards: 100, rewardGold: 1900, statKey: 'biomesCleared' },
  { id: 'biome_5', name: 'Master of All Realms', description: 'Clear all 5 Biomes.', category: 'exploration', targetValue: 5, rewardShards: 180, rewardGold: 4000, statKey: 'biomesCleared' },
  { id: 'gold_500', name: 'Pocket of Sparks', description: 'Collect 500 Gold total.', category: 'exploration', targetValue: 500, rewardShards: 10, rewardGold: 150, statKey: 'goldCollected' },
  { id: 'gold_7500', name: 'Treasury Keeper', description: 'Collect 7,500 Gold total.', category: 'exploration', targetValue: 7500, rewardShards: 42, rewardGold: 850, statKey: 'goldCollected' },
  { id: 'boss_3', name: 'Tri-Warden Slayer', description: 'Defeat 3 Abyssal Bosses.', category: 'exploration', targetValue: 3, rewardShards: 45, rewardGold: 850, statKey: 'bossesDefeated' },
  { id: 'boss_25', name: 'Eternal Bossbane', description: 'Defeat 25 Abyssal Bosses.', category: 'exploration', targetValue: 25, rewardShards: 140, rewardGold: 3000, statKey: 'bossesDefeated' },
  { id: 'kills_40000', name: 'Legend of the Forge', description: 'Slay 40,000 Abyssal foes across all runs.', category: 'exploration', targetValue: 40000, rewardShards: 200, rewardGold: 5000, statKey: 'totalKills' },
];

const BOUNTY_POOL: DailyBountyDefinition[] = [
  {
    id: 'bounty_kills_300',
    title: 'Purge the Swarm',
    description: 'Slay 300 Abyssal foes in expeditions today.',
    targetType: 'kills',
    targetCount: 300,
    rewardShards: 20,
    rewardGold: 350,
  },
  {
    id: 'bounty_elites_6',
    title: 'Headhunter Contract',
    description: 'Defeat 6 Elite champions or Harbingers.',
    targetType: 'elites',
    targetCount: 6,
    rewardShards: 24,
    rewardGold: 420,
  },
  {
    id: 'bounty_reactions_20',
    title: 'Alchemical Resonance',
    description: 'Trigger 20 Elemental Reactions.',
    targetType: 'reactions',
    targetCount: 20,
    rewardShards: 22,
    rewardGold: 380,
  },
  {
    id: 'bounty_evolutions_1',
    title: 'Mythic Anvil',
    description: 'Forge at least 1 Mythic Weapon Evolution.',
    targetType: 'evolutions',
    targetCount: 1,
    rewardShards: 30,
    rewardGold: 500,
  },
  {
    id: 'bounty_shrines_2',
    title: 'Shrine Reclamation',
    description: 'Capture 2 Aether Shrines during expeditions.',
    targetType: 'shrines',
    targetCount: 2,
    rewardShards: 25,
    rewardGold: 450,
  },
  {
    id: 'bounty_minutes_8',
    title: 'Endurance Trial',
    description: 'Survive 8 cumulative minutes in combat.',
    targetType: 'minutes',
    targetCount: 8,
    rewardShards: 20,
    rewardGold: 360,
  },
];

export function getDailyBounties(dateKey: string = getTodayUtcKey()): DailyBountyDefinition[] {
  const rng = new SeededRNG(hashStringFNV1a(`bounties-${dateKey}`));
  return rng.sample(BOUNTY_POOL, 3);
}
