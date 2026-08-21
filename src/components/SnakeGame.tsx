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
  Pause,
  Play,
  Square,
  XCircle,
  Settings,
} from "lucide-react";

const CELL_SIZE = 20;
const MAX_GRID = 50;
const MAX_CELLS = MAX_GRID * MAX_GRID;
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
  isPaused: boolean;
  isGameOver: boolean;
  isWin: boolean;
  score: number;
  highScore: number;
  speed: number;
  level: number;
  gridWidth: number;
  gridHeight: number;
}

function getLevel(score: number): number {
  return Math.floor(score / POINTS_PER_LEVEL) + 1;
}

function getSpeed(level: number, foodsEatenInLevel: number): number {
  const base = INITIAL_SPEED - (level - 1) * LEVEL_SPEED_BONUS;
  return Math.max(MIN_SPEED, base - foodsEatenInLevel * SPEED_DECREASE_PER_FOOD);
}

function getRandomFood(snake: Point[], gw: number, gh: number): Point {
  const occupied = new Set(snake.map((s) => `${s.x},${s.y}`));
  const free: Point[] = [];
  for (let x = 0; x < gw; x++) {
    for (let y = 0; y < gh; y++) {
      if (!occupied.has(`${x},${y}`)) free.push({ x, y });
    }
  }
  if (free.length === 0) return { x: -1, y: -1 };
  return free[Math.floor(Math.random() * free.length)];
}

function getInitialSnake(gw: number, gh: number): Point[] {
  const mid = Math.floor(gw / 2);
  const midY = Math.floor(gh / 2);
  return [
    { x: mid, y: midY },
    { x: mid - 1, y: midY },
    { x: mid - 2, y: midY },
  ];
}

const OPPOSITE: Record<Direction, Direction> = {
  UP: "DOWN", DOWN: "UP", LEFT: "RIGHT", RIGHT: "LEFT",
};

const DIR_DX: Record<Direction, number> = { UP: 0, DOWN: 0, LEFT: -1, RIGHT: 1 };
const DIR_DY: Record<Direction, number> = { UP: -1, DOWN: 1, LEFT: 0, RIGHT: 0 };
const ALL_DIRS: Direction[] = ["UP", "DOWN", "LEFT", "RIGHT"];

// ═══════════════════════════════════════════════════════════════
// AI — Proven Graph Search algorithm (based on chuyangliu/snake)
// Strategy:
// 1. Hamiltonian path search when snake is long (guaranteed safe)
// 2. BFS shortest path to food → simulate eating → check tail reachable
// 3. Longer path to tail (zigzag to fill space, NOT shortest path)
// 4. Fallback: move to position FARTHEST from food (frees space)
// ═══════════════════════════════════════════════════════════════

const HAMILTON_SEARCH_LIMIT = 10000;
const HAMILTON_THRESHOLD = 16;

const _visited = new Uint8Array(MAX_CELLS);
const _blocked = new Uint8Array(MAX_CELLS);
const _queueX = new Int16Array(MAX_CELLS);
const _queueY = new Int16Array(MAX_CELLS);
const _parentX = new Int16Array(MAX_CELLS);
const _parentY = new Int16Array(MAX_CELLS);

// Hamiltonian path state
let _hamiltonIndex: Int32Array | null = null;
let _hamiltonSearchCount = 0;

function cellIdx(x: number, y: number, gw: number): number {
  return y * gw + x;
}

/** BFS flood-fill: count reachable unblocked cells from (sx, sy). */
function floodFill(sx: number, sy: number, gw: number, gh: number): number {
  const si = cellIdx(sx, sy, gw);
  if (_blocked[si]) return 0;
  _visited.fill(0);
  _visited[si] = 1;
  _queueX[0] = sx;
  _queueY[0] = sy;
  let qi = 0, qlen = 1, count = 0;
  while (qi < qlen) {
    const cx = _queueX[qi], cy = _queueY[qi];
    qi++;
    count++;
    for (let d = 0; d < 4; d++) {
      const nx = cx + DIR_DX[ALL_DIRS[d]], ny = cy + DIR_DY[ALL_DIRS[d]];
      if (nx < 0 || nx >= gw || ny < 0 || ny >= gh) continue;
      const ni = cellIdx(nx, ny, gw);
      if (_visited[ni] || _blocked[ni]) continue;
      _visited[ni] = 1;
      _queueX[qlen] = nx;
      _queueY[qlen] = ny;
      qlen++;
    }
  }
  return count;
}

