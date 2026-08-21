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
} from "lucide-react";

const GRID_SIZE = 20;
const CELL_SIZE = 20;
const CANVAS_SIZE = GRID_SIZE * CELL_SIZE;
const INITIAL_SPEED = 150;
const SPEED_INCREMENT = 3;
const MIN_SPEED = 60;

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

// Claymorphism colors for the snake
const SNAKE_HEAD_COLOR = "oklch(0.58 0.20 155)";
const SNAKE_BODY_COLOR = "oklch(0.65 0.16 155)";
const SNAKE_TAIL_COLOR = "oklch(0.72 0.12 155)";
const FOOD_COLOR = "oklch(0.65 0.22 25)";
const FOOD_GLOW = "oklch(0.70 0.22 25 / 0.4)";
const GRID_BG = "oklch(0.96 0.015 60)";
const GRID_LINE = "oklch(0.90 0.02 80 / 0.5)";

export default function SnakeGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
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
  });

  const animFrameRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const [score, setScore] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [isGameOver, setIsGameOver] = useState(false);
  const [snakeLength, setSnakeLength] = useState(3);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { snake, food } = stateRef.current;

    // Clear
    ctx.fillStyle = GRID_BG;
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    // Grid lines (subtle)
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

    // Draw food with glow
    const fx = food.x * CELL_SIZE + CELL_SIZE / 2;
    const fy = food.y * CELL_SIZE + CELL_SIZE / 2;
    const glowRadius = CELL_SIZE * 1.2 + Math.sin(Date.now() / 300) * 3;
    const glow = ctx.createRadialGradient(fx, fy, 2, fx, fy, glowRadius);
    glow.addColorStop(0, FOOD_GLOW);
    glow.addColorStop(1, "oklch(0.70 0.22 25 / 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(
      fx - glowRadius,
      fy - glowRadius,
      glowRadius * 2,
      glowRadius * 2
    );

    // Food body (clay ball)
    ctx.beginPath();
    ctx.arc(fx, fy, CELL_SIZE / 2 - 1, 0, Math.PI * 2);
    ctx.fillStyle = FOOD_COLOR;
    ctx.fill();
    // Highlight
    ctx.beginPath();
    ctx.arc(fx - 3, fy - 3, 3, 0, Math.PI * 2);
    ctx.fillStyle = "oklch(1 0 0 / 0.35)";
    ctx.fill();

    // Draw snake
    snake.forEach((segment, i) => {
      const x = segment.x * CELL_SIZE;
      const y = segment.y * CELL_SIZE;
      const padding = 1;
      const radius = 5;

      // Color gradient from head to tail
      const t = snake.length > 1 ? i / (snake.length - 1) : 0;
      let color: string;
      if (i === 0) {
        color = SNAKE_HEAD_COLOR;
      } else if (t < 0.5) {
        color = SNAKE_BODY_COLOR;
      } else {
        color = SNAKE_TAIL_COLOR;
      }

      // Clay body
      const sx = x + padding;
      const sy = y + padding;
      const sw = CELL_SIZE - padding * 2;
      const sh = CELL_SIZE - padding * 2;

      ctx.beginPath();
      ctx.roundRect(sx, sy, sw, sh, radius);
      ctx.fillStyle = color;
      ctx.fill();

      // Clay highlight (top-left)
      ctx.beginPath();
      ctx.roundRect(sx + 1, sy + 1, sw - 4, sh / 2 - 1, [radius - 1, radius - 1, 0, 0]);
      ctx.fillStyle = "oklch(1 0 0 / 0.18)";
      ctx.fill();

      // Shadow on bottom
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

        // Eye whites
        ctx.beginPath();
        ctx.arc(ex1, ey1, 3, 0, Math.PI * 2);
        ctx.fillStyle = "oklch(1 0 0 / 0.9)";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex2, ey2, 3, 0, Math.PI * 2);
        ctx.fillStyle = "oklch(1 0 0 / 0.9)";
        ctx.fill();
        // Pupils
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
        `Score: ${stateRef.current.score}`,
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

      state.direction = state.nextDirection;
      const head = { ...state.snake[0] };

      switch (state.direction) {
        case "UP":
          head.y -= 1;
          break;
        case "DOWN":
          head.y += 1;
          break;
        case "LEFT":
          head.x -= 1;
          break;
        case "RIGHT":
          head.x += 1;
          break;
      }

      // Wall collision
      if (
        head.x < 0 ||
        head.x >= GRID_SIZE ||
        head.y < 0 ||
        head.y >= GRID_SIZE
      ) {
        state.isGameOver = true;
        state.isRunning = false;
        setIsGameOver(true);
        setIsRunning(false);
        if (state.score > highScore) {
          setHighScore(state.score);
          try {
            localStorage.setItem("snake-highscore", String(state.score));
          } catch {
            // ignore
          }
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
          try {
            localStorage.setItem("snake-highscore", String(state.score));
          } catch {
            // ignore
          }
        }
        draw();
        return;
      }

      state.snake.unshift(head);

      // Food collision
      if (head.x === state.food.x && head.y === state.food.y) {
        state.score += 10;
        state.speed = Math.max(MIN_SPEED, state.speed - SPEED_INCREMENT);
        state.food = getRandomFood(state.snake);
        setScore(state.score);
        setSnakeLength(state.snake.length);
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
    state.speed = INITIAL_SPEED;
    setScore(0);
    setIsRunning(true);
    setIsGameOver(false);
    setSnakeLength(3);
    lastTimeRef.current = 0;
    animFrameRef.current = requestAnimationFrame(tick);
  }, [tick]);

  const changeDirection = useCallback(
    (dir: Direction) => {
      const state = stateRef.current;
      if (dir === OPPOSITE[state.direction]) return;
      state.nextDirection = dir;
    },
    []
  );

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

      if (!state.isRunning) return;

      switch (e.code) {
        case "ArrowUp":
        case "KeyW":
          e.preventDefault();
          changeDirection("UP");
          break;
        case "ArrowDown":
        case "KeyS":
          e.preventDefault();
          changeDirection("DOWN");
          break;
        case "ArrowLeft":
        case "KeyA":
          e.preventDefault();
          changeDirection("LEFT");
          break;
        case "ArrowRight":
        case "KeyD":
          e.preventDefault();
          changeDirection("RIGHT");
          break;
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [startGame, changeDirection]);

  // Animation loop for idle rendering
  useEffect(() => {
    let idleFrame: number;
    const idleLoop = () => {
      if (!stateRef.current.isRunning) {
        draw();
      }
      idleFrame = requestAnimationFrame(idleLoop);
    };
    idleFrame = requestAnimationFrame(idleLoop);
    return () => cancelAnimationFrame(idleFrame);
  }, [draw]);

  // Touch swipe controls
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
      // Tap — restart if game over
      if (stateRef.current.isGameOver || !stateRef.current.isRunning) {
        startGame();
      }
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

  // D-pad button handler
  const handleDPad = (dir: Direction) => {
    if (!stateRef.current.isRunning && !stateRef.current.isGameOver) {
      startGame();
      return;
    }
    changeDirection(dir);
  };

  return (
    <div className="flex flex-col items-center gap-5 w-full">
      {/* Score display */}
      <div className="flex gap-4 items-center w-full max-w-[420px]">
        <div
          className="flex-1 clay-flat bg-card p-4 flex items-center gap-3"
        >
          <div className="size-10 rounded-xl bg-primary/15 flex items-center justify-center">
            <Zap className="size-5 text-primary" />
          </div>
          <div>
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Score
            </p>
            <p className="text-2xl font-bold text-foreground tabular-nums">
              {score}
            </p>
          </div>
        </div>

        <div
          className="flex-1 clay-flat bg-card p-4 flex items-center gap-3"
        >
          <div className="size-10 rounded-xl bg-accent/15 flex items-center justify-center">
            <Trophy className="size-5 text-accent" />
          </div>
          <div>
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Best
            </p>
            <p className="text-2xl font-bold text-foreground tabular-nums">
              {highScore}
            </p>
          </div>
        </div>

        <div
          className="flex-1 clay-flat bg-card p-4 flex items-center gap-3"
        >
          <div className="size-10 rounded-xl bg-secondary/40 flex items-center justify-center">
            <Gamepad2 className="size-5 text-secondary-foreground/70" />
          </div>
          <div>
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Length
            </p>
            <p className="text-2xl font-bold text-foreground tabular-nums">
              {snakeLength}
            </p>
          </div>
        </div>
      </div>

      {/* Game canvas */}
      <div
        className="clay-xl bg-card p-3 relative"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <canvas
          ref={canvasRef}
          width={CANVAS_SIZE}
          height={CANVAS_SIZE}
          className="rounded-lg block"
          style={{
            width: CANVAS_SIZE,
            height: CANVAS_SIZE,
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
              Snake Game
            </p>
            <p className="text-sm text-muted-foreground mb-4">
              Use arrow keys or WASD
            </p>
            <button
              onClick={startGame}
              className="clay bg-primary text-primary-foreground px-8 py-3 rounded-xl font-semibold text-sm
                         hover:scale-105 active:scale-95 transition-transform cursor-pointer"
            >
              Start Game
            </button>
            <p className="text-xs text-muted-foreground mt-3">
              Or press Space / Enter
            </p>
          </div>
        )}
      </div>

      {/* Mobile D-pad controls */}
      <div className="flex flex-col items-center gap-1 mt-1 sm:hidden select-none">
        <button
          onTouchStart={(e) => {
            e.preventDefault();
            handleDPad("UP");
          }}
          className="clay bg-card w-14 h-14 rounded-xl flex items-center justify-center active:scale-90 transition-transform"
          aria-label="Up"
        >
          <ArrowUp className="size-5 text-foreground" />
        </button>
        <div className="flex gap-1">
          <button
            onTouchStart={(e) => {
              e.preventDefault();
              handleDPad("LEFT");
            }}
            className="clay bg-card w-14 h-14 rounded-xl flex items-center justify-center active:scale-90 transition-transform"
            aria-label="Left"
          >
            <ArrowLeft className="size-5 text-foreground" />
          </button>
          <button
            onTouchStart={(e) => {
              e.preventDefault();
              if (stateRef.current.isGameOver || !stateRef.current.isRunning) {
                startGame();
              }
            }}
            className="clay bg-primary w-14 h-14 rounded-xl flex items-center justify-center active:scale-90 transition-transform"
            aria-label="Action"
          >
            <RotateCcw className="size-5 text-primary-foreground" />
          </button>
          <button
            onTouchStart={(e) => {
              e.preventDefault();
              handleDPad("RIGHT");
            }}
            className="clay bg-card w-14 h-14 rounded-xl flex items-center justify-center active:scale-90 transition-transform"
            aria-label="Right"
          >
            <ArrowRight className="size-5 text-foreground" />
          </button>
        </div>
        <button
          onTouchStart={(e) => {
            e.preventDefault();
            handleDPad("DOWN");
          }}
          className="clay bg-card w-14 h-14 rounded-xl flex items-center justify-center active:scale-90 transition-transform"
          aria-label="Down"
        >
          <ArrowDown className="size-5 text-foreground" />
        </button>
      </div>

      {/* Keyboard hints (desktop) */}
      <div className="hidden sm:flex gap-3 items-center text-xs text-muted-foreground">
        <span className="clay-flat bg-muted px-3 py-1.5 rounded-lg font-mono">
          ↑ ↓ ← →
        </span>
        <span>or</span>
        <span className="clay-flat bg-muted px-3 py-1.5 rounded-lg font-mono">
          W A S D
        </span>
        <span>to move</span>
        <span className="mx-1 text-border">·</span>
        <span className="clay-flat bg-muted px-3 py-1.5 rounded-lg font-mono">
          Space
        </span>
        <span>to restart</span>
      </div>
    </div>
  );
}
