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
  Target,
  Zap,
  Sparkles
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

interface NexusGamesArcadeProps {
  onOpenHandControl?: () => void;
}

/* ============================================================
   GAME 1: AIR PONG (Mouse / Touch / Keys / NeXuLa Hand Cursor)
   ============================================================ */
const AirPongGame: React.FC<{ best: number; onNewScore: (s: number) => void }> = ({ best, onNewScore }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [running, setRunning] = useState(false);
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [handActive, setHandActive] = useState(false);

  const stateRef = useRef({
    W: 640,
    H: 400,
    paddleW: 112,
    paddleH: 14,
    playerX: 264,
    aiX: 264,
    ballX: 320,
    ballY: 200,
    vx: 3.8,
    vy: -4.2,
    radius: 9,
    playerScore: 0,
    aiScore: 0,
    keysLeft: false,
    keysRight: false,
  });

  const resetMatch = useCallback((autoStart = true) => {
    const s = stateRef.current;
    s.playerX = (s.W - s.paddleW) / 2;
    s.aiX = (s.W - s.paddleW) / 2;
    s.ballX = s.W / 2;
    s.ballY = s.H / 2;
    s.vx = (Math.random() > 0.5 ? 1 : -1) * 3.8;
    s.vy = -4.2;
    s.playerScore = 0;
    s.aiScore = 0;
    setScore(0);
    setAiScore(0);
    setGameOver(false);
    setRunning(autoStart);
  }, []);

  // Listen to NeXuLa Hand cursor normalized X position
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

  // Keyboard support
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        stateRef.current.keysLeft = true;
      }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        stateRef.current.keysRight = true;
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        stateRef.current.keysLeft = false;
      }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        stateRef.current.keysRight = false;
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  // Main animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const draw = () => {
      const s = stateRef.current;
      ctx.fillStyle = '#070d1d';
      ctx.fillRect(0, 0, s.W, s.H);

      // Center court dashed line
      ctx.strokeStyle = 'rgba(34,211,238,0.22)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(0, s.H / 2);
      ctx.lineTo(s.W, s.H / 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // AI Paddle (top)
      ctx.fillStyle = '#a855f7';
      ctx.shadowColor = '#a855f7';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.roundRect(s.aiX, 18, s.paddleW, s.paddleH, 7);
      ctx.fill();

      // Player Paddle (bottom)
      ctx.fillStyle = '#22d3ee';
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.roundRect(s.playerX, s.H - 32, s.paddleW, s.paddleH, 7);
      ctx.fill();

      // Ball
      ctx.fillStyle = '#fbbf24';
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(s.ballX, s.ballY, s.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    };

    const tick = () => {
      const s = stateRef.current;
      if (running && !gameOver) {
        if (s.keysLeft) s.playerX = Math.max(0, s.playerX - 7.5);
        if (s.keysRight) s.playerX = Math.min(s.W - s.paddleW, s.playerX + 7.5);

        s.ballX += s.vx;
        s.ballY += s.vy;

        // Left / right walls
        if (s.ballX - s.radius <= 0) {
          s.ballX = s.radius;
          s.vx = Math.abs(s.vx);
        } else if (s.ballX + s.radius >= s.W) {
          s.ballX = s.W - s.radius;
          s.vx = -Math.abs(s.vx);
        }

        // Smooth AI tracking
        const aiCenter = s.aiX + s.paddleW / 2;
        const aiSpeed = Math.min(5.1, 3.6 + s.playerScore * 0.14);
        if (s.ballX < aiCenter - 10) s.aiX = Math.max(0, s.aiX - aiSpeed);
        else if (s.ballX > aiCenter + 10) s.aiX = Math.min(s.W - s.paddleW, s.aiX + aiSpeed);

        // AI paddle bounce
        if (
          s.vy < 0 &&
          s.ballY - s.radius <= 32 &&
          s.ballY >= 14 &&
          s.ballX >= s.aiX - 6 &&
          s.ballX <= s.aiX + s.paddleW + 6
        ) {
          s.ballY = 32 + s.radius;
          const offset = (s.ballX - (s.aiX + s.paddleW / 2)) / (s.paddleW / 2);
          s.vx = offset * 5.2;
          s.vy = Math.min(9.2, Math.abs(s.vy) * 1.04);
        }

        // Player paddle bounce (awards rally point!)
        if (
          s.vy > 0 &&
          s.ballY + s.radius >= s.H - 32 &&
          s.ballY <= s.H - 12 &&
          s.ballX >= s.playerX - 8 &&
          s.ballX <= s.playerX + s.paddleW + 8
        ) {
          s.ballY = s.H - 32 - s.radius;
          const offset = (s.ballX - (s.playerX + s.paddleW / 2)) / (s.paddleW / 2);
          s.vx = offset * 5.6;
          s.vy = -Math.min(9.6, Math.abs(s.vy) * 1.05);
          s.playerScore += 1;
          setScore(s.playerScore);
          onNewScore(s.playerScore);
        }

        // Ball missed at top -> bonus 3 pts!
        if (s.ballY < -10) {
          s.playerScore += 3;
          setScore(s.playerScore);
          onNewScore(s.playerScore);
          s.ballX = s.W / 2;
          s.ballY = s.H / 2;
          s.vx = (Math.random() > 0.5 ? 1 : -1) * 4;
          s.vy = 4.2;
        }

        // Ball missed at bottom -> AI scores (first to 5 misses = game over)
        if (s.ballY > s.H + 10) {
          s.aiScore += 1;
          setAiScore(s.aiScore);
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

      draw();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [running, gameOver, onNewScore]);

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
        <div className="flex items-center gap-3">
          <span className="font-extrabold text-cyan-500 dark:text-cyan-300 tabular-nums">
            Score: {score}
          </span>
          <span className="font-bold text-rose-500 dark:text-rose-300 tabular-nums">
            Misses: {aiScore}/5
          </span>
          <span className="font-mono text-amber-600 dark:text-amber-300 tabular-nums">
            Best: {best}
          </span>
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
            <span>{gameOver ? 'Play Again' : running ? 'Pause' : 'Start'}</span>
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

      <div className="relative rounded-2xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-[#070d1d] shadow-xl">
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
          <div className="absolute inset-0 bg-slate-950/65 backdrop-blur-[2px] flex flex-col items-center justify-center p-4 text-center gap-3">
            <h3 className="text-xl font-extrabold text-white">
              {gameOver ? `Game Over · Score ${score}` : 'Air Pong'}
            </h3>
            <p className="text-xs text-slate-300 max-w-xs">
              Move with your mouse, finger, Arrow keys, or turn on <strong className="text-cyan-300">NeXuLa Hand</strong> to play hands-free!
            </p>
            <button
              type="button"
              onClick={() => resetMatch(true)}
              className="min-h-[44px] px-6 rounded-2xl bg-gradient-to-r from-cyan-500 to-indigo-600 text-white text-sm font-extrabold flex items-center gap-2 cursor-pointer shadow-lg"
            >
              <Play className="w-4 h-4" />
              <span>{gameOver ? 'Play Again' : 'Start Match'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================
   GAME 2: NEON SNAKE (Arrow Keys / WASD / Swipe / On-Screen D-Pad)
   ============================================================ */
const NeonSnakeGame: React.FC<{ best: number; onNewScore: (s: number) => void }> = ({ best, onNewScore }) => {
  const GRID = 18;
  const CELL = 22;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [running, setRunning] = useState(false);
  const [score, setScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);

  const snakeRef = useRef<Array<{ x: number; y: number }>>([
    { x: 9, y: 9 },
    { x: 8, y: 9 },
    { x: 7, y: 9 },
  ]);
  const dirRef = useRef<{ x: number; y: number }>({ x: 1, y: 0 });
  const pendingDirRef = useRef<{ x: number; y: number }>({ x: 1, y: 0 });
  const foodRef = useRef<{ x: number; y: number }>({ x: 13, y: 9 });
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const spawnFood = (body: Array<{ x: number; y: number }>) => {
    for (let tries = 0; tries < 200; tries++) {
      const fx = Math.floor(Math.random() * GRID);
      const fy = Math.floor(Math.random() * GRID);
      if (!body.some(seg => seg.x === fx && seg.y === fy)) return { x: fx, y: fy };
    }
    return { x: 2, y: 2 };
  };

  const resetSnake = useCallback((startNow = true) => {
    const startBody = [
      { x: 9, y: 9 },
      { x: 8, y: 9 },
      { x: 7, y: 9 },
    ];
    snakeRef.current = startBody;
    dirRef.current = { x: 1, y: 0 };
    pendingDirRef.current = { x: 1, y: 0 };
    foodRef.current = spawnFood(startBody);
    setScore(0);
    setGameOver(false);
    setRunning(startNow);
  }, []);

  const setDirection = useCallback((nx: number, ny: number) => {
    const cur = dirRef.current;
    if (nx === -cur.x && ny === -cur.y) return;
    pendingDirRef.current = { x: nx, y: ny };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        setDirection(0, -1);
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setDirection(0, 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        setDirection(-1, 0);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        setDirection(1, 0);
      }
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
    ctx.fillStyle = '#070d1d';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(148,163,184,0.09)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID; i++) {
      ctx.beginPath();
      ctx.moveTo(i * CELL, 0);
      ctx.lineTo(i * CELL, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * CELL);
      ctx.lineTo(size, i * CELL);
      ctx.stroke();
    }

    // Food
    const f = foodRef.current;
    ctx.fillStyle = '#f43f5e';
    ctx.shadowColor = '#f43f5e';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(f.x * CELL + CELL / 2, f.y * CELL + CELL / 2, CELL * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Snake
    snakeRef.current.forEach((seg, idx) => {
      ctx.fillStyle = idx === 0 ? '#22d3ee' : '#10b981';
      ctx.beginPath();
      ctx.roundRect(seg.x * CELL + 2, seg.y * CELL + 2, CELL - 4, CELL - 4, 5);
      ctx.fill();
    });
  }, []);

  useEffect(() => {
    drawBoard();
  }, [drawBoard]);

  useEffect(() => {
    if (!running || gameOver) return;
    const stepMs = Math.max(82, 155 - score * 4);
    const id = window.setInterval(() => {
      dirRef.current = pendingDirRef.current;
      const body = snakeRef.current;
      const head = {
        x: body[0].x + dirRef.current.x,
        y: body[0].y + dirRef.current.y,
      };

      // Wall or self collision
      if (
        head.x < 0 ||
        head.x >= GRID ||
        head.y < 0 ||
        head.y >= GRID ||
        body.some(seg => seg.x === head.x && seg.y === head.y)
      ) {
        setGameOver(true);
        setRunning(false);
        drawBoard();
        return;
      }

      const nextBody = [head, ...body];
      if (head.x === foodRef.current.x && head.y === foodRef.current.y) {
        const nextScore = score + 1;
        setScore(nextScore);
        onNewScore(nextScore);
        foodRef.current = spawnFood(nextBody);
      } else {
        nextBody.pop();
      }
      snakeRef.current = nextBody;
      drawBoard();
    }, stepMs);

    return () => window.clearInterval(id);
  }, [running, gameOver, score, drawBoard, onNewScore]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-3">
          <span className="font-extrabold text-emerald-500 dark:text-emerald-300 tabular-nums">
            Score: {score}
          </span>
          <span className="font-mono text-amber-600 dark:text-amber-300 tabular-nums">
            Best: {best}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => (gameOver ? resetSnake(true) : setRunning(r => !r))}
            className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 cursor-pointer"
          >
            {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{gameOver ? 'Play Again' : running ? 'Pause' : 'Start'}</span>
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

      <div className="flex flex-col md:flex-row items-center justify-center gap-5">
        <div
          className="relative rounded-2xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-[#070d1d] shadow-xl max-w-[396px] w-full"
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
            <div className="absolute inset-0 bg-slate-950/65 backdrop-blur-[2px] flex flex-col items-center justify-center p-4 text-center gap-3">
              <h3 className="text-xl font-extrabold text-white">
                {gameOver ? `Game Over · Score ${score}` : 'Neon Snake'}
              </h3>
              <p className="text-xs text-slate-300 max-w-xs">
                Use Arrow keys, WASD, swipe on the board, or tap the D-pad buttons.
              </p>
              <button
                type="button"
                onClick={() => resetSnake(true)}
                className="min-h-[44px] px-6 rounded-2xl bg-gradient-to-r from-emerald-500 to-cyan-600 text-white text-sm font-extrabold flex items-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>{gameOver ? 'Play Again' : 'Start Snake'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Thumb-friendly / Hand-friendly D-pad */}
        <div className="grid grid-cols-3 gap-2 w-44 shrink-0">
          <div />
          <button
            type="button"
            onClick={() => setDirection(0, -1)}
            aria-label="Move Up"
            className="h-12 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-emerald-500/30 border border-slate-300 dark:border-slate-700 flex items-center justify-center cursor-pointer active:scale-95"
          >
            <ArrowUp className="w-5 h-5 text-slate-900 dark:text-white" />
          </button>
          <div />
          <button
            type="button"
            onClick={() => setDirection(-1, 0)}
            aria-label="Move Left"
            className="h-12 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-emerald-500/30 border border-slate-300 dark:border-slate-700 flex items-center justify-center cursor-pointer active:scale-95"
          >
            <ArrowLeft className="w-5 h-5 text-slate-900 dark:text-white" />
          </button>
          <button
            type="button"
            onClick={() => setDirection(0, 1)}
            aria-label="Move Down"
            className="h-12 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-emerald-500/30 border border-slate-300 dark:border-slate-700 flex items-center justify-center cursor-pointer active:scale-95"
          >
            <ArrowDown className="w-5 h-5 text-slate-900 dark:text-white" />
          </button>
          <button
            type="button"
            onClick={() => setDirection(1, 0)}
            aria-label="Move Right"
            className="h-12 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-emerald-500/30 border border-slate-300 dark:border-slate-700 flex items-center justify-center cursor-pointer active:scale-95"
          >
            <ArrowRight className="w-5 h-5 text-slate-900 dark:text-white" />
          </button>
        </div>
      </div>
    </div>
  );
};

/* ============================================================
   GAME 3: COSMIC REFLEX TARGET (Great with Mouse, Touch & NeXuLa Hand!)
   ============================================================ */
const CosmicReflexGame: React.FC<{ best: number; onNewScore: (s: number) => void }> = ({ best, onNewScore }) => {
  const ROUND_SEC = 30;
  const [running, setRunning] = useState(false);
  const [timeLeft, setTimeLeft] = useState(ROUND_SEC);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [hits, setHits] = useState(0);
  const [clicks, setClicks] = useState(0);
  const [target, setTarget] = useState({ x: 50, y: 50, size: 68 });
  const [finished, setFinished] = useState(false);

  const moveTarget = useCallback((nextHits = 0) => {
    const size = Math.max(46, 70 - Math.min(20, Math.floor(nextHits / 3) * 3));
    const x = 14 + Math.random() * 72;
    const y = 16 + Math.random() * 68;
    setTarget({ x, y, size });
  }, []);

  const startRound = () => {
    setScore(0);
    setCombo(0);
    setHits(0);
    setClicks(0);
    setTimeLeft(ROUND_SEC);
    setFinished(false);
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
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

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
    moveTarget(nextHits);
  };

  const handleMiss = () => {
    if (!running) return;
    setClicks(c => c + 1);
    setCombo(0);
  };

  const accuracy = clicks > 0 ? Math.round((hits / clicks) * 100) : 100;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-extrabold text-amber-500 dark:text-amber-300 tabular-nums">
            Score: {score}
          </span>
          <span className="font-bold text-cyan-600 dark:text-cyan-300 tabular-nums">
            Time: {timeLeft}s
          </span>
          <span className="font-bold text-fuchsia-600 dark:text-fuchsia-300 tabular-nums">
            Combo: {combo}x
          </span>
          <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
            Acc: {accuracy}%
          </span>
          <span className="font-mono text-amber-600 dark:text-amber-300 tabular-nums">
            Best: {best}
          </span>
        </div>
        <button
          type="button"
          onClick={startRound}
          className="min-h-[38px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold flex items-center gap-1.5 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5" />
          <span>{running ? 'Restart' : 'Start 30s Round'}</span>
        </button>
      </div>

      <div
        onClick={handleMiss}
        className="relative w-full h-[360px] sm:h-[400px] rounded-2xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-gradient-to-br from-[#070d1d] via-[#0e1733] to-[#1a1030] shadow-xl select-none cursor-crosshair"
      >
        {running && (
          <button
            type="button"
            onClick={handleHit}
            aria-label="Hit Target"
            style={{
              left: `${target.x}%`,
              top: `${target.y}%`,
              width: `${target.size}px`,
              height: `${target.size}px`,
              transform: 'translate(-50%, -50%)',
            }}
            className="absolute rounded-full bg-gradient-to-br from-amber-300 via-rose-500 to-fuchsia-600 border-4 border-white/90 shadow-[0_0_28px_rgba(251,191,36,0.75)] flex items-center justify-center cursor-pointer active:scale-90 transition-transform"
          >
            <Target className="w-1/2 h-1/2 text-white" />
          </button>
        )}

        {!running && (
          <div className="absolute inset-0 bg-slate-950/65 backdrop-blur-[2px] flex flex-col items-center justify-center p-4 text-center gap-3">
            <h3 className="text-xl font-extrabold text-white">
              {finished ? `Time Up! Score ${score}` : 'Cosmic Reflex Target'}
            </h3>
            <p className="text-xs text-slate-300 max-w-xs">
              {finished
                ? `Hits: ${hits} · Accuracy: ${accuracy}% · Best: ${best}`
                : 'Tap, click, or aim with NeXuLa Hand Auto-Dwell to hit glowing targets before the 30s timer runs out!'}
            </p>
            <button
              type="button"
              onClick={startRound}
              className="min-h-[44px] px-6 rounded-2xl bg-gradient-to-r from-amber-500 to-rose-500 text-slate-950 text-sm font-extrabold flex items-center gap-2 cursor-pointer shadow-lg"
            >
              <Zap className="w-4 h-4" />
              <span>{finished ? 'Play Again' : 'Start Round'}</span>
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
export const NexusGamesArcade: React.FC<NexusGamesArcadeProps> = ({ onOpenHandControl }) => {
  const [selectedGame, setSelectedGame] = useState<GameId>('pong');
  const [highScores, setHighScores] = useState<HighScores>(() => loadHighScores());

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
      name: 'Air Pong',
      desc: 'Mouse, touch, keys, or NeXuLa hand paddle',
      badge: `Best ${highScores.pong}`,
      accent: 'from-cyan-500 to-indigo-600',
    },
    {
      id: 'snake',
      name: 'Neon Snake',
      desc: 'Arrow keys, swipe, or big D-pad',
      badge: `Best ${highScores.snake}`,
      accent: 'from-emerald-500 to-teal-600',
    },
    {
      id: 'reflex',
      name: 'Cosmic Reflex',
      desc: 'Fast target hunter — great with Auto-Dwell',
      badge: `Best ${highScores.reflex}`,
      accent: 'from-amber-500 to-rose-600',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0d1425] border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-500 to-rose-500 flex items-center justify-center text-white shadow-lg shrink-0">
            <Gamepad2 className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <span>NeXuS Games Arcade</span>
              <Sparkles className="w-4 h-4 text-amber-400" />
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Play directly in NeXuS using touch, mouse, keyboard, or hands-free with NeXuLa Hand. Best scores save automatically on this device.
            </p>
          </div>
        </div>

        {onOpenHandControl && (
          <button
            type="button"
            onClick={onOpenHandControl}
            className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-cyan-600 to-indigo-600 hover:brightness-110 text-white text-xs font-extrabold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow"
          >
            <Hand className="w-4 h-4" />
            <span>Play with NeXuLa Hand</span>
          </button>
        )}
      </div>

      {/* Game Picker Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {games.map(g => (
          <button
            key={g.id}
            type="button"
            onClick={() => setSelectedGame(g.id)}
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
            <p
              className={`text-xs mt-1 ${
                selectedGame === g.id ? 'text-white/90' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {g.desc}
            </p>
          </button>
        ))}
      </div>

      {/* Active Game Stage */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0d1425] border border-slate-200 dark:border-slate-800 shadow-sm">
        {selectedGame === 'pong' && (
          <AirPongGame best={highScores.pong} onNewScore={s => updateBest('pong', s)} />
        )}
        {selectedGame === 'snake' && (
          <NeonSnakeGame best={highScores.snake} onNewScore={s => updateBest('snake', s)} />
        )}
        {selectedGame === 'reflex' && (
          <CosmicReflexGame best={highScores.reflex} onNewScore={s => updateBest('reflex', s)} />
        )}
      </div>
    </div>
  );
};
