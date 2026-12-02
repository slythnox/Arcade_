import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { PixelRenderer } from "../../engine/rendering/PixelRenderer";
import type { GameAction, HudMetric } from "../../core/types/game";

export type ChannelColor = "red" | "green" | "blue" | "white";

interface ChromaticRect {
  x: number;
  y: number;
  w: number;
  h: number;
  color: ChannelColor; // Active matching color disappears from sight AND physics!
  lethal?: boolean;
}

interface ChamberDef {
  spawnX: number;
  spawnY: number;
  exitX: number;
  exitY: number;
  startLight: "red" | "green" | "blue";
  rects: ChromaticRect[];
}

const CHAMBERS: ChamberDef[] = [
  {
    spawnX: 60, spawnY: 540, exitX: 520, exitY: 460, startLight: "green",
    rects: [
      { x: 20, y: 580, w: 560, h: 30, color: "white" },
      { x: 260, y: 450, w: 30, h: 130, color: "red", lethal: true }, // Switch to RED light to pass through red laser wall!
      { x: 480, y: 500, w: 90, h: 30, color: "blue" },
    ],
  },
  {
    spawnX: 60, spawnY: 540, exitX: 520, exitY: 220, startLight: "red",
    rects: [
      { x: 20, y: 580, w: 140, h: 30, color: "white" },
      { x: 180, y: 500, w: 110, h: 24, color: "blue" },  // Solid under RED/GREEN
      { x: 310, y: 400, w: 110, h: 24, color: "green" }, // Switch away from GREEN before landing!
      { x: 390, y: 310, w: 24, h: 90, color: "blue", lethal: true }, // Switch to BLUE to phase laser!
      { x: 460, y: 260, w: 110, h: 28, color: "red" },
    ],
  },
  {
    spawnX: 60, spawnY: 540, exitX: 520, exitY: 200, startLight: "blue",
    rects: [
      { x: 20, y: 580, w: 120, h: 30, color: "white" },
      { x: 160, y: 480, w: 90, h: 24, color: "red" },
      { x: 270, y: 390, w: 90, h: 24, color: "green" },
      { x: 380, y: 300, w: 90, h: 24, color: "blue" },
      { x: 480, y: 240, w: 90, h: 28, color: "white" },
    ],
  },
  {
    spawnX: 520, spawnY: 540, exitX: 70, exitY: 210, startLight: "green",
    rects: [
      { x: 440, y: 580, w: 130, h: 30, color: "white" },
      { x: 310, y: 480, w: 110, h: 24, color: "red" },
      { x: 190, y: 380, w: 110, h: 24, color: "blue" },
      { x: 150, y: 260, w: 24, h: 120, color: "green", lethal: true },
      { x: 40, y: 250, w: 95, h: 28, color: "white" },
    ],
  },
];

export class ChromaticShiftGame implements GameInstance {
  private ctx!: GameContext;
  private level = 1;
  private readonly maxLevels = 8;
  private score = 0;
  private lives = 3;

  private activeLight: "red" | "green" | "blue" = "red";
  private playerX = 60;
  private playerY = 540;
  private playerVx = 0;
  private playerVy = 0;
  private isGrounded = false;
  private rects: ChromaticRect[] = [];
  private exitX = 520;
  private exitY = 460;

