# Map, Roll & Run

A multiplayer race around a wheel: find your access key, reach the Core. Each player uses their own phone and joins with a 4-digit room code (QR supported), the same way as Chaos Club.

The rules live in [`../map-roll-run/RULES.md`](../map-roll-run/RULES.md). The track lab used to design the board is in [`../map-roll-run/track-lab`](../map-roll-run/track-lab).

## Layout

- `src/shared/` is the pure game: `board.ts` (the wheel graph and drawing coordinates), `cards.ts` (the deck), `engine.ts` (turns, moves, hits, portals, cards, winning, per-player views that hide secrets) and `api.ts` (create, join, state and act with optimistic concurrency over a room store).
- `src/screens/`, `src/Board.tsx`: the phone UI. The board is an SVG wheel drawn from the same coordinates the engine uses.
- `../netlify/functions/maprollrun.ts`: the Netlify function at `/api/maprollrun`. Rooms live in Netlify Blobs.
- `src/engine.test.ts`: unit tests, including random full games for every table size from 2 to 12.

## Run it

```
npm install
npm run dev      # http://localhost:5173/maprollrun/ with an in-memory API
npm test
npm run build
```

Creating a room needs a host code. The default is `MapRoll@2026`; set the `MAPROLLRUN_HOST_CODE` environment variable in Netlify to change it.

## Deploy

`netlify.toml` builds this app with the others (`npm run build:maprollrun`) and serves it at `/maprollrun/`. It ships when `main` is deployed.
