import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { PixelRenderer } from "../../engine/rendering/PixelRenderer";
import type { GameAction, HudMetric } from "../../core/types/game";
import { Vector2 } from "../../core/math/vector";

interface GravityStar {
  x: number;
  y: number;
  mass: number;
  coreRadius: number;
  rocheRadius: number;
}

interface Boulder {
  id: number;
  pos: Vector2;
  vel: Vector2;
  radius: number;
  tidalStress: number;
}

interface CoreShard {
  pos: Vector2;
  vel: Vector2;
  life: number;
}

export class TidalShearGame implements GameInstance {
  private ctx!: GameContext;
  private nextId = 1;
  private probePos: Vector2 = new Vector2(300, 560);
  private probeVel: Vector2 = new Vector2(0, 0);

  private stars: GravityStar[] = [];
  private boulders: Boulder[] = [];
  private shards: CoreShard[] = [];

  private moveLeft = false;
  private moveRight = false;
  private moveUp = false;
  private moveDown = false;
  private boostCooldown = 0;
  private damperTimer = 0;
  private damperCooldown = 0;
  private invulnTimer = 0;

  private level = 1;
  private readonly maxLevels = 8;
  private quota = 4;
  private shardsCollected = 0;
  private hull = 3;
  private score = 0;

  private isWon = false;
  private campaignWon = false;
  private gameOver = false;
  private isPaused = false;
  private stageTimer = 0;
  private animTime = 0;

  public init(ctx: GameContext): void {
    this.ctx = ctx;
    this.reset();
  }

  public reset(seed?: number): void {
    if (seed !== undefined) this.ctx.random.reset(seed);
    this.ctx.particles.clear();
    this.nextId = 1;
    this.level = 1;
    this.hull = 3;
    this.score = 0;
    this.isWon = false;
    this.campaignWon = false;
    this.gameOver = false;
    this.isPaused = false;
    this.stageTimer = 0;
    this.animTime = 0;
    this.moveLeft = false;
    this.moveRight = false;
    this.moveUp = false;
    this.moveDown = false;
    this.loadSector(this.level);
  }

  private loadSector(lvl: number): void {
    this.probePos = new Vector2(300, 580);
    this.probeVel = new Vector2(65, 0);
    this.boostCooldown = 0;
    this.damperTimer = 0;
    this.damperCooldown = 0;
    this.invulnTimer = 1.2;
    this.shardsCollected = 0;
    this.quota = 3 + lvl;
    this.boulders = [];
    this.shards = [];
    this.stars = [];

    if (lvl % 2 === 1) {
      this.stars.push({ x: 300, y: 340, mass: 1200000 + lvl * 120000, coreRadius: 28, rocheRadius: 125 });
    } else {
      this.stars.push({ x: 200, y: 330, mass: 900000 + lvl * 80000, coreRadius: 24, rocheRadius: 105 });
      this.stars.push({ x: 400, y: 350, mass: 900000 + lvl * 80000, coreRadius: 24, rocheRadius: 105 });
    }

    const boulderCount = 4 + Math.min(6, lvl);
    for (let i = 0; i < boulderCount; i++) {
      this.spawnBoulder();
    }
  }

  private spawnBoulder(): void {
    const angle = this.ctx.random.next() * Math.PI * 2;
    const dist = 210 + this.ctx.random.next() * 70;
    const bx = Math.max(40, Math.min(560, 300 + Math.cos(angle) * dist));
    const by = Math.max(85, Math.min(630, 350 + Math.sin(angle) * dist));
    this.boulders.push({
      id: this.nextId++,
      pos: new Vector2(bx, by),
      vel: new Vector2(-Math.sin(angle) * 55, Math.cos(angle) * 55),
      radius: 15,
      tidalStress: 0,
    });
  }

  private triggerOrbitalKick(): void {
    if (this.boostCooldown > 0 || this.gameOver || this.isWon || this.isPaused) return;
    this.boostCooldown = 1.0;
    const speed = Math.hypot(this.probeVel.x, this.probeVel.y);
    const dx = speed > 10 ? this.probeVel.x / speed : 0;
    const dy = speed > 10 ? this.probeVel.y / speed : -1;
    this.probeVel.x += dx * 190;
    this.probeVel.y += dy * 190;
    this.ctx.audio?.playPowerUp?.();
    this.ctx.particles.emitBurst(this.probePos.x, this.probePos.y, 12, ["#38BDF8", "#FFFFFF"], 60, 160);
  }

