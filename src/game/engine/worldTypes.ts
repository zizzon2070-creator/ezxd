import type {
  ActivePassiveState,
  ActiveRelicState,
  ActiveWeaponState,
  BiomeDefinition,
  BossPhaseId,
  ElementType,
  EliteAffix,
  EnemyBehaviorPolicy,
  EnemyCategory,
  HeroDefinition,
  StatBlock,
  Vector2,
  WeaponFirePattern,
} from '../types';

export interface PlayerEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  aimAngle: number;
  facingX: number;
  walkDistance: number;
  squashX: number;
  squashY: number;
  hp: number;
  ghostHp: number;
  shield: number;
  xp: number;
  xpToNext: number;
  level: number;
  invulnTimer: number;
  hitFlashTimer: number;
  dashTimer: number;
  dashCooldown: number;
  dashMaxCooldown: number;
  dashDirX: number;
  dashDirY: number;
  skillCooldown: number;
  skillMaxCooldown: number;
  staticCharge: number;
  echoCounter: number;
  tempMightBonusTimer: number;
  tempMightBonusAmount: number;
  revivesUsed: number;
}

export interface EnemyEntity {
  uid: number;
  archetypeId: string;
  name: string;
  category: EnemyCategory;
  policy: EnemyBehaviorPolicy;
  element: ElementType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  armor: number;
  speed: number;
  damage: number;
  xpValue: number;
  goldChance: number;
  goldValue: number;
  scoreValue: number;
  color: string;
  accentColor: string;
  silhouette: string;
  hitFlashTimer: number;
  state: 'move' | 'windup' | 'attack' | 'recover' | 'ko';
  stateTimer: number;
  attackCooldownTimer: number;
  attackRange: number;
  attackCooldown: number;
  windupDuration: number;
  projectileSpeed: number;
  projectileCount: number;
  telegraphX: number;
  telegraphY: number;
  telegraphAngle: number;
  orbitDir: number;
  walkPhase: number;
  // Elemental & status debuffs
  primedElement: ElementType | null;
  primedTimer: number;
  chillTimer: number;
  burnTimer: number;
  burnDps: number;
  poisonTimer: number;
  poisonDps: number;
  armorShred: number;
  // KO transition
  koTimer: number;
  koVelX: number;
  koVelY: number;
  // Elite / Boss metadata
  eliteAffixes: EliteAffix[];
  bossId?: string;
  bossTitle?: string;
  bossPhase: BossPhaseId;
  bossPatternIndex: number;
  splitIntoId?: string;
  splitCount?: number;
  escapeTimer?: number;
}

export interface ProjectileEntity {
  uid: number;
  weaponId: string;
  pattern: WeaponFirePattern | 'enemy_bolt';
  element: ElementType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  critBonus: number;
  knockback: number;
  pierceRemaining: number;
  life: number;
  maxLife: number;
  color: string;
  glowColor: string;
  homing: boolean;
  boomerang: boolean;
  returning: boolean;
  originX: number;
  originY: number;
  rotation: number;
  spinSpeed: number;
  isEnemy: boolean;
  hitEnemyIds: Set<number>;
  tickTimer: number;
  spiralRadius?: number;
  spiralAngle?: number;
}

export type ZoneKind =
  | 'slash_arc'
  | 'acid_pool'
  | 'fire_trail'
  | 'gravity_vortex'
  | 'meteor_strike'
  | 'beam_sweep'
  | 'blood_spear_thrust'
  | 'star_mine'
  | 'biome_hazard'
  | 'enemy_mortar_warn'
  | 'boss_pillar_warn'
  | 'boss_laser_warn';

export interface ZoneEntity {
  uid: number;
  kind: ZoneKind;
  weaponId: string;
  element: ElementType;
  x: number;
  y: number;
  radius: number;
  damage: number;
  critBonus: number;
  knockback: number;
  tickTimer: number;
  tickInterval: number;
  life: number;
  maxLife: number;
  color: string;
  glowColor: string;
  angle: number;
  halfArc: number;
  spinSpeed: number;
  pullStrength: number;
  isEnemy: boolean;
  triggered: boolean;
  hitEnemyIds: Set<number>;
}

export type PickupKind = 'xp_small' | 'xp_medium' | 'xp_large' | 'gold' | 'meat' | 'magnet' | 'chest' | 'shard';

export interface PickupEntity {
  uid: number;
  kind: PickupKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  radius: number;
  color: string;
  magnetizing: boolean;
  bobOffset: number;
}

export interface PropEntity {
  uid: number;
  kind: 'urn' | 'crystal' | 'barrel';
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  hitFlashTimer: number;
  color: string;
}

export interface ShrineEntity {
  uid: number;
  kind: 'might' | 'haste' | 'fortune' | 'heal';
  label: string;
  x: number;
  y: number;
  radius: number;
  progress: number; // 0..1
  completed: boolean;
  color: string;
}

export interface LightningArcVisual {
  points: Vector2[];
  color: string;
  glowColor: string;
  life: number;
  maxLife: number;
  width: number;
}

export interface OrbitalVisualBlade {
  x: number;
  y: number;
  angle: number;
  radius: number;
  color: string;
  glowColor: string;
}

export interface AmbientDustSpec {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
}

export interface RenderWorldView {
  time: number;
  cameraX: number;
  cameraY: number;
  shakeOffsetX: number;
  shakeOffsetY: number;
  biome: BiomeDefinition;
  hero: HeroDefinition;
  player: PlayerEntity;
  stats: StatBlock;
  weapons: ActiveWeaponState[];
  passives: ActivePassiveState[];
  relics: ActiveRelicState[];
  enemies: EnemyEntity[];
  projectiles: ProjectileEntity[];
  zones: ZoneEntity[];
  pickups: PickupEntity[];
  props: PropEntity[];
  shrines: ShrineEntity[];
  lightningArcs: LightningArcVisual[];
  orbitalBlades: OrbitalVisualBlade[];
  ambientDust: AmbientDustSpec[];
  feverActive: boolean;
  bloodMoonActive: boolean;
  highContrastTelegraphs: boolean;
  showDamageNumbers: boolean;
  hitstopActive: boolean;
}
