import { Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { StormConfig } from '../types/game';

interface PauseModalProps {
  storm: StormConfig;
  muted: boolean;
  onResume: () => void;
  onRestartShift: () => void;
  onToggleMute: () => void;
  onQuitToTitle: () => void;
}

export function PauseModal({
  storm,
  muted,
  onResume,
  onRestartShift,
  onToggleMute,
  onQuitToTitle,
}: PauseModalProps) {
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-[#0b0f1c]/70">
      <div className="w-full max-w-sm bg-[#151b2e] border border-slate-300/15 rounded-2xl p-6 text-slate-100">
        <div className="text-xs font-medium text-amber-400">
          Day {storm.day} · {storm.stormName}
        </div>
        <h2
          className="text-2xl font-extrabold tracking-tight text-slate-50 mt-1"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Shift Paused
        </h2>
        <p className="mt-1.5 text-xs text-slate-400">
          WASD or Arrow keys to steer · Hold Space while turning to drift and charge turbo boost.
        </p>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Resume Shift</span>
          </button>

          <button
            type="button"
            onClick={onRestartShift}
            className="w-full py-2.5 px-4 rounded-lg bg-[#1d253f] hover:bg-[#273152] text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restart Shift</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="w-full py-2.5 px-4 rounded-lg bg-[#1d253f] hover:bg-[#273152] text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
            <span>{muted ? 'Unmute Sound Effects' : 'Mute Sound Effects'}</span>
          </button>

          <button
            type="button"
            onClick={onQuitToTitle}
            className="w-full py-2 px-4 rounded-lg bg-transparent hover:bg-slate-800/70 text-slate-400 hover:text-slate-200 font-medium text-xs transition-colors cursor-pointer mt-1"
          >
            Return to Title Screen
          </button>
        </div>
      </div>
    </div>
  );
}
