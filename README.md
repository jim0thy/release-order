# Release Order: a daily film timeline puzzle

Every day you get five films. Put them in the order they came out, earliest at the top. You have three checks; after each one, the films in the right place lock in. Score is the number of checks you needed (or X).

It uses the same films as [Missing Movie Vowels](https://github.com/jim0thy/movie-missing-vowels) and [Cast Wall](https://github.com/jim0thy/cast-wall), with release years and posters from [TMDB](https://www.themoviedb.org/).

## How to play

- **Order the reel.** Drag a film up or down (it works with a finger, mouse or pen), or use its ▲ ▼ arrows. Films that are already locked stay put and the others move around them.
- **Check.** Three checks. Films in the right slot turn green and lock; the rest stay where you left them. Checking the same order twice doesn't use a check.
- **The answer.** At the end every film shows its year, and tapping one opens it on Letterboxd.
- **Sharing.** One row per check, 🟩 for a film in the right place and ⬛ for one that wasn't, read earliest to latest.
- **Same reel for everyone**, new at 9pm local time. Progress is saved in `localStorage`.
- **Before launch** (and if the puzzles ever run out), the game plays a practice reel from `src/previews.js`, built only from films no daily puzzle uses yet.

## Run locally

```sh
npm start          # serves on http://localhost:3000
npm test
```

`npm test` checks the rules and the data, and needs nothing installed. `npm run test:browser` plays the real page in desktop Chrome, Android Chrome and iPhone Safari (once first: `npm install && npx playwright install`). The browser tests are in `e2e/`; they never touch the internet.

Both run on every pull request and every change to `main` (`.github/workflows/test.yml`). With Settings → Pages → Source set to "GitHub Actions", the site is only published if they pass.

After changing any site file, run `npm run stamp` so browsers don't mix old and new files (`npm test` fails if you forget).

## How the puzzles are made

- `scripts/build-puzzles.mjs` reads Missing Vowels' `src/films.js` straight from GitHub (or a local copy with `--films path`), keeps `src/puzzles.js` 4 weeks ahead and writes [PUZZLES.md](PUZZLES.md), a readable list of upcoming puzzles (spoilers).
- The rules each puzzle must pass are at the top of `src/generate.js`: no two films within a year of each other (so there's one right order), no two from the same series, least-used films first and no film again within 60 days, and the cards dealt so that at most one starts in its right place.
- Retired films in the Missing Vowels list are left out.

**Puzzles are append-only.** Once built, a puzzle never changes. To pull an upcoming puzzle, add `"skip": true` to it in `src/puzzles.js`; the next build replaces it (only puzzles at least 2 days ahead).

Puzzle #1 is `LAUNCH` in `src/core.js`, and a new puzzle starts at 9pm local time, as in the other games.

## Updating

`.github/workflows/update-puzzles.yml` runs every Monday (and by hand from the Actions tab), after Missing Vowels' own weekly film update. It needs no secrets, because the film list is public.

This product uses the TMDB API but is not endorsed or certified by TMDB.

## Design

The game uses the shared Auditorium design system ([specimen](https://jim0thy.com/ds/), [source](https://github.com/jim0thy/jim0thy.github.io/tree/master/ds)). `auditorium.css` is a copy of it; `npm run sync-style` updates the copy. Keep `style.css` to this game's own screen and wordmark moment.
