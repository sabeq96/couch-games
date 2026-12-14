# Couch Games Platform + Pong Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Vite+ monorepo serving a launcher (laptop/TV) and a phone gamepad on GitHub Pages, talking over WebRTC (PeerJS), with tilt-controlled Pong as the first game.

**Architecture:** `apps/launcher` owns the room, lobby, menus, summary and runs games; `apps/gamepad` renders controller layouts inside a shared frame and sends input; `packages/net` is the PeerJS transport + message protocol; `packages/games` holds the game contract, registry and games. Games are pure: plain-data input in, `end(result)` out. Rules and room/menu logic are pure TypeScript modules with unit tests; Vue/Excalibur/PeerJS are thin layers over them.

**Tech Stack:** Vite+ (`vp`), npm workspaces, Vue 3, TypeScript, Tailwind CSS v4 + daisyUI, Excalibur.js, PeerJS, `qrcode`, Vitest (via `vite-plus/test`), Oxlint/Oxfmt (via `vp check`).

**Spec:** `docs/superpowers/specs/2026-12-14-couch-games-platform-design.md`

## Global Constraints

- **Package rule (CLAUDE.md + user):** add every dependency with the CLI (`vp add …` / `vp add -D …`, which runs npm), scaffold with CLIs (`vp create`, a tool's own init). Never hand-edit dependency lists in `package.json`. Before adding/configuring a library, read its official README / getting-started page and follow it. Vite+ docs are local: `node_modules/vite-plus/docs/` (viteplus.dev may be unreachable).
- Package manager: **npm**. Node `>=22.18`.
- Simplicity (CLAUDE.md): no speculative abstractions; errors are a daisyUI toast, nothing more.
- Launcher URL `/couch-games/`, gamepad URL `/couch-games/gamepad/`.
- PeerJS ID `couch-games-<CODE>`; host code = 4 chars from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`.
- Gamepad input rate ≤ 30 messages/s for tilt.
- Tilt: phone portrait, `gamma` ±30° = full range, clamped to -1…1.
- Pong: first to **3** wins; ball speed grows with time since serve and resets after every point; ~1 s pause before each serve.
- Tests import from `vite-plus/test`; test config lives in `vite.config.ts` (no `vitest.config.ts`).
- Every feature gets a user story in `FEATURES.md`; names follow `GLOSSARY.md`.

## Review Focus

1. **Leader drops mid-game and rejoins** → they reclaim their paddle by name and leadership follows "first connected in join order". Test in Task 5.
2. **Same name while that player is connected** → refused with `name-taken`, existing player untouched. Test in Task 5.
3. **Non-leader presses D-pad outside a game / overflow player sends input in a game** → ignored. Tests in Task 5.
4. **Start pressed with fewer than `minPlayers`** → nothing happens. Test in Task 5.
5. **Host code collision** (`unavailable-id` from PeerJS) → new code generated and retried. Covered by Task 4 Step 6 (manual check; `generateHostCode` tested with injected random).

---

## File Structure

```
package.json, vite.config.ts, tsconfig.json     root (from vite:monorepo template)
GLOSSARY.md, ARCHITECTURE.md, FEATURES.md        domain docs (CLAUDE.md)
.github/workflows/pages.yml                      deploy

packages/games/src/
  types.ts            game contract + controller input types
  index.ts            exports types + `games` registry
  pong/rules.ts       pure Pong simulation (PongMatch) + constants
  pong/rules.test.ts
  pong/index.ts       `pong: GameDefinition` — Excalibur rendering over PongMatch

packages/net/src/
  protocol.ts         PhoneMessage / HostMessage unions, LobbyPlayer
  code.ts             generateHostCode, peerIdForCode
  code.test.ts
  host.ts             createHost() — PeerJS host
  phone.ts            joinHost(code) — PeerJS client
  index.ts

apps/launcher/src/
  room.ts / room.test.ts         pure player list: join, disconnect, leader, rejoin
  session.ts / session.test.ts   screens, focus, menu input, game lifecycle, broadcasting
  App.vue                        screen switch + toast
  screens/HomeScreen.vue, LobbyScreen.vue, GameScreen.vue, SummaryScreen.vue
  components/JoinInfo.vue        QR + code + player list
  keyboard.ts                    arrows/Enter/Esc → DpadInput

apps/gamepad/src/
  session.ts                     connection + reactive state
  tilt.ts / tilt.test.ts         gammaToTilt, throttle
  App.vue                        join form / waiting / frame
  GamepadFrame.vue               name + leader Quit (confirm) around any layout
  layouts/TiltLayout.vue, layouts/DpadLayout.vue
```

Dependency direction: `launcher → net, games`; `gamepad → net` plus **type-only** imports from `games` (`ControllerLayout`, `TiltInput`, `DpadInput`; erased at build). `net` and `games` import nothing from the repo. (Small refinement of the spec, which listed `gamepad → net` only; the types must live somewhere both sides see, and the game package owns the contract.)

---

### Task 1: Monorepo scaffold, styling, domain docs

**Files:**
- Create (via CLI): root `package.json`, `vite.config.ts`, `tsconfig.json`; `apps/launcher`, `apps/gamepad`, `packages/net`, `packages/games`
- Create: `GLOSSARY.md`, `ARCHITECTURE.md`, `FEATURES.md`
- Modify: `README.md` (how to run), launcher/gamepad `vite.config.ts` (base, tailwind), their main CSS

**Interfaces:**
- Produces: workspace packages named `@couch/launcher`, `@couch/gamepad`, `@couch/net`, `@couch/games`; root scripts `ready` (template) and `dev`.

- [ ] **Step 1: Scaffold the monorepo into the existing repo**

Read `node_modules/vite-plus/docs/guide/create.md` and `monorepo.md` after the first install (or `npm create vite-plus@latest -- --help`).
Run: `npm create vite-plus@latest -- vite:monorepo --directory . --keep-existing --package-manager npm --no-agent --no-interactive`
Expected: root `package.json` with `workspaces`, `vite.config.ts`, existing `CLAUDE.md`/`README.md`/`docs/` untouched. Remove any example app/package the template adds that isn't one of ours.

- [ ] **Step 2: Create the four workspace packages**

Run from root (check `npx vp create --help` for exact flags first):
- `npx vp create vite:application --directory apps/launcher -- --template vue-ts`
- `npx vp create vite:application --directory apps/gamepad -- --template vue-ts`
- `npx vp create vite:library --directory packages/net`
- `npx vp create vite:library --directory packages/games`

Rename package `name` fields to `@couch/*` (allowed: not a dependency edit). Strip template demo components/assets.

- [ ] **Step 3: Add workspace dependencies and libraries with the CLI**

Read each library's getting-started page first (Tailwind "Using Vite", daisyUI install, Excalibur install, PeerJS README, `qrcode` README).
- launcher: `@couch/net`, `@couch/games`, `qrcode`, dev `@types/qrcode`, `tailwindcss`, `@tailwindcss/vite`, `daisyui`
- gamepad: `@couch/net`, `@couch/games`, `tailwindcss`, `@tailwindcss/vite`, `daisyui`
- net: `peerjs`
- games: `excalibur`

Use `npx vp add <pkg> --filter <workspace>` (or run `vp add` inside the package dir; check `vp add --help`). Workspace deps must resolve to the local packages.

- [ ] **Step 4: Configure Vite base + Tailwind/daisyUI in both apps**

`apps/launcher/vite.config.ts`: `base: '/couch-games/'`, plugins `vue()`, `tailwindcss()`. `apps/gamepad/vite.config.ts`: `base: '/couch-games/gamepad/'`, same plugins. Each app's main CSS: `@import "tailwindcss";` and `@plugin "daisyui";` (verify against the daisyUI docs).

- [ ] **Step 5: Write domain docs**

- `GLOSSARY.md`: Launcher, Gamepad, Room, Host code, Player, Leader, Lobby, Summary, Game definition, Controller layout, Gamepad frame, Input, Menu input (D-pad/A/B), Quit.
- `ARCHITECTURE.md`: the four packages and their dependency rule (above), the star topology over PeerJS, the message protocol table, "games are pure", screen flow Home → Lobby → Game → Summary, deploy layout.
- `FEATURES.md`: one "As a … I want to …" story per spec feature: join by QR, join by code, enter name, leader is first, leader drives launcher with D-pad, mouse control, keyboard control, start game, tilt to move paddle, quit game, summary with play again / back to games, rejoin by name, one room per evening, overflow players wait, toast on connection errors, Pong rules.

- [ ] **Step 6: Verify the toolchain**

Run: `npx vp check` → passes. Run: `npx vp run -r build` → all four build. Run `npx vp dev` in `apps/launcher` → page shows a daisyUI-styled placeholder at `/couch-games/`.

- [ ] **Step 7: Commit**

`git add -A && git commit -m "Scaffold Vite+ monorepo with launcher, gamepad, net and games"`

---

### Task 2: Game contract and Pong rules (pure)

**Files:**
- Create: `packages/games/src/types.ts`, `packages/games/src/pong/rules.ts`, `packages/games/src/pong/rules.test.ts`
- Modify: `packages/games/src/index.ts`

**Interfaces:**
- Produces (`@couch/games`):

```ts
export type ControllerLayout = 'tilt' | 'dpad';
export interface TiltInput { tilt: number }                       // -1…1
export type DpadInput = { dpad: 'up' | 'down' | 'left' | 'right' } | { button: 'a' | 'b' };
export interface Player { id: string; name: string; index: number }
export interface GameResult { scores: { playerId: string; score: number }[] } // sorted, best first
export interface GameContext { container: HTMLElement; players: Player[]; end(result: GameResult): void }
export interface GameInstance { input(playerId: string, data: unknown): void; stop(): void }
export interface GameDefinition {
  id: string; name: string; minPlayers: number; maxPlayers: number;
  controller: ControllerLayout; create(ctx: GameContext): GameInstance;
}
```

- Produces (`pong/rules.ts`):

```ts
export type Side = 'left' | 'right';
export const FIELD = { width: 800, height: 450 };
export const PADDLE = { width: 12, height: 80, inset: 24, maxSpeed: 1200 }; // units/s
export const BALL = { size: 12 };
export const WIN_SCORE = 3;
export const SERVE_DELAY = 1;            // s
export const BASE_SPEED = 300;           // units/s
export const SPEED_UP_PER_SECOND = 20;   // units/s per s since serve
export const MAX_SPEED = 900;
export function ballSpeed(secondsSinceServe: number): number;          // min(BASE + rate*t, MAX)
export function tiltToPaddleY(tilt: number): number;                    // clamp tilt, map -1→top limit, 1→bottom limit (paddle center)
export class PongMatch {
  constructor(random?: () => number);
  score: Record<Side, number>;
  ball: { x: number; y: number; vx: number; vy: number };
  paddleY: Record<Side, number>;        // paddle centers
  setTilt(side: Side, tilt: number): void;
  update(dt: number): void;             // seconds
  get winner(): Side | null;
}
```

- [ ] **Step 1: Write failing tests in `rules.test.ts`**

```ts
import { describe, expect, it } from 'vite-plus/test';
import { BASE_SPEED, FIELD, MAX_SPEED, PADDLE, PongMatch, SERVE_DELAY, SPEED_UP_PER_SECOND, ballSpeed, tiltToPaddleY } from './rules';

describe('ballSpeed', () => {
  it('starts at base and grows with time', () => {
    expect(ballSpeed(0)).toBe(BASE_SPEED);
    expect(ballSpeed(5)).toBe(BASE_SPEED + 5 * SPEED_UP_PER_SECOND);
  });
  it('caps at MAX_SPEED', () => expect(ballSpeed(1000)).toBe(MAX_SPEED));
});

describe('tiltToPaddleY', () => {
  it('maps -1/0/1 to top/middle/bottom and clamps', () => {
    expect(tiltToPaddleY(0)).toBe(FIELD.height / 2);
    expect(tiltToPaddleY(-1)).toBe(PADDLE.height / 2);
    expect(tiltToPaddleY(1)).toBe(FIELD.height - PADDLE.height / 2);
    expect(tiltToPaddleY(5)).toBe(tiltToPaddleY(1));
  });
});

describe('PongMatch', () => {
  it('waits SERVE_DELAY before moving the ball', () => {
    const m = new PongMatch(() => 0);
    m.update(SERVE_DELAY / 2);
    expect(m.ball).toMatchObject({ x: FIELD.width / 2, y: FIELD.height / 2 });
    m.update(SERVE_DELAY);
    expect(m.ball.x).not.toBe(FIELD.width / 2);
  });
  it('bounces off the top wall', () => {
    const m = new PongMatch(); m.update(SERVE_DELAY);
    m.ball = { x: 400, y: 5, vx: 0, vy: -300 };
    m.update(0.05);
    expect(m.ball.vy).toBeGreaterThan(0);
  });
  it('reflects off a paddle', () => {
    const m = new PongMatch(); m.update(SERVE_DELAY);
    m.paddleY.left = 225;
    m.ball = { x: PADDLE.inset + PADDLE.width + BALL_HALF + 1, y: 225, vx: -300, vy: 0 };
    m.update(0.02);
    expect(m.ball.vx).toBeGreaterThan(0);
  });
  it('scores for right when ball leaves left edge, then re-serves from centre at base speed', () => {
    const m = new PongMatch(); m.update(SERVE_DELAY);
    m.paddleY.left = 30; // out of the way
    m.ball = { x: 2, y: 400, vx: -300, vy: 0 };
    m.update(0.05);
    expect(m.score).toEqual({ left: 0, right: 1 });
    expect(m.ball).toMatchObject({ x: FIELD.width / 2, y: FIELD.height / 2 });
    m.update(SERVE_DELAY + 0.001);
    expect(Math.hypot(m.ball.vx, m.ball.vy)).toBeCloseTo(BASE_SPEED, 0);
  });
  it('ball speeds up over time during a rally', () => {
    const m = new PongMatch(); m.update(SERVE_DELAY);
    for (let i = 0; i < 50; i++) { m.paddleY.left = m.ball.y; m.paddleY.right = m.ball.y; m.update(0.02); } // paddles track the ball: rally never ends
    expect(Math.hypot(m.ball.vx, m.ball.vy)).toBeCloseTo(ballSpeed(1), 0);
  });
  it('declares a winner at 3 and stops updating', () => {
    const m = new PongMatch();
    m.score = { left: 3, right: 1 };
    expect(m.winner).toBe('left');
    const before = { ...m.ball }; m.update(1);
    expect(m.ball).toEqual(before);
  });
  it('setTilt moves paddle toward target, limited by maxSpeed', () => {
    const m = new PongMatch();
    m.setTilt('left', 1);
    m.update(0.01);
    expect(m.paddleY.left).toBeCloseTo(FIELD.height / 2 + PADDLE.maxSpeed * 0.01);
    m.update(1);
    expect(m.paddleY.left).toBe(tiltToPaddleY(1));
  });
});
```
(`BALL_HALF = BALL.size / 2` — define in the test.)

- [ ] **Step 2: Run tests, expect failure**

Run: `npx vp test packages/games` → FAIL (module not found).

- [ ] **Step 3: Implement `types.ts` and `rules.ts`**

Approach: serve direction from `random() < 0.5` → left/right, small random vertical angle (≤ 30°). Track `timeSinceServe`; each update rescales the ball velocity to `ballSpeed(timeSinceServe)` keeping direction. Paddle hit: reverse `vx`, set the angle from where the ball hit the paddle (offset from paddle center, ≤ 45°). Ball fully past `x < 0` → right scores; `x > FIELD.width` → left scores; then reset ball to center, zero velocity, restart serve delay. `paddleY` starts at center and moves toward `tiltToPaddleY(tilt)` at most `PADDLE.maxSpeed * dt`. `update` does nothing once `winner` is set.

- [ ] **Step 4: Run tests, expect pass**

Run: `npx vp test packages/games` → PASS. Run: `npx vp check` → passes.

- [ ] **Step 5: Commit**

`git commit -m "Add game contract and pure Pong rules"` (add the three files + index).

---

### Task 3: Pong game (Excalibur) and registry

**Files:**
- Create: `packages/games/src/pong/index.ts`
- Modify: `packages/games/src/index.ts`

**Interfaces:**
- Consumes: `PongMatch`, constants (Task 2); contract types.
- Produces: `export const pong: GameDefinition` (`id: 'pong'`, `name: 'Pong'`, `minPlayers: 2`, `maxPlayers: 2`, `controller: 'tilt'`); `export const games: GameDefinition[] = [pong]`.

- [ ] **Step 1: Read Excalibur's getting-started / installation docs** (engine options for an existing canvas, `DisplayMode`, actors, `onPreUpdate`, `engine.stop()`).

- [ ] **Step 2: Implement `pong.create(ctx)`**

Create a `<canvas>` inside `ctx.container`; `new Engine({ canvasElement, width: FIELD.width, height: FIELD.height, displayMode: FitContainer (or the documented equivalent), backgroundColor: black })`. Actors: two paddles, ball, score label. Each frame: `match.update(elapsed / 1000)`, copy positions to actors, update score text. `players[0]` = left, `players[1]` = right. `input(playerId, data)`: if `data` has numeric `tilt`, `match.setTilt(side, tilt)`; unknown players/data ignored. When `match.winner` first becomes non-null: wait ~1 s showing the score, then `ctx.end({ scores })` sorted winner first. `stop()`: `engine.stop()`, remove canvas. No Excalibur physics/collisions: positions come from `PongMatch`.

- [ ] **Step 3: Verify**

`npx vp check` passes; `npx vp run -r build` passes. Visual check happens in Task 6.

- [ ] **Step 4: Commit** — `git commit -m "Render Pong with Excalibur and register it"`

---

### Task 4: Networking package (protocol + PeerJS)

**Files:**
- Create: `packages/net/src/protocol.ts`, `code.ts`, `code.test.ts`, `host.ts`, `phone.ts`; Modify `index.ts`

**Interfaces:**
- Produces:

```ts
// protocol.ts
export interface LobbyPlayer { id: string; name: string; connected: boolean }
export type PhoneMessage =
  | { type: 'join'; name: string }
  | { type: 'input'; data: unknown }
  | { type: 'quit' };
export type HostMessage =
  | { type: 'welcome'; playerId: string }
  | { type: 'lobby'; players: LobbyPlayer[]; leaderId: string | null; gameId: string | null; canStart: boolean }
  | { type: 'layout'; layout: string | null }      // null = waiting screen
  | { type: 'error'; message: string };

// code.ts
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function generateHostCode(random?: () => number): string;   // 4 chars
export function peerIdForCode(code: string): string;                 // 'couch-games-' + code.toUpperCase()

// host.ts
export interface Host {
  code: string;
  send(connId: string, msg: HostMessage): void;
  onMessage(cb: (connId: string, msg: PhoneMessage) => void): void;
  onDisconnect(cb: (connId: string) => void): void;
  close(): void;
}
export function createHost(): Promise<Host>;      // retries with a new code on PeerJS 'unavailable-id'

// phone.ts
export interface PhoneLink {
  send(msg: PhoneMessage): void;
  onMessage(cb: (msg: HostMessage) => void): void;
  onClose(cb: () => void): void;
  close(): void;
}
export function joinHost(code: string): Promise<PhoneLink>;  // rejects with Error('Host not found') on 'peer-unavailable', Error('Connection failed') otherwise
```

(No `ended` message: phones only need `layout: null` after a game. Drops one message from the spec's suggested list — YAGNI.)

- [ ] **Step 1: Failing tests `code.test.ts`**

```ts
it('generates 4 chars from the alphabet', () => {
  for (let i = 0; i < 100; i++) expect(generateHostCode()).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/);
});
it('is deterministic with injected random', () => expect(generateHostCode(() => 0)).toBe('AAAA'));
it('peerIdForCode prefixes and uppercases', () => expect(peerIdForCode('ab2c')).toBe('couch-games-AB2C'));
```

- [ ] **Step 2: Run** `npx vp test packages/net` → FAIL.
- [ ] **Step 3: Implement `protocol.ts`, `code.ts`.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Read the PeerJS README/docs** (`new Peer(id)`, `peer.on('connection')`, `conn.on('open'|'data'|'close')`, `peer.connect(id, { reliable })`, error types `unavailable-id`, `peer-unavailable`).
- [ ] **Step 6: Implement `createHost` and `joinHost`**

Host: `connId = conn.connectionId`; JSON-serializable objects passed through PeerJS directly (default serialization). `onDisconnect` fires on `conn` `close`/`error`. `joinHost` resolves on `conn.on('open')`. One reliable connection per phone (spec allows it). No reconnect logic.

- [ ] **Step 7: Verify** `npx vp check`, `npx vp run -r build`. Commit `git commit -m "Add PeerJS transport and message protocol"`.

---

### Task 5: Launcher room + session logic (pure, tested)

**Files:**
- Create: `apps/launcher/src/room.ts`, `room.test.ts`, `session.ts`, `session.test.ts`

**Interfaces:**
- Consumes: `Host`, `HostMessage`, `PhoneMessage`, `LobbyPlayer` (Task 4); `GameDefinition`, `GameInstance`, `GameResult`, `DpadInput`, `Player` (Task 2).
- Produces:

```ts
// room.ts
export interface RoomPlayer { id: string; name: string; connId: string | null } // null = disconnected (only kept during a game)
export type JoinResult = { ok: true; player: RoomPlayer } | { ok: false; error: 'name-taken' | 'game-running' };
export class Room {
  players: RoomPlayer[];                         // join order
  inGame: boolean;
  join(connId: string, name: string): JoinResult;
  disconnect(connId: string): void;              // lobby: remove; in game: connId = null
  byConn(connId: string): RoomPlayer | undefined;
  get leader(): RoomPlayer | null;               // first player with connId !== null
  startGame(): void;                             // inGame = true
  endGame(): void;                               // inGame = false; drop disconnected players
}

// session.ts
export type Screen = 'home' | 'lobby' | 'game' | 'summary';
export type HostLike = Pick<Host, 'send'>;
export function createSession(host: HostLike, games: GameDefinition[]): Session;
export interface Session {
  state: { screen: Screen; focus: number; gameId: string | null; result: GameResult | null; toast: string | null };
  room: Room;
  playing: Player[];                              // players in the current game (first maxPlayers)
  handleMessage(connId: string, msg: PhoneMessage): void;
  handleDisconnect(connId: string): void;
  menu(input: DpadInput): void;                   // leader D-pad, keyboard
  selectGame(id: string): void;                   // home → lobby
  start(): void;                                  // lobby → game, if canStart
  attachGame(instance: GameInstance): void;       // GameScreen hands over the created instance
  finish(result: GameResult): void;               // game → summary
  quit(): void;                                   // game → lobby, no summary
  playAgain(): void;                              // summary → lobby (same game)
  backToGames(): void;                            // → home
  canStart(): boolean;                            // lobby && connected count ≥ minPlayers
}
```
`state` is a Vue `reactive` object (import `reactive` from `vue`; works in tests).

Behaviour rules (copy into tests):
- `join` in lobby/home: name already used by a **connected** player → `name-taken`; otherwise append `{ id: crypto.randomUUID(), name, connId }`.
- `join` in game: name matches a **disconnected** player → reattach `connId`, same `id`; matches connected → `name-taken`; new name → `game-running`.
- Names compared trimmed, case-insensitive.
- After every change the session broadcasts to every connected phone: `lobby` message (players → `LobbyPlayer`, `leaderId`, `gameId` (null on home), `canStart`), and `layout`: during a game → the game's `controller` for playing players, `null` for overflow players; outside a game → `'dpad'` for the leader, `null` for others. On join also send `welcome {playerId}` first; on refused join send `error` with message `'Name already taken'` / `'Game in progress'`.
- `input` routing: in game and sender is in `playing` → `instance.input(player.id, data)`; outside a game and sender is leader and `data` is a `DpadInput` → `menu(data)`; otherwise ignored.
- `quit` message: only from leader, only in game → `quit()`.
- `menu`: home: up/down move `focus` over `games` (clamped), A → `selectGame(games[focus].id)`; lobby: A → `start()`, B → `backToGames()`; summary: left/right toggle `focus` 0/1, A → focus 0 `playAgain()`, 1 `backToGames()`; game: ignored. Screen changes reset `focus` to 0.
- `start()`: no-op unless `canStart()`; sets `playing` to first `maxPlayers` connected players with `index` 0…, `room.startGame()`, screen `game`.
- `quit()` / `finish()`: `instance.stop()`, `room.endGame()`; quit → lobby, finish → summary with `result`.

- [ ] **Step 1: Failing tests `room.test.ts`** — cases: join appends in order; leader is first connected; `name-taken` (case-insensitive, existing player unchanged); lobby disconnect removes player and leader moves to next; in-game disconnect keeps slot with `connId: null` and leader moves to next connected; in-game rejoin by same name restores same `id` (and leadership if they are first); in-game new name → `game-running`; `endGame` drops disconnected players.

- [ ] **Step 2: Failing tests `session.test.ts`** — using a fake `HostLike` that records `send` calls, a fake game definition `{ id: 'g', minPlayers: 2, maxPlayers: 2, controller: 'tilt', create }` and a fake `GameInstance` with spies. Cases:
  - join → phone receives `welcome` then `lobby`; first phone receives `layout 'dpad'`, second `layout null`.
  - leader `input {button:'a'}` on home → screen `lobby`, `gameId 'g'`.
  - non-leader D-pad input on home → no change.
  - lobby with 1 player: A → stays `lobby`; with 2: A → `game`, both get `layout 'tilt'`.
  - 3 players, game max 2 → third gets `layout null`; third's `input` not forwarded to the instance.
  - in game, playing player's `input {tilt: 0.5}` → `instance.input(playerId, {tilt: 0.5})`.
  - `quit` message from non-leader ignored; from leader → `instance.stop()` called, screen `lobby`.
  - `finish(result)` → screen `summary`, `result` set, leader gets `layout 'dpad'`.
  - summary: right then A → `home`; A with focus 0 → `lobby`.
  - B in lobby → `home`, `gameId null` in next `lobby` broadcast.

- [ ] **Step 3: Run** `npx vp test apps/launcher` → FAIL.
- [ ] **Step 4: Implement `room.ts` and `session.ts`.**
- [ ] **Step 5: Run** → PASS; `npx vp check` passes.
- [ ] **Step 6: Commit** `git commit -m "Add launcher room and session logic"`

---

### Task 6: Launcher UI

**Files:**
- Create: `apps/launcher/src/screens/HomeScreen.vue`, `LobbyScreen.vue`, `GameScreen.vue`, `SummaryScreen.vue`, `components/JoinInfo.vue`, `keyboard.ts`
- Modify: `apps/launcher/src/App.vue`, `main.ts`

**Interfaces:**
- Consumes: `createHost` (Task 4), `createSession`, `Session` (Task 5), `games` (Task 3).
- Produces: `keyboardToDpad(key: string): DpadInput | null` (`ArrowUp/Down/Left/Right` → dpad, `Enter` → a, `Escape` → b).

- [ ] **Step 1: Failing test for `keyboardToDpad`** in `keyboard.test.ts`: the six mappings plus `'x'` → `null`. Run → FAIL. Implement. Run → PASS.

- [ ] **Step 2: Wire `App.vue`**

On mount: `createHost()`; on failure show toast "Can't reach the connection server" (daisyUI `toast` + `alert`, auto-hide ~4 s). Create the session, connect `host.onMessage` → `session.handleMessage`, `host.onDisconnect` → `session.handleDisconnect`, `keydown` → `keyboardToDpad` → `session.menu`. Render the screen for `session.state.screen`.

- [ ] **Step 3: Screens**

- `JoinInfo`: QR (`qrcode` `toDataURL`) of `new URL(\`gamepad/?code=${code}\`, location.origin + import.meta.env.BASE_URL)`, the code in large type, player list in join order, crown on leader, greyed-out disconnected players.
- `HomeScreen`: game cards (daisyUI `card`), the one at `focus` has a visible ring; click → `selectGame`. `JoinInfo` in a side panel. Hint line "Leader: ↑↓ choose · A select".
- `LobbyScreen`: game name, `JoinInfo` large, "need N more players" / "Leader: press A to start", Start (disabled unless `canStart`) and Back buttons (clickable).
- `GameScreen`: full-screen `div` ref; on mount `def.create({ container, players: session.playing, end: session.finish })` → `session.attachGame`; small Quit button top-right (mouse) → `confirm` → `session.quit()`.
- `SummaryScreen`: winner name large, scores list, two buttons Play again / Back to games with focus ring; clickable.
Large text for across-the-room reading.

- [ ] **Step 4: Dev HTTPS + gamepad proxy for phone testing**

Read the `@vitejs/plugin-basic-ssl` README; `npx vp add -D @vitejs/plugin-basic-ssl` in launcher. In `apps/launcher/vite.config.ts` (dev only): `basicSsl()`, `server.host: true`, and `server.proxy['/couch-games/gamepad'] = { target: 'http://localhost:5174', ws: true }`. In `apps/gamepad/vite.config.ts`: `server.port: 5174, strictPort: true`. Root script `dev` runs both apps' dev servers (`vp run` with both tasks, per `docs/guide/run.md`). Result: one HTTPS origin `https://<lan-ip>:5173/couch-games/` serves both, so the QR works in dev.

- [ ] **Step 5: Verify** `npx vp check`, `npx vp test`, build passes. Manual: open launcher in a desktop browser, keyboard navigates Home → Lobby → (Start disabled) → Esc back.
- [ ] **Step 6: Commit** `git commit -m "Add launcher screens, keyboard and mouse control"`

---

### Task 7: Gamepad app

**Files:**
- Create: `apps/gamepad/src/session.ts`, `tilt.ts`, `tilt.test.ts`, `GamepadFrame.vue`, `layouts/TiltLayout.vue`, `layouts/DpadLayout.vue`
- Modify: `apps/gamepad/src/App.vue`, `main.ts`

**Interfaces:**
- Consumes: `joinHost`, `PhoneLink`, `HostMessage`, `LobbyPlayer` (Task 4); type-only `ControllerLayout`, `TiltInput`, `DpadInput` (Task 2).
- Produces:

```ts
// tilt.ts
export const TILT_RANGE_DEG = 30;
export function gammaToTilt(gamma: number | null): number;              // clamp(gamma / 30, -1, 1); null → 0
export function throttle<T extends unknown[]>(fn: (...a: T) => void, ms: number): (...a: T) => void; // leading call, then at most one per ms (trailing latest)

// session.ts
export const state: { status: 'join' | 'connecting' | 'joined'; playerId: string | null; name: string;
  lobby: Extract<HostMessage, { type: 'lobby' }> | null; layout: ControllerLayout | null; toast: string | null };
export function join(code: string, name: string): Promise<void>;
export function sendInput(data: TiltInput | DpadInput): void;
export function quit(): void;
export const isLeader: ComputedRef<boolean>;
```

- [ ] **Step 1: Failing tests `tilt.test.ts`**

```ts
expect(gammaToTilt(0)).toBe(0);
expect(gammaToTilt(15)).toBe(0.5);
expect(gammaToTilt(-30)).toBe(-1);
expect(gammaToTilt(80)).toBe(1);
expect(gammaToTilt(null)).toBe(0);
// throttle with fake timers (vi.useFakeTimers): 5 calls within 10 ms at ms=33 → fn called with first args immediately, then once with the last args after 33 ms
```
Run → FAIL. Implement. Run → PASS.

- [ ] **Step 2: Implement `session.ts`**

`join`: inside the Join tap, first call `DeviceOrientationEvent.requestPermission?.()` (iOS); if it returns `'denied'` toast "Motion access is needed to play" and continue joining (D-pad still works). Then `joinHost(code)`, send `{type:'join', name}`. Handle messages: `welcome` → `playerId`; `lobby` → `lobby`; `layout` → `layout`; `error` → toast and back to `join` status. `onClose` → toast "Disconnected — join again with the same name", status `join` (keep name and code in the form). Join errors → toast with the error message.

- [ ] **Step 3: UI**

- `App.vue`: status `join` → form (code prefilled from `?code=`, uppercase, 4 chars; name ≤ 12 chars; Join button). `joined` and `layout === null` → waiting screen: player list, "Host is choosing a game…" when `lobby.gameId` is null, else "Waiting for the leader to start". Otherwise `<GamepadFrame>` with the layout component from a `Record<ControllerLayout, Component>` map.
- `GamepadFrame.vue`: name at top; if `isLeader` and a game is running (`layout` is the game's layout, i.e. not `'dpad'`), a small Quit button in a corner → `confirm('Quit the game?')` → `quit()`; default slot for the layout.
- `DpadLayout.vue`: D-pad left, A/B right, big touch targets; `pointerdown` → `sendInput({dpad})` / `sendInput({button})`.
- `TiltLayout.vue`: "Tilt your phone to move", indicator bar for current tilt; `deviceorientation` listener → `gammaToTilt(e.gamma)` → throttled (33 ms) `sendInput({tilt})`; remove listener on unmount. Request Screen Wake Lock on mount if `navigator.wakeLock` exists, release on unmount; ignore errors.

- [ ] **Step 4: Verify** `npx vp check`, `npx vp test`, build passes.
- [ ] **Step 5: Commit** `git commit -m "Add gamepad join flow, frame, D-pad and tilt layouts"`

---

### Task 8: GitHub Pages deploy

**Files:**
- Create: `.github/workflows/pages.yml`
- Modify: root `package.json` scripts (via `npm pkg set scripts.build:pages=…`), `README.md`

- [ ] **Step 1: Read** `node_modules/vite-plus/docs/guide/ci.md` and GitHub's "Using custom workflows with GitHub Pages" (actions `configure-pages`, `upload-pages-artifact`, `deploy-pages`).
- [ ] **Step 2: Add root script** `build:pages`: `vp run -r build && cp -r apps/gamepad/dist apps/launcher/dist/gamepad`.
- [ ] **Step 3: Workflow** on push to `main` + `workflow_dispatch`: checkout → `voidzero-dev/setup-vp@<exact release version, look it up on its releases page>` with `node-version: '22'`, `cache: true` → `vp install` → `vp check` → `vp test` → `vp run build:pages` → upload `apps/launcher/dist` → deploy. Permissions `pages: write`, `id-token: write`.
- [ ] **Step 4: Verify locally** `npm run build:pages` → `apps/launcher/dist/index.html` and `apps/launcher/dist/gamepad/index.html` exist; asset URLs in each start with `/couch-games/` and `/couch-games/gamepad/`.
- [ ] **Step 5: README** — run locally (`npm install`, `npm run dev`, open `https://<lan-ip>:5173/couch-games/` and accept the certificate warning on phones), deploy note "Settings → Pages → Source: GitHub Actions".
- [ ] **Step 6: Commit** `git commit -m "Deploy launcher and gamepad to GitHub Pages"`

---

### Task 9: End-to-end check

- [ ] **Step 1:** `npx vp check && npx vp test && npm run build:pages` → all pass.
- [ ] **Step 2:** Two-browser smoke test on one machine (`npm run dev`): launcher tab + two gamepad tabs (desktop browsers have no tilt; check join, leader D-pad, start, Quit, summary via a forced game end if needed). Use Playwright for a screenshot of launcher Home and Lobby if useful.
- [ ] **Step 3:** Hand the user the real-device checklist (cannot be done from the container): laptop + two phones on the same Wi-Fi — scan QR, join, leader drives menu, tilt moves paddles, ball speeds up, game ends at 3, Play again / Back to games, phone screen-lock and rejoin mid-game.
- [ ] **Step 4:** Update `FEATURES.md` if anything changed; commit.
