import type { GameDefinition } from "../types";
export const spaceDefenderDefinition: GameDefinition = {
  id: "space-defender",
  slug: "space-defender",
  name: "Harmonic Lock",
  platform: "arcade",
  genre: "puzzle",
  era: "1980s",
  year: 1986,
  tags: ["Fourier", "Waveform", "Audio Synth", "Puzzle"],
  tagline: "Tune multi-channel harmonic frequencies and phase offsets via oscilloscope interference to unlock encrypted vaults.",
  description:
    "Tune multi-channel Fourier frequencies and phases via live Web Audio resonance and oscilloscope interference to unlock encrypted vaults.",
  difficulty: "medium",
  players: "single",
  category: "arcade",
  subcategory: "puzzle",
  supportsDailySeed: true,
  estimatedPlayTime: "5-10 min",
  thumbnail: {
    src: "/assets/thumbnails/space-defender.png",
    alt: "Harmonic Lock Arcade",
    width: 600,
    height: 700,
  },
  controls: {
    keyboard: [
      { key: "↑ ↓ / W S", description: "Select Harmonic Channel" },
      { key: "← → / A D", description: "Tune Frequency Ratio (1x–6x)" },
      { key: "Q / X", description: "Shift Phase Offset (90°)" },
      { key: "SPACE / ENTER", description: "Fire Resonance Unlock Pulse" },
      { key: "R", description: "Restart" },
    ],
    touch: "Tap harmonic channel rows to tune frequency or phase, then tap FIRE RESONANCE.",
  },
  seo: {
    title: "Harmonic Lock — Fourier Wave Interference Puzzle",
    description: "Synthesize and phase-align multi-harmonic waveforms using live acoustics and real-time oscilloscope math.",
    keywords: ["harmonic lock", "fourier puzzle", "wave interference", "synth puzzle"],
  },
  math: {
    title: "Fourier Superposition & Phase Cancellation",
    summary: "y(t) = \\frac{1}{N} \\sum_{k=1}^{N} A_k \\sin(2\\pi f_k t + \\phi_k).",
    concepts: [
      { name: "Constructive Locking", description: "Minimize root-mean-square residual error between composite signal and encrypted lock wave." },
      { name: "Phase Orthogonal Steps", description: "Shifting phase by 90° or 180° flips crests into destructive nodes." },
    ],
  },
  createGame: async () => {
    const { SpaceDefenderGame } = await import("../spaceDefender/SpaceDefenderGame");
    return new SpaceDefenderGame();
  },
};
