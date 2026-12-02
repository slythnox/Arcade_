import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { PixelRenderer } from "../../engine/rendering/PixelRenderer";
import type { GameAction, HudMetric } from "../../core/types/game";
import type { GridCoord } from "../../core/types/geometry";

export class SudokuGame implements GameInstance {
  private ctx!: GameContext;
  private readonly size = 9;
  private solution: number[][] = [];
  private initialGrid: number[][] = [];
  private playerGrid: number[][] = [];
  private pencilMarks: Set<number>[][] = [];
  private cursor: GridCoord = { col: 0, row: 0 };

  private selectedDigit = 1;
  private notesMode = false;
  private mistakes = 0;
  private readonly maxMistakes = 5;
  private score = 0;
  private filledCount = 0;
  private totalEmptyCells = 0;

  private gameOver = false;
  private isWon = false;
  private isPaused = false;
  private wrongFlashTimer = 0;
  private time = 0;

  public init(ctx: GameContext): void {
    this.ctx = ctx;
    this.reset();
  }

  public reset(seed?: number): void {
    if (seed !== undefined) this.ctx.random.reset(seed);
    this.ctx.particles.clear();
    this.selectedDigit = 1;
    this.notesMode = false;
    this.mistakes = 0;
    this.score = 0;
    this.time = 0;
    this.wrongFlashTimer = 0;
    this.gameOver = false;
    this.isWon = false;
    this.isPaused = false;

    this.generatePermutedBoard();
  }

