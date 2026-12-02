import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { PixelRenderer } from "../../engine/rendering/PixelRenderer";
import type { GameAction } from "../../core/types/game";

const EMPTY = 0;
const WALL = 1;
const WATER = 2;
const TARGET = 3;
const SOURCE = 4;
const DRAIN = 5;

export class LiquidCellsGame implements GameInstance {
  private ctx!: GameContext;
  private readonly cols = 36;
  private readonly rows = 34;
  private readonly maxLevel = 8;
  private grid: number[][] = [];
  private cursorX = 18;
  private cursorY = 16;
  private tool: "wall" | "water" | "erase" = "wall";
  private simTimer = 0;
  private tickParity = false;
  private score = 0;
  private level = 1;
  private isPaused = false;
  private isWon = false;
  private targetFillCount = 0;
  private targetRequired = 40;
  private animTime = 0;

  public init(ctx: GameContext): void {
    this.ctx = ctx;
    this.reset();
  }

  public reset(seed?: number): void {
    if (seed !== undefined) this.ctx.random.reset(seed);
    this.score = 0;
    this.level = 1;
    this.isWon = false;
    this.isPaused = false;
    this.tickParity = false;
    this.ctx.particles.clear();
    this.initLevel();
  }

  private initLevel(): void {
    this.targetFillCount = 0;
    this.targetRequired = 25 + this.level * 10;
    this.grid = Array.from({ length: this.rows }, () => Array(this.cols).fill(EMPTY));

    // Boundary walls & bottom overflow drains
    for (let r = 0; r < this.rows; r++) {
      this.grid[r][0] = WALL;
      this.grid[r][this.cols - 1] = WALL;
    }
    for (let c = 0; c < this.cols; c++) {
      this.grid[this.rows - 1][c] = WALL;
      if (c > 0 && c < this.cols - 1) {
        this.grid[this.rows - 2][c] = DRAIN;
      }
    }

    // Water Emitter Source at top (offset per even level to keep routing fresh)
    const sourceCol = this.level % 3 === 0 ? 25 : this.level % 3 === 2 ? 10 : Math.floor(this.cols / 2);
    this.grid[2][sourceCol] = SOURCE;
    this.grid[2][sourceCol - 1] = SOURCE;

    // Target beaker catch-basin offset from source stream so idle drop misses into DRAIN
    const targetX = sourceCol >= 18 ? 4 : this.cols - 12;
    const basinRow = this.rows - 5 - ((this.level % 3) * 2);
    for (let c = targetX; c < targetX + 7; c++) {
      this.grid[basinRow][c] = TARGET;
      this.grid[basinRow + 1][c] = WALL;
    }
    this.grid[basinRow][targetX - 1] = WALL;
    this.grid[basinRow][targetX + 7] = WALL;
    this.grid[basinRow - 1][targetX - 1] = WALL;
    this.grid[basinRow - 1][targetX + 7] = WALL;
  }

  private getSourceCols(): number[] {
    const res: number[] = [];
    for (let c = 1; c < this.cols - 1; c++) {
      if (this.grid[2]?.[c] === SOURCE) res.push(c);
    }
    return res;
  }

  private useTool(c: number = this.cursorX, r: number = this.cursorY): void {
    if (r <= 0 || r >= this.rows - 1 || c <= 0 || c >= this.cols - 1) return;
    const current = this.grid[r][c];
    if (current === SOURCE || current === TARGET || current === DRAIN) return;

    const ox = 34 + c * 15 + 7;
    const oy = 66 + r * 15 + 7;

    if (this.tool === "wall") {
      if (current === WALL) return;
      this.grid[r][c] = WALL;
      this.ctx.particles.emitBurst(ox, oy, 4, ["#94A3B8", "#CBD5E1"], 20, 70);
      this.ctx.audio.playHit();
    } else if (this.tool === "water") {
      if (current === WATER || current === WALL) return;
      this.grid[r][c] = WATER;
      this.ctx.particles.emitBurst(ox, oy, 5, ["#38BDF8", "#E0F2FE"], 20, 70);
      this.ctx.audio.playDrop();
    } else if (this.tool === "erase") {
      if (current === WALL || current === WATER) {
        this.grid[r][c] = EMPTY;
        this.ctx.particles.emitBurst(ox, oy, 4, ["#EF4444", "#FCA5A5"], 20, 70);
        this.ctx.audio.playMove();
      }
    }
  }

