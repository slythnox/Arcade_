import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { PixelRenderer } from "../../engine/rendering/PixelRenderer";
import type { GameAction, HudMetric } from "../../core/types/game";

interface EnemyShip {
  id: number;
  isLeft: boolean;
  x: number;
  y: number;
  vy: number;
  fireTimer: number;
  destroyed: boolean;
}

interface EnemyLaser {
  id: number;
  isLeft: boolean;
  x: number;
  y: number;
  vy: number;
}

interface WallHazard {
  id: number;
  isLeft: boolean;
  y: number;
  height: number;
}

interface SlashEffect {
  x: number;
  y: number;
  angle: number;
  timer: number;
  maxTime: number;
}

interface BiomeTheme {
  name: string;
  minAltitude: number;
  bgColor: string;
  wallBorder: string;
}

const BIOMES: BiomeTheme[] = [
  { name: "CYBER CANYON", minAltitude: 0, bgColor: "#090720", wallBorder: "#00F0FF" },
  { name: "SUNSET STRATOSPHERE", minAltitude: 500, bgColor: "#261136", wallBorder: "#F59E0B" },
  { name: "MIDNIGHT CLOUD VISTA", minAltitude: 1000, bgColor: "#060D1E", wallBorder: "#34D399" },
  { name: "COSMIC SKYLINE", minAltitude: 1500, bgColor: "#19062A", wallBorder: "#C084FC" },
];

export class WallRunnerGame implements GameInstance {
  private ctx!: GameContext;
  private nextEntityId = 1;

  private readonly leftWallEdge = 56;
  private readonly rightWallEdge = 544;

  private playerX = 56;
  private playerY = 540;
  private playerVx = 0;
  private currentWall: "left" | "right" | "midair" = "left";

  private health = 3;
  private invulnTimer = 0;
  private hurtFlashTimer = 0;
  private slashCooldown = 0;
  private parryTimer = 0;

  private activeSlashes: SlashEffect[] = [];
  private climbSpeed = 240;

  private enemyShips: EnemyShip[] = [];
  private enemyLasers: EnemyLaser[] = [];
  private wallHazards: WallHazard[] = [];

  private lastSpawnWall = false;
  private enemySpawnTimer = 0;
  private hazardSpawnTimer = 0;

  private score = 0;
  private altitude = 0;
  private combo = 1;
  private totalSlashed = 0;

  private gameOver = false;
  private isPaused = false;
  private animTime = 0;
  private screenShake = 0;

  public init(ctx: GameContext): void {
    this.ctx = ctx;
    this.reset();
  }

  public reset(seed?: number): void {
    if (seed !== undefined) this.ctx.random.reset(seed);
    this.ctx.particles.clear();
    this.nextEntityId = 1;
    this.playerX = this.leftWallEdge;
    this.playerY = 540;
    this.playerVx = 0;
    this.currentWall = "left";
    this.climbSpeed = 240;

    this.health = 3;
    this.invulnTimer = 0;
    this.hurtFlashTimer = 0;
    this.slashCooldown = 0;
    this.parryTimer = 0;

    this.score = 0;
    this.altitude = 0;
    this.combo = 1;
    this.totalSlashed = 0;
    this.enemySpawnTimer = 0;
    this.hazardSpawnTimer = 1.2;
    this.lastSpawnWall = false;

    this.gameOver = false;
    this.isPaused = false;
    this.animTime = 0;
    this.screenShake = 0;

    this.activeSlashes = [];
    this.enemyShips = [];
    this.enemyLasers = [];
    this.wallHazards = [];

    this.spawnEnemyShip(200, true);
  }

  private getCurrentBiome(): BiomeTheme {
    const cycleAlt = this.altitude % 2000;
    for (let i = BIOMES.length - 1; i >= 0; i--) {
      if (cycleAlt >= BIOMES[i].minAltitude) return BIOMES[i];
    }
    return BIOMES[0];
  }

