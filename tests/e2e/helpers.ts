import { expect, type Page } from "@playwright/test";

export const phase = (page: Page) => page.locator("main").getAttribute("data-phase");

/** Loads the sealed pack with a clean session (the site remembers an opened pack). */
export async function loadSealed(page: Page, path = "/") {
  await page.goto(path);
  await page.evaluate(() => sessionStorage.clear());
  await page.goto(path);
  // The opening scene plays first (about 2.5 s on a GPU, several more under software rendering).
  await expect(page.locator('main[data-phase="sealed"]')).toBeVisible({ timeout: 30000 });
  // Textures draw after the fonts load; give the scene a moment to settle.
  await page.waitForTimeout(900);
}

/** Screen position of the strip's left corner region, from the pack's layout math. */
export async function tearStart(page: Page) {
  return page.evaluate(() => {
    const wpp = (2 * 34 * Math.tan((24 * Math.PI) / 360)) / innerHeight;
    const s =
      (Math.min(0.62 * innerHeight, innerWidth < 600 ? innerWidth * 1.05 : innerWidth * 0.5) *
        wpp) /
      10;
    const y = 0.4 + (5 - 0.475) * s;
    return { x: innerWidth / 2 + (-3.0 * s) / wpp, y: innerHeight / 2 - y / wpp, s };
  });
}

/**
 * A fast flick along the seam with explicit event timestamps (8 ms apart), so
 * the velocity the site measures does not depend on how fast the test browser
 * can paint between events.
 */
export async function flickSeam(page: Page, dx: number, steps = 5) {
  const start = await tearStart(page);
  const cdp = await page.context().newCDPSession(page);
  let t = Date.now() / 1000;
  const send = (type: "mousePressed" | "mouseMoved" | "mouseReleased", x: number, y: number) =>
    cdp.send("Input.dispatchMouseEvent", {
      type,
      x,
      y,
      button: "left",
      buttons: type === "mouseReleased" ? 0 : 1,
      clickCount: type === "mouseMoved" ? 0 : 1,
      timestamp: (t += 0.008),
    });
  await send("mousePressed", start.x, start.y);
  for (let i = 1; i <= steps; i++)
    await send("mouseMoved", start.x + (dx * i) / steps, start.y - i);
  await send("mouseReleased", start.x + dx, start.y - steps);
  await cdp.detach();
}

/** A pointer drag along the seam in `steps`, `dx` px total, optional `dy`. */
export async function dragSeam(page: Page, dx: number, steps = 12, dy = 0, pause = 30) {
  const start = await tearStart(page);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(start.x + (dx * i) / steps, start.y + (dy * i) / steps);
    await page.waitForTimeout(pause);
  }
  return start;
}
