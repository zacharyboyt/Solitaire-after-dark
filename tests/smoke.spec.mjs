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

test.describe("iPad-sized touch controls", () => {
  test.use({
    viewport: { width: 820, height: 1180 },
    hasTouch: true,
    isMobile: true,
  });

  test("drags a Spider run, preserves tap controls, and opens instructions", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const card = (r) => ({ r, s: 0, up: true });
      const g = {
        mode: "s1",
        moves: 0,
        stock: [],
        done: 0,
        cols: [
          [card(7), card(6)],
          [card(8)],
          [card(10)],
          [],
          [],
          [],
          [],
          [],
          [],
          [],
        ],
      };
      localStorage.setItem("afterdark-mode", g.mode);
      localStorage.setItem(
        "afterdark-s1",
        JSON.stringify({ g, history: [], initial: g }),
      );
    });
    await page.goto("/");
    const columns = page.locator(".stack");
    const first = columns.nth(0).locator(".card").first();
    const second = columns.nth(0).locator(".card").last();
    const start = await first.boundingBox();
    const nextCard = await second.boundingBox();
    expect(nextCard.y - start.y).toBeLessThan(start.height / 3);

    const client = await page.context().newCDPSession(page);
    const touch = (type, x, y) =>
      client.send("Input.dispatchTouchEvent", {
        type,
        touchPoints:
          type === "touchEnd" || type === "touchCancel" ? [] : [{ x, y }],
      });
    const x = start.x + start.width / 2;
    const y = start.y + 10;
    const destination = await columns.nth(1).boundingBox();

    await touch("touchStart", x, y);
    await touch("touchMove", x + 25, y + 10);
    await expect(page.locator(".drag-preview .card")).toHaveCount(2);
    await touch("touchCancel");
    await expect(page.locator(".drag-preview")).toHaveCount(0);
    await expect(first).toBeVisible();
    await expect(page.locator("#status")).toHaveText("Moves: 0");

    await touch("touchStart", x, y);
    await touch("touchMove", x + 25, y + 10);
    await touch(
      "touchMove",
      destination.x + destination.width / 2,
      destination.y + 30,
    );
    await touch("touchEnd");

    await expect(columns.nth(0).locator(".card")).toHaveCount(0);
    await expect(columns.nth(1).locator(".card")).toHaveCount(3);
    await expect(page.locator("#status")).toHaveText("Moves: 1");
    await expect(page.locator(".drag-preview")).toHaveCount(0);

    // Reload the starting fixture before exercising the independent tap path.
    await client.detach();
    await page.reload();
    await expect(page.locator("#status")).toHaveText("Moves: 0");
    await first.tap({ position: { x: start.width / 2, y: 10 } });
    await columns.nth(1).locator(".card").tap();
    await expect(page.locator("#status")).toHaveText("Moves: 1");

    await page.getByRole("button", { name: "Instructions" }).tap();
    await expect(page.getByRole("dialog")).toContainText(
      "same-suit descending run",
    );
    await page.getByRole("button", { name: "Close" }).tap();
    await expect(page.getByRole("dialog")).toBeHidden();
  });
});

test("drags a Klondike waste card to its foundation with a mouse", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const g = {
      mode: "k1",
      moves: 0,
      stock: [],
      waste: [{ r: 1, s: 0, up: true }],
      cols: [[], [], [], [], [], [], []],
      f: [[], [], [], []],
    };
    localStorage.setItem("afterdark-mode", g.mode);
    localStorage.setItem(
      "afterdark-k1",
      JSON.stringify({ g, history: [], initial: g }),
    );
  });
  await page.goto("/");
  const waste = page.locator(".row").first().locator(".card");
  const foundation = page.locator('[data-foundation="0"]');
  await waste.dragTo(foundation);
  await expect(foundation.locator(".card")).toContainText("A♠");
  await expect(page.locator("#status")).toHaveText("Moves: 1");
});
