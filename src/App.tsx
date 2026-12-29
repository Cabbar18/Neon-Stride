import { useEffect, useRef, useState } from 'react';
import { HudOverlay } from './components/HudOverlay';
import { StatusModal } from './components/StatusModal';
import { TitleScreen } from './components/TitleScreen';
import { TouchControls } from './components/TouchControls';
import { GameEngine } from './game/engine';
import { HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  stageIndex: 0,
  stageCount: 3,
  stageName: 'Sector 01 · Rainline Roofs',
  hp: 6,
  maxHp: 6,
  equippedWeapon: null,
  equippedAmmo: 0,
  equippedMaxAmmo: 0,
  weaponCount: 0,
  shards: 0,
  totalShards: 10,
  score: 0,
  bestScore: 0,
  combo: 0,
  comboTimerRatio: 0,
  kills: 0,
  damageTaken: 0,
  elapsedTime: 0,
  dashReady: true,
  bossName: null,
  bossHp: 0,
  bossMaxHp: 0,
  muted: false,
  checkpointReached: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [showTouch, setShowTouch] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 820;
  });
  const manualTouchOverrideRef = useRef<boolean>(false);

  // Mount isolated simulation engine once (never re-created on HUD updates)
  useEffect(() => {
    const mount = mountRef.current;
    const canvas = canvasRef.current;
    if (!mount || !canvas) return;

    const engine = new GameEngine(canvas, (snap) => {
      setHud(snap);
    });
    engineRef.current = engine;
    engine.mount(mount);

    // Support ?autostart=1 to jump directly into active gameplay
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startGame(0);
    }

    // Automatically reveal touch controls on touch input or narrow mobile viewports
    const onFirstTouch = () => {
      if (!manualTouchOverrideRef.current) setShowTouch(true);
    };
    const onResize = () => {
      if (manualTouchOverrideRef.current) return;
      const shouldShow =
        window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 820;
      setShowTouch(shouldShow);
    };
    window.addEventListener('touchstart', onFirstTouch, { once: true, passive: true });
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('touchstart', onFirstTouch);
      window.removeEventListener('resize', onResize);
      engine.unmount();
      engineRef.current = null;
    };
  }, []);

  const showStatusModal =
    hud.phase === 'paused' ||
    hud.phase === 'stage_clear' ||
    hud.phase === 'victory' ||
    hud.phase === 'gameover';

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#0b0e17]">
      {/* Isolated Canvas surface */}
      <div
        ref={mountRef}
        className="absolute inset-0 h-full w-full"
        onMouseDown={(e) => {
          // Allow desktop left-click directly on canvas to slash!
          if (e.button === 0 && hud.phase === 'playing') {
            engineRef.current?.triggerPointerAttack();
          }
        }}
      >
        <canvas
          ref={canvasRef}
          data-testid="game-canvas"
          className="block h-full w-full"
          style={{ touchAction: 'none' }}
        />
      </div>

      {hud.phase === 'title' && (
        <TitleScreen
          onStart={() => engineRef.current?.startGame(0)}
          bestScore={hud.bestScore}
          muted={hud.muted}
          onToggleMute={() => engineRef.current?.toggleMute()}
        />
      )}

      {hud.phase !== 'title' && (
        <HudOverlay
          hud={hud}
          showTouchControls={showTouch}
          onToggleTouch={() => setShowTouch((prev) => !prev)}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onRestart={() => engineRef.current?.restartStage()}
          onTogglePause={() => engineRef.current?.togglePause()}
          onSwitchWeapon={() => engineRef.current?.triggerSwitchWeapon()}
        />
      )}

      {hud.phase === 'playing' && showTouch && (
        <TouchControls
          engineRef={engineRef}
          dashReady={hud.dashReady}
          equippedWeapon={hud.equippedWeapon}
          equippedAmmo={hud.equippedAmmo}
          weaponCount={hud.weaponCount}
        />
      )}

      {showStatusModal && (
        <StatusModal
          hud={hud}
          onResume={() => engineRef.current?.togglePause()}
          onRestart={() => engineRef.current?.restartStage()}
          onNextStage={() => engineRef.current?.nextStage()}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}
    </main>
  );
}
