import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { PixelRenderer } from "../../engine/rendering/PixelRenderer";
import type { GameAction, HudMetric } from "../../core/types/game";
import { Vector2 } from "../../core/math/vector";

interface Target {
  pos: Vector2;
  radius: number;
  hit: boolean;
}

interface ObstacleWall {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface RicochetLevel {
  shots: number;
  targets: Array<{ x: number; y: number; r?: number }>;
  walls: ObstacleWall[];
}

const RICOCHET_LEVELS: RicochetLevel[] = [
  {
    shots: 5,
    targets: [
      { x: 480, y: 160 },
      { x: 480, y: 540 },
      { x: 300, y: 140 },
    ],
    walls: [
      { x: 220, y: 220, w: 20, h: 260 },
      { x: 380, y: 100, w: 20, h: 200 },
      { x: 380, y: 400, w: 20, h: 200 },
    ],
  },
  {
    shots: 5,
    targets: [
      { x: 510, y: 130 },
      { x: 510, y: 350 },
      { x: 510, y: 570 },
    ],
    walls: [
      { x: 180, y: 160, w: 20, h: 140 },
      { x: 180, y: 400, w: 20, h: 140 },
      { x: 350, y: 250, w: 20, h: 200 },
    ],
  },
  {
    shots: 6,
    targets: [
      { x: 160, y: 120 },
      { x: 490, y: 140 },
      { x: 490, y: 560 },
      { x: 160, y: 580 },
    ],
    walls: [
      { x: 270, y: 190, w: 120, h: 20 },
      { x: 270, y: 490, w: 120, h: 20 },
      { x: 320, y: 290, w: 20, h: 120 },
    ],
  },
  {
    shots: 6,
    targets: [
      { x: 330, y: 130 },
      { x: 520, y: 270 },
      { x: 520, y: 450 },
      { x: 330, y: 580 },
    ],
    walls: [
      { x: 170, y: 110, w: 20, h: 180 },
      { x: 170, y: 410, w: 20, h: 180 },
      { x: 420, y: 180, w: 20, h: 340 },
    ],
  },
  {
    shots: 6,
    targets: [
      { x: 280, y: 120 },
      { x: 515, y: 130 },
      { x: 515, y: 350 },
      { x: 515, y: 570 },
      { x: 280, y: 590 },
    ],
    walls: [
      { x: 180, y: 230, w: 20, h: 240 },
      { x: 360, y: 150, w: 20, h: 160 },
      { x: 360, y: 400, w: 20, h: 160 },
      { x: 440, y: 290, w: 20, h: 120 },
    ],
  },
];

export class RicochetGame implements GameInstance {
  private ctx!: GameContext;
  private gunPos: Vector2 = new Vector2(60, 350);
  private aimAngle: number = 0;
  private aimDir: number = 0;
  private bulletPos: Vector2 | null = null;
  private bulletVel: Vector2 | null = null;
  private bulletBounces: number = 0;
  private readonly maxBounces: number = 10;
  private targets: Target[] = [];
  private walls: ObstacleWall[] = [];
  private shotsRemaining: number = 5;
  private score: number = 0;
  private level: number = 1;
  private isWon: boolean = false;
  private isCampaignWon: boolean = false;
  private winTimer: number = 0;
  private gameOver: boolean = false;
  private isPaused: boolean = false;
  private animTime: number = 0;

  public init(ctx: GameContext): void {
    this.ctx = ctx;
    this.reset();
  }

  public reset(seed?: number): void {
    if (seed !== undefined) this.ctx.random.reset(seed);
    this.score = 0;
    this.level = 1;
    this.isCampaignWon = false;
    this.ctx.particles.clear();
    this.loadLevel(1);
  }

  private loadLevel(lvl: number): void {
    const cfg = RICOCHET_LEVELS[(lvl - 1) % RICOCHET_LEVELS.length];
    this.gunPos = new Vector2(60, 350);
    this.aimAngle = 0;
    this.aimDir = 0;
    this.bulletPos = null;
    this.bulletVel = null;
    this.shotsRemaining = cfg.shots;
    this.isWon = false;
    this.winTimer = 0;
    this.gameOver = false;
    this.isPaused = false;
    this.targets = cfg.targets.map((t) => ({
      pos: new Vector2(t.x, t.y),
      radius: t.r ?? 20,
      hit: false,
    }));
    this.walls = cfg.walls.map((w) => ({ ...w }));
  }

