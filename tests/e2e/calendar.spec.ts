import { expect, test } from "@playwright/test";

test.describe("contribution calendar", () => {
  test.skip(({ isMobile }) => !!isMobile, "desktop project only");

  test("keyboard: one tab stop, arrows move between days, Escape leaves", async ({ page }) => {
    await page.goto("/?card=github");
    await expect(page.locator('main[data-phase="inspecting"]')).toBeVisible();
    await expect(page.getByRole("button", { name: "Turn back" })).toBeVisible();
    const grid = page.getByRole("grid", { name: /contribution calendar/i });
    test.skip((await grid.count()) === 0, "no GitHub snapshot in this build");
    await page.getByRole("button", { name: "Turn back" }).focus();
    // Tab order: Turn back → Open GitHub → Maestro's repository → Earlier →
    // Put back → Next card → the grid's active day
    for (let i = 0; i < 7; i++) {
      await page.keyboard.press("Tab");
      const role = await page.evaluate(() => document.activeElement?.getAttribute("role"));
      if (role === "gridcell") break;
    }
    const cell = page.locator('[role="gridcell"]:focus');
    await expect(cell).toHaveCount(1);
    const first = await cell.getAttribute("aria-label");
    expect(first).toMatch(
      /, \d{1,2} \w+ \d{4}, (No contributions|\d+ contributions?|Activity level \d of 4)$/,
    );
    const tooltip = page.locator("#calendar-day");
    await expect(tooltip).toHaveAttribute("data-shown", "1");
    await expect(tooltip).toContainText(first!.split(", ").slice(0, 2).join(", ").split(",")[0]);
    await page.keyboard.press("ArrowLeft");
    const second = await page.locator('[role="gridcell"]:focus').getAttribute("aria-label");
    expect(second).not.toBe(first);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Turn back" })).toBeFocused();
    await expect(tooltip).toHaveAttribute("data-shown", "0");
    // Only one day is ever tabbable.
    expect(await page.locator('[role="gridcell"][tabindex="0"]').count()).toBe(1);
  });

  test("hovering a day shows its date and count; leaving the card hides it", async ({ page }) => {
    await page.goto("/?card=github");
    await expect(page.getByRole("button", { name: "Turn back" })).toBeVisible();
    test.skip((await page.getByRole("grid").count()) === 0, "no GitHub snapshot in this build");
    await page.waitForTimeout(1200);
    const tooltip = page.locator("#calendar-day");
    let found = false;
    for (let y = 300; y <= 560 && !found; y += 6) {
      await page.mouse.move(720, y);
      await page.waitForTimeout(40);
      if ((await tooltip.getAttribute("data-shown")) === "1") found = true;
    }
    expect(found).toBe(true);
    await expect(tooltip.locator(".pack-tooltip-count")).toHaveText(/contribution|Activity level/);
    await page.mouse.move(40, 40);
    await expect(tooltip).toHaveAttribute("data-shown", "0");
  });
});

test.describe("calendar ownership and range", () => {
  test.skip(({ isMobile }) => !!isMobile, "desktop project only");

  /** The centre of the printed calendar, found by sweeping down the card until the tooltip shows. */
  async function calendarCentre(page: import("@playwright/test").Page) {
    const tooltip = page.locator("#calendar-day");
    let top = -1;
    let bottom = -1;
    for (let y = 280; y <= 600; y += 6) {
      await page.mouse.move(720, y);
      await page.waitForTimeout(25);
      if ((await tooltip.getAttribute("data-shown")) === "1") {
        if (top < 0) top = y;
        bottom = y;
      }
    }
    expect(top).toBeGreaterThan(0);
    return { x: 720, y: Math.round((top + bottom) / 2), height: bottom - top };
  }

  test("a drag that starts on a day inspects days and never turns the card", async ({ page }) => {
    await page.goto("/?card=github");
    await expect(page.getByRole("button", { name: "Turn back" })).toBeVisible();
    test.skip((await page.getByRole("grid").count()) === 0, "no GitHub snapshot in this build");
    await page.waitForTimeout(1200);
    const c = await calendarCentre(page);
    expect(c.height).toBeGreaterThan(70);
    // A drag that stays on the calendar walks the days; it never turns the card.
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) {
      await page.mouse.move(c.x + i * 12, c.y);
      await page.waitForTimeout(30);
    }
    await page.mouse.up();
    await page.waitForTimeout(800);
    await expect(page.getByRole("button", { name: "Turn back" })).toBeVisible();
    await expect(page.locator("#calendar-day")).toHaveAttribute("data-shown", "1");
    // Sliding off the calendar dismisses the day and still does not turn the card.
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) {
      await page.mouse.move(c.x + i * 30, c.y);
      await page.waitForTimeout(30);
    }
    await page.mouse.up();
    await page.waitForTimeout(800);
    await expect(page.getByRole("button", { name: "Turn back" })).toBeVisible();
    await expect(page.locator("#calendar-day")).toHaveAttribute("data-shown", "0");
  });

  test("the range pill and Page Up change the half year and keep the day", async ({ page }) => {
    await page.goto("/?card=github");
    await expect(page.getByRole("button", { name: "Turn back" })).toBeVisible();
    test.skip((await page.getByRole("grid").count()) === 0, "no GitHub snapshot in this build");
    // One pill pages to the other half year; its label and name follow the half shown.
    const later = page.getByRole("button", { name: "Later weeks", exact: true });
    const earlier = page.getByRole("button", { name: "Earlier weeks", exact: true });
    await expect(earlier).toBeEnabled();
    await expect(later).toHaveCount(0);
    // The dates are printed on the card (not repeated in the control row);
    // the grid's name carries them for keyboards and screen readers.
    const range = async () =>
      ((await page.getByRole("grid").getAttribute("aria-label")) ?? "").match(
        /calendar, (.+?), [\d,]+ contributions/,
      )?.[1] ?? "";
    const before = await range();
    await earlier.click();
    await expect(later).toBeEnabled();
    await expect(earlier).toHaveCount(0);
    const after = await range();
    expect(after).not.toBe(before);
    expect(after).toMatch(/^\d{1,2} \w{3}( \d{4})? to \d{1,2} \w{3} \d{4}$/);
    await later.click();
    await expect(earlier).toBeEnabled();
    await expect(later).toHaveCount(0);
    expect(await range()).toBe(before);
    // keyboard paging from inside the grid keeps focus and the tooltip
    await page.getByRole("button", { name: "Turn back" }).focus();
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press("Tab");
      if ((await page.evaluate(() => document.activeElement?.getAttribute("role"))) === "gridcell")
        break;
    }
    await page.keyboard.press("PageUp");
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => document.activeElement?.getAttribute("role"))).toBe(
      "gridcell",
    );
    await expect(page.locator("#calendar-day .pack-tooltip-date")).toHaveText(/\d{4}$/);
    await expect(later).toBeEnabled();
  });
});
