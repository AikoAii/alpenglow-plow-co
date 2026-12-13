import { Check, Palette, RotateCcw, Sparkles, Wrench } from 'lucide-react';
import {
  PAINT_OPTIONS,
  PaintId,
  SaveData,
  ShiftSummary,
  UPGRADE_DEFS,
  UpgradeKey,
  getStormConfig,
} from '../types/game';

interface GarageModalProps {
  save: SaveData;
  summary: ShiftSummary | null;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onSelectPaint: (paintId: PaintId) => void;
  onStartNextShift: () => void;
  onBackToTitle: () => void;
  onResetProgress: () => void;
}

export function GarageModal({
  save,
  summary,
  onBuyUpgrade,
  onSelectPaint,
  onStartNextShift,
  onBackToTitle,
  onResetProgress,
}: GarageModalProps) {
  const nextStorm = getStormConfig(save.day);

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center p-4 md:p-6 bg-[#0b0f1c]/75">
      <div className="w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-[#151b2e] border border-slate-300/15 rounded-2xl p-6 md:p-7 text-slate-100">
        {/* Shift Summary Header when arriving from completed/ended shift */}
        {summary ? (
          <div className="pb-5 mb-5 border-b border-slate-300/10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-amber-400">
                  Day {summary.day} · {summary.stormName}
                </div>
                <h2
                  className="text-2xl md:text-3xl font-extrabold tracking-tight text-slate-50 mt-0.5"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {summary.passed ? 'Shift Complete' : 'Storm Not Cleared'}
                </h2>
              </div>

              <div className="text-right font-mono tabular-nums">
                <div className="text-xs text-slate-400">Shift Payout</div>
                <div className="text-2xl font-bold text-amber-400">
                  +${summary.totalCoinsEarned.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-[#1b233b] border border-slate-300/10 rounded-xl p-3">
                <div className="text-[11px] text-slate-400">Roads Cleared</div>
                <div className="mt-1 font-mono tabular-nums text-lg font-bold text-slate-50">
                  {summary.clearedPercent}%
                  <span className="text-xs font-normal text-slate-400"> / {summary.targetPercent}%</span>
                </div>
              </div>
              <div className="bg-[#1b233b] border border-slate-300/10 rounded-xl p-3">
                <div className="text-[11px] text-slate-400">Shift Score</div>
                <div className="mt-1 font-mono tabular-nums text-lg font-bold text-slate-50">
                  {summary.score.toLocaleString()}
                </div>
              </div>
              <div className="bg-[#1b233b] border border-slate-300/10 rounded-xl p-3">
                <div className="text-[11px] text-slate-400">Best Drift</div>
                <div className="mt-1 font-mono tabular-nums text-lg font-bold text-sky-300">
                  x{summary.bestCombo}
                </div>
              </div>
              <div className="bg-[#1b233b] border border-slate-300/10 rounded-xl p-3">
                <div className="text-[11px] text-slate-400">Snowdrifts</div>
                <div className="mt-1 font-mono tabular-nums text-lg font-bold text-slate-50">
                  {summary.moundsCleared}/{summary.totalMounds}
                </div>
              </div>
            </div>

            {summary.perfectClear && (
              <div className="mt-3 flex items-center gap-2 text-xs text-emerald-300 font-medium">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>Near-perfect town clear bonus (+$100) awarded!</span>
              </div>
            )}
          </div>
        ) : (
          <div className="pb-5 mb-5 border-b border-slate-300/10 flex items-center justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-amber-400">
                Up Next · Day {nextStorm.day} ({nextStorm.stormName})
              </div>
              <h2
                className="text-2xl font-extrabold tracking-tight text-slate-50 mt-0.5"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Town Plow Garage
              </h2>
            </div>
            <div className="text-right font-mono tabular-nums">
              <div className="text-xs text-slate-400">Available Coins</div>
              <div className="text-2xl font-bold text-amber-400">${save.coins.toLocaleString()}</div>
            </div>
          </div>
        )}

        {/* Garage Bank Row when coming from shift summary */}
        {summary && (
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <Wrench className="w-4 h-4 text-amber-400" />
              <span>Town Garage Upgrades</span>
            </div>
            <div className="font-mono tabular-nums text-sm font-bold text-amber-400">
              Bank: ${save.coins.toLocaleString()}
            </div>
          </div>
        )}

        {/* Performance Upgrades Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {UPGRADE_DEFS.map((def) => {
            const level = save.upgrades[def.key];
            const isMax = level >= def.maxLevel;
            const cost = isMax ? 0 : def.costs[level - 1];
            const canAfford = !isMax && save.coins >= cost;

            return (
              <div
                key={def.key}
                className="bg-[#1b233b] border border-slate-300/10 rounded-xl p-4 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-50">{def.title}</h3>
                    <span className="font-mono tabular-nums text-xs text-sky-300">
                      Lv.{level}/{def.maxLevel}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400 leading-relaxed">{def.subtitle}</p>
                </div>

                <div className="mt-4">
                  {/* Level pips */}
                  <div className="flex items-center gap-1 mb-3">
                    {Array.from({ length: def.maxLevel }).map((_, i) => (
                      <div
                        key={i}
                        className={`h-1.5 flex-1 rounded-full ${
                          i < level ? 'bg-amber-400' : 'bg-slate-700'
                        }`}
                      />
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono tabular-nums text-xs text-slate-300">
                      {def.effectLabel(level)}
                    </span>
                    <button
                      type="button"
                      disabled={isMax || !canAfford}
                      onClick={() => onBuyUpgrade(def.key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold font-mono tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                        isMax
                          ? 'bg-slate-700/60 text-slate-400 cursor-default'
                          : canAfford
                          ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                          : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
                      }`}
                    >
                      {isMax ? 'Maxed' : `$${cost}`}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Paint Colors Row */}
        <div className="mt-5 pt-4 border-t border-slate-300/10">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-200 mb-3">
            <Palette className="w-4 h-4 text-sky-400" />
            <span>Truck Paint Finish</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {PAINT_OPTIONS.map((paint) => {
              const unlocked = save.unlockedPaints.includes(paint.id);
              const selected = save.paintId === paint.id;
              const canAfford = save.coins >= paint.cost;

              return (
                <button
                  key={paint.id}
                  type="button"
                  disabled={!unlocked && !canAfford}
                  onClick={() => onSelectPaint(paint.id)}
                  className={`p-2.5 rounded-xl border text-left transition-colors flex flex-col gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    selected
                      ? 'bg-[#232d4c] border-amber-400'
                      : 'bg-[#1b233b] border-slate-300/10 hover:border-slate-300/30'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="w-5 h-5 rounded-md border border-white/20"
                      style={{ backgroundColor: paint.css }}
                    />
                    {selected ? (
                      <Check className="w-4 h-4 text-amber-400" />
                    ) : (
                      <span className="font-mono tabular-nums text-[11px] text-slate-300">
                        {unlocked ? 'Owned' : `$${paint.cost}`}
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-medium text-slate-100 truncate">{paint.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="mt-6 pt-4 border-t border-slate-300/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackToTitle}
              className="px-4 py-2.5 rounded-lg bg-[#1d253f] hover:bg-[#273152] text-slate-200 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              Title Screen
            </button>
            <button
              type="button"
              onClick={onResetProgress}
              title="Reset saved upgrades and coins"
              className="px-3 py-2.5 rounded-lg bg-transparent hover:bg-slate-800/70 text-slate-400 hover:text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Save</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onStartNextShift}
            className="px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            {summary && !summary.passed
              ? `Retry Day ${nextStorm.day}`
              : `Start Day ${nextStorm.day} · ${nextStorm.stormName}`}
          </button>
        </div>
      </div>
    </div>
  );
}
