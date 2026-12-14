// Deal the daily puzzles. Used by scripts/build-puzzles.mjs and the tests.
//
// Rules for each puzzle:
//   - 5 films from the Missing Vowels film list (retired films left out).
//   - No two released in the same year, or the year either side (MIN_GAP), so there is
//     always one right order and it never hangs on a few months.
//   - No two from the same series (TMDB collection, or a title-based backstop), since
//     sequels give their own order away.
//   - Films used least so far go first, and none repeats within RECENT puzzles.
//   - The cards are dealt so that at most one already sits in its right slot.

import { mulberry32, shuffled, CARDS } from "./core.js";

export const MIN_GAP = 2;
export const RECENT = 60;

/** A rough series name, as a backstop for series TMDB splits ("Toy Story 4" -> "toystory"). */
export function seriesName(title) {
  return title.normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/^the\s+/, "")
    .split(":")[0]
    .replace(/\s+(part|chapter|vol\.?|volume)?\s*([0-9]+|[ivx]+)$/, "")
    .replace(/[^a-z0-9]/g, "");
}

export function eligibleFilms(films) {
  return films.filter((f) => !f.retired && Number.isInteger(f.year) && f.title);
}

const slim = (f) => {
  const o = { tmdb: f.tmdb, title: f.title, year: f.year };
  if (f.poster) o.poster = f.poster;
  return o;
};

/** How many times each film has been used: Map tmdb -> count. */
export function usage(puzzles) {
  const m = new Map();
  for (const p of puzzles) for (const f of p.films) m.set(f.tmdb, (m.get(f.tmdb) ?? 0) + 1);
  return m;
}

/** Whether a set of films follows the rules (other than recency). */
export function fits(films) {
  for (let i = 0; i < films.length; i++) for (let j = i + 1; j < films.length; j++) {
    const [a, b] = [films[i], films[j]];
    if (Math.abs(a.year - b.year) < MIN_GAP) return false;
    if (a.collection && a.collection === b.collection) return false;
    if (seriesName(a.title) === seriesName(b.title)) return false;
  }
  return true;
}

/** Deal the cards so that at most one is already in its right slot. */
export function deal(films, rand) {
  const right = films.slice().sort((a, b) => a.year - b.year);
  for (;;) {
    const out = shuffled(films, rand);
    if (out.filter((f, s) => f === right[s]).length <= 1) return out;
  }
}

/** Puzzle n, from films not used in the recent puzzles, least used first. */
export function dealPuzzle(pool, n, used = new Map(), recent = new Set()) {
  const rand = mulberry32(n * 7919 + 17);
  const ranked = shuffled(pool.filter((f) => !recent.has(f.tmdb)), rand)
    .sort((a, b) => (used.get(a.tmdb) ?? 0) - (used.get(b.tmdb) ?? 0));
  for (let start = 0; start < ranked.length; start++) {
    const chosen = [ranked[start]];
    for (const f of ranked) {
      if (chosen.length === CARDS) break;
      if (!chosen.includes(f) && fits([...chosen, f])) chosen.push(f);
    }
    if (chosen.length === CARDS) return { n, films: deal(chosen, rand).map(slim) };
  }
  throw new Error(`Couldn't deal puzzle ${n}: not enough films`);
}

/**
 * Keep the list going up to puzzle `last`. Published puzzles never change; upcoming ones
 * marked "skip": true from puzzle `replaceFrom` on are dealt again.
 */
export function extendPuzzles(puzzles, films, last, replaceFrom = Infinity) {
  const pool = eligibleFilms(films);
  const out = puzzles.slice();
  // Films in the puzzles within RECENT days either side of puzzle i (i itself left out).
  const near = (i) => new Set(out.filter((p, k) => k !== i && Math.abs(k - i) <= RECENT).flatMap((p) => p.films.map((f) => f.tmdb)));
  for (let i = 0; i < out.length; i++) {
    if (out[i].skip && out[i].n >= replaceFrom) out[i] = dealPuzzle(pool, out[i].n, usage(out.filter((p, k) => k !== i)), near(i));
  }
  while (out.length < last) {
    const n = out.length + 1;
    out.push(dealPuzzle(pool, n, usage(out), near(out.length)));
  }
  return out;
}
