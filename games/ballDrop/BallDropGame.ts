import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { PixelRenderer } from "../../engine/rendering/PixelRenderer";
import type { GameAction, HudMetric } from "../../core/types/game";
import type { GridCoord } from "../../core/types/geometry";

type GearKind = "empty" | "motor" | "output" | "8T" | "16T" | "24T";

interface GearSlot {
  kind: GearKind;
  locked: boolean;
  rpm: number; // + CW, - CCW, 0 stopped
  angle: number;
  targetRpm?: number;
  jammed: boolean;
}

interface Blueprint {
  name: string;
  motor: { row: number; col: number; rpm: number };
  outputs: { row: number; col: number; targetRpm: number }[];
  parParts: number;
}

const BLUEPRINTS: Blueprint[] = [
  { name: "1:1 COUPLER", motor: { row: 2, col: 0, rpm: 60 }, outputs: [{ row: 2, col: 2, targetRpm: 60 }], parParts: 1 },
  { name: "REVERSAL BRIDGE", motor: { row: 2, col: 0, rpm: 60 }, outputs: [{ row: 2, col: 3, targetRpm: -60 }], parParts: 2 },
  { name: "2:1 TORQUE STEP-DOWN", motor: { row: 2, col: 0, rpm: 60 }, outputs: [{ row: 2, col: 2, targetRpm: 60 }], parParts: 1 },
  { name: "OVERDRIVE 120 RPM", motor: { row: 1, col: 0, rpm: 60 }, outputs: [{ row: 1, col: 2, targetRpm: 120 }], parParts: 1 },
  { name: "L-BRACKET ESCAPEMENT", motor: { row: 0, col: 0, rpm: 60 }, outputs: [{ row: 2, col: 2, targetRpm: 60 }], parParts: 3 },
  { name: "SPLIT DIFFERENTIAL", motor: { row: 2, col: 1, rpm: 60 }, outputs: [{ row: 0, col: 1, targetRpm: 60 }, { row: 4, col: 1, targetRpm: 60 }], parParts: 2 },
  { name: "3:1 REDUCTION TRAIN", motor: { row: 2, col: 0, rpm: 60 }, outputs: [{ row: 2, col: 3, targetRpm: -20 }], parParts: 2 },
  { name: "CHRONOMETER MASTER", motor: { row: 2, col: 0, rpm: 60 }, outputs: [{ row: 0, col: 2, targetRpm: -60 }, { row: 4, col: 2, targetRpm: -60 }], parParts: 5 },
];

const GEAR_TEETH: Record<GearKind, number> = {
  empty: 0,
  motor: 16,
  output: 16,
  "8T": 8,
  "16T": 16,
  "24T": 24,
};

export class GearwrightGame implements GameInstance {
  private ctx!: GameContext;
  private readonly rows = 5;
  private readonly cols = 5;
  private grid: GearSlot[][] = [];
  private cursor: GridCoord = { col: 1, row: 2 };

  private blueprintIdx = 0;
  private score = 0;
  private jammed = false;
  private isWon = false;
  private campaignWon = false;
  private stageTimer = 0;
  private isPaused = false;
  private animTime = 0;

  public init(ctx: GameContext): void {
    this.ctx = ctx;
    this.reset();
  }

  public reset(seed?: number): void {
    if (seed !== undefined) this.ctx.random.reset(seed);
    this.ctx.particles.clear();
    this.blueprintIdx = 0;
    this.score = 0;
    this.isWon = false;
    this.campaignWon = false;
    this.isPaused = false;
    this.stageTimer = 0;
    this.animTime = 0;
    this.loadBlueprint(0);
  }

  private loadBlueprint(idx: number): void {
    this.blueprintIdx = idx;
    const bp = BLUEPRINTS[idx];
    this.isWon = false;
    this.jammed = false;
    this.stageTimer = 0;
    this.grid = Array.from({ length: this.rows }, () =>
      Array.from({ length: this.cols }, () => ({
        kind: "empty" as GearKind,
        locked: false,
        rpm: 0,
        angle: 0,
        jammed: false,
      }))
    );

    this.grid[bp.motor.row][bp.motor.col] = {
      kind: "motor",
      locked: true,
      rpm: bp.motor.rpm,
      angle: 0,
      jammed: false,
    };

    for (const out of bp.outputs) {
      this.grid[out.row][out.col] = {
        kind: "output",
        locked: true,
        rpm: 0,
        angle: 0,
        targetRpm: out.targetRpm,
        jammed: false,
      };
    }

    this.cursor = { col: Math.min(this.cols - 1, bp.motor.col + 1), row: bp.motor.row };
    this.solveTorqueGraph();
  }

