# Cork Pirates Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A 1–6 player game on one shared screen where toy pirate ships fight over treasure chests, playable roughly after Task 3 and complete after Task 8.

**Architecture:** Pure, seeded TypeScript rules (`PirateMatch`) step at a fixed 1/120 s and emit events. Three.js and HTML only read the match and its events. One new gamepad layout, `stick-aim`, that any game can use.

**Tech Stack:** TypeScript, Three.js, Vue 3, Tone.js, Vite+ (`vp`). All installed already.

**Spec:** docs/superpowers/specs/2026-12-22-cork-pirates-design.md

## Global Constraints

- Work on branch `claude/cork-pirates`, never on `main`. Never push.
- Everything lives in `packages/games/src/pirates/`, except the layout (Task 1), the lists of games, previews and sounds, and docs. Never import another game.
- Rules files (`ship.ts`, `sea.ts`, `chests.ts`, `match.ts`, `bots.ts`, `conditions.ts`) never import three or touch the DOM. Randomness only through an injected `random: () => number`.
- No new dependencies and no image, font or sound files. The only model files are the STLs in `packages/games/src/pirates/models/`, one folder per asset: one STL per colour, plus `colors.json` with each part's colour. All parts of an asset share one coordinate system: mm, Z up, front toward -Y, water surface at z = 0 (the ship and the chests stand on z = 0).
- Units: metres, seconds, radians. `x` right and `y` down on the TV; world `(x, height, z)` = `(pos.x, h, pos.y)`. Heading 0 = +x, growing toward +y.
- All tuning is in `PIRATES` (`ship.ts`), with the spec's numbers as starting values.
- No power-ups, healing, combo counter or chest physics.
- Drawing: pixel ratio at most 1.5, one shadow light; `dispose()` frees every geometry, material, texture and render target.
- Test one file: `cd packages/games && npx vp test run src/pirates/<file>`. Before each commit, from the root: `npx vp check` clean and `npx vp run -r test` green.
- Commit only the task's files. End messages with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. The page hides or a finger is lost while aiming, ramming or sailing: the ship stops ramming and sailing, nothing stays held. → Task 1
2. Malformed input (`NaN`, missing fields, unknown id): ignored, everything stays finite. → Task 2
3. A ship pinned between an island, the edge and other ships: never ends up inside an island or off the map. → Task 2
4. A loaded ship sinks in a corner or beside an island: every chest still lands where a ship can reach it. → Task 4
5. The middle is occupied when a sunk ship returns: ships do not overlap or fly apart. → Task 2

## Files

| File in `packages/games/src/pirates/` | Responsibility | Task |
| --- | --- | --- |
| `ship.ts` | `PIRATES` tuning, one ship: sailing, ramming, aiming | 2 |
| `sea.ts` | Map size, island layouts, bouncing; later current, wave, whale | 2, 5 |
| `match.ts` | Phases, shots, contacts, sinking, chests, score, events | 2, 4, 5 |
| `chests.ts` | Chest kinds, where they scatter to | 4 |
| `bots.ts` | Bots through the same input as players | 6 |
| `conditions.ts` | Picks the setting | 7 |
| `render.ts`, `drawn.ts` | Scene, fixed camera, blending between steps | 3, 7 |
| `models/`, `models.ts` | STL files per asset and colour; loading them | done, 7 |
| `shipModel.ts`, `world.ts`, `fx.ts` | Ships, settings, effects | 7 |
| `hud.ts` | Cards, countdown, how to play | 3, 7 |
| `sound.ts`, `preview.ts` | For the dev app | 8 |
| `index.ts` | Wiring | 3 |

---

### Task 1: The `stick-aim` layout

**Files:**

