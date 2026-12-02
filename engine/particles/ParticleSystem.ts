import type { Renderer } from "../rendering/Renderer";
import type { RandomSource } from "../../core/math/random";

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
  alpha: number;
  gravity?: number;
}

export interface FloatingText {
  text: string;
  x: number;
  y: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
  vy: number;
}

/**
 * Universal Particle & FX Engine for ARCADE_.
 * Emits vibrant spark bursts, trail flares, and floating score popups across games.
 */
export class ParticleSystem {
  private static readonly MAX_PARTICLES = 320;
  private static readonly MAX_TEXTS = 32;
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private random: RandomSource | null;

  constructor(random?: RandomSource) {
    this.random = random ?? null;
  }

  public setRandom(random: RandomSource | null): void {
    this.random = random;
  }

  private nextRandom(): number {
    return this.random ? this.random.nextFloat() : Math.random();
  }

  public emitBurst(
    x: number,
    y: number,
    count: number = 16,
    colors: string[] = ["#FFD700", "#FF5C8A", "#00F0FF", "#ffffff"],
    speedMin: number = 40,
    speedMax: number = 180,
    gravity: number = 0
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (this.nextRandom() - 0.5) * 0.5;
      const speed = speedMin + this.nextRandom() * (speedMax - speedMin);
      const life = 0.3 + this.nextRandom() * 0.5;
      const color = colors[Math.floor(this.nextRandom() * colors.length)];

      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color,
        size: 2 + this.nextRandom() * 3,
        life,
        maxLife: life,
        alpha: 1.0,
        gravity,
      });
    }
    if (this.particles.length > ParticleSystem.MAX_PARTICLES) {
      this.particles.splice(0, this.particles.length - ParticleSystem.MAX_PARTICLES);
    }
  }

  public emitText(
    text: string,
    x: number,
    y: number,
    color: string = "#FFD700",
    size: number = 16
  ): void {
    this.floatingTexts.push({
      text,
      x,
      y,
      color,
      size,
      life: 0.8,
      maxLife: 0.8,
      vy: -40,
    });
    if (this.floatingTexts.length > ParticleSystem.MAX_TEXTS) {
      this.floatingTexts.splice(0, this.floatingTexts.length - ParticleSystem.MAX_TEXTS);
    }
  }

  public update(dt: number): void {
    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.gravity) {
        p.vy += p.gravity * dt;
      }
      p.alpha = Math.max(0, p.life / p.maxLife);
    }

    // Update floating texts
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
    }
  }

  public render(renderer: Renderer): void {
    if (this.particles.length === 0 && this.floatingTexts.length === 0) return;
    const ctx = (renderer as any).getContext ? (renderer as any).getContext() : null;
    const hasCtxState = Boolean(ctx && typeof ctx.save === "function");

    if (hasCtxState) ctx.save();

    // Render particles
    for (const p of this.particles) {
      if (hasCtxState) ctx.globalAlpha = p.alpha;
      renderer.drawCircle(p.x, p.y, p.size, p.color, true);
    }

    // Render floating score text popups
    for (const ft of this.floatingTexts) {
      if (hasCtxState) ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      renderer.drawText(ft.text, ft.x, ft.y, {
        color: ft.color,
        size: ft.size,
        align: "center",
        font: hasCtxState ? '"Courier New", monospace' : undefined,
      });
    }

    if (hasCtxState) ctx.restore();
  }

  public clear(): void {
    this.particles = [];
    this.floatingTexts = [];
  }
}

export const globalParticles = new ParticleSystem();
