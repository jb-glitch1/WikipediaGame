# 🏁 Daily WikiRace

A daily Wikipedia race you can play with friends. Every day, everyone gets the
same puzzle: a start article and a target article. Race from one to the other
using only the links on the page, then paste your result in the group chat.

## How it works

- **One puzzle per day**, picked deterministically from a curated list in
  [`data/puzzles.js`](data/puzzles.js) — same pair for everyone on the same date.
- **Score = time + 20 seconds per click**, so a clever short route can beat a
  frantic fast one. The clock runs the whole time, including while you read.
- **Back is allowed** but costs a click, per classic wikirace rules.
- Articles are fetched live from the Wikipedia API and rendered in-app so
  clicks can be tracked (and so there's no search bar to cheat with).
  Navboxes are stripped so the bottom-of-page link farms don't trivialize routes.
- **No backend.** Results are stored in `localStorage`; sharing is a
  Wordle-style copy-to-clipboard block:

  ```
  Daily WikiRace #1 🏁
  Velcro → Napoleon
  ⏱ 2:14 · 6 clicks · score 4:14
  ```

## Running it

It's a fully static site — no build step.

- **Locally:** `python3 -m http.server` in the repo root, then open
  <http://localhost:8000>.
- **Hosting:** enable GitHub Pages on this repo (Settings → Pages → deploy from
  branch, root folder) and share the URL with friends.

## Adding puzzles

Edit `data/puzzles.js`. Each entry is a `{ start, target }` pair of canonical
English Wikipedia article titles. The list wraps around when the day count
exceeds its length, so keep adding pairs to avoid repeats.

## Credits

Article content comes from [Wikipedia](https://en.wikipedia.org) and is
licensed under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
