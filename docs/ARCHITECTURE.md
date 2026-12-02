# ARCADE_ System Architecture

**ARCADE_** separates the Next.js application UI cleanly from a standalone, framework-agnostic TypeScript Canvas 2D and Web Audio engine.

---

## 1. Architectural Layers & Dependency Direction

Dependencies flow strictly downward:

```text
Next.js App Router (app/)
        │
        ▼
  React UI & GameShell (components/)
        │
        ▼
   GameEngine Runtime (engine/) ──► Web Audio / Canvas 2D / DOM Input
        │
        ├── GameLoop       (60Hz fixed-timestep accumulator, MAX_FRAME_DELTA = 0.25s)
        ├── GameSession    (lifecycle state, score/level/lines/lives metrics, replay buffer)
        ├── InputManager   (keyboard, pointer, touch triggers, Gamepad polling)
        ├── Renderer       (CanvasRenderer & PixelRenderer with integer quantization & DPR)
        ├── AudioManager   (Web Audio API oscillator/noise/FM synth, 20-voice compressor mix)
        ├── ParticleSystem (bounded burst particles [<= 320] and floating text [<= 32])
        ├── Camera2D       (viewport transform, damped follow, screen shake)
        ├── TimerManager   (deterministic tick-driven timers)
        └── TweenManager   (deterministic easing tweens)
        │
        ▼
  Game Cartridges (games/{name}/ + games/definitions/ + games/registry.ts)
        │
        ▼
  Shared Math & Algorithms (core/) + Client Persistence & Search (lib/)
```

### Layer Boundaries

- **`app/`**: App Router routes (`/`, `/games`, `/games/[slug]`, `/case-studies`, `/about`, `/faq`, `/privacy`, `/terms`), static parameter generation (`generateStaticParams`), and SEO/JSON-LD metadata. Never instantiates engine internals directly.
- **`components/`**: Presentation UI (`ArcadeHero`, `GameGrid`, `GameCard`, `GameIllustration`, layout shell) and [`GameShell.tsx`](../components/game/GameShell.tsx), which hosts the `<canvas>`, responsive 6:7 DPR stage sizing, virtual touch D-pad/radial controls, daily seed URL/toggle handling, replay playback controls, and CRT/mute toggles.
- **`engine/`**: Pure TypeScript runtime with zero React or Next.js imports. All subsystems reset cleanly on [`GameEngine.loadGame()`](../engine/GameEngine.ts) and [`GameEngine.destroy()`](../engine/GameEngine.ts).
- **`games/`**: 60 self-contained cartridges registered in [`games/registry.ts`](../games/registry.ts). Cartridges receive shared services solely through [`GameContext`](../engine/GameContext.ts) and avoid raw `Math.random()` or unmanaged DOM/timer globals.
- **`core/`**: Zero-dependency math primitives (`Vector2`, `AABB`, `Matrix2`, `RandomSource` Mulberry32 PRNG, `ValueNoise`, `ObjectPool`), pathfinding/spatial algorithms (`aStar`, `bfs`, `floodFill`, `spatialHash`, `minimax`, `levenshtein`, `cellularAutomata`, `weightedSearch`), constants, and types.
- **`lib/`**: Client-side weighted multi-attribute fuzzy search (`lib/search/`), versioned `localStorage` persistence under the `arcade:v1:` namespace (`lib/storage/`), metadata helpers (`lib/seo/`), and local event dispatch (`lib/analytics/tracker.ts`).

---

## 2. Core Engine Decisions (Consolidated ADRs)

- **Custom TypeScript Engine (ADR-001):** Built directly on browser Web APIs with zero runtime game-framework dependencies (no Phaser, PixiJS, Unity, or ECS overhead), keeping bundles compact and execution deterministic.
- **Fixed-Timestep Accumulator (ADR-002):** [`GameLoop.ts`](../engine/GameLoop.ts) steps simulation at fixed `1 / 60` s increments regardless of display refresh rate (`60Hz`–`240Hz+`), clamping raw frame deltas at `0.25` s to prevent spiral-of-death stalls.
- **HTML5 Canvas 2D Rendering (ADR-003):** [`CanvasRenderer`](../engine/rendering/CanvasRenderer.ts) and [`PixelRenderer`](../engine/rendering/PixelRenderer.ts) handle DPR scaling, pixel snapping, bevel blocks, and batched state without React reconciliation in the simulation loop.
- **Typed Static Registry (ADR-004):** [`games/registry.ts`](../games/registry.ts) is the single source of truth for all 60 active cartridges, pairing compile-time metadata validation with dynamic `import()` code splitting.
- **Seeded Determinism & Replays (ADR-005):** Gameplay randomness flows through [`RandomSource`](../core/math/random.ts) (`Mulberry32`). [`GameSession`](../engine/GameSession.ts) records timestamped `(tick, action, isPressed)` events for bit-exact [`GameEngine.runReplay()`](../engine/GameEngine.ts) reproduction and deterministic `?mode=daily` seeds via `seedFromDateString`.

---

## 3. Input, Procedural Audio, Search & Storage

### Input & Control System
[`InputManager.ts`](../engine/input/InputManager.ts) normalizes keyboard bindings (Arrows/WASD, Space/`Z`/`J` primary, `X`/`K`/Shift secondary, `C`/`L` rotate, `P` pause, `R` restart), canvas pointer coordinates mapped to `600x700` logical space, virtual touch buttons, and Gamepad API inputs. `GameEngine.pause()` and `loadGame()` release active held actions so inputs never bleed across pause menus or cartridge swaps.

### Procedural Audio Synthesis
[`AudioManager.ts`](../engine/audio/AudioManager.ts) synthesizes 8-bit tones, noise bursts, and FM modulation live via Web Audio oscillators routed through a `DynamicsCompressorNode` (`MAX_VOICES = 20`), with FM modulator tracking (`auxVoices`) for clean teardown and per-preset cooldown coalescing.

### Search & Local Persistence
- **Search (`lib/search/searchGames.ts`):** Client-side weighted scoring across name, platform, genre, description, tags, and release year with Levenshtein fuzzy tolerance.
- **Storage (`lib/storage/`):** Pure client-side persistence under `arcade:v1:progress` and `arcade:v1:settings`, tracking per-game high scores, daily challenge bests, last recorded replay, wins, play counts, mute state, volume, and CRT preferences.

---

## 4. Repository Directory Layout

```text
ARCADE_/
├── app/                   # Next.js 16 App Router pages, SSG routes & metadata
├── components/            # Arcade UI shell, GameShell & visual components
├── core/                  # Pure math primitives, algorithms, constants & types
├── data/                  # Static content (caseStudies, categories, faq)
├── docs/                  # Consolidated project & release documentation
├── e2e/                   # Playwright end-to-end & visual regression specs
├── engine/                # Framework-agnostic 60Hz Canvas 2D & Web Audio engine
├── games/                 # 60 independent cartridges, 60 definitions & registry.ts
├── lib/                   # Client-side search, storage, SEO & event tracking
├── public/assets/         # Runtime spritesheet/image assets (raySector)
├── styles/                # Design tokens, animations & global stylesheet
└── tests/                 # Vitest engine, unit, per-game, smoke & integration tests
```
