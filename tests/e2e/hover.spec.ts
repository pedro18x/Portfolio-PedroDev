import { expect, test } from "@playwright/test";
import { cards } from "../../lib/cards";
import { loadSealed } from "./helpers";

/** The card that owns hover, as the stage reports it (-1 when none). */
const hovered = (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const h = document.querySelector("main")?.getAttribute("data-hover");
    return h === null || h === undefined ? -1 : Number(h);
  });

async function sweep(
  page: import("@playwright/test").Page,
  from: number,
  to: number,
  step: number,
  y: number,
  pause = 40,
) {
  const seq: number[] = [];
  for (let x = from; from < to ? x <= to : x >= to; x += step) {
    await page.mouse.move(x, y);
    if (pause) await page.waitForTimeout(pause);
    const h = await hovered(page);
    if (seq.length === 0 || seq[seq.length - 1] !== h) seq.push(h);
  }
  return seq;
}

test.describe("hand hover", () => {
  test.skip(({ isMobile }) => !!isMobile, "desktop project only");

  test.beforeEach(async ({ page }) => {
    // Hundreds of pointer moves under software rendering: give these room.
    test.slow();
    await loadSealed(page);
    await page.mouse.click(720, 450);
    await expect(page.locator('main[data-phase="hand"]')).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(600);
    await page.mouse.move(40, 60);
    await page.waitForTimeout(300);
  });

  test("left to right and right to left visit every card once, in order", async ({ page }) => {
    expect(await sweep(page, 140, 1300, 20, 430)).toEqual([0, 1, 2, 3, 4]);
    await page.mouse.move(1400, 60);
    await page.waitForTimeout(300);
    expect(await hovered(page)).toBe(-1);
    expect(await sweep(page, 1300, 140, -20, 430)).toEqual([4, 3, 2, 1, 0]);
    // fast, near the top and near the bottom of the fan
    await page.mouse.move(40, 60);
    await page.waitForTimeout(300);
    expect(await sweep(page, 140, 1300, 60, 300, 0)).toEqual([0, 1, 2, 3, 4]);
    await page.mouse.move(1400, 60);
    await page.waitForTimeout(300);
    expect(await sweep(page, 1300, 140, -60, 540, 0)).toEqual([4, 3, 2, 1, 0]);
  });

  test("reversing across a boundary alternates between the two neighbours only", async ({
    page,
  }) => {
    // Going right, the hover passes from 1 to 2 where card 1's face ends.
    let right = 0;
    let prev = -1;
    for (let x = 140; x <= 1300; x += 4) {
      await page.mouse.move(x, 430);
      const h = await hovered(page);
      if (prev === 1 && h === 2) {
        right = x;
        break;
      }
      prev = h;
    }
    expect(right).toBeGreaterThan(0);
    // Going back, it passes from 2 to 1 where card 2's face begins, further
    // left: a lifted card keeps its whole face, the strip its neighbour slid
    // off included, so the two cards overlap by a band either can own.
    let left = 0;
    for (let x = right; x >= 140; x -= 4) {
      await page.mouse.move(x, 430);
      if ((await hovered(page)) === 1) {
        left = x;
        break;
      }
    }
    expect(left).toBeGreaterThan(0);
    expect(right - left).toBeGreaterThan(20);
    const seq: number[] = [];
    for (let k = 0; k < 5; k++) {
      await page.mouse.move(left - 6, 430);
      await page.waitForTimeout(30);
      seq.push(await hovered(page));
      await page.mouse.move(right + 6, 430);
      await page.waitForTimeout(30);
      seq.push(await hovered(page));
    }
    expect(seq).toEqual([1, 2, 1, 2, 1, 2, 1, 2, 1, 2]);
    // a still pointer beside the boundary keeps its card while the cards settle
    await page.mouse.move(right + 3, 430);
    const still: number[] = [];
    for (let k = 0; k < 8; k++) {
      await page.waitForTimeout(80);
      still.push(await hovered(page));
    }
    expect(new Set(still).size).toBe(1);
  });

  test("the highlighted card is the card a click picks, right after switching", async ({
    page,
  }) => {
    await page.mouse.move(600, 430);
    await page.waitForTimeout(120);
    await page.mouse.move(760, 430);
    await page.waitForTimeout(40);
    const h = await hovered(page);
    expect(h).toBeGreaterThanOrEqual(0);
    await page.mouse.click(760, 430);
    await expect(page.locator('main[data-phase="inspecting"]')).toBeVisible();
    // The open card's shareable URL names the card that was picked.
    await expect(page).toHaveURL(new RegExp(`card=${cards[h].id}$`));
  });
});