/** BFS shortest path. Returns directions list, or null. */
function bfsPath(
  sx: number, sy: number, tx: number, ty: number,
  blockedSet: Set<string>, gw: number, gh: number,
): Direction[] | null {
  if (sx === tx && sy === ty) return [];
  if (blockedSet.has(`${tx},${ty}`)) return null;
  const si = cellIdx(sx, sy, gw);
  _visited.fill(0);
  _visited[si] = 1;
  _queueX[0] = sx;
  _queueY[0] = sy;
  _parentX[si] = -1;
  _parentY[si] = -1;
  let qi = 0, qlen = 1;
  while (qi < qlen) {
    const cx = _queueX[qi], cy = _queueY[qi];
    qi++;
    for (let d = 0; d < 4; d++) {
      const nx = cx + DIR_DX[ALL_DIRS[d]], ny = cy + DIR_DY[ALL_DIRS[d]];
      if (nx < 0 || nx >= gw || ny < 0 || ny >= gh) continue;
      const ni = cellIdx(nx, ny, gw);
      if (_visited[ni] || blockedSet.has(`${nx},${ny}`)) continue;
      _visited[ni] = 1;
      _parentX[ni] = cx;
      _parentY[ni] = cy;
      _queueX[qlen] = nx;
      _queueY[qlen] = ny;
      qlen++;
      if (nx === tx && ny === ty) {
        // Reconstruct path as directions
        const dirs: Direction[] = [];
        let px = tx, py = ty;
        while (px !== sx || py !== sy) {
          const pi = cellIdx(px, py, gw);
          const ppx = _parentX[pi], ppy = _parentY[pi];
          // Determine direction from parent to current
          if (px - ppx === 1) dirs.unshift("RIGHT");
          else if (px - ppx === -1) dirs.unshift("LEFT");
          else if (py - ppy === 1) dirs.unshift("DOWN");
          else dirs.unshift("UP");
          px = ppx; py = ppy;
        }
        return dirs;
      }
    }
  }
  return null;
}

function buildBlockedSet(snake: Point[], skipTail: boolean, gw: number, gh: number): Set<string> {
  const blocked = new Set<string>();
  const end = skipTail ? snake.length - 1 : snake.length;
  for (let i = 0; i < end; i++) {
    blocked.add(`${snake[i].x},${snake[i].y}`);
  }
  return blocked;
}

function manhattanDist(a: Point, b: Point): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

/** Check if a position is reachable (empty, food, or tail). */
function isReachable(pos: Point, snake: Point[], food: Point, gw: number, gh: number): boolean {
  if (pos.x < 0 || pos.x >= gw || pos.y < 0 || pos.y >= gh) return false;
  // Check if it's the tail (tail moves away, so it's always reachable)
  const tail = snake[snake.length - 1];
  if (pos.x === tail.x && pos.y === tail.y) return true;
  // Check if it's food
  if (pos.x === food.x && pos.y === food.y) return true;
  // Check if it's empty (not occupied by snake body)
  for (let i = 0; i < snake.length - 1; i++) {
    if (snake[i].x === pos.x && snake[i].y === pos.y) return false;
  }
  return true;
}

/** Get valid neighbors of a position. */
function getNeighbors(
  pos: Point, snake: Point[], food: Point, gw: number, gh: number,
): { dir: Direction; pos: Point }[] {
  const result: { dir: Direction; pos: Point }[] = [];
  for (const dir of ALL_DIRS) {
    const np = { x: pos.x + DIR_DX[dir], y: pos.y + DIR_DY[dir] };
    if (isReachable(np, snake, food, gw, gh)) {
      result.push({ dir, pos: np });
    }
  }
  return result;
}

/** Count reachable cells from a position (BFS). */
function numReachable(snake: Point[], food: Point, gw: number, gh: number): number {
  let count = 0;
  for (let x = 0; x < gw; x++) {
    for (let y = 0; y < gh; y++) {
      if (isReachable({ x, y }, snake, food, gw, gh)) count++;
    }
  }
  return count;
}

/**
 * Hamiltonian path search using backtracking with Warnsdorf's heuristic.
 * Returns array of directions if found, null otherwise.
 */
function hamiltonPath(
  src: Point, dst: Point, snake: Point[], food: Point, gw: number, gh: number,
): Direction[] | null {
  _hamiltonSearchCount = 0;
  const visited = new Set<string>();
  visited.add(`${src.x},${src.y}`);
  const path: Direction[] = [];
  const targetLen = numReachable(snake, food, gw, gh);

  function backtrack(cur: Point): boolean {
    if (path.length === targetLen) {
      return cur.x === dst.x && cur.y === dst.y;
    }
    if (_hamiltonSearchCount >= HAMILTON_SEARCH_LIMIT) return false;
    _hamiltonSearchCount++;

    const neighbors = getNeighbors(cur, snake, food, gw, gh)
      .filter(n => !visited.has(`${n.pos.x},${n.pos.y}`))
      // Warnsdorf's heuristic: visit neighbors with fewer onward moves first
      .sort((a, b) => {
        const aCount = getNeighbors(a.pos, snake, food, gw, gh)
          .filter(n => !visited.has(`${n.pos.x},${n.pos.y}`)).length;
        const bCount = getNeighbors(b.pos, snake, food, gw, gh)
          .filter(n => !visited.has(`${n.pos.x},${n.pos.y}`)).length;
        return aCount - bCount;
      });

    for (const { dir, pos } of neighbors) {
      // Don't visit dst early unless it completes the path
      if (pos.x === dst.x && pos.y === dst.y && path.length < targetLen - 1) continue;
      visited.add(`${pos.x},${pos.y}`);
      path.push(dir);
      if (backtrack(pos)) return true;
      path.pop();
      visited.delete(`${pos.x},${pos.y}`);
    }
    return false;
  }

  if (backtrack(src)) return path;
  return null;
}

