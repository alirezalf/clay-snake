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
const CANVAS_SIZE = GRID_SIZE * CELL_SIZE; // 600x600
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
  if (free.length === 0) return snake[0]; // board full — game won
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

// ─── AI ────────────────────────────────────────────────────────

/** Build the set of cells the snake body occupies (excluding tail, which will move unless food is eaten). */
function buildBodySet(snake: Point[], willEat: boolean): Set<string> {
  const s = new Set<string>();
  const limit = willEat ? snake.length : snake.length - 1;
  for (let i = 0; i < limit; i++) {
    s.add(`${snake[i].x},${snake[i].y}`);
  }
  return s;
}

/** BFS shortest path from start to target avoiding blocked cells. Returns first direction or null. */
function bfsPath(
  start: Point,
  target: Point,
  blocked: Set<string>
): Direction | null {
  const queue: { x: number; y: number; firstDir: Direction }[] = [];
  const visited = new Set<string>();
  visited.add(`${start.x},${start.y}`);

  for (const d of ALL_DIRS) {
    const v = DIR_VECTORS[d];
    const nx = start.x + v.x;
    const ny = start.y + v.y;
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
      const nx = cur.x + v.x;
      const ny = cur.y + v.y;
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

/** Flood-fill reachable cells from a position. */
function floodFillCount(startX: number, startY: number, blocked: Set<string>): number {
  const visited = new Set<string>();
  visited.add(`${startX},${startY}`);
  const stack: Point[] = [{ x: startX, y: startY }];
  let count = 0;
  while (stack.length > 0) {
    const cur = stack.pop()!;
    count++;
    for (const d of ALL_DIRS) {
      const v = DIR_VECTORS[d];
      const nx = cur.x + v.x;
      const ny = cur.y + v.y;
      const key = `${nx},${ny}`;
      if (nx < 0 || nx >= GRID_SIZE || ny < 0 || ny >= GRID_SIZE) continue;
      if (visited.has(key) || blocked.has(key)) continue;
      visited.add(key);
      stack.push({ x: nx, y: ny });
    }
  }
  return count;
}

/**
 * Simulate moving one step in a direction. Returns the new head position or null if invalid.
 * does NOT mutate state.
 */
function tryMove(head: Point, dir: Direction, snake: Point[], willEat: boolean): Point | null {
  const v = DIR_VECTORS[dir];
  const nx = head.x + v.x;
  const ny = head.y + v.y;
  if (nx < 0 || nx >= GRID_SIZE || ny < 0 || ny >= GRID_SIZE) return null;
  // Check body collision (exclude tail if not growing)
  const limit = willEat ? snake.length : snake.length - 1;
  for (let i = 0; i < limit; i++) {
    if (snake[i].x === nx && snake[i].y === ny) return null;
  }
  return { x: nx, y: ny };
}

/**
 * Core AI: returns the best direction for the snake to move.
 *
 * Strategy:
 * 1. Try BFS shortest path to food.
 *    - Simulate taking that step: check if it leads to food (BFS found direct hit) or closer.
 *    - Simulate the full path to food: after eating, can we still reach our tail? (survival check)
 *    - If yes → take the BFS direction.
 * 2. If no path to food or survival check fails → pick the move with the most flood-fill space.
 * 3. If no safe move at all → allow any non-opposite move (last resort).
 */
function aiFindDirection(state: GameState): Direction {
  const { snake, food, direction } = state;
  const head = snake[0];

  // --- Step 1: try BFS to food ---
  // First assume tail will move (most common case for pathfinding)
  const bodyNoTail = buildBodySet(snake, false);
  bodyNoTail.delete(`${head.x},${head.y}`); // head will move
  const bfsDir = bfsPath(head, food, bodyNoTail);

  if (bfsDir && bfsDir !== OPPOSITE[direction]) {
    // Simulate: take this step, then check if we can reach tail after eating
    const nextHead = tryMove(head, bfsDir, snake, false);
    if (nextHead) {
      // Check if this step reaches food
      const reachesFood = nextHead.x === food.x && nextHead.y === food.y;

      // Simulate the snake after this step
      const simulatedSnake = [nextHead, ...snake.slice(0, reachesFood ? undefined : -1)];
      const simulatedTail = simulatedSnake[simulatedSnake.length - 1];

      // After eating food, check if we can still reach tail (escape route)
      const afterEatBody = buildBodySet(simulatedSnake, false);
      afterEatBody.delete(`${simulatedTail.x},${simulatedTail.y}`);
      const canReachTail = bfsPath(
        reachesFood ? nextHead : nextHead, // new head
        simulatedTail, // target = tail
        afterEatBody
      );

      // If we reach food, we need survival after eating. Otherwise just take BFS direction.
      if (!reachesFood || canReachTail) {
        return bfsDir;
      }
      // If survival check fails, fall through to flood-fill
    }
  }

  // --- Step 2: flood-fill safety for all valid moves ---
  let bestDir: Direction = direction; // fallback to current
  let bestScore = -1;

  for (const d of ALL_DIRS) {
    if (d === OPPOSITE[direction]) continue;
    const v = DIR_VECTORS[d];
    const nx = head.x + v.x;
    const ny = head.y + v.y;
    if (nx < 0 || nx >= GRID_SIZE || ny < 0 || ny >= GRID_SIZE) continue;

    // Check body collision
    const bodyCheck = buildBodySet(snake, false);
    bodyCheck.delete(`${head.x},${head.y}`);
    if (bodyCheck.has(`${nx},${ny}`)) continue;

    // Flood-fill from this position
    const bodyForFill = buildBodySet(snake, false);
    bodyForFill.add(`${head.x},${head.y}`); // current head becomes body
    const reachable = floodFillCount(nx, ny, bodyForFill);

    // Prefer moves closer to food when space is similar
    const distToFood = Math.abs(nx - food.x) + Math.abs(ny - food.y);
    const score = reachable * 100 - distToFood;

    if (score > bestScore) {
      bestScore = score;
      bestDir = d;
    }
  }

  return bestDir;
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

    // Clear
    ctx.fillStyle = GRID_BG;
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    // Grid lines
    ctx.strokeStyle = GRID_LINE;
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= GRID_SIZE; i++) {
      ctx.beginPath(); ctx.moveTo(i * CELL_SIZE, 0); ctx.lineTo(i * CELL_SIZE, CANVAS_SIZE); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * CELL_SIZE); ctx.lineTo(CANVAS_SIZE, i * CELL_SIZE); ctx.stroke();
    }

    // Level border glow
    const lColor = getLevelColor(lv);
    ctx.shadowColor = lColor;
    ctx.shadowBlur = lv * 2;
    ctx.strokeStyle = lColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, CANVAS_SIZE - 2, CANVAS_SIZE - 2);
    ctx.shadowBlur = 0;

    // Food glow
    const fx = food.x * CELL_SIZE + CELL_SIZE / 2;
    const fy = food.y * CELL_SIZE + CELL_SIZE / 2;
    const glowRadius = CELL_SIZE * 1.2 + Math.sin(Date.now() / 300) * 3;
    const glow = ctx.createRadialGradient(fx, fy, 2, fx, fy, glowRadius);
    glow.addColorStop(0, FOOD_GLOW);
    glow.addColorStop(1, "oklch(0.70 0.22 25 / 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(fx - glowRadius, fy - glowRadius, glowRadius * 2, glowRadius * 2);

    // Food body
    ctx.beginPath(); ctx.arc(fx, fy, CELL_SIZE / 2 - 1, 0, Math.PI * 2);
    ctx.fillStyle = FOOD_COLOR; ctx.fill();
    ctx.beginPath(); ctx.arc(fx - 3, fy - 3, 3, 0, Math.PI * 2);
    ctx.fillStyle = "oklch(1 0 0 / 0.35)"; ctx.fill();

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

      // Highlight
      ctx.beginPath();
      ctx.roundRect(sx + 1, sy + 1, sw - 4, sh / 2 - 1, [r - 1, r - 1, 0, 0]);
      ctx.fillStyle = "oklch(1 0 0 / 0.18)"; ctx.fill();

      // Bottom shadow
      ctx.beginPath();
      ctx.roundRect(sx + 2, sy + sh - 4, sw - 4, 3, [0, 0, 2, 2]);
      ctx.fillStyle = "oklch(0.3 0 0 / 0.08)"; ctx.fill();

      // Eyes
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

    // Game over overlay
    if (stateRef.current.isGameOver) {
      ctx.fillStyle = "oklch(0.15 0.01 260 / 0.5)";
      ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      ctx.fillStyle = "oklch(0.98 0 0)";
      ctx.font = "bold 28px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Game Over", CANVAS_SIZE / 2, CANVAS_SIZE / 2 - 16);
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
    if (!state.isRunning || state.isGameOver) { draw(); return; }
    if (timestamp - lastTimeRef.current < state.speed) {
      animFrameRef.current = requestAnimationFrame(tick);
      return;
    }
    lastTimeRef.current = timestamp;

    // AI direction
    if (autoPlayRef.current) {
      const aiDir = aiFindDirection(state);
      if (aiDir !== OPPOSITE[state.direction]) {
        state.nextDirection = aiDir;
      }
    }

    state.direction = state.nextDirection;
    const head = { ...state.snake[0] };
    const v = DIR_VECTORS[state.direction];
    head.x += v.x;
    head.y += v.y;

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

  // ─── Keyboard ─────────────────────────────────────────────

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const state = stateRef.current;
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        if (!state.isRunning || state.isGameOver) startGame();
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
      if (stateRef.current.isGameOver || !stateRef.current.isRunning) startGame();
      touchStartRef.current = null;
      return;
    }
    if (Math.abs(dx) > Math.abs(dy)) changeDirection(dx > 0 ? "RIGHT" : "LEFT");
    else changeDirection(dy > 0 ? "DOWN" : "UP");
    touchStartRef.current = null;
  };

  const handleDPad = (dir: Direction) => {
    if (!stateRef.current.isRunning && !stateRef.current.isGameOver) { startGame(); return; }
    changeDirection(dir);
  };

  // ─── Render ───────────────────────────────────────────────

  return (
    <div className="flex flex-col items-center gap-4 w-full" ref={containerRef}>
      {/* Score row */}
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

      {/* Controls */}
      <div className="flex gap-2 w-full max-w-[620px]">
        <button
          onClick={() => setIsAutoPlay((a) => !a)}
          className={`clay-flat px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
            isAutoPlay ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground"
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
          {isFullscreen ? <><Minimize className="size-3.5" /> Exit Fullscreen</> : <><Maximize className="size-3.5" /> Fullscreen</>}
        </button>
        {(isRunning || isGameOver) && (
          <button
            onClick={startGame}
            className="clay-flat bg-card px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2
                       text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <RotateCcw className="size-3.5" />
            Restart
          </button>
        )}
      </div>

      {/* Level progress */}
      <div className="w-full max-w-[620px]">
        <div className="flex justify-between text-[10px] text-muted-foreground mb-1 px-0.5">
          <span>Level {level}</span>
          <span>{score % POINTS_PER_LEVEL} / {POINTS_PER_LEVEL} to next level</span>
        </div>
        <div className="clay-inset bg-muted h-2 rounded-full overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500 ease-out"
            style={{ width: `${((score % POINTS_PER_LEVEL) / POINTS_PER_LEVEL) * 100}%`, background: getLevelColor(level) }}
          />
        </div>
      </div>

      {/* Canvas — wider and square */}
      <div
        className="clay-xl bg-card p-3 relative w-full max-w-[620px] aspect-square"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <canvas
          ref={canvasRef}
          width={CANVAS_SIZE}
          height={CANVAS_SIZE}
          className="rounded-lg block w-full h-full"
          style={{ imageRendering: "pixelated" }}
        />

        {/* Start overlay */}
        {!isRunning && !isGameOver && (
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
            <button
              onClick={startGame}
              className="clay bg-primary text-primary-foreground px-8 py-3 rounded-xl font-semibold text-sm
                         hover:scale-105 active:scale-95 transition-transform cursor-pointer"
            >
              Start Game
            </button>
            <p className="text-xs text-muted-foreground mt-3">Press Space · F for fullscreen</p>
          </div>
        )}

        {/* Game over overlay with Restart button */}
        {isGameOver && (
          <div className="absolute inset-3 rounded-lg flex flex-col items-center justify-center bg-card/70 backdrop-blur-sm">
            <p className="text-2xl font-bold text-foreground mb-1">Game Over</p>
            <p className="text-sm text-muted-foreground mb-1">
              Score: {score} · Level {level}
            </p>
            <p className="text-xs text-muted-foreground mb-4">
              {score >= highScore && score > 0 ? "🎉 New personal best!" : `Best: ${highScore}`}
            </p>
            <button
              onClick={startGame}
              className="clay bg-primary text-primary-foreground px-8 py-3 rounded-xl font-semibold text-sm
                         hover:scale-105 active:scale-95 transition-transform cursor-pointer flex items-center gap-2"
            >
              <RotateCcw className="size-4" />
              Play Again
            </button>
            <p className="text-xs text-muted-foreground mt-3">Press Space to restart</p>
          </div>
        )}
      </div>

      {/* Mobile D-pad */}
      <div className="flex flex-col items-center gap-1 sm:hidden select-none">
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
            aria-label="Restart"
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
