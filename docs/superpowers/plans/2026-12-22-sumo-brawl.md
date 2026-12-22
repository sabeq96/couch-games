# Sumo Brawl Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn Sumo from rounds of shoving into one 4-minute brawl with a knockback meter, stun, grab-and-throw, timed guard, slap, gong tilt and fish barrels.

**Architecture:** Rules stay pure in `packages/games/src/sumo`, one module per mechanic; `match.ts` owns the step order and events and only wires them. Each mechanic gets its own drawing module or a small addition to an existing one, so every task ends playable.

**Tech Stack:** TypeScript, Three.js, `vite-plus/test`; models as STL made in 3D Builds.

**Spec:** `docs/superpowers/specs/2026-12-22-sumo-brawl-design.md`

**Base:** branch from `origin/main` (0.16.0 or later), not from `claude/cork-pirates`: models now live in `packages/games/src/assets/`, and HUD styles in `hudKit.ts`. Bring the spec and this plan onto the new branch.

## Global Constraints

- Still layout `stick`: stick and one A button. No change outside `packages/games`.
- Rules stay pure and stepped at `SUMO.step`, with `random` passed in. No `Math.random` in rules.
- Every number lives in `SUMO` (`sumo.ts`) or the module that owns it; tests read them, not literals.
- A game imports only its own folder and what games share (`packages/games/README.md`).
- Sumo's `README.md` is updated in the task that makes it wrong.
- Seconds, metres, radians, as now.
- After every task: `cd packages/games && npx vp test && npx vp check` pass. `balance.test.ts`'s round tests are removed in Task 2 and replaced in Task 10.

## Review Focus

