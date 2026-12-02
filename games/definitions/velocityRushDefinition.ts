import type { GameDefinition } from '../types';
export const velocityRushDefinition: GameDefinition = {
  id: "velocityRush",
  slug: "velocity-rush",
  name: "Chromatic Shift",
  platform: "nes",
  genre: "platformer",
  era: "1990s",
  year: 1991,
  tags: ["RGB", "Optics", "Phasing", "Platformer", "NES"],
  tagline: "Toggle Red, Green, and Blue spotlights so matching walls vanish while contrasting footholds hold.",
  description:
    "Optical RGB puzzle-platformer where toggling active ambient illumination causes color-matched walls and lasers to vanish from sight and collision.",
  difficulty: "medium",
  players: "single",
  category: "arcade",
  subcategory: "platformer",
  supportsDailySeed: true,
  estimatedPlayTime: "5-10 min",
  thumbnail: { src: "/games/velocityRush/thumb.png", alt: "Chromatic Shift" },
  controls: {
    keyboard: [
      { key: "LEFT / RIGHT / A / D", description: "Run Horizontally" },
      { key: "SPACE / UP / W", description: "Jump" },
      { key: "X / Q / ENTER", description: "Cycle Red / Green / Blue Spotlight" },
      { key: "R", description: "Restart Chamber" },
    ],
    touch: "Tap left/right to move, A to jump, B or screen click to shift R/G/B light.",
    gamepad: "Left stick to run, A button to jump, B button to shift light channel."
  },
  seo: {
    title: "Chromatic Shift — RGB Figure-Ground Platformer",
    description: "Puzzle platformer where objects matching the active RGB spotlight phase out of physics and sight.",
    keywords: ["chromatic shift", "color platformer", "rgb optics", "canvas platformer"]
  },
  math: {
    title: "Bitwise Color Channel Masking",
    summary: "\\text{solid}(o) \\iff \\text{color}(o) \\neq \\text{light}_{\\text{active}}.",
    concepts: [
      { name: "Figure-Ground Phasing", description: "Active illumination erases matching barriers while preserving contrasting footholds." },
    ]
  },
  createGame: async () => {
    const { VelocityRushGame } = await import("../velocityRush/VelocityRushGame");
    return new VelocityRushGame();
  }
};
