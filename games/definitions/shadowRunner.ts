import type { GameDefinition } from "../types";
export const shadowRunnerDefinition: GameDefinition = {
  id: "shadow-runner",
  slug: "shadow-runner",
  name: "Shadow Runner",
  platform: "arcade",
  genre: "action",
  era: "1990s",
  year: 1998,
  tags: ["Stealth", "Tactical Infiltration", "Action", "Line of Sight"],
  tagline: "Sneak through enemy military compounds using crate cover, distractions, and CQC takedowns.",
  description:
    "Tactical top-down stealth infiltration operative. Hug crate cover to break guard vision cones, manage footstep noise ripples, capture encrypted intel terminals, and execute silent CQC takedowns.",
  difficulty: "hard",
  players: "single",
  category: "arcade",
  subcategory: "platformer",
  controlScheme: "dpad-action",
  supportsDailySeed: true,
  estimatedPlayTime: "4-10 min",
  thumbnail: {
    src: "/assets/thumbnails/shadow-runner.png",
    alt: "Shadow Runner Arcade",
    width: 600,
    height: 700,
  },
  controls: {
    keyboard: [
      { key: "WASD / Arrow Keys", description: "Stealth Operative Movement" },
      { key: "SPACE / Left-Click", description: "CQC Silent Takedown / Wall Knock Distraction" },
      { key: "SHIFT / X", description: "Hold to Crouch / Silent Sneak" },
      { key: "P", description: "Pause / Resume" },
      { key: "R", description: "Restart Mission" },
    ],
    touch: "Move between crate cover silently, tap Action near guards for CQC takedown.",
  },
  seo: {
    title: "Shadow Runner — Tactical Top-Down Stealth Infiltration",
    description: "Infiltrate procedural military compounds using cover, noise management, and line-of-sight stealth.",
    keywords: ["shadow runner", "stealth game", "tactical infiltration", "raycast vision"],
  },
  math: {
    title: "Raycast Line-of-Sight & Acoustic Ripples",
    summary: "\\text{Detected} \\iff |\\text{atan2}(\\Delta y, \\Delta x) - \\theta_{\\text{guard}}| < \\frac{\\text{FOV}}{2} \\land \\text{LOS}(G, P).",
    concepts: [
      { name: "Clipped Vision Cones", description: "14-ray obstacle intersection clipping defines physical shadow safe zones." },
      { name: "Sound Wave Alert Radius", description: "Uncrouched footsteps and decoys trigger guard investigation within radius R." },
    ],
  },
  createGame: async () => {
    const { ShadowRunnerGame } = await import("../shadowRunner/ShadowRunnerGame");
    return new ShadowRunnerGame();
  },
};
