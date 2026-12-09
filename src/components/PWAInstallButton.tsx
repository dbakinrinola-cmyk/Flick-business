import React, { useState } from 'react';
import { Check, Copy, Download, ExternalLink, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { FlickWordmark } from './FlickWordmark';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact }) => {
  const { isInstallable, isInstalled, isIOS, isEmbeddedIframe, swReady, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled) return null;

  const handleInstallClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'accepted') return;
    }
    setShowGuide(true);
  };

  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyUrl = async () => {
    if (!appUrl) return;
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        title={isInstallable ? 'Install Flick App' : 'Install Flick as an App (PWA)'}
        aria-label="Install Flick App"
        className={
          compact
            ? 'inline-flex items-center gap-1 rounded-lg border border-orange-500/35 bg-orange-500/10 px-2.5 py-1.5 text-xs font-semibold text-orange-600 dark:text-orange-400 hover:bg-orange-500/20 transition-colors whitespace-nowrap shrink-0'
            : 'flex w-full items-center justify-center gap-2 rounded-xl border border-orange-500/35 bg-gradient-to-r from-orange-500/10 to-amber-500/10 px-3 py-2 text-xs font-semibold text-orange-600 dark:text-orange-400 orange:text-orange-700 hover:from-orange-500/20 hover:to-amber-500/20 transition-colors whitespace-nowrap shrink-0'
        }
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>{compact ? 'App' : 'Install Flick App'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="relative w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 orange:border-orange-200 bg-white dark:bg-[#101827] p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              aria-label="Close install dialog"
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/25">
                <Smartphone className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-baseline gap-1.5">
                  <span>Install</span>
                  <FlickWordmark size="sm" />
                  <span>App</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add Flick to your home screen or desktop dock
                </p>
              </div>
            </div>

            {isEmbeddedIframe && (
              <div className="rounded-2xl border border-orange-500/30 bg-orange-500/10 p-3.5 space-y-2.5">
                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  Browser install prompts are disabled inside embedded previews. Open Flick in its own browser tab to install with one click:
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={appUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-orange-700 transition-colors"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open Standalone Tab</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#080B12] px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-orange-500/40 transition-colors"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy Link'}</span>
                  </button>
                </div>
              </div>
            )}

            {isIOS ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080B12] p-4 space-y-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <p className="font-semibold text-slate-900 dark:text-white">
                  Install on iPhone or iPad (Safari):
                </p>
                <p>1. Tap the <strong>Share</strong> icon in the Safari toolbar.</p>
                <p>2. Scroll down and tap <strong>Add to Home Screen</strong>.</p>
                <p>3. Tap <strong>Add</strong> to launch Flick full-screen.</p>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080B12] p-4 space-y-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <p className="font-semibold text-slate-900 dark:text-white">
                  Install from Chrome, Edge, or Android:
                </p>
                <p>1. Click the <strong>Install</strong> icon in the browser address bar (or open the browser menu <strong>⋮</strong>).</p>
                <p>2. Select <strong>Install Flick</strong> / <strong>Add to Home screen</strong>.</p>
              </div>
            )}

            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
              <span>{swReady ? 'Offline cache active' : 'PWA manifest ready'}</span>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-xl bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
