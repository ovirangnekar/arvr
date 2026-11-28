# Lantern Run

Mica is a cobalt jerboa with amber ears and a lantern-tipped tail. Walk the crossing at eye level. Dodge taxis and delivery trucks, keep your feet over drifting logs, duck under the hanging lantern or pass beside it, and collect spinning coins. Your score is the furthest logical lane reached plus coins. One contact with traffic, the lantern, open water or the boundary ends the run.

## Play

Open the bundled `play.html` on the phone. It contains the game and Three.js 0.180.0. The modular `index.html` entry point loads the same game from `src/main.js` and imports Three.js from jsDelivr. Both run over HTTPS. All original meshes, textures, signs and sounds are generated locally.

**Desktop.** With a current Node installation, run the following from the project folder. Open http://localhost:8080. Use Start run, WASD or arrow keys to walk, drag to look, Space to hop, Shift to duck, V to toggle orbit and R to retry. Touch controls are available in mobile practice. V puts Mica in the main view.

```sh
npm start
```

**Android Chrome / Quest Browser.** Select **Enter AR** and aim at bare floor. Move the phone slowly sideways to map the surface. Aim the ring at the desired starting spot, including a patch beside your feet. Gray means the new spot is being checked. When the ring is amber, confirm with **Place start** or controller select. A tap during a brief gap waits for a fresh measurement at the selected spot. The scanner automatically resumes as you aim around. The optional `?down` mode casts vertically below the original phone position and offers **Rescan floor** to choose another spot.

The course and start ring share one transform for the session. Step sideways and look back at the same floor mark before starting the run. With `?debug`, **Floor locked to XR anchor** means the runtime is tracking the placement. **Floor locked in room coordinates** means the game is holding the measured pose in local space. Tracking quality limits physical accuracy in both modes.

Allow about **4.8 metres forward plus turning room** between the first and last safe lanes. The traffic scenery extends sideways. You can play along the centre of the course and sidestep the lantern gate. Turn around at each end for a fresh leg and faster traffic. On a log, physically move sideways with the log; the spectator animal follows your tracked position. Practice carries keyboard riders with the log. The tap/trigger hop is an alternative to physically hopping. Both modes support crouching. Retry resets the score immediately; in AR it waits for the player to return to the start.

**Local HTTPS.** HTTP localhost is sufficient on the development computer. To serve to a phone on your LAN, use a certificate and key trusted by the phone for the server hostname.

```sh
TLS_CERT=cert.pem TLS_KEY=key.pem PORT=8443 node server.js
```

## Implementation

| File | Purpose |
| --- | --- |
| index.html | Responsive shell, controls, pinned Three.js import map |
| src/main.js | XR session lifecycle, fixed-step input, spectator render, in-world menus, pooling orchestration |
| src/ar/surfaces.js | Intersects the active ray with measured polygons and checks the nearest surface against native plane hits |
| src/ar/floor.js | Captures the scan origin, validates measurements, owns the course anchor and handles tracking resets |
| src/game/rules.js | Head capsule, deterministic traffic and river lanes, log support, coins, death, score, return crossings |
| src/game/art.js | Instanced voxel geometry, procedural pixel textures, original jerboa, projected contact shadows, sign bitmaps, particles, desktop room |
| src/audio/synth.js | Eight reusable oscillator voices, spatial panners, listener, melody and event tones |
| server.js | Static localhost or TLS development server |
| tests/rules.test.js | Six deterministic regression tests |
| tests/floor.test.js | Simulated XR frames for floor measurement, occlusion, placement and tracking recovery |

After editing the web source, run `npm ci` once in the repository, then `npm test` and `npm run build:play`. Commit the regenerated `play.html` with the source changes. The phone opens the committed page directly.

**Rendering and performance.** The main camera renders live. A separate 240 × 150 render target shows the avatar from a simulated spectator camera at up to about 12 Hz. All hazard meshes reuse instanced buffers. The simulation runs at 72 fixed steps per second, with bounded catch-up. The game requests a 72 Hz XR display mode when advertised. Debug overlays, UI changes, browser XR poses and Three.js internals may allocate. A steady 72 rendered FPS and zero heap allocations have not been established on a physical device.

The depth request enables Three.js's GPU depth-occlusion pass when the runtime supplies compatible GPU depth. Without it the game still plays. Safe islands use an alpha-clear framebuffer and local contact-shadow footprints, without an opaque floor mesh. Select **?debug** in the URL to see the floor-aligned grid, player capsule, collision volumes, depth status and measured FPS. The practice room only renders outside XR.

## Short test plan

1. Load in Chrome, start, walk, orbit, hop, crouch, mute and retry. Check the browser console.
2. Run npm test. It covers vehicle contact, river gaps, riding drift, coin de-duplication, gate height, 100 return legs and jump gravity.
3. On a device, scan a floor next to a table. Confirm on the floor, walk around the reticle, and verify that roads stay put and bare islands show the real floor. Interrupt tracking and resume.
4. Walk onto a river gap, retry on a log, then collect a coin and finish a leg. Turn physically as directed. Check score, sound direction, feedback and spectator motion.
5. Place a real chair between the camera and a virtual object. Check debug depth status and occlusion on hardware that exposes GPU depth. Record sustained FPS, heat and tracking for a five-minute run in both Android Chrome and Quest Browser.

## Five things most likely to break on a real device

1. A glossy or textureless floor can supply too few hits. Look at a seam or a printed page lying flat at the scan spot and move slowly. Placement checks six consistent surface readings. In aimed mode, short gaps preserve those readings as the ring moves over the same floor. A detected plane can supply the intersection only inside its measured boundary.
2. A labelled tabletop or two distinct, ambiguous heights block placement. A single unlabelled horizontal surface can still be a table. Confirm the ring visually over bare floor or use **Rescan floor**.
3. GPU depth and controller vibration depend on hardware, permissions and browser implementation. Look at the depth status and compare behind-chair occlusion.
4. The game pauses when it loses the camera or native anchor pose. On a reference-space reset it recovers from the same anchor or the supplied coordinate transform. If both are unavailable, it requests a new placement.
5. A 72 Hz simulation can exceed the phone's render budget under thermal load. Compare frame rate with debug off and on; try a shorter session before a live demo.

## Design decisions

- The game uses alternating outward and return crossings. Four lane advances per leg allow an unbounded score inside a bounded room.
- First person uses the real viewer position. The inset is an avatar reconstruction; no second camera or bystander recording is needed.
- Only the road and river occupy floor area in AR. A thin contact-shadow projection makes cars, coins and Mica read against the real surface.
- The simulation uses short synthesized notes and pooled particles for feedback. The scoreboard and reference-space grid are supplementary aids.
- The optional XR features are detected per session. The same placement code runs on the Galaxy A23, Galaxy M22 and other supported devices.

## What I would build next

1. Record five-minute frame-time traces on the M22 and Quest.
2. Size the crossing from the measured room boundary.
3. Add a seated reach-and-hop control scheme.
4. Tune log gaps from first-time player recordings.
5. Crossfade directional engine noise as trucks approach.
6. Add a night-market lane set with illuminated hazard markings.
7. Teach ducking with an optional practice gate.
8. Use a daily seed and a local best-score ghost.
9. Adapt spectator resolution to measured GPU load.
10. Add a co-located second-device spectator view.
