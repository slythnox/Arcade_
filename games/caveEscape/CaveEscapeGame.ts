import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { PixelRenderer } from "../../engine/rendering/PixelRenderer";
import type { GameAction, HudMetric } from "../../core/types/game";
import { Vector2 } from "../../core/math/vector";

interface RevealedPip {
  x: number;
  y: number;
  life: number;
  color: string;
}

interface SonarRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

interface Stalker {
  pos: Vector2;
  target: Vector2 | null;
  alertTimer: number;
  speed: number;
  revealedTimer: number;
}

interface Beacon {
  x: number;
  y: number;
  collected: boolean;
  revealedTimer: number;
}

export class SonarEchoGame implements GameInstance {
  private ctx!: GameContext;
  private readonly cols = 13;
  private readonly rows = 13;
  private readonly cellSize = 42;
  private readonly offX = 27;
  private readonly offY = 80;

  private walls: boolean[][] = [];
  private playerPos: Vector2 = new Vector2(1.5, 1.5);
  private exitCell = { x: 11, y: 11 };
  private beacons: Beacon[] = [];
  private stalkers: Stalker[] = [];
  private pips: RevealedPip[] = [];
  private rings: SonarRing[] = [];
  private decoys: { x: number; y: number; timer: number }[] = [];

  private moveLeft = false;
  private moveRight = false;
  private moveUp = false;
  private moveDown = false;
  private decoyCount = 3;
  private pingCooldown = 0;
  private hull = 3;
  private invulnTimer = 0;

