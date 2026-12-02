import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { PixelRenderer } from "../../engine/rendering/PixelRenderer";
import type { GameAction, HudMetric } from "../../core/types/game";

enum Tile {
  EMPTY = 0,
  SOIL = 1,
  ROCK = 2,
}

interface Enemy {
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  inflation: number;
  moveTimer: number;
}

interface Boulder {
  c: number;
  r: number;
  wobble: number;
  falling: boolean;
  fallTimer: number;
}

export class CaveHunterGame implements GameInstance {
  private ctx!: GameContext;
  private isPaused: boolean = false;
  private gameOver: boolean = false;
  private isWon: boolean = false;
  private isCampaignWon: boolean = false;
  private winTimer: number = 0;
  private score: number = 0;
  private level: number = 1;
  private readonly maxLevels = 6;
  private lives: number = 3;

  private grid: Tile[][] = [];
  private readonly cols = 18;
  private readonly rows = 18;
  private readonly tileSize = 32;

  private playerX: number = 9;
  private playerY: number = 2;
  private playerFacing: "left" | "right" | "up" | "down" = "right";

  private enemies: Enemy[] = [];
  private boulders: Boulder[] = [];
  private animTime: number = 0;

  public init(ctx: GameContext): void {
    this.ctx = ctx;
    this.reset();
  }

  public reset(seed?: number): void {
    if (seed !== undefined) this.ctx.random.reset(seed);
    this.isPaused = false;
    this.gameOver = false;
    this.isWon = false;
    this.isCampaignWon = false;
    this.winTimer = 0;
    this.score = 0;
    this.level = 1;
    this.lives = 3;
    this.ctx.particles.clear();
    this.loadLevel();
  }

  private loadLevel(): void {
    this.isWon = false;
    this.winTimer = 0;
    this.grid = [];
    this.boulders = [];
    for (let r = 0; r < this.rows; r++) {
      const row: Tile[] = [];
      for (let c = 0; c < this.cols; c++) {
        if (r === 0) row.push(Tile.EMPTY); // Sky surface
        else row.push(Tile.SOIL);
      }
      this.grid.push(row);
    }

    // Starting player tunnel
    this.playerX = 9;
    this.playerY = 1;
    this.grid[1][9] = Tile.EMPTY;
    this.grid[2][9] = Tile.EMPTY;

    // Place rocks away from starting shaft
    let placed = 0;
    let attempts = 0;
    while (placed < 4 && attempts < 40) {
      attempts++;
      const rx = Math.floor(this.ctx.random.next() * (this.cols - 2)) + 1;
      const ry = Math.floor(this.ctx.random.next() * (this.rows - 6)) + 3;
      if (rx === 9 && ry <= 4) continue;
      if (this.grid[ry][rx] !== Tile.ROCK) {
        this.grid[ry][rx] = Tile.ROCK;
        this.boulders.push({ c: rx, r: ry, wobble: 0, falling: false, fallTimer: 0 });
        placed++;
      }
    }

    // Spawn enemies in pre-dug pockets
    this.enemies = [];
    const count = 3 + Math.min(5, this.level);
    for (let i = 0; i < count; i++) {
      let ex = Math.floor(this.ctx.random.next() * (this.cols - 4)) + 2;
      let ey = Math.floor(this.ctx.random.next() * (this.rows - 6)) + 4;
      if (Math.abs(ex - this.playerX) <= 2 && Math.abs(ey - this.playerY) <= 3) {
        ex = ex < 9 ? 2 : this.cols - 3;
        ey = Math.min(this.rows - 2, ey + 4);
      }
      if (this.grid[ey][ex] === Tile.ROCK) continue;
      this.grid[ey][ex] = Tile.EMPTY;
      if (this.grid[ey][Math.min(this.cols - 1, ex + 1)] !== Tile.ROCK) {
        this.grid[ey][Math.min(this.cols - 1, ex + 1)] = Tile.EMPTY;
      }
      this.enemies.push({
        x: ex,
        y: ey,
        dirX: 1,
        dirY: 0,
        inflation: 0,
        moveTimer: 0,
      });
    }
  }

  private addParticles(x: number, y: number, color: string, count = 8): void {
    this.ctx.particles.emitBurst(x, y, count, [color, "#FFFFFF"], 30, 110);
  }

