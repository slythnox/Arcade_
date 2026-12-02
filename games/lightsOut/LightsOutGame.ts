import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { PixelRenderer } from "../../engine/rendering/PixelRenderer";
import type { GameAction, HudMetric } from "../../core/types/game";
import type { GridCoord } from "../../core/types/geometry";

interface StageConfig {
  size: number;
  modulus: number; // 2 = classic XOR, 3 = RGB cycle
  wrap: boolean;
  clicks: number;
  par: number;
  label: string;
  lockedCells: [number, number][];
}

const STAGES: StageConfig[] = [
  { size: 5, modulus: 2, wrap: false, clicks: 6, par: 8, label: "STANDARD 5x5", lockedCells: [] },
  { size: 5, modulus: 2, wrap: true, clicks: 7, par: 10, label: "TOROIDAL WRAP", lockedCells: [] },
  { size: 6, modulus: 2, wrap: false, clicks: 9, par: 12, label: "PILLAR LOCK 6x6", lockedCells: [[2, 2], [2, 3], [3, 2], [3, 3]] },
  { size: 5, modulus: 3, wrap: false, clicks: 8, par: 14, label: "TRI-STATE RGB", lockedCells: [] },
  { size: 6, modulus: 2, wrap: true, clicks: 11, par: 15, label: "MASTER TORUS 6x6", lockedCells: [] },
];

export class LightsOutGame implements GameInstance {
  private ctx!: GameContext;
  private stageIdx = 0;
  private size = 5;
  private grid: number[][] = [];
  private locked: boolean[][] = [];
  private cursor: GridCoord = { col: 2, row: 2 };
  private moves = 0;
  private score = 0;
  private isWon = false;
  private campaignWon = false;
  private stageAdvanceTimer = 0;
  private isPaused = false;
  private animTime = 0;

  public init(ctx: GameContext): void {
    this.ctx = ctx;
    this.reset();
  }

  public reset(seed?: number): void {
    if (seed !== undefined) this.ctx.random.reset(seed);
    this.ctx.particles.clear();
    this.stageIdx = 0;
    this.score = 0;
    this.campaignWon = false;
    this.isPaused = false;
    this.animTime = 0;
    this.loadStage(0);
  }

  private getStage(): StageConfig {
    return STAGES[this.stageIdx];
  }

