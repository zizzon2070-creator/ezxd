import React from 'react';
import { RotateCcw, Shield, Trophy, Skull } from 'lucide-react';
import type { RunSummarySnapshot } from '../game/types';
import { AetherShardIcon, GoldCoinIcon } from './CustomIcons';

interface GameOverModalProps {
  summary: RunSummarySnapshot;
  onPlayAgain: () => void;
  onOpenSanctuary: () => void;
  onReturnToTitle: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  summary,
  onPlayAgain,
  onOpenSanctuary,
  onReturnToTitle,
}) => {
  const mins = Math.floor(summary.durationSeconds / 60);
  const secs = Math.floor(summary.durationSeconds % 60);
  const timeFormatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#07090E]/88 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={summary.victory ? 'Realm Cleared' : 'Expedition Fallen'}
    >
      <div className="w-full max-w-2xl bg-[#111520] border border-white/15 rounded-xl p-6 md:p-7 shadow-2xl max-h-[90vh] overflow-y-auto forge-scroll">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2 text-xs uppercase tracking-widest font-semibold mb-1">
              {summary.victory ? (
                <span className="text-[#F59E0B] flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5" />
                  Realm Conquered
                </span>
              ) : (
                <span className="text-[#F43F5E] flex items-center gap-1.5">
                  <Skull className="w-3.5 h-3.5" />
                  Vanguard Fallen
                </span>
              )}
            </div>
            <h2 className="font-display text-2xl md:text-3xl font-bold text-[#F2EDE4]">
              {summary.victory ? 'Abyssal Victory' : 'Expedition Ended'}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {summary.heroName} · {summary.biomeName} · Torment {summary.tormentLevel}
            </p>
          </div>

          <div className="text-right">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">Rank</div>
            <div
              className="font-display text-4xl font-extrabold"
              style={{ color: summary.victory ? '#F59E0B' : '#94A3B8' }}
            >
              {summary.masteryRank}
            </div>
          </div>
        </div>

        {/* Key Stat Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-5">
          <div className="bg-[#161B28] border border-white/10 rounded-lg p-3">
            <div className="text-[11px] text-slate-400 uppercase">Time</div>
            <div className="font-mono-tabular text-lg font-bold text-[#F2EDE4] mt-0.5">
              {timeFormatted}
            </div>
          </div>
          <div className="bg-[#161B28] border border-white/10 rounded-lg p-3">
            <div className="text-[11px] text-slate-400 uppercase">Kills / Combo</div>
            <div className="font-mono-tabular text-lg font-bold text-[#F2EDE4] mt-0.5">
              {summary.kills} / {summary.maxCombo}
            </div>
          </div>
          <div className="bg-[#161B28] border border-white/10 rounded-lg p-3">
            <div className="text-[11px] text-slate-400 uppercase">Gold Earned</div>
            <div className="font-mono-tabular text-lg font-bold text-[#FACC15] flex items-center gap-1.5 mt-0.5">
              <GoldCoinIcon className="w-4 h-4" />
              +{summary.goldEarned}
            </div>
          </div>
          <div className="bg-[#161B28] border border-white/10 rounded-lg p-3">
            <div className="text-[11px] text-slate-400 uppercase">Aether Shards</div>
            <div className="font-mono-tabular text-lg font-bold text-[#38BDF8] flex items-center gap-1.5 mt-0.5">
              <AetherShardIcon className="w-4 h-4" />
              +{summary.shardsEarned}
            </div>
          </div>
        </div>

        {/* Progress / Mastery Details */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300 mb-5 font-mono-tabular">
          <span>Score {summary.score.toLocaleString()}</span>
          <span className="text-slate-600" aria-hidden="true">
            ·
          </span>
          <span>Level {summary.levelReached}</span>
          <span className="text-slate-600" aria-hidden="true">
            ·
          </span>
          <span>Reactions {summary.reactionsTriggered}</span>
          <span className="text-slate-600" aria-hidden="true">
            ·
          </span>
          <span>Evolutions {summary.evolutionsForged}</span>
          {!summary.victory && summary.bossHpRemainingPercent < 100 && (
            <>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="text-[#FDA4AF]">Boss HP Left {summary.bossHpRemainingPercent}%</span>
            </>
          )}
        </div>

        {/* Weapon Breakdown */}
        <div className="space-y-1.5 mb-6">
          {summary.weaponBreakdown.slice(0, 5).map((w) => (
            <div key={w.weaponId} className="flex items-center justify-between text-xs bg-[#161B28] px-3 py-2 rounded border border-white/5">
              <span className="font-medium text-[#F2EDE4]">
                {w.name} {w.isEvolution ? '(Mythic)' : `Lv.${w.level}`}
              </span>
              <span className="font-mono-tabular text-slate-300">
                {w.totalDamage.toLocaleString()} dmg ({w.sharePercent}%)
              </span>
            </div>
          ))}
        </div>

        {/* Primary Action CTAs */}
        <div className="flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={onReturnToTitle}
            className="px-4 py-2.5 rounded-lg bg-[#161B28] hover:bg-[#1E2538] border border-white/15 text-xs font-semibold text-slate-300 cursor-pointer"
          >
            Title Screen
          </button>
          <button
            type="button"
            onClick={onOpenSanctuary}
            className="px-5 py-2.5 rounded-lg bg-[#182032] hover:bg-[#222D45] border border-[#38BDF8]/40 text-xs font-semibold text-[#E0F2FE] flex items-center gap-1.5 cursor-pointer"
          >
            <Shield className="w-3.5 h-3.5 text-[#38BDF8]" />
            Upgrade in Sanctuary
          </button>
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="px-6 py-2.5 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#090B10] font-display font-bold text-sm flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Play Again
          </button>
        </div>
      </div>
    </div>
  );
};
