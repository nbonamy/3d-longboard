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

You launch at 86 km/h. Tap to trim your line or hold to carve. When you let go, the board keeps its heading. Steer back to straighten up. Tuck on clear stretches. Gold arrows show which way the road bends and how tight the turn is.

Steer as you start a slide to choose the planted hand. Use a short slide to trim speed or hold through the bend for a long drift. Lean into the slide to shed more speed, countersteer to carry more pace, and release to grip the road again.

Pick a side around the parked vans, follow the arrows through the lane closures and keep right when the car approaches. Tucking lets you squeeze through a smaller gap. A close pass shows your clearance. After a collision, Enter retries from a clear approach with the clock carried over. R always starts a fresh run.

## Production preview and checks

```sh
npm test
npm run build
npm run preview
```

The [preview](http://127.0.0.1:4197/) serves the relative build from `dist/`. Append `?basic` for lighter rendering. Run `npm run smoke` in another terminal for two full browser rides using keyboard and emulated multitouch. It checks the rendered camera and joint transforms, captures frames in `.check/screens` and exercises recovery, finish and restart. See [AGENTS.md](AGENTS.md) for engine setup.

## Credits

Cape Alora, the athlete, rig, clothing, board, vehicles, vegetation, textures, lettering, interface and synthesized audio are original to this game. The reference footage informed the light, pacing and stance only. All models and scenery are generated locally with the shared [3D engine](https://github.com/nbonamy/3d/tree/14e14fc10b7ba93fee6ff4031df88bb6f9faf3b6). Three.js, Inter and Barlow Condensed ship with the game. See [third-party notices](public/ThirdPartyNotices.txt).
