import { useRef, useEffect, useCallback, useState } from "react";
import {
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  Trophy,
  Gamepad2,
  Zap,
  Maximize,
  Minimize,
  Bot,
  Layers,
} from "lucide-react";

const GRID_SIZE = 20;
const CELL_SIZE = 20;
const CANVAS_SIZE = GRID_SIZE * CELL_SIZE;
const INITIAL_SPEED = 150;
const SPEED_DECREASE_PER_FOOD = 3;
const MIN_SPEED = 50;
const POINTS_PER_LEVEL = 50;
const LEVEL_SPEED_BONUS = 12; // extra ms removed per level

type Direction = "UP" | "DOWN" | "LEFT" | "RIGHT";
type Point = { x: number; y: number };

interface GameState {
  snake: Point[];
  food: Point;
  direction: Direction;
  nextDirection: Direction;
  isRunning: boolean;
  isGameOver: boolean;
  score: number;
  highScore: number;
  speed: number;
  level: number;
}

function getLevel(score: number): number {
  return Math.floor(score / POINTS_PER_LEVEL) + 1;
}

function getSpeed(level: number, foodsEatenInLevel: number): number {
  const base = INITIAL_SPEED - (level - 1) * LEVEL_SPEED_BONUS;
  return Math.max(MIN_SPEED, base - foodsEatenInLevel * SPEED_DECREASE_PER_FOOD);
}

const getRandomFood = (snake: Point[]): Point => {
  let food: Point;
  do {
    food = {
      x: Math.floor(Math.random() * GRID_SIZE),
      y: Math.floor(Math.random() * GRID_SIZE),
    };
  } while (snake.some((s) => s.x === food.x && s.y === food.y));
  return food;
};

const getInitialSnake = (): Point[] => {
  const mid = Math.floor(GRID_SIZE / 2);
  return [
    { x: mid, y: mid },
    { x: mid - 1, y: mid },
    { x: mid - 2, y: mid },
  ];
};

const OPPOSITE: Record<Direction, Direction> = {
  UP: "DOWN",
  DOWN: "UP",
  LEFT: "RIGHT",
  RIGHT: "LEFT",
};

const DIR_VECTORS: Record<Direction, Point> = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};

const DIRS: Direction[] = ["UP", "DOWN", "LEFT", "RIGHT"];

// --- AI pathfinding (BFS) ---
function aiFindDirection(state: GameState): Direction | null {
  const { snake, food } = state;
  const head = snake[0];
  const bodySet = new Set(snake.map((s) => `${s.x},${s.y}`));
  // Remove tail from blocked set since it will move
  const tail = snake[snake.length - 1];
  bodySet.delete(`${tail.x},${tail.y}`);

  // BFS from head to food
  const queue: { x: number; y: number; firstDir: Direction }[] = [];
  const visited = new Set<string>();
  visited.add(`${head.x},${head.y}`);

  for (const d of DIRS) {
    const v = DIR_VECTORS[d];
    const nx = head.x + v.x;
    const ny = head.y + v.y;
    if (
      nx >= 0 && nx < GRID_SIZE && ny >= 0 && ny < GRID_SIZE &&
      !visited.has(`${nx},${ny}`) && !bodySet.has(`${nx},${ny}`)
    ) {
      if (nx === food.x && ny === food.y) return d;
      queue.push({ x: nx, y: ny, firstDir: d });
      visited.add(`${nx},${ny}`);
    }
  }

  let qi = 0;
  while (qi < queue.length) {
    const cur = queue[qi++];
    for (const d of DIRS) {
      const v = DIR_VECTORS[d];
      const nx = cur.x + v.x;
      const ny = cur.y + v.y;
      const key = `${nx},${ny}`;
      if (
        nx >= 0 && nx < GRID_SIZE && ny >= 0 && ny < GRID_SIZE &&
        !visited.has(key) && !bodySet.has(key)
      ) {
        if (nx === food.x && ny === food.y) return cur.firstDir;
        queue.push({ x: nx, y: ny, firstDir: cur.firstDir });
        visited.add(key);
      }
    }
  }

  // No path to food — pick the safest move (longest survival)
  let bestDir: Direction | null = null;
  let bestLen = -1;
  for (const d of DIRS) {
    if (d === OPPOSITE[state.direction]) continue;
    const v = DIR_VECTORS[d];
    const nx = head.x + v.x;
    const ny = head.y + v.y;
    if (nx < 0 || nx >= GRID_SIZE || ny < 0 || ny >= GRID_SIZE) continue;
    if (bodySet.has(`${nx},${ny}`)) continue;
    // Flood-fill to estimate reachable space
    const reachable = floodFill(nx, ny, bodySet);
    if (reachable > bestLen) {
      bestLen = reachable;
      bestDir = d;
    }
  }
  return bestDir;
}