  public update(dt: number): void {
    this.ctx.particles.update(dt);
    if (this.gameOver || this.isPaused) return;
    this.animTime += dt;

    if (this.isWon) {
      if (this.isCampaignWon) return;
      this.winTimer -= dt;
      if (this.winTimer <= 0) {
        this.level++;
        this.loadLevel();
      }
      return;
    }

    // Update falling boulders
    for (let i = this.boulders.length - 1; i >= 0; i--) {
      const b = this.boulders[i];
      if (!b.falling) {
        if (b.r + 1 < this.rows && this.grid[b.r + 1][b.c] === Tile.EMPTY) {
          b.wobble += dt;
          if (b.wobble >= 0.45) {
            b.falling = true;
            b.fallTimer = 0;
          }
        } else {
          b.wobble = 0;
        }
      } else {
        b.fallTimer += dt;
        if (b.fallTimer >= 0.14) {
          b.fallTimer = 0;
          if (b.r + 1 < this.rows && this.grid[b.r + 1][b.c] === Tile.EMPTY) {
            this.grid[b.r][b.c] = Tile.EMPTY;
            b.r++;
            this.grid[b.r][b.c] = Tile.ROCK;

            // Crush any enemy caught underneath
            const before = this.enemies.length;
            this.enemies = this.enemies.filter((e) => !(e.x === b.c && e.y === b.r));
            const crushed = before - this.enemies.length;
            if (crushed > 0) {
              this.score += crushed * 1000;
              this.addParticles(12 + b.c * this.tileSize + 16, 64 + b.r * this.tileSize + 16, "#FBBF24", 18);
              this.ctx.audio.playExplosion();
            }

            // Crush player if underneath
            if (b.c === this.playerX && b.r === this.playerY) {
              this.hurtPlayer();
              return;
            }
          } else {
            // Landed on soil/bottom -> shatter if dropped
            this.grid[b.r][b.c] = Tile.EMPTY;
            this.addParticles(12 + b.c * this.tileSize + 16, 64 + b.r * this.tileSize + 16, "#94A3B8", 12);
            this.ctx.audio.playHit();
            this.boulders.splice(i, 1);
          }
        }
      }
    }

    // Deflate & move enemies
    const stepPeriod = Math.max(0.26, 0.48 - this.level * 0.03);
    for (const e of this.enemies) {
      if (e.inflation > 0) {
        e.inflation = Math.max(0, e.inflation - dt * 0.8);
      } else {
        e.moveTimer += dt;
        if (e.moveTimer >= stepPeriod) {
          e.moveTimer = 0;
          const dirs = [
            { x: 1, y: 0 },
            { x: -1, y: 0 },
            { x: 0, y: 1 },
            { x: 0, y: -1 },
          ];
          const d = dirs[Math.floor(this.ctx.random.next() * dirs.length)];
          const nx = e.x + d.x;
          const ny = e.y + d.y;

          if (nx >= 0 && nx < this.cols && ny >= 1 && ny < this.rows) {
            if (this.grid[ny][nx] !== Tile.ROCK) {
              e.x = nx;
              e.y = ny;
            }
          }
        }
      }

      if (e.inflation === 0 && e.x === this.playerX && e.y === this.playerY) {
        this.hurtPlayer();
        return;
      }
    }

    // Check level win
    if (this.enemies.length === 0) {
      this.isWon = true;
      this.score += 2500 * this.level;
      this.ctx.audio.playVictory();
      if (this.level >= this.maxLevels) {
        this.isCampaignWon = true;
        this.score += 5000;
        this.ctx.session.endSession("won");
      } else {
        this.winTimer = 1.5;
      }
    }
  }

  private hurtPlayer(): void {
    this.lives--;
    this.ctx.audio.playExplosion();
    this.addParticles(12 + this.playerX * this.tileSize + 16, 64 + this.playerY * this.tileSize + 16, "#EF4444", 16);
    if (this.lives <= 0) {
      this.gameOver = true;
      this.ctx.session.endSession("lost");
    } else {
      this.playerX = 9;
      this.playerY = 1;
    }
  }