  private triggerGravityDamper(): void {
    if (this.damperCooldown > 0 || this.gameOver || this.isWon || this.isPaused) return;
    this.damperTimer = 2.0;
    this.damperCooldown = 5.5;
    this.ctx.audio?.playRotate?.();
    this.ctx.particles.emitText("DAMPER ON", this.probePos.x, this.probePos.y - 20, "#34D399", 12);
  }

  private damageHull(msg: string): void {
    if (this.invulnTimer > 0) return;
    this.hull--;
    this.invulnTimer = 1.5;
    this.ctx.audio?.playExplosion?.();
    this.ctx.particles.emitBurst(this.probePos.x, this.probePos.y, 24, ["#EF4444", "#F59E0B"], 80, 240);
    this.ctx.particles.emitText(msg, this.probePos.x, this.probePos.y - 20, "#EF4444", 13);
    if (this.hull <= 0) {
      this.gameOver = true;
      this.ctx.audio?.playGameOver?.();
      this.ctx.session.endSession("lost");
    }
  }

  public update(dt: number): void {
    this.ctx.particles.update(dt);
    if (this.gameOver || this.isPaused) return;
    this.animTime += dt;

    if (this.isWon && !this.campaignWon) {
      this.stageTimer += dt;
      if (this.stageTimer >= 1.6) {
        this.isWon = false;
        this.level++;
        this.loadSector(this.level);
      }
      return;
    }
    if (this.campaignWon) return;

    if (this.boostCooldown > 0) this.boostCooldown = Math.max(0, this.boostCooldown - dt);
    if (this.damperTimer > 0) this.damperTimer = Math.max(0, this.damperTimer - dt);
    if (this.damperCooldown > 0) this.damperCooldown = Math.max(0, this.damperCooldown - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);

    // Thrusters & Pointer Steer
    const thrust = 280;
    let tx = (this.moveRight ? 1 : 0) - (this.moveLeft ? 1 : 0);
    let ty = (this.moveDown ? 1 : 0) - (this.moveUp ? 1 : 0);

    const ptr = this.ctx.input.getPointer();
    if (ptr.isInside && ptr.isDown) {
      const dx = ptr.x - this.probePos.x;
      const dy = ptr.y - this.probePos.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      tx += dx / len;
      ty += dy / len;
    }

    this.probeVel.x += tx * thrust * dt;
    this.probeVel.y += ty * thrust * dt;

    const dampFactor = this.damperTimer > 0 ? 0.25 : 1.0;
    for (const s of this.stars) {
      const dx = s.x - this.probePos.x;
      const dy = s.y - this.probePos.y;
      const r2 = Math.max(900, dx * dx + dy * dy);
      const r = Math.sqrt(r2);
      const pull = (s.mass / r2) * dampFactor;
      this.probeVel.x += (dx / r) * pull * dt;
      this.probeVel.y += (dy / r) * pull * dt;

      if (r < s.coreRadius + 10) {
        this.probePos.set(s.x + ((this.probePos.x - s.x) / r) * (s.coreRadius + 24), s.y + ((this.probePos.y - s.y) / r) * (s.coreRadius + 24));
        this.damageHull("CORE SHEAR!");
      }
    }

    const drag = Math.pow(0.75, dt);
    this.probeVel.x *= drag;
    this.probeVel.y *= drag;
    this.probePos.x += this.probeVel.x * dt;
    this.probePos.y += this.probeVel.y * dt;

    // Soft wrap bounds
    if (this.probePos.x < 18) { this.probePos.x = 18; this.probeVel.x = Math.abs(this.probeVel.x) * 0.7; }
    if (this.probePos.x > 582) { this.probePos.x = 582; this.probeVel.x = -Math.abs(this.probeVel.x) * 0.7; }
    if (this.probePos.y < 64) { this.probePos.y = 64; this.probeVel.y = Math.abs(this.probeVel.y) * 0.7; }
    if (this.probePos.y > 670) { this.probePos.y = 670; this.probeVel.y = -Math.abs(this.probeVel.y) * 0.7; }

    // Update Boulders: Chasing slight bias + Star Gravity + Roche Limit Tidal Shredding!
    for (let i = this.boulders.length - 1; i >= 0; i--) {
      const b = this.boulders[i];
      const toProbeX = this.probePos.x - b.pos.x;
      const toProbeY = this.probePos.y - b.pos.y;
      const pDist = Math.max(1, Math.hypot(toProbeX, toProbeY));
      b.vel.x += (toProbeX / pDist) * 42 * dt;
      b.vel.y += (toProbeY / pDist) * 42 * dt;

      let insideRoche = false;
      for (const s of this.stars) {
        const dx = s.x - b.pos.x;
        const dy = s.y - b.pos.y;
        const r2 = Math.max(900, dx * dx + dy * dy);
        const r = Math.sqrt(r2);
        const pull = s.mass / r2;
        b.vel.x += (dx / r) * pull * dt;
        b.vel.y += (dy / r) * pull * dt;
        if (r < s.rocheRadius) insideRoche = true;
      }

      if (insideRoche) {
        b.tidalStress += dt * 1.15;
      } else {
        b.tidalStress = Math.max(0, b.tidalStress - dt * 0.25);
      }

      b.pos.x = Math.max(20, Math.min(580, b.pos.x + b.vel.x * dt));
      b.pos.y = Math.max(70, Math.min(660, b.pos.y + b.vel.y * dt));

      if (b.tidalStress >= 1.0) {
        // Tidal Disruption -> Shatter into glowing harvestable Core Shards!
        this.score += 250 * this.level;
        this.ctx.audio?.playExplosion?.();
        this.ctx.particles.emitBurst(b.pos.x, b.pos.y, 18, ["#FACC15", "#00F0FF", "#FFFFFF"], 70, 220);
        this.shards.push({
          pos: new Vector2(b.pos.x, b.pos.y),
          vel: new Vector2(b.vel.x * 0.35, b.vel.y * 0.35),
          life: 16,
        });
        this.boulders.splice(i, 1);
        this.spawnBoulder();
        continue;
      }

      if (pDist < b.radius + 12) {
        this.damageHull("BOULDER IMPACT!");
        this.boulders.splice(i, 1);
        this.spawnBoulder();
      }
    }

    // Collect Core Shards
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const sh = this.shards[i];
      sh.life -= dt;
      sh.pos.x += sh.vel.x * dt;
      sh.pos.y += sh.vel.y * dt;
      if (sh.life <= 0) {
        this.shards.splice(i, 1);
        continue;
      }
      if (Math.hypot(sh.pos.x - this.probePos.x, sh.pos.y - this.probePos.y) < 26) {
        this.shards.splice(i, 1);
        this.shardsCollected++;
        this.score += 400;
        this.ctx.audio?.playCoin?.();
        this.ctx.particles.emitText(`SHARD ${this.shardsCollected}/${this.quota}`, this.probePos.x, this.probePos.y - 18, "#34D399", 13);

        if (this.shardsCollected >= this.quota) {
          this.isWon = true;
          this.stageTimer = 0;
          this.score += 1000 * this.level;
          this.ctx.audio?.playVictory?.();
          if (this.level >= this.maxLevels) {
            this.campaignWon = true;
            this.ctx.session.endSession("won");
          }
          return;
        }
      }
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
      this.moveUp = false;
      this.moveDown = false;
      return;
    }

