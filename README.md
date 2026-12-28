# Rough Air

A cinematic airliner game that runs in the browser, on desktop and phone. Fly passenger jets across Africa through lightning, harmattan dust, ice, waterspouts and engine failure, then get graded on the landing.

## The flight simulator

**Flight simulator** on the menu puts you in the left-hand seat of the Kite 220, which flies like a Boeing 737-800. It is a game and is not approved for pilot training.

- **Nineteen exercises** in four groups, in the order they are taught: first flights, four airfields, bad weather, and when things go wrong. Each has a short brief, the speeds, and a co-pilot who can show it before you try. 80% passes, and the next one is marked for you.
- **Free flight** lets you pick the place, the weather, the weight and what goes wrong.
- **New to flying:** a co-pilot shows every move with a hand signal and one short order, lights up the control to use, holds the plane steady when you let go, and can take over at any time.
- **Pilot:** raw controls with trim, flaps, speed brakes, rudder, autobrake, autopilot, autothrottle, ILS approaches, take-off and landing speeds by weight, engine failures and wind.
- **Pause** has an instructor panel: go back to 8 or 4 miles out, change the wind, or fail an engine.
- **Along the bottom** are your hands on the control wheel and the thrust levers, which you can drag, and the figures that matter: speed against its limits, height, climb, distance, line, path and wind. **H** hides it all, **M** shows the speeds card.
- **Real places:** Lagos, Kano, Jos, Kilimanjaro, Cape Town, and Dar es Salaam to Zanzibar are drawn from open maps: the real runways, taxiways, terminals, roads, coast and hills. [MAPS.md](MAPS.md) lists the sources, their licences and what is made up.
- After each flight you get a mark for every part of it, a list of what happened and when, and your approach drawn against the ideal path.

Press **K** in flight for every key. The career and the daily storm keep their own flight model, so scores and the world board are unchanged. Every flight now starts in the pilot's seat; Settings can change that.

## On a phone

- **Either way up.** Sideways gives the widest view: wheel under the left thumb, thrust levers under the right, figures and buttons in one low strip. Only the buttons that mean something now are shown. Computers and tablets keep their own layout.
- **Install.** The page offers it when it opens on a phone. Android's browsers have an install window that the button opens, once the player has been on the page for about half a minute. An iPhone has none, so the steps are written out. Inside another app, such as Instagram, it says how to get to the browser. Whoever says no is asked again after a week, three times at most.
- **Tilt steering** is in Settings and on the pause screen. It is off until chosen. The way the phone is held at the start is level, and a button in flight resets it.
- **Habits.** The screen stays on in flight and only then, sound comes back after a call, Back pauses a flight, and a flight survives the phone taking the picture away to free memory.
- **Downloads** are kept on the phone by `sw.js`, so the next visit starts quickly and works with no connection, apart from the world board. Raise `data-v` and every `?v=` in `index.html` with each release, as before: that is what replaces the kept files.

## Play it locally

There is no build step. Serve the folder and open it:

```
npx serve .
```

That runs the game without the world board. For the board as well, use `npx vercel dev` with a `DATABASE_URL`.

## Put it online

Vercel deploys every push to `main`. The game itself needs no settings. The world board needs a database:

1. In Vercel, open the project, then Storage, then create a Neon database and connect it to this project.
2. Redeploy, so the new `DATABASE_URL` setting is picked up.

The tables are created on first use. Without a database the game still plays, and the world board says it is not switched on yet.

## How the world board works

- **Captains** sign in with a name and password. The server stores the name, a salted hash of the password, saved progress and landing scores. No email is collected.
- **Forgotten passwords:** the captain answers the security question they chose at sign-up. The answer is stored hashed, and six wrong answers lock it for a day. The questions are `ASK` in `game.js`: add new ones at the end only, and raise `QUESTIONS` in `api/pilot.js` to match.
- **Helping someone who emails you:** first check they own the account, for example by asking which planes they have or their best score. Then run this in the Neon SQL editor with their name in lower case and a code you make up (at least 6 characters), and send them the code. They choose "Forgot password", then "I have a code".

  ```sql
  update pilots set reset_code = 'make-up-a-code', reset_until = now() + interval '2 days' where lname = 'their name';
  ```

- **Scores are checked.** The game records the controls for each daily flight, and the server flies them again with the same `sim.js`. Only the score worked out there counts. This stops edited scores, though not a program that really flies the plane.
- **Three landings a day** count for each captain, and the best one is shown.
- **Changing the flight model:** raise `VERSION` in `sim.js` whenever a change could alter a score, so old pages are asked to reload.
- **Hiding a captain:** run `update pilots set hidden = true where lname = 'the name in lower case';` in the Neon SQL editor.

## Controls

| | Steer | Thrust | Other |
|---|---|---|---|
| Keyboard | Arrow keys | W and S | C camera, Esc pause, R restart |
| Phone | Drag on the left | Slide on the right | Camera and pause buttons |
| Phone, simulator | Drag the control wheel | Drag the levers | Drag the picture to look around |
| Phone, tilting | Tilt it like a control wheel | As above | The level button makes how you hold it now straight ahead |
| Gamepad | Left stick | Triggers | |