  private addParticles(x: number, y: number, color: string, count = 8): void {
    this.ctx.particles.emitBurst(x, y, count, [color, "#FFFFFF"], 40, 140);
  }

  private shoot(): void {
    if (this.bulletPos || this.shotsRemaining <= 0 || this.isWon || this.gameOver) return;

    this.shotsRemaining--;
    this.bulletPos = new Vector2(this.gunPos.x + Math.cos(this.aimAngle) * 36, this.gunPos.y + Math.sin(this.aimAngle) * 36);
    const speed = 720;
    this.bulletVel = new Vector2(Math.cos(this.aimAngle) * speed, Math.sin(this.aimAngle) * speed);
    this.bulletBounces = 0;
    this.addParticles(this.bulletPos.x, this.bulletPos.y, "#00F0FF", 8);
    this.ctx.audio.playLaser();
  }

  public update(dt: number): void {
    this.ctx.particles.update(dt);
    if (this.isPaused) return;
    this.animTime += dt;

    if (this.isWon) {
      if (!this.isCampaignWon) {
        this.winTimer -= dt;
        if (this.winTimer <= 0) {
          this.level++;
          this.loadLevel(this.level);
        }
      }
      return;
    }

    const ptr = this.ctx.input.getPointer();
    if (ptr.isInside && !this.gameOver) {
      const dx = ptr.x - this.gunPos.x;
      const dy = ptr.y - this.gunPos.y;
      if (Math.hypot(dx, dy) > 10) {
        this.aimAngle = Math.atan2(dy, dx);
      }
      if (ptr.justPressed) {
        this.shoot();
      }
    }

    if (this.aimDir !== 0) {
      this.aimAngle += this.aimDir * 2.5 * dt;
    }

    if (this.bulletPos && this.bulletVel) {
      const steps = Math.max(1, Math.ceil((720 * dt) / 6));
      const subDt = dt / steps;

      for (let s = 0; s < steps; s++) {
        if (!this.bulletPos || !this.bulletVel) break;
        this.bulletPos.x += this.bulletVel.x * subDt;
        this.bulletPos.y += this.bulletVel.y * subDt;

        // Arena boundary bounces with position clamp
        if (this.bulletPos.x <= 20) {
          this.bulletPos.x = 20;
          this.bulletVel.x = Math.abs(this.bulletVel.x);
          this.bulletBounces++;
          this.addParticles(this.bulletPos.x, this.bulletPos.y, "#FFD84D", 4);
          this.ctx.audio.playHit();
        } else if (this.bulletPos.x >= 580) {
          this.bulletPos.x = 580;
          this.bulletVel.x = -Math.abs(this.bulletVel.x);
          this.bulletBounces++;
          this.addParticles(this.bulletPos.x, this.bulletPos.y, "#FFD84D", 4);
          this.ctx.audio.playHit();
        }
        if (this.bulletPos.y <= 70) {
          this.bulletPos.y = 70;
          this.bulletVel.y = Math.abs(this.bulletVel.y);
          this.bulletBounces++;
          this.addParticles(this.bulletPos.x, this.bulletPos.y, "#FFD84D", 4);
          this.ctx.audio.playHit();
        } else if (this.bulletPos.y >= 650) {
          this.bulletPos.y = 650;
          this.bulletVel.y = -Math.abs(this.bulletVel.y);
          this.bulletBounces++;
          this.addParticles(this.bulletPos.x, this.bulletPos.y, "#FFD84D", 4);
          this.ctx.audio.playHit();
        }

        // Wall bounces with instant axis separation
        for (const w of this.walls) {
          if (
            this.bulletPos.x >= w.x &&
            this.bulletPos.x <= w.x + w.w &&
            this.bulletPos.y >= w.y &&
            this.bulletPos.y <= w.y + w.h
          ) {
            const toLeft = Math.abs(this.bulletPos.x - w.x);
            const toRight = Math.abs(this.bulletPos.x - (w.x + w.w));
            const toTop = Math.abs(this.bulletPos.y - w.y);
            const toBottom = Math.abs(this.bulletPos.y - (w.y + w.h));
            const minD = Math.min(toLeft, toRight, toTop, toBottom);

            if (minD === toLeft) {
              this.bulletPos.x = w.x - 0.5;
              this.bulletVel.x = -Math.abs(this.bulletVel.x);
            } else if (minD === toRight) {
              this.bulletPos.x = w.x + w.w + 0.5;
              this.bulletVel.x = Math.abs(this.bulletVel.x);
            } else if (minD === toTop) {
              this.bulletPos.y = w.y - 0.5;
              this.bulletVel.y = -Math.abs(this.bulletVel.y);
            } else {
              this.bulletPos.y = w.y + w.h + 0.5;
              this.bulletVel.y = Math.abs(this.bulletVel.y);
            }

            this.bulletBounces++;
            this.addParticles(this.bulletPos.x, this.bulletPos.y, "#38BDF8", 6);
            this.ctx.audio.playHit();
            break;
          }
        }

        // Target collisions
        for (const t of this.targets) {
          if (!t.hit && Math.hypot(t.pos.x - this.bulletPos.x, t.pos.y - this.bulletPos.y) < t.radius + 5) {
            t.hit = true;
            this.score += 500 * (this.bulletBounces + 1);
            this.addParticles(t.pos.x, t.pos.y, "#22C55E", 16);
            this.ctx.audio.playExplosion();
          }
        }

        if (this.bulletBounces >= this.maxBounces) {
          this.bulletPos = null;
          this.bulletVel = null;
          break;
        }
      }

      if (this.bulletPos && this.ctx.random.next() > 0.4) {
        this.addParticles(this.bulletPos.x, this.bulletPos.y, "#00F0FF", 1);
      }

      if (this.targets.every((t) => t.hit)) {
        this.isWon = true;
        this.score += this.shotsRemaining * 1000;
        this.ctx.audio.playVictory();
        if (this.level >= RICOCHET_LEVELS.length) {
          this.isCampaignWon = true;
          this.score += 3000;
          this.ctx.session.endSession("won");
        } else {
          this.winTimer = 1.5;
        }
      } else if (!this.bulletPos && this.shotsRemaining <= 0) {
        this.gameOver = true;
        this.ctx.audio.playGameOver();
        this.ctx.session.endSession("lost");
      }
    }
  }

