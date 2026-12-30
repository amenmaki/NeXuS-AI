import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Gamepad2,
  Trophy,
  RotateCcw,
  Play,
  Pause,
  Hand,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Zap,
  Sparkles,
  Volume2,
  VolumeX
} from 'lucide-react';

type GameId = 'pong' | 'snake' | 'reflex';

interface HighScores {
  pong: number;
  snake: number;
  reflex: number;
}

const HIGH_SCORE_KEY = 'nexus_games_highscores_v1';

function loadHighScores(): HighScores {
  try {
    const raw = localStorage.getItem(HIGH_SCORE_KEY);
    if (!raw) return { pong: 0, snake: 0, reflex: 0 };
    const p = JSON.parse(raw);
    return {
      pong: Number(p?.pong || 0),
      snake: Number(p?.snake || 0),
      reflex: Number(p?.reflex || 0),
    };
  } catch {
    return { pong: 0, snake: 0, reflex: 0 };
  }
}

function saveHighScores(scores: HighScores) {
  try {
    localStorage.setItem(HIGH_SCORE_KEY, JSON.stringify(scores));
  } catch {
    // ignore storage errors
  }
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/* ============================================================
   COMEDY WEB AUDIO SOUND EFFECTS
   ============================================================ */
type SfxType = 'boing' | 'chomp' | 'bonk' | 'fail' | 'win' | 'pop' | 'chaos';

let sharedAudioCtx: AudioContext | null = null;
function playComedySfx(type: SfxType, enabled: boolean) {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtor();
    const ctx = sharedAudioCtx;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'boing') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.16);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.19);
    } else if (type === 'chomp') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.06);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.11);
    } else if (type === 'bonk') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(540, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.14);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.17);
    } else if (type === 'fail') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.linearRampToValueAtTime(90, now + 0.42);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
      osc.start(now);
      osc.stop(now + 0.47);
    } else if (type === 'pop') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.07);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (type === 'chaos') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.linearRampToValueAtTime(880, now + 0.15);
      osc.frequency.linearRampToValueAtTime(340, now + 0.28);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.31);
    } else {
      // win fanfare
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523, now);
      osc.frequency.setValueAtTime(659, now + 0.09);
      osc.frequency.setValueAtTime(784, now + 0.18);
      osc.frequency.setValueAtTime(1046, now + 0.27);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.start(now);
      osc.stop(now + 0.46);
    }
  } catch {
    // ignore audio block errors
  }
}