  public update(dt: number): void {
    this.ctx.particles.update(dt);
    if (this.isPaused || this.isWon) return;
    this.animTime += dt;

    const ptr = this.ctx.input.getPointer();
    if (ptr.isDown || ptr.justPressed) {
      const col = Math.floor((ptr.x - 34) / 15);
      const row = Math.floor((ptr.y - 66) / 15);
      if (col >= 1 && col < this.cols - 1 && row >= 1 && row < this.rows - 2) {
        this.cursorX = col;
        this.cursorY = row;
        this.useTool(col, row);
      }
    }

    this.simTimer += dt;
    if (this.simTimer >= 0.05) {
      this.simTimer = 0;
      this.stepFluid();
    }
  }

  private stepFluid(): void {
    const sources = this.getSourceCols();
    for (const sc of sources) {
      if (this.grid[3][sc] === EMPTY && this.ctx.random.next() < 0.45) {
        this.grid[3][sc] = WATER;
      }
    }

    this.tickParity = !this.tickParity;

    // Step water particles downward & symmetrically sideways
    for (let r = this.rows - 3; r >= 0; r--) {
      for (let i = 1; i < this.cols - 1; i++) {
        const c = this.tickParity ? i : this.cols - 1 - i;
        if (this.grid[r][c] !== WATER) continue;

        const below = this.grid[r + 1][c];
        if (below === EMPTY) {
          this.grid[r + 1][c] = WATER;
          this.grid[r][c] = EMPTY;
        } else if (below === TARGET) {
          this.grid[r][c] = EMPTY;
          this.targetFillCount++;
          this.score += 25;
          this.ctx.audio.playCoin();

          if (this.targetFillCount >= this.targetRequired) {
            this.score += 1500 * this.level;
            this.ctx.audio.playVictory();
            if (this.level >= this.maxLevel) {
              this.isWon = true;
              this.ctx.particles.emitText("HYDRAULICS MASTERED!", 300, 140, "#FBBF24", 22);
              this.ctx.session.endSession("won");
            } else {
              this.level++;
              this.initLevel();
              this.ctx.particles.emitText(`LEVEL ${this.level}`, 300, 140, "#34D399", 22);
            }
            return;
          }
        } else if (below === DRAIN) {
          this.grid[r][c] = EMPTY;
        } else {
          const leftFirst = this.ctx.random.next() > 0.5;
          const c1 = leftFirst ? c - 1 : c + 1;
          const c2 = leftFirst ? c + 1 : c - 1;

          if (this.grid[r + 1][c1] === EMPTY) {
            this.grid[r + 1][c1] = WATER;
            this.grid[r][c] = EMPTY;
          } else if (this.grid[r + 1][c2] === EMPTY) {
            this.grid[r + 1][c2] = WATER;
            this.grid[r][c] = EMPTY;
          } else if (this.grid[r][c1] === EMPTY) {
            this.grid[r][c1] = WATER;
            this.grid[r][c] = EMPTY;
          } else if (this.grid[r][c2] === EMPTY) {
            this.grid[r][c2] = WATER;
            this.grid[r][c] = EMPTY;
          }
        }
      }
    }
  }

  public handleInput(action: GameAction, isPressed: boolean): void {
    if (!isPressed || this.isPaused) return;
    if (action === "RESTART") {
      this.reset();
      return;
    }
    if (this.isWon) return;

    if (action === "MOVE_LEFT") this.cursorX = Math.max(1, this.cursorX - 1);
    if (action === "MOVE_RIGHT") this.cursorX = Math.min(this.cols - 2, this.cursorX + 1);
    if (action === "MOVE_UP") this.cursorY = Math.max(1, this.cursorY - 1);
    if (action === "MOVE_DOWN") this.cursorY = Math.min(this.rows - 3, this.cursorY + 1);

    if (action === "ACTION_PRIMARY") this.useTool();

    if (action === "ACTION_SECONDARY" || action === "ROTATE") {
      if (this.tool === "wall") this.tool = "water";
      else if (this.tool === "water") this.tool = "erase";
      else this.tool = "wall";
      this.ctx.audio.playRotate();
    }
  }