  public handleInput(action: GameAction, isPressed: boolean): void {
    if (this.isPaused) return;
    if (action === "MOVE_UP") this.aimDir = isPressed ? -1 : 0;
    if (action === "MOVE_DOWN") this.aimDir = isPressed ? 1 : 0;

    if (action === "ACTION_PRIMARY" && isPressed) {
      this.shoot();
    }

    if (action === "RESTART" && isPressed) this.reset();
  }

  public pause(): void {
    this.isPaused = true;
    this.aimDir = 0;
  }
  public resume(): void { this.isPaused = false; }
  public destroy(): void { this.ctx.particles.clear(); }
  public getScore(): number { return this.score; }
  public getLevel(): number { return this.level; }
  public getTelemetry(): HudMetric[] {
    return [
      { label: "LEVEL", value: `${this.level}/${RICOCHET_LEVELS.length}`, accent: "cyan" },
      { label: "SHOTS", value: this.shotsRemaining },
      { label: "TARGETS", value: this.targets.filter((t) => !t.hit).length },
    ];
  }

  public render(renderer: Renderer): void {
    const pr = renderer as PixelRenderer;
    pr.clear("#040714");

    const w = renderer.getWidth();
    const h = renderer.getHeight();

    // 1. Cyber Target Chamber Grid
    pr.drawGrid(8, 9, 65, "rgba(0, 240, 255, 0.04)", 40, 70);

    // Arena Perimeter Bounds
    pr.drawRect(20, 70, 560, 580, "#1e293b", false);
    pr.drawRect(21, 71, 558, 578, "rgba(0, 240, 255, 0.15)", false);

    // 2. Reflective Metal Obstacle Walls
    for (const wl of this.walls) {
      pr.drawPixelBlock(wl.x, wl.y, wl.w, "#334155", "#64748B", "#0F172A");
      pr.drawRect(wl.x, wl.y, wl.w, wl.h, "#00F0FF", false);
    }

    // 3. Draw Laser Aim Trajectory Sight
    const sightLen = 80;
    pr.drawLine(
      this.gunPos.x,
      this.gunPos.y,
      this.gunPos.x + Math.cos(this.aimAngle) * sightLen,
      this.gunPos.y + Math.sin(this.aimAngle) * sightLen,
      "rgba(0, 240, 255, 0.4)",
      2
    );

    // 4. Draw Targets
    for (const t of this.targets) {
      const col = t.hit ? "#334155" : "#EF4444";
      const pulse = !t.hit ? Math.sin(this.animTime * 6 + t.pos.x) * 2 : 0;

      pr.drawCircle(t.pos.x, t.pos.y, t.radius + pulse, col, true);
      pr.drawCircle(t.pos.x, t.pos.y, t.radius * 0.65, "#FFFFFF", true);
      pr.drawCircle(t.pos.x, t.pos.y, t.radius * 0.3, col, true);
    }

    // 5. Draw Active High-Velocity Bullet
    if (this.bulletPos) {
      pr.drawCircle(this.bulletPos.x, this.bulletPos.y, 6, "#00F0FF", true);
      pr.drawCircle(this.bulletPos.x, this.bulletPos.y, 3, "#FFFFFF", true);
    }

    // 6. Particles
    this.ctx.particles.render(pr);

    // 7. Draw Cannon Turret at left
    pr.drawCircle(this.gunPos.x, this.gunPos.y, 18, "#1E293B", true);
    pr.drawCircle(this.gunPos.x, this.gunPos.y, 14, "#0284C7", true);
    // Barrel
    const bx = this.gunPos.x + Math.cos(this.aimAngle) * 28;
    const by = this.gunPos.y + Math.sin(this.aimAngle) * 28;
    pr.drawLine(this.gunPos.x, this.gunPos.y, bx, by, "#38BDF8", 6);

    // 8. Top HUD
    pr.drawRect(0, 0, w, 52, "#080e1c", true);
    pr.drawLine(0, 52, w, 52, "#1e293b", 1);
    pr.drawText(`SHOTS: ${"●".repeat(Math.max(0, this.shotsRemaining))}`, 20, 32, { size: 13, color: "#ffd84d", font: "monospace" });
    pr.drawText(`SCORE: ${this.score}`, w / 2, 32, { size: 13, color: "#4de8e8", align: "center", font: "monospace" });
    const targetsLeft = this.targets.filter((t) => !t.hit).length;
    pr.drawText(`TARGETS: ${targetsLeft} LEFT`, w - 20, 32, { size: 13, color: "#22c55e", align: "right", font: "monospace" });

    // Bottom Controls Bar
    pr.drawRect(0, h - 45, w, 45, "#080e1c", true);
    pr.drawLine(0, h - 45, w, h - 45, "#1e293b", 1);
    pr.drawText("[UP/DOWN] Aim Cannon  •  [SPACE] Fire Ricochet Bullet  •  [R] Reset", 20, h - 18, { size: 11, color: "#94a3b8", font: "monospace" });

    if (this.isWon) {
      pr.drawRect(0, h / 2 - 45, w, 90, "rgba(8,14,28,0.95)", true);
      pr.drawRect(0, h / 2 - 45, w, 90, "#22c55e", false);
      pr.drawText(this.isCampaignWon ? "ALL SECTORS CLEARED — VICTORY!" : `LEVEL ${this.level} CLEARED!`, w / 2, h / 2 - 10, { size: 18, color: "#22c55e", align: "center", font: "monospace" });
      pr.drawText(this.isCampaignWon ? "PRESS [R] TO PLAY AGAIN" : "NEXT RICOCHET CHAMBER INCOMING...", w / 2, h / 2 + 18, { size: 12, color: "#cbd5e1", align: "center", font: "monospace" });
    } else if (this.gameOver) {
      pr.drawRect(0, h / 2 - 45, w, 90, "rgba(8,14,28,0.95)", true);
      pr.drawRect(0, h / 2 - 45, w, 90, "#ef4444", false);
      pr.drawText("OUT OF AMMO — GAME OVER", w / 2, h / 2 - 10, { size: 20, color: "#ef4444", align: "center", font: "monospace" });
      pr.drawText("PRESS [R] TO RETRY", w / 2, h / 2 + 18, { size: 12, color: "#cbd5e1", align: "center", font: "monospace" });
    }
  }
}
