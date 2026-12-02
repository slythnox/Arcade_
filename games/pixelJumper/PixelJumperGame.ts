import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { PixelRenderer } from "../../engine/rendering/PixelRenderer";
import type { GameAction, HudMetric } from "../../core/types/game";
import { Vector2 } from "../../core/math/vector";
import { pointInPolygon } from "../../core/math/geometry";

interface SolidBlock {
  x: number;
  y: number;
  w: number;
  h: number;
  opaque: boolean;
}

interface RoomDef {
  spawnX: number;
  spawnY: number;
  lanternX: number;
  lanternY: number;
  exitX: number;
  exitY: number;
  blocks: SolidBlock[];
}

const ROOMS: RoomDef[] = [
  {
    spawnX: 70, spawnY: 540, lanternX: 90, lanternY: 460, exitX: 520, exitY: 360,
    blocks: [
      { x: 30, y: 580, w: 160, h: 30, opaque: true },
      { x: 250, y: 480, w: 36, h: 120, opaque: true }, // Cast shadow ramp toward exit ledge!
      { x: 460, y: 400, w: 110, h: 30, opaque: true },
    ],
  },
  {
    spawnX: 70, spawnY: 560, lanternX: 140, lanternY: 500, exitX: 520, exitY: 230,
    blocks: [
      { x: 30, y: 600, w: 140, h: 30, opaque: true },
      { x: 230, y: 500, w: 40, h: 120, opaque: true },
      { x: 340, y: 370, w: 40, h: 120, opaque: true },
      { x: 470, y: 270, w: 100, h: 30, opaque: true },
    ],
  },
  {
    spawnX: 70, spawnY: 560, lanternX: 110, lanternY: 420, exitX: 520, exitY: 190,
    blocks: [
      { x: 30, y: 600, w: 140, h: 30, opaque: true },
      { x: 210, y: 460, w: 42, h: 140, opaque: true },
      { x: 320, y: 340, w: 42, h: 140, opaque: true },
      { x: 420, y: 240, w: 42, h: 110, opaque: true },
      { x: 480, y: 230, w: 90, h: 28, opaque: true },
    ],
  },
  {
    spawnX: 520, spawnY: 560, lanternX: 460, lanternY: 460, exitX: 75, exitY: 210,
    blocks: [
      { x: 450, y: 600, w: 120, h: 30, opaque: true },
      { x: 360, y: 490, w: 40, h: 130, opaque: true },
      { x: 240, y: 370, w: 40, h: 130, opaque: true },
      { x: 140, y: 270, w: 40, h: 110, opaque: true },
      { x: 35, y: 250, w: 90, h: 28, opaque: true },
    ],
  },
];

export class ShadowPuppeteerGame implements GameInstance {
  private ctx!: GameContext;
  private level = 1;
  private readonly maxLevels = 6;
  private score = 0;

  private playerX = 70;
  private playerY = 540;
  private playerVx = 0;
  private playerVy = 0;
  private isGrounded = false;
  private umbraHp = 100;

  private lanternX = 90;
  private lanternY = 460;
  private holdingLantern = false;
  private blocks: SolidBlock[] = [];
  private exitX = 520;
  private exitY = 360;
  private shadowPolys: Vector2[][] = [];

  private moveLeft = false;
  private moveRight = false;
  private moveUp = false;
  private moveDown = false;
  private stageClearTimer = 0;
  private isWon = false;
  private campaignWon = false;
  private gameOver = false;
  private isPaused = false;
  private animTime = 0;

  public init(ctx: GameContext): void {
    this.ctx = ctx;
    this.reset();
  }

  public reset(seed?: number): void {
    if (seed !== undefined) this.ctx.random.reset(seed);
    this.ctx.particles.clear();
    this.level = 1;
    this.score = 0;
    this.isWon = false;
    this.campaignWon = false;
    this.gameOver = false;
    this.isPaused = false;
    this.stageClearTimer = 0;
    this.animTime = 0;
    this.loadRoom(this.level);
  }

  private loadRoom(lvl: number): void {
    const def = ROOMS[(lvl - 1) % ROOMS.length];
    this.playerX = def.spawnX;
    this.playerY = def.spawnY;
    this.playerVx = 0;
    this.playerVy = 0;
    this.isGrounded = false;
    this.umbraHp = 100;
    this.lanternX = def.lanternX;
    this.lanternY = def.lanternY;
    this.holdingLantern = false;
    this.exitX = def.exitX;
    this.exitY = def.exitY;
    this.blocks = def.blocks.map((b) => ({ ...b }));
    this.recomputeShadows();
  }

