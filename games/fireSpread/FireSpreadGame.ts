import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { PixelRenderer } from "../../engine/rendering/PixelRenderer";
import type { GameAction, HudMetric } from "../../core/types/game";
import { Vector2 } from "../../core/math/vector";

interface FireCell {
  x: number;
  y: number;
  state: "forest" | "burning" | "burnt" | "retardant" | "water" | "lake" | "camp";
  intensity: number;
  burnTime: number;
}

interface FireDrop {
  x: number;
  y: number;
  radius: number;
  type: "water" | "retardant";
  life: number;
}

interface WildfireParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
}

interface CampSite {
  pos: Vector2;
  name: string;
  survivors: number;
  destroyed: boolean;
}

export class FireSpreadGame implements GameInstance {
  private ctx!: GameContext;

  // Air Tanker Plane Physics
  private planePos = new Vector2(300, 550);
  private planeAngle = -Math.PI / 2;
  private readonly planeSpeed = 240;
  private waterPayload = 300;
  private retardantPayload = 300;
  private readonly maxPayload = 300;
  private dropType: "water" | "retardant" = "water";
  private dropCooldown = 0;

  // Grid Simulation
  private readonly gridCols = 40;
  private readonly gridRows = 44;
  private readonly cellSize = 14;
  private readonly gridOffsetX = 20;
  private readonly gridOffsetY = 70;
  private grid: FireCell[][] = [];
  private initialForestCount = 1;
  private burntForestCount = 0;
  private activeFireCount = 0;

  // Environmental Dynamics
  private windDir = new Vector2(0.8, -0.4).normalize();
  private windSpeed = 22;
  private spreadTimer = 0;
  private readonly spreadInterval = 0.55;
  private smokeTimer = 0;

  private drops: FireDrop[] = [];
  private fireParticles: WildfireParticle[] = [];
  private camps: CampSite[] = [];

  private score = 0;
  private level = 1;
  private isWon = false;
  private isGameOver = false;
  private isPaused = false;
  private lossReason = "";
  private animTime = 0;

  // Steering
  private turnLeft = false;
  private turnRight = false;
  private isDropping = false;
  private lastPointerX = -1;
  private lastPointerY = -1;

  public init(ctx: GameContext): void {
    this.ctx = ctx;
    this.reset();
  }

  public reset(seed?: number): void {
    if (seed !== undefined) this.ctx.random.reset(seed);
    this.score = 0;
    this.level = 1;
    this.turnLeft = false;
    this.turnRight = false;
    this.isDropping = false;
    this.lastPointerX = -1;
    this.lastPointerY = -1;
    this.ctx.particles.clear();
    this.startLevel(this.level);
  }

  private startLevel(lvl: number): void {
    this.level = lvl;
    this.isWon = false;
    this.isGameOver = false;
    this.isPaused = false;
    this.lossReason = "";
    this.planePos = new Vector2(300, 580);
    this.planeAngle = -Math.PI / 2;
    this.waterPayload = this.maxPayload;
    this.retardantPayload = this.maxPayload;
    this.dropCooldown = 0;
    this.spreadTimer = 0;
    this.smokeTimer = 0;
    this.drops = [];
    this.fireParticles = [];
    this.animTime = 0;
    this.turnLeft = false;
    this.turnRight = false;
    this.isDropping = false;

    const windAngle = -Math.PI / 4 + (this.ctx.random.next() - 0.5) * 1.4;
    this.windDir = new Vector2(Math.cos(windAngle), Math.sin(windAngle)).normalize();
    this.windSpeed = 18 + Math.min(28, (lvl - 1) * 4);

    // Initialize Grid Terrain
    this.grid = [];
    let forestCount = 0;
    for (let r = 0; r < this.gridRows; r++) {
      const row: FireCell[] = [];
      for (let c = 0; c < this.gridCols; c++) {
        const distToLake = Math.hypot(c - 8, r - 36);
        const isLake = distToLake < 6.5;
        if (!isLake) forestCount++;
        row.push({
          x: c,
          y: r,
          state: isLake ? "lake" : "forest",
          intensity: 0,
          burnTime: 0,
        });
      }
      this.grid.push(row);
    }

    // Spawn Camps to defend
    this.camps = [
      {
        pos: new Vector2(this.gridOffsetX + 28 * this.cellSize, this.gridOffsetY + 12 * this.cellSize),
        name: "ALPINE RIDGE LODGE",
        survivors: 14,
        destroyed: false,
      },
      {
        pos: new Vector2(this.gridOffsetX + 14 * this.cellSize, this.gridOffsetY + 22 * this.cellSize),
        name: "EAGLE CREEK SANCTUARY",
        survivors: 8,
        destroyed: false,
      },
    ];

    // Ignite Wildfires
    let fires = 0;
    for (let i = 0; i < 2 + lvl; i++) {
      const fc = Math.floor(10 + this.ctx.random.next() * (this.gridCols - 20));
      const fr = Math.floor(8 + this.ctx.random.next() * 16);
      if (this.grid[fr][fc].state === "forest") {
        this.grid[fr][fc].state = "burning";
        this.grid[fr][fc].intensity = 1.0;
        fires++;
      }
    }

    this.initialForestCount = Math.max(1, forestCount);
    this.burntForestCount = 0;
    this.activeFireCount = fires;

    this.ctx.particles.emitText(`WILDFIRE MISSION ${this.level}`, 300, 320, "#EF4444", 20);
  }

