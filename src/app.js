// Loaded by main.js. Imports carry the same ?v= version so the browser never mixes
// these files with older cached copies.
const v = new URL(import.meta.url).search;
const { PUZZLES } = await import(`./puzzles.js${v}`);
const { PREVIEWS } = await import(`./previews.js${v}`);
const core = await import(`./core.js${v}`);
const {
  NAME, puzzleDateKey, dayNumber, dateOfPuzzle, LAUNCH, newGame, check, moveCard, nearestFree,
  score, shareText, msUntilNextPuzzle, MAX_TRIES, CARDS,
} = core;

const $ = (id) => document.getElementById(id);
const STORAGE_PREFIX = "release-order:";

// ---- today's puzzle ----
// Before launch (or if the list ever runs out) a practice puzzle is played instead,
// built from films that no daily puzzle uses.
const today = puzzleDateKey();
const puzzleNo = dayNumber(today);
let puzzle = PUZZLES.find((p) => p.n === puzzleNo && !p.skip);
let label = `#${puzzleNo}`;
if (!puzzle) {
  puzzle = PREVIEWS[((puzzleNo % PREVIEWS.length) + PREVIEWS.length) % PREVIEWS.length];
  label = "Preview";
  const launch = new Date(`${LAUNCH}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  const note = $("preview-note");
  note.textContent = puzzleNo < 1
    ? `Preview: ${NAME} starts properly on ${launch}. Until then there's a practice reel each day.`
    : "Preview: today's reel isn't ready, so here's a practice one.";
  note.hidden = false;
}
$("puzzle-label").textContent = label;
const key = puzzle.films.map((f) => f.tmdb).join(",");

// ---- saved progress ----
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_PREFIX + today));
    if (s && s.puzzle === key && s.game) return s.game;
  } catch {}
  return newGame(puzzle);
}
function save() {
  try {
    localStorage.setItem(STORAGE_PREFIX + today, JSON.stringify({ puzzle: key, game }));
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(STORAGE_PREFIX) && k !== STORAGE_PREFIX + today && !k.endsWith("reloaded-for")) localStorage.removeItem(k);
    }
  } catch {}
}
let game = load();
const set = (g) => { game = g; save(); };

// ---- the reel ----
const reel = $("reel");
const filmUrl = (f) => `https://letterboxd.com/tmdb/${f.tmdb}/`;

function poster(film) {
  const box = document.createElement("span");
  box.className = "thumb";
  if (film.poster) {
    const img = new Image();
    img.src = `https://image.tmdb.org/t/p/w92${film.poster}`;
    img.alt = "";
    img.decoding = "async";
    img.draggable = false;
    img.onerror = () => img.remove();
    box.append(img);
  }
  return box;
}

/** The free slot above or below, skipping locked ones (-1 if none). */
function step(slot, dir) {
  for (let s = slot + dir; s >= 0 && s < CARDS; s += dir) if (!game.locked.includes(s)) return s;
  return -1;
}

/**
 * Draw the films in their current order. With animate, each card glides from where it
 * was (FLIP), so moves made with the arrows are easy to follow.
 */
