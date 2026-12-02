# ARCADE_ Cartridge Development & Testing Guide

This guide covers building, registering, styling, and testing a cartridge inside the `ARCADE_` platform.

---

## 1. Cartridge Contract (`GameInstance`)

Every cartridge resides in `games/<camelCaseName>/` and implements [`GameInstance`](../games/types.ts):

```typescript
import type { GameInstance } from "../types";
import type { GameContext } from "../../engine/GameContext";
import type { Renderer } from "../../engine/rendering/Renderer";
import type { GameAction } from "../../core/types/game";

export class ExampleGame implements GameInstance {
  private ctx!: GameContext;
  private score = 0;

  public init(ctx: GameContext): void {
    this.ctx = ctx;
    this.reset();
  }

  public reset(seed?: number): void {
    if (seed !== undefined) this.ctx.random.reset(seed);
    this.score = 0;
  }

  public update(deltaTime: number): void {
    // Fixed-timestep tick (deltaTime = 1/60s)
  }

  public render(renderer: Renderer): void {
    renderer.clear("#05080f");
  }

  public handleInput(action: GameAction, isPressed: boolean): void {
    if (!isPressed) return;
  }

  public pause(): void {}
  public resume(): void {}
  public destroy(): void {}
  public getScore(): number { return this.score; }
  public getLevel(): number { return 1; }
}
```

### Mandatory Cartridge Standards

1. **Deterministic PRNG:** Use `ctx.random` (`RandomSource`) rather than `Math.random()`.
2. **Managed Time & Transitions:** Use `ctx.timers` (`TimerManager`) and `ctx.tweens` (`TweenManager`) instead of raw `setTimeout` / `setInterval` so pause and `destroy()` clean everything cleanly.
3. **Normalized Input:** Handle discrete `GameAction` events via `handleInput`, continuous state via `ctx.input.isActionActive(...)` / `isActionHeldWithRepeat(...)`, and pointer coordinates via `ctx.input.getPointer()`. Never attach unmanaged `window`/`document` listeners.
4. **Session Completion:** Call `ctx.session.endSession("won" | "lost")` for match/level completion, and expose `getTelemetry()` (plus `getLives()` / `getLines()` where applicable).
5. **Lifecycle Isolation:** Reset all tier/multiplier/streak state inside `reset(seed)` and clear cached gradients or heavy buffers inside `destroy()`.
6. **Logical Canvas Coordinates:** Render to the `600x700` logical coordinate space provided by `renderer.getWidth()` / `renderer.getHeight()`, keeping allocations outside tight per-frame draw loops.

---

## 2. Metadata Definition & Registration

1. Create `games/definitions/<name>.ts` exporting a [`GameDefinition`](../games/types.ts) with unique `id` and `slug`, metadata (`name`, `platform`, `genre`, `year`, `tags`, `tagline`, `description`), `controls` (keyboard + touch instructions), `seo`, `math` concepts, and a lazy `createGame` loader:

   ```typescript
   createGame: async () => {
     const { ExampleGame } = await import("../exampleGame/ExampleGame");
     return new ExampleGame();
   },
   ```

2. Register the definition in [`games/registry.ts`](../games/registry.ts). All `/games/[slug]` SSG pages, sitemap entries, catalog search records, and related-game lookups derive directly from `gameRegistry`.
3. Add dedicated SVG pixel card artwork in [`GameIllustration.tsx`](../components/arcade/GameIllustration.tsx) (verified by `tests/games/registry.test.ts`).

---

## 3. Testing & Quality Assurance

ARCADE_ validates every cartridge headlessly in Node via Vitest (`vitest.config.ts`):

- **Per-Cartridge Tests (`tests/games/*.test.ts`):** Every registered game has dedicated logic, progression, win/loss, and reset tests using `createMockContext(seed)` from [`mockContext.ts`](../tests/helpers/mockContext.ts).
- **Smoke Suites (`tests/smoke/`):**
  - `allGames.smoke.test.ts`: Instantiates, ticks 60 frames, renders, pauses/resumes, resets, and destroys all 60 cartridges.
  - `gameInputs.smoke.test.ts`: Exercises every `GameAction` across all 60 cartridges.
  - `physicsSafety.smoke.test.ts`: Steps physics-heavy cartridges over 300 ticks asserting finite state.
- **Engine & Cross-Game Suites (`tests/engine/`, `tests/integration/platformPhase5.test.ts`, `tests/unit/`):** Verify fixed-timestep determinism, audio voice eviction, input release, 60-cartridge hot-swap isolation, daily-seed replay parity, `localStorage` persistence, and heavy-frame performance budgets.

```bash
npm run typecheck
npm run lint
npm test
```