/**
 * Build Hamiltonian index from a Hamiltonian path.
 * Assigns each cell an index along the path.
 */
function buildHamiltonIndex(path: Direction[], snake: Point[], gw: number, gh: number): void {
  _hamiltonIndex = new Int32Array(gw * gh);
  _hamiltonIndex.fill(-1);
  let cur = snake[0];
  let val = gw * gh;
  for (const dir of path) {
    const nx = cur.x + DIR_DX[dir], ny = cur.y + DIR_DY[dir];
    _hamiltonIndex[ny * gw + nx] = val--;
    cur = { x: nx, y: ny };
  }
}

/** Follow Hamiltonian cycle direction. */
function hamiltonDirection(neighbors: { dir: Direction; pos: Point }[], snake: Point[], gw: number): Direction {
  if (!_hamiltonIndex) return neighbors[0].dir;
  const head = snake[0];
  const headIdx = _hamiltonIndex[head.y * gw + head.x];
  const targetIdx = headIdx > 1 ? headIdx - 1 : gw * gw;
  for (const { dir, pos } of neighbors) {
    if (_hamiltonIndex[pos.y * gw + pos.x] === targetIdx) return dir;
  }
  return neighbors[0].dir;
}

/**
 * Build a longer path from head to dst by adding perpendicular zigzag steps.
 * This fills empty space instead of taking the shortest route.
 */
function longerPath(
  dst: Point, snake: Point[], food: Point, gw: number, gh: number,
): Direction[] | null {
  const shortest = bfsPath(
    snake[0].x, snake[0].y, dst.x, dst.y,
    buildBlockedSet(snake, true, gw, gh), gw, gh,
  );
  if (!shortest || shortest.length === 0) return null;

  const result: Direction[] = [];
  let cur = { ...snake[0] };

  for (const dir of shortest) {
    const nxt = { x: cur.x + DIR_DX[dir], y: cur.y + DIR_DY[dir] };
    let extended = false;

    // Try perpendicular side-steps
    const perpDirs = (dir === "UP" || dir === "DOWN")
      ? ["LEFT", "RIGHT"] as Direction[]
      : ["UP", "DOWN"] as Direction[];

    for (const perpDir of perpDirs) {
      const curExt = { x: cur.x + DIR_DX[perpDir], y: cur.y + DIR_DY[perpDir] };
      const nxtExt = { x: nxt.x + DIR_DX[perpDir], y: nxt.y + DIR_DY[perpDir] };

      const curExtendable = isReachable(curExt, snake, food, gw, gh)
        && !(curExt.x === food.x && curExt.y === food.y);
      const tail = snake[snake.length - 1];
      const nxtExtendable = isReachable(nxtExt, snake, food, gw, gh)
        || (nxtExt.x === tail.x && nxtExt.y === tail.y);

      if (curExtendable && nxtExtendable) {
        result.push(perpDir, dir, OPPOSITE[perpDir]);
        extended = true;
        break;
      }
    }

    if (!extended) {
      result.push(dir);
    }
    cur = nxt;
  }

  return result;
}

