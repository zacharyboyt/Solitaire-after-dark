import { expect, test } from "@playwright/test";

test("the home page loads and every game mode renders", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));

  const response = await page.goto("/");
  expect(response.status()).toBe(200);
  await expect(page).toHaveTitle("Solitaire After Dark");

  const mode = page.locator("#mode");
  const board = page.locator("#board");
  for (const [value, selector, count] of [
    ["k1", ".stack", 7],
    ["k3", ".stack", 7],
    ["s1", ".stack", 10],
    ["s2", ".stack", 10],
    ["s4", ".stack", 10],
    ["m", ".tile", 72],
    ["d1", ".cell", 81],
    ["d2", ".cell", 81],
    ["d3", ".cell", 81],
  ]) {
    await mode.selectOption(value);
    await expect(board.locator(selector)).toHaveCount(count);
    await expect(page.locator("#status")).toHaveText("Moves: 0");
  }
  expect(errors).toEqual([]);
});

test("a Klondike draw survives reload and can be undone", async ({ page }) => {
  await page.goto("/");
  await page.locator("#mode").selectOption("k1");
  await page.getByText("Stock 24", { exact: true }).click();
  await expect(page.locator("#status")).toHaveText("Moves: 1");

  await page.reload();
  await expect(page.locator("#mode")).toHaveValue("k1");
  await expect(page.getByText("Stock 23", { exact: true })).toBeVisible();
  await expect(page.locator("#status")).toHaveText("Moves: 1");

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Stock 24", { exact: true })).toBeVisible();
  await expect(page.locator("#status")).toHaveText("Moves: 0");
});
