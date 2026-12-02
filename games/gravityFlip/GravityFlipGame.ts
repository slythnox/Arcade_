import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { PixelRenderer } from "../../engine/rendering/PixelRenderer";
import type { GameAction, HudMetric } from "../../core/types/game";

interface Obstacle {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  isCeiling: boolean;
  type: "spike" | "laser_gate" | "barrier";
}

interface TrailParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

export class GravityFlipGame implements GameInstance {
  private ctx!: GameContext;
  private nextObsId = 1;

  private playerX = 120;
  private playerY = 534;
  private playerVy = 0;
  private gravityDir = 1;
  private isGrounded = true;
  private rotationAngle = 0;

  private speed = 420;
  private readonly maxSpeed = 780;
  private obstacles: Obstacle[] = [];
  private trailParticles: TrailParticle[] = [];

  private nextChamberX = 640;
  private score = 0;
  private flipsCount = 0;
  private multiplier = 1;

  private gameOver = false;
  private isPaused = false;
  private time = 0;
  private flipFlash = 0;
  private screenShake = 0;

  private readonly floorY = 560;
  private readonly ceilY = 130;

  public init(ctx: GameContext): void {
    this.ctx = ctx;
    this.reset();
  }

  public reset(seed?: number): void {
    if (seed !== undefined) this.ctx.random.reset(seed);
    this.ctx.particles.clear();
    this.nextObsId = 1;
    this.playerX = 120;
    this.playerY = this.floorY - 26;
    this.playerVy = 0;
    this.gravityDir = 1;
    this.isGrounded = true;
    this.rotationAngle = 0;

    this.speed = 420;
    this.obstacles = [];
    this.trailParticles = [];
    this.nextChamberX = 620;
    this.score = 0;
    this.flipsCount = 0;
    this.multiplier = 1;

    this.time = 0;
    this.flipFlash = 0;
    this.screenShake = 0;
    this.gameOver = false;
    this.isPaused = false;
  }

  public flipGravity(): void {
    if (this.gameOver || this.isPaused || !this.isGrounded) return;

    this.gravityDir *= -1;
    this.isGrounded = false;
    this.flipFlash = 0.3;
    this.screenShake = 0.25;
    this.flipsCount++;
    this.multiplier = Math.min(4, 1 + Math.floor(this.flipsCount / 10));
    this.score += 50 * this.multiplier;
    this.ctx.audio?.playRotate?.();

    this.ctx.particles.emitBurst(this.playerX + 12, this.playerY + 12, 16, ["#00F0FF", "#38BDF8", "#FFFFFF"], 60, 200);
    this.ctx.particles.emitText("INVERT!", this.playerX + 12, this.playerY - 18 * this.gravityDir, "#00F0FF", 12);
  }

  private spawnValidatedChamber(): void {
    // Guaranteed minimum gap >= speed * flightTime (approx 0.56s + safety margin)
    const minSpacing = Math.max(260, this.speed * 0.68);
    const pattern = Math.floor(this.ctx.random.next() * 4);
    const x0 = Math.max(640, this.nextChamberX);

    if (pattern === 0) {
      // Floor spike followed by ceiling spike at safe flip spacing
      this.obstacles.push({
        id: this.nextObsId++,
        x: x0,
        y: this.floorY - 56,
        width: 34,
        height: 56,
        isCeiling: false,
        type: "spike",
      });
      this.obstacles.push({
        id: this.nextObsId++,
        x: x0 + minSpacing,
        y: this.ceilY,
        width: 34,
        height: 56,
        isCeiling: true,
        type: "spike",
      });
      this.nextChamberX = x0 + minSpacing * 2;
    } else if (pattern === 1) {
      // Laser gate on floor or ceiling
      const isCeiling = this.ctx.random.next() < 0.5;
      const h = 76;
      this.obstacles.push({
        id: this.nextObsId++,
        x: x0,
        y: isCeiling ? this.ceilY : this.floorY - h,
        width: 26,
        height: h,
        isCeiling,
        type: "laser_gate",
      });
      this.nextChamberX = x0 + minSpacing;
    } else if (pattern === 2) {
      // Twin staggered barrier blocks on same lane
      const isCeiling = this.ctx.random.next() < 0.5;
      const h = 58;
      this.obstacles.push({
        id: this.nextObsId++,
        x: x0,
        y: isCeiling ? this.ceilY : this.floorY - h,
        width: 28,
        height: h,
        isCeiling,
        type: "barrier",
      });
      this.nextChamberX = x0 + minSpacing * 1.1;
    } else {
      // Rhythm double alternation
      this.obstacles.push({
        id: this.nextObsId++,
        x: x0,
        y: this.floorY - 62,
        width: 32,
        height: 62,
        isCeiling: false,
        type: "spike",
      });
      this.obstacles.push({
        id: this.nextObsId++,
        x: x0 + minSpacing,
        y: this.ceilY,
        width: 26,
        height: 70,
        isCeiling: true,
        type: "laser_gate",
      });
      this.nextChamberX = x0 + minSpacing * 2.05;
    }
  }

