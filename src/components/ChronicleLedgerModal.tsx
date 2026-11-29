import React, { useState } from 'react';
import { History, Skull, Sparkles, Trophy, X } from 'lucide-react';
import { BIOME_DEFINITIONS, BIOME_MAP } from '../game/data/biomes';
import type { PersistentSaveState, RunSummarySnapshot } from '../game/types';
import { AetherShardIcon, ElementIcon, GoldCoinIcon } from './CustomIcons';

interface ChronicleLedgerModalProps {
  save: PersistentSaveState;
  onClose: () => void;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const ChronicleLedgerModal: React.FC<ChronicleLedgerModalProps> = ({
  save,
  onClose,
}) => {
  const [selectedRunIdx, setSelectedRunIdx] = useState(0);
  const selectedRun: RunSummarySnapshot | undefined = save.recentRuns[selectedRunIdx];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#07090E]/92 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Chronicle Ledger & Expedition Analytics"
    >
      <div className="w-full max-w-5xl max-h-[88vh] bg-[#0F131D] border border-[#F59E0B]/35 rounded-xl overflow-hidden flex flex-col shadow-2xl">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-[#0B0E16]">
          <div className="flex items-center gap-3">
            <History className="w-5 h-5 text-[#F59E0B]" />
            <div>
              <h2 className="font-display text-xl font-bold text-[#F2EDE4]">
                Chronicle Ledger &amp; Run Analytics
              </h2>
              <p className="text-xs text-slate-400">
                Lifetime Vanguard telemetry, biome records, and recent build DPS breakdowns
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close Chronicle Ledger"
            onClick={onClose}
            className="w-9 h-9 rounded-lg bg-[#161B28] hover:bg-[#1E2638] border border-white/10 text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto forge-scroll p-6 space-y-6">
          {/* Lifetime KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            <div className="bg-[#131825] border border-white/10 rounded-lg p-3">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Expeditions</div>
              <div className="font-mono-tabular text-xl font-bold text-[#F2EDE4] mt-0.5">
                {save.stats.totalRuns}
              </div>
              <div className="text-[11px] text-[#10B981]">
                {save.stats.totalWins} Victories
              </div>
            </div>
            <div className="bg-[#131825] border border-white/10 rounded-lg p-3">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Total Slain</div>
              <div className="font-mono-tabular text-xl font-bold text-[#F2EDE4] mt-0.5">
                {save.stats.totalKills.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-400">
                {save.stats.elitesSlain} Elites
              </div>
            </div>
            <div className="bg-[#131825] border border-white/10 rounded-lg p-3">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Bosses</div>
              <div className="font-mono-tabular text-xl font-bold text-[#F43F5E] mt-0.5">
                {save.stats.bossesDefeated}
              </div>
              <div className="text-[11px] text-slate-400">Wardens Felled</div>
            </div>
            <div className="bg-[#131825] border border-white/10 rounded-lg p-3">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Evolutions</div>
              <div className="font-mono-tabular text-xl font-bold text-[#F59E0B] mt-0.5">
                {save.stats.evolutionsForged}
              </div>
              <div className="text-[11px] text-slate-400">
                {save.discoveredEvolutionIds.length}/12 Discovered
              </div>
            </div>
            <div className="bg-[#131825] border border-white/10 rounded-lg p-3">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Reactions</div>
              <div className="font-mono-tabular text-xl font-bold text-[#38BDF8] mt-0.5">
                {save.stats.reactionsTriggered.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-400">
                Max Combo {save.stats.highestFever}
              </div>
            </div>
            <div className="bg-[#131825] border border-white/10 rounded-lg p-3">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Best Score</div>
              <div className="font-mono-tabular text-xl font-bold text-[#FACC15] mt-0.5">
                {save.stats.highestScore.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-400">
                Peak Lv.{save.stats.highestLevel}
              </div>
            </div>
          </div>

          {/* Realm High-Water Records */}
          <section>
            <h3 className="font-display text-base font-bold text-[#F2EDE4] mb-3">
              Realm Clear Records
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {BIOME_DEFINITIONS.map((biome) => {
                const record = save.bestRunByBiome[biome.id];
                const cleared = save.clearedBiomeIds.includes(biome.id);
                return (
                  <div
                    key={biome.id}
                    className="bg-[#131825] border border-white/10 rounded-lg p-3"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-display text-xs font-bold text-[#F2EDE4] truncate">
                        {biome.name}
                      </span>
                      {cleared && <Trophy className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />}
                    </div>
                    {record ? (
                      <div className="space-y-0.5 text-xs font-mono-tabular">
                        <div className="text-[#F59E0B] font-bold">
                          Rank {record.rank} · T{record.torment}
                        </div>
                        <div className="text-slate-300">
                          {record.score.toLocaleString()} pts
                        </div>
                        <div className="text-slate-500">{formatDuration(record.time)}</div>
                      </div>
                    ) : (
                      <div className="text-xs text-slate-500 mt-1">No record yet</div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Recent Expeditions & Detailed DPS Breakdown */}
          <section>
            <h3 className="font-display text-base font-bold text-[#F2EDE4] mb-3">
              Recent Expeditions ({save.recentRuns.length} / 12)
            </h3>

            {save.recentRuns.length === 0 ? (
              <div className="bg-[#131825] border border-white/10 rounded-xl p-8 text-center text-sm text-slate-400">
                Complete your first expedition into the Abyss to record build telemetry and weapon DPS charts here.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-5 space-y-2 max-h-80 overflow-y-auto forge-scroll pr-1">
                  {save.recentRuns.map((run, idx) => {
                    const active = idx === selectedRunIdx;
                    return (
                      <button
                        key={`${run.biomeId}-${run.durationSeconds}-${idx}`}
                        type="button"
                        onClick={() => setSelectedRunIdx(idx)}
                        className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1A2133] border-[#F59E0B]/70'
                            : 'bg-[#121622] border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-display font-bold text-[#F2EDE4] flex items-center gap-1.5">
                            {run.victory ? (
                              <Trophy className="w-3.5 h-3.5 text-[#F59E0B]" />
                            ) : (
                              <Skull className="w-3.5 h-3.5 text-[#F43F5E]" />
                            )}
                            {run.heroName} · {BIOME_MAP[run.biomeId]?.name ?? run.biomeName}
                          </span>
                          <span className="font-mono-tabular font-bold text-[#F59E0B]">
                            {run.masteryRank}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-400">
                          <span>
                            {formatDuration(run.durationSeconds)} · Lv.{run.levelReached} · {run.kills} kills
                          </span>
                          <span>{run.score.toLocaleString()} pts</span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {selectedRun && (
                  <div className="lg:col-span-7 bg-[#121622] border border-white/10 rounded-xl p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                      <div>
                        <div className="text-xs uppercase tracking-wider text-slate-400">
                          {selectedRun.victory ? 'Conquered' : 'Fallen'} · Torment {selectedRun.tormentLevel}
                          {selectedRun.isDailyRun ? ' · Daily Crucible' : ''}
                        </div>
                        <h4 className="font-display text-lg font-bold text-[#F2EDE4]">
                          {selectedRun.heroName} in {selectedRun.biomeName}
                        </h4>
                      </div>
                      <div className="flex items-center gap-4 font-mono-tabular text-xs">
                        <span className="flex items-center gap-1 text-[#FACC15]">
                          <GoldCoinIcon className="w-3.5 h-3.5" />+{selectedRun.goldEarned}
                        </span>
                        <span className="flex items-center gap-1 text-[#38BDF8]">
                          <AetherShardIcon className="w-3.5 h-3.5" />+{selectedRun.shardsEarned}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs font-mono-tabular">
                      <div className="bg-[#0B0D14] rounded p-2.5">
                        <div className="text-slate-500 text-[10px] uppercase">Damage Dealt</div>
                        <div className="text-[#F2EDE4] font-bold mt-0.5">
                          {selectedRun.damageDealt.toLocaleString()}
                        </div>
                      </div>
                      <div className="bg-[#0B0D14] rounded p-2.5">
                        <div className="text-slate-500 text-[10px] uppercase">Reactions</div>
                        <div className="text-[#38BDF8] font-bold mt-0.5 flex items-center gap-1">
                          <Sparkles className="w-3 h-3" />
                          {selectedRun.reactionsTriggered}
                        </div>
                      </div>
                      <div className="bg-[#0B0D14] rounded p-2.5">
                        <div className="text-slate-500 text-[10px] uppercase">Max Combo</div>
                        <div className="text-[#F59E0B] font-bold mt-0.5">
                          {selectedRun.maxCombo}
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-semibold text-slate-300 mb-2">
                        Weapon Arsenal DPS Breakdown
                      </div>
                      <div className="space-y-2">
                        {selectedRun.weaponBreakdown.map((w) => (
                          <div key={w.weaponId} className="text-xs">
                            <div className="flex items-center justify-between mb-1">
                              <span className="flex items-center gap-1.5 text-[#F2EDE4] font-medium">
                                <ElementIcon element={w.element} className="w-3.5 h-3.5" />
                                {w.name}
                                <span className="text-slate-500 font-mono-tabular">
                                  ({w.isEvolution ? 'MYTHIC' : `Lv.${w.level}`})
                                </span>
                              </span>
                              <span className="font-mono-tabular text-slate-300">
                                {w.dps.toLocaleString()} DPS · {w.sharePercent}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full bg-[#090B10] rounded overflow-hidden">
                              <div
                                className="h-full"
                                style={{
                                  width: `${Math.max(4, w.sharePercent)}%`,
                                  backgroundColor: w.color,
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
