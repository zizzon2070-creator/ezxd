/**
 * Core 60fps Game Simulation Engine for Aetherforge: Chronicle of the Abyss.
 * Decoupled from React state reconciliation; emits throttled HUD snapshots and
 * discrete lifecycle callbacks (levelup, chest, pause, gameover).
 */

import { BIOME_MAP } from '../data/biomes';
import { BOSS_MAP, ENEMY_MAP } from '../data/enemies';
import { HERO_MAP } from '../data/heroes';
import { PASSIVE_MAP, RELIC_MAP } from '../data/passives_relics';
import { WEAPON_MAP } from '../data/weapons';
import {
  SpatialHashGrid,
  circlesOverlap,
  clamp,
  damp,
  dist,
  lerpAngle,
  normalize,
  pointInCone,
  segmentIntersectsCircle,
} from '../math';
import { SeededRNG, generateDailyMutator } from '../rng';
import {
  calculateHitDamage,
  calculateMasteryRank,
  computeFinalStats,
  computeWeaponStats,
  computeXpForNextLevel,
  findElementalReaction,
  generateChestRoll,
  generateDraftOptions,
} from '../rules';
import type {
  ActivePassiveState,
  ActiveRelicState,
  ActiveWeaponState,
  BiomeDefinition,
  BossDefinition,
  ChestRollResult,
  DraftOption,
  ElementType,
  EliteAffix,
  GameScreenState,
  HeroDefinition,
  HudSnapshot,
  PersistentSaveState,
  RunSummarySnapshot,
  StatBlock,
  WeaponDpsEntry,
} from '../types';
import type { ProceduralAudioEngine } from './audio';
import type { GameInputHub } from './input';
import type { PooledVfxManager } from './particles';
import type {
  AmbientDustSpec,
  EnemyEntity,
  LightningArcVisual,
  OrbitalVisualBlade,
  PickupEntity,
  PickupKind,
  PlayerEntity,
  ProjectileEntity,
  PropEntity,
  RenderWorldView,
  ShrineEntity,
  ZoneEntity,
} from './worldTypes';

export interface SimulationCallbacks {
  onScreenStateChange: (next: GameScreenState) => void;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onOpenLevelUp: (options: DraftOption[]) => void;
  onOpenChest: (roll: ChestRollResult) => void;
  onGameOver: (
    summary: RunSummarySnapshot,
    extra: {
      chestsOpened: number;
      shrinesCaptured: number;
      discoveredWeapons: string[];
      discoveredEvolutions: string[];
      enemyKillsMap: Record<string, number>;
    }
  ) => void;
}

const MAX_ENEMY_CAP = 160;
const ATTACK_TOKEN_CAP = 4;

export class GameSimulation {
  private readonly audio: ProceduralAudioEngine;
  private readonly vfx: PooledVfxManager;
  private readonly input: GameInputHub;
  private readonly callbacks: SimulationCallbacks;

  private rng = new SeededRNG(1337);
  private spatialGrid = new SpatialHashGrid(96);
  private queryBuffer: number[] = [];
  private seenStamp = new Int32Array(512);
  private stampCounter = 1;
  private nextUid = 1;

  public screenState: GameScreenState = 'title';
  private saveSnapshot!: PersistentSaveState;
  private hero!: HeroDefinition;
  private biome!: BiomeDefinition;
  private bossDef!: BossDefinition;
  private tormentLevel = 0;
  private isDailyRun = false;
  private dailyConfig = generateDailyMutator();

  private player!: PlayerEntity;
  private stats!: StatBlock;
  private weapons: ActiveWeaponState[] = [];
  private passives: ActivePassiveState[] = [];
  private relics: ActiveRelicState[] = [];
  private banishedIds = new Set<string>();
  private rerollsRemaining = 2;
  private banishesRemaining = 2;

  private enemies: EnemyEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private zones: ZoneEntity[] = [];
  private pickups: PickupEntity[] = [];
  private props: PropEntity[] = [];
  private shrines: ShrineEntity[] = [];
  private lightningArcs: LightningArcVisual[] = [];
  private orbitalBlades: OrbitalVisualBlade[] = [];
  private ambientDust: AmbientDustSpec[] = [];

  private time = 0;
  private elapsedSeconds = 0;
  private cameraX = 0;
  private cameraY = 0;
  private trauma = 0;
  private hitstopTimer = 0;
  private defeatBeatTimer = 0;
  private pendingGameOverVictory: boolean | null = null;

  private kills = 0;
  private elitesSlain = 0;
  private bossesSlain = 0;
  private goldEarned = 0;
  private shardsEarned = 0;
  private score = 0;
  private damageDealt = 0;
  private damageTaken = 0;
  private reactionsTriggered = 0;
  private evolutionsForged = 0;
  private chestsOpened = 0;
  private shrinesCaptured = 0;
  private enemyKillsMap: Record<string, number> = {};
  private discoveredWeapons = new Set<string>();
  private discoveredEvolutions = new Set<string>();

  private comboCount = 0;
  private maxCombo = 0;
  private comboTimer = 0;
  private feverProgress = 0;
  private feverActive = false;
  private feverRemaining = 0;

  private spawnTimer = 0;
  private hazardTimer = 0;
  private propSpawnTimer = 0;
  private bossSpawned = false;
  private triggeredMinutes = new Set<number>();
  private activeEventLabel: string | null = null;
  private activeEventTimer = 0;
  private activeEventDuration = 1;
  private bloodMoonActive = false;

  private autoAim = true;
  private pendingLevels = 0;
  private pendingChests = 0;
  private hudThrottleTimer = 0;
  private activeReactionsRecent: Array<{ name: string; color: string; ttl: number }> = [];
  private activeBossRef: EnemyEntity | null = null;

  constructor(
    audio: ProceduralAudioEngine,
    vfx: PooledVfxManager,
    input: GameInputHub,
    callbacks: SimulationCallbacks
  ) {
    this.audio = audio;
    this.vfx = vfx;
    this.input = input;
    this.callbacks = callbacks;
    this.initAmbientDust();
  }

