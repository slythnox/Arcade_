import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { PixelRenderer } from "../../engine/rendering/PixelRenderer";
import type { GameAction, HudMetric } from "../../core/types/game";
import { Vector2 } from "../../core/math/vector";

interface MagnetPole {
  id: number;
  pos: Vector2;
  polarity: number;
  radius: number;
  pulseTimer: number;
  spinAngle: number;
}

interface SlingGate {
  x: number;
  y: number;
  radius: number;
  collected: boolean;
}

interface FluxParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

export class MagnetRunGame implements GameInstance {
  private ctx!: GameContext;
  private nextPoleId = 1;

  private shipPos: Vector2 = new Vector2(300, 560);
  private shipVel: Vector2 = new Vector2(0, 0);
  private playerPolarity = 1;

  private poles: MagnetPole[] = [];
  private gates: SlingGate[] = [];
  private fluxParticles: FluxParticle[] = [];

  private score = 0;
  private level = 1;
  private polesPassed = 0;
  private comboCount = 1;

  private moveLeft = false;
  private moveRight = false;
  private gameOver = false;
  private isPaused = false;

  private time = 0;
  private polaritySwitchFlash = 0;
  private screenShake = 0;

  public init(ctx: GameContext): void {
    this.ctx = ctx;
    this.reset();
  }

  public reset(seed?: number): void {
    if (seed !== undefined) this.ctx.random.reset(seed);
    this.ctx.particles.clear();
    this.nextPoleId = 1;
    this.shipPos = new Vector2(300, 560);
    this.shipVel = new Vector2(0, 0);
    this.playerPolarity = 1;
    this.score = 0;
    this.level = 1;
    this.polesPassed = 0;
    this.comboCount = 1;
    this.moveLeft = false;
    this.moveRight = false;
    this.gameOver = false;
    this.isPaused = false;
    this.time = 0;
    this.polaritySwitchFlash = 0;
    this.screenShake = 0;

    this.poles = [];
    this.gates = [];
    this.fluxParticles = [];
    this.spawnPoles();
  }

  private spawnPoles(): void {
    // Guaranteed safe spawn spacing away from shipPos (300, 560)
    const count = 4;
    for (let i = 0; i < count; i++) {
      const y = 260 - i * 140;
      const side = i % 2 === 0 ? -1 : 1;
      const x = 300 + side * (95 + this.ctx.random.next() * 140);
      this.poles.push({
        id: this.nextPoleId++,
        pos: new Vector2(x, y),
        polarity: this.ctx.random.next() < 0.5 ? 1 : -1,
        radius: 26,
        pulseTimer: this.ctx.random.next() * Math.PI * 2,
        spinAngle: this.ctx.random.next() * Math.PI * 2,
      });

      const gateX = x < 300 ? Math.min(500, x + 135) : Math.max(100, x - 135);
      this.gates.push({ x: gateX, y, radius: 22, collected: false });
    }
  }

  public togglePolarity(): void {
    if (this.gameOver || this.isPaused) return;
    this.playerPolarity *= -1;
    this.polaritySwitchFlash = 0.3;
    this.screenShake = 0.2;
    this.ctx.audio?.playRotate?.();

    const pCol = this.playerPolarity > 0 ? "#EF4444" : "#00F0FF";
    this.ctx.particles.emitBurst(this.shipPos.x, this.shipPos.y, 20, [pCol, "#FFFFFF"], 80, 240);
    this.ctx.particles.emitText(this.playerPolarity > 0 ? "+ POS" : "- NEG", this.shipPos.x, this.shipPos.y - 28, pCol, 13);
  }

  public update(dt: number): void {
    this.ctx.particles.update(dt);
    if (this.gameOver || this.isPaused) return;

    this.time += dt;
    if (this.polaritySwitchFlash > 0) this.polaritySwitchFlash = Math.max(0, this.polaritySwitchFlash - dt * 2);
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 3);

    const ptr = this.ctx.input.getPointer();
    if (ptr.justPressed && ptr.isInside) {
      this.togglePolarity();
    }

    const steerForce = 620;
    if (this.moveLeft) this.shipVel.x -= steerForce * dt;
    if (this.moveRight) this.shipVel.x += steerForce * dt;

