import { describe, it, expect } from "vitest";
import { LEVEL_CONFIGS, NewtonsBoxGame } from "@/games/newtonsBox/NewtonsBoxGame";
import { createMockContext } from "../helpers/mockContext";

function isFrictionlessPuzzleSolvable(cfg: (typeof LEVEL_CONFIGS)[number]): boolean {
  const size = 8;
  const walls = Array.from({ length: size }, () => Array(size).fill(false));
  for (let i = 0; i < size; i++) {
    walls[0][i] = walls[size - 1][i] = walls[i][0] = walls[i][size - 1] = true;
  }
  for (const [r, c] of cfg.walls) walls[r][c] = true;

  const serialize = (p: { col: number; row: number }, boxes: { col: number; row: number }[]) => {
    const bKey = boxes
      .map((b) => `${b.col},${b.row}`)
      .sort()
      .join(";");
    return `${p.col},${p.row}|${bKey}`;
  };

  const isSolved = (boxes: { col: number; row: number }[]) =>
    cfg.goals.every((g) => boxes.some((b) => b.col === g.col && b.row === g.row));

  const startBoxes = cfg.boxes.map((b) => ({ ...b }));
  const queue = [{ p: { ...cfg.start }, boxes: startBoxes }];
  const visited = new Set<string>([serialize(cfg.start, startBoxes)]);
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (queue.length > 0 && visited.size < 40000) {
    const cur = queue.shift()!;
    if (isSolved(cur.boxes)) return true;

    for (const [dc, dr] of dirs) {
      const nc = cur.p.col + dc;
      const nr = cur.p.row + dr;
      if (walls[nr][nc]) continue;

      const nextBoxes = cur.boxes.map((b) => ({ ...b }));
      const boxIdx = nextBoxes.findIndex((b) => b.col === nc && b.row === nr);
      if (boxIdx !== -1) {
        let bc = nc;
        let br = nr;
        while (!walls[br + dr][bc + dc] && !nextBoxes.some((b) => b.col === bc + dc && b.row === br + dr)) {
          bc += dc;
          br += dr;
        }
        if (bc === nc && br === nr) continue;
        nextBoxes[boxIdx] = { col: bc, row: br };
      }

      const nextP = { col: nc, row: nr };
      const key = serialize(nextP, nextBoxes);
      if (!visited.has(key)) {
        visited.add(key);
        queue.push({ p: nextP, boxes: nextBoxes });
      }
    }
  }
  return false;
}

describe("Newton's Box — Frictionless Ice Puzzle Solvability & Campaign Completion", () => {
  it("verifies via BFS that all 5 configured levels are mathematically solvable", () => {
    for (let i = 0; i < LEVEL_CONFIGS.length; i++) {
      expect(isFrictionlessPuzzleSolvable(LEVEL_CONFIGS[i]), `Level ${i + 1} solvability`).toBe(true);
    }
  });

  it("advances levels deterministically and calls endSession('won') after final level", () => {
    const ctx = createMockContext(88);
    const game = new NewtonsBoxGame();
    game.init(ctx);

    (game as any).level = LEVEL_CONFIGS.length;
    (game as any).loadLevel(LEVEL_CONFIGS.length);
    (game as any).boxes = LEVEL_CONFIGS[LEVEL_CONFIGS.length - 1].goals.map((g) => ({ ...g }));
    (game as any).checkWin();

    expect((game as any).isCampaignWon).toBe(true);
    expect(ctx.session.endSession).toHaveBeenCalledWith("won");
  });
});
