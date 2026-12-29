import { useRef, useState } from 'react';
import { GameEngine } from '../game/engine';
import { WEAPON_SPECS, WeaponKind } from '../game/types';

interface TouchControlsProps {
  engineRef: React.RefObject<GameEngine | null>;
  dashReady: boolean;
  equippedWeapon: WeaponKind | null;
  equippedAmmo: number;
  weaponCount: number;
}

/**
 * Multi-touch ergonomic controls inspired by modern action platformers:
 * - Left thumb: continuous sliding pad (slide smoothly between Left/Right/Down without lifting)
 * - Right thumb: curved arc of distinct >= 48px-68px action triggers
 */
export function TouchControls({
  engineRef,
  dashReady,
  equippedWeapon,
  equippedAmmo,
  weaponCount,
}: TouchControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const padPointerId = useRef<number | null>(null);
  const jumpPointerId = useRef<number | null>(null);

  const [moveVis, setMoveVis] = useState({ left: false, right: false, down: false, knobX: 0, knobY: 0 });
  const [jumpActive, setJumpActive] = useState(false);
  const [atkActive, setAtkActive] = useState(false);
  const [dashActive, setDashActive] = useState(false);
  const [fireActive, setFireActive] = useState(false);

  const updatePadFromPointer = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dead = 12;
    const maxR = Math.min(rect.width, rect.height) * 0.34;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, maxR);
    const ang = Math.atan2(dy, dx);
    const left = dx < -dead;
    const right = dx > dead;
    const down = dy > 26 && Math.abs(dy) > Math.abs(dx) * 0.55;

    setMoveVis({
      left,
      right,
      down,
      knobX: dist > 1 ? Math.cos(ang) * clampedDist : 0,
      knobY: dist > 1 ? Math.sin(ang) * clampedDist : 0,
    });
    engineRef.current?.setTouchMove(left, right, down);
  };

  const resetPad = () => {
    padPointerId.current = null;
    setMoveVis({ left: false, right: false, down: false, knobX: 0, knobY: 0 });
    engineRef.current?.setTouchMove(false, false, false);
  };

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-20 pointer-events-none flex items-end justify-between px-4 pb-4 sm:px-7 sm:pb-6"
      style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
    >
      {/* Left Thumb: Continuous Sliding D-Pad */}
      <div
        ref={padRef}
        role="group"
        aria-label="Movement pad"
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          padPointerId.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          updatePadFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (padPointerId.current !== e.pointerId) return;
          e.preventDefault();
          updatePadFromPointer(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (padPointerId.current !== e.pointerId) return;
          resetPad();
        }}
        onPointerCancel={(e) => {
          if (padPointerId.current !== e.pointerId) return;
          resetPad();
        }}
        style={{ touchAction: 'none' }}
        className="pointer-events-auto relative flex h-32 w-32 sm:h-36 sm:w-36 items-center justify-center rounded-full border-2 border-slate-400/35 bg-[#0b1120]/65"
      >
        {/* Direction arrows */}
        <svg viewBox="0 0 24 24" className={`absolute left-3 h-5 w-5 transition-colors ${moveVis.left ? 'text-cyan-300' : 'text-slate-400/70'}`} fill="currentColor">
          <polygon points="15,5 6,12 15,19" />
        </svg>
        <svg viewBox="0 0 24 24" className={`absolute right-3 h-5 w-5 transition-colors ${moveVis.right ? 'text-cyan-300' : 'text-slate-400/70'}`} fill="currentColor">
          <polygon points="9,5 18,12 9,19" />
        </svg>
        <svg viewBox="0 0 24 24" className={`absolute bottom-2.5 h-4 w-4 transition-colors ${moveVis.down ? 'text-amber-300' : 'text-slate-500/65'}`} fill="currentColor">
          <polygon points="5,9 12,17 19,9" />
        </svg>

        {/* Thumb puck */}
        <div
          className="h-12 w-12 rounded-full border-2 border-cyan-300/75 bg-slate-800/85 shadow-[0_3px_0_rgba(7,10,18,0.8)]"
          style={{
            transform: `translate(${moveVis.knobX}px, ${moveVis.knobY}px)`,
          }}
        />
      </div>

      {/* Right Thumb: Ergonomic Combat & Jump Cluster */}
      <div className="pointer-events-auto relative flex h-36 w-44 sm:h-40 sm:w-48 items-end justify-end">
        {/* Level-found Weapon / Special Ability Trigger (upper-left arc) */}
        <button
          type="button"
          aria-label={equippedWeapon ? `Use ${WEAPON_SPECS[equippedWeapon].name}` : 'No weapon equipped'}
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setFireActive(true);
            engineRef.current?.triggerTouchFire();
          }}
          onPointerUp={() => setFireActive(false)}
          onPointerCancel={() => setFireActive(false)}
          onPointerLeave={() => setFireActive(false)}
          style={{ touchAction: 'none' }}
          className={`absolute right-[108px] bottom-[72px] flex h-[50px] w-[50px] flex-col items-center justify-center rounded-full border-2 font-display text-[11px] font-extrabold leading-none tracking-wider transition-transform duration-75 ${
            fireActive && equippedWeapon
              ? 'scale-90 border-amber-200 bg-amber-400/90 text-slate-950'
              : equippedWeapon
                ? 'border-amber-400/90 bg-[#0d1320]/80 text-amber-200'
                : 'border-slate-600/45 bg-[#0d1320]/45 text-slate-500'
          }`}
        >
          <span>{equippedWeapon ? WEAPON_SPECS[equippedWeapon].shortLabel : 'GEAR'}</span>
          {equippedWeapon && (
            <span className="font-hud-mono text-[9px] text-slate-200">{equippedAmmo}</span>
          )}
        </button>

        {/* Swap Gear button (shown when carrying 2+ weapons) */}
        {weaponCount > 1 && (
          <button
            type="button"
            aria-label="Switch equipped weapon"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              engineRef.current?.triggerSwitchWeapon();
            }}
            style={{ touchAction: 'none' }}
            className="absolute right-[144px] bottom-[126px] flex h-10 w-10 items-center justify-center rounded-full border border-cyan-400/80 bg-[#0d1320]/85 font-display text-[10px] font-extrabold text-cyan-200"
          >
            SWAP
          </button>
        )}

        {/* Dash (left bottom) */}
        <button
          type="button"
          aria-label="Dash"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDashActive(true);
            engineRef.current?.triggerTouchDash();
          }}
          onPointerUp={() => setDashActive(false)}
          onPointerCancel={() => setDashActive(false)}
          onPointerLeave={() => setDashActive(false)}
          style={{ touchAction: 'none' }}
          className={`absolute right-[98px] bottom-[8px] flex h-[54px] w-[54px] items-center justify-center rounded-full border-2 font-display text-xs font-extrabold tracking-wider transition-transform duration-75 ${
            dashActive
              ? 'scale-90 border-sky-200 bg-sky-400/90 text-slate-950'
              : dashReady
                ? 'border-sky-400/80 bg-[#0d1320]/75 text-sky-300'
                : 'border-slate-600/50 bg-[#0d1320]/55 text-slate-500'
          }`}
        >
          DASH
        </button>

        {/* Katana Slash / Deflect (upper right) */}
        <button
          type="button"
          aria-label="Slash attack"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setAtkActive(true);
            engineRef.current?.triggerTouchAttack();
          }}
          onPointerUp={() => setAtkActive(false)}
          onPointerCancel={() => setAtkActive(false)}
          onPointerLeave={() => setAtkActive(false)}
          style={{ touchAction: 'none' }}
          className={`absolute right-[24px] bottom-[78px] flex h-[60px] w-[60px] items-center justify-center rounded-full border-2 font-display text-sm font-extrabold tracking-wider transition-transform duration-75 ${
            atkActive
              ? 'scale-90 border-rose-200 bg-rose-500/90 text-white'
              : 'border-rose-400/85 bg-[#1c0c14]/75 text-rose-200'
          }`}
        >
          ATK
        </button>

        {/* Primary Jump / Wall-Kick (bottom right, largest target) */}
        <button
          type="button"
          aria-label="Jump"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            jumpPointerId.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            setJumpActive(true);
            engineRef.current?.setTouchJump(true);
          }}
          onPointerUp={(e) => {
            if (jumpPointerId.current !== e.pointerId) return;
            jumpPointerId.current = null;
            setJumpActive(false);
            engineRef.current?.setTouchJump(false);
          }}
          onPointerCancel={(e) => {
            if (jumpPointerId.current !== e.pointerId) return;
            jumpPointerId.current = null;
            setJumpActive(false);
            engineRef.current?.setTouchJump(false);
          }}
          style={{ touchAction: 'none' }}
          className={`absolute right-[4px] bottom-[4px] flex h-[68px] w-[68px] items-center justify-center rounded-full border-2 font-display text-base font-extrabold tracking-wider transition-transform duration-75 ${
            jumpActive
              ? 'scale-92 border-cyan-100 bg-cyan-400/90 text-slate-950'
              : 'border-cyan-400/90 bg-[#08202c]/80 text-cyan-200'
          }`}
        >
          JUMP
        </button>
      </div>
    </div>
  );
}
