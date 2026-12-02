import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { PixelRenderer } from "../../engine/rendering/PixelRenderer";
import type { GameAction, HudMetric } from "../../core/types/game";

const MAZES: string[][] = [
  [
    "#######################",
    "#..........#..........#",
    "#.###.####.#.####.###.#",
    "#O###.####.#.####.###O#",
    "#.###.####.#.####.###.#",
    "#.....................#",
    "#.###.#.#######.#.###.#",
    "#.###.#.#######.#.###.#",
    "#.....#....#....#.....#",
    "#####.#### # ####.#####",
    "    #.#         #.#    ",
    "#####.# ### ### #.#####",
    "      . #  G  # .      ",
    "#####.# ####### #.#####",
    "    #.#         #.#    ",
    "#####.# ####### #.#####",
    "#..........#..........#",
    "#.###.####.#.####.###.#",
    "#O..#......P......#..O#",
    "###.#.#.#######.#.#.###",
    "###.#.#.#######.#.#.###",
    "#.....#....#....#.....#",
    "#######################",
  ],
  [
    "#######################",
    "#.....#.........#.....#",
    "#.###.#.#######.#.###.#",
    "#O#...............#..O#",
    "#.#.###.###.###.###.#.#",
    "#...#.............#...#",
    "###.#.##### #####.#.###",
    "#.....#.........#.....#",
    "#.#####.### ###.#####.#",
    "#.......#     #.......#",
    "####.##.# ### #.##.####",
    "####.##.# #G# #.##.####",
    "......#.........#......",
    "####.##.#######.##.####",
    "#.........#.#.........#",
    "#.###.###.#.#.###.###.#",
    "#O..#.............#..O#",
    "###.#.####.#.####.#.###",
    "#..........P..........#",
    "#.###.#.#######.#.###.#",
    "#.....#....#....#.....#",
    "#.########.#.########.#",
    "#######################",
  ],
  [
    "#######################",
    "#O.........#.........O#",
    "#.###.####.#.####.###.#",
    "#.#.................#.#",
    "#.#.###.##.#.##.###.#.#",
    "#.......#.....#.......#",
    "###.###.#.###.#.###.###",
    "#.....#.........#.....#",
    "#.###.#.### ###.#.###.#",
    "#...#...#     #...#...#",
    "###.#.### ### ###.#.###",
    "    #.....#G#.....#    ",
    "..........   ..........",
    "    #.###########.#    ",
    "###.#.............#.###",
    "#...#.#####.#####.#...#",
    "#.###.#....#....#.###.#",
    "#O.........P.........O#",
    "###.#.####.#.####.#.###",
    "#...#.............#...#",
    "#.#.###.#######.###.#.#",
    "#.....................#",
    "#######################",
  ],
];

interface Ghost {
  x: number;
  y: number;
  type: number;
  state: "chase" | "scatter" | "frightened";
  dx: number;
  dy: number;
  startX: number;
  startY: number;
}

export class MazeChaserGame implements GameInstance {
  private ctx!: GameContext;
  private readonly maxLevels = MAZES.length;
  private maze: string[] = [];
  private score = 0;
  private level = 1;
  private lives = 3;
  private gameOver = false;
  private isWon = false;
  private isPaused = false;
  private animTime = 0;
  private modeTimer = 0;
  private globalMode: "scatter" | "chase" = "scatter";

  private player = { x: 11, y: 18, dx: 0, dy: 0, nextDx: 0, nextDy: 0 };
  private ghosts: Ghost[] = [];
  private pellets: { x: number; y: number; power: boolean }[] = [];
  private frightenedTimer = 0;
  private mouthAngle = 0.25;
  private mouthClosing = true;

  public init(ctx: GameContext): void {
    this.ctx = ctx;
    this.reset();
  }

  public reset(seed?: number): void {
    if (seed !== undefined) this.ctx.random.reset(seed);
    this.ctx.particles.clear();
    this.score = 0;
    this.level = 1;
    this.lives = 3;
    this.gameOver = false;
    this.isWon = false;
    this.isPaused = false;
    this.animTime = 0;
    this.modeTimer = 0;
    this.globalMode = "scatter";
    this.frightenedTimer = 0;
    this.loadLevel();
  }

