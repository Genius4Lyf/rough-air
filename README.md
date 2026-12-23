# Rough Air

A cinematic airliner game that runs in the browser, on desktop and phone. Fly passenger jets across Africa through lightning, harmattan dust, ice, waterspouts and engine failure, then get graded on the landing.

## Play it locally

There is no build step. Serve the folder and open it:

```
npx serve .
```

## Put it online

It is a static site. On Vercel, import this repository, choose "Other" as the framework, and leave the build command and output folder empty.

Once it is on its own address, "Challenge a friend" copies a link that opens the challenge directly, in place of a code.

## Controls

| | Steer | Thrust | Other |
|---|---|---|---|
| Keyboard | Arrow keys | W and S | C camera, Esc pause, R restart |
| Phone | Drag on the left | Slide on the right | Camera and pause buttons |
| Gamepad | Left stick | Triggers | |

## Files

| File | What it holds |
|---|---|
| `index.html` | Every screen and its styling |
| `sim.js` | Routes, weather, terrain heights, flight physics, scoring, autopilot. No graphics |
| `world.js` | Everything drawn in 3D: aircraft, cockpit, land, sea, sky, storms, film effects |
| `game.js` | Menus, controls, sound, cameras, saving, daily storm, challenge codes |
| `art/` | Loading-screen pictures, rendered by the game itself |

## Common changes

- **Routes and weather:** edit `STAGES` in `sim.js`.
- **Aircraft handling and unlocks:** edit `PLANES` in `sim.js`. Their shapes and colours are in `SHAPE` in `world.js`.
- **Light and mood of each weather type:** edit `LOOKS` in `world.js`.

## Good to know

- Progress is saved in each player's browser only. There are no accounts or shared leaderboard yet.
- The daily storm is generated from the date, so every player gets the same one without a server.
- Scores are calculated in the browser, so challenge codes can be faked by someone determined. A public leaderboard would need checks on a server.
- three.js 0.160.0 and the Saira typeface load from jsDelivr.
