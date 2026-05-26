# Flash

Flash, also known as Teen Patti, is a three-card vying card game. This repo contains a small browser-playable version with a restrained retro PC card-table look.

Primary rules source: [Pagat: Teen Patti](https://www.pagat.com/vying/teen_patti.html).

## Play Locally

This is a no-build browser app written in plain JavaScript modules. The table uses generated SVG card assets in `assets/cards/`.

```sh
npm run dev
```

Then open `http://127.0.0.1:5173`.

Run the test suite with:

```sh
npm test
```

## Features

- Four-player Flash table with one human player and three simple bot players.
- Finite chip stacks, antes, betting, folding, legal shows, and pot payouts.
- Base Teen Patti hand ranking: trio, straight run, normal run, colour, pair, and high card.
- Special run ordering where `A 2 3` is the highest run, `A K Q` is next, and `2 A K` is not a run.
- Retro Windows-style card art, beveled controls, and green table layout.
- Built-in rules dialog and coach panel to help explain betting and hand strength while playing.
- Mobile landscape layout with a portrait rotate prompt.

## Rules Notes

The game uses a standard 52-card deck. Each player antes one chip, receives three private cards, and may stay blind or look to become seen. Betting starts left of the dealer and proceeds clockwise around the table.

Blind players may bet between the current stake and twice the current stake. Seen players may bet between twice the current stake and four times the current stake. There is no requirement to match earlier contributions; each turn is based on the current stake.

A hand ends when all but one player fold, or when exactly two players remain and a legal show is paid for. In an equal-hand show, the player who did not pay for the show wins.

Optional variants such as sideshow/compromise are not included.

## GitHub Pages

This repo can be published directly with GitHub Pages because it is static.

1. Create the public repository at `samirchowdhury/flash`.
2. Push the `main` branch.
3. In GitHub, open **Settings -> Pages**.
4. Set the source to **Deploy from a branch**, choose `main`, and choose `/ (root)`.

The site will be available at:

```text
https://samirchowdhury.github.io/flash/
```

## Development

- Use plain JavaScript, CSS, and generated SVG assets.
- Keep random behavior injectable through a seed or RNG object.
- Regenerate the SVG card deck after card-art changes with:

```sh
node tools/generate-card-assets.mjs
```

- Add tests for hand ranking and betting legality whenever rule behavior changes.