  private spawnEnemyShip(y: number, forceLeft?: boolean): void {
    const isLeft = forceLeft !== undefined ? forceLeft : !this.lastSpawnWall;
    this.lastSpawnWall = isLeft;
    const spawnX = isLeft ? this.leftWallEdge + 26 : this.rightWallEdge - 26;

    this.enemyShips.push({
      id: this.nextEntityId++,
      isLeft,
      x: spawnX,
      y,
      vy: 105 + this.ctx.random.next() * 45,
      fireTimer: 0.7 + this.ctx.random.next() * 0.5,
      destroyed: false,
    });
  }

  private spawnWallHazard(): void {
    const isLeft = this.ctx.random.next() < 0.5;
    this.wallHazards.push({
      id: this.nextEntityId++,
      isLeft,
      y: -60,
      height: 56,
    });
  }

  private takeDamage(): void {
    if (this.invulnTimer > 0 || this.parryTimer > 0 || this.gameOver || this.isPaused) return;
    this.health--;
    this.invulnTimer = 1.6;
    this.hurtFlashTimer = 0.35;
    this.screenShake = 0.6;
    this.combo = 1;
    this.ctx.audio?.playHit?.();

    const hurtX = this.currentWall === "left" ? this.leftWallEdge + 16 : this.rightWallEdge - 16;
    this.ctx.particles.emitBurst(hurtX, this.playerY, 24, ["#EF4444", "#F59E0B", "#FFFFFF"], 70, 220);
    this.ctx.particles.emitText("-1 HEALTH", hurtX, this.playerY - 24, "#EF4444", 14);

    if (this.health <= 0) {
      this.gameOver = true;
      this.screenShake = 0.9;
      this.ctx.audio?.playExplosion?.();
      this.ctx.particles.emitBurst(hurtX, this.playerY, 45, ["#EF4444", "#F59E0B", "#FFFFFF"], 120, 360);
      this.ctx.session.endSession("lost");
    }
  }

  public jumpToLeft(): void {
    if (this.gameOver || this.isPaused) return;
    if (this.currentWall !== "left") {
      this.currentWall = "midair";
      this.playerVx = -840;
      this.ctx.audio?.playRotate?.();
      this.ctx.particles.emitBurst(this.playerX, this.playerY, 14, ["#34D399", "#FFFFFF"], 50, 160);
    }
  }

  public jumpToRight(): void {
    if (this.gameOver || this.isPaused) return;
    if (this.currentWall !== "right") {
      this.currentWall = "midair";
      this.playerVx = 840;
      this.ctx.audio?.playRotate?.();
      this.ctx.particles.emitBurst(this.playerX, this.playerY, 14, ["#34D399", "#FFFFFF"], 50, 160);
    }
  }

  public performKatanaSlash(): void {
    if (this.gameOver || this.isPaused || this.slashCooldown > 0) return;
    this.slashCooldown = 0.42;
    this.parryTimer = 0.2;

    const slashOriginX =
      this.currentWall === "left" ? this.leftWallEdge + 24 : this.currentWall === "right" ? this.rightWallEdge - 24 : this.playerX;
    const slashOriginY = this.playerY;

    this.activeSlashes.push({
      x: slashOriginX,
      y: slashOriginY,
      angle: this.currentWall === "left" ? -Math.PI / 4 : this.currentWall === "right" ? Math.PI * 1.25 : 0,
      timer: 0.25,
      maxTime: 0.25,
    });

    this.ctx.audio?.playLaser?.();

    for (const ship of this.enemyShips) {
      if (!ship.destroyed && Math.hypot(ship.x - slashOriginX, ship.y - slashOriginY) < 120) {
        ship.destroyed = true;
        this.totalSlashed++;
        const pts = 500 * this.combo;
        this.score += pts;
        this.combo++;
        this.screenShake = 0.35;
        this.ctx.audio?.playHit?.();
        this.ctx.particles.emitBurst(ship.x, ship.y, 26, ["#EF4444", "#FEF08A", "#FFFFFF"], 90, 260);
        this.ctx.particles.emitText(`SLASH! +${pts}`, ship.x, ship.y - 22, "#FEF08A", 14);
      }
    }

    for (let i = this.enemyLasers.length - 1; i >= 0; i--) {
      const lz = this.enemyLasers[i];
      if (Math.hypot(lz.x - slashOriginX, lz.y - slashOriginY) < 110) {
        this.enemyLasers.splice(i, 1);
        this.score += 100 * this.combo;
        this.ctx.particles.emitBurst(lz.x, lz.y, 10, ["#00F0FF", "#FFFFFF"], 40, 120);
        this.ctx.particles.emitText("DEFLECT!", lz.x, lz.y - 14, "#00F0FF", 12);
      }
    }
  }