  private executeDrop(): void {
    if (this.dropCooldown > 0) return;

    if (this.dropType === "water") {
      if (this.waterPayload <= 0) return;
      this.waterPayload = Math.max(0, this.waterPayload - 10);
      this.dropCooldown = 0.14;
      this.drops.push({
        x: this.planePos.x,
        y: this.planePos.y,
        radius: 42,
        type: "water",
        life: 0.6,
      });
      this.ctx.audio?.playDrop?.();
      this.ctx.particles.emitBurst(this.planePos.x, this.planePos.y, 18, ["#38BDF8", "#0284C7", "#FFFFFF"], 60, 160);
    } else {
      if (this.retardantPayload <= 0) return;
      this.retardantPayload = Math.max(0, this.retardantPayload - 12);
      this.dropCooldown = 0.16;
      this.drops.push({
        x: this.planePos.x,
        y: this.planePos.y,
        radius: 48,
        type: "retardant",
        life: 0.8,
      });
      this.ctx.audio?.playLaser?.();
      this.ctx.particles.emitBurst(
        this.planePos.x,
        this.planePos.y,
        22,
        ["#DC2626", "#EF4444", "#FCA5A5", "#FFFFFF"],
        70,
        200
      );
    }
  }

  public update(dt: number): void {
    this.ctx.particles.update(dt);

    const pointer = this.ctx.input.getPointer();
    if (pointer.justPressed && pointer.isInside) {
      if (this.isWon) {
        this.nextLevel();
        return;
      }
      if (this.isGameOver) {
        this.reset();
        return;
      }
    }

    if (this.isPaused || this.isWon || this.isGameOver) return;

    this.animTime += dt;
    if (this.dropCooldown > 0) {
      this.dropCooldown = Math.max(0, this.dropCooldown - dt);
    }

    // Unified pointer aiming & drop hold
    if (pointer.isInside && (pointer.x !== this.lastPointerX || pointer.y !== this.lastPointerY || pointer.isDown)) {
      this.lastPointerX = pointer.x;
      this.lastPointerY = pointer.y;
      const dx = pointer.x - this.planePos.x;
      const dy = pointer.y - this.planePos.y;
      if (dx * dx + dy * dy > 16) {
        this.planeAngle = Math.atan2(dy, dx);
      }
    }
    const pointerHolding = pointer.isInside && pointer.isDown;

    // 1. Air Tanker Flight Physics
    if (this.turnLeft) this.planeAngle -= 3.2 * dt;
    if (this.turnRight) this.planeAngle += 3.2 * dt;

    const w = this.ctx.renderer?.getWidth?.() || 600;
    const h = this.ctx.renderer?.getHeight?.() || 700;

    this.planePos.x += Math.cos(this.planeAngle) * this.planeSpeed * dt;
    this.planePos.y += Math.sin(this.planeAngle) * this.planeSpeed * dt;

    if (this.planePos.x < 10) this.planePos.x = w - 10;
    if (this.planePos.x > w - 10) this.planePos.x = 10;
    if (this.planePos.y < 20) this.planePos.y = h - 20;
    if (this.planePos.y > h - 20) this.planePos.y = 20;

    // Refill Water when flying over Lake
    const gridC = Math.floor((this.planePos.x - this.gridOffsetX) / this.cellSize);
    const gridR = Math.floor((this.planePos.y - this.gridOffsetY) / this.cellSize);
    if (gridR >= 0 && gridR < this.gridRows && gridC >= 0 && gridC < this.gridCols) {
      if (this.grid[gridR][gridC].state === "lake" && this.waterPayload < this.maxPayload) {
        this.waterPayload = Math.min(this.maxPayload, this.waterPayload + 90 * dt);
        if (this.ctx.random.next() < 0.35) {
          this.ctx.particles.emitBurst(this.planePos.x, this.planePos.y, 4, ["#38BDF8", "#FFFFFF"], 20, 60);
        }
      }
    }

    if (this.isDropping || pointerHolding) {
      this.executeDrop();
    }

    // 2. Fire Simulation Step
    this.spreadTimer += dt;
    if (this.spreadTimer >= this.spreadInterval) {
      this.spreadTimer -= this.spreadInterval;
      this.stepWildfire();
    }

    // 3. Process Chemical Drops & Extinguishing (bounded grid sweep, 0 Vector2 allocs)
    const halfCell = this.cellSize * 0.5;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const drop = this.drops[i];
      drop.life -= dt;

      const rSq = drop.radius * drop.radius;
      const minC = Math.max(0, Math.floor((drop.x - drop.radius - this.gridOffsetX) / this.cellSize));
      const maxC = Math.min(this.gridCols - 1, Math.floor((drop.x + drop.radius - this.gridOffsetX) / this.cellSize));
      const minR = Math.max(0, Math.floor((drop.y - drop.radius - this.gridOffsetY) / this.cellSize));
      const maxR = Math.min(this.gridRows - 1, Math.floor((drop.y + drop.radius - this.gridOffsetY) / this.cellSize));

      for (let r = minR; r <= maxR; r++) {
        const cy = this.gridOffsetY + r * this.cellSize + halfCell;
        const dy = cy - drop.y;
        const dySq = dy * dy;
        for (let c = minC; c <= maxC; c++) {
          const cx = this.gridOffsetX + c * this.cellSize + halfCell;
          const dx = cx - drop.x;
          if (dx * dx + dySq <= rSq) {
            const cell = this.grid[r][c];
            if (drop.type === "water") {
              if (cell.state === "burning") {
                cell.state = "water";
                cell.intensity = 0;
                this.score += 80;
              }
            } else {
              if (cell.state === "forest") {
                cell.state = "retardant";
              } else if (cell.state === "burning") {
                cell.state = "burnt";
                cell.intensity = 0;
                this.score += 120;
              }
            }
          }
        }
      }

      if (drop.life <= 0) this.drops.splice(i, 1);
    }