- Create: `apps/gamepad/src/ThumbStick.vue` (the left half moved out of `StickLayout.vue` unchanged), `apps/gamepad/src/AimKey.vue`, `apps/gamepad/src/layouts/StickAimLayout.vue`
- Modify: `apps/gamepad/src/layouts/StickLayout.vue`, `apps/gamepad/src/stick.ts`, `apps/gamepad/src/App.vue`, `packages/games/src/types.ts`, `packages/games/src/index.ts`, `apps/gamepad/README.md`, `packages/games/README.md`
- Test: `apps/gamepad/src/stick.test.ts`, `apps/gamepad/src/layouts/layouts.test.ts`

**Interfaces — Produces:**

```ts
// types.ts
export type ControllerLayout = "tilt" | "tilt-abx" | "stick" | "stick-aim" | "dpad";
/** Where a held A is dragged: length ≤ 1, x right and y down the TV; zero = not dragged. */
export interface AimInput {
  aim: { x: number; y: number };
}
// stick.ts
/** Throttles like stickSender, but release() sends the latest aim at once instead of zero. */
export function aimSender(send: (aim: Point) => void): { move(aim: Point): void; release(): void };
```

Dragging sends `{ button: "a", down: true }`, then `{ aim }`s, then on release the latest `{ aim }` and `{ button: "a", down: false }`, in that order. A tap sends no `aim`.

- [x] **Step 1: Failing tests.** In `stick.test.ts`: `aimSender` sends the newest aim on release even inside the 33 ms throttle, sends nothing more afterwards, and sends nothing if never moved. In `layouts.test.ts`:

```ts
it("stick-aim sends the last aim before the release of A", () => {
  mount(StickAimLayout);
  const { calls } = vi.mocked(sendInput).mock;
  touch(root, "a", "onPointerdown", 1, 0);
  touch(root, "a", "onPointermove", 1, 64);
  touch(root, "a", "onPointermove", 1, -64);
  touch(root, "a", "onPointerup", 1, -64);
  vi.advanceTimersByTime(2000);
  expect(calls[0]).toEqual([{ button: "a", down: true }]);
  expect(calls.slice(-2)).toEqual([[{ aim: { x: -1, y: 0 } }], [{ button: "a", down: false }]]);
});
```

Also: a tap sends exactly A down and A up; and, for each entry of `leaving`, holding stick, A and B ends with the stick at zero and one release each of A and B.

- [x] **Step 2:** Run `npx vp run -r test`. Expected: the new tests fail, the old ones pass.
- [x] **Step 3: Implement.** `AimKey.vue` looks like the A key, with a knob that follows the drag; aim radius 64 px, vector from `stickVector`. In `StickAimLayout.vue` the stick is the left half; the right half has B (`PadKey`, `flex-2`) above A (`AimKey`, `flex-3`). Register it in `App.vue`; export `AimInput` from `index.ts`. Add the layout and input to the tables in both READMEs.
- [x] **Step 4:** `npx vp check` and `npx vp run -r test`. Expected: all pass, including the old `stick` tests.
- [x] **Step 5:** Commit: `Gamepad: stick-aim layout with a draggable A and B`.

### Task 2: Sailing, shooting and ramming

**Files:** Create `ship.ts`, `sea.ts`, `match.ts`; tests `ship.test.ts`, `sea.test.ts`, `match.test.ts`.

**Interfaces — Produces:**

