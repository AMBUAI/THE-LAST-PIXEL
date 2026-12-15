# LAST PIXEL

A minimalist survival arcade game. One glowing pixel, an arena that keeps getting less safe, and a story hidden behind the signal.

## Run it

For normal play, open `index.html` in a modern desktop or mobile browser, or start the local server:

```bash
npm install
npm run dev
```

To generate the production `dist/` directory for static hosting (such as Vercel):

```bash
npm run build
```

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