  private moveLeft = false;
  private moveRight = false;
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
    this.lives = 3;
    this.isWon = false;
    this.campaignWon = false;
    this.gameOver = false;
    this.isPaused = false;
    this.stageTimer = 0;
    this.moveLeft = false;
    this.moveRight = false;
    this.loadChamber(this.level);
  }

  private loadChamber(lvl: number): void {
    const def = CHAMBERS[(lvl - 1) % CHAMBERS.length];
    this.playerX = def.spawnX;
    this.playerY = def.spawnY;
    this.playerVx = 0;
    this.playerVy = 0;
    this.isGrounded = false;
    this.activeLight = def.startLight;
    this.exitX = def.exitX;
    this.exitY = def.exitY;
    this.rects = def.rects.map((r) => ({ ...r }));
  }

  public cycleLight(): void {
    if (this.gameOver || this.isWon || this.isPaused) return;
    if (this.activeLight === "red") this.activeLight = "green";
    else if (this.activeLight === "green") this.activeLight = "blue";
    else this.activeLight = "red";
    this.ctx.audio?.playRotate?.();
    this.ctx.particles.emitBurst(this.playerX, this.playerY, 12, [this.getHex(this.activeLight), "#FFFFFF"], 40, 120);
  }

  private getHex(col: ChannelColor): string {
    if (col === "red") return "#EF4444";
    if (col === "green") return "#22C55E";
    if (col === "blue") return "#3B82F6";
    return "#E2E8F0";
  }

  private isSolid(r: ChromaticRect): boolean {
    return r.color !== this.activeLight;
  }

  public update(dt: number): void {
    this.ctx.particles.update(dt);
    if (this.gameOver || this.isPaused) return;

    if (this.isWon && !this.campaignWon) {
      this.stageTimer += dt;
      if (this.stageTimer >= 1.3) {
        this.isWon = false;
        this.level++;
        this.loadChamber(this.level);
      }
      return;
    }
    if (this.campaignWon) return;

    const ptr = this.ctx.input.getPointer();
    if (ptr.justPressed && ptr.isInside) {
      // Clicking top RGB swatches sets specific light channel directly
      if (ptr.y <= 70) {
        if (ptr.x < 220) this.activeLight = "red";
        else if (ptr.x < 380) this.activeLight = "green";
        else this.activeLight = "blue";
        this.ctx.audio?.playRotate?.();
      } else {
        this.cycleLight();
      }
    }

    const ix = (this.moveRight ? 1 : 0) - (this.moveLeft ? 1 : 0);
    this.playerVx = ix * 240;
    this.playerVy += 980 * dt;

    const pw = 18;
    const ph = 24;
    this.playerX = Math.max(16, Math.min(584, this.playerX + this.playerVx * dt));
    for (const r of this.rects) {
      if (!this.isSolid(r)) continue;
      if (this.playerX + pw / 2 > r.x && this.playerX - pw / 2 < r.x + r.w && this.playerY + ph / 2 > r.y && this.playerY - ph / 2 < r.y + r.h) {
        if (r.lethal) {
          this.handleHazard();
          return;
        }
        if (this.playerVx > 0) this.playerX = r.x - pw / 2;
        else if (this.playerVx < 0) this.playerX = r.x + r.w + pw / 2;
      }
    }

    this.playerY += this.playerVy * dt;
    this.isGrounded = false;
    for (const r of this.rects) {
      if (!this.isSolid(r)) continue;
      if (this.playerX + pw / 2 > r.x && this.playerX - pw / 2 < r.x + r.w && this.playerY + ph / 2 > r.y && this.playerY - ph / 2 < r.y + r.h) {
        if (r.lethal) {
          this.handleHazard();
          return;
        }
        if (this.playerVy > 0) {
          this.playerY = r.y - ph / 2;
          this.playerVy = 0;
          this.isGrounded = true;
        } else if (this.playerVy < 0) {
          this.playerY = r.y + r.h + ph / 2;
          this.playerVy = 0;
        }
      }
    }

    if (this.playerY > 710) {
      this.handleHazard();
      return;
    }

    if (Math.hypot(this.playerX - this.exitX, this.playerY - this.exitY) < 28) {
      this.isWon = true;
      this.stageTimer = 0;
      this.score += 500 * this.level;
      this.ctx.audio?.playVictory?.();
      this.ctx.particles.emitBurst(this.exitX, this.exitY, 32, ["#FFFFFF", "#FACC15", "#00F0FF"], 80, 240);
      if (this.level >= this.maxLevels) {
        this.campaignWon = true;
        this.score += 1800;
        this.ctx.session.endSession("won");
      }
    }
  }

  private handleHazard(): void {
    this.lives--;
    this.ctx.audio?.playExplosion?.();
    if (this.lives <= 0) {
      this.gameOver = true;
      this.ctx.audio?.playGameOver?.();
      this.ctx.session.endSession("lost");
    } else {
      this.loadChamber(this.level);
    }
  }

  public handleInput(action: GameAction, isPressed: boolean): void {
    if (action === "RESTART" && isPressed) {
      this.reset();
      return;
    }
    if (this.isPaused || this.gameOver || this.isWon) {
      this.moveLeft = false;
      this.moveRight = false;
      return;
    }

    if (action === "MOVE_LEFT") this.moveLeft = isPressed;
    if (action === "MOVE_RIGHT") this.moveRight = isPressed;
    if ((action === "MOVE_UP" || action === "ACTION_PRIMARY") && isPressed && this.isGrounded) {
      this.playerVy = -490;
      this.isGrounded = false;
      this.ctx.audio?.playMove?.();
    }
    if ((action === "ACTION_SECONDARY" || action === "ROTATE" || action === "CONFIRM") && isPressed) {
      this.cycleLight();
    }
  }

  public pause(): void {
    this.isPaused = true;
    this.moveLeft = false;
    this.moveRight = false;
  }

  public resume(): void { this.isPaused = false; }
  public destroy(): void { this.ctx.particles.clear(); }
  public getScore(): number { return this.score; }
  public getLevel(): number { return this.level; }
  public getLives(): number { return this.lives; }

  public getTelemetry(): HudMetric[] {
    return [
      { label: "CHAMBER", value: `${this.level}/${this.maxLevels}`, accent: "cyan" },
      { label: "LIGHT", value: this.activeLight.toUpperCase(), accent: this.activeLight === "red" ? "pink" : this.activeLight === "green" ? "green" : "cyan" },
      { label: "SHIELDS", value: this.lives, accent: "yellow" },
    ];
  }

  public render(renderer: Renderer): void {
    const pr = renderer as PixelRenderer;
    const w = renderer.getWidth();
    const h = renderer.getHeight();
    const bgHex = this.activeLight === "red" ? "#2A0B12" : this.activeLight === "green" ? "#082616" : "#0A1736";
    pr.clear(bgHex);

    for (const r of this.rects) {
      if (!this.isSolid(r)) {
        // Phased out under matching illumination (faint dashed outline only)
        pr.drawRect(r.x, r.y, r.w, r.h, "rgba(255,255,255,0.12)", false);
      } else {
        const col = this.getHex(r.color);
        pr.drawRect(r.x, r.y, r.w, r.h, col, true);
        if (r.lethal) pr.drawRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4, "#FFFFFF", false);
      }
    }

    pr.drawCircle(this.exitX, this.exitY, 18, "#FFFFFF", false);
    pr.drawCircle(this.exitX, this.exitY, 10, "#FACC15", true);

    pr.drawRect(this.playerX - 9, this.playerY - 12, 18, 24, "#FFFFFF", true);
    pr.drawRect(this.playerX - 6, this.playerY - 8, 12, 8, this.getHex(this.activeLight), true);

    this.ctx.particles.render(pr);

    pr.drawRect(12, 12, w - 24, 42, "rgba(8, 14, 28, 0.94)", true);
    pr.drawText(`CHROMATIC SHIFT • ${this.level}/${this.maxLevels}`, 24, 38, { size: 12, color: "#FFFFFF", font: "monospace" });
    pr.drawText(`LIGHT: ${this.activeLight.toUpperCase()} • HP ${"♥".repeat(Math.max(0, this.lives))}`, w - 24, 38, {
      size: 12, color: this.getHex(this.activeLight), align: "right", font: "monospace",
    });
    pr.drawText("[A/D+SPACE: RUN/JUMP  •  X/Q/CLICK: CYCLE R/G/B LIGHT]", w / 2, h - 16, {
      size: 9, color: "#CBD5E1", align: "center", font: "monospace",
    });

    if (this.gameOver || this.campaignWon) {
      pr.drawRect(0, h / 2 - 48, w, 96, "rgba(8, 14, 28, 0.96)", true);
      pr.drawRect(0, h / 2 - 48, w, 96, this.campaignWon ? "#22C55E" : "#EF4444", false);
      pr.drawText(this.campaignWon ? "ALL CHROMATIC CHAMBERS CLEARED!" : "OPTICAL HAZARD OVERLOAD", w / 2, h / 2 - 10, {
        size: 18, color: this.campaignWon ? "#22C55E" : "#EF4444", align: "center", font: "monospace",
      });
      pr.drawText("PRESS [R] TO RESTART", w / 2, h / 2 + 20, { size: 12, color: "#CBD5E1", align: "center", font: "monospace" });
    }
  }
}

export const VelocityRushGame = ChromaticShiftGame;
