import { test } from "node:test";
import assert from "node:assert/strict";
import { PUZZLES } from "../src/puzzles.js";
import { PREVIEWS } from "../src/previews.js";
import { answer, CARDS } from "../src/core.js";
import { fits, deal, extendPuzzles, dealPuzzle, MIN_GAP, RECENT } from "../src/generate.js";
import { mulberry32 } from "../src/core.js";
import { currentVersion, computeVersion } from "../scripts/stamp.mjs";

const live = PUZZLES.filter((p) => !p.skip);

test("puzzles are numbered 1, 2, 3...", () => {
  PUZZLES.forEach((p, i) => assert.equal(p.n, i + 1));
});

for (const [name, list] of [["daily", live], ["preview", PREVIEWS]]) {
  test(`every ${name} puzzle follows the rules`, () => {
    for (const p of list) {
      assert.equal(p.films.length, CARDS);
      const years = p.films.map((f) => f.year).sort((a, b) => a - b);
      for (let i = 1; i < years.length; i++) assert.ok(years[i] - years[i - 1] >= MIN_GAP, `puzzle ${p.n}: years too close ${years}`);
      const right = answer(p);
      assert.ok(right.filter((c, s) => c === s).length <= 1, `puzzle ${p.n} starts nearly solved`);
    }
  });
}

test("no film comes back within RECENT puzzles", () => {
  const last = new Map();
  for (const p of live) for (const f of p.films) {
    if (last.has(f.tmdb)) assert.ok(p.n - last.get(f.tmdb) > RECENT, `${f.title} repeats at ${p.n}`);
    last.set(f.tmdb, p.n);
  }
});

const films = Array.from({ length: 80 }, (_, i) => ({ tmdb: i + 1, title: `Film ${i}x`, year: 1950 + (i % 70), collection: i < 4 ? 7 : undefined }));

test("fits rejects close years and shared series", () => {
  const f = (year, title, collection) => ({ year, title, collection });
  assert.ok(fits([f(1990, "A"), f(1992, "B"), f(2000, "C")]));
  assert.ok(!fits([f(1990, "A"), f(1991, "B")]));
  assert.ok(!fits([f(1990, "A", 5), f(2000, "B", 5)]));
  assert.ok(!fits([f(1990, "Toy Story"), f(2010, "Toy Story 3")]));
});

test("deal never starts with more than one card in place", () => {
  const rand = mulberry32(1);
  for (let k = 0; k < 200; k++) {
    const p = { films: deal(films.slice(k % 60, k % 60 + 5 * 3).filter((f, i) => i % 3 === 0), rand) };
    assert.ok(answer(p).filter((c, s) => c === s).length <= 1);
  }
});

test("extending keeps published puzzles and replaces skipped upcoming ones", () => {
  const first = extendPuzzles([], films, 5);
  assert.equal(first.length, 5);
  const marked = first.map((p) => (p.n === 4 ? { ...p, skip: true } : p));
  const next = extendPuzzles(marked, films, 8, 4);
  assert.deepEqual(next.slice(0, 3), first.slice(0, 3));
  assert.ok(!next[3].skip);
  assert.equal(next.length, 8);
  assert.ok(dealPuzzle(films, 9).films.length === CARDS);
});

test("the release version is stamped", async () => {
  const v = await computeVersion();
  const cur = await currentVersion();
  assert.equal(cur.html, v, "run `npm run stamp`");
  assert.equal(cur.js, v, "run `npm run stamp`");
  assert.equal(cur.css, v, "style.css is out of date: run `npm run stamp`");
});
