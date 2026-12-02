import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { PixelRenderer } from "../../engine/rendering/PixelRenderer";
import type { GameAction, HudMetric } from "../../core/types/game";
import { Vector2 } from "../../core/math/vector";

export type TrophicTier = "flora" | "grazer" | "predator";

interface Organism {
  id: number;
  tier: TrophicTier;
  pos: Vector2;
  vel: Vector2;
  energy: number;
  cooldown: number;
}

export class SymbiosisGame implements GameInstance {
  private ctx!: GameContext;
  private nextId = 1;
  private organisms: Organism[] = [];
  private hostId: number | null = null;
  private symbiotePos: Vector2 = new Vector2(300, 350);

  private moveLeft = false;
  private moveRight = false;
  private moveUp = false;
  private moveDown = false;

  private level = 1;
  private readonly maxLevels = 6;
  private cycleTimer = 20;
  private score = 0;

  private isWon = false;
  private campaignWon = false;
  private gameOver = false;
  private isPaused = false;
  private stageClearTimer = 0;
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
    this.score = 0;
    this.isWon = false;
    this.campaignWon = false;
    this.gameOver = false;
    this.isPaused = false;
    this.stageClearTimer = 0;
    this.animTime = 0;
    this.moveLeft = false;
    this.moveRight = false;
    this.moveUp = false;
    this.moveDown = false;
    this.loadBiome(this.level);
  }

  private spawnOrganism(tier: TrophicTier, x?: number, y?: number): Organism {
    const org: Organism = {
      id: this.nextId++,
      tier,
      pos: new Vector2(x ?? 80 + this.ctx.random.next() * 440, y ?? 100 + this.ctx.random.next() * 500),
      vel: new Vector2((this.ctx.random.next() - 0.5) * 80, (this.ctx.random.next() - 0.5) * 80),
      energy: 100,
      cooldown: 0,
    };
    this.organisms.push(org);
    return org;
  }

  private loadBiome(lvl: number): void {
    this.organisms = [];
    this.hostId = null;
    this.symbiotePos = new Vector2(300, 350);
    this.cycleTimer = 18 + lvl * 2;

    const floraCount = 6 + lvl;
    const grazerCount = 4 + Math.floor(lvl / 2);
    const predCount = 2 + Math.floor(lvl / 2);

    for (let i = 0; i < floraCount; i++) this.spawnOrganism("flora");
    for (let i = 0; i < grazerCount; i++) this.spawnOrganism("grazer");
    for (let i = 0; i < predCount; i++) this.spawnOrganism("predator");

    // Start latched to first grazer for immediate control
    const starter = this.organisms.find((o) => o.tier === "grazer");
    if (starter) this.hostId = starter.id;
  }

  public latchOrEject(): void {
    if (this.gameOver || this.isWon || this.isPaused) return;
    if (this.hostId !== null) {
      const current = this.organisms.find((o) => o.id === this.hostId);
      if (current) this.symbiotePos.set(current.pos.x, current.pos.y);
      this.hostId = null;
      this.ctx.audio?.playRotate?.();
      return;
    }

    let best: Organism | null = null;
    let bestDist = 90;
    for (const o of this.organisms) {
      if (o.tier === "flora") continue;
      const d = Math.hypot(o.pos.x - this.symbiotePos.x, o.pos.y - this.symbiotePos.y);
      if (d < bestDist) {
        bestDist = d;
        best = o;
      }
    }
    if (best) {
      this.hostId = best.id;
      this.ctx.audio?.playPowerUp?.();
      this.ctx.particles.emitBurst(best.pos.x, best.pos.y, 14, ["#00F0FF", "#34D399"], 40, 140);
    }
  }

  private triggerHostTrait(): void {
    if (this.gameOver || this.isWon || this.isPaused || this.hostId === null) return;
    const host = this.organisms.find((o) => o.id === this.hostId);
    if (!host || host.cooldown > 0) return;

    host.cooldown = 1.6;
    if (host.tier === "grazer") {
      // Dash toward movement & bud a new flora seed nearby
      host.vel.x *= 2.4;
      host.vel.y *= 2.4;
      this.spawnOrganism("flora", host.pos.x + (this.ctx.random.next() - 0.5) * 40, host.pos.y + (this.ctx.random.next() - 0.5) * 40);
      this.ctx.audio?.playMove?.();
      this.ctx.particles.emitText("BLOOM", host.pos.x, host.pos.y - 16, "#22C55E", 12);
    } else if (host.tier === "predator") {
      // Nourish nearby grazers / stabilize energy pulse
      for (const o of this.organisms) {
        if (Math.hypot(o.pos.x - host.pos.x, o.pos.y - host.pos.y) < 120) {
          o.energy = Math.min(120, o.energy + 30);
        }
      }
      this.ctx.audio?.playPowerUp?.();
      this.ctx.particles.emitBurst(host.pos.x, host.pos.y, 16, ["#A855F7", "#00F0FF"], 60, 180);
    }
  }

  public update(dt: number): void {
    this.ctx.particles.update(dt);
    if (this.gameOver || this.isPaused) return;
    this.animTime += dt;

    if (this.isWon && !this.campaignWon) {
      this.stageClearTimer += dt;
      if (this.stageClearTimer >= 1.5) {
        this.isWon = false;
        this.level++;
        this.loadBiome(this.level);
      }
      return;
    }
    if (this.campaignWon) return;

    this.cycleTimer -= dt;
    this.score += Math.round(dt * 40);

    const ptr = this.ctx.input.getPointer();
    if (ptr.justPressed && ptr.isInside) {
      const clicked = this.organisms.find(
        (o) => o.tier !== "flora" && Math.hypot(o.pos.x - ptr.x, o.pos.y - ptr.y) < 28
      );
      if (clicked) {
        this.hostId = clicked.id;
        this.ctx.audio?.playPowerUp?.();
      } else {
        this.latchOrEject();
      }
    }

    const ix = (this.moveRight ? 1 : 0) - (this.moveLeft ? 1 : 0);
    const iy = (this.moveDown ? 1 : 0) - (this.moveUp ? 1 : 0);

    if (this.hostId === null) {
      this.symbiotePos.x = Math.max(30, Math.min(570, this.symbiotePos.x + ix * 240 * dt));
      this.symbiotePos.y = Math.max(70, Math.min(640, this.symbiotePos.y + iy * 240 * dt));
    }

    // Simulate organisms
    for (let i = this.organisms.length - 1; i >= 0; i--) {
      const o = this.organisms[i];
      if (o.cooldown > 0) o.cooldown = Math.max(0, o.cooldown - dt);

      if (o.id === this.hostId) {
        const spd = o.tier === "predator" ? 260 : 210;
        o.vel.x = ix * spd;
        o.vel.y = iy * spd;
        this.symbiotePos.set(o.pos.x, o.pos.y);
      } else if (o.tier === "flora") {
        o.vel.x = 0;
        o.vel.y = 0;
        o.energy = Math.min(100, o.energy + dt * 4);
        if (this.ctx.random.next() < dt * 0.08 && this.organisms.filter((x) => x.tier === "flora").length < 18) {
          this.spawnOrganism("flora", o.pos.x + (this.ctx.random.next() - 0.5) * 60, o.pos.y + (this.ctx.random.next() - 0.5) * 60);
        }
      } else {
        // AI Seek Food + Metabolize Energy
        o.energy -= dt * (4.5 + this.level * 0.6);
        const preyTier: TrophicTier = o.tier === "grazer" ? "flora" : "grazer";
        let nearest: Organism | null = null;
        let minD = 9999;
        for (const cand of this.organisms) {
          if (cand.tier !== preyTier) continue;
          const d = Math.hypot(cand.pos.x - o.pos.x, cand.pos.y - o.pos.y);
          if (d < minD) { minD = d; nearest = cand; }
        }
        if (nearest) {
          const dx = nearest.pos.x - o.pos.x;
          const dy = nearest.pos.y - o.pos.y;
          const len = Math.max(1, Math.hypot(dx, dy));
          const spd = o.tier === "predator" ? 95 + this.level * 8 : 80 + this.level * 5;
          o.vel.x += ((dx / len) * spd - o.vel.x) * Math.min(1, dt * 3);
          o.vel.y += ((dy / len) * spd - o.vel.y) * Math.min(1, dt * 3);
        }
      }

      o.pos.x = Math.max(30, Math.min(570, o.pos.x + o.vel.x * dt));
      o.pos.y = Math.max(75, Math.min(640, o.pos.y + o.vel.y * dt));

      // Trophic Feeding
      if (o.tier === "grazer" || o.tier === "predator") {
        const preyTier: TrophicTier = o.tier === "grazer" ? "flora" : "grazer";
        for (let j = this.organisms.length - 1; j >= 0; j--) {
          if (i === j) continue;
          const prey = this.organisms[j];
          if (prey.tier === preyTier && Math.hypot(prey.pos.x - o.pos.x, prey.pos.y - o.pos.y) < 22) {
            o.energy = Math.min(120, o.energy + 45);
            if (o.id === this.hostId) {
              this.score += 120;
              this.ctx.audio?.playCoin?.();
            }
            if (prey.id === this.hostId) this.hostId = null;
            this.organisms.splice(j, 1);
            if (j < i) i--;
            if (o.energy > 110 && this.organisms.length < 28) {
              o.energy -= 45;
              this.spawnOrganism(o.tier, o.pos.x + 15, o.pos.y + 15);
            }
            break;
          }
        }
      }

      if (o.energy <= 0) {
        if (o.id === this.hostId) this.hostId = null;
        this.organisms.splice(i, 1);
      }
    }

    const floraN = this.organisms.filter((o) => o.tier === "flora").length;
    const grazerN = this.organisms.filter((o) => o.tier === "grazer").length;
    const predN = this.organisms.filter((o) => o.tier === "predator").length;

    if (floraN === 0 || grazerN === 0 || predN === 0) {
      this.gameOver = true;
      this.ctx.audio?.playGameOver?.();
      this.ctx.session.endSession("lost");
      return;
    }

    if (this.cycleTimer <= 0) {
      this.isWon = true;
      this.stageClearTimer = 0;
      this.score += 800 * this.level;
      this.ctx.audio?.playVictory?.();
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
      return;
    }

    if (action === "MOVE_LEFT") this.moveLeft = isPressed;
    if (action === "MOVE_RIGHT") this.moveRight = isPressed;
    if (action === "MOVE_UP") this.moveUp = isPressed;
    if (action === "MOVE_DOWN") this.moveDown = isPressed;
    if (action === "ACTION_PRIMARY" && isPressed) this.latchOrEject();
    if ((action === "ACTION_SECONDARY" || action === "ROTATE") && isPressed) this.triggerHostTrait();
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

  public getTelemetry(): HudMetric[] {
    const fl = this.organisms.filter((o) => o.tier === "flora").length;
    const gr = this.organisms.filter((o) => o.tier === "grazer").length;
    const pr = this.organisms.filter((o) => o.tier === "predator").length;
    return [
      { label: "BIOME", value: `${this.level}/${this.maxLevels}`, accent: "cyan" },
      { label: "CYCLE", value: `${Math.max(0, Math.ceil(this.cycleTimer))}s`, accent: "yellow" },
      { label: "F/G/P", value: `${fl}/${gr}/${pr}`, accent: "green" },
    ];
  }

  public render(renderer: Renderer): void {
    const pr = renderer as PixelRenderer;
    const w = renderer.getWidth();
    const h = renderer.getHeight();
    pr.clear("#05151B");
    pr.drawGrid(10, 12, 60, "rgba(52, 211, 153, 0.05)", 0, 0);

    for (const o of this.organisms) {
      const isHost = o.id === this.hostId;
      if (o.tier === "flora") {
        pr.drawCircle(o.pos.x, o.pos.y, 7, "#22C55E", true);
      } else if (o.tier === "grazer") {
        pr.drawCircle(o.pos.x, o.pos.y, 12, "#38BDF8", true);
        if (isHost) pr.drawCircle(o.pos.x, o.pos.y, 17, "#FACC15", false);
      } else {
        pr.drawRect(o.pos.x - 13, o.pos.y - 13, 26, 26, "#A855F7", true);
        if (isHost) pr.drawRect(o.pos.x - 17, o.pos.y - 17, 34, 34, "#FACC15", false);
      }
    }

    if (this.hostId === null) {
      pr.drawCircle(this.symbiotePos.x, this.symbiotePos.y, 8, "#FACC15", true);
      pr.drawCircle(this.symbiotePos.x, this.symbiotePos.y, 14, "#00F0FF", false);
    }

    this.ctx.particles.render(pr);

    pr.drawRect(12, 12, w - 24, 42, "rgba(8, 14, 28, 0.94)", true);
    pr.drawText(`SYMBIOSIS • BIOME ${this.level}/${this.maxLevels}`, 24, 38, { size: 12, color: "#34D399", font: "monospace" });
    pr.drawText(`BALANCE: ${Math.max(0, Math.ceil(this.cycleTimer))}s`, w - 24, 38, { size: 12, color: "#FFD84D", align: "right", font: "monospace" });

    pr.drawText("[WASD: PILOT  •  SPACE/CLICK: HIJACK HOST  •  X: HOST TRAIT]", w / 2, h - 16, {
      size: 8.5, color: "#94A3B8", align: "center", font: "monospace",
    });

    if (this.gameOver || this.campaignWon) {
      pr.drawRect(0, h / 2 - 48, w, 96, "rgba(8, 14, 28, 0.96)", true);
      pr.drawRect(0, h / 2 - 48, w, 96, this.campaignWon ? "#22C55E" : "#EF4444", false);
      pr.drawText(this.campaignWon ? "ECOSYSTEM HARMONIZED!" : "TROPHIC COLLAPSE — EXTINCTION", w / 2, h / 2 - 10, {
        size: 19, color: this.campaignWon ? "#22C55E" : "#EF4444", align: "center", font: "monospace",
      });
      pr.drawText("PRESS [R] TO SEED NEW BIOSPHERE", w / 2, h / 2 + 20, { size: 12, color: "#CBD5E1", align: "center", font: "monospace" });
    }
  }
}

export const TwinStickArenaGame = SymbiosisGame;
