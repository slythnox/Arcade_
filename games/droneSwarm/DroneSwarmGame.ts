import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { PixelRenderer } from "../../engine/rendering/PixelRenderer";
import type { GameAction, HudMetric } from "../../core/types/game";
import { Vector2 } from "../../core/math/vector";
import { drawPixelDrone } from "./droneSprite";

export type DroneRole = "scout" | "gunner" | "kamikaze";
export type WeaponKind = "pulse" | "scatter" | "hyperbeam";

interface BoidDrone {
  id: number;
  pos: Vector2;
  vel: Vector2;
  angle: number;
  maxSpeed: number;
  health: number;
  maxHealth: number;
  role: DroneRole;
  shootCooldown: number;
  scale: number;
}

interface BossSpaceship {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  health: number;
  maxHealth: number;
  shootCooldown: number;
  spawnDroneCooldown: number;
  isEnraged: boolean;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  isPlayer: boolean;
  piercing?: boolean;
  hitIds?: Set<number>;
  color: string;
  size: number;
  damage: number;
}

interface Pickup {
  x: number;
  y: number;
  kind: "scatter" | "hyperbeam" | "emp_cell";
  life: number;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

export class DroneSwarmGame implements GameInstance {
  private ctx!: GameContext;
  private playerPos: Vector2 = new Vector2(300, 520);
  private playerAngle: number = -Math.PI / 2;
  private nextEntityId: number = 1;

  private drones: BoidDrone[] = [];
  private boss: BossSpaceship | null = null;
  private bullets: Bullet[] = [];
  private pickups: Pickup[] = [];
  private shockwaves: Shockwave[] = [];

  private moveLeft = false;
  private moveRight = false;
  private moveUp = false;
  private moveDown = false;
  private aimPos: Vector2 = new Vector2(300, 200);
  private hasPointerMoved = false;
  private isFiring = false;
  private weapon: WeaponKind = "pulse";
  private weaponTimer = 0;

  private shootTimer = 0;
  private empCooldown = 0;
  private readonly empMaxCooldown = 5.0;
  private score = 0;
  private wave = 1;
  private lives = 3;
  private shieldTimer = 1.5;
  private screenShake = 0;
  private warningTimer = 0;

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
    this.playerPos = new Vector2(300, 520);
    this.playerAngle = -Math.PI / 2;
    this.aimPos = new Vector2(300, 200);
    this.hasPointerMoved = false;
    this.nextEntityId = 1;

    this.moveLeft = false;
    this.moveRight = false;
    this.moveUp = false;
    this.moveDown = false;
    this.isFiring = false;
    this.weapon = "pulse";
    this.weaponTimer = 0;

    this.bullets = [];
    this.drones = [];
    this.pickups = [];
    this.boss = null;
    this.shockwaves = [];
    this.score = 0;
    this.wave = 1;
    this.lives = 3;
    this.shootTimer = 0;
    this.empCooldown = 0;
    this.shieldTimer = 1.5;
    this.screenShake = 0;
    this.warningTimer = 0;
    this.gameOver = false;
    this.isPaused = false;
    this.animTime = 0;

    this.startWave(this.wave);
  }

  private startWave(waveNum: number): void {
    const isBossWave = waveNum % 3 === 0;
    if (isBossWave) {
      this.warningTimer = 2.5;
      this.ctx.audio?.playExplosion?.();
      this.ctx.particles.emitText("WARNING: FLAGSHIP INCOMING!", 300, 320, "#EF4444", 20);
      const bossHp = 45 + waveNum * 20;
      this.boss = {
        x: 300,
        y: -90,
        targetX: 300,
        targetY: 170,
        health: bossHp,
        maxHealth: bossHp,
        shootCooldown: 1.5,
        spawnDroneCooldown: 4.0,
        isEnraged: false,
      };
      this.spawnDrones(3);
    } else {
      this.boss = null;
      this.spawnDrones(4 + waveNum);
    }
  }

