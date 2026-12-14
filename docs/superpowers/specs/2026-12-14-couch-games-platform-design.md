# Couch Games: platform and first game (Pong)

## Intent

A local party setup: one screen (a laptop, maybe on a TV) runs the games, and players use their own
phones as gamepads in the browser, with nothing to install. The platform owns everything around
a game (choosing it, the lobby, starting it, the final score) and the communication between devices.
Games are pure core logic: they take player input as plain data and emit results as plain data. Adding
a game means adding a folder with a small TypeScript registration and the game itself.

It is a local hobby project: **keep it simple, don't over-engineer**. A toast is enough for errors.

## Goals

- One repo serving two web apps on GitHub Pages:
  - **Launcher** at `https://<user>.github.io/couch-games/`
  - **Gamepad** at `https://<user>.github.io/couch-games/gamepad/`
- Phone-to-laptop communication over WebRTC via PeerJS, standard and reusable for any game.
- Standard lobby screen and standard summary (final score) screen, shared by every game.
- Gamepad shows different layouts; the active game says which one.
- First game: Pong with tilt controls.

## Non-goals

- No own backend, no accounts, no persistence (no high scores saved).
- No TURN relay: networks that block devices from talking to each other (guest/hotel Wi-Fi) are
  unsupported; show a toast saying the connection failed.
- No phone-to-phone communication.
- No spectators, no multiple simultaneous rooms per launcher, no internationalisation.
- Only one gamepad layout (`tilt`) is built now; the layout mechanism must allow adding more.

## Anti-goals

- Games importing anything from the launcher, gamepad, or networking code.
- Elaborate error handling, retry frameworks, or abstractions with one user.

## Constraints

- **Stack:** Vite+ (`vite-plus`, the `vp` CLI) monorepo, Vue 3, TypeScript everywhere, Tailwind CSS v4
  with daisyUI, Excalibur.js for game rendering, PeerJS for WebRTC, `qrcode` (or similar) for the QR.
  Linting/formatting/type checks through Vite+ (Oxlint, Oxfmt) via `vp check`; tests via `vp test`.
