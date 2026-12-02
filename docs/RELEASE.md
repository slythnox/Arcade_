# ARCADE_ Configuration, Performance & Release Guide

---

## 1. Prerequisites & Configuration

- **Node.js:** `20.x` recommended (`npm ci` installs locked dependencies from `package-lock.json`).
- **TypeScript (`tsconfig.json`):** `strict: true`, `moduleResolution: "bundler"`, `noEmit: true`, `@/*` path alias, excluding `e2e/` and build artifacts.
- **Next.js (`next.config.mjs`):** `reactStrictMode: true`, `poweredByHeader: false`, optional bundle inspection via `@next/bundle-analyzer` (`npm run analyze`).
- **Environment (`.env.example`):** Completely client-side runtime; zero backend secrets or database keys are required. Optional `NEXT_PUBLIC_SITE_URL` configures canonical OpenGraph/sitemap URLs.

---

## 2. Build & Verification Commands

Run the full release checklist before tagging a release:

```bash
npm ci
npm run typecheck   # Strict TypeScript compilation check
npm run lint        # ESLint (.ts, .tsx) check
npm test            # Vitest unit, cartridge, smoke & integration suites
npm run build       # Next.js 16 production build & SSG for all 60 /games/[slug] routes
npm run e2e         # Playwright browser verification (20 tests incl. visual baselines)
npm run start       # Serve production build locally on http://localhost:3000
```

### Static Generation & Code Splitting

During `npm run build`, `generateStaticParams()` pre-renders all 60 `/games/[slug]` cartridge pages plus `/case-studies/[slug]` and marketing routes. Cartridge implementations load asynchronously via dynamic `import()` so navigating to a cartridge downloads only that game's chunk.

---

## 3. Hosting & Deployment

- **Zero Server Requirements:** All simulation runs in HTML5 Canvas 2D and Web Audio API with client-side `localStorage` under `arcade:v1:*`. Any static-capable Next.js host (Vercel, Docker/Node 20 Alpine, Railway, Cloud Run) serves the production build without backend APIs.
- **SEO (`app/sitemap.ts`, `app/robots.ts`, `lib/seo/`):** Generates canonical metadata, JSON-LD `VideoGame` structured data, and dynamic `sitemap.xml` directly from `gameRegistry`.

---

## 4. Known Technical Constraints

- **Client-Side Trust Model:** High scores, daily bests, and saved replays live locally in `localStorage`; there are no server-verified global leaderboards.
- **Canvas Accessibility:** Surrounding shell controls, overlays, keyboard bindings, search, and game specifications use semantic HTML and ARIA attributes, whereas the real-time Canvas 2D framebuffer is visual/audio output.
- **Browser Autoplay Policy:** Web Audio initializes on the first user gesture (keypress, click, or tap). Background tabs pause `requestAnimationFrame` execution naturally.
- **Performance Discipline:** Hot simulation loops should reuse typed arrays, cache static `CanvasGradient` objects, and stay within `ParticleSystem` (`320` particles / `32` floating texts) and `ObjectPool` budgets.
