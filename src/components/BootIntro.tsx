import React, { useState, useRef, useEffect } from 'react';
import { Volume2, VolumeX, ChevronRight, X } from 'lucide-react';

interface BootIntroProps {
  onComplete?: () => void;
}

const INTRO_VIDEO_URL =
  '/assets/aistudio/hailuo-03_A_cinematic_3D_motion-graphics_intro_video_for_an_AI_studio_app._Visual_Action_A-0_a90862f8.mp4';

export const BootIntro: React.FC<BootIntroProps> = ({ onComplete }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isVisible, setIsVisible] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [videoFailed, setVideoFailed] = useState(false);
  const finishedRef = useRef(false);

  const handleDismiss = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setIsVisible(false);
    if (onComplete) onComplete();
  };

  useEffect(() => {
    const v = videoRef.current;
    if (v) {
      v.play().catch(() => {
        // Autoplay may be blocked on rare strict power-saver devices; fallback button remains visible
      });
    }
    // Safety fallback so user is never stuck on intro if video fails to end
    const maxTimer = window.setTimeout(() => {
      handleDismiss();
    }, 9500);
    return () => window.clearTimeout(maxTimer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleSound = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (videoRef.current) {
      videoRef.current.muted = nextMuted;
      if (!nextMuted) {
        videoRef.current.play().catch(() => {});
      }
    }
  };

  if (!isVisible) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-black flex items-center justify-center overflow-hidden select-none"
      role="dialog"
      aria-label="NeXuS Entering Intro"
    >
      {!videoFailed ? (
        <video
          ref={videoRef}
          src={INTRO_VIDEO_URL}
          autoPlay
          playsInline
          muted={isMuted}
          preload="auto"
          onEnded={handleDismiss}
          onError={() => {
            setVideoFailed(true);
            window.setTimeout(handleDismiss, 900);
          }}
          className="w-full h-full object-contain sm:object-cover bg-black"
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-4 p-6 text-center">
          <img
            src="/pwa-192x192.png"
            alt="NeXuS"
            className="w-20 h-20 rounded-2xl shadow-2xl border border-cyan-400/40"
          />
          <h1 className="text-3xl font-extrabold tracking-tight text-white">
            NeXuS <span className="text-cyan-400">AI Studio</span>
          </h1>
        </div>
      )}

      {/* Subtle top-right Sound & Close controls */}
      <div className="absolute top-[max(1rem,env(safe-area-inset-top))] right-[max(1rem,env(safe-area-inset-right))] flex items-center gap-2 z-10">
        {!videoFailed && (
          <button
            type="button"
            onClick={toggleSound}
            aria-label={isMuted ? 'Unmute intro video' : 'Mute intro video'}
            className="min-h-[40px] min-w-[40px] px-3 rounded-full bg-black/55 hover:bg-black/75 border border-white/20 backdrop-blur-md text-white flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer"
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-slate-300" /> : <Volume2 className="w-4 h-4 text-cyan-300" />}
            <span className="hidden sm:inline">{isMuted ? 'Sound Off' : 'Sound On'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Close intro"
          className="min-h-[40px] min-w-[40px] rounded-full bg-black/55 hover:bg-black/75 border border-white/20 backdrop-blur-md text-white flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Bottom Skip / Enter button */}
      <div className="absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] z-10">
        <button
          type="button"
          onClick={handleDismiss}
          className="min-h-[42px] px-5 rounded-full bg-black/60 hover:bg-cyan-500/80 border border-white/25 backdrop-blur-md text-white hover:text-slate-950 text-xs sm:text-sm font-extrabold flex items-center gap-1.5 transition-all cursor-pointer shadow-xl"
        >
          <span>Enter NeXuS</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