  private checkTriangleHit(
    px: number,
    py: number,
    pw: number,
    ph: number,
    obs: Obstacle
  ): boolean {
    if (obs.type !== "spike") {
      return px + pw > obs.x && px < obs.x + obs.width && py + ph > obs.y && py < obs.y + obs.height;
    }
    // Tapered triangular spike collision: width narrows linearly toward the tip
    if (px + pw <= obs.x || px >= obs.x + obs.width || py + ph <= obs.y || py >= obs.y + obs.height) {
      return false;
    }
    const sampleY = obs.isCeiling ? Math.min(obs.y + obs.height, py) : Math.max(obs.y, py + ph);
    const norm = obs.isCeiling
      ? 1 - Math.max(0, Math.min(1, (sampleY - obs.y) / obs.height))
      : Math.max(0, Math.min(1, (sampleY - obs.y) / obs.height));
    const halfSpan = (obs.width * 0.45) * norm + 3;
    const cx = obs.x + obs.width / 2;
    return px + pw > cx - halfSpan && px < cx + halfSpan;
  }

  public update(dt: number): void {
    this.ctx.particles.update(dt);
    if (this.gameOver || this.isPaused) return;

    this.time += dt;
    if (this.flipFlash > 0) this.flipFlash = Math.max(0, this.flipFlash - dt * 2);
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 3);

    const ptr = this.ctx.input.getPointer();
    if (ptr.justPressed && ptr.isInside) {
      this.flipGravity();
    }

    if (this.isGrounded) {
      this.rotationAngle = 0;
      if (this.ctx.random.next() < 0.35) {
        this.trailParticles.push({
          x: this.playerX + 4,
          y: this.gravityDir === 1 ? this.floorY : this.ceilY,
          vx: -this.speed * 0.4 + (this.ctx.random.next() - 0.5) * 60,
          vy: -this.gravityDir * (20 + this.ctx.random.next() * 40),
          life: 0.35,
          maxLife: 0.35,
          color: "#34D399",
        });
      }
    } else {
      this.rotationAngle += this.gravityDir * dt * 10;
      this.trailParticles.push({
        x: this.playerX + 10,
        y: this.playerY + 12,
        vx: -this.speed * 0.5,
        vy: (this.ctx.random.next() - 0.5) * 40,
        life: 0.3,
        maxLife: 0.3,
        color: "#00F0FF",
      });
    }

