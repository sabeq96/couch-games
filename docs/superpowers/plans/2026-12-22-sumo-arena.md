# Sumo Arena Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A 1–6 player sumo knockout game on one shared camera, with bots, pickups and a good-looking low-poly world.

**Architecture:** Pure, seeded TypeScript rules (`SumoMatch`) step at a fixed 1/120 s and emit events. Three.js modules only read match state and events. One new gamepad layout, `stick`.

**Tech Stack:** TypeScript, Three.js 0.187 (already installed), Vue 3, Vite+ (`vp`).

**Spec:** docs/superpowers/specs/2026-12-22-sumo-arena-design.md

## Global Constraints

- Everything lives in `packages/games/src/sumo/` except: `types.ts`, `index.ts`, `apps/gamepad/src/App.vue`, `session.ts`, and the new `StickLayout.vue`, `stick.ts`, `stick.test.ts`, plus docs.
- Rules files (`sumo.ts`, `arena.ts`, `pickups.ts`, `match.ts`, `bots.ts`, `awards.ts`, `conditions.ts`) never import three or touch the DOM; randomness only via an injected `random: () => number`.
- No new dependencies. No image, model, font or sound files. Do not edit `pong/` or `kart/`.
- Units: metres, seconds, radians. Rules plane: `x` right on the TV, `y` down the TV (toward the camera); world `(x, height, z)` = `(pos.x, h, pos.y)`. Heading 0 = +x, growing toward +y.
- 1–6 people; bots fill up to 4 wrestlers.
- 60 fps with six wrestlers: one shadow-casting light, instancing for repeats, pixel ratio ≤ 1.5. Every geometry, material, texture and render target is disposed in `dispose()`.
- Match the surrounding style: explicit `.ts` imports, tuning in named const objects, short comments saying why. Use the glossary's words.
- Per task: `npx vp check` clean and `npx vp run -r test` green, then commit only that task's files, message ending `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. Never push.

## Review Focus

1. Malformed or non-finite phone input (`NaN`, missing fields, unknown id): ignored; state stays finite. → Task 1
2. The last wrestlers fall in the same step: nobody scores, a new round starts. → Task 1
3. A finger leaves the screen, the page hides, or the layout unmounts while held: stick returns to zero and Dash is released. → Task 3
4. One person alone: bots join, and after that person is out the round still ends. → Tasks 2, 6
5. Quit and Play again repeatedly: no leaked canvas, timer, listener or GPU memory. → Task 6

---

### Task 1: Rules

**Files:** Create `sumo.ts` (wrestler, tuning), `arena.ts` (rings, drums), `pickups.ts`, `match.ts`; tests `arena.test.ts`, `match.test.ts`.

**Interfaces — Produces:**

