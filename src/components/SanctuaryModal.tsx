import React, { useMemo, useState } from 'react';
import {
  Check,
  Compass,
  Flame,
  Hammer,
  History,
  Lock,
  RotateCcw,
  Shield,
  Skull,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { ACHIEVEMENT_DEFINITIONS, getDailyBounties } from '../game/data/achievements_quests';
import { BIOME_DEFINITIONS } from '../game/data/biomes';
import { BOSS_MAP, ENEMY_ARCHETYPES } from '../game/data/enemies';
import { HERO_DEFINITIONS } from '../game/data/heroes';
import {
  ELEMENTAL_REACTIONS,
  PASSIVE_MAP,
  RELIC_DEFINITIONS,
  RUNE_DEFINITIONS,
  RUNE_MAP,
} from '../game/data/passives_relics';
import {
  CONSTELLATION_MAP,
  CONSTELLATION_NODES,
  getConstellationNodeCost,
  isConstellationNodeUnlocked,
} from '../game/data/talents_forge';
import { BASE_WEAPONS, EVOLVED_WEAPONS, WEAPON_MAP } from '../game/data/weapons';
import { getAchievementCurrentValue } from '../game/storage';
import type { ConstellationBranch, ConstellationNode, PersistentSaveState } from '../game/types';
import { AetherShardIcon, ElementIcon, GoldCoinIcon } from './CustomIcons';

export type SanctuaryTab = 'heroes' | 'constellation' | 'forge' | 'codex';

interface SanctuaryModalProps {
  save: PersistentSaveState;
  initialTab?: SanctuaryTab;
  onClose: () => void;
  onStartExpedition: () => void;
  onSelectHero: (heroId: string) => void;
  onUnlockHero: (heroId: string) => void;
  onSelectBiome: (biomeId: string) => void;
  onSelectTorment: (torment: number) => void;
  onUpgradeConstellation: (nodeId: string) => void;
  onRefundConstellation: () => void;
  onCraftRune: (runeId: string) => void;
  onToggleEquipRune: (runeId: string) => void;
  onUnlockRelic: (relicId: string) => void;
  onClaimAchievement: (achievementId: string) => void;
  onClaimBounty: (bountyId: string) => void;
  onOpenLedger?: () => void;
}

const BRANCH_COLORS: Record<ConstellationBranch, string> = {
  might: '#F43F5E',
  tempo: '#22D3EE',
  fortune: '#FACC15',
  resonance: '#C084FC',
};

export const SanctuaryModal: React.FC<SanctuaryModalProps> = ({
  save,
  initialTab = 'heroes',
  onClose,
  onStartExpedition,
  onSelectHero,
  onUnlockHero,
  onSelectBiome,
  onSelectTorment,
  onUpgradeConstellation,
  onRefundConstellation,
  onCraftRune,
  onToggleEquipRune,
  onUnlockRelic,
  onClaimAchievement,
  onClaimBounty,
  onOpenLedger,
}) => {
  const [tab, setTab] = useState<SanctuaryTab>(initialTab);
  const [selectedNodeId, setSelectedNodeId] = useState<string>('core_spark');
  const [codexSubTab, setCodexSubTab] = useState<'bounties' | 'achievements' | 'evolutions' | 'bestiary'>('bounties');

  const selectedNode: ConstellationNode =
    CONSTELLATION_MAP[selectedNodeId] ?? CONSTELLATION_NODES[0];
  const selectedNodeRank = save.constellationRanks[selectedNode.id] ?? 0;
  const selectedNodeUnlocked = isConstellationNodeUnlocked(selectedNode, save.constellationRanks);
  const selectedNodeCost = getConstellationNodeCost(selectedNode, selectedNodeRank);

  const dailyBounties = useMemo(() => getDailyBounties(save.dailyBountyDate), [save.dailyBountyDate]);

  const totalConstellationRanks = useMemo(
    () => Object.values(save.constellationRanks).reduce((a, b) => a + b, 0),
    [save.constellationRanks]
  );

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#07090E]/92 p-3 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Sanctuary and Aether Forge"
    >
      <div className="relative w-full max-w-6xl h-[92vh] bg-[#0F131D] border border-[#F59E0B]/35 rounded-xl overflow-hidden flex flex-col shadow-2xl">
        {/* Subtle Forge Key-Art Header Banner */}
        <div className="relative px-6 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-4 bg-[#0B0E16]">
          <img
            src="/src/assets/images/sanctuary_forge_bg_1795896055768.jpg"
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
          />
          <div className="relative z-10 flex items-center gap-6">
            <div>
              <h2 className="font-display text-xl md:text-2xl font-bold text-[#F2EDE4]">
                Sanctuary &amp; Aether Forge
              </h2>
              <p className="text-xs text-slate-400">
                Permanent Vanguard Ascension · {totalConstellationRanks} Constellation Ranks
              </p>
            </div>

            {/* Segmented Tab Controls */}
            <div className="hidden lg:flex items-center gap-1 p-1 bg-[#090B10]/90 border border-white/10 rounded-lg">
              {[
                { id: 'heroes' as const, label: 'Heroes & Realms', icon: Shield },
                { id: 'constellation' as const, label: 'Constellation', icon: Compass },
                { id: 'forge' as const, label: 'Aether Forge', icon: Hammer },
                { id: 'codex' as const, label: 'Codex & Bounties', icon: Trophy },
              ].map((t) => {
                const Icon = t.icon;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`px-3.5 py-2 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-[#F59E0B] text-[#090B10]'
                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="relative z-10 flex items-center gap-4">
            <div className="flex items-center gap-3 font-mono-tabular text-sm bg-[#090B10]/90 border border-white/10 rounded-lg px-3.5 py-1.5">
              <span className="flex items-center gap-1.5 text-[#FACC15]">
                <GoldCoinIcon className="w-4 h-4" />
                {save.gold.toLocaleString()}
              </span>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="flex items-center gap-1.5 text-[#38BDF8]">
                <AetherShardIcon className="w-4 h-4" />
                {save.shards.toLocaleString()}
              </span>
            </div>

            {onOpenLedger && (
              <button
                type="button"
                onClick={onOpenLedger}
                className="px-3 py-2 rounded-lg bg-[#161B28] hover:bg-[#1F2638] border border-white/15 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <History className="w-3.5 h-3.5 text-[#F59E0B]" />
                Ledger
              </button>
            )}

            <button
              type="button"
              onClick={onStartExpedition}
              className="px-4 py-2 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#090B10] font-display font-bold text-xs tracking-wider flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Flame className="w-3.5 h-3.5" />
              Deploy
            </button>

            <button
              type="button"
              aria-label="Close Sanctuary"
              onClick={onClose}
              className="p-2 rounded-lg bg-[#161B28] hover:bg-[#1F2638] border border-white/15 text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile / Narrow Tab Row */}
        <div className="lg:hidden flex items-center gap-1 px-4 py-2 bg-[#0B0E16] border-b border-white/10 overflow-x-auto">
          {[
            { id: 'heroes' as const, label: 'Heroes & Realms' },
            { id: 'constellation' as const, label: 'Constellation' },
            { id: 'forge' as const, label: 'Aether Forge' },
            { id: 'codex' as const, label: 'Codex & Bounties' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded text-xs font-semibold whitespace-nowrap cursor-pointer ${
                tab === t.id ? 'bg-[#F59E0B] text-[#090B10]' : 'text-slate-300 bg-[#141824]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB CONTENT BODY */}
        <div className="flex-1 overflow-y-auto forge-scroll p-5 md:p-6">
          {/* =============================================================== */}
          {/* TAB 1: HEROES & BIOMES                                          */}
          {/* =============================================================== */}
          {tab === 'heroes' && (
            <div className="space-y-8">
              <section>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-display text-lg font-bold text-[#F2EDE4]">
                    01. Select Vanguard Class
                  </h3>
                  <span className="text-xs text-slate-400">
                    {save.unlockedHeroIds.length} / {HERO_DEFINITIONS.length} Unlocked
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {HERO_DEFINITIONS.map((hero) => {
                    const unlocked = save.unlockedHeroIds.includes(hero.id);
                    const selected = save.selectedHeroId === hero.id;
                    const startWeapon = WEAPON_MAP[hero.startingWeaponId];
                    const canAfford =
                      save.gold >= hero.unlockCostGold && save.shards >= hero.unlockCostShards;

                    return (
                      <div
                        key={hero.id}
                        className={`rounded-xl border p-4 flex flex-col justify-between transition-colors ${
                          selected
                            ? 'bg-[#171D2C] border-[#F59E0B]'
                            : 'bg-[#121622] border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div>
                          <div className="flex items-start gap-3 mb-3">
                            {hero.portraitAsset ? (
                              <img
                                src={hero.portraitAsset}
                                alt={hero.name}
                                referrerPolicy="no-referrer"
                                className="w-14 h-14 rounded-lg object-cover border border-white/15 shrink-0"
                              />
                            ) : (
                              <div
                                className="w-14 h-14 rounded-lg border flex items-center justify-center shrink-0"
                                style={{
                                  backgroundColor: `${hero.cloakColor}66`,
                                  borderColor: `${hero.primaryColor}88`,
                                  color: hero.accentColor,
                                }}
                              >
                                <ElementIcon
                                  element={hero.preferredElements[0] ?? 'arcane'}
                                  className="w-7 h-7"
                                />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="font-display font-bold text-base text-[#F2EDE4] truncate">
                                {hero.name}
                              </div>
                              <div className="text-xs font-medium" style={{ color: hero.primaryColor }}>
                                {hero.title} · {hero.archetype}
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                                Weapon: {startWeapon?.name}
                              </div>
                            </div>
                          </div>

                          <p className="text-xs text-slate-300 leading-relaxed mb-3">
                            {hero.lore}
                          </p>

                          <div className="text-xs space-y-1 pt-2 border-t border-white/10 mb-3">
                            <div>
                              <span className="text-[#F59E0B] font-semibold">Trait: </span>
                              <span className="text-slate-300">{hero.passiveTraitDescription}</span>
                            </div>
                            <div>
                              <span className="text-[#38BDF8] font-semibold">Skill [Q]: </span>
                              <span className="text-slate-300">{hero.signatureSkill.name}</span>
                            </div>
                          </div>
                        </div>

                        {unlocked ? (
                          <button
                            type="button"
                            onClick={() => onSelectHero(hero.id)}
                            className={`w-full py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                              selected
                                ? 'bg-[#F59E0B] text-[#090B10]'
                                : 'bg-[#1C2233] hover:bg-[#252D44] text-[#F2EDE4]'
                            }`}
                          >
                            {selected ? 'Selected Vanguard' : 'Select Vanguard'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => onUnlockHero(hero.id)}
                            className="w-full py-2 rounded-lg text-xs font-semibold bg-[#182032] hover:bg-[#222E47] disabled:opacity-45 border border-[#38BDF8]/40 text-[#E0F2FE] flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            Unlock ({hero.unlockCostGold}g · {hero.unlockCostShards} Shards)
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              <section>
                <div className="flex flex-wrap items-center justify-between gap-4 mb-3">
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#F2EDE4]">
                      02. Select Expedition Realm &amp; Torment Heat
                    </h3>
                    <p className="text-xs text-slate-400">
                      Each Torment level adds +25% Enemy HP, +14% Damage, and +18% Gold &amp; Shard rewards.
                    </p>
                  </div>

                  {/* Torment Selector */}
                  <div className="flex items-center gap-1.5 bg-[#090B10] border border-white/10 rounded-lg p-1">
                    {[0, 1, 2, 3, 4, 5].map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => onSelectTorment(t)}
                        className={`px-2.5 py-1.5 rounded text-xs font-mono-tabular font-semibold flex items-center gap-1 cursor-pointer ${
                          save.selectedTorment === t
                            ? 'bg-[#E11D48] text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Skull className="w-3 h-3" />
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {BIOME_DEFINITIONS.map((biome) => {
                    const unlocked = save.unlockedBiomeIds.includes(biome.id);
                    const cleared = save.clearedBiomeIds.includes(biome.id);
                    const selected = save.selectedBiomeId === biome.id;
                    const boss = BOSS_MAP[biome.bossId];
                    const best = save.bestRunByBiome[biome.id];

                    return (
                      <div
                        key={biome.id}
                        className={`rounded-xl border p-4 flex flex-col justify-between ${
                          selected
                            ? 'bg-[#171D2C] border-[#F59E0B]'
                            : 'bg-[#121622] border-white/10'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <div>
                              <div className="text-xs font-medium" style={{ color: biome.ambientGlowColor }}>
                                {biome.subtitle}
                              </div>
                              <h4 className="font-display text-base font-bold text-[#F2EDE4]">
                                {biome.name}
                              </h4>
                            </div>
                            {cleared && (
                              <span className="text-xs font-semibold text-[#10B981] flex items-center gap-1">
                                <Check className="w-3.5 h-3.5" />
                                Cleared
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-slate-300 leading-relaxed mb-3">
                            {biome.description}
                          </p>

                          <div className="flex items-center gap-3 text-[11px] font-mono-tabular text-slate-400 mb-3">
                            <span>Boss: {boss?.name}</span>
                            <span aria-hidden="true">·</span>
                            <span>{Math.round(biome.durationSeconds / 60)}m Trial</span>
                            <span aria-hidden="true">·</span>
                            <span>{biome.rewardMultiplier}x Loot</span>
                          </div>

                          {best && (
                            <div className="text-[11px] font-mono-tabular text-[#FACC15] mb-3">
                              Best: Rank {best.rank} · {best.score.toLocaleString()} pts
                            </div>
                          )}
                        </div>

                        {unlocked ? (
                          <button
                            type="button"
                            onClick={() => onSelectBiome(biome.id)}
                            className={`w-full py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                              selected
                                ? 'bg-[#F59E0B] text-[#090B10]'
                                : 'bg-[#1C2233] hover:bg-[#252D44] text-[#F2EDE4]'
                            }`}
                          >
                            {selected ? 'Active Realm' : 'Select Realm'}
                          </button>
                        ) : (
                          <div className="w-full py-2 px-3 rounded-lg bg-[#0B0D14] border border-white/10 text-xs text-slate-500 flex items-center justify-center gap-1.5">
                            <Lock className="w-3.5 h-3.5" />
                            {biome.unlockRequirementText}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 2: 42-NODE ASTRAL CONSTELLATION SKILL TREE                  */}
          {/* =============================================================== */}
          {tab === 'constellation' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-full">
              <div className="lg:col-span-8 bg-[#090B11] border border-white/10 rounded-xl p-3 relative overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2 px-2">
                  <div className="flex items-center gap-4 text-xs">
                    <span className="text-[#F43F5E] font-semibold">Might</span>
                    <span className="text-[#22D3EE] font-semibold">Tempo</span>
                    <span className="text-[#FACC15] font-semibold">Fortune</span>
                    <span className="text-[#C084FC] font-semibold">Resonance</span>
                  </div>
                  <button
                    type="button"
                    onClick={onRefundConstellation}
                    className="px-3 py-1.5 rounded bg-[#161B28] hover:bg-[#22293D] border border-white/15 text-xs text-slate-300 flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset &amp; Refund All Gold
                  </button>
                </div>

                <svg viewBox="0 0 1000 640" className="w-full h-auto max-h-[64vh]">
                  {/* Branch connection lines */}
                  {CONSTELLATION_NODES.map((node) =>
                    node.prerequisites.map((preId) => {
                      const pre = CONSTELLATION_MAP[preId];
                      if (!pre) return null;
                      const active =
                        (save.constellationRanks[node.id] ?? 0) > 0 &&
                        (save.constellationRanks[preId] ?? 0) > 0;
                      const unlocked = (save.constellationRanks[preId] ?? 0) > 0;
                      return (
                        <line
                          key={`${preId}-${node.id}`}
                          x1={pre.x}
                          y1={pre.y}
                          x2={node.x}
                          y2={node.y}
                          stroke={
                            active
                              ? BRANCH_COLORS[node.branch]
                              : unlocked
                              ? 'rgba(255,255,255,0.28)'
                              : 'rgba(255,255,255,0.08)'
                          }
                          strokeWidth={active ? 3 : 1.8}
                        />
                      );
                    })
                  )}

                  {/* Constellation Star Nodes */}
                  {CONSTELLATION_NODES.map((node) => {
                    const rank = save.constellationRanks[node.id] ?? 0;
                    const unlocked = isConstellationNodeUnlocked(node, save.constellationRanks);
                    const maxed = rank >= node.maxRank;
                    const isSelected = selectedNode.id === node.id;
                    const bColor = BRANCH_COLORS[node.branch];
                    const radius = node.isKeystone ? 19 : 13;

                    return (
                      <g
                        key={node.id}
                        transform={`translate(${node.x}, ${node.y})`}
                        onClick={() => setSelectedNodeId(node.id)}
                        className="cursor-pointer"
                      >
                        {isSelected && (
                          <circle
                            r={radius + 6}
                            fill="none"
                            stroke="#FFFFFF"
                            strokeWidth="2"
                            strokeDasharray="4 3"
                          />
                        )}
                        <circle
                          r={radius}
                          fill={
                            rank > 0
                              ? bColor
                              : unlocked
                              ? '#1B2233'
                              : '#0D1017'
                          }
                          stroke={
                            maxed
                              ? '#FDE047'
                              : unlocked
                              ? bColor
                              : 'rgba(255,255,255,0.2)'
                          }
                          strokeWidth={node.isKeystone ? 3 : 2}
                        />
                        <text
                          y={radius + 14}
                          textAnchor="middle"
                          fill="#CBD5E1"
                          fontSize="10"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {rank}/{node.maxRank}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Node Inspector Sidebar */}
              <div className="lg:col-span-4 bg-[#121622] border border-white/10 rounded-xl p-5 flex flex-col justify-between">
                <div>
                  <div className="text-xs uppercase tracking-wider font-semibold mb-1" style={{ color: BRANCH_COLORS[selectedNode.branch] }}>
                    {selectedNode.branch} Constellation · Tier {selectedNode.tier}
                  </div>
                  <h3 className="font-display text-2xl font-bold text-[#F2EDE4]">
                    {selectedNode.name}
                  </h3>
                  <div className="font-mono-tabular text-xs text-slate-400 mt-1 mb-4">
                    Rank {selectedNodeRank} / {selectedNode.maxRank}
                    {selectedNode.isKeystone && ' · Keystone Node'}
                  </div>

                  <p className="text-sm text-[#CBD5E1] leading-relaxed mb-5">
                    {selectedNode.description}
                  </p>

                  {selectedNode.prerequisites.length > 0 && (
                    <div className="text-xs text-slate-400 mb-4">
                      Requires:{' '}
                      {selectedNode.prerequisites
                        .map((id) => CONSTELLATION_MAP[id]?.name ?? id)
                        .join(' or ')}
                    </div>
                  )}
                </div>

                <div>
                  {selectedNodeRank >= selectedNode.maxRank ? (
                    <div className="w-full py-3 rounded-lg bg-[#10B981]/15 border border-[#10B981]/40 text-center text-xs font-semibold text-[#34D399]">
                      Constellation Node Mastered
                    </div>
                  ) : !selectedNodeUnlocked ? (
                    <div className="w-full py-3 rounded-lg bg-[#0B0D14] border border-white/10 text-center text-xs text-slate-500 flex items-center justify-center gap-1.5">
                      <Lock className="w-3.5 h-3.5" />
                      Invest in prerequisite node first
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={save.gold < selectedNodeCost}
                      onClick={() => onUpgradeConstellation(selectedNode.id)}
                      className="w-full py-3 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] disabled:opacity-45 text-[#090B10] font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <GoldCoinIcon className="w-4 h-4" />
                      Ascend Rank ({selectedNodeCost} Gold)
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 3: AETHER FORGE (RUNE CRAFTING, RELIC UNLOCKS, REACTIONS)   */}
          {/* =============================================================== */}
          {tab === 'forge' && (
            <div className="space-y-8">
              {/* Equipped Rune Sockets (Max 3) */}
              <section className="bg-[#121622] border border-white/10 rounded-xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#F2EDE4]">
                      Active Rune Sockets ({save.equippedRuneIds.length} / 3)
                    </h3>
                    <p className="text-xs text-slate-400">
                      Craft Elemental Runes below and socket up to 3 into your Vanguard before deploying.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {[0, 1, 2].map((idx) => {
                    const runeId = save.equippedRuneIds[idx];
                    const rune = runeId ? RUNE_MAP[runeId] : undefined;
                    return (
                      <div
                        key={idx}
                        className="rounded-lg border border-white/10 bg-[#0B0D14] p-3 flex items-center justify-between"
                      >
                        {rune ? (
                          <>
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate" style={{ color: rune.color }}>
                                {rune.name}
                              </div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {rune.description}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onToggleEquipRune(rune.id)}
                              className="text-xs text-slate-400 hover:text-[#F43F5E] ml-2 cursor-pointer"
                            >
                              Remove
                            </button>
                          </>
                        ) : (
                          <span className="text-xs text-slate-500">Empty Rune Socket</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Craftable Runes */}
              <section>
                <h3 className="font-display text-lg font-bold text-[#F2EDE4] mb-3">
                  Forge Elemental Runes (16)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {RUNE_DEFINITIONS.map((rune) => {
                    const owned = save.ownedRuneIds.includes(rune.id);
                    const equipped = save.equippedRuneIds.includes(rune.id);
                    const canAfford =
                      save.shards >= rune.craftCostShards && save.gold >= rune.craftCostGold;

                    return (
                      <div
                        key={rune.id}
                        className="bg-[#121622] border border-white/10 rounded-xl p-3.5 flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <ElementIcon element={rune.element} className="w-4 h-4" />
                            <span className="font-mono-tabular text-[11px] text-slate-400">
                              Tier {rune.tier}
                            </span>
                          </div>
                          <div className="font-display font-bold text-sm text-[#F2EDE4]">
                            {rune.name}
                          </div>
                          <p className="text-xs text-slate-300 mt-1 mb-3">{rune.description}</p>
                        </div>

                        {owned ? (
                          <button
                            type="button"
                            onClick={() => onToggleEquipRune(rune.id)}
                            className={`w-full py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                              equipped
                                ? 'bg-[#38BDF8] text-[#090B10]'
                                : 'bg-[#1B2233] hover:bg-[#252E44] text-[#F2EDE4]'
                            }`}
                          >
                            {equipped ? 'Equipped (Unequip)' : 'Socket Rune'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => onCraftRune(rune.id)}
                            className="w-full py-2 rounded-lg bg-[#182032] hover:bg-[#232F4A] disabled:opacity-45 border border-[#F59E0B]/35 text-xs font-semibold text-[#FDE68A] cursor-pointer disabled:cursor-not-allowed"
                          >
                            Forge ({rune.craftCostShards} Shards · {rune.craftCostGold}g)
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Unlockable Relics Vault */}
              <section>
                <h3 className="font-display text-lg font-bold text-[#F2EDE4] mb-3">
                  Relic Pool Unlocks ({RELIC_DEFINITIONS.length} Total Relics)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {RELIC_DEFINITIONS.filter((r) => r.unlockCostShards > 0).map((relic) => {
                    const unlocked = save.unlockedRelicIds.includes(relic.id);
                    const canAfford = save.shards >= relic.unlockCostShards;
                    return (
                      <div
                        key={relic.id}
                        className="bg-[#121622] border border-white/10 rounded-xl p-3.5 flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="font-semibold" style={{ color: relic.color }}>
                              {relic.name}
                            </span>
                            <span className="uppercase font-mono-tabular text-[10px] text-slate-400">
                              {relic.rarity}
                            </span>
                          </div>
                          <p className="text-xs text-slate-300 mb-2">{relic.description}</p>
                          {relic.tradeoffText && (
                            <p className="text-[11px] text-[#FDA4AF] mb-2">{relic.tradeoffText}</p>
                          )}
                        </div>
                        {unlocked ? (
                          <div className="text-xs text-[#10B981] font-semibold flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" />
                            In Drop Pool
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => onUnlockRelic(relic.id)}
                            className="w-full py-1.5 rounded bg-[#182032] hover:bg-[#232F4A] disabled:opacity-45 border border-[#38BDF8]/35 text-xs font-semibold text-[#E0F2FE] cursor-pointer disabled:cursor-not-allowed"
                          >
                            Unlock ({relic.unlockCostShards} Shards)
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Elemental Reaction Matrix */}
              <section>
                <h3 className="font-display text-lg font-bold text-[#F2EDE4] mb-3">
                  Elemental Reaction Matrix (10 Combos)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {ELEMENTAL_REACTIONS.map((rx) => (
                    <div
                      key={rx.id}
                      className="bg-[#121622] border border-white/10 rounded-xl p-3.5 flex items-start gap-3"
                    >
                      <div className="flex items-center gap-1 shrink-0 pt-0.5">
                        <ElementIcon element={rx.elements[0]} className="w-4 h-4" />
                        <span className="text-xs text-slate-500">+</span>
                        <ElementIcon element={rx.elements[1]} className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="font-display font-bold text-sm" style={{ color: rx.color }}>
                          {rx.name}
                        </div>
                        <p className="text-xs text-slate-300 mt-0.5">{rx.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 4: CODEX, BOUNTIES, EVOLUTIONS & ACHIEVEMENTS               */}
          {/* =============================================================== */}
          {tab === 'codex' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: 'bounties' as const, label: 'Daily Bounties' },
                  { id: 'achievements' as const, label: `Achievements (${save.claimedAchievementIds.length}/${ACHIEVEMENT_DEFINITIONS.length})` },
                  { id: 'evolutions' as const, label: `Weapon Evolutions (${EVOLVED_WEAPONS.length})` },
                  { id: 'bestiary' as const, label: `Bestiary (${ENEMY_ARCHETYPES.length})` },
                ].map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setCodexSubTab(sub.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                      codexSubTab === sub.id
                        ? 'bg-[#F59E0B] text-[#090B10]'
                        : 'bg-[#161B28] text-slate-300 hover:text-white'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>

              {codexSubTab === 'bounties' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {dailyBounties.map((b) => {
                    const prog = Math.min(b.targetCount, save.dailyBountyProgress[b.id] ?? 0);
                    const claimed = save.dailyBountyClaimedIds.includes(b.id);
                    const complete = prog >= b.targetCount;
                    return (
                      <div
                        key={b.id}
                        className="bg-[#121622] border border-white/10 rounded-xl p-4 flex flex-col justify-between"
                      >
                        <div>
                          <div className="text-xs font-mono-tabular text-[#38BDF8] mb-1">
                            Daily Contract · {prog} / {b.targetCount}
                          </div>
                          <h4 className="font-display font-bold text-base text-[#F2EDE4]">
                            {b.title}
                          </h4>
                          <p className="text-xs text-slate-300 mt-1 mb-3">{b.description}</p>
                          <div className="h-1.5 w-full bg-[#090B10] rounded overflow-hidden mb-3">
                            <div
                              className="h-full bg-[#38BDF8]"
                              style={{ width: `${Math.round((prog / b.targetCount) * 100)}%` }}
                            />
                          </div>
                        </div>

                        {claimed ? (
                          <span className="text-xs font-semibold text-[#10B981]">Claimed</span>
                        ) : (
                          <button
                            type="button"
                            disabled={!complete}
                            onClick={() => onClaimBounty(b.id)}
                            className="w-full py-2 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] disabled:bg-[#1B2233] disabled:text-slate-500 text-[#090B10] text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
                          >
                            {complete
                              ? `Claim (+${b.rewardShards} Shards, +${b.rewardGold}g)`
                              : `Reward: ${b.rewardShards} Shards · ${b.rewardGold}g`}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {codexSubTab === 'achievements' && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {ACHIEVEMENT_DEFINITIONS.map((ach) => {
                    const cur = getAchievementCurrentValue(save, ach.statKey);
                    const claimed = save.claimedAchievementIds.includes(ach.id);
                    const ready = cur >= ach.targetValue && !claimed;
                    return (
                      <div
                        key={ach.id}
                        className="bg-[#121622] border border-white/10 rounded-xl p-3.5 flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="font-semibold text-[#F2EDE4]">{ach.name}</span>
                            <span className="font-mono-tabular text-slate-400">
                              {Math.min(cur, ach.targetValue).toLocaleString()}/{ach.targetValue.toLocaleString()}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 mb-2.5">{ach.description}</p>
                        </div>

                        {claimed ? (
                          <span className="text-xs text-[#10B981] font-semibold">Completed</span>
                        ) : (
                          <button
                            type="button"
                            disabled={!ready}
                            onClick={() => onClaimAchievement(ach.id)}
                            className="w-full py-1.5 rounded bg-[#F59E0B] hover:bg-[#FBBF24] disabled:bg-[#1B2233] disabled:text-slate-500 text-[#090B10] text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
                          >
                            {ready
                              ? `Claim +${ach.rewardShards} Shards`
                              : `${ach.rewardShards} Shards · ${ach.rewardGold}g`}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {codexSubTab === 'evolutions' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {EVOLVED_WEAPONS.map((evo) => {
                    const base = evo.evolvesFrom ? WEAPON_MAP[evo.evolvesFrom] : undefined;
                    const passive = evo.catalystPassiveId ? PASSIVE_MAP[evo.catalystPassiveId] : undefined;
                    const discovered = save.discoveredEvolutionIds.includes(evo.id);
                    return (
                      <div
                        key={evo.id}
                        className="bg-[#121622] border border-white/10 rounded-xl p-4"
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <div className="flex items-center gap-2">
                            <ElementIcon element={evo.element} className="w-5 h-5" />
                            <h4 className="font-display font-bold text-base text-[#F59E0B]">
                              {evo.name}
                            </h4>
                          </div>
                          <span className="text-xs font-mono-tabular text-slate-400">
                            {discovered ? 'Forged' : 'Undiscovered'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 mb-2">{evo.description}</p>
                        <div className="text-xs text-[#38BDF8] font-medium mb-1">
                          Recipe: {base?.name} (Lv.8) + {passive?.name}
                        </div>
                        <div className="text-[11px] text-slate-400 italic">
                          {evo.mythologyOrigin}
                        </div>
                      </div>
                    );
                  })}

                  <div className="md:col-span-2 pt-2">
                    <h4 className="font-display font-bold text-base text-[#F2EDE4] mb-2">
                      Full Arsenal ({BASE_WEAPONS.length} Base Weapons)
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {BASE_WEAPONS.map((w) => (
                        <div key={w.id} className="bg-[#121622] border border-white/10 rounded-lg p-3 text-xs">
                          <div className="flex items-center gap-2 font-semibold text-[#F2EDE4]">
                            <ElementIcon element={w.element} className="w-4 h-4" />
                            <span>{w.name}</span>
                          </div>
                          <p className="text-slate-400 mt-1">{w.description}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {codexSubTab === 'bestiary' && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {ENEMY_ARCHETYPES.map((enemy) => {
                    const kills = save.discoveredEnemyIds[enemy.id] ?? 0;
                    return (
                      <div key={enemy.id} className="bg-[#121622] border border-white/10 rounded-xl p-3.5">
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-display font-bold text-sm text-[#F2EDE4]">
                            {enemy.name}
                          </span>
                          <span className="font-mono-tabular text-xs text-slate-400">
                            {kills.toLocaleString()} slain
                          </span>
                        </div>
                        <div className="text-[11px] text-[#F59E0B] uppercase tracking-wider mb-1">
                          {enemy.policy} · {enemy.element}
                        </div>
                        <p className="text-xs text-slate-300">{enemy.lore}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
