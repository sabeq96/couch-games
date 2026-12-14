# Pong Power-ups, Neon Look and Player Colours Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a shared 6-colour player palette (lobby + games), and make Pong first-to-5 with five power-ups and a neon look.

**Architecture:** The palette lives in `packages/games`; the launcher `Room` hands out colour slots and passes the colour to games on `Player`. Pong rules stay a pure, tested `PongMatch` that now also tracks power-ups, effects, a bonus ball and a shield, and emits events (`hit`, `point`, `pickup`, `shieldSave`) for the renderer. The Excalibur layer is split out of `pong/index.ts` into a renderer that reads match state and events.

**Tech Stack:** TypeScript, Vue 3 + Tailwind/daisyUI (launcher), Excalibur 1.0.1, vite-plus (`vp test`).

**Spec:** `docs/superpowers/specs/2026-12-14-pong-powerups-neon-design.md`

## Global Constraints

- Palette, in slot order: Cyan `#22D3EE`, Pink `#FF4FA3`, Lime `#A3E635`, Amber `#FBBF24`, Violet `#A78BFA`, Orange `#FF7A3D`; grey `#6B7280` for no slot.
- `packages/games` and `packages/net` import nothing from the repo. Rules import nothing from Excalibur.
- `WIN_SCORE` = 5, no win-by-2. Serve delay and time-based speed-up unchanged.
- Power-up numbers: effects last 3 hits; speed ×1.5 (cap 1.5 × `MAX_SPEED`); big ×1.6; small ×0.6; bonus ball ×0.7 speed; shield = ¼ of court height, centred; court power-up lives 8 s; first ~5 s after a serve, then every 6–10 s.
- Run tests with the local binary (the root `package.json` currently pins an npm version that blocks `npm test`): `cd <package> && ../../node_modules/.bin/vp test`.
- New libraries: none.

## Review Focus

1. **Both balls leave in the same substep** (bonus past opponent and main past owner) — exactly one point is scored, the first one detected, and everything resets once. Test in Task 5.
2. **A boosted ball at 1.5 × `MAX_SPEED` at 30 fps** must not tunnel through a paddle or the shield. Test in Task 3 (paddle) and Task 6 (shield).
3. **A big paddle near the wall** must stay inside the field (clamp its centre by its current half-height). Test in Task 3.
4. **Winner reached by a bonus-ball point** stops the match like a normal point. Test in Task 5.
5. **A grey player in the lobby when two players leave between games** — grey players are promoted in join order, and a player's colour never switches between two colours. Test in Task 1.

---

## File Structure

- `packages/games/src/colors.ts` (create) — palette and `playerColor(slot)`.
- `packages/games/src/types.ts` (modify) — `Player.color`.
- `packages/games/src/index.ts` (modify) — export palette.
- `apps/launcher/src/room.ts` (modify) — slot assignment.
- `apps/launcher/src/session.ts` (modify) — pass `color` into `Player`.
- `apps/launcher/src/components/JoinInfo.vue` (modify) — coloured chips.
- `packages/games/src/pong/rules.ts` (modify) — match state, power-ups, multiball, shield, events.
- `packages/games/src/pong/powerups.ts` (create) — power-up kinds, constants, effect bookkeeping helpers (keeps `rules.ts` focused on ball physics).
- `packages/games/src/pong/rules.test.ts`, `powerups.test.ts` (modify/create).
- `packages/games/src/pong/index.ts` (modify) — wiring only.
- `packages/games/src/pong/render.ts` (create) — Excalibur neon renderer.
- `packages/games/src/pong/hud.ts` (create) — scores, names, badges, banner.
- `GLOSSARY.md`, `FEATURES.md`, `ARCHITECTURE.md` (modify as noted).

---

### Task 1: Palette and colour slots in the room

**Files:**
- Create: `packages/games/src/colors.ts`
- Modify: `packages/games/src/index.ts`, `apps/launcher/src/room.ts`
- Test: `apps/launcher/src/room.test.ts`

