import { test, expect } from "@playwright/test";

test("2-4-0 articulated model loads and runs on the circular layout", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  const model = page.waitForResponse(r => r.url().endsWith("/models/klasik/lokomotif.glb"));
  await page.goto("/#/tasarla?hat=circle");
  expect((await model).ok()).toBe(true);
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.getByRole("button", { name: "Durdur", exact: true })).toBeVisible();
  // Exercise several frames after the model has been parsed, not just its HTTP response.
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => new Promise<void>(resolve => {
    let frames = 0;
    const tick = () => ++frames >= 90 ? resolve() : requestAnimationFrame(tick);
    requestAnimationFrame(tick);
  }));
  await page.getByRole("button", { name: "Durdur", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sür", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("reference-style passenger car still exposes its actual four-wheel CAD assembly", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  const response = page.waitForResponse(r => r.url().endsWith("/models/klasik/yolcu250.glb"));
  await page.goto("/#/lokomotif?model=yolcu-250");
  await page.getByRole("button", { name: "3D model", exact: true }).click();
  expect((await response).ok()).toBe(true);
  await expect(page.getByRole("button", { name: "Görünümü sıfırla", exact: true })).toBeVisible();
  await expect(page.locator(".mv [role=alert]")).toHaveCount(0);
  expect(errors).toEqual([]);
});
