import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { PixelRenderer } from "../../engine/rendering/PixelRenderer";
import type { GameAction, HudMetric } from "../../core/types/game";
import type { GridCoord } from "../../core/types/geometry";

type GemSpecial = "none" | "line_h" | "line_v" | "bomb";

interface GemCell {
  kind: number; // -1 = empty
  special: GemSpecial;
}

export class MatchThreeGame implements GameInstance {
  private ctx!: GameContext;
  private readonly cols = 8;
  private readonly rows = 8;
  private readonly gemColors = ["#FF3366", "#22C55E", "#00F0FF", "#FFB703", "#A855F7"];
  private readonly stageGoals = [3000, 7500, 14000];

  private grid: GemCell[][] = [];
  private cursor: GridCoord = { col: 3, row: 3 };
  private selectedCell: GridCoord | null = null;
  private dragStartCell: GridCoord | null = null;

  private level = 1;
  private readonly maxLevels = 3;
  private score = 0;
  private movesRemaining = 25;
  private combo = 0;
  private stageClearTimer = 0;

  private gameOver = false;
  private isWon = false;
  private campaignWon = false;
  private isPaused = false;
  private animTime = 0;

  public init(ctx: GameContext): void {
    this.ctx = ctx;
    this.reset();
  }

  public reset(seed?: number): void {
    if (seed !== undefined) this.ctx.random.reset(seed);
    this.ctx.particles.clear();
    this.cursor = { col: 3, row: 3 };
    this.selectedCell = null;
    this.dragStartCell = null;
    this.level = 1;
    this.score = 0;
    this.movesRemaining = 25;
    this.combo = 0;
    this.stageClearTimer = 0;
    this.gameOver = false;
    this.isWon = false;
    this.campaignWon = false;
    this.isPaused = false;
    this.initBoard();
  }

  private randomKind(): number {
    return Math.floor(this.ctx.random.next() * this.gemColors.length);
  }

  private initBoard(): void {
    do {
      this.grid = Array.from({ length: this.rows }, () =>
        Array.from({ length: this.cols }, () => ({ kind: this.randomKind(), special: "none" as GemSpecial }))
      );
    } while (this.findMatchRuns().length > 0 || !this.hasValidMove());
  }

  private findMatchRuns(): { cells: GridCoord[]; len: number; horiz: boolean }[] {
    const runs: { cells: GridCoord[]; len: number; horiz: boolean }[] = [];

    for (let r = 0; r < this.rows; r++) {
      let len = 1;
      for (let c = 1; c <= this.cols; c++) {
        if (c < this.cols && this.grid[r][c].kind !== -1 && this.grid[r][c].kind === this.grid[r][c - 1].kind) {
          len++;
        } else {
          if (len >= 3) {
            const cells: GridCoord[] = [];
            for (let k = 0; k < len; k++) cells.push({ row: r, col: c - 1 - k });
            runs.push({ cells, len, horiz: true });
          }
          len = 1;
        }
      }
    }

    for (let c = 0; c < this.cols; c++) {
      let len = 1;
      for (let r = 1; r <= this.rows; r++) {
        if (r < this.rows && this.grid[r][c].kind !== -1 && this.grid[r][c].kind === this.grid[r - 1][c].kind) {
          len++;
        } else {
          if (len >= 3) {
            const cells: GridCoord[] = [];
            for (let k = 0; k < len; k++) cells.push({ row: r - 1 - k, col: c });
            runs.push({ cells, len, horiz: false });
          }
          len = 1;
        }
      }
    }

    return runs;
  }

