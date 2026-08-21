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

const GRID_SIZE = 30;
const CELL_SIZE = 20;
const CANVAS_SIZE = GRID_SIZE * CELL_SIZE;
const INITIAL_SPEED = 150;
const SPEED_DECREASE_PER_FOOD = 3;
const MIN_SPEED = 50;
const POINTS_PER_LEVEL = 50;
const LEVEL_SPEED_BONUS = 12;

type Direction = "UP" | "DOWN" | "LEFT" | "RIGHT";
type Point = { x: number; y: number };

interface GameState {
  snake: Point[];
  food: Point;
  direction: Direction;
  nextDirection: Direction;
  isRunning: boolean;
  isGameOver: boolean;
  isWin: boolean;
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

function getRandomFood(snake: Point[]): Point {
  const occupied = new Set(snake.map((s) => `${s.x},${s.y}`));
  const free: Point[] = [];
  for (let x = 0; x < GRID_SIZE; x++) {
    for (let y = 0; y < GRID_SIZE; y++) {
      if (!occupied.has(`${x},${y}`)) free.push({ x, y });
    }
  }
  if (free.length === 0) return { x: -1, y: -1 };
  return free[Math.floor(Math.random() * free.length)];
}

function getInitialSnake(): Point[] {
  const mid = Math.floor(GRID_SIZE / 2);
  return [
    { x: mid, y: mid },
    { x: mid - 1, y: mid },
    { x: mid - 2, y: mid },
  ];
}

const OPPOSITE: Record<Direction, Direction> = {
  UP: "DOWN", DOWN: "UP", LEFT: "RIGHT", RIGHT: "LEFT",
};

const DIR_VECTORS: Record<Direction, Point> = {
  UP: { x: 0, y: -1 }, DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 }, RIGHT: { x: 1, y: 0 },
};

const ALL_DIRS: Direction[] = ["UP", "DOWN", "LEFT", "RIGHT"];

// ═══════════════════════════════════════════════════════════════
// AI — Greedy + Tail Chase (v2 — fixes flood-fill + survival)
// ═══════════════════════════════════════════════════════════════

/** BFS shortest path. Returns first direction or null. */
function bfsPath(
  start: Point, target: Point, blocked: Set<string>
): Direction | null {
  const visited = new Set<string>();
  visited.add(`${start.x},${start.y}`);
  const queue: { x: number; y: number; firstDir: Direction }[] = [];

  for (const d of ALL_DIRS) {
    const v = DIR_VECTORS[d];
    const nx = start.x + v.x, ny = start.y + v.y;
    const key = `${nx},${ny}`;
    if (nx < 0 || nx >= GRID_SIZE || ny < 0 || ny >= GRID_SIZE) continue;
    if (visited.has(key) || blocked.has(key)) continue;
    if (nx === target.x && ny === target.y) return d;
    queue.push({ x: nx, y: ny, firstDir: d });
    visited.add(key);
  }

  let qi = 0;
  while (qi < queue.length) {
    const cur = queue[qi++];
    for (const d of ALL_DIRS) {
      const v = DIR_VECTORS[d];
      const nx = cur.x + v.x, ny = cur.y + v.y;
      const key = `${nx},${ny}`;
      if (nx < 0 || nx >= GRID_SIZE || ny < 0 || ny >= GRID_SIZE) continue;
      if (visited.has(key) || blocked.has(key)) continue;
      if (nx === target.x && ny === target.y) return cur.firstDir;
      queue.push({ x: nx, y: ny, firstDir: cur.firstDir });
      visited.add(key);
    }
  }
  return null;
}

/** BFS reachable count (not just path check) */
function bfsReachable(
  start: Point, blocked: Set<string>
): number {
  const key0 = `${start.x},${start.y}`;
  if (blocked.has(key0)) return 0;
  const visited = new Set<string>();
  visited.add(key0);
  const queue: Point[] = [start];
  let count = 0;
  let qi = 0;
  while (qi < queue.length) {
    const cur = queue[qi++];
    count++;
    for (const d of ALL_DIRS) {
      const v = DIR_VECTORS[d];
      const nx = cur.x + v.x, ny = cur.y + v.y;
      const key = `${nx},${ny}`;
      if (nx < 0 || nx >= GRID_SIZE || ny < 0 || ny >= GRID_SIZE) continue;
      if (visited.has(key) || blocked.has(key)) continue;
      visited.add(key);
      queue.push({ x: nx, y: ny });
    }
  }
  return count;
}

