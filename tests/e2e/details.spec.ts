import { expect, test } from "@playwright/test";
import { details } from "../../lib/pack/illustrations";
import { inspectPose, worldPerPx } from "../../lib/pack/layout";
import { CAMERA, CARD } from "../../lib/pack/tunables";

test("the illustrated objects respond to a press and leave the reverse in place", async ({
  page,
  isMobile,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const vp = page.viewportSize()!;
  const pose = inspectPose(vp);
  const px = 1 / (worldPerPx(vp) * (1 - pose.z / CAMERA.distance));
  for (const [id, spot] of Object.entries(details)) {
    await page.goto("/?card=" + id);
    const reverse = page.getByRole("button", { name: "Turn back", exact: true });
    await expect(reverse).toBeVisible({ timeout: 30000 });
    await expect(page.getByRole("button", { name: spot.label })).toBeAttached();
    await page.waitForTimeout(450);
    const x = vp.width / 2 + (pose.x + (spot.x / 504 - 0.5) * CARD.width * pose.s) * px;
    const y = vp.height / 2 - (pose.y + (0.5 - spot.y / 704) * CARD.height * pose.s) * px;
    if (isMobile) await page.touchscreen.tap(x, y);
    else {
      await page.mouse.move(x, y);
      await expect(page.locator(".pack-canvas canvas")).toHaveCSS("cursor", "pointer");
      await page.mouse.click(x, y);
    }
    await page.waitForTimeout(500);
    await expect(reverse).toBeVisible();
    await expect(page).toHaveURL(new RegExp("card=" + id + "$"));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(page.getByRole("button", { name: spot.label })).toHaveCount(0);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    if (!isMobile && (id === "pedro" || id === "learning")) {
      await page.getByRole("button", { name: spot.label }).press("Enter");
      await expect(reverse).toBeVisible();
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + (id === "pedro" ? -230 : 230), y, { steps: 14 });
      await page.mouse.up();
      await expect(page.getByRole("button", { name: "Turn card", exact: true })).toBeVisible();
    }
  }
  expect(errors).toEqual([]);
});

test("landscape has readable text and an accessible path to the projects", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "short landscape phone");
  await page.setViewportSize({ width: 568, height: 320 });
  await page.goto("/?card=work");
  await expect(page.locator(".pack-reading")).toContainText("Maestro Studio, our open-source CLI");
  await page.getByRole("button", { name: /Work and projects/ }).tap();
  const maestro = page.getByRole("article").filter({ hasText: "Maestro (mobile.dev)" });
  await expect(maestro).toContainText("I work full stack across Maestro Studio");
  await expect(maestro).toContainText("device infrastructure for Android and iOS");
  await expect(maestro).toContainText("highlight of our product demos");
  await expect(maestro.getByText(/led Maestro to SOC 2 compliance/)).toContainText(
    "Google Cloud (GCP) infrastructure",
  );
  await page.getByRole("link", { name: "Projects", exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Projects" })).toBeFocused();
  await expect(page.getByRole("link", { name: /earthToPixels/ })).toBeInViewport();
  await expect(page.locator(".project-print")).toHaveCount(3);
  const portfolio = page.getByRole("article").filter({ hasText: "pedroernesto.me" });
  await expect(portfolio.locator("p")).toHaveText(["Next.js · Three.js · GSAP", "You’re on it."]);
  await expect(page.getByRole("link", { name: /earthToPixels/ })).toHaveAttribute(
    "href",
    "https://earthtopixels.com",
  );
});