  private spawnDrones(count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (this.ctx.random.next() - 0.5) * 0.4;
      const dist = 240 + this.ctx.random.next() * 40;
      const role: DroneRole = i % 4 === 0 ? "gunner" : i % 3 === 0 ? "kamikaze" : "scout";
      const maxSpeed =
        role === "kamikaze" ? 160 + this.wave * 6 : role === "scout" ? 135 + this.wave * 5 : 115 + this.wave * 4;
      const health = role === "gunner" ? 2 : 1;

      this.drones.push({
        id: this.nextEntityId++,
        pos: new Vector2(
          Math.max(40, Math.min(560, 300 + Math.cos(angle) * dist)),
          Math.max(85, Math.min(620, 360 + Math.sin(angle) * dist))
        ),
        vel: new Vector2((this.ctx.random.next() - 0.5) * 60, (this.ctx.random.next() - 0.5) * 60),
        angle: angle + Math.PI,
        maxSpeed,
        health,
        maxHealth: health,
        role,
        shootCooldown: 1.8 + this.ctx.random.next() * 1.8,
        scale: role === "gunner" ? 1.15 : role === "kamikaze" ? 0.9 : 1.0,
      });
    }
  }

  public triggerEMP(): void {
    if (this.empCooldown > 0 || this.gameOver || this.isPaused) return;
    this.empCooldown = this.empMaxCooldown;

    this.shockwaves.push({
      x: this.playerPos.x,
      y: this.playerPos.y,
      radius: 10,
      maxRadius: 280,
      alpha: 1.0,
    });

    this.ctx.audio?.playExplosion?.();
    this.ctx.particles.emitBurst(this.playerPos.x, this.playerPos.y, 35, ["#00F0FF", "#38BDF8", "#FFFFFF"], 120, 360);
    this.ctx.particles.emitText("EMP BLAST!", this.playerPos.x, this.playerPos.y - 30, "#00F0FF", 16);

    for (let i = this.drones.length - 1; i >= 0; i--) {
      const d = this.drones[i];
      const dist = Math.hypot(d.pos.x - this.playerPos.x, d.pos.y - this.playerPos.y);
      if (dist < 260) {
        d.health -= 3;
        const repulseAngle = Math.atan2(d.pos.y - this.playerPos.y, d.pos.x - this.playerPos.x);
        d.vel.x += Math.cos(repulseAngle) * 280;
        d.vel.y += Math.sin(repulseAngle) * 280;
        if (d.health <= 0) {
          this.score += 150;
          this.drones.splice(i, 1);
          this.ctx.particles.emitBurst(d.pos.x, d.pos.y, 16, ["#D84654", "#FFB703", "#FFFFFF"], 60, 200);
        }
      }
    }

    if (this.boss) {
      const bossDist = Math.hypot(this.boss.x - this.playerPos.x, this.boss.y - this.playerPos.y);
      if (bossDist < 280) {
        this.boss.health -= 6;
        this.ctx.particles.emitBurst(this.boss.x, this.boss.y, 20, ["#A855F7", "#F59E0B", "#FFFFFF"], 80, 240);
      }
    }
  }

  private cycleWeapon(): void {
    if (this.weapon === "pulse") this.weapon = "scatter";
    else if (this.weapon === "scatter") this.weapon = "hyperbeam";
    else this.weapon = "pulse";
    this.ctx.audio?.playRotate?.();
  }

  private fireManualWeapon(): void {
    const baseAngle = this.playerAngle + Math.PI / 2;
    const forwardX = Math.cos(baseAngle);
    const forwardY = Math.sin(baseAngle);
    const rightX = -forwardY;
    const rightY = forwardX;

    if (this.weapon === "pulse") {
      const bSpeed = 780;
      for (const side of [-12, 12]) {
        const mx = this.playerPos.x + rightX * side + forwardX * 14;
        const my = this.playerPos.y + rightY * side + forwardY * 14;
        this.bullets.push({
          x: mx, y: my, vx: forwardX * bSpeed, vy: forwardY * bSpeed,
          isPlayer: true, color: "#00F0FF", size: 5, damage: 1,
        });
      }
    } else if (this.weapon === "scatter") {
      const bSpeed = 700;
      for (const spread of [-0.24, -0.08, 0.08, 0.24]) {
        const a = baseAngle + spread;
        this.bullets.push({
          x: this.playerPos.x + Math.cos(a) * 14,
          y: this.playerPos.y + Math.sin(a) * 14,
          vx: Math.cos(a) * bSpeed,
          vy: Math.sin(a) * bSpeed,
          isPlayer: true,
          color: "#FBBF24",
          size: 4,
          damage: 1,
        });
      }
    } else {
      // Hyperbeam piercing plasma lance (tracks hitIds so it never multi-hits same target repeatedly)
      const bSpeed = 960;
      this.bullets.push({
        x: this.playerPos.x + forwardX * 16,
        y: this.playerPos.y + forwardY * 16,
        vx: forwardX * bSpeed,
        vy: forwardY * bSpeed,
        isPlayer: true,
        piercing: true,
        hitIds: new Set<number>(),
        color: "#E879F9",
        size: 7,
        damage: 2,
      });
    }

    this.ctx.audio?.playLaser?.();
  }

  public update(dt: number): void {
    this.ctx.particles.update(dt);
    if (this.gameOver || this.isPaused) return;

    this.animTime += dt;
    if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - dt);
    if (this.empCooldown > 0) this.empCooldown = Math.max(0, this.empCooldown - dt);
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 4);
    if (this.warningTimer > 0) this.warningTimer = Math.max(0, this.warningTimer - dt);
    if (this.weaponTimer > 0) {
      this.weaponTimer -= dt;
      if (this.weaponTimer <= 0) this.weapon = "pulse";
    }

    // 1. Player Movement
    const pSpeed = 340;
    let mx = 0;
    let my = 0;
    if (this.moveLeft) mx -= 1;
    if (this.moveRight) mx += 1;
    if (this.moveUp) my -= 1;
    if (this.moveDown) my += 1;
    if (mx !== 0 && my !== 0) {
      mx *= 0.7071;
      my *= 0.7071;
    }
    this.playerPos.x = Math.max(35, Math.min(565, this.playerPos.x + mx * pSpeed * dt));
    this.playerPos.y = Math.max(75, Math.min(645, this.playerPos.y + my * pSpeed * dt));

    // 2. True Twin-Stick / Manual Pointer Aim via InputManager (No Auto-Aim Override)
    const ptr = this.ctx.input.getPointer();
    if (ptr.isInside) {
      this.aimPos.set(ptr.x, ptr.y);
      this.hasPointerMoved = true;
      if (ptr.justPressed && ptr.button === 2) {
        this.triggerEMP();
      }
      if (ptr.isDown && ptr.button === 0) {
        this.isFiring = true;
      } else if (ptr.justReleased) {
        this.isFiring = false;
      }
    } else if (!this.hasPointerMoved && (mx !== 0 || my !== 0)) {
      this.aimPos.set(this.playerPos.x + mx * 120, this.playerPos.y + my * 120);
    }

    const aimAngle = Math.atan2(this.aimPos.y - this.playerPos.y, this.aimPos.x - this.playerPos.x);
    this.playerAngle = aimAngle - Math.PI / 2;

    // Fire continuously when left mouse button or fire action held, or manual pulse at crisp cadence
    this.shootTimer += dt;
    const fireInterval = this.weapon === "scatter" ? 0.2 : this.weapon === "hyperbeam" ? 0.16 : 0.12;
    if ((this.isFiring || !this.hasPointerMoved) && this.shootTimer >= fireInterval) {
      this.shootTimer = 0;
      this.fireManualWeapon();
    }

    // 3. Boss AI
    if (this.boss) {
      const b = this.boss;
      b.y += (b.targetY - b.y) * 2.0 * dt;
      b.x = 300 + Math.sin(this.animTime * 1.8) * 160;
      b.shootCooldown -= dt;
      if (b.shootCooldown <= 0) {
        b.shootCooldown = b.isEnraged ? 1.0 : 1.6;
        for (const angleOffset of [-0.35, 0, 0.35]) {
          const shotAngle = Math.atan2(this.playerPos.y - b.y, this.playerPos.x - b.x) + angleOffset;
          this.bullets.push({
            x: b.x,
            y: b.y + 20,
            vx: Math.cos(shotAngle) * 340,
            vy: Math.sin(shotAngle) * 340,
            isPlayer: false,
            color: "#A855F7",
            size: 5,
            damage: 1,
          });
        }
        this.ctx.audio?.playLaser?.();
      }

      b.spawnDroneCooldown -= dt;
      if (b.spawnDroneCooldown <= 0 && this.drones.length < 5) {
        b.spawnDroneCooldown = 5.0;
        this.spawnDrones(2);
      }

      if (b.health < b.maxHealth * 0.4 && !b.isEnraged) {
        b.isEnraged = true;
        this.screenShake = 0.5;
        this.ctx.audio?.playExplosion?.();
        this.ctx.particles.emitText("BOSS ENRAGED!", b.x, b.y - 40, "#EF4444", 16);
      }
    }

    // 4. Boids Flocking Simulation + Arena Boundary Containment
    const count = this.drones.length;
    for (let i = 0; i < count; i++) {
      const drone = this.drones[i];
      let sepX = 0, sepY = 0, aliX = 0, aliY = 0, cohX = 0, cohY = 0, neighbors = 0;

      for (let j = 0; j < count; j++) {
        if (i === j) continue;
        const other = this.drones[j];
        const dx = drone.pos.x - other.pos.x;
        const dy = drone.pos.y - other.pos.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0 && dist < 70) {
          sepX += dx / dist;
          sepY += dy / dist;
          aliX += other.vel.x;
          aliY += other.vel.y;
          cohX += other.pos.x;
          cohY += other.pos.y;
          neighbors++;
        }
      }

      const toPlayerX = this.playerPos.x - drone.pos.x;
      const toPlayerY = this.playerPos.y - drone.pos.y;
      const pDist = Math.hypot(toPlayerX, toPlayerY);
      const normPX = pDist > 0 ? (toPlayerX / pDist) * 90 : 0;
      const normPY = pDist > 0 ? (toPlayerY / pDist) * 90 : 0;

      if (neighbors > 0) {
        aliX /= neighbors;
        aliY /= neighbors;
        cohX = cohX / neighbors - drone.pos.x;
        cohY = cohY / neighbors - drone.pos.y;
        drone.vel.x += (sepX * 140 + aliX * 0.35 + cohX * 0.35 + normPX) * dt;
        drone.vel.y += (sepY * 140 + aliY * 0.35 + cohY * 0.35 + normPY) * dt;
      } else {
        drone.vel.x += normPX * dt * 2.8;
        drone.vel.y += normPY * dt * 2.8;
      }

      const curSpeed = Math.hypot(drone.vel.x, drone.vel.y);
      if (curSpeed > drone.maxSpeed) {
        drone.vel.x = (drone.vel.x / curSpeed) * drone.maxSpeed;
        drone.vel.y = (drone.vel.y / curSpeed) * drone.maxSpeed;
      }

      drone.pos.x = Math.max(30, Math.min(570, drone.pos.x + drone.vel.x * dt));
      drone.pos.y = Math.max(75, Math.min(645, drone.pos.y + drone.vel.y * dt));
      drone.angle = Math.atan2(drone.vel.y, drone.vel.x) - Math.PI / 2;

      if (drone.role === "gunner") {
        drone.shootCooldown -= dt;
        if (drone.shootCooldown <= 0 && pDist < 350) {
          drone.shootCooldown = 2.4;
          const shotAngle = Math.atan2(this.playerPos.y - drone.pos.y, this.playerPos.x - drone.pos.x);
          this.bullets.push({
            x: drone.pos.x,
            y: drone.pos.y,
            vx: Math.cos(shotAngle) * 300,
            vy: Math.sin(shotAngle) * 300,
            isPlayer: false,
            color: "#D84654",
            size: 4,
            damage: 1,
          });
          this.ctx.audio?.playHit?.();
        }
      }

      if (pDist < 24 && this.shieldTimer <= 0) {
        this.drones.splice(i, 1);
        this.damagePlayer();
        break;
      }
    }

    // 5. Bullets & Collisions
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (b.x < -20 || b.x > 620 || b.y < -20 || b.y > 720) {
        this.bullets.splice(i, 1);
        continue;
      }

      if (b.isPlayer) {
        if (this.boss && Math.hypot(b.x - this.boss.x, b.y - this.boss.y) < 48) {
          if (!b.piercing || !b.hitIds?.has(-1)) {
            b.hitIds?.add(-1);
            this.boss.health -= b.damage;
            this.ctx.audio?.playHit?.();
            this.ctx.particles.emitBurst(b.x, b.y, 8, ["#A855F7", "#F59E0B", "#FFFFFF"], 50, 160);
            if (!b.piercing) this.bullets.splice(i, 1);

            if (this.boss.health <= 0) {
              this.score += 10000;
              this.screenShake = 0.8;
              this.ctx.audio?.playVictory?.();
              this.ctx.particles.emitBurst(this.boss.x, this.boss.y, 60, ["#A855F7", "#F59E0B", "#FFFFFF"], 150, 450);
              this.ctx.particles.emitText("FLAGSHIP DESTROYED! +10000", 300, 320, "#FFD84D", 18);
              this.boss = null;
              this.drones = [];
            }
            if (!b.piercing) continue;
          }
        }

        for (let j = this.drones.length - 1; j >= 0; j--) {
          const d = this.drones[j];
          if (b.piercing && b.hitIds?.has(d.id)) continue;
          if (Math.hypot(b.x - d.pos.x, b.y - d.pos.y) < 22 * d.scale) {
            b.hitIds?.add(d.id);
            d.health -= b.damage;
            this.ctx.audio?.playHit?.();
            this.ctx.particles.emitBurst(b.x, b.y, 6, [b.color, "#FFFFFF"], 40, 120);

            if (d.health <= 0) {
              this.score += d.role === "gunner" ? 250 : d.role === "kamikaze" ? 150 : 100;
              if (this.ctx.random.next() < 0.16) {
                const roll = this.ctx.random.next();
                const kind = roll < 0.4 ? "scatter" : roll < 0.8 ? "hyperbeam" : "emp_cell";
                this.pickups.push({ x: d.pos.x, y: d.pos.y, kind, life: 10 });
              }
              this.drones.splice(j, 1);
              this.ctx.particles.emitBurst(d.pos.x, d.pos.y, 20, ["#D84654", "#FFB703", "#FFFFFF"], 80, 260);
            }

            if (!b.piercing) {
              this.bullets.splice(i, 1);
              break;
            }
          }
        }
      } else {
        if (Math.hypot(b.x - this.playerPos.x, b.y - this.playerPos.y) < 20 && this.shieldTimer <= 0) {
          this.bullets.splice(i, 1);
          this.damagePlayer();
        }
      }
    }

    // 6. Pickups
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.life -= dt;
      if (pk.life <= 0) {
        this.pickups.splice(i, 1);
        continue;
      }
      if (Math.hypot(pk.x - this.playerPos.x, pk.y - this.playerPos.y) < 28) {
        if (pk.kind === "emp_cell") {
          this.empCooldown = 0;
          this.ctx.particles.emitText("EMP RECHARGED!", pk.x, pk.y - 12, "#00F0FF", 12);
        } else {
          this.weapon = pk.kind;
          this.weaponTimer = 14;
          this.ctx.particles.emitText(pk.kind.toUpperCase() + "!", pk.x, pk.y - 12, "#FBBF24", 14);
        }
        this.ctx.audio?.playPowerUp?.();
        this.pickups.splice(i, 1);
      }
    }

    // 7. Shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.radius += 500 * dt;
      sw.alpha = Math.max(0, 1.0 - sw.radius / sw.maxRadius);
      if (sw.radius >= sw.maxRadius) this.shockwaves.splice(i, 1);
    }

    // 8. Wave Progression
    if (this.drones.length === 0 && !this.boss) {
      this.wave++;
      this.score += 2000 * this.wave;
      this.shieldTimer = 1.5;
      this.ctx.audio?.playVictory?.();
      this.ctx.particles.emitText(`WAVE ${this.wave}!`, 300, 350, "#00F0FF", 22);
      this.startWave(this.wave);
    }
  }

  private damagePlayer(): void {
    this.lives--;
    this.shieldTimer = 2.0;
    this.ctx.audio?.playExplosion?.();
    this.ctx.particles.emitBurst(this.playerPos.x, this.playerPos.y, 26, ["#D84654", "#FFB703", "#FFFFFF"], 90, 280);
    if (this.lives <= 0) {
      this.gameOver = true;
      this.ctx.audio?.playGameOver?.();
      this.ctx.session.endSession("lost");
    }
  }

  public handleInput(action: GameAction, isPressed: boolean): void {
    if (action === "RESTART" && isPressed) {
      this.reset();
      return;
    }
    if (this.isPaused || this.gameOver) {
      this.moveLeft = false;
      this.moveRight = false;
      this.moveUp = false;
      this.moveDown = false;
      this.isFiring = false;
      return;
    }

    if (action === "MOVE_LEFT") this.moveLeft = isPressed;
    if (action === "MOVE_RIGHT") this.moveRight = isPressed;
    if (action === "MOVE_UP") this.moveUp = isPressed;
    if (action === "MOVE_DOWN") this.moveDown = isPressed;
    if (action === "ACTION_PRIMARY") this.isFiring = isPressed;
    if ((action === "ACTION_SECONDARY" || action === "CONFIRM") && isPressed) {
      this.triggerEMP();
    }
    if (action === "ROTATE" && isPressed) {
      this.cycleWeapon();
    }
  }

  public pause(): void {
    this.isPaused = true;
    this.moveLeft = false;
    this.moveRight = false;
    this.moveUp = false;
    this.moveDown = false;
    this.isFiring = false;
  }

  public resume(): void { this.isPaused = false; }
  public destroy(): void { this.ctx.particles.clear(); }
  public getScore(): number { return this.score; }
  public getLevel(): number { return this.wave; }
  public getLives(): number { return this.lives; }

  public getTelemetry(): HudMetric[] {
    return [
      { label: "WAVE", value: this.wave, accent: "cyan" },
      { label: "WEAPON", value: this.weapon.toUpperCase(), accent: "yellow" },
      { label: "EMP", value: this.empCooldown <= 0 ? "READY" : `${this.empCooldown.toFixed(1)}s`, accent: this.empCooldown <= 0 ? "green" : "pink" },
    ];
  }

  private drawDreadnoughtBoss(pr: PixelRenderer, b: BossSpaceship): void {
    const col = b.isEnraged ? "#EF4444" : "#A855F7";
    pr.drawRect(b.x - 48, b.y - 18, 96, 36, "#1E1B4B", true);
    pr.drawRect(b.x - 48, b.y - 18, 96, 36, col, false);
    pr.drawRect(b.x - 24, b.y - 28, 48, 56, "#312E81", true);
    pr.drawCircle(b.x, b.y, 16, col, true);
    pr.drawCircle(b.x, b.y, 8, "#FACC15", true);
  }

  public render(renderer: Renderer): void {
    const pr = renderer as PixelRenderer;
    pr.clear("#040714");

    const w = renderer.getWidth();
    const h = renderer.getHeight();

    pr.save();
    if (this.screenShake > 0) {
      const sx = Math.sin(this.animTime * 90) * this.screenShake * 6;
      const sy = Math.cos(this.animTime * 75) * this.screenShake * 6;
      pr.translate(sx, sy);
    }

    pr.drawGrid(10, 12, 60, "rgba(0, 240, 255, 0.05)", 0, 0);
    const scanAngle = this.animTime * 1.5;
    pr.drawLine(300, 380, 300 + Math.cos(scanAngle) * 450, 380 + Math.sin(scanAngle) * 450, "rgba(0, 240, 255, 0.12)", 2);
    pr.drawRect(20, 60, w - 40, h - 80, "rgba(56, 189, 248, 0.2)", false);

    for (const sw of this.shockwaves) {
      pr.drawCircle(sw.x, sw.y, sw.radius, `rgba(0, 240, 255, ${sw.alpha})`, false);
    }

    for (const pk of this.pickups) {
      const col = pk.kind === "scatter" ? "#FBBF24" : pk.kind === "hyperbeam" ? "#E879F9" : "#00F0FF";
      pr.drawCircle(pk.x, pk.y, 11, col, false);
      pr.drawText(pk.kind[0].toUpperCase(), pk.x, pk.y + 4, { size: 11, color: col, align: "center", font: "monospace" });
    }

    for (const b of this.bullets) {
      if (b.isPlayer) {
        const velMag = Math.hypot(b.vx, b.vy);
        const dirX = velMag > 0 ? b.vx / velMag : 0;
        const dirY = velMag > 0 ? b.vy / velMag : 0;
        pr.drawLine(b.x - dirX * 14, b.y - dirY * 14, b.x, b.y, b.color, b.piercing ? 5 : 3);
        pr.drawCircle(b.x, b.y, 3, "#FFFFFF", true);
      } else {
        pr.drawCircle(b.x, b.y, b.size, b.color, true);
        pr.drawCircle(b.x, b.y, b.size * 0.5, "#FFFFFF", true);
      }
    }

    if (this.boss) {
      const b = this.boss;
      const hpPct = Math.max(0, b.health / b.maxHealth);
      this.drawDreadnoughtBoss(pr, b);
      const bhW = 260;
      const bhX = w / 2 - bhW / 2;
      const bhY = 66;
      pr.drawRect(bhX - 2, bhY - 2, bhW + 4, 12, "rgba(10, 14, 39, 0.95)", true);
      pr.drawRect(bhX, bhY, bhW * hpPct, 8, b.isEnraged ? "#EF4444" : "#F59E0B", true);
    }

    for (const d of this.drones) {
      drawPixelDrone(pr, d.pos.x, d.pos.y, d.angle, d.scale, this.animTime, false);
      if (d.maxHealth > 1) {
        const hbW = 22 * d.scale;
        pr.drawRect(d.pos.x - hbW / 2, d.pos.y - 18 * d.scale, (d.health / d.maxHealth) * hbW, 3, "#22C55E", true);
      }
    }

    if (this.shieldTimer > 0) {
      const shieldPulse = Math.sin(this.animTime * 14) * 3;
      pr.drawCircle(this.playerPos.x, this.playerPos.y, 26 + shieldPulse, "rgba(0, 240, 255, 0.25)", true);
      pr.drawCircle(this.playerPos.x, this.playerPos.y, 26 + shieldPulse, "#00F0FF", false);
    }
    drawPixelDrone(pr, this.playerPos.x, this.playerPos.y, this.playerAngle, 1.25, this.animTime, true);

    pr.drawCircle(this.aimPos.x, this.aimPos.y, 7, "rgba(0, 240, 255, 0.5)", false);
    pr.drawLine(this.aimPos.x - 10, this.aimPos.y, this.aimPos.x + 10, this.aimPos.y, "#00F0FF", 1);
    pr.drawLine(this.aimPos.x, this.aimPos.y - 10, this.aimPos.x, this.aimPos.y + 10, "#00F0FF", 1);

    this.ctx.particles.render(pr);
    pr.restore();

    if (this.warningTimer > 0 && Math.sin(this.animTime * 18) > 0) {
      pr.drawRect(0, 110, w, 32, "rgba(220, 38, 38, 0.85)", true);
      pr.drawText("WARNING: DREADNOUGHT FLAGSHIP DETECTED", w / 2, 126, { size: 11, color: "#FFFFFF", align: "center", font: "monospace" });
    }

    pr.drawRect(12, 12, w - 24, 42, "rgba(8, 14, 28, 0.94)", true);
    pr.drawRect(12, 12, w - 24, 42, "#38BDF8", false);
    pr.drawText(`SCORE: ${this.score}`, 24, 28, { size: 13, color: "#FFD84D", font: "monospace" });
    pr.drawText(`WAVE ${this.wave} • ${this.weapon.toUpperCase()}`, w / 2, 28, { size: 12, color: "#00F0FF", align: "center", font: "monospace" });
    pr.drawText(`LIVES: ${"♥ ".repeat(Math.max(0, this.lives))}`, w - 24, 28, { size: 13, color: "#D84654", align: "right", font: "monospace" });

    pr.drawRect(16, h - 26, w - 32, 18, "rgba(8, 14, 28, 0.9)", true);
    pr.drawText("[WASD: MOVE  •  MOUSE: AIM/FIRE  •  E/R-CLICK: EMP  •  Q: WEAPON  •  R: RESTART]", w / 2, h - 13, {
      size: 8.5, color: "#CBD5E1", align: "center", font: "monospace",
    });

    if (this.gameOver) {
      pr.drawRect(0, h / 2 - 48, w, 96, "rgba(8, 14, 28, 0.96)", true);
      pr.drawRect(0, h / 2 - 48, w, 96, "#D84654", false);
      pr.drawText("SWARM OVERWHELMED DEFENSES — MISSION FAILED", w / 2, h / 2 - 12, { size: 17, color: "#D84654", align: "center", font: "monospace" });
      pr.drawText("PRESS [R] TO RESTART SORTIE", w / 2, h / 2 + 18, { size: 12, color: "#CBD5E1", align: "center", font: "monospace" });
    }
  }
}
