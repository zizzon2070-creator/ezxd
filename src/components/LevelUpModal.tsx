import React, { useEffect } from 'react';
import { Ban, RefreshCw, SkipForward, Sparkles } from 'lucide-react';
import { getRarityColor } from '../game/rules';
import type { DraftOption } from '../game/types';
import { ElementIcon } from './CustomIcons';

interface LevelUpModalProps {
  level: number;
  options: DraftOption[];
  rerollsRemaining: number;
  banishesRemaining: number;
  onSelect: (option: DraftOption) => void;
  onReroll: () => void;
  onBanish: (option: DraftOption) => void;
  onSkip: () => void;
}

export const LevelUpModal: React.FC<LevelUpModalProps> = ({
  level,
  options,
  rerollsRemaining,
  banishesRemaining,
  onSelect,
  onReroll,
  onBanish,
  onSkip,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Digit1' && options[0]) {
        e.preventDefault();
        onSelect(options[0]);
      } else if (e.code === 'Digit2' && options[1]) {
        e.preventDefault();
        onSelect(options[1]);
      } else if (e.code === 'Digit3' && options[2]) {
        e.preventDefault();
        onSelect(options[2]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [options, onSelect]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#07090E]/82 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Level ${level} Upgrade Draft`}
    >
      <div className="w-full max-w-4xl bg-[#111520] border border-[#F59E0B]/40 rounded-xl p-6 md:p-7 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <p className="text-xs uppercase tracking-widest text-[#F59E0B] font-semibold">
              Astral Ascension · Level {level}
            </p>
            <h2 className="font-display text-2xl md:text-3xl font-bold text-[#F2EDE4] mt-0.5">
              Choose One Forge Upgrade
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={rerollsRemaining <= 0}
              onClick={onReroll}
              className="px-3.5 py-2 rounded-lg bg-[#1A2030] hover:bg-[#232B40] disabled:opacity-40 border border-white/15 text-xs font-medium text-[#E2E8F0] flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#38BDF8]" />
              Reroll ({rerollsRemaining})
            </button>

            <button
              type="button"
              onClick={onSkip}
              className="px-3.5 py-2 rounded-lg bg-[#1A2030] hover:bg-[#232B40] border border-white/15 text-xs font-medium text-slate-300 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <SkipForward className="w-3.5 h-3.5" />
              Skip (+15 HP, +20g)
            </button>
          </div>
        </div>

        {/* 3 Upgrade Choice Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {options.map((opt, idx) => {
            const rarityColor = getRarityColor(opt.rarity);
            return (
              <div
                key={opt.uid}
                className="flex flex-col justify-between bg-[#161B28] border rounded-xl p-4 transition-transform duration-150 hover:-translate-y-0.5"
                style={{ borderColor: opt.isEvolution ? '#F59E0B' : `${rarityColor}55` }}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div
                      className="w-10 h-10 rounded-lg bg-[#0D1017] border flex items-center justify-center shrink-0"
                      style={{ borderColor: `${opt.color}66` }}
                    >
                      <ElementIcon element={opt.element} className="w-5 h-5" />
                    </div>
                    <div className="text-right text-xs font-mono-tabular">
                      <span className="font-semibold uppercase" style={{ color: rarityColor }}>
                        {opt.isEvolution ? 'Evolution' : opt.rarity}
                      </span>
                      <div className="text-slate-400">
                        {opt.isNew
                          ? 'New'
                          : `Lv.${opt.currentLevel} -> Lv.${opt.nextLevel}`}
                      </div>
                    </div>
                  </div>

                  <h3 className="font-display text-lg font-bold text-[#F2EDE4] leading-snug">
                    {opt.name}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5 mb-2.5">
                    {opt.subtitle} · {opt.element}
                  </p>

                  <p className="text-sm text-[#CBD5E1] leading-relaxed mb-3">
                    {opt.description}
                  </p>

                  {opt.synergyHints.length > 0 && (
                    <div className="space-y-1 mb-3 pt-2 border-t border-white/10">
                      {opt.synergyHints.map((hint, hi) => (
                        <div key={hi} className="text-xs text-[#FDE68A] flex items-start gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#F59E0B]" />
                          <span>{hint}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => onSelect(opt)}
                    className="flex-1 py-2.5 px-4 rounded-lg font-semibold text-sm text-[#090B10] transition-colors cursor-pointer whitespace-nowrap"
                    style={{ backgroundColor: opt.isEvolution ? '#F59E0B' : opt.color }}
                  >
                    Select [{idx + 1}]
                  </button>

                  {banishesRemaining > 0 && opt.kind !== 'heal_gold' && (
                    <button
                      type="button"
                      title={`Banish ${opt.name} (${banishesRemaining} left)`}
                      aria-label={`Banish ${opt.name}`}
                      onClick={() => onBanish(opt)}
                      className="p-2.5 rounded-lg bg-[#0D1017] hover:bg-[#1E2433] border border-white/15 text-slate-400 hover:text-[#F43F5E] cursor-pointer"
                    >
                      <Ban className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
