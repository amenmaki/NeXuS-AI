import React, { useState } from 'react';
import {
  Download,
  ExternalLink,
  Smartphone,
  Share,
  PlusSquare,
  X,
  RotateCcw,
  CheckCircle2
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const {
    isStandalone,
    isInstalledOnDevice,
    wasAppDeleted,
    hasNativePrompt,
    isIOS,
    isAndroid,
    installApp,
    markAppDeletedManually,
  } = usePWAInstall();

  const [showInstallGuideModal, setShowInstallGuideModal] = useState(false);
  const [showOpenAppModal, setShowOpenAppModal] = useState(false);

  // Already inside the installed standalone app (not browsing in regular web tab)
  if (isStandalone) {
    return null;
  }

  // Trigger native or anchor-based launch cleanly without using window.open
  const triggerProtocolAnchor = (href: string) => {
    const link = document.createElement('a');
    link.href = href;
    link.rel = 'noopener noreferrer';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleOpenInAppClick = () => {
    const deepLink = isAndroid
      ? 'intent://open#Intent;scheme=nexus;package=com.example;end'
      : 'web+nexus://open';
    triggerProtocolAnchor(deepLink);

    // If the browser tab remains focused/visible (OS didn't switch into app directly),
    // present the clean launch & "deleted app?" recovery modal.
    window.setTimeout(() => {
      if (document.visibilityState === 'visible') {
        setShowOpenAppModal(true);
      }
    }, 850);
  };

  const handleInstallClick = async () => {
    if (hasNativePrompt) {
      const outcome = await installApp();
      if (outcome !== 'unavailable') return;
    }
    setShowInstallGuideModal(true);
  };

  // App is installed on device while user is browsing on the web -> show "Open in App"
  if (isInstalledOnDevice) {
    return (
      <>
        <button
          type="button"
          onClick={handleOpenInAppClick}
          className="flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-bold text-emerald-700 dark:text-emerald-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title="NeXuS app is installed — tap to switch from web to app"
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          <span>Open in App</span>
        </button>

        {showOpenAppModal && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
            onClick={() => setShowOpenAppModal(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-700 p-5 space-y-4 shadow-2xl"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-emerald-500 shrink-0" />
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Open in NeXuS App
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowOpenAppModal(false)}
                  aria-label="Close"
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                You are currently using NeXuS in the web browser while the app is installed on this device. Choose how to open it:
              </p>

              <div className="space-y-2">
                <a
                  href="web+nexus://open"
                  onClick={() => setShowOpenAppModal(false)}
                  className="w-full min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Open Installed Web App</span>
                </a>

                <a
                  href="intent://open#Intent;scheme=nexus;package=com.example;end"
                  onClick={() => setShowOpenAppModal(false)}
                  className="w-full min-h-[42px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Open Android NeXuS App</span>
                </a>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Deleted the app?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    markAppDeletedManually();
                    setShowOpenAppModal(false);
                    setShowInstallGuideModal(true);
                  }}
                  className="min-h-[36px] px-3 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Switch to Install</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  // App is NOT installed OR was detected as deleted -> show "Install App" button
  return (
    <>
      <button
        type="button"
        onClick={() => void handleInstallClick()}
        className={`flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          wasAppDeleted
            ? 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-500/40 text-cyan-700 dark:text-cyan-300'
            : 'bg-indigo-500/15 hover:bg-indigo-500/25 border-indigo-500/35 text-indigo-700 dark:text-indigo-200'
        }`}
        title={
          wasAppDeleted
            ? 'NeXuS app removal detected — tap to reinstall app'
            : 'Install NeXuS app for standalone offline launch'
        }
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{wasAppDeleted ? 'Reinstall App' : 'Install App'}</span>
      </button>

      {showInstallGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onClick={() => setShowInstallGuideModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#0f1629] border border-slate-200 dark:border-slate-700 p-5 space-y-4 shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Download className="w-4 h-4 text-indigo-500 shrink-0" />
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {isIOS ? 'Install NeXuS on iPhone / iPad' : 'Install NeXuS App'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowInstallGuideModal(false)}
                aria-label="Close"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {wasAppDeleted && (
              <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-[11px] text-cyan-800 dark:text-cyan-200 flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                <span>Previous app removal detected — ready to install cleanly.</span>
              </div>
            )}

            {isIOS ? (
              <ol className="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                <li className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-indigo-500/15 text-indigo-500 flex items-center justify-center font-bold shrink-0">
                    1
                  </span>
                  <span className="flex items-center gap-1.5 flex-wrap">
                    Tap the <Share className="w-4 h-4 text-cyan-500 inline" /> <strong>Share</strong> button in Safari.
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-indigo-500/15 text-indigo-500 flex items-center justify-center font-bold shrink-0">
                    2
                  </span>
                  <span className="flex items-center gap-1.5 flex-wrap">
                    Scroll down and tap <PlusSquare className="w-4 h-4 text-indigo-400 inline" /> <strong>Add to Home Screen</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-indigo-500/15 text-indigo-500 flex items-center justify-center font-bold shrink-0">
                    1
                  </span>
                  <span>
                    Tap <strong>Install</strong> on the popup banner at the top of Chrome, or click the <strong>Install NeXuS</strong> icon inside the address bar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-indigo-500/15 text-indigo-500 flex items-center justify-center font-bold shrink-0">
                    2
                  </span>
                  <span>
                    On phones/tablets, you can also open the Chrome menu (<strong>&#8942;</strong>) and tap <strong>Install app</strong> / <strong>Add to Home screen</strong> to install NeXuS like a native app.
                  </span>
                </li>
              </ol>
            )}

            <div className="flex items-center gap-2">
              {hasNativePrompt && (
                <button
                  type="button"
                  onClick={() => {
                    setShowInstallGuideModal(false);
                    void installApp();
                  }}
                  className="flex-1 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                >
                  Install Now
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowInstallGuideModal(false)}
                className="flex-1 min-h-[40px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