  private loadLevel(): void {
    const mazeIndex = (this.level - 1) % MAZES.length;
    this.maze = MAZES[mazeIndex];
    this.pellets = [];
    this.ghosts = [];
    this.frightenedTimer = 0;
    this.modeTimer = 0;
    this.globalMode = "scatter";

    for (let y = 0; y < 23; y++) {
      for (let x = 0; x < 23; x++) {
        const cell = this.maze[y]?.[x];
        if (cell === ".") {
          this.pellets.push({ x, y, power: false });
        } else if (cell === "O") {
          this.pellets.push({ x, y, power: true });
        } else if (cell === "P") {
          this.player = { x, y, dx: 0, dy: 0, nextDx: 0, nextDy: 0 };
        }
      }
    }

    const ghostConfigs = [
      { x: 11, y: 12, type: 0 },
      { x: 10, y: 12, type: 1 },
      { x: 12, y: 12, type: 2 },
      { x: 11, y: 10, type: 3 },
      { x: 9, y: 10, type: 4 },
      { x: 13, y: 10, type: 5 },
    ];
    for (const gc of ghostConfigs) {
      const sx = this.isWall(gc.x, gc.y) ? 11 : gc.x;
      const sy = this.isWall(sx, gc.y) ? 12 : gc.y;
      this.ghosts.push({
        x: sx,
        y: sy,
        startX: sx,
        startY: sy,
        type: gc.type,
        state: this.globalMode,
        dx: gc.type % 2 === 0 ? 1 : -1,
        dy: 0,
      });
    }
  }

  private isTunnelRow(y: number): boolean {
    return Math.round(y) === 12;
  }

  private wrapGridX(x: number): number {
    if (x < 0) return x + 23;
    if (x >= 23) return x - 23;
    return x;
  }

  private isWall(x: number, y: number): boolean {
    const gy = Math.round(y);
    if (gy < 0 || gy >= 23) return true;
    const gx = Math.round(x);
    if (this.isTunnelRow(gy) && (gx < 0 || gx >= 23)) {
      return false; // Row 12 wrap tunnel passable
    }
    if (gx < 0 || gx >= 23) return true;
    return this.maze[gy][gx] === "#";
  }

  public update(dt: number): void {
    this.ctx.particles.update(dt);
    if (this.gameOver || this.isWon || this.isPaused) return;

    this.animTime += dt;
    this.modeTimer += dt;
    if (this.globalMode === "scatter" && this.modeTimer >= 6.0) {
      this.modeTimer = 0;
      this.globalMode = "chase";
      for (const g of this.ghosts) if (g.state !== "frightened") g.state = "chase";
    } else if (this.globalMode === "chase" && this.modeTimer >= 16.0) {
      this.modeTimer = 0;
      this.globalMode = "scatter";
      for (const g of this.ghosts) if (g.state !== "frightened") g.state = "scatter";
    }

    if (this.player.dx !== 0 || this.player.dy !== 0) {
      if (this.mouthClosing) {
        this.mouthAngle -= dt * 4;
        if (this.mouthAngle <= 0.02) this.mouthClosing = false;
      } else {
        this.mouthAngle += dt * 4;
        if (this.mouthAngle >= 0.25) this.mouthClosing = true;
      }
    }

    if (this.frightenedTimer > 0) {
      this.frightenedTimer -= dt;
      if (this.frightenedTimer <= 0) {
        this.frightenedTimer = 0;
        for (const g of this.ghosts) {
          if (g.state === "frightened") g.state = this.globalMode;
        }
      }
    }

    this.updateContinuousPlayer(dt);
    this.updateContinuousGhosts(dt);
    this.checkCollisions();
  }

