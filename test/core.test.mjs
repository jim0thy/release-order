import { test } from "node:test";
import assert from "node:assert/strict";
import {
  answer, newGame, check, moveCard, nearestFree, score, shareText, dayNumber, dateOfPuzzle,
  puzzleDateKey, msUntilNextPuzzle, LAUNCH, MAX_TRIES,
} from "../src/core.js";

// Dealt order: years 2005, 1990, 2020, 2000, 2010 -> right order is [1, 3, 0, 4, 2].
const puzzle = {
  n: 1,
  films: [2005, 1990, 2020, 2000, 2010].map((year, i) => ({ tmdb: 100 + i, title: `Film ${i}`, year })),
};

test("the answer is the films sorted by year", () => {
  assert.deepEqual(answer(puzzle), [1, 3, 0, 4, 2]);
});

test("dates: puzzle #1 is launch day and the puzzle changes at 9pm", () => {
  assert.equal(dayNumber(LAUNCH), 1);
  assert.equal(dateOfPuzzle(3), dateOfPuzzle(1, LAUNCH).replace(/\d\d$/, (d) => String(Number(d) + 2).padStart(2, "0")));
  assert.equal(puzzleDateKey(new Date(2026, 11, 20, 20, 59)), "2026-12-20");
  assert.equal(puzzleDateKey(new Date(2026, 11, 20, 21, 0)), "2026-12-21");
  assert.equal(msUntilNextPuzzle(new Date(2026, 11, 20, 20, 0)), 3600000);
});

test("moving a card shifts the free cards and skips locked slots", () => {
  assert.deepEqual(moveCard([0, 1, 2, 3, 4], [], 0, 3), [1, 2, 3, 0, 4]);
  assert.deepEqual(moveCard([0, 1, 2, 3, 4], [], 4, 1), [0, 4, 1, 2, 3]);
  // Slot 2 is locked: card 2 stays put while 0 moves to the bottom.
  assert.deepEqual(moveCard([0, 1, 2, 3, 4], [2], 0, 4), [1, 3, 2, 4, 0]);
  // Locked cards can't be moved, or moved onto.
  assert.deepEqual(moveCard([0, 1, 2, 3, 4], [2], 2, 0), [0, 1, 2, 3, 4]);
  assert.deepEqual(moveCard([0, 1, 2, 3, 4], [2], 0, 2), [0, 1, 2, 3, 4]);
});

test("nearestFree finds the closest unlocked slot", () => {
  assert.equal(nearestFree([2], 2), 1);
  assert.equal(nearestFree([0, 1], 0), 2);
  assert.equal(nearestFree([], 3), 3);
});

test("checking locks the right cards, and three misses end the game", () => {
  let g = newGame(puzzle);
  g = check(puzzle, g, [1, 0, 3, 4, 2]);
  assert.deepEqual(g.tries[0].marks, [true, false, false, true, true]);
  assert.deepEqual(g.locked, [0, 3, 4]);
  assert.equal(g.done, null);
  g = check(puzzle, g, [1, 0, 3, 4, 2]);
  g = check(puzzle, g, [1, 0, 3, 4, 2]);
  assert.equal(g.tries.length, MAX_TRIES);
  assert.equal(g.done, "out");
  assert.deepEqual(g.order, answer(puzzle)); // shows the right order
  assert.equal(score(g), null);
  assert.equal(check(puzzle, g, [1, 3, 0, 4, 2]), g); // no more checks
  assert.equal(shareText(g, "#1"), "Release Order #1  X/3\n🟩⬛⬛🟩🟩\n🟩⬛⬛🟩🟩\n🟩⬛⬛🟩🟩");
});

test("solving scores the number of checks used", () => {
  let g = check(puzzle, newGame(puzzle), [1, 0, 3, 4, 2]);
  g = check(puzzle, g, [1, 3, 0, 4, 2]);
  assert.equal(g.done, "solved");
  assert.equal(score(g), 2);
  assert.equal(shareText(g, "#1", "https://jim0thy.com/release-order/"),
    "Release Order #1  2/3\n🟩⬛⬛🟩🟩\n🟩🟩🟩🟩🟩\nhttps://jim0thy.com/release-order/");
});
