# Pong power-ups, neon look and player colours — design

## Intent

Pong today is white rectangles on black, first to 3, where nothing happens between serve and point except the ball slowly speeding up. Make it more dynamic (power-ups that swing rallies, longer matches) and nicer to watch from the couch (neon look, trails, sparks, colour flashes). Introduce one shared player-colour palette so players are recognisable by colour in the lobby and in every game, now and in future games.

## Goals

- Random power-ups appear on the court; the ball collects them for whoever hit it last. Each effect is clearly visible while it lasts.
- First to 5 wins.
- Neon look: glowing paddles, dashed centre line, faint grid, ball trail, hit sparks, a screen tint in the scorer's colour on every point, player names under the scores.
- A 6-colour player palette, shared by the launcher and all games. Players keep their colour for the evening.

## Non-goals

- Camera shake, score pop, countdown, match-point banner, confetti, sound, phone vibration (offered, not picked).
- Showing the player's colour on the phone (needs a protocol change; later).
- Spin / hit acceleration (offered, not picked). The existing time-based speed-up stays as it is.
- Raising the 6-colour limit.

## Anti-goals

- Power-up state that is not visible on screen. If a player can't tell why the ball/paddle behaves differently, the feature has failed.
- Colours that change for a player mid-evening.
- Breaking the "games are pure" rule: rules stay in plain TypeScript with unit tests; Excalibur only renders.

## Player colours

Palette (order is the order slots are handed out):

| # | Name   | Hex       |
|---|--------|-----------|
| 1 | Cyan   | `#22D3EE` |
| 2 | Pink   | `#FF4FA3` |
| 3 | Lime   | `#A3E635` |
| 4 | Amber  | `#FBBF24` |
| 5 | Violet | `#A78BFA` |
| 6 | Orange | `#FF7A3D` |
| — | Grey (no colour) | `#6B7280` |

- The palette is exported from `packages/games` (games import nothing from the repo; the launcher already depends on `games`), so every game uses the same colours.
- **Assignment (launcher `Room`):** on join a player gets a palette slot; with none free they get grey. The room still accepts 7+ players as it does now.
  - A rejoin by name during a game keeps the slot (the player record is kept during a game).
  - Leaving between games removes the player and frees the slot, as today. The room also remembers each name's last slot: on joining again, a name gets its old slot back if it is still free, otherwise the first free one. (A phone that locks between games then normally comes back in the same colour.) *Builder's call made in review.*
  - When a slot frees between games, a grey player takes it (the earliest-joined grey player first). Going from grey to a colour is fine; a colour never changes to another colour while the player stays in the room.
- Games show each player in their own colour. No remapping (e.g. Lime vs Violet in Pong is fine; all six contrast on the dark background). Two-player games seat the first two players in join order, who always hold colours.
- **Games** receive each player's colour as a hex string on `Player` (`{ id, name, index, color }`).
- **Home (lobby):** each player chip shows a dot and border in the player's colour; grey players look the same as today with a grey dot.
- Update `GLOSSARY.md` (Player gains `color`; new term **Player colour**) and `FEATURES.md` (a feature line for player colours).

## Pong rules

### Match

- `WIN_SCORE` = 5. No win-by-2.
- Serve, serve delay and time-based speed-up are unchanged.
- The **last hitter** of a ball is the side whose paddle last touched it; a freshly served ball has none.

### Power-ups

Kinds and effects. "3 hits" counts the paddle hits named per kind; the counter is shown as dots (see Indicators).