  private generatePermutedBoard(): void {
    const base = [
      [5, 3, 4, 6, 7, 8, 9, 1, 2],
      [6, 7, 2, 1, 9, 5, 3, 4, 8],
      [1, 9, 8, 3, 4, 2, 5, 6, 7],
      [8, 5, 9, 7, 6, 1, 4, 2, 3],
      [4, 2, 6, 8, 5, 3, 7, 9, 1],
      [7, 1, 3, 9, 2, 4, 8, 5, 6],
      [9, 6, 1, 5, 3, 7, 2, 8, 4],
      [2, 8, 7, 4, 1, 9, 6, 3, 5],
      [3, 4, 5, 2, 8, 6, 1, 7, 9],
    ];

    // 1. Digit relabeling bijection
    const digits = this.ctx.random.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    let grid = base.map((row) => row.map((v) => digits[v - 1]));

    // 2. Band permutation + within-band row shuffles
    const bandOrder = this.ctx.random.shuffle([0, 1, 2]);
    const rowOrder: number[] = [];
    for (const b of bandOrder) {
      const inner = this.ctx.random.shuffle([0, 1, 2]);
      for (const r of inner) rowOrder.push(b * 3 + r);
    }
    grid = rowOrder.map((r) => [...grid[r]]);

    // 3. Stack permutation + within-stack col shuffles
    const stackOrder = this.ctx.random.shuffle([0, 1, 2]);
    const colOrder: number[] = [];
    for (const s of stackOrder) {
      const inner = this.ctx.random.shuffle([0, 1, 2]);
      for (const c of inner) colOrder.push(s * 3 + c);
    }
    grid = grid.map((row) => colOrder.map((c) => row[c]));

    this.solution = grid.map((r) => [...r]);
    this.initialGrid = grid.map((r) => [...r]);
    this.playerGrid = grid.map((r) => [...r]);
    this.pencilMarks = Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => new Set<number>()));

    const allCells = this.ctx.random.shuffle(Array.from({ length: 81 }, (_, i) => i));
    this.totalEmptyCells = 34;
    this.filledCount = 0;

    for (let i = 0; i < this.totalEmptyCells; i++) {
      const idx = allCells[i];
      const r = Math.floor(idx / 9);
      const c = idx % 9;
      this.initialGrid[r][c] = 0;
      this.playerGrid[r][c] = 0;
    }

    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (this.initialGrid[r][c] === 0) {
          this.cursor = { row: r, col: c };
          return;
        }
      }
    }
  }

  public placeDigit(digit: number): void {
    if (this.gameOver || this.isWon || this.isPaused) return;
    const { row, col } = this.cursor;
    if (this.initialGrid[row][col] !== 0) return;

    if (digit === 0) {
      if (this.playerGrid[row][col] === 0) {
        this.pencilMarks[row][col].clear();
      }
      return;
    }

    if (this.notesMode) {
      if (this.playerGrid[row][col] === 0) {
        if (this.pencilMarks[row][col].has(digit)) this.pencilMarks[row][col].delete(digit);
        else this.pencilMarks[row][col].add(digit);
        this.ctx.audio?.playMove?.();
      }
      return;
    }

    if (this.playerGrid[row][col] === this.solution[row][col]) return;

    const cellSize = 52;
    const offX = Math.floor((600 - 9 * cellSize) / 2);
    const offY = 72;
    const cx = offX + col * cellSize + cellSize / 2;
    const cy = offY + row * cellSize + cellSize / 2;

    if (digit === this.solution[row][col]) {
      this.playerGrid[row][col] = digit;
      this.pencilMarks[row][col].clear();
      this.filledCount++;
      this.score += 150;
      this.ctx.audio?.playPowerUp?.();
      this.ctx.particles.emitBurst(cx, cy, 18, ["#34D399", "#FFFFFF", "#38BDF8"], 60, 200);
      this.advanceToNextEmptyCell();
      this.checkWin();
    } else {
      this.mistakes++;
      this.wrongFlashTimer = 0.35;
      this.ctx.audio?.playExplosion?.();
      this.ctx.particles.emitBurst(cx, cy, 14, ["#EF4444", "#F87171"], 40, 150);
      this.ctx.particles.emitText("CONFLICT!", cx, cy - 16, "#EF4444", 13);

      if (this.mistakes >= this.maxMistakes) {
        this.gameOver = true;
        this.ctx.audio?.playGameOver?.();
        this.ctx.session.endSession("lost");
      }
    }
  }

  private advanceToNextEmptyCell(): void {
    let r = this.cursor.row;
    let c = this.cursor.col;
    for (let i = 0; i < 81; i++) {
      c++;
      if (c >= 9) {
        c = 0;
        r = (r + 1) % 9;
      }
      if (this.playerGrid[r][c] === 0) {
        this.cursor = { row: r, col: c };
        return;
      }
    }
  }

  private checkWin(): void {
    const isComplete = this.playerGrid.every((row, r) => row.every((val, c) => val === this.solution[r][c]));
    if (isComplete && !this.isWon) {
      this.isWon = true;
      const timeBonus = Math.max(250, 2500 - Math.floor(this.time * 5));
      this.score += timeBonus;
      this.ctx.audio?.playVictory?.();
      this.ctx.particles.emitBurst(300, 320, 50, ["#FBBF24", "#38BDF8", "#34D399", "#FFFFFF"], 100, 300);
      this.ctx.session.endSession("won");
    }
  }

  public update(dt: number): void {
    this.ctx.particles.update(dt);
    if (this.isPaused) return;
    if (this.wrongFlashTimer > 0) this.wrongFlashTimer = Math.max(0, this.wrongFlashTimer - dt);
    if (!this.gameOver && !this.isWon) {
      this.time += dt;
    } else {
      return;
    }

    const ptr = this.ctx.input.getPointer();
    if (ptr.justPressed && ptr.isInside) {
      const cellSize = 52;
      const boardWidth = 9 * cellSize;
      const offX = Math.floor((600 - boardWidth) / 2);
      const offY = 72;

      // 1. Check 9x9 Grid click
      if (ptr.x >= offX && ptr.x <= offX + boardWidth && ptr.y >= offY && ptr.y <= offY + boardWidth) {
        const col = Math.floor((ptr.x - offX) / cellSize);
        const row = Math.floor((ptr.y - offY) / cellSize);
        if (row >= 0 && row < 9 && col >= 0 && col < 9) {
          this.cursor = { row, col };
          this.ctx.audio?.playMove?.();
          return;
        }
      }

      // 2. Check 1..9 Digit Keypad (y: 560..608)
      const padStartX = 48;
      const keyW = 48;
      const gap = 9;
      if (ptr.y >= 560 && ptr.y <= 608) {
        for (let d = 1; d <= 9; d++) {
          const kx = padStartX + (d - 1) * (keyW + gap);
          if (ptr.x >= kx && ptr.x <= kx + keyW) {
            this.selectedDigit = d;
            this.placeDigit(d);
            return;
          }
        }
      }

      // 3. Check NOTES / CLEAR toggles (y: 620..656)
      if (ptr.y >= 620 && ptr.y <= 656) {
        if (ptr.x >= 120 && ptr.x <= 280) {
          this.notesMode = !this.notesMode;
          this.ctx.audio?.playMove?.();
        } else if (ptr.x >= 320 && ptr.x <= 480) {
          this.placeDigit(0);
          this.ctx.audio?.playMove?.();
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
    if (this.gameOver || this.isWon) return;

    switch (action) {
      case "MOVE_UP":
        this.cursor.row = (this.cursor.row + 8) % 9;
        this.ctx.audio?.playMove?.();
        break;
      case "MOVE_DOWN":
        this.cursor.row = (this.cursor.row + 1) % 9;
        this.ctx.audio?.playMove?.();
        break;
      case "MOVE_LEFT":
        this.cursor.col = (this.cursor.col + 8) % 9;
        this.ctx.audio?.playMove?.();
        break;
      case "MOVE_RIGHT":
        this.cursor.col = (this.cursor.col + 1) % 9;
        this.ctx.audio?.playMove?.();
        break;
      case "ROTATE":
        this.selectedDigit = (this.selectedDigit % 9) + 1;
        this.ctx.audio?.playMove?.();
        break;
      case "ACTION_SECONDARY":
        this.notesMode = !this.notesMode;
        this.ctx.audio?.playMove?.();
        break;
      case "ACTION_PRIMARY":
      case "CONFIRM":
        this.placeDigit(this.selectedDigit);
        break;
    }
  }

  public pause(): void { this.isPaused = true; }
  public resume(): void { this.isPaused = false; }
  public destroy(): void { this.ctx.particles.clear(); }
  public getScore(): number { return this.score; }
  public getLevel(): number { return 1; }

  public getTelemetry(): HudMetric[] {
    return [
      { label: "FILLED", value: `${this.filledCount}/${this.totalEmptyCells}`, accent: "cyan" },
      { label: "ERRORS", value: `${this.mistakes}/${this.maxMistakes}`, accent: this.mistakes > 2 ? "pink" : "yellow" },
      { label: "MODE", value: this.notesMode ? "NOTES" : `DIG ${this.selectedDigit}`, accent: "green" },
    ];
  }

  public render(renderer: Renderer): void {
    const pr = renderer as PixelRenderer;
    const w = renderer.getWidth();
    const h = renderer.getHeight();

    pr.clear("#060B19");
    pr.drawGrid(10, 12, 60, "rgba(56, 189, 248, 0.04)", 0, 0);

    pr.drawRect(14, 12, w - 28, 44, "rgba(15, 23, 42, 0.94)", true);
    pr.drawRect(14, 12, w - 28, 44, "#38BDF8", false);
    pr.drawText(`SUDOKU • FILLED ${this.filledCount}/${this.totalEmptyCells}`, 26, 39, { size: 13, color: "#FFD84D", font: "monospace" });
    pr.drawText(`MISTAKES: ${this.mistakes}/${this.maxMistakes}`, w - 26, 39, {
      size: 13, color: this.mistakes >= 3 ? "#EF4444" : "#94A3B8", align: "right", font: "monospace",
    });

    const cellSize = 52;
    const boardWidth = 9 * cellSize;
    const offX = Math.floor((w - boardWidth) / 2);
    const offY = 72;

    pr.drawRect(offX - 4, offY - 4, boardWidth + 8, boardWidth + 8, "#1E293B", true);

    const activeVal = this.playerGrid[this.cursor.row][this.cursor.col];
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const cx = offX + c * cellSize;
        const cy = offY + r * cellSize;
        const val = this.playerGrid[r][c];
        const isFixed = this.initialGrid[r][c] !== 0;
        const isCursor = r === this.cursor.row && c === this.cursor.col;
        const sameBox =
          Math.floor(r / 3) === Math.floor(this.cursor.row / 3) && Math.floor(c / 3) === Math.floor(this.cursor.col / 3);
        const sameNum = activeVal !== 0 && val === activeVal;

        let bg = "#0F172A";
        if (isCursor) bg = this.wrongFlashTimer > 0 ? "#7F1D1D" : "#1D4ED8";
        else if (sameNum) bg = "#1E3A8A";
        else if (r === this.cursor.row || c === this.cursor.col || sameBox) bg = "#16223C";

        pr.drawRect(cx, cy, cellSize, cellSize, bg, true);
        pr.drawRect(cx, cy, cellSize, cellSize, "#1E293B", false);

        if (val !== 0) {
          pr.drawText(val.toString(), cx + cellSize / 2, cy + cellSize / 2 + 8, {
            size: 22,
            color: isFixed ? "#E2E8F0" : "#34D399",
            align: "center",
            font: "monospace",
          });
        } else {
          const marks = this.pencilMarks[r][c];
          if (marks.size > 0) {
            for (const m of marks) {
              const mr = Math.floor((m - 1) / 3);
              const mc = (m - 1) % 3;
              pr.drawText(m.toString(), cx + 10 + mc * 16, cy + 16 + mr * 15, {
                size: 10, color: "#94A3B8", align: "center", font: "monospace",
              });
            }
          }
        }
      }
    }

    // 3x3 Bold Box Dividers
    for (let i = 0; i <= 3; i++) {
      const p = i * 3 * cellSize;
      pr.drawRect(offX + p - 1, offY, 3, boardWidth, "#38BDF8", true);
      pr.drawRect(offX, offY + p - 1, boardWidth, 3, "#38BDF8", true);
    }

    // 1..9 Digit Pad
    const padStartX = 48;
    const keyW = 48;
    const gap = 9;
    for (let d = 1; d <= 9; d++) {
      const kx = padStartX + (d - 1) * (keyW + gap);
      const isSel = this.selectedDigit === d;
      pr.drawRect(kx, 560, keyW, 46, isSel ? "#0EA5E9" : "#1E293B", true);
      pr.drawRect(kx, 560, keyW, 46, isSel ? "#FFFFFF" : "#334155", false);
      pr.drawText(d.toString(), kx + keyW / 2, 591, { size: 22, color: "#FFFFFF", align: "center", font: "monospace" });
    }

    // NOTES / CLEAR Buttons
    pr.drawRect(120, 620, 160, 34, this.notesMode ? "#F59E0B" : "#1E293B", true);
    pr.drawText(this.notesMode ? "NOTES: ON [X]" : "NOTES: OFF [X]", 200, 642, {
      size: 12, color: this.notesMode ? "#0F172A" : "#CBD5E1", align: "center", font: "monospace",
    });
    pr.drawRect(320, 620, 160, 34, "#1E293B", true);
    pr.drawText("CLEAR NOTES", 400, 642, { size: 12, color: "#CBD5E1", align: "center", font: "monospace" });

    pr.drawText("[Q: CYCLE 1-9  •  SPACE/CLICK: PLACE DIGIT  •  X: NOTES  •  R: NEW]", w / 2, h - 12, {
      size: 9, color: "#64748B", align: "center", font: "monospace",
    });

    this.ctx.particles.render(pr);

    if (this.gameOver || this.isWon) {
      pr.drawRect(0, h / 2 - 48, w, 96, "rgba(8, 14, 28, 0.95)", true);
      pr.drawRect(0, h / 2 - 48, w, 96, this.isWon ? "#22C55E" : "#EF4444", false);
      pr.drawText(this.isWon ? "SUDOKU SOLVED!" : "TOO MANY CONFLICTS!", w / 2, h / 2 - 10, {
        size: 24, color: this.isWon ? "#22C55E" : "#EF4444", align: "center", font: "monospace",
      });
      pr.drawText("PRESS [R] FOR NEW PUZZLE", w / 2, h / 2 + 20, { size: 12, color: "#CBD5E1", align: "center", font: "monospace" });
    }
  }
}
