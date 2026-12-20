# Kart Racer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A 2–4 player split-screen kart racer on one track (3 laps, items, random day/night), driven by a new tilt + Gas/Brake/Item phone controller.

**Architecture:** Pure, unit-tested race rules in `packages/games/src/kart/` (track geometry, kart driving, race, items) that emit events, like Pong's `PongMatch`. A Three.js layer draws one scene into one canvas once per view (`setViewport`/`setScissor`), with a DOM HUD on top. The gamepad gets a `kart` layout.

**Tech Stack:** TypeScript, Three.js (new, in `@couch/games`), Vue 3 + daisyUI (gamepad), vite-plus (`vp test`, `vp check`).

**Spec:** `docs/superpowers/specs/2026-12-20-kart-racer-design.md`

## Global Constraints

- `packages/games` imports nothing from the repo; the gamepad imports only types from `@couch/games`.
- Rules modules (`track.ts`, `kart.ts`, `items.ts`, `race.ts`) never import `three`.
- Three.js is installed with the npm CLI (`npm install three -w @couch/games` and `npm install -D @types/three -w @couch/games`), after reading the official install page (threejs.org/docs/#manual/en/introduction/Installation). Never edit `package.json` dependencies by hand.
- Game definition: `id: "kart"`, `name: "Kart"`, `minPlayers: 2`, `maxPlayers: 4`, `controller: "kart"`.
- 3 laps. Finish timeout 30 s after the first finisher. Result `scores` in finishing order, `score` = finishing place 1…n.
- Disconnects: no special handling.
- Units: metres and seconds. Rules work on a 2D plane `{ x, y }`; the renderer maps rule `(x, y)` to Three `(x, 0, y)`. Heading `h` means forward `(cos h, sin h)`; **tilt > 0 (phone tilted right) increases heading**, which with that mapping and a camera behind the kart is a right turn on screen.
- Tests use `import { describe, expect, it } from "vite-plus/test"` and a seeded/fixed `random` passed into constructors (as Pong does).
- Bump root `package.json` `version` (0.1.0 → 0.2.0) — CI rejects PRs to `main` without it.
- Commit messages end with the session's attribution lines.

## Review Focus

1. **Steering at full tilt and top speed** stays controllable — turn rate shrinks with speed. Test in Task 3 (`turns slower at top speed`).
2. **Karts pinned together** (two karts, or kart against tree) must separate, not jitter or pass through. Test in Task 4 (`overlapping karts end separated`, `kart never ends inside a tree`).
3. **Reversing over the finish line and driving forward again** must not count a lap. Test in Task 4.
4. **A long frame** (`update(0.5)`) must not let a kart skip a banana or a box. Test in Task 5 (`long frame still hits banana`).
5. **Input before GO, from unknown ids, or malformed** is ignored without throwing. Test in Task 4.

---

## File Structure

```
packages/games/src/types.ts           + "kart" layout, KartInput
packages/games/src/index.ts           register kart
packages/games/src/kart/
  track.ts        track centre line, locate/pointAt, checkpoints, grid, box rows, scenery   (pure)
  kart.ts         Kart state + driveKart() one-step driving model                           (pure)
  items.ts        item kinds, rollItem() odds                                               (pure)
  race.ts         Race: countdown, inputs, laps, standings, bumps, boxes, items, result     (pure)
  *.test.ts
  views.ts        viewRects() split-screen layout (pure, tested) + chase camera helper
  world.ts        Three scene: terrain, road, scenery, lights, day/night
  actors.ts       Three meshes for karts, boxes, traps, rockets; sync from Race each frame
  hud.ts          DOM HUD per view; formatPlace() (pure, tested)
  index.ts        GameDefinition wiring
apps/gamepad/src/layouts/KartLayout.vue   tilt bar + Gas / Brake / Item
apps/gamepad/src/App.vue                  register layout
apps/gamepad/src/session.ts               sendInput accepts KartInput
```

---

### Task 0: Toolchain

- [ ] **Step 1:** Ensure Node ≥ 26.15 and npm ≥ 11.6 (repo `engines`/`devEngines`); install them if `node -v` / `npm -v` are older.
- [ ] **Step 2:** `npm ci` at the repo root. Expected: exits 0.
- [ ] **Step 3:** `npx vp run -r test`. Expected: all existing tests pass (baseline).

---

### Task 1: Kart controller (contract + phone layout)

**Files:**
- Modify: `packages/games/src/types.ts`, `packages/games/src/index.ts` (export type), `apps/gamepad/src/session.ts`, `apps/gamepad/src/App.vue`
- Create: `apps/gamepad/src/layouts/KartLayout.vue`

**Interfaces:**
- Produces:
  ```ts
  export type ControllerLayout = "tilt" | "dpad" | "kart";
  export type KartButton = "gas" | "brake" | "item";
  export type KartInput = TiltInput | { button: KartButton; down: boolean };
  ```
  `sendInput(data: TiltInput | DpadInput | KartInput): void`

- [ ] **Step 1:** Add the types above to `types.ts`; export `KartInput`, `KartButton` from `index.ts`.
- [ ] **Step 2:** `KartLayout.vue`: portrait. Top: the same tilt bar as `TiltLayout.vue`, using `gammaToTilt` and the same `throttle(…, 34)` sender of `{ tilt }`. Below: **Item** (full width, mid-height) and a bottom row of **Brake** (left) and **Gas** (right, larger). Gas/Brake send `{ button, down: true }` on `pointerdown` and `{ button, down: false }` on `pointerup`, `pointercancel` and `pointerleave`; Item sends `{ button: "item", down: true }` on `pointerdown` only. All buttons `touch-none select-none`, at least 96 px tall; pressed state visibly darker. On unmount, send `down: false` for any held button and cancel the throttle.
- [ ] **Step 3:** Register `kart: KartLayout` in `App.vue`'s `layouts` map; widen `sendInput`'s parameter.
- [ ] **Step 4:** `npx vp check` and `npx vp run -r test`. Expected: both pass (the `Record<ControllerLayout, Component>` map now fails to type-check without the entry — proof the wiring is complete).
- [ ] **Step 5:** Commit `Kart: phone controller with tilt, gas, brake and item`.

---

### Task 2: Track geometry

**Files:** Create `packages/games/src/kart/track.ts`, `packages/games/src/kart/track.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface Vec2 { x: number; y: number }
  export const TRACK: { width: 14; points: ReadonlyArray<Vec2> };   // control points, closed loop
  export const TRACK_LENGTH: number;                                // m along the centre line
  export const CHECKPOINTS = 8;
  export function pointAt(along: number): { pos: Vec2; heading: number }; // along wraps mod TRACK_LENGTH
  export function locate(p: Vec2): { along: number; lateral: number };    // along in [0, TRACK_LENGTH); lateral signed, + = right of travel
  export function onRoad(p: Vec2): boolean;                               // |lateral| <= TRACK.width / 2
  export function checkpointOf(along: number): number;                   // floor(along / (TRACK_LENGTH / CHECKPOINTS))
  export function gridSlots(count: number): Array<{ pos: Vec2; heading: number }>;
  export const BOX_ROWS: ReadonlyArray<Vec2>;                             // all box positions
  export interface Obstacle { kind: "tree" | "rock"; pos: Vec2; radius: number; scale: number }
  export const SCENERY: ReadonlyArray<Obstacle>;
  ```

Control points (start/finish at the first, travel toward the second):

```ts
[[0,-60],[60,-62],[100,-45],[110,-10],[85,10],[50,15],[35,40],[55,65],[40,85],
 [0,80],[-40,85],[-80,70],[-105,35],[-100,-10],[-75,-45],[-40,-60]]
```

The centre line is a closed Catmull-Rom spline through these, sampled every ~1 m into a polyline; `along` is arc length from point 0. `gridSlots`: 2 abreast (lateral ±3.5 m), rows 4 m apart, first row 4 m behind the line, all facing the line's heading. `BOX_ROWS`: rows at 20 %, 50 %, 80 % of the length, 4 boxes evenly across the width. `SCENERY`: generated once from a fixed-seed PRNG (e.g. mulberry32(7)): ~160 trees and ~30 rocks in a box 60 m around the track's bounds, rejected if `|lateral| < TRACK.width / 2 + 4`.

- [ ] **Step 1: Write the failing tests** in `track.test.ts`:
  - `pointAt(0).pos` is within 0.5 m of `(0,-60)` and its heading is within 0.2 rad of 0.
  - `locate(pointAt(a).pos).along` ≈ `a` (±1 m) for `a` in `[0, 0.25L, 0.5L, 0.9L]`, and `lateral` ≈ 0.
  - A point 5 m right of `pointAt(a)` (rotate heading by +π/2) has `lateral` ≈ +5 and `onRoad` true; 10 m right has `onRoad` false.
  - `checkpointOf(0) === 0`, `checkpointOf(TRACK_LENGTH - 0.01) === CHECKPOINTS - 1`.
  - `gridSlots(4)`: 4 distinct slots, pairwise ≥ 3 m apart, all `onRoad`, all with `checkpointOf(locate(pos).along) === CHECKPOINTS - 1` (behind the line).
  - `BOX_ROWS.length === 12`, all on road.
  - No overlap: every scenery item has `|locate(pos).lateral| >= TRACK.width / 2 + 4`.
  - Road doesn't touch itself: for centre-line samples `i, j` more than 40 m apart along the track, distance ≥ `TRACK.width + 4`.
- [ ] **Step 2:** `npx vp test run packages/games/src/kart/track.test.ts` → FAIL (module missing).
- [ ] **Step 3:** Implement `track.ts` per the interfaces. If the no-overlap test fails, nudge control points (keep the shape's spirit: two long straights, a hairpin at the east end, an S through the middle).
- [ ] **Step 4:** Re-run → PASS.
- [ ] **Step 5:** Commit `Kart: track centre line, checkpoints, grid, boxes and scenery`.

---

### Task 3: Kart driving model

**Files:** Create `packages/games/src/kart/kart.ts`, `kart.test.ts`

**Interfaces:**
- Consumes: `Vec2` from `track.ts`.
- Produces:
  ```ts
  export type ItemKind = "banana" | "bomb" | "rocket" | "shield" | "speed"; // defined here; items.ts re-uses it
  export interface Controls { tilt: number; gas: boolean; brake: boolean }
  export interface Kart {
    id: string; pos: Vec2; heading: number; speed: number;   // speed signed, m/s, + forward
    push: Vec2;            // bump velocity, decays
    controls: Controls;
    spin: number;          // s of spin-out left; controls ignored while > 0
    boost: number;         // s of speed item left
    shield: number;        // s of shield left
    item: ItemKind | null;
    lap: number; nextCheckpoint: number; finishedAt: number | null;
  }
  export const KART = {
    radius: 1, maxSpeed: 24, accel: 18, brake: 30, reverseMax: 6, drag: 8,
    offRoadMax: 12, turnLow: 2.4, turnHigh: 1.3, deadZone: 0.08,
    boostMax: 36, spinDrag: 30, pushDecay: 6,
  };
  export function newKart(id: string, pos: Vec2, heading: number): Kart;
  export function driveKart(k: Kart, dt: number, offRoad: boolean): void; // mutates
  ```

Rules for `driveKart`: gas → speed += accel·dt up to cap; brake → if speed > 0 decrease by brake·dt, else down to −reverseMax; neither → speed moves toward 0 by drag·dt. Cap = `boost > 0 ? boostMax : offRoad ? offRoadMax : maxSpeed` (speed above an off-road cap drops toward it at `brake`). Turn: `t = |tilt| < deadZone ? 0 : tilt`; rate lerps `turnLow → turnHigh` by `|speed| / maxSpeed`; `heading += t · rate · min(1, |speed| / 4) · sign(speed) · dt`. While `spin > 0`: controls ignored, speed toward 0 at `spinDrag`. Position += (forward·speed + push)·dt; `push` decays toward 0 at `pushDecay` per s (exponential). Timers `spin`, `boost`, `shield` count down to 0.

- [ ] **Step 1: Failing tests:** accelerates with gas and caps at `maxSpeed`; coasts to exactly 0 (never negative) without input; brake then reverse caps at `-reverseMax`; off-road caps at `offRoadMax`; `tilt 0.05` doesn't turn; `tilt 1` at speed 10 increases heading; no turn at speed 0; reversing with `tilt 1` decreases heading; **`turns slower at top speed`** (heading change per second at maxSpeed < at speed 6); spin ignores gas and slows; boost allows > maxSpeed up to boostMax; push moves the kart and decays.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `Kart: driving model`.

---

### Task 4: Race core (countdown, input, laps, standings, bumps, result)

**Files:** Create `packages/games/src/kart/race.ts`, `race.test.ts`

**Interfaces:**
- Consumes: Tasks 2–3.
- Produces:
  ```ts
  export const RACE = { laps: 3, countdown: 3, finishTimeout: 30, step: 1 / 120, bump: 8, bumpKeep: 0.6 };
  export type RaceEvent =
    | { type: "go" }
    | { type: "lap"; kartId: string; lap: number }
    | { type: "finish"; kartId: string; place: number }
    | { type: "bump"; x: number; y: number }
    | { type: "pickup"; kartId: string; item: ItemKind }
    | { type: "use"; kartId: string; item: ItemKind }
    | { type: "hit"; kartId: string; by: "banana" | "bomb" | "rocket"; blocked: boolean }
    | { type: "end" };
  export class Race {
    constructor(ids: Array<string>, random?: () => number);
    phase: "countdown" | "racing" | "done";
    countdown: number;        // s left before GO
    time: number;             // s since GO
    karts: Array<Kart>;       // in ids order, on gridSlots
    input(id: string, data: unknown): void;
    update(dt: number): void; // splits dt into RACE.step substeps
    standings(): Array<string>;      // kart ids, 1st first
    wrongWay(id: string): boolean;   // true after driving against the track direction for > 1 s
    takeEvents(): Array<RaceEvent>;
    result(): GameResult;            // { scores: [{ playerId, score: place }] }, best first
  }
  ```

Rules:
- Input: `{ tilt: number }` → clamp −1…1 into controls; `{ button: "gas"|"brake", down: boolean }` sets the flag; `{ button: "item", down: true }` → `useItem` (Task 5; no-op here). Unknown id / other shapes ignored. Controls are stored during countdown but nothing moves until GO.
- Laps: start with `lap 0`, `nextCheckpoint 1`. Each substep, if `checkpointOf(locate(pos).along) === nextCheckpoint`, advance it (mod `CHECKPOINTS`); when that advance happens **from** checkpoint 0 being entered (i.e. `nextCheckpoint` was 0), `lap++`, emit `lap`. At `lap === RACE.laps`: set `finishedAt = time`, emit `finish` with place; the kart keeps driving under its own controls.
- Standings: finished karts by `finishedAt`; then by progress `lap · CHECKPOINTS + passedCheckpoints` and the along-distance into the current segment.
- End: when all finished, or `finishTimeout` s after the first finisher → `phase "done"`, emit `end` once. `result()` ranks by `standings()`.
- Wrong way: per kart, accumulate time while `speed > 2` and `along` is decreasing (handle the wrap at the line); reset when increasing; `wrongWay` = accumulated > 1 s.
- Kart–kart: if centres closer than `2·radius`, move both apart equally along the line between them to exactly touching, set each `push` to `RACE.bump` m/s away from the other, multiply each `speed` by `bumpKeep`, emit `bump` at the midpoint (at most once per pair per 0.3 s).
- Scenery: obstacle circle radius = `obstacle.radius`; overlap → move the kart out to touching, same push/speed rule (only the kart moves).

- [ ] **Step 1: Failing tests:**
  - Countdown: nothing moves with gas held during the 3 s; `go` emitted once; then the kart moves.
  - Input ignored safely: `input("nobody", {tilt:1})`, `input(id, null)`, `input(id, {button:"x"})` don't throw or change controls.
  - Lap: driving a kart along `pointAt` positions (teleport through all checkpoints in order) increments `lap` and emits `lap`; `finish` with `place 1` after 3 laps.
  - **Reverse over the line:** after entering checkpoint 0 for lap 1, moving back to checkpoint 7 and forward into 0 again does not increment `lap`.
  - Skipping checkpoints (jumping from 2 to 6) does not advance past 3.
  - Standings: a kart one checkpoint ahead ranks above; a finished kart ranks above unfinished.
  - `wrongWay`: kart driving forward along decreasing `along` for 1.5 s → true; turning around → false within 0.5 s.
  - Timeout: first kart finishes; after 30 s more `phase === "done"` and `end` emitted once; `result()` = places 1…n in standings order, `score` = place.
  - **Overlapping karts end separated** (distance ≥ 2·radius − 1e-6) with pushes pointing away from each other, speeds × 0.6.
  - **Kart never ends inside a tree:** kart driven at full gas straight into `SCENERY[0]` for 2 s stays ≥ `radius + obstacle.radius − 1e-6` from it.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `Kart: race with countdown, laps, standings, bumps and result`.

---

### Task 5: Items and mystery boxes

**Files:** Create `packages/games/src/kart/items.ts`, `items.test.ts`; Modify `race.ts`, `race.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // ItemKind comes from kart.ts
  export const ITEM = {
    boxRadius: 1.2, boxRespawn: 4, trapRadius: 0.8, trapBack: 2.5, maxTraps: 12, grace: 1,
    spin: 1, shield: 8, boost: 1.5, rocketSpeed: 40, rocketTurn: 3, rocketLife: 4, rocketRadius: 1,
  };
  // rank 0 = first; count = karts in race
  export function rollItem(rank: number, count: number, random: () => number): ItemKind;
  // on Race:
  boxes: Array<{ pos: Vec2; respawn: number }>;   // respawn 0 = present
  traps: Array<{ id: number; kind: "banana" | "bomb"; pos: Vec2; owner: string; age: number }>;
  rockets: Array<{ id: number; pos: Vec2; heading: number; owner: string; target: string | null; age: number }>;
  ```

Odds: weights linearly interpolated by `f = rank / (count − 1)` between front `{banana 35, bomb 35, shield 20, speed 10, rocket 0}` and back `{banana 5, bomb 5, shield 15, speed 40, rocket 35}`.

Rules (all inside substeps, so a long frame can't skip them):
- Box: kart within `radius + boxRadius` of a present box → box `respawn = boxRespawn`; if `item === null`, roll by current standings rank, emit `pickup`. Box breaks either way.
- Use (`item` button, item held, phase racing): emit `use`, clear item.
  - banana/bomb: trap at `pos − forward · trapBack`; if more than `maxTraps`, drop oldest.
  - rocket: target = kart one place ahead in `standings()` that hasn't finished, else `null`; flies at `rocketSpeed`, turning toward target at ≤ `rocketTurn` rad/s; removed after `rocketLife` s, or on hitting any non-owner kart within `radius + rocketRadius`.
  - shield: `shield = ITEM.shield`. speed: `boost = ITEM.boost`.
- Trap hit: kart within `radius + trapRadius`; owner immune while `age < grace`. Trap removed. If kart `shield > 0` → shield = 0, emit `hit … blocked: true`. Else banana/rocket → `spin = ITEM.spin`; bomb → bump away from the trap (same rule as Task 4), emit `hit … blocked: false`.

- [ ] **Step 1: Failing tests** (`items.test.ts`, `race.test.ts`):
  - `rollItem(0, 4, r)` never returns `rocket` for 200 values of `r` in [0,1); `rollItem(3, 4, () => 0.999)` returns `rocket`; with 2 karts rank 1 is "back".
  - Driving through a box gives an item, emits `pickup`, box absent for 4 s then present; a kart already holding an item keeps it and the box still breaks.
  - Banana dropped behind; owner driving backwards over it within 1 s isn't hit; another kart driving over it spins (`spin > 0`), trap removed.
  - Bomb hit pushes the kart away from the bomb position.
  - Shield blocks one banana (`blocked: true`, no spin) then is 0.
  - Speed sets `boost`; kart exceeds `maxSpeed` while it lasts.
  - Rocket from 2nd place targets 1st and hits it within 4 s (karts 20 m apart on a straight); rocket from 1st has `target null` and flies straight; rocket expires after 4 s.
  - **Long frame still hits banana:** kart at 24 m/s, banana 6 m ahead, `update(0.5)` → hit.
  - 13 traps → oldest removed.
  - Item button during countdown does nothing.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `Kart: mystery boxes and items`.

---

### Task 6: Three.js world, split-screen views and game wiring

**Files:** Create `world.ts`, `actors.ts`, `views.ts`, `views.test.ts`, `index.ts` in `packages/games/src/kart/`; Modify `packages/games/src/index.ts`

**Interfaces:**
- Consumes: `Race`, track exports.
- Produces:
  ```ts
  export interface Rect { x: number; y: number; w: number; h: number } // px, origin top-left
  export function viewRects(players: number, width: number, height: number): { karts: Array<Rect>; overview: Rect | null };
  export type TimeOfDay = "day" | "night";
  export function buildWorld(scene: THREE.Scene, time: TimeOfDay): { sun: THREE.DirectionalLight; dispose(): void };
  export function createActors(scene: THREE.Scene, race: Race, colors: Array<string>, time: TimeOfDay): { sync(dt: number): void; dispose(): void };
  export const kart: GameDefinition;
  ```

- [ ] **Step 1: Failing test** `views.test.ts`: `viewRects(2, 1600, 900)` → two `800×900` rects side by side, `overview null`; `viewRects(3, …)` → three quadrants (TL, TR, BL) and `overview` = BR quadrant; `viewRects(4, …)` → four quadrants in order TL, TR, BL, BR.
- [ ] **Step 2:** Run → FAIL; implement `viewRects`; run → PASS.
- [ ] **Step 3:** Install Three.js per Global Constraints (read the official installation page first).
- [ ] **Step 4:** `world.ts` — all from primitives, no texture files:
  - Ground: segmented plane ~ track bounds + 80 m, vertex colours (grass shades with low-frequency noise; dirt tint within 3 m of the road edge), gentle height undulation that fades to 0 within 6 m of the road.
  - Road: ribbon mesh from `pointAt` samples every 2 m, asphalt grey; red/white kerb strips along both edges; checkered start line (canvas texture is fine).
  - Trees as two `InstancedMesh`es (trunks, crowns: cones and spheres, several green tints via instance colour) from `SCENERY`; rocks as an `InstancedMesh` of a low-detail icosahedron, grey tints.
  - `flatShading: true` materials. `scene.fog`. One `DirectionalLight` with shadows covering the track (orthographic shadow camera fit to bounds), `HemisphereLight` fill.
  - **Day:** sky `#8ccff5`, warm sun, fog matching sky. **Night:** sky `#0b1026`, cool dim moon light, darker hemisphere, ~10 lamp posts along the road with emissive heads (at most 4 real `PointLight`s total, near the start and box rows).
- [ ] **Step 5:** `actors.ts` — kart group per player (box body in player colour, 4 dark cylinder wheels, sphere driver head, casts shadow; spins visually while `spin > 0`; night: emissive headlight discs + one `SpotLight` per kart is optional, drop if 4 views get slow); boxes as spinning, bobbing cubes with a "?" canvas texture, emissive at night, hidden while respawning; banana (yellow curved capsule/torus segment), bomb (black sphere + small fuse, blinking emissive), rocket (cone + cylinder, red); shield as a translucent sphere around the kart. `sync` reads `race` state each frame and adds/removes meshes by trap/rocket `id`.
- [ ] **Step 6:** `index.ts` — `kart: GameDefinition` per Global Constraints. `create(ctx)`: canvas in container; `WebGLRenderer({ antialias: true })`, `setPixelRatio(Math.min(devicePixelRatio, 1.5))`, shadows on with `shadowMap.autoUpdate = false` and `needsUpdate = true` once per frame (one shadow pass shared by all views); `time = Math.random() < 0.5 ? "day" : "night"`; one `PerspectiveCamera` (fov 70) per player: chase position 7 m behind and 3.5 m above the kart, looking 6 m ahead, smoothed with an exponential follow (~0.15 s time constant) on position and heading; an overview camera high above the track centre looking at the whole track when `viewRects` returns one. `requestAnimationFrame` loop: `dt = min(elapsed, 1/20)`, `race.update(dt)`, drain events (hand them to the HUD in Task 7), `actors.sync(dt)`, render each rect with `setViewport` + `setScissor` + `setScissorTest(true)`. Resize via `ResizeObserver` on the container. `input` → `race.input`. On the `end` event, wait 2 s, then `ctx.end(race.result())`. `stop()`: cancel rAF, disconnect observer, dispose world/actors/renderer, remove canvas. Register `kart` in `games` in `packages/games/src/index.ts`.
- [ ] **Step 7: Visual check.** In the scratchpad, make a throwaway Vite page that imports `packages/games/src/kart/index.ts` directly, calls `kart.create` with 3 fake players into a full-window div, and holds gas with small tilt for player 1 via `instance.input`. Screenshot with Playwright (1600×900) at 1 s and 5 s, once forcing day and once night (temporary override in the page, e.g. stub `Math.random`). Expected: three chase views plus an overview quadrant; road, kerbs, trees with shadows, coloured karts; night clearly darker with glowing boxes/lamps; player 1's kart moved and turned right on screen for positive tilt. Don't commit the page.
- [ ] **Step 8:** `npx vp check && npx vp run -r test && npx vp run -r build` → all pass.
- [ ] **Step 9:** Commit `Kart: Three.js world, split-screen views and game definition`.

---

### Task 7: Longer track, fences, decorative scenery (rules)

Implements spec "Revision 2": track, fences, scenery.

**Files:** Modify `packages/games/src/kart/track.ts`, `track.test.ts`, `race.ts`, `race.test.ts`

**Interfaces:**
- Produces (track.ts): `FENCE = { offset: TRACK.width / 2 + 3 }` (lateral distance of the fence from the centre line); `JUMPS: ReadonlyArray<{ along: number; gap: number }>` (`along` = the ramp lip, `gap` = hole length in m; two entries, values chosen here so Task 8 can use them); `inGap(along: number): Jump | null`; `Decor` replacing `Obstacle`: `{ kind: DecorKind; pos: Vec2; heading: number; scale: number; tint: number /*0…1*/ }` with `DecorKind = "pine" | "round" | "poplar" | "birch" | "bushy" | "bush" | "flowers" | "rock" | "house" | "barn" | "haystack" | "tyres" | "grandstand" | "gantry" | "windmill"`; `DECOR: ReadonlyArray<Decor>` replaces `SCENERY`.
- Removes: scenery collision in `race.ts` (`collideScenery`) — nothing outside the fence is solid.

Rules:
- New control points for a closed loop of 1,050–1,200 m containing a fast sweeper, a chicane, two hairpins and a straight ≥ 150 m (the back straight). Start/finish on a straight.
- `JUMPS`: two jumps, one on the back straight, one on another straight; `gap = 10`; each at least 60 m from the start line, from each other, and from every `BOX_ROWS` row. Box rows stay at 20/50/80 % unless that conflicts — then move them, keeping 3 rows of 4.
- Fence in `race.ts`: per substep, from the one `locate` call, if `|lateral| > FENCE.offset − KART.radius`, move the kart back along the lateral direction to exactly that distance, set `push` to `RACE.bump` m/s inward, multiply `speed` by `bumpKeep`, emit `bump` at the contact point (throttled 0.3 s per kart).
- `DECOR`: fixed-seed generation. ~480 trees (5 tree kinds, mixed), ~120 bushes, ~60 flower patches, ~40 rocks scattered outside `FENCE.offset + 3`; plus hand-placed set pieces: `grandstand` and `gantry` at the start line (gantry spans the road; it's decorative so it may sit over the road), `tyres` stacks just outside the fence at the outside of each hairpin and the chicane, 3–5 `house`/`barn`/`haystack` clusters, one `windmill` visible from the back straight. Everything except `gantry` sits outside `FENCE.offset + 2`.

- [ ] **Step 1: Failing tests:** track length within 1,050–1,200; road-doesn't-touch-itself with clearance `2 · FENCE.offset + 4` for samples > 60 m apart along; `JUMPS` has 2 entries with spacing rules above, `inGap` true inside `[along, along+gap)` only; all non-gantry `DECOR` outside `FENCE.offset + 2`; at least 400 trees covering all 5 tree kinds; one `windmill`, one `grandstand`, one `gantry`; fence: kart driven at full gas straight out sideways for 2 s stays with `|lateral| ≤ FENCE.offset − radius + 1e-6` and emits `bump`; kart that used to hit a tree no longer collides with anything off-road (remove/replace the old tree test). Update existing tests that referenced `SCENERY`/old geometry.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS; `npx vp check`.
- [ ] **Step 5:** Commit `Kart: longer track, fences and decorative scenery`.

---

### Task 8: Jumps and holes (rules)

**Files:** Modify `kart.ts`, `kart.test.ts`, `race.ts`, `race.test.ts`

**Interfaces:**
- Produces: on `Kart`: `air: number` (s left airborne), `airTotal: number` (s of the current flight; renderer uses `1 − air/airTotal` for the arc), `fall: number` (s left of a fall; > 0 while falling). `JUMP = { airPerSpeed: 0.039, fallTime: 1, respawnAhead: 4 }`. New events `{ type: "jump"; kartId }`, `{ type: "fall"; kartId }`, `{ type: "respawn"; kartId }`.

Rules (per substep):
- Launch: a grounded kart (`air === 0 && fall === 0`) moving forward (`speed > 0`) whose along crosses a jump's `along` forward → `airTotal = air = speed · airPerSpeed` (flight distance ≈ `airPerSpeed · speed²`; 10 m gap needs ≈ 16 m/s), emit `jump`.
- In the air: `driveKart` keeps heading and speed (no steering, no gas/brake/drag); position still integrates; fence still applies; no trap hits, no kart–kart bumps; rockets and boxes still hit/collect.
- Landing: when `air` reaches 0, if `inGap(along)` → fall. A grounded kart whose along is inside a gap (drove in slowly or backwards) → fall too.
- Fall: `fall = fallTime`, emit `fall`; while falling the kart doesn't move or collide and ignores input. When it ends: kart placed at `pointAt(jump.along + jump.gap + respawnAhead)` on the centre line, heading along the track, `speed 0`, `push 0`, `spin 0`, item kept, emit `respawn`. Checkpoint progress follows normally from the new position.

- [ ] **Step 1: Failing tests:** kart at 24 m/s over a ramp clears the gap (never `fall`), lands past it; kart at 10 m/s over the same ramp falls, then after 1 s is at the respawn point with speed 0 heading along the track; in-air kart ignores tilt; in-air kart passes over a banana without spinning; grounded kart reversing into a gap falls; rocket still hits an airborne kart; `driveKart` with `air > 0` leaves speed and heading unchanged; lap counting still correct after a respawn (respawn doesn't skip or double-count checkpoints).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS; `npx vp check`.
- [ ] **Step 5:** Commit `Kart: jumps over holes, falls and respawn`.

---

### Task 9: World for the new track — fences, holes, ramps, decor, brighter night

**Files:** Modify `world.ts`, `terrain.ts`, `views.ts` (only if the camera needs it), `index.ts` (only if needed)

**Interfaces:** Consumes `FENCE`, `JUMPS`, `DECOR` from Task 7. `buildWorld` signature unchanged.

- [ ] **Step 1:** Fences along both sides at `FENCE.offset`: red/white segmented barrier where the track curves (curvature above a threshold) and a wooden post-and-rail fence on straights; instanced; casts shadows.
- [ ] **Step 2:** Jumps: a ramp (wedge in road colour with yellow/black chevrons) ending at `jump.along`; the road ribbon and kerbs are cut for the `gap`; the ground under the gap is a dark pit with visible walls between the fences, so it reads as a hole across the full width.
- [ ] **Step 3:** Decor: instanced meshes per kind from primitives (pine cone stacks, round crowns, tall thin poplars, white-trunk birches, bushy multi-sphere crowns, bushes, flower patches as small coloured dots, rocks; houses/barns as boxes with prism roofs; haystacks; tyre stacks as torus stacks; grandstand with tiers and roof; gantry with checkered banner; windmill with slowly turning sails). Instance tint from `Decor.tint`. Keep draw calls low (one `InstancedMesh` per kind/part).
- [ ] **Step 4:** Night: brighter moon and fill than now, lamp posts every ~60 m along both sides (emissive heads; still at most 4 real `PointLight`s), headlight pools stronger. Night stays clearly night (dark sky).
- [ ] **Step 5: Visual check** (scratch page as in Task 6, 4 players, day and night, plus one frame with a kart mid-jump over a hole using a stubbed race state if needed): fences visible on both sides, holes clearly read as holes, dense varied scenery, set pieces visible, night readable. Screenshots under the scratchpad `kart-preview/` with a `-r2` suffix.
- [ ] **Step 6:** `npx vp check && npx vp run -r test && npx vp run -r build` → pass. Commit `Kart: fences, holes, dense scenery and brighter night`.

---

### Task 10: Detailed karts, jump and fall visuals

**Files:** Modify `actors.ts` (split kart model into `kartModel.ts` if `actors.ts` grows past ~400 lines)

- [ ] **Step 1:** Kart model from primitives: chassis with tapered nose, side pods, seat, rear spoiler on two struts, twin exhaust pipes, front bumper; 4 chunky wheels with hub caps; driver body + helmet in the player colour with a visor, hands on a steering wheel. Player colour on body panels and helmet; dark trim elsewhere.
- [ ] **Step 2:** Animation from rules state each frame: wheels spin by distance travelled; front wheels yaw with `controls.tilt` (max ~25°); body rolls up to ~6° into turns and pitches slightly on accel/brake; jump arc height `4 · h · p · (1 − p)` with `p = 1 − air/airTotal` and `h ≈ 0.12 · airTotal · speed` capped at 4 m, nose pitched along the arc; fall: kart sinks and fades into the pit over `fall`; after `respawn` it blinks for 1 s.
- [ ] **Step 3: Visual check:** close-up screenshot of one kart (day) plus a 4-player frame; karts read as detailed karts at split-screen size. `-r2` suffix.
- [ ] **Step 4:** `npx vp check && npx vp run -r test && npx vp run -r build` → pass. Commit `Kart: detailed karts with wheel, lean, jump and fall animation`.

---

### Task 11: HUD, banners and docs

**Files:** Create `packages/games/src/kart/hud.ts`, `hud.test.ts`; Modify `kart/index.ts`, `GLOSSARY.md`, `FEATURES.md`, `ARCHITECTURE.md`, root `package.json` version

**Interfaces:**
- Produces:
  ```ts
  export function formatPlace(place: number): string; // 1 → "1st", 2 → "2nd", 3 → "3rd", 4 → "4th"
  export function createHud(container: HTMLElement, players: Array<Player>, race: Race):
    { layout(rects: Array<Rect>): void; update(events: Array<RaceEvent>, dt: number): void; dispose(): void };
  ```

- [ ] **Step 1: Failing test:** `formatPlace` for 1–4 as above. Run → FAIL; implement; run → PASS.
- [ ] **Step 2:** `createHud`: absolutely-positioned DOM overlay per kart rect (pointer-events none): 4 px border in the player colour; top-left name; top-right big place (`formatPlace`) and `Lap x/3` (show 3/3 after finishing); bottom-centre item slot (rounded square showing the held item's emoji/symbol — 🍌 💣 🚀 🛡️ ⚡ — or empty); centred banners per view: `3`, `2`, `1`, `GO!` from the countdown, `FINISH — 1st` on the kart's `finish` event (stays), `WRONG WAY` while `race.wrongWay(id)`, short `LAP 2` / `FINAL LAP` on `lap` events, a brief red flash on `hit` (blue if blocked). Overview quadrant gets a small "Overview" label only. Wire into `index.ts` (`layout` on resize, `update` each frame with drained events).
- [ ] **Step 3:** Also show a short `FELL!` banner on `fall`. Repeat Task 6 Step 7's visual check with 2 and 4 players: HUD readable at 1600×900, banners centred per view.
- [ ] **Step 4: Docs.** `GLOSSARY.md`: **Kart layout** (tilt + Gas/Brake/Item), **Mystery box**, **Item**, **Lap**, **Checkpoint**; Controller layout row gains `kart`. `FEATURES.md`: feature lines for *Kart race* (2–4 players, split screen, 3 laps, finishing order as result), *Kart controller* (tilt steers relative to the kart; hold Gas/Brake; Item), *Kart items* (five items and what each does), *Kart day or night* (random per race), *Kart bumps* (karts and fences), *Kart jumps* (ramp + hole; too slow → fall and restart after the hole from 0). `ARCHITECTURE.md`: `packages/games` contains `kart` too; under "Games are pure" note Three.js renders the kart game as Excalibur renders Pong. Bump root `package.json` version to `0.2.0` (edit the field; it's not a dependency).
- [ ] **Step 5:** `npm run ready` → passes.
- [ ] **Step 6:** Commit `Kart: HUD, banners and docs`; push the branch.