    for (let i = this.trailParticles.length - 1; i >= 0; i--) {
      const p = this.trailParticles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) this.trailParticles.splice(i, 1);
    }

    const gravityForce = 2400 * this.gravityDir;
    this.playerVy += gravityForce * dt;
    this.playerY += this.playerVy * dt;

    if (this.gravityDir === 1 && this.playerY >= this.floorY - 26) {
      this.playerY = this.floorY - 26;
      this.playerVy = 0;
      if (!this.isGrounded) {
        this.isGrounded = true;
        this.ctx.particles.emitBurst(this.playerX + 12, this.floorY, 8, ["#34D399", "#FFFFFF"], 30, 90);
      }
    } else if (this.gravityDir === -1 && this.playerY <= this.ceilY + 2) {
      this.playerY = this.ceilY + 2;
      this.playerVy = 0;
      if (!this.isGrounded) {
        this.isGrounded = true;
        this.ctx.particles.emitBurst(this.playerX + 12, this.ceilY, 8, ["#34D399", "#FFFFFF"], 30, 90);
      }
    } else {
      this.isGrounded = false;
    }

    this.nextChamberX -= this.speed * dt;
    if (this.nextChamberX <= 660) {
      this.spawnValidatedChamber();
    }

    const px = this.playerX + 6;
    const py = this.playerY + 3;
    const pw = 16;
    const ph = 20;

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      obs.x -= this.speed * dt;
      if (obs.x < -60) {
        this.obstacles.splice(i, 1);
        this.score += 150;
        continue;
      }

      if (this.checkTriangleHit(px, py, pw, ph, obs)) {
        this.gameOver = true;
        this.screenShake = 0.8;
        this.ctx.audio?.playExplosion?.();
        this.ctx.particles.emitBurst(this.playerX + 12, this.playerY + 12, 40, ["#EF4444", "#F59E0B", "#FFFFFF"], 120, 360);
        this.ctx.session.endSession("lost");
        break;
      }
    }

    this.score += Math.round(dt * (this.speed * 0.25));
    this.speed = Math.min(this.maxSpeed, this.speed + dt * 6.5);
  }

  public handleInput(action: GameAction, isPressed: boolean): void {
    if (!isPressed || this.isPaused) return;
    if (action === "RESTART") {
      this.reset();
      return;
    }
    if (this.gameOver) return;

    if (action === "ACTION_PRIMARY" || action === "MOVE_UP" || action === "MOVE_DOWN" || action === "CONFIRM") {
      this.flipGravity();
    }
  }

  public pause(): void { this.isPaused = true; }
  public resume(): void { this.isPaused = false; }
  public destroy(): void { this.ctx.particles.clear(); }
  public getScore(): number { return this.score; }
  public getLevel(): number { return Math.floor(this.speed / 100); }

  public getTelemetry(): HudMetric[] {
    return [
      { label: "SPEED", value: `${Math.round(this.speed)}`, accent: "cyan" },
      { label: "FLIPS", value: this.flipsCount, accent: "yellow" },
      { label: "MULT", value: `${this.multiplier}x`, accent: "green" },
    ];
  }

  private drawCustomRunner(pr: PixelRenderer): void {
    const cx = this.playerX + 12;
    const cy = this.playerY + 13;
    const stride = this.isGrounded ? Math.sin(this.time * 22) * 5 : 0;
    pr.save();
    pr.translate(cx, cy);
    pr.scale(1, this.gravityDir);

    // Energy scarf ribbon trailing behind visor
    pr.drawRect(-18, -8, 12, 4, "#00F0FF", true);
    // Core torso + cyan visor
    pr.drawRect(-7, -10, 14, 16, "#E2E8F0", true);
    pr.drawRect(0, -8, 8, 5, "#00F0FF", true);
    // Articulated thruster boots
    pr.drawRect(-6 + stride, 6, 5, 7, "#34D399", true);
    pr.drawRect(2 - stride, 6, 5, 7, "#34D399", true);
    pr.restore();
  }

  public render(renderer: Renderer): void {
    const pr = renderer as PixelRenderer;
    const ctx2d = pr.getContext?.() as CanvasRenderingContext2D | null;
    const w = pr.getWidth();
    const h = pr.getHeight();

    pr.save();
    if (this.screenShake > 0) {
      pr.translate(Math.sin(this.time * 90) * this.screenShake * 6, Math.cos(this.time * 80) * this.screenShake * 6);
    }

    pr.clear("#08061C");
    pr.drawGrid(8, 10, 60, "rgba(99, 102, 241, 0.06)", (this.time * this.speed * 0.3) % 60, 0);

    if (this.flipFlash > 0) {
      pr.drawRect(0, 0, w, h, `rgba(0, 240, 255, ${this.flipFlash * 0.35})`, true);
    }

    const railOffset = (this.time * this.speed) % 40;
    pr.drawRect(0, this.floorY, w, 140, "#0F172A", true);
    pr.drawRect(0, this.floorY, w, 6, "#34D399", true);
    pr.drawRect(0, 0, w, this.ceilY, "#0F172A", true);
    pr.drawRect(0, this.ceilY - 6, w, 6, "#34D399", true);
    for (let rx = -railOffset; rx < w; rx += 40) {
      pr.drawRect(rx + 4, this.floorY + 2, 8, 3, "#FEF08A", true);
      pr.drawRect(rx + 4, this.ceilY - 5, 8, 3, "#FEF08A", true);
    }

    for (const obs of this.obstacles) {
      if (obs.type === "spike") {
        if (ctx2d) {
          ctx2d.fillStyle = "#EF4444";
          ctx2d.beginPath();
          if (obs.isCeiling) {
            ctx2d.moveTo(obs.x, obs.y);
            ctx2d.lineTo(obs.x + obs.width, obs.y);
            ctx2d.lineTo(obs.x + obs.width / 2, obs.y + obs.height);
          } else {
            ctx2d.moveTo(obs.x + obs.width / 2, obs.y);
            ctx2d.lineTo(obs.x + obs.width, obs.y + obs.height);
            ctx2d.lineTo(obs.x, obs.y + obs.height);
          }
          ctx2d.closePath();
          ctx2d.fill();
        } else {
          pr.drawRect(obs.x, obs.y, obs.width, obs.height, "#EF4444", true);
        }
      } else if (obs.type === "laser_gate") {
        pr.drawRect(obs.x, obs.y, obs.width, obs.height, "rgba(239, 68, 68, 0.25)", true);
        pr.drawRect(obs.x + 4, obs.y, obs.width - 8, obs.height, "#F43F5E", true);
        pr.drawRect(obs.x + 8, obs.y, obs.width - 16, obs.height, "#FFFFFF", true);
      } else {
        pr.drawRect(obs.x, obs.y, obs.width, obs.height, "#1E1B4B", true);
        pr.drawRect(obs.x, obs.y, obs.width, obs.height, "#A855F7", false);
      }
    }

    for (const p of this.trailParticles) {
      pr.drawCircle(p.x, p.y, 3 * (p.life / p.maxLife), p.color, true);
    }

    this.drawCustomRunner(pr);
    this.ctx.particles.render(pr);
    pr.restore();

    pr.drawRect(12, 12, w - 24, 42, "rgba(8, 14, 28, 0.94)", true);
    pr.drawRect(12, 12, w - 24, 42, "#34D399", false);
    pr.drawText(`DISTANCE: ${this.score}M`, 24, 28, { size: 13, color: "#FFD84D", font: "monospace" });
    pr.drawText(`FLIPS: ${this.flipsCount}`, w / 2, 28, { size: 12, color: "#00F0FF", align: "center", font: "monospace" });
    pr.drawText(`${Math.round(this.speed)} PX/S`, w - 24, 28, { size: 13, color: "#34D399", align: "right", font: "monospace" });

    pr.drawRect(16, h - 28, 300, 18, "rgba(8, 14, 28, 0.9)", true);
    pr.drawText("[CLICK / SPACE: INVERT GRAVITY  •  R: RETRY]", 166, h - 15, { size: 8, color: "#CBD5E1", align: "center", font: "monospace" });

    if (this.gameOver) {
      pr.drawRect(0, h / 2 - 48, w, 96, "rgba(8, 14, 28, 0.96)", true);
      pr.drawRect(0, h / 2 - 48, w, 96, "#EF4444", false);
      pr.drawText("POLARITY COLLISION — RUN TERMINATED", w / 2, h / 2 - 12, { size: 18, color: "#EF4444", align: "center", font: "monospace" });
      pr.drawText("PRESS [R] TO RETRY RUN", w / 2, h / 2 + 18, { size: 12, color: "#CBD5E1", align: "center", font: "monospace" });
    }
  }
}
