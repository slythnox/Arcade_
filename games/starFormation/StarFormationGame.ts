import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { PixelRenderer } from "../../engine/rendering/PixelRenderer";
import type { GameAction, HudMetric } from "../../core/types/game";
import { Vector2 } from "../../core/math/vector";

type CarriageType = "locomotive" | "flak_turret" | "missile_silo" | "plasma_mortar" | "reactor_core";

interface TrainCarriage {
  type: CarriageType;
  name: string;
  yOffset: number;
  width: number;
  length: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  attackCooldown: number;
  turretAngle: number;
  siloOpen: number;
  beamCharge: number;
  beamActive: number;
}

interface Projectile {
  pos: Vector2;
  vel: Vector2;
  isPlayer: boolean;
  isBomb?: boolean;
  isHoming?: boolean;
  damage: number;
  color: string;
  glow?: string;
  radius: number;
}

interface GroundVehicle {
  x: number;
  y: number;
  speed: number;
  color: string;
  isTruck: boolean;
}

export class StarFormationGame implements GameInstance {
  private ctx!: GameContext;
  private playerPos: Vector2 = new Vector2(300, 560);
  private playerVel: Vector2 = new Vector2(0, 0);

  private trainX: number = 300;
  private trainY: number = 180;
  private trainSpeed: number = 280;
  private trainTrack: number = 1;
  private trainTargetX: number = 340;
  private trackSwitchTimer: number = 0;
  private carriages: TrainCarriage[] = [];

  private projectiles: Projectile[] = [];
  private groundVehicles: GroundVehicle[] = [];

  private moveLeft = false;
  private moveRight = false;
  private moveUp = false;
  private moveDown = false;
  private shootTimer = 0;
  private bombCooldown = 0;
  private barrelRollTimer = 0;
  private stageClearTimer = 0;

  private score = 0;
  private level = 1;
  private readonly maxLevels = 4;
  private phase = 1;
  private lives = 3;
  private shield = 100;
  private scrollOffset = 0;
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
    this.playerPos = new Vector2(300, 560);
    this.playerVel = new Vector2(0, 0);
    this.moveLeft = false;
    this.moveRight = false;
    this.moveUp = false;
    this.moveDown = false;