/**
 * Build the blocked set for pathfinding.
 * - Exclude head (it moves away)
 * - Exclude tail (it moves and frees the cell)
 * - Block everything else
 */
function buildBlocked(snake: Point[]): Set<string> {
  const blocked = new Set<string>();
  for (let i = 1; i < snake.length - 1; i++) {
    blocked.add(`${snake[i].x},${snake[i].y}`);
  }
  return blocked;
}

/**
 * Build the blocked set for flood-fill AFTER a move.
 * Does NOT include the new head (flood-fill starts there).
 * If ateFood: tail stays → block it. If not: tail moves → exclude it.
 */
function buildBlockedAfterMove(
  snake: Point[], nextHead: Point, ateFood: boolean
): Set<string> {
  const blocked = new Set<string>();
  // Head position is NOT blocked — flood-fill starts there.
  // Body from index 1 onward:
  //   If ateFood: snake stays same length, block indices 1..length-1 (old head stays as body)
  //   If !ateFood: tail pops, block indices 1..length-2 (exclude old tail)
  const bodyEnd = ateFood ? snake.length : snake.length - 1;
  for (let i = 1; i < bodyEnd; i++) {
    blocked.add(`${snake[i].x},${snake[i].y}`);
  }
  return blocked;
}

/**
 * Core AI:
 * 1. Chase food (BFS) — only if we can still reach our tail after
 * 2. Chase tail (survival mode)
 * 3. Flood-fill safety — pick move with most space, preferring tail-reachable moves
 */
function aiFindDirection(state: GameState): Direction {
  const { snake, food, direction } = state;
  const head = snake[0];
  const tail = snake[snake.length - 1];

  // Collect valid candidate moves (not wall, not opposite)
  const candidates: { dir: Direction; nx: number; ny: number }[] = [];
  for (const d of ALL_DIRS) {
    if (d === OPPOSITE[direction]) continue;
    const v = DIR_VECTORS[d];
    const nx = head.x + v.x, ny = head.y + v.y;
    if (nx < 0 || nx >= GRID_SIZE || ny < 0 || ny >= GRID_SIZE) continue;
    // Check not hitting body (excluding tail, which moves)
    let hitBody = false;
    for (let i = 0; i < snake.length - 1; i++) {
      if (snake[i].x === nx && snake[i].y === ny) { hitBody = true; break; }
    }
    if (!hitBody) candidates.push({ dir: d, nx, ny });
  }
  if (candidates.length === 0) return direction; // truly stuck

  // ── Evaluate each candidate ──
  type Candidate = typeof candidates[0];
  interface Evaluated extends Candidate {
    space: number;
    canReachTail: boolean;
    distToFood: number;
    eatsFood: boolean;
  }

  const evaluated: Evaluated[] = candidates.map((c) => {
    const ateFood = c.nx === food.x && c.ny === food.y;
    // Build post-move blocked set (exclude new head for flood-fill)
    const blocked = buildBlockedAfterMove(snake, { x: c.nx, y: c.ny }, ateFood);
    const space = bfsReachable({ x: c.nx, y: c.ny }, blocked);

    // Simulate full snake after this move
    const newSnake: Point[] = [{ x: c.nx, y: c.ny }];
    for (let i = 0; i < (ateFood ? snake.length : snake.length - 1); i++) {
      newSnake.push(snake[i]);
    }
    // Check if new tail is reachable from new head
    const newTail = newSnake[newSnake.length - 1];
    const blockedForTail = new Set<string>();
    for (let i = 1; i < newSnake.length - 1; i++) {
      blockedForTail.add(`${newSnake[i].x},${newSnake[i].y}`);
    }
    blockedForTail.add(`${newSnake[0].x},${newSnake[0].y}`); // head is body
    const canReachTail = bfsPath({ x: c.nx, y: c.ny }, newTail, blockedForTail) !== null;

    const distToFood = Math.abs(c.nx - food.x) + Math.abs(c.ny - food.y);
    return { ...c, space, canReachTail, distToFood, eatsFood: ateFood };
  });

  // ── Step 1: Best food-chasing move that maintains tail access ──
  const safeMoves = evaluated.filter((e) => e.canReachTail);
  if (safeMoves.length > 0) {
    // Prefer eating food, then closest to food, then most space
    safeMoves.sort((a, b) => {
      if (a.eatsFood !== b.eatsFood) return a.eatsFood ? -1 : 1;
      if (a.distToFood !== b.distToFood) return a.distToFood - b.distToFood;
      return b.space - a.space;
    });
    return safeMoves[0].dir;
  }

  // ── Step 2: No safe move keeps tail access — pick most space ──
  // (The snake is in a tight spot; maximize reachable area to survive longer)
  evaluated.sort((a, b) => b.space - a.space);
  return evaluated[0].dir;
}

