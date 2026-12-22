# Beach Volley

Two against two on a beach court, for 1–4 players. Bots take the free places. What every game shares: [games](../../README.md). Shared words: [glossary](../../../../GLOSSARY.md).

## Summary

- **Goal:** most points in 4 minutes. The rally in play finishes; a tie plays one more point.
- **Teams:** by join order: left, right, left, right.
- **Serve:** the side that lost the point serves, team mates in turn. A serves, the stick aims. It serves itself after 3 s.
- **Bump:** a ball reaching a standing player is bumped up. The first two touches go to the team mate, the third over the net.
- **Point:** the ball in the sand, out of bounds, or a fourth touch.

## Features

- **Match.** As a player I want a 4 minute match of two against two on one shared screen, so that the whole couch plays at once.
- **Serve.** As a player I want to serve with A and aim with the stick, the serve going by itself if I wait, so that the game never stalls.
- **Bump.** As a player I want to play the ball just by standing under it, steering it with the stick, so that I can rally from the first minute.
- **Landing marker.** As a player I want a ring on the sand where the ball will come down and shadows under everything, so that I can judge depth.
- **Bots.** As a player I want bots with their own names to fill both teams, so that I can play alone.
- **Points.** As a player I want both team scores, the time left, each side's touches and a call for every point on screen, so that I always know where the match stands.

## Controls

Layout `stick-aim`, read in `VolleyMatch.input`. The aim drag is ignored.

| Control | Does                                |
| ------- | ----------------------------------- |
| Stick   | Walks; aims the serve and each bump |
| A       | Serves                              |
| B       | Jumps                               |

## Architecture

| Part        | Modules                                                                                                                                                           |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rules, pure | `match.ts` (clock, serve, step order, score, events, input), `court.ts`, `ball.ts`, `player.ts`, `touch.ts`                                                       |
| Bots        | `bots.ts`, through the same input as players                                                                                                                      |
| Drawing     | `render.ts`, `scene.ts` (beach, court, net), `playersView.ts` (players, ball, shadows, landing ring), `camera.ts`, `hud.ts`; `drawn.ts` blends the last two steps |
| Wiring      | `index.ts`                                                                                                                                                        |

The rules run in fixed steps, so a match can be replayed in a test.

## Glossary

| Term             | Meaning                                                        |
| ---------------- | -------------------------------------------------------------- |
| **Bump**         | The touch a standing player makes by being under the ball.     |
| **Clean**        | A bump by a player who stood still before the ball arrived.    |
| **Touch**        | One play of the ball; a side has three before it must go over. |
| **Rally**        | From the serve until a point.                                  |
| **Landing ring** | The mark on the sand where the ball in flight will come down.  |
