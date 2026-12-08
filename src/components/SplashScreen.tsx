import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';

interface SplashScreenProps {
  onComplete: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete }) => {
  const [phase, setPhase] = useState<'dark' | 'light' | 'writing' | 'tagline' | 'glow' | 'exit'>('dark');
  const [launchScale] = useState(() =>
    typeof window !== 'undefined' && window.sessionStorage.getItem('flick_splash_seen') === 'true'
      ? 0.4
      : 1
  );

  useEffect(() => {
    const timers = [
      window.setTimeout(() => setPhase('light'), Math.round(180 * launchScale)),
      window.setTimeout(() => setPhase('writing'), Math.round(420 * launchScale)),
      window.setTimeout(() => setPhase('tagline'), Math.round(3050 * launchScale)),
      window.setTimeout(() => setPhase('glow'), Math.round(3650 * launchScale)),
      window.setTimeout(() => {
        setPhase('exit');
        window.sessionStorage.setItem('flick_splash_seen', 'true');
      }, Math.round(4250 * launchScale)),
      window.setTimeout(() => onComplete(), Math.round(4750 * launchScale)),
    ];

    return () => timers.forEach(clearTimeout);
  }, [onComplete, launchScale]);

  const writingDuration = 2.6 * launchScale;

  const particles = [
    { x: '18%', y: '28%', size: 3, delay: 0.1 },
    { x: '78%', y: '24%', size: 4, delay: 0.4 },
    { x: '26%', y: '72%', size: 3, delay: 0.6 },
    { x: '72%', y: '68%', size: 2.5, delay: 0.3 },
    { x: '54%', y: '18%', size: 2, delay: 0.8 },
    { x: '42%', y: '80%', size: 3.5, delay: 0.5 },
  ];

  return (
    <AnimatePresence>
      {phase !== 'exit' && (
        <motion.div
          key="flick-splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.03 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#05070C] text-[#F8FAFC]"
        >
          {/* Subtle animated ambient gradient */}
          <motion.div
            aria-hidden="true"
            animate={{
              opacity: phase === 'dark' ? 0 : [0.22, 0.38, 0.28],
              scale: phase === 'dark' ? 0.6 : [1, 1.08, 1],
            }}
            transition={{ duration: 3.4, ease: 'easeInOut' }}
            className="pointer-events-none absolute h-[480px] w-[480px] rounded-full bg-[radial-gradient(circle,rgba(255,90,31,0.34)_0%,rgba(245,158,11,0.16)_45%,transparent_72%)] blur-3xl"
          />

          {/* Soft futuristic floating particles */}
          {phase !== 'dark' &&
            particles.map((p, i) => (
              <motion.span
                key={i}
                aria-hidden="true"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: [0, 0.55, 0.25], y: [12, -16, -24] }}
                transition={{ duration: 3.2, delay: p.delay, ease: 'easeOut' }}
                style={{ left: p.x, top: p.y, width: p.size, height: p.size }}
                className="pointer-events-none absolute rounded-full bg-orange-300/85 shadow-[0_0_12px_rgba(255,90,31,0.75)]"
              />
            ))}

          {/* Center handwritten Flick logo */}
          <div className="relative flex flex-col items-center px-6">
            <div className="relative flex items-center justify-center">
              {/* Gentle glow behind completed logo */}
              <motion.div
                aria-hidden="true"
                animate={{
                  opacity: phase === 'glow' ? 0.75 : phase === 'tagline' ? 0.35 : 0,
                  scale: phase === 'glow' ? 1.12 : 0.95,
                }}
                transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-r from-blue-500/40 via-sky-400/30 to-blue-600/40 blur-2xl"
              />

              {/* Smooth slow left-to-right cursive reveal with luminous blue pen trail */}
              <div className="relative overflow-hidden py-3 px-4">
                <motion.div
                  initial={{ clipPath: 'inset(0 100% 0 0)' }}
                  animate={
                    phase === 'dark' || phase === 'light'
                      ? { clipPath: 'inset(0 100% 0 0)' }
                      : { clipPath: 'inset(0 0% 0 0)' }
                  }
                  transition={{ duration: writingDuration, ease: [0.37, 0, 0.63, 1] }}
                  className="relative"
                >
                  <span
                    className="font-splash select-none text-7xl sm:text-8xl tracking-normal text-sky-400 drop-shadow-[0_0_28px_rgba(59,130,246,0.8)]"
                    style={{ lineHeight: 1.15 }}
                  >
                    Flick
                  </span>
                </motion.div>

                {/* Luminous blue pen tip trailing left-to-right during slow writing */}
                {phase === 'writing' && (
                  <motion.div
                    aria-hidden="true"
                    initial={{ left: '4%', opacity: 0 }}
                    animate={{ left: '94%', opacity: [0, 1, 1, 0] }}
                    transition={{ duration: writingDuration, ease: [0.37, 0, 0.63, 1] }}
                    className="pointer-events-none absolute top-1/2 -translate-y-1/2 h-3 w-3 rounded-full bg-sky-300 shadow-[0_0_18px_6px_rgba(59,130,246,0.85)]"
                  />
                )}
              </div>
            </div>

            {/* Tagline fades in after logo completes */}
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={
                phase === 'tagline' || phase === 'glow'
                  ? { opacity: 1, y: 0 }
                  : { opacity: 0, y: 10 }
              }
              transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
              className="mt-3 text-center text-sm sm:text-base font-medium tracking-wide text-slate-300"
            >
              Every new creator has a chance.
            </motion.p>
          </div>

          <button
            type="button"
            onClick={() => {
              window.sessionStorage.setItem('flick_splash_seen', 'true');
              setPhase('exit');
              window.setTimeout(onComplete, 200);
            }}
            className="absolute bottom-8 right-8 text-xs font-medium text-slate-400 hover:text-orange-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 rounded-md px-2.5 py-1.5"
          >
            Enter Flick
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
