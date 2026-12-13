import { useEffect } from 'react';
import { Volume2, VolumeX, Wrench } from 'lucide-react';
import { SaveData, getStormConfig } from '../types/game';

interface TitleOverlayProps {
  save: SaveData;
  onStartShift: () => void;
  onOpenGarage: () => void;
  onToggleMute: () => void;
}

export function TitleOverlay({ save, onStartShift, onOpenGarage, onToggleMute }: TitleOverlayProps) {
  const storm = getStormConfig(save.day);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onStartShift();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onStartShift]);

  return (
    <div className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between p-6 md:p-10">
      {/* Subtle top-left gradient scrim for 4.5:1 contrast over twilight town */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 18% 26%, rgba(16, 21, 38, 0.72) 0%, rgba(16, 21, 38, 0.28) 44%, rgba(16, 21, 38, 0.0) 76%)',
        }}
      />

      {/* Top Row: Mute toggle */}
      <div className="relative flex items-start justify-between">
        <div className="pointer-events-auto max-w-lg pt-2">
          {/* Bespoke inline SVG Title Lockup */}
          <div className="flex items-center gap-3.5 mb-3">
            <svg
              width="44"
              height="44"
              viewBox="0 0 44 44"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect width="44" height="44" rx="10" fill="#1C233B" stroke="rgba(245,158,11,0.45)" strokeWidth="1.5" />
              <path d="M8 29L17 15L24 24L29 18L36 29H8Z" fill="#7F95B8" opacity="0.45" />
              <path d="M12 29H31L34 24H26L23 19H14L12 29Z" fill="#F59E0B" />
              <path d="M31 29L36 25V31H31V29Z" fill="#E2EAF6" />
              <circle cx="17" cy="30.5" r="2.6" fill="#0F1424" stroke="#E2EAF6" strokeWidth="1.3" />
              <circle cx="27" cy="30.5" r="2.6" fill="#0F1424" stroke="#E2EAF6" strokeWidth="1.3" />
            </svg>
            <span className="text-xs font-medium tracking-wide text-amber-300/90">
              Day {storm.day} · {storm.stormName}
            </span>
          </div>

          <h1
            className="text-4xl md:text-6xl font-extrabold tracking-tight text-slate-50 leading-[1.04]"
            style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
          >
            Alpenglow Plow Co.
          </h1>

          <p className="mt-3 text-sm md:text-base text-slate-300 max-w-md leading-relaxed">
            Carve clean roads through twilight snowdrifts, chain wide arcade drifts for combo coins, and upgrade your mountain rig.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onStartShift}
              className="px-6 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 active:translate-y-px text-slate-950 font-bold text-sm md:text-base transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
            >
              Start Day {storm.day} Shift
            </button>

            <button
              type="button"
              onClick={onOpenGarage}
              className="px-4 py-3 rounded-lg bg-[#192036]/95 hover:bg-[#232c48] text-slate-100 border border-slate-300/15 font-semibold text-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
            >
              <Wrench className="w-4 h-4 text-amber-400" />
              <span>Garage</span>
              <span className="font-mono tabular-nums text-amber-300">${save.coins}</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={save.muted ? 'Unmute sound effects' : 'Mute sound effects'}
          className="pointer-events-auto w-10 h-10 rounded-lg bg-[#161c30]/90 hover:bg-[#202844] border border-slate-300/15 flex items-center justify-center text-slate-200 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          {save.muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
        </button>
      </div>

      {/* Bottom single-line control hint */}
      <div className="relative flex items-center justify-between text-xs text-slate-300/90">
        <div className="px-3.5 py-2 rounded-lg bg-[#131828]/90 border border-slate-300/10 whitespace-nowrap">
          WASD / Arrows Drive · Space Drift & Boost · Esc Pause
        </div>
        {save.bestScore > 0 && (
          <div className="hidden sm:block px-3.5 py-2 rounded-lg bg-[#131828]/90 border border-slate-300/10 font-mono tabular-nums text-slate-200 whitespace-nowrap">
            Best Shift {save.bestScore.toLocaleString()}
          </div>
        )}
      </div>
    </div>
  );
}