    // 4. Update Camp Status
    for (const camp of this.camps) {
      if (camp.destroyed) continue;
      const campC = Math.floor((camp.pos.x - this.gridOffsetX) / this.cellSize);
      const campR = Math.floor((camp.pos.y - this.gridOffsetY) / this.cellSize);
      if (campR >= 0 && campR < this.gridRows && campC >= 0 && campC < this.gridCols) {
        if (this.grid[campR][campC].state === "burning") {
          camp.destroyed = true;
          this.ctx.camera.addShake(0.45);
          this.ctx.audio?.playExplosion?.();
          this.ctx.particles.emitBurst(camp.pos.x, camp.pos.y, 30, ["#EF4444", "#78716C", "#FFFFFF"], 70, 200);
        }
      }
    }

    // 5. Update Fire Smoke Particles (Deterministic & Capped)
    this.smokeTimer += dt;
    if (this.smokeTimer >= 0.08 && this.fireParticles.length < 180) {
      this.smokeTimer = 0;
      for (let r = 0; r < this.gridRows; r += 2) {
        for (let c = 0; c < this.gridCols; c += 2) {
          if (this.grid[r][c].state === "burning" && this.ctx.random.next() < 0.15) {
            this.fireParticles.push({
              x: this.gridOffsetX + c * this.cellSize + 7,
              y: this.gridOffsetY + r * this.cellSize + 7,
              vx: this.windDir.x * 20 + (this.ctx.random.next() - 0.5) * 10,
              vy: -25 - this.ctx.random.next() * 20,
              color:
                this.ctx.random.next() < 0.4
                  ? "#EF4444"
                  : this.ctx.random.next() < 0.7
                  ? "#F59E0B"
                  : "rgba(100, 116, 139, 0.6)",
              size: 2.5 + this.ctx.random.next() * 4,
              life: 0.7,
            });
          }
        }
      }
    }