**Interfaces:**
- Produces: `PLAYER_COLORS: ReadonlyArray<string>` (6 hex strings, order above), `NO_COLOR = "#6B7280"`, `playerColor(slot: number | null): string` — exported from `@couch/games`.
- Produces: `RoomPlayer.slot: number | null` (index into `PLAYER_COLORS`, null = grey).

Rules for `Room`:
- `join` (new player): slot = remembered slot for that name (trim + lowercase key) if free, else the lowest free slot, else `null`. Remember the name → slot when assigned.
- In-game rejoin keeps the existing record and slot.
- Whenever players are removed (`disconnect` between games, `endGame`), hand each freed slot to grey players in join order (lowest free slot first), and remember it for them.

- [ ] **Step 1: Write failing tests** in `room.test.ts`:

```ts
test("slots are handed out in join order", () => {
  const room = new Room();
  joined(room, "A", "B", "C");
  expect(room.players.map((p) => p.slot)).toEqual([0, 1, 2]);
});
test("7th player is grey", () => {
  const room = new Room();
  joined(room, "A", "B", "C", "D", "E", "F", "G");
  expect(room.players[6]?.slot).toBeNull();
});
test("leaving between games frees the slot and the earliest grey player takes it", () => {
  const room = new Room();
  joined(room, "A", "B", "C", "D", "E", "F", "G", "H");
  room.disconnect("cB");
  room.disconnect("cD");
  expect(room.players.find((p) => p.name === "G")?.slot).toBe(1);
  expect(room.players.find((p) => p.name === "H")?.slot).toBe(3);
  expect(room.players.find((p) => p.name === "A")?.slot).toBe(0); // others unchanged
});
test("rejoining by name between games gets the old slot back when free", () => {
  const room = new Room();
  joined(room, "A", "B");
  room.disconnect("cA");
  room.join("cA2", "a");
  expect(room.players.find((p) => p.name === "a")?.slot).toBe(0);
});
test("rejoining gets the lowest free slot when the old one is taken", () => {
  const room = new Room();
  joined(room, "A", "B");
  room.disconnect("cA");
  room.join("cX", "X"); // takes slot 0
  room.join("cA2", "A");
  expect(room.players.find((p) => p.name === "A")?.slot).toBe(2);
});
test("in-game rejoin keeps the slot", () => {
  const room = new Room();
  joined(room, "A", "B");
  room.startGame();
  room.disconnect("cB");
  room.join("cB2", "B");
  expect(room.players[1]?.slot).toBe(1);
});
test("endGame frees slots of dropped players for grey players", () => {
  const room = new Room();
  joined(room, "A", "B", "C", "D", "E", "F", "G");
  room.startGame();
  room.disconnect("cA");
  room.endGame();
  expect(room.players.find((p) => p.name === "G")?.slot).toBe(0);
});
```

Also in a new `packages/games/src/colors.test.ts`: `playerColor(0) === "#22D3EE"`, `playerColor(5) === "#FF7A3D"`, `playerColor(null) === "#6B7280"`, `PLAYER_COLORS.length === 6`.

- [ ] **Step 2: Run** `cd apps/launcher && ../../node_modules/.bin/vp test` and `cd packages/games && ../../node_modules/.bin/vp test` — new tests FAIL (`slot` undefined / module missing).
- [ ] **Step 3: Implement** `colors.ts`, export from `index.ts`, and the slot rules in `room.ts` (a private `lastSlot: Map<string, number>` and a private `fillFreeSlots()` called after removals).
- [ ] **Step 4: Run both test commands** — all PASS (31 launcher + new; 12 games + new).
- [ ] **Step 5: Commit** — `git commit -m "Give each player a colour slot from a shared palette"` (add only the files above).

---

### Task 2: Colour reaches games and the lobby

**Files:**
- Modify: `packages/games/src/types.ts`, `apps/launcher/src/session.ts`, `apps/launcher/src/components/JoinInfo.vue`, `GLOSSARY.md`, `FEATURES.md`
- Test: `apps/launcher/src/session.test.ts`

**Interfaces:**
- Consumes: `playerColor`, `RoomPlayer.slot` (Task 1).
- Produces: `Player = { id: string; name: string; index: number; color: string }` (hex).

