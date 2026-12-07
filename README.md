# Solitaire After Dark

Ad-free, dark-mode Solitaire, Spider, Mahjong, and Sudoku. [Play on GitHub Pages](https://zacharyboyt.github.io/Solitaire-after-dark/).

## Run locally

The game is a static site. From the repository root, run `python3 -m http.server 8000` and open <http://localhost:8000/>. The site entry point is lowercase `index.html`.

To run the browser checks, use Node.js 24 and Python 3:

```sh
npm ci
npx playwright install chromium
npm test
```

## From design to publish

1. Describe one change and what a player should be able to do when it works.
2. Make the change on a short-lived branch. Check the affected mode locally, then run `npm test`.
3. Open a pull request. Include the expected behavior and the steps you used to verify it. Review the diff and wait for **Browser smoke tests** to pass before merging.
4. Merge to `main`. GitHub Pages publishes the root of `main`. Check the Pages deployment in **Actions**, then open the live URL and repeat the affected interaction.

The smoke tests check that the home page and all game modes load, and that a Klondike draw survives a reload and can be undone. For a larger project, keep this same branch, review, and release sequence, and add tests alongside the behaviors they protect.