/** Core AI — proven graph search strategy. */
function aiFindDirection(state: GameState): Direction {
  const { snake, food, direction, gridWidth: gw, gridHeight: gh } = state;
  const head = snake[0];

  const neighbors = getNeighbors(head, snake, food, gw, gh);
  if (neighbors.length === 0) return direction; // trapped
  if (neighbors.length === 1) return neighbors[0].dir; // forced

  // Step 1: Follow Hamiltonian cycle if exists
  if (_hamiltonIndex) {
    return hamiltonDirection(neighbors, snake, gw);
  }

  // Step 2: Try building Hamiltonian path when snake is long enough
  if (snake.length >= HAMILTON_THRESHOLD) {
    const tail = snake[snake.length - 1];
    const path = hamiltonPath(head, tail, snake, food, gw, gh);
    if (path) {
      buildHamiltonIndex(path, snake, gw, gh);
      return hamiltonDirection(neighbors, snake, gw);
    }
  }

  // Step 3: BFS shortest path to food → simulate eating → check tail reachable
  const bodyBlocked = buildBlockedSet(snake, true, gw, gh);
  const foodPath = bfsPath(head.x, head.y, food.x, food.y, bodyBlocked, gw, gh);
  if (foodPath && foodPath.length > 0) {
    // Simulate snake eating the food
    const simSnake: Point[] = [{ x: food.x, y: food.y }];
    for (const dir of foodPath) {
      const last = simSnake[simSnake.length - 1];
      simSnake.push({ x: last.x + DIR_DX[dir], y: last.y + DIR_DY[dir] });
    }
    // After eating, body = simSnake + remaining old body (minus tail if not eating)
    const fullSimSnake = [...simSnake, ...snake.slice(1)];
    const simTail = fullSimSnake[fullSimSnake.length - 1];
    const simHead = simSnake[simSnake.length - 1];
    const simBlocked = buildBlockedSet(fullSimSnake, true, gw, gh);
    const tailPath = bfsPath(simHead.x, simHead.y, simTail.x, simTail.y, simBlocked, gw, gh);
    if (tailPath) {
      return foodPath[0]; // Safe to eat food!
    }
  }

  // Step 4: Longer path to tail (zigzag to fill space)
  const tail = snake[snake.length - 1];
  const longPath = longerPath(tail, snake, food, gw, gh);
  if (longPath && longPath.length > 0) {
    return longPath[0];
  }

  // Step 5: Fallback — move FARTHEST from food (frees space)
  let bestDir = neighbors[0].dir;
  let bestDist = -1;
  for (const { dir, pos } of neighbors) {
    const d = manhattanDist(pos, food);
    if (d > bestDist) {
      bestDist = d;
      bestDir = dir;
    }
  }
  return bestDir;
}

// ─── Colors ────────────────────────────────────────────────────

const SNAKE_HEAD_COLOR = "oklch(0.58 0.20 155)";
const SNAKE_BODY_COLOR = "oklch(0.65 0.16 155)";
const SNAKE_TAIL_COLOR = "oklch(0.15 0.02 260)";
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

interface Props {
  onExit?: () => void;
}