- [ ] **Step 1: Write the failing test** in `session.test.ts`, following the file's existing pattern for starting a game: after two players join and Pong starts, the players handed to the game have `color` `"#22D3EE"` and `"#FF4FA3"`.
- [ ] **Step 2: Run** `cd apps/launcher && ../../node_modules/.bin/vp test` — FAIL.
- [ ] **Step 3: Implement** — add `color` to `Player`; in `session.start` map `color: playerColor(p.slot)`. In `JoinInfo.vue`, each chip gets a `2px` border and a leading `w-4 h-4 rounded-full` dot, both `playerColor(player.slot)` via inline `style`; the existing greying (`opacity-40`) stays.
- [ ] **Step 4: Run tests** — PASS. Run `cd apps/launcher && ../../node_modules/.bin/vue-tsc -b` — no type errors.
- [ ] **Step 5: Docs** — GLOSSARY: Player becomes `{ id, name, index, color }`; add **Player colour**: "One of six palette colours a player gets on join and keeps while in the room; grey when all six are taken. Shared by the launcher and all games." Update the Home row to mention colours. FEATURES: add "**Player colours.** As a player I want my own colour in the lobby and in every game so that I can spot myself at a glance; I keep it all evening and get it back if I rejoin."
- [ ] **Step 6: Check in the browser** — run the launcher dev server, join with two phones (or two browser tabs on `/gamepad/`), Home shows a cyan and a pink chip.
- [ ] **Step 7: Commit** — `git commit -m "Show player colours in the lobby and pass them to games"`.

---

### Task 3: Match core — first to 5, ball ownership, events, paddle sizes, speed power-up plumbing

**Files:**
- Create: `packages/games/src/pong/powerups.ts`, `packages/games/src/pong/powerups.test.ts`
- Modify: `packages/games/src/pong/rules.ts`, `packages/games/src/pong/rules.test.ts`

**Interfaces:**
- Produces in `powerups.ts`:
  - `type PowerUpKind = "speed" | "big" | "small" | "multiball" | "shield"`
  - `POWERUP = { hits: 3, speedFactor: 1.5, bigFactor: 1.6, smallFactor: 0.6, bonusFactor: 0.7, radius: 18, lifetime: 8, firstDelay: 5, minGap: 6, maxGap: 10 }`
  - `type Effects = Partial<Record<PowerUpKind, number>>` (remaining hits; key absent = inactive)
- Produces in `rules.ts`:
  - `WIN_SCORE = 5`
  - `interface Ball { x: number; y: number; vx: number; vy: number; hitter: Side | null; boosted: boolean }`
  - `interface BonusBall extends Ball { owner: Side; hits: number }` (`owner` = side that picked up multiball; `hitter` starts as `owner`)
  - `type MatchEvent = { type: "hit"; side: Side; x: number; y: number } | { type: "point"; side: Side } | { type: "pickup"; side: Side; kind: PowerUpKind } | { type: "shieldSave"; side: Side; x: number; y: number }`
  - `PongMatch` public fields: `ball: Ball`, `bonus: BonusBall | null`, `powerUp: { kind: PowerUpKind; x: number; y: number; age: number } | null`, `effects: Record<Side, Effects>`, plus existing `score`, `paddleY`.
  - `PongMatch.paddleHeight(side: Side): number` — `PADDLE.height × (big ? 1.6 : 1) × (opponent has small ? 0.6 : 1)`.
  - `PongMatch.takeEvents(): Array<MatchEvent>` — returns and clears queued events.
  - Test helper exported from `rules.test.ts` only: `ball(partial)` filling `hitter: null, boosted: false`.

