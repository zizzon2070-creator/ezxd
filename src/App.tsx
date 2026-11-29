import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChestModal } from './components/ChestModal';
import { ChronicleLedgerModal } from './components/ChronicleLedgerModal';
import { GameHUD } from './components/GameHUD';
import { GameOverModal } from './components/GameOverModal';
import { LevelUpModal } from './components/LevelUpModal';
import { OracleDrawer } from './components/OracleDrawer';
import { PauseModal } from './components/PauseModal';
import { SanctuaryModal, type SanctuaryTab } from './components/SanctuaryModal';
import { TitleScreen } from './components/TitleScreen';
import { TouchControls } from './components/TouchControls';
import { ACHIEVEMENT_DEFINITIONS, getDailyBounties } from './game/data/achievements_quests';
import { BIOME_MAP } from './game/data/biomes';
import { HERO_MAP } from './game/data/heroes';
import { PASSIVE_MAP, RELIC_MAP, RUNE_MAP } from './game/data/passives_relics';
import { WEAPON_MAP } from './game/data/weapons';
import { ProceduralAudioEngine } from './game/engine/audio';
import { GameInputHub } from './game/engine/input';
import { PooledVfxManager } from './game/engine/particles';
import { WorldCanvasRenderer } from './game/engine/renderer';
import { GameSimulation } from './game/engine/simulation';
import {
  applyRunResultToSave,
  getAchievementCurrentValue,
  loadSaveState,
  persistSaveState,
  refundAllConstellations,
  upgradeConstellationNode,
} from './game/storage';
import type {
  ChestRollResult,
  DraftOption,
  GameScreenState,
  HudSnapshot,
  PersistentSaveState,
  PersistentSettings,
  RunSummarySnapshot,
} from './game/types';