  private recomputeShadows(): void {
    this.shadowPolys = [];
    const lx = this.lanternX;
    const ly = this.lanternY;

    for (const b of this.blocks) {
      if (!b.opaque) continue;
      // Project shadow polygon from lantern through top-left/top-right/bottom corners away from lantern
      const corners = [
        new Vector2(b.x, b.y),
        new Vector2(b.x + b.w, b.y),
        new Vector2(b.x + b.w, b.y + b.h),
        new Vector2(b.x, b.y + b.h),
      ];
      let minAngle = Infinity;
      let maxAngle = -Infinity;
      let cMin = corners[0];
      let cMax = corners[0];
      const baseAngle = Math.atan2(b.y + b.h / 2 - ly, b.x + b.w / 2 - lx);

      for (const c of corners) {
        let diff = Math.atan2(c.y - ly, c.x - lx) - baseAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (diff < minAngle) { minAngle = diff; cMin = c; }
        if (diff > maxAngle) { maxAngle = diff; cMax = c; }
      }

      const far = 900;
      const pMinFar = new Vector2(cMin.x + Math.cos(baseAngle + minAngle) * far, cMin.y + Math.sin(baseAngle + minAngle) * far);
      const pMaxFar = new Vector2(cMax.x + Math.cos(baseAngle + maxAngle) * far, cMax.y + Math.sin(baseAngle + maxAngle) * far);
      this.shadowPolys.push([cMin, pMinFar, pMaxFar, cMax]);
    }
  }

  private isInShadow(x: number, y: number): boolean {
    const pt = new Vector2(x, y);
    for (const poly of this.shadowPolys) {
      if (pointInPolygon(pt, poly)) return true;
    }
    return false;
  }

  private isSolidAtFeet(x: number, y: number): boolean {
    for (const b of this.blocks) {
      if (x >= b.x - 8 && x <= b.x + b.w + 8 && y >= b.y && y <= b.y + b.h) {
        return true;
      }
    }
    // Dynamic Raycast Shadow Terrain is solid physical walkable ground!
    return this.isInShadow(x, y);
  }