```ts
// ship.ts
export interface Vec2 { x: number; y: number }
export interface Ship {
  id: string; pos: Vec2; vel: Vec2; heading: number;
  health: number; ram: number;      // ram bar, 0…1
  ramming: boolean; ramTime: number; // s into this ram
  stunned: number; reload: number;  // s left
  sunk: number;                     // s until it returns, 0 = afloat
  air: number;                      // s left in the air
  stick: Vec2; aim: Vec2 | null; aiming: boolean;
  before: { x: number; y: number; heading: number };
}
export const PIRATES: {
  step: 1 / 120; countdown: 3; radius: 1.2; health: 5; return: 2; maxSpeed: 22;
  sail: { speed: 8; turn: 3.5; grip: 11 };
  ram: { least: 0.25; full: 2; refill: 6; speed: 18; turn: 1.8; bow: number /* 60° */; bounce: 7 };
  shot: { reload: 1.5; speed: 20; range: 14; radius: 0.35; damage: 1; push: 3; stun: 0.1; arc: number /* 90° */ };
  hit: { push: [6, 14]; stun: [0.25, 0.5]; damageAt: [11, 15] };
  island: { keep: 0.9; stun: 0.2; soft: 3 };
};
export function fireAngle(ship: Ship, nearest: Vec2 | null): number; // absolute angle
export function ramDamage(speed: number): 1 | 2 | 3; // below 11, below 15, from 15 m/s
// sea.ts
export const SEA: { width: 56; height: 30 }; // the middle is (0, 0)
export interface Island { pos: Vec2; radius: number }
export type LayoutId = "bath" | "tropic" | "arctic";
export const LAYOUTS: Record<LayoutId, { islands: ReadonlyArray<Island> }>;
export function bounce(ship: Ship, nx: number, ny: number): void; // unit normal, away from the wall
// match.ts
export interface Shot { id: number; by: string; pos: Vec2; vel: Vec2; left: number /* m */ }
export type PirateEvent =
  | { type: "start" }
  | { type: "fire"; by: string; pos: Vec2; angle: number }
  | { type: "splash"; pos: Vec2 }
  | { type: "hit"; by: string; to: string; kind: "shot" | "ram"; damage: number; pos: Vec2 }
  | { type: "bounce"; id: string; pos: Vec2 }
  | { type: "sink"; id: string; by: string; pos: Vec2 }
  | { type: "return"; id: string };
export class PirateMatch {
  constructor(ids: Array<string>, layout: LayoutId, random?: () => number);
  readonly ships: Array<Ship>; shots: Array<Shot>; readonly layout: LayoutId;
  phase: "countdown" | "sail" | "over"; phaseTime: number; time: number; fraction: number;
  input(id: string, data: unknown): void;
  update(dt: number): void;
  takeEvents(): Array<PirateEvent>;
}
```

**Decisions:**

- The ship turns toward the stick; its velocity is pulled toward `heading × speed × stick length` by at most `grip`, which gives the slide. No stick: it coasts to a stop. While `stunned` it neither turns nor pulls.
- Pressing B with less than 0.25 in the bar does nothing. Otherwise 0.25 is taken at once and covers the first 0.5 s; from then it drains at 0.5 per second. Letting go or an empty bar ends the ram. Ram speed climbs evenly from 8 to 18 m/s over 2 s. The bar refills at 1/6 per second when not ramming.
- `fireAngle`: the aim's angle relative to the heading, its size limited to 45°–135°, on the side it was dragged to. Without an aim: 90° on the side of the nearest ship, right side if there is none. A during reload does nothing; pressing A clears the old aim.
- A ram counts when the rammer is ramming and the other ship is within 60° of its bow. Damage and push follow its speed toward the other ship. The ram then ends and the rammer goes back at 7 m/s. Two ships ramming bow to bow both hit. All other contacts only push apart.
- `stunned` becomes the hit's stun, never more than 0.5 s, and is never added up. No protection after a hit.
- `bounce` mirrors both velocity and heading, and keeps 0.9 of the speed and the ram. Slower than 3 m/s into the wall only loses the inward speed. The edge of the map bounces like an island.
- Islands: 5–6 per layout, radius 1.5–3.5, gaps of at least 4.5 m between each other and the edge, nothing within 6 m of the middle.
- A sunk ship cannot be hit or act. It returns with full health and a full bar at the middle, or the nearest free point on a ring around it.
- Starts: evenly on an ellipse of 20 × 10 m facing the middle, moved clear of islands.