  private cycleSlot(row: number, col: number): void {
    if (this.isWon || this.isPaused) return;
    const cell = this.grid[row]?.[col];
    if (!cell || cell.locked) return;

    const order: GearKind[] = ["empty", "16T", "8T", "24T"];
    const nextIdx = (order.indexOf(cell.kind) + 1) % order.length;
    cell.kind = order[nextIdx];
    this.ctx.audio?.playRotate?.();
    this.solveTorqueGraph();
    this.checkBlueprintSolved();
  }

  private solveTorqueGraph(): void {
    this.jammed = false;
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        this.grid[r][c].rpm = 0;
        this.grid[r][c].jammed = false;
      }
    }

    const bp = BLUEPRINTS[this.blueprintIdx];
    const startR = bp.motor.row;
    const startC = bp.motor.col;
    this.grid[startR][startC].rpm = bp.motor.rpm;

    const queue: { r: number; c: number }[] = [{ r: startR, c: startC }];
    const dirs = [
      [-1, 0], [1, 0], [0, -1], [0, 1],
    ];

    while (queue.length > 0) {
      const curr = queue.shift()!;
      const curSlot = this.grid[curr.r][curr.c];
      const t1 = GEAR_TEETH[curSlot.kind];
      if (t1 === 0) continue;

      for (const [dr, dc] of dirs) {
        const nr = curr.r + dr;
        const nc = curr.c + dc;
        if (nr < 0 || nr >= this.rows || nc < 0 || nc >= this.cols) continue;
        const nextSlot = this.grid[nr][nc];
        const t2 = GEAR_TEETH[nextSlot.kind];
        if (t2 === 0) continue;

        const expectedRpm = -curSlot.rpm * (t1 / t2);
        if (nextSlot.rpm === 0) {
          nextSlot.rpm = expectedRpm;
          queue.push({ r: nr, c: nc });
        } else if (Math.abs(nextSlot.rpm - expectedRpm) > 0.5) {
          // Parity / Torque ratio conflict loop Jam!
          this.jammed = true;
          curSlot.jammed = true;
          nextSlot.jammed = true;
        }
      }
    }
  }

  private checkBlueprintSolved(): void {
    if (this.jammed || this.isWon) return;
    const bp = BLUEPRINTS[this.blueprintIdx];
    const solved = bp.outputs.every((out) => {
      const slot = this.grid[out.row][out.col];
      return Math.abs(slot.rpm - out.targetRpm) < 0.5;
    });

    if (solved) {
      this.isWon = true;
      this.stageTimer = 0;
      let partsUsed = 0;
      for (const row of this.grid) {
        for (const s of row) {
          if (!s.locked && s.kind !== "empty") partsUsed++;
        }
      }
      const bonus = Math.max(400, 1200 - Math.max(0, partsUsed - bp.parParts) * 150);
      this.score += bonus;
      this.ctx.audio?.playVictory?.();
      this.ctx.particles.emitBurst(300, 350, 36, ["#FACC15", "#22C55E", "#38BDF8"], 90, 260);

      if (this.blueprintIdx >= BLUEPRINTS.length - 1) {
        this.campaignWon = true;
        this.score += 2000;
        this.ctx.session.endSession("won");
      }
    }
  }

  public update(dt: number): void {
    this.ctx.particles.update(dt);
    if (this.isPaused) return;
    this.animTime += dt;

    if (this.isWon && !this.campaignWon) {
      this.stageTimer += dt;
      if (this.stageTimer >= 1.4) {
        this.loadBlueprint(this.blueprintIdx + 1);
      }
      return;
    }

    if (!this.jammed) {
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const s = this.grid[r][c];
          if (s.rpm !== 0) {
            s.angle += (s.rpm / 60) * Math.PI * 2 * dt;
          }
        }
      }
    }

    if (this.isWon) return;

    const ptr = this.ctx.input.getPointer();
    if (ptr.justPressed && ptr.isInside) {
      const cellSize = 86;
      const offX = 85;
      const offY = 120;
      const col = Math.floor((ptr.x - offX) / cellSize);
      const row = Math.floor((ptr.y - offY) / cellSize);
      if (row >= 0 && row < this.rows && col >= 0 && col < this.cols) {
        this.cursor = { row, col };
        this.cycleSlot(row, col);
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
      case "MOVE_LEFT": this.cursor.col = Math.max(0, this.cursor.col - 1); break;
      case "MOVE_RIGHT": this.cursor.col = Math.min(this.cols - 1, this.cursor.col + 1); break;
      case "MOVE_UP": this.cursor.row = Math.max(0, this.cursor.row - 1); break;
      case "MOVE_DOWN": this.cursor.row = Math.min(this.rows - 1, this.cursor.row + 1); break;
      case "ACTION_PRIMARY":
      case "ROTATE":
      case "CONFIRM":
        this.cycleSlot(this.cursor.row, this.cursor.col);
        break;
    }
  }

  public pause(): void { this.isPaused = true; }
  public resume(): void { this.isPaused = false; }
  public destroy(): void { this.ctx.particles.clear(); }
  public getScore(): number { return this.score; }
  public getLevel(): number { return this.blueprintIdx + 1; }

  public getTelemetry(): HudMetric[] {
    const bp = BLUEPRINTS[this.blueprintIdx];
    return [
      { label: "PLAN", value: `${this.blueprintIdx + 1}/${BLUEPRINTS.length}`, accent: "cyan" },
      { label: "PAR", value: bp.parParts, accent: "yellow" },
      { label: "STATE", value: this.jammed ? "JAMMED" : "TORQUE OK", accent: this.jammed ? "pink" : "green" },
    ];
  }

  public render(renderer: Renderer): void {
    const pr = renderer as PixelRenderer;
    const w = renderer.getWidth();
    const h = renderer.getHeight();
    const bp = BLUEPRINTS[this.blueprintIdx];

    pr.clear("#120D08");
    pr.drawGrid(10, 12, 60, "rgba(245, 158, 11, 0.05)", 0, 0);

    pr.drawRect(14, 12, w - 28, 44, "rgba(28, 20, 14, 0.94)", true);
    pr.drawRect(14, 12, w - 28, 44, "#F59E0B", false);
    pr.drawText(`GEARWRIGHT • ${bp.name}`, 24, 39, { size: 13, color: "#FACC15", font: "monospace" });
    pr.drawText(`STAGE ${this.blueprintIdx + 1}/${BLUEPRINTS.length}`, w - 24, 39, { size: 13, color: "#38BDF8", align: "right", font: "monospace" });

    const cellSize = 86;
    const offX = 85;
    const offY = 120;

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const s = this.grid[r][c];
        const cx = offX + c * cellSize + cellSize / 2;
        const cy = offY + r * cellSize + cellSize / 2;

        pr.drawRect(offX + c * cellSize + 4, offY + r * cellSize + 4, cellSize - 8, cellSize - 8, "#1E1610", true);
        if (this.cursor.row === r && this.cursor.col === c) {
          pr.drawRect(offX + c * cellSize + 2, offY + r * cellSize + 2, cellSize - 4, cellSize - 4, "#00F0FF", false);
        }

        if (s.kind !== "empty") {
          const rad = s.kind === "8T" ? 20 : s.kind === "24T" ? 36 : 28;
          const col = s.jammed ? "#EF4444" : s.kind === "motor" ? "#38BDF8" : s.kind === "output" ? "#22C55E" : "#F59E0B";
          pr.drawCircle(cx, cy, rad, col, true);
          pr.drawCircle(cx, cy, rad - 7, "#1E1610", true);
          // Rotating spoke indicator
          pr.drawLine(cx, cy, cx + Math.cos(s.angle) * (rad - 2), cy + Math.sin(s.angle) * (rad - 2), "#FFFFFF", 3);

          const label = s.kind === "motor" ? `+${bp.motor.rpm}` : s.kind === "output" ? `${s.rpm}/${s.targetRpm}` : s.kind;
          pr.drawText(label, cx, cy + 4, { size: 10, color: "#FFFFFF", align: "center", font: "monospace" });
        } else {
          pr.drawCircle(cx, cy, 4, "#475569", true);
        }
      }
    }

    this.ctx.particles.render(pr);

    pr.drawText("[CLICK / SPACE: CYCLE GEAR (16T -> 8T -> 24T)  •  MATCH OUTPUT RPM & SPIN]", w / 2, h - 18, {
      size: 9, color: "#CBD5E1", align: "center", font: "monospace",
    });

    if (this.isWon) {
      pr.drawRect(0, h / 2 - 44, w, 88, "rgba(18, 13, 8, 0.95)", true);
      pr.drawRect(0, h / 2 - 44, w, 88, "#22C55E", false);
      pr.drawText(this.campaignWon ? "MASTER CLOCKWORK COMPLETE!" : "GEAR TRAIN SYNCHRONIZED!", w / 2, h / 2 - 8, {
        size: 20, color: "#22C55E", align: "center", font: "monospace",
      });
      pr.drawText(this.campaignWon ? "PRESS [R] TO PLAY AGAIN" : "NEXT BLUEPRINT LOADING...", w / 2, h / 2 + 20, {
        size: 12, color: "#CBD5E1", align: "center", font: "monospace",
      });
    }
  }
}

export const BallDropGame = GearwrightGame;