  public handleInput(action: GameAction, isPressed: boolean): void {
    if (!isPressed || this.gameOver || this.isPaused) {
      if (action === "RESTART" && isPressed) this.reset();
      return;
    }

    const tryMove = (dx: number, dy: number, facing: "left" | "right" | "up" | "down") => {
      this.playerFacing = facing;
      const nx = this.playerX + dx;
      const ny = this.playerY + dy;

      if (nx >= 0 && nx < this.cols && ny >= 1 && ny < this.rows) {
        if (this.grid[ny][nx] !== Tile.ROCK) {
          if (this.grid[ny][nx] === Tile.SOIL) {
            this.grid[ny][nx] = Tile.EMPTY;
            this.score += 20;
            const ox = 12 + nx * this.tileSize + 16;
            const oy = 64 + ny * this.tileSize + 16;
            this.addParticles(ox, oy, "#B45309", 4);
          }
          this.playerX = nx;
          this.playerY = ny;
          this.ctx.audio.playMove();
        }
      }
    };

    switch (action) {
      case "MOVE_LEFT": tryMove(-1, 0, "left"); break;
      case "MOVE_RIGHT": tryMove(1, 0, "right"); break;
      case "MOVE_UP": tryMove(0, -1, "up"); break;
      case "MOVE_DOWN": tryMove(0, 1, "down"); break;
      case "ACTION_PRIMARY":
        // Pump hose forward
        let hx = this.playerX;
        let hy = this.playerY;
        if (this.playerFacing === "left") hx--;
        if (this.playerFacing === "right") hx++;
        if (this.playerFacing === "up") hy--;
        if (this.playerFacing === "down") hy++;

        for (const e of this.enemies) {
          if (e.x === hx && e.y === hy) {
            e.inflation += 1.0;
            this.ctx.audio.playHit();
            const ox = 12 + e.x * this.tileSize + 16;
            const oy = 64 + e.y * this.tileSize + 16;
            this.addParticles(ox, oy, "#FFD84D", 6);

            if (e.inflation >= 3.0) {
              this.enemies = this.enemies.filter((en) => en !== e);
              this.score += 500;
              this.addParticles(ox, oy, "#EF4444", 16);
              this.ctx.audio.playExplosion();
            }
            break;
          }
        }
        break;
      case "RESTART":
        this.reset();
        break;
    }
  }

  public pause(): void { this.isPaused = true; }
  public resume(): void { this.isPaused = false; }
  public destroy(): void { this.ctx.particles.clear(); }
  public getScore(): number { return this.score; }
  public getLevel(): number { return this.level; }
  public getLives(): number { return this.lives; }
  public getTelemetry(): HudMetric[] {
    return [
      { label: "LEVEL", value: `${this.level}/${this.maxLevels}`, accent: "cyan" },
      { label: "ENEMIES", value: this.enemies.length },
      { label: "LIVES", value: this.lives },
    ];
  }

  public render(renderer: Renderer): void {
    const pr = renderer as PixelRenderer;
    pr.clear("#040714");

    const w = renderer.getWidth();
    const h = renderer.getHeight();

    const ox = 12;
    const oy = 64;

    // 1. Sky Surface Layer (Row 0)
    pr.drawRect(ox, oy, this.cols * this.tileSize, this.tileSize, "#0284C7", true);
    pr.drawCircle(ox + 40, oy + 16, 12, "#FEF08A", true); // Sun

    // 2. Underground Soil Strata Layers
    for (let r = 1; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const x = ox + c * this.tileSize;
        const y = oy + r * this.tileSize;
        const tile = this.grid[r][c];

        if (tile === Tile.SOIL) {
          // 4 Underground Strata Colors (Yellow-Orange, Orange, Rust, Deep Brown)
          let soilBase = "#d97706";
          let soilHigh = "#fde68a";
          let soilShad = "#78350f";

          if (r > 13) {
            soilBase = "#451a03";
            soilHigh = "#78350f";
            soilShad = "#1c0a00";
          } else if (r > 9) {
            soilBase = "#9a3412";
            soilHigh = "#fdba74";
            soilShad = "#431407";
          } else if (r > 5) {
            soilBase = "#b45309";
            soilHigh = "#fcd34d";
            soilShad = "#78350f";
          }

          pr.drawPixelBlock(x, y, this.tileSize, soilBase, soilHigh, soilShad);
        } else if (tile === Tile.ROCK) {
          // Bolder Rock
          pr.drawPixelBlock(x + 2, y + 2, this.tileSize - 4, "#64748B", "#94A3B8", "#1E293B");
          pr.drawCircle(x + this.tileSize / 2, y + this.tileSize / 2, 6, "#334155", true);
        } else {
          // Dug Out Tunnel
          pr.drawRect(x, y, this.tileSize, this.tileSize, "#080e1c", true);
        }
      }
    }

    // 3. Particles
    this.ctx.particles.render(pr);

