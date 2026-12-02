import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { PixelRenderer } from "../../engine/rendering/PixelRenderer";
import type { GameAction, HudMetric } from "../../core/types/game";
import type { GridCoord } from "../../core/types/geometry";

type MatOp = "R90" | "REF_X" | "REF_Y" | "INV";

interface Chamber {
  start: GridCoord;
  goal: GridCoord;
  par: number;
  ops: { row: number; col: number; op: MatOp }[];
  pits: [number, number][];
}

// 2x2 Matrix [a, b, c, d] transforms input step (dx, dy) -> (a*dx + b*dy, c*dx + d*dy)
type Mat2 = [number, number, number, number];

const CHAMBERS: Chamber[] = [
  { start: { col: 1, row: 7 }, goal: { col: 7, row: 4 }, par: 12, ops: [{ row: 4, col: 1, op: "R90" }], pits: [[4, 4]] },
  { start: { col: 4, row: 7 }, goal: { col: 1, row: 1 }, par: 14, ops: [{ row: 4, col: 4, op: "REF_X" }, { row: 4, col: 6, op: "INV" }], pits: [[3, 4], [5, 4]] },
  { start: { col: 1, row: 1 }, goal: { col: 7, row: 7 }, par: 16, ops: [{ row: 1, col: 4, op: "REF_Y" }, { row: 5, col: 4, op: "R90" }], pits: [[3, 3], [5, 5]] },
  { start: { col: 0, row: 4 }, goal: { col: 8, row: 4 }, par: 14, ops: [{ row: 4, col: 2, op: "R90" }, { row: 2, col: 4, op: "R90" }, { row: 4, col: 6, op: "INV" }], pits: [[4, 4]] },
  { start: { col: 4, row: 8 }, goal: { col: 4, row: 0 }, par: 16, ops: [{ row: 6, col: 4, op: "REF_X" }, { row: 3, col: 2, op: "REF_Y" }, { row: 2, col: 6, op: "INV" }], pits: [[4, 4], [5, 4]] },
  { start: { col: 1, row: 4 }, goal: { col: 7, row: 4 }, par: 18, ops: [{ row: 4, col: 3, op: "R90" }, { row: 2, col: 5, op: "REF_X" }], pits: [[4, 4], [3, 4], [5, 4]] },
];

export class EigenvalueMirrorGame implements GameInstance {
  private ctx!: GameContext;
  private readonly gridSize = 9;
  private level = 1;
  private readonly maxLevels = 6;

  private player: GridCoord = { col: 1, row: 7 };
  private basis: Mat2 = [1, 0, 0, 1];
  private history: { player: GridCoord; basis: Mat2; steps: number }[] = [];
  private steps = 0;
  private score = 0;
  private showPreview = true;

  private isWon = false;
  private campaignWon = false;
  private gameOver = false;
  private isPaused = false;
  private stageTimer = 0;

  public init(ctx: GameContext): void {
    this.ctx = ctx;
    this.reset();
  }

  public reset(seed?: number): void {
    if (seed !== undefined) this.ctx.random.reset(seed);
    this.ctx.particles.clear();
    this.level = 1;
    this.score = 0;
    this.showPreview = true;
    this.isWon = false;
    this.campaignWon = false;
    this.gameOver = false;
    this.isPaused = false;
    this.stageTimer = 0;
    this.loadChamber(this.level);
  }

  private getChamber(): Chamber {
    return CHAMBERS[(this.level - 1) % CHAMBERS.length];
  }

  private loadChamber(lvl: number): void {
    const ch = CHAMBERS[(lvl - 1) % CHAMBERS.length];
    this.player = { ...ch.start };
    this.basis = [1, 0, 0, 1];
    this.history = [];
    this.steps = 0;
    this.isWon = false;
    this.stageTimer = 0;
  }

  private mulMat(m: Mat2, op: Mat2): Mat2 {
    return [
      op[0] * m[0] + op[1] * m[2],
      op[0] * m[1] + op[1] * m[3],
      op[2] * m[0] + op[3] * m[2],
      op[2] * m[1] + op[3] * m[3],
    ];
  }

  public transformStep(dx: number, dy: number): { x: number; y: number } {
    return {
      x: this.basis[0] * dx + this.basis[1] * dy,
      y: this.basis[2] * dx + this.basis[3] * dy,
    };
  }

