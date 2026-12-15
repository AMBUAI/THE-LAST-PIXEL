# LAST PIXEL

A minimalist survival arcade game. One glowing pixel, an arena that keeps getting less safe, and a story hidden behind the signal.

## Run it

For normal play, open `index.html` in a modern desktop or mobile browser. No build step or dependencies are required.

For the full PWA experience (install prompt, manifest, service worker and offline play), serve the folder over **HTTPS** or **localhost** — service workers are blocked on `file://`. For example:

```bash
npx serve .
```

Then open the printed `http://localhost:...` URL. To deploy, upload this folder to any static host with HTTPS.

## PWA files

- `manifest.json` — app name, standalone display, theme colors and 192/512 px icons.
- `sw.js` — caches the HTML, CSS, JS, manifest and icons; also caches audio/model/texture files on first request if you add them later.
- `icons/icon-192.png`, `icons/icon-512.png` — generated from the supplied artwork's black-box crop.

Bump `CACHE_VERSION` in `sw.js` whenever you change game files so returning players receive the update.

## Controls

| Action | Desktop | Mobile |
| --- | --- | --- |
| Move | WASD / Arrow keys | Drag the joystick |
| Dash | Space or Shift | Dash ability button |
| Shield | Q | Shield ability button |
| Slow motion | E | Slow ability button |
| Teleport | F | Blink ability button |
| Pause | Esc or P | Pause button in HUD |
| Mute | M | Sound button |

All abilities recharge on timers and unlock as you survive. The game is fully playable without using them.

## Modes

- **Survival** — endless escalation with stage messages every 15–30 seconds.
- **Time Attack** — survive 2 minutes.
- **Hidden Challenge** — unlocked after the 90-second twist. A designed arena with a seeded, replayable hazard pattern.

## Technical notes

- Fixed 60 Hz simulation with sub-stepped collision checks (no tunnelling at dash speed).
- Logical arena is always 960 × 600; the canvas scales to the screen.
- Seeded PRNG drives all gameplay randomness. Replaying a challenge seed reproduces the same hazard schedule.
- Capped spawn rate, per-hazard-type limits and a global active-hazard cap.
- Procedural Web Audio chiptune music and SFX; intensity rises with the hazard count.
- Progress, unlocks and cosmetics are stored in `localStorage`.