| Kind        | Who benefits | Effect | Ends |
|-------------|--------------|--------|------|
| Speed       | owner | Each ball (main or bonus) the owner hits leaves at 1.5× the normal speed. The boost stays on that ball until its next paddle hit or the point (the per-substep speed is `ballSpeed(...) × 1.5`, so may exceed `MAX_SPEED`, up to 1.5× `MAX_SPEED`). | after the owner's next 3 hits |
| Big paddle  | owner | Owner's paddle height × 1.6. | after the owner's next 3 hits |
| Small paddle| owner | Opponent's paddle height × 0.6. | after the opponent's next 3 hits |
| Multiball   | owner | A second, slower ball (0.7× the main ball's speed) is served from centre toward the opponent. Its last hitter starts as the owner (drawn in their colour). Bonus balls do not collect power-ups. It bounces off walls and both paddles like the main ball. If it passes the **opponent**, the owner scores a point and the rally resets exactly like a normal point (both balls cleared, serve delay, new serve). If it passes the **owner**, it simply disappears, no point. | after 3 paddle hits on the bonus ball (either player), or when it leaves the court |
| Shield      | owner | A barrier on the owner's goal line, a quarter of the court's height, centred vertically. A ball (either) that reaches it bounces back as if hit by a paddle (no change to the last hitter). | breaks after it saves one ball, or after the owner's next 3 hits |

Spawning (builder may tune the numbers):

- At most one power-up on the court at a time. Kind chosen uniformly at random among kinds that can apply (no Multiball while a bonus ball is in play).
- First one appears ~5 s after a serve, then a new one every 6–10 s (random) after the previous is collected or expires. An uncollected power-up disappears after 8 s.
- Position: random, within the middle 40% of the court's width, away from the top/bottom walls.
- Collected when a ball with a last hitter overlaps it; a ball with no last hitter passes through.
- On a point everything power-up related is wiped: the court power-up, the bonus ball and **all active effects** on both sides. The spawn timer restarts with the serve, so every point starts fresh. *(Changed after review: effects used to survive points.)*
- Picking up a kind already active for that player refreshes it to 3. Different kinds stack.
- A paddle hit counts toward Big/Small/Speed/Shield counters whichever ball it is (main or bonus).

### Indicators

- **On court:** the power-up is a glowing circle in its kind's colour with a symbol, pulsing slowly, fading out over its last 2 s.
- **Pickup:** a short banner near the top centre, e.g. "BIG PADDLE → Anna", in the owner's colour, ~1.2 s.
- **Under the owner's score:** a badge per active effect: kind symbol + 3 dots that empty as hits are used. Small paddle shows under the owner's score too (it's their power-up), with the dots counting the opponent's hits.
- **On the affected thing:** a paddle with Big/Small/Speed glows in the kind's colour as an outline over the player's colour; the shield is a translucent bar in the owner's colour; the bonus ball is a hollow ring.

Kind colours/symbols are the builder's call, as long as they don't read as a player colour (e.g. white symbols on a dark disc with a kind-coloured rim).

## Pong look

- Background: near-black with a faint grid; dashed centre line.
- Paddles: each player's colour, with a soft glow.
- Ball: white until hit, then the last hitter's colour. A fading trail in the same colour, longer as speed rises.
- Hit sparks: a short particle burst in the hitter's colour on every paddle hit (and on the shield).
- Point: the whole screen briefly tints in the scorer's colour (~0.4 s fade).
- Score: "L : R" as today, with each player's name below their number in their colour.

## Approaches

- **A — keep Excalibur (chosen).** Rules (power-ups, multiball, shield, scoring) are added to `PongMatch` as pure, unit-tested logic that also reports events (hit, point, pickup) for the renderer. The renderer uses Excalibur actors, its particle emitter and pre-drawn glow sprites. Builds on the existing setup and the architecture's "Excalibur is a thin rendering layer" rule.
- **B — drop Excalibur, draw on a plain 2D canvas.** Easiest exact glow (`shadowBlur`), but throws away the engine choice recorded in `ARCHITECTURE.md` and means more hand-written rendering code. Rejected.

User did not object to A after it was proposed.

## Constraints

- `games` and `net` import nothing from the repo; the palette lives in `games`.
- Rules stay testable without Excalibur; existing tests in `rules.test.ts` are updated for `WIN_SCORE` = 5 and extended for every power-up, multiball scoring and the shield.
- Ball speed per substep must still not let a ball skip a paddle or the shield (keep substepping; account for 1.5× speed).

## Left to the builder

- Exact timings, sizes, glow and particle tuning within the numbers above.
- Kind colours and symbols.
- How the rules expose events/state to the renderer.
- Whether Summary also shows colours (not required).