Behaviour in this task:
- Ball speed each substep = `ballSpeed(sinceServe) × (boosted ? 1.5 : 1)`.
- A paddle hit sets `hitter`, emits `hit`, then runs hit bookkeeping: if the hitter has `speed`, set `boosted = true` and decrement; otherwise `boosted = false`. Decrement the hitter's `big` and `shield`, and the **opponent's** `small`. Remove a key when it reaches 0.
- Paddle collision and `tiltToPaddleY` clamping use the current `paddleHeight(side) / 2`. Clamp the paddle centre each step so the paddle stays inside the field.
- A point emits `point`, resets the main ball (`hitter: null, boosted: false`). Effects survive.
- Substep `MAX_STEP` must keep the fastest ball (1.5 × `MAX_SPEED`) from crossing a paddle in one substep: use `1 / 240`.

- [ ] **Step 1: Update existing tests** to build balls with the `ball()` helper; change the winner test to `score = { left: 5, right: 1 }` and add `{ left: 4, right: 4 }` → `winner === null`.
- [ ] **Step 2: Write failing tests:**
  - "paddle hit sets hitter and emits hit": after the existing "reflects off a paddle" setup, `m.ball.hitter === "left"` and `m.takeEvents()` contains `{ type: "hit", side: "left" }`; a second `takeEvents()` is empty.
  - "big paddle is 1.6× and lasts 3 own hits": `m.effects.left = { big: 3 }` → `paddleHeight("left") === 128`; after 3 left hits `effects.left.big` is undefined and height is 80.
  - "small is applied to the opponent and counts their hits": `m.effects.left = { small: 3 }` → `paddleHeight("right") === 48`; a left hit does not change the count; a right hit makes it 2.
  - "speed boosts the ball the owner hits until the next hit": `effects.left = { speed: 3 }`, left hit → speed ≈ `ballSpeed(t) × 1.5` and `effects.left.speed === 2`; right then hits → speed ≈ `ballSpeed(t)`.
  - "boosted ball at 1.5 × MAX_SPEED does not tunnel at 30 fps": like the existing tunnel test with `boosted: true`, `sinceServe` large (rally first), `update(1/30)` → `vx > 0`, no point.
  - "big paddle stays inside the field": `effects.left = { big: 3 }`, `setTilt("left", -1)`, `update(1)` → `paddleY.left === 64`.
  - "point emits event and keeps effects": `effects.left = { big: 2 }`, ball out left → event `{ type: "point", side: "right" }`, `effects.left.big === 2`.
- [ ] **Step 3: Run** `cd packages/games && ../../node_modules/.bin/vp test` — new tests FAIL.
- [ ] **Step 4: Implement** in `powerups.ts` and `rules.ts` as described.
- [ ] **Step 5: Run tests** — all PASS. Update `pong/index.ts` only as far as needed to compile (it still renders the old way).
- [ ] **Step 6: Commit** — `git commit -m "Pong: first to 5, ball ownership, events and paddle-size effects"`.

---

### Task 4: Power-ups on the court

**Files:** Modify `rules.ts`, `rules.test.ts` (or `powerups.test.ts` for pure helpers).

**Interfaces:**
- Consumes: Task 3 types.
- Produces: spawning/collection inside `PongMatch.step`; `pickup` events.

Behaviour:
- A spawn timer ticks only while a ball is in play; set to `POWERUP.firstDelay` on serve/point. When it reaches 0 and `powerUp` is null, spawn: kind uniformly random among kinds that can apply (`multiball` excluded while `bonus` exists); `x` uniform in the middle 40% of width; `y` uniform in `[60, FIELD.height - 60]`.
- `age` increases; at `POWERUP.lifetime` the power-up disappears and the timer is set to `minGap + random × (maxGap − minGap)`.
- Main ball with a `hitter` overlapping (distance < `radius + BALL.size/2`) collects it: emit `pickup`, apply (see below), clear `powerUp`, set next gap. A ball with `hitter: null`, and the bonus ball, pass through.
- Apply: `speed | big | small | shield` → `effects[hitter][kind] = 3` (refresh if active). `multiball` → Task 5 (in this task: treat as no-op so the kind list is complete; Task 5 fills it in).
- A point clears `powerUp` and resets the timer to `firstDelay`.