  public update(dt: number): void {
    this.ctx.particles.update(dt);
    if (this.gameOver || this.isPaused) return;

    this.animTime += dt;
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 3);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.hurtFlashTimer > 0) this.hurtFlashTimer = Math.max(0, this.hurtFlashTimer - dt);
    if (this.slashCooldown > 0) this.slashCooldown = Math.max(0, this.slashCooldown - dt);
    if (this.parryTimer > 0) this.parryTimer = Math.max(0, this.parryTimer - dt);

    const ptr = this.ctx.input.getPointer();
    if (ptr.justPressed && ptr.isInside) {
      if (ptr.x < 160 && this.currentWall !== "left") this.jumpToLeft();
      else if (ptr.x > 440 && this.currentWall !== "right") this.jumpToRight();
      else this.performKatanaSlash();
    }

    for (let i = this.activeSlashes.length - 1; i >= 0; i--) {
      this.activeSlashes[i].timer -= dt;
      if (this.activeSlashes[i].timer <= 0) this.activeSlashes.splice(i, 1);
    }

    this.climbSpeed = Math.min(340, 240 + Math.floor(this.altitude / 100) * 4);
    const scrollDelta = this.climbSpeed * dt;
    this.altitude += scrollDelta * 0.12;
    this.score += Math.floor(scrollDelta * 0.15);

    this.enemySpawnTimer += dt;
    const spawnInterval = Math.max(1.9, 2.6 - Math.floor(this.altitude / 250) * 0.1);
    if (this.enemySpawnTimer >= spawnInterval) {
      this.enemySpawnTimer = 0;
      this.spawnEnemyShip(-50);
    }

    this.hazardSpawnTimer += dt;
    if (this.hazardSpawnTimer >= 3.2) {
      this.hazardSpawnTimer = 0;
      this.spawnWallHazard();
    }

    const playerEffectiveX =
      this.currentWall === "left"
        ? this.leftWallEdge + 18
        : this.currentWall === "right"
        ? this.rightWallEdge - 18
        : this.playerX;

    // Wall Laser/Spike Hazards
    for (let i = this.wallHazards.length - 1; i >= 0; i--) {
      const hz = this.wallHazards[i];
      hz.y += scrollDelta;
      if (hz.y > 740) {
        this.wallHazards.splice(i, 1);
        continue;
      }
      if (
        ((hz.isLeft && this.currentWall === "left") || (!hz.isLeft && this.currentWall === "right")) &&
        Math.abs(this.playerY - (hz.y + hz.height / 2)) < hz.height / 2 + 12
      ) {
        this.takeDamage();
      }
    }

    // Enemy Interceptor Ships
    for (let i = this.enemyShips.length - 1; i >= 0; i--) {
      const ship = this.enemyShips[i];
      ship.x = ship.isLeft ? this.leftWallEdge + 26 : this.rightWallEdge - 26;
      ship.y += (ship.vy + scrollDelta) * dt;

      ship.fireTimer -= dt;
      if (!ship.destroyed && ship.fireTimer <= 0 && ship.y > 30 && ship.y < 480) {
        ship.fireTimer = 1.3;
        this.enemyLasers.push({
          id: this.nextEntityId++,
          isLeft: ship.isLeft,
          x: ship.x,
          y: ship.y + 16,
          vy: 360,
        });
        this.ctx.audio?.playLaser?.();
      }

      if (!ship.destroyed && Math.hypot(ship.x - playerEffectiveX, ship.y - this.playerY) < 28) {
        ship.destroyed = true;
        this.takeDamage();
      }

      if (ship.destroyed || ship.y > 740) this.enemyShips.splice(i, 1);
    }

    // Enemy Lasers
    for (let i = this.enemyLasers.length - 1; i >= 0; i--) {
      const lz = this.enemyLasers[i];
      lz.y += lz.vy * dt;
      if (lz.y > 720) {
        this.enemyLasers.splice(i, 1);
        continue;
      }
      if (Math.hypot(lz.x - playerEffectiveX, lz.y - this.playerY) < 22) {
        this.enemyLasers.splice(i, 1);
        this.takeDamage();
      }
    }

    // Midair dash physics
    if (this.currentWall === "midair") {
      this.playerX += this.playerVx * dt;
      if (this.playerX <= this.leftWallEdge) {
        this.playerX = this.leftWallEdge;
        this.playerVx = 0;
        this.currentWall = "left";
        this.ctx.particles.emitBurst(this.leftWallEdge + 6, this.playerY, 8, ["#34D399", "#FFFFFF"], 30, 100);
      } else if (this.playerX >= this.rightWallEdge) {
        this.playerX = this.rightWallEdge;
        this.playerVx = 0;
        this.currentWall = "right";
        this.ctx.particles.emitBurst(this.rightWallEdge - 6, this.playerY, 8, ["#34D399", "#FFFFFF"], 30, 100);
      }
    } else {
      this.playerX = this.currentWall === "left" ? this.leftWallEdge : this.rightWallEdge;
    }
  }

  public handleInput(action: GameAction, isPressed: boolean): void {
    if (!isPressed || this.isPaused) return;
    if (action === "RESTART") {
      this.reset();
      return;
    }
    if (this.gameOver) return;

    if (action === "MOVE_LEFT") this.jumpToLeft();
    else if (action === "MOVE_RIGHT") this.jumpToRight();
    else if (action === "ACTION_PRIMARY" || action === "ACTION_SECONDARY" || action === "CONFIRM") {
      this.performKatanaSlash();
    }
  }

  public pause(): void { this.isPaused = true; }
  public resume(): void { this.isPaused = false; }
  public destroy(): void { this.ctx.particles.clear(); }
  public getScore(): number { return this.score; }
  public getLevel(): number { return 1 + Math.floor(this.altitude / 500); }
  public getLives(): number { return this.health; }

  public getTelemetry(): HudMetric[] {
    return [
      { label: "ALT", value: `${Math.floor(this.altitude)}M`, accent: "cyan" },
      { label: "COMBO", value: `${this.combo}x`, accent: "yellow" },
      { label: "SLASH", value: this.slashCooldown <= 0 ? "READY" : `${this.slashCooldown.toFixed(1)}s`, accent: this.slashCooldown <= 0 ? "green" : "pink" },
    ];
  }

  private drawEnemyInterceptor(pr: PixelRenderer, x: number, y: number): void {
    pr.drawRect(x - 14, y - 10, 28, 16, "#EF4444", true);
    pr.drawRect(x - 6, y - 14, 12, 24, "#991B1B", true);
    pr.drawCircle(x, y, 5, "#FEF08A", true);
  }

  private drawCyberNinja(pr: PixelRenderer, x: number, y: number, faceDir: number): void {
    pr.save();
    pr.translate(x, y);
    pr.scale(faceDir, 1);
    const bladeCol = this.parryTimer > 0 ? "#00F0FF" : "#E2E8F0";
    // Katana & Scarf
    pr.drawRect(-18, -6, 12, 4, "#F43F5E", true);
    pr.drawRect(-8, -12, 16, 20, "#1E293B", true);
    pr.drawRect(-2, -10, 8, 5, "#00F0FF", true);
    pr.drawLine(6, 0, 22, -12, bladeCol, 3);
    pr.restore();
  }

  public render(renderer: Renderer): void {
    const pr = renderer as PixelRenderer;
    const w = renderer.getWidth();
    const h = renderer.getHeight();
    const biome = this.getCurrentBiome();

    pr.save();
    if (this.screenShake > 0) {
      pr.translate(Math.sin(this.animTime * 90) * this.screenShake * 6, Math.cos(this.animTime * 80) * this.screenShake * 6);
    }

    pr.clear(biome.bgColor);
    pr.drawGrid(8, 10, 60, "rgba(99, 102, 241, 0.06)", 0, (this.altitude * 8) % 60);

    // Canyon Walls (Ticks scroll DOWNWARD as player climbs UP!)
    pr.drawRect(0, 0, this.leftWallEdge, h, "#0F172A", true);
    pr.drawRect(this.leftWallEdge - 4, 0, 4, h, biome.wallBorder, true);
    pr.drawRect(this.rightWallEdge, 0, w - this.rightWallEdge, h, "#0F172A", true);
    pr.drawRect(this.rightWallEdge, 0, 4, h, biome.wallBorder, true);

    const wallOffset = (this.altitude * 10) % 40;
    for (let wy = -40; wy < h + 40; wy += 40) {
      const ty = (wy + wallOffset) % (h + 40);
      pr.drawRect(10, ty, 32, 6, "#1E293B", true);
      pr.drawRect(w - 42, ty, 32, 6, "#1E293B", true);
    }

    // Wall Spike Hazards
    for (const hz of this.wallHazards) {
      const hx = hz.isLeft ? this.leftWallEdge : this.rightWallEdge - 14;
      pr.drawRect(hx, hz.y, 14, hz.height, "#EF4444", true);
      pr.drawRect(hx + 2, hz.y + 4, 10, hz.height - 8, "#FEF08A", false);
    }

    for (const lz of this.enemyLasers) {
      pr.drawRect(lz.x - 4, lz.y - 12, 8, 24, "#F43F5E", true);
      pr.drawRect(lz.x - 1.5, lz.y - 10, 3, 20, "#FFFFFF", true);
    }

    for (const ship of this.enemyShips) {
      if (!ship.destroyed) this.drawEnemyInterceptor(pr, ship.x, ship.y);
    }

    for (const slash of this.activeSlashes) {
      const pct = slash.timer / slash.maxTime;
      pr.drawCircle(slash.x, slash.y, 68 * (1 - pct * 0.4), `rgba(0, 240, 255, ${pct * 0.8})`, false);
    }

    const px =
      this.currentWall === "left"
        ? this.leftWallEdge + 16
        : this.currentWall === "right"
        ? this.rightWallEdge - 16
        : this.playerX;
    const faceDir = this.currentWall === "right" ? -1 : 1;
    if (!(this.invulnTimer > 0 && Math.floor(this.animTime * 20) % 2 === 0)) {
      this.drawCyberNinja(pr, px, this.playerY, faceDir);
    }

    this.ctx.particles.render(pr);
    pr.restore();

    if (this.hurtFlashTimer > 0) {
      pr.drawRect(0, 0, w, h, `rgba(239, 68, 68, ${this.hurtFlashTimer * 0.5})`, true);
    }

    pr.drawRect(12, 12, w - 24, 42, "rgba(8, 14, 28, 0.94)", true);
    pr.drawRect(12, 12, w - 24, 42, biome.wallBorder, false);
    pr.drawText(`SCORE: ${this.score}`, 24, 28, { size: 12, color: "#FFD84D", font: "monospace" });
    pr.drawText(`${biome.name} • ${Math.floor(this.altitude)}M`, w / 2, 28, { size: 11, color: "#00F0FF", align: "center", font: "monospace" });
    pr.drawText(`HP: ${"♥".repeat(Math.max(0, this.health))}`, w - 24, 28, { size: 12, color: "#EF4444", align: "right", font: "monospace" });

    pr.drawRect(16, h - 26, w - 32, 18, "rgba(8, 14, 28, 0.9)", true);
    pr.drawText("[A/D: WALL LEAP  •  SPACE/CLICK: TIMED DEFLECT SLASH  •  R: RETRY]", w / 2, h - 13, {
      size: 8.5, color: "#CBD5E1", align: "center", font: "monospace",
    });

    if (this.gameOver) {
      pr.drawRect(0, h / 2 - 48, w, 96, "rgba(8, 14, 28, 0.96)", true);
      pr.drawRect(0, h / 2 - 48, w, 96, "#EF4444", false);
      pr.drawText("CYBER CLIMBER FALLEN — RUN TERMINATED", w / 2, h / 2 - 12, { size: 17, color: "#EF4444", align: "center", font: "monospace" });
      pr.drawText("PRESS [R] TO RETRY CLIMB", w / 2, h / 2 + 18, { size: 12, color: "#CBD5E1", align: "center", font: "monospace" });
    }
  }
}
