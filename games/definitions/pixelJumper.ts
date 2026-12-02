import type { GameDefinition } from "../types";
export const pixelJumperDefinition: GameDefinition = {
  id: "pixel-jumper",
  slug: "pixel-jumper",
  name: "Shadow Puppeteer",
  platform: "arcade",
  genre: "platformer",
  era: "2000s",
  year: 2009,
  tags: ["Optics", "Raycasting", "Shadows", "Platformer"],
  tagline: "Sculpt climbable solid shadow ramps across galleries by dragging your floating candle lantern behind pillars.",
  description:
    "Sculpt climbable solid shadow ramps across light-drenched galleries by dragging your floating candle lantern behind opaque pillars.",
  difficulty: "medium",
  players: "single",
  category: "arcade",
  subcategory: "platformer",
  supportsDailySeed: true,
  estimatedPlayTime: "5-10 min",
  thumbnail: {
    src: "/assets/thumbnails/pixel-jumper.png",
    alt: "Shadow Puppeteer Arcade",
    width: 600,
    height: 700,
  },
  controls: {
    keyboard: [
      { key: "← → / A D", description: "Walk Across Shadow Terrain" },
      { key: "W / ↑ / SPACE", description: "Leap Across Shadow Bridges" },
      { key: "Hold X / Q + Arrows", description: "Reposition Floating Lantern" },
      { key: "R", description: "Restart Chamber" },
    ],
    touch: "Drag anywhere on screen to position lantern and sculpt shadow ramps.",
  },
  seo: {
    title: "Shadow Puppeteer — Raycast Shadow Platformer",
    description: "Optics-based puzzle platformer where dynamic cast shadows behave as walkable solid terrain.",
    keywords: ["shadow puppeteer", "raycast shadows", "optics platformer", "canvas game"],
  },
  math: {
    title: "2D Raycast Shadow Projection & Point-in-Polygon",
    summary: "\\vec{P}_{\\text{far}} = \\vec{C} + d \\cdot \\frac{\\vec{C} - \\vec{L}}{\\|\\vec{C} - \\vec{L}\\|}.",
    concepts: [
      { name: "Shadow Terrain Solidification", description: "Cast shadow polygons double as walkable geometry and safe shelter from burning light." },
    ],
  },
  createGame: async () => {
    const { PixelJumperGame } = await import("../pixelJumper/PixelJumperGame");
    return new PixelJumperGame();
  },
};
