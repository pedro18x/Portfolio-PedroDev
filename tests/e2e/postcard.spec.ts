import { expect, test, type Page } from "@playwright/test";
import { printFlight, encodeFlight, decodeFlight } from "../../lib/pack/flight";

const replay = (page: Page) => page.getByRole("button", { name: "Replay", exact: true });
const paper = (page: Page) => page.locator(".flight-paper");
const ink = (page: Page) => page.locator("[data-ink]");

async function draw(page: Page, touch: boolean) {
  const box = (await paper(page).boundingBox())!;
  const points = Array.from({ length: 41 }, (_, i) => ({
    x: box.x + box.width * (0.17 + i / 60),
    y: box.y + box.height * (0.32 + 0.13 * Math.cos(i * 0.25)),
  }));
  const cue = page.getByText("Drag to draw", { exact: true });
  await expect(cue).toBeVisible();
  if (touch) {
    const session = await page.context().newCDPSession(page);
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [points[0]],
    });
    for (const point of points.slice(1))
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [point] });
    await expect(cue).toBeHidden();
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await session.detach();
  } else {
    await page.mouse.move(points[0].x, points[0].y);
    await page.mouse.down();
    for (const p of points.slice(1)) await page.mouse.move(p.x, p.y);
    await expect(cue).toBeHidden();
    await page.mouse.up();
  }
  await expect(replay(page)).toBeVisible();
}

test("the Interests link opens the full postcard before any share, then a friend sees the exact marks", async ({
  page,
  isMobile,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "share", {
      value: async ({ url }: { url: string }) => sessionStorage.setItem("gift", url),
    }),
  );
  await page.goto("/?card=interests");
  const link = page.getByRole("link", { name: "Draw with the kite" });
  if (isMobile) await link.tap();
  else await link.press("Enter");
  await expect(paper(page)).toBeInViewport({ ratio: 0.99 });
  const rect = await paper(page).boundingBox();
  await expect(page.locator(".flight-actions button")).toHaveCount(0);
  await draw(page, isMobile);
  const first = await ink(page).getAttribute("d");
  expect(first).toContain("Q");
  expect(await paper(page).boundingBox()).toEqual(rect);
  if (isMobile) await paper(page).tap();
  else await paper(page).click();
  await expect(ink(page)).not.toHaveAttribute("d", first!);
  await expect(paper(page)).toHaveCSS("outline-style", "none");
  const both = await ink(page).getAttribute("d");
  expect(both!.split("M")).toHaveLength(3);
  expect(await page.evaluate(() => sessionStorage.getItem("gift"))).toBeNull();
  await page.getByRole("button", { name: "Share replay" }).click();
  const url = await page.evaluate(() => sessionStorage.getItem("gift"));
  expect(url).toContain("/postcard#");
  const dot = decodeFlight(new URL(url!).hash.slice(1))![1];
  expect(dot).toHaveLength(2);
  expect(dot[0]).toEqual(dot[1]);
  expect(Math.abs(dot[0].x - 504)).toBeLessThan(5);
  expect(Math.abs(dot[0].y - 550)).toBeLessThan(5);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(ink(page)).toHaveAttribute("d", first!);
  await page.setViewportSize(isMobile ? { width: 1280, height: 800 } : { width: 375, height: 812 });
  await page.goto(url!);
  await expect(page.getByRole("heading", { name: "A flight for you." })).toBeVisible();
  await expect(replay(page)).toBeVisible();
  await expect(ink(page)).toHaveAttribute("d", both!);
  await paper(page).click();
  await expect(ink(page)).toHaveAttribute("d", both!);
  await page.getByRole("button", { name: "Draw your own" }).press("Enter");
  await expect(page).toHaveURL(/\/postcard$/);
  await expect(paper(page)).toBeFocused();
  await page.getByRole("link", { name: "Back to card" }).click();
  await expect(page.getByRole("link", { name: "Draw with the kite" })).toBeVisible();
});

const letter = [
  { x: 480, y: 350 },
  { x: 480, y: 374 },
  { x: 480, y: 398 },
  { x: 504, y: 398 },
  { x: 528, y: 398 },
];

test("keyboard drawing, replay, undo and clipboard sharing", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (url: string) => sessionStorage.setItem("copy", url) },
    });
  });
  await page.goto("/postcard");
  const sky = paper(page);
  await page.getByRole("link", { name: "Back to card" }).press("Tab");
  await expect(sky).toBeFocused();
  await expect(page.locator(".flight-keys")).toBeVisible();
  await expect(sky).toHaveCSS("outline-style", "solid");
  await sky.press("Space");
  await sky.press("ArrowLeft");
  await sky.press("Escape");
  await expect(ink(page)).toHaveAttribute("d", "");
  for (const key of ["Space", "ArrowDown", "ArrowDown", "ArrowRight", "ArrowRight", "Space"])
    await sky.press(key);
  const mark = await ink(page).getAttribute("d");
  expect(mark).toContain("Q");
  await sky.press("ArrowUp");
  await sky.press("Space");
  await sky.press("Space");
  await page.getByRole("button", { name: "Undo" }).press("Enter");
  await expect(ink(page)).toHaveAttribute("d", mark!);
  const finish = page.getByRole("button", { name: "Skip" });
  await replay(page).press("Enter");
  await expect(finish).toBeFocused();
  await finish.press("Space");
  await expect(replay(page)).toBeFocused();
  await replay(page).press("Enter");
  await expect(finish).toBeVisible();
  await expect(replay(page)).toBeVisible();
  await page.getByRole("button", { name: "Share replay" }).press("Space");
  await expect(page.getByRole("status")).toHaveText("Link copied.");
  expect(await page.evaluate(() => sessionStorage.getItem("copy"))).toContain(
    "/postcard#" + encodeFlight(printFlight([letter])),
  );
  await page.getByRole("button", { name: "Undo" }).press("Enter");
  await expect(sky).toBeFocused();
});

test("reduced motion shows the print immediately and a denied share offers a selectable URL", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "share", {
      value: async () => {
        throw new DOMException("Denied", "NotAllowedError");
      },
    }),
  );
  await page.goto("/postcard#" + encodeFlight(printFlight([letter])));
  await expect(page.getByRole("button", { name: "Draw your own" })).toBeVisible();
  await expect(ink(page)).toHaveAttribute("d", /^M/);
  await expect(replay(page)).toHaveCount(0);
  await expect(page.locator("[data-measure]")).not.toHaveAttribute("d", /^M/);
  await page.getByRole("button", { name: "Draw your own" }).click();
  await paper(page).click();
  await page.getByRole("button", { name: "Share replay" }).click();
  await expect(page.getByRole("textbox")).toHaveValue(/\/postcard#/);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Share replay" })).toBeFocused();
  await page.goto("/postcard#bad");
  await expect(page.getByRole("status")).toContainText("Incomplete");
  await expect(page.getByText("Drag to draw", { exact: true })).toBeVisible();
});