interface FloatingQuip {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

const PONG_EMOJIS = ['🍌', '🥔', '🤪', '🐸', '🧀', '💩', '🦆'];
const PONG_HIT_QUIPS = [
  'BOING!',
  'SHEEEESH!',
  'TOO EASY!',
  'PRO GAMER?',
  'SPICY!',
  'SLAP!',
  'MOM LOOK!',
  'NOPE!',
  'BONK!',
];
const PONG_MISS_ROASTS = [
  'EMOTIONAL DAMAGE 💀',
  'BRO MISSED A GIANT BANANA 😭',
  'MY GRANDMA RETURNS THAT 👵',
  'AIR BALL OF THE CENTURY 🏀',
  'WIFI LAG, RIGHT? SURE... 🤡',
  'WHO LET BRO PLAY? 😂',
];
const PONG_SCORE_HYPE = [
  'AI JUST CRIED REAL TEARS 😭',
  'COOKED THE BOT +3 🔥',
  'UNINSTALL.EXE TRIGGERED 🤖',
  'STRAIGHT VIOLATION +3 💀',
];

const SNAKE_SNACKS = ['🌮', '🍕', '🍩', '🍔', '🍟', '🌶️', '🧁', '🍉'];
const SNAKE_NOM_QUIPS = ['NOM NOM!', 'CHONK +1', 'BIG BACK!', 'YUM!', 'FEED ME!', 'EXTRA CHEESE!'];
const SNAKE_CRASH_ROASTS = [
  'BONK! WALL WINS 1-0 🧱',
  'ATE YOUR OWN TAIL. CLASSIC. 🤡',
  'DRIVING LICENSE REVOKED 🚨',
  'NOODLE GOT FOLDED 🍜',
  'SPEEDRUN: EMBARRASSING 💀',
];

const GOOBER_EMOJIS = ['🤡', '👽', '🦆', '🐸', '🐔', '🤖', '🧀', '🤪', '🦄'];
const GOOBER_HIT_QUIPS = ['BONKED!', 'OOF!', 'POW!', 'YEET!', 'GOTCHA!', 'SPLAT!', 'SMACK!'];
const GOOBER_MISS_QUIPS = ['TOO SLOW 🐌', 'NICE TRY 🤡', 'WHOOSH!', 'HA! MISSED!', 'BLINKED?'];

/* ============================================================
   GAME 1: CHAOTIC BANANA PONG
   ============================================================ */
const AirPongGame: React.FC<{
  best: number;
  sfx: boolean;
  onNewScore: (s: number) => void;
}> = ({ best, sfx, onNewScore }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [running, setRunning] = useState(false);
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [handActive, setHandActive] = useState(false);
  const [commentary, setCommentary] = useState('Ready to slap a flying banana? 🍌');
  const [mutatorLabel, setMutatorLabel] = useState('Normal Mode (for now...)');
  const [shake, setShake] = useState(false);

  const stateRef = useRef({
    W: 640,
    H: 400,
    paddleW: 118,
    basePaddleW: 118,
    paddleH: 18,
    playerX: 261,
    aiX: 261,
    ballX: 320,
    ballY: 200,
    vx: 3.9,
    vy: -4.2,
    radius: 17,
    emoji: '🍌',
    spin: 0,
    playerScore: 0,
    aiScore: 0,
    keysLeft: false,
    keysRight: false,
    wobble: false,
    quips: [] as FloatingQuip[],
    trail: [] as Array<{ x: number; y: number }>,
    lastMutatorAt: 0,
  });

  const triggerShake = useCallback(() => {
    setShake(true);
    window.setTimeout(() => setShake(false), 280);
  }, []);

  const resetMatch = useCallback((autoStart = true) => {
    const s = stateRef.current;
    s.paddleW = s.basePaddleW;
    s.playerX = (s.W - s.paddleW) / 2;
    s.aiX = (s.W - s.paddleW) / 2;
    s.ballX = s.W / 2;
    s.ballY = s.H / 2;
    s.vx = (Math.random() > 0.5 ? 1 : -1) * 3.9;
    s.vy = -4.2;
    s.radius = 17;
    s.emoji = pickRandom(PONG_EMOJIS);
    s.wobble = false;
    s.playerScore = 0;
    s.aiScore = 0;
    s.quips = [];
    s.trail = [];
    s.lastMutatorAt = 0;
    setScore(0);
    setAiScore(0);
    setGameOver(false);
    setMutatorLabel('Normal Mode (for now...)');
    setCommentary('GO! Protect your dignity! 😂');
    setRunning(autoStart);
  }, []);

  useEffect(() => {
    const onHandCursor = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (!detail) return;
      if (detail.visible) {
        setHandActive(true);
        const s = stateRef.current;
        const nextX = Number(detail.normX ?? 0.5) * s.W - s.paddleW / 2;
        s.playerX = Math.max(0, Math.min(s.W - s.paddleW, nextX));
      } else {
        setHandActive(false);
      }
    };
    window.addEventListener('nexus-jarvis-cursor', onHandCursor);
    return () => window.removeEventListener('nexus-jarvis-cursor', onHandCursor);
  }, []);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') stateRef.current.keysLeft = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') stateRef.current.keysRight = true;
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') stateRef.current.keysLeft = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') stateRef.current.keysRight = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const applyChaosMutator = (s: typeof stateRef.current) => {
      const roll = Math.floor(Math.random() * 4);
      s.emoji = pickRandom(PONG_EMOJIS);
      playComedySfx('chaos', sfx);
      if (roll === 0) {
        s.radius = 27;
        s.wobble = false;
        s.paddleW = 122;
        setMutatorLabel(`MUTATOR: GIANT ${s.emoji} BALL!`);
      } else if (roll === 1) {
        s.radius = 16;
        s.paddleW = 76;
        s.wobble = false;
        setMutatorLabel('MUTATOR: BABY PADDLE 😂');
      } else if (roll === 2) {
        s.radius = 18;
        s.paddleW = 122;
        s.wobble = true;
        setMutatorLabel('MUTATOR: DIZZY WOBBLE 🌀');
      } else {
        s.radius = 17;
        s.paddleW = 158;
        s.wobble = false;
        setMutatorLabel('MUTATOR: MEGA CHONK PADDLE!');
      }
    };

    const tick = () => {
      const s = stateRef.current;
      if (running && !gameOver) {
        if (s.keysLeft) s.playerX = Math.max(0, s.playerX - 8.5);
        if (s.keysRight) s.playerX = Math.min(s.W - s.paddleW, s.playerX + 8.5);

        s.ballX += s.vx;
        s.ballY += s.vy + (s.wobble ? Math.sin(performance.now() * 0.025) * 1.6 : 0);
        s.spin += 0.14 + Math.abs(s.vx) * 0.02;

        s.trail.push({ x: s.ballX, y: s.ballY });
        if (s.trail.length > 9) s.trail.shift();

        if (s.ballX - s.radius <= 0) {
          s.ballX = s.radius;
          s.vx = Math.abs(s.vx);
          playComedySfx('pop', sfx);
        } else if (s.ballX + s.radius >= s.W) {
          s.ballX = s.W - s.radius;
          s.vx = -Math.abs(s.vx);
          playComedySfx('pop', sfx);
        }

        const aiCenter = s.aiX + s.paddleW / 2;
        const aiSpeed = Math.min(5.2, 3.3 + s.playerScore * 0.12);
        if (s.ballX < aiCenter - 12) s.aiX = Math.max(0, s.aiX - aiSpeed);
        else if (s.ballX > aiCenter + 12) s.aiX = Math.min(s.W - s.paddleW, s.aiX + aiSpeed);

        // AI hit
        if (
          s.vy < 0 &&
          s.ballY - s.radius <= 36 &&
          s.ballY >= 10 &&
          s.ballX >= s.aiX - 8 &&
          s.ballX <= s.aiX + s.paddleW + 8
        ) {
          s.ballY = 36 + s.radius;
          const offset = (s.ballX - (s.aiX + s.paddleW / 2)) / (s.paddleW / 2);
          s.vx = offset * 5.4;
          s.vy = Math.min(9.5, Math.abs(s.vy) * 1.04);
          playComedySfx('boing', sfx);
          s.quips.push({ x: s.ballX, y: 52, text: 'BOT: NOPE!', color: '#c084fc', life: 1 });
        }

        // Player hit
        if (
          s.vy > 0 &&
          s.ballY + s.radius >= s.H - 36 &&
          s.ballY <= s.H - 8 &&
          s.ballX >= s.playerX - 10 &&
          s.ballX <= s.playerX + s.paddleW + 10
        ) {
          s.ballY = s.H - 36 - s.radius;
          const offset = (s.ballX - (s.playerX + s.paddleW / 2)) / (s.paddleW / 2);
          s.vx = offset * 5.9;
          s.vy = -Math.min(9.8, Math.abs(s.vy) * 1.05);
          s.playerScore += 1;
          setScore(s.playerScore);
          onNewScore(s.playerScore);
          playComedySfx('boing', sfx);
          const q = pickRandom(PONG_HIT_QUIPS);
          s.quips.push({ x: s.ballX, y: s.H - 54, text: q, color: '#fde047', life: 1 });
          if (s.playerScore % 4 === 0 && s.playerScore !== s.lastMutatorAt) {
            s.lastMutatorAt = s.playerScore;
            applyChaosMutator(s);
            setCommentary(`CHAOS UNLOCKED at ${s.playerScore}! ${q} 🤪`);
          } else {
            setCommentary(q + ' ' + s.emoji);
          }
        }

        // Bot missed!
        if (s.ballY < -20) {
          s.playerScore += 3;
          setScore(s.playerScore);
          onNewScore(s.playerScore);
          playComedySfx('win', sfx);
          const h = pickRandom(PONG_SCORE_HYPE);
          setCommentary(h);
          s.quips.push({ x: s.W / 2, y: 120, text: '+3 VIOLATION!', color: '#34d399', life: 1.4 });
          s.ballX = s.W / 2;
          s.ballY = s.H / 2;
          s.vx = (Math.random() > 0.5 ? 1 : -1) * 4;
          s.vy = 4.2;
          s.emoji = pickRandom(PONG_EMOJIS);
        }

        // Player missed!
        if (s.ballY > s.H + 20) {
          s.aiScore += 1;
          setAiScore(s.aiScore);
          triggerShake();
          playComedySfx('fail', sfx);
          const roast = pickRandom(PONG_MISS_ROASTS);
          setCommentary(roast);
          s.quips.push({ x: s.W / 2, y: s.H / 2, text: 'OOF!!', color: '#fb7185', life: 1.5 });
          if (s.aiScore >= 5) {
            setGameOver(true);
            setRunning(false);
          } else {
            s.ballX = s.W / 2;
            s.ballY = s.H / 2;
            s.vx = (Math.random() > 0.5 ? 1 : -1) * 3.8;
            s.vy = -4.0;
          }
        }
      }

      // Draw court
      ctx.fillStyle = s.wobble ? '#190b2e' : '#070d1d';
      ctx.fillRect(0, 0, s.W, s.H);

      ctx.strokeStyle = 'rgba(251,191,36,0.25)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 10]);
      ctx.beginPath();
      ctx.moveTo(0, s.H / 2);
      ctx.lineTo(s.W, s.H / 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Trail
      s.trail.forEach((pt, idx) => {
        ctx.globalAlpha = (idx / s.trail.length) * 0.35;
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, (idx / s.trail.length) * s.radius * 0.85, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;

      // AI Paddle
      ctx.fillStyle = '#a855f7';
      ctx.beginPath();
      ctx.roundRect(s.aiX, 18, s.paddleW, s.paddleH, 9);
      ctx.fill();
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.fillText('EVIL BOT 🤖', s.aiX + s.paddleW / 2, 31);

      // Player Paddle
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.roundRect(s.playerX, s.H - 36, s.paddleW, s.paddleH, 9);
      ctx.fill();
      ctx.fillStyle = '#020617';
      ctx.fillText('YOU 💪', s.playerX + s.paddleW / 2, s.H - 23);

      // Spinning Emoji Ball
      ctx.save();
      ctx.translate(s.ballX, s.ballY);
      ctx.rotate(s.spin);
      ctx.font = `${Math.round(s.radius * 2.1)}px serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.emoji, 0, 2);
      ctx.restore();

      // Floating Quips
      for (let i = s.quips.length - 1; i >= 0; i--) {
        const q = s.quips[i];
        q.y -= 1.2;
        q.life -= 0.025;
        if (q.life <= 0) {
          s.quips.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, Math.min(1, q.life));
        ctx.font = '900 18px system-ui, sans-serif';
        ctx.fillStyle = q.color;
        ctx.textAlign = 'center';
        ctx.fillText(q.text, Math.max(60, Math.min(s.W - 60, q.x)), q.y);
      }
      ctx.globalAlpha = 1;

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [running, gameOver, onNewScore, sfx, triggerShake]);

  const handlePointerMove = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const normX = (clientX - rect.left) / Math.max(1, rect.width);
    const s = stateRef.current;
    s.playerX = Math.max(0, Math.min(s.W - s.paddleW, normX * s.W - s.paddleW / 2));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-extrabold text-cyan-500 dark:text-cyan-300 tabular-nums">Score: {score}</span>
          <span className="font-bold text-rose-500 dark:text-rose-300 tabular-nums">Fails: {aiScore}/5</span>
          <span className="font-mono text-amber-600 dark:text-amber-300 tabular-nums">Best: {best}</span>
          <span className="font-bold text-fuchsia-500 dark:text-fuchsia-300">{mutatorLabel}</span>
          {handActive && (
            <span className="font-bold text-emerald-500 dark:text-emerald-300 flex items-center gap-1">
              <Hand className="w-3.5 h-3.5" /> Hand Linked
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => (gameOver ? resetMatch(true) : setRunning(r => !r))}
            className="min-h-[38px] px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold flex items-center gap-1.5 cursor-pointer"
          >
            {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{gameOver ? 'Rematch!' : running ? 'Pause' : 'Start'}</span>
          </button>
          <button
            type="button"
            onClick={() => resetMatch(true)}
            className="min-h-[38px] px-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Live Roast Banner */}
      <div className="px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-500/35 text-xs font-extrabold text-amber-700 dark:text-amber-200 text-center">
        🎙️ {commentary}
      </div>

      <div className={`relative rounded-2xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-[#070d1d] shadow-xl transition-transform ${shake ? 'translate-x-2 rotate-1' : ''}`}>
        <canvas
          ref={canvasRef}
          width={640}
          height={400}
          onMouseMove={e => handlePointerMove(e.clientX)}
          onTouchMove={e => {
            if (e.touches[0]) handlePointerMove(e.touches[0].clientX);
          }}
          className="w-full h-auto block touch-none cursor-crosshair"
        />
        {!running && (
          <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-[2px] flex flex-col items-center justify-center p-4 text-center gap-3">
            <h3 className="text-xl sm:text-2xl font-extrabold text-white">
              {gameOver ? `COOKED! Final Score: ${score} 💀` : '🍌 Chaotic Banana Pong'}
            </h3>
            <p className="text-xs text-slate-300 max-w-xs">
              {gameOver
                ? pickRandom(PONG_MISS_ROASTS)
                : 'Slap flying bananas, potatoes, and frogs past the Evil Bot! Every 4 hits unleashes a ridiculous mutator.'}
            </p>
            <button
              type="button"
              onClick={() => resetMatch(true)}
              className="min-h-[44px] px-6 rounded-2xl bg-gradient-to-r from-amber-400 to-rose-500 text-slate-950 text-sm font-extrabold flex items-center gap-2 cursor-pointer shadow-lg"
            >
              <Play className="w-4 h-4" />
              <span>{gameOver ? 'Redeem Yourself' : 'Start Chaos'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================
   GAME 2: HANGRY NOODLE (GOOGLY-EYE COMEDY SNAKE)
   ============================================================ */
const NeonSnakeGame: React.FC<{
  best: number;
  sfx: boolean;
  onNewScore: (s: number) => void;
}> = ({ best, sfx, onNewScore }) => {
  const GRID = 16;
  const CELL = 25;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [running, setRunning] = useState(false);
  const [score, setScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [commentary, setCommentary] = useState('Feed the Hangry Noodle! Avoid eating your own butt 🍜');
  const [chiliBoost, setChiliBoost] = useState(false);

  const snakeRef = useRef<Array<{ x: number; y: number }>>([
    { x: 8, y: 8 },
    { x: 7, y: 8 },
    { x: 6, y: 8 },
  ]);
  const dirRef = useRef<{ x: number; y: number }>({ x: 1, y: 0 });
  const pendingDirRef = useRef<{ x: number; y: number }>({ x: 1, y: 0 });
  const foodRef = useRef<{ x: number; y: number; emoji: string }>({ x: 12, y: 8, emoji: '🌮' });
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const popRef = useRef<FloatingQuip | null>(null);

  const spawnFood = (body: Array<{ x: number; y: number }>) => {
    for (let tries = 0; tries < 200; tries++) {
      const fx = Math.floor(Math.random() * GRID);
      const fy = Math.floor(Math.random() * GRID);
      if (!body.some(seg => seg.x === fx && seg.y === fy)) {
        return { x: fx, y: fy, emoji: pickRandom(SNAKE_SNACKS) };
      }
    }
    return { x: 2, y: 2, emoji: '🍕' };
  };

  const resetSnake = useCallback((startNow = true) => {
    const startBody = [
      { x: 8, y: 8 },
      { x: 7, y: 8 },
      { x: 6, y: 8 },
    ];
    snakeRef.current = startBody;
    dirRef.current = { x: 1, y: 0 };
    pendingDirRef.current = { x: 1, y: 0 };
    foodRef.current = spawnFood(startBody);
    popRef.current = null;
    setChiliBoost(false);
    setScore(0);
    setGameOver(false);
    setCommentary('Noodle is STARVING. Go grab snacks! 🌮');
    setRunning(startNow);
  }, []);

  const setDirection = useCallback((nx: number, ny: number) => {
    const cur = dirRef.current;
    if (nx === -cur.x && ny === -cur.y) return;
    pendingDirRef.current = { x: nx, y: ny };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { e.preventDefault(); setDirection(0, -1); }
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { e.preventDefault(); setDirection(0, 1); }
      else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); setDirection(-1, 0); }
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); setDirection(1, 0); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setDirection]);

  const drawBoard = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = GRID * CELL;
    ctx.fillStyle = chiliBoost ? '#260b0b' : '#070d1d';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(148,163,184,0.08)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID; i++) {
      ctx.beginPath(); ctx.moveTo(i * CELL, 0); ctx.lineTo(i * CELL, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * CELL); ctx.lineTo(size, i * CELL); ctx.stroke();
    }

    // Snack emoji
    const f = foodRef.current;
    ctx.font = '20px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(f.emoji, f.x * CELL + CELL / 2, f.y * CELL + CELL / 2 + 1);

    // Goofy Snake Body
    snakeRef.current.forEach((seg, idx) => {
      const hue = chiliBoost ? (idx * 18) % 60 : (140 + idx * 14) % 360;
      ctx.fillStyle = idx === 0 ? '#22d3ee' : `hsl(${hue}, 82%, 52%)`;
      ctx.beginPath();
      ctx.roundRect(seg.x * CELL + 2, seg.y * CELL + 2, CELL - 4, CELL - 4, 8);
      ctx.fill();

      // Big Googly Eyes on Head!
      if (idx === 0) {
        const cx = seg.x * CELL + CELL / 2;
        const cy = seg.y * CELL + CELL / 2;
        const dx = dirRef.current.x * 2.5;
        const dy = dirRef.current.y * 2.5;
        for (const ox of [-5, 5]) {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(cx + ox, cy - 3, 4.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#020617';
          ctx.beginPath();
          ctx.arc(cx + ox + dx, cy - 3 + dy, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    });

    if (popRef.current && popRef.current.life > 0) {
      const p = popRef.current;
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.font = '900 16px system-ui, sans-serif';
      ctx.fillStyle = p.color;
      ctx.textAlign = 'center';
      ctx.fillText(p.text, Math.max(55, Math.min(size - 55, p.x)), p.y);
      ctx.globalAlpha = 1;
      p.y -= 1.2;
      p.life -= 0.06;
    }
  }, [chiliBoost]);

  useEffect(() => {
    drawBoard();
  }, [drawBoard]);

  useEffect(() => {
    if (!running || gameOver) return;
    const baseMs = Math.max(85, 165 - score * 4);
    const stepMs = chiliBoost ? Math.max(66, baseMs * 0.72) : baseMs;
    const id = window.setInterval(() => {
      dirRef.current = pendingDirRef.current;
      const body = snakeRef.current;
      const head = { x: body[0].x + dirRef.current.x, y: body[0].y + dirRef.current.y };

      if (
        head.x < 0 || head.x >= GRID || head.y < 0 || head.y >= GRID ||
        body.some(seg => seg.x === head.x && seg.y === head.y)
      ) {
        playComedySfx('fail', sfx);
        setCommentary(pickRandom(SNAKE_CRASH_ROASTS));
        setGameOver(true);
        setRunning(false);
        drawBoard();
        return;
      }

      const nextBody = [head, ...body];
      if (head.x === foodRef.current.x && head.y === foodRef.current.y) {
        const eaten = foodRef.current.emoji;
        const nextScore = score + (eaten === '🌶️' ? 2 : 1);
        setScore(nextScore);
        onNewScore(nextScore);
        playComedySfx('chomp', sfx);
        if (eaten === '🌶️') {
          setChiliBoost(true);
          setCommentary('SPICY TURBO MODE! +2 🔥🔥🔥');
          window.setTimeout(() => setChiliBoost(false), 3800);
        } else {
          const q = pickRandom(SNAKE_NOM_QUIPS);
          setCommentary(`${eaten} ${q}`);
        }
        popRef.current = {
          x: head.x * CELL + CELL / 2,
          y: head.y * CELL,
          text: eaten === '🌶️' ? 'SO SPICY! +2' : pickRandom(SNAKE_NOM_QUIPS),
          color: '#fde047',
          life: 1,
        };
        foodRef.current = spawnFood(nextBody);
      } else {
        nextBody.pop();
      }
      snakeRef.current = nextBody;
      drawBoard();
    }, stepMs);

    return () => window.clearInterval(id);
  }, [running, gameOver, score, chiliBoost, drawBoard, onNewScore, sfx]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-3">
          <span className="font-extrabold text-emerald-500 dark:text-emerald-300 tabular-nums">Snacks: {score}</span>
          <span className="font-mono text-amber-600 dark:text-amber-300 tabular-nums">Best: {best}</span>
          {chiliBoost && <span className="font-extrabold text-rose-500 animate-pulse">🌶️ TURBO!</span>}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => (gameOver ? resetSnake(true) : setRunning(r => !r))}
            className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 cursor-pointer"
          >
            {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{gameOver ? 'Feed Again' : running ? 'Pause' : 'Start'}</span>
          </button>
          <button
            type="button"
            onClick={() => resetSnake(true)}
            className="min-h-[38px] px-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      <div className="px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs font-extrabold text-emerald-700 dark:text-emerald-200 text-center">
        🎙️ {commentary}
      </div>

      <div className="flex flex-col md:flex-row items-center justify-center gap-5">
        <div
          className="relative rounded-2xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-[#070d1d] shadow-xl max-w-[400px] w-full"
          onTouchStart={e => {
            if (e.touches[0]) touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          }}
          onTouchEnd={e => {
            if (!touchStartRef.current || !e.changedTouches[0]) return;
            const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
            const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
            if (Math.abs(dx) > 18 || Math.abs(dy) > 18) {
              if (Math.abs(dx) > Math.abs(dy)) setDirection(dx > 0 ? 1 : -1, 0);
              else setDirection(0, dy > 0 ? 1 : -1);
            }
            touchStartRef.current = null;
          }}
        >
          <canvas ref={canvasRef} width={GRID * CELL} height={GRID * CELL} className="w-full h-auto block" />
          {!running && (
            <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-[2px] flex flex-col items-center justify-center p-4 text-center gap-3">
              <h3 className="text-xl font-extrabold text-white">
                {gameOver ? `R.I.P. Noodle · ${score} Snacks 💀` : '🍜 Hangry Noodle'}
              </h3>
              <p className="text-xs text-slate-300 max-w-xs">
                {gameOver ? commentary : 'Devour tacos, pizza, and spicy chilies (+2 turbo!). Swipe, use Arrow keys, or tap the big D-pad.'}
              </p>
              <button
                type="button"
                onClick={() => resetSnake(true)}
                className="min-h-[44px] px-6 rounded-2xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 text-sm font-extrabold flex items-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>{gameOver ? 'Revive Noodle' : 'Unleash Noodle'}</span>
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 w-44 shrink-0">
          <div />
          <button type="button" onClick={() => setDirection(0, -1)} aria-label="Move Up" className="h-12 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-emerald-500/30 border border-slate-300 dark:border-slate-700 flex items-center justify-center cursor-pointer active:scale-95">
            <ArrowUp className="w-5 h-5 text-slate-900 dark:text-white" />
          </button>
          <div />
          <button type="button" onClick={() => setDirection(-1, 0)} aria-label="Move Left" className="h-12 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-emerald-500/30 border border-slate-300 dark:border-slate-700 flex items-center justify-center cursor-pointer active:scale-95">
            <ArrowLeft className="w-5 h-5 text-slate-900 dark:text-white" />
          </button>
          <button type="button" onClick={() => setDirection(0, 1)} aria-label="Move Down" className="h-12 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-emerald-500/30 border border-slate-300 dark:border-slate-700 flex items-center justify-center cursor-pointer active:scale-95">
            <ArrowDown className="w-5 h-5 text-slate-900 dark:text-white" />
          </button>
          <button type="button" onClick={() => setDirection(1, 0)} aria-label="Move Right" className="h-12 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-emerald-500/30 border border-slate-300 dark:border-slate-700 flex items-center justify-center cursor-pointer active:scale-95">
            <ArrowRight className="w-5 h-5 text-slate-900 dark:text-white" />
          </button>
        </div>
      </div>
    </div>
  );
};

/* ============================================================
   GAME 3: BONK THE GOOBER (HILARIOUS REFLEX HUNTER)
   ============================================================ */
const CosmicReflexGame: React.FC<{
  best: number;
  sfx: boolean;
  onNewScore: (s: number) => void;
}> = ({ best, sfx, onNewScore }) => {
  const ROUND_SEC = 30;
  const [running, setRunning] = useState(false);
  const [timeLeft, setTimeLeft] = useState(ROUND_SEC);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [hits, setHits] = useState(0);
  const [clicks, setClicks] = useState(0);
  const [target, setTarget] = useState({ x: 50, y: 50, size: 78, emoji: '🤡' });
  const [popups, setPopups] = useState<Array<{ id: number; x: number; y: number; text: string; color: string }>>([]);
  const [finished, setFinished] = useState(false);
  const [commentary, setCommentary] = useState('Bonk every goofy Goober before time runs out! 🤡');

  const moveTarget = useCallback((nextHits = 0) => {
    const size = Math.max(52, 82 - Math.min(26, Math.floor(nextHits / 3) * 3));
    const x = 14 + Math.random() * 72;
    const y = 18 + Math.random() * 64;
    setTarget({ x, y, size, emoji: pickRandom(GOOBER_EMOJIS) });
  }, []);

  const addPopup = (x: number, y: number, text: string, color: string) => {
    const id = Date.now() + Math.random();
    setPopups(prev => [...prev.slice(-6), { id, x, y, text, color }]);
    window.setTimeout(() => {
      setPopups(prev => prev.filter(p => p.id !== id));
    }, 650);
  };

  const startRound = () => {
    setScore(0);
    setCombo(0);
    setHits(0);
    setClicks(0);
    setPopups([]);
    setTimeLeft(ROUND_SEC);
    setFinished(false);
    setCommentary('GO GO GO! BONK EM ALL! 🔨');
    moveTarget(0);
    setRunning(true);
  };

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          setRunning(false);
          setFinished(true);
          playComedySfx('win', sfx);
          return 0;
        }
        if (prev === 6) setCommentary('FINAL 5 SECONDS! PANIC MODE! 🚨');
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, sfx]);

  const handleHit = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!running) return;
    const nextCombo = combo + 1;
    const nextHits = hits + 1;
    const pts = 10 * Math.min(5, 1 + Math.floor(nextCombo / 3));
    const nextScore = score + pts;
    setCombo(nextCombo);
    setHits(nextHits);
    setClicks(c => c + 1);
    setScore(nextScore);
    onNewScore(nextScore);
    playComedySfx('bonk', sfx);
    const quip = `${pickRandom(GOOBER_HIT_QUIPS)} +${pts}`;
    addPopup(target.x, target.y, quip, '#fde047');
    setCommentary(nextCombo >= 6 ? `🔥 ${nextCombo}x STREAK!! STOP HE'S ALREADY DEAD!` : quip);
    moveTarget(nextHits);
  };

  const handleMiss = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!running) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    const py = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
    setClicks(c => c + 1);
    setCombo(0);
    playComedySfx('fail', sfx);
    const missQuip = pickRandom(GOOBER_MISS_QUIPS);
    addPopup(px, py, missQuip, '#fb7185');
    setCommentary(missQuip);
  };

  const accuracy = clicks > 0 ? Math.round((hits / clicks) * 100) : 100;
  const verdict =
    accuracy >= 90
      ? 'Literal Aimbot Certified 🤖🏆'
      : accuracy >= 70
        ? 'Certified Goober Destroyer 😎'
        : accuracy >= 45
          ? 'Solid Effort... Mostly Luck 😂'
          : 'Playing With Your Elbows? 😭💀';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-extrabold text-amber-500 dark:text-amber-300 tabular-nums">Score: {score}</span>
          <span className={`font-bold tabular-nums ${timeLeft <= 5 && running ? 'text-rose-500 animate-pulse' : 'text-cyan-600 dark:text-cyan-300'}`}>
            Time: {timeLeft}s
          </span>
          <span className="font-bold text-fuchsia-600 dark:text-fuchsia-300 tabular-nums">Combo: {combo}x</span>
          <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">Acc: {accuracy}%</span>
          <span className="font-mono text-amber-600 dark:text-amber-300 tabular-nums">Best: {best}</span>
        </div>
        <button
          type="button"
          onClick={startRound}
          className="min-h-[38px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold flex items-center gap-1.5 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5" />
          <span>{running ? 'Restart' : 'Start 30s Madness'}</span>
        </button>
      </div>

      <div className="px-3.5 py-2 rounded-xl bg-fuchsia-500/15 border border-fuchsia-500/35 text-xs font-extrabold text-fuchsia-700 dark:text-fuchsia-200 text-center">
        🎙️ {commentary}
      </div>

      <div
        onClick={handleMiss}
        className={`relative w-full h-[360px] sm:h-[400px] rounded-2xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-gradient-to-br ${
          timeLeft <= 5 && running
            ? 'from-[#2e0b1a] via-[#1c0c2b] to-[#0a0f1f]'
            : 'from-[#070d1d] via-[#0e1733] to-[#1a1030]'
        } shadow-xl select-none cursor-crosshair`}
      >
        {running && (
          <button
            type="button"
            onClick={handleHit}
            aria-label="Bonk the Goober"
            style={{
              left: `${target.x}%`,
              top: `${target.y}%`,
              width: `${target.size}px`,
              height: `${target.size}px`,
              transform: 'translate(-50%, -50%)',
            }}
            className="absolute rounded-full bg-gradient-to-br from-amber-300 via-rose-500 to-fuchsia-600 border-4 border-white/90 shadow-[0_0_32px_rgba(251,191,36,0.8)] flex items-center justify-center cursor-pointer active:scale-75 transition-transform animate-bounce"
          >
            <span style={{ fontSize: `${Math.round(target.size * 0.56)}px` }} className="leading-none">
              {target.emoji}
            </span>
          </button>
        )}

        {popups.map(p => (
          <div
            key={p.id}
            style={{ left: `${p.x}%`, top: `${p.y}%`, color: p.color, transform: 'translate(-50%, -120%)' }}
            className="absolute pointer-events-none font-black text-base drop-shadow-lg whitespace-nowrap animate-ping"
          >
            {p.text}
          </div>
        ))}

        {!running && (
          <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-[2px] flex flex-col items-center justify-center p-4 text-center gap-3">
            <h3 className="text-xl sm:text-2xl font-extrabold text-white">
              {finished ? `Time Up! Score ${score} 🎉` : '🤡 Bonk the Goober'}
            </h3>
            <p className="text-xs text-slate-300 max-w-xs">
              {finished
                ? `${verdict} · Hits: ${hits} · Accuracy: ${accuracy}%`
                : 'Tap, click, or aim with NeXuLa Hand to bonk bouncing clowns, ducks, aliens, and cheese blocks!'}
            </p>
            <button
              type="button"
              onClick={startRound}
              className="min-h-[44px] px-6 rounded-2xl bg-gradient-to-r from-amber-400 to-fuchsia-500 text-slate-950 text-sm font-extrabold flex items-center gap-2 cursor-pointer shadow-lg"
            >
              <Zap className="w-4 h-4" />
              <span>{finished ? 'Bonk Again!' : 'Start Bonking'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================
   MAIN ARCADE COMPONENT
   ============================================================ */
interface NexusGamesArcadeProps {
  onOpenHandControl?: () => void;
}

export const NexusGamesArcade: React.FC<NexusGamesArcadeProps> = ({ onOpenHandControl }) => {
  const [selectedGame, setSelectedGame] = useState<GameId>('pong');
  const [highScores, setHighScores] = useState<HighScores>(() => loadHighScores());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  const updateBest = useCallback((game: GameId, score: number) => {
    setHighScores(prev => {
      if (score <= prev[game]) return prev;
      const next = { ...prev, [game]: score };
      saveHighScores(next);
      return next;
    });
  }, []);

  const games: Array<{
    id: GameId;
    name: string;
    desc: string;
    badge: string;
    accent: string;
  }> = [
    {
      id: 'pong',
      name: '🍌 Banana Pong',
      desc: 'Flying emojis, wild mutators & savage roasts',
      badge: `Best ${highScores.pong}`,
      accent: 'from-cyan-500 to-indigo-600',
    },
    {
      id: 'snake',
      name: '🍜 Hangry Noodle',
      desc: 'Googly eyes, tacos & spicy turbo chaos',
      badge: `Best ${highScores.snake}`,
      accent: 'from-emerald-500 to-teal-600',
    },
    {
      id: 'reflex',
      name: '🤡 Bonk the Goober',
      desc: 'Smack bouncing weirdos with comedy SFX',
      badge: `Best ${highScores.reflex}`,
      accent: 'from-amber-500 to-rose-600',
    },
  ];

  return (
    <div className="space-y-5">
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0d1425] border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-500 to-rose-500 flex items-center justify-center text-white shadow-lg shrink-0">
            <Gamepad2 className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <span>NeXuS Comedy Arcade</span>
              <Sparkles className="w-4 h-4 text-amber-400" />
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Funny meme roasts, goofy sound effects, chaotic mutators, and full NeXuLa Hand support! 😂
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled(s => !s)}
            className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
              soundEnabled
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-500'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span>{soundEnabled ? 'SFX ON' : 'Muted'}</span>
          </button>

          {onOpenHandControl && (
            <button
              type="button"
              onClick={onOpenHandControl}
              className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:brightness-110 text-white text-xs font-extrabold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow"
            >
              <Hand className="w-4 h-4" />
              <span>Play with Hand</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {games.map(g => (
          <button
            key={g.id}
            type="button"
            onClick={() => {
              setSelectedGame(g.id);
              playComedySfx('pop', soundEnabled);
            }}
            className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
              selectedGame === g.id
                ? `bg-gradient-to-br ${g.accent} text-white border-transparent shadow-lg`
                : 'bg-white dark:bg-[#0d1425] border-slate-200 dark:border-slate-800 hover:border-cyan-400/50 text-slate-900 dark:text-white'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-extrabold">{g.name}</span>
              <span
                className={`text-[11px] font-mono px-2 py-0.5 rounded-lg flex items-center gap-1 tabular-nums ${
                  selectedGame === g.id
                    ? 'bg-black/25 text-white'
                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                }`}
              >
                <Trophy className="w-3 h-3" />
                {g.badge}
              </span>
            </div>
            <p className={`text-xs mt-1 ${selectedGame === g.id ? 'text-white/90' : 'text-slate-500 dark:text-slate-400'}`}>
              {g.desc}
            </p>
          </button>
        ))}
      </div>

      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0d1425] border border-slate-200 dark:border-slate-800 shadow-sm">
        {selectedGame === 'pong' && (
          <AirPongGame best={highScores.pong} sfx={soundEnabled} onNewScore={s => updateBest('pong', s)} />
        )}
        {selectedGame === 'snake' && (
          <NeonSnakeGame best={highScores.snake} sfx={soundEnabled} onNewScore={s => updateBest('snake', s)} />
        )}
        {selectedGame === 'reflex' && (
          <CosmicReflexGame best={highScores.reflex} sfx={soundEnabled} onNewScore={s => updateBest('reflex', s)} />
        )}
      </div>
    </div>
  );
};
