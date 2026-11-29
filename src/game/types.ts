/**
 * Core domain types for Aetherforge: Chronicle of the Abyss.
 * Defines heroes, weapons, evolutions, passives, relics, elemental reactions,
 * biomes, enemies, bosses, constellations, runes, bounties, and simulation state.
 */

export type GameScreenState =
  | 'title'
  | 'playing'
  | 'paused'
  | 'levelup'
  | 'chest'
  | 'gameover';

export type ElementType =
  | 'physical'
  | 'pyro'
  | 'cryo'
  | 'volt'
  | 'void'
  | 'arcane'
  | 'venom';

export type WeaponTag =
  | 'melee'
  | 'projectile'
  | 'orbital'
  | 'aoe'
  | 'beam'
  | 'summon'
  | 'chain'
  | 'homing'
  | 'aura';

export type RarityTier = 'common' | 'rare' | 'epic' | 'mythic' | 'cursed';

export type EnemyBehaviorPolicy =
  | 'swarmer'
  | 'kiter'
  | 'charger'
  | 'orbiter'
  | 'turret'
  | 'phalanx'
  | 'splitter';

export type BossPhaseId = 1 | 2 | 3;

export type MasteryRank = 'S+' | 'S' | 'A' | 'B' | 'C';

export interface Vector2 {
  x: number;
  y: number;
}

export interface StatBlock {
  maxHp: number;
  hpRegen: number;
  armor: number;
  moveSpeed: number;
  might: number; // multiplicative damage multiplier (1.0 = 100%)
  attackSpeed: number; // cooldown reduction / rate multiplier (1.0 = 100%)
  area: number; // area & radius multiplier (1.0 = 100%)
  projectileSpeed: number; // projectile velocity multiplier
  duration: number; // effect duration multiplier
  amount: number; // flat bonus projectile/strike count
  pierce: number; // flat bonus pierce count
  critChance: number; // 0..1+ (above 1.0 enables Super-Crit)
  critDamage: number; // base 1.5x+
  pickupRadius: number; // pixels
  xpGain: number; // XP multiplier (1.0 = 100%)
  goldGain: number; // Gold multiplier (1.0 = 100%)
  luck: number; // rarity & proc luck multiplier (1.0 = 100%)
  dodgeChance: number; // 0..0.60 cap
  lifesteal: number; // fraction of hit or kill heal
  thorns: number; // flat retaliatory damage
  dashCooldownMult: number; // 1.0 = base, lower = faster
  revives: number;
}

export type StatKey = keyof StatBlock;

export type StatModifierOp = 'add' | 'mul';

export interface StatModifier {
  stat: StatKey;
  op: StatModifierOp;
  value: number;
}

export interface HeroSignatureSkill {
  id: string;
  name: string;
  description: string;
  cooldown: number;
  manaOrChargeCost: number;
  element: ElementType;
  radius: number;
  damageMultiplier: number;
  duration: number;
}

export interface HeroDashStyle {
  name: string;
  description: string;
  cooldown: number;
  distance: number;
  invulnDuration: number;
  leavesHazard: 'fire_trail' | 'frost_nova' | 'volt_arc' | 'shockwave' | 'void_rift' | 'star_mine';
  color: string;
}

export interface HeroDefinition {
  id: string;
  name: string;
  title: string;
  archetype: string;
  lore: string;
  unlockCostGold: number;
  unlockCostShards: number;
  unlockMilestoneId?: string;
  startingWeaponId: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  cloakColor: string;
  silhouetteType: 'knight' | 'mage' | 'assassin' | 'juggernaut' | 'cantor' | 'ranger';
  portraitAsset?: string;
  baseStats: StatBlock;
  passiveTraitName: string;
  passiveTraitDescription: string;
  signatureSkill: HeroSignatureSkill;
  dashStyle: HeroDashStyle;
  preferredElements: ElementType[];
}

export interface WeaponLevelScaling {
  level: number;
  damageDelta: number;
  cooldownDelta: number;
  amountDelta: number;
  areaDelta: number;
  pierceDelta: number;
  speedDelta: number;
  durationDelta: number;
  summary: string;
}

