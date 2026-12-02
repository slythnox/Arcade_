import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { PixelRenderer } from "../../engine/rendering/PixelRenderer";
import type { GameAction, HudMetric } from "../../core/types/game";

interface HarmonicChannel {
  freq: number; // 1..6 integer harmonic
  amp: number;  // 0.2..1.0
  phaseDeg: number; // 0, 90, 180, 270
}

export class HarmonicLockGame implements GameInstance {
  private ctx!: GameContext;
  private level = 1;
  private readonly maxLevels = 10;
  private score = 0;
  private attemptsLeft = 4;

  private targetChannels: HarmonicChannel[] = [];
  private playerChannels: HarmonicChannel[] = [];
  private activeChannel = 0;

  private isWon = false;
  private campaignWon = false;
  private gameOver = false;
  private isPaused = false;
  private stageClearTimer = 0;
  private feedbackText = "";
  private feedbackColor = "#00F0FF";
  private feedbackTimer = 0;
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
    this.attemptsLeft = 4;
    this.isWon = false;
    this.campaignWon = false;
    this.gameOver = false;
    this.isPaused = false;
    this.stageClearTimer = 0;
    this.feedbackTimer = 0;
    this.animTime = 0;
    this.generateVault(this.level);
  }

  private generateVault(lvl: number): void {
    const channelCount = lvl <= 3 ? 1 : lvl <= 7 ? 2 : 3;
    this.activeChannel = 0;
    this.targetChannels = [];
    this.playerChannels = [];
    this.attemptsLeft = 4;

    const usedFreqs = new Set<number>();
    const phases = [0, 90, 180, 270];

    for (let i = 0; i < channelCount; i++) {
      let tf = 1 + Math.floor(this.ctx.random.next() * Math.min(6, 2 + Math.floor(lvl / 2)));
      while (usedFreqs.has(tf) && usedFreqs.size < 6) {
        tf = (tf % 6) + 1;
      }
      usedFreqs.add(tf);
      const tPhase = phases[Math.floor(this.ctx.random.next() * phases.length)];
      const tAmp = i === 0 ? 1.0 : 0.6;
      this.targetChannels.push({ freq: tf, amp: tAmp, phaseDeg: tPhase });

      // Start player offset by at least 1 harmonic step or phase step so puzzle isn't pre-solved
      const pf = (tf % 6) + 1;
      const pPhase = (tPhase + 90) % 360;
      this.playerChannels.push({ freq: pf, amp: tAmp, phaseDeg: pPhase });
    }
  }

  private sampleComposite(channels: HarmonicChannel[], tNorm: number): number {
    let sum = 0;
    for (const ch of channels) {
      const rad = (ch.phaseDeg * Math.PI) / 180;
      sum += ch.amp * Math.sin(2 * Math.PI * ch.freq * tNorm + rad);
    }
    return sum / Math.max(1, channels.length);
  }

  private computeAlignment(): number {
    const samples = 64;
    let errSq = 0;
    for (let i = 0; i < samples; i++) {
      const t = i / samples;
      const diff = this.sampleComposite(this.targetChannels, t) - this.sampleComposite(this.playerChannels, t);
      errSq += diff * diff;
    }
    const rmse = Math.sqrt(errSq / samples);
    return Math.max(0, Math.min(100, Math.round((1 - rmse * 1.15) * 100)));
  }

  private playAcousticPreview(ch: HarmonicChannel): void {
    const baseHz = 180 + ch.freq * 75;
    this.ctx.audio?.playTone?.(baseHz, "sine", 80, 0.14);
  }

  private attemptUnlock(): void {
    if (this.gameOver || this.isWon || this.isPaused) return;
    const align = this.computeAlignment();
    if (align >= 96) {
      this.isWon = true;
      this.stageClearTimer = 0;
      const pts = 500 * this.level + this.attemptsLeft * 150;
      this.score += pts;
      this.feedbackText = `RESONANCE LOCKED! +${pts}`;
      this.feedbackColor = "#22C55E";
      this.feedbackTimer = 1.6;
      this.ctx.audio?.playVictory?.();
      this.ctx.particles.emitBurst(300, 260, 40, ["#00F0FF", "#22C55E", "#FACC15"], 90, 280);

      if (this.level >= this.maxLevels) {
        this.campaignWon = true;
        this.score += 2000;
        this.ctx.session.endSession("won");
      }
    } else {
      this.attemptsLeft--;
      this.feedbackText = `PHASE MISMATCH (${align}%)`;
      this.feedbackColor = "#EF4444";
      this.feedbackTimer = 1.1;
      this.ctx.audio?.playExplosion?.();
      if (this.attemptsLeft <= 0) {
        this.gameOver = true;
        this.ctx.audio?.playGameOver?.();
        this.ctx.session.endSession("lost");
      }
    }
  }

  public update(dt: number): void {
    this.ctx.particles.update(dt);
    if (this.isPaused) return;
    this.animTime += dt;
    if (this.feedbackTimer > 0) this.feedbackTimer = Math.max(0, this.feedbackTimer - dt);

    if (this.isWon && !this.campaignWon) {
      this.stageClearTimer += dt;
      if (this.stageClearTimer >= 1.4) {
        this.isWon = false;
        this.level++;
        this.generateVault(this.level);
      }
      return;
    }

    if (this.isWon || this.gameOver) return;

    const ptr = this.ctx.input.getPointer();
    if (ptr.justPressed && ptr.isInside) {
      // Channel card clicks (y: 390..560)
      for (let i = 0; i < this.playerChannels.length; i++) {
        const cy = 390 + i * 56;
        if (ptr.y >= cy && ptr.y <= cy + 48) {
          this.activeChannel = i;
          if (ptr.x < 260) {
            this.playerChannels[i].freq = ((this.playerChannels[i].freq - 2 + 6) % 6) + 1;
          } else if (ptr.x < 420) {
            this.playerChannels[i].freq = (this.playerChannels[i].freq % 6) + 1;
          } else {
            this.playerChannels[i].phaseDeg = (this.playerChannels[i].phaseDeg + 90) % 360;
          }
          this.playAcousticPreview(this.playerChannels[i]);
          return;
        }
      }

      // Pulse Unlock Button (y: 580..628)
      if (ptr.y >= 580 && ptr.y <= 628 && ptr.x >= 180 && ptr.x <= 420) {
        this.attemptUnlock();
      }
    }
  }

  public handleInput(action: GameAction, isPressed: boolean): void {
    if (!isPressed || this.isPaused) return;
    if (action === "RESTART") {
      this.reset();
      return;
    }
    if (this.gameOver || this.isWon) return;

    const ch = this.playerChannels[this.activeChannel];
    if (!ch) return;

    switch (action) {
      case "MOVE_UP":
        this.activeChannel = (this.activeChannel - 1 + this.playerChannels.length) % this.playerChannels.length;
        this.ctx.audio?.playMove?.();
        break;
      case "MOVE_DOWN":
        this.activeChannel = (this.activeChannel + 1) % this.playerChannels.length;
        this.ctx.audio?.playMove?.();
        break;
      case "MOVE_LEFT":
        ch.freq = ((ch.freq - 2 + 6) % 6) + 1;
        this.playAcousticPreview(ch);
        break;
      case "MOVE_RIGHT":
        ch.freq = (ch.freq % 6) + 1;
        this.playAcousticPreview(ch);
        break;
      case "ROTATE":
      case "ACTION_SECONDARY":
        ch.phaseDeg = (ch.phaseDeg + 90) % 360;
        this.playAcousticPreview(ch);
        break;
      case "ACTION_PRIMARY":
      case "CONFIRM":
        this.attemptUnlock();
        break;
    }
  }

  public pause(): void { this.isPaused = true; }
  public resume(): void { this.isPaused = false; }
  public destroy(): void { this.ctx.particles.clear(); }
  public getScore(): number { return this.score; }
  public getLevel(): number { return this.level; }
  public getLives(): number { return this.attemptsLeft; }

  public getTelemetry(): HudMetric[] {
    return [
      { label: "VAULT", value: `${this.level}/${this.maxLevels}`, accent: "cyan" },
      { label: "SYNC", value: `${this.computeAlignment()}%`, accent: this.computeAlignment() >= 96 ? "green" : "yellow" },
      { label: "CAPS", value: this.attemptsLeft, accent: this.attemptsLeft <= 1 ? "pink" : "green" },
    ];
  }

  public render(renderer: Renderer): void {
    const pr = renderer as PixelRenderer;
    const w = renderer.getWidth();
    const h = renderer.getHeight();

    pr.clear("#050A14");
    pr.drawGrid(12, 14, 50, "rgba(0, 240, 255, 0.05)", 0, 0);

    pr.drawRect(14, 12, w - 28, 42, "rgba(15, 23, 42, 0.94)", true);
    pr.drawRect(14, 12, w - 28, 42, "#00F0FF", false);
    pr.drawText(`HARMONIC LOCK • VAULT ${this.level}/${this.maxLevels}`, 24, 38, { size: 13, color: "#00F0FF", font: "monospace" });
    pr.drawText(`SYNC: ${this.computeAlignment()}% • CAPS: ${this.attemptsLeft}`, w - 24, 38, {
      size: 13, color: "#FACC15", align: "right", font: "monospace",
    });

    // Oscilloscope Frame
    const scopeX = 30;
    const scopeY = 74;
    const scopeW = w - 60;
    const scopeH = 270;
    pr.drawRect(scopeX, scopeY, scopeW, scopeH, "#081224", true);
    pr.drawRect(scopeX, scopeY, scopeW, scopeH, "#1E3A5F", false);
    pr.drawLine(scopeX, scopeY + scopeH / 2, scopeX + scopeW, scopeY + scopeH / 2, "#1E293B", 1);

    // Target (Cyan), Player (Amber) & Residual Error (Pink/Green) Curves
    const midY = scopeY + scopeH / 2;
    const segs = 72;
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const x0 = scopeX + t0 * scopeW;
      const x1 = scopeX + t1 * scopeW;
      const scrollT = this.animTime * 0.25;

      const ty0 = midY - this.sampleComposite(this.targetChannels, t0 + scrollT) * 95;
      const ty1 = midY - this.sampleComposite(this.targetChannels, t1 + scrollT) * 95;
      pr.drawLine(x0, ty0, x1, ty1, "#00F0FF", 3);

      const py0 = midY - this.sampleComposite(this.playerChannels, t0 + scrollT) * 95;
      const py1 = midY - this.sampleComposite(this.playerChannels, t1 + scrollT) * 95;
      pr.drawLine(x0, py0, x1, py1, "#FACC15", 2);
    }

    pr.drawText("CYAN: ENCRYPTED WAVE  |  GOLD: SYNTHESIZER OUTPUT", w / 2, scopeY + scopeH + 20, {
      size: 10, color: "#94A3B8", align: "center", font: "monospace",
    });

    // Channel Rack
    for (let i = 0; i < this.playerChannels.length; i++) {
      const ch = this.playerChannels[i];
      const cy = 390 + i * 56;
      const isActive = i === this.activeChannel;
      pr.drawRect(36, cy, w - 72, 46, isActive ? "#172554" : "#0F172A", true);
      pr.drawRect(36, cy, w - 72, 46, isActive ? "#00F0FF" : "#334155", false);
      pr.drawText(`CH ${i + 1}:  FREQ ${ch.freq}x`, 56, cy + 28, { size: 14, color: "#FACC15", font: "monospace" });
      pr.drawText(`PHASE ${ch.phaseDeg}° [Q]`, w - 56, cy + 28, { size: 13, color: "#38BDF8", align: "right", font: "monospace" });
    }

    // Pulse Unlock Button
    const aligned = this.computeAlignment() >= 96;
    pr.drawRect(180, 580, 240, 44, aligned ? "#16A34A" : "#1E293B", true);
    pr.drawRect(180, 580, 240, 44, aligned ? "#4ADE80" : "#00F0FF", false);
    pr.drawText("FIRE RESONANCE [SPACE]", w / 2, 608, { size: 14, color: "#FFFFFF", align: "center", font: "monospace" });

    if (this.feedbackTimer > 0) {
      pr.drawText(this.feedbackText, w / 2, 372, { size: 14, color: this.feedbackColor, align: "center", font: "monospace" });
    }

    pr.drawText("[W/S: CHANNEL  •  A/D: FREQ  •  Q/X: PHASE  •  SPACE: LOCK]", w / 2, h - 18, {
      size: 9.5, color: "#64748B", align: "center", font: "monospace",
    });

    this.ctx.particles.render(pr);

    if (this.gameOver || this.campaignWon) {
      pr.drawRect(0, h / 2 - 48, w, 96, "rgba(8, 14, 28, 0.96)", true);
      pr.drawRect(0, h / 2 - 48, w, 96, this.campaignWon ? "#22C55E" : "#EF4444", false);
      pr.drawText(this.campaignWon ? "ALL HARMONIC VAULTS UNLOCKED!" : "ACOUSTIC FEEDBACK OVERLOAD", w / 2, h / 2 - 10, {
        size: 19, color: this.campaignWon ? "#22C55E" : "#EF4444", align: "center", font: "monospace",
      });
      pr.drawText("PRESS [R] FOR NEW LOCK SEQUENCE", w / 2, h / 2 + 20, { size: 12, color: "#CBD5E1", align: "center", font: "monospace" });
    }
  }
}

export const SpaceDefenderGame = HarmonicLockGame;
