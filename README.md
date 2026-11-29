# Carrot Crossing

A first-person AR crossing game with an original blocky rabbit, carrot pickups, pastel traffic, grassy islands and a river with moving logs. Desktop practice opens in an angled overhead view. The course spans 4.8 metres and reverses direction after each crossing.

## Play in the browser

Serve this repository over HTTPS and open `play.html` on an AR-capable device. The launcher bundles the game and Three.js locally. `index.html` runs the same source with a Three.js import from jsDelivr.

1. Select **Enter AR** and move the phone slowly while looking at bare floor.
2. Aim at the starting spot. A gray ring indicates a provisional position. Confirm the amber ring with **Place start**.
3. Move to the ring and select **Start run**. Dodge traffic, collect carrots, ride logs and duck under or pass beside the hanging obstacle.
4. Turn around at the far island for the next crossing. Traffic gets faster.

The score combines lanes reached and collected carrots. Carrots retain the existing proximity pickup behavior. The current game uses continuous return crossings.

Floor placement uses measured surface hits and available plane polygons. A mapped lower floor blocks placement on elevated surfaces. If the runtime exposes no plane polygons, that comparison is unavailable. Tracking can still drift or pause on a physical device. Camera and anchor tracking errors remain visible in the interface.

## Local practice and development

Use Node.js with npm, then run these commands from the repository root.

```sh
npm ci --include=dev
npm test
npm start
```

Open http://localhost:8080/play.html. Use WASD or arrow keys to move, Space to hop, Shift to duck, V to switch between overhead and first-person views, and R to retry. Drag to look in first person. Mobile practice has directional buttons.

After changing the browser source, rebuild and commit the phone launcher.

```sh
npm run build:play
```

The development computer can use HTTP localhost. Phone AR requires HTTPS. For a trusted local certificate, supply `TLS_CERT`, `TLS_KEY` and optionally `PORT` to `server.js`.

## Diagnostics

Append `?debug` to see floor measurements, tracking status, frame rate, collision wireframes, the floor grid and the spectator inset. The inset's additional render pass runs only in debug mode.

Append `?down` for the alternate fixed gravity ray, or `?debug&down` for both options. The default ray follows where the phone is aimed.

The automated tests cover gameplay, floor placement, intermittent hit gaps, elevated surfaces, anchor recovery and alignment of the visible course surfaces. Physical A23/M22 tracking and sustained performance require on-device testing.

## Source map

| Path | Purpose |
| --- | --- |
| `src/main.js` | Rendering, input, AR session and game interface |
| `src/ar/floor.js` | Placement confidence, reticle and anchored course |
| `src/ar/surfaces.js` | Measured surface intersections and floor selection |
| `src/game/art.js` | Instanced voxel models and scenery |
| `src/game/rules.js` | Crossing rules and scoring |
| `src/audio/synth.js` | Generated sound effects |
| `scripts/build-play.js` | Self-contained phone launcher |
| `tests/` | Gameplay and simulated XR regressions |
| `floor-check.html` | Standalone floor diagnostic |

## Native Unity version

The repository also contains a separate native Unity implementation under `Assets/`, `Packages/` and `ProjectSettings/`. Its setup and APK instructions are in [UNITY.md](UNITY.md). The browser artwork and launcher are maintained independently from that version.