// ─── Colors ────────────────────────────────────────────────────

const SNAKE_HEAD_COLOR = "oklch(0.58 0.20 155)";
const SNAKE_BODY_COLOR = "oklch(0.65 0.16 155)";
const SNAKE_TAIL_COLOR = "oklch(0.72 0.12 155)";
const FOOD_COLOR = "oklch(0.65 0.22 25)";
const FOOD_GLOW = "oklch(0.70 0.22 25 / 0.4)";
const GRID_BG = "oklch(0.96 0.015 60)";
const GRID_LINE = "oklch(0.90 0.02 80 / 0.5)";
const LEVEL_COLORS = [
  "oklch(0.65 0.18 155)", "oklch(0.65 0.16 200)", "oklch(0.60 0.18 250)",
  "oklch(0.58 0.18 290)", "oklch(0.60 0.20 330)", "oklch(0.65 0.20 40)",
];

function getLevelColor(lv: number): string {
  return LEVEL_COLORS[Math.min(lv - 1, LEVEL_COLORS.length - 1)];
}

// ─── Component ─────────────────────────────────────────────────

export default function SnakeGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [highScore, setHighScore] = useState(() => {
    try { return parseInt(localStorage.getItem("snake-highscore") || "0", 10); }
    catch { return 0; }
  });

  const stateRef = useRef<GameState>({
    snake: getInitialSnake(),
    food: { x: 15, y: 15 },
    direction: "RIGHT",
    nextDirection: "RIGHT",
    isRunning: false,
    isGameOver: false,
    isWin: false,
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
  const [isWin, setIsWin] = useState(false);
  const [snakeLength, setSnakeLength] = useState(3);
  const [level, setLevel] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isAutoPlay, setIsAutoPlay] = useState(false);
  const autoPlayRef = useRef(false);

  useEffect(() => { autoPlayRef.current = isAutoPlay; }, [isAutoPlay]);

  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen().catch(() => {});
    }
  }, []);

  // ─── Draw ──────────────────────────────────────────────────

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { snake, food, level: lv } = stateRef.current;

    ctx.fillStyle = GRID_BG;
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    ctx.strokeStyle = GRID_LINE;
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= GRID_SIZE; i++) {
      ctx.beginPath(); ctx.moveTo(i * CELL_SIZE, 0); ctx.lineTo(i * CELL_SIZE, CANVAS_SIZE); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * CELL_SIZE); ctx.lineTo(CANVAS_SIZE, i * CELL_SIZE); ctx.stroke();
    }

    const lColor = getLevelColor(lv);
    ctx.shadowColor = lColor;
    ctx.shadowBlur = lv * 2;
    ctx.strokeStyle = lColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, CANVAS_SIZE - 2, CANVAS_SIZE - 2);
    ctx.shadowBlur = 0;

    // Food glow
    if (food.x >= 0) {
      const fx = food.x * CELL_SIZE + CELL_SIZE / 2;
      const fy = food.y * CELL_SIZE + CELL_SIZE / 2;
      const glowR = CELL_SIZE * 1.2 + Math.sin(Date.now() / 300) * 3;
      const glow = ctx.createRadialGradient(fx, fy, 2, fx, fy, glowR);
      glow.addColorStop(0, FOOD_GLOW);
      glow.addColorStop(1, "oklch(0.70 0.22 25 / 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(fx - glowR, fy - glowR, glowR * 2, glowR * 2);
      ctx.beginPath(); ctx.arc(fx, fy, CELL_SIZE / 2 - 1, 0, Math.PI * 2);
      ctx.fillStyle = FOOD_COLOR; ctx.fill();
      ctx.beginPath(); ctx.arc(fx - 3, fy - 3, 3, 0, Math.PI * 2);
      ctx.fillStyle = "oklch(1 0 0 / 0.35)"; ctx.fill();
    }

    // Snake
    snake.forEach((segment, i) => {
      const x = segment.x * CELL_SIZE;
      const y = segment.y * CELL_SIZE;
      const pad = 1, r = 5;
      const t = snake.length > 1 ? i / (snake.length - 1) : 0;
      const color = i === 0 ? SNAKE_HEAD_COLOR : t < 0.5 ? SNAKE_BODY_COLOR : SNAKE_TAIL_COLOR;
      const sx = x + pad, sy = y + pad, sw = CELL_SIZE - pad * 2, sh = CELL_SIZE - pad * 2;

      ctx.beginPath(); ctx.roundRect(sx, sy, sw, sh, r);
      ctx.fillStyle = color; ctx.fill();
      ctx.beginPath();
      ctx.roundRect(sx + 1, sy + 1, sw - 4, sh / 2 - 1, [r - 1, r - 1, 0, 0]);
      ctx.fillStyle = "oklch(1 0 0 / 0.18)"; ctx.fill();
      ctx.beginPath();
      ctx.roundRect(sx + 2, sy + sh - 4, sw - 4, 3, [0, 0, 2, 2]);
      ctx.fillStyle = "oklch(0.3 0 0 / 0.08)"; ctx.fill();

      if (i === 0) {
        const dir = stateRef.current.direction;
        const cx = x + CELL_SIZE / 2, cy = y + CELL_SIZE / 2;
        const off = 4, fwd = 3;
        let ex1: number, ey1: number, ex2: number, ey2: number;
        if (dir === "RIGHT")      { ex1 = cx + fwd; ey1 = cy - off; ex2 = cx + fwd; ey2 = cy + off; }
        else if (dir === "LEFT")  { ex1 = cx - fwd; ey1 = cy - off; ex2 = cx - fwd; ey2 = cy + off; }
        else if (dir === "UP")    { ex1 = cx - off; ey1 = cy - fwd; ex2 = cx + off; ey2 = cy - fwd; }
        else                      { ex1 = cx - off; ey1 = cy + fwd; ex2 = cx + off; ey2 = cy + fwd; }
        ctx.beginPath(); ctx.arc(ex1, ey1, 3, 0, Math.PI * 2);
        ctx.fillStyle = "oklch(1 0 0 / 0.9)"; ctx.fill();
        ctx.beginPath(); ctx.arc(ex2, ey2, 3, 0, Math.PI * 2);
        ctx.fillStyle = "oklch(1 0 0 / 0.9)"; ctx.fill();
        ctx.beginPath(); ctx.arc(ex1, ey1, 1.5, 0, Math.PI * 2);
        ctx.fillStyle = "oklch(0.2 0 0)"; ctx.fill();
        ctx.beginPath(); ctx.arc(ex2, ey2, 1.5, 0, Math.PI * 2);
        ctx.fillStyle = "oklch(0.2 0 0)"; ctx.fill();
      }
    });

    // Overlays
    if (stateRef.current.isGameOver || stateRef.current.isWin) {
      ctx.fillStyle = "oklch(0.15 0.01 260 / 0.5)";
      ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      ctx.fillStyle = "oklch(0.98 0 0)";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      if (stateRef.current.isWin) {
        ctx.font = "bold 32px system-ui, sans-serif";
        ctx.fillText("🏆 You Win!", CANVAS_SIZE / 2, CANVAS_SIZE / 2 - 16);
      } else {
        ctx.font = "bold 28px system-ui, sans-serif";
        ctx.fillText("Game Over", CANVAS_SIZE / 2, CANVAS_SIZE / 2 - 16);
      }
      ctx.font = "16px system-ui, sans-serif";
      ctx.fillStyle = "oklch(0.90 0 0 / 0.8)";
      ctx.fillText(
        `Score: ${stateRef.current.score}  ·  Level ${stateRef.current.level}`,
        CANVAS_SIZE / 2, CANVAS_SIZE / 2 + 12
      );
    }
  }, []);

  // ─── Tick ──────────────────────────────────────────────────

  const tick = useCallback((timestamp: number) => {
    const state = stateRef.current;
    if (!state.isRunning || state.isGameOver || state.isWin) { draw(); return; }
    if (timestamp - lastTimeRef.current < state.speed) {
      animFrameRef.current = requestAnimationFrame(tick);
      return;
    }
    lastTimeRef.current = timestamp;

    if (autoPlayRef.current) {
      const aiDir = aiFindDirection(state);
      if (aiDir !== OPPOSITE[state.direction]) {
        state.nextDirection = aiDir;
      }
    }

    state.direction = state.nextDirection;
    const head = { ...state.snake[0] };
    const v = DIR_VECTORS[state.direction];
    head.x += v.x; head.y += v.y;

    // Wall
    if (head.x < 0 || head.x >= GRID_SIZE || head.y < 0 || head.y >= GRID_SIZE) {
      state.isGameOver = true; state.isRunning = false;
      setIsGameOver(true); setIsRunning(false);
      if (state.score > highScore) {
        setHighScore(state.score);
        try { localStorage.setItem("snake-highscore", String(state.score)); } catch { /* */ }
      }
      draw(); return;
    }

    // Self
    if (state.snake.some((s) => s.x === head.x && s.y === head.y)) {
      state.isGameOver = true; state.isRunning = false;
      setIsGameOver(true); setIsRunning(false);
      if (state.score > highScore) {
        setHighScore(state.score);
        try { localStorage.setItem("snake-highscore", String(state.score)); } catch { /* */ }
      }
      draw(); return;
    }

    state.snake.unshift(head);

    if (head.x === state.food.x && head.y === state.food.y) {
      state.score += 10;
      state.food = getRandomFood(state.snake);
      const newLevel = getLevel(state.score);
      const foodsEaten = Math.floor(state.score / 10) - (newLevel - 1) * (POINTS_PER_LEVEL / 10);
      state.level = newLevel;
      state.speed = getSpeed(newLevel, foodsEaten);
      setScore(state.score);
      setSnakeLength(state.snake.length);
      setLevel(newLevel);

      if (state.food.x === -1) {
        state.isWin = true; state.isRunning = false;
        setIsWin(true); setIsRunning(false);
        if (state.score > highScore) {
          setHighScore(state.score);
          try { localStorage.setItem("snake-highscore", String(state.score)); } catch { /* */ }
        }
        draw(); return;
      }
    } else {
      state.snake.pop();
    }

    draw();
    animFrameRef.current = requestAnimationFrame(tick);
  }, [draw, highScore]);

  // ─── Start / Restart ──────────────────────────────────────

  const startGame = useCallback(() => {
    const state = stateRef.current;
    state.snake = getInitialSnake();
    state.food = getRandomFood(state.snake);
    state.direction = "RIGHT";
    state.nextDirection = "RIGHT";
    state.isRunning = true;
    state.isGameOver = false;
    state.isWin = false;
    state.score = 0;
    state.level = 1;
    state.speed = getSpeed(1, 0);
    setScore(0); setLevel(1);
    setIsRunning(true); setIsGameOver(false); setIsWin(false);
    setSnakeLength(3);
    lastTimeRef.current = 0;
    animFrameRef.current = requestAnimationFrame(tick);
  }, [tick]);

  const changeDirection = useCallback((dir: Direction) => {
    const state = stateRef.current;
    if (dir === OPPOSITE[state.direction]) return;
    state.nextDirection = dir;
  }, []);

  // ─── Keyboard ─────────────────────────────────────────────

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const state = stateRef.current;
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        if (!state.isRunning || state.isGameOver || state.isWin) startGame();
        return;
      }
      if (e.code === "KeyF" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault(); toggleFullscreen(); return;
      }
      if (!state.isRunning) return;
      switch (e.code) {
        case "ArrowUp": case "KeyW": e.preventDefault(); changeDirection("UP"); break;
        case "ArrowDown": case "KeyS": e.preventDefault(); changeDirection("DOWN"); break;
        case "ArrowLeft": case "KeyA": e.preventDefault(); changeDirection("LEFT"); break;
        case "ArrowRight": case "KeyD": e.preventDefault(); changeDirection("RIGHT"); break;
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [startGame, changeDirection, toggleFullscreen]);

  // Idle render
  useEffect(() => {
    let f: number;
    const loop = () => { if (!stateRef.current.isRunning) draw(); f = requestAnimationFrame(loop); };
    f = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(f);
  }, [draw]);

  // ─── Touch ────────────────────────────────────────────────

  const touchStartRef = useRef<Point | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) {
      if (stateRef.current.isGameOver || stateRef.current.isWin || !stateRef.current.isRunning) startGame();
      touchStartRef.current = null; return;
    }
    if (Math.abs(dx) > Math.abs(dy)) changeDirection(dx > 0 ? "RIGHT" : "LEFT");
    else changeDirection(dy > 0 ? "DOWN" : "UP");
    touchStartRef.current = null;
  };

  const handleDPad = (dir: Direction) => {
    if (!stateRef.current.isRunning && !stateRef.current.isGameOver && !stateRef.current.isWin) { startGame(); return; }
    changeDirection(dir);
  };

  // ─── Render ───────────────────────────────────────────────

  return (
    <div className="flex flex-col items-center gap-4 w-full" ref={containerRef}>
      <div className="flex gap-3 items-center w-full max-w-[620px]">
        <div className="flex-1 clay-flat bg-card p-3 flex items-center gap-2.5">
          <div className="size-9 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
            <Zap className="size-4.5 text-primary" />
          </div>
          <div>
            <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider leading-none mb-0.5">Score</p>
            <p className="text-xl font-bold text-foreground tabular-nums leading-none">{score}</p>
          </div>
        </div>
        <div className="flex-1 clay-flat bg-card p-3 flex items-center gap-2.5">
          <div className="size-9 rounded-xl flex items-center justify-center shrink-0"
               style={{ background: getLevelColor(level).replace(")", " / 0.15)") }}>
            <Layers className="size-4.5" style={{ color: getLevelColor(level) }} />
          </div>
          <div>
            <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider leading-none mb-0.5">Level</p>
            <p className="text-xl font-bold text-foreground tabular-nums leading-none">{level}</p>
          </div>
        </div>
        <div className="flex-1 clay-flat bg-card p-3 flex items-center gap-2.5">
          <div className="size-9 rounded-xl bg-accent/15 flex items-center justify-center shrink-0">
            <Trophy className="size-4.5 text-accent" />
          </div>
          <div>
            <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider leading-none mb-0.5">Best</p>
            <p className="text-xl font-bold text-foreground tabular-nums leading-none">{highScore}</p>
          </div>
        </div>
        <div className="flex-1 clay-flat bg-card p-3 flex items-center gap-2.5">
          <div className="size-9 rounded-xl bg-secondary/40 flex items-center justify-center shrink-0">
            <Gamepad2 className="size-4.5 text-secondary-foreground/70" />
          </div>
          <div>
            <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider leading-none mb-0.5">Length</p>
            <p className="text-xl font-bold text-foreground tabular-nums leading-none">{snakeLength}</p>
          </div>
        </div>
      </div>

      <div className="flex gap-2 w-full max-w-[620px]">
        <button onClick={() => setIsAutoPlay((a) => !a)}
          className={`clay-flat px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
            isAutoPlay ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground"
          }`}>
          <Bot className="size-3.5" /> Auto
        </button>
        <button onClick={toggleFullscreen}
          className="clay-flat bg-card px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2
                     text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
          {isFullscreen ? <><Minimize className="size-3.5" /> Exit Fullscreen</> : <><Maximize className="size-3.5" /> Fullscreen</>}
        </button>
        {(isRunning || isGameOver || isWin) && (
          <button onClick={startGame}
            className="clay-flat bg-card px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2
                       text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
            <RotateCcw className="size-3.5" /> Restart
          </button>
        )}
      </div>

      <div className="w-full max-w-[620px]">
        <div className="flex justify-between text-[10px] text-muted-foreground mb-1 px-0.5">
          <span>Level {level}</span>
          <span>{score % POINTS_PER_LEVEL} / {POINTS_PER_LEVEL} to next level</span>
        </div>
        <div className="clay-inset bg-muted h-2 rounded-full overflow-hidden">
          <div className="h-full rounded-full transition-all duration-500 ease-out"
               style={{ width: `${((score % POINTS_PER_LEVEL) / POINTS_PER_LEVEL) * 100}%`, background: getLevelColor(level) }} />
        </div>
      </div>

      <div className="clay-xl bg-card p-3 relative w-full max-w-[620px] aspect-square"
           onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
        <canvas ref={canvasRef} width={CANVAS_SIZE} height={CANVAS_SIZE}
                className="rounded-lg block w-full h-full" style={{ imageRendering: "pixelated" }} />

        {!isRunning && !isGameOver && !isWin && (
          <div className="absolute inset-3 rounded-lg flex flex-col items-center justify-center bg-card/80 backdrop-blur-sm">
            <div className="clay-flat bg-primary/10 p-5 mb-4">
              <Gamepad2 className="size-10 text-primary" />
            </div>
            <p className="text-lg font-bold text-foreground mb-1">Clay Snake</p>
            <p className="text-sm text-muted-foreground mb-2">Use arrow keys or WASD</p>
            {isAutoPlay && (
              <p className="text-xs text-primary font-medium mb-2 flex items-center gap-1.5">
                <Bot className="size-3" /> Auto-play enabled
              </p>
            )}
            <button onClick={startGame}
              className="clay bg-primary text-primary-foreground px-8 py-3 rounded-xl font-semibold text-sm
                         hover:scale-105 active:scale-95 transition-transform cursor-pointer">
              Start Game
            </button>
            <p className="text-xs text-muted-foreground mt-3">Press Space · F for fullscreen</p>
          </div>
        )}

        {(isGameOver || isWin) && (
          <div className="absolute inset-3 rounded-lg flex flex-col items-center justify-center bg-card/70 backdrop-blur-sm">
            {isWin ? (
              <>
                <p className="text-3xl font-bold text-foreground mb-1">🏆 You Win!</p>
                <p className="text-sm text-muted-foreground mb-1">Board completely filled!</p>
              </>
            ) : (
              <>
                <p className="text-2xl font-bold text-foreground mb-1">Game Over</p>
                <p className="text-sm text-muted-foreground mb-1">Score: {score} · Level {level}</p>
              </>
            )}
            <p className="text-xs text-muted-foreground mb-4">
              {score >= highScore && score > 0 ? "🎉 New personal best!" : `Best: ${highScore}`}
            </p>
            <button onClick={startGame}
              className="clay bg-primary text-primary-foreground px-8 py-3 rounded-xl font-semibold text-sm
                         hover:scale-105 active:scale-95 transition-transform cursor-pointer flex items-center gap-2">
              <RotateCcw className="size-4" /> Play Again
            </button>
            <p className="text-xs text-muted-foreground mt-3">Press Space to restart</p>
          </div>
        )}
      </div>

      <div className="flex flex-col items-center gap-1 sm:hidden select-none">
        <button onTouchStart={(e) => { e.preventDefault(); handleDPad("UP"); }}
          className="clay bg-card w-14 h-14 rounded-xl flex items-center justify-center active:scale-90 transition-transform"
          aria-label="Up"><ArrowUp className="size-5 text-foreground" /></button>
        <div className="flex gap-1">
          <button onTouchStart={(e) => { e.preventDefault(); handleDPad("LEFT"); }}
            className="clay bg-card w-14 h-14 rounded-xl flex items-center justify-center active:scale-90 transition-transform"
            aria-label="Left"><ArrowLeft className="size-5 text-foreground" /></button>
          <button onTouchStart={(e) => { e.preventDefault(); if (stateRef.current.isGameOver || stateRef.current.isWin || !stateRef.current.isRunning) startGame(); }}
            className="clay bg-primary w-14 h-14 rounded-xl flex items-center justify-center active:scale-90 transition-transform"
            aria-label="Restart"><RotateCcw className="size-5 text-primary-foreground" /></button>
          <button onTouchStart={(e) => { e.preventDefault(); handleDPad("RIGHT"); }}
            className="clay bg-card w-14 h-14 rounded-xl flex items-center justify-center active:scale-90 transition-transform"
            aria-label="Right"><ArrowRight className="size-5 text-foreground" /></button>
        </div>
        <button onTouchStart={(e) => { e.preventDefault(); handleDPad("DOWN"); }}
          className="clay bg-card w-14 h-14 rounded-xl flex items-center justify-center active:scale-90 transition-transform"
          aria-label="Down"><ArrowDown className="size-5 text-foreground" /></button>
      </div>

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