    // 4. Draw Enemies (Pooka Goggles Monster & Fygar Fire Dragon)
    for (let idx = 0; idx < this.enemies.length; idx++) {
      const e = this.enemies[idx];
      const ex = ox + e.x * this.tileSize + 16;
      const ey = oy + e.y * this.tileSize + 16;
      const sz = 12 + e.inflation * 6;
      const isFygar = idx % 2 === 1;

      if (isFygar) {
        // Fygar Green Fire Dragon
        pr.drawCircle(ex, ey, sz, e.inflation > 1.5 ? "#BBF7D0" : "#16A34A", true);
        // Wings & Spikes
        pr.drawRect(ex - sz, ey - 4, 4, 8, "#FACC15", true);
        pr.drawRect(ex + sz - 4, ey - 4, 4, 8, "#FACC15", true);
        pr.drawCircle(ex - 4, ey - 2, 2, "#FFFFFF", true);
        pr.drawCircle(ex + 4, ey - 2, 2, "#FFFFFF", true);
      } else {
        // Pooka Red Monster with Swimming Goggles
        pr.drawCircle(ex, ey, sz, e.inflation > 1.5 ? "#FCA5A5" : "#EF4444", true);
        // Yellow Swimming Goggles
        pr.drawRect(ex - 9, ey - 5, 18, 7, "#FEF08A", true);
        pr.drawCircle(ex - 4, ey - 1, 2, "#000000", true);
        pr.drawCircle(ex + 4, ey - 1, 2, "#000000", true);
        // Cute Orange Feet
        pr.drawRect(ex - 6, ey + sz - 2, 4, 3, "#F97316", true);
        pr.drawRect(ex + 2, ey + sz - 2, 4, 3, "#F97316", true);
      }
    }

    // 5. Draw Detailed Dig Dug Miner Player
    const px = ox + this.playerX * this.tileSize + 16;
    const py = oy + this.playerY * this.tileSize + 16;

    // Miner White Suit & Blue Helmet
    pr.drawPixelBlock(px - 10, py - 8, 20, "#F8FAFC", "#FFFFFF", "#94A3B8");
    pr.drawRect(px - 8, py - 14, 16, 7, "#0284C7", true); // Hard Hat
    pr.drawRect(px - 6, py - 12, 12, 4, "#38BDF8", true); // Visor

    // Miner drill / pump tool
    let hx = px;
    let hy = py;
    if (this.playerFacing === "left") hx -= 24;
    if (this.playerFacing === "right") hx += 24;
    if (this.playerFacing === "up") hy -= 24;
    if (this.playerFacing === "down") hy += 24;
    pr.drawLine(px, py, hx, hy, "#FACC15", 3);
    pr.drawCircle(hx, hy, 4, "#EF4444", true); // Hose nozzle

    // 6. Top HUD
    pr.drawRect(0, 0, w, 52, "#080e1c", true);
    pr.drawLine(0, 52, w, 52, "#1e293b", 1);
    pr.drawText(`SCORE: ${this.score}`, 20, 32, { size: 13, color: "#ffd84d", font: "monospace" });
    pr.drawText(`CAVE HUNTER • LVL ${this.level}`, w / 2, 32, { size: 13, color: "#4de8e8", align: "center", font: "monospace" });
    pr.drawText(`LIVES: ${"♥".repeat(Math.max(0, this.lives))}`, w - 20, 32, { size: 13, color: "#f43f5e", align: "right", font: "monospace" });

    if (this.gameOver) {
      pr.drawRect(0, h / 2 - 45, w, 90, "rgba(8,14,28,0.95)", true);
      pr.drawRect(0, h / 2 - 45, w, 90, "#FF3366", false);
      pr.drawText("MINER SQUASHED — GAME OVER", w / 2, h / 2 - 10, { size: 20, color: "#FF3366", align: "center", font: "monospace" });
      pr.drawText("PRESS [R] TO DIG AGAIN", w / 2, h / 2 + 18, { size: 12, color: "#cbd5e1", align: "center", font: "monospace" });
    } else if (this.isWon) {
      pr.drawRect(0, h / 2 - 45, w, 90, "rgba(8,14,28,0.95)", true);
      pr.drawRect(0, h / 2 - 45, w, 90, "#22C55E", false);
      pr.drawText(this.isCampaignWon ? "ALL CAVERNS CLEARED!" : `SECTOR ${this.level} CLEARED!`, w / 2, h / 2 - 10, { size: 20, color: "#22C55E", align: "center", font: "monospace" });
      pr.drawText(this.isCampaignWon ? "PRESS [R] TO PLAY AGAIN" : "DIGGING DEEPER INTO CAVE...", w / 2, h / 2 + 18, { size: 12, color: "#cbd5e1", align: "center", font: "monospace" });
    }
  }
}