  private updateContinuousPlayer(dt: number): void {
    const speed = 6.6 + (this.level - 1) * 0.4;
    const cx = Math.round(this.player.x);
    const cy = Math.round(this.player.y);
    const distToCenter = Math.hypot(this.player.x - cx, this.player.y - cy);

    // Corner-buffered turn snap when near tile center or stationary
    if ((this.player.nextDx !== 0 || this.player.nextDy !== 0) && distToCenter < 0.22) {
      if (!this.isWall(cx + this.player.nextDx, cy + this.player.nextDy)) {
        if (this.player.nextDx !== this.player.dx || this.player.nextDy !== this.player.dy) {
          this.player.x = cx;
          this.player.y = cy;
          this.player.dx = this.player.nextDx;
          this.player.dy = this.player.nextDy;
        }
      }
    }

    if (this.player.dx !== 0 || this.player.dy !== 0) {
      const step = speed * dt;
      const nx = this.player.x + this.player.dx * step;
      const ny = this.player.y + this.player.dy * step;
      const aheadX = Math.round(this.player.x) + this.player.dx;
      const aheadY = Math.round(this.player.y) + this.player.dy;

      const blockedAhead =
        this.isWall(aheadX, aheadY) &&
        ((this.player.dx > 0 && nx >= cx) ||
          (this.player.dx < 0 && nx <= cx) ||
          (this.player.dy > 0 && ny >= cy) ||
          (this.player.dy < 0 && ny <= cy));

      if (blockedAhead) {
        this.player.x = cx;
        this.player.y = cy;
      } else {
        this.player.x = this.wrapGridX(nx);
        this.player.y = ny;
      }
    }
  }

