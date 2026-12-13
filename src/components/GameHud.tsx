import { Pause, Volume2, VolumeX } from 'lucide-react';
import { HudSnapshot, StormConfig } from '../types/game';
import { VirtualControlsState } from '../game/SnowPlowWorld';

interface GameHudProps {
  hud: HudSnapshot;
  storm: StormConfig;
  totalCoins: number;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onFinishEarly: () => void;
  onVirtualControl: (next: Partial<VirtualControlsState>) => void;
}

export function GameHud({
  hud,
  storm,
  totalCoins,
  muted,
  onToggleMute,
  onPause,
  onFinishEarly,
  onVirtualControl,
}: GameHudProps) {
  const progressWidth = Math.min(100, Math.max(0, hud.clearedPercent));
  const targetMarkerLeft = Math.min(98, Math.max(5, hud.targetPercent));
  const lowTime = hud.timeRemaining <= 15;
  const mins = Math.floor(hud.timeRemaining / 60);
  const secs = hud.timeRemaining % 60;
  const timeFormatted = `${mins}:${secs.toString().padStart(2, '0')}`;

  return (
    <div className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 md:p-5">
      {/* Top Perimeter Clusters */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Shift Target & Snow Cleared Progress */}
        <div className="bg-[#131828]/90 border border-slate-300/15 rounded-xl px-4 py-3 min-w-[235px] max-w-[280px]">
          <div className="flex items-center justify-between gap-3 text-xs text-slate-300">
            <span className="truncate font-medium">
              Day {storm.day} · {storm.stormName}
            </span>
            <span
              className={`font-mono tabular-nums font-bold ${
                lowTime ? 'text-amber-400' : 'text-slate-100'
              }`}
            >
              {timeFormatted}
            </span>
          </div>

          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-xs text-slate-400">Roads Cleared</span>
            <div className="font-mono tabular-nums text-sm font-bold text-slate-50">
              <span className={hud.targetReached ? 'text-emerald-400' : 'text-sky-300'}>
                {hud.clearedPercent}%
              </span>
              <span className="text-slate-500 font-normal"> / {hud.targetPercent}%</span>
            </div>
          </div>

          {/* Crisp Progress Bar with Target Notch */}
          <div className="relative mt-1.5 h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-[width] duration-150 ${
                hud.targetReached ? 'bg-emerald-400' : 'bg-sky-400'
              }`}
              style={{ width: `${progressWidth}%` }}
            />
            <div
              aria-hidden="true"
              className="absolute top-0 bottom-0 w-0.5 bg-amber-400"
              style={{ left: `${targetMarkerLeft}%` }}
            />
          </div>

          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
            <span>
              Drifts {hud.moundsCleared}/{hud.totalMounds}
            </span>
            <span>{hud.speedKmh} km/h</span>
          </div>

          {hud.targetReached && (
            <button
              type="button"
              onClick={onFinishEarly}
              className="pointer-events-auto mt-2.5 w-full py-1.5 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              Complete Shift & Open Shop
            </button>
          )}
        </div>

        {/* Top-Center Floating Event Popup */}
        {hud.popupText && (
          <div
            key={hud.popupId}
            className="hidden sm:block bg-[#192038]/95 border border-amber-400/40 rounded-lg px-4 py-2 text-xs font-bold tracking-wide text-amber-300 whitespace-nowrap"
          >
            {hud.popupText}
          </div>
        )}

        {/* Top-Right: Score, Coins & Controls */}
        <div className="flex items-start gap-2.5">
          <div className="bg-[#131828]/90 border border-slate-300/15 rounded-xl px-4 py-2.5 text-right">
            <div className="flex items-center justify-end gap-3 text-xs text-slate-400">
              <span>Score</span>
              <span aria-hidden="true">·</span>
              <span>Bank</span>
            </div>
            <div className="mt-0.5 flex items-baseline justify-end gap-3 font-mono tabular-nums">
              <span className="text-base font-bold text-slate-50">
                {hud.score.toLocaleString()}
              </span>
              <span className="text-sm font-bold text-amber-400">
                ${(totalCoins + hud.shiftCoins).toLocaleString()}
              </span>
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="w-10 h-10 rounded-xl bg-[#131828]/90 hover:bg-[#1e2640] border border-slate-300/15 flex items-center justify-center text-slate-200 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
            </button>
            <button
              type="button"
              onClick={onPause}
              aria-label="Pause game"
              className="w-10 h-10 rounded-xl bg-[#131828]/90 hover:bg-[#1e2640] border border-slate-300/15 flex items-center justify-center text-slate-200 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Perimeter: Active Drift/Boost Meter + Touch Controls on small screens */}
      <div className="flex items-end justify-between gap-4">
        {/* Touch Controls (visible on small touch devices) */}
        <div className="pointer-events-auto flex md:hidden items-center gap-2">
          <button
            type="button"
            onPointerDown={() => onVirtualControl({ steer: 1 })}
            onPointerUp={() => onVirtualControl({ steer: 0 })}
            onPointerLeave={() => onVirtualControl({ steer: 0 })}
            className="w-12 h-12 rounded-xl bg-[#131828]/90 border border-slate-300/20 text-slate-100 font-bold text-sm"
          >
            ◀
          </button>
          <button
            type="button"
            onPointerDown={() => onVirtualControl({ steer: -1 })}
            onPointerUp={() => onVirtualControl({ steer: 0 })}
            onPointerLeave={() => onVirtualControl({ steer: 0 })}
            className="w-12 h-12 rounded-xl bg-[#131828]/90 border border-slate-300/20 text-slate-100 font-bold text-sm"
          >
            ▶
          </button>
        </div>

        {/* Center Drift & Boost Indicator (shown only while drifting or boosting) */}
        <div className="mx-auto flex flex-col items-center gap-2">
          {(hud.isDrifting || hud.isBoosting) && (
            <div className="bg-[#131828]/95 border border-amber-400/45 rounded-xl px-5 py-2.5 min-w-[220px] text-center">
              <div className="flex items-center justify-between gap-4 text-xs font-mono tabular-nums">
                <span className="font-bold text-amber-400">
                  {hud.isBoosting ? 'TURBO BOOST' : `x${hud.comboMultiplier} DRIFT`}
                </span>
                {hud.pendingComboScore > 0 && (
                  <span className="text-slate-100 font-bold">
                    +{hud.pendingComboScore}
                  </span>
                )}
              </div>
              <div className="mt-1.5 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-[width] duration-75 ${
                    hud.isBoosting
                      ? 'bg-sky-400'
                      : hud.turboCharge >= 0.35
                      ? 'bg-amber-400'
                      : 'bg-slate-400'
                  }`}
                  style={{ width: `${hud.isBoosting ? 100 : Math.round(hud.turboCharge * 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Mobile Throttle & Drift */}
        <div className="pointer-events-auto flex md:hidden items-center gap-2">
          <button
            type="button"
            onPointerDown={() => onVirtualControl({ drift: true })}
            onPointerUp={() => onVirtualControl({ drift: false })}
            onPointerLeave={() => onVirtualControl({ drift: false })}
            className="px-3.5 h-12 rounded-xl bg-amber-500/90 text-slate-950 font-bold text-xs"
          >
            DRIFT
          </button>
          <button
            type="button"
            onPointerDown={() => onVirtualControl({ throttle: 1 })}
            onPointerUp={() => onVirtualControl({ throttle: 0 })}
            onPointerLeave={() => onVirtualControl({ throttle: 0 })}
            className="px-4 h-12 rounded-xl bg-sky-500/90 text-slate-950 font-bold text-xs"
          >
            GAS
          </button>
        </div>
      </div>
    </div>
  );
}