```ts
// sumo.ts
export interface Vec2 { x: number; y: number }
export type Mode = "walk" | "charge" | "roll" | "recover" | "dizzy" | "out";
export interface Wrestler {
  id: string; pos: Vec2; vel: Vec2; heading: number;
  mode: Mode; modeTime: number;      // s spent in the mode
  power: number;                     // 0…1: charge so far, or the roll's launch charge
  stick: Vec2; dash: boolean;        // latest input
  knocked: number;                   // s of poor grip left after a shove
  giant: number; spikes: number;     // s left
  height: number; fallSpeed: number; // height 0 on the platform, negative once falling
  touchedBy: string | null; touchedLeft: number; // credit, s left
}
export interface Stats { knockouts: number; drums: number; selfOuts: number; pickups: number; blocked: number }
export const SUMO: { /* all tuning */ };
export function radiusOf(w: Wrestler): number;
// arena.ts
export const RINGS: readonly [12, 9, 6.5, 4.5];  // outer radii, outermost first
export interface Drum { pos: Vec2; radius: number; ring: number } // drops with ring index
export type LayoutId = "cross" | "gate" | "triangle" | "scatter" | "carousel";
export function drumsAt(layout: LayoutId, time: number): Drum[]; // carousel turns with time
export function pickLayout(random: () => number, last: LayoutId | null): LayoutId;
// pickups.ts
export type PickupKind = "giant" | "shockwave" | "spikes" | "ice";
export interface Pickup { id: number; kind: PickupKind; pos: Vec2 }
export interface IcePatch { pos: Vec2; radius: number; left: number }
// match.ts
export type SumoEvent =
  | { type: "round"; round: number; layout: LayoutId } | { type: "fight" }
  | { type: "launch"; id: string; power: number }
  | { type: "hit"; by: string; to: string; pos: Vec2; force: number; blocked: boolean } // force 0…1
  | { type: "drum"; id: string; drum: number; pos: Vec2 }
  | { type: "dizzy"; id: string }
  | { type: "crack"; ring: number } | { type: "drop"; ring: number }
  | { type: "spawn"; pickup: Pickup } | { type: "pickup"; id: string; kind: PickupKind; pos: Vec2 }
  | { type: "out"; id: string; by: string | null; pos: Vec2; last: boolean }
  | { type: "win"; id: string | null } | { type: "end" };
export class SumoMatch {
  constructor(ids: string[], random?: () => number);
  readonly wrestlers: Wrestler[]; readonly stats: Map<string, Stats>; readonly wins: Map<string, number>;
  phase: "countdown" | "fight" | "roundEnd" | "over"; phaseTime: number;
  round: number; layout: LayoutId; time: number;   // time = s of fight this round
  radius: number;                                  // current platform radius
  cracking: number | null;                         // ring index about to drop
  drums: Drum[]; pickups: Pickup[]; ice: IcePatch[];
  input(id: string, data: unknown): void;          // {stick:{x,y}} | {button:"dash",down}
  update(dt: number): void;                        // fixed 1/120 s steps inside
  takeEvents(): SumoEvent[];
  result(): { scores: { playerId: string; score: number }[] }; // wins, then knockouts
}
```

**Values:** countdown 3 s; round end 2.5 s; first to 3 wins. Wrestler radius 0.9, giant ×1.45. Walk 4 m/s, charge creep 0.6 m/s, charge turn 5 rad/s. Full charge at 1.0 s, dizzy when held past 1.5 s, dizzy 1.2 s. Launch 8→18 m/s by power; roll drag 9 m/s²; roll ends under 3.5 m/s; recover 0.45 s. Front guard: attacker within 70° of heading. Drum radius 0.8, bounce ×1.15, speed cap 22. Credit 4 s. Crack warning 3 s; drops at 15, 27, 39 s; core then shrinks 4.5→0 over 15 s. Pickups every 8 s, at most 2; giant 5 s, spikes 4 s, ice radius 2.2 for 6 s, shockwave radius 5. These are starting values; Task 7 tunes them.

- [ ] **Tests first**, one behaviour each: quick tap launches at 8, full charge at 18; launch follows heading; stick ignored while rolling; held past 1.5 s → dizzy; walking into the rim for 10 s stays on; rolling over it falls; a shoved wrestler falls; front guard blocks and throws the attacker back; the same hit from behind moves the defender at least 3× further and breaks the charge; drum bounce speeds up and never exceeds 22; no two bodies or drums overlap after 20 s of random input; out within 4 s of a touch credits the toucher, later credits nobody and counts a `selfOut`; crack precedes drop by 3 s; drums and pickups on a dropped ring go; every round ends by 60 s even with no input; simultaneous outs score nobody and start a new round; third win ends the match; each pickup's effect; spikes prevent dash; malformed input (`null`, `{stick:{x:NaN,y:0}}`, stick length > 1 clamped, unknown id) leaves state finite; the same seed and inputs give identical states; result order uses knockouts as tie-break.
- [ ] Run, see them fail; implement; see them pass; check; commit "Sumo: match rules".

### Task 2: Bots, awards and balance

