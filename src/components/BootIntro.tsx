import React, { useState, useEffect, useRef } from 'react';
import { Terminal, CheckCircle2, Sparkles, X, ChevronRight, Volume2, VolumeX, Smartphone } from 'lucide-react';
import nexusLogo from '../assets/images/nexus_logo_1787223537274.jpg';

interface BootIntroProps {
  onComplete?: () => void;
}

// Dynamic Device Detection Utility
function detectDeviceName(): string {
  if (typeof window === 'undefined' || !navigator) return 'Mobile Workstation';
  
  const ua = navigator.userAgent || '';
  
  // Specific Samsung Galaxy Models
  if (/SM-G960/i.test(ua)) return 'Samsung Galaxy S9';
  if (/SM-G965/i.test(ua)) return 'Samsung Galaxy S9+';
  if (/SM-G973/i.test(ua)) return 'Samsung Galaxy S10';
  if (/SM-G981|SM-G980/i.test(ua)) return 'Samsung Galaxy S20';
  if (/SM-G991/i.test(ua)) return 'Samsung Galaxy S21';
  if (/SM-S901|SM-S906|SM-S908/i.test(ua)) return 'Samsung Galaxy S22';
  if (/SM-S911|SM-S916|SM-S918/i.test(ua)) return 'Samsung Galaxy S23';
  if (/SM-S921|SM-S926|SM-S928/i.test(ua)) return 'Samsung Galaxy S24';
  if (/SAMSUNG|SM-|GT-/i.test(ua)) return 'Samsung Galaxy Device';
  
  // Apple Devices
  if (/iPhone/i.test(ua)) return 'Apple iPhone';
  if (/iPad/i.test(ua)) return 'Apple iPad';
  if (/Macintosh|Mac OS/i.test(ua)) return 'Apple Mac';
  
  // Android Generic
  if (/Android/i.test(ua)) {
    const match = ua.match(/Android\s+([0-9\.]+);\s*([^;\)]+)/i);
    if (match && match[2]) {
      const model = match[2].trim();
      return model.length > 20 ? model.slice(0, 20) : model;
    }
    return 'Android Smartphone';
  }
  
  // Desktop OS
  if (/Windows NT 10.0/i.test(ua)) return 'Windows 11/10 PC';
  if (/Windows/i.test(ua)) return 'Windows PC';
  if (/Linux/i.test(ua)) return 'Linux Workstation';
  
  return 'Smart Client Device';
}

// Web Audio API Synthesizer for Typewriter and Sci-Fi Chimes
class SoundEngine {
  private ctx: AudioContext | null = null;

  private initCtx() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  // Mechanical typing click / cyber blip
  playKeyClick() {
    try {
      this.initCtx();
      if (!this.ctx) return;
      
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      // Cyber click frequency variation for natural acoustic feel
      const freq = 600 + Math.random() * 350;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(80, this.ctx.currentTime + 0.025);

      gain.gain.setValueAtTime(0.04, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.025);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.028);
    } catch {
      // Audio autoplay policy fallback
    }
  }

  // Line Completed Ping
  playLineComplete() {
    try {
      this.initCtx();
      if (!this.ctx) return;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1174.66, this.ctx.currentTime + 0.08);

      gain.gain.setValueAtTime(0.05, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.12);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.13);
    } catch {}
  }

  // Final Success Futuristic Chime Chord
  playSuccessChime() {
    try {
      this.initCtx();
      if (!this.ctx) return;

      const frequencies = [523.25, 659.25, 783.99, 1046.50]; // C Major Sci-Fi Chord
      frequencies.forEach((freq, idx) => {
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, this.ctx!.currentTime + idx * 0.04);

        gain.gain.setValueAtTime(0, this.ctx!.currentTime + idx * 0.04);
        gain.gain.linearRampToValueAtTime(0.06, this.ctx!.currentTime + idx * 0.04 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx!.currentTime + idx * 0.04 + 0.6);

        osc.connect(gain);
        gain.connect(this.ctx!.destination);

        osc.start(this.ctx!.currentTime + idx * 0.04);
        osc.stop(this.ctx!.currentTime + idx * 0.04 + 0.65);
      });
    } catch {}
  }
}

const sound = new SoundEngine();