- [ ] **Step 1: Write failing tests** (use `new PongMatch(() => 0)` or a scripted random):
  - "first power-up spawns 5 s after the serve, inside the middle band".
  - "uncollected power-up disappears after 8 s".
  - "ball with a hitter collects it for the hitter and emits pickup": place `m.powerUp` on the ball path, `hitter: "right"` → `effects.right.big === 3`, event `{ type: "pickup", side: "right", kind: "big" }`, `powerUp === null`.
  - "freshly served ball passes through".
  - "picking up an active kind refreshes it to 3".
  - "point clears the court power-up".
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** — `git commit -m "Pong: power-ups spawn on the court and are collected by the last hitter"`.

---

### Task 5: Multiball

**Files:** Modify `rules.ts`, `rules.test.ts`.

Behaviour:
- Pickup of `multiball` by side S (only when `bonus` is null): spawn `bonus` at field centre, `hitter: S`, `boosted: false`, `hits: 0`, heading toward S's opponent with an angle within the serve range.
- Bonus speed per substep = `ballSpeed(sinceServe) × 0.7 × (boosted ? 1.5 : 1)`. Walls, paddles (same hit bookkeeping and `hit` event as the main ball) apply. Each paddle hit on it increments `hits`; at 3 it is removed.
- Bonus leaves past the opponent's edge → owner scores exactly like a normal point (`point` event, both balls reset, `bonus = null`, serve delay). Leaves past the owner's edge → `bonus = null`, no point. "Owner" = `BonusBall.owner`.
- Only one point per step: once a point is scored, stop processing that step.

- [ ] **Step 1: Write failing tests:**
  - "multiball pickup spawns a slower bonus ball toward the opponent" (speed ≈ 0.7 × main).
  - "bonus past the opponent scores for the owner and resets everything".
  - "bonus past the owner disappears with no point".
  - "bonus disappears after 3 paddle hits".
  - "multiball is not offered while a bonus ball is in play" (force random so it would be chosen; assert a different kind).
  - "both balls leaving in one step score once": bonus about to pass right edge (owner left), main about to pass left edge → total points scored === 1.
  - "a bonus-ball point can win the match": `score.left = 4`, bonus past right → `winner === "left"`, further `update` changes nothing.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** — `git commit -m "Pong: multiball power-up"`.

---

### Task 6: Shield

**Files:** Modify `rules.ts`, `powerups.ts`, tests.

**Interfaces:** Produces `SHIELD = { height: FIELD.height / 4, x: { left: 6, right: FIELD.width - 6 }, width: 6 }` in `powerups.ts` (vertical bar centred on `FIELD.height / 2`).

Behaviour:
- While `effects[S].shield` is set, a ball (main or bonus) moving toward S's edge whose edge reaches the shield bar and whose `y` is within the bar bounces back (`vx` reversed, `hitter`/`boosted` unchanged), emits `shieldSave`, and the shield is removed.
- Owner hits decrement it (Task 3 bookkeeping already does this).

- [ ] **Step 1: Write failing tests:**
  - "shield bounces a ball heading out and then breaks".
  - "shield does not catch a ball outside its quarter" (ball at `y = 40` scores).
  - "shield expires after 3 owner hits".
  - "boosted ball at 1.5 × MAX_SPEED does not pass through the shield at 30 fps".
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** — `git commit -m "Pong: shield power-up"`.

---

### Task 7: Neon renderer

**Files:**
- Create: `packages/games/src/pong/render.ts`
- Modify: `packages/games/src/pong/index.ts`

**Interfaces:**
- Consumes: `PongMatch` state and `takeEvents()`; `Player.color`.
- Produces: `createPongRenderer(engine: Engine, match: PongMatch, colors: Record<Side, string>): { update(events: Array<MatchEvent>, dt: number): void }`. `index.ts` keeps game wiring (sides, input, end timer) and calls `renderer.update(match.takeEvents(), dt)` in `preupdate`.

Before writing Excalibur code, read the official Excalibur docs (excaliburjs.com) for the 1.0 APIs used: `Canvas` graphic (for pre-drawn glow sprites via 2D `shadowBlur`), `ParticleEmitter`, `Rectangle`/`Circle` graphics, actor `graphics.opacity`.