export type WeaponFirePattern =
  | 'slash_arc'
  | 'aimed_bolt'
  | 'nearest_homing'
  | 'orbit_ring'
  | 'chain_lightning'
  | 'nova_pulse'
  | 'ground_meteor'
  | 'boomerang_glaive'
  | 'laser_sweep'
  | 'gravity_vortex'
  | 'toxic_lob'
  | 'phantom_dagger'
  | 'orbital_drone'
  | 'shockwave_hammer'
  | 'blood_spear'
  | 'chrono_shard'
  | 'starlight_volley'
  | 'flame_wave'
  | 'frost_lance'
  | 'void_scythe'
  | 'thunder_pillar'
  | 'arcane_orb'
  | 'sanctified_aura'
  | 'singularity_beam';

export interface WeaponDefinition {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  element: ElementType;
  tags: WeaponTag[];
  pattern: WeaponFirePattern;
  rarity: RarityTier;
  maxLevel: number;
  baseDamage: number;
  baseCooldown: number;
  baseAmount: number;
  baseArea: number;
  basePierce: number;
  baseSpeed: number;
  baseDuration: number;
  knockback: number;
  critBonus: number;
  color: string;
  glowColor: string;
  isEvolution: boolean;
  evolvesFrom?: string;
  catalystPassiveId?: string;
  evolvedId?: string;
  levelScaling: WeaponLevelScaling[];
  mythologyOrigin: string;
}

export interface PassiveDefinition {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  element: ElementType;
  maxLevel: number;
  rarity: RarityTier;
  color: string;
  perLevelModifiers: StatModifier[];
  specialEffectId?: string;
  synergyWeaponIds: string[];
}

export interface RelicDefinition {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  tradeoffText?: string;
  rarity: RarityTier;
  element: ElementType;
  color: string;
  modifiers: StatModifier[];
  hookId:
    | 'glass_cannon'
    | 'blood_pact'
    | 'echo_chamber'
    | 'midas_curse'
    | 'chronos_hourglass'
    | 'thermal_capacitor'
    | 'vampiric_chalice'
    | 'storm_prism'
    | 'void_lens'
    | 'phoenix_feather'
    | 'executioner_seal'
    | 'static_battery'
    | 'iron_maiden'
    | 'berserker_totem'
    | 'arcane_amplifier'
    | 'lucky_dice'
    | 'magnet_core'
    | 'frostbite_idol'
    | 'venom_gland'
    | 'titan_buckle'
    | 'shadow_cloak'
    | 'overclock_coil'
    | 'soul_lantern'
    | 'crimson_crown'
    | 'astral_compass'
    | 'molten_heart'
    | 'mirror_shard'
    | 'thorn_carapace'
    | 'quicksilver_boot'
    | 'abyssal_bell'
    | 'star_astrolabe'
    | 'runic_anvil'
    | 'obsidian_idol'
    | 'prism_capacitor'
    | 'reaper_hourglass'
    | 'aether_dynamo';
  hookValue: number;
  unlockCostShards: number;
}

export interface ElementalReactionDefinition {
  id: string;
  name: string;
  elements: [ElementType, ElementType];
  description: string;
  color: string;
  secondaryColor: string;
  baseDamageScale: number;
  radius: number;
  statusEffect: 'shatter' | 'collapse' | 'rupture' | 'overload' | 'blight' | 'superconduct';
  duration: number;
}

export interface ElementalRuneDefinition {
  id: string;
  name: string;
  tier: 1 | 2 | 3;
  element: ElementType;
  description: string;
  craftCostShards: number;
  craftCostGold: number;
  modifiers: StatModifier[];
  color: string;
}

export type EnemyCategory = 'minion' | 'elite' | 'boss';

export interface EnemyArchetype {
  id: string;
  name: string;
  category: EnemyCategory;
  policy: EnemyBehaviorPolicy;
  element: ElementType;
  lore: string;
  baseHp: number;
  baseSpeed: number;
  baseDamage: number;
  radius: number;
  xpValue: number;
  goldChance: number;
  goldValue: number;
  scoreValue: number;
  color: string;
  accentColor: string;
  silhouette: 'crawler' | 'imp' | 'charger' | 'wisp' | 'turret' | 'golem' | 'splitter' | 'specter' | 'knight' | 'spider';
  attackRange: number;
  attackCooldown: number;
  windupDuration: number;
  projectileSpeed?: number;
  projectileCount?: number;
  splitIntoId?: string;
  splitCount?: number;
  armor: number;
  spawnWeight: number;
  minMinute: number;
}

export type EliteAffix = 'vampiric' | 'arcane_shield' | 'hasted' | 'frost_nova' | 'berserker' | 'volatile';

