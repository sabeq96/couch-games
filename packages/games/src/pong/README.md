# Pong

Toy table tennis for two: Pong on a playset on a table in a sunny room, each player looking from behind their own paddle. What every game shares: [games](../../README.md). Shared words: [glossary](../../../../GLOSSARY.md).

## Summary

- **Goal:** get the ball past the other paddle. The first to 5 points wins.
- **Move:** tilt the phone left or right. Each player looks from behind their own paddle.
- **Spin:** a moving paddle curves the ball.
- **Smash:** press A just before the ball arrives to send it back faster, and faster still if you time it perfectly.
- **Speed:** the ball gets faster the longer a point lasts.

## Features

- **Tilt to move paddle.** As a player I want to tilt my phone left/right so that my Pong paddle moves left/right in my view.
- **Rules.** As a player I want Pong where the ball speeds up over time and resets after each point, with a short pause before each serve, and the first to 5 points wins.
- **Split view.** As a player I want my own half of the screen, looking from behind my paddle, so that steering is obvious.
- **Spin.** As a player I want a paddle that is moving when it hits to curve the ball that way, so that I can fool my opponent.
- **Smash.** As a player I want to press A (Smash) just before the ball arrives to send it back faster (silver), and even faster if I time it perfectly (gold), with a pause before I can tap again, so that timing pays off.
- **Toy table look.** As a player I want a toy table tennis set ([DESIGN.md](../../../../DESIGN.md)): paddles in my colour, a ball and trail in the last hitter's colour, puffs and rings on hits, walls that hop on bounces, a burst and camera shake in the scorer's colour (no shake with reduced motion) and a score card for each of us, so that the game is fun to watch.

## Controls

Layout `tilt`, read in `index.ts`.

| Control | Does                            |
| ------- | ------------------------------- |
| Tilt    | Moves the paddle left and right |
| A       | Smash                           |

## Architecture

| Part        | Modules                                                               |
| ----------- | --------------------------------------------------------------------- |
| Rules, pure | `rules.ts`: ball, paddles, spin, smash and score                      |
| Drawing     | `render.ts` with `arena.ts` and `fx.ts` (3D), `hud.ts` (HTML over it) |
| Models      | `models.ts` lists `../assets/<asset>/` (see [games](../../README.md)) |
| Sound       | `sound.ts`                                                            |
| Wiring      | `index.ts` (the game), `preview.ts` (the dev app's view)              |

## Glossary

| Term      | Meaning                                                                                                                                                                                           |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Spin**  | The curve a ball takes after being hit by a moving paddle.                                                                                                                                        |
| **Smash** | A press of A that arms the paddle briefly; a hit while armed sends the ball faster until the next paddle hit (silver). A **perfect smash**, pressed right before contact, is faster still (gold). |
