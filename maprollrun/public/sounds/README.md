# Optional sound files

The game makes all of its sounds itself, so nothing here is required.

To replace any sound with a real recording, put the file in this folder and list it in `manifest.json`, for example:

```json
{ "dice": "dice.mp3", "crash": "crash.mp3", "card-rain": "rain.mp3" }
```

Names you can use: `dice`, `crash` (you were hit), `thud` (someone else was hit), `alarm`, `whoosh`, `blocked`, `chime` (someone else found their key; the dice, car start, bus horn and crash files are already supplied; after the car or bus clip, footsteps carry the move to its destination), `keyfound` (you found your access key), `cardgain` (a card is dealt to you), `move-H` (footsteps), `move-C` (car), `move-B` (bus), `fanfare`, `tick`, `card-turbo`, `card-reverse`, `card-shield`, `card-invincible`, `card-rain`, `card-swap`, `card-miss`, `card-marsh`, `card-flood`.

Keep each file short (under about two seconds) and small. mp3 and ogg both work.
