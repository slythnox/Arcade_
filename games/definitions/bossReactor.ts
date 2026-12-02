import type { GameDefinition } from "../types";
export const bossReactorDefinition: GameDefinition = {
  id: "boss-reactor",
  slug: "boss-reactor",
  name: "Eigenvalue Mirror",
  platform: "arcade",
  genre: "puzzle",
  era: "1980s",
  year: 1987,
  tags: ["Linear Algebra", "Matrix", "Reflection", "Puzzle"],
  tagline: "Step across 2x2 rotation and reflection matrix pads that transform your directional controls.",
  description:
    "Spatial linear-algebra puzzle where stepping onto 2x2 matrix operator pads rotates or reflects your movement basis vectors toward the goal.",
  difficulty: "hard",
  players: "single",
  category: "arcade",
  subcategory: "puzzle",
  supportsDailySeed: true,
  estimatedPlayTime: "5-10 min",
  thumbnail: {
    src: "/assets/thumbnails/boss-reactor.png",
    alt: "Eigenvalue Mirror Arcade",
    width: 600,
    height: 700,
  },
  controls: {
    keyboard: [
      { key: "WASD / Arrows", description: "Step Using Transformed Basis Vector" },
      { key: "X", description: "Undo Last Step" },
      { key: "SPACE / Q", description: "Toggle Basis Vector Preview Arrows" },
      { key: "R", description: "Restart Chamber" },
    ],
    touch: "Tap adjacent cells or D-pad directions to step through matrix transformations.",
  },
  seo: {
    title: "Eigenvalue Mirror — 2x2 Matrix Spatial Puzzle",
    description: "Mind-bending linear algebra puzzle where matrix pads transform directional controls.",
    keywords: ["eigenvalue mirror", "linear algebra puzzle", "matrix game", "spatial puzzle"],
  },
  math: {
    title: "2x2 Basis Transformation Composition",
    summary: "\\vec{v}' = M_{\\text{current}} \\vec{u}_{\\text{input}}, \\quad M' = O_{\\text{tile}} \\cdot M.",
    concepts: [
      { name: "Basis Reflection & Rotation", description: "Stepping onto R90 or reflection tiles composes orthogonal basis transforms on input vectors." },
    ],
  },
  createGame: async () => {
    const { BossReactorGame } = await import("../bossReactor/BossReactorGame");
    return new BossReactorGame();
  },
};
