# Optional sound files

The game makes all of its sounds itself, so nothing here is required.

To replace any sound with a real recording, put the file in this folder and list it in `manifest.json`, for example:

```json
{ "dice": "dice.mp3", "crash": "crash.mp3", "card-rain": "rain.mp3" }
```

Names you can use: `dice`, `crash` (you were hit), `thud` (someone else was hit), `alarm`, `whoosh`, `blocked`, `chime` (key found), `cardgain` (a card is dealt to you), `fanfare`, `tick`, `card-turbo`, `card-reverse`, `card-shield`, `card-invincible`, `card-rain`, `card-swap`, `card-miss`, `card-marsh`, `card-flood`.

Keep each file short (under about two seconds) and small. mp3 and ogg both work.
