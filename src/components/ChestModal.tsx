import React, { useEffect, useState } from 'react';
import { Sparkles, Check } from 'lucide-react';
import type { ChestRollResult } from '../game/types';
import { AetherShardIcon, GoldCoinIcon } from './CustomIcons';

interface ChestModalProps {
  roll: ChestRollResult;
  onPlayTick: (step: number) => void;
  onPlayJackpot: (isMythic: boolean) => void;
  onClose: () => void;
}

export const ChestModal: React.FC<ChestModalProps> = ({
  roll,
  onPlayTick,
  onPlayJackpot,
  onClose,
}) => {
  const [revealedCount, setRevealedCount] = useState(0);
  const allRevealed = revealedCount >= roll.items.length;

  useEffect(() => {
    setRevealedCount(0);
    let step = 0;
    const total = roll.items.length;
    const interval = window.setInterval(() => {
      step++;
      if (step <= total) {
        onPlayTick(step);
        setRevealedCount(step);
      } else {
        window.clearInterval(interval);
        onPlayJackpot(roll.tier === 'mythic_penta' || roll.items.some((i) => i.isEvolution));
      }
    }, 340);

    return () => window.clearInterval(interval);
  }, [roll, onPlayTick, onPlayJackpot]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.code === 'Space' || e.code === 'Enter') && allRevealed) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [allRevealed, onClose]);

  const tierTitle =
    roll.tier === 'mythic_penta'
      ? 'Mythic Penta-Vault Chest'
      : roll.tier === 'gold'
      ? 'Gilded Tri-Relic Chest'
      : 'Obsidian Relic Chest';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#07090E]/86 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={tierTitle}
    >
      <div className="w-full max-w-2xl bg-[#111520] border border-[#F59E0B]/55 rounded-xl p-6 md:p-7 shadow-2xl text-center">
        <p className="text-xs uppercase tracking-widest text-[#F59E0B] font-semibold mb-1">
          Aether Vault Opened
        </p>
        <h2 className="font-display text-2xl md:text-3xl font-bold text-[#F2EDE4] mb-4">
          {tierTitle}
        </h2>

        {/* Bonus Currency Strip */}
        <div className="flex items-center justify-center gap-6 text-sm font-mono-tabular mb-6">
          <div className="flex items-center gap-1.5 text-[#FACC15]">
            <GoldCoinIcon className="w-4 h-4" />
            <span>+{roll.goldBonus} Gold</span>
          </div>
          <span className="text-slate-600" aria-hidden="true">
            ·
          </span>
          <div className="flex items-center gap-1.5 text-[#38BDF8]">
            <AetherShardIcon className="w-4 h-4" />
            <span>+{roll.shardBonus} Shards</span>
          </div>
        </div>

        {/* Reward Slots */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 mb-6">
          {roll.items.map((item, idx) => {
            const unlocked = idx < revealedCount;
            return (
              <div
                key={`${item.id}-${idx}`}
                className={`rounded-lg border p-3.5 text-left transition-all duration-200 ${
                  unlocked
                    ? 'bg-[#171C2A] opacity-100 scale-100'
                    : 'bg-[#0D1017] opacity-40 scale-95 border-white/10'
                }`}
                style={
                  unlocked
                    ? { borderColor: item.isEvolution ? '#F59E0B' : `${item.color}88` }
                    : undefined
                }
              >
                <div className="flex items-center justify-between text-[11px] font-mono-tabular mb-1.5">
                  <span style={{ color: unlocked ? item.color : '#64748B' }}>
                    {unlocked ? item.amountText : 'FORGING...'}
                  </span>
                  {unlocked && item.isEvolution && <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" />}
                </div>
                <div className="font-display font-bold text-sm text-[#F2EDE4] truncate">
                  {unlocked ? item.name : '???'}
                </div>
                <div className="text-xs text-slate-400 truncate mt-0.5">
                  {unlocked ? item.subtitle : 'Awaiting vault reveal'}
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            if (!allRevealed) {
              setRevealedCount(roll.items.length);
            } else {
              onClose();
            }
          }}
          className="px-7 py-3 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#090B10] font-display font-bold text-sm tracking-wider inline-flex items-center gap-2 cursor-pointer"
        >
          <Check className="w-4 h-4" />
          {allRevealed ? 'Claim Rewards' : 'Reveal All'}
        </button>
      </div>
    </div>
  );
};
