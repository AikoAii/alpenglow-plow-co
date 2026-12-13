export type GamePhase = 'title' | 'playing' | 'paused' | 'shiftEnd';

export type PaintId = 'vermilion' | 'glacier' | 'ochre' | 'evergreen' | 'cobalt';

export interface PaintOption {
  id: PaintId;
  name: string;
  hex: number;
  css: string;
  accentCss: string;
  cost: number;
}

export const PAINT_OPTIONS: PaintOption[] = [
  {
    id: 'vermilion',
    name: 'Signal Vermilion',
    hex: 0xd94b34,
    css: '#D94B34',
    accentCss: '#F59E0B',
    cost: 0,
  },
  {
    id: 'glacier',
    name: 'Glacier Teal',
    hex: 0x1b8aa6,
    css: '#1B8AA6',
    accentCss: '#38BDF8',
    cost: 120,
  },
  {
    id: 'ochre',
    name: 'Alpine Ochre',
    hex: 0xd98a1e,
    css: '#D98A1E',
    accentCss: '#FBBF24',
    cost: 160,
  },
  {
    id: 'evergreen',
    name: 'Spruce Green',
    hex: 0x2a6f54,
    css: '#2A6F54',
    accentCss: '#34D399',
    cost: 200,
  },
  {
    id: 'cobalt',
    name: 'Midnight Cobalt',
    hex: 0x335599,
    css: '#335599',
    accentCss: '#60A5FA',
    cost: 240,
  },
];

export type UpgradeKey = 'plowWidth' | 'engineSpeed' | 'driftTurbo';

export interface UpgradeLevels {
  plowWidth: number; // 1..5
  engineSpeed: number; // 1..5
  driftTurbo: number; // 1..5
}

export interface UpgradeDefinition {
  key: UpgradeKey;
  title: string;
  subtitle: string;
  maxLevel: number;
  costs: number[]; // cost to reach level 2, 3, 4, 5
  effectLabel: (level: number) => string;
}

export const UPGRADE_DEFS: UpgradeDefinition[] = [
  {
    key: 'plowWidth',
    title: 'Plow Blade Width',
    subtitle: 'Wider V-blade clears broader paths in fewer passes',
    maxLevel: 5,
    costs: [120, 220, 360, 540],
    effectLabel: (lvl) => `${(3.4 + (lvl - 1) * 0.65).toFixed(1)}m Span`,
  },
  {
    key: 'engineSpeed',
    title: 'Alpine Drivetrain',
    subtitle: 'Higher top speed, torque, and deep-snow punch',
    maxLevel: 5,
    costs: [110, 200, 330, 500],
    effectLabel: (lvl) => `+${(lvl - 1) * 14}% Power`,
  },
  {
    key: 'driftTurbo',
    title: 'Drift Turbo Rig',
    subtitle: 'Faster combo scaling and longer boost bursts on drift exit',
    maxLevel: 5,
    costs: [130, 240, 380, 560],
    effectLabel: (lvl) => `${(1.1 + (lvl - 1) * 0.35).toFixed(2)}s Boost`,
  },
];

export interface SaveData {
  day: number;
  coins: number;
  bestScore: number;
  totalClearedShifts: number;
  upgrades: UpgradeLevels;
  paintId: PaintId;
  unlockedPaints: PaintId[];
  muted: boolean;
}

export interface StormConfig {
  day: number;
  stormName: string;
  targetPercent: number;
  durationSec: number;
  snowfallRate: number;
  driftMoundCount: number;
  initialSnowDepth: number;
  completionBonus: number;
}

export function getStormConfig(day: number): StormConfig {
  const presets: Omit<StormConfig, 'day'>[] = [
    {
      stormName: 'Light Dusk Flurry',
      targetPercent: 65,
      durationSec: 75,
      snowfallRate: 0.0018,
      driftMoundCount: 10,
      initialSnowDepth: 0.85,
      completionBonus: 120,
    },
    {
      stormName: 'Ridge Squall',
      targetPercent: 72,
      durationSec: 80,
      snowfallRate: 0.0032,
      driftMoundCount: 14,
      initialSnowDepth: 0.92,
      completionBonus: 170,
    },
    {
      stormName: 'Timberline Gale',
      targetPercent: 76,
      durationSec: 85,
      snowfallRate: 0.0046,
      driftMoundCount: 18,
      initialSnowDepth: 0.96,
      completionBonus: 230,
    },
    {
      stormName: "Twilight Nor'easter",
      targetPercent: 80,
      durationSec: 90,
      snowfallRate: 0.006,
      driftMoundCount: 22,
      initialSnowDepth: 1.0,
      completionBonus: 300,
    },
  ];

  if (day <= presets.length) {
    return { day, ...presets[day - 1] };
  }
  const extra = day - presets.length;
  return {
    day,
    stormName: `Alpine Whiteout ${extra > 1 ? `Mk.${extra}` : ''}`.trim(),
    targetPercent: Math.min(88, 80 + extra * 2),
    durationSec: 90,
    snowfallRate: Math.min(0.009, 0.006 + extra * 0.0008),
    driftMoundCount: Math.min(28, 22 + extra * 2),
    initialSnowDepth: 1.0,
    completionBonus: 300 + extra * 75,
  };
}

export interface HudSnapshot {
  clearedPercent: number;
  targetPercent: number;
  timeRemaining: number;
  score: number;
  shiftCoins: number;
  speedKmh: number;
  isDrifting: boolean;
  comboMultiplier: number;
  pendingComboScore: number;
  turboCharge: number; // 0..1
  isBoosting: boolean;
  moundsCleared: number;
  totalMounds: number;
  targetReached: boolean;
  popupText: string | null;
  popupId: number;
}

export interface ShiftSummary {
  day: number;
  stormName: string;
  clearedPercent: number;
  targetPercent: number;
  passed: boolean;
  perfectClear: boolean;
  score: number;
  bestCombo: number;
  moundsCleared: number;
  totalMounds: number;
  baseCoins: number;
  bonusCoins: number;
  totalCoinsEarned: number;
}