- [ ] **Step 1: Failing tests**, with these exact expectations:
  - `fireAngle`, heading 0: aim right → ±45°; aim (0, 1) → 90°; aim (-1, 0.01) → 135°; no aim with the nearest ship at (0, -5) → -90°.
  - `ramDamage`: 10.9 → 1, 11 → 2, 14.9 → 2, 15 → 3.
  - Ram: a one-step tap leaves the bar at 0.75; from full, holding lasts 2 s ± one step; at 0.24 it does not start; empty to full takes 6 s.
  - Shot: 1 damage; stopped by an island (`splash`, no `hit`); gone after 14 m; a second shot within 1.5 s is not fired.
  - Four short rams on a fresh ship leave 1 health, and a shot then sinks it. Two rams within a second both count.
  - `bounce`: velocity (10, 5) and normal (-1, 0) → (-9, 4.5), heading mirrored.
  - A ship sails again no later than 0.5 s after the last of several hits.
  - Sinking: returns after 2 s with 5 health; with another ship at the middle, the two are at least 2.4 m apart.
  - Bad input (`null`, `{}`, `{ stick: { x: NaN, y: 0 } }`, `{ aim: "x" }`, `{ button: "a" }`, unknown id): ships unchanged and finite.
  - Six ships with random input, 120 s, 20 seeds, every layout: all positions finite, never inside an island by more than 0.05 m, never off the map.
  - Layouts meet the gaps above.
- [ ] **Step 2:** Run them. Expected: fail, modules missing.
- [ ] **Step 3:** Implement the three files.
- [ ] **Step 4:** Tests and `npx vp check` pass.
- [ ] **Step 5:** Commit: `Pirates: rules for sailing, shooting and ramming`.

### Task 3: Rough playable version

**Files:** Create `index.ts`, `render.ts`, `drawn.ts`, `hud.ts`; modify `packages/games/src/index.ts`; test `drawn.test.ts`.

**Interfaces — Produces:**

```ts
export const pirates: GameDefinition; // id "pirates", name "Cork Pirates", 1–6 players, "stick-aim"
export function createRenderer(container: HTMLElement, match: PirateMatch, colors: Record<string, string>, setting: LayoutId, calm: boolean, free?: FreeCamera): { update(events: Array<PirateEvent>, dt: number, real: number): void; dispose(): void };
export function createHud(container: HTMLElement, match: PirateMatch, entrants: Array<Player>, calm: boolean): { update(events: Array<PirateEvent>, dt: number): void; dispose(): void };
export function drawnAt(match: PirateMatch, ship: Ship, out: { x: number; y: number; heading: number }): void;
```

- [ ] **Step 1:** Failing test: `drawnAt` halfway through a step is halfway between `before` and now, and a heading from 179° to -179° goes the short way.
- [ ] **Step 2:** Implement with plain shapes: flat water, cylinders for islands, a hull with a clear bow in the player colour, balls for shots. A fixed camera looks down at about 60° and always shows the whole sea. While A is held, draw both side wedges and a line at `fireAngle`. Each ship shows 5 health pips and its ram bar. The HUD has names and a countdown. Until Task 6, spare places up to four ships sail in slow circles.
- [ ] **Step 3:** Tests and check pass. Start the launcher and gamepad, join from a gamepad page, and see sailing, aiming, ramming, sinking and Quit work with no console errors. Quit and restart five times: one canvas each time.
- [ ] **Step 4:** Commit: `Pirates: rough playable version`.
- [ ] **Step 5:** Play it yourself with a gamepad page, tune `PIRATES` and the layout where it feels wrong, record changes in the spec, and go on.

### Task 4: Chests, score and the end

**Files:** Create `chests.ts`, `chests.test.ts`; modify `ship.ts`, `match.ts`, `match.test.ts`, `render.ts`, `hud.ts`, `index.ts`.

**Interfaces — Produces:**

```ts
export type ChestKind = "small" | "medium" | "big";
export const CHESTS: Record<ChestKind, { points: number; slow: number }>; // 1/0.05, 2/0.10, 3/0.15
export interface Chest { kind: ChestKind; holder: string | null; pos: Vec2; from: Vec2; landing: number /* s left */ }
export function scatter(from: Vec2, count: number, islands: ReadonlyArray<Island>, taken: ReadonlyArray<Vec2>, random: () => number): Array<Vec2>;
// PirateMatch gains: chests: Array<Chest>; points: Map<string, number>; result(): GameResult
// PirateEvent gains: { type: "take"; id: string; kind: ChestKind } | { type: "scatter"; pos: Vec2 } | { type: "end" }
// PIRATES gains: goal: 400; land: 1
```