    this.score = 0;
    this.level = 1;
    this.phase = 1;
    this.lives = 3;
    this.shield = 100;
    this.isWon = false;
    this.campaignWon = false;
    this.gameOver = false;
    this.isPaused = false;
    this.animTime = 0;
    this.scrollOffset = 0;
    this.stageClearTimer = 0;
    this.loadSector();
  }

  private loadSector(): void {
    this.trainTrack = this.level % 2;
    this.trainTargetX = this.trainTrack === 0 ? 210 : 340;
    this.trainX = this.trainTargetX;
    this.trainY = 160;
    this.trainSpeed = 280 + (this.level - 1) * 35;
    this.trackSwitchTimer = 0;
    this.projectiles = [];
    this.groundVehicles = [];
    this.shootTimer = 0;
    this.bombCooldown = 0;
    this.barrelRollTimer = 0;
    this.isWon = false;
    this.phase = this.level;
    this.initTrainCarriages();
    this.initGroundTraffic();
  }

  private initTrainCarriages(): void {
    const scale = 1 + (this.level - 1) * 0.35;
    this.carriages = [
      {
        type: "locomotive",
        name: "ARMORED TITAN LOCOMOTIVE",
        yOffset: 0,
        width: 44,
        length: 70,
        hp: Math.round(110 * scale),
        maxHp: Math.round(110 * scale),
        destroyed: false,
        attackCooldown: 1.5,
        turretAngle: Math.PI / 2,
        siloOpen: 0,
        beamCharge: 0,
        beamActive: 0,
      },
      {
        type: "flak_turret",
        name: "TWIN FLAK CANNON",
        yOffset: 80,
        width: 40,
        length: 64,
        hp: Math.round(60 * scale),
        maxHp: Math.round(60 * scale),
        destroyed: false,
        attackCooldown: 0.9,
        turretAngle: Math.PI / 2,
        siloOpen: 0,
        beamCharge: 0,
        beamActive: 0,
      },
      {
        type: "missile_silo",
        name: "VERTICAL SAM MISSILE SILO",
        yOffset: 154,
        width: 40,
        length: 64,
        hp: Math.round(65 * scale),
        maxHp: Math.round(65 * scale),
        destroyed: false,
        attackCooldown: 2.2,
        turretAngle: Math.PI / 2,
        siloOpen: 0,
        beamCharge: 0,
        beamActive: 0,
      },
      {
        type: "plasma_mortar",
        name: "PLASMA MORTAR HOWITZER",
        yOffset: 228,
        width: 40,
        length: 64,
        hp: Math.round(75 * scale),
        maxHp: Math.round(75 * scale),
        destroyed: false,
        attackCooldown: 2.8,
        turretAngle: Math.PI / 2,
        siloOpen: 0,
        beamCharge: 0,
        beamActive: 0,
      },
      {
        type: "reactor_core",
        name: "REAR TURBO GENERATOR",
        yOffset: 302,
        width: 42,
        length: 60,
        hp: Math.round(90 * scale),
        maxHp: Math.round(90 * scale),
        destroyed: false,
        attackCooldown: 3.4,
        turretAngle: Math.PI / 2,
        siloOpen: 0,
        beamCharge: 0,
        beamActive: 0,
      },
    ];
  }

  private initGroundTraffic(): void {
    this.groundVehicles = [
      { x: 500, y: 100, speed: 180, color: "#38BDF8", isTruck: true },
      { x: 530, y: 340, speed: 220, color: "#F59E0B", isTruck: false },
      { x: 490, y: 550, speed: 160, color: "#94A3B8", isTruck: true },
    ];
  }

  public update(dt: number): void {
    this.ctx.particles.update(dt);
    if (this.gameOver || this.isPaused) return;

    this.animTime += dt;
    this.scrollOffset += (this.trainSpeed + 120) * dt;

    if (this.isWon && !this.campaignWon) {
      this.stageClearTimer += dt;
      if (this.stageClearTimer >= 2.2) {
        this.stageClearTimer = 0;
        this.level++;
        this.shield = Math.min(100, this.shield + 35);
        this.loadSector();
      }
      return;
    }
    if (this.campaignWon) return;

    if (this.barrelRollTimer > 0) this.barrelRollTimer = Math.max(0, this.barrelRollTimer - dt);
    if (this.bombCooldown > 0) this.bombCooldown = Math.max(0, this.bombCooldown - dt);

    // 1. Pointer Drag-Steer Support (Optional Mouse Control Alongside Keyboard)
    const ptr = this.ctx.input.getPointer();
    if (ptr.isInside && ptr.isDown) {
      const dx = ptr.x - this.playerPos.x;
      const dy = ptr.y - this.playerPos.y;
      this.playerVel.x += dx * 8 * dt;
      this.playerVel.y += dy * 8 * dt;
      if (ptr.justPressed && ptr.button === 2) {
        this.triggerBarrelRoll();
      }
    }

    // 2. Smooth Flight Controls with dt-invariant Damping
    const spd = 440;
    let ix = 0;
    let iy = 0;
    if (this.moveLeft) ix -= 1;
    if (this.moveRight) ix += 1;
    if (this.moveUp) iy -= 1;
    if (this.moveDown) iy += 1;

    if (ix !== 0 && iy !== 0) {
      ix *= 0.7071;
      iy *= 0.7071;
    }

    this.playerVel.x += ix * spd * 8 * dt;
    this.playerVel.y += iy * spd * 8 * dt;
    const damp = Math.pow(0.06, dt);
    this.playerVel.x *= damp;
    this.playerVel.y *= damp;

    this.playerPos.x = Math.max(30, Math.min(570, this.playerPos.x + this.playerVel.x * dt));
    this.playerPos.y = Math.max(120, Math.min(650, this.playerPos.y + this.playerVel.y * dt));

    // 3. Player Twin Wingtip Cannons
    this.shootTimer -= dt;
    if (this.shootTimer <= 0) {
      this.shootTimer = 0.12;
      this.projectiles.push({
        pos: new Vector2(this.playerPos.x - 12, this.playerPos.y - 20),
        vel: new Vector2(0, -780),
        isPlayer: true,
        damage: 2,
        color: "#00F0FF",
        glow: "#FFFFFF",
        radius: 3,
      });
      this.projectiles.push({
        pos: new Vector2(this.playerPos.x + 12, this.playerPos.y - 20),
        vel: new Vector2(0, -780),
        isPlayer: true,
        damage: 2,
        color: "#00F0FF",
        glow: "#FFFFFF",
        radius: 3,
      });
      this.ctx.audio?.playLaser?.();
    }

    // 4. Train Track Switching (Proper Accumulator)
    this.trainX += (this.trainTargetX - this.trainX) * 4 * dt;
    this.trainY = 150 + Math.sin(this.animTime * 1.5) * 14;
    this.trackSwitchTimer += dt;
    const switchPeriod = Math.max(4.5, 9.0 - this.level * 1.0);
    if (this.trackSwitchTimer >= switchPeriod) {
      this.trackSwitchTimer = 0;
      this.trainTrack = this.trainTrack === 1 ? 0 : 1;
      this.trainTargetX = this.trainTrack === 0 ? 210 : 340;
    }

    // 5. Update Carriages & Working Reactor Core Attack
    for (const car of this.carriages) {
      if (car.destroyed) continue;

      const carX = this.trainX;
      const carY = this.trainY + car.yOffset;
      car.turretAngle = Math.atan2(this.playerPos.y - carY, this.playerPos.x - carX);

      if (car.type === "reactor_core") {
        if (car.beamActive > 0) {
          car.beamActive -= dt;
          // Reactor twin ion beams left & right rail lanes
          const beamHit =
            this.barrelRollTimer <= 0 &&
            this.playerPos.y >= carY - 12 &&
            Math.abs(Math.abs(this.playerPos.x - carX) - 70) < 16;
          if (beamHit) {
            this.damagePlayer(28 * dt);
          }
        } else if (car.beamCharge > 0) {
          car.beamCharge -= dt;
          if (car.beamCharge <= 0) {
            car.beamActive = 1.4;
            this.ctx.audio?.playExplosion?.();
          }
        } else {
          car.attackCooldown -= dt;
          if (car.attackCooldown <= 0) {
            car.attackCooldown = Math.max(2.5, 4.5 - this.level * 0.4);
            car.beamCharge = 1.0;
          }
        }
      } else {
        car.attackCooldown -= dt;
        if (car.attackCooldown <= 0) {
          if (car.type === "flak_turret") {
            car.attackCooldown = Math.max(0.45, 0.95 - this.phase * 0.12);
            const flakSpd = 320 + this.phase * 25;
            for (const offset of [-0.12, 0.12]) {
              this.projectiles.push({
                pos: new Vector2(carX, carY),
                vel: new Vector2(Math.cos(car.turretAngle + offset) * flakSpd, Math.sin(car.turretAngle + offset) * flakSpd),
                isPlayer: false,
                damage: 12,
                color: "#F59E0B",
                glow: "#FEF08A",
                radius: 4,
              });
            }
            this.ctx.audio?.playHit?.();
          } else if (car.type === "missile_silo") {
            car.attackCooldown = Math.max(1.6, 2.5 - this.phase * 0.2);
            car.siloOpen = 1.0;
            this.projectiles.push({
              pos: new Vector2(carX - 10, carY),
              vel: new Vector2(-70, -170),
              isPlayer: false,
              isHoming: true,
              damage: 20,
              color: "#EF4444",
              glow: "#FCA5A5",
              radius: 5,
            });
            this.projectiles.push({
              pos: new Vector2(carX + 10, carY),
              vel: new Vector2(70, -170),
              isPlayer: false,
              isHoming: true,
              damage: 20,
              color: "#EF4444",
              glow: "#FCA5A5",
              radius: 5,
            });
            this.ctx.audio?.playPowerUp?.();
          } else if (car.type === "plasma_mortar") {
            car.attackCooldown = Math.max(1.9, 3.0 - this.phase * 0.2);
            for (let p = -1; p <= 1; p++) {
              const spread = car.turretAngle + p * 0.25;
              this.projectiles.push({
                pos: new Vector2(carX, carY),
                vel: new Vector2(Math.cos(spread) * 260, Math.sin(spread) * 260),
                isPlayer: false,
                damage: 24,
                color: "#C084FC",
                glow: "#E879F9",
                radius: 6,
              });
            }
            this.ctx.audio?.playExplosion?.();
          } else if (car.type === "locomotive") {
            car.attackCooldown = Math.max(1.2, 2.0 - this.phase * 0.15);
            this.projectiles.push({
              pos: new Vector2(carX, carY + 30),
              vel: new Vector2(0, 320),
              isPlayer: false,
              damage: 18,
              color: "#DC2626",
              glow: "#FCA5A5",
              radius: 5,
            });
          }
        }
      }

      if (car.siloOpen > 0) car.siloOpen = Math.max(0, car.siloOpen - dt * 0.8);
    }

    // 6. Highway Traffic (Seeded)
    for (const v of this.groundVehicles) {
      v.y += (v.speed - this.trainSpeed * 0.4) * dt;
      if (v.y > 720) {
        v.y = -60;
        v.x = 480 + (this.ctx.random.next() > 0.5 ? 40 : 0);
      }
    }

    // 7. Projectiles & Collisions
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];

      if (p.isHoming) {
        const hx = this.playerPos.x - p.pos.x;
        const hy = this.playerPos.y - p.pos.y;
        const hDist = Math.hypot(hx, hy);
        if (hDist > 1) {
          p.vel.x += (hx / hDist) * 320 * dt;
          p.vel.y += (hy / hDist) * 320 * dt;
          const curSpd = Math.hypot(p.vel.x, p.vel.y);
          if (curSpd > 260) {
            p.vel.x = (p.vel.x / curSpd) * 260;
            p.vel.y = (p.vel.y / curSpd) * 260;
          }
        }
      }

      p.pos.x += p.vel.x * dt;
      p.pos.y += p.vel.y * dt;

      if (p.pos.y < -40 || p.pos.y > 730 || p.pos.x < 10 || p.pos.x > 590) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.isPlayer) {
        for (const car of this.carriages) {
          if (car.destroyed) continue;
          const carX = this.trainX;
          const carY = this.trainY + car.yOffset;
          if (Math.abs(p.pos.x - carX) < car.width / 2 + 4 && Math.abs(p.pos.y - carY) < car.length / 2) {
            car.hp -= p.damage;
            this.score += 50 * this.phase;
            this.projectiles.splice(i, 1);
            this.ctx.audio?.playHit?.();
            this.ctx.particles.emitBurst(p.pos.x, p.pos.y, 7, ["#00F0FF", "#FFFFFF", "#F59E0B"], 40, 140);

            if (car.hp <= 0) {
              car.destroyed = true;
              const bonus = car.type === "locomotive" ? 5000 : 1500;
              this.score += bonus * this.phase;
              this.ctx.audio?.playExplosion?.();
              this.ctx.particles.emitBurst(carX, carY, 30, ["#DC2626", "#F59E0B", "#FFD84D"], 100, 320);
              this.ctx.particles.emitText(`DESTROYED! +${bonus}`, carX, carY, "#F59E0B", 14);

              const remaining = this.carriages.filter((c) => !c.destroyed).length;
              if (remaining === 0 || (car.type === "locomotive" && remaining <= 1)) {
                this.handleTrainVictory();
              }
            }
            break;
          }
        }
      } else {
        if (Math.hypot(p.pos.x - this.playerPos.x, p.pos.y - this.playerPos.y) < 18 && this.barrelRollTimer <= 0) {
          this.projectiles.splice(i, 1);
          this.ctx.particles.emitBurst(this.playerPos.x, this.playerPos.y, 12, ["#EF4444", "#F59E0B", "#FFFFFF"], 70, 220);
          this.damagePlayer(p.damage);
        }
      }
    }
  }

  private damagePlayer(dmg: number): void {
    this.shield -= dmg;
    this.ctx.audio?.playHit?.();
    if (this.shield <= 0) {
      this.lives--;
      this.shield = 100;
      this.ctx.audio?.playExplosion?.();
      if (this.lives <= 0) {
        this.gameOver = true;
        this.ctx.audio?.playGameOver?.();
        this.ctx.session.endSession("lost");
      }
    }
  }

  private handleTrainVictory(): void {
    if (this.isWon) return;
    this.isWon = true;
    this.stageClearTimer = 0;
    this.score += 10000 * this.level;
    this.ctx.audio?.playVictory?.();
    this.ctx.particles.emitBurst(this.trainX, this.trainY + 100, 60, ["#DC2626", "#F59E0B", "#FFD84D", "#00F0FF"], 140, 450);

    if (this.level >= this.maxLevels) {
      this.campaignWon = true;
      this.score += 20000;
      this.ctx.session.endSession("won");
    }
  }

  private dropBomb(): void {
    if (this.bombCooldown > 0 || this.gameOver || this.isWon || this.isPaused) return;
    this.bombCooldown = 0.8;
    this.projectiles.push({
      pos: new Vector2(this.playerPos.x, this.playerPos.y - 10),
      vel: new Vector2(0, -440),
      isPlayer: true,
      isBomb: true,
      damage: 18,
      color: "#F59E0B",
      glow: "#FEF08A",
      radius: 8,
    });
    this.ctx.audio?.playPowerUp?.();
    this.ctx.particles.emitBurst(this.playerPos.x, this.playerPos.y, 10, ["#F59E0B", "#FFFFFF"], 50, 160);
  }

  private triggerBarrelRoll(): void {
    if (this.barrelRollTimer > 0 || this.gameOver || this.isWon || this.isPaused) return;
    this.barrelRollTimer = 0.45;
    this.ctx.audio?.playRotate?.();
    this.ctx.particles.emitBurst(this.playerPos.x, this.playerPos.y, 14, ["#00F0FF", "#FFFFFF", "#38BDF8"], 60, 200);
    this.ctx.particles.emitText("BARREL ROLL!", this.playerPos.x, this.playerPos.y - 30, "#00F0FF", 12);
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

    if ((action === "ACTION_PRIMARY" || action === "ACTION_SECONDARY") && isPressed) {
      this.dropBomb();
    }
    if (action === "ROTATE" && isPressed) {
      this.triggerBarrelRoll();
    }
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
  public getLives(): number { return this.lives; }

  public getTelemetry(): HudMetric[] {
    const intact = this.carriages.filter((c) => !c.destroyed).length;
    return [
      { label: "SECTOR", value: `${this.level}/${this.maxLevels}`, accent: "cyan" },
      { label: "CARS", value: `${intact}/${this.carriages.length}`, accent: "yellow" },
      { label: "SHIELD", value: `${Math.max(0, Math.round(this.shield))}%`, accent: this.shield > 35 ? "green" : "pink" },
    ];
  }

  private drawPlayerJet(pr: PixelRenderer, x: number, y: number, rollScale: number): void {
    pr.save();
    pr.translate(x, y);
    pr.scale(rollScale, 1);

    // Thruster flames
    const flicker = 8 + Math.sin(this.animTime * 40) * 3;
    pr.drawRect(-7, 14, 4, flicker, "#F59E0B", true);
    pr.drawRect(3, 14, 4, flicker, "#F59E0B", true);

    // Swept forward railgun wings
    pr.drawRect(-20, 0, 40, 8, "#0284C7", true);
    pr.drawRect(-16, -8, 6, 18, "#38BDF8", true);
    pr.drawRect(10, -8, 6, 18, "#38BDF8", true);

    // Titanium fuselage & canopy
    pr.drawRect(-6, -18, 12, 32, "#E2E8F0", true);
    pr.drawRect(-3, -10, 6, 12, "#00F0FF", true);
    pr.drawRect(-2, -22, 4, 6, "#FFFFFF", true);
    pr.restore();
  }

  public render(renderer: Renderer): void {
    const pr = renderer as PixelRenderer;
    const w = renderer.getWidth();
    const h = renderer.getHeight();

    // 1. River Canal
    pr.drawRect(0, 0, 140, h, "#0284C7", true);
    for (let wy = -40; wy < h + 40; wy += 36) {
      const waveY = (wy + this.scrollOffset * 0.4) % (h + 40);
      pr.drawLine(10, waveY, 130, waveY, "rgba(255,255,255,0.25)", 2);
    }
    pr.drawRect(138, 0, 12, h, "#64748B", true);
    pr.drawRect(148, 0, 4, h, "#94A3B8", true);

    // 2. Dual Railway Tracks
    pr.drawRect(152, 0, 316, h, "#94A3B8", true);
    for (const tx of [210, 340]) {
      for (let ty = -20; ty < h + 20; ty += 22) {
        const tieY = (ty + this.scrollOffset) % (h + 20);
        pr.drawRect(tx - 28, tieY, 56, 6, "#57534E", true);
      }
      pr.drawRect(tx - 20, 0, 4, h, "#E2E8F0", true);
      pr.drawRect(tx + 16, 0, 4, h, "#E2E8F0", true);
    }

    for (let gy = -80; gy < h + 80; gy += 160) {
      const gantryY = (gy + this.scrollOffset) % (h + 80);
      pr.drawRect(154, gantryY - 4, 8, 8, "#475569", true);
      pr.drawRect(456, gantryY - 4, 8, 8, "#475569", true);
      pr.drawLine(158, gantryY, 460, gantryY, "rgba(255,255,255,0.6)", 2);
    }

    // 3. Highway Traffic
    pr.drawRect(468, 0, w - 468, h, "#334155", true);
    for (let dy = -30; dy < h + 30; dy += 48) {
      const dashY = (dy + this.scrollOffset * 0.6) % (h + 30);
      pr.drawRect(518, dashY, 4, 20, "#FACC15", true);
    }
    for (const v of this.groundVehicles) {
      if (v.isTruck) {
        pr.drawPixelBlock(v.x - 12, v.y - 16, 24, v.color, "#FFFFFF", "#0F172A");
        pr.drawRect(v.x - 10, v.y - 4, 20, 14, "#475569", true);
      } else {
        pr.drawPixelBlock(v.x - 10, v.y - 12, 20, v.color, "#FFFFFF", "#0F172A");
      }
    }

    // 4. Train Carriages + Reactor Twin Ion Beams
    for (const car of this.carriages) {
      const carX = this.trainX;
      const carY = this.trainY + car.yOffset;

      if (car.destroyed) {
        pr.drawRect(carX - car.width / 2, carY - car.length / 2, car.width, car.length, "#1C1917", true);
        pr.drawCircle(carX, carY, 12, "rgba(239, 68, 68, 0.4)", true);
        pr.drawCircle(carX + 4, carY - 6, 8, "#F59E0B", true);
        continue;
      }

      if (car.type === "locomotive") {
        pr.drawPixelBlock(carX - car.width / 2, carY - car.length / 2, car.width, "#DC2626", "#F87171", "#7F1D1D");
        pr.drawRect(carX - car.width / 2 + 4, carY - car.length / 2 - 8, car.width - 8, 8, "#1E293B", true);
        pr.drawRect(carX - 14, carY - car.length / 2 + 6, 28, 10, "#0F172A", true);
      } else if (car.type === "flak_turret") {
        pr.drawRect(carX - car.width / 2, carY - car.length / 2, car.width, car.length, "#E2E8F0", true);
        pr.drawRect(carX - car.width / 2, carY - 6, car.width, 12, "#EA580C", true);
        pr.drawCircle(carX, carY, 10, "#1E293B", true);
        pr.drawLine(carX, carY, carX + Math.cos(car.turretAngle) * 16, carY + Math.sin(car.turretAngle) * 16, "#000000", 3);
      } else if (car.type === "missile_silo") {
        pr.drawRect(carX - car.width / 2, carY - car.length / 2, car.width, car.length, "#CBD5E1", true);
        pr.drawRect(carX - car.width / 2, carY - 6, car.width, 12, "#DC2626", true);
        if (car.siloOpen > 0) {
          pr.drawCircle(carX - 7, carY - 9, 4, "#EF4444", true);
          pr.drawCircle(carX + 7, carY - 9, 4, "#EF4444", true);
        }
      } else if (car.type === "plasma_mortar") {
        pr.drawRect(carX - car.width / 2, carY - car.length / 2, car.width, car.length, "#E2E8F0", true);
        pr.drawRect(carX - car.width / 2, carY - 6, car.width, 12, "#7E22CE", true);
        pr.drawCircle(carX, carY, 12, "#3B0764", true);
        pr.drawCircle(carX, carY, 6, "#C084FC", true);
      } else {
        pr.drawRect(carX - car.width / 2, carY - car.length / 2, car.width, car.length, "#1E293B", true);
        pr.drawCircle(carX, carY, 10, car.beamCharge > 0 ? "#FACC15" : "#00F0FF", true);
        pr.drawCircle(carX, carY, 5, "#FFFFFF", true);

        if (car.beamCharge > 0) {
          pr.drawLine(carX - 70, carY, carX - 70, h, "rgba(250, 204, 21, 0.35)", 2);
          pr.drawLine(carX + 70, carY, carX + 70, h, "rgba(250, 204, 21, 0.35)", 2);
        } else if (car.beamActive > 0) {
          pr.drawLine(carX - 70, carY, carX - 70, h, "#00F0FF", 12);
          pr.drawLine(carX - 70, carY, carX - 70, h, "#FFFFFF", 4);
          pr.drawLine(carX + 70, carY, carX + 70, h, "#00F0FF", 12);
          pr.drawLine(carX + 70, carY, carX + 70, h, "#FFFFFF", 4);
        }
      }

      const hpPct = Math.max(0, car.hp / car.maxHp);
      pr.drawRect(carX - 18, carY - car.length / 2 - 6, 36, 4, "#0F172A", true);
      pr.drawRect(carX - 18, carY - car.length / 2 - 6, 36 * hpPct, 4, "#22C55E", true);
    }

    // 5. Projectiles & Player Gunship
    for (const p of this.projectiles) {
      if (p.isBomb) {
        pr.drawCircle(p.pos.x, p.pos.y, p.radius, p.color, true);
        pr.drawCircle(p.pos.x, p.pos.y, p.radius * 0.5, p.glow || "#FFFFFF", true);
      } else if (p.isPlayer) {
        pr.drawRect(p.pos.x - 2, p.pos.y - 6, 4, 12, p.color, true);
        pr.drawRect(p.pos.x - 1, p.pos.y - 4, 2, 8, "#FFFFFF", true);
      } else {
        pr.drawCircle(p.pos.x, p.pos.y, p.radius, p.color, true);
        pr.drawCircle(p.pos.x, p.pos.y, p.radius * 0.4, p.glow || "#FFFFFF", true);
      }
    }

    const rollScale = this.barrelRollTimer > 0 ? Math.cos(this.animTime * 25) : 1;
    this.drawPlayerJet(pr, this.playerPos.x, this.playerPos.y, rollScale);
    pr.drawCircle(this.playerPos.x, this.playerPos.y, 24, "rgba(0, 240, 255, 0.2)", false);

    this.ctx.particles.render(pr);

    // 6. HUD
    pr.drawRect(12, 12, w - 24, 38, "rgba(15, 23, 42, 0.9)", true);
    pr.drawRect(12, 12, w - 24, 38, "#334155", false);
    pr.drawText(`SCORE: ${this.score}`, 24, 28, { size: 12, color: "#FFD84D", font: "monospace" });
    pr.drawText(`RAIL STORM • SECTOR ${this.level}/${this.maxLevels}`, w / 2, 28, { size: 12, color: "#F97316", align: "center", font: "monospace" });
    pr.drawText(`LIVES: ${"♥ ".repeat(Math.max(0, this.lives))}`, w - 24, 28, { size: 12, color: "#F43F5E", align: "right", font: "monospace" });

    pr.drawRect(16, h - 26, w - 32, 18, "rgba(15, 23, 42, 0.85)", true);
    pr.drawText("[WASD/ARROWS: FLY  •  SPACE: BOMB  •  E/C: BARREL ROLL  •  R: RESTART]", w / 2, h - 13, {
      size: 9, color: "#CBD5E1", align: "center", font: "monospace",
    });

    if (this.gameOver) {
      pr.drawRect(0, h / 2 - 45, w, 90, "rgba(15, 23, 42, 0.95)", true);
      pr.drawRect(0, h / 2 - 45, w, 90, "#DC2626", false);
      pr.drawText("MISSION FAILED — FIGHTER SHOT DOWN", w / 2, h / 2 - 10, { size: 18, color: "#DC2626", align: "center", font: "monospace" });
      pr.drawText("PRESS [R] TO RE-ENGAGE TRAIN", w / 2, h / 2 + 18, { size: 12, color: "#CBD5E1", align: "center", font: "monospace" });
    } else if (this.isWon) {
      pr.drawRect(0, h / 2 - 45, w, 90, "rgba(15, 23, 42, 0.95)", true);
      pr.drawRect(0, h / 2 - 45, w, 90, "#22C55E", false);
      pr.drawText(
        this.campaignWon ? "ALL RAIL SECTORS SECURED!" : `SECTOR ${this.level} TRAIN ANNIHILATED!`,
        w / 2, h / 2 - 10, { size: 18, color: "#22C55E", align: "center", font: "monospace" }
      );
      pr.drawText(
        this.campaignWon ? "PRESS [R] TO FLY AGAIN" : "DEPLOYING NEXT INTERCEPT...",
        w / 2, h / 2 + 18, { size: 12, color: "#CBD5E1", align: "center", font: "monospace" }
      );
    }
  }
}
