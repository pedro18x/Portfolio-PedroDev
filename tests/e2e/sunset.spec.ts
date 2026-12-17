import { expect, test } from "@playwright/test";

test("the two coasts meet at the glass and can be read with the keyboard", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const side of ["left", "right"]) {
    await page.goto(side === "left" ? "/kite?side=left" : "/kite");
    const bay = page.locator(".bay");
    await expect(bay).toHaveAttribute("data-side", side);
    const end = await page
      .locator((side === "left" ? ".coast" : ".beacon") + " .thread")
      .evaluate((node, left) => {
        const rect = node.getBoundingClientRect();
        const line = getComputedStyle(node, "::after");
        return {
          vertical: Math.abs(
            rect.top + parseFloat(line.top) + parseFloat(line.height) / 2 - innerHeight / 2,
          ),
          horizontal: Math.abs(
            (left ? innerWidth - rect.right : rect.left) - parseFloat(line.width),
          ),
        };
      }, side === "left");
    expect(end.vertical).toBeLessThan(1);
    expect(end.horizontal).toBeLessThan(1);
    await page.getByRole("button", { name: "Open both halves" }).press("Enter");
    await expect(page.getByRole("button", { name: "Share the right card" })).toBeFocused();
    const cards = await page
      .locator(".shore")
      .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect()));
    expect(cards[0].right).toBeCloseTo(cards[1].left, 1);
    expect(cards[0].left).toBeGreaterThan(0);
    expect(cards[1].right).toBeLessThan(await page.evaluate(() => innerWidth));
  }
});

test("cancelling the share sheet keeps the sunset and leaves the clipboard alone", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      value: async () => {
        throw new DOMException("Cancelled", "AbortError");
      },
    });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async () => {
          throw new Error("Unexpected copy");
        },
      },
    });
  });
  await page.goto("/kite");
  await page.getByRole("button", { name: "Open both halves" }).click();
  await page.getByRole("button", { name: "Share the right card" }).click();
  await expect(page.locator(".bay")).toHaveAttribute("data-open", "true");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/\/kite$/);
});

test("manual sharing can still return the sender to the left card", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  await page.goto("/kite");
  await page.getByRole("button", { name: "Open both halves" }).click();
  await page.getByRole("button", { name: "Share the right card" }).click();
  await expect(page.getByRole("textbox")).toHaveValue(/\/kite$/);
  await page.getByRole("button", { name: "See my half" }).click();
  await expect(page).toHaveURL(/\/kite\?side=left$/);
  await expect(page.locator(".bay")).toHaveAttribute("data-side", "left");
});