**Decisions:** `scatter` tries points 7–14 m away and keeps those at least 3 m from the edge and 2 m clear of islands. It picks ones at least 8 m from each other and from `taken`; if there are too few, the ones furthest apart. Loads slow both sailing and ramming. The nearest ship wins a chest two touch at once. `score` is the bar in whole percent, ordered by exact points.

- [ ] **Step 1: Failing tests:**
  - Holding big for 10 s gives 30 points; all three give 60.
  - Top speed with all three is 0.7 × 8 m/s.
  - Sinking with three chests: none is held, no two land within 8 m of each other in open sea, none can be taken before 1 s, any ship can take them after.
  - 1,000 random `scatter`s, including every corner and beside every island: all in reachable open water.
  - 400 points: `phase` is `over`, exactly one `end`, the winner is first with score 100.
- [ ] **Step 2:** Run them, see them fail; implement; see them pass.
- [ ] **Step 3:** Draw chests at three clearly different sizes, stacked on the holder's deck, with a quick arc when they scatter. Cards show each bar. `index.ts` calls `ctx.end(result)` on `end`.
- [ ] **Step 4:** Play a match to the Summary in the launcher. Commit: `Pirates: chests, bars and winning`.

### Task 5: Current, wave and whale

**Files:** Modify `sea.ts`, `ship.ts`, `match.ts`, `render.ts` and the tests of the first three.

**Interfaces — Produces:**

```ts
export interface Current { points: ReadonlyArray<Vec2>; width: number } // added to each LAYOUTS entry
export type Side = "top" | "bottom" | "left" | "right";
export interface Wave { from: Side; warning: number; front: number } // front = m from that side
export interface Whale { pos: Vec2; warning: number }
// PirateMatch gains: wave: Wave | null; whale: Whale | null
// PirateEvent gains: { type: "wave"; from: Side } | { type: "whale"; pos: Vec2 } | { type: "breach"; pos: Vec2; ids: Array<string> }
// PIRATES gains:
//   current: { speed: 4 }
//   wave: { every: 30; warning: 3; speed: 14; width: 5; push: 8 }
//   whale: { every: [12, 20]; warning: 2; radius: 3.2; air: 1; ahead: 0.6 }
```

**Decisions:** The current and the wave move a ship's position and leave its velocity alone, so steering stays smooth; islands still stop it. The whale has a 0.6 chance to aim at where a random afloat ship will be in 2 s, otherwise at random open water. A ship in the air keeps its velocity, ignores steering, cannot be hit, passes over ships and shots, and takes no chests. None of the three does damage.

- [ ] **Step 1: Failing tests:** a still ship in the current moves 4 m in 1 s; over 200 waves every side comes up, each after 3 s of warning, and a still ship is pushed away from that side; a ship on the whale is in the air for 1 s and a shot passes under it; a ship outside the radius is untouched; health never changes. Extend Task 2's 120 s random run to include all three.
- [ ] **Step 2:** Implement until they pass.
- [ ] **Step 3:** Draw arrows drifting along the current, foam at the edge the wave will come from and then its crest, and the whale's shadow and bubbles before it jumps.
- [ ] **Step 4:** Commit: `Pirates: current, wave and whale`.

### Task 6: Bots and balance

**Files:** Create `bots.ts`, `bots.test.ts`, `balance.test.ts`; modify `index.ts`.

**Interfaces — Produces:**

```ts
export function botPlayers(count: number, taken: ReadonlyArray<string>): Array<Player>; // free names and colours
export function createBots(match: PirateMatch, ids: Array<string>, random?: () => number): (dt: number) => void;
```

