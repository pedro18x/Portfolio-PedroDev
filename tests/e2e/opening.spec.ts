import { expect, test } from "@playwright/test";
import { dragSeam, flickSeam, loadSealed, phase } from "./helpers";

test.describe("opening the pack", () => {
  test.skip(({ isMobile }) => !!isMobile, "desktop project only");

  test("a short drag settles back sealed", async ({ page }) => {
    await loadSealed(page);
    const invite = page.getByRole("button", { name: "Open the pack" });
    await page.mouse.move(720, 450);
    await expect(page.locator("canvas")).toHaveCSS("cursor", "grab");
    // Stay over the body past the old text swap, then move onto the seal.
    await page.waitForTimeout(200);
    await expect(invite).toHaveText("Drag the seal or click to open.");
    await dragSeam(page, 72, 6);
    await expect(page.locator('main[data-phase="tearing"]')).toBeVisible();
    await expect(invite).toHaveText("Drag the seal or click to open.");
    await page.mouse.up();
    await expect(page.locator('main[data-phase="sealed"]')).toBeVisible();
    await expect(invite).toBeVisible();
  });

  test("a drag along the seam opens exactly once and lands in the hand", async ({ page }) => {
    await loadSealed(page);
    await dragSeam(page, 360, 14, -10);
    await page.mouse.up();
    await expect(page.locator('main[data-phase="opening"]')).toBeVisible();
    await expect(page.getByRole("button", { name: "View as a list" })).toHaveCount(0);
    // A second release or tap during the opening must not restart it.
    await page.mouse.click(720, 450);
    await expect(page.locator('main[data-phase="hand"]')).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("button", { name: "Put the pack away" })).toBeVisible();
    await expect(page.getByText("Five cards ready")).toBeAttached();
  });

  test("a diagonal drag still tears (vertical movement only lifts the hand)", async ({ page }) => {
    await loadSealed(page);
    await dragSeam(page, 364, 14, 150);
    await page.mouse.up();
    await expect(page.locator('main[data-phase="hand"]')).toBeVisible({ timeout: 15000 });
  });

  test("a quick flick commits by velocity", async ({ page }) => {
    await loadSealed(page);
    await flickSeam(page, 200, 5);
    await expect(page.locator('main[data-phase="opening"]')).toBeVisible();
    await expect(page.locator('main[data-phase="hand"]')).toBeVisible({ timeout: 15000 });
  });

  test("tap, button and keyboard run the same choreography", async ({ page }) => {
    await loadSealed(page);
    await page.mouse.click(720, 450);
    await expect(page.locator('main[data-phase="opening"]')).toBeVisible();
    await expect(page.locator('main[data-phase="hand"]')).toBeVisible({ timeout: 15000 });
    await page.getByRole("button", { name: "Put the pack away" }).click();
    await expect(page.locator('main[data-phase="sealed"]')).toBeVisible();
    await expect(page.getByRole("button", { name: "View as a list" })).toHaveCount(0);
    // The pressed control goes with the hand, so its focus moves to this one.
    await expect(page.getByRole("button", { name: "Open the pack" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator('main[data-phase="hand"]')).toBeVisible({ timeout: 15000 });
  });

  test("replay resets the pack and it opens again", async ({ browser }) => {
    // The replay path is what this checks (the sealed case's reset, then a
    // second opening); the ceremony itself is covered above. Under reduced
    // motion each opening is one short cut, so two of them stay well inside
    // the budget even when the suite's other workers load the machine.
    const context = await browser.newContext({
      reducedMotion: "reduce",
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    await loadSealed(page);
    await page.waitForTimeout(4000);
    for (let i = 0; i < 2; i++) {
      await page.mouse.click(720, 450);
      await expect(page.locator('main[data-phase="hand"]')).toBeVisible({ timeout: 20000 });
      await page.getByRole("button", { name: "Put the pack away" }).click();
      await expect(page.locator('main[data-phase="sealed"]')).toBeVisible();
      await page.waitForTimeout(150);
    }
    expect(await phase(page)).toBe("sealed");
    await context.close();
  });

  test("reduced motion opens in one short cut", async ({ browser }) => {
    const context = await browser.newContext({
      reducedMotion: "reduce",
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    await loadSealed(page);
    // The full ceremony takes about 3.5 s on a GPU and 7 to 8 s under the
    // software renderer these tests use; a reduced-motion cut is one 200 ms
    // tween. Under that renderer its few frames are stretched by the card
    // textures still drawing after the sealed state, so the textures get a
    // moment first and the budget is generous but still well inside the
    // ceremony's time.
    await page.waitForTimeout(4000);
    await page.mouse.click(720, 450);
    await expect(page.locator('main[data-phase="opening"]')).toBeVisible({ timeout: 15000 });
    const t0 = Date.now();
    await expect(page.locator('main[data-phase="hand"]')).toBeVisible({ timeout: 5000 });
    expect(Date.now() - t0).toBeLessThan(5000);
    await context.close();
  });
});

test("the unheld deal draws on consecutive refreshes", async ({ page }) => {
  await loadSealed(page);
  await expect(page.locator('main[data-textures="ready"]')).toBeVisible();
  await page.getByRole("button", { name: "Open the pack" }).click();
  await expect(page.locator('main[data-phase="opening"]')).toBeVisible();
  // Count refreshes that reach the canvas, independent of the device's frame
  // rate. A healthy RAF clock alone can hide a draw on every other tick.
  const coverage = await page.evaluate(async () => {
    const main = document.querySelector("main")!;
    const gl = WebGL2RenderingContext.prototype;
    const draw = gl.drawElements;
    let painted = false;
    let draws = 0;
    let frames = 0;
    gl.drawElements = function (...args) {
      painted = true;
      draw.apply(this, args);
    };
    try {
      await new Promise(requestAnimationFrame);
      while (main.dataset.phase === "opening") {
        painted = false;
        await new Promise(requestAnimationFrame);
        frames++;
        if (painted) draws++;
      }
      return draws / frames;
    } finally {
      gl.drawElements = draw;
    }
  });
  expect(coverage).toBeGreaterThan(0.9);
});

test("a held coast waits for Space to lift and hands focus back to the cards", async ({ page }) => {
  await loadSealed(page);
  await expect(page.locator('main[data-textures="ready"]')).toBeVisible();
  await page.getByRole("button", { name: "Open the pack" }).press("Enter");
  await expect(page.locator('main[data-phase="opening"]')).toBeVisible();
  // A fast second key can arrive while the invitation is still fading.
  await page.keyboard.down("Space");
  await expect(page.getByRole("button", { name: "Open the pack" })).toBeHidden();
  await page.waitForTimeout(3400);
  await page.keyboard.press("ArrowRight");
  await expect(page.locator('main[data-phase="opening"]')).toBeVisible();
  await page.keyboard.up("Space");
  await expect(page.locator('main[data-phase="hand"]')).toBeVisible({ timeout: 15000 });
  // The narrow layout also has a visible Pick up pill. Focus belongs to
  // the active item in the five-card keyboard list on both layouts.
  const hand = page.getByRole("list", { name: "Cards", exact: true });
  await expect(hand.getByRole("button", { name: /Pick up Interests/ })).toBeFocused();
});