export default function App() {
  const [save, setSave] = useState<PersistentSaveState>(() => loadSaveState());
  const saveRef = useRef<PersistentSaveState>(save);

  const [screenState, setScreenState] = useState<GameScreenState>('title');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [draftOptions, setDraftOptions] = useState<DraftOption[] | null>(null);
  const [chestRoll, setChestRoll] = useState<ChestRollResult | null>(null);
  const [runSummary, setRunSummary] = useState<RunSummarySnapshot | null>(null);

  const [sanctuaryOpen, setSanctuaryOpen] = useState(false);
  const [sanctuaryTab, setSanctuaryTab] = useState<SanctuaryTab>('heroes');
  const [oracleOpen, setOracleOpen] = useState(false);
  const [ledgerOpen, setLedgerOpen] = useState(false);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const audioRef = useRef<ProceduralAudioEngine | null>(null);
  const vfxRef = useRef<PooledVfxManager | null>(null);
  const inputRef = useRef<GameInputHub | null>(null);
  const rendererRef = useRef<WorldCanvasRenderer | null>(null);
  const simRef = useRef<GameSimulation | null>(null);
  const screenStateRef = useRef<GameScreenState>('title');

  const commitSave = useCallback(
    (updater: (prev: PersistentSaveState) => PersistentSaveState) => {
      setSave((prev) => {
        const next = updater(prev);
        saveRef.current = next;
        persistSaveState(next);
        return next;
      });
    },
    []
  );

  // Sync audio volumes & mute with persistent settings
  useEffect(() => {
    saveRef.current = save;
    const audio = audioRef.current;
    if (audio) {
      audio.setMuted(save.settings.muted);
      audio.setVolumes(
        save.settings.masterVolume,
        save.settings.sfxVolume,
        save.settings.musicVolume
      );
    }
  }, [save]);

  // Initialize decoupled 60fps Canvas + Audio + Input + Simulation once
  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvasHostRef.current;
    if (!canvas || !host) return;

    const initialSave = saveRef.current;
    const audio = new ProceduralAudioEngine(initialSave.settings.muted);
    audio.setVolumes(
      initialSave.settings.masterVolume,
      initialSave.settings.sfxVolume,
      initialSave.settings.musicVolume
    );
    const vfx = new PooledVfxManager();
    const input = new GameInputHub();
    const renderer = new WorldCanvasRenderer();

    let needsFrozenRender = false;

    const sim = new GameSimulation(audio, vfx, input, {
      onScreenStateChange: (next) => {
        screenStateRef.current = next;
        setScreenState(next);
        if (next === 'playing') {
          setDraftOptions(null);
          setChestRoll(null);
          setRunSummary(null);
        } else if (next !== 'title') {
          needsFrozenRender = true;
        }
      },
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onOpenLevelUp: (options) => {
        setDraftOptions(options);
      },
      onOpenChest: (roll) => {
        setChestRoll(roll);
      },
      onGameOver: (summary, extra) => {
        setRunSummary(summary);
        commitSave((prev) => applyRunResultToSave(prev, summary, extra));
      },
    });

    audioRef.current = audio;
    vfxRef.current = vfx;
    inputRef.current = input;
    rendererRef.current = renderer;
    simRef.current = sim;

    input.attach(canvas);
    renderer.attach(canvas);

    const handleUserGestureUnlock = () => {
      audio.unlock();
    };
    window.addEventListener('pointerdown', handleUserGestureUnlock, { passive: true });
    window.addEventListener('keydown', handleUserGestureUnlock, { passive: true });

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          renderer.resize(width, height);
          input.updateRect();
          if (screenStateRef.current !== 'title') {
            needsFrozenRender = true;
          }
        }
      }
    });
    resizeObserver.observe(host);

    // Ensure document state starts cleanly aligned
    document.body.dataset.state = 'title';

    // Support ?autostart=1 to jump directly into active combat
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      sim.startNewRun(saveRef.current);
      renderer.render(sim.getRenderView(), vfx);
      canvas.focus();
    }

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const rawDt = Math.max(0, (now - lastTime) / 1000);
      lastTime = now;

      sim.step(rawDt);

      if (screenStateRef.current === 'playing') {
        renderer.render(sim.getRenderView(), vfx);
        needsFrozenRender = false;
      } else if (screenStateRef.current !== 'title' && needsFrozenRender) {
        renderer.render(sim.getRenderView(), vfx);
        needsFrozenRender = false;
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      window.removeEventListener('pointerdown', handleUserGestureUnlock);
      window.removeEventListener('keydown', handleUserGestureUnlock);
      input.detach();
      audio.stopAmbientPulse();
    };
  }, [commitSave]);

  const startExpedition = useCallback((options?: { isDailyRun?: boolean }) => {
    const sim = simRef.current;
    if (!sim) return;
    setSanctuaryOpen(false);
    setLedgerOpen(false);
    setOracleOpen(false);
    setDraftOptions(null);
    setChestRoll(null);
    setRunSummary(null);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    sim.startNewRun(saveRef.current, options);
    canvasRef.current?.focus();
  }, []);

  const handleOpenSanctuary = useCallback((tab: SanctuaryTab = 'heroes') => {
    setSanctuaryTab(tab);
    setSanctuaryOpen(true);
  }, []);

  const handleUpdateSettings = useCallback(
    (patch: Partial<PersistentSettings>) => {
      commitSave((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          ...patch,
        },
      }));
      if (patch.muted !== undefined && simRef.current) {
        simRef.current.setMuted(patch.muted);
      }
    },
    [commitSave]
  );

  const handleToggleMute = useCallback(() => {
    const nextMuted = !(audioRef.current?.isMuted() ?? saveRef.current.settings.muted);
    simRef.current?.setMuted(nextMuted);
    commitSave((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        muted: nextMuted,
      },
    }));
  }, [commitSave]);

  const handleToggleAutoAim = useCallback(() => {
    simRef.current?.toggleAutoAim();
  }, []);

  // Sanctuary progression handlers
  const handleSelectHero = useCallback(
    (heroId: string) => {
      commitSave((prev) =>
        prev.unlockedHeroIds.includes(heroId)
          ? { ...prev, selectedHeroId: heroId }
          : prev
      );
    },
    [commitSave]
  );

  const handleUnlockHero = useCallback(
    (heroId: string) => {
      const hero = HERO_MAP[heroId];
      if (!hero) return;
      commitSave((prev) => {
        if (prev.unlockedHeroIds.includes(heroId)) return prev;
        if (prev.gold < hero.unlockCostGold || prev.shards < hero.unlockCostShards) {
          return prev;
        }
        return {
          ...prev,
          gold: prev.gold - hero.unlockCostGold,
          shards: prev.shards - hero.unlockCostShards,
          unlockedHeroIds: [...prev.unlockedHeroIds, heroId],
          selectedHeroId: heroId,
          discoveredWeaponIds: Array.from(
            new Set([...prev.discoveredWeaponIds, hero.startingWeaponId])
          ),
        };
      });
    },
    [commitSave]
  );

  const handleSelectBiome = useCallback(
    (biomeId: string) => {
      commitSave((prev) =>
        prev.unlockedBiomeIds.includes(biomeId)
          ? { ...prev, selectedBiomeId: biomeId }
          : prev
      );
    },
    [commitSave]
  );

  const handleSelectTorment = useCallback(
    (torment: number) => {
      const clamped = Math.max(0, Math.min(5, torment));
      commitSave((prev) => ({ ...prev, selectedTorment: clamped }));
    },
    [commitSave]
  );

  const handleUpgradeConstellation = useCallback(
    (nodeId: string) => {
      commitSave((prev) => upgradeConstellationNode(prev, nodeId) ?? prev);
    },
    [commitSave]
  );

  const handleRefundConstellation = useCallback(() => {
    commitSave((prev) => refundAllConstellations(prev));
  }, [commitSave]);

  const handleCraftRune = useCallback(
    (runeId: string) => {
      const rune = RUNE_MAP[runeId];
      if (!rune) return;
      commitSave((prev) => {
        if (prev.ownedRuneIds.includes(runeId)) return prev;
        if (prev.shards < rune.craftCostShards || prev.gold < rune.craftCostGold) {
          return prev;
        }
        const nextOwned = [...prev.ownedRuneIds, runeId];
        const nextEquipped =
          prev.equippedRuneIds.length < 3
            ? [...prev.equippedRuneIds, runeId]
            : prev.equippedRuneIds;
        return {
          ...prev,
          shards: prev.shards - rune.craftCostShards,
          gold: prev.gold - rune.craftCostGold,
          ownedRuneIds: nextOwned,
          equippedRuneIds: nextEquipped,
        };
      });
    },
    [commitSave]
  );

  const handleToggleEquipRune = useCallback(
    (runeId: string) => {
      commitSave((prev) => {
        if (!prev.ownedRuneIds.includes(runeId)) return prev;
        if (prev.equippedRuneIds.includes(runeId)) {
          return {
            ...prev,
            equippedRuneIds: prev.equippedRuneIds.filter((id) => id !== runeId),
          };
        }
        if (prev.equippedRuneIds.length >= 3) {
          return prev;
        }
        return {
          ...prev,
          equippedRuneIds: [...prev.equippedRuneIds, runeId],
        };
      });
    },
    [commitSave]
  );

  const handleUnlockRelic = useCallback(
    (relicId: string) => {
      const relic = RELIC_MAP[relicId];
      if (!relic) return;
      commitSave((prev) => {
        if (prev.unlockedRelicIds.includes(relicId)) return prev;
        if (prev.shards < relic.unlockCostShards) return prev;
        return {
          ...prev,
          shards: prev.shards - relic.unlockCostShards,
          unlockedRelicIds: [...prev.unlockedRelicIds, relicId],
        };
      });
    },
    [commitSave]
  );

  const handleClaimAchievement = useCallback(
    (achievementId: string) => {
      const ach = ACHIEVEMENT_DEFINITIONS.find((a) => a.id === achievementId);
      if (!ach) return;
      commitSave((prev) => {
        if (prev.claimedAchievementIds.includes(achievementId)) return prev;
        const cur = getAchievementCurrentValue(prev, ach.statKey);
        if (cur < ach.targetValue) return prev;
        return {
          ...prev,
          shards: prev.shards + ach.rewardShards,
          gold: prev.gold + ach.rewardGold,
          claimedAchievementIds: [...prev.claimedAchievementIds, achievementId],
        };
      });
    },
    [commitSave]
  );

  const handleClaimBounty = useCallback(
    (bountyId: string) => {
      commitSave((prev) => {
        if (prev.dailyBountyClaimedIds.includes(bountyId)) return prev;
        const bounties = getDailyBounties(prev.dailyBountyDate);
        const bounty = bounties.find((b) => b.id === bountyId);
        if (!bounty) return prev;
        const prog = prev.dailyBountyProgress[bountyId] ?? 0;
        if (prog < bounty.targetCount) return prev;
        return {
          ...prev,
          shards: prev.shards + bounty.rewardShards,
          gold: prev.gold + bounty.rewardGold,
          dailyBountyClaimedIds: [...prev.dailyBountyClaimedIds, bountyId],
        };
      });
    },
    [commitSave]
  );

  const oracleBuildContext = useMemo(() => {
    const hero = HERO_MAP[save.selectedHeroId] ?? HERO_MAP.kaelen;
    const biome = BIOME_MAP[save.selectedBiomeId] ?? BIOME_MAP.ashen_forge;
    return {
      heroName: hero.name,
      biomeName: biome.name,
      level: hud?.level,
      weapons: hud?.weapons.map((w) => WEAPON_MAP[w.definitionId]?.name ?? w.definitionId),
      passives: hud?.passives.map((p) => PASSIVE_MAP[p.definitionId]?.name ?? p.definitionId),
      relics: hud?.relics.map((r) => RELIC_MAP[r.definitionId]?.name ?? r.definitionId),
    };
  }, [save.selectedHeroId, save.selectedBiomeId, hud]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#090B10] select-none">
      {/* Isolated Live Canvas Container (Never Torn Down on React State Updates) */}
      <div ref={canvasHostRef} className="absolute inset-0 w-full h-full">
        <canvas
          ref={canvasRef}
          tabIndex={0}
          data-testid="game-canvas"
          className="block w-full h-full outline-none"
        />
      </div>

      {/* TITLE SCREEN */}
      {screenState === 'title' && (
        <div className="absolute inset-0 z-30">
          <TitleScreen
            save={save}
            onStartRun={startExpedition}
            onOpenSanctuary={(tab) => handleOpenSanctuary(tab ?? 'heroes')}
            onOpenOracle={() => setOracleOpen(true)}
          />
        </div>
      )}

      {/* IN-COMBAT HUD + TOUCH CONTROLS */}
      {screenState !== 'title' && hud && (
        <>
          <GameHUD
            hud={hud}
            onTogglePause={() => simRef.current?.togglePause()}
            onToggleMute={handleToggleMute}
            onToggleAutoAim={handleToggleAutoAim}
            onRestart={() => startExpedition()}
            onTriggerDash={() => inputRef.current?.triggerAction('dash')}
            onTriggerSkill={() => inputRef.current?.triggerAction('skill')}
            onOpenOracleFromPause={() => {
              if (simRef.current?.screenState === 'playing') {
                simRef.current.togglePause();
              }
              setOracleOpen(true);
            }}
          />

          {screenState === 'playing' && inputRef.current && (
            <TouchControls
              inputHub={inputRef.current}
              onTriggerDash={() => inputRef.current?.triggerAction('dash')}
              onTriggerSkill={() => inputRef.current?.triggerAction('skill')}
            />
          )}
        </>
      )}

      {/* LEVEL-UP 3-CARD DRAFT MODAL */}
      {screenState === 'levelup' && draftOptions && hud && (
        <LevelUpModal
          level={hud.level}
          options={draftOptions}
          rerollsRemaining={hud.rerollsRemaining}
          banishesRemaining={hud.banishesRemaining}
          onSelect={(opt) => {
            setDraftOptions(null);
            simRef.current?.applyDraftChoice(opt);
            canvasRef.current?.focus();
          }}
          onReroll={() => {
            const next = simRef.current?.rerollDraft();
            if (next) setDraftOptions(next);
          }}
          onBanish={(opt) => {
            const next = simRef.current?.banishDraftOption(opt);
            if (next) setDraftOptions(next);
          }}
          onSkip={() => {
            setDraftOptions(null);
            simRef.current?.skipDraft();
            canvasRef.current?.focus();
          }}
        />
      )}

      {/* CHEST ROULETTE MODAL */}
      {screenState === 'chest' && chestRoll && (
        <ChestModal
          roll={chestRoll}
          onPlayTick={(step) => audioRef.current?.playChestTick(step)}
          onPlayJackpot={(isMythic) => audioRef.current?.playChestJackpot(isMythic)}
          onClose={() => {
            setChestRoll(null);
            simRef.current?.closeChest();
            canvasRef.current?.focus();
          }}
        />
      )}

      {/* PAUSE MODAL */}
      {screenState === 'paused' && hud && (
        <PauseModal
          hud={hud}
          settings={save.settings}
          onResume={() => {
            simRef.current?.togglePause();
            canvasRef.current?.focus();
          }}
          onRestart={() => startExpedition()}
          onAbandonToTitle={() => simRef.current?.abandonToTitle()}
          onOpenOracle={() => setOracleOpen(true)}
          onUpdateSettings={handleUpdateSettings}
          onToggleAutoAim={handleToggleAutoAim}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* VICTORY / GAME OVER MODAL */}
      {screenState === 'gameover' && runSummary && (
        <GameOverModal
          summary={runSummary}
          onPlayAgain={() => startExpedition()}
          onOpenSanctuary={() => {
            simRef.current?.abandonToTitle();
            handleOpenSanctuary('constellation');
          }}
          onReturnToTitle={() => simRef.current?.abandonToTitle()}
        />
      )}

      {/* SANCTUARY & AETHER FORGE MODAL */}
      {sanctuaryOpen && (
        <SanctuaryModal
          save={save}
          initialTab={sanctuaryTab}
          onClose={() => setSanctuaryOpen(false)}
          onStartExpedition={() => startExpedition()}
          onSelectHero={handleSelectHero}
          onUnlockHero={handleUnlockHero}
          onSelectBiome={handleSelectBiome}
          onSelectTorment={handleSelectTorment}
          onUpgradeConstellation={handleUpgradeConstellation}
          onRefundConstellation={handleRefundConstellation}
          onCraftRune={handleCraftRune}
          onToggleEquipRune={handleToggleEquipRune}
          onUnlockRelic={handleUnlockRelic}
          onClaimAchievement={handleClaimAchievement}
          onClaimBounty={handleClaimBounty}
          onOpenLedger={() => setLedgerOpen(true)}
        />
      )}

      {/* CHRONICLE LEDGER & BUILD ANALYTICS MODAL */}
      {ledgerOpen && (
        <ChronicleLedgerModal
          save={save}
          onClose={() => setLedgerOpen(false)}
        />
      )}

      {/* CHRONICLE ORACLE (MULTI-TURN GEMINI CHAT + SEARCH GROUNDING) */}
      <OracleDrawer
        open={oracleOpen}
        onClose={() => setOracleOpen(false)}
        buildContext={oracleBuildContext}
      />
    </div>
  );
}