- **Package manager: npm.** Vite+ wraps it.
- **Installing rule (user's, strict):** install and configure every package with the CLI
  (`vp create`, `vp add …`, the tool's own init command), never by hand-editing `package.json`
  dependencies. Before configuring any tool, read its getting-started guide and follow its documented
  best practice. Vite+ docs ship locally in `node_modules/vite-plus/docs` (the website viteplus.dev may
  be unreachable from the build environment).
- **Tilt needs HTTPS.** `DeviceOrientationEvent` only fires on secure origins; iOS also requires
  `DeviceOrientationEvent.requestPermission()` called from a user tap. GitHub Pages is HTTPS, so
  production is fine. For phone testing in local dev, the dev server must run over HTTPS on the LAN
  (e.g. Vite's basic-ssl plugin with `--host`; phone accepts the self-signed warning once).
- **Joining needs internet** (PeerJS public signaling server, `0.peerjs.com`); the game traffic itself
  goes directly over the local network.

## Approaches considered

**Networking** (where the phones and laptop meet and how data flows):

1. Local server on the laptop relaying messages. Works offline but needs a local server process and
   a trusted local certificate for tilt to work. Rejected: user wants static hosting on GitHub Pages.
2. **Static pages on GitHub Pages + WebRTC direct connection, signaling via PeerJS public server.**
   Chosen by the user. Tilt works (HTTPS), no server to run, low latency on the LAN.
3. Static pages + an online relay for all messages. Simplest, but every tilt update goes through the
   internet; laggy for Pong. Rejected.

Signaling options for (2): PeerJS public server (**chosen**: simplest, host code maps to a peer ID),
Trystero (serverless via public relays; younger, less predictable), own Firebase account (most reliable,
but an account to maintain). PeerJS stays behind `packages/net` so it could be swapped.

**Repo layout:**

1. **Vite+ monorepo with npm workspaces** (`apps/*`, `packages/*`). **Chosen** ("Vite monorepo"
   = Vite+, confirmed by the user). Enforces that games can't import the launcher; one toolchain for
   lint/format/test/build.
2. One Vite app with two HTML pages. Least setup, but boundaries are only folders. Rejected.
3. pnpm/Turborepo. Overkill. Rejected.

## Repo layout

Scaffold with `vp create` (monorepo template, `--package-manager npm`), then add the apps with
`vp create vue` (inside the monorepo) and the packages with `vp create` library templates.

```
apps/launcher     Vue app, served at /couch-games/
apps/gamepad      Vue app, served at /couch-games/gamepad/
packages/net      PeerJS wrapper + shared message types (the protocol)
packages/games    game contract types, the registry, and each game (games/pong)
```

Dependencies: `launcher → net, games`; `gamepad → net`; `games` depends on nothing in the repo
(only Excalibur). `net` doesn't depend on `games`.

Naming of workspace packages (e.g. `@couch/net`, `@couch/games`) is left to the builder.

## The flow (as agreed)

0. **One room for the whole evening** (user's decision). The launcher opens its PeerJS host (and its
   host code) when the app loads and keeps it until the tab is closed. Phones stay connected across
   games; nobody rescans between rounds.
1. **Launcher home:** list of registered games, plus the QR code, host code and connected players in a
   corner so people can join early. The leader picks a game with the D-pad + A on their phone (or
   anyone clicks it with the mouse). Other phones show "Host is choosing a game…".
2. **Lobby (launcher):** same room and code. Shows the QR code, the host code, the joined players in join order,
   and the leader marked with a crown. Shows "Leader: press A to start" (or "need N more players" while
   below `minPlayers`). B goes back to Home. The room itself has no player limit. When a game starts with more connected players than its
   `maxPlayers`, the first `maxPlayers` in join order play; the rest see "Waiting for the next game"
   (my call; doesn't arise with Pong in practice).
3. **Phone joins:** scanning the QR opens `/couch-games/gamepad/?code=ABCD`, which pre-fills the code;
   otherwise the player types it. Player enters a name and taps Join. (On iOS this tap also asks for
   motion permission; see *Tilt* below.) Phone shows a waiting screen with the player list.
4. **Leader = first phone to join.** Outside a game the leader's phone shows the `dpad` layout
   (D-pad + A/B) and works as the remote for the launcher. If the leader leaves, the next player in join
   order becomes leader and their phone switches to the D-pad.
5. **Start:** leader presses A in the lobby (once `minPlayers` is reached) → launcher starts the game →
   every playing phone switches to the layout the game declares (`tilt` for Pong).
6. **Quit (standard):** during any game the leader's phone shows a small **Quit** button in a corner,
   with an "are you sure?" confirm. It is part of the gamepad's shared frame around every layout, so
   layouts never implement it. The launcher also shows a Quit button (mouse). Quitting stops the game,
   shows no summary, and returns to the game's lobby.
7. **Game end:** the game emits the final scores → launcher shows the standard **summary screen**
   (winner and scores) with two options, **Play again** (back to the same game's lobby) and
   **Back to games** (Home; same room, phones stay connected). The leader chooses with the D-pad + A.
   Other phones return to the waiting screen.

## Game contract

Games live in `packages/games`. Each game exports one definition; the registry is a plain array.

```ts
interface Player { id: string; name: string; index: number } // index = join order, 0-based

type ControllerLayout = 'tilt' | 'dpad'; // union grows as layouts are added

interface GameDefinition {
  id: string;
  name: string;
  minPlayers: number;
  maxPlayers: number;
  controller: ControllerLayout;
  create(ctx: GameContext): GameInstance;
}

interface GameContext {
  container: HTMLElement;        // where to render (game creates its own canvas/engine)
  players: Player[];
  end(result: GameResult): void; // call once when the game is over
}

interface GameInstance {
  input(playerId: string, data: unknown): void; // shape depends on controller, e.g. TiltInput
  stop(): void;                                  // tear down engine, listeners, canvas
}

interface GameResult { scores: { playerId: string; score: number }[] } // sorted by rank

interface TiltInput { tilt: number } // -1 (full left) … 1 (full right)
```

The exact type names are the builder's call; the shape (config + create/input/stop + end callback,
plain data only) is the agreed concept. A game never sees PeerJS, the lobby, or Vue.

## Networking (`packages/net`)

- **Host code:** 4 characters from an unambiguous alphabet (no `0/O/1/I`). The launcher's PeerJS ID is
  `couch-games-<CODE>`. If the ID is taken (PeerJS `unavailable-id` error), pick a new code.
- **Topology:** star. The launcher is the host; each phone opens one PeerJS data connection to it.
- **Message protocol:** one TypeScript discriminated union per direction, JSON over the data connection.
  Suggested messages:
  - phone → host: `join {name}`, `input {data}`, `quit` (leader only)
  - Menu control uses the same `input` message with the `dpad` layout's data
    (`{dpad: 'up'|'down'|'left'|'right'}` or `{button: 'a'|'b'}`). Outside a game the launcher
    handles the leader's input; during a game input goes to the game. Input from non-leaders outside a
    game is ignored.
  - host → phone: `welcome {playerId}`, `lobby {players, leaderId, gameId | null, canStart}` (`gameId` null while on Home),
    `layout {layout}` (the game's layout during a game; `'dpad'` for the leader and `null`
    (waiting screen) for everyone else outside a game), `ended {result}`, `error {message}`
- **Input rate:** gamepad sends `input` at most ~30 times per second, only the latest value matters.
  Builder's call: a single connection is fine on a LAN; a second unreliable connection
  (`reliable: false`) for input is an optional refinement, not required.
- **Disconnects and rejoin** (my call, to keep the lobby logic simple):
  - **In the lobby:** a disconnected phone is removed from the player list (frees its slot). If it was
    the leader, the next player in join order becomes leader immediately (no grace period). Rejoining
    adds it back at the end of the list.
  - **During a game:** the player keeps their slot; their input just stops (paddle stops moving, no
    pause logic). A phone joining with the **same name** as a disconnected player takes that slot back
    (same `playerId`, same paddle). New names are refused while a game is running.
  - **Name clash:** joining with the name of a player who is still connected is refused with an
    `error` ("name taken").
- **Errors:** connection failures (can't reach PeerJS, host code not found, peer connection failed)
  show a toast. Nothing more.
- Use Google's public STUN server (PeerJS default config) only.

The API surface of `packages/net` (e.g. `createHost()` / `joinHost(code)` returning typed send/on
helpers) is the builder's call. Keep it small.

## Gamepad layouts

`apps/gamepad` holds one Vue component per `ControllerLayout`, chosen by the current `layout` message.
With no layout it shows the join form / waiting screen. Every layout is rendered inside a shared
**frame** that owns the standard parts: the player's name, and the leader-only **Quit** button
(with confirm) during a game. Layouts only render their controls and emit input data.

**D-pad layout (`dpad`):** a D-pad on the left, A and B buttons on the right, landscape-friendly.
Each press sends one `input`. Used by the leader to drive the launcher, and available to future games.

**Tilt layout:** full-screen panel saying "Tilt your phone to move", phone held in portrait, tilting
left/right (`gamma`) maps to `tilt` in -1…1, with about ±30° = full range (clamped). Builder may add a
small visual indicator of the current tilt. Keep the screen awake while playing if the
Screen Wake Lock API is available (silently skip if not).

**Motion permission (iOS):** call `DeviceOrientationEvent.requestPermission()` inside the Join tap
handler when the function exists. If denied, toast "Motion access is needed to play".

## Pong

- Rendered with Excalibur in the launcher's container, fills the screen (landscape).
- Two players: player index 0 = left paddle, 1 = right paddle. Paddles move vertically.
- **Tilt → paddle:** absolute mapping (tilt -1 = top, 1 = bottom, 0 = middle), smoothed slightly.
  Builder's call on exact smoothing.
- Ball starts from the centre towards a random side; **speeds up with time played**: ball speed
  increases steadily (e.g. a small amount every second or on every paddle hit) and resets to the base
  speed after each point.
- A point is scored when the ball passes a paddle. **First to 3 points wins**; then the game calls
  `end()` with both scores.
- Score shown on screen during play. Short pause (~1 s) before each serve.
- The game logic that is pure (scoring, speed-up, tilt mapping) should be testable without Excalibur.

## Launcher UI

daisyUI components, Tailwind styling. Screens: Home (game list), Lobby, Game (full-screen container),
Summary. Toasts for errors. The launcher is meant to be driven from the leader's phone: every
selectable item has a visible focus highlight moved by the D-pad, A confirms, B goes back. It is
**also fully usable with a mouse** (click games, Start, Play again, Back to games, Quit). For testing
without a phone, keyboard arrows / Enter / Esc mirror D-pad / A / B. Visual style is the builder's call; keep it clean and readable from across
a room (large text in the lobby and summary).

## Deploy

GitHub Actions workflow on push to `main`: install via the official `voidzero-dev/setup-vp` action
(pinned to an exact release, not `v1`), build both apps, place the gamepad build into the launcher's
`dist/gamepad/`, deploy with the official Pages actions. Vite `base` is `/couch-games/` for the launcher
and `/couch-games/gamepad/` for the gamepad. The repo owner must set **Settings → Pages → Source:
GitHub Actions** once.

## Testing

- Unit tests (`vp test`) for pure logic: lobby state (join, leader assignment, leader handover,
  max players, rejoin by name), host-code generation, Pong rules (scoring, win at 3, speed-up), tilt mapping.
- `vp check` passes (format, lint, types).
- Manual end-to-end check: launcher on a laptop, two phones on the same Wi-Fi.

## Left to the builder

Package names, `net` API shape, exact visuals, smoothing/speed constants, QR library choice,
file structure inside each package, whether to use Vue Router or simple state-based screen switching
(simple is preferred).
