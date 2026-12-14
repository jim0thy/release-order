// Pure game logic shared by the browser app, the scripts and the tests.

/** The game's name, used in the share text. */
export const NAME = "Release Order";

/** Puzzle #1. Puzzles are built ahead from this date; change it only before launch. */
export const LAUNCH = "2026-12-21";

/** Each day's puzzle starts at 9pm the evening before, in the player's local time. */
export const RESET_HOUR = 21;

/** Films per puzzle, and checks allowed. */
export const CARDS = 5;
export const MAX_TRIES = 3;

const DAY_MS = 86400000;

/** Local calendar date as "YYYY-MM-DD". */
export function dateKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** The date of the puzzle being played at a given moment: from 9pm onwards, it's tomorrow's. */
export function puzzleDateKey(now = new Date()) {
  if (now.getHours() < RESET_HOUR) return dateKey(now);
  return dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
}

/** Milliseconds until the next puzzle starts (the next local 9pm). */
export function msUntilNextPuzzle(now = new Date()) {
  let next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), RESET_HOUR);
  if (next <= now) next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, RESET_HOUR);
  return next - now;
}

const utc = (key) => {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

/** Puzzle number for a "YYYY-MM-DD" date: 1 on launch day, increasing by one each day. */
export function dayNumber(key, launch = LAUNCH) {
  return Math.round((utc(key) - utc(launch)) / DAY_MS) + 1;
}

/** The "YYYY-MM-DD" date of puzzle n. */
export function dateOfPuzzle(n, launch = LAUNCH) {
  return new Date(utc(launch) + (n - 1) * DAY_MS).toISOString().slice(0, 10);
}

/** Small seeded PRNG (mulberry32), so a build is repeatable. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled(arr, rand) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ---------- the game ----------
//
// A puzzle is { n, films: [{ tmdb, title, year, poster }] } with the films in the order
// they're first dealt. The player arranges them from earliest (slot 0) to latest. An
// arrangement is an array of film indices by slot.

/** Film indices from earliest to latest: the right answer. */
export function answer(puzzle) {
  return puzzle.films.map((f, i) => i).sort((a, b) => puzzle.films[a].year - puzzle.films[b].year);
}

export function newGame(puzzle) {
  return { order: puzzle.films.map((f, i) => i), tries: [], locked: [], done: null };
}

/**
 * Move the card in slot `from` to slot `to`. Locked slots (already right) stay put and
 * the free cards in between shift past them. Returns a new arrangement.
 */
export function moveCard(order, locked, from, to) {
  if (from === to || locked.includes(from) || locked.includes(to)) return order.slice();
  const free = order.map((c, s) => s).filter((s) => !locked.includes(s));
  const cards = free.map((s) => order[s]);
  const [card] = cards.splice(free.indexOf(from), 1);
  cards.splice(free.indexOf(to), 0, card);
  const out = order.slice();
  free.forEach((s, k) => { out[s] = cards[k]; });
  return out;
}

/** The free slot nearest to `slot` (for dragging past locked cards). */
export function nearestFree(locked, slot, n = CARDS) {
  for (let d = 0; d < n; d++) for (const s of [slot - d, slot + d]) {
    if (s >= 0 && s < n && !locked.includes(s)) return s;
  }
  return -1;
}

/**
 * Check an arrangement. Cards in the right slot lock; the game ends when all are right
 * or the tries run out. Returns a new game.
 */
export function check(puzzle, game, order = game.order) {
  if (game.done) return game;
  const right = answer(puzzle);
  const marks = order.map((c, s) => c === right[s]);
  const tries = [...game.tries, { order: order.slice(), marks }];
  const locked = marks.flatMap((ok, s) => (ok ? [s] : []));
  const done = marks.every(Boolean) ? "solved" : tries.length >= MAX_TRIES ? "out" : null;
  return { order: done === "out" ? right : order.slice(), tries, locked: done ? right.map((c, s) => s) : locked, done };
}

/** Tries used if solved, otherwise null. */
export function score(game) {
  return game.done === "solved" ? game.tries.length : null;
}

/** Cards right on each try: [2, 5]. */
export const rightCounts = (game) => game.tries.map((t) => t.marks.filter(Boolean).length);

export function shareText(game, label, url = "") {
  const s = score(game);
  const rows = game.tries.map((t) => t.marks.map((ok) => (ok ? "🟩" : "⬛")).join(""));
  return [`${NAME} ${label}  ${s ?? "X"}/${MAX_TRIES}`, ...rows, url].filter(Boolean).join("\n");
}