**Decisions:** Every 0.25–0.45 s a bot picks a target: the loose chest or the loaded ship with the most points per metre away. It steers round islands, turns sideways to fire within 11 m with up to 0.2 rad of error, and rams when the target is within 0.25 rad of its bow and 9 m. With two or more chests it flees and shoots at whoever follows. It acts only through `match.input`.

- [ ] **Step 1: Failing tests:** names and colours are never taken ones; a bot reaches a chest behind an island within 15 s; no bot stays within 1 m for 5 s during a match. In `balance.test.ts`, 60 seeded matches of four bots: median length 180–300 s, none over 480 s, and the median time a chest stays with one ship is at least 5 s.
- [ ] **Step 2:** Implement, then tune. If chests change hands too often, set health to 6 first, as the spec says. Record changed numbers in the spec.
- [ ] **Step 3:** Replace the circling ships in `index.ts` with bots up to four ships; bots get a `name` in the result.
- [ ] **Step 4:** Commit: `Pirates: bots and balance`.

### Task 7: The look

**Files:** Create `conditions.ts`, `models.ts`, `shipModel.ts`, `world.ts`, `fx.ts`; modify `render.ts`, `hud.ts`, `index.ts`. Use the STLs already in `models/`.

**Interfaces — Produces:** `pickSetting(random: () => number): LayoutId`. `world.ts`, `shipModel.ts` and `fx.ts` each export one `create…(scene, …)` returning `{ update, dispose }`. `models.ts`: `loadModel(asset: string): Promise<Map<string, Mesh>>`, one mesh per part by name, using three's own `STLLoader`, turned to the game's Y up; each asset is loaded once and its geometry shared between ships.

- [ ] **Step 1:** Ships: the `ship` model with sails and trim in the player colour; shots leave from the round portholes (the model has no cannons). Lean in turns, wake, squash on hits, corks as shots. They bob in the water, and go down bow first when they sink.
- [ ] **Step 2:** Settings from the spec's table: bath (soap, sponges, running tap, wind-up whale), tropic (rocks, palms, whale), arctic (ice floes, cold stream, narwhal). Each has its own water, light and surroundings. An island's drawn edge matches its radius.
- [ ] **Step 3:** Effects from events: muzzle puff, splash, wood chips, bubbles on sinking, spray from the whale, gold sparkle on taking a chest. With reduced motion: no shake or flashes.
- [ ] **Step 4:** HUD: cards with name, colour, bar and held chests; a card pulses from 80%. The countdown shows how to play in three short lines: "Stick: sail", "Drag A: aim and fire", "Hold B: ram".
- [ ] **Step 5:** Verify with screenshots of all three settings at 1920×1080 and 1280×720 with six ships: who holds which chest is clear at quarter size. 60 fps on this machine. Send the screenshots to the user.
- [ ] **Step 6:** Commit: `Pirates: bath, tropic and arctic`.

### Task 8: Sound, preview and docs

**Files:** Create `sound.ts`, `preview.ts`; modify `packages/games/src/sound/index.ts`, `packages/games/src/previews.ts`, `packages/games/README.md`, `packages/games/src/pirates/README.md`.

**Interfaces — Produces:** `piratesSound: GameSound`, `piratesPreview: GamePreview` with a setting choice and `VIEW_CHOICE`, six bots.

- [ ] **Step 1:** A bouncy sea-shanty song in the existing voices, and effects `cork`, `ram`, `splash`, `sink`, `chest` and `whale`.
- [ ] **Step 2:** The preview runs the game's own rules and drawing. In the dev app, all three settings open in both cameras and every sound plays, without console errors.
- [ ] **Step 3:** Game README: remove "Not built yet"; keep the summary first; below it add Features ("As a player I want …"), Controls, Architecture and Glossary, matching what was built. Link the game in `packages/games/README.md`.
- [ ] **Step 4:** `npm run ready` passes. Play one whole match with two gamepad pages, through Summary, Play again and Quit.
- [ ] **Step 5:** Commit: `Pirates: sound, preview and docs`.