**Files:** Create `bots.ts`, `awards.ts`, `conditions.ts`; tests `bots.test.ts`, `awards.test.ts`, `balance.test.ts`.

**Interfaces — Consumes:** Task 1. **Produces:**

```ts
export type Temper = "bully" | "turtle" | "trickster";
export function botPlayers(count: number, taken: readonly string[]): { id: string; name: string; color: string }[];
export function createBots(match: SumoMatch, ids: readonly string[], random?: () => number, tempers?: readonly Temper[]): (dt: number) => void;
export interface Award { title: string; id: string }
export function awards(match: SumoMatch): Award[]; // at most 3, only when earned, different people where possible
export type Setting = "sunset" | "lanterns" | "snow";
export function pickSetting(random: () => number): Setting;
```

Bots act only through `match.input`, with reaction delay (0.2–0.45 s) and aim error, so people can beat them. Bully rams the nearest; turtle digs in facing threats and keeps to the centre; trickster banks off drums and turns at the last moment. All leave a cracking ring, steer off the rim and want nearby pickups.

- [ ] Tests first: bots' inputs stay in range; a bot leaves a cracking ring at least 90% of the time; names and colours are unique and avoid `taken`; no award for a zero stat; same seed, same match.
- [ ] `balance.test.ts`: 200 seeded four-bot rounds with mixed tempers assert: median 15–45 s, max ≤ 60 s, no temper above 45% of wins when all three plus one random play, credited knockouts ≥ 60%, some knockouts within 1.5 s of a drum bounce. It must run in under 10 s.
- [ ] Implement, tuning numbers in Tasks 1–2 only as needed; report the measured figures; commit "Sumo: bots, awards and balance checks".

### Task 3: Stick layout

**Files:** Modify `packages/games/src/types.ts`, `packages/games/src/index.ts` (type export only), `apps/gamepad/src/App.vue`, `apps/gamepad/src/session.ts`; create `apps/gamepad/src/stick.ts`, `stick.test.ts`, `layouts/StickLayout.vue`.

**Interfaces — Produces:** `ControllerLayout` gains `"stick"`; `export type StickInput = { stick: { x: number; y: number } } | { button: "dash"; down: boolean }`; `stickVector(origin: Point, point: Point, radius: number): Point` (length ≤ 1, dead zone 0.12 rescaled to start at 0).

- [ ] Tests first for `stickVector`: centre → 0; inside the dead zone → 0; at the radius → length 1; past it → clamped, direction kept.
- [ ] Layout: left half shows the stick where the thumb lands, right half is Dash and visibly fills while held (1.0 s full, warning colour past it, 1.5 s limit). Two fingers at once via pointer capture and pointer ids. Stick sends at most every 33 ms, but the final zero at once. `pointercancel`, page hidden and unmount release both. No scrolling, zooming, selection or context menu. Works at 375×812 and 812×375.
- [ ] Check in a browser at both sizes; commit "Gamepad: stick and Dash layout".

### Task 4: Wrestlers

**Files:** Create `wrestlerModel.ts`, `wrestlers.ts`, `rimLight.ts`; test `wrestlerPose.test.ts` with pure pose maths in `wrestlerPose.ts`.

**Interfaces — Consumes:** `Wrestler`, `SumoEvent`, `radiusOf`. **Produces:**

```ts
export interface Wrestlers { update(events: SumoEvent[], dt: number): void; head(id: string): Vector3; dispose(): void }
export function createWrestlers(scene: Scene, match: SumoMatch, colors: Record<string, string>): Wrestlers;
```

