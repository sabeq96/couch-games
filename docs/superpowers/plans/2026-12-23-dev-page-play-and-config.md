# Game contract, config files and solo play Implementation Plan

> Executed inline in one session (superpowers:executing-plans). The user asked for no approval stops after the design, so no commits or pushes until they ask.

**Goal:** One contract every game meets, a `config.ts` per game, and keyboard play on the dev page.

**Spec:** `docs/superpowers/specs/2026-12-23-dev-page-play-and-config-design.md`

**Global constraints:** no behaviour change on the TV; existing tests keep their expectations; a game imports only its own folder and what games share; packages are added by CLI.

**Review focus:** key or pad still held when the window loses focus or the mode changes (all released); game switched while models load (nothing starts late); match ends in Play (scores, Again works); hidden-tab stall (dt clamped); page reload (same screen, game, mode).

### Task 1: Contract and runner

- Create `packages/games/src/game.ts`: `defineGame(spec): Game`. `Game extends GameDefinition` with `config: { fillTo }`, `choices`, `view`, `createMatch(stage): Match`. `Stage { container, entrants, botIds, picked?, camera?, hud }`. `Match { input, update(dt): boolean, result(), dispose() }`. `create(ctx)` owns model loading, bots up to `config.fillTo`, frame loop, `MAX_DT = 1/20`, bot names in the result.
- Create `packages/games/src/watch.ts` (exported as `./previews`): `watchGame(game): GamePreview`; all `maxPlayers` seats are bots, free camera from `game.view`.
- Modify each `<game>/index.ts` to `defineGame`; delete each `<game>/preview.ts` and `previews.ts`.
- Test `packages/games/src/game.test.ts`: every listed game has `config.fillTo` in `minPlayers..maxPlayers`, a `config.ts`, a README, a sound and an asset list entry.

### Task 2: Config files

- Create `<game>/config.ts` with the gameplay constants; the modules that declared them import and re-export them, so import sites do not change.
- Test: the existing suite, unchanged.

### Task 3: Dev page

- Create `packages/pad` (`@couch/pad`) from the gamepad's `stick.ts`, `throttle.ts` and tests.
- `apps/dev`: `screens/PlayView.vue` (runs `game.create`, scores and Again), `screens/APad.vue`, `keys.ts` + `keys.test.ts` (WASD to a unit stick, Space `b`, `KeyX` `x`, release all), Watch/Play switch in `WorldsScreen.vue`, choice kept in `sessionStorage`; Mixtape screen stops its sound on leaving; header stop button and "Play its music" removed.

### Task 4: Verify and document

- Play all four games in the built-in browser, run the launcher, `npm run ready`, update READMEs, `ARCHITECTURE.md`, version bump.