  private hasValidMove(): boolean {
    const swap = (r1: number, c1: number, r2: number, c2: number) => {
      const t = this.grid[r1][c1];
      this.grid[r1][c1] = this.grid[r2][c2];
      this.grid[r2][c2] = t;
    };
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (c + 1 < this.cols) {
          swap(r, c, r, c + 1);
          const ok = this.findMatchRuns().length > 0;
          swap(r, c, r, c + 1);
          if (ok) return true;
        }
        if (r + 1 < this.rows) {
          swap(r, c, r + 1, c);
          const ok = this.findMatchRuns().length > 0;
          swap(r, c, r + 1, c);
          if (ok) return true;
        }
      }
    }
    return false;
  }

  private ensurePlayableBoard(): void {
    if (!this.hasValidMove()) {
      this.initBoard();
      this.ctx.particles.emitText("RESHUFFLED!", 300, 350, "#00F0FF", 18);
    }
  }

  private trySwap(c1: GridCoord, c2: GridCoord): void {
    if (Math.abs(c1.col - c2.col) + Math.abs(c1.row - c2.row) !== 1) {
      this.selectedCell = null;
      return;
    }

    const temp = this.grid[c1.row][c1.col];
    this.grid[c1.row][c1.col] = this.grid[c2.row][c2.col];
    this.grid[c2.row][c2.col] = temp;

    if (this.findMatchRuns().length > 0) {
      this.movesRemaining--;
      this.combo = 1;
      this.ctx.audio.playRotate();
      this.resolveCascades(c2);
    } else {
      this.grid[c2.row][c2.col] = this.grid[c1.row][c1.col];
      this.grid[c1.row][c1.col] = temp;
      this.ctx.audio.playHit();
    }
    this.selectedCell = null;
  }

  private resolveCascades(origin?: GridCoord): void {
    let runs = this.findMatchRuns();
    while (runs.length > 0) {
      const clearSet = new Set<string>();
      const spawnSpecials: { row: number; col: number; kind: number; special: GemSpecial }[] = [];

      const queueClear = (r: number, c: number) => {
        if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) return;
        const key = `${r},${c}`;
        if (clearSet.has(key)) return;
        clearSet.add(key);

        const sp = this.grid[r][c].special;
        if (sp === "line_h") {
          for (let cc = 0; cc < this.cols; cc++) queueClear(r, cc);
        } else if (sp === "line_v") {
          for (let rr = 0; rr < this.rows; rr++) queueClear(rr, c);
        } else if (sp === "bomb") {
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) queueClear(r + dr, c + dc);
          }
        }
      };

      for (const run of runs) {
        if (run.len >= 4) {
          const anchor = origin && run.cells.some((x) => x.row === origin.row && x.col === origin.col) ? origin : run.cells[0];
          const k = this.grid[anchor.row][anchor.col].kind;
          if (k !== -1) {
            spawnSpecials.push({
              row: anchor.row,
              col: anchor.col,
              kind: k,
              special: run.len >= 5 ? "bomb" : run.horiz ? "line_v" : "line_h",
            });
          }
        }
        for (const cell of run.cells) queueClear(cell.row, cell.col);
      }

      for (const key of clearSet) {
        const [r, c] = key.split(",").map(Number);
        const val = this.grid[r][c].kind;
        if (val !== -1) {
          this.ctx.particles.emitBurst(44 + c * 64 + 32, 90 + r * 64 + 32, 6, [this.gemColors[val], "#FFFFFF"], 40, 120);
          this.grid[r][c] = { kind: -1, special: "none" };
        }
      }

      for (const sp of spawnSpecials) {
        this.grid[sp.row][sp.col] = { kind: sp.kind, special: sp.special };
      }

      this.score += clearSet.size * 100 * this.combo;
      this.ctx.audio.playCoin();
      this.combo++;

      for (let c = 0; c < this.cols; c++) {
        let emptyRow = this.rows - 1;
        for (let r = this.rows - 1; r >= 0; r--) {
          if (this.grid[r][c].kind !== -1) {
            if (emptyRow !== r) {
              this.grid[emptyRow][c] = this.grid[r][c];
              this.grid[r][c] = { kind: -1, special: "none" };
            }
            emptyRow--;
          }
        }
        for (let r = emptyRow; r >= 0; r--) {
          this.grid[r][c] = { kind: this.randomKind(), special: "none" };
        }
      }

      runs = this.findMatchRuns();
    }

    const goal = this.stageGoals[this.level - 1];
    if (this.score >= goal) {
      this.isWon = true;
      this.ctx.audio.playVictory();
      if (this.level >= this.maxLevels) {
        this.campaignWon = true;
        this.ctx.session.endSession("won");
      } else {
        this.stageClearTimer = 0;
      }
    } else if (this.movesRemaining <= 0) {
      this.gameOver = true;
      this.ctx.audio.playGameOver();
      this.ctx.session.endSession("lost");
    } else {
      this.ensurePlayableBoard();
    }
  }

  public update(dt: number): void {
    this.ctx.particles.update(dt);
    if (this.isPaused) return;
    this.animTime += dt;

    if (this.isWon && !this.campaignWon) {
      this.stageClearTimer += dt;
      if (this.stageClearTimer >= 1.6) {
        this.level++;
        this.isWon = false;
        this.movesRemaining = 25;
        this.selectedCell = null;
        this.initBoard();
      }
      return;
    }

    if (this.isWon || this.gameOver) return;

    const ptr = this.ctx.input.getPointer();
    const cellSize = 64;
    const offX = 44;
    const offY = 90;
    const col = Math.floor((ptr.x - offX) / cellSize);
    const row = Math.floor((ptr.y - offY) / cellSize);
    const insideBoard = col >= 0 && col < this.cols && row >= 0 && row < this.rows;

    if (ptr.justPressed && insideBoard) {
      this.cursor = { col, row };
      this.dragStartCell = { col, row };
      if (!this.selectedCell) {
        this.selectedCell = { col, row };
        this.ctx.audio.playMove();
      } else if (this.selectedCell.col === col && this.selectedCell.row === row) {
        this.selectedCell = null;
      } else if (Math.abs(this.selectedCell.col - col) + Math.abs(this.selectedCell.row - row) === 1) {
        this.trySwap(this.selectedCell, { col, row });
      } else {
        this.selectedCell = { col, row };
      }
    } else if (ptr.isDown && this.dragStartCell && insideBoard) {
      if (Math.abs(this.dragStartCell.col - col) + Math.abs(this.dragStartCell.row - row) === 1) {
        this.trySwap(this.dragStartCell, { col, row });
        this.dragStartCell = null;
      }
    } else if (ptr.justReleased) {
      this.dragStartCell = null;
    }
  }

  public handleInput(action: GameAction, isPressed: boolean): void {
    if (!isPressed || this.isPaused) return;
    if (action === "RESTART") {
      this.reset();
      return;
    }
    if (this.gameOver || this.isWon) return;

    switch (action) {
      case "MOVE_LEFT": this.cursor.col = Math.max(0, this.cursor.col - 1); break;
      case "MOVE_RIGHT": this.cursor.col = Math.min(this.cols - 1, this.cursor.col + 1); break;
      case "MOVE_UP": this.cursor.row = Math.max(0, this.cursor.row - 1); break;
      case "MOVE_DOWN": this.cursor.row = Math.min(this.rows - 1, this.cursor.row + 1); break;
      case "ACTION_PRIMARY":
      case "ROTATE":
      case "CONFIRM":
        if (!this.selectedCell) {
          this.selectedCell = { ...this.cursor };
          this.ctx.audio.playMove();
        } else {
          this.trySwap(this.selectedCell, this.cursor);
        }
        break;
    }
  }

  public pause(): void { this.isPaused = true; }
  public resume(): void { this.isPaused = false; }
  public destroy(): void { this.ctx.particles.clear(); }
  public getScore(): number { return this.score; }
  public getLevel(): number { return this.level; }

  public getTelemetry(): HudMetric[] {
    return [
      { label: "BOARD", value: `${this.level}/${this.maxLevels}`, accent: "cyan" },
      { label: "MOVES", value: this.movesRemaining, accent: "yellow" },
      { label: "GOAL", value: this.stageGoals[this.level - 1], accent: "green" },
    ];
  }

  public render(renderer: Renderer): void {
    const pr = renderer as PixelRenderer;
    pr.clear("#040714");

    const w = renderer.getWidth();
    const h = renderer.getHeight();
    const cellSize = 64;
    const boardWidth = this.cols * cellSize;
    const offX = Math.floor((w - boardWidth) / 2);
    const offY = 90;
    const targetScore = this.stageGoals[this.level - 1];

    pr.drawRect(offX - 10, offY - 10, boardWidth + 20, boardWidth + 20, "#1e293b", true);
    pr.drawRect(offX - 6, offY - 6, boardWidth + 12, boardWidth + 12, "#334155", false);

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const cell = this.grid[r][c];
        const cx = offX + c * cellSize;
        const cy = offY + r * cellSize;
        const midX = cx + cellSize / 2;
        const midY = cy + cellSize / 2;

        pr.drawRect(cx, cy, cellSize, cellSize, (r + c) % 2 === 0 ? "#0c1527" : "#09101e", true);
        if (cell.kind !== -1) {
          const col = this.gemColors[cell.kind];
          if (cell.kind === 0 || cell.kind === 2 || cell.kind === 4) {
            pr.drawPixelBlock(midX - 16, midY - 16, 32, col, "#FFFFFF", "#0F172A");
          } else {
            pr.drawCircle(midX, midY, 18, col, true);
            pr.drawCircle(midX - 4, midY - 4, 5, "#FFFFFF", true);
          }

          if (cell.special === "line_h") pr.drawRect(cx + 8, midY - 3, cellSize - 16, 6, "#FFFFFF", true);
          else if (cell.special === "line_v") pr.drawRect(midX - 3, cy + 8, 6, cellSize - 16, "#FFFFFF", true);
          else if (cell.special === "bomb") pr.drawCircle(midX, midY, 8, "#FFFFFF", false);
        }
      }
    }

    if (this.selectedCell) {
      const sx = offX + this.selectedCell.col * cellSize;
      const sy = offY + this.selectedCell.row * cellSize;
      pr.drawRect(sx + 2, sy + 2, cellSize - 4, cellSize - 4, "#00F0FF", false);
    }
    pr.drawRect(offX + this.cursor.col * cellSize + 2, offY + this.cursor.row * cellSize + 2, cellSize - 4, cellSize - 4, "#ffd84d", false);

    this.ctx.particles.render(pr);

    pr.drawRect(0, 0, w, 52, "#080e1c", true);
    pr.drawText(`BOARD ${this.level}/${this.maxLevels} • MOVES: ${this.movesRemaining}`, 20, 32, { size: 12, color: "#ffd84d", font: "monospace" });
    pr.drawText(`SCORE: ${this.score}/${targetScore}`, w - 20, 32, { size: 12, color: "#38bdf8", align: "right", font: "monospace" });

    pr.drawRect(0, h - 42, w, 42, "#080e1c", true);
    pr.drawText("[DRAG/CLICK OR ARROWS+SPACE: SWAP  •  4+ MATCH: SPECIAL GEM  •  R: RESET]", w / 2, h - 18, {
      size: 10, color: "#94a3b8", align: "center", font: "monospace",
    });

    if (this.isWon) {
      pr.drawRect(0, h / 2 - 45, w, 90, "rgba(8,14,28,0.95)", true);
      pr.drawRect(0, h / 2 - 45, w, 90, "#22c55e", false);
      pr.drawText(this.campaignWon ? "ALL CRYSTAL BOARDS CLEARED!" : `BOARD ${this.level} CLEARED!`, w / 2, h / 2 - 10, { size: 20, color: "#22c55e", align: "center", font: "monospace" });
      pr.drawText(this.campaignWon ? "PRESS [R] TO PLAY AGAIN" : "LOADING NEXT STAGE...", w / 2, h / 2 + 18, { size: 12, color: "#cbd5e1", align: "center", font: "monospace" });
    } else if (this.gameOver) {
      pr.drawRect(0, h / 2 - 45, w, 90, "rgba(8,14,28,0.95)", true);
      pr.drawRect(0, h / 2 - 45, w, 90, "#ef4444", false);
      pr.drawText("OUT OF MOVES — GAME OVER", w / 2, h / 2 - 10, { size: 20, color: "#ef4444", align: "center", font: "monospace" });
      pr.drawText("PRESS [R] TO TRY AGAIN", w / 2, h / 2 + 18, { size: 12, color: "#cbd5e1", align: "center", font: "monospace" });
    }
  }
}
