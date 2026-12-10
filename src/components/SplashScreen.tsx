import React, { useEffect, useState } from 'react';

interface SplashScreenProps {
  ready: boolean;
  theme: 'light' | 'dark';
}

export default function SplashScreen({ ready, theme }: SplashScreenProps) {
  const [minElapsed, setMinElapsed] = useState(false);
  const [maxElapsed, setMaxElapsed] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [unmounted, setUnmounted] = useState(false);

  // Immediately remove the static HTML first-paint splash on mount for a seamless zero-flicker handoff
  useEffect(() => {
    const initialSplash = document.getElementById('initial-splash');
    if (initialSplash) {
      initialSplash.remove();
    }

    const minTimer = window.setTimeout(() => setMinElapsed(true), 1250);
    // Safety cap so slow networks never trap the user on the splash screen
    const maxTimer = window.setTimeout(() => setMaxElapsed(true), 3200);

    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
    };
  }, []);

  useEffect(() => {
    if ((minElapsed && ready) || maxElapsed) {
      setExiting(true);
      const doneTimer = window.setTimeout(() => setUnmounted(true), 320);
      return () => window.clearTimeout(doneTimer);
    }
  }, [minElapsed, ready, maxElapsed]);

  if (unmounted) return null;

  const isDark = theme === 'dark';

  return (
    <div
      role="status"
      aria-label="TrackBook loading"
      className={[
        'fixed inset-0 z-[9999] flex flex-col items-center justify-center px-6 select-none',
        'transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-[opacity,transform]',
        isDark ? 'bg-black text-slate-100' : 'bg-[#f8fafc] text-slate-900',
        exiting ? 'opacity-0 scale-[1.02] pointer-events-none' : 'opacity-100 scale-100',
      ].join(' ')}
    >
      <div className="flex flex-col items-center text-center max-w-sm w-full">
        {/* Minimal geometric ledger emblem */}
        <div
          className={[
            'w-16 h-16 rounded-2xl flex items-center justify-center mb-6 shadow-lg',
            isDark
              ? 'bg-indigo-500/15 border border-indigo-400/25 shadow-indigo-950/50'
              : 'bg-indigo-600 shadow-indigo-600/20',
          ].join(' ')}
        >
          <svg
            width="30"
            height="30"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className={isDark ? 'text-indigo-400' : 'text-white'}
          >
            <path
              d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19a1 1 0 0 1 1 1v15.5a1.5 1.5 0 0 1-1.5 1.5H6.5A2.5 2.5 0 0 1 4 18.5v-13Z"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            <path
              d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            <path
              d="M8.5 8h7M8.5 11.25h4.75"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* Brand Wordmark */}
        <h1
          className="text-[28px] sm:text-[32px] font-bold tracking-[0.22em] leading-none"
          style={{ fontFamily: "'Montserrat', 'Plus Jakarta Sans', sans-serif" }}
        >
          <span className="text-indigo-600 dark:text-indigo-400">TRACK</span>
          <span className={isDark ? 'text-slate-100' : 'text-slate-900'}>BOOK</span>
        </h1>

        {/* Hairline divider */}
        <div
          className={[
            'w-10 h-[2px] rounded-full my-4',
            isDark ? 'bg-indigo-400/50' : 'bg-indigo-600/40',
          ].join(' ')}
        />

        {/* Tagline */}
        <p
          className={[
            'text-sm sm:text-[15px] font-medium tracking-[0.015em] leading-relaxed text-balance',
            isDark ? 'text-slate-400' : 'text-slate-600',
          ].join(' ')}
        >
          Your Personal and Professional Ledger
        </p>

        {/* Subtle compositor-only loading sweep */}
        <div
          className={[
            'mt-8 w-36 h-[2.5px] rounded-full overflow-hidden relative',
            isDark ? 'bg-zinc-800' : 'bg-slate-200',
          ].join(' ')}
        >
          <div className="absolute inset-y-0 w-1/2 rounded-full bg-indigo-600 dark:bg-indigo-400 animate-splash-sweep" />
        </div>
      </div>
    </div>
  );
}
