import React, { useEffect, useRef } from 'react';
import { Flame, Compass, Sparkles, Calendar, Shield } from 'lucide-react';
import { BIOME_MAP } from '../game/data/biomes';
import { HERO_MAP } from '../game/data/heroes';
import { generateDailyMutator } from '../game/rng';
import type { PersistentSaveState } from '../game/types';
import { AetherShardIcon, AetherforgeTitleCrest, GoldCoinIcon } from './CustomIcons';

interface TitleScreenProps {
  save: PersistentSaveState;
  onStartRun: (options?: { isDailyRun?: boolean }) => void;
  onOpenSanctuary: (initialTab?: 'heroes' | 'constellation' | 'forge' | 'codex') => void;
  onOpenOracle: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  save,
  onStartRun,
  onOpenSanctuary,
  onOpenOracle,
}) => {
  const emberCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const selectedHero = HERO_MAP[save.selectedHeroId] ?? HERO_MAP.kaelen;
  const selectedBiome = BIOME_MAP[save.selectedBiomeId] ?? BIOME_MAP.ashen_forge;
  const daily = generateDailyMutator();

  // Keyboard Start Handshake: Enter or Space launches expedition immediately
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onStartRun();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onStartRun]);

  // Subtle ambient rising forge embers over the key art
  useEffect(() => {
    const canvas = emberCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const embers = Array.from({ length: 36 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vy: 0.03 + Math.random() * 0.06,
      vx: (Math.random() - 0.5) * 0.015,
      size: 1.2 + Math.random() * 2.4,
      alpha: 0.25 + Math.random() * 0.5,
    }));

    const resize = () => {
      canvas.width = canvas.clientWidth;
      canvas.height = canvas.clientHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (const em of embers) {
        em.y -= em.vy * dt;
        em.x += em.vx * dt;
        if (em.y < -0.05) {
          em.y = 1.05;
          em.x = Math.random();
        }
        ctx.globalAlpha = em.alpha;
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.arc(em.x * canvas.width, em.y * canvas.height, em.size, 0, Math.PI * 2);
        ctx.fill();
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#090B10] text-[#F2EDE4]">
      {/* Bespoke Illustrated Key-Art Backdrop with CSS fallback */}
      <div
        className="absolute inset-0 bg-[#0B0D14]"
        style={{
          backgroundImage: 'radial-gradient(circle at 72% 48%, rgba(245,158,11,0.18), rgba(9,11,16,0.98) 65%)',
        }}
      >
        <img
          src="/src/assets/images/title_bg_1795896055684.jpg"
          alt="Aetherforge Citadel overlooking the molten Abyss"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center opacity-90"
        />
      </div>

      {/* Measured contrast scrim preserving the citadel on the right while giving calm negative space on the left */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(9,11,16,0.92) 0%, rgba(9,11,16,0.72) 42%, rgba(9,11,16,0.18) 100%)',
        }}
      />

      <canvas
        ref={emberCanvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      />

      {/* Top-Right Compact Treasury Readout */}
      <div className="absolute top-6 right-8 flex items-center gap-6 text-sm font-mono-tabular">
        <div className="flex items-center gap-2 text-[#FACC15]">
          <GoldCoinIcon className="w-4 h-4" />
          <span>{save.gold.toLocaleString()}</span>
        </div>
        <span className="text-slate-600" aria-hidden="true">
          ·
        </span>
        <div className="flex items-center gap-2 text-[#38BDF8]">
          <AetherShardIcon className="w-4 h-4" />
          <span>{save.shards.toLocaleString()}</span>
        </div>
      </div>

      {/* Left-Third Focal Composition over Calm Negative Space */}
      <div className="relative z-10 h-full flex flex-col justify-center px-8 md:px-16 max-w-2xl">
        <div className="mb-6">
          <AetherforgeTitleCrest className="w-full max-w-[500px]" />
        </div>

        <p className="text-sm md:text-base text-[#CBD5E1] leading-relaxed max-w-lg mb-7">
          Forge 36 evolving weapons, detonate cross-elemental shatter reactions, and ascend the 42-node Astral Constellation against relentless Abyssal legions.
        </p>

        {/* Active Vanguard & Realm Strip (Clean unboxed metadata with typographic separators) */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs md:text-sm text-[#94A3B8] mb-7">
          <span className="text-[#F59E0B] font-semibold">{selectedHero.name}, {selectedHero.title}</span>
          <span aria-hidden="true">·</span>
          <span className="text-[#E2E8F0]">{selectedBiome.name}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">Torment {save.selectedTorment}</span>
        </div>

        {/* Primary CTA + Secondary Menu Actions (<= 3 primary choices) */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 mb-5">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStartRun();
            }}
            className="px-7 py-3.5 rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#090B10] font-display font-bold text-base tracking-wider transition-transform duration-150 active:scale-[0.98] flex items-center justify-center gap-2.5 shadow-[0_0_24px_rgba(245,158,11,0.3)] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Flame className="w-4 h-4" />
            Start Expedition
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenSanctuary('heroes');
            }}
            className="px-5 py-3.5 rounded-lg bg-[#141822]/90 hover:bg-[#1C2230] border border-[#F59E0B]/30 text-[#F2EDE4] font-medium text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Shield className="w-4 h-4 text-[#F59E0B]" />
            Sanctuary &amp; Forge
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenOracle();
            }}
            className="px-5 py-3.5 rounded-lg bg-[#141822]/90 hover:bg-[#1C2230] border border-[#38BDF8]/30 text-[#E0F2FE] font-medium text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4 text-[#38BDF8]" />
            Chronicle Oracle
          </button>
        </div>

        {/* Daily Seeded Trial Compact Trigger */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 pt-2.5 border-t border-white/10 max-w-lg">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onStartRun({ isDailyRun: true });
            }}
            className="text-xs text-[#38BDF8] hover:text-[#7DD3FC] font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Calendar className="w-3.5 h-3.5" />
            Daily Crucible: {daily.title}
          </button>
          <span className="text-xs text-slate-400 leading-snug">{daily.description}</span>
        </div>
      </div>

      {/* Bottom Safe-Margin Single Flat Control Hint Line + Constellation Quick-Link */}
      <div className="absolute bottom-5 left-8 md:left-16 right-8 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
        <span className="tracking-wide pointer-events-none">
          WASD Move · Mouse / Auto Aim [F] · Space Dash · Q Signature Skill · Esc Pause · Enter Start
        </span>

        <button
          type="button"
          onClick={() => onOpenSanctuary('constellation')}
          className="hidden lg:flex text-xs text-slate-300 hover:text-[#F59E0B] items-center gap-1.5 cursor-pointer"
        >
          <Compass className="w-3.5 h-3.5 text-[#F59E0B]" />
          Astral Constellation ({Object.values(save.constellationRanks).reduce((a, b) => a + b, 0)} Ranks)
        </button>
      </div>
    </div>
  );
};
