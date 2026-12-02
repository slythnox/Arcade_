import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { PixelRenderer } from "../../engine/rendering/PixelRenderer";
import type { GameAction, HudMetric } from "../../core/types/game";
import { ValueNoise } from "../../core/math/noise";

interface ForestObject {
  worldX: number;
  worldY: number;
  height: number;
  health: number;
  maxHealth: number;
  destroyed: boolean;
  type: "small" | "large" | "gift" | "rock";
}

interface WoodDebris {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
}

interface Snowflake {
  x: number;
  y: number;
  speed: number;
  drift: number;
  size: number;
}

export class InfiniteForestGame implements GameInstance {
  private ctx!: GameContext;
  private noise!: ValueNoise;
  private scrollX = 0;
  private tractorX = 140;
  private tractorY = 400;
  private tractorVy = 0;
  private isGrounded = true;

  private speed = 0;
  private readonly maxSpeed = 390;
  private isDrivingForward = false;
  private isReversing = false;

  private level = 1;
  private readonly maxLevels = 4;
  private quota = 10;
  private treesCutInStage = 0;
  private fuel = 100;
  private lives = 3;
  private hitInvuln = 0;

  private grinderTier = 1;
  private readonly maxGrinderTier = 4;
  private grinderRadius = 18;
  private targetGrinderRadius = 18;

  private bonusScore = 0;
  private score = 0;
  private treesDestroyed = 0;
  private distance = 0;
  private stageClearTimer = 0;
  private isWon = false;
  private campaignWon = false;
  private gameOver = false;
  private isPaused = false;
  private animTime = 0;
  private wheelRotation = 0;
  private grinderRotation = 0;
  private isGrindingBlocked = false;

  private objects: ForestObject[] = [];
  private debrisList: WoodDebris[] = [];
  private snowflakes: Snowflake[] = [];

  public init(ctx: GameContext): void {
    this.ctx = ctx;
    this.reset();
  }

  public reset(seed?: number): void {
    if (seed !== undefined) this.ctx.random.reset(seed);
    this.ctx.particles.clear();
    this.noise = new ValueNoise(seed ?? 2026);
    this.scrollX = 0;
    this.tractorX = 140;
    this.tractorY = 400;
    this.tractorVy = 0;
    this.isGrounded = true;
    this.speed = 0;
    this.isDrivingForward = false;
    this.isReversing = false;

    this.level = 1;
    this.quota = 6 + this.level * 4;
    this.treesCutInStage = 0;
    this.fuel = 100;
    this.lives = 3;
    this.hitInvuln = 0;

    this.grinderTier = 1;
    this.grinderRadius = 18;
    this.targetGrinderRadius = 18;
    this.isGrindingBlocked = false;

    this.bonusScore = 0;
    this.score = 0;
    this.treesDestroyed = 0;
    this.distance = 0;
    this.stageClearTimer = 0;
    this.isWon = false;
    this.campaignWon = false;
    this.gameOver = false;
    this.isPaused = false;
    this.animTime = 0;
    this.wheelRotation = 0;
    this.grinderRotation = 0;
    this.objects = [];
    this.debrisList = [];

    this.snowflakes = Array.from({ length: 50 }, () => ({
      x: this.ctx.random.next() * 600,
      y: this.ctx.random.next() * 700,
      speed: 40 + this.ctx.random.next() * 80,
      drift: -20 - this.ctx.random.next() * 30,
      size: 1.5 + this.ctx.random.next() * 2.5,
    }));

    for (let x = 520; x < 4200; x += 280 + Math.floor(this.ctx.random.next() * 190)) {
      this.spawnObjectAt(x);
    }
  }

  private spawnObjectAt(worldX: number): void {
    const groundY = this.getGroundHeight(worldX);
    const rand = this.ctx.random.next();
    let type: ForestObject["type"] = "small";
    let maxHp = 40;
    let height = 62;

    if (rand > 0.84) {
      type = "gift";
      maxHp = 40;
    } else if (rand > 0.68) {
      type = "rock";
      maxHp = 999;
      height = 38;
    } else if (rand > 0.36) {
      type = "large";
      maxHp = 70;
      height = 84;
    }

    this.objects.push({
      worldX,
      worldY: groundY,
      height,
      health: maxHp,
      maxHealth: maxHp,
      destroyed: false,
      type,
    });
  }

