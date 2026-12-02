/** ARCADE_ E2E Suite */
import { test, expect } from "@playwright/test";

test.describe("Homepage — arcade shell", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("loads with all 60 game cards visible", async ({ page }) => {
    // Hero headline
    await expect(page.locator("h1")).toBeVisible();

    // All 60 registered game cards render
    const cards = page.locator("[data-testid='game-card']");
    await expect(cards.first()).toBeVisible({ timeout: 5000 });
    const count = await cards.count();
    expect(count).toBe(60);
  });

  test("search filters game cards live", async ({ page }) => {
    const input = page.locator("input[type='text']");
    await expect(input).toBeVisible();

    const initialCards = await page.locator("[data-testid='game-card']").count();
    expect(initialCards).toBe(60);

    await input.fill("tetris");
    await page.waitForTimeout(300); // debounce

    const filteredCards = await page.locator("[data-testid='game-card']").count();
    expect(filteredCards).toBeLessThan(initialCards);
    expect(filteredCards).toBeGreaterThanOrEqual(1);

    // Tetris card should appear in results
    await expect(page.locator("[data-testid='game-card']").first()).toContainText(/tetris/i);
  });

  test("clears search to restore full grid", async ({ page }) => {
    const input = page.locator("input[type='text']");
    await input.fill("tetris");
    await page.waitForTimeout(300);

    await input.fill("");
    await page.waitForTimeout(300);

    const cards = await page.locator("[data-testid='game-card']").count();
    expect(cards).toBe(60);
  });

  test("clicking START! on a game card navigates to /games/[slug]", async ({ page }) => {
    const firstCardStart = page.locator("[data-testid='game-card']").first().locator("a.start-game-btn");
    await expect(firstCardStart).toBeVisible();
    await firstCardStart.click();
    await expect(page).toHaveURL(/\/games\/.+/);
  });

  test("desktop homepage visual baseline (1280x720)", async ({ page }) => {
    await page.addInitScript(() => {
      let s = 1337;
      Math.random = () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
      };
    });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/", { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator("[data-testid='game-card']").first()).toBeVisible({ timeout: 5000 });
    await expect(page).toHaveScreenshot("homepage-desktop.png", {
      animations: "disabled",
      maxDiffPixelRatio: 0.02,
    });
  });

  test("mobile homepage visual baseline (390x844)", async ({ page }) => {
    await page.addInitScript(() => {
      let s = 1337;
      Math.random = () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
      };
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator("[data-testid='game-card']").first()).toBeVisible({ timeout: 5000 });
    await expect(page).toHaveScreenshot("homepage-mobile.png", {
      animations: "disabled",
      maxDiffPixelRatio: 0.02,
    });
  });
});