- [ ] Model from merged primitives, about 2 m tall: huge belly, heavy chest and thighs, short arms, head with topknot and simple face, thick belt with front knot and hanging strands in the player colour. Must read as sumo in silhouette from the match camera. Skin tones vary by wrestler.
- [ ] Animation, blended, never snapping: idle breathing; waddle synced to distance walked (weight shifts side to side, feet lift, arms swing, belly lags); squat with hands forward, shaking harder as `power` grows and glowing; tuck into a belted ball that rolls by distance/radius about the correct axis; stand up; dizzy sway with circling stars; flailing fall. Hits squash the body along the hit direction.
- [ ] Rim light through `onBeforeCompile` in `rimLight.ts`. Ground ring in the player colour with a facing pointer that lengthens with charge. Giant scales smoothly; spikes show studs.
- [ ] Pose tests: roll angle matches distance; the walk cycle does not advance while still; all pose values finite for every mode at time 0. Commit "Sumo: wrestlers".

### Task 5: Stage and settings

**Files:** Create `stage.ts`, `settings.ts`, `stageShaders.ts`, `props.ts`.

**Interfaces — Consumes:** `RINGS`, `Drum`, `IcePatch`, `Pickup`, `SumoEvent`, `Setting`. **Produces:**

```ts
export interface Stage { sun: DirectionalLight; update(events: SumoEvent[], dt: number): void; dispose(): void }
export function createStage(scene: Scene, match: SumoMatch, setting: Setting): Stage;
```

- [ ] Four concentric platform pieces with packed-clay top, straw-rope rim and rocky underside; a ring glows along procedural cracks and trembles for its 3 s, then breaks into chunks that tumble away; all pieces return at the `round` event. The core shrinks with `match.radius`.
- [ ] Taiko drums (standing, red-brown barrel, pale skin, studs) that pulse when hit and fall with their ring; pickups as distinct floating shapes with a light column, never told apart by colour alone; ice patch with sheen.
- [ ] Gradient-sky dome and animated cloud sea by shader. `sunset`: warm low sun, torii gate. `lanterns`: moonlight, strings of glowing paper lanterns, fireflies. `snow`: cold bright peaks, pines, falling snow. Props never stand between the camera and the platform. Fog blends the horizon.
- [ ] Commit "Sumo: stage and three settings".

### Task 6: Camera, effects, HUD and the game itself

**Files:** Create `camera.ts`, `camera.test.ts`, `fx.ts`, `hud.ts`, `render.ts`, `index.ts`, `pace.ts`, `pace.test.ts`; modify `packages/games/src/index.ts` (register after kart).

**Interfaces — Consumes:** Tasks 1–5. **Produces:** `export const sumo: GameDefinition` (`id: "sumo"`, `name: "Sumo"`, 1–6 players, `controller: "stick"`); `paceOf(match, people: string[], sinceLastOut: number): number` → 0.25 for 0.7 s after a round's last knockout, 2.5 while only bots are left fighting, otherwise 1.

- [ ] Camera tests first: at 16:9, 4:3 and 21:9 the whole platform and any standing wrestler stay in frame below the HUD. Camera sits about 50° up, eases in as the platform shrinks and leans toward the fight; it never turns, so up on the stick stays up on the TV.
- [ ] Effects: dust on steps and launches, sparks scaled by `force`, roll trail in the player colour, shockwave ripple, drum pulse ring, shake (capped), restrained bloom via EffectComposer with ACES and OutputPass.
- [ ] HUD (HTML like Pong's): a card per wrestler with name, colour, win dots, dimmed when out; name tags over heads; countdown; "Ana knocked out Ben"; ring warning; round winner; final standings with awards for 4 s, then `ctx.end`. Bot names go in the result as kart does. Text set with `textContent`.
- [ ] Loop as kart's (`MAX_DT` 1/20); `stop()` cleans up fully. Tests for `paceOf`. Commit "Sumo: playable game".

### Task 7: Playtest, tune, document

- [ ] Play through the launcher with a gamepad page; screenshots of each setting, every move, 1 and 6 wrestlers; frame time measured; start/quit ten times for leaks. Fix what is found.
- [ ] `GLOSSARY.md`, `FEATURES.md` ("As a player I want…"), `ARCHITECTURE.md`, README if it lists games; root version 0.10.0 as earlier features bumped the minor. Commit "Document sumo".