  private loadStage(idx: number): void {
    this.stageIdx = idx;
    const cfg = this.getStage();
    this.size = cfg.size;
    this.moves = 0;
    this.isWon = false;
    this.stageAdvanceTimer = 0;
    this.cursor = { col: Math.floor(this.size / 2), row: Math.floor(this.size / 2) };

    this.grid = Array.from({ length: this.size }, () => Array(this.size).fill(0));
    this.locked = Array.from({ length: this.size }, () => Array(this.size).fill(false));
    for (const [lr, lc] of cfg.lockedCells) {
      this.locked[lr][lc] = true;
    }

    // Select distinct non-locked coordinates so scramble clicks never trivially cancel to all-off
    const candidates: GridCoord[] = [];
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) {
        if (!this.locked[r][c]) candidates.push({ row: r, col: c });
      }
    }
    const shuffled = this.ctx.random.shuffle(candidates);
    const clicks = Math.min(cfg.clicks, shuffled.length);
    for (let i = 0; i < clicks; i++) {
      const steps = cfg.modulus === 3 ? (1 + (i % 2)) : 1;
      for (let s = 0; s < steps; s++) {
        this.applyToggle(shuffled[i].row, shuffled[i].col, false);
      }
    }

    // Guarantee non-trivial non-solved initial board
    if (this.countLit() === 0 && candidates.length > 0) {
      this.applyToggle(candidates[0].row, candidates[0].col, false);
    }
  }

  private countLit(): number {
    let total = 0;
    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) {
        if (this.grid[r][c] > 0) total++;
      }
    }
    return total;
  }

  private applyToggle(row: number, col: number, interactive: boolean): void {
    if (this.locked[row]?.[col]) return;
    const cfg = this.getStage();
    const offsets = [
      [0, 0],
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];

    for (const [dr, dc] of offsets) {
      let nr = row + dr;
      let nc = col + dc;
      if (cfg.wrap) {
        nr = (nr + this.size) % this.size;
        nc = (nc + this.size) % this.size;
      }
      if (nr >= 0 && nr < this.size && nc >= 0 && nc < this.size && !this.locked[nr][nc]) {
        this.grid[nr][nc] = (this.grid[nr][nc] + 1) % cfg.modulus;
      }
    }

    if (interactive) {
      this.moves++;
      this.ctx.audio?.playRotate?.();
      this.ctx.particles.emitBurst(300, 360, 10, ["#FFD84D", "#FFFFFF"], 40, 120);
      this.checkWin();
    }
  }

  private checkWin(): void {
    if (this.countLit() === 0 && !this.isWon) {
      this.isWon = true;
      const cfg = this.getStage();
      const stageBonus = Math.max(400, 1600 - Math.max(0, this.moves - cfg.par) * 120);
      this.score += stageBonus;
      this.ctx.audio?.playVictory?.();
      this.ctx.particles.emitBurst(300, 350, 42, ["#FFD84D", "#38BDF8", "#FFFFFF"], 80, 260);

      if (this.stageIdx >= STAGES.length - 1) {
        this.campaignWon = true;
        this.score += 2000;
        this.ctx.session.endSession("won");
      } else {
        this.stageAdvanceTimer = 0;
      }
    }
  }

  public update(dt: number): void {
    this.ctx.particles.update(dt);
    if (this.isPaused) return;
    this.animTime += dt;

    if (this.isWon && !this.campaignWon) {
      this.stageAdvanceTimer += dt;
      if (this.stageAdvanceTimer >= 1.5) {
        this.loadStage(this.stageIdx + 1);
      }
      return;
    }

    if (this.isWon) return;

    const ptr = this.ctx.input.getPointer();
    if (ptr.justPressed && ptr.isInside) {
      const gap = 10;
      const cellSize = Math.floor((460 - (this.size - 1) * gap) / this.size);
      const boardW = this.size * cellSize + (this.size - 1) * gap;
      const offX = Math.floor((600 - boardW) / 2);
      const offY = Math.floor((700 - boardW) / 2) + 20;

      for (let r = 0; r < this.size; r++) {
        for (let c = 0; c < this.size; c++) {
          const cx = offX + c * (cellSize + gap);
          const cy = offY + r * (cellSize + gap);
          if (ptr.x >= cx && ptr.x <= cx + cellSize && ptr.y >= cy && ptr.y <= cy + cellSize) {
            this.cursor = { row: r, col: c };
            this.applyToggle(r, c, true);
            return;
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

    switch (action) {
      case "MOVE_UP":
        this.cursor.row = Math.max(0, this.cursor.row - 1);
        this.ctx.audio?.playMove?.();
        break;
      case "MOVE_DOWN":
        this.cursor.row = Math.min(this.size - 1, this.cursor.row + 1);
        this.ctx.audio?.playMove?.();
        break;
      case "MOVE_LEFT":
        this.cursor.col = Math.max(0, this.cursor.col - 1);
        this.ctx.audio?.playMove?.();
        break;
      case "MOVE_RIGHT":
        this.cursor.col = Math.min(this.size - 1, this.cursor.col + 1);
        this.ctx.audio?.playMove?.();
        break;
      case "ACTION_PRIMARY":
      case "ROTATE":
      case "CONFIRM":
        this.applyToggle(this.cursor.row, this.cursor.col, true);
        break;
    }
  }

  public pause(): void { this.isPaused = true; }
  public resume(): void { this.isPaused = false; }
  public destroy(): void { this.ctx.particles.clear(); }
  public getScore(): number { return this.score; }
  public getLevel(): number { return this.stageIdx + 1; }

  public getTelemetry(): HudMetric[] {
    const cfg = this.getStage();
    return [
      { label: "STAGE", value: `${this.stageIdx + 1}/${STAGES.length}`, accent: "cyan" },
      { label: "LIT", value: this.countLit(), accent: "yellow" },
      { label: "RULE", value: cfg.wrap ? "WRAP" : cfg.modulus === 3 ? "RGB" : "XOR", accent: "green" },
    ];
  }

  public render(renderer: Renderer): void {
    const pr = renderer as PixelRenderer;
    const w = renderer.getWidth();
    const h = renderer.getHeight();
    const cfg = this.getStage();

    pr.clear("#080D1A");
    pr.drawGrid(12, 14, 48, "rgba(56, 189, 248, 0.04)", 12, 12);

    pr.drawRect(14, 14, w - 28, 46, "#10192E", true);
    pr.drawRect(14, 14, w - 28, 46, "#1E2E4E", false);
    pr.drawText(`LIGHTS OUT • ${cfg.label}`, 26, 42, { size: 15, color: "#FFD84D", font: "monospace" });
    pr.drawText(`MOVES ${this.moves}/${cfg.par}`, w - 26, 42, { size: 14, color: "#38BDF8", align: "right", font: "monospace" });

    const gap = 10;
    const cellSize = Math.floor((460 - (this.size - 1) * gap) / this.size);
    const boardW = this.size * cellSize + (this.size - 1) * gap;
    const offX = Math.floor((w - boardW) / 2);
    const offY = Math.floor((h - boardW) / 2) + 20;

    pr.drawRect(offX - 12, offY - 12, boardW + 24, boardW + 24, "#0F172A", true);
    pr.drawRect(offX - 12, offY - 12, boardW + 24, boardW + 24, cfg.wrap ? "#A855F7" : "#334155", false);

    for (let r = 0; r < this.size; r++) {
      for (let c = 0; c < this.size; c++) {
        const cx = offX + c * (cellSize + gap);
        const cy = offY + r * (cellSize + gap);
        const val = this.grid[r][c];

        if (this.locked[r][c]) {
          pr.drawRect(cx, cy, cellSize, cellSize, "#1E293B", true);
          pr.drawLine(cx + 6, cy + 6, cx + cellSize - 6, cy + cellSize - 6, "#475569", 3);
          pr.drawLine(cx + cellSize - 6, cy + 6, cx + 6, cy + cellSize - 6, "#475569", 3);
        } else if (val === 0) {
          pr.drawRect(cx, cy, cellSize, cellSize, "#111A2E", true);
          pr.drawRect(cx, cy, cellSize, cellSize, "#1E2E4E", false);
        } else if (val === 1) {
          pr.drawPixelBlock(cx, cy, cellSize, "#F59E0B", "#FEF08A", "#B45309");
        } else {
          pr.drawPixelBlock(cx, cy, cellSize, "#06B6D4", "#A5F3FC", "#0E7490");
        }

        if (this.cursor.row === r && this.cursor.col === c && !this.isWon) {
          pr.drawRect(cx - 2, cy - 2, cellSize + 4, cellSize + 4, "#00F0FF", false);
        }
      }
    }

    this.ctx.particles.render(pr);

    pr.drawText("[CLICK / SPACE: TOGGLE CROSS  •  R: RESTART]", w / 2, h - 18, { size: 11, color: "#94A3B8", align: "center", font: "monospace" });

    if (this.isWon) {
      pr.drawRect(0, h / 2 - 42, w, 84, "rgba(8, 14, 28, 0.94)", true);
      pr.drawRect(0, h / 2 - 42, w, 84, "#22C55E", false);
      pr.drawText(this.campaignWon ? "ALL SECTORS DEACTIVATED!" : `STAGE ${this.stageIdx + 1} CLEARED!`, w / 2, h / 2 - 8, {
        size: 22, color: "#22C55E", align: "center", font: "monospace",
      });
      pr.drawText(this.campaignWon ? "PRESS [R] TO PLAY AGAIN" : "NEXT CONSTRAINT MATRIX...", w / 2, h / 2 + 22, {
        size: 12, color: "#CBD5E1", align: "center", font: "monospace",
      });
    }
  }
}
