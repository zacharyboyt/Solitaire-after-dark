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
    ["m", ".tile", 144],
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
  await page.getByRole("button", { name: "Stock: 24 cards" }).click();
  await expect(page.locator("#status")).toHaveText("Moves: 1");
  await expect(page.locator(".card.flip-in")).toHaveCount(1);

  await page.reload();
  await expect(page.locator("#mode")).toHaveValue("k1");
  await expect(
    page.getByRole("button", { name: "Stock: 23 cards" }),
  ).toBeVisible();
  await expect(page.locator("#status")).toHaveText("Moves: 1");

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(
    page.getByRole("button", { name: "Stock: 24 cards" }),
  ).toBeVisible();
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

    await page.getByRole("button", { name: "Undo" }).tap();
    await client.detach();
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
  await expect(foundation.locator(".card.stack-in")).toContainText("A♠");
  await expect(page.locator("#status")).toHaveText("Moves: 1");
});

test("Mahjong opens on a layered board with a playable matching pair", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("#mode").selectOption("m");
  await expect(page.locator(".mahjong-board .tile")).toHaveCount(144);
  const faces = () =>
    page
      .locator(".tile")
      .evaluateAll((tiles) =>
        tiles.map((tile) => tile.getAttribute("aria-label")),
      );
  const firstDeal = await faces();
  const inventory = Map.groupBy(firstDeal, (name) => name);
  expect(inventory.size).toBe(42);
  expect(
    [...inventory.values()].filter((copies) => copies.length === 4),
  ).toHaveLength(34);
  expect(
    [...inventory.values()].filter((copies) => copies.length === 1),
  ).toHaveLength(8);
  await page.getByRole("button", { name: "New game" }).click();
  expect(await faces()).not.toEqual(firstDeal);
  await expect(page.locator('[data-tile="139"]')).toBeDisabled();
  await expect(page.locator('[data-tile="143"]')).toBeEnabled();

  await page.getByRole("button", { name: "Hint" }).click();
  const suggested = await page.locator(".tile.hinted").evaluateAll((tiles) =>
    tiles.map((tile) => ({
      index: tile.dataset.tile,
      face: tile.getAttribute("aria-label"),
      suit: tile.dataset.suit,
    })),
  );
  expect(suggested).toHaveLength(2);
  expect(suggested[0].suit).toBe(suggested[1].suit);
  if (!["flowers", "seasons"].includes(suggested[0].suit)) {
    expect(suggested[0].face).toBe(suggested[1].face);
  }

  for (const { index } of suggested) {
    await page.locator(`[data-tile="${index}"]`).click();
  }
  await expect(page.locator(".tile")).toHaveCount(142);
  await expect(page.locator("#status")).toHaveText("Moves: 1");

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".tile")).toHaveCount(144);
  await expect(page.locator("#status")).toHaveText("Moves: 0");
});

test("Mahjong matches different flowers with each other and different seasons with each other", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const tiles = Array(144).fill(null);
    tiles[0] = 34;
    tiles[9] = 35;
    tiles[10] = 38;
    tiles[19] = 39;
    const g = { mode: "m", moves: 0, mahjongVersion: 2, tiles };
    localStorage.setItem("afterdark-mode", "m");
    localStorage.setItem(
      "afterdark-m",
      JSON.stringify({ g, history: [], initial: g }),
    );
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Plum" }).click();
  await page.getByRole("button", { name: "Spring" }).click();
  await expect(page.locator(".tile")).toHaveCount(4);

  await page.getByRole("button", { name: "Summer" }).click();
  await expect(page.locator(".tile")).toHaveCount(2);
  await page.getByRole("button", { name: "Plum" }).click();
  await page.getByRole("button", { name: "Orchid" }).click();
  await expect(page.locator("#status")).toHaveText("You win!");
});

test("Mahjong layout menu keeps a separate game for each arrangement", async ({
  page,
}) => {
  await page.goto("/");
  const layout = page.getByLabel("Mahjong layout");
  await expect(layout).toBeHidden();

  await page.locator("#mode").selectOption("m");
  await expect(layout).toHaveValue("turtle");
  const board = page.locator(".mahjong-board");
  await expect(board).toHaveAttribute("data-layout", "turtle");
  await layout.selectOption("pyramid");
  await expect(board).toHaveAttribute("data-layout", "pyramid");
  await page.getByRole("button", { name: "Hint" }).click();
  const pair = await page
    .locator(".tile.hinted")
    .evaluateAll((tiles) => tiles.map((tile) => tile.dataset.tile));
  for (const index of pair) {
    await board.locator(`[data-tile="${index}"]`).click();
  }
  await expect(board.locator(".tile")).toHaveCount(142);

  await layout.selectOption("tower");
  await expect(board).toHaveAttribute("data-layout", "tower");
  await expect(board.locator(".tile")).toHaveCount(144);
  await expect(board.locator('[data-tile="0"]')).toBeDisabled();

  await layout.selectOption("grid");
  await expect(board).toHaveAttribute("data-layout", "grid");
  await expect(board.locator(".tile")).toHaveCount(144);
  await expect(board.locator('[data-tile="0"]')).toBeEnabled();
  await expect(board.locator('[data-tile="1"]')).toBeDisabled();

  await page.reload();
  await expect(layout).toHaveValue("grid");
  await expect(board).toHaveAttribute("data-layout", "grid");

  await layout.selectOption("pyramid");
  await expect(board.locator(".tile")).toHaveCount(142);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(board.locator(".tile")).toHaveCount(144);
});

test("Turtle handles half-offset side tiles and overlapping upper tiles", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const tiles = Array(144).fill(null);
    tiles[32] = 1;
    tiles[33] = 1;
    tiles[84] = 2;
    tiles[139] = 3;
    tiles[143] = 2;
    const g = {
      mode: "m",
      moves: 0,
      mahjongVersion: 2,
      mahjongLayout: "turtle",
      tiles,
    };
    localStorage.setItem("afterdark-mode", "m");
    localStorage.setItem("afterdark-mahjong-layout", "turtle");
    localStorage.setItem(
      "afterdark-m-turtle",
      JSON.stringify({ g, history: [], initial: g }),
    );
  });
  await page.goto("/");
  const sideBlocked = page.locator('[data-tile="32"]');
  const covered = page.locator('[data-tile="139"]');
  await expect(sideBlocked).toBeDisabled();
  await expect(covered).toBeDisabled();
  await expect(page.locator("#mahjong-count")).toHaveText("Tiles: 5 · Free: 3");

  await page.locator('[data-tile="84"]').click();
  await page.locator('[data-tile="143"]').click();
  await expect(sideBlocked).toBeEnabled();
  await expect(covered).toBeEnabled();
  await expect(page.locator("#mahjong-count")).toHaveText("Tiles: 3 · Free: 3");

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(sideBlocked).toBeDisabled();
  await expect(covered).toBeDisabled();
});