  public stepInput(dx: number, dy: number): void {
    if (this.gameOver || this.isWon || this.isPaused) return;
    const ch = this.getChamber();
    const mapped = this.transformStep(dx, dy);
    const nr = this.player.row + mapped.y;
    const nc = this.player.col + mapped.x;
    if (nr < 0 || nr >= this.gridSize || nc < 0 || nc >= this.gridSize) {
      this.ctx.audio?.playHit?.();
      return;
    }

    this.history.push({ player: { ...this.player }, basis: [...this.basis] as Mat2, steps: this.steps });
    this.player = { row: nr, col: nc };
    this.steps++;
    this.ctx.audio?.playMove?.();

    if (ch.pits.some(([pr, pc]) => pr === nr && pc === nc)) {
      this.gameOver = true;
      this.ctx.audio?.playGameOver?.();
      this.ctx.session.endSession("lost");
      return;
    }

    const opTile = ch.ops.find((o) => o.row === nr && o.col === nc);
    if (opTile) {
      if (opTile.op === "R90") this.basis = this.mulMat(this.basis, [0, 1, -1, 0]);
      else if (opTile.op === "REF_X") this.basis = this.mulMat(this.basis, [-1, 0, 0, 1]);
      else if (opTile.op === "REF_Y") this.basis = this.mulMat(this.basis, [1, 0, 0, -1]);
      else this.basis = [1, 0, 0, 1];
      this.ctx.audio?.playRotate?.();
      this.ctx.particles.emitText(opTile.op, 96 + nc * 46 + 23, 120 + nr * 46, "#38BDF8", 12);
    }

    if (nr === ch.goal.row && nc === ch.goal.col) {
      this.isWon = true;
      this.stageTimer = 0;
      const bonus = Math.max(400, 1200 - Math.max(0, this.steps - ch.par) * 60);
      this.score += bonus;
      this.ctx.audio?.playVictory?.();
      this.ctx.particles.emitBurst(300, 320, 36, ["#22C55E", "#38BDF8", "#FACC15"], 90, 260);
      if (this.level >= this.maxLevels) {
        this.campaignWon = true;
        this.score += 2000;
        this.ctx.session.endSession("won");
      }
    }
  }

  public undo(): void {
    if (this.history.length === 0 || this.gameOver || this.isWon || this.isPaused) return;
    const prev = this.history.pop()!;
    this.player = prev.player;
    this.basis = prev.basis;
    this.steps = prev.steps;
    this.ctx.audio?.playMove?.();
  }

  public update(dt: number): void {
    this.ctx.particles.update(dt);
    if (this.isPaused) return;

    if (this.isWon && !this.campaignWon) {
      this.stageTimer += dt;
      if (this.stageTimer >= 1.3) {
        this.level++;
        this.loadChamber(this.level);
      }
      return;
    }

    if (this.isWon || this.gameOver) return;

    const ptr = this.ctx.input.getPointer();
    if (ptr.justPressed && ptr.isInside) {
      // Allow stepping via relative click direction or tapping basis-previewed orthogonal target
      const cellSize = 46;
      const offX = 96;
      const offY = 120;
      const col = Math.floor((ptr.x - offX) / cellSize);
      const row = Math.floor((ptr.y - offY) / cellSize);
      const dx = col - this.player.col;
      const dy = row - this.player.row;
      if (Math.abs(dx) >= Math.abs(dy) && dx !== 0) this.stepInput(Math.sign(dx), 0);
      else if (dy !== 0) this.stepInput(0, Math.sign(dy));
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
      case "MOVE_UP": this.stepInput(0, -1); break;
      case "MOVE_DOWN": this.stepInput(0, 1); break;
      case "MOVE_LEFT": this.stepInput(-1, 0); break;
      case "MOVE_RIGHT": this.stepInput(1, 0); break;
      case "ACTION_PRIMARY":
      case "ROTATE":
        this.showPreview = !this.showPreview;
        break;
      case "ACTION_SECONDARY":
        this.undo();
        break;
    }
  }

  public pause(): void { this.isPaused = true; }
  public resume(): void { this.isPaused = false; }
  public destroy(): void { this.ctx.particles.clear(); }
  public getScore(): number { return this.score; }
  public getLevel(): number { return this.level; }

