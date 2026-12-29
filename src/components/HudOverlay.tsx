import { useEffect, useState } from 'react';
import { HudSnapshot, WEAPON_SPECS, WeaponKind } from '../game/types';

interface HudOverlayProps {
  hud: HudSnapshot;
  showTouchControls: boolean;
  onToggleTouch: () => void;
  onToggleMute: () => void;
  onRestart: () => void;
  onTogglePause: () => void;
  onSwitchWeapon: () => void;
}

function WeaponIcon({ kind, color }: { kind: WeaponKind; color: string }) {
  if (kind === 'blaster') {
    return (
      <svg viewBox="0 0 28 20" className="h-4 w-5 shrink-0" aria-hidden="true">
        <rect x="2" y="4" width="22" height="7" rx="2" fill={color} stroke="#070a12" strokeWidth="1.8" />
        <rect x="5" y="11" width="5" height="6" fill="#0f172a" stroke="#070a12" strokeWidth="1.2" />
        <rect x="17" y="6" width="5" height="2.5" fill="#e0f2fe" />
      </svg>
    );
  }
  if (kind === 'scatter') {
    return (
      <svg viewBox="0 0 28 20" className="h-4 w-5 shrink-0" aria-hidden="true">
        <rect x="2" y="3" width="21" height="9" rx="2" fill={color} stroke="#070a12" strokeWidth="1.8" />
        <rect x="4" y="12" width="6" height="5" fill="#0f172a" stroke="#070a12" strokeWidth="1.2" />
        <rect x="12" y="8" width="9" height="3" fill="#0f172a" />
      </svg>
    );
  }
  if (kind === 'rail') {
    return (
      <svg viewBox="0 0 28 20" className="h-4 w-5 shrink-0" aria-hidden="true">
        <rect x="1" y="4" width="26" height="4" rx="1" fill={color} stroke="#070a12" strokeWidth="1.6" />
        <rect x="1" y="11" width="23" height="3.5" rx="1" fill={color} stroke="#070a12" strokeWidth="1.6" />
        <rect x="8" y="8" width="16" height="2" fill="#ffffff" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <polygon points="12,2 21,7 21,17 12,22 3,17 3,7" fill={color} stroke="#070a12" strokeWidth="2" />
      <circle cx="12" cy="12" r="4.5" fill="#064e3b" />
      <circle cx="12" cy="12" r="2" fill="#a7f3d0" />
    </svg>
  );
}

export function HudOverlay({
  hud,
  showTouchControls,
  onToggleTouch,
  onToggleMute,
  onRestart,
  onTogglePause,
  onSwitchWeapon,
}: HudOverlayProps) {
  // Delayed trailing damage ghost bar for boss vitality
  const [bossGhost, setBossGhost] = useState(hud.bossHp);

  useEffect(() => {
    if (hud.bossHp >= bossGhost) {
      setBossGhost(hud.bossHp);
      return;
    }
    const timer = window.setTimeout(() => {
      setBossGhost(hud.bossHp);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [hud.bossHp, bossGhost]);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-5">
      {/* Top perimeter HUD row (keeps central playfield >= 85% unobstructed) */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-left: Vitality sockets, Energy pips & Shard counter */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5">
            {Array.from({ length: hud.maxHp }).map((_, i) => {
              const filled = i < hud.hp;
              const low = filled && hud.hp <= 2;
              return (
                <svg
                  key={i}
                  viewBox="0 0 24 24"
                  className="h-4 w-4 sm:h-6 sm:w-6 drop-shadow-[0_2px_0_rgba(7,10,18,0.9)]"
                  aria-hidden="true"
                >
                  {/* Dark outer silhouette socket */}
                  <polygon
                    points="12,2 21,7 21,17 12,22 3,17 3,7"
                    fill={filled ? (low ? '#f43f5e' : '#22d3ee') : 'rgba(15,23,42,0.78)'}
                    stroke="#070a12"
                    strokeWidth="2.5"
                  />
                  {/* Interior highlight */}
                  {filled ? (
                    <polygon
                      points="12,5 17,8 12,11 7,8"
                      fill={low ? '#fecdd3' : '#cffafe'}
                      opacity="0.85"
                    />
                  ) : (
                    <polygon
                      points="12,6.5 16.5,9 16.5,15 12,17.5 7.5,15 7.5,9"
                      fill="none"
                      stroke="#475569"
                      strokeWidth="1.2"
                    />
                  )}
                </svg>
              );
            })}
            <span className="sr-only">
              HP {hud.hp} of {hud.maxHp}
            </span>
          </div>

          {/* Level-found Weapon / Special Ability Slot + Shard counter */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {hud.equippedWeapon ? (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  if (hud.weaponCount > 1) onSwitchWeapon();
                }}
                aria-label={`Equipped ${WEAPON_SPECS[hud.equippedWeapon].name}, ${hud.equippedAmmo} ammo remaining`}
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded border border-slate-600/80 bg-[#0d1320]/90 px-2 py-0.5 text-left transition-colors hover:border-cyan-400"
              >
                <WeaponIcon
                  kind={hud.equippedWeapon}
                  color={WEAPON_SPECS[hud.equippedWeapon].color}
                />
                <span
                  className="font-display text-xs sm:text-sm font-extrabold tracking-wide leading-none whitespace-nowrap"
                  style={{ color: WEAPON_SPECS[hud.equippedWeapon].color }}
                >
                  {WEAPON_SPECS[hud.equippedWeapon].name.toUpperCase()}
                </span>
                <span
                  className={`font-hud-mono text-[11px] font-bold leading-none ${
                    hud.equippedAmmo <= 1 ? 'text-rose-400' : 'text-slate-100'
                  }`}
                >
                  {hud.equippedAmmo}/{hud.equippedMaxAmmo}
                </span>
                <span className="hidden sm:inline font-hud-mono text-[10px] text-slate-400">
                  [K]
                </span>
                {hud.weaponCount > 1 && (
                  <span className="font-hud-mono text-[10px] text-amber-300">
                    [Q]
                  </span>
                )}
              </button>
            ) : (
              <div
                aria-label="No weapon equipped"
                className="inline-flex items-center gap-1.5 rounded border border-dashed border-slate-600/70 bg-[#0d1320]/65 px-2 py-0.5 font-hud-mono text-[10px] sm:text-[11px] text-slate-400 whitespace-nowrap"
              >
                <span>NO GEAR</span>
                <span className="hidden sm:inline text-slate-500">· Find in level</span>
              </div>
            )}

            <div className="flex items-center gap-1 font-hud-mono hud-text-shadow text-[11px] sm:text-xs font-bold text-amber-300">
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" aria-hidden="true">
                <polygon points="12,2 20,12 12,22 4,12" fill="#fbbf24" stroke="#070a12" strokeWidth="2" />
              </svg>
              <span>
                {hud.shards}/{hud.totalShards}
              </span>
            </div>
          </div>

          {/* Compact stage label */}
          <div className="hud-text-shadow font-hud-mono text-[10px] sm:text-[11px] font-medium text-slate-300/85 whitespace-nowrap">
            {hud.stageName}
          </div>
        </div>

        {/* Top-center: Boss vitality bar (visible only during Boss fight) */}
        {hud.bossName && hud.bossMaxHp > 0 && (
          <div className="hidden sm:flex flex-col items-center gap-1 w-64 md:w-80 pt-1">
            <div className="hud-text-shadow font-display text-sm font-extrabold tracking-widest text-rose-300">
              {hud.bossName}
            </div>
            <div className="relative h-3.5 w-full overflow-hidden rounded-sm border-2 border-[#070a12] bg-slate-950/90">
              <div
                className="absolute inset-y-0 left-0 bg-amber-300/70 transition-all duration-300"
                style={{ width: `${Math.max(0, (bossGhost / hud.bossMaxHp) * 100)}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 bg-rose-500 transition-all duration-75"
                style={{ width: `${Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Top-right: Score, Combo & compact square utility buttons */}
        <div className="flex flex-col-reverse items-end gap-1.5 sm:flex-row sm:items-start sm:gap-4">
          <div className="flex flex-col items-end">
            <div className="hud-text-shadow font-hud-mono text-base sm:text-2xl font-bold leading-none text-slate-50">
              {hud.score.toLocaleString()}
            </div>
            {hud.combo >= 2 && (
              <div className="mt-1 flex flex-col items-end gap-0.5">
                <span className="hud-text-shadow font-display text-sm font-extrabold tracking-wide text-amber-300 leading-none">
                  {hud.combo} HIT
                </span>
                <div className="h-1 w-14 overflow-hidden rounded-sm bg-slate-950/80">
                  <div
                    className="h-full bg-amber-400 origin-left"
                    style={{ transform: `scaleX(${Math.max(0, hud.comboTimerRatio)})` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleTouch();
              }}
              aria-label={showTouchControls ? 'Hide touch controls' : 'Show touch controls'}
              title="Toggle touch controls"
              className={`pointer-events-auto flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-md border transition-colors ${
                showTouchControls
                  ? 'border-cyan-400 bg-cyan-950/85 text-cyan-300'
                  : 'border-slate-600/70 bg-[#0d1320]/85 text-slate-300 hover:border-cyan-400 hover:text-cyan-200'
              }`}
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-5 sm:w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="6" width="20" height="12" rx="3" />
                <path d="M6 12h4M8 10v4" />
                <circle cx="15" cy="11" r="1" fill="currentColor" />
                <circle cx="18" cy="13" r="1" fill="currentColor" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              title="Mute (M)"
              className="pointer-events-auto flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-md border border-slate-600/70 bg-[#0d1320]/85 text-slate-200 transition-colors hover:border-cyan-400 hover:text-cyan-300"
            >
              {hud.muted ? (
                <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-5 sm:w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <line x1="23" y1="9" x2="17" y2="15" />
                  <line x1="17" y1="9" x2="23" y2="15" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-5 sm:w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path d="M15.54 8.46a5 5 0 010 7.07" />
                </svg>
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              aria-label="Restart sector"
              title="Restart (R)"
              className="pointer-events-auto flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-md border border-slate-600/70 bg-[#0d1320]/85 text-slate-200 transition-colors hover:border-amber-400 hover:text-amber-300"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-5 sm:w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              aria-label="Pause game"
              title="Pause (Esc)"
              className="pointer-events-auto flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-md border border-slate-600/70 bg-[#0d1320]/85 text-slate-200 transition-colors hover:border-cyan-400 hover:text-cyan-300"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 sm:h-5 sm:w-5" fill="currentColor">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile compact boss bar */}
      {hud.bossName && hud.bossMaxHp > 0 && (
        <div className="flex sm:hidden flex-col items-center gap-1 mx-auto w-56 mb-auto mt-1">
          <div className="hud-text-shadow font-display text-xs font-extrabold tracking-widest text-rose-300">
            {hud.bossName}
          </div>
          <div className="relative h-2.5 w-full overflow-hidden rounded-sm border border-[#070a12] bg-slate-950/90">
            <div
              className="absolute inset-y-0 left-0 bg-amber-300/70 transition-all duration-300"
              style={{ width: `${Math.max(0, (bossGhost / hud.bossMaxHp) * 100)}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 bg-rose-500"
              style={{ width: `${Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100)}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