export interface BossPhasePattern {
  phase: BossPhaseId;
  hpThreshold: number;
  name: string;
  speedMultiplier: number;
  cooldownMultiplier: number;
  patterns: Array<'radial_burst' | 'spiral_barrage' | 'dash_slam' | 'summon_adds' | 'void_pillars' | 'laser_cross'>;
  telegraphDuration: number;
}

export interface BossDefinition {
  id: string;
  name: string;
  title: string;
  biomeId: string;
  element: ElementType;
  lore: string;
  portraitAsset?: string;
  baseHp: number;
  baseSpeed: number;
  contactDamage: number;
  projectileDamage: number;
  radius: number;
  color: string;
  accentColor: string;
  xpReward: number;
  shardReward: number;
  goldReward: number;
  phases: BossPhasePattern[];
}

export type HazardType = 'lava_vent' | 'cryo_pool' | 'volt_pylon' | 'void_rift' | 'blood_geyser';

export interface BiomeWaveSchedule {
  minute: number;
  spawnInterval: number;
  maxActiveEnemies: number;
  archetypeIds: string[];
  eliteChance: number;
  eventTrigger?: 'shrine' | 'treasure_goblin' | 'meteor_shower' | 'blood_moon';
}

export interface BiomeDefinition {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  order: number;
  durationSeconds: number;
  bossId: string;
  unlockRequirementText: string;
  requiredPreviousBiomeId?: string;
  floorPrimaryColor: string;
  floorSecondaryColor: string;
  gridColor: string;
  ambientGlowColor: string;
  fogColor: string;
  weatherType: 'embers' | 'spores' | 'chronodust' | 'bloodrain' | 'voidshards';
  hazardType: HazardType;
  hazardDamage: number;
  hazardInterval: number;
  difficultyMultiplier: number;
  rewardMultiplier: number;
  schedules: BiomeWaveSchedule[];
}

export type ConstellationBranch = 'might' | 'tempo' | 'fortune' | 'resonance';

export interface ConstellationNode {
  id: string;
  name: string;
  branch: ConstellationBranch;
  tier: number;
  maxRank: number;
  baseCostGold: number;
  costScaling: number;
  prerequisites: string[];
  x: number; // normalized SVG coordinate 0..1000
  y: number; // normalized SVG coordinate 0..640
  description: string;
  modifiersPerRank: StatModifier[];
  isKeystone?: boolean;
}

export interface AchievementDefinition {
  id: string;
  name: string;
  description: string;
  category: 'combat' | 'forge' | 'mastery' | 'exploration';
  targetValue: number;
  rewardShards: number;
  rewardGold: number;
  statKey:
    | 'totalKills'
    | 'totalRuns'
    | 'bossesDefeated'
    | 'evolutionsForged'
    | 'reactionsTriggered'
    | 'highestLevel'
    | 'highestFever'
    | 'biomesCleared'
    | 'tormentCleared'
    | 'elitesSlain'
    | 'goldCollected'
    | 'chestsOpened';
}

export interface DailyBountyDefinition {
  id: string;
  title: string;
  description: string;
  targetType: 'kills' | 'elites' | 'reactions' | 'evolutions' | 'shrines' | 'minutes';
  targetCount: number;
  rewardShards: number;
  rewardGold: number;
}

export interface ActiveWeaponState {
  definitionId: string;
  level: number;
  cooldownTimer: number;
  totalDamage: number;
  kills: number;
  orbitAngle: number;
  echoTriggered?: boolean;
}

export interface ActivePassiveState {
  definitionId: string;
  level: number;
}

export interface ActiveRelicState {
  definitionId: string;
  stacks: number;
}

export interface DraftOption {
  uid: string;
  kind: 'weapon' | 'passive' | 'relic' | 'evolution' | 'heal_gold';
  id: string;
  name: string;
  subtitle: string;
  description: string;
  currentLevel: number;
  nextLevel: number;
  maxLevel: number;
  rarity: RarityTier;
  element: ElementType;
  color: string;
  isNew: boolean;
  isEvolution: boolean;
  synergyHints: string[];
}

export interface ChestRewardItem {
  kind: 'evolution' | 'weapon_upgrade' | 'passive_upgrade' | 'relic' | 'shards' | 'gold';
  id: string;
  name: string;
  subtitle: string;
  rarity: RarityTier;
  color: string;
  amountText: string;
  isEvolution: boolean;
}