  private initAmbientDust(): void {
    this.ambientDust = [];
    for (let i = 0; i < 42; i++) {
      this.ambientDust.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.02,
        vy: -0.015 - Math.random() * 0.03,
        size: 1.2 + Math.random() * 2.2,
        alpha: 0.16 + Math.random() * 0.25,
      });
    }
  }

  public startNewRun(
    save: PersistentSaveState,
    options?: { isDailyRun?: boolean; heroId?: string; biomeId?: string; torment?: number }
  ): void {
    this.saveSnapshot = save;
    this.isDailyRun = Boolean(options?.isDailyRun);
    this.dailyConfig = generateDailyMutator();

    const heroId = this.isDailyRun
      ? this.dailyConfig.heroId
      : options?.heroId ?? save.selectedHeroId;
    const biomeId = this.isDailyRun
      ? this.dailyConfig.biomeId
      : options?.biomeId ?? save.selectedBiomeId;

    this.hero = HERO_MAP[heroId] ?? HERO_MAP.kaelen;
    this.biome = BIOME_MAP[biomeId] ?? BIOME_MAP.ashen_forge;
    this.bossDef = BOSS_MAP[this.biome.bossId];
    this.tormentLevel = this.isDailyRun ? 1 : clamp(options?.torment ?? save.selectedTorment, 0, 5);
    this.rng = new SeededRNG(this.isDailyRun ? this.dailyConfig.seed : Date.now());

    this.autoAim = save.settings.autoAimDefault;
    this.vfx.clear();
    this.input.clearHeld();

    this.weapons = [
      {
        definitionId: this.hero.startingWeaponId,
        level: 1,
        cooldownTimer: 0.15,
        totalDamage: 0,
        kills: 0,
        orbitAngle: 0,
      },
    ];
    this.passives = [];
    this.relics = [];
    this.banishedIds.clear();
    this.rerollsRemaining = 2;
    this.banishesRemaining = 2;

    this.enemies = [];
    this.projectiles = [];
    this.zones = [];
    this.pickups = [];
    this.props = [];
    this.shrines = [];
    this.lightningArcs = [];
    this.orbitalBlades = [];
    this.activeReactionsRecent = [];
    this.activeBossRef = null;

    this.time = 0;
    this.elapsedSeconds = 0;
    this.cameraX = 0;
    this.cameraY = 0;
    this.trauma = 0;
    this.hitstopTimer = 0;
    this.defeatBeatTimer = 0;
    this.pendingGameOverVictory = null;

    this.kills = 0;
    this.elitesSlain = 0;
    this.bossesSlain = 0;
    this.goldEarned = 0;
    this.shardsEarned = 0;
    this.score = 0;
    this.damageDealt = 0;
    this.damageTaken = 0;
    this.reactionsTriggered = 0;
    this.evolutionsForged = 0;
    this.chestsOpened = 0;
    this.shrinesCaptured = 0;
    this.enemyKillsMap = {};
    this.discoveredWeapons = new Set([this.hero.startingWeaponId]);
    this.discoveredEvolutions = new Set();

    this.comboCount = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.feverProgress = 0;
    this.feverActive = false;
    this.feverRemaining = 0;

    this.spawnTimer = 0.4;
    this.hazardTimer = 4.0;
    this.propSpawnTimer = 2.0;
    this.bossSpawned = false;
    this.triggeredMinutes.clear();
    this.activeEventLabel = null;
    this.activeEventTimer = 0;
    this.bloodMoonActive = false;
    this.pendingLevels = 0;
    this.pendingChests = 0;
    this.hudThrottleTimer = 0;

    this.recomputeStats(true);
    this.player = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 15,
      aimAngle: 0,
      facingX: 1,
      walkDistance: 0,
      squashX: 1,
      squashY: 1,
      hp: this.stats.maxHp,
      ghostHp: this.stats.maxHp,
      shield: 0,
      xp: 0,
      xpToNext: computeXpForNextLevel(1),
      level: 1,
      invulnTimer: 0.8,
      hitFlashTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashMaxCooldown: this.hero.dashStyle.cooldown * this.stats.dashCooldownMult,
      dashDirX: 1,
      dashDirY: 0,
      skillCooldown: 0,
      skillMaxCooldown: this.hero.signatureSkill.cooldown,
      staticCharge: 0,
      echoCounter: 0,
      tempMightBonusTimer: 0,
      tempMightBonusAmount: 0,
      revivesUsed: 0,
    };

    // Seed initial props & nearby gentle starter foes so screen feels alive immediately
    for (let i = 0; i < 14; i++) {
      this.spawnPropAroundPlayer();
    }
    for (let i = 0; i < 4; i++) {
      this.spawnEnemyFromSchedule(this.biome.schedules[0], false);
    }

    this.setScreenState('playing');
    this.audio.unlock();
    this.audio.startAmbientPulse();
    this.emitHudSnapshot();
  }

  private recomputeStats(initial: boolean = false): void {
    const prevMax = this.stats?.maxHp ?? 100;
    this.stats = computeFinalStats({
      hero: this.hero,
      constellationRanks: this.saveSnapshot.constellationRanks,
      equippedRuneIds: this.saveSnapshot.equippedRuneIds,
      passives: this.passives,
      relics: this.relics,
      hpFraction: this.player ? this.player.hp / Math.max(1, prevMax) : 1,
      feverActive: this.feverActive,
      reaperKills: this.kills,
      tormentLevel: this.tormentLevel,
      dailyCritBonus: this.isDailyRun ? this.dailyConfig.critBonus : 0,
      dailyCooldownMult: this.isDailyRun ? this.dailyConfig.cooldownMult : 1,
      dailyXpMult: this.isDailyRun ? this.dailyConfig.xpMult : 1,
      dailyGoldMult: this.isDailyRun ? this.dailyConfig.goldMult : 1,
    });

    if (this.player && this.player.tempMightBonusTimer > 0) {
      this.stats.might += this.player.tempMightBonusAmount;
    }

    if (!initial && this.player) {
      if (this.stats.maxHp > prevMax) {
        this.player.hp = Math.min(this.stats.maxHp, this.player.hp + (this.stats.maxHp - prevMax));
      } else {
        this.player.hp = Math.min(this.stats.maxHp, this.player.hp);
      }
      this.player.dashMaxCooldown = this.hero.dashStyle.cooldown * this.stats.dashCooldownMult;
      const hasDynamo = this.hasRelic('aether_dynamo');
      this.player.skillMaxCooldown =
        this.hero.signatureSkill.cooldown * (hasDynamo ? 0.7 : 1.0);
    }
  }

  private hasRelic(hookId: string): boolean {
    return this.relics.some((r) => RELIC_MAP[r.definitionId]?.hookId === hookId);
  }

  public setScreenState(next: GameScreenState): void {
    this.screenState = next;
    if (typeof document !== 'undefined') {
      const bodyState =
        next === 'levelup' || next === 'chest' ? 'playing' : next;
      document.body.dataset.state = bodyState;
    }
    this.callbacks.onScreenStateChange(next);
  }

  public togglePause(): void {
    if (this.screenState === 'playing') {
      this.input.clearHeld();
      this.setScreenState('paused');
    } else if (this.screenState === 'paused') {
      this.input.clearHeld();
      this.setScreenState('playing');
    }
  }

  public toggleAutoAim(): void {
    this.autoAim = !this.autoAim;
    this.emitHudSnapshot();
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
    this.emitHudSnapshot();
  }

  public step(rawDt: number): void {
    const dt = Math.min(rawDt, 0.05);
    this.time += dt;
    this.input.tickBuffers(dt);

    // Handle edge-triggered meta actions
    if (this.input.consumeAction('mute')) {
      this.setMuted(!this.audio.isMuted());
    }
    if (this.input.consumeAction('autoAim')) {
      this.toggleAutoAim();
    }
    if (this.input.consumeAction('pause')) {
      if (this.screenState === 'playing' || this.screenState === 'paused') {
        this.togglePause();
        return;
      }
    }
    if (this.input.consumeAction('restart') && this.screenState === 'paused') {
      this.startNewRun(this.saveSnapshot, {
        isDailyRun: this.isDailyRun,
        heroId: this.hero.id,
        biomeId: this.biome.id,
        torment: this.tormentLevel,
      });
      return;
    }

    if (this.screenState !== 'playing') {
      return;
    }

    // Update ambient weather dust
    for (let i = 0; i < this.ambientDust.length; i++) {
      const d = this.ambientDust[i];
      d.x = (d.x + d.vx * dt + 1) % 1;
      d.y = (d.y + d.vy * dt + 1) % 1;
    }

    // Decaying trauma camera shake & VFX always run smoothly even during hitstop
    this.trauma = Math.max(0, this.trauma - dt * 2.2);
    this.vfx.update(dt);

    // Delayed ghost HP drain bar
    this.player.ghostHp = damp(this.player.ghostHp, this.player.hp, 4.5, dt);

    // Final defeat / victory beat before modal
    if (this.pendingGameOverVictory !== null) {
      this.defeatBeatTimer -= dt;
      if (this.defeatBeatTimer <= 0) {
        const win = this.pendingGameOverVictory;
        this.pendingGameOverVictory = null;
        this.finishRun(win);
      }
      return;
    }

    // Sim-level hitstop freeze (30-80ms on heavy impacts/kills)
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    this.elapsedSeconds += dt;
    this.recomputeStats(false);

    this.updatePlayer(dt);
    this.updateComboAndFever(dt);
    this.updateDirectorAndEvents(dt);
    this.updateWeapons(dt);
    this.updateZones(dt);
    this.updateProjectiles(dt);
    this.updateEnemies(dt);
    this.updatePickups(dt);
    this.updateShrines(dt);
    this.updateLightningArcs(dt);

    // Smooth camera follow
    this.cameraX = damp(this.cameraX, this.player.x, 9, dt);
    this.cameraY = damp(this.cameraY, this.player.y, 9, dt);

    // Check pending modals (Level Up or Chest)
    if (this.pendingChests > 0) {
      this.pendingChests--;
      this.openChestFlow();
      return;
    }
    if (this.pendingLevels > 0) {
      this.pendingLevels--;
      this.openLevelUpFlow();
      return;
    }

    this.hudThrottleTimer += dt;
    if (this.hudThrottleTimer >= 0.08) {
      this.hudThrottleTimer = 0;
      this.emitHudSnapshot();
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.skillCooldown = Math.max(0, p.skillCooldown - dt);
    if (p.tempMightBonusTimer > 0) {
      p.tempMightBonusTimer = Math.max(0, p.tempMightBonusTimer - dt);
    }

    // Recover squash & stretch back to (1,1)
    p.squashX = damp(p.squashX, 1, 14, dt);
    p.squashY = damp(p.squashY, 1, 14, dt);

    // HP Regeneration
    if (this.stats.hpRegen > 0 && p.hp > 0 && p.hp < this.stats.maxHp) {
      p.hp = Math.min(this.stats.maxHp, p.hp + this.stats.hpRegen * dt);
    }

    // Movement input
    const moveAxis = this.input.getMoveAxis();
    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      const dashSpeed = this.hero.dashStyle.distance / 0.16;
      p.vx = p.dashDirX * dashSpeed;
      p.vy = p.dashDirY * dashSpeed;
      this.vfx.spawnAfterimage(p.x, p.y, p.radius, p.aimAngle, this.hero.dashStyle.color);
    } else {
      p.vx = moveAxis.x * this.stats.moveSpeed;
      p.vy = moveAxis.y * this.stats.moveSpeed;
    }

    const prevX = p.x;
    const prevY = p.y;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    const moved = Math.hypot(p.x - prevX, p.y - prevY);
    p.walkDistance += moved;
    if (Math.abs(p.vx) > 5) {
      p.facingX = p.vx > 0 ? 1 : -1;
    }

    // Static Battery relic charge
    if (this.hasRelic('static_battery') && moved > 0) {
      p.staticCharge = Math.min(100, p.staticCharge + moved * 0.25);
    }

    // Aiming: Auto-aim snaps to nearest enemy or moves with velocity; Manual aims at cursor
    if (this.autoAim) {
      const nearest = this.findNearestEnemy(p.x, p.y, 650);
      if (nearest) {
        p.aimAngle = lerpAngle(p.aimAngle, Math.atan2(nearest.y - p.y, nearest.x - p.x), Math.min(1, dt * 14));
      } else if (Math.abs(moveAxis.x) > 0.05 || Math.abs(moveAxis.y) > 0.05) {
        p.aimAngle = Math.atan2(moveAxis.y, moveAxis.x);
      }
    } else {
      const worldMouse = this.input.screenToWorld(this.cameraX, this.cameraY);
      p.aimAngle = Math.atan2(worldMouse.y - p.y, worldMouse.x - p.x);
    }

    // Dash edge trigger
    if (this.input.consumeAction('dash') && p.dashCooldown <= 0 && p.dashTimer <= 0) {
      this.performDash(moveAxis.x, moveAxis.y);
    }

    // Signature Skill edge trigger
    if (this.input.consumeAction('skill') && p.skillCooldown <= 0) {
      this.performSignatureSkill();
    }
  }

  private performDash(axisX: number, axisY: number): void {
    const p = this.player;
    const dir =
      Math.abs(axisX) > 0.05 || Math.abs(axisY) > 0.05
        ? normalize(axisX, axisY)
        : { x: Math.cos(p.aimAngle), y: Math.sin(p.aimAngle) };

    p.dashDirX = dir.x;
    p.dashDirY = dir.y;
    p.dashTimer = 0.16;
    p.dashCooldown = p.dashMaxCooldown;
    p.invulnTimer = Math.max(p.invulnTimer, this.hero.dashStyle.invulnDuration);
    p.squashX = 1.28;
    p.squashY = 0.76;

    this.audio.playDash();
    this.vfx.spawnShockwave(p.x, p.y, 8, 52, this.hero.dashStyle.color, 0.28, 3);
    this.vfx.spawnBurst(p.x, p.y, 10, this.hero.dashStyle.color, 60, 180, 4, 0.35);

    const hazard = this.hero.dashStyle.leavesHazard;
    if (hazard === 'fire_trail') {
      this.spawnPlayerZone({
        kind: 'fire_trail',
        weaponId: this.hero.startingWeaponId,
        element: 'pyro',
        x: p.x,
        y: p.y,
        radius: 56 * this.stats.area,
        damage: 24 * this.stats.might,
        tickInterval: 0.35,
        life: 2.2 * this.stats.duration,
        color: '#F59E0B',
        glowColor: '#FDE68A',
      });
    } else if (hazard === 'frost_nova') {
      this.damageEnemiesInRadius(p.x, p.y, 130 * this.stats.area, 34 * this.stats.might, 'cryo', this.hero.startingWeaponId, 120, 0.1);
      this.vfx.spawnShockwave(p.x, p.y, 12, 130 * this.stats.area, '#38BDF8', 0.35, 3);
    } else if (hazard === 'volt_arc') {
      this.triggerChainLightning(p.x, p.y, 5, 220, 38 * this.stats.might, 'volt', this.hero.startingWeaponId, '#22D3EE');
    } else if (hazard === 'shockwave') {
      this.damageEnemiesInRadius(p.x, p.y, 145 * this.stats.area, 42 * this.stats.might, 'physical', this.hero.startingWeaponId, 260, 0.1);
      this.vfx.spawnShockwave(p.x, p.y, 14, 145 * this.stats.area, '#FB923C', 0.32, 4);
    } else if (hazard === 'void_rift') {
      this.spawnPlayerZone({
        kind: 'gravity_vortex',
        weaponId: this.hero.startingWeaponId,
        element: 'void',
        x: p.x,
        y: p.y,
        radius: 95 * this.stats.area,
        damage: 18 * this.stats.might,
        tickInterval: 0.3,
        life: 2.0 * this.stats.duration,
        color: '#C084FC',
        glowColor: '#F3E8FF',
        pullStrength: 130,
      });
    } else if (hazard === 'star_mine') {
      this.spawnPlayerZone({
        kind: 'star_mine',
        weaponId: this.hero.startingWeaponId,
        element: 'arcane',
        x: p.x,
        y: p.y,
        radius: 75 * this.stats.area,
        damage: 55 * this.stats.might,
        tickInterval: 99,
        life: 0.85,
        color: '#34D399',
        glowColor: '#D1FAE5',
      });
    }

    // Static Battery relic discharge
    if (this.hasRelic('static_battery') && p.staticCharge >= 40) {
      const dmg = (25 + p.staticCharge * 0.75) * this.stats.might;
      p.staticCharge = 0;
      this.triggerChainLightning(p.x, p.y, 6, 260, dmg, 'volt', this.hero.startingWeaponId, '#22D3EE');
    }
  }

  private performSignatureSkill(): void {
    const p = this.player;
    const sk = this.hero.signatureSkill;
    p.skillCooldown = p.skillMaxCooldown;
    const hasDynamo = this.hasRelic('aether_dynamo');
    const dmgScale = sk.damageMultiplier * (hasDynamo ? 1.4 : 1.0);
    const radius = sk.radius * this.stats.area;
    const baseDmg = 28 * dmgScale * this.stats.might;

    this.trauma = Math.min(1, this.trauma + 0.48);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
    this.audio.playReaction();
    this.vfx.spawnFloatingText(p.x, p.y - 26, sk.name.toUpperCase(), this.hero.accentColor, true, true);
    this.vfx.spawnShockwave(p.x, p.y, 18, radius, this.hero.primaryColor, 0.45, 5);
    this.vfx.spawnBurst(p.x, p.y, 24, this.hero.primaryColor, 80, 280, 5.5, 0.55);

    if (this.hero.id === 'kaelen') {
      p.dashCooldown = 0;
      this.damageEnemiesInRadius(p.x, p.y, radius, baseDmg, 'pyro', this.hero.startingWeaponId, 240, 0.25);
    } else if (this.hero.id === 'lyra') {
      this.damageEnemiesInRadius(p.x, p.y, radius, baseDmg, 'cryo', this.hero.startingWeaponId, 80, 0.2);
      for (const e of this.enemies) {
        if (dist(p.x, p.y, e.x, e.y) <= radius) {
          e.chillTimer = Math.max(e.chillTimer, sk.duration);
        }
      }
    } else if (this.hero.id === 'vex') {
      this.triggerChainLightning(p.x, p.y, 14, radius, baseDmg, 'volt', this.hero.startingWeaponId, '#22D3EE', 1.0);
    } else if (this.hero.id === 'bram') {
      p.shield = Math.min(this.stats.maxHp * 0.6, p.shield + 45);
      this.damageEnemiesInRadius(p.x, p.y, radius, baseDmg, 'physical', this.hero.startingWeaponId, 340, 0.2);
    } else if (this.hero.id === 'seraphina') {
      this.spawnPlayerZone({
        kind: 'gravity_vortex',
        weaponId: this.hero.startingWeaponId,
        element: 'void',
        x: p.x,
        y: p.y,
        radius,
        damage: baseDmg * 0.35,
        tickInterval: 0.32,
        life: sk.duration,
        color: '#C084FC',
        glowColor: '#F3E8FF',
        pullStrength: 220,
      });
    } else {
      // Orin: orbital starlight rain
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        const r = this.rng.range(45, radius * 0.85);
        this.damageEnemiesInRadius(
          p.x + Math.cos(ang) * r,
          p.y + Math.sin(ang) * r,
          75 * this.stats.area,
          baseDmg * 0.75,
          'arcane',
          this.hero.startingWeaponId,
          100,
          0.25
        );
        this.vfx.spawnShockwave(p.x + Math.cos(ang) * r, p.y + Math.sin(ang) * r, 6, 72, '#34D399', 0.3, 3);
      }
    }
  }

  private updateComboAndFever(dt: number): void {
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboCount = 0;
      }
    }

    if (this.feverActive) {
      this.feverRemaining -= dt;
      this.feverProgress = clamp((this.feverRemaining / 10) * 100, 0, 100);
      if (this.feverRemaining <= 0) {
        this.feverActive = false;
        this.feverProgress = 0;
      }
    }

    for (let i = this.activeReactionsRecent.length - 1; i >= 0; i--) {
      this.activeReactionsRecent[i].ttl -= dt;
      if (this.activeReactionsRecent[i].ttl <= 0) {
        this.activeReactionsRecent.splice(i, 1);
      }
    }
  }

  private updateDirectorAndEvents(dt: number): void {
    const minute = Math.floor(this.elapsedSeconds / 60);
    const schedules = this.biome.schedules;
    const schedule = schedules[Math.min(minute, schedules.length - 1)];

    // Minute milestone events
    if (!this.triggeredMinutes.has(minute) && schedule.eventTrigger) {
      this.triggeredMinutes.add(minute);
      this.triggerArenaEvent(schedule.eventTrigger);
    }

    if (this.activeEventTimer > 0) {
      this.activeEventTimer -= dt;
      if (this.activeEventTimer <= 0) {
        this.activeEventLabel = null;
        this.bloodMoonActive = false;
      }
    }

    // Spawn Boss at biome duration
    if (!this.bossSpawned && this.elapsedSeconds >= this.biome.durationSeconds) {
      this.bossSpawned = true;
      this.spawnBiomeBoss();
    }

    // Normal Wave Spawning
    this.spawnTimer -= dt;
    const hasAbyssalBell = this.hasRelic('abyssal_bell');
    const maxCap = Math.min(
      MAX_ENEMY_CAP,
      Math.round(schedule.maxActiveEnemies * (hasAbyssalBell ? 1.2 : 1.0) * (this.bloodMoonActive ? 1.35 : 1.0))
    );

    if (this.spawnTimer <= 0) {
      const interval = schedule.spawnInterval / (this.bloodMoonActive ? 1.5 : 1.0);
      this.spawnTimer = Math.max(0.14, interval);
      if (this.enemies.length < maxCap) {
        const count = this.elapsedSeconds > 120 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const isElite = this.rng.chance(schedule.eliteChance + this.tormentLevel * 0.02);
          this.spawnEnemyFromSchedule(schedule, isElite);
        }
      }
    }

    // Biome environmental hazards
    this.hazardTimer -= dt;
    if (this.hazardTimer <= 0) {
      this.hazardTimer = this.biome.hazardInterval;
      this.spawnBiomeHazard();
    }

    // Periodic destructible props
    this.propSpawnTimer -= dt;
    if (this.propSpawnTimer <= 0 && this.props.length < 22) {
      this.propSpawnTimer = 4.5;
      this.spawnPropAroundPlayer();
    }
  }

  private triggerArenaEvent(kind: 'shrine' | 'treasure_goblin' | 'meteor_shower' | 'blood_moon'): void {
    if (kind === 'shrine') {
      const ang = this.rng.range(0, Math.PI * 2);
      const d = this.rng.range(260, 400);
      const shrineKinds: Array<{ kind: ShrineEntity['kind']; label: string; color: string }> = [
        { kind: 'might', label: 'Shrine of Crucible (+25% Might)', color: '#F59E0B' },
        { kind: 'haste', label: 'Shrine of Chronos (+20% Haste)', color: '#38BDF8' },
        { kind: 'fortune', label: 'Shrine of Fortune (+XP & Chest)', color: '#FACC15' },
        { kind: 'heal', label: 'Sanctuary Font (Full Heal)', color: '#10B981' },
      ];
      const pick = this.rng.pick(shrineKinds);
      this.shrines.push({
        uid: this.nextUid++,
        kind: pick.kind,
        label: pick.label,
        x: this.player.x + Math.cos(ang) * d,
        y: this.player.y + Math.sin(ang) * d,
        radius: 68,
        progress: 0,
        completed: false,
        color: pick.color,
      });
      this.activeEventLabel = 'Aether Shrine Appeared Nearby';
      this.activeEventDuration = 12;
      this.activeEventTimer = 12;
    } else if (kind === 'treasure_goblin') {
      this.spawnSpecificEnemy('treasure_goblin', false);
      this.activeEventLabel = 'Gilded Aether Skitter Spotted!';
      this.activeEventDuration = 16;
      this.activeEventTimer = 16;
    } else if (kind === 'meteor_shower') {
      this.activeEventLabel = 'Celestial Ember Rain';
      this.activeEventDuration = 12;
      this.activeEventTimer = 12;
      for (let i = 0; i < 6; i++) {
        const ang = this.rng.range(0, Math.PI * 2);
        const r = this.rng.range(90, 340);
        this.zones.push({
          uid: this.nextUid++,
          kind: 'enemy_mortar_warn',
          weaponId: 'event_meteor',
          element: 'pyro',
          x: this.player.x + Math.cos(ang) * r,
          y: this.player.y + Math.sin(ang) * r,
          radius: 58,
          damage: 18 * this.biome.difficultyMultiplier,
          critBonus: 0,
          knockback: 120,
          tickTimer: 0,
          tickInterval: 99,
          life: 1.0 + i * 0.25,
          maxLife: 1.0 + i * 0.25,
          color: '#F97316',
          glowColor: '#FED7AA',
          angle: 0,
          halfArc: Math.PI,
          spinSpeed: 0,
          pullStrength: 0,
          isEnemy: true,
          triggered: false,
          hitEnemyIds: new Set(),
        });
      }
    } else if (kind === 'blood_moon') {
      this.bloodMoonActive = true;
      this.activeEventLabel = 'Blood Moon Surge — +35% Horde & XP';
      this.activeEventDuration = 22;
      this.activeEventTimer = 22;
      this.audio.playBossWarning();
    }
  }

  private spawnBiomeHazard(): void {
    const ang = this.rng.range(0, Math.PI * 2);
    const d = this.rng.range(160, 420);
    const x = this.player.x + Math.cos(ang) * d;
    const y = this.player.y + Math.sin(ang) * d;
    this.zones.push({
      uid: this.nextUid++,
      kind: 'enemy_mortar_warn',
      weaponId: 'biome_hazard',
      element: this.biome.hazardType === 'cryo_pool' ? 'cryo' : 'pyro',
      x,
      y,
      radius: 62,
      damage: this.biome.hazardDamage * (1 + this.tormentLevel * 0.15),
      critBonus: 0,
      knockback: 90,
      tickTimer: 0,
      tickInterval: 99,
      life: 1.25,
      maxLife: 1.25,
      color: this.biome.ambientGlowColor,
      glowColor: '#FFFFFF',
      angle: 0,
      halfArc: Math.PI,
      spinSpeed: 0,
      pullStrength: 0,
      isEnemy: true,
      triggered: false,
      hitEnemyIds: new Set(),
    });
  }

  private spawnPropAroundPlayer(): void {
    const ang = this.rng.range(0, Math.PI * 2);
    const d = this.rng.range(240, 720);
    const roll = this.rng.next();
    const kind: PropEntity['kind'] = roll < 0.55 ? 'urn' : roll < 0.85 ? 'crystal' : 'barrel';
    this.props.push({
      uid: this.nextUid++,
      kind,
      x: this.player.x + Math.cos(ang) * d,
      y: this.player.y + Math.sin(ang) * d,
      radius: kind === 'barrel' ? 18 : 15,
      hp: kind === 'crystal' ? 40 : 20,
      maxHp: kind === 'crystal' ? 40 : 20,
      hitFlashTimer: 0,
      color: kind === 'barrel' ? '#DC2626' : kind === 'crystal' ? '#38BDF8' : '#A16207',
    });
  }

  private spawnEnemyFromSchedule(
    schedule: BiomeDefinition['schedules'][number],
    isElite: boolean
  ): void {
    const id = this.rng.pick(schedule.archetypeIds);
    this.spawnSpecificEnemy(id, isElite);
  }

  private spawnSpecificEnemy(archetypeId: string, isElite: boolean, customX?: number, customY?: number): void {
    const arch = ENEMY_MAP[archetypeId] ?? ENEMY_MAP.ash_crawler;
    const spawnDist = this.rng.range(480, 660);
    const ang = this.rng.range(0, Math.PI * 2);
    const x = customX ?? this.player.x + Math.cos(ang) * spawnDist;
    const y = customY ?? this.player.y + Math.sin(ang) * spawnDist;

    const timeScale = 1 + this.elapsedSeconds / 155;
    const tormentScale = 1 + this.tormentLevel * 0.25;
    const eliteMult = isElite ? 3.8 : 1;
    const hpMult =
      this.biome.difficultyMultiplier *
      timeScale *
      tormentScale *
      eliteMult *
      (this.isDailyRun ? this.dailyConfig.enemyHpMult : 1);

    const hasMidasCurse = this.hasRelic('midas_curse');
    const spdMult =
      (1 + this.tormentLevel * 0.06) *
      (hasMidasCurse ? 1.12 : 1) *
      (this.isDailyRun ? this.dailyConfig.enemySpeedMult : 1);

    const affixes: EliteAffix[] = [];
    if (isElite) {
      affixes.push(this.rng.pick(['vampiric', 'hasted', 'frost_nova', 'berserker', 'volatile']));
    }

    const finalSpeed = arch.baseSpeed * spdMult * (affixes.includes('hasted') ? 1.25 : 1);
    const maxHp = Math.round(arch.baseHp * hpMult);

    this.enemies.push({
      uid: this.nextUid++,
      archetypeId: arch.id,
      name: isElite ? `Elite ${arch.name}` : arch.name,
      category: isElite ? 'elite' : arch.category,
      policy: arch.policy,
      element: arch.element,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: isElite ? arch.radius * 1.28 : arch.radius,
      hp: maxHp,
      maxHp,
      armor: arch.armor + (isElite ? 3 : 0),
      speed: finalSpeed,
      damage: Math.round(arch.baseDamage * this.biome.difficultyMultiplier * (isElite ? 1.4 : 1) * (1 + this.tormentLevel * 0.14)),
      xpValue: Math.round(arch.xpValue * (isElite ? 4 : 1)),
      goldChance: isElite ? 1.0 : arch.goldChance,
      goldValue: arch.goldValue * (isElite ? 4 : 1),
      scoreValue: arch.scoreValue * (isElite ? 4 : 1),
      color: arch.color,
      accentColor: arch.accentColor,
      silhouette: arch.silhouette,
      hitFlashTimer: 0,
      state: 'move',
      stateTimer: 0,
      attackCooldownTimer: this.rng.range(0.6, arch.attackCooldown),
      attackRange: arch.attackRange,
      attackCooldown: arch.attackCooldown,
      windupDuration: arch.windupDuration,
      projectileSpeed: arch.projectileSpeed ?? 220,
      projectileCount: arch.projectileCount ?? 1,
      telegraphX: x,
      telegraphY: y,
      telegraphAngle: 0,
      orbitDir: this.rng.chance(0.5) ? 1 : -1,
      walkPhase: this.rng.range(0, Math.PI * 2),
      primedElement: null,
      primedTimer: 0,
      chillTimer: 0,
      burnTimer: 0,
      burnDps: 0,
      poisonTimer: 0,
      poisonDps: 0,
      armorShred: 0,
      koTimer: 0,
      koVelX: 0,
      koVelY: 0,
      eliteAffixes: affixes,
      bossPhase: 1,
      bossPatternIndex: 0,
      splitIntoId: arch.splitIntoId,
      splitCount: arch.splitCount,
      escapeTimer: arch.id === 'treasure_goblin' ? 22 : undefined,
    });
  }

  private spawnBiomeBoss(): void {
    const b = this.bossDef;
    const ang = this.rng.range(0, Math.PI * 2);
    const x = this.player.x + Math.cos(ang) * 440;
    const y = this.player.y + Math.sin(ang) * 440;
    const maxHp = Math.round(b.baseHp * (1 + this.tormentLevel * 0.35));

    const bossEntity: EnemyEntity = {
      uid: this.nextUid++,
      archetypeId: b.id,
      name: b.name,
      category: 'boss',
      policy: 'charger',
      element: b.element,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: b.radius,
      hp: maxHp,
      maxHp,
      armor: 10 + this.tormentLevel * 2,
      speed: b.baseSpeed,
      damage: Math.round(b.contactDamage * (1 + this.tormentLevel * 0.16)),
      xpValue: b.xpReward,
      goldChance: 1.0,
      goldValue: b.goldReward,
      scoreValue: 2500,
      color: b.color,
      accentColor: b.accentColor,
      silhouette: 'knight',
      hitFlashTimer: 0,
      state: 'move',
      stateTimer: 0,
      attackCooldownTimer: 1.8,
      attackRange: 360,
      attackCooldown: 2.3,
      windupDuration: b.phases[0].telegraphDuration,
      projectileSpeed: 265,
      projectileCount: 10,
      telegraphX: x,
      telegraphY: y,
      telegraphAngle: 0,
      orbitDir: 1,
      walkPhase: 0,
      primedElement: null,
      primedTimer: 0,
      chillTimer: 0,
      burnTimer: 0,
      burnDps: 0,
      poisonTimer: 0,
      poisonDps: 0,
      armorShred: 0,
      koTimer: 0,
      koVelX: 0,
      koVelY: 0,
      eliteAffixes: [],
      bossId: b.id,
      bossTitle: b.title,
      bossPhase: 1,
      bossPatternIndex: 0,
    };

    this.enemies.push(bossEntity);
    this.activeBossRef = bossEntity;
    this.activeEventLabel = `BOSS ENCOUNTER: ${b.name}, ${b.title}`;
    this.activeEventDuration = 8;
    this.activeEventTimer = 8;
    this.audio.playBossWarning();
    this.trauma = Math.min(1, this.trauma + 0.55);
    this.vfx.spawnShockwave(x, y, 20, 180, b.color, 0.6, 5);
  }

  private updateWeapons(dt: number): void {
    this.orbitalBlades.length = 0;

    for (let i = 0; i < this.weapons.length; i++) {
      const w = this.weapons[i];
      const def = WEAPON_MAP[w.definitionId];
      if (!def) continue;
      const eff = computeWeaponStats(w.definitionId, w.level, this.stats);

      // Orbitals update smoothly every frame
      if (def.pattern === 'orbit_ring') {
        w.orbitAngle += eff.speed * dt;
        w.cooldownTimer -= dt;
        const activeCycle = w.cooldownTimer <= 0 || def.isEvolution;
        if (w.cooldownTimer < -eff.duration && !def.isEvolution) {
          w.cooldownTimer = eff.cooldown;
        }
        if (activeCycle) {
          for (let b = 0; b < eff.amount; b++) {
            const ang = w.orbitAngle + (b / eff.amount) * Math.PI * 2;
            const bx = this.player.x + Math.cos(ang) * eff.area;
            const by = this.player.y + Math.sin(ang) * eff.area;
            this.orbitalBlades.push({
              x: bx,
              y: by,
              angle: ang + Math.PI * 0.5,
              radius: def.isEvolution ? 19 : 14,
              color: def.color,
              glowColor: def.glowColor,
            });
            // Contact hit check against enemies near blade
            for (let ei = 0; ei < this.enemies.length; ei++) {
              const e = this.enemies[ei];
              if (e.state === 'ko') continue;
              if (circlesOverlap(bx, by, 18, e.x, e.y, e.radius) && e.hitFlashTimer <= 0) {
                this.damageEnemy(e, eff.damage, def.element, w.definitionId, eff.critChanceBonus, eff.knockback, bx, by);
              }
            }
          }
        }
        continue;
      }

      w.cooldownTimer -= dt;
      if (w.cooldownTimer <= 0) {
        w.cooldownTimer = eff.cooldown;
        this.fireWeapon(w, def, eff);

        // Echo Chamber relic or Lyra Temporal Echo passive
        const hasEchoRelic = this.hasRelic('echo_chamber') && this.rng.chance(0.25);
        this.player.echoCounter++;
        const lyraEcho = this.hero.id === 'lyra' && this.player.echoCounter % 5 === 0;
        if (hasEchoRelic || lyraEcho) {
          this.fireWeapon(w, def, { ...eff, damage: eff.damage * 0.8 });
        }
      }
    }
  }

  private fireWeapon(
    active: ActiveWeaponState,
    def: (typeof WEAPON_MAP)[string],
    eff: ReturnType<typeof computeWeaponStats>
  ): void {
    const p = this.player;
    this.audio.playWeaponFire(def.element);

    switch (def.pattern) {
      case 'slash_arc': {
        for (let k = 0; k < eff.amount; k++) {
          const offsetAngle = k === 0 ? 0 : k === 1 ? Math.PI : (k * Math.PI * 2) / eff.amount;
          const angle = p.aimAngle + offsetAngle;
          const halfArc = def.isEvolution ? 1.4 : 1.05;
          this.zones.push({
            uid: this.nextUid++,
            kind: 'slash_arc',
            weaponId: def.id,
            element: def.element,
            x: p.x,
            y: p.y,
            radius: eff.area,
            damage: eff.damage,
            critBonus: eff.critChanceBonus,
            knockback: eff.knockback,
            tickTimer: 0,
            tickInterval: 99,
            life: eff.duration,
            maxLife: eff.duration,
            color: def.color,
            glowColor: def.glowColor,
            angle,
            halfArc,
            spinSpeed: 0,
            pullStrength: 0,
            isEnemy: false,
            triggered: true,
            hitEnemyIds: new Set(),
          });
          // Instant cone damage sweep
          for (let ei = 0; ei < this.enemies.length; ei++) {
            const e = this.enemies[ei];
            if (e.state === 'ko') continue;
            if (pointInCone(p.x, p.y, angle, halfArc, eff.area, e.x, e.y, e.radius)) {
              this.damageEnemy(e, eff.damage, def.element, def.id, eff.critChanceBonus, eff.knockback, p.x, p.y);
            }
          }
          this.damagePropsInRadius(p.x + Math.cos(angle) * eff.area * 0.5, p.y + Math.sin(angle) * eff.area * 0.5, eff.area * 0.65, eff.damage);
        }
        break;
      }

      case 'aimed_bolt':
      case 'frost_lance':
      case 'flame_wave': {
        const spread = eff.amount > 1 ? 0.14 : 0;
        for (let k = 0; k < eff.amount; k++) {
          const offset = (k - (eff.amount - 1) * 0.5) * spread;
          const ang = p.aimAngle + offset;
          this.spawnPlayerProjectile(def.id, def.pattern, def.element, p.x, p.y, ang, eff, def.color, def.glowColor, false, false);
        }
        break;
      }

      case 'phantom_dagger': {
        const totalSpread = Math.min(1.2, eff.amount * 0.14);
        for (let k = 0; k < eff.amount; k++) {
          const t = eff.amount === 1 ? 0 : k / (eff.amount - 1) - 0.5;
          const ang = p.aimAngle + t * totalSpread;
          this.spawnPlayerProjectile(def.id, def.pattern, def.element, p.x, p.y, ang, eff, def.color, def.glowColor, false, false);
        }
        break;
      }

      case 'nearest_homing':
      case 'orbital_drone': {
        for (let k = 0; k < eff.amount; k++) {
          const target = this.findNearestEnemy(p.x, p.y, 520, k);
          const ang = target
            ? Math.atan2(target.y - p.y, target.x - p.x)
            : p.aimAngle + (k / Math.max(1, eff.amount)) * Math.PI * 2;
          const ox = def.pattern === 'orbital_drone' ? p.x + Math.cos(this.time * 2 + k * 2.1) * 32 : p.x;
          const oy = def.pattern === 'orbital_drone' ? p.y + Math.sin(this.time * 2 + k * 2.1) * 32 : p.y;
          this.spawnPlayerProjectile(def.id, def.pattern, def.element, ox, oy, ang, eff, def.color, def.glowColor, true, false);
        }
        break;
      }

      case 'boomerang_glaive': {
        for (let k = 0; k < eff.amount; k++) {
          const ang = p.aimAngle + (k / eff.amount) * Math.PI * 2;
          this.spawnPlayerProjectile(def.id, def.pattern, def.element, p.x, p.y, ang, eff, def.color, def.glowColor, false, true);
        }
        break;
      }

      case 'void_scythe': {
        for (let k = 0; k < eff.amount; k++) {
          const ang = p.aimAngle + (k / eff.amount) * Math.PI * 2;
          const proj = this.spawnPlayerProjectile(def.id, def.pattern, def.element, p.x, p.y, ang, eff, def.color, def.glowColor, false, false);
          proj.spinSpeed = 9;
          proj.spiralRadius = 24;
          proj.spiralAngle = ang;
        }
        break;
      }

      case 'arcane_orb':
      case 'chrono_shard': {
        for (let k = 0; k < eff.amount; k++) {
          const ang = p.aimAngle + (k / eff.amount) * Math.PI * 2;
          this.spawnPlayerProjectile(def.id, def.pattern, def.element, p.x, p.y, ang, eff, def.color, def.glowColor, false, false);
        }
        break;
      }

      case 'chain_lightning': {
        this.triggerChainLightning(
          p.x,
          p.y,
          eff.amount + eff.pierce,
          eff.area,
          eff.damage,
          def.element,
          def.id,
          def.color,
          eff.critChanceBonus
        );
        break;
      }

      case 'nova_pulse':
      case 'sanctified_aura': {
        this.damageEnemiesInRadius(p.x, p.y, eff.area, eff.damage, def.element, def.id, eff.knockback, eff.critChanceBonus);
        this.damagePropsInRadius(p.x, p.y, eff.area, eff.damage);
        if (def.pattern === 'nova_pulse') {
          this.vfx.spawnShockwave(p.x, p.y, 14, eff.area, def.color, 0.38, 3.5, 0.16);
        } else {
          this.vfx.spawnShockwave(p.x, p.y, eff.area * 0.85, eff.area, def.color, 0.28, 1.5, 0.05);
        }
        break;
      }

      case 'ground_meteor':
      case 'thunder_pillar':
      case 'starlight_volley':
      case 'shockwave_hammer': {
        for (let k = 0; k < eff.amount; k++) {
          let tx = p.x + Math.cos(this.rng.range(0, Math.PI * 2)) * this.rng.range(85, 290);
          let ty = p.y + Math.sin(this.rng.range(0, Math.PI * 2)) * this.rng.range(85, 290);
          const candidate = this.findNearestEnemy(p.x, p.y, 440, k);
          if (candidate && def.pattern !== 'starlight_volley') {
            tx = candidate.x + this.rng.range(-24, 24);
            ty = candidate.y + this.rng.range(-24, 24);
          }
          this.damageEnemiesInRadius(tx, ty, eff.area, eff.damage, def.element, def.id, eff.knockback, eff.critChanceBonus);
          this.damagePropsInRadius(tx, ty, eff.area, eff.damage);
          this.vfx.spawnShockwave(tx, ty, 8, eff.area, def.color, 0.36, 4, 0.22);
          this.vfx.spawnBurst(tx, ty, 10, def.glowColor, 50, 190, 4, 0.35);

          if (def.pattern === 'ground_meteor') {
            this.spawnPlayerZone({
              kind: 'fire_trail',
              weaponId: def.id,
              element: 'pyro',
              x: tx,
              y: ty,
              radius: eff.area * 0.72,
              damage: eff.damage * 0.26,
              tickInterval: 0.35,
              life: eff.duration,
              color: def.color,
              glowColor: def.glowColor,
            });
          }
        }
        break;
      }

      case 'toxic_lob': {
        for (let k = 0; k < eff.amount; k++) {
          const ang = this.rng.range(0, Math.PI * 2);
          const distR = this.rng.range(90, 260);
          const tx = p.x + Math.cos(ang) * distR;
          const ty = p.y + Math.sin(ang) * distR;
          this.spawnPlayerZone({
            kind: 'acid_pool',
            weaponId: def.id,
            element: 'venom',
            x: tx,
            y: ty,
            radius: eff.area,
            damage: eff.damage,
            tickInterval: 0.38,
            life: eff.duration,
            color: def.color,
            glowColor: def.glowColor,
          });
        }
        break;
      }

      case 'gravity_vortex': {
        for (let k = 0; k < eff.amount; k++) {
          const ang = (k / eff.amount) * Math.PI * 2 + this.time;
          const tx = p.x + Math.cos(ang) * this.rng.range(120, 240);
          const ty = p.y + Math.sin(ang) * this.rng.range(120, 240);
          this.spawnPlayerZone({
            kind: 'gravity_vortex',
            weaponId: def.id,
            element: 'void',
            x: tx,
            y: ty,
            radius: eff.area,
            damage: eff.damage,
            tickInterval: 0.32,
            life: eff.duration,
            color: def.color,
            glowColor: def.glowColor,
            pullStrength: Math.abs(eff.knockback),
          });
        }
        break;
      }

      case 'blood_spear': {
        for (let k = 0; k < eff.amount; k++) {
          const ang = p.aimAngle + (k - (eff.amount - 1) * 0.5) * 0.26;
          const ex = p.x + Math.cos(ang) * eff.area;
          const ey = p.y + Math.sin(ang) * eff.area;
          this.zones.push({
            uid: this.nextUid++,
            kind: 'blood_spear_thrust',
            weaponId: def.id,
            element: def.element,
            x: p.x,
            y: p.y,
            radius: eff.area,
            damage: eff.damage,
            critBonus: eff.critChanceBonus,
            knockback: eff.knockback,
            tickTimer: 0,
            tickInterval: 99,
            life: eff.duration,
            maxLife: eff.duration,
            color: def.color,
            glowColor: def.glowColor,
            angle: ang,
            halfArc: 0,
            spinSpeed: 0,
            pullStrength: 0,
            isEnemy: false,
            triggered: true,
            hitEnemyIds: new Set(),
          });
          for (let ei = 0; ei < this.enemies.length; ei++) {
            const e = this.enemies[ei];
            if (e.state === 'ko') continue;
            if (segmentIntersectsCircle(p.x, p.y, ex, ey, e.x, e.y, e.radius + 14)) {
              this.damageEnemy(e, eff.damage, def.element, def.id, eff.critChanceBonus, eff.knockback, p.x, p.y);
            }
          }
        }
        break;
      }

      case 'laser_sweep': {
        for (let k = 0; k < eff.amount; k++) {
          const ang = p.aimAngle + (k / eff.amount) * Math.PI * 2;
          this.zones.push({
            uid: this.nextUid++,
            kind: 'beam_sweep',
            weaponId: def.id,
            element: def.element,
            x: p.x,
            y: p.y,
            radius: eff.area,
            damage: eff.damage,
            critBonus: eff.critChanceBonus,
            knockback: eff.knockback,
            tickTimer: 0,
            tickInterval: 0.16,
            life: eff.duration,
            maxLife: eff.duration,
            color: def.color,
            glowColor: def.glowColor,
            angle: ang,
            halfArc: 0,
            spinSpeed: eff.speed,
            pullStrength: 0,
            isEnemy: false,
            triggered: true,
            hitEnemyIds: new Set(),
          });
        }
        break;
      }

      case 'singularity_beam': {
        for (let k = 0; k < eff.amount; k++) {
          const target = this.findNearestEnemy(p.x, p.y, eff.area, k);
          const ang = target
            ? Math.atan2(target.y - p.y, target.x - p.x)
            : p.aimAngle + (k / eff.amount) * Math.PI * 2;
          const ex = p.x + Math.cos(ang) * eff.area;
          const ey = p.y + Math.sin(ang) * eff.area;
          this.lightningArcs.push({
            points: [
              { x: p.x, y: p.y },
              { x: ex, y: ey },
            ],
            color: def.color,
            glowColor: def.glowColor,
            life: 0.24,
            maxLife: 0.24,
            width: 5,
          });
          for (let ei = 0; ei < this.enemies.length; ei++) {
            const e = this.enemies[ei];
            if (e.state === 'ko') continue;
            if (segmentIntersectsCircle(p.x, p.y, ex, ey, e.x, e.y, e.radius + 14)) {
              this.damageEnemy(e, eff.damage, def.element, def.id, eff.critChanceBonus, eff.knockback, p.x, p.y);
            }
          }
        }
        break;
      }
    }
  }

  private spawnPlayerProjectile(
    weaponId: string,
    pattern: ProjectileEntity['pattern'],
    element: ElementType,
    x: number,
    y: number,
    angle: number,
    eff: ReturnType<typeof computeWeaponStats>,
    color: string,
    glowColor: string,
    homing: boolean,
    boomerang: boolean
  ): ProjectileEntity {
    const proj: ProjectileEntity = {
      uid: this.nextUid++,
      weaponId,
      pattern,
      element,
      x,
      y,
      vx: Math.cos(angle) * eff.speed,
      vy: Math.sin(angle) * eff.speed,
      radius: clamp(eff.area * 0.48, 9, 44),
      damage: eff.damage,
      critBonus: eff.critChanceBonus,
      knockback: eff.knockback,
      pierceRemaining: eff.pierce,
      life: eff.duration,
      maxLife: eff.duration,
      color,
      glowColor,
      homing,
      boomerang,
      returning: false,
      originX: x,
      originY: y,
      rotation: angle,
      spinSpeed: boomerang ? 14 : 0,
      isEnemy: false,
      hitEnemyIds: new Set(),
      tickTimer: 0,
    };
    this.projectiles.push(proj);
    return proj;
  }

  private spawnPlayerZone(opts: {
    kind: ZoneEntity['kind'];
    weaponId: string;
    element: ElementType;
    x: number;
    y: number;
    radius: number;
    damage: number;
    tickInterval: number;
    life: number;
    color: string;
    glowColor: string;
    pullStrength?: number;
  }): void {
    this.zones.push({
      uid: this.nextUid++,
      kind: opts.kind,
      weaponId: opts.weaponId,
      element: opts.element,
      x: opts.x,
      y: opts.y,
      radius: opts.radius,
      damage: opts.damage,
      critBonus: 0.05,
      knockback: 40,
      tickTimer: 0.05,
      tickInterval: opts.tickInterval,
      life: opts.life,
      maxLife: opts.life,
      color: opts.color,
      glowColor: opts.glowColor,
      angle: 0,
      halfArc: Math.PI,
      spinSpeed: 0,
      pullStrength: opts.pullStrength ?? 0,
      isEnemy: false,
      triggered: true,
      hitEnemyIds: new Set(),
    });
  }

  private triggerChainLightning(
    startX: number,
    startY: number,
    bounces: number,
    range: number,
    damage: number,
    element: ElementType,
    weaponId: string,
    color: string,
    critBonus: number = 0.1
  ): void {
    const visited = new Set<number>();
    const pts: Array<{ x: number; y: number }> = [{ x: startX, y: startY }];
    let curX = startX;
    let curY = startY;

    for (let b = 0; b < bounces; b++) {
      let best: EnemyEntity | null = null;
      let bestDist = range * range;
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.state === 'ko' || visited.has(e.uid)) continue;
        const dSq = (e.x - curX) * (e.x - curX) + (e.y - curY) * (e.y - curY);
        if (dSq < bestDist) {
          bestDist = dSq;
          best = e;
        }
      }
      if (!best) break;
      visited.add(best.uid);

      // Jagged midpoint for lightning visual
      const midX = (curX + best.x) * 0.5 + this.rng.range(-18, 18);
      const midY = (curY + best.y) * 0.5 + this.rng.range(-18, 18);
      pts.push({ x: midX, y: midY }, { x: best.x, y: best.y });
      this.damageEnemy(best, damage, element, weaponId, critBonus, 45, curX, curY);
      curX = best.x;
      curY = best.y;
    }

    if (pts.length > 1) {
      this.lightningArcs.push({
        points: pts,
        color,
        glowColor: '#FFFFFF',
        life: 0.22,
        maxLife: 0.22,
        width: 2.6,
      });
    }
  }

  private updateZones(dt: number): void {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.life -= dt;

      if (z.kind === 'beam_sweep') {
        z.x = this.player.x;
        z.y = this.player.y;
        z.angle += z.spinSpeed * dt;
        z.tickTimer -= dt;
        if (z.tickTimer <= 0) {
          z.tickTimer = z.tickInterval;
          const ex = z.x + Math.cos(z.angle) * z.radius;
          const ey = z.y + Math.sin(z.angle) * z.radius;
          for (let ei = 0; ei < this.enemies.length; ei++) {
            const e = this.enemies[ei];
            if (e.state === 'ko') continue;
            if (segmentIntersectsCircle(z.x, z.y, ex, ey, e.x, e.y, e.radius + 10)) {
              this.damageEnemy(e, z.damage, z.element, z.weaponId, z.critBonus, z.knockback, z.x, z.y);
            }
          }
        }
      } else if (z.kind === 'enemy_mortar_warn' || z.kind === 'boss_pillar_warn') {
        if (z.life <= 0) {
          if (circlesOverlap(z.x, z.y, z.radius, this.player.x, this.player.y, this.player.radius)) {
            this.damagePlayer(z.damage);
          }
          this.vfx.spawnShockwave(z.x, z.y, 8, z.radius * 1.1, '#F43F5E', 0.35, 4, 0.25);
          this.vfx.spawnBurst(z.x, z.y, 12, z.color, 60, 200, 4.5, 0.4);
          this.zones.splice(i, 1);
          continue;
        }
      } else if (z.kind === 'boss_laser_warn') {
        if (z.life <= 0) {
          const ex = z.x + Math.cos(z.angle) * z.radius;
          const ey = z.y + Math.sin(z.angle) * z.radius;
          if (segmentIntersectsCircle(z.x, z.y, ex, ey, this.player.x, this.player.y, this.player.radius + 14)) {
            this.damagePlayer(z.damage);
          }
          this.lightningArcs.push({
            points: [
              { x: z.x, y: z.y },
              { x: ex, y: ey },
            ],
            color: '#F43F5E',
            glowColor: '#FFFFFF',
            life: 0.32,
            maxLife: 0.32,
            width: 14,
          });
          this.zones.splice(i, 1);
          continue;
        }
      } else if (z.kind === 'star_mine') {
        if (z.life <= 0) {
          this.damageEnemiesInRadius(z.x, z.y, z.radius, z.damage, z.element, z.weaponId, 160, 0.15);
          this.vfx.spawnShockwave(z.x, z.y, 6, z.radius, z.color, 0.3, 3.5);
          this.zones.splice(i, 1);
          continue;
        }
      } else if (!z.isEnemy && z.kind !== 'slash_arc' && z.kind !== 'blood_spear_thrust') {
        // Periodic AoE damage zones (acid_pool, fire_trail, gravity_vortex)
        if (z.pullStrength > 0) {
          for (let ei = 0; ei < this.enemies.length; ei++) {
            const e = this.enemies[ei];
            if (e.state === 'ko' || e.category === 'boss') continue;
            const d = dist(e.x, e.y, z.x, z.y);
            if (d < z.radius && d > 8) {
              const n = normalize(z.x - e.x, z.y - e.y);
              e.x += n.x * z.pullStrength * dt;
              e.y += n.y * z.pullStrength * dt;
            }
          }
        }
        z.tickTimer -= dt;
        if (z.tickTimer <= 0) {
          z.tickTimer = z.tickInterval;
          this.damageEnemiesInRadius(z.x, z.y, z.radius, z.damage, z.element, z.weaponId, 0, z.critBonus);
        }
      }

      if (z.life <= 0) {
        this.zones.splice(i, 1);
      }
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.isEnemy) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (circlesOverlap(p.x, p.y, p.radius, this.player.x, this.player.y, this.player.radius * 0.85)) {
          this.damagePlayer(p.damage);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      // Special trajectories
      if (p.pattern === 'void_scythe' && p.spiralAngle !== undefined && p.spiralRadius !== undefined) {
        p.spiralRadius += 120 * dt;
        p.spiralAngle += 3.1 * dt;
        p.x = this.player.x + Math.cos(p.spiralAngle) * p.spiralRadius;
        p.y = this.player.y + Math.sin(p.spiralAngle) * p.spiralRadius;
        p.rotation += p.spinSpeed * dt;
      } else if (p.boomerang) {
        if (!p.returning && p.life < p.maxLife * 0.55) {
          p.returning = true;
          p.hitEnemyIds.clear();
        }
        if (p.returning) {
          const toPlayer = normalize(this.player.x - p.x, this.player.y - p.y);
          const spd = Math.hypot(p.vx, p.vy) + 120 * dt;
          p.vx = toPlayer.x * spd;
          p.vy = toPlayer.y * spd;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rotation += p.spinSpeed * dt;
      } else if (p.homing) {
        const target = this.findNearestEnemy(p.x, p.y, 440);
        if (target) {
          const desired = Math.atan2(target.y - p.y, target.x - p.x);
          const cur = Math.atan2(p.vy, p.vx);
          const spd = Math.hypot(p.vx, p.vy);
          const nextAng = lerpAngle(cur, desired, Math.min(1, dt * 8.5));
          p.vx = Math.cos(nextAng) * spd;
          p.vy = Math.sin(nextAng) * spd;
          p.rotation = nextAng;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      // Query spatial hash for enemy hits
      this.stampCounter++;
      this.spatialGrid.query(p.x, p.y, p.radius + 32, this.queryBuffer, this.seenStamp, this.stampCounter);

      let destroyed = false;
      for (let q = 0; q < this.queryBuffer.length; q++) {
        const enemyIdx = this.queryBuffer[q];
        const e = this.enemies[enemyIdx];
        if (!e || e.state === 'ko') continue;
        if (p.pattern !== 'arcane_orb' && p.hitEnemyIds.has(e.uid)) continue;

        if (circlesOverlap(p.x, p.y, p.radius, e.x, e.y, e.radius)) {
          if (p.pattern === 'arcane_orb') {
            p.tickTimer -= dt;
            if (p.tickTimer > 0) continue;
            p.tickTimer = 0.2;
          } else {
            p.hitEnemyIds.add(e.uid);
          }

          this.damageEnemy(e, p.damage, p.element, p.weaponId, p.critBonus, p.knockback, p.x, p.y);

          if (p.pierceRemaining > 0) {
            p.pierceRemaining--;
            // Ricochet Kunai bounces angle to nearby enemy
            if (p.weaponId === 'ricochet_kunai' || p.weaponId === 'phantom_stormfang') {
              const nextTarget = this.findNearestEnemy(p.x, p.y, 260, 0, p.hitEnemyIds);
              if (nextTarget) {
                const spd = Math.hypot(p.vx, p.vy);
                const ang = Math.atan2(nextTarget.y - p.y, nextTarget.x - p.x);
                p.vx = Math.cos(ang) * spd;
                p.vy = Math.sin(ang) * spd;
                p.rotation = ang;
              }
            }
          } else if (p.pattern !== 'arcane_orb') {
            destroyed = true;
            break;
          }
        }
      }

      if (!destroyed) {
        this.damagePropsInRadius(p.x, p.y, p.radius + 4, p.damage * 0.6);
      } else {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateEnemies(dt: number): void {
    // Rebuild Spatial Hash Grid
    this.spatialGrid.clear();
    if (this.seenStamp.length < this.enemies.length + 16) {
      this.seenStamp = new Int32Array(this.enemies.length + 128);
    }

    let activeWindupCount = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.state !== 'ko') {
        this.spatialGrid.insert(i, e.x, e.y, e.radius);
      }
      if (e.state === 'windup' && e.category !== 'boss') {
        activeWindupCount++;
      }
    }

    const px = this.player.x;
    const py = this.player.y;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
      e.chillTimer = Math.max(0, e.chillTimer - dt);
      if (e.primedTimer > 0) {
        e.primedTimer -= dt;
        if (e.primedTimer <= 0) e.primedElement = null;
      }

      // KO topple/dissolve transition
      if (e.state === 'ko') {
        e.koTimer -= dt;
        e.x += e.koVelX * dt;
        e.y += e.koVelY * dt;
        e.koVelX *= 0.88;
        e.koVelY *= 0.88;
        if (e.koTimer <= 0) {
          this.enemies.splice(i, 1);
        }
        continue;
      }

      // Despawn very distant normal enemies so arena stays dense around hero
      const dToPlayer = dist(e.x, e.y, px, py);
      if (dToPlayer > 1150 && e.category === 'minion') {
        const ang = this.rng.range(0, Math.PI * 2);
        e.x = px + Math.cos(ang) * 580;
        e.y = py + Math.sin(ang) * 580;
      }

      // Treasure Goblin escape timer
      if (e.escapeTimer !== undefined) {
        e.escapeTimer -= dt;
        if (e.escapeTimer <= 0) {
          this.vfx.spawnBurst(e.x, e.y, 12, '#FACC15', 40, 120, 4, 0.4);
          this.enemies.splice(i, 1);
          continue;
        }
      }

      // Elemental Burn & Venom ticks
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e.hp -= e.burnDps * dt;
      }
      if (e.poisonTimer > 0) {
        e.poisonTimer -= dt;
        e.hp -= e.poisonDps * dt;
      }
      if (e.hp <= 0) {
        this.killEnemy(e, px, py);
        continue;
      }

      const chillMult = e.chillTimer > 0 ? 0.55 : 1.0;
      const berserkMult =
        e.eliteAffixes.includes('berserker') && e.hp < e.maxHp * 0.5 ? 1.4 : 1.0;
      const effSpeed = e.speed * chillMult * berserkMult;

      // Boss AI overrides
      if (e.bossId) {
        this.updateBossBehavior(e, dt, px, py, dToPlayer, effSpeed);
      } else {
        this.updateMinionPolicy(e, dt, px, py, dToPlayer, effSpeed, activeWindupCount);
        if (e.state === 'windup') activeWindupCount++;
      }

      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.walkPhase += Math.hypot(e.vx, e.vy) * dt * 0.14;

      // Soft separation between adjacent enemies
      if (i % 2 === 0 && e.category !== 'boss') {
        this.stampCounter++;
        this.spatialGrid.query(e.x, e.y, e.radius * 2.1, this.queryBuffer, this.seenStamp, this.stampCounter);
        for (let q = 0; q < Math.min(4, this.queryBuffer.length); q++) {
          const other = this.enemies[this.queryBuffer[q]];
          if (!other || other === e || other.state === 'ko') continue;
          const dx = e.x - other.x;
          const dy = e.y - other.y;
          const dSq = dx * dx + dy * dy;
          const minD = e.radius + other.radius;
          if (dSq > 0.01 && dSq < minD * minD) {
            const d = Math.sqrt(dSq);
            const push = (minD - d) * 0.35;
            e.x += (dx / d) * push;
            e.y += (dy / d) * push;
          }
        }
      }

      // Contact damage against Player
      if (circlesOverlap(e.x, e.y, e.radius * 0.85, px, py, this.player.radius * 0.85)) {
        this.damagePlayer(e.damage, e);
      }
    }
  }

  private updateMinionPolicy(
    e: EnemyEntity,
    dt: number,
    px: number,
    py: number,
    dToPlayer: number,
    effSpeed: number,
    activeWindupCount: number
  ): void {
    const dirToPlayer = normalize(px - e.x, py - e.y);
    e.attackCooldownTimer = Math.max(0, e.attackCooldownTimer - dt);

    if (e.state === 'windup') {
      e.vx *= 0.8;
      e.vy *= 0.8;
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        this.executeEnemyAttack(e, px, py);
      }
      return;
    }

    if (e.state === 'attack') {
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'recover';
        e.stateTimer = 0.45;
      }
      return;
    }

    if (e.state === 'recover') {
      e.vx *= 0.85;
      e.vy *= 0.85;
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'move';
      }
      return;
    }

    // Treasure Goblin runs away when player gets close
    if (e.archetypeId === 'treasure_goblin') {
      if (dToPlayer < 260) {
        e.vx = -dirToPlayer.x * effSpeed;
        e.vy = -dirToPlayer.y * effSpeed;
      } else {
        const perpX = -dirToPlayer.y * e.orbitDir;
        const perpY = dirToPlayer.x * e.orbitDir;
        e.vx = perpX * effSpeed * 0.8;
        e.vy = perpY * effSpeed * 0.8;
      }
      return;
    }

    switch (e.policy) {
      case 'swarmer':
      case 'phalanx':
      case 'splitter': {
        e.vx = dirToPlayer.x * effSpeed;
        e.vy = dirToPlayer.y * effSpeed;
        break;
      }

      case 'kiter': {
        const idealMin = e.attackRange * 0.58;
        const idealMax = e.attackRange * 0.92;
        if (dToPlayer < idealMin) {
          e.vx = -dirToPlayer.x * effSpeed * 0.85;
          e.vy = -dirToPlayer.y * effSpeed * 0.85;
        } else if (dToPlayer > idealMax) {
          e.vx = dirToPlayer.x * effSpeed;
          e.vy = dirToPlayer.y * effSpeed;
        } else {
          // Strafe tangentially
          e.vx = -dirToPlayer.y * e.orbitDir * effSpeed * 0.65;
          e.vy = dirToPlayer.x * e.orbitDir * effSpeed * 0.65;
        }
        if (
          dToPlayer <= e.attackRange &&
          e.attackCooldownTimer <= 0 &&
          activeWindupCount < ATTACK_TOKEN_CAP
        ) {
          e.state = 'windup';
          e.stateTimer = e.windupDuration;
          e.telegraphAngle = Math.atan2(py - e.y, px - e.x);
        }
        break;
      }

      case 'charger': {
        e.vx = dirToPlayer.x * effSpeed;
        e.vy = dirToPlayer.y * effSpeed;
        if (
          dToPlayer <= e.attackRange &&
          e.attackCooldownTimer <= 0 &&
          activeWindupCount < ATTACK_TOKEN_CAP
        ) {
          e.state = 'windup';
          e.stateTimer = e.windupDuration;
          e.telegraphAngle = Math.atan2(py - e.y, px - e.x);
          e.telegraphX = px;
          e.telegraphY = py;
        }
        break;
      }

      case 'orbiter': {
        const perpX = -dirToPlayer.y * e.orbitDir;
        const perpY = dirToPlayer.x * e.orbitDir;
        const radialBias = dToPlayer > 220 ? 0.55 : dToPlayer < 120 ? -0.4 : 0.1;
        const mix = normalize(perpX + dirToPlayer.x * radialBias, perpY + dirToPlayer.y * radialBias);
        e.vx = mix.x * effSpeed;
        e.vy = mix.y * effSpeed;
        if (
          dToPlayer <= e.attackRange &&
          e.attackCooldownTimer <= 0 &&
          activeWindupCount < ATTACK_TOKEN_CAP
        ) {
          e.state = 'windup';
          e.stateTimer = e.windupDuration;
          e.telegraphAngle = Math.atan2(py - e.y, px - e.x);
        }
        break;
      }

      case 'turret': {
        if (dToPlayer > e.attackRange * 0.95) {
          e.vx = dirToPlayer.x * effSpeed;
          e.vy = dirToPlayer.y * effSpeed;
        } else {
          e.vx = 0;
          e.vy = 0;
          if (e.attackCooldownTimer <= 0 && activeWindupCount < ATTACK_TOKEN_CAP) {
            e.state = 'windup';
            e.stateTimer = e.windupDuration;
            e.telegraphX = px;
            e.telegraphY = py;
            e.telegraphAngle = Math.atan2(py - e.y, px - e.x);
          }
        }
        break;
      }
    }
  }

  private executeEnemyAttack(e: EnemyEntity, px: number, py: number): void {
    e.attackCooldownTimer = e.attackCooldown;
    if (e.policy === 'charger') {
      e.state = 'attack';
      e.stateTimer = 0.36;
      const chargeSpeed = e.speed * 3.8;
      e.vx = Math.cos(e.telegraphAngle) * chargeSpeed;
      e.vy = Math.sin(e.telegraphAngle) * chargeSpeed;
      return;
    }

    if (e.policy === 'turret') {
      e.state = 'recover';
      e.stateTimer = 0.5;
      if (e.archetypeId === 'magma_mortar') {
        this.zones.push({
          uid: this.nextUid++,
          kind: 'enemy_mortar_warn',
          weaponId: 'mortar',
          element: e.element,
          x: px + this.rng.range(-20, 20),
          y: py + this.rng.range(-20, 20),
          radius: 56,
          damage: e.damage,
          critBonus: 0,
          knockback: 100,
          tickTimer: 0,
          tickInterval: 99,
          life: 0.95,
          maxLife: 0.95,
          color: e.color,
          glowColor: e.accentColor,
          angle: 0,
          halfArc: Math.PI,
          spinSpeed: 0,
          pullStrength: 0,
          isEnemy: true,
          triggered: false,
          hitEnemyIds: new Set(),
        });
      } else {
        for (let k = 0; k < e.projectileCount; k++) {
          const ang = (k / e.projectileCount) * Math.PI * 2 + this.time;
          this.spawnEnemyProjectile(e.x, e.y, ang, e.projectileSpeed, e.damage, e.color);
        }
      }
      return;
    }

    // Kiter / Orbiter ranged shot
    e.state = 'recover';
    e.stateTimer = 0.35;
    const count = e.projectileCount;
    const spread = count > 1 ? 0.24 : 0;
    for (let k = 0; k < count; k++) {
      const ang = e.telegraphAngle + (k - (count - 1) * 0.5) * spread;
      this.spawnEnemyProjectile(e.x, e.y, ang, e.projectileSpeed, e.damage, e.color);
    }
  }

  private updateBossBehavior(
    boss: EnemyEntity,
    dt: number,
    px: number,
    py: number,
    dToPlayer: number,
    effSpeed: number
  ): void {
    const hpRatio = boss.hp / Math.max(1, boss.maxHp);
    const phases = this.bossDef.phases;
    let currentPhase = phases[0];
    for (const ph of phases) {
      if (hpRatio <= ph.hpThreshold) {
        currentPhase = ph;
      }
    }
    if (currentPhase.phase !== boss.bossPhase) {
      boss.bossPhase = currentPhase.phase;
      boss.windupDuration = currentPhase.telegraphDuration;
      this.trauma = Math.min(1, this.trauma + 0.45);
      this.vfx.spawnFloatingText(boss.x, boss.y - boss.radius - 18, currentPhase.name, '#FDE047', true, true);
      this.vfx.spawnShockwave(boss.x, boss.y, 20, 190, boss.accentColor, 0.55, 5);
    }

    boss.attackCooldownTimer -= dt;
    const dir = normalize(px - boss.x, py - boss.y);

    if (boss.state === 'windup') {
      boss.vx *= 0.82;
      boss.vy *= 0.82;
      boss.stateTimer -= dt;
      if (boss.stateTimer <= 0) {
        const pattern = currentPhase.patterns[boss.bossPatternIndex % currentPhase.patterns.length];
        boss.bossPatternIndex++;
        boss.attackCooldownTimer = 2.4 * currentPhase.cooldownMultiplier;

        if (pattern === 'dash_slam') {
          boss.state = 'attack';
          boss.stateTimer = 0.44;
          const spd = effSpeed * 4.2 * currentPhase.speedMultiplier;
          boss.vx = Math.cos(boss.telegraphAngle) * spd;
          boss.vy = Math.sin(boss.telegraphAngle) * spd;
        } else if (pattern === 'radial_burst') {
          boss.state = 'recover';
          boss.stateTimer = 0.5;
          const n = 12 + boss.bossPhase * 4;
          for (let k = 0; k < n; k++) {
            const ang = (k / n) * Math.PI * 2 + this.time;
            this.spawnEnemyProjectile(boss.x, boss.y, ang, 250, this.bossDef.projectileDamage, boss.accentColor, 8);
          }
        } else if (pattern === 'spiral_barrage') {
          boss.state = 'recover';
          boss.stateTimer = 0.6;
          const n = 16 + boss.bossPhase * 4;
          for (let k = 0; k < n; k++) {
            const ang = (k / n) * Math.PI * 2 + boss.bossPatternIndex * 0.4;
            const spd = 195 + (k % 3) * 40;
            this.spawnEnemyProjectile(boss.x, boss.y, ang, spd, this.bossDef.projectileDamage, boss.color, 8);
          }
        } else if (pattern === 'void_pillars') {
          boss.state = 'recover';
          boss.stateTimer = 0.5;
          for (let k = 0; k < 4 + boss.bossPhase; k++) {
            const ang = this.rng.range(0, Math.PI * 2);
            const r = k === 0 ? 15 : this.rng.range(80, 220);
            this.zones.push({
              uid: this.nextUid++,
              kind: 'boss_pillar_warn',
              weaponId: 'boss_pillar',
              element: boss.element,
              x: px + Math.cos(ang) * r,
              y: py + Math.sin(ang) * r,
              radius: 66,
              damage: this.bossDef.projectileDamage * 1.25,
              critBonus: 0,
              knockback: 140,
              tickTimer: 0,
              tickInterval: 99,
              life: 0.9,
              maxLife: 0.9,
              color: boss.color,
              glowColor: boss.accentColor,
              angle: 0,
              halfArc: Math.PI,
              spinSpeed: 0,
              pullStrength: 0,
              isEnemy: true,
              triggered: false,
              hitEnemyIds: new Set(),
            });
          }
        } else if (pattern === 'laser_cross') {
          boss.state = 'recover';
          boss.stateTimer = 0.65;
          for (let k = 0; k < 4; k++) {
            this.zones.push({
              uid: this.nextUid++,
              kind: 'boss_laser_warn',
              weaponId: 'boss_laser',
              element: boss.element,
              x: boss.x,
              y: boss.y,
              radius: 520,
              damage: this.bossDef.projectileDamage * 1.3,
              critBonus: 0,
              knockback: 120,
              tickTimer: 0,
              tickInterval: 99,
              life: 0.78,
              maxLife: 0.78,
              color: '#F43F5E',
              glowColor: '#FFFFFF',
              angle: boss.telegraphAngle + (k * Math.PI) / 2,
              halfArc: 0,
              spinSpeed: 0,
              pullStrength: 0,
              isEnemy: true,
              triggered: false,
              hitEnemyIds: new Set(),
            });
          }
        } else if (pattern === 'summon_adds') {
          boss.state = 'recover';
          boss.stateTimer = 0.45;
          const schedule = this.biome.schedules[this.biome.schedules.length - 1];
          for (let k = 0; k < 4; k++) {
            this.spawnEnemyFromSchedule(schedule, k === 0);
          }
        }
      }
      return;
    }

    if (boss.state === 'attack') {
      boss.stateTimer -= dt;
      if (boss.stateTimer <= 0) {
        boss.state = 'recover';
        boss.stateTimer = 0.45;
        this.vfx.spawnShockwave(boss.x, boss.y, 18, 120, boss.accentColor, 0.35, 4);
      }
      return;
    }

    if (boss.state === 'recover') {
      boss.vx *= 0.85;
      boss.vy *= 0.85;
      boss.stateTimer -= dt;
      if (boss.stateTimer <= 0) boss.state = 'move';
      return;
    }

    boss.vx = dir.x * effSpeed * currentPhase.speedMultiplier;
    boss.vy = dir.y * effSpeed * currentPhase.speedMultiplier;

    if (boss.attackCooldownTimer <= 0 && dToPlayer <= 520) {
      boss.state = 'windup';
      boss.stateTimer = currentPhase.telegraphDuration;
      boss.telegraphAngle = Math.atan2(py - boss.y, px - boss.x);
    }
  }

  private spawnEnemyProjectile(
    x: number,
    y: number,
    angle: number,
    speed: number,
    damage: number,
    color: string,
    radius: number = 6.5
  ): void {
    this.projectiles.push({
      uid: this.nextUid++,
      weaponId: 'enemy_bolt',
      pattern: 'enemy_bolt',
      element: 'physical',
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius,
      damage,
      critBonus: 0,
      knockback: 0,
      pierceRemaining: 0,
      life: 3.4,
      maxLife: 3.4,
      color,
      glowColor: '#FFFFFF',
      homing: false,
      boomerang: false,
      returning: false,
      originX: x,
      originY: y,
      rotation: angle,
      spinSpeed: 0,
      isEnemy: true,
      hitEnemyIds: new Set(),
      tickTimer: 0,
    });
  }

  private damageEnemiesInRadius(
    cx: number,
    cy: number,
    radius: number,
    damage: number,
    element: ElementType,
    weaponId: string,
    knockback: number,
    critBonus: number
  ): void {
    this.stampCounter++;
    this.spatialGrid.query(cx, cy, radius + 36, this.queryBuffer, this.seenStamp, this.stampCounter);
    for (let q = 0; q < this.queryBuffer.length; q++) {
      const e = this.enemies[this.queryBuffer[q]];
      if (!e || e.state === 'ko') continue;
      if (circlesOverlap(cx, cy, radius, e.x, e.y, e.radius)) {
        this.damageEnemy(e, damage, element, weaponId, critBonus, knockback, cx, cy);
      }
    }
  }

  private damagePropsInRadius(cx: number, cy: number, radius: number, damage: number): void {
    for (let i = this.props.length - 1; i >= 0; i--) {
      const prop = this.props[i];
      prop.hitFlashTimer = Math.max(0, prop.hitFlashTimer - 0.016);
      if (circlesOverlap(cx, cy, radius, prop.x, prop.y, prop.radius)) {
        prop.hp -= damage;
        prop.hitFlashTimer = 0.06;
        if (prop.hp <= 0) {
          if (prop.kind === 'barrel') {
            this.vfx.spawnShockwave(prop.x, prop.y, 10, 120, '#F97316', 0.35, 4);
            this.vfx.spawnBurst(prop.x, prop.y, 16, '#F59E0B', 70, 240, 5, 0.45);
            this.damageEnemiesInRadius(prop.x, prop.y, 125, 65 * this.stats.might, 'pyro', this.hero.startingWeaponId, 240, 0.15);
          } else if (prop.kind === 'crystal') {
            this.spawnPickup(prop.x, prop.y, 'xp_medium', 14);
            if (this.rng.chance(0.45)) this.spawnPickup(prop.x + 8, prop.y, 'shard', 2);
          } else {
            const roll = this.rng.next();
            if (roll < 0.25) this.spawnPickup(prop.x, prop.y, 'meat', 25);
            else if (roll < 0.38) this.spawnPickup(prop.x, prop.y, 'magnet', 1);
            else this.spawnPickup(prop.x, prop.y, 'gold', 12);
          }
          this.props.splice(i, 1);
        }
      }
    }
  }

  private damageEnemy(
    e: EnemyEntity,
    rawDamage: number,
    element: ElementType,
    weaponId: string,
    critBonus: number,
    knockback: number,
    sourceX: number,
    sourceY: number
  ): void {
    if (e.state === 'ko') return;

    const effArmor = Math.max(0, e.armor - e.armorShred);
    const dmgResult = calculateHitDamage({
      baseDamage: rawDamage,
      element,
      critChance: this.stats.critChance + critBonus,
      critDamage: this.stats.critDamage,
      targetArmor: effArmor,
      targetHpRatio: e.hp / Math.max(1, e.maxHp),
      isBoss: Boolean(e.bossId),
      isChilled: e.chillTimer > 0,
      hasExecutionerSeal: this.hasRelic('executioner_seal'),
      hasFrostbiteIdol: this.hasRelic('frostbite_idol'),
      hasVenomGland: this.hasRelic('venom_gland'),
      rngRoll: this.rng.next(),
    });

    e.hp -= dmgResult.amount;
    e.hitFlashTimer = 0.055;
    this.damageDealt += dmgResult.amount;

    const weaponState = this.weapons.find((w) => w.definitionId === weaponId);
    if (weaponState) {
      weaponState.totalDamage += dmgResult.amount;
    }

    // Lifesteal healing
    if (this.stats.lifesteal > 0 && this.player.hp < this.stats.maxHp) {
      const heal = Math.max(0.25, dmgResult.amount * this.stats.lifesteal * 0.25);
      this.player.hp = Math.min(this.stats.maxHp, this.player.hp + heal);
    }

    // Apply elemental statuses & check reactions
    if (element === 'cryo') e.chillTimer = Math.max(e.chillTimer, 2.2);
    if (element === 'pyro') {
      e.burnTimer = 2.5;
      e.burnDps = Math.max(e.burnDps, dmgResult.amount * 0.22);
    }
    if (element === 'venom') {
      e.poisonTimer = 3.0;
      e.poisonDps = Math.max(e.poisonDps, dmgResult.amount * 0.2);
      if (this.hasRelic('venom_gland')) e.armorShred = Math.min(e.armor, e.armorShred + 2);
    }

    if (element !== 'physical') {
      const reaction = findElementalReaction(e.primedElement, element);
      if (reaction) {
        e.primedElement = null;
        e.primedTimer = 0;
        this.triggerElementalReaction(e, reaction, dmgResult.amount);
      } else {
        e.primedElement = element;
        e.primedTimer = 4.0;
      }
    }

    // Knockback impulse
    if (knockback !== 0 && e.category !== 'boss') {
      const n = normalize(e.x - sourceX, e.y - sourceY);
      const poise = e.policy === 'phalanx' ? 0.35 : 1.0;
      e.x += n.x * knockback * poise * 0.045;
      e.y += n.y * knockback * poise * 0.045;
    }

    // Floating damage text & audio
    if (dmgResult.isSuperCrit) {
      this.vfx.spawnFloatingText(e.x, e.y, `${dmgResult.amount}!!`, '#FDE047', true, true);
    } else if (dmgResult.isCrit) {
      this.vfx.spawnFloatingText(e.x, e.y, `${dmgResult.amount}!`, '#FBBF24', true, false);
    } else if (this.rng.chance(0.65)) {
      this.vfx.spawnFloatingText(e.x, e.y, `${dmgResult.amount}`, '#F2EDE4', false, false);
    }

    this.vfx.spawnDirectionalBurst(e.x, e.y, Math.atan2(e.y - sourceY, e.x - sourceX), 1.1, dmgResult.isCrit ? 6 : 3, e.accentColor, 165);

    const killed = e.hp <= 0;
    this.audio.playHit(dmgResult.isCrit, dmgResult.isSuperCrit, killed);

    if (killed) {
      if (weaponState) weaponState.kills++;
      this.killEnemy(e, sourceX, sourceY);
    }
  }

  private triggerElementalReaction(
    centerEnemy: EnemyEntity,
    reaction: NonNullable<ReturnType<typeof findElementalReaction>>,
    triggerDmg: number
  ): void {
    this.reactionsTriggered++;
    const hasThermalCap = this.hasRelic('thermal_capacitor');
    const dmgMult = reaction.baseDamageScale * (hasThermalCap ? 1.45 : 1.0);
    const radius = reaction.radius * (hasThermalCap ? 1.3 : 1.0) * this.stats.area;
    const blastDmg = Math.round(triggerDmg * dmgMult);

    this.audio.playReaction();
    this.trauma = Math.min(1, this.trauma + 0.22);
    this.vfx.spawnShockwave(centerEnemy.x, centerEnemy.y, 10, radius, reaction.color, 0.38, 4, 0.22);
    this.vfx.spawnBurst(centerEnemy.x, centerEnemy.y, 16, reaction.secondaryColor, 80, 260, 5, 0.45);
    this.vfx.spawnFloatingText(centerEnemy.x, centerEnemy.y - 22, reaction.name, reaction.color, true, true);
    this.activeReactionsRecent.unshift({ name: reaction.name, color: reaction.color, ttl: 2.2 });
    if (this.activeReactionsRecent.length > 3) this.activeReactionsRecent.pop();

    // Apply blast to nearby foes directly (using physical tag so it doesn't infinitely recurse reactions)
    for (let i = 0; i < this.enemies.length; i++) {
      const other = this.enemies[i];
      if (other.state === 'ko') continue;
      if (circlesOverlap(centerEnemy.x, centerEnemy.y, radius, other.x, other.y, other.radius)) {
        other.hp -= blastDmg;
        other.hitFlashTimer = 0.05;
        this.damageDealt += blastDmg;
        if (reaction.statusEffect === 'shatter') other.chillTimer = Math.max(other.chillTimer, 2.0);
        if (reaction.statusEffect === 'superconduct') other.armorShred += 4;
      }
    }
  }

  private killEnemy(e: EnemyEntity, sourceX: number, sourceY: number): void {
    if (e.state === 'ko') return;
    e.state = 'ko';
    e.koTimer = 0.3;
    const knock = normalize(e.x - sourceX, e.y - sourceY);
    e.koVelX = knock.x * 220;
    e.koVelY = knock.y * 220;

    this.kills++;
    this.enemyKillsMap[e.archetypeId] = (this.enemyKillsMap[e.archetypeId] ?? 0) + 1;
    this.score += e.scoreValue;

    // Combo & Fever escalation
    this.comboCount++;
    if (this.comboCount > this.maxCombo) this.maxCombo = this.comboCount;
    this.comboTimer = 3.2;
    if (!this.feverActive) {
      const gain = (e.category === 'elite' ? 14 : 2.2) * (this.hasRelic('berserker_totem') ? 1.4 : 1.0);
      this.feverProgress = Math.min(100, this.feverProgress + gain);
      if (this.feverProgress >= 100) {
        this.feverActive = true;
        this.feverRemaining = 10.0;
        this.audio.playFeverTrigger();
        this.vfx.spawnShockwave(this.player.x, this.player.y, 18, 220, '#FBBF24', 0.45, 5);
        this.vfx.spawnFloatingText(this.player.x, this.player.y - 34, 'OVERDRIVE FEVER!', '#FDE047', true, true);
      }
    }

    // Weight-scaled juice for Elites & Bosses
    if (e.category === 'boss') {
      this.bossesSlain++;
      this.hitstopTimer = 0.08;
      this.trauma = 1.0;
      this.vfx.spawnBurst(e.x, e.y, 38, e.accentColor, 90, 340, 7, 0.75);
      this.vfx.spawnShockwave(e.x, e.y, 20, 280, '#FBBF24', 0.65, 6, 0.25);
      this.shardsEarned += this.bossDef.shardReward;
      this.goldEarned += this.bossDef.goldReward;
      this.pendingGameOverVictory = true;
      this.defeatBeatTimer = 0.9;
      return;
    }

    if (e.category === 'elite') {
      this.elitesSlain++;
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
      this.trauma = Math.min(1, this.trauma + 0.32);
      this.vfx.spawnBurst(e.x, e.y, 20, e.accentColor, 70, 260, 5.5, 0.52);
      this.spawnPickup(e.x, e.y, 'chest', 1);
      if (this.hasRelic('vampiric_chalice')) {
        this.player.hp = Math.min(this.stats.maxHp, this.player.hp + 18);
        this.player.tempMightBonusTimer = 8;
        this.player.tempMightBonusAmount = 0.15;
      }
      if (e.archetypeId === 'treasure_goblin') {
        this.spawnPickup(e.x + 14, e.y, 'shard', 8);
        this.spawnPickup(e.x - 14, e.y, 'gold', 50);
      }
    } else {
      this.vfx.spawnBurst(e.x, e.y, 7, e.color, 50, 175, 4, 0.32);
    }

    // Splitter enemy spawns children
    if (e.splitIntoId && e.splitCount) {
      for (let s = 0; s < e.splitCount; s++) {
        const ang = (s / e.splitCount) * Math.PI * 2;
        this.spawnSpecificEnemy(e.splitIntoId, false, e.x + Math.cos(ang) * 20, e.y + Math.sin(ang) * 20);
      }
    }

    // Seraphina Void Soul Harvest bonus
    if (this.hero.id === 'seraphina' && e.element === 'void' && this.rng.chance(0.25)) {
      this.vfx.spawnBurst(e.x, e.y, 4, '#C084FC', 40, 110, 3, 0.3);
    }

    // Loot Drops
    const xpKind: PickupKind =
      e.xpValue >= 30 ? 'xp_large' : e.xpValue >= 12 ? 'xp_medium' : 'xp_small';
    this.spawnPickup(e.x, e.y, xpKind, e.xpValue);

    if (this.rng.chance(e.goldChance)) {
      this.spawnPickup(e.x + this.rng.range(-12, 12), e.y + this.rng.range(-12, 12), 'gold', e.goldValue);
    }
    if (this.rng.chance(0.012 * this.stats.luck)) {
      this.spawnPickup(e.x, e.y, 'meat', 28);
    } else if (this.rng.chance(0.004 * this.stats.luck)) {
      this.spawnPickup(e.x, e.y, 'magnet', 1);
    }
  }

  private damagePlayer(rawAmount: number, attacker?: EnemyEntity): void {
    const p = this.player;
    if (p.invulnTimer > 0 || p.hp <= 0) return;

    // Dodge check
    if (this.rng.chance(this.stats.dodgeChance)) {
      this.vfx.spawnFloatingText(p.x, p.y - 24, 'DODGE', '#38BDF8', false, false);
      p.invulnTimer = 0.25;
      if (this.hasRelic('shadow_cloak')) {
        this.damageEnemiesInRadius(p.x, p.y, 110, 28 * this.stats.might, 'void', this.hero.startingWeaponId, 160, 0.1);
      }
      return;
    }

    const mitigated = Math.max(1, Math.round(rawAmount - this.stats.armor));
    this.damageTaken += mitigated;
    p.invulnTimer = 0.45;
    p.hitFlashTimer = 0.08;
    this.trauma = Math.min(1, this.trauma + 0.4);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.04);
    this.audio.playPlayerHurt();

    let rem = mitigated;
    if (p.shield > 0) {
      const absorbed = Math.min(p.shield, rem);
      p.shield -= absorbed;
      rem -= absorbed;
    }
    p.hp = Math.max(0, p.hp - rem);

    this.vfx.spawnFloatingText(p.x, p.y - 22, `-${mitigated}`, '#F43F5E', true, false);
    this.vfx.spawnBurst(p.x, p.y, 12, '#E11D48', 70, 210, 4.5, 0.4);

    // Thorns retaliation
    if (this.stats.thorns > 0 && attacker && attacker.state !== 'ko') {
      const thornsDmg = this.hasRelic('thorn_carapace')
        ? this.stats.thorns * this.stats.might
        : this.stats.thorns;
      this.damageEnemy(attacker, thornsDmg, 'physical', this.hero.startingWeaponId, 0, 140, p.x, p.y);
    }

    // Molten Heart explosion
    if (this.hasRelic('molten_heart')) {
      this.damageEnemiesInRadius(p.x, p.y, 140, 45 * this.stats.might, 'pyro', this.hero.startingWeaponId, 200, 0.1);
      this.vfx.spawnShockwave(p.x, p.y, 10, 140, '#F97316', 0.35, 4);
    }

    if (p.hp <= 0) {
      if (p.revivesUsed < this.stats.revives) {
        p.revivesUsed++;
        const healPct = this.hasRelic('phoenix_feather') ? 0.6 : 0.45;
        p.hp = Math.round(this.stats.maxHp * healPct);
        p.ghostHp = p.hp;
        p.invulnTimer = 2.0;
        this.vfx.spawnShockwave(p.x, p.y, 20, 260, '#FBBF24', 0.6, 6, 0.3);
        this.vfx.spawnFloatingText(p.x, p.y - 32, 'PHOENIX REVIVE!', '#FDE047', true, true);
        this.damageEnemiesInRadius(p.x, p.y, 260, 140 * this.stats.might, 'pyro', this.hero.startingWeaponId, 320, 0.25);
        this.audio.playLevelUp();
      } else {
        this.pendingGameOverVictory = false;
        this.defeatBeatTimer = 0.55;
      }
    }
  }

  private spawnPickup(x: number, y: number, kind: PickupKind, value: number): void {
    const color =
      kind === 'xp_large'
        ? '#F59E0B'
        : kind === 'xp_medium'
        ? '#A855F7'
        : kind === 'xp_small'
        ? '#38BDF8'
        : kind === 'gold'
        ? '#FACC15'
        : kind === 'meat'
        ? '#EF4444'
        : kind === 'shard'
        ? '#22D3EE'
        : '#FBBF24';

    if (this.pickups.length > 360 && kind === 'xp_small') {
      // Merge excess small XP gems into the newest nearby gem to keep entity count crisp
      this.pickups[0].value += value;
      return;
    }

    this.pickups.push({
      uid: this.nextUid++,
      kind,
      x,
      y,
      vx: this.rng.range(-25, 25),
      vy: this.rng.range(-25, 25),
      value,
      radius: kind === 'chest' ? 18 : 10,
      color,
      magnetizing: false,
      bobOffset: this.rng.range(0, Math.PI * 2),
    });
  }

  private updatePickups(dt: number): void {
    const px = this.player.x;
    const py = this.player.y;
    const rad = this.stats.pickupRadius;

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      const d = dist(pk.x, pk.y, px, py);

      if (pk.kind !== 'chest' && (pk.magnetizing || d <= rad)) {
        pk.magnetizing = true;
        const n = normalize(px - pk.x, py - pk.y);
        const pullSpeed = 520;
        pk.x += n.x * pullSpeed * dt;
        pk.y += n.y * pullSpeed * dt;
      } else {
        pk.x += pk.vx * dt;
        pk.y += pk.vy * dt;
        pk.vx *= 0.86;
        pk.vy *= 0.86;
      }

      if (d <= this.player.radius + pk.radius + 4) {
        if (pk.kind === 'xp_small' || pk.kind === 'xp_medium' || pk.kind === 'xp_large') {
          this.audio.playXpPickup();
          const gained = pk.value * this.stats.xpGain;
          this.player.xp += gained;
          while (this.player.xp >= this.player.xpToNext) {
            this.player.xp -= this.player.xpToNext;
            this.player.level++;
            this.player.xpToNext = computeXpForNextLevel(this.player.level);
            this.pendingLevels++;
          }
        } else if (pk.kind === 'gold') {
          const g = Math.round(pk.value * this.stats.goldGain);
          this.goldEarned += g;
          this.score += g * 2;
          this.audio.playXpPickup();
          this.vfx.spawnFloatingText(px, py - 18, `+${g}g`, '#FACC15', false, false);
        } else if (pk.kind === 'shard') {
          this.shardsEarned += pk.value;
          this.audio.playXpPickup();
          this.vfx.spawnFloatingText(px, py - 20, `+${pk.value} Shards`, '#38BDF8', true, false);
        } else if (pk.kind === 'meat') {
          const heal = Math.round(pk.value + this.stats.maxHp * 0.12);
          this.player.hp = Math.min(this.stats.maxHp, this.player.hp + heal);
          this.audio.playLevelUp();
          this.vfx.spawnFloatingText(px, py - 22, `+${heal} HP`, '#34D399', true, false);
        } else if (pk.kind === 'magnet') {
          this.audio.playFeverTrigger();
          this.vfx.spawnShockwave(px, py, 16, 280, '#38BDF8', 0.4, 3);
          this.vfx.spawnFloatingText(px, py - 24, 'AETHER VACUUM!', '#38BDF8', true, true);
          for (const other of this.pickups) {
            if (other.kind !== 'chest') other.magnetizing = true;
          }
        } else if (pk.kind === 'chest') {
          this.pendingChests++;
        }

        this.pickups.splice(i, 1);
      }
    }
  }

  private updateShrines(dt: number): void {
    const speedMult = this.hasRelic('astral_compass') ? 2.0 : 1.0;
    for (const s of this.shrines) {
      if (s.completed) continue;
      if (dist(this.player.x, this.player.y, s.x, s.y) <= s.radius) {
        s.progress = Math.min(1, s.progress + dt * 0.35 * speedMult);
        if (s.progress >= 1) {
          s.completed = true;
          this.shrinesCaptured++;
          this.shardsEarned += 6;
          this.score += 350;
          this.audio.playChestJackpot(false);
          this.vfx.spawnShockwave(s.x, s.y, 16, 180, s.color, 0.5, 4);
          this.vfx.spawnFloatingText(s.x, s.y - 26, 'SHRINE CAPTURED!', s.color, true, true);
          if (s.kind === 'heal') {
            this.player.hp = this.stats.maxHp;
          } else if (s.kind === 'might') {
            this.player.tempMightBonusAmount = 0.25;
            this.player.tempMightBonusTimer = 25;
          } else if (s.kind === 'haste') {
            this.player.dashCooldown = 0;
            this.player.skillCooldown = 0;
          } else if (s.kind === 'fortune') {
            this.spawnPickup(s.x, s.y, 'chest', 1);
          }
        }
      }
    }
  }

  private updateLightningArcs(dt: number): void {
    for (let i = this.lightningArcs.length - 1; i >= 0; i--) {
      this.lightningArcs[i].life -= dt;
      if (this.lightningArcs[i].life <= 0) {
        this.lightningArcs.splice(i, 1);
      }
    }
  }

  private openLevelUpFlow(): void {
    this.input.clearHeld();
    this.audio.playLevelUp();
    const options = generateDraftOptions({
      weapons: this.weapons,
      passives: this.passives,
      relics: this.relics,
      banishedIds: this.banishedIds,
      unlockedRelicIds: this.saveSnapshot.unlockedRelicIds,
      luck: this.stats.luck,
      rng: this.rng,
    });
    this.setScreenState('levelup');
    this.callbacks.onOpenLevelUp(options);
    this.emitHudSnapshot();
  }

  public applyDraftChoice(option: DraftOption): void {
    if (option.kind === 'evolution') {
      const evoDef = WEAPON_MAP[option.id];
      if (evoDef && evoDef.evolvesFrom) {
        const idx = this.weapons.findIndex((w) => w.definitionId === evoDef.evolvesFrom);
        if (idx >= 0) {
          const prev = this.weapons[idx];
          this.weapons[idx] = {
            definitionId: evoDef.id,
            level: 1,
            cooldownTimer: 0.1,
            totalDamage: prev.totalDamage,
            kills: prev.kills,
            orbitAngle: prev.orbitAngle,
          };
          this.evolutionsForged++;
          this.discoveredEvolutions.add(evoDef.id);
        }
      }
    } else if (option.kind === 'weapon') {
      const existing = this.weapons.find((w) => w.definitionId === option.id);
      if (existing) {
        existing.level++;
      } else {
        this.weapons.push({
          definitionId: option.id,
          level: 1,
          cooldownTimer: 0.1,
          totalDamage: 0,
          kills: 0,
          orbitAngle: 0,
        });
        this.discoveredWeapons.add(option.id);
      }
    } else if (option.kind === 'passive') {
      const existing = this.passives.find((p) => p.definitionId === option.id);
      if (existing) {
        existing.level++;
      } else {
        this.passives.push({ definitionId: option.id, level: 1 });
      }
    } else if (option.kind === 'relic') {
      const existing = this.relics.find((r) => r.definitionId === option.id);
      if (!existing) {
        this.relics.push({ definitionId: option.id, stacks: 1 });
        if (option.id === 'lucky_chronicle_dice') {
          this.rerollsRemaining += 1;
        }
      }
    } else if (option.kind === 'heal_gold') {
      this.player.hp = Math.min(this.stats.maxHp, this.player.hp + 35);
      this.goldEarned += 45;
    }

    this.recomputeStats(false);
    if (this.pendingLevels > 0) {
      this.pendingLevels--;
      this.openLevelUpFlow();
      return;
    }
    this.setScreenState('playing');
    this.emitHudSnapshot();
  }

  public rerollDraft(): DraftOption[] | null {
    if (this.rerollsRemaining <= 0) return null;
    this.rerollsRemaining--;
    const options = generateDraftOptions({
      weapons: this.weapons,
      passives: this.passives,
      relics: this.relics,
      banishedIds: this.banishedIds,
      unlockedRelicIds: this.saveSnapshot.unlockedRelicIds,
      luck: this.stats.luck,
      rng: this.rng,
    });
    this.emitHudSnapshot();
    return options;
  }

  public banishDraftOption(option: DraftOption): DraftOption[] | null {
    if (this.banishesRemaining <= 0 || option.kind === 'heal_gold') return null;
    this.banishesRemaining--;
    this.banishedIds.add(option.id);
    const options = generateDraftOptions({
      weapons: this.weapons,
      passives: this.passives,
      relics: this.relics,
      banishedIds: this.banishedIds,
      unlockedRelicIds: this.saveSnapshot.unlockedRelicIds,
      luck: this.stats.luck,
      rng: this.rng,
    });
    this.emitHudSnapshot();
    return options;
  }

  public skipDraft(): void {
    this.player.hp = Math.min(this.stats.maxHp, this.player.hp + 15);
    this.goldEarned += 20;
    if (this.pendingLevels > 0) {
      this.pendingLevels--;
      this.openLevelUpFlow();
      return;
    }
    this.setScreenState('playing');
    this.emitHudSnapshot();
  }

  private openChestFlow(): void {
    this.input.clearHeld();
    this.chestsOpened++;
    const roll = generateChestRoll({
      weapons: this.weapons,
      passives: this.passives,
      relics: this.relics,
      unlockedRelicIds: this.saveSnapshot.unlockedRelicIds,
      luck: this.stats.luck,
      rng: this.rng,
    });

    // Apply rewards cleanly right when chest opens
    this.goldEarned += Math.round(roll.goldBonus * this.stats.goldGain);
    this.shardsEarned += roll.shardBonus;
    for (const item of roll.items) {
      if (item.kind === 'evolution') {
        const evoDef = WEAPON_MAP[item.id];
        if (evoDef && evoDef.evolvesFrom) {
          const idx = this.weapons.findIndex((w) => w.definitionId === evoDef.evolvesFrom);
          if (idx >= 0) {
            const prev = this.weapons[idx];
            this.weapons[idx] = {
              definitionId: evoDef.id,
              level: 1,
              cooldownTimer: 0.1,
              totalDamage: prev.totalDamage,
              kills: prev.kills,
              orbitAngle: prev.orbitAngle,
            };
            this.evolutionsForged++;
            this.discoveredEvolutions.add(evoDef.id);
          }
        }
      } else if (item.kind === 'weapon_upgrade') {
        const w = this.weapons.find((x) => x.definitionId === item.id);
        if (w) w.level++;
      } else if (item.kind === 'passive_upgrade') {
        const p = this.passives.find((x) => x.definitionId === item.id);
        if (p) p.level++;
      } else if (item.kind === 'relic') {
        if (!this.relics.some((r) => r.definitionId === item.id)) {
          this.relics.push({ definitionId: item.id, stacks: 1 });
        }
      } else if (item.kind === 'shards') {
        this.shardsEarned += 6;
      }
    }

    this.recomputeStats(false);
    this.setScreenState('chest');
    this.callbacks.onOpenChest(roll);
    this.emitHudSnapshot();
  }

  public closeChest(): void {
    if (this.pendingChests > 0) {
      this.pendingChests--;
      this.openChestFlow();
      return;
    }
    if (this.pendingLevels > 0) {
      this.pendingLevels--;
      this.openLevelUpFlow();
      return;
    }
    this.setScreenState('playing');
    this.emitHudSnapshot();
  }

  public abandonToTitle(): void {
    this.audio.stopAmbientPulse();
    this.input.clearHeld();
    this.setScreenState('title');
  }

  private finishRun(victory: boolean): void {
    this.audio.stopAmbientPulse();
    this.input.clearHeld();
    if (victory) {
      this.audio.playChestJackpot(true);
    } else {
      this.audio.playBossWarning();
    }

    const totalShardReward =
      this.shardsEarned +
      Math.floor(this.kills / 60) +
      (victory ? 20 + this.tormentLevel * 12 : 4);

    const bossHpRemainingPercent =
      this.activeBossRef && this.activeBossRef.state !== 'ko'
        ? Math.round((this.activeBossRef.hp / Math.max(1, this.activeBossRef.maxHp)) * 100)
        : victory
        ? 0
        : 100;

    const summary: RunSummarySnapshot = {
      victory,
      heroId: this.hero.id,
      heroName: this.hero.name,
      biomeId: this.biome.id,
      biomeName: this.biome.name,
      tormentLevel: this.tormentLevel,
      isDailyRun: this.isDailyRun,
      durationSeconds: this.elapsedSeconds,
      levelReached: this.player.level,
      kills: this.kills,
      elitesSlain: this.elitesSlain,
      bossesSlain: this.bossesSlain,
      maxCombo: this.maxCombo,
      reactionsTriggered: this.reactionsTriggered,
      evolutionsForged: this.evolutionsForged,
      damageDealt: Math.round(this.damageDealt),
      damageTaken: Math.round(this.damageTaken),
      goldEarned: this.goldEarned,
      shardsEarned: totalShardReward,
      score: Math.round(this.score + (victory ? 3000 : 0)),
      masteryRank: calculateMasteryRank({
        victory,
        kills: this.kills,
        maxCombo: this.maxCombo,
        evolutionsForged: this.evolutionsForged,
        damageTaken: this.damageTaken,
        tormentLevel: this.tormentLevel,
      }),
      bossHpRemainingPercent,
      weaponBreakdown: this.buildWeaponDpsList(),
      relicIds: this.relics.map((r) => r.definitionId),
      passiveIds: this.passives.map((p) => p.definitionId),
    };

    this.setScreenState('gameover');
    this.callbacks.onGameOver(summary, {
      chestsOpened: this.chestsOpened,
      shrinesCaptured: this.shrinesCaptured,
      discoveredWeapons: Array.from(this.discoveredWeapons),
      discoveredEvolutions: Array.from(this.discoveredEvolutions),
      enemyKillsMap: { ...this.enemyKillsMap },
    });
  }

  private buildWeaponDpsList(): WeaponDpsEntry[] {
    const dur = Math.max(1, this.elapsedSeconds);
    const total = Math.max(1, this.damageDealt);
    return this.weapons
      .map((w) => {
        const def = WEAPON_MAP[w.definitionId];
        return {
          weaponId: w.definitionId,
          name: def?.name ?? w.definitionId,
          element: def?.element ?? 'physical',
          color: def?.color ?? '#F59E0B',
          level: w.level,
          isEvolution: Boolean(def?.isEvolution),
          totalDamage: Math.round(w.totalDamage),
          dps: Math.round(w.totalDamage / dur),
          kills: w.kills,
          sharePercent: Math.round((w.totalDamage / total) * 100),
        };
      })
      .sort((a, b) => b.totalDamage - a.totalDamage);
  }

  private findNearestEnemy(
    x: number,
    y: number,
    maxRange: number,
    skipCount: number = 0,
    excludeIds?: Set<number>
  ): EnemyEntity | null {
    const maxSq = maxRange * maxRange;
    const candidates: Array<{ enemy: EnemyEntity; dSq: number }> = [];
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.state === 'ko') continue;
      if (excludeIds && excludeIds.has(e.uid)) continue;
      const dSq = (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y);
      if (dSq <= maxSq) {
        candidates.push({ enemy: e, dSq });
      }
    }
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.dSq - b.dSq);
    return candidates[skipCount % candidates.length].enemy;
  }

  public getRenderView(): RenderWorldView {
    const shakeMag = this.trauma * this.trauma * 14 * (this.saveSnapshot?.settings.screenShakeScale ?? 1);
    return {
      time: this.time,
      cameraX: this.cameraX,
      cameraY: this.cameraY,
      shakeOffsetX: (Math.random() * 2 - 1) * shakeMag,
      shakeOffsetY: (Math.random() * 2 - 1) * shakeMag,
      biome: this.biome,
      hero: this.hero,
      player: this.player,
      stats: this.stats,
      weapons: this.weapons,
      passives: this.passives,
      relics: this.relics,
      enemies: this.enemies,
      projectiles: this.projectiles,
      zones: this.zones,
      pickups: this.pickups,
      props: this.props,
      shrines: this.shrines,
      lightningArcs: this.lightningArcs,
      orbitalBlades: this.orbitalBlades,
      ambientDust: this.ambientDust,
      feverActive: this.feverActive,
      bloodMoonActive: this.bloodMoonActive,
      highContrastTelegraphs: this.saveSnapshot?.settings.highContrastTelegraphs ?? true,
      showDamageNumbers: this.saveSnapshot?.settings.showDamageNumbers ?? true,
      hitstopActive: this.hitstopTimer > 0,
    };
  }

  public emitHudSnapshot(): void {
    const minimapEntities: HudSnapshot['minimapEntities'] = [];
    for (const e of this.enemies) {
      if (e.state === 'ko') continue;
      if (e.category === 'boss') {
        minimapEntities.push({ x: e.x, y: e.y, kind: 'boss' });
      } else if (e.archetypeId === 'treasure_goblin') {
        minimapEntities.push({ x: e.x, y: e.y, kind: 'goblin' });
      } else if (e.category === 'elite') {
        minimapEntities.push({ x: e.x, y: e.y, kind: 'elite' });
      }
    }
    for (const pk of this.pickups) {
      if (pk.kind === 'chest') {
        minimapEntities.push({ x: pk.x, y: pk.y, kind: 'chest' });
      }
    }
    for (const sh of this.shrines) {
      if (!sh.completed) {
        minimapEntities.push({ x: sh.x, y: sh.y, kind: 'shrine' });
      }
    }

    this.callbacks.onHudUpdate({
      hp: Math.round(this.player.hp),
      maxHp: Math.round(this.stats.maxHp),
      ghostHp: Math.round(this.player.ghostHp),
      shield: Math.round(this.player.shield),
      level: this.player.level,
      xp: Math.round(this.player.xp),
      xpToNext: Math.round(this.player.xpToNext),
      elapsedSeconds: this.elapsedSeconds,
      biomeDurationSeconds: this.biome.durationSeconds,
      kills: this.kills,
      elitesSlain: this.elitesSlain,
      gold: this.goldEarned,
      shards: this.shardsEarned,
      score: Math.round(this.score),
      comboCount: this.comboCount,
      comboTimer: this.comboTimer,
      feverProgress: this.feverProgress,
      feverActive: this.feverActive,
      feverRemaining: this.feverRemaining,
      dashCooldownRatio: clamp(this.player.dashCooldown / Math.max(0.1, this.player.dashMaxCooldown), 0, 1),
      skillCooldownRatio: clamp(this.player.skillCooldown / Math.max(0.1, this.player.skillMaxCooldown), 0, 1),
      skillName: this.hero.signatureSkill.name,
      dashName: this.hero.dashStyle.name,
      activeEventLabel: this.activeEventLabel,
      activeEventProgress: clamp(this.activeEventTimer / Math.max(0.1, this.activeEventDuration), 0, 1),
      bossActive: Boolean(this.activeBossRef && this.activeBossRef.state !== 'ko'),
      bossName: this.activeBossRef?.name ?? '',
      bossTitle: this.activeBossRef?.bossTitle ?? '',
      bossHp: Math.max(0, Math.round(this.activeBossRef?.hp ?? 0)),
      bossMaxHp: Math.round(this.activeBossRef?.maxHp ?? 1),
      bossPhase: this.activeBossRef?.bossPhase ?? 1,
      weapons: this.weapons.map((w) => ({ ...w })),
      passives: this.passives.map((p) => ({ ...p })),
      relics: this.relics.map((r) => ({ ...r })),
      autoAim: this.autoAim,
      muted: this.audio.isMuted(),
      rerollsRemaining: this.rerollsRemaining,
      banishesRemaining: this.banishesRemaining,
      minimapEntities,
      playerPos: { x: this.player.x, y: this.player.y },
      activeReactionsRecent: this.activeReactionsRecent.slice(),
      weaponDpsList: this.buildWeaponDpsList(),
    });
  }
}