    if (action === "MOVE_LEFT") this.moveLeft = isPressed;
    if (action === "MOVE_RIGHT") this.moveRight = isPressed;
    if (action === "MOVE_UP") this.moveUp = isPressed;
    if (action === "MOVE_DOWN") this.moveDown = isPressed;
    if (action === "ACTION_PRIMARY" && isPressed) this.triggerOrbitalKick();
    if ((action === "ACTION_SECONDARY" || action === "ROTATE") && isPressed) this.triggerGravityDamper();
  }

  public pause(): void {
    this.isPaused = true;
    this.moveLeft = false;
    this.moveRight = false;
    this.moveUp = false;
    this.moveDown = false;
  }

  public resume(): void { this.isPaused = false; }
  public destroy(): void { this.ctx.particles.clear(); }
  public getScore(): number { return this.score; }
  public getLevel(): number { return this.level; }
  public getLives(): number { return this.hull; }

  public getTelemetry(): HudMetric[] {
    return [
      { label: "SECTOR", value: `${this.level}/${this.maxLevels}`, accent: "cyan" },
      { label: "SHARDS", value: `${this.shardsCollected}/${this.quota}`, accent: "green" },
      { label: "HULL", value: this.hull, accent: this.hull <= 1 ? "pink" : "yellow" },
    ];
  }

  public render(renderer: Renderer): void {
    const pr = renderer as PixelRenderer;
    const w = renderer.getWidth();
    const h = renderer.getHeight();
    pr.clear("#040612");
    pr.drawGrid(10, 12, 60, "rgba(56, 189, 248, 0.04)", 0, 0);

    for (const s of this.stars) {
      pr.drawCircle(s.x, s.y, s.rocheRadius, "rgba(250, 204, 21, 0.25)", false);
      pr.drawCircle(s.x, s.y, s.coreRadius + 10, "rgba(249, 115, 22, 0.2)", true);
      pr.drawCircle(s.x, s.y, s.coreRadius, "#F97316", true);
      pr.drawCircle(s.x, s.y, s.coreRadius * 0.55, "#FEF08A", true);
    }

    for (const sh of this.shards) {
      pr.drawCircle(sh.pos.x, sh.pos.y, 9, "#34D399", true);
      pr.drawCircle(sh.pos.x, sh.pos.y, 4, "#FFFFFF", true);
    }

    for (const b of this.boulders) {
      const stretch = 1 + b.tidalStress * 0.65;
      pr.drawRect(b.pos.x - b.radius * stretch, b.pos.y - b.radius / stretch, b.radius * 2 * stretch, (b.radius * 2) / stretch, b.tidalStress > 0.2 ? "#F59E0B" : "#64748B", true);
      pr.drawRect(b.pos.x - b.radius, b.pos.y - 3, b.radius * 2 * b.tidalStress, 3, "#EF4444", true);
    }

    if (this.damperTimer > 0) {
      pr.drawCircle(this.probePos.x, this.probePos.y, 24, "#34D399", false);
    }
    if (!(this.invulnTimer > 0 && Math.floor(this.animTime * 16) % 2 === 0)) {
      pr.drawCircle(this.probePos.x, this.probePos.y, 12, "#00F0FF", true);
      pr.drawCircle(this.probePos.x, this.probePos.y, 5, "#FFFFFF", true);
    }

    this.ctx.particles.render(pr);

    pr.drawRect(12, 12, w - 24, 42, "rgba(8, 14, 28, 0.94)", true);
    pr.drawRect(12, 12, w - 24, 42, "#38BDF8", false);
    pr.drawText(`TIDAL SHEAR • SEC ${this.level}/${this.maxLevels}`, 24, 38, { size: 12, color: "#00F0FF", font: "monospace" });
    pr.drawText(`SHARDS ${this.shardsCollected}/${this.quota} • HULL ${"♥".repeat(Math.max(0, this.hull))}`, w - 24, 38, {
      size: 12, color: "#34D399", align: "right", font: "monospace",
    });

    pr.drawText("[WASD: THRUST  •  LURE ROCKS INSIDE ROCHE RING  •  SPACE: KICK  •  X: DAMPER]", w / 2, h - 16, {
      size: 8.5, color: "#94A3B8", align: "center", font: "monospace",
    });

    if (this.gameOver || this.campaignWon) {
      pr.drawRect(0, h / 2 - 48, w, 96, "rgba(8, 14, 28, 0.96)", true);
      pr.drawRect(0, h / 2 - 48, w, 96, this.campaignWon ? "#22C55E" : "#EF4444", false);
      pr.drawText(this.campaignWon ? "ALL ROCHE SECTORS HARVESTED!" : "PROBE LOST TO TIDAL FORCES", w / 2, h / 2 - 10, {
        size: 18, color: this.campaignWon ? "#22C55E" : "#EF4444", align: "center", font: "monospace",
      });
      pr.drawText("PRESS [R] TO LAUNCH NEW PROBE", w / 2, h / 2 + 20, { size: 12, color: "#CBD5E1", align: "center", font: "monospace" });
    }
  }
}

export const AsteroidFieldGame = TidalShearGame;