## Files

| File | What it holds |
|---|---|
| `index.html` | Every screen and its styling |
| `sim.js` | Routes, weather, terrain heights, flight physics, scoring, autopilot. No graphics |
| `jet.js` | The simulator's flight model, autopilot, co-pilot, places and weather. No graphics |
| `surfaces.js` | Ground, leaf, cloud and light textures, painted by the game as it opens. Nothing extra to download |
| `world.js` | Everything drawn in 3D outside: aircraft, land, sea, sky, storms, film effects |
| `realmap.js` | Loads the real places from `maps/` and draws their airports, roads and houses |
| `airport.js` | The opening screen: a working Lagos airport, seen from one part after another |
| `maps/` | One packed map for each place, and the credits page |
| `tools/` | Makes the files in `maps/` from the open data |
| `cockpit.js` | The flight deck: windows, panels, live screens, moving controls |
| `hands.js` | The small live pictures: the captain's hands and the co-pilot who signals |
| `school.js` | The exercises, the co-pilot's signals and how a flight is marked. No graphics |
| `phone.js` | Everything only a phone needs: full screen, installing, tilt, staying awake, sound after a call |
| `sw.js`, `manifest.webmanifest` | Keep downloads on the phone, and describe the game to its home screen |
| `classroom.js` | The panel for choosing an exercise, and the debrief |
| `flightdeck.js` | The simulator's controls, dashboard, lessons, call-outs and warnings |
| `game.js` | Menus, controls, sound, cameras, saving, daily storm, challenge codes |
| `api/` | Sign-in, saved progress and the world board |
| `art/` | Loading-screen pictures, rendered by the game itself |

## Common changes

- **Share banner:** replace `share.jpg` (1200 by 630, under about 300 KB). If the site's address changes, update the `og:` and `twitter:` lines at the top of `index.html`.
- **Routes and weather:** edit `STAGES` in `sim.js`.
- **Aircraft handling and unlocks:** edit `PLANES` in `sim.js`. Their shapes and colours are in `SHAPE` in `world.js`.
- **Simulator places, weather and flights:** edit `PLACES`, `WEATHER` and `BEGIN` in `jet.js`. The aircraft's numbers are in `AC` at the top.
- **Real maps:** edit `tools/places.json` and run `tools/bake.py`, as MAPS.md explains.
- **Opening screen:** each scene is one function in `airport.js`.
- **Exercises:** edit `EXERCISES` in `school.js`. The pass mark is `PASS`, and `debrief` holds the marking.
- **Light and mood of each weather type:** edit `LOOKS` in `world.js`.

## Good to know

- Progress is saved in the browser, and online too once a captain signs in.
- The daily storm is generated from the date, so every player gets the same one.
- Challenge codes are worked out in the browser, so they can be faked. The world board can't be faked that way.
- All textures are made in code, so there are no outside pictures to license. The map data has its own licences and must keep its credit: see MAPS.md.
- On Automatic, the picture steps down by itself when a machine can't keep up (`STEPS` in `game.js`) and starts near that level next time.
- **When you publish a change, raise the version number in `index.html`:** `data-v` on the first line and every `?v=` on the script line, all to the same number. Players with an old tab open are then moved to the new version, and nobody gets a mix of old and new files.
- With a mouse, the control wheel and thrust levers sit together in the middle, and rolling the mouse wheel moves the thrust while you steer. With touch, one sits at each edge.
- three.js 0.160.0 and the Saira typeface load from jsDelivr.

## The two pilots

`pilots.js` puts the captain and the co-pilot in the cockpit. Each arm bends at the elbow to reach whatever the hand is working. `flightdeck.js` decides who has a hand where (`limbs`): the captain's left hand holds the wheel, and the right hand is on the thrust levers from the start of the take-off to V1, on the wheel after that, and back on the levers for the approach. The pilot who is not flying moves the wheels and flaps. The small pictures in `hands.js` follow the same rule, so there is only ever one right hand.

The outside camera is `view.swing(turn, tilt, distance)` in `world.js`.

## The voices in the cockpit

Three voices, as in a real 737: the co-pilot, the aircraft's own warning voice, and the tower. Who says what, and how urgent it is, is in `voice.js`.
Only one speaks at a time. A warning cuts in on a call, a call cuts in on teaching, and a new height replaces an old one.

- `node tools/voice.js script script.txt` writes the text to record, with the pauses in it.
- `node tools/voice.js cut <folder>` cuts the recordings into clips, evens out their loudness and packs them into `voice/`. It needs `ffmpeg`, and says which lines to check by ear.

A line with no clip is read by the browser's own voice. The tower stays quiet until it has clips. Nothing is sent to a voice service while anyone plays.

The recordings were made with ElevenLabs on a paid plan: Muyiwa is the co-pilot and Vector is the aircraft. They are computer-made voices.
