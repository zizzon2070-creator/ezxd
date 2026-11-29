import React from 'react';
import { Play, RotateCcw, Home, Sparkles, Volume2, VolumeX, Crosshair } from 'lucide-react';
import { RELIC_MAP } from '../game/data/passives_relics';
import type { HudSnapshot, PersistentSettings } from '../game/types';

interface PauseModalProps {
  hud: HudSnapshot;
  settings: PersistentSettings;
  onResume: () => void;
  onRestart: () => void;
  onAbandonToTitle: () => void;
  onOpenOracle: () => void;
  onUpdateSettings: (patch: Partial<PersistentSettings>) => void;
  onToggleAutoAim: () => void;
  onToggleMute: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  hud,
  settings,
  onResume,
  onRestart,
  onAbandonToTitle,
  onOpenOracle,
  onUpdateSettings,
  onToggleAutoAim,
  onToggleMute,
}) => {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#07090E]/82 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Expedition Paused"
    >
      <div className="w-full max-w-3xl bg-[#111520] border border-white/15 rounded-xl p-6 md:p-7 shadow-2xl max-h-[90vh] overflow-y-auto forge-scroll">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <p className="text-xs uppercase tracking-widest text-[#F59E0B] font-semibold">
              Expedition Paused
            </p>
            <h2 className="font-display text-2xl font-bold text-[#F2EDE4]">
              Tactical Arsenal &amp; Settings
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenOracle}
              className="px-4 py-2.5 rounded-lg bg-[#182032] hover:bg-[#222D45] border border-[#38BDF8]/40 text-xs font-semibold text-[#E0F2FE] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" />
              Ask Oracle
            </button>
            <button
              type="button"
              onClick={onResume}
              className="px-5 py-2.5 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#090B10] font-display font-bold text-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4" />
              Resume
            </button>
          </div>
        </div>

        {/* Live Weapon DPS Inspector */}
        <div className="mt-5">
          <h3 className="text-xs uppercase tracking-wider text-slate-400 font-semibold mb-2.5">
            Live Weapon Damage Breakdown
          </h3>
          <div className="space-y-2">
            {hud.weaponDpsList.map((entry) => (
              <div key={entry.weaponId} className="bg-[#161B28] border border-white/10 rounded-lg px-3.5 py-2">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-semibold text-[#F2EDE4]">
                    {entry.name}{' '}
                    <span className="text-slate-400 font-mono-tabular">
                      {entry.isEvolution ? 'MYTHIC' : `Lv.${entry.level}`}
                    </span>
                  </span>
                  <span className="font-mono-tabular text-slate-300">
                    {entry.totalDamage.toLocaleString()} dmg · {entry.dps}/s ({entry.sharePercent}%)
                  </span>
                </div>
                <div className="h-1.5 w-full bg-[#0B0D12] rounded overflow-hidden">
                  <div
                    className="h-full"
                    style={{ width: `${Math.max(3, entry.sharePercent)}%`, backgroundColor: entry.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Active Relics Summary */}
        {hud.relics.length > 0 && (
          <div className="mt-5">
            <h3 className="text-xs uppercase tracking-wider text-slate-400 font-semibold mb-2">
              Active Relics ({hud.relics.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {hud.relics.map((r) => {
                const def = RELIC_MAP[r.definitionId];
                if (!def) return null;
                return (
                  <div
                    key={r.definitionId}
                    className="bg-[#161B28] border border-white/10 rounded-lg px-3 py-2 text-xs"
                  >
                    <div className="font-semibold" style={{ color: def.color }}>
                      {def.name}
                    </div>
                    <div className="text-slate-400 mt-0.5">{def.description}</div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Quick Settings */}
        <div className="mt-5 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleMute}
              className="px-3 py-2 rounded-lg bg-[#161B28] border border-white/15 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              {hud.muted ? <VolumeX className="w-3.5 h-3.5 text-[#F43F5E]" /> : <Volume2 className="w-3.5 h-3.5 text-[#38BDF8]" />}
              {hud.muted ? 'Audio Muted' : 'Audio Active'}
            </button>

            <button
              type="button"
              onClick={onToggleAutoAim}
              className="px-3 py-2 rounded-lg bg-[#161B28] border border-white/15 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Crosshair className="w-3.5 h-3.5 text-[#F59E0B]" />
              {hud.autoAim ? 'Auto-Aim On' : 'Cursor Aim'}
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  showDamageNumbers: !settings.showDamageNumbers,
                })
              }
              className="px-3 py-2 rounded-lg bg-[#161B28] border border-white/15 text-xs text-slate-200 cursor-pointer"
            >
              Damage Popups: {settings.showDamageNumbers ? 'On' : 'Off'}
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onRestart}
              className="px-4 py-2 rounded-lg bg-[#181D2B] hover:bg-[#22293D] border border-white/15 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restart
            </button>
            <button
              type="button"
              onClick={onAbandonToTitle}
              className="px-4 py-2 rounded-lg bg-[#1F1218] hover:bg-[#2D1822] border border-[#E11D48]/35 text-xs font-semibold text-[#FDA4AF] flex items-center gap-1.5 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              Return to Title
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
