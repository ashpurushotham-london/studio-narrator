# Chaos Club

A party game for 2 to 10 players, each on their own phone. One player creates a room and shares a
4-digit code (or QR code); everyone else joins in their browser. One session plays one **concept**:

| Concept | Theme |
| --- | --- |
| 🏖️ Holiday Havoc | holidays, luggage, cruise ships, aliens on the moon |
| 🏢 Office Overload | meetings, buzzwords, haunted microwaves |
| 🏘️ Weird Town | town rules, festivals, very large hats |

Rounds (3 by default, 2 optional): **Secret Personality** (chat while secretly playing a trait, then guess
who was who), **What On Earth?!** (solve a silly challenge with public roles, then vote) and
**Secret Situation** (a hybrid: solve it together while pushing a secret agenda). Points come from correct
guesses, playing your secret straight and winning votes, plus a shared "group plan" counter. Nobody is eliminated.

## Layout

- `src/shared/` is the game itself and has no UI: `content.ts` (concepts), `engine.ts` (rules, scoring, per-player
  views that hide other players' secrets), `api.ts` (request handling with optimistic concurrency), and the room
  stores (`memoryStore.ts` for tests/dev, `blobsStore.ts` for Netlify Blobs).
- `src/screens/` and `src/ui.tsx` are the React UI. The client polls the server every 2 seconds.
- `../netlify/functions/chaos.ts` is the Netlify Function (`/api/chaos`).

## Running it

```
npm install
npm run dev      # the dev server includes an in-memory copy of the API
npm test
npm run build
```

On Netlify the root build (`npm run build:chaos`) puts the app at `/chaos/` and the function stores rooms in
Netlify Blobs. Rooms expire after 6 hours of inactivity.

## Adding a concept

Add an entry to `CONCEPTS` in `src/shared/content.ts`: 2+ topics, 10+ secret personality cards, 2+ scenarios and
2+ hybrid situations. The tests check the minimums.

## Host code

Only people with the host code can create a room; everyone else joins with the 4-digit room code or QR code. The code is checked on the server (`DEFAULT_HOST_CODE` in `src/shared/api.ts`, currently `Chaos@2026`). To change it without editing code, set the `CHAOS_HOST_CODE` environment variable in Netlify.