  public getTelemetry(): HudMetric[] {
    const ch = this.getChamber();
    return [
      { label: "CHAMBER", value: `${this.level}/${this.maxLevels}`, accent: "cyan" },
      { label: "BASIS", value: `[${this.basis[0]},${this.basis[1]};${this.basis[2]},${this.basis[3]}]`, accent: "yellow" },
      { label: "STEPS", value: `${this.steps}/${ch.par}`, accent: "green" },
    ];
  }

  public render(renderer: Renderer): void {
    const pr = renderer as PixelRenderer;
    const w = renderer.getWidth();
    const h = renderer.getHeight();
    const ch = this.getChamber();

    pr.clear("#070B19");
    pr.drawGrid(10, 12, 60, "rgba(168, 85, 247, 0.05)", 0, 0);

    pr.drawRect(14, 12, w - 28, 44, "rgba(15, 23, 42, 0.94)", true);
    pr.drawRect(14, 12, w - 28, 44, "#A855F7", false);
    pr.drawText(`EIGENVALUE MIRROR • ${this.level}/${this.maxLevels}`, 24, 39, { size: 12, color: "#C084FC", font: "monospace" });
    pr.drawText(`M=[${this.basis[0]},${this.basis[1]} / ${this.basis[2]},${this.basis[3]}]`, w - 24, 39, {
      size: 12, color: "#FACC15", align: "right", font: "monospace",
    });

    const cellSize = 46;
    const offX = 96;
    const offY = 120;

    for (let r = 0; r < this.gridSize; r++) {
      for (let c = 0; c < this.gridSize; c++) {
        const cx = offX + c * cellSize;
        const cy = offY + r * cellSize;
        const isPit = ch.pits.some(([pr2, pc]) => pr2 === r && pc === c);
        pr.drawRect(cx + 1, cy + 1, cellSize - 2, cellSize - 2, isPit ? "#450A0A" : "#0F172A", true);
        pr.drawRect(cx + 1, cy + 1, cellSize - 2, cellSize - 2, isPit ? "#EF4444" : "#1E293B", false);
      }
    }

    for (const op of ch.ops) {
      const cx = offX + op.col * cellSize;
      const cy = offY + op.row * cellSize;
      pr.drawRect(cx + 4, cy + 4, cellSize - 8, cellSize - 8, "#1E3A8A", true);
      pr.drawText(op.op, cx + cellSize / 2, cy + cellSize / 2 + 4, { size: 10, color: "#38BDF8", align: "center", font: "monospace" });
    }

    const gx = offX + ch.goal.col * cellSize + cellSize / 2;
    const gy = offY + ch.goal.row * cellSize + cellSize / 2;
    pr.drawCircle(gx, gy, 15, "#22C55E", true);

    const px = offX + this.player.col * cellSize + cellSize / 2;
    const py = offY + this.player.row * cellSize + cellSize / 2;
    pr.drawCircle(px, py, 14, "#FACC15", true);

    // Basis Vector Arrow Overlay (shows where RIGHT (Cyan) and UP (Pink) currently go!)
    if (this.showPreview) {
      const rx = this.transformStep(1, 0);
      const ux = this.transformStep(0, -1);
      pr.drawLine(px, py, px + rx.x * 36, py + rx.y * 36, "#00F0FF", 3);
      pr.drawLine(px, py, px + ux.x * 36, py + ux.y * 36, "#F43F5E", 3);
    }

    this.ctx.particles.render(pr);

    pr.drawText("CYAN ARROW = [RIGHT]  |  PINK ARROW = [UP]  |  [X]: UNDO", w / 2, h - 18, {
      size: 10, color: "#94A3B8", align: "center", font: "monospace",
    });

    if (this.gameOver || this.campaignWon) {
      pr.drawRect(0, h / 2 - 48, w, 96, "rgba(8, 14, 28, 0.96)", true);
      pr.drawRect(0, h / 2 - 48, w, 96, this.campaignWon ? "#22C55E" : "#EF4444", false);
      pr.drawText(this.campaignWon ? "ALL EIGEN-CHAMBERS SOLVED!" : "SINGULARITY COLLAPSE", w / 2, h / 2 - 10, {
        size: 19, color: this.campaignWon ? "#22C55E" : "#EF4444", align: "center", font: "monospace",
      });
      pr.drawText("PRESS [R] TO REINITIALIZE BASIS", w / 2, h / 2 + 20, { size: 12, color: "#CBD5E1", align: "center", font: "monospace" });
    }
  }
}

export const BossReactorGame = EigenvalueMirrorGame;
