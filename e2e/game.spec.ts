/** ARCADE_ E2E Game Spec */
import { test, expect } from "@playwright/test";

test.describe("Game page — /games/[slug]", () => {
  test("Tetris page loads with a visible stage canvas", async ({ page }) => {
    const response = await page.goto("/games/tetris");
    expect(response?.status()).toBe(200);

    // Stage canvas inside <main> must appear within 10s (game loads dynamically)
    const canvas = page.locator("main canvas");
    await expect(canvas).toBeVisible({ timeout: 10000 });

    // The canvas should have non-zero dimensions
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThan(0);
    expect(box!.height).toBeGreaterThan(0);
  });

  test("Tetris page shows game metadata (name in page)", async ({ page }) => {
    await page.goto("/games/tetris");
    await expect(page).toHaveTitle(/tetris/i);
  });

  test("Pause button is present and toggles Pause/Resume", async ({ page }) => {
    await page.goto("/games/tetris");
    const canvas = page.locator("main canvas");
    await expect(canvas).toBeVisible({ timeout: 10000 });

    const pauseBtn = page.locator("button[aria-label='Pause']");
    await expect(pauseBtn).toBeVisible();
    await pauseBtn.click();

    const resumeBtn = page.locator("button[aria-label='Resume']");
    await expect(resumeBtn).toBeVisible();
    await resumeBtn.click();

    await expect(pauseBtn).toBeVisible();
    await expect(canvas).toBeVisible();
  });

  test("Snake page loads with stage canvas", async ({ page }) => {
    const response = await page.goto("/games/snake");
    expect(response?.status()).toBe(200);
    await expect(page.locator("main canvas")).toBeVisible({ timeout: 10000 });
  });

  test("Maze Chaser page loads with stage canvas", async ({ page }) => {
    const response = await page.goto("/games/maze-chaser");
    expect(response?.status()).toBe(200);
    await expect(page.locator("main canvas")).toBeVisible({ timeout: 10000 });
  });

  test("Ray Sector page loads with stage canvas", async ({ page }) => {
    const response = await page.goto("/games/ray-sector");
    expect(response?.status()).toBe(200);
    await expect(page.locator("main canvas")).toBeVisible({ timeout: 10000 });
  });

  test("Bullet Garden page loads with stage canvas", async ({ page }) => {
    const response = await page.goto("/games/bullet-garden");
    expect(response?.status()).toBe(200);
    await expect(page.locator("main canvas")).toBeVisible({ timeout: 10000 });
  });

  test("Inferno Strike page loads with stage canvas", async ({ page }) => {
    const response = await page.goto("/games/fire-spread");
    expect(response?.status()).toBe(200);
    await expect(page.locator("main canvas")).toBeVisible({ timeout: 10000 });
  });

  test("Invalid slug shows 404 page and no stage canvas", async ({ page }) => {
    const response = await page.goto("/games/this-game-does-not-exist-xyzqwerty");
    const is404 =
      response?.status() === 404 ||
      (await page.locator("text=/404|not found/i").isVisible().catch(() => false));
    expect(is404).toBe(true);
    await expect(page.locator("main canvas")).toHaveCount(0);
  });

  test("Game page has proper meta title", async ({ page }) => {
    await page.goto("/games/tetris");
    const title = await page.title();
    expect(title.toLowerCase()).toContain("tetris");
  });

  test("Keyboard input does not crash the game (Tetris)", async ({ page }) => {
    await page.goto("/games/tetris");
    const canvas = page.locator("main canvas");
    await expect(canvas).toBeVisible({ timeout: 10000 });

    // Send a burst of keyboard inputs
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Space");

    await page.waitForTimeout(500);

    // Canvas must still be visible — no crash
    await expect(canvas).toBeVisible();
  });

  test("preserves 6:7 stage aspect ratio on desktop and mobile viewports", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/games/pong");
    const canvas = page.locator("main canvas");
    await expect(canvas).toBeVisible({ timeout: 10000 });

    const desktopBox = await canvas.boundingBox();
    expect(desktopBox).not.toBeNull();
    expect(desktopBox!.width / desktopBox!.height).toBeCloseTo(600 / 700, 1);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(150);
    const mobileBox = await canvas.boundingBox();
    expect(mobileBox).not.toBeNull();
    expect(mobileBox!.width / mobileBox!.height).toBeCloseTo(600 / 700, 1);
  });

  test("CRT scanlines and audio mute settings persist in localStorage across reload", async ({ page }) => {
    await page.goto("/games/tetris");
    await expect(page.locator("main canvas")).toBeVisible({ timeout: 10000 });

    // Initially off
    await expect(page.locator("[data-testid='crt-scanlines']")).toHaveCount(0);

    // Toggle CRT scanlines ON
    const crtBtn = page.locator("button[aria-label='Toggle CRT Scanlines']");
    await crtBtn.click();
    await expect(page.locator("[data-testid='crt-scanlines']")).toHaveCount(1);

    // Toggle Mute ON
    const muteBtn = page.locator("button[aria-label='Toggle Audio']");
    await muteBtn.click();

    // Verify both persist across reload
    await page.reload();
    await expect(page.locator("main canvas")).toBeVisible({ timeout: 10000 });
    await expect(page.locator("[data-testid='crt-scanlines']")).toHaveCount(1);

    const savedSettings = await page.evaluate(() => {
      const raw = window.localStorage.getItem("arcade:v1:settings");
      return raw ? JSON.parse(raw) : null;
    });
    expect(savedSettings).toBeTruthy();
    expect(savedSettings.crtEnabled).toBe(true);
    expect(savedSettings.soundEnabled).toBe(false);
  });

  test("Daily Seed toggle sets deterministic daily seed and Touch Pad + Replay controls respond cleanly", async ({ page }) => {
    await page.goto("/games/tetris");
    await expect(page.locator("main canvas")).toBeVisible({ timeout: 10000 });

    const seedLabel = page.locator("[data-testid='active-seed-label']");
    await expect(seedLabel).toBeVisible();

    const dailyBtn = page.locator("button[aria-label='Toggle Daily Seed']");
    await dailyBtn.click();
    await expect(dailyBtn).toHaveAttribute("aria-pressed", "true");
    const dailySeedText = await seedLabel.textContent();

    // Navigating with ?mode=daily yields the exact same deterministic seed
    await page.goto("/games/tetris?mode=daily");
    await expect(page.locator("main canvas")).toBeVisible({ timeout: 10000 });
    await expect(seedLabel).toHaveText(dailySeedText!);

    // Wait until cartridge is loaded & running before sending input for live replay
    const replayBtn = page.locator("button[aria-label='Watch Replay']");
    await expect(replayBtn).toBeEnabled({ timeout: 10000 });
    await page.keyboard.press("ArrowLeft");
    await page.waitForTimeout(600);
    await replayBtn.click();
    await expect(page.locator("[data-testid='replay-active-badge']")).toBeVisible();
    await page.locator("button[aria-label='Stop Replay']").click();
    await expect(page.locator("[data-testid='replay-active-badge']")).toHaveCount(0);

    // Toggle on-screen Touch Pad on desktop viewport cleanly
    const touchToggle = page.locator("button[aria-label='Toggle Touch Controls']");
    await touchToggle.click();
    await expect(page.locator("button[aria-label='Action A']")).toBeVisible();
  });
});
