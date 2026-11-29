import React from 'react';
import { Crosshair, Pause, RotateCcw, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { WEAPON_MAP } from '../game/data/weapons';
import { PASSIVE_MAP } from '../game/data/passives_relics';
import type { HudSnapshot } from '../game/types';
import {
  AetherShardIcon,
  GoldCoinIcon,
  SkullKillIcon,
  VitalityHeartIcon,
  WeaponSlotGlyph,
} from './CustomIcons';

interface GameHUDProps {
  hud: HudSnapshot;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onToggleAutoAim: () => void;
  onRestart: () => void;
  onTriggerDash: () => void;
  onTriggerSkill: () => void;
  onOpenOracleFromPause: () => void;
}

function formatTimeMMSS(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  onTogglePause,
  onToggleMute,
  onToggleAutoAim,
  onRestart,
  onTriggerDash,
  onTriggerSkill,
}) => {
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (hud.ghostHp / Math.max(1, hud.maxHp)) * 100));
  const xpPct = Math.max(0, Math.min(100, (hud.xp / Math.max(1, hud.xpToNext)) * 100));
  const bossPct = Math.max(0, Math.min(100, (hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100));

  return (
    <div className="fixed inset-0 pointer-events-none z-20 flex flex-col justify-between p-3 md:p-4">
      {/* TOP BAR: 3 COMPACT PERIMETER CLUSTERS (CENTER >=85% CLEAR) */}
      <div className="flex items-start justify-between gap-4">
        {/* TOP-LEFT: VITALITY, XP LEVEL & EQUIPPED ARSENAL SLOTS */}
        <div className="flex flex-col gap-2 w-64 md:w-72">
          {/* Health Bar with Delayed Ghost Drain */}
          <div className="bg-[#0B0D12]/88 border border-white/15 rounded-lg p-2 shadow-lg">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-1.5">
                <VitalityHeartIcon className="w-4 h-4" />
                <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                  Vitality
                </span>
              </div>
              <span className="font-mono-tabular text-sm font-bold text-[#F2EDE4] hud-stroke-sm">
                {Math.round(hud.hp)}/{Math.round(hud.maxHp)}
                {hud.shield > 0 && (
                  <span className="text-[#38BDF8] ml-1.5">+{Math.round(hud.shield)}</span>
                )}
              </span>
            </div>

            <div className="relative h-2.5 w-full bg-[#1B1F2A] rounded overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-[#FCA5A5]/65 transition-transform duration-150"
                style={{ width: `${ghostPct}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 bg-[#E11D48]"
                style={{ width: `${hpPct}%` }}
              />
            </div>

            {/* Level & XP Bar */}
            <div className="flex items-center justify-between mt-1.5 mb-0.5 text-[11px]">
              <span className="font-display font-bold text-[#F59E0B] tracking-wide">
                LV.{hud.level}
              </span>
              <span className="font-mono-tabular text-slate-400">
                {Math.round(xpPct)}% XP
              </span>
            </div>
            <div className="h-1.5 w-full bg-[#1B1F2A] rounded overflow-hidden">
              <div
                className="h-full bg-[#38BDF8]"
                style={{ width: `${xpPct}%` }}
              />
            </div>
          </div>

          {/* Active Weapon & Passive Miniature Slots (6 + 6) */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1">
              {Array.from({ length: 6 }).map((_, idx) => {
                const w = hud.weapons[idx];
                const def = w ? WEAPON_MAP[w.definitionId] : undefined;
                return (
                  <div
                    key={`wslot-${idx}`}
                    title={def ? `${def.name} (Lv.${w.level})` : 'Empty Weapon Slot'}
                    className="w-8 h-8 rounded bg-[#0B0D12]/88 border border-white/15 flex flex-col items-center justify-center relative"
                    style={
                      def
                        ? { borderColor: def.isEvolution ? '#F59E0B' : `${def.color}66` }
                        : undefined
                    }
                  >
                    {def && (
                      <>
                        <WeaponSlotGlyph
                          element={def.element}
                          isEvolution={def.isEvolution}
                          className="w-4 h-4"
                        />
                        <span className="font-mono-tabular text-[9px] leading-none text-slate-200 mt-0.5">
                          {def.isEvolution ? 'MAX' : w.level}
                        </span>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-1">
              {Array.from({ length: 6 }).map((_, idx) => {
                const p = hud.passives[idx];
                const def = p ? PASSIVE_MAP[p.definitionId] : undefined;
                return (
                  <div
                    key={`pslot-${idx}`}
                    title={def ? `${def.name} (Lv.${p.level})` : 'Empty Passive Slot'}
                    className="w-8 h-6 rounded bg-[#0B0D12]/80 border border-white/10 flex items-center justify-center gap-0.5"
                  >
                    {def && (
                      <>
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: def.color }}
                        />
                        <span className="font-mono-tabular text-[9px] text-slate-300">
                          {p.level}
                        </span>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent Elemental Reactions Feed (max 2 compact lines) */}
          {hud.activeReactionsRecent.length > 0 && (
            <div className="flex flex-col gap-0.5 mt-0.5">
              {hud.activeReactionsRecent.slice(0, 2).map((r, i) => (
                <div
                  key={`${r.name}-${i}`}
                  className="text-[11px] font-semibold hud-stroke-sm flex items-center gap-1"
                  style={{ color: r.color }}
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{r.name}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* TOP-CENTER: TIMER, FEVER METER & BOSS / EVENT BAR */}
        <div className="flex flex-col items-center gap-1.5 min-w-[200px]">
          <div className="font-mono-tabular text-2xl md:text-3xl font-bold text-[#F2EDE4] tracking-wider hud-stroke">
            {formatTimeMMSS(hud.elapsedSeconds)}
          </div>

          {/* Combo & Fever Overdrive Bar */}
          {(hud.comboCount >= 3 || hud.feverActive || hud.feverProgress > 5) && (
            <div className="flex items-center gap-2 bg-[#0B0D12]/88 border border-[#F59E0B]/35 rounded px-2.5 py-1">
              <span className="font-mono-tabular text-xs font-bold text-[#F59E0B]">
                {hud.feverActive
                  ? `OVERDRIVE ${hud.feverRemaining.toFixed(1)}s`
                  : `${hud.comboCount} COMBO`}
              </span>
              <div className="w-20 h-1.5 bg-[#1B1F2A] rounded overflow-hidden">
                <div
                  className="h-full"
                  style={{
                    width: `${Math.round(hud.feverProgress)}%`,
                    backgroundColor: hud.feverActive ? '#FDE047' : '#F59E0B',
                  }}
                />
              </div>
            </div>
          )}

          {/* Active Boss HP Banner */}
          {hud.bossActive && (
            <div className="w-72 md:w-96 bg-[#0B0D12]/90 border border-[#E11D48]/60 rounded-lg px-3 py-1.5 shadow-lg">
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-display font-bold text-[#FDA4AF] truncate">
                  {hud.bossName} · {hud.bossTitle}
                </span>
                <span className="font-mono-tabular text-[#F2EDE4] shrink-0 ml-2">
                  Phase {hud.bossPhase}
                </span>
              </div>
              <div className="h-2.5 w-full bg-[#1B1F2A] rounded overflow-hidden">
                <div
                  className="h-full bg-[#E11D48]"
                  style={{ width: `${bossPct}%` }}
                />
              </div>
            </div>
          )}

          {/* Active Arena Event Notice */}
          {!hud.bossActive && hud.activeEventLabel && (
            <div className="text-xs font-semibold text-[#FDE68A] bg-[#0B0D12]/85 border border-[#F59E0B]/40 rounded px-3 py-1">
              {hud.activeEventLabel}
            </div>
          )}
        </div>

        {/* TOP-RIGHT: KILLS, GOLD, SHARDS & UTILITY ICON BUTTONS */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.autoAim ? 'Auto-Aim On [F]' : 'Manual Aim [F]'}
              title={`Aim Mode [F]: ${hud.autoAim ? 'Auto-Aim' : 'Cursor Aim'}`}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleAutoAim();
              }}
              className={`w-9 h-9 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                hud.autoAim
                  ? 'bg-[#0B0D12]/90 border-[#38BDF8]/60 text-[#38BDF8]'
                  : 'bg-[#0B0D12]/90 border-white/15 text-slate-300'
              }`}
            >
              <Crosshair className="w-4 h-4" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.muted ? 'Unmute Audio [M]' : 'Mute Audio [M]'}
              title="Toggle Sound [M]"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-9 h-9 rounded-lg bg-[#0B0D12]/90 border border-white/15 text-slate-200 hover:border-[#F59E0B]/60 flex items-center justify-center cursor-pointer"
            >
              {hud.muted ? <VolumeX className="w-4 h-4 text-[#F43F5E]" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Restart Run [R]"
              title="Restart Run"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="w-9 h-9 rounded-lg bg-[#0B0D12]/90 border border-white/15 text-slate-200 hover:border-[#F59E0B]/60 flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause Game [P]"
              title="Pause [Esc / P]"
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              className="w-9 h-9 rounded-lg bg-[#0B0D12]/90 border border-[#F59E0B]/40 text-[#F59E0B] hover:bg-[#161B26] flex items-center justify-center cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-3 bg-[#0B0D12]/88 border border-white/15 rounded-lg px-3 py-1.5 font-mono-tabular text-xs">
            <div className="flex items-center gap-1.5 text-[#E2E8F0]">
              <SkullKillIcon className="w-3.5 h-3.5" />
              <span>{hud.kills}</span>
            </div>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <div className="flex items-center gap-1 text-[#FACC15]">
              <GoldCoinIcon className="w-3.5 h-3.5" />
              <span>{hud.gold}</span>
            </div>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <div className="flex items-center gap-1 text-[#38BDF8]">
              <AetherShardIcon className="w-3.5 h-3.5" />
              <span>{hud.shards}</span>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM BAR: COMPACT ABILITY SOCKETS + RADAR MINIMAP */}
      <div className="flex items-end justify-between gap-4">
        <div className="text-[11px] text-slate-400 hidden sm:block hud-stroke-sm">
          <span>Score </span>
          <span className="font-mono-tabular text-[#F2EDE4] font-semibold">
            {hud.score.toLocaleString()}
          </span>
          <span className="mx-2" aria-hidden="true">
            ·
          </span>
          <span>{hud.autoAim ? 'Auto-Aim' : 'Cursor Aim'}</span>
        </div>

        {/* Center-Bottom Dash & Signature Skill Cooldown Sockets */}
        <div className="flex items-center gap-2.5 pointer-events-auto mx-auto sm:mx-0">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onTriggerDash();
            }}
            className="relative overflow-hidden px-3.5 py-2 rounded-lg bg-[#0B0D12]/90 border border-white/20 hover:border-[#F59E0B]/60 text-left min-w-[116px] cursor-pointer"
          >
            {hud.dashCooldownRatio > 0 && (
              <div
                className="absolute inset-0 bg-[#090B10]/75 pointer-events-none"
                style={{ transform: `scaleY(${hud.dashCooldownRatio})`, transformOrigin: 'bottom' }}
              />
            )}
            <div className="relative flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono-tabular px-1 py-0.5 rounded bg-white/10 text-[#F59E0B]">
                SPACE
              </span>
              <span className="text-xs font-semibold text-[#F2EDE4] truncate">{hud.dashName}</span>
            </div>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onTriggerSkill();
            }}
            className="relative overflow-hidden px-3.5 py-2 rounded-lg bg-[#0B0D12]/90 border border-[#38BDF8]/35 hover:border-[#38BDF8] text-left min-w-[136px] cursor-pointer"
          >
            {hud.skillCooldownRatio > 0 && (
              <div
                className="absolute inset-0 bg-[#090B10]/75 pointer-events-none"
                style={{ transform: `scaleY(${hud.skillCooldownRatio})`, transformOrigin: 'bottom' }}
              />
            )}
            <div className="relative flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono-tabular px-1 py-0.5 rounded bg-[#38BDF8]/20 text-[#38BDF8]">
                Q
              </span>
              <span className="text-xs font-semibold text-[#F2EDE4] truncate">{hud.skillName}</span>
            </div>
          </button>
        </div>

        {/* Compact Radar Minimap (Bottom Right) */}
        <div className="hidden md:block w-24 h-24 rounded-full bg-[#0B0D12]/88 border border-white/15 relative overflow-hidden">
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-2 h-2 rounded-full bg-[#F2EDE4]" />
          </div>
          {hud.minimapEntities.slice(0, 24).map((ent, idx) => {
            const dx = Math.max(-42, Math.min(42, (ent.x - hud.playerPos.x) / 18));
            const dy = Math.max(-42, Math.min(42, (ent.y - hud.playerPos.y) / 18));
            const dotColor =
              ent.kind === 'boss'
                ? '#E11D48'
                : ent.kind === 'chest'
                ? '#FACC15'
                : ent.kind === 'shrine'
                ? '#38BDF8'
                : ent.kind === 'goblin'
                ? '#FDE047'
                : '#FB923C';
            const size = ent.kind === 'boss' ? 7 : 4.5;
            return (
              <span
                key={`mm-${idx}`}
                className="absolute rounded-full"
                style={{
                  width: size,
                  height: size,
                  backgroundColor: dotColor,
                  left: 48 + dx - size * 0.5,
                  top: 48 + dy - size * 0.5,
                }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
};