export interface ChestRollResult {
  tier: 'silver' | 'gold' | 'mythic_penta';
  goldBonus: number;
  shardBonus: number;
  items: ChestRewardItem[];
}

export interface DamageEventSummary {
  amount: number;
  isCrit: boolean;
  isSuperCrit: boolean;
  element: ElementType;
  reactionTriggered?: ElementalReactionDefinition;
}

export interface WeaponDpsEntry {
  weaponId: string;
  name: string;
  element: ElementType;
  color: string;
  level: number;
  isEvolution: boolean;
  totalDamage: number;
  dps: number;
  kills: number;
  sharePercent: number;
}

export interface RunSummarySnapshot {
  victory: boolean;
  heroId: string;
  heroName: string;
  biomeId: string;
  biomeName: string;
  tormentLevel: number;
  isDailyRun: boolean;
  durationSeconds: number;
  levelReached: number;
  kills: number;
  elitesSlain: number;
  bossesSlain: number;
  maxCombo: number;
  reactionsTriggered: number;
  evolutionsForged: number;
  damageDealt: number;
  damageTaken: number;
  goldEarned: number;
  shardsEarned: number;
  score: number;
  masteryRank: MasteryRank;
  bossHpRemainingPercent: number;
  weaponBreakdown: WeaponDpsEntry[];
  relicIds: string[];
  passiveIds: string[];
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  ghostHp: number;
  shield: number;
  level: number;
  xp: number;
  xpToNext: number;
  elapsedSeconds: number;
  biomeDurationSeconds: number;
  kills: number;
  elitesSlain: number;
  gold: number;
  shards: number;
  score: number;
  comboCount: number;
  comboTimer: number;
  feverProgress: number; // 0..100
  feverActive: boolean;
  feverRemaining: number;
  dashCooldownRatio: number; // 0 = ready, 1 = just used
  skillCooldownRatio: number; // 0 = ready, 1 = just used
  skillName: string;
  dashName: string;
  activeEventLabel: string | null;
  activeEventProgress: number;
  bossActive: boolean;
  bossName: string;
  bossTitle: string;
  bossHp: number;
  bossMaxHp: number;
  bossPhase: BossPhaseId;
  weapons: ActiveWeaponState[];
  passives: ActivePassiveState[];
  relics: ActiveRelicState[];
  autoAim: boolean;
  muted: boolean;
  rerollsRemaining: number;
  banishesRemaining: number;
  minimapEntities: Array<{
    x: number;
    y: number;
    kind: 'boss' | 'elite' | 'chest' | 'shrine' | 'goblin';
  }>;
  playerPos: Vector2;
  activeReactionsRecent: Array<{ name: string; color: string; ttl: number }>;
  weaponDpsList: WeaponDpsEntry[];
}

export interface PersistentSettings {
  muted: boolean;
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  autoAimDefault: boolean;
  screenShakeScale: number; // 0 | 0.5 | 1
  showDamageNumbers: boolean;
  highContrastTelegraphs: boolean;
}

export interface PersistentMetaStats {
  totalRuns: number;
  totalWins: number;
  totalKills: number;
  elitesSlain: number;
  bossesDefeated: number;
  evolutionsForged: number;
  reactionsTriggered: number;
  chestsOpened: number;
  highestLevel: number;
  highestFever: number;
  highestScore: number;
  goldCollected: number;
}

export interface PersistentSaveState {
  version: number;
  gold: number;
  shards: number;
  selectedHeroId: string;
  selectedBiomeId: string;
  selectedTorment: number;
  unlockedHeroIds: string[];
  unlockedBiomeIds: string[];
  clearedBiomeIds: string[];
  unlockedRelicIds: string[];
  constellationRanks: Record<string, number>;
  ownedRuneIds: string[];
  equippedRuneIds: string[];
  discoveredWeaponIds: string[];
  discoveredEvolutionIds: string[];
  discoveredEnemyIds: Record<string, number>;
  claimedAchievementIds: string[];
  dailyCompletedDate: string | null;
  dailyBountyProgress: Record<string, number>;
  dailyBountyClaimedIds: string[];
  dailyBountyDate: string;
  bestRunByBiome: Record<string, { score: number; time: number; rank: MasteryRank; torment: number }>;
  recentRuns: RunSummarySnapshot[];
  stats: PersistentMetaStats;
  settings: PersistentSettings;
}

export interface OracleMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  citations?: Array<{ title: string; uri: string }>;
  mode?: 'chat' | 'search';
}