  private chooseGhostDirection(g: Ghost, cx: number, cy: number): { dx: number; dy: number } {
    const dirs = [
      { dx: 0, dy: -1 },
      { dx: 1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
    ];
    const valid = dirs.filter((d) => !(d.dx === -g.dx && d.dy === -g.dy) && !this.isWall(cx + d.dx, cy + d.dy));
    const candidates = valid.length > 0 ? valid : dirs.filter((d) => !this.isWall(cx + d.dx, cy + d.dy));
    if (candidates.length === 0) return { dx: 0, dy: 0 };

    if (g.state === "frightened") {
      return candidates[Math.floor(this.ctx.random.next() * candidates.length)];
    }

    let tx = Math.round(this.player.x);
    let ty = Math.round(this.player.y);

    if (g.state === "scatter") {
      const corners = [
        { x: 21, y: 1 },
        { x: 1, y: 1 },
        { x: 21, y: 21 },
        { x: 1, y: 21 },
        { x: 11, y: 1 },
        { x: 11, y: 21 },
      ];
      const corner = corners[g.type % corners.length];
      tx = corner.x;
      ty = corner.y;
    } else if (g.type === 1) {
      // Pinky: 4 tiles ahead of player
      tx += this.player.dx * 4;
      ty += this.player.dy * 4;
    } else if (g.type === 2) {
      // Inky: vector mirrored through Blinky
      const blinky = this.ghosts[0];
      const px = this.player.x + this.player.dx * 2;
      const py = this.player.y + this.player.dy * 2;
      tx = Math.round(px * 2 - blinky.x);
      ty = Math.round(py * 2 - blinky.y);
    } else if (g.type === 3) {
      // Clyde: retreats to bottom-left when close
      if (Math.hypot(cx - tx, cy - ty) < 7) {
        tx = 1;
        ty = 21;
      }
    } else if (g.type === 4) {
      // Shadow: ambushes 3 tiles behind player
      tx -= this.player.dx * 3;
      ty -= this.player.dy * 3;
    } else if (g.type === 5) {
      // Specter: patrols center junctions when far
      if (Math.hypot(cx - tx, cy - ty) > 9) {
        tx = 11;
        ty = 12;
      }
    }

    let best = candidates[0];
    let bestDist = Infinity;
    for (const d of candidates) {
      const dist = Math.hypot(cx + d.dx - tx, cy + d.dy - ty);
      if (dist < bestDist) {
        bestDist = dist;
        best = d;
      }
    }
    return best;
  }

  private updateContinuousGhosts(dt: number): void {
    const baseSpeed = 5.2 + (this.level - 1) * 0.45;
    for (const g of this.ghosts) {
      const spd = g.state === "frightened" ? baseSpeed * 0.6 : baseSpeed;
      const prevCx = Math.round(g.x);
      const prevCy = Math.round(g.y);
      const nx = g.x + g.dx * spd * dt;
      const ny = g.y + g.dy * spd * dt;

      // Check crossing tile center to re-evaluate intersection turn
      const crossedX = g.dx !== 0 && ((g.x <= prevCx && nx >= prevCx) || (g.x >= prevCx && nx <= prevCx));
      const crossedY = g.dy !== 0 && ((g.y <= prevCy && ny >= prevCy) || (g.y >= prevCy && ny <= prevCy));

      if (crossedX || crossedY || (g.dx === 0 && g.dy === 0) || this.isWall(prevCx + g.dx, prevCy + g.dy)) {
        const nextDir = this.chooseGhostDirection(g, prevCx, prevCy);
        g.dx = nextDir.dx;
        g.dy = nextDir.dy;
        g.x = this.wrapGridX(prevCx + g.dx * 0.05);
        g.y = prevCy + g.dy * 0.05;
      } else {
        g.x = this.wrapGridX(nx);
        g.y = ny;
      }
    }
  }

  private checkCollisions(): void {
    const px = Math.round(this.player.x);
    const py = Math.round(this.player.y);

    const pIdx = this.pellets.findIndex((p) => p.x === px && p.y === py);
    if (pIdx >= 0) {
      const p = this.pellets[pIdx];
      this.pellets.splice(pIdx, 1);

      if (p.power) {
        this.score += 50;
        this.frightenedTimer = 7.0;
        for (const g of this.ghosts) g.state = "frightened";
        this.ctx.audio.playPowerUp();
        this.ctx.particles.emitBurst(300, 350, 12, ["#38BDF8", "#FACC15"], 40, 120);
      } else {
        this.score += 10;
        this.ctx.audio.playCoin();
      }

      if (this.pellets.length === 0) {
        this.score += 1000 * this.level;
        if (this.level >= this.maxLevels) {
          this.isWon = true;
          this.ctx.audio.playVictory();
          this.ctx.session.endSession("won");
        } else {
          this.level++;
          this.ctx.audio.playVictory();
          this.loadLevel();
        }
        return;
      }
    }

    for (const g of this.ghosts) {
      if (Math.hypot(g.x - this.player.x, g.y - this.player.y) < 0.65) {
        if (g.state === "frightened") {
          this.score += 200;
          this.ctx.particles.emitText("+200", 300, 300, "#00F0FF", 16);
          g.x = g.startX;
          g.y = g.startY;
          g.state = this.globalMode;
          this.ctx.audio.playHit();
        } else {
          this.die();
          break;
        }
      }
    }
  }

  private die(): void {
    this.lives--;
    this.ctx.audio.playExplosion();
    if (this.lives <= 0) {
      this.gameOver = true;
      this.ctx.audio.playGameOver();
      this.ctx.session.endSession("lost");
    } else {
      this.player.dx = 0;
      this.player.dy = 0;
      this.player.nextDx = 0;
      this.player.nextDy = 0;
      for (let y = 0; y < 23; y++) {
        for (let x = 0; x < 23; x++) {
          if (this.maze[y]?.[x] === "P") {
            this.player.x = x;
            this.player.y = y;
          }
        }
      }
      for (const g of this.ghosts) {
        g.x = g.startX;
        g.y = g.startY;
        g.state = this.globalMode;
      }
    }
  }

  public render(renderer: Renderer): void {
    const pr = renderer as PixelRenderer;
    const rawCtx = pr.getContext?.() as CanvasRenderingContext2D | null;
    renderer.clear("#000000");
    const cellSize = 22;
    const offsetX = (renderer.getWidth() - 23 * cellSize) / 2;
    const offsetY = (renderer.getHeight() - 23 * cellSize) / 2 + 16;

    for (let y = 0; y < 23; y++) {
      for (let x = 0; x < 23; x++) {
        if (this.maze[y]?.[x] === "#") {
          const wx = offsetX + x * cellSize;
          const wy = offsetY + y * cellSize;
          renderer.drawRect(wx + 2, wy + 2, cellSize - 4, cellSize - 4, "#2222ff", true);
          renderer.drawRect(wx + 5, wy + 5, cellSize - 10, cellSize - 10, "#000044", true);
        }
      }
    }

    const flash = Math.floor(this.animTime * 4) % 2 === 0;
    for (const p of this.pellets) {
      const px = offsetX + p.x * cellSize + cellSize / 2;
      const py = offsetY + p.y * cellSize + cellSize / 2;
      if (p.power) {
        if (flash) renderer.drawCircle(px, py, 7, "#ffb8ae", true);
      } else {
        renderer.drawRect(px - 2, py - 2, 4, 4, "#ffb8ae", true);
      }
    }

    const pacX = offsetX + this.player.x * cellSize + cellSize / 2;
    const pacY = offsetY + this.player.y * cellSize + cellSize / 2;
    let rotation = 0;
    if (this.player.dx === 1) rotation = 0;
    else if (this.player.dx === -1) rotation = Math.PI;
    else if (this.player.dy === 1) rotation = Math.PI / 2;
    else if (this.player.dy === -1) rotation = -Math.PI / 2;

    if (rawCtx) {
      rawCtx.save();
      rawCtx.translate(pacX, pacY);
      rawCtx.rotate(rotation);
      rawCtx.beginPath();
      rawCtx.moveTo(0, 0);
      rawCtx.arc(0, 0, cellSize / 2 - 2, this.mouthAngle, Math.PI * 2 - this.mouthAngle);
      rawCtx.closePath();
      rawCtx.fillStyle = "#FFD700";
      rawCtx.fill();
      rawCtx.restore();
    } else {
      renderer.drawCircle(pacX, pacY, cellSize / 2 - 2, "#FFD700", true);
    }

    const ghostColors = ["#FF0000", "#FFB8FF", "#00FFFF", "#FFB852", "#A855F7", "#FACC15"];
    for (const g of this.ghosts) {
      const gx = offsetX + g.x * cellSize + cellSize / 2;
      const gy = offsetY + g.y * cellSize + cellSize / 2;
      const isScared = g.state === "frightened";
      const col = isScared ? (flash ? "#ffffff" : "#2121de") : ghostColors[g.type % ghostColors.length];
      renderer.drawCircle(gx, gy - 2, cellSize / 2 - 2, col, true);
      renderer.drawRect(gx - (cellSize / 2 - 2), gy - 2, cellSize - 4, cellSize / 2 - 2, col, true);
      renderer.drawCircle(gx - 3, gy - 3, 2.5, "#ffffff", true);
      renderer.drawCircle(gx + 3, gy - 3, 2.5, "#ffffff", true);
    }

    this.ctx.particles.render(pr);

    renderer.drawText(`SCORE ${String(this.score).padStart(5, "0")}`, 32, 34, { color: "#FACC15", size: 16 });
    renderer.drawText(`STAGE ${this.level}/${this.maxLevels}`, renderer.getWidth() / 2, 34, { color: "#00F0FF", size: 15, align: "center" });
    renderer.drawText(`LIVES: ${this.lives}`, renderer.getWidth() - 32, 34, { color: "#F43F5E", size: 15, align: "right" });

    if (this.gameOver) {
      renderer.drawText("GAME OVER — PRESS [R]", renderer.getWidth() / 2, renderer.getHeight() / 2, { color: "#ff0000", size: 26, align: "center" });
    } else if (this.isWon) {
      renderer.drawText("MAZE SECTOR CLEARED!", renderer.getWidth() / 2, renderer.getHeight() / 2, { color: "#22C55E", size: 26, align: "center" });
    }
  }

  public handleInput(action: GameAction, isPressed: boolean): void {
    if (!isPressed || this.isPaused) return;
    if (action === "RESTART") {
      this.reset();
      return;
    }
    if (this.gameOver || this.isWon) return;

    if (action === "MOVE_UP") { this.player.nextDx = 0; this.player.nextDy = -1; }
    else if (action === "MOVE_DOWN") { this.player.nextDx = 0; this.player.nextDy = 1; }
    else if (action === "MOVE_LEFT") { this.player.nextDx = -1; this.player.nextDy = 0; }
    else if (action === "MOVE_RIGHT") { this.player.nextDx = 1; this.player.nextDy = 0; }
  }

  public pause(): void { this.isPaused = true; }
  public resume(): void { this.isPaused = false; }
  public destroy(): void { this.ctx.particles.clear(); }
  public getScore(): number { return this.score; }
  public getLevel(): number { return this.level; }
  public getLives(): number { return this.lives; }

  public getTelemetry(): HudMetric[] {
    return [
      { label: "STAGE", value: `${this.level}/${this.maxLevels}`, accent: "cyan" },
      { label: "PELLETS", value: this.pellets.length, accent: "yellow" },
      { label: "MODE", value: this.frightenedTimer > 0 ? "FRIGHT" : this.globalMode.toUpperCase(), accent: this.frightenedTimer > 0 ? "green" : "pink" },
    ];
  }
}