  private level = 1;
  private readonly maxLevels = 6;
  private score = 0;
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
    this.hull = 3;
    this.score = 0;
    this.isWon = false;
    this.campaignWon = false;
    this.gameOver = false;
    this.isPaused = false;
    this.stageTimer = 0;
    this.moveLeft = false;
    this.moveRight = false;
    this.moveUp = false;
    this.moveDown = false;
    this.loadTrench(this.level);
  }

  private gridToWorld(gx: number, gy: number): { x: number; y: number } {
    return { x: this.offX + gx * this.cellSize, y: this.offY + gy * this.cellSize };
  }

  private loadTrench(lvl: number): void {
    // Generate guaranteed connected maze via randomized DFS + extra loops
    this.walls = Array.from({ length: this.rows }, () => Array(this.cols).fill(true));
    const carve = (cx: number, cy: number) => {
      this.walls[cy][cx] = false;
      const dirs = this.ctx.random.shuffle([
        [0, -2], [2, 0], [0, 2], [-2, 0],
      ]);
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx > 0 && nx < this.cols - 1 && ny > 0 && ny < this.rows - 1 && this.walls[ny][nx]) {
          this.walls[cy + dy / 2][cx + dx / 2] = false;
          carve(nx, ny);
        }
      }
    };
    carve(1, 1);
    for (let r = 2; r < this.rows - 2; r++) {
      for (let c = 2; c < this.cols - 2; c++) {
        if (this.walls[r][c] && this.ctx.random.next() < 0.16) this.walls[r][c] = false;
      }
    }

    this.playerPos = new Vector2(1.5, 1.5);
    this.exitCell = { x: this.cols - 2, y: this.rows - 2 };
    this.walls[this.exitCell.y][this.exitCell.x] = false;
    this.decoyCount = 3;
    this.pingCooldown = 0;
    this.invulnTimer = 1.2;
    this.pips = [];
    this.rings = [];
    this.decoys = [];

    const openCells: { x: number; y: number }[] = [];
    for (let r = 1; r < this.rows - 1; r++) {
      for (let c = 1; c < this.cols - 1; c++) {
        if (!this.walls[r][c] && Math.hypot(c - 1.5, r - 1.5) > 3.5 && !(c === this.exitCell.x && r === this.exitCell.y)) {
          openCells.push({ x: c + 0.5, y: r + 0.5 });
        }
      }
    }
    const shuffled = this.ctx.random.shuffle(openCells);

    this.beacons = [];
    for (let i = 0; i < 3 && i < shuffled.length; i++) {
      this.beacons.push({ x: shuffled[i].x, y: shuffled[i].y, collected: false, revealedTimer: 2.0 });
    }

    this.stalkers = [];
    const stalkerCount = Math.min(4, 1 + Math.floor(lvl / 2));
    for (let i = 0; i < stalkerCount && 3 + i < shuffled.length; i++) {
      const cell = shuffled[3 + i];
      this.stalkers.push({
        pos: new Vector2(cell.x, cell.y),
        target: null,
        alertTimer: 0,
        speed: 1.9 + lvl * 0.22,
        revealedTimer: 0,
      });
    }

    this.emitSonar(this.playerPos.x, this.playerPos.y, 4.2, false);
  }

  public emitSonar(gridX: number, gridY: number, tileRadius: number, alertStalkers: boolean = true): void {
    const worldPt = this.gridToWorld(gridX, gridY);
    this.rings.push({
      x: worldPt.x,
      y: worldPt.y,
      radius: 8,
      maxRadius: tileRadius * this.cellSize,
      alpha: 1,
      color: alertStalkers ? "#00F0FF" : "#34D399",
    });
    this.ctx.audio?.playTone?.(alertStalkers ? 780 : 520, "sine", 140, 0.18);

    // Paint revealed wall pips in radius
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (!this.walls[r][c]) continue;
        const d = Math.hypot(c + 0.5 - gridX, r + 0.5 - gridY);
        if (d <= tileRadius) {
          this.pips.push({ x: c, y: r, life: 4.5 - (d / tileRadius) * 1.5, color: "#00F0FF" });
        }
      }
    }

    for (const b of this.beacons) {
      if (!b.collected && Math.hypot(b.x - gridX, b.y - gridY) <= tileRadius) {
        b.revealedTimer = 5.0;
      }
    }

    if (alertStalkers) {
      for (const s of this.stalkers) {
        const d = Math.hypot(s.pos.x - gridX, s.pos.y - gridY);
        if (d <= tileRadius * 1.35) {
          s.target = new Vector2(gridX, gridY);
          s.alertTimer = 4.5;
          s.revealedTimer = 3.5;
        }
      }
    }
  }

  public triggerPing(): void {
    if (this.pingCooldown > 0 || this.gameOver || this.isWon || this.isPaused) return;
    this.pingCooldown = 0.7;
    this.emitSonar(this.playerPos.x, this.playerPos.y, 5.2, true);
  }

  public tossDecoy(): void {
    if (this.decoyCount <= 0 || this.gameOver || this.isWon || this.isPaused) return;
    this.decoyCount--;
    this.decoys.push({ x: this.playerPos.x, y: this.playerPos.y, timer: 4.0 });
    this.emitSonar(this.playerPos.x, this.playerPos.y, 6.2, true);
  }

  private isPassable(gx: number, gy: number): boolean {
    const cx = Math.floor(gx);
    const cy = Math.floor(gy);
    if (cx < 0 || cx >= this.cols || cy < 0 || cy >= this.rows) return false;
    return !this.walls[cy][cx];
  }

  public update(dt: number): void {
    this.ctx.particles.update(dt);
    if (this.gameOver || this.isPaused) return;

    if (this.isWon && !this.campaignWon) {
      this.stageTimer += dt;
      if (this.stageTimer >= 1.4) {
        this.isWon = false;
        this.level++;
        this.loadTrench(this.level);
      }
      return;
    }
    if (this.campaignWon) return;

    if (this.pingCooldown > 0) this.pingCooldown = Math.max(0, this.pingCooldown - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);

    const ptr = this.ctx.input.getPointer();
    if (ptr.justPressed && ptr.isInside) {
      if (ptr.button === 2) this.tossDecoy();
      else this.triggerPing();
    }

    const ix = (this.moveRight ? 1 : 0) - (this.moveLeft ? 1 : 0);
    const iy = (this.moveDown ? 1 : 0) - (this.moveUp ? 1 : 0);
    const speed = 3.2;
    const nx = this.playerPos.x + ix * speed * dt;
    const ny = this.playerPos.y + iy * speed * dt;
    if (this.isPassable(nx, this.playerPos.y)) this.playerPos.x = nx;
    if (this.isPassable(this.playerPos.x, ny)) this.playerPos.y = ny;

    for (let i = this.pips.length - 1; i >= 0; i--) {
      this.pips[i].life -= dt;
      if (this.pips[i].life <= 0) this.pips.splice(i, 1);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.radius += 260 * dt;
      r.alpha = Math.max(0, 1 - r.radius / r.maxRadius);
      if (r.radius >= r.maxRadius) this.rings.splice(i, 1);
    }

    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const d = this.decoys[i];
      d.timer -= dt;
      for (const s of this.stalkers) {
        if (Math.hypot(s.pos.x - d.x, s.pos.y - d.y) < 7) {
          s.target = new Vector2(d.x, d.y);
          s.alertTimer = 2.0;
        }
      }
      if (d.timer <= 0) this.decoys.splice(i, 1);
    }

    // Beacons
    for (const b of this.beacons) {
      if (b.revealedTimer > 0) b.revealedTimer = Math.max(0, b.revealedTimer - dt);
      if (!b.collected && Math.hypot(this.playerPos.x - b.x, this.playerPos.y - b.y) < 0.75) {
        b.collected = true;
        this.score += 350;
        this.ctx.audio?.playCoin?.();
        const wp = this.gridToWorld(b.x, b.y);
        this.ctx.particles.emitBurst(wp.x, wp.y, 18, ["#FACC15", "#FFFFFF"], 60, 180);
      }
    }

    // Stalkers move toward heard acoustic pings or patrol gently
    for (const s of this.stalkers) {
      if (s.revealedTimer > 0) s.revealedTimer = Math.max(0, s.revealedTimer - dt);
      if (s.alertTimer > 0) {
        s.alertTimer -= dt;
        if (s.target) {
          const dx = s.target.x - s.pos.x;
          const dy = s.target.y - s.pos.y;
          const d = Math.hypot(dx, dy);
          if (d > 0.2) {
            const sx = s.pos.x + (dx / d) * s.speed * dt;
            const sy = s.pos.y + (dy / d) * s.speed * dt;
            if (this.isPassable(sx, s.pos.y)) s.pos.x = sx;
            if (this.isPassable(s.pos.x, sy)) s.pos.y = sy;
          }
        }
      }

      if (this.invulnTimer <= 0 && Math.hypot(s.pos.x - this.playerPos.x, s.pos.y - this.playerPos.y) < 0.65) {
        this.hull--;
        this.invulnTimer = 1.6;
        this.ctx.audio?.playExplosion?.();
        if (this.hull <= 0) {
          this.gameOver = true;
          this.ctx.audio?.playGameOver?.();
          this.ctx.session.endSession("lost");
          return;
        }
      }
    }

    // Extraction Check
    const allBeacons = this.beacons.every((b) => b.collected);
    if (allBeacons && Math.hypot(this.playerPos.x - (this.exitCell.x + 0.5), this.playerPos.y - (this.exitCell.y + 0.5)) < 0.8) {
      this.isWon = true;
      this.stageTimer = 0;
      this.score += 800 * this.level;
      this.ctx.audio?.playVictory?.();
      if (this.level >= this.maxLevels) {
        this.campaignWon = true;
        this.score += 1800;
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
      return;
    }

    if (action === "MOVE_LEFT") this.moveLeft = isPressed;
    if (action === "MOVE_RIGHT") this.moveRight = isPressed;
    if (action === "MOVE_UP") this.moveUp = isPressed;
    if (action === "MOVE_DOWN") this.moveDown = isPressed;
    if (action === "ACTION_PRIMARY" && isPressed) this.triggerPing();
    if ((action === "ACTION_SECONDARY" || action === "ROTATE") && isPressed) this.tossDecoy();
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
    const collected = this.beacons.filter((b) => b.collected).length;
    return [
      { label: "TRENCH", value: `${this.level}/${this.maxLevels}`, accent: "cyan" },
      { label: "BEACONS", value: `${collected}/${this.beacons.length}`, accent: "yellow" },
      { label: "DECOYS", value: this.decoyCount, accent: "green" },
    ];
  }

  public render(renderer: Renderer): void {
    const pr = renderer as PixelRenderer;
    const w = renderer.getWidth();
    const h = renderer.getHeight();
    pr.clear("#02040A");

    // Phosphor Revealed Walls
    for (const pip of this.pips) {
      const alpha = Math.max(0.08, Math.min(0.85, pip.life / 4.5));
      const wx = this.offX + pip.x * this.cellSize;
      const wy = this.offY + pip.y * this.cellSize;
      pr.drawRect(wx + 2, wy + 2, this.cellSize - 4, this.cellSize - 4, `rgba(0, 240, 255, ${alpha})`, false);
    }

    for (const r of this.rings) {
      pr.drawCircle(r.x, r.y, r.radius, `rgba(0, 240, 255, ${r.alpha * 0.7})`, false);
    }

    for (const d of this.decoys) {
      const wp = this.gridToWorld(d.x, d.y);
      pr.drawCircle(wp.x, wp.y, 7, "#34D399", true);
    }

    for (const b of this.beacons) {
      if (b.collected || b.revealedTimer <= 0) continue;
      const wp = this.gridToWorld(b.x, b.y);
      pr.drawCircle(wp.x, wp.y, 9, "#FACC15", true);
    }

    for (const s of this.stalkers) {
      if (s.revealedTimer <= 0 && Math.hypot(s.pos.x - this.playerPos.x, s.pos.y - this.playerPos.y) > 2.2) continue;
      const wp = this.gridToWorld(s.pos.x, s.pos.y);
      pr.drawCircle(wp.x, wp.y, 11, "#EF4444", true);
    }

    if (this.beacons.every((b) => b.collected)) {
      const ep = this.gridToWorld(this.exitCell.x + 0.5, this.exitCell.y + 0.5);
      pr.drawRect(ep.x - 14, ep.y - 14, 28, 28, "#22C55E", false);
    }

    const pp = this.gridToWorld(this.playerPos.x, this.playerPos.y);
    pr.drawCircle(pp.x, pp.y, 10, "#38BDF8", true);
    pr.drawCircle(pp.x, pp.y, 4, "#FFFFFF", true);

    this.ctx.particles.render(pr);

    pr.drawRect(12, 12, w - 24, 42, "rgba(8, 14, 28, 0.94)", true);
    const got = this.beacons.filter((b) => b.collected).length;
    pr.drawText(`SONAR ECHO • TRENCH ${this.level}/${this.maxLevels}`, 24, 38, { size: 12, color: "#00F0FF", font: "monospace" });
    pr.drawText(`BEACONS ${got}/${this.beacons.length} • DECOY ${this.decoyCount} • HP ${"♥".repeat(Math.max(0, this.hull))}`, w - 24, 38, {
      size: 11, color: "#FACC15", align: "right", font: "monospace",
    });

    pr.drawText("[WASD: SWIM  •  SPACE/CLICK: SONAR PING  •  X: TOSS DECOY]", w / 2, h - 16, {
      size: 9, color: "#94A3B8", align: "center", font: "monospace",
    });

    if (this.gameOver || this.campaignWon) {
      pr.drawRect(0, h / 2 - 48, w, 96, "rgba(8, 14, 28, 0.96)", true);
      pr.drawRect(0, h / 2 - 48, w, 96, this.campaignWon ? "#22C55E" : "#EF4444", false);
      pr.drawText(this.campaignWon ? "ALL ABYSSAL TRENCHES MAPPED!" : "SUBMERSIBLE CRUSHED BY STALKER", w / 2, h / 2 - 10, {
        size: 18, color: this.campaignWon ? "#22C55E" : "#EF4444", align: "center", font: "monospace",
      });
      pr.drawText("PRESS [R] TO DIVE AGAIN", w / 2, h / 2 + 20, { size: 12, color: "#CBD5E1", align: "center", font: "monospace" });
    }
  }
}

export const CaveEscapeGame = SonarEchoGame;