- Two players tap A at the same time, close together: exactly one outcome, the same whichever is first in the wrestler list (the one still holding is stunned by the other's slap). Task 4.
- The buzzer sounds while someone is held or in the air: the throw finishes; a fall after the buzzer scores nothing unless in sudden death. Tasks 2, 5.
- A grabber falls, is hit, or the platform tilts them over the edge: the victim is freed, never left in `held`. Task 5.
- A phone disconnects or A is stuck down: the wrestler gets stunned by the overcharge and recovers; a respawn with A held does not leave them charging forever. Task 2.
- Sudden death between bots or idle players that nobody resolves: it ends after 60 s. Task 2.

## Builder's calls beyond the spec

Flag these to the user when done: a fall during a tilt that nobody else caused counts for whoever hit the gong; sudden death gives up after 60 s; guard stops only dash hits.

## Files

| File (under `packages/games/src/sumo/`) | Owns |
| --- | --- |
| `match.ts` | clock, step order, contacts, events, respawn, score (modify) |
| `sumo.ts` | wrestler state, modes, movement, `SUMO` numbers (modify) |
| `arena.ts` | 15 m platform, its one falling section, drums, start and respawn spots, free spots (modify) |
| `meter.ts` (new) | meter gain, knockback factor, stun |
| `slap.ts` (new) | who a slap reaches and what it does |
| `grab.ts` (new) | grab, spin, throw, break |
| `gong.ts` (new) | gong placing and tilt |
| `barrels.ts` (new) | barrels and fish |
| `gongView.ts`, `barrelView.ts` (new) | their drawing, a `Part` added to the stage |
| `pickups.ts`, `pace.ts`'s fast pace | removed |

---

### Task 1: Remove pickups

**Files:**
- Delete: `pickups.ts`, `../assets/pickup_giant|pickup_ice|pickup_shockwave|pickup_spikes/`
- Modify: `match.ts`, `sumo.ts`, `stage.ts`, `stageShaders.ts` (`iceMaterial`, `beamMaterial` if unused), `fx.ts`, `props.ts`, `models.ts`, `render.ts`, `wrestlers.ts`, `bots.ts`, `arena.ts`
- Test: `match.test.ts`, `stage.test.ts` (delete), `camera.test.ts`, `wrestlers.test.ts`, `arena.test.ts`, `bots.test.ts`

**Interfaces:**
- Produces: `findSpot(random: () => number, radius: number, taken: ReadonlyArray<{ pos: Vec2; gap: number }>): Vec2 | null` moved into `arena.ts` (20 tries, even over the area). `Wrestler` without `giant` and `spikes`; `radiusOf(w)` returns `SUMO.radius`; `drive(w, dt, limit, steered, held)` without `onIce`.

- [ ] **Step 1:** Delete the `describe("pickups")` block and every giant, spikes and ice case in the tests. Move the spot cases to `arena.test.ts`:

```ts
it("finds a spot inside the radius and clear of what is taken", () => {
  const taken = [{ pos: { x: 0, y: 0 }, gap: 3 }];
  const spot = findSpot(seeded(1), 8, taken)!;
  expect(Math.hypot(spot.x, spot.y)).toBeLessThanOrEqual(8);
  expect(Math.hypot(spot.x, spot.y)).toBeGreaterThan(3);
});
it("gives null when there is no room", () => {
  expect(findSpot(seeded(1), 2, [{ pos: { x: 0, y: 0 }, gap: 5 }])).toBeNull();
});
```

- [ ] **Step 2:** Run `npx vp test arena` → FAIL (`findSpot` not exported).
- [ ] **Step 3:** Move `findSpot`, delete `pickups.ts`, the four assets and all code that served them.
- [ ] **Step 4:** `npx vp test && npx vp check` → PASS; `grep -rniE "pickup|giant|spikes|shockwave" src/sumo` prints nothing.
- [ ] **Step 5:** Commit `Sumo: remove pickups`.

### Task 2: One timed match with respawns

**Files:**
- Modify: `match.ts`, `sumo.ts`, `arena.ts`, `camera.ts`, `stage.ts`, `stageMotion.ts`, `fx.ts`, `hud.ts`, `pace.ts`, `index.ts`, `preview.ts`, `wrestlers.ts`, `drawn.ts` users, `balance.test.ts`, `README.md`
- Test: `match.test.ts`, `arena.test.ts`, `camera.test.ts`, `pace.test.ts`, `stageMotion.test.ts`, `drawn.test.ts`

**Interfaces:**
- Produces:
  - `SUMO.match = { time: 240, respawn: 3, suddenLimit: 60, final: 2.5 }`; `SUMO.platform = { dropAt: 180, warning: 3 }`; `SUMO.startRadius = 7.2`. Removed: `roundEnd`, `wins`, `platform.drops`, `crumble`.
  - `RINGS = [15, 11] as const`.
  - `SumoMatch`: `phase: "countdown" | "fight" | "final" | "over"`, `time`, `points: Map<string, number>`, `sudden: boolean`. Removed: `wins`, `stats`, `round`.
  - Events: removed `round`; added `{ type: "back"; id: string }`, `{ type: "sudden"; ids: Array<string> }`; `out` is `{ id; by: string | null; pos }`; `win` stays `{ id: string | null }` (null = tie).
  - `result()`: `{ playerId, score: points }`, highest first.

Layouts keep their shapes, scaled by 1.25 (`cross` 9.75, `gate` x ±9.25, y ±2.94, `triangle` 4, `scatter` positions ×1.25, `carousel` 4.35). One layout per match.

- [ ] **Step 1:** Replace the `rounds` and `platform` describes with:

```ts
describe("the match", () => {
  it("scores a point for the last toucher and brings the faller back after 3 s", () => {
    const m = fight();
    const b = get(m, "b");
    b.touchedBy = "a"; b.touchedLeft = 4; b.pos = { x: 50, y: 0 };
    m.update(STEP);
    expect(m.points.get("a")).toBe(1);
    run(m, SUMO.match.respawn + STEP);
    expect(b.mode).toBe("walk");
    expect(fromCentre(b)).toBeLessThan(m.radius);
    expect(b.height).toBe(0);
  });
  it("gives nobody a point for falling alone", () => { /* touchedBy null → all points stay 0 */ });
  it("drops the outer section once, at 180 s", () => {
    // at 176.9 s: radius 15, cracking null; at 177.1 s: cracking 0; at 180.1 s: radius 11; at 240 s: radius 11
  });
  it("ends at 240 s with the most points winning", () => { /* phase "final" → "over", events win {id:"a"}, end */ });
  it("plays sudden death on a tie until one of the tied scores", () => { /* sudden true at 240, a scores → win a */ });
  it("gives up sudden death after 60 s", () => { /* win {id:null} at 300 s */ });
  it("scores nothing for a fall after the buzzer", () => {});
  it("respawns a wrestler who held A all along without leaving them charging", () => {
    // dash down, knock out, wait respawn + SUMO.charge.dizzyAfter + 2 s: mode is "walk" or "charge", never stuck in dizzy
  });
});
```

Write every body fully with the file's helpers; to reach a time, set `m.time` just short of it and step.

- [ ] **Step 2:** `npx vp test match` → FAIL.
- [ ] **Step 3:** Implement. A respawn picks, of 8 spots on the circle `radius * 0.5`, the one farthest from the nearest standing wrestler and not inside a drum, facing the centre; it is `newWrestler(id)` with that pose, keeping `stick` and `dash`, then `remember`. No protection. `paceOf` keeps only slow motion, during the first 0.7 s of `final`; remove `PACE.fast` and `sinceLastOut`'s out-event use in `index.ts`.
- [ ] **Step 4:** Drawing: `stage.ts` builds two rings (15–11 falls, 11 core stays; drop core debris and `shed`), sun shadow and camera follow `RINGS[0]`, `camera.ts` `VIEW.smallest` = 11.5; every `"round"` reset in `fx.ts` and `wrestlers.ts` becomes a per-wrestler reset on `back`. Move settings' lamps and scenery outward by 3 m so nothing stands on the platform. HUD: a clock `m:ss` above the cards, card number = points, calls "Most knockouts wins", "The edge falls in 3", "Sudden death", "<name> wins"; `HOW` = Stick walk / Tap A slap / Hold A dash.
- [ ] **Step 5:** In `balance.test.ts` delete the round-based tests; `camera.test.ts` uses `[...RINGS]`.
- [ ] **Step 6:** `npx vp test && npx vp check` → PASS. Run `npm run dev`, watch the preview: ring 15 m fully in view, a fallen bot returns.
- [ ] **Step 7:** Commit `Sumo: one four-minute match with respawns on a bigger ring`.

### Task 3: Meter and stun

**Files:**
- Create: `meter.ts`, `meter.test.ts`
- Modify: `sumo.ts`, `match.ts`, `wrestlers.ts`, `wrestlerPose.ts`, `fx.ts`, `README.md`

**Interfaces:**
- Produces:
  - `Wrestler.meter: number` (0…1). Mode `"dizzy"` renamed `"stunned"`; `SUMO.stun = { time: 2, mass: 0.6 }`, `SUMO.meter = { hit: 0.3, base: 0.8, gain: 1.2, after: 0.5 }`.
  - `knockback(meter: number): number` = `base + gain * meter`.
  - `addMeter(w: Wrestler, amount: number): boolean` — adds; if it reaches 1, sets `after` and returns true.
  - `stun(w: Wrestler): void` — mode `stunned`.
  - Event `{ type: "stun"; id: string; cause: "meter" | "charge" | "guard" | "slap" | "fish" }` replaces `dizzy`.

- [ ] **Step 1:** Tests:

```ts
it("sends a full meter 2.5 times as far in speed as an empty one", () =>
  expect(knockback(1) / knockback(0)).toBeCloseTo(2.5));
it("stuns on filling and drops to half", () => {
  const w = newWrestler("a"); w.meter = 0.9;
  expect(addMeter(w, 0.2)).toBe(true);
  expect(w.meter).toBe(0.5);
});
// match.test.ts
it("fills the meter of the one hit, more for a harder hit", () => {});
it("throws a battered wrestler further", () => {}); // same roll, meter 0 vs 0.6: distance ratio > 1.5
it("clears the platform from the middle with a full charge into a full meter", () => {});
it("stuns for 2 s, sliding but not steering", () => {});
it("empties the meter on a knockout and keeps it on a fall alone", () => {});
```

- [ ] **Step 2:** `npx vp test meter match` → FAIL.
- [ ] **Step 3:** Implement. A hit's gain is `meter.hit * min(1, closingSpeed / SUMO.launch.max)`; the velocity change given to the hit wrestler is multiplied by `knockback(meterBeforeThisHit)`; then `shove`, then `addMeter` and, if true, `stun`. Walking contacts add nothing.
- [ ] **Step 4:** Drawing: the belt (`wrestlers.ts`) blends from its colour toward white-hot with `meter`, pulsing above 0.75; stars show in `stunned`; pose kind `dizzy` renamed `stunned`.
- [ ] **Step 5:** Tests and check → PASS. Commit `Sumo: hits build up and stun`.

### Task 4: Slap and timed guard

**Files:**
- Create: `slap.ts`, `slap.test.ts`
- Modify: `sumo.ts`, `match.ts`, `wrestlers.ts`, `wrestlerPose.ts`, `fx.ts`, `sound.ts`, `README.md`

**Interfaces:**
- Produces:
  - `SUMO.slap = { tap: 0.2, reach: 1.2, angle: Math.PI / 3, speed: 5, meter: 0.06, time: 0.35 }`; `SUMO.guard = { angle: 70°, window: 0.4, mass: 8, bounce: 0.5 }`.
  - Mode `"slap"`, lasting `slap.time`, no steering.
  - `guards(w, nx, ny)`: `mode === "charge" && modeTime <= guard.window && facing`.
  - `slapTargets(by: Wrestler, standing: ReadonlyArray<Wrestler>): Array<Wrestler>` — centres within `radius(by) + reach + radius(other)`, within `angle` of the heading, not `held`.
  - Event `{ type: "slap"; id: string }`.

A release with `modeTime < tap` slaps instead of launching. A target that is charging (any time, any facing) is stunned, cause `slap`; any other target gets `speed * knockback` away and `slap.meter`. A roll into a guard stuns the roller, cause `guard`; the guard does not move.

- [ ] **Step 1:** Tests:

```ts
it("slaps on a tap and rolls on a hold", () => { /* release at 0.1 s → mode "slap"; at 0.3 s → "roll" */ });
it("reaches someone just in front and nobody behind or far", () => {});
it("stuns a charging wrestler, inside the guard window and after it", () => {});
it("only nudges one who is walking", () => {});
it("stuns whoever rolls into a guard within 0.4 s", () => {});
it("does not guard after 0.4 s", () => { /* roll into a charge of 0.6 s: target moves, roller not stunned */ });
it("gives the same result for two taps whichever wrestler is first", () => {
  // a presses, 0.05 s later b presses, a releases: b stunned — with ids ["a","b"] and ["b","a"]
});
```

Update the old `front guard` describe to the 0.4 s window.

- [ ] **Step 2:** FAIL. **Step 3:** Implement in `SumoMatch.input`'s release branch.
- [ ] **Step 4:** Drawing and sound: an arm swipe pose `slap`; a white belt flash while guarding; a small burst at the slapped; effect `slap` in `sound.ts` (noise snap, 0.1 s).
- [ ] **Step 5:** PASS. Commit `Sumo: tap to slap, guard only the first moment`.

### Task 5: Grab and throw

**Files:**
- Create: `grab.ts`, `grab.test.ts`
- Modify: `sumo.ts`, `match.ts`, `wrestlers.ts`, `wrestlerPose.ts`, `fx.ts`, `README.md`

**Interfaces:**
- Produces:
  - `SUMO.grab = { time: 1, spins: 2, hold: 0.8, flight: 0.6, far: 9, farMeter: 9 }`.
  - Modes `"grab"`, `"held"`, `"thrown"`; `Wrestler.partner: string | null`.
  - `startGrab(by, victim)`, `stepGrab(by, victim, dt): boolean` (true when it is time to throw), `throwOff(by, victim): void`, `breakGrab(by, victim): void`.
  - Events `{ type: "grab" | "throw" | "break"; by: string; to: string }`.

A rolling wrestler touching a stunned one grabs instead of hitting. During `grab` the grabber stands, the stick sets their `heading` at once, and the victim circles them at `hold * (radiusOf(by) + radiusOf(victim))`, `spins` turns in `time`. The throw goes along the grabber's heading, `far + farMeter * victim.meter` metres in `flight` seconds; a `thrown` wrestler touches nothing (no wrestlers, drums, gong, barrels), is credited to the grabber, and ends in `recover`. Any hit on the grabber breaks the grab; the victim returns to `walk`.

- [ ] **Step 1:** Tests:

```ts
it("grabs a stunned wrestler on contact instead of shoving", () => {});
it("throws by itself after 1 s the way the stick points", () => {}); // stick (0,1): victim y grows
it("throws 9 m with an empty meter and 18 m with a full one", () => {});
it("throws a full meter off the platform from the middle, with the grabber's point", () => {});
it("frees the victim when the grabber is rolled into", () => {});
it("frees the victim when the grabber falls", () => {});
it("finishes a throw that the buzzer interrupts, without a point", () => {});
it("cannot grab someone held or thrown", () => {});
```

- [ ] **Step 2:** FAIL. **Step 3:** Implement; skip `held` and `thrown` in `contacts()`.
- [ ] **Step 4:** Drawing: grabber pose `grab` (arms up), victim drawn lifted 1 m and lying flat while `held` and `thrown` (drawing only, `height` stays 0); a trail in the thrower's colour; a big burst at the landing or the fall.
- [ ] **Step 5:** PASS. Commit `Sumo: grab the stunned and throw them`.

### Task 6: Gong and tilt

**Files:**
- Create: `gong.ts`, `gong.test.ts`, `gongView.ts`, `../assets/gong/`
- Modify: `match.ts`, `models.ts`, `props.ts`, `stage.ts`, `camera.ts`, `hud.ts`, `fx.ts`, `README.md`

**Interfaces:**
- Produces:
  - `GONG = { radius: 0.9, inset: 1.1, first: 10, again: 15, warn: 2.5, tip: 5, ramp: 0.5, slide: 2.5 }`.
  - `class Gong { pos: Vec2 | null; tilt: { dir: number; warn: number; left: number; by: string } | null; step(dt, radius, random): Array<"up" | "tip" | "level">; strike(by: string): void; push(): Vec2 }` — `push()` is the drift this moment, zero unless tipping.
  - `match.gong: Gong`. Events `gongUp {pos}`, `gong {by, pos, dir}`, `tip {dir}`, `level`.

The gong stands at a random angle at `radius - inset`, solid like a drum. A roll striking it: `dir` = the gong's angle + π, the gong goes, `warn` s later the drift starts, rising over `ramp`, for `tip` s; the next gong `again` s after that. Drift moves every standing wrestler except `thrown` ones by `slide` m/s toward `dir`, past the rim limit. During a tilt, a standing wrestler with no `touchedBy` is credited to the striker.

- [ ] **Step 1:** Tests:

```ts
it("appears at 10 s on the rim, one at a time", () => {});
it("tips away from the gong 2.5 s after a roll strikes it", () => {
  // strike at angle 0 → dir ≈ π; no drift during warning; after it, an idle wrestler's x falls
});
it("ignores walkers and slaps", () => {});
it("slides an idle wrestler off the edge, scoring for the striker", () => {});
it("lets a walker hold their ground uphill", () => {}); // walking against dir: does not fall
it("puts up the next gong 15 s after the tilt ends", () => {});
it("moves the gong inward when the edge falls under it", () => {});
```

- [ ] **Step 2:** FAIL. **Step 3:** Implement.
- [ ] **Step 4:** Make the `gong` model (a round bronze gong in a wooden frame, about 2 m wide, mm, z up, front -y; parts `frame`, `disc`, `glow_boss`) as a 3D Builds artifact, export STL and `colors.json` into `../assets/gong/`, add to `models.ts`.
- [ ] **Step 5:** Drawing: `gongView.ts` places it facing the centre, swings the disc when struck; arrows on the floor and a glow on the low rim during `warn`; the camera rolls the picture 4° toward `dir` while tipping (not when `calm`); HUD call "The floor tips!"; play effect `gong`.
- [ ] **Step 6:** `npx vp test && npx vp check` → PASS (includes `assets.test.ts`). Commit `Sumo: a gong that tips the platform`.

### Task 7: Fish barrels

**Files:**
- Create: `barrels.ts`, `barrels.test.ts`, `barrelView.ts`, `../assets/fish_barrel/`, `../assets/fish/`
- Modify: `match.ts`, `models.ts`, `props.ts`, `stage.ts`, `fx.ts`, `sound.ts`, `README.md`

**Interfaces:**
- Produces:
  - `BARREL = { radius: 0.7, max: 2, first: 5, again: 10, clear: 2.5, margin: 1 }`; `FISH = { speed: 14, radius: 0.5, meter: 0.15 }`.
  - `interface Barrel { id: number; pos: Vec2 }`, `interface Fish { id: number; by: string; pos: Vec2; vel: Vec2 }`.
  - `class Barrels { barrels; fish; step(dt, radius, taken, random): void; open(barrel: Barrel, by: string, others: ReadonlyArray<Wrestler>, random): Fish | null; fly(dt, standing: ReadonlyArray<Wrestler>, radius): Array<{ fish: Fish; hit: Wrestler }> }`.
  - Events `barrel {id, pos}`, `fish {by, target}`, `splat {id, pos}`.

A roll touching a barrel opens it and rolls on. The target is a random standing wrestler other than the roller, not `held` or `thrown`; the fish flies straight at where they are at that moment, until it hits anyone but the roller, or leaves `radius + 2`. A hit: stun (cause `fish`) and `FISH.meter`; a grabber hit drops the victim. Guard does not block. Walkers are stopped by a barrel as by a drum.

- [ ] **Step 1:** Tests:

```ts
it("has at most two barrels, clear of drums, gong and wrestlers", () => {});
it("fires at another wrestler, never the roller", () => {});
it("stuns whoever it hits", () => {});
it("misses one who stepped out of its way", () => {});
it("goes through a guard", () => {});
it("fires nothing when nobody else stands", () => {});
it("comes back 10 s after being used", () => {});
```

- [ ] **Step 2:** FAIL. **Step 3:** Implement.
- [ ] **Step 4:** Models `fish_barrel` (open wooden barrel, fish tails sticking out; 1.4 m wide) and `fish` (about 1 m long), as in Task 6 Step 4.
- [ ] **Step 5:** Drawing: `barrelView.ts` for barrels (pop up, burst into staves) and fish (tail wagging, a shadow under it so it can be dodged); effect `splat`.
- [ ] **Step 6:** PASS. Commit `Sumo: barrels that fire fish`.

### Task 8: Bouncier drums

**Files:** Modify `match.ts` (`hitDrums`), `sumo.ts`, `fx.ts`, `stage.ts`, `match.test.ts`, `README.md`

**Interfaces:** `SUMO.drum = { radius: 1.05, bounce: 1.35, kick: 6, turn: 0.35 }`.

- [ ] **Step 1:** Replace the `drums` describe: a roll leaves at 1.35 × its inward speed (capped at `maxSpeed`); a walker touching a drum is thrown back at 6 m/s and cannot steer meanwhile; a drum adds no meter; a walker standing against a drum is not bounced forever (speed 0 after 2 s of no input).
- [ ] **Step 2:** FAIL. **Step 3:** Implement: non-rolling with `inward < -0.01` → outward velocity `kick`, `knocked = kick / SUMO.grip.knocked`.
- [ ] **Step 4:** A deeper drum squash in `stage.ts`. PASS. Commit `Sumo: drums bounce harder`.

### Task 9: Bots

**Files:** Modify `bots.ts`, `bots.test.ts`. If `bots.ts` passes 700 lines, move steering helpers (`roomAhead`, `wayRound`, `bankShot`) to `botSteering.ts`.

**Interfaces:** `createBots(match, ids, random, tempers)` unchanged; bots use only `match.input`.

Rules, in priority order: keep off the rim and walk uphill during a tilt; if `grab`bing, point the stick at the nearest edge; roll into a stunned wrestler in range (grab); step aside from a fish or a roll heading at them; guard an incoming roll by pressing A when it is about 0.25 s away (turtle 0.6, others 0.15 chance); slap whoever is within reach and charging; strike a gong or barrel when the way is clear (trickster first); otherwise hunt as now.

- [ ] **Step 1:** Delete tests tied to rounds, pickups and dropping rings. Add one seeded test per rule above, e.g. `it("grabs a stunned wrestler it can reach")`, `it("aims its throw at the nearest edge")`, `it("presses guard late enough that it holds when the roll lands")`, `it("walks uphill during a tilt")`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. Commit `Sumo: bots use the new moves`.

### Task 10: Balance, docs, preview

**Files:** Modify `balance.test.ts`, `sumo.ts` numbers, `README.md`, `packages/games/README.md` if wrong, `preview.ts`

- [ ] **Step 1:** 40 seeded matches of four bots (`beforeAll`, timeout 120 s). Assert: every match ends by 300 s of match time; a median of 12…60 knockouts per match; at least 25% of knockouts before 120 s; at least 3 of the 4 knockout ways happen across the run (shove, throw, tilt, drum-credited); no temper wins more than 0.45 matches per seat; mean time `stunned` or `held` per wrestler under 20% of the match.
- [ ] **Step 2:** Run `npx vp test balance`; tune only `SUMO`, `GONG`, `BARREL`, `FISH` numbers until it passes, and report which changed.
- [ ] **Step 3:** Rewrite Sumo's `README.md` summary, features, controls, architecture and glossary to the spec.
- [ ] **Step 4:** `npm run ready` → PASS. Play a full match in the dev app and report what looked wrong. A playtest by people is the user's.
- [ ] **Step 5:** Commit `Sumo: balance and docs for the brawl`.