    const magneticRange = 360;
    for (const p of this.poles) {
      p.pulseTimer += dt * 3.5;
      p.spinAngle += (p.polarity > 0 ? 2.5 : -2.5) * dt;

      const dx = p.pos.x - this.shipPos.x;
      const dy = p.pos.y - this.shipPos.y;
      const dist = Math.max(25, Math.hypot(dx, dy));

      if (dist < magneticRange) {
        const isAttracting = this.playerPolarity !== p.polarity;
        const normDist = dist / magneticRange;
        const fieldStrength = (1 - normDist) * (1 - normDist);

        if (isAttracting) {
          const pullForce = 2100 * (fieldStrength + 0.25);
          this.shipVel.x += (dx / dist) * pullForce * dt;
          this.shipVel.y += (dy / dist) * pullForce * dt;
          const tangentX = -dy / dist;
          const tangentY = dx / dist;
          this.shipVel.x += tangentX * 340 * fieldStrength * dt;
          this.shipVel.y += tangentY * 340 * fieldStrength * dt;

          if (this.ctx.random.next() < 0.35) {
            this.fluxParticles.push({
              x: this.shipPos.x + dx * this.ctx.random.next(),
              y: this.shipPos.y + dy * this.ctx.random.next(),
              vx: (dx / dist) * 220,
              vy: (dy / dist) * 220,
              life: 0.25,
              maxLife: 0.25,
              color: "#34D399",
            });
          }
        } else {
          const repelForce = 1850 * (fieldStrength + 0.35);
          this.shipVel.x -= (dx / dist) * repelForce * dt;
          this.shipVel.y -= (dy / dist) * repelForce * dt;
        }
      }

      if (dist < p.radius + 11) {
        this.gameOver = true;
        this.screenShake = 0.8;
        this.ctx.audio?.playExplosion?.();
        this.ctx.particles.emitBurst(this.shipPos.x, this.shipPos.y, 45, ["#EF4444", "#F59E0B", "#FFFFFF"], 120, 360);
        this.ctx.session.endSession("lost");
        return;
      }
    }

    // dt-invariant drag damping
    const drag = Math.pow(0.025, dt);
    this.shipVel.x *= drag;
    this.shipVel.y *= drag;

    this.shipPos.x = Math.max(30, Math.min(570, this.shipPos.x + this.shipVel.x * dt));
    this.shipPos.y = Math.max(90, Math.min(630, this.shipPos.y + this.shipVel.y * dt));

    const scrollSpeed = 140 + this.level * 22;
    for (const gate of this.gates) {
      gate.y += scrollSpeed * dt;
      if (!gate.collected && Math.hypot(gate.x - this.shipPos.x, gate.y - this.shipPos.y) < gate.radius + 14) {
        gate.collected = true;
        this.comboCount = Math.min(8, this.comboCount + 1);
        const pts = 150 * this.comboCount;
        this.score += pts;
        this.ctx.audio?.playCoin?.();
        this.ctx.particles.emitBurst(gate.x, gate.y, 12, ["#34D399", "#FACC15"], 50, 150);
        this.ctx.particles.emitText(`SLING x${this.comboCount} +${pts}`, gate.x, gate.y - 16, "#34D399", 12);
      }
      if (gate.y > 680) {
        gate.y = -40 - this.ctx.random.next() * 40;
        gate.x = 90 + this.ctx.random.next() * 420;
        gate.collected = false;
      }
    }

    for (const p of this.poles) {
      p.pos.y += scrollSpeed * dt;
      if (p.pos.y > 670) {
        p.pos.y = -35 - this.ctx.random.next() * 40;
        p.pos.x = 85 + this.ctx.random.next() * 430;
        p.polarity = this.ctx.random.next() < 0.5 ? 1 : -1;

        this.polesPassed++;
        const pts = 200 * this.comboCount;
        this.score += pts;
        this.ctx.audio?.playMove?.();
        if (this.polesPassed % 8 === 0) {
          this.level++;
          this.ctx.audio?.playPowerUp?.();
          this.ctx.particles.emitText(`LEVEL ${this.level} FLUX SURGE!`, 300, 300, "#FDE047", 18);
        }
      }
    }

    for (let i = this.fluxParticles.length - 1; i >= 0; i--) {
      const pt = this.fluxParticles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.fluxParticles.splice(i, 1);
    }

