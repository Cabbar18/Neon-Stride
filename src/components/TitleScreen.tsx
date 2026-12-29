interface TitleScreenProps {
  onStart: () => void;
  bestScore: number;
  muted: boolean;
  onToggleMute: () => void;
}

export function TitleScreen({ onStart, bestScore, muted, onToggleMute }: TitleScreenProps) {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none p-6 sm:p-10">
      {/* Top-right compact audio control */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-md border border-slate-600/60 bg-[#0d1320]/85 text-slate-200 transition-colors hover:border-cyan-400 hover:text-cyan-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
        >
          {muted ? (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <line x1="23" y1="9" x2="17" y2="15" />
              <line x1="17" y1="9" x2="23" y2="15" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <path d="M15.54 8.46a5 5 0 010 7.07" />
              <path d="M19.07 4.93a10 10 0 010 14.14" />
            </svg>
          )}
        </button>
      </div>

      {/* Upper-left calm sky negative space: bespoke inline SVG title lockup & primary Start CTA */}
      <div className="mb-auto mt-6 sm:mt-14 max-w-xl sm:pl-8">
        <svg
          viewBox="0 0 460 124"
          className="w-full max-w-[350px] sm:max-w-[450px] drop-shadow-[0_6px_0_rgba(7,10,18,0.85)]"
          role="img"
          aria-label="Neon Stride"
        >
          {/* Industrial diagonal visor cut accent bar with clean clearance above lettering */}
          <polygon points="8,8 152,8 140,17 8,17" fill="#22d3ee" />
          <polygon points="160,8 188,8 180,17 152,17" fill="#fbbf24" />
          <text
            x="6"
            y="88"
            fontFamily="Barlow Condensed, system-ui, sans-serif"
            fontWeight="800"
            fontSize="82"
            letterSpacing="2"
            fill="#f8fafc"
            stroke="#070a12"
            strokeWidth="6"
            paintOrder="stroke fill"
          >
            NEON
            <tspan fill="#22d3ee"> STRIDE</tspan>
          </text>
          {/* Sleek blade underline */}
          <polygon points="6,102 362,102 384,108 6,108" fill="#f43f5e" />
          <rect x="6" y="112" width="98" height="3" fill="#fbbf24" opacity="0.85" />
        </svg>

        <div className="mt-6 flex flex-wrap items-center gap-4">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="pointer-events-auto inline-flex min-h-[50px] items-center justify-center gap-2.5 rounded-md border border-cyan-300 bg-cyan-400 px-8 py-3 font-display text-xl font-extrabold tracking-wider text-slate-950 shadow-[0_4px_0_#0e7490] transition-transform duration-150 hover:bg-cyan-300 active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
              <polygon points="6,4 20,12 6,20" />
            </svg>
            START GAME
          </button>

          {bestScore > 0 && (
            <div className="font-hud-mono hud-text-shadow text-sm font-medium text-amber-300">
              Best {bestScore.toLocaleString()}
            </div>
          )}
        </div>
      </div>

      {/* Single flat borderless control-hint line in bottom safe margin */}
      <div className="hud-text-shadow text-center font-hud-mono text-[11px] sm:text-xs tracking-wide text-slate-300/90">
        WASD / Arrows Move · Space Jump &amp; Wall-Kick · J / X Slash · K Use Gear · Q Swap · L / Shift Dash · Esc Pause
      </div>
    </div>
  );
}
