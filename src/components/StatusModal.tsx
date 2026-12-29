import { HudSnapshot } from '../game/types';

interface StatusModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onNextStage: () => void;
  onTitle: () => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function StatusModal({ hud, onResume, onRestart, onNextStage, onTitle }: StatusModalProps) {
  const isPause = hud.phase === 'paused';
  const isClear = hud.phase === 'stage_clear';
  const isVictory = hud.phase === 'victory';
  const isDefeat = hud.phase === 'gameover';

  const title = isPause
    ? 'PAUSED'
    : isVictory
      ? 'MISSION COMPLETE'
      : isClear
        ? 'SECTOR CLEARED'
        : 'SYSTEM DOWN';

  const accent = isPause
    ? 'text-cyan-300'
    : isVictory || isClear
      ? 'text-emerald-300'
      : 'text-rose-400';

  const border = isPause
    ? 'border-cyan-500/60'
    : isVictory || isClear
      ? 'border-emerald-500/60'
      : 'border-rose-500/60';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#060912]/72 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="status-modal-title"
        className={`w-full max-w-sm rounded-lg border-2 ${border} bg-[#0e1424] p-6 shadow-[0_14px_40px_rgba(0,0,0,0.65)]`}
      >
        <div className="flex flex-col items-center text-center">
          <div className="font-hud-mono text-xs text-slate-400">
            {hud.stageName}
          </div>
          <h2
            id="status-modal-title"
            className={`mt-1 font-display text-4xl font-extrabold tracking-wide ${accent}`}
          >
            {title}
          </h2>
        </div>

        {/* Focused 3-stat readout strip */}
        <div className="mt-6 grid grid-cols-3 gap-2 border-y border-slate-700/60 py-4 text-center">
          <div>
            <div className="font-hud-mono text-[10px] uppercase tracking-wider text-slate-400">Score</div>
            <div className="mt-0.5 font-hud-mono text-lg font-bold text-slate-50">
              {hud.score.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="font-hud-mono text-[10px] uppercase tracking-wider text-slate-400">Shards</div>
            <div className="mt-0.5 font-hud-mono text-lg font-bold text-amber-300">
              {hud.shards}/{hud.totalShards}
            </div>
          </div>
          <div>
            <div className="font-hud-mono text-[10px] uppercase tracking-wider text-slate-400">
              {isDefeat ? 'Best' : 'Time'}
            </div>
            <div className="mt-0.5 font-hud-mono text-lg font-bold text-cyan-300">
              {isDefeat ? hud.bestScore.toLocaleString() : formatTime(hud.elapsedTime)}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-col gap-2.5">
          {isPause && (
            <button
              type="button"
              onClick={onResume}
              className="min-h-[46px] w-full rounded-md bg-cyan-400 px-4 py-2.5 font-display text-lg font-extrabold tracking-wider text-slate-950 shadow-[0_3px_0_#0e7490] transition-colors hover:bg-cyan-300"
            >
              RESUME
            </button>
          )}

          {isClear && (
            <button
              type="button"
              data-start="true"
              onClick={onNextStage}
              className="min-h-[46px] w-full rounded-md bg-emerald-400 px-4 py-2.5 font-display text-lg font-extrabold tracking-wider text-slate-950 shadow-[0_3px_0_#047857] transition-colors hover:bg-emerald-300"
            >
              NEXT SECTOR
            </button>
          )}

          {(isVictory || isDefeat) && (
            <button
              type="button"
              data-start="true"
              onClick={isVictory ? onNextStage : onRestart}
              className={`min-h-[46px] w-full rounded-md px-4 py-2.5 font-display text-lg font-extrabold tracking-wider text-slate-950 transition-colors ${
                isVictory
                  ? 'bg-emerald-400 shadow-[0_3px_0_#047857] hover:bg-emerald-300'
                  : 'bg-cyan-400 shadow-[0_3px_0_#0e7490] hover:bg-cyan-300'
              }`}
            >
              {isVictory ? 'PLAY AGAIN' : 'TRY AGAIN'}
            </button>
          )}

          {isPause && (
            <button
              type="button"
              onClick={onRestart}
              className="min-h-[44px] w-full rounded-md border border-slate-600 bg-slate-800/80 px-4 py-2 font-display text-base font-bold tracking-wider text-slate-100 transition-colors hover:border-amber-400 hover:text-amber-300"
            >
              RESTART SECTOR
            </button>
          )}

          <button
            type="button"
            onClick={onTitle}
            className="min-h-[42px] w-full rounded-md border border-slate-700/80 bg-transparent px-4 py-2 font-display text-base font-bold tracking-wider text-slate-300 transition-colors hover:border-slate-500 hover:text-white"
          >
            TITLE SCREEN
          </button>
        </div>
      </div>
    </div>
  );
}