  public pause(): void { this.isPaused = true; }
  public resume(): void { this.isPaused = false; }
  public destroy(): void { this.ctx.particles.clear(); }
  public getScore(): number { return this.score; }
  public getLevel(): number { return this.level; }
  public getTelemetry() {
    return [
      { label: "LEVEL", value: `${this.level}/${this.maxLevel}`, accent: "cyan" as const },
      { label: "BASIN", value: `${this.targetFillCount}/${this.targetRequired}` },
      { label: "TOOL", value: this.tool.toUpperCase() },
    ];
  }

  public render(renderer: Renderer): void {
    const pr = renderer as PixelRenderer;
    pr.clear("#040714");

    const w = renderer.getWidth();
    const h = renderer.getHeight();

    const offX = 34;
    const offY = 66;
    const cs = 15;

    // 1. Fluid Container Grid
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const val = this.grid[r][c];
        const cx = offX + c * cs;
        const cy = offY + r * cs;

        if (val === WALL) {
          pr.drawPixelBlock(cx, cy, cs, "#334155", "#64748B", "#0F172A");
        } else if (val === WATER) {
          pr.drawRect(cx + 1, cy + 1, cs - 2, cs - 2, "#0284c7", true);
          pr.drawCircle(cx + cs / 2, cy + cs / 2, 3, "#38bdf8", true);
        } else if (val === TARGET) {
          const pulse = Math.sin(this.animTime * 6) * 2;
          pr.drawRect(cx, cy, cs, cs, "#166534", true);
          pr.drawCircle(cx + cs / 2, cy + cs / 2, 4 + pulse, "#22c55e", true);
        } else if (val === SOURCE) {
          pr.drawPixelBlock(cx, cy, cs, "#0284C7", "#38BDF8", "#0369A1");
        } else if (val === DRAIN) {
          pr.drawRect(cx + 1, cy + 4, cs - 2, cs - 6, "#1E293B", true);
          pr.drawLine(cx + 2, cy + 7, cx + cs - 2, cy + 7, "#EF4444", 1.5);
        } else {
          pr.drawRect(cx, cy, cs, cs, "rgba(255, 255, 255, 0.015)", false);
        }
      }
    }

    // 2. Particles
    this.ctx.particles.render(pr);

    // 3. Cursor Reticle
    const rx = offX + this.cursorX * cs;
    const ry = offY + this.cursorY * cs;
    pr.drawRect(rx - 2, ry - 2, cs + 4, cs + 4, "#ffd84d", false);

    // 4. Top HUD
    pr.drawRect(0, 0, w, 52, "#080e1c", true);
    pr.drawLine(0, 52, w, 52, "#1e293b", 1);
    pr.drawText(`SCORE: ${this.score}`, 20, 32, { size: 13, color: "#ffd84d", font: "monospace" });
    pr.drawText(`LEVEL ${this.level}/${this.maxLevel} • BASIN: ${this.targetFillCount}/${this.targetRequired}`, w / 2, 32, { size: 13, color: "#38bdf8", align: "center", font: "monospace" });

    // Fill Gauge
    const fillPct = Math.min(1, this.targetFillCount / this.targetRequired);
    pr.drawRect(w - 120, 24, 100, 8, "#1e293b", true);
    pr.drawRect(w - 120, 24, 100 * fillPct, 8, "#22c55e", true);

    // 5. Bottom Toolbar
    pr.drawRect(0, h - 50, w, 50, "#080e1c", true);
    pr.drawLine(0, h - 50, w, h - 50, "#1e293b", 1);
    pr.drawText(
      `TOOL: [${this.tool.toUpperCase()}]  •  [DRAG/SPACE] Build Funnel to Green Basin  •  [Z] Tool`,
      w / 2,
      h - 20,
      { size: 10.5, color: "#94a3b8", align: "center", font: "monospace" }
    );
  }
}