    for (let i = this.fireParticles.length - 1; i >= 0; i--) {
      const p = this.fireParticles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) this.fireParticles.splice(i, 1);
    }

    // 6. Evaluate Loss & Victory Conditions (Eliminates idle auto-win bug)
    let activeFires = 0;
    let burntCount = 0;
    for (let r = 0; r < this.gridRows; r++) {
      for (let c = 0; c < this.gridCols; c++) {
        const st = this.grid[r][c].state;
        if (st === "burning") activeFires++;
        else if (st === "burnt") burntCount++;
      }
    }
    this.activeFireCount = activeFires;
    this.burntForestCount = burntCount;

    const survivingCamps = this.camps.filter((c) => !c.destroyed).length;
    const burnRatio = burntCount / this.initialForestCount;

    if (survivingCamps === 0 || burnRatio >= 0.45) {
      this.isGameOver = true;
      this.lossReason = survivingCamps === 0 ? "ALL ALPINE CAMPS LOST!" : "CRITICAL FOREST BURNOUT (45%+)!";
      this.ctx.audio?.playGameOver?.();
      this.ctx.session.endSession("lost");
      return;
    }

    if (activeFires === 0 && !this.isWon) {
      this.isWon = true;
      this.score += 4000 * this.level + survivingCamps * 1500;
      this.ctx.audio?.playVictory?.();
      this.ctx.particles.emitBurst(w / 2, h / 2, 60, ["#22C55E", "#38BDF8", "#FBBF24", "#FFFFFF"], 110, 320);
    }
  }

  private stepWildfire(): void {
    const nextStates: { r: number; c: number; state: FireCell["state"] }[] = [];
    const neighbors = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ];

    for (let r = 0; r < this.gridRows; r++) {
      for (let c = 0; c < this.gridCols; c++) {
        const cell = this.grid[r][c];
        if (cell.state !== "burning") continue;

        cell.burnTime += this.spreadInterval;
        if (cell.burnTime > 9.0) {
          nextStates.push({ r, c, state: "burnt" });
        }

        for (const [dr, dc] of neighbors) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= this.gridRows || nc < 0 || nc >= this.gridCols) continue;
          const target = this.grid[nr][nc];
          if (target.state !== "forest") continue;

          const invLen = dc !== 0 && dr !== 0 ? 1 / Math.SQRT2 : 1;
          const windAlignment = (dc * this.windDir.x + dr * this.windDir.y) * invLen;
          const spreadChance = 0.16 + Math.max(0, windAlignment) * 0.22;
          if (this.ctx.random.next() < spreadChance) {
            nextStates.push({ r: nr, c: nc, state: "burning" });
          }
        }
      }
    }

    for (const change of nextStates) {
      this.grid[change.r][change.c].state = change.state;
      if (change.state === "burning") {
        this.grid[change.r][change.c].intensity = 1.0;
      }
    }
  }

  public nextLevel(): void {
    this.startLevel(this.level + 1);
  }

  public handleInput(action: GameAction, isPressed: boolean): void {
    if (action === "MOVE_LEFT") this.turnLeft = isPressed;
    if (action === "MOVE_RIGHT") this.turnRight = isPressed;

    if (action === "ACTION_PRIMARY" || action === "CONFIRM") {
      if (this.isWon && isPressed) {
        this.nextLevel();
        return;
      }
      if (this.isGameOver && isPressed) {
        this.reset();
        return;
      }
      this.isDropping = isPressed;
      if (isPressed) this.executeDrop();
      return;
    }

    if (!isPressed) return;
    if (action === "ACTION_SECONDARY" || action === "ROTATE") {
      this.dropType = this.dropType === "water" ? "retardant" : "water";
      this.ctx.audio?.playRotate?.();
    } else if (action === "RESTART") {
      this.reset();
    }
  }

  public pause(): void {
    this.isPaused = true;
  }

  public resume(): void {
    this.isPaused = false;
  }

  public destroy(): void {
    this.drops = [];
    this.fireParticles = [];
    this.camps = [];
    this.grid = [];
    this.ctx?.particles?.clear();
  }

  public getScore(): number {
    return this.score;
  }

  public getLevel(): number {
    return this.level;
  }

  public getLives(): number {
    return this.camps.filter((c) => !c.destroyed).length;
  }

  public getTelemetry(): HudMetric[] {
    const intactPct = Math.max(0, Math.round((1 - this.burntForestCount / this.initialForestCount) * 100));
    return [
      { label: "FOREST", value: `${intactPct}%`, accent: intactPct > 65 ? "green" : "pink" },
      { label: "FIRES", value: this.activeFireCount, accent: "yellow" },
      { label: "CAMPS", value: `${this.getLives()}/${this.camps.length}`, accent: "cyan" },
    ];
  }

  private getWindCompassLabel(): string {
    const deg = (Math.atan2(this.windDir.y, this.windDir.x) * 180) / Math.PI;
    if (deg >= -22.5 && deg < 22.5) return "E";
    if (deg >= 22.5 && deg < 67.5) return "SE";
    if (deg >= 67.5 && deg < 112.5) return "S";
    if (deg >= 112.5 && deg < 157.5) return "SW";
    if (deg >= -67.5 && deg < -22.5) return "NE";
    if (deg >= -112.5 && deg < -67.5) return "N";
    if (deg >= -157.5 && deg < -112.5) return "NW";
    return "W";
  }

  public render(renderer: Renderer): void {
    const pr = renderer as PixelRenderer;
    const ctx2d = (pr as any).getContext?.() as CanvasRenderingContext2D | undefined;
    const w = renderer.getWidth();
    const h = renderer.getHeight();

    if (ctx2d) {
      const bgGrad = ctx2d.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, "#080E1A");
      bgGrad.addColorStop(0.5, "#0D182A");
      bgGrad.addColorStop(1, "#050A14");
      ctx2d.fillStyle = bgGrad;
      ctx2d.fillRect(0, 0, w, h);
    } else {
      pr.clear("#080E1A");
    }

    for (let r = 0; r < this.gridRows; r++) {
      for (let c = 0; c < this.gridCols; c++) {
        const cell = this.grid[r][c];
        const cx = this.gridOffsetX + c * this.cellSize;
        const cy = this.gridOffsetY + r * this.cellSize;

        if (cell.state === "forest") {
          pr.drawRect(cx + 1, cy + 1, this.cellSize - 2, this.cellSize - 2, "#14532D", true);
          pr.drawCircle(cx + 7, cy + 6, 3.5, "#16A34A", true);
        } else if (cell.state === "retardant") {
          pr.drawRect(cx + 1, cy + 1, this.cellSize - 2, this.cellSize - 2, "#991B1B", true);
          pr.drawCircle(cx + 7, cy + 6, 3.5, "#EF4444", true);
        } else if (cell.state === "burning") {
          const flameFlicker = Math.sin(this.animTime * 14 + r * 2 + c) > 0;
          pr.drawRect(cx + 1, cy + 1, this.cellSize - 2, this.cellSize - 2, flameFlicker ? "#EF4444" : "#F59E0B", true);
          pr.drawCircle(cx + 7, cy + 7, 4, "#FDE047", true);
        } else if (cell.state === "burnt") {
          pr.drawRect(cx + 2, cy + 2, this.cellSize - 4, this.cellSize - 4, "#1E293B", true);
        } else if (cell.state === "water") {
          pr.drawRect(cx + 1, cy + 1, this.cellSize - 2, this.cellSize - 2, "#0284C7", true);
        } else if (cell.state === "lake") {
          pr.drawRect(cx, cy, this.cellSize, this.cellSize, "#0369A1", true);
          pr.drawCircle(cx + 7, cy + 7, 4, "#38BDF8", true);
        }
      }
    }

    for (const camp of this.camps) {
      if (camp.destroyed) {
        pr.drawCircle(camp.pos.x, camp.pos.y, 12, "#334155", true);
        pr.drawText("DESTROYED", camp.pos.x, camp.pos.y + 16, { size: 8, color: "#EF4444", align: "center", font: "monospace" });
      } else {
        pr.drawRect(camp.pos.x - 10, camp.pos.y - 10, 20, 20, "#FBBF24", true);
        pr.drawRect(camp.pos.x - 10, camp.pos.y - 10, 20, 20, "#FFFFFF", false);
        pr.drawText(camp.name, camp.pos.x, camp.pos.y - 16, {
          size: 8.5,
          color: "#FBBF24",
          align: "center",
          font: "bold monospace",
        });
      }
    }

    for (const p of this.fireParticles) {
      pr.drawCircle(p.x, p.y, p.size, p.color, true);
    }

    for (const d of this.drops) {
      const dropCol = d.type === "water" ? "rgba(56, 189, 248, 0.45)" : "rgba(239, 68, 68, 0.55)";
      pr.drawCircle(d.x, d.y, d.radius, dropCol, true);
      pr.drawCircle(d.x, d.y, d.radius, d.type === "water" ? "#38BDF8" : "#EF4444", false);
    }

    // Air Tanker Plane rendered via pure Renderer (DPR & fallback safe)
    pr.save();
    pr.translate(this.planePos.x, this.planePos.y);
    pr.rotate(this.planeAngle);
    pr.drawRoundedRect(-22, -6, 44, 12, 6, "#F8FAFC", true);
    pr.drawRect(-8, -6, 14, 12, "#EA580C", true);
    pr.drawRect(-4, -28, 10, 56, "#E2E8F0", true);
    pr.drawRect(-2, -18, 6, 6, "#475569", true);
    pr.drawRect(-2, 12, 6, 6, "#475569", true);
    pr.drawRect(-20, -10, 6, 20, "#DC2626", true);
    pr.restore();

    this.ctx.particles.render(pr);

    // Top Dashboard HUD
    pr.drawRect(14, 10, w - 28, 52, "rgba(15, 23, 42, 0.96)", true);
    pr.drawRect(14, 10, w - 28, 52, "#EF4444", false);
    pr.drawText(`MISSION: LEVEL ${this.level}`, 26, 30, { size: 13, color: "#EF4444", font: "bold monospace" });
    pr.drawText(`SCORE: ${this.score}`, w / 2, 30, { size: 13, color: "#FBBF24", align: "center", font: "bold monospace" });
    pr.drawText(`WIND: ${Math.floor(this.windSpeed)} KTS ${this.getWindCompassLabel()}`, w - 26, 30, {
      size: 12,
      color: "#38BDF8",
      align: "right",
      font: "bold monospace",
    });

    // Bottom Gauges
    pr.drawRect(14, h - 56, w - 28, 46, "rgba(15, 23, 42, 0.96)", true);
    pr.drawRect(14, h - 56, w - 28, 46, "#334155", false);

    const waterPct = Math.floor((this.waterPayload / this.maxPayload) * 100);
    pr.drawText(`WATER: ${waterPct}%`, 30, h - 36, { size: 11, color: "#38BDF8", font: "bold monospace" });
    pr.drawRect(30, h - 24, 100, 6, "#1E293B", true);
    pr.drawRect(30, h - 24, (this.waterPayload / this.maxPayload) * 100, 6, "#38BDF8", true);

    const retardantPct = Math.floor((this.retardantPayload / this.maxPayload) * 100);
    pr.drawText(`RETARDANT: ${retardantPct}%`, 160, h - 36, { size: 11, color: "#EF4444", font: "bold monospace" });
    pr.drawRect(160, h - 24, 100, 6, "#1E293B", true);
    pr.drawRect(160, h - 24, (this.retardantPayload / this.maxPayload) * 100, 6, "#EF4444", true);

    pr.drawText(`PAYLOAD: [${this.dropType.toUpperCase()}] (X/SHIFT TO SWITCH)`, w - 26, h - 28, {
      size: 10,
      color: this.dropType === "water" ? "#38BDF8" : "#EF4444",
      align: "right",
      font: "bold monospace",
    });

    if (this.isWon) {
      pr.drawRect(0, h / 2 - 50, w, 100, "rgba(8, 14, 28, 0.96)", true);
      pr.drawRect(0, h / 2 - 50, w, 100, "#22C55E", false);
      pr.drawText("WILDFIRE CONTAINED — SECTOR SECURED!", w / 2, h / 2 - 12, {
        size: 19,
        color: "#22C55E",
        align: "center",
        font: "monospace",
      });
      pr.drawText("CLICK OR PRESS [SPACE] FOR NEXT MISSION", w / 2, h / 2 + 18, {
        size: 12,
        color: "#FFFFFF",
        align: "center",
        font: "monospace",
      });
    } else if (this.isGameOver) {
      pr.drawRect(0, h / 2 - 50, w, 100, "rgba(8, 14, 28, 0.96)", true);
      pr.drawRect(0, h / 2 - 50, w, 100, "#EF4444", false);
      pr.drawText(this.lossReason || "VALLEY OVERRUN — MISSION FAILED", w / 2, h / 2 - 12, {
        size: 17,
        color: "#EF4444",
        align: "center",
        font: "monospace",
      });
      pr.drawText("CLICK OR PRESS [R] TO RETRY", w / 2, h / 2 + 18, {
        size: 12,
        color: "#FFFFFF",
        align: "center",
        font: "monospace",
      });
    }
  }
}