function floodFill(startX: number, startY: number, blocked: Set<string>): number {
  const visited = new Set<string>();
  visited.add(`${startX},${startY}`);
  const queue: Point[] = [{ x: startX, y: startY }];
  let count = 0;
  while (queue.length > 0) {
    const cur = queue.pop()!;
    count++;
    for (const d of DIRS) {
      const v = DIR_VECTORS[d];
      const nx = cur.x + v.x;
      const ny = cur.y + v.y;
      const key = `${nx},${ny}`;
      if (
        nx >= 0 && nx < GRID_SIZE && ny >= 0 && ny < GRID_SIZE &&
        !visited.has(key) && !blocked.has(key)
      ) {
        visited.add(key);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return count;
}

// --- Colors ---
const SNAKE_HEAD_COLOR = "oklch(0.58 0.20 155)";
const SNAKE_BODY_COLOR = "oklch(0.65 0.16 155)";
const SNAKE_TAIL_COLOR = "oklch(0.72 0.12 155)";
const FOOD_COLOR = "oklch(0.65 0.22 25)";
const FOOD_GLOW = "oklch(0.70 0.22 25 / 0.4)";
const GRID_BG = "oklch(0.96 0.015 60)";
const GRID_LINE = "oklch(0.90 0.02 80 / 0.5)";
const LEVEL_COLORS = [
  "oklch(0.65 0.18 155)", // level 1 — green
  "oklch(0.65 0.16 200)", // level 2 — teal
  "oklch(0.60 0.18 250)", // level 3 — blue
  "oklch(0.58 0.18 290)", // level 4 — purple
  "oklch(0.60 0.20 330)", // level 5 — pink
  "oklch(0.65 0.20 40)",  // level 6+ — gold
];

function getLevelColor(level: number): string {
  return LEVEL_COLORS[Math.min(level - 1, LEVEL_COLORS.length - 1)];
}

export default function SnakeGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [highScore, setHighScore] = useState(() => {
    try {
      return parseInt(localStorage.getItem("snake-highscore") || "0", 10);
    } catch {
      return 0;
    }
  });

  const stateRef = useRef<GameState>({
    snake: getInitialSnake(),
    food: { x: 15, y: 10 },
    direction: "RIGHT",
    nextDirection: "RIGHT",
    isRunning: false,
    isGameOver: false,
    score: 0,
    highScore: 0,
    speed: INITIAL_SPEED,
    level: 1,
  });

  const animFrameRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const [score, setScore] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [isGameOver, setIsGameOver] = useState(false);
  const [snakeLength, setSnakeLength] = useState(3);
  const [level, setLevel] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isAutoPlay, setIsAutoPlay] = useState(false);
  const autoPlayRef = useRef(false);

  // Keep autoPlayRef in sync
  useEffect(() => {
    autoPlayRef.current = isAutoPlay;
  }, [isAutoPlay]);

  // Track fullscreen state
  useEffect(() => {
    const onChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen();
      } else {
        el.requestFullscreen();
      }
    } catch {
      // Fullscreen API blocked (e.g. inside an iframe without allow="fullscreen")
    }
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { snake, food, level: lv } = stateRef.current;

    // Clear
    ctx.fillStyle = GRID_BG;
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    // Grid lines
    ctx.strokeStyle = GRID_LINE;
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= GRID_SIZE; i++) {
      ctx.beginPath();
      ctx.moveTo(i * CELL_SIZE, 0);
      ctx.lineTo(i * CELL_SIZE, CANVAS_SIZE);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * CELL_SIZE);
      ctx.lineTo(CANVAS_SIZE, i * CELL_SIZE);
      ctx.stroke();
    }

    // Level indicator — subtle border glow
    const lColor = getLevelColor(lv);
    ctx.shadowColor = lColor;
    ctx.shadowBlur = lv * 2;
    ctx.strokeStyle = lColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, CANVAS_SIZE - 2, CANVAS_SIZE - 2);
    ctx.shadowBlur = 0;

    // Food with glow
    const fx = food.x * CELL_SIZE + CELL_SIZE / 2;
    const fy = food.y * CELL_SIZE + CELL_SIZE / 2;
    const glowRadius = CELL_SIZE * 1.2 + Math.sin(Date.now() / 300) * 3;
    const glow = ctx.createRadialGradient(fx, fy, 2, fx, fy, glowRadius);
    glow.addColorStop(0, FOOD_GLOW);
    glow.addColorStop(1, "oklch(0.70 0.22 25 / 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(fx - glowRadius, fy - glowRadius, glowRadius * 2, glowRadius * 2);

    // Food body
    ctx.beginPath();
    ctx.arc(fx, fy, CELL_SIZE / 2 - 1, 0, Math.PI * 2);
    ctx.fillStyle = FOOD_COLOR;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(fx - 3, fy - 3, 3, 0, Math.PI * 2);
    ctx.fillStyle = "oklch(1 0 0 / 0.35)";
    ctx.fill();

    // Snake
    snake.forEach((segment, i) => {
      const x = segment.x * CELL_SIZE;
      const y = segment.y * CELL_SIZE;
      const padding = 1;
      const radius = 5;

      const t = snake.length > 1 ? i / (snake.length - 1) : 0;
      let color: string;
      if (i === 0) {
        color = SNAKE_HEAD_COLOR;
      } else if (t < 0.5) {
        color = SNAKE_BODY_COLOR;
      } else {
        color = SNAKE_TAIL_COLOR;
      }

      const sx = x + padding;
      const sy = y + padding;
      const sw = CELL_SIZE - padding * 2;
      const sh = CELL_SIZE - padding * 2;

      ctx.beginPath();
      ctx.roundRect(sx, sy, sw, sh, radius);
      ctx.fillStyle = color;
      ctx.fill();

      // Highlight
      ctx.beginPath();
      ctx.roundRect(sx + 1, sy + 1, sw - 4, sh / 2 - 1, [radius - 1, radius - 1, 0, 0]);
      ctx.fillStyle = "oklch(1 0 0 / 0.18)";
      ctx.fill();

      // Shadow
      ctx.beginPath();
      ctx.roundRect(sx + 2, sy + sh - 4, sw - 4, 3, [0, 0, 2, 2]);
      ctx.fillStyle = "oklch(0.3 0 0 / 0.08)";
      ctx.fill();

      // Eyes on head
      if (i === 0) {
        const dir = stateRef.current.direction;
        let ex1: number, ey1: number, ex2: number, ey2: number;
        const cx = x + CELL_SIZE / 2;
        const cy = y + CELL_SIZE / 2;
        const eyeOff = 4;
        const eyeForward = 3;

        if (dir === "RIGHT") {
          ex1 = cx + eyeForward; ey1 = cy - eyeOff;
          ex2 = cx + eyeForward; ey2 = cy + eyeOff;
        } else if (dir === "LEFT") {
          ex1 = cx - eyeForward; ey1 = cy - eyeOff;
          ex2 = cx - eyeForward; ey2 = cy + eyeOff;
        } else if (dir === "UP") {
          ex1 = cx - eyeOff; ey1 = cy - eyeForward;
          ex2 = cx + eyeOff; ey2 = cy - eyeForward;
        } else {
          ex1 = cx - eyeOff; ey1 = cy + eyeForward;
          ex2 = cx + eyeOff; ey2 = cy + eyeForward;
        }

        ctx.beginPath();
        ctx.arc(ex1, ey1, 3, 0, Math.PI * 2);
        ctx.fillStyle = "oklch(1 0 0 / 0.9)";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex2, ey2, 3, 0, Math.PI * 2);
        ctx.fillStyle = "oklch(1 0 0 / 0.9)";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex1, ey1, 1.5, 0, Math.PI * 2);
        ctx.fillStyle = "oklch(0.2 0 0)";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex2, ey2, 1.5, 0, Math.PI * 2);
        ctx.fillStyle = "oklch(0.2 0 0)";
        ctx.fill();
      }
    });

    // Game over overlay
    if (stateRef.current.isGameOver) {
      ctx.fillStyle = "oklch(0.15 0.01 260 / 0.5)";
      ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      ctx.fillStyle = "oklch(0.98 0 0)";
      ctx.font = "bold 24px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Game Over!", CANVAS_SIZE / 2, CANVAS_SIZE / 2 - 12);
      ctx.font = "14px system-ui, sans-serif";
      ctx.fillStyle = "oklch(0.90 0 0 / 0.8)";
      ctx.fillText(
        `Score: ${stateRef.current.score}  ·  Level ${stateRef.current.level}`,
        CANVAS_SIZE / 2,
        CANVAS_SIZE / 2 + 14
      );
      ctx.fillText(
        "Press Space or tap to restart",
        CANVAS_SIZE / 2,
        CANVAS_SIZE / 2 + 36
      );
    }
  }, []);

  const tick = useCallback(
    (timestamp: number) => {
      const state = stateRef.current;
      if (!state.isRunning || state.isGameOver) {
        draw();
        return;
      }

      if (timestamp - lastTimeRef.current < state.speed) {
        animFrameRef.current = requestAnimationFrame(tick);
        return;
      }
      lastTimeRef.current = timestamp;

      // AI: set direction before moving
      if (autoPlayRef.current) {
        const aiDir = aiFindDirection(state);
        if (aiDir && aiDir !== OPPOSITE[state.direction]) {
          state.nextDirection = aiDir;
        }
      }

      state.direction = state.nextDirection;
      const head = { ...state.snake[0] };

      switch (state.direction) {
        case "UP":    head.y -= 1; break;
        case "DOWN":  head.y += 1; break;
        case "LEFT":  head.x -= 1; break;
        case "RIGHT": head.x += 1; break;
      }

      // Wall collision
      if (head.x < 0 || head.x >= GRID_SIZE || head.y < 0 || head.y >= GRID_SIZE) {
        state.isGameOver = true;
        state.isRunning = false;
        setIsGameOver(true);
        setIsRunning(false);
        if (state.score > highScore) {
          setHighScore(state.score);
          try { localStorage.setItem("snake-highscore", String(state.score)); } catch { /* */ }
        }
        draw();
        return;
      }

      // Self collision
      if (state.snake.some((s) => s.x === head.x && s.y === head.y)) {
        state.isGameOver = true;
        state.isRunning = false;
        setIsGameOver(true);
        setIsRunning(false);
        if (state.score > highScore) {
          setHighScore(state.score);
          try { localStorage.setItem("snake-highscore", String(state.score)); } catch { /* */ }
        }
        draw();
        return;
      }

      state.snake.unshift(head);

      // Food collision
      if (head.x === state.food.x && head.y === state.food.y) {
        state.score += 10;
        state.food = getRandomFood(state.snake);

        // Level logic
        const newLevel = getLevel(state.score);
        const foodsEaten = Math.floor(state.score / 10) - (newLevel - 1) * (POINTS_PER_LEVEL / 10);
        state.level = newLevel;
        state.speed = getSpeed(newLevel, foodsEaten);

        setScore(state.score);
        setSnakeLength(state.snake.length);
        setLevel(newLevel);
      } else {
        state.snake.pop();
      }

      draw();
      animFrameRef.current = requestAnimationFrame(tick);
    },
    [draw, highScore]
  );

  const startGame = useCallback(() => {
    const state = stateRef.current;
    state.snake = getInitialSnake();
    state.food = getRandomFood(state.snake);
    state.direction = "RIGHT";
    state.nextDirection = "RIGHT";
    state.isRunning = true;
    state.isGameOver = false;
    state.score = 0;
    state.level = 1;
    state.speed = getSpeed(1, 0);
    setScore(0);
    setLevel(1);
    setIsRunning(true);
    setIsGameOver(false);
    setSnakeLength(3);
    lastTimeRef.current = 0;
    animFrameRef.current = requestAnimationFrame(tick);
  }, [tick]);

  const changeDirection = useCallback((dir: Direction) => {
    const state = stateRef.current;
    if (dir === OPPOSITE[state.direction]) return;
    state.nextDirection = dir;
  }, []);

  // Keyboard controls
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const state = stateRef.current;

      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        if (!state.isRunning || state.isGameOver) {
          startGame();
        }
        return;
      }

      // F key for fullscreen
      if (e.code === "KeyF" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        toggleFullscreen();
        return;
      }

      if (!state.isRunning) return;

      switch (e.code) {
        case "ArrowUp":    case "KeyW": e.preventDefault(); changeDirection("UP");    break;
        case "ArrowDown":  case "KeyS": e.preventDefault(); changeDirection("DOWN");  break;
        case "ArrowLeft":  case "KeyA": e.preventDefault(); changeDirection("LEFT");  break;
        case "ArrowRight": case "KeyD": e.preventDefault(); changeDirection("RIGHT"); break;
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [startGame, changeDirection, toggleFullscreen]);

  // Idle render loop
  useEffect(() => {
    let idleFrame: number;
    const idleLoop = () => {
      if (!stateRef.current.isRunning) draw();
      idleFrame = requestAnimationFrame(idleLoop);
    };
    idleFrame = requestAnimationFrame(idleLoop);
    return () => cancelAnimationFrame(idleFrame);
  }, [draw]);

  // Touch swipe
  const touchStartRef = useRef<Point | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    if (Math.max(absDx, absDy) < 20) {
      if (stateRef.current.isGameOver || !stateRef.current.isRunning) startGame();
      touchStartRef.current = null;
      return;
    }

    if (absDx > absDy) {
      changeDirection(dx > 0 ? "RIGHT" : "LEFT");
    } else {
      changeDirection(dy > 0 ? "DOWN" : "UP");
    }
    touchStartRef.current = null;
  };

  const handleDPad = (dir: Direction) => {
    if (!stateRef.current.isRunning && !stateRef.current.isGameOver) {
      startGame();
      return;
    }
    changeDirection(dir);
  };

  return (
    <div className="flex flex-col items-center gap-5 w-full" ref={containerRef}>
      {/* Score + Level row */}
      <div className="flex gap-3 items-center w-full max-w-[560px]">
        {/* Score */}
        <div className="flex-1 clay-flat bg-card p-3.5 flex items-center gap-2.5">
          <div className="size-9 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
            <Zap className="size-4.5 text-primary" />
          </div>
          <div>
            <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider leading-none mb-0.5">
              Score
            </p>
            <p className="text-xl font-bold text-foreground tabular-nums leading-none">
              {score}
            </p>
          </div>
        </div>

        {/* Level */}
        <div className="flex-1 clay-flat bg-card p-3.5 flex items-center gap-2.5">
          <div
            className="size-9 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: getLevelColor(level).replace(")", " / 0.15)") }}
          >
            <Layers className="size-4.5" style={{ color: getLevelColor(level) }} />
          </div>
          <div>
            <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider leading-none mb-0.5">
              Level
            </p>
            <p className="text-xl font-bold text-foreground tabular-nums leading-none">
              {level}
            </p>
          </div>
        </div>

        {/* Best */}
        <div className="flex-1 clay-flat bg-card p-3.5 flex items-center gap-2.5">
          <div className="size-9 rounded-xl bg-accent/15 flex items-center justify-center shrink-0">
            <Trophy className="size-4.5 text-accent" />
          </div>
          <div>
            <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider leading-none mb-0.5">
              Best
            </p>
            <p className="text-xl font-bold text-foreground tabular-nums leading-none">
              {highScore}
            </p>
          </div>
        </div>

        {/* Length */}
        <div className="flex-1 clay-flat bg-card p-3.5 flex items-center gap-2.5">
          <div className="size-9 rounded-xl bg-secondary/40 flex items-center justify-center shrink-0">
            <Gamepad2 className="size-4.5 text-secondary-foreground/70" />
          </div>
          <div>
            <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider leading-none mb-0.5">
              Length
            </p>
            <p className="text-xl font-bold text-foreground tabular-nums leading-none">
              {snakeLength}
            </p>
          </div>
        </div>
      </div>

      {/* Control bar: Auto + Fullscreen */}
      <div className="flex gap-2 w-full max-w-[560px]">
        <button
          onClick={() => {
            if (!isRunning && !isGameOver) {
              setIsAutoPlay((a) => !a);
              return;
            }
            setIsAutoPlay((a) => !a);
          }}
          className={`clay-flat px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
            isAutoPlay
              ? "bg-primary text-primary-foreground"
              : "bg-card text-muted-foreground hover:text-foreground"
          }`}
        >
          <Bot className="size-3.5" />
          Auto
        </button>

        <button
          onClick={toggleFullscreen}
          className="clay-flat bg-card px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2
                     text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
        >
          {isFullscreen ? (
            <>
              <Minimize className="size-3.5" />
              Exit Fullscreen
            </>
          ) : (
            <>
              <Maximize className="size-3.5" />
              Fullscreen
            </>
          )}
        </button>
      </div>

      {/* Level progress bar */}
      <div className="w-full max-w-[560px]">
        <div className="flex justify-between text-[10px] text-muted-foreground mb-1 px-0.5">
          <span>Level {level}</span>
          <span>
            {score % POINTS_PER_LEVEL} / {POINTS_PER_LEVEL} to next level
          </span>
        </div>
        <div className="clay-inset bg-muted h-2 rounded-full overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500 ease-out"
            style={{
              width: `${((score % POINTS_PER_LEVEL) / POINTS_PER_LEVEL) * 100}%`,
              background: getLevelColor(level),
            }}
          />
        </div>
      </div>

      {/* Game canvas */}
      <div
        className={`clay-xl bg-card p-3 relative ${isFullscreen ? "flex items-center justify-center h-full" : ""}`}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <canvas
          ref={canvasRef}
          width={CANVAS_SIZE}
          height={CANVAS_SIZE}
          className="rounded-lg block"
          style={{
            width: isFullscreen ? "min(80vh, 80vw)" : CANVAS_SIZE,
            height: isFullscreen ? "min(80vh, 80vw)" : CANVAS_SIZE,
            imageRendering: "pixelated",
          }}
        />

        {/* Start overlay */}
        {!isRunning && !isGameOver && (
          <div className="absolute inset-3 rounded-lg flex flex-col items-center justify-center bg-card/80 backdrop-blur-sm">
            <div className="clay-flat bg-primary/10 p-5 mb-4">
              <Gamepad2 className="size-10 text-primary" />
            </div>
            <p className="text-lg font-bold text-foreground mb-1">
              Clay Snake
            </p>
            <p className="text-sm text-muted-foreground mb-2">
              Use arrow keys or WASD
            </p>
            {isAutoPlay && (
              <p className="text-xs text-primary font-medium mb-2 flex items-center gap-1.5">
                <Bot className="size-3" />
                Auto-play enabled — the snake will play itself
              </p>
            )}
            <button
              onClick={startGame}
              className="clay bg-primary text-primary-foreground px-8 py-3 rounded-xl font-semibold text-sm
                         hover:scale-105 active:scale-95 transition-transform cursor-pointer"
            >
              Start Game
            </button>
            <p className="text-xs text-muted-foreground mt-3">
              Press Space · F for fullscreen
            </p>
          </div>
        )}
      </div>

      {/* Mobile D-pad */}
      <div className="flex flex-col items-center gap-1 mt-1 sm:hidden select-none">
        <button
          onTouchStart={(e) => { e.preventDefault(); handleDPad("UP"); }}
          className="clay bg-card w-14 h-14 rounded-xl flex items-center justify-center active:scale-90 transition-transform"
          aria-label="Up"
        >
          <ArrowUp className="size-5 text-foreground" />
        </button>
        <div className="flex gap-1">
          <button
            onTouchStart={(e) => { e.preventDefault(); handleDPad("LEFT"); }}
            className="clay bg-card w-14 h-14 rounded-xl flex items-center justify-center active:scale-90 transition-transform"
            aria-label="Left"
          >
            <ArrowLeft className="size-5 text-foreground" />
          </button>
          <button
            onTouchStart={(e) => {
              e.preventDefault();
              if (stateRef.current.isGameOver || !stateRef.current.isRunning) startGame();
            }}
            className="clay bg-primary w-14 h-14 rounded-xl flex items-center justify-center active:scale-90 transition-transform"
            aria-label="Action"
          >
            <RotateCcw className="size-5 text-primary-foreground" />
          </button>
          <button
            onTouchStart={(e) => { e.preventDefault(); handleDPad("RIGHT"); }}
            className="clay bg-card w-14 h-14 rounded-xl flex items-center justify-center active:scale-90 transition-transform"
            aria-label="Right"
          >
            <ArrowRight className="size-5 text-foreground" />
          </button>
        </div>
        <button
          onTouchStart={(e) => { e.preventDefault(); handleDPad("DOWN"); }}
          className="clay bg-card w-14 h-14 rounded-xl flex items-center justify-center active:scale-90 transition-transform"
          aria-label="Down"
        >
          <ArrowDown className="size-5 text-foreground" />
        </button>
      </div>

      {/* Keyboard hints */}
      <div className="hidden sm:flex gap-3 items-center text-xs text-muted-foreground flex-wrap justify-center">
        <span className="clay-flat bg-muted px-3 py-1.5 rounded-lg font-mono">↑ ↓ ← →</span>
        <span>or</span>
        <span className="clay-flat bg-muted px-3 py-1.5 rounded-lg font-mono">W A S D</span>
        <span>to move</span>
        <span className="mx-1 text-border">·</span>
        <span className="clay-flat bg-muted px-3 py-1.5 rounded-lg font-mono">F</span>
        <span>fullscreen</span>
        <span className="mx-1 text-border">·</span>
        <span className="clay-flat bg-muted px-3 py-1.5 rounded-lg font-mono">Space</span>
        <span>start</span>
      </div>
    </div>
  );
}
