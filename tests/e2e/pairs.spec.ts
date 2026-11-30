import { expect, test, type Page } from "@playwright/test";

/** The tiles as the page reads them: "face down", a picture's name, and whether it is found. */
const labels = (page: Page) =>
  page.$$eval("[data-tile]", (tiles) => tiles.map((t) => t.getAttribute("aria-label") ?? ""));

test.describe("find the pairs, on the Interests reverse", () => {
  test.skip(({ isMobile }) => !!isMobile, "desktop project only");

  test.beforeEach(async ({ page }) => {
    await page.goto("/?card=interests");
    await expect(page.getByRole("button", { name: "Turn back" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Shuffle" })).toBeVisible();
    await expect(page.locator("[data-tile]")).toHaveCount(12);
  });

  test("keys move between the tiles, turn them, and find every pair", async ({ page }) => {
    await page.locator('[data-tile="0"]').focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowDown");
    await expect(page.locator('[data-tile="5"]')).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator('[data-tile="5"]')).not.toHaveAttribute("aria-label", /face down/);
    // The card under the game has not moved: the arrows were the tiles'.
    await expect(page).toHaveURL(/card=interests$/);
    await expect(page.getByRole("button", { name: "Turn back" })).toBeVisible();

    // Turn every tile once to learn the deck, then play the pairs.
    const deck: string[] = [];
    for (let i = 0; i < 12; i++) {
      await page.locator(`[data-tile="${i}"]`).press("Enter");
      const label = (await labels(page))[i];
      deck[i] = label.replace(/^Card \d+, /, "").replace(", found", "");
    }
    for (const name of new Set(deck)) {
      const pair = deck.flatMap((d, k) => (d === name ? [k] : []));
      // A tile left open from before can take the first turn: go again.
      for (let go = 0; go < 3 && !(await labels(page))[pair[0]].includes("found"); go++) {
        for (const i of pair) await page.locator(`[data-tile="${i}"]`).press("Enter");
      }
    }
    await expect(page.getByText(/^All six in \d+ turns$/)).toBeVisible();
    await page.getByRole("button", { name: "Play again" }).click();
    await expect(page.getByText("Find the pairs", { exact: true })).toBeVisible();
    await expect
      .poll(async () => (await labels(page)).every((l) => l.includes("face down")))
      .toBe(true);
  });

  test("a press on a tile turns the tile, never the card; a drag still turns the card", async ({
    page,
  }) => {
    // Find the middle of the reverse's grid on screen from the canvas: the
    // card is centred, and the grid is centred on the card.
    const x = page.viewportSize()!.width / 2;
    let turned = -1;
    for (const y of [360, 420, 480]) {
      await page.mouse.click(x - 60, y);
      await page.waitForTimeout(500);
      turned = (await labels(page)).findIndex((l) => !l.includes("face down"));
      if (turned >= 0) break;
    }
    expect(turned).toBeGreaterThanOrEqual(0);
    await expect(page.getByRole("button", { name: "Turn back" })).toBeVisible();

    await page.mouse.move(x - 60, 420);
    await page.mouse.down();
    for (let k = 1; k <= 14; k++) {
      await page.mouse.move(x - 60 + k * 24, 420);
      await page.waitForTimeout(16);
    }
    await page.mouse.up();
    await expect(page.getByRole("button", { name: "Turn card" })).toBeVisible();
  });
});
