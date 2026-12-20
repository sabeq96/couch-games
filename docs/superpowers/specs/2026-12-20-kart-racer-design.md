# Kart racer — design

## Intent

A second game for the couch: a chaotic, easy-to-drive kart race for 2–4 people on one TV, in the spirit of Mario Kart. Each player gets their own view of the race (split screen) and drives by tilting their phone like a steering wheel, with three big buttons. Items from mystery boxes keep the race swinging. There are no art assets: everything is built in code from simple 3D shapes, with lighting, shadows and fog giving the depth.

## Goals

- 2–4 human players, split screen, one track, 3 laps, finishing order is the result.
- Steering that is easy and fun: tilt turns the kart relative to itself.
- Mystery boxes with five items: banana, bomb, rocket, shield, speed.
- Kart–kart contact (and contact with solid scenery, and bombs) is a fixed-force bump, not physics.
- A good-looking low-poly world: terrain, trees, rocks, shadows, fog. Random **day or night** each race.

## Non-goals

- Computer-driven karts; 1-player races.
- More than one track; track selection; track editor.
- Drifting, jumps, mini-turbos, ramps, real physics.
- Minimap. Sound. Phone vibration.
- Imported models/textures of any kind.

## Anti-goals

- Steering that feels twitchy or that needs practice before it's fun.
- Breaking "games are pure": race rules live in plain TypeScript with unit tests; Three.js only renders.
- Frame rate on a laptop dropping so far with 4 views that driving feels laggy (budget is the builder's, see Constraints).

## Approaches

- **A — Three.js renderer over pure rules (chosen by the user).** Rules module (karts, laps, items, bumps, standings) in plain TS, unit-tested like Pong's `PongMatch`, emitting events the renderer drains each frame. Three.js draws one scene into one canvas once per player camera using `setViewport`/`setScissor`. Low-poly primitives, one directional light with shadows, fog, vertex-coloured terrain.
- **B — Babylon.js.** Heavier engine with physics/editor/post-processing mostly unused; harder to keep rules separate. Rejected.
- **C — Excalibur with Mode-7 style fake 3D.** No new library, retro look, but split screen is hard in Excalibur (one camera per engine), no real shadows, and the custom shaders cost more than A. Rejected.

Three.js is added to `packages/games` with the npm CLI, following its official install guide. Excalibur stays for Pong.

## Phone controller: new `kart` layout

- New `ControllerLayout` value `"kart"` in `packages/games/src/types.ts`, and a new layout component in `apps/gamepad/src/layouts/`.
- Phone held in portrait (same as Pong's tilt). Reuses `gammaToTilt` (±60° full range) and the existing throttled tilt sending (~30/s).
- Three big buttons: **Gas**, **Brake**, **Item**. Gas and brake are hold buttons (send press and release); Item fires on press. Large enough to hit without looking; tilt indicator stays visible.
- Input shape (builder may refine): `{ tilt: number }` and `{ button: "gas" | "brake" | "item", down: boolean }`.
- **Heartbeat:** the kart layout keeps sending its full held state (tilt, gas, brake) at least ~5 times a second even when nothing changes. The game treats a kart whose input is older than ~1 s as released (no gas, no brake, tilt 0). *My call: a dropped phone can't send the gas release, and this keeps the fix inside the racer with no change to the platform contract.*
- Motion permission flow as for Pong.

## Driving rules

- **Steering:** turn rate ∝ tilt, with a small dead zone near flat, and reduced at top speed so it stays controllable. Steering only turns the kart while it is moving (reverse steers like a car).
- **Gas** accelerates to top speed; **brake** decelerates and, held at a stop, reverses slowly. Neither held: the kart coasts to a stop.
- **Off-road** (grass outside the road) caps speed lower; never stops the kart.
- **Solid scenery** (trees, rocks, track-edge barriers if any): touching one gives the fixed bump away from it.
- **Kart bump:** when two karts overlap they are pushed apart along the line between them by a fixed impulse (same strength every time) and lose some speed. No mass, no spin.
- Karts are circles in 2D for all collision purposes; the track is flat (height is only visual).

## Race

- Start grid behind the line in join order. Countdown 3-2-1-GO; inputs ignored until GO.
- Laps counted via ordered checkpoints, so cutting across the infield or reversing over the line doesn't count.
- Wrong-way indicator when driving backwards along the track for a while (builder may tune or drop if it costs much).
- Standings (1st–4th) live during the race: by laps, then checkpoint, then distance to next checkpoint.
- When the first player finishes 3 laps, the others get **30 s** to finish (builder may tune); then the race ends. Short pause on the final standings, then `ctx.end`.
- **Result:** `scores` in finishing order (unfinished players ordered by live standings). Score number = laps completed (3 for finishers). *My call: the existing Summary shows a number per player; laps is honest and needs no Summary change.*

## Items

Mystery boxes sit in rows across the track. Driving through one gives a random item if the player holds none; the box disappears and comes back after a few seconds. One item held at a time; Item button uses it.

Item odds favour players further back (rocket and speed likelier for last place, banana/bomb likelier for first). Exact table is the builder's.

| Item   | Use                                  | Effect on whoever it hits |
|--------|--------------------------------------|----------------------------|
| Banana | Dropped behind you; stays until hit  | Spin-out: loses control and most speed for ~1 s |
| Bomb   | Dropped behind you; stays until hit  | Fixed bump (same as a kart bump), then it's gone |
| Rocket | Fired; homes on the kart one place ahead (first place: flies straight ahead) | Spin-out; expires after a few seconds if it hits nothing |
| Shield | Active at once for several seconds   | Blocks the next banana/bomb/rocket hit, then breaks |
| Speed  | Instant boost for ~1.5 s             | — |

- Banana and bomb hit anyone, including the one who dropped them (after a short grace time so you don't hit your own).
- Limit how many dropped items can be on the track at once (oldest disappears).

## Screen

- 2 players: two side-by-side views. 3–4 players: 2×2. With 3 players the fourth quarter shows a **fixed high overview camera** of the whole track.
- Each view: chase camera behind and above its kart, smoothed. HUD per view: position (1st…4th), lap x/3, held item, and the player's name; a border in the player colour. Countdown and "FINISH" banners per view.
- Karts drawn in their player colour.

## Look

- Everything is built from primitives: karts (box body, cylinder wheels, driver sphere), trees (cone/sphere crowns on cylinder trunks, a few sizes/tints), rocks (low-poly icosahedra), mystery boxes (spinning cubes with a "?" drawn to a canvas texture, glowing), items as simple shapes.
- Terrain: a ground plane slightly rolling outside the track, vertex-coloured (grass shades, dirt near the road); the road a flat ribbon built from the track's centre-line points, with kerb stripes and a start/finish line.
- Flat/low-poly shading, one directional light casting shadows, hemisphere fill, distance fog.
- **Day:** blue sky, warm sun, long-ish shadows. **Night:** dark sky, moon light, karts with headlights or a glow, lamps along the track, glowing mystery boxes. Picked at random each race.
- Track is defined by a list of centre-line points (closed loop) plus width; the road, checkpoints, item box rows and scenery avoidance all derive from it.

## Platform changes

- `packages/games`: `kart` controller type and input types; new game folder (e.g. `packages/games/src/kart/`) registered in `games`. `minPlayers: 2`, `maxPlayers: 4`.
- `apps/gamepad`: new kart layout; register it in the layouts map.
- Docs: `GLOSSARY.md` (kart layout and race terms), `FEATURES.md` (feature lines for the racer, kart controller, items, day/night), `ARCHITECTURE.md` (Three.js as a renderer alongside Excalibur).

## Constraints

- `games` imports nothing from the repo; the gamepad imports only types from it.
- Rules testable without Three.js: steering, lap/checkpoint counting, standings, bumps, each item, end-of-race timeout.
- Fixed simulation step (or capped dt) so bumps and pickups don't tunnel through at low frame rates.
- 4 views on a typical laptop must stay smooth; the builder picks shadow map size, scenery count and pixel ratio to keep it so.
- A player who drops mid-race keeps their kart on track and it coasts to a stop (via the input heartbeat above; the game is never told about disconnects); rejoining by name gives control back (existing rejoin flow).

## Left to the builder

- All tuning numbers (speeds, turn rate, bump strength, timings, odds).
- Track shape, as long as it's a fun closed loop with a few curves of different tightness and room for 4 karts side by side.
- Exact shapes, colours and night lighting details.
- How rules expose state/events to the renderer.
