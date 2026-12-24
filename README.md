# Sundive

Ride the coast road down Cape Alora. The 1.64 km descent drops 313 metres from the bluffs to the lighthouse. Your best time stays in this browser.

## Play locally

Use Node.js 22.12 or newer and a WebGL 2 browser.

```sh
npm ci
npm run dev
```

Open [the local game](http://127.0.0.1:5197/). Enter starts a ride. Touchscreens show separate steering and stance controls so you can use both thumbs.

| Action | Keys |
| --- | --- |
| Carve | ← / → or A / D |
| Tuck | ↑ or W |
| Slide | Space, ↓ or S |
| Pause or resume | Esc or P |
| Restart | R |
| Sound or full screen | M or F |
| Toggle FPS counter | Backquote |

You launch at 86 km/h. Tap to trim your line or hold to carve. When you let go, the board keeps its heading. Steer back to straighten up. Tuck on clear stretches. Gold arrows show which way the road bends and how tight the turn is.

Steer as you start a slide to choose the planted hand. Use a short slide to trim speed or hold through the bend for a long drift. Lean into the slide to shed more speed, countersteer to carry more pace, and release to grip the road again.

Pick a side around the parked vans, follow the arrows through the lane closures and keep right when the car approaches. Tucking lets you squeeze through a smaller gap. A close pass shows your clearance. If you hit an obstacle or run off the road, you keep rolling on a clear line. Each miss adds two seconds to the clock. R starts a fresh solo run.

The clock stops at the finish line. You can ride again immediately while the camera follows the board past the lighthouse. Turn on reduced motion in your system settings before opening the game to hold the menu and finish shots still and disable motion blur.

## Multiplayer

Open the same game in two browser windows. Choose **Multiplayer → Create room** in one. Tap the six-character code to copy it, then enter it under **Join with a code** in the other. The host selects **Start race**. Both boards roll on Go.

You wear orange. Your rival wears blue. Tuck close behind them to draft, then pull out to pass. Riders can pass through each other.

Either rider can pause. The host resumes after a pause or brief disconnect. The first rider across the line can watch the other finish. The fastest time including penalties wins. **Rematch** keeps the room and swaps starting sides. Race times stay separate from your solo best.

Local multiplayer uses the shared room library from the sibling `3d-games-server` checkout. See [local setup](AGENTS.md). Solo runs work offline.

## Production preview and checks

```sh
npm test
npm run build
npm run preview
```

The [preview](http://127.0.0.1:4197/) serves the relative build from `dist/`. Append `?basic` for lighter rendering. Run `npm run smoke` in another terminal for two full browser rides using keyboard and emulated multitouch. It checks the rendered camera and joint transforms, captures frames in `.check/screens` and exercises recovery, finish and restart.

Run `npm run multiplayer:test` to race two independent Chromium players in real time. It checks the shared start, drafting, recovery, finish, rematch and disconnections. Captures go to `.check/multiplayer`.

## Credits

Cape Alora, the athlete, rig, clothing, board, vehicles, vegetation, textures, lettering, interface and synthesized audio are original to this game. The reference footage informed the light, pacing and stance only. All models and scenery are generated locally with the shared [3D engine](https://github.com/nbonamy/3d/tree/61b9c425d6eecedae8ccd672ae1f73f60ad6ef2c). Three.js, Inter and Barlow Condensed ship with the game. See [third-party notices](public/ThirdPartyNotices.txt).