function render({ animate = false, focus = null } = {}) {
  const before = new Map([...reel.children].map((el) => [el.dataset.film, el.getBoundingClientRect().top]));
  reel.replaceChildren();
  const last = game.tries.at(-1);
  game.order.forEach((fi, slot) => {
    const film = puzzle.films[fi];
    const locked = game.locked.includes(slot);
    const li = document.createElement("li");
    li.className = "card";
    li.dataset.film = fi;
    li.dataset.slot = slot;
    if (game.done) {
      li.classList.add(game.done === "solved" || last?.marks[slot] ? "right" : "revealed");
    } else if (locked) li.classList.add("right");
    else if (last && !last.marks[slot] && last.order[slot] === fi) li.classList.add("missed");

    const body = document.createElement(game.done ? "a" : "div");
    body.className = "card-body";
    if (game.done) { body.href = filmUrl(film); body.target = "_blank"; body.rel = "noopener"; }
    const text = document.createElement("span");
    text.className = "title";
    text.textContent = film.title;
    body.append(poster(film), text);
    if (game.done) {
      const y = document.createElement("span");
      y.className = "year";
      y.textContent = film.year;
      body.append(y);
    } else if (locked) {
      const l = document.createElement("span");
      l.className = "lock";
      l.textContent = "✓";
      l.setAttribute("aria-label", "In the right place");
      body.append(l);
    } else {
      const arrows = document.createElement("span");
      arrows.className = "arrows";
      for (const [dir, sym, word] of [[-1, "▲", "earlier"], [1, "▼", "later"]]) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `arrow ${dir < 0 ? "up" : "down"}`;
        b.textContent = sym;
        b.setAttribute("aria-label", `Move ${film.title} ${word}`);
        const to = step(slot, dir);
        b.disabled = to < 0;
        b.addEventListener("click", () => move(slot, to, `${dir < 0 ? "up" : "down"}`));
        arrows.append(b);
      }
      body.append(arrows);
      li.addEventListener("pointerdown", (e) => startDrag(e, li, slot));
    }
    li.append(body);
    reel.append(li);
  });

  if (animate) {
    for (const el of reel.children) {
      const was = before.get(el.dataset.film);
      if (was == null) continue;
      const dy = was - el.getBoundingClientRect().top;
      if (!dy) continue;
      el.style.transition = "none";
      el.style.transform = `translateY(${dy}px)`;
      requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transition = ""; el.style.transform = ""; }));
    }
  }
  if (focus) reel.querySelector(`[data-film="${focus.film}"] .arrow.${focus.dir}:not(:disabled)`)?.focus({ preventScroll: true })
    ?? reel.querySelector(`[data-film="${focus.film}"] .arrow:not(:disabled)`)?.focus({ preventScroll: true });
  renderStatus();
}

function move(from, to, dir) {
  if (to < 0 || game.done) return;
  const film = game.order[from];
  set({ ...game, order: moveCard(game.order, game.locked, from, to) });
  toast("");
  render({ animate: true, focus: dir && { film, dir } });
}

function renderStatus() {
  const left = MAX_TRIES - game.tries.length;
  const el = $("checks");
  el.replaceChildren(document.createTextNode(game.done ? "Checks used" : "Checks"));
  for (let i = 0; i < MAX_TRIES; i++) {
    const d = document.createElement("span");
    d.className = "dot" + (i < game.tries.length ? " used" : "");
    el.append(d);
  }
  el.setAttribute("aria-label", `${left} of ${MAX_TRIES} checks left`);
  $("check-btn").hidden = !!game.done;
  $("check-btn").textContent = left === 1 ? "Final check" : "Check order";
  $("how").hidden = !!game.done || game.tries.length > 0;
  $("results").hidden = !game.done;
}

function toast(text, cls = "") {
  const t = $("toast");
  t.textContent = text;
  t.className = `feedback ${cls}`;
}

// ---- dragging ----
// Pointer events cover mouse, touch and pen. The dragged card follows the finger; the
// other free cards slide to show where it will land. Locked cards never move.
let drag = null;

function startDrag(e, li, slot) {
  if (game.done || e.button > 0 || e.target.closest("button")) return;
  const cards = [...reel.children];
  const pitch = cards.length > 1 ? cards[1].offsetTop - cards[0].offsetTop : li.offsetHeight;
  drag = { li, slot, startY: e.clientY, pitch, cards, target: slot, id: e.pointerId, moved: false };
  li.setPointerCapture(e.pointerId);
  li.addEventListener("pointermove", onDrag);
  li.addEventListener("pointerup", endDrag);
  li.addEventListener("pointercancel", endDrag);
}

function onDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const { li, slot, pitch, cards } = drag;
  const dy = Math.max(-slot * pitch, Math.min((CARDS - 1 - slot) * pitch, e.clientY - drag.startY));
  if (!drag.moved && Math.abs(dy) < 4) return;
  if (!drag.moved) { drag.moved = true; li.classList.add("dragging"); reel.classList.add("sorting"); }
  e.preventDefault();
  li.style.transform = `translateY(${dy}px)`;
  const target = nearestFree(game.locked, Math.round(slot + dy / pitch));
  if (target === drag.target) return;
  drag.target = target;
  const preview = moveCard(game.order, game.locked, slot, target);
  cards.forEach((el, s) => {
    if (el === li) return;
    const to = preview.indexOf(Number(el.dataset.film));
    el.style.transform = to === s ? "" : `translateY(${(to - s) * pitch}px)`;
  });
}

function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const { li, slot, target, moved } = drag;
  li.removeEventListener("pointermove", onDrag);
  li.removeEventListener("pointerup", endDrag);
  li.removeEventListener("pointercancel", endDrag);
  drag = null;
  reel.classList.remove("sorting");
  li.classList.remove("dragging");
  if (!moved) return;
  // Render from where the cards are now, so the dropped card settles into its slot.
  const order = moveCard(game.order, game.locked, slot, e.type === "pointercancel" ? slot : target);
  set({ ...game, order });
  toast("");
  render({ animate: true });
}

// ---- checking ----
$("check-btn").addEventListener("click", () => {
  if (game.done) return;
  if (game.tries.some((t) => t.order.join() === game.order.join())) {
    toast("You've already checked that order. Move something first.", "bad");
    return;
  }
  set(check(puzzle, game));
  const last = game.tries.at(-1);
  const right = last.marks.filter(Boolean).length;
  render({ animate: game.done === "out" });
  for (const el of reel.querySelectorAll(".card.missed")) {
    el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake");
  }
  if (game.done === "solved") toast(game.tries.length === 1 ? "First time. Perfect!" : "That's the order!", "good");
  else if (game.done === "out") toast("Out of checks. Here's the right order.", "bad");
  else {
    const left = MAX_TRIES - game.tries.length;
    toast(`${right} of ${CARDS} in the right place. ${left} ${left === 1 ? "check" : "checks"} left.`, right ? "" : "bad");
  }
  if (game.done) showResults(true);
});

// ---- results ----
function showResults(scroll = false) {
  const s = score(game);
  $("verdict").textContent = s === 1 ? "Right first time." : s ? `Solved in ${s} checks.` : "Not this time.";
  $("score").textContent = s ?? "X";
  const rows = $("score-rows");
  rows.replaceChildren(...game.tries.map((t) => {
    const r = document.createElement("div");
    r.className = "squares";
    for (const ok of t.marks) {
      const sq = document.createElement("span");
      if (ok) sq.className = "correct";
      r.append(sq);
    }
    return r;
  }));
  renderStatus();
  startCountdown();
  if (scroll) setTimeout(() => $("results").scrollIntoView({ behavior: "smooth", block: "nearest" }), 450);
}

$("share-btn").addEventListener("click", async () => {
  const text = shareText(game, label, location.href.split(/[?#]/)[0]);
  try {
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      await navigator.share({ text });
      return;
    }
    await navigator.clipboard.writeText(text);
    $("share-msg").textContent = "Copied to clipboard";
  } catch {
    $("share-msg").textContent = text;
  }
});

// ---- 9pm reset ----
let countdownTimer = null;
function startCountdown() {
  const update = () => {
    const ms = msUntilNextPuzzle();
    const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60;
    $("countdown").textContent = h ? `${h}h ${m}m` : m ? `${m}m ${s}s` : `${s}s`;
  };
  update();
  clearInterval(countdownTimer);
  countdownTimer = setInterval(update, 1000);
}
// If the page stays open past 9pm before a first check or after finishing, load the new
// reel. (A game in progress is allowed to finish.)
setInterval(() => {
  if (puzzleDateKey() !== today && (!game.tries.length || game.done)) location.reload();
}, 15000);

// ---- boot ----
render();
if (game.done) showResults();

// For the tests and for poking around in the console.
window.releaseOrder = { puzzle, get game() { return game; }, dateOfPuzzle };
