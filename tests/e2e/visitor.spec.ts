import { expect, test } from "@playwright/test";

test("read text at the selected card and return to the same reverse with focus", async ({
  page,
}) => {
  await page.goto("/?card=learning");
  // A keyboard and screen-reader control: shown when focused.
  const read = page.getByRole("button", { name: "Read as text" });
  await read.focus();
  await expect(read).toBeVisible();
  await page.keyboard.press("Enter");
  const heading = page.getByRole("heading", { name: "Education", exact: true });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(/card=learning$/);
  await page.keyboard.press("Escape");
  await expect(read).toBeFocused();
  await expect(page.getByRole("button", { name: "Turn back", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Write to me/ })).toHaveCount(0);
  // The SSR collection stays in the document, but none of its hidden links takes focus.
  expect(
    await page
      .locator('section[aria-label="The five cards"] a')
      .evaluateAll((links) => links.every((link) => (link as HTMLAnchorElement).tabIndex === -1)),
  ).toBe(true);
  await page.getByRole("button", { name: "Put back", exact: true }).click();
  const list = page.getByRole("button", { name: "View as a list" });
  await list.click();
  await expect(page.getByRole("heading", { name: "Five cards, as a list" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(list).toBeFocused();
});

test("artwork pauses for reduced motion and the text view, then resumes", async ({ page }) => {
  // Observe real video elements in production, without relying on dev inspection hooks.
  await page.addInitScript(() => {
    const videos: HTMLVideoElement[] = [];
    Object.assign(window, { visitorVideos: videos });
    const create = document.createElement.bind(document);
    document.createElement = ((name: string, options?: ElementCreationOptions) => {
      const el = create(name, options);
      if (name.toLowerCase() === "video") videos.push(el as HTMLVideoElement);
      return el;
    }) as typeof document.createElement;
  });
  const playingCount = () =>
    page.evaluate(() => {
      const videos = (window as unknown as { visitorVideos: HTMLVideoElement[] }).visitorVideos;
      const active = videos.filter((v) => v.querySelector("source"));
      return active.length === 5 ? active.filter((v) => !v.paused).length : null;
    });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?card=learning");
  await expect(page.getByRole("button", { name: "Read as text" })).toBeAttached();
  await expect.poll(playingCount, { timeout: 30000 }).toBe(0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect.poll(playingCount).toBe(5);
  await page.getByRole("button", { name: "Read as text" }).focus();
  await page.keyboard.press("Enter");
  await expect.poll(playingCount).toBe(0);
  await page.getByRole("button", { name: "Back to the pack" }).click();
  await expect.poll(playingCount).toBe(5);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(playingCount).toBe(0);
});

test("contact explains sending, validates, and preserves a failed message", async ({ page }) => {
  let requests = 0;
  await page.route("**/api/contact", async (route) => {
    requests++;
    await route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ error: "Sending is unavailable. Please email me instead." }),
    });
  });
  await page.goto("/contact");
  const send = page.getByRole("button", { name: "Send message", exact: true });
  await expect(send).toHaveAttribute("aria-describedby", "contact-send-help");
  await send.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Name", { exact: true })).toBeFocused();
  expect(requests).toBe(0);
  await page.getByLabel("Name", { exact: true }).fill("Local preview check");
  await page.getByLabel("Email", { exact: true }).fill("preview@example.com");
  await page.getByLabel("Message", { exact: true }).fill("A local intercepted test message.");
  await send.click();
  await expect(page.getByText("Sending is unavailable. Please email me instead.")).toBeVisible();
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue(
    "A local intercepted test message.",
  );
  await expect(page.locator('a[href^="mailto:"]')).toBeVisible();
  expect(requests).toBe(1);
});
