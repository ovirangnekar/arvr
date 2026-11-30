# Lantern Run

Lantern Run is a small first-person AR lane-crossing game. Walk across roads, avoid moving cars and trucks, ride logs across rivers, collect coins, and try to reach the end of the course. The real room remains visible in AR. Roads, water, vehicles, logs, coins, and the character are generated from code.

This branch is the selected final web build. The game is available as a normal modular web app and as a single-file `play.html` build for simple hosting.

## Play the game

Open the deployed HTTPS URL on a supported browser and choose **Enter AR**. On desktop, the same page starts in a simulated room so you can try the controls without an AR device.

### Desktop and web controls

| Action | Control |
| --- | --- |
| Walk | WASD or arrow keys |
| Look around | Drag the game view |
| Hop | Space |
| Duck | Shift |
| Toggle orbit camera | V |
| Retry | R |
| Touch movement | On-screen directional buttons |

Use **Sound on** to enable generated music and effects. Browser audio starts only after a user gesture.

### AR setup

1. Open the page over HTTPS in a WebXR-capable browser.
2. Choose **Enter AR** and slowly move the phone to scan the floor.
3. Aim the reticle at a clear floor spot. When it turns amber, choose **Place start**.
4. Return to the start marker and walk through the crossing. The action button can trigger a hop.

AR support depends on the device, browser, camera permission, and WebXR features exposed by the runtime. Floor placement uses measured hits, with local-floor coordinates as the reference. Add `?debug` to show the plane diagnostics and FPS. Add `?down` to use the downward floor scan mode where supported.

## Run locally

Install Node.js, then run:

```sh
npm ci
npm start
```

Open `http://localhost:8080`. Localhost is treated as a secure context for desktop testing. To use a phone on the local network, serve with an HTTPS certificate trusted by that phone:

```sh
TLS_CERT=cert.pem TLS_KEY=key.pem PORT=8443 node server.js
```

## Deploy

`play.html` is the single-file build. It contains the bundled game code and the Three.js license notice. For a static host such as Vercel, place the file at the site root as `index.html`, or keep the name `play.html` and open that path directly. The modular app uses `index.html` with the `src/` files and loads Three.js from jsDelivr.

To rebuild the single-file version after changing source:

```sh
npm run build:play
```

Commit the updated `play.html` together with the source changes so the hosted build matches the source branch.

## Code map

| Path | What it does |
| --- | --- |
| `index.html` | Page shell, HUD, buttons, touch controls, and Three.js import map |
| `play.html` | Self-contained single-file build generated from the modular page and source |
| `src/main.js` | Creates the scene, handles controls and WebXR sessions, advances physics, and updates the HUD |
| `src/ar/floor.js` | Scans for a floor, validates placement, creates the anchor, and handles tracking resets |
| `src/ar/surfaces.js` | Compares native hit-test results with detected surface polygons |
| `src/game/rules.js` | Sets up lanes and movers, advances the game, checks collisions, and tracks score |
| `src/game/art.js` | Builds the voxel character, roads, rivers, logs, vehicles, coins, and desktop room with instanced meshes |
| `src/audio/synth.js` | Generates the music, coin and hop sounds, log knocks, and spatial audio with Web Audio |
| `scripts/build-play.js` | Bundles the modules into `play.html` and includes the Three.js license |
| `server.js` | Serves the project locally over HTTP or HTTPS |
| `tests/rules.test.js` | Checks deterministic lane generation, collisions, coins, boundaries, and jumping |
| `tests/floor.test.js` | Simulates XR frames to check floor scanning, placement, anchors, and recovery |

## How a run works

1. `Run.reset()` creates a repeatable lane layout from the run seed. Roads and rivers receive moving hazards. Safe lanes can contain coins.
2. `Run.tick()` advances the fixed-step simulation. It measures the player capsule against the active lane, then resolves traffic, river support, coins, score, and course completion.
3. `main.js` reads the viewer position in AR or keyboard movement in practice mode and feeds it into the same game rules.
4. `Art` reuses instanced geometry for the visible course, while `Synth` schedules generated sounds after the browser receives a user gesture.

Comments in the source describe the intent behind the game loop, floor checks, collision rules, rendering pools, and audio scheduling. Small statements remain uncommented where the code already explains itself.