    this.score += Math.round(dt * 30);
  }

  public handleInput(action: GameAction, isPressed: boolean): void {
    if (action === "RESTART" && isPressed) {
      this.reset();
      return;
    }
    if (this.isPaused || this.gameOver) {
      this.moveLeft = false;
      this.moveRight = false;
      return;
    }
    if (action === "MOVE_LEFT") this.moveLeft = isPressed;
    if (action === "MOVE_RIGHT") this.moveRight = isPressed;
    if ((action === "ACTION_PRIMARY" || action === "MOVE_UP" || action === "CONFIRM") && isPressed) {
      this.togglePolarity();
    }
  }

  public pause(): void {
    this.isPaused = true;
    this.moveLeft = false;
    this.moveRight = false;
  }

  public resume(): void { this.isPaused = false; }
  public destroy(): void { this.ctx.particles.clear(); }
  public getScore(): number { return this.score; }
  public getLevel(): number { return this.level; }

  public getTelemetry(): HudMetric[] {
    return [
      { label: "POLES", value: this.polesPassed, accent: "cyan" },
      { label: "COMBO", value: `${this.comboCount}x`, accent: "yellow" },
      { label: "CHARGE", value: this.playerPolarity > 0 ? "+ RED" : "- CYAN", accent: this.playerPolarity > 0 ? "pink" : "green" },
    ];
  }

  private drawProbeCraft(pr: PixelRenderer, pCol: string): void {
    const x = this.shipPos.x;
    const y = this.shipPos.y;
    pr.drawCircle(x, y, 16, "#0F172A", true);
    pr.drawCircle(x, y, 16, pCol, false);
    pr.drawRect(x - 16, y - 4, 8, 12, pCol, true);
    pr.drawRect(x + 8, y - 4, 8, 12, pCol, true);
    pr.drawRect(x - 4, y - 16, 8, 22, "#E2E8F0", true);
    pr.drawText(this.playerPolarity > 0 ? "+" : "-", x, y + 5, { size: 14, color: pCol, align: "center", font: "monospace" });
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
    pr.drawGrid(8, 10, 60, "rgba(99, 102, 241, 0.05)", 0, (this.time * 80) % 60);
    pr.drawRect(14, 56, w - 28, h - 72, "rgba(99, 102, 241, 0.2)", false);

    // Magnetic Flux Beams
    for (const p of this.poles) {
      const dist = Math.hypot(p.pos.x - this.shipPos.x, p.pos.y - this.shipPos.y);
      if (dist < 360) {
        const isAttracting = this.playerPolarity !== p.polarity;
        const alpha = 1 - dist / 360;
        if (ctx2d) {
          ctx2d.save();
          ctx2d.strokeStyle = isAttracting ? `rgba(52, 211, 153, ${alpha * 0.7})` : `rgba(239, 68, 68, ${alpha * 0.6})`;
          ctx2d.lineWidth = 2.5;
          if (!isAttracting) ctx2d.setLineDash([6, 6]);
          ctx2d.beginPath();
          ctx2d.moveTo(this.shipPos.x, this.shipPos.y);
          ctx2d.lineTo(p.pos.x, p.pos.y);
          ctx2d.stroke();
          ctx2d.restore();
        }
      }
    }

    // Slingshot Charge Gates
    for (const gate of this.gates) {
      if (gate.collected) continue;
      pr.drawCircle(gate.x, gate.y, gate.radius, "#34D399", false);
      pr.drawCircle(gate.x, gate.y, 7, "#FACC15", true);
    }

    // Magnetic Poles
    for (const p of this.poles) {
      const isPos = p.polarity > 0;
      const primaryCol = isPos ? "#EF4444" : "#00F0FF";
      const glowCol = isPos ? "rgba(239, 68, 68, 0.28)" : "rgba(0, 240, 255, 0.28)";
      pr.drawCircle(p.pos.x, p.pos.y, p.radius + 10 + Math.sin(p.pulseTimer) * 4, glowCol, true);
      pr.drawCircle(p.pos.x, p.pos.y, p.radius, "#0F172A", true);
      pr.drawCircle(p.pos.x, p.pos.y, p.radius - 2, primaryCol, false);
      pr.drawText(isPos ? "+" : "-", p.pos.x, p.pos.y + 7, { size: 22, color: "#FFFFFF", align: "center", font: "monospace" });
    }

    for (const pt of this.fluxParticles) {
      pr.drawCircle(pt.x, pt.y, 2.5 * (pt.life / pt.maxLife), pt.color, true);
    }

    const pCol = this.playerPolarity > 0 ? "#EF4444" : "#00F0FF";
    this.drawProbeCraft(pr, pCol);
    this.ctx.particles.render(pr);
    pr.restore();

    if (this.polaritySwitchFlash > 0) {
      pr.drawRect(0, 0, w, h, `rgba(255, 255, 255, ${this.polaritySwitchFlash * 0.4})`, true);
    }

    pr.drawRect(12, 12, w - 24, 42, "rgba(8, 14, 28, 0.94)", true);
    pr.drawRect(12, 12, w - 24, 42, pCol, false);
    pr.drawText(`SCORE: ${this.score}`, 24, 28, { size: 13, color: "#FFD84D", font: "monospace" });
    pr.drawText(`LEVEL ${this.level} • x${this.comboCount}`, w / 2, 28, { size: 12, color: "#38BDF8", align: "center", font: "monospace" });
    pr.drawText(this.playerPolarity > 0 ? "+ RED" : "- CYAN", w - 24, 28, { size: 12, color: pCol, align: "right", font: "monospace" });

    pr.drawRect(16, h - 28, 320, 18, "rgba(8, 14, 28, 0.9)", true);
    pr.drawText("[CLICK / SPACE: FLIP POLARITY  •  A/D: STEER  •  R: RETRY]", 176, h - 15, { size: 8, color: "#CBD5E1", align: "center", font: "monospace" });

    if (this.gameOver) {
      pr.drawRect(0, h / 2 - 48, w, 96, "rgba(8, 14, 28, 0.96)", true);
      pr.drawRect(0, h / 2 - 48, w, 96, "#EF4444", false);
      pr.drawText("MAGNETIC CRASH — RUN TERMINATED", w / 2, h / 2 - 12, { size: 18, color: "#EF4444", align: "center", font: "monospace" });
      pr.drawText("PRESS [R] TO RETRY", w / 2, h / 2 + 18, { size: 12, color: "#CBD5E1", align: "center", font: "monospace" });
    }
  }
}
