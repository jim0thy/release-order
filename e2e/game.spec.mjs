// Plays the game the way a player does, on the real puzzle for the day.
import { test, expect, open, share, expectFits } from "./helpers.mjs";
import { PUZZLES } from "../src/puzzles.js";
import { answer, dayNumber } from "../src/core.js";

const DAY = "2026-12-28";
const NOON = `${DAY}T12:00:00Z`;
const n = dayNumber(DAY);
const puzzle = PUZZLES.find((p) => p.n === n);
const dealt = puzzle.films.map((f) => f.title);
const right = answer(puzzle).map((i) => dealt[i]);

const titles = (page) => page.locator("#reel .title");
const check = (page) => page.locator("#check-btn").click();
const toast = (page) => page.locator("#toast");

/** Put the films in this order with the arrow buttons. */
async function arrange(page, order) {
  await expect(titles(page)).toHaveCount(5);
  const now = await titles(page).allTextContents();
  for (const [slot, title] of order.entries()) {
    for (let at = now.indexOf(title); at > slot; at--) {
      await page.getByRole("button", { name: `Move ${title} earlier`, exact: true }).click();
      now.splice(at - 1, 0, ...now.splice(at, 1));
      await expect(titles(page)).toHaveText(now);
    }
  }
}
/** Orders with no film in the right place: each film moved on by k places. */
const shifted = (k) => right.map((_, i) => right[(i + k) % right.length]);

test("solved first time", async ({ page }) => {
  await open(page, NOON);
  await expect(page.locator("#puzzle-label")).toHaveText(`#${n}`);
  await expect(titles(page)).toHaveText(dealt);
  await expectFits(page);
  await arrange(page, right);
  await check(page);
  await expect(toast(page)).toHaveText("First time. Perfect!");
  await expect(page.locator("#score")).toHaveText("1");
  await expect(page.locator("#reel .year")).toHaveText(puzzle.films.map((f) => f.year).toSorted().map(String));
  await expect(page.locator("#check-btn")).toBeHidden();
  await expectFits(page);
  const lines = (await share(page)).split("\n");
  expect(lines.slice(0, 2)).toEqual([`Release Order #${n}  1/3`, "🟩🟩🟩🟩🟩"]);
  expect(lines[2]).toMatch(/\/release-order\/$/);
});

test("films in the right place lock, and the rest can still move", async ({ page }) => {
  await open(page, NOON);
  await arrange(page, [right[1], right[0], ...right.slice(2)]);
  await check(page);
  await expect(toast(page)).toHaveText("3 of 5 in the right place. 2 checks left.");
  await expect(page.locator("#reel .card.right .title")).toHaveText(right.slice(2));
  await expect(page.locator("#reel .arrow")).toHaveCount(4); // two films left with arrows
  await arrange(page, right);
  await check(page);
  await expect(toast(page)).toHaveText("That's the order!");
  await expect(page.locator("#verdict")).toHaveText("Solved in 2 checks.");
  expect((await share(page)).split("\n").slice(0, 3)).toEqual([`Release Order #${n}  2/3`, "⬛⬛🟩🟩🟩", "🟩🟩🟩🟩🟩"]);
});

test("three wrong checks end the game and show the answer", async ({ page }) => {
  await open(page, NOON);
  await arrange(page, shifted(1));
  await check(page);
  await expect(toast(page)).toHaveText("0 of 5 in the right place. 2 checks left.");
  await check(page);
  await expect(toast(page)).toHaveText("You've already checked that order. Move something first.");
  await arrange(page, shifted(2));
  await check(page);
  await expect(page.locator("#check-btn")).toHaveText("Final check");
  await arrange(page, shifted(3));
  await check(page);
  await expect(toast(page)).toHaveText("Out of checks. Here's the right order.");
  await expect(titles(page)).toHaveText(right);
  await expect(page.locator("#score")).toHaveText("X");
  expect((await share(page)).split("\n").slice(0, 4)).toEqual([`Release Order #${n}  X/3`, "⬛⬛⬛⬛⬛", "⬛⬛⬛⬛⬛", "⬛⬛⬛⬛⬛"]);
});

test("a film can be dragged to a new place", async ({ page }) => {
  await open(page, NOON);
  const cards = page.locator("#reel .card");
  const from = await cards.nth(0).locator(".title").boundingBox();
  const to = await cards.nth(2).locator(".title").boundingBox();
  const x = from.x + 5;
  await page.mouse.move(x, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, to.y + to.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(titles(page)).toHaveText([dealt[1], dealt[2], dealt[0], dealt[3], dealt[4]]);
});

test("a refresh keeps the order and the checks used", async ({ page }) => {
  await open(page, NOON);
  await arrange(page, shifted(1));
  await check(page);
  await expect(page.locator("#checks")).toHaveAttribute("aria-label", "2 of 3 checks left");
  await page.reload();
  await expect(titles(page)).toHaveText(shifted(1));
  await expect(page.locator("#checks")).toHaveAttribute("aria-label", "2 of 3 checks left");
});

test("at 9pm a finished game gives way to the next reel", async ({ page }) => {
  await open(page, `${DAY}T20:58:00Z`);
  await arrange(page, right);
  await check(page);
  await expect(page.locator("#countdown")).toHaveText(/^1m \d+s$/);
  await page.clock.fastForward(3 * 60_000);
  await expect(page.locator("#puzzle-label")).toHaveText(`#${n + 1}`);
  await expect(page.locator("#check-btn")).toHaveText("Check order");
});

test("if the puzzles ever run out, there's a practice one", async ({ page }) => {
  await open(page, "2036-06-01T12:00:00+01:00");
  await expect(page.locator("#puzzle-label")).toHaveText("Preview");
  await expect(page.locator("#preview-note")).toContainText("today's reel isn't ready");
  await expect(titles(page)).toHaveCount(5);
});
