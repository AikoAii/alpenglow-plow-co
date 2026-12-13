import { useCallback, useEffect, useRef, useState } from 'react';
import { SoundEngine } from './audio/soundEngine';
import { GameHud } from './components/GameHud';
import { GarageModal } from './components/GarageModal';
import { PauseModal } from './components/PauseModal';
import { TitleOverlay } from './components/TitleOverlay';
import { SnowPlowWorld, VirtualControlsState } from './game/SnowPlowWorld';
import {
  GamePhase,
  HudSnapshot,
  PAINT_OPTIONS,
  PaintId,
  SaveData,
  ShiftSummary,
  UPGRADE_DEFS,
  UpgradeKey,
  getStormConfig,
} from './types/game';
import { loadSaveData, resetSaveData, saveGameData } from './utils/storage';

const INITIAL_HUD: HudSnapshot = {
  clearedPercent: 0,
  targetPercent: 65,
  timeRemaining: 75,
  score: 0,
  shiftCoins: 0,
  speedKmh: 0,
  isDrifting: false,
  comboMultiplier: 1,
  pendingComboScore: 0,
  turboCharge: 0,
  isBoosting: false,
  moundsCleared: 0,
  totalMounds: 10,
  targetReached: false,
  popupText: null,
  popupId: 0,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<SnowPlowWorld | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);

  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const saveRef = useRef<SaveData>(save);
  saveRef.current = save;

  const [phase, setPhase] = useState<GamePhase>('title');
  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;

  const [garageOpen, setGarageOpen] = useState(false);
  const [shiftSummary, setShiftSummary] = useState<ShiftSummary | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  const updateSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      saveGameData(next);
      return next;
    });
  }, []);

  // Initialize isolated 3D scene & Web Audio once on mount
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const sound = new SoundEngine(saveRef.current.muted);
    soundRef.current = sound;

    const world = new SnowPlowWorld(
      container,
      sound,
      saveRef.current.upgrades,
      saveRef.current.paintId,
      {
        onHudUpdate: (snapshot) => {
          setHud(snapshot);
        },
        onShiftComplete: (summary) => {
          setShiftSummary(summary);
          setPhase('shiftEnd');
          setGarageOpen(true);
          updateSave((prev) => ({
            ...prev,
            coins: prev.coins + summary.totalCoinsEarned,
            bestScore: Math.max(prev.bestScore, summary.score),
            day: summary.passed ? prev.day + 1 : prev.day,
            totalClearedShifts: summary.passed ? prev.totalClearedShifts + 1 : prev.totalClearedShifts,
          }));
        },
        onPauseRequested: () => {
          if (phaseRef.current === 'playing') {
            worldRef.current?.setPhase('paused');
            setPhase('paused');
          } else if (phaseRef.current === 'paused') {
            worldRef.current?.setPhase('playing');
            setPhase('playing');
          }
        },
      }
    );

    worldRef.current = world;

    return () => {
      world.dispose();
      sound.dispose();
      worldRef.current = null;
      soundRef.current = null;
    };
  }, [updateSave]);

  // Keep 3D rig upgrades & paint synced whenever save changes
  useEffect(() => {
    worldRef.current?.applyUpgradesAndPaint(save.upgrades, save.paintId);
  }, [save.upgrades, save.paintId]);

  const handleToggleMute = useCallback(() => {
    soundRef.current?.unlock();
    updateSave((prev) => {
      const nextMuted = !prev.muted;
      soundRef.current?.setMuted(nextMuted);
      return { ...prev, muted: nextMuted };
    });
  }, [updateSave]);

  const handleStartShift = useCallback(() => {
    soundRef.current?.unlock();
    setGarageOpen(false);
    setShiftSummary(null);
    setPhase('playing');
    worldRef.current?.startNewShift(saveRef.current.day);
  }, []);

  const handleOpenGarageFromTitle = useCallback(() => {
    soundRef.current?.unlock();
    setShiftSummary(null);
    setGarageOpen(true);
  }, []);

  const handleBackToTitle = useCallback(() => {
    setGarageOpen(false);
    setShiftSummary(null);
    setPhase('title');
    worldRef.current?.resetToTitle(saveRef.current.day);
  }, []);

  const handlePause = useCallback(() => {
    worldRef.current?.setPhase('paused');
    setPhase('paused');
  }, []);

  const handleResume = useCallback(() => {
    soundRef.current?.unlock();
    worldRef.current?.setPhase('playing');
    setPhase('playing');
  }, []);

  const handleBuyUpgrade = useCallback(
    (key: UpgradeKey) => {
      soundRef.current?.unlock();
      const def = UPGRADE_DEFS.find((d) => d.key === key);
      if (!def) return;
      const curLevel = saveRef.current.upgrades[key];
      if (curLevel >= def.maxLevel) return;
      const cost = def.costs[curLevel - 1];
      if (saveRef.current.coins < cost) return;

      soundRef.current?.playUpgradePurchase();
      updateSave((prev) => ({
        ...prev,
        coins: prev.coins - cost,
        upgrades: {
          ...prev.upgrades,
          [key]: curLevel + 1,
        },
      }));
    },
    [updateSave]
  );

  const handleSelectPaint = useCallback(
    (paintId: PaintId) => {
      soundRef.current?.unlock();
      const option = PAINT_OPTIONS.find((p) => p.id === paintId);
      if (!option) return;
      const alreadyOwned = saveRef.current.unlockedPaints.includes(paintId);
      if (!alreadyOwned && saveRef.current.coins < option.cost) return;

      soundRef.current?.playUpgradePurchase();
      updateSave((prev) => ({
        ...prev,
        coins: alreadyOwned ? prev.coins : prev.coins - option.cost,
        paintId,
        unlockedPaints: alreadyOwned ? prev.unlockedPaints : [...prev.unlockedPaints, paintId],
      }));
    },
    [updateSave]
  );

  const handleResetProgress = useCallback(() => {
    const fresh = resetSaveData();
    setSave(fresh);
    setShiftSummary(null);
    soundRef.current?.setMuted(fresh.muted);
    worldRef.current?.applyUpgradesAndPaint(fresh.upgrades, fresh.paintId);
  }, []);

  const handleVirtualControl = useCallback((next: Partial<VirtualControlsState>) => {
    worldRef.current?.setVirtualControls(next);
  }, []);

  const handleFinishEarly = useCallback(() => {
    worldRef.current?.finishShiftEarly();
  }, []);

  const currentStorm = getStormConfig(save.day);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#161b2e]">
      {/* Isolated WebGL Mount Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Title Screen */}
      {phase === 'title' && !garageOpen && (
        <TitleOverlay
          save={save}
          onStartShift={handleStartShift}
          onOpenGarage={handleOpenGarageFromTitle}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* Active Playing HUD */}
      {(phase === 'playing' || phase === 'paused') && (
        <GameHud
          hud={hud}
          storm={currentStorm}
          totalCoins={save.coins}
          muted={save.muted}
          onToggleMute={handleToggleMute}
          onPause={handlePause}
          onFinishEarly={handleFinishEarly}
          onVirtualControl={handleVirtualControl}
        />
      )}

      {/* Pause Modal */}
      {phase === 'paused' && (
        <PauseModal
          storm={currentStorm}
          muted={save.muted}
          onResume={handleResume}
          onRestartShift={handleStartShift}
          onToggleMute={handleToggleMute}
          onQuitToTitle={handleBackToTitle}
        />
      )}

      {/* Town Garage Shop & Shift Summary Modal */}
      {garageOpen && (
        <GarageModal
          save={save}
          summary={shiftSummary}
          onBuyUpgrade={handleBuyUpgrade}
          onSelectPaint={handleSelectPaint}
          onStartNextShift={handleStartShift}
          onBackToTitle={handleBackToTitle}
          onResetProgress={handleResetProgress}
        />
      )}
    </main>
  );
}