export default function SnakeGame({ onExit }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [highScore, setHighScore] = useState(() => {
    try { return parseInt(localStorage.getItem("snake-highscore") || "0", 10); }
    catch { return 0; }
  });

  const [gridWidth, setGridWidth] = useState(30);
  const [gridHeight, setGridHeight] = useState(30);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsWidth, setSettingsWidth] = useState("30");
  const [settingsHeight, setSettingsHeight] = useState("30");

  const stateRef = useRef<GameState>({
    snake: getInitialSnake(30, 30),
    food: { x: 15, y: 15 },
    direction: "RIGHT",
    nextDirection: "RIGHT",
    isRunning: false,
    isPaused: false,
    isGameOver: false,
    isWin: false,
    score: 0,
    highScore: 0,
    speed: INITIAL_SPEED,
    level: 1,
    gridWidth: 30,
    gridHeight: 30,
  });

  const animFrameRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const [score, setScore] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isGameOver, setIsGameOver] = useState(false);
  const [isWin, setIsWin] = useState(false);
  const [snakeLength, setSnakeLength] = useState(3);
  const [level, setLevel] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isAutoPlay, setIsAutoPlay] = useState(false);
  const autoPlayRef = useRef(false);
  const [debugInfo, setDebugInfo] = useState<Record<string, unknown> | null>(null);

  useEffect(() => { autoPlayRef.current = isAutoPlay; }, [isAutoPlay]);

  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      } else {
        el.requestFullscreen().catch(() => {});
      }
    } catch {}
  }, []);

  const applySettings = useCallback(() => {
    const w = Math.max(10, Math.min(MAX_GRID, parseInt(settingsWidth) || 30));
    const h = Math.max(10, Math.min(MAX_GRID, parseInt(settingsHeight) || 30));
    setGridWidth(w);
    setGridHeight(h);
    setSettingsWidth(String(w));
    setSettingsHeight(String(h));

    const state = stateRef.current;
    state.gridWidth = w;
    state.gridHeight = h;
    state.snake = getInitialSnake(w, h);
    state.food = getRandomFood(state.snake, w, h);
    state.direction = "RIGHT";
    state.nextDirection = "RIGHT";
    state.isRunning = false;
    state.isPaused = false;
    state.isGameOver = false;
    state.isWin = false;
    state.score = 0;
    state.level = 1;
    state.speed = getSpeed(1, 0);
    _hamiltonIndex = null;
    setScore(0); setLevel(1);
    setIsRunning(false); setIsPaused(false); setIsGameOver(false); setIsWin(false);
    setSnakeLength(3);
    setDebugInfo(null);
    setShowSettings(false);
  }, [settingsWidth, settingsHeight]);

  // ─── Draw ──────────────────────────────────────────────────

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { snake, food, level: lv, gridWidth: gw, gridHeight: gh } = stateRef.current;
    const cw = gw * CELL_SIZE;
    const ch = gh * CELL_SIZE;

    ctx.fillStyle = GRID_BG;
    ctx.fillRect(0, 0, cw, ch);

    ctx.strokeStyle = GRID_LINE;
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= gw; i++) {
      ctx.beginPath(); ctx.moveTo(i * CELL_SIZE, 0); ctx.lineTo(i * CELL_SIZE, ch); ctx.stroke();
    }
    for (let i = 0; i <= gh; i++) {
      ctx.beginPath(); ctx.moveTo(0, i * CELL_SIZE); ctx.lineTo(cw, i * CELL_SIZE); ctx.stroke();
    }

    const lColor = getLevelColor(lv);
    ctx.shadowColor = lColor;
    ctx.shadowBlur = lv * 2;
    ctx.strokeStyle = lColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, cw - 2, ch - 2);
    ctx.shadowBlur = 0;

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

    snake.forEach((segment, i) => {
      const x = segment.x * CELL_SIZE;
      const y = segment.y * CELL_SIZE;
      const pad = 1, r = 5;
      const t = snake.length > 1 ? i / (snake.length - 1) : 0;
      const isTail = i === snake.length - 1 && i > 0;
      const color = i === 0 ? SNAKE_HEAD_COLOR : isTail ? SNAKE_TAIL_COLOR : t < 0.5 ? SNAKE_BODY_COLOR : "oklch(0.60 0.14 155)";
      const sx = x + pad, sy = y + pad, sw = CELL_SIZE - pad * 2, sh = CELL_SIZE - pad * 2;

      ctx.beginPath(); ctx.roundRect(sx, sy, sw, sh, r);
      ctx.fillStyle = color; ctx.fill();
      ctx.beginPath(); ctx.roundRect(sx + 1, sy + 1, sw - 4, sh / 2 - 1, [r - 1, r - 1, 0, 0]);
      ctx.fillStyle = "oklch(1 0 0 / 0.18)"; ctx.fill();
      ctx.beginPath(); ctx.roundRect(sx + 2, sy + sh - 4, sw - 4, 3, [0, 0, 2, 2]);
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

    const state = stateRef.current;
    if (state.isPaused && !state.isGameOver && !state.isWin) {
      ctx.fillStyle = "oklch(0.15 0.01 260 / 0.45)";
      ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = "oklch(0.98 0 0)";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = "bold 28px system-ui, sans-serif";
      ctx.fillText("Paused", cw / 2, ch / 2 - 8);
      ctx.font = "14px system-ui, sans-serif";
      ctx.fillStyle = "oklch(0.85 0 0 / 0.7)";
      ctx.fillText("Press P or tap Pause to resume", cw / 2, ch / 2 + 18);
    }

    if (state.isGameOver || state.isWin) {
      ctx.fillStyle = "oklch(0.15 0.01 260 / 0.5)";
      ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = "oklch(0.98 0 0)";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      if (state.isWin) {
        ctx.font = "bold 32px system-ui, sans-serif";
        ctx.fillText("🏆 You Win!", cw / 2, ch / 2 - 16);
      } else {
        ctx.font = "bold 28px system-ui, sans-serif";
        ctx.fillText("Game Over", cw / 2, ch / 2 - 16);
      }
      ctx.font = "16px system-ui, sans-serif";
      ctx.fillStyle = "oklch(0.90 0 0 / 0.8)";
      ctx.fillText(
        `Score: ${state.score}  ·  Level ${state.level}`,
        cw / 2, ch / 2 + 12
      );
    }
  }, []);

  // ─── Tick ──────────────────────────────────────────────────

  const tick = useCallback((timestamp: number) => {
    const state = stateRef.current;
    if (!state.isRunning || state.isGameOver || state.isWin || state.isPaused) {
      draw();
      return;
    }
    if (timestamp - lastTimeRef.current < state.speed) {
      animFrameRef.current = requestAnimationFrame(tick);
      return;
    }
    lastTimeRef.current = timestamp;

    const gw = state.gridWidth;
    const gh = state.gridHeight;

    if (autoPlayRef.current) {
      const aiDir = aiFindDirection(state);
      if (aiDir !== OPPOSITE[state.direction]) {
        state.nextDirection = aiDir;
      }
    }

    state.direction = state.nextDirection;
    const head = { ...state.snake[0] };
    head.x += DIR_DX[state.direction];
    head.y += DIR_DY[state.direction];

    // Wall
    if (head.x < 0 || head.x >= gw || head.y < 0 || head.y >= gh) {
      if (autoPlayRef.current) {
        const dbg = {
          reason: 'wall-collision',
          headPos: { x: head.x, y: head.y },
          prevHead: { x: state.snake[0].x, y: state.snake[0].y },
          direction: state.direction,
          snakeLen: state.snake.length,
          level: state.level,
          score: state.score,
          grid: `${gw}x${gh}`,
          food: { ...state.food },
          tail: { x: state.snake[state.snake.length - 1].x, y: state.snake[state.snake.length - 1].y },
        };
        console.error('[CLAY-SNAKE DEBUG] Game Over:', JSON.stringify(dbg, null, 2));
        setDebugInfo(dbg);
      }
      state.isGameOver = true; state.isRunning = false;
      setIsGameOver(true); setIsRunning(false);
      _hamiltonIndex = null;
      if (state.score > highScore) {
        setHighScore(state.score);
        try { localStorage.setItem("snake-highscore", String(state.score)); } catch { /* */ }
      }
      draw(); return;
    }

    // Self — check all segments except the tail
    for (let i = 0; i < state.snake.length - 1; i++) {
      if (state.snake[i].x === head.x && state.snake[i].y === head.y) {
        if (autoPlayRef.current) {
          const dbg = {
            reason: 'self-collision',
            headPos: { x: head.x, y: head.y },
            prevHead: { x: state.snake[0].x, y: state.snake[0].y },
            direction: state.direction,
            snakeLen: state.snake.length,
            level: state.level,
            score: state.score,
            grid: `${gw}x${gh}`,
            collisionIdx: i,
            collisionWith: { x: state.snake[i].x, y: state.snake[i].y },
            snakeTail: { x: state.snake[state.snake.length - 1].x, y: state.snake[state.snake.length - 1].y },
            food: { ...state.food },
          };
          console.error('[CLAY-SNAKE DEBUG] Game Over:', JSON.stringify(dbg, null, 2));
          setDebugInfo(dbg);
        }
        state.isGameOver = true; state.isRunning = false;
        setIsGameOver(true); setIsRunning(false);
        _hamiltonIndex = null;
        if (state.score > highScore) {
          setHighScore(state.score);
          try { localStorage.setItem("snake-highscore", String(state.score)); } catch { /* */ }
        }
        draw(); return;
      }
    }

    state.snake.unshift(head);

    if (head.x === state.food.x && head.y === state.food.y) {
      state.score += 10;
      state.food = getRandomFood(state.snake, gw, gh);
      const newLevel = getLevel(state.score);
      const foodsEaten = Math.floor(state.score / 10) - (newLevel - 1) * (POINTS_PER_LEVEL / 10);
      state.level = newLevel;
      state.speed = getSpeed(newLevel, foodsEaten);
      setScore(state.score);
      setSnakeLength(state.snake.length);
      setLevel(newLevel);
      _hamiltonIndex = null; // Invalidate Hamilton index after eating

      if (state.food.x === -1) {
        state.isWin = true; state.isRunning = false;
        setIsWin(true); setIsRunning(false);
        _hamiltonIndex = null;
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

  // ─── Game Controls ────────────────────────────────────────

  const startGame = useCallback(() => {
    const state = stateRef.current;
    const gw = state.gridWidth;
    const gh = state.gridHeight;
    state.snake = getInitialSnake(gw, gh);
    state.food = getRandomFood(state.snake, gw, gh);
    state.direction = "RIGHT";
    state.nextDirection = "RIGHT";
    state.isRunning = true;
    state.isPaused = false;
    state.isGameOver = false;
    state.isWin = false;
    state.score = 0;
    state.level = 1;
    state.speed = getSpeed(1, 0);
    _hamiltonIndex = null;
    setScore(0); setLevel(1);
    setIsRunning(true); setIsPaused(false); setIsGameOver(false); setIsWin(false);
    setSnakeLength(3);
    setDebugInfo(null);
    lastTimeRef.current = 0;
    animFrameRef.current = requestAnimationFrame(tick);
  }, [tick]);

  const togglePause = useCallback(() => {
    const state = stateRef.current;
    if (!state.isRunning || state.isGameOver || state.isWin) return;
    state.isPaused = !state.isPaused;
    setIsPaused(state.isPaused);
    if (!state.isPaused) {
      lastTimeRef.current = 0;
      animFrameRef.current = requestAnimationFrame(tick);
    }
    draw();
  }, [tick, draw]);

  const stopGame = useCallback(() => {
    const state = stateRef.current;
    const gw = state.gridWidth;
    const gh = state.gridHeight;
    state.isRunning = false;
    state.isPaused = false;
    state.isGameOver = false;
    state.isWin = false;
    state.snake = getInitialSnake(gw, gh);
    state.food = getRandomFood(state.snake, gw, gh);
    state.direction = "RIGHT";
    state.nextDirection = "RIGHT";
    state.score = 0;
    state.level = 1;
    state.speed = getSpeed(1, 0);
    _hamiltonIndex = null;
    setIsRunning(false); setIsPaused(false); setIsGameOver(false); setIsWin(false);
    setScore(0); setLevel(1); setSnakeLength(3);
    draw();
  }, [draw]);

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
      if (e.code === "KeyP" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault(); togglePause(); return;
      }
      if (e.code === "KeyF" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault(); toggleFullscreen(); return;
      }
      if (!state.isRunning || state.isPaused) return;
      switch (e.code) {
        case "ArrowUp": case "KeyW": e.preventDefault(); changeDirection("UP"); break;
        case "ArrowDown": case "KeyS": e.preventDefault(); changeDirection("DOWN"); break;
        case "ArrowLeft": case "KeyA": e.preventDefault(); changeDirection("LEFT"); break;
        case "ArrowRight": case "KeyD": e.preventDefault(); changeDirection("RIGHT"); break;
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [startGame, changeDirection, toggleFullscreen, togglePause]);

  useEffect(() => {
    let f: number;
    const loop = () => { if (!stateRef.current.isRunning || stateRef.current.isPaused) draw(); f = requestAnimationFrame(loop); };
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
    const state = stateRef.current;
    if (!state.isRunning && !state.isGameOver && !state.isWin) { startGame(); return; }
    changeDirection(dir);
  };

  const canvasWidth = gridWidth * CELL_SIZE;
  const canvasHeight = gridHeight * CELL_SIZE;

  return (
    <div className="flex flex-col items-center gap-4 w-full" ref={containerRef}>
      <div className="flex gap-3 items-center w-full max-w-[960px]">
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

      <div className="flex gap-2 w-full max-w-[960px] flex-wrap">
        <button onClick={() => setShowSettings(true)}
          className="clay-flat bg-card px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5
                     text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
          <Settings className="size-3.5" /> Grid ({gridWidth}×{gridHeight})
        </button>
        <button onClick={() => setIsAutoPlay((a) => !a)}
          className={`clay-flat px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
            isAutoPlay ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground"
          }`}>
          <Bot className="size-3.5" /> Auto
        </button>
        {isRunning && !isGameOver && !isWin && (
          <button onClick={togglePause}
            className={`clay-flat px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              isPaused ? "bg-accent text-accent-foreground" : "bg-card text-muted-foreground hover:text-foreground"
            }`}>
            {isPaused ? <><Play className="size-3.5" /> Resume</> : <><Pause className="size-3.5" /> Pause</>}
          </button>
        )}
        {isRunning && !isGameOver && !isWin && (
          <button onClick={stopGame}
            className="clay-flat bg-card px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5
                       text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
            <Square className="size-3.5" /> Stop
          </button>
        )}
        <button onClick={toggleFullscreen}
          className="clay-flat bg-card px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5
                     text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
          {isFullscreen ? <><Minimize className="size-3.5" /> Exit Fullscreen</> : <><Maximize className="size-3.5" /> Fullscreen</>}
        </button>
        {(isRunning || isGameOver || isWin) && (
          <button onClick={startGame}
            className="clay-flat bg-card px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5
                       text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
            <RotateCcw className="size-3.5" /> Restart
          </button>
        )}
        {onExit && (
          <button onClick={onExit}
            className="clay-flat bg-card px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5
                       text-destructive hover:bg-destructive/10 transition-colors cursor-pointer">
            <XCircle className="size-3.5" /> Exit
          </button>
        )}
      </div>

      <div className="w-full max-w-[960px]">
        <div className="flex justify-between text-[10px] text-muted-foreground mb-1 px-0.5">
          <span>Level {level}</span>
          <span>{score % POINTS_PER_LEVEL} / {POINTS_PER_LEVEL} to next level</span>
        </div>
        <div className="clay-inset bg-muted h-2 rounded-full overflow-hidden">
          <div className="h-full rounded-full transition-all duration-500 ease-out"
               style={{ width: `${((score % POINTS_PER_LEVEL) / POINTS_PER_LEVEL) * 100}%`, background: getLevelColor(level) }} />
        </div>
      </div>

      <div className="clay-xl bg-card p-3 relative w-full max-w-[960px]"
           style={{ aspectRatio: `${canvasWidth} / ${canvasHeight}` }}
           onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
        <canvas ref={canvasRef} width={canvasWidth} height={canvasHeight}
                className="rounded-lg block w-full h-full" style={{ imageRendering: "pixelated" }} />

        {!isRunning && !isGameOver && !isWin && !isPaused && (
          <div className="absolute inset-3 rounded-lg flex flex-col items-center justify-center bg-card/80 backdrop-blur-sm">
            <div className="clay-flat bg-primary/10 p-5 mb-4">
              <Gamepad2 className="size-10 text-primary" />
            </div>
            <p className="text-lg font-bold text-foreground mb-1">Clay Snake</p>
            <p className="text-sm text-muted-foreground mb-2">Use arrow keys or WASD</p>
            <p className="text-xs text-muted-foreground mb-2">{gridWidth} × {gridHeight} grid</p>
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
            <p className="text-xs text-muted-foreground mt-3">Press Space · P to pause · F for fullscreen</p>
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
                {isAutoPlay && debugInfo && (
                  <div className="mt-2 w-full max-w-xs text-left">
                    <p className="text-[10px] font-bold text-destructive uppercase tracking-wider mb-1">Debug Info (Auto-Play)</p>
                    <div className="clay-inset bg-muted p-2 rounded-lg text-[9px] font-mono text-muted-foreground leading-relaxed overflow-auto max-h-32">
                      <pre className="whitespace-pre-wrap">{JSON.stringify(debugInfo, null, 2)}</pre>
                    </div>
                  </div>
                )}
              </>
            )}
            <p className="text-xs text-muted-foreground mb-4">
              {score >= highScore && score > 0 ? "🎉 New personal best!" : `Best: ${highScore}`}
            </p>
            <div className="flex gap-2">
              <button onClick={startGame}
                className="clay bg-primary text-primary-foreground px-6 py-3 rounded-xl font-semibold text-sm
                           hover:scale-105 active:scale-95 transition-transform cursor-pointer flex items-center gap-2">
                <RotateCcw className="size-4" /> Play Again
              </button>
              {onExit && (
                <button onClick={onExit}
                  className="clay bg-card text-muted-foreground px-6 py-3 rounded-xl font-semibold text-sm
                             hover:scale-105 active:scale-95 transition-transform cursor-pointer flex items-center gap-2">
                  <XCircle className="size-4" /> Exit
                </button>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-3">Press Space to restart</p>
          </div>
        )}
      </div>

      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm"
             onClick={() => setShowSettings(false)}>
          <div className="clay-xl bg-card p-6 w-80 flex flex-col gap-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2">
              <Settings className="size-5 text-primary" />
              <p className="text-lg font-bold text-foreground">Grid Settings</p>
            </div>
            <p className="text-xs text-muted-foreground">Set the board dimensions. Game resets when applied.</p>
            <div className="flex gap-3">
              <div className="flex-1">
                <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Width</label>
                <input type="number" min={10} max={MAX_GRID} value={settingsWidth}
                  onChange={(e) => setSettingsWidth(e.target.value)}
                  className="clay-inset bg-muted w-full px-3 py-2 rounded-lg text-sm text-foreground font-mono mt-1 outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
              <div className="flex-1">
                <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Height</label>
                <input type="number" min={10} max={MAX_GRID} value={settingsHeight}
                  onChange={(e) => setSettingsHeight(e.target.value)}
                  className="clay-inset bg-muted w-full px-3 py-2 rounded-lg text-sm text-foreground font-mono mt-1 outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
            </div>
            <p className="text-[10px] text-muted-foreground">Min: 10 · Max: {MAX_GRID} · Current total cells: {(parseInt(settingsWidth) || 30) * (parseInt(settingsHeight) || 30)}</p>
            <div className="flex gap-2">
              <button onClick={applySettings}
                className="clay bg-primary text-primary-foreground flex-1 px-4 py-2.5 rounded-xl font-semibold text-sm
                           hover:scale-105 active:scale-95 transition-transform cursor-pointer">
                Apply
              </button>
              <button onClick={() => setShowSettings(false)}
                className="clay bg-card text-muted-foreground px-4 py-2.5 rounded-xl font-semibold text-sm
                           hover:scale-105 active:scale-95 transition-transform cursor-pointer">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col items-center gap-1 sm:hidden select-none">
        <button onTouchStart={(e) => { e.preventDefault(); handleDPad("UP"); }}
          className="clay bg-card w-14 h-14 rounded-xl flex items-center justify-center active:scale-90 transition-transform"
          aria-label="Up"><ArrowUp className="size-5 text-foreground" /></button>
        <div className="flex gap-1">
          <button onTouchStart={(e) => { e.preventDefault(); handleDPad("LEFT"); }}
            className="clay bg-card w-14 h-14 rounded-xl flex items-center justify-center active:scale-90 transition-transform"
            aria-label="Left"><ArrowLeft className="size-5 text-foreground" /></button>
          <button onTouchStart={(e) => { e.preventDefault(); if (isRunning && !isGameOver && !isWin) togglePause(); else if (!isRunning) startGame(); }}
            className={`clay w-14 h-14 rounded-xl flex items-center justify-center active:scale-90 transition-transform ${
              isPaused ? "bg-accent" : "bg-primary"
            }`}
            aria-label="Pause/Start">
            {isPaused ? <Play className="size-5 text-accent-foreground" /> : <Pause className="size-5 text-primary-foreground" />}
          </button>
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
        <span>move</span>
        <span className="mx-1 text-border">·</span>
        <span className="clay-flat bg-muted px-3 py-1.5 rounded-lg font-mono">P</span>
        <span>pause</span>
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
