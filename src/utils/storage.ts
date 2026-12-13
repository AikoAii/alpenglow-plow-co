import { PaintId, SaveData } from '../types/game';

const STORAGE_KEY = 'alpenglow_plow_save_v1';

export const DEFAULT_SAVE: SaveData = {
  day: 1,
  coins: 0,
  bestScore: 0,
  totalClearedShifts: 0,
  upgrades: {
    plowWidth: 1,
    engineSpeed: 1,
    driftTurbo: 1,
  },
  paintId: 'vermilion',
  unlockedPaints: ['vermilion'],
  muted: false,
};

export function loadSaveData(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE, upgrades: { ...DEFAULT_SAVE.upgrades }, unlockedPaints: ['vermilion'] };
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const validPaints: PaintId[] = ['vermilion', 'glacier', 'ochre', 'evergreen', 'cobalt'];
    const paintId: PaintId = parsed.paintId && validPaints.includes(parsed.paintId) ? parsed.paintId : 'vermilion';
    const unlocked: PaintId[] = Array.isArray(parsed.unlockedPaints)
      ? parsed.unlockedPaints.filter((p): p is PaintId => validPaints.includes(p as PaintId))
      : ['vermilion'];
    if (!unlocked.includes('vermilion')) unlocked.unshift('vermilion');

    return {
      day: typeof parsed.day === 'number' && parsed.day >= 1 ? Math.floor(parsed.day) : 1,
      coins: typeof parsed.coins === 'number' && parsed.coins >= 0 ? Math.floor(parsed.coins) : 0,
      bestScore: typeof parsed.bestScore === 'number' && parsed.bestScore >= 0 ? Math.floor(parsed.bestScore) : 0,
      totalClearedShifts:
        typeof parsed.totalClearedShifts === 'number' && parsed.totalClearedShifts >= 0
          ? Math.floor(parsed.totalClearedShifts)
          : 0,
      upgrades: {
        plowWidth: clampLevel(parsed.upgrades?.plowWidth),
        engineSpeed: clampLevel(parsed.upgrades?.engineSpeed),
        driftTurbo: clampLevel(parsed.upgrades?.driftTurbo),
      },
      paintId,
      unlockedPaints: unlocked,
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { ...DEFAULT_SAVE, upgrades: { ...DEFAULT_SAVE.upgrades }, unlockedPaints: ['vermilion'] };
  }
}

function clampLevel(val: unknown): number {
  if (typeof val !== 'number' || Number.isNaN(val)) return 1;
  return Math.max(1, Math.min(5, Math.floor(val)));
}

export function saveGameData(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function resetSaveData(): SaveData {
  const fresh: SaveData = {
    ...DEFAULT_SAVE,
    upgrades: { ...DEFAULT_SAVE.upgrades },
    unlockedPaints: ['vermilion'],
  };
  saveGameData(fresh);
  return fresh;
}