  public upgradeGrinder(): void {
    if (this.gameOver || this.isPaused || this.grinderTier >= this.maxGrinderTier) return;
    if (this.bonusScore < 150) {
      this.ctx.particles.emitText("NEED 150 BONUS SCORE", this.tractorX + 64, this.tractorY - 25, "#F87171", 12);
      return;
    }
    this.bonusScore -= 150;
    this.grinderTier++;
    const tierRadii = [18, 25, 32, 40];
    this.targetGrinderRadius = tierRadii[this.grinderTier - 1];
    this.ctx.audio?.playPowerUp?.();
    this.ctx.particles.emitBurst(this.tractorX + 64, this.tractorY - 4, 24, ["#FACC15", "#38BDF8", "#FFFFFF"], 70, 200);
    this.ctx.particles.emitText(`SAW TIER ${this.grinderTier}!`, this.tractorX + 64, this.tractorY - 28, "#FACC15", 14);
  }

  private getGroundHeight(worldX: number): number {
    const n = this.noise.noise1D(worldX * 0.0018);
    const n2 = this.noise.noise1D(worldX * 0.006) * 0.25;
    return 480 + (n + n2) * 85;
  }

  private spawnSawdustChips(x: number, y: number, isGift: boolean, count = 4): void {
    const colors = isGift ? ["#EF4444", "#FBBF24", "#38BDF8", "#FFFFFF"] : ["#15803D", "#854D0E", "#FBBF24"];
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI / 2 + (this.ctx.random.next() - 0.5) * 2.4;
      const spd = 120 + this.ctx.random.next() * 240;
      this.debrisList.push({
        x: x + (this.ctx.random.next() - 0.5) * 8,
        y: y - 10 - this.ctx.random.next() * 25,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color: colors[Math.floor(this.ctx.random.next() * colors.length)],
        size: 2.5 + this.ctx.random.next() * 3.5,
        life: 0.45 + this.ctx.random.next() * 0.35,
      });
    }
  }

  public update(dt: number): void {
    this.ctx.particles.update(dt);
    if (this.gameOver || this.isPaused) return;
    this.animTime += dt;

    if (this.isWon && !this.campaignWon) {
      this.stageClearTimer += dt;
      if (this.stageClearTimer >= 1.8) {
        this.stageClearTimer = 0;
        this.isWon = false;
        this.level++;
        this.quota = 6 + this.level * 4;
        this.treesCutInStage = 0;
        this.fuel = Math.min(100, this.fuel + 45);
      }
      return;
    }
    if (this.campaignWon) return;

    if (this.hitInvuln > 0) this.hitInvuln = Math.max(0, this.hitInvuln - dt);

    // Fuel Drain
    this.fuel -= (this.isDrivingForward ? 3.0 : 1.3) * dt;
    if (this.fuel <= 0) {
      this.fuel = 0;
      this.gameOver = true;
      this.ctx.audio?.playGameOver?.();
      this.ctx.session.endSession("lost");
      return;
    }

    this.grinderRadius += (this.targetGrinderRadius - this.grinderRadius) * Math.min(1, dt * 10);
    this.isGrindingBlocked = false;
    const grinderContactX = this.tractorX + 50 + this.grinderRadius;
    const tierDmgMultipliers = [1.0, 1.8, 2.8, 4.2];
    const currentGrindDmgRate = 120 * tierDmgMultipliers[this.grinderTier - 1];

    for (const obj of this.objects) {
      if (obj.destroyed) continue;
      const screenX = obj.worldX - this.scrollX;

      if (obj.type === "rock") {
        if (this.hitInvuln <= 0 && Math.abs(screenX - (this.tractorX + 20)) < 32 && Math.abs(obj.worldY - (this.tractorY + 28)) < 32) {
          this.lives--;
          this.hitInvuln = 1.4;
          this.speed = -120;
          this.ctx.audio?.playExplosion?.();
          this.ctx.particles.emitBurst(this.tractorX + 20, this.tractorY + 20, 22, ["#EF4444", "#FACC15"], 70, 200);
          this.ctx.particles.emitText("BOULDER IMPACT!", this.tractorX + 20, this.tractorY - 24, "#EF4444", 14);
          if (this.lives <= 0) {
            this.gameOver = true;
            this.ctx.audio?.playGameOver?.();
            this.ctx.session.endSession("lost");
            return;
          }
        }
        continue;
      }

      if (screenX >= grinderContactX - 14 && screenX <= grinderContactX + 32) {
        if (Math.abs(obj.worldY - (this.tractorY + 28)) < 65) {
          this.isGrindingBlocked = true;
          obj.health -= currentGrindDmgRate * dt;
          this.spawnSawdustChips(screenX, obj.worldY, obj.type === "gift", 2 + this.grinderTier);
          if (this.ctx.random.next() < 0.25) this.ctx.audio?.playHit?.();

          if (obj.health <= 0) {
            obj.destroyed = true;
            this.treesDestroyed++;
            this.treesCutInStage++;
            const pts = obj.type === "gift" ? 350 : 150;
            this.bonusScore += pts;
            if (obj.type === "gift") {
              this.fuel = Math.min(100, this.fuel + 22);
              this.ctx.particles.emitText("+22 FUEL & +350", screenX, obj.worldY - 30, "#FACC15", 13);
            } else {
              this.fuel = Math.min(100, this.fuel + 6);
            }
            this.ctx.audio?.playExplosion?.();
            this.spawnSawdustChips(screenX, obj.worldY, obj.type === "gift", 14);

            if (this.treesCutInStage >= this.quota) {
              this.isWon = true;
              this.bonusScore += 1000 * this.level;
              this.score = Math.floor(this.distance / 8) + this.bonusScore;
              this.ctx.audio?.playVictory?.();
              if (this.level >= this.maxLevels) {
                this.campaignWon = true;
                this.ctx.session.endSession("won");
              }
              return;
            }
          }
          break;
        }
      }
    }

    let targetSpeed = 0;
    if (this.isGrindingBlocked) targetSpeed = 0;
    else if (this.isDrivingForward) targetSpeed = this.maxSpeed;
    else if (this.isReversing) targetSpeed = -140;

    this.speed += (targetSpeed - this.speed) * Math.min(1, dt * (this.isGrindingBlocked ? 20 : 6));
    this.wheelRotation += this.speed * dt * 0.08;
    this.grinderRotation += dt * (this.isGrindingBlocked ? 60 : 35);

    this.scrollX = Math.max(0, this.scrollX + this.speed * dt);
    if (this.speed > 0) this.distance += this.speed * dt;
    this.score = Math.floor(this.distance / 8) + this.bonusScore;

    this.tractorVy += 1600 * dt;
    this.tractorY += this.tractorVy * dt;
    const currentGround = this.getGroundHeight(this.scrollX + this.tractorX);
    if (this.tractorY >= currentGround - 28) {
      this.tractorY = currentGround - 28;
      this.tractorVy = 0;
      this.isGrounded = true;
    } else {
      this.isGrounded = false;
    }

    for (const snow of this.snowflakes) {
      snow.y += snow.speed * dt;
      snow.x += (snow.drift - this.speed * 0.2) * dt;
      if (snow.y > 700) {
        snow.y = -10;
        snow.x = this.ctx.random.next() * 600;
      }
      if (snow.x < -10) snow.x = 610;
    }

    const maxWorldX = this.scrollX + 900;
    const lastX = this.objects.length > 0 ? this.objects[this.objects.length - 1].worldX : 500;
    if (lastX < maxWorldX) {
      this.spawnObjectAt(lastX + 280 + Math.floor(this.ctx.random.next() * 190));
    }
    this.objects = this.objects.filter((o) => o.worldX > this.scrollX - 200);

    for (let i = this.debrisList.length - 1; i >= 0; i--) {
      const d = this.debrisList[i];
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy += 850 * dt;
      d.life -= dt;
      if (d.life <= 0) this.debrisList.splice(i, 1);
    }
  }

  public handleInput(action: GameAction, isPressed: boolean): void {
    if (action === "RESTART" && isPressed) {
      this.reset();
      return;
    }
    if (this.isPaused || this.gameOver || this.campaignWon) {
      this.isDrivingForward = false;
      this.isReversing = false;
      return;
    }

    if (action === "MOVE_RIGHT") this.isDrivingForward = isPressed;
    else if (action === "MOVE_LEFT") this.isReversing = isPressed;
    else if ((action === "MOVE_UP" || action === "ACTION_PRIMARY") && isPressed && this.isGrounded) {
      this.tractorVy = -640;
      this.isGrounded = false;
      this.ctx.audio?.playMove?.();
    } else if ((action === "ACTION_SECONDARY" || action === "CONFIRM" || action === "ROTATE") && isPressed) {
      this.upgradeGrinder();
    }
  }

  public pause(): void {
    this.isPaused = true;
    this.isDrivingForward = false;
    this.isReversing = false;
  }

  public resume(): void { this.isPaused = false; }
  public destroy(): void { this.ctx.particles.clear(); }
  public getScore(): number { return this.score; }
  public getLevel(): number { return this.level; }
  public getLives(): number { return this.lives; }

  public getTelemetry(): HudMetric[] {
    return [
      { label: "QUOTA", value: `${this.treesCutInStage}/${this.quota}`, accent: "green" },
      { label: "FUEL", value: `${Math.ceil(this.fuel)}%`, accent: this.fuel > 30 ? "cyan" : "pink" },
      { label: "SAW", value: `T${this.grinderTier}`, accent: "yellow" },
    ];
  }

  public render(renderer: Renderer): void {
    const pr = renderer as PixelRenderer;
    const w = renderer.getWidth();
    const h = renderer.getHeight();

    pr.clear("#0A172E");

    for (const s of this.snowflakes) {
      pr.drawCircle(s.x, s.y, s.size, "rgba(255,255,255,0.6)", true);
    }

    // Optimized 12px terrain strips (~50 rects instead of ~600)
    const stripW = 12;
    for (let sx = 0; sx < w; sx += stripW) {
      const gy = this.getGroundHeight(this.scrollX + sx);
      pr.drawRect(sx, gy, stripW + 1, h - gy, "#E2E8F0", true);
      pr.drawRect(sx, gy + 14, stripW + 1, h - gy, "#94A3B8", true);
    }

    // Trees & Granite Boulders
    for (const obj of this.objects) {
      if (obj.destroyed) continue;
      const sx = obj.worldX - this.scrollX;
      if (sx < -60 || sx > w + 60) continue;

      if (obj.type === "rock") {
        pr.drawRect(sx - 18, obj.worldY - 26, 36, 26, "#475569", true);
        pr.drawRect(sx - 14, obj.worldY - 22, 28, 18, "#64748B", true);
      } else {
        pr.drawRect(sx - 6, obj.worldY - 20, 12, 20, "#78350F", true);
        const col = obj.type === "gift" ? "#FACC15" : obj.type === "large" ? "#15803D" : "#16A34A";
        pr.drawRect(sx - 20, obj.worldY - obj.height, 40, obj.height - 16, col, true);
        if (obj.type === "gift") {
          pr.drawCircle(sx, obj.worldY - obj.height - 8, 8, "#38BDF8", true);
        }
      }
    }

    // Tractor Chassis & Saw Mulcher
    const tx = this.tractorX;
    const ty = this.tractorY;
    if (!(this.hitInvuln > 0 && Math.floor(this.animTime * 16) % 2 === 0)) {
      pr.drawRect(tx - 16, ty - 28, 42, 32, "#DC2626", true);
      pr.drawRect(tx - 8, ty - 42, 24, 18, "#38BDF8", true);
      pr.drawCircle(tx - 10, ty + 14, 14, "#1E293B", true);
      pr.drawCircle(tx + 22, ty + 14, 14, "#1E293B", true);
      // Rotating front saw head
      const sawX = tx + 50;
      const sawY = ty + 8;
      pr.drawCircle(sawX, sawY, this.grinderRadius, "#94A3B8", true);
      pr.drawCircle(sawX, sawY, this.grinderRadius - 5, "#FACC15", false);
    }

    for (const d of this.debrisList) {
      pr.drawRect(d.x, d.y, d.size, d.size, d.color, true);
    }
    this.ctx.particles.render(pr);

    // HUD
    pr.drawRect(12, 12, w - 24, 42, "rgba(8, 14, 28, 0.94)", true);
    pr.drawRect(12, 12, w - 24, 42, "#38BDF8", false);
    pr.drawText(`SECTOR ${this.level}/${this.maxLevels} • QUOTA ${this.treesCutInStage}/${this.quota}`, 24, 28, {
      size: 12, color: "#34D399", font: "monospace",
    });
    pr.drawText(`FUEL: ${Math.ceil(this.fuel)}% • HP: ${"♥".repeat(Math.max(0, this.lives))}`, w - 24, 28, {
      size: 12, color: this.fuel < 30 ? "#EF4444" : "#FFD84D", align: "right", font: "monospace",
    });

    pr.drawRect(16, h - 26, w - 32, 18, "rgba(8, 14, 28, 0.9)", true);
    pr.drawText("[A/D: DRIVE  •  W/SPACE: JUMP BOULDERS  •  X/E: SAW UPGRADE (150)  •  R: RESET]", w / 2, h - 13, {
      size: 8.5, color: "#CBD5E1", align: "center", font: "monospace",
    });

    if (this.gameOver || this.isWon) {
      pr.drawRect(0, h / 2 - 48, w, 96, "rgba(8, 14, 28, 0.96)", true);
      pr.drawRect(0, h / 2 - 48, w, 96, this.isWon ? "#22C55E" : "#EF4444", false);
      pr.drawText(
        this.campaignWon ? "ALL FOREST QUOTAS COMPLETE!" : this.isWon ? `SECTOR ${this.level} CLEARED!` : "HARVEST FAILED — OUT OF FUEL / HULL",
        w / 2, h / 2 - 12, { size: 17, color: this.isWon ? "#22C55E" : "#EF4444", align: "center", font: "monospace" }
      );
      pr.drawText("PRESS [R] TO RESTART", w / 2, h / 2 + 18, { size: 12, color: "#CBD5E1", align: "center", font: "monospace" });
    }
  }
}