  public update(dt: number): void {
    this.ctx.particles.update(dt);
    if (this.gameOver || this.isPaused) return;
    this.animTime += dt;

    if (this.isWon && !this.campaignWon) {
      this.stageClearTimer += dt;
      if (this.stageClearTimer >= 1.4) {
        this.isWon = false;
        this.level++;
        this.loadRoom(this.level);
      }
      return;
    }
    if (this.campaignWon) return;

    // Pointer lantern positioning
    const ptr = this.ctx.input.getPointer();
    if (ptr.isInside && ptr.isDown) {
      this.lanternX = Math.max(30, Math.min(570, ptr.x));
      this.lanternY = Math.max(70, Math.min(650, ptr.y));
      this.recomputeShadows();
    }

    if (this.holdingLantern) {
      const lx = (this.moveRight ? 1 : 0) - (this.moveLeft ? 1 : 0);
      const ly = (this.moveDown ? 1 : 0) - (this.moveUp ? 1 : 0);
      this.lanternX = Math.max(30, Math.min(570, this.lanternX + lx * 260 * dt));
      this.lanternY = Math.max(70, Math.min(650, this.lanternY + ly * 260 * dt));
      this.recomputeShadows();
    } else {
      const ix = (this.moveRight ? 1 : 0) - (this.moveLeft ? 1 : 0);
      this.playerVx = ix * 220;
    }

    const prevY = this.playerY;
    this.playerVy += 920 * dt;
    this.playerX = Math.max(20, Math.min(580, this.playerX + this.playerVx * dt));
    this.playerY += this.playerVy * dt;
    this.isGrounded = false;

    if (this.playerVy >= 0) {
      // Sample swept steps along shadow/solid top surface
      for (let stepY = Math.floor(prevY); stepY <= Math.ceil(this.playerY); stepY += 4) {
        if (this.isSolidAtFeet(this.playerX, stepY + 14)) {
          this.playerY = stepY;
          this.playerVy = 0;
          this.isGrounded = true;
          break;
        }
      }
    }

    // Direct light burns Umbra unless inside cast shadow
    const inSafeShadow = this.isInShadow(this.playerX, this.playerY) || Math.hypot(this.playerX - this.lanternX, this.playerY - this.lanternY) > 360;
    if (inSafeShadow) {
      this.umbraHp = Math.min(100, this.umbraHp + 18 * dt);
    } else {
      this.umbraHp -= 22 * dt;
    }

    if (this.umbraHp <= 0 || this.playerY > 710) {
      this.gameOver = true;
      this.ctx.audio?.playGameOver?.();
      this.ctx.particles.emitBurst(this.playerX, Math.min(680, this.playerY), 26, ["#FACC15", "#EF4444"], 70, 220);
      this.ctx.session.endSession("lost");
      return;
    }

    // Check Umbra Exit Portal
    if (Math.hypot(this.playerX - this.exitX, this.playerY - this.exitY) < 28) {
      this.isWon = true;
      this.stageClearTimer = 0;
      this.score += 600 * this.level + Math.round(this.umbraHp * 4);
      this.ctx.audio?.playVictory?.();
      this.ctx.particles.emitBurst(this.exitX, this.exitY, 35, ["#A855F7", "#00F0FF", "#FFFFFF"], 80, 240);
      if (this.level >= this.maxLevels) {
        this.campaignWon = true;
        this.score += 2000;
        this.ctx.session.endSession("won");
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
      this.holdingLantern = false;
      return;
    }

    if (action === "MOVE_LEFT") this.moveLeft = isPressed;
    if (action === "MOVE_RIGHT") this.moveRight = isPressed;
    if (action === "MOVE_UP") {
      this.moveUp = isPressed;
      if (isPressed && !this.holdingLantern && this.isGrounded) {
        this.playerVy = -460;
        this.isGrounded = false;
        this.ctx.audio?.playMove?.();
      }
    }
    if (action === "MOVE_DOWN") this.moveDown = isPressed;
    if (action === "ACTION_PRIMARY" && isPressed && this.isGrounded && !this.holdingLantern) {
      this.playerVy = -460;
      this.isGrounded = false;
      this.ctx.audio?.playMove?.();
    }
    if (action === "ACTION_SECONDARY" || action === "ROTATE") {
      this.holdingLantern = isPressed;
    }
  }

  public pause(): void {
    this.isPaused = true;
    this.moveLeft = false;
    this.moveRight = false;
    this.moveUp = false;
    this.moveDown = false;
    this.holdingLantern = false;
  }

  public resume(): void { this.isPaused = false; }
  public destroy(): void { this.ctx.particles.clear(); }
  public getScore(): number { return this.score; }
  public getLevel(): number { return this.level; }

  public getTelemetry(): HudMetric[] {
    return [
      { label: "CHAMBER", value: `${this.level}/${this.maxLevels}`, accent: "cyan" },
      { label: "UMBRA", value: `${Math.max(0, Math.round(this.umbraHp))}%`, accent: this.umbraHp > 35 ? "green" : "pink" },
    ];
  }

  public render(renderer: Renderer): void {
    const pr = renderer as PixelRenderer;
    const ctx2d = pr.getContext?.() as CanvasRenderingContext2D | null;
    const w = renderer.getWidth();
    const h = renderer.getHeight();

    // Warm Amber Light Gallery Background
    pr.clear("#291E12");
    pr.drawCircle(this.lanternX, this.lanternY, 260, "rgba(251, 191, 36, 0.14)", true);

    // Draw Solid Cast Shadow Polygons
    for (const poly of this.shadowPolys) {
      if (ctx2d) {
        ctx2d.fillStyle = "rgba(10, 12, 26, 0.92)";
        ctx2d.strokeStyle = "#6366F1";
        ctx2d.lineWidth = 1.5;
        ctx2d.beginPath();
        ctx2d.moveTo(poly[0].x, poly[0].y);
        for (let i = 1; i < poly.length; i++) ctx2d.lineTo(poly[i].x, poly[i].y);
        ctx2d.closePath();
        ctx2d.fill();
        ctx2d.stroke();
      }
    }

    for (const b of this.blocks) {
      pr.drawRect(b.x, b.y, b.w, b.h, "#334155", true);
      pr.drawRect(b.x, b.y, b.w, b.h, "#94A3B8", false);
    }

    // Lantern
    pr.drawCircle(this.lanternX, this.lanternY, 12, "#FBBF24", true);
    pr.drawCircle(this.lanternX, this.lanternY, 5, "#FFFFFF", true);

    // Exit Portal
    pr.drawCircle(this.exitX, this.exitY, 18, "#7E22CE", true);
    pr.drawCircle(this.exitX, this.exitY, 10, "#C084FC", false);

    // Shadow Puppet Avatar
    pr.drawRect(this.playerX - 8, this.playerY - 14, 16, 28, "#0F172A", true);
    pr.drawRect(this.playerX - 8, this.playerY - 14, 16, 28, "#A855F7", false);
    pr.drawCircle(this.playerX + 2, this.playerY - 8, 2.5, "#00F0FF", true);

    this.ctx.particles.render(pr);

    pr.drawRect(12, 12, w - 24, 42, "rgba(8, 14, 28, 0.94)", true);
    pr.drawText(`SHADOW PUPPETEER • RM ${this.level}/${this.maxLevels}`, 24, 38, { size: 12, color: "#FBBF24", font: "monospace" });
    pr.drawText(`UMBRA ${Math.round(this.umbraHp)}%`, w - 24, 38, { size: 12, color: "#C084FC", align: "right", font: "monospace" });
    pr.drawText("[A/D+SPACE: WALK SHADOWS  •  DRAG/SHIFT+ARROWS: MOVE LANTERN]", w / 2, h - 16, {
      size: 9, color: "#CBD5E1", align: "center", font: "monospace",
    });

    if (this.gameOver || this.campaignWon) {
      pr.drawRect(0, h / 2 - 48, w, 96, "rgba(8, 14, 28, 0.96)", true);
      pr.drawRect(0, h / 2 - 48, w, 96, this.campaignWon ? "#22C55E" : "#EF4444", false);
      pr.drawText(this.campaignWon ? "ALL GALLERIES TRAVERSED!" : "DISSOLVED IN LIGHT", w / 2, h / 2 - 10, {
        size: 19, color: this.campaignWon ? "#22C55E" : "#EF4444", align: "center", font: "monospace",
      });
      pr.drawText("PRESS [R] TO RELIGHT LANTERN", w / 2, h / 2 + 20, { size: 12, color: "#CBD5E1", align: "center", font: "monospace" });
    }
  }
}

export const PixelJumperGame = ShadowPuppeteerGame;