export const BootIntro: React.FC<BootIntroProps> = ({ onComplete }) => {
  const [deviceName, setDeviceName] = useState<string>('Detecting device...');
  const [currentLineIndex, setCurrentLineIndex] = useState(0);
  const [displayedLines, setDisplayedLines] = useState<string[]>([]);
  const [currentTypedText, setCurrentTypedText] = useState('');
  const [isCompleted, setIsCompleted] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundEnabledRef = useRef(true);

  soundEnabledRef.current = soundEnabled;

  // Detect real device name on mount
  useEffect(() => {
    const detected = detectDeviceName();
    setDeviceName(detected);
  }, []);

  const bootMessages = [
    { prefix: '[CORE]', text: 'NeXuS Quantum Core v4.2 initialized and online.' },
    { prefix: '[PIPELINE]', text: 'Calibrating multi-agent neural pipelines & low-latency streaming.' },
    { prefix: '[SECURITY]', text: 'End-to-end memory isolation & encrypted telemetry verified.' },
    { prefix: '[DEVICE]', text: `${deviceName} detected. Offline AI Gallery & 1.5GB local weights ready.` },
    { prefix: '[READY]', text: 'NeXuS is running. Executive AI Workspace ready.' }
  ];

  // Typewriter effect logic
  useEffect(() => {
    if (deviceName === 'Detecting device...') return;

    if (currentLineIndex >= bootMessages.length) {
      setIsCompleted(true);
      if (soundEnabledRef.current) {
        sound.playSuccessChime();
      }
      return;
    }

    const targetMessage = bootMessages[currentLineIndex].text;
    let charIndex = 0;
    setCurrentTypedText('');

    const typingInterval = setInterval(() => {
      if (charIndex < targetMessage.length) {
        setCurrentTypedText(targetMessage.slice(0, charIndex + 1));
        
        // Play typing audio on letters
        if (soundEnabledRef.current && (charIndex % 2 === 0 || targetMessage[charIndex] === ' ')) {
          sound.playKeyClick();
        }
        
        charIndex++;
      } else {
        clearInterval(typingInterval);
        
        if (soundEnabledRef.current) {
          sound.playLineComplete();
        }

        setTimeout(() => {
          setDisplayedLines(prev => [...prev, targetMessage]);
          setCurrentTypedText('');
          setCurrentLineIndex(prev => prev + 1);
        }, 220);
      }
    }, 20);

    return () => clearInterval(typingInterval);
  }, [currentLineIndex, deviceName]);

  const handleDismiss = () => {
    setIsVisible(false);
    if (onComplete) onComplete();
  };

  if (!isVisible) return null;

  const progressPercent = Math.min(
    100,
    Math.round(
      ((displayedLines.length + (currentTypedText ? 0.5 : 0)) / bootMessages.length) * 100
    )
  );

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md animate-fadeIn"
      onClick={() => {
        // Unmute audio context on first click if browser suspended it
        if (soundEnabled) sound.playKeyClick();
      }}
    >
      <div 
        className="w-full max-w-xl bg-[#090d16] border border-cyan-500/30 rounded-2xl shadow-2xl shadow-cyan-950/60 overflow-hidden flex flex-col font-mono text-sm"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Terminal Header */}
        <div className="bg-[#0f172a] px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg overflow-hidden border border-cyan-400/40 bg-slate-900 shadow-sm">
              <img src={nexusLogo} alt="NeXuS" className="w-full h-full object-cover" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-100 tracking-wide text-xs sm:text-sm font-sans flex items-center gap-1.5">
                  NeXuS System Boot
                  <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                </span>
              </div>
              <p className="text-[10px] text-cyan-400/80 font-mono">NODE_ENV: operational // 5/5 protocols</p>
            </div>
          </div>
          
          <div className="flex items-center gap-1.5">
            {/* Audio Toggle */}
            <button
              onClick={() => setSoundEnabled(prev => !prev)}
              className={`p-1.5 rounded-lg border transition-colors ${
                soundEnabled 
                  ? 'text-cyan-400 border-cyan-500/30 bg-cyan-950/30 hover:bg-cyan-900/40' 
                  : 'text-slate-500 border-slate-800 bg-slate-900/40 hover:text-slate-300'
              }`}
              title={soundEnabled ? 'Mute typing sound' : 'Unmute typing sound'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            {/* Dismiss Button */}
            <button
              onClick={handleDismiss}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              title="Skip Intro"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Progress Line */}
        <div className="w-full bg-slate-900 h-1 relative overflow-hidden">
          <div
            className="bg-gradient-to-r from-cyan-500 via-indigo-500 to-emerald-400 h-full transition-all duration-200"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Terminal Screen Body */}
        <div className="p-4 sm:p-5 space-y-3 min-h-[220px] max-h-[320px] overflow-y-auto bg-[#070b12] text-xs sm:text-sm">
          {displayedLines.map((line, idx) => (
            <div key={idx} className="flex items-start gap-2 text-slate-300">
              <span className="text-cyan-400 font-semibold shrink-0">
                {bootMessages[idx]?.prefix}
              </span>
              <span className="flex-1 text-slate-200 leading-relaxed">{line}</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            </div>
          ))}

          {/* Active Typing Line */}
          {currentLineIndex < bootMessages.length && (
            <div className="flex items-start gap-2 text-cyan-300">
              <span className="text-cyan-400 font-semibold shrink-0">
                {bootMessages[currentLineIndex]?.prefix}
              </span>
              <span className="flex-1 font-medium leading-relaxed">
                {currentTypedText}
                <span className="inline-block w-2 h-4 ml-1 bg-cyan-400 animate-pulse align-middle" />
              </span>
            </div>
          )}

          {isCompleted && (
            <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-emerald-400 font-semibold text-xs">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                Initialization 100% complete
              </span>
              <span className="text-slate-400 font-normal text-[11px] flex items-center gap-1">
                <Smartphone className="w-3 h-3 text-cyan-400" /> {deviceName}
              </span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="bg-[#0a0f1d] px-4 py-3 border-t border-slate-800/80 flex items-center justify-between gap-3">
          <div className="text-[11px] text-slate-400 hidden sm:flex items-center gap-1.5 font-sans">
            <Terminal className="w-3.5 h-3.5 text-cyan-400" />
            <span>Target: <strong className="text-slate-200">{deviceName}</strong></span>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {isCompleted ? (
              <button
                onClick={handleDismiss}
                className="w-full sm:w-auto px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white font-sans text-xs sm:text-sm font-semibold shadow-lg shadow-cyan-500/20 flex items-center justify-center gap-2 transition-all"
              >
                Launch NeXuS <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={handleDismiss}
                className="px-3 py-1.5 rounded-lg border border-slate-700 text-slate-400 hover:text-slate-200 hover:bg-slate-800 text-xs font-sans transition-all"
              >
                Skip sequence
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