Look (spec "Pong look"):
- Background `#07070D`, faint grid (lines every 40 units, ~6% white), dashed centre line (~20% white).
- Paddles in player colour with soft glow; height follows `match.paddleHeight(side)`.
- Ball: white while `hitter` is null, else the hitter's colour, with glow. Trail: last N positions drawn as fading circles in the same colour; N grows with speed (≈ 6 at `BASE_SPEED` to ≈ 18 at `MAX_SPEED`). Bonus ball: hollow ring in owner/hitter colour with its own trail.
- `hit` / `shieldSave` → 12–20 sparks in the hitter's colour at the event position, ~0.3 s life.
- `point` → full-screen rectangle in the scorer's colour, opacity 0.35 → 0 over 0.4 s.
- Remove `Color.White` rectangles from `index.ts`.

- [ ] **Step 1: Implement** `render.ts` and the `index.ts` wiring.
- [ ] **Step 2: Type-check and tests** — `cd packages/games && ../../node_modules/.bin/vp test` PASS; `../../node_modules/.bin/vp check` clean.
- [ ] **Step 3: Visual check** — start the launcher and gamepad dev servers (`npm run dev` equivalent via `../../node_modules/.bin/vp`), join two gamepads in browser tabs, start Pong; screenshot during a rally and right after a point. Expect: grid, dashed line, coloured glowing paddles, ball changes colour on hit with a trail, sparks on hit, scorer-colour flash.
- [ ] **Step 4: Commit** — `git commit -m "Pong: neon renderer with trails, sparks and point flash"`.

---

### Task 8: HUD and power-up indicators

**Files:**
- Create: `packages/games/src/pong/hud.ts`
- Modify: `render.ts`, `index.ts`, `FEATURES.md`

**Interfaces:**
- Consumes: match state/events, `Player` names and colours.
- Produces: `createPongHud(engine: Engine, match: PongMatch, players: Record<Side, { name: string; color: string }>): { update(events: Array<MatchEvent>, dt: number): void }`.

Indicators (spec "Indicators"):
- Score "L : R" as today; each player's name under their number, in their colour.
- Badges under the owner's score per active effect: kind symbol + 3 dots, filled = remaining hits (`small` sits under its owner and counts the opponent's hits).
- Court power-up (in `render.ts`): dark disc with a kind-coloured rim and white symbol, slow pulse, fading out over its last 2 s. Kind colours (builder's call, must not be palette colours), e.g. speed `#FFFFFF`/⚡, big ▲, small ▼, multiball ●●, shield ▮.
- Pickup banner: "BIG PADDLE → Anna" in the owner's colour at top centre for ~1.2 s. Labels: `SPEED`, `BIG PADDLE`, `SMALL PADDLE`, `MULTIBALL`, `SHIELD`.
- Paddle outline in the kind colour while big/small/speed applies to it.
- Shield: translucent bar in owner colour at `SHIELD.x[side]`, `SHIELD.height` tall.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Tests + check** — as in Task 7, PASS / clean.
- [ ] **Step 3: Visual check** — temporarily shorten `POWERUP.firstDelay` locally (do not commit) so power-ups appear fast; collect each kind; screenshot each. Expect banner, badge with emptying dots, paddle outline, shield bar, hollow bonus ball.
- [ ] **Step 4: Docs** — FEATURES "Pong rules" line: first to 5, and add "**Pong power-ups.** As a player I want power-ups (speed, big paddle, small paddle for my opponent, multiball, shield) to appear on the court and go to whoever hit the ball last, with clear on-screen indicators, so that rallies swing and stay exciting." ARCHITECTURE "Games are pure": note rules emit events the renderer consumes.
- [ ] **Step 5: Commit** — `git commit -m "Pong: HUD with names, power-up badges, banners and indicators"`.

---

### Task 9: Final verification

- [ ] Run games and launcher tests (commands above) — all PASS. Run `../../node_modules/.bin/vp check` at the root — clean.
- [ ] Play one full match to 5 in the browser with two gamepad tabs; confirm Summary shows the right winner and scores.
