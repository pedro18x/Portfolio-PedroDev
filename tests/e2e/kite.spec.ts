import { expect, test, type Page } from "@playwright/test";

/** The sky of the reverse on screen: the card is centred, the kite's home is right of its middle. */
const sky = (page: Page) => {
  const { width, height } = page.viewportSize()!;
  return { x: width / 2, y: height * 0.46 };
};
const still = (page: Page) => {
  const { x, y } = sky(page);
  return page.screenshot({ clip: { x: x - 120, y: y - 110, width: 240, height: 220 } });
};

test.describe("the kite, on the Interests reverse", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/?card=interests");
    await expect(page.getByRole("button", { name: "Turn back" })).toBeVisible();
    await page.waitForTimeout(2500);
  });

  test("it flies by itself, and the card keeps its controls", async ({ page }) => {
    const a = await still(page);
    await page.waitForTimeout(700);
    expect(a.equals(await still(page))).toBe(false);
    await expect(page.getByRole("button", { name: "Shuffle" })).toHaveCount(0);
  });

  test("a press in its sky is the kite's; a press on the text turns the card", async ({
    page,
    isMobile,
  }) => {
    const { x, y } = sky(page);
    if (isMobile) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await page.waitForTimeout(600);
    await expect(page.getByRole("button", { name: "Turn back" })).toBeVisible();
    const top = page.viewportSize()!.height * (isMobile ? 0.22 : 0.17);
    if (isMobile) await page.touchscreen.tap(x, top);
    else await page.mouse.click(x, top);
    await expect(page.getByRole("button", { name: "Turn card" })).toBeVisible();
  });

  test("a drag from its sky still turns the card", async ({ page, isMobile }) => {
    test.skip(!!isMobile, "desktop project only");
    const { x, y } = sky(page);
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let k = 1; k <= 14; k++) {
      await page.mouse.move(x + k * 24, y);
      await page.waitForTimeout(16);
    }
    await page.mouse.up();
    await expect(page.getByRole("button", { name: "Turn card" })).toBeVisible();
  });
});

test("with reduced motion the kite stands still and a press turns the card", async ({
  page,
  isMobile,
}) => {
  test.skip(!!isMobile, "desktop project only");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?card=interests");
  await expect(page.getByRole("button", { name: "Turn back" })).toBeVisible();
  await page.waitForTimeout(2500);
  const a = await still(page);
  await page.waitForTimeout(700);
  expect(a.equals(await still(page))).toBe(true);
  const { x, y } = sky(page);
  await page.mouse.click(x, y);
  await expect(page.getByRole("button", { name: "Turn card" })).toBeVisible();
});
