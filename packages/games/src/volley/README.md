# Beach Volley

Two against two on a beach court, for 1–4 players. Bots take the free places. What every game shares: [games](../../README.md). Shared words: [glossary](../../../../GLOSSARY.md).

## Summary

- **Goal:** most points in 4 minutes. The rally in play finishes; a tie plays one more point.
- **Teams:** by join order: left, right, left, right.
- **Serve:** the side that lost the point serves, team mates in turn. A serves, the stick aims. It serves itself after 3 s.
- **Bump:** a ball reaching a standing player is bumped up. The first two touches go to the team mate, the third over the net.
- **Attack:** jump and press A by the ball. The nearer the top of the jump, the faster. With the stick pulled back it is a drop shot.
- **Block:** a player in the air at the net when the ball comes over sends it back. It counts as no one's touch.
- **Dive:** A on the sand. A ball reached is lobbed high; a miss leaves the diver down for 0.8 s.
- **Point:** the ball in the sand, out of bounds, or a fourth touch.

## Features

- **Match.** As a player I want a 4 minute match of two against two on one shared screen, so that the whole couch plays at once.
- **Serve.** As a player I want to serve with A and aim with the stick, the serve going by itself if I wait, so that the game never stalls.
- **Bump.** As a player I want to play the ball just by standing under it, steering it with the stick, so that I can rally from the first minute.
- **Walk and jump.** As a player I want to walk with the stick and jump with B, so that I can get to the ball and meet it high.
- **Spike.** As a player I want to hit the ball hard with A at the top of my jump, so that good timing wins points.
- **Drop shot.** As a player I want to pull the stick back as I attack for a soft ball just over the net, so that I can catch out players who stand deep.
- **Block.** As a player I want to stop an attack just by jumping at the net, so that the defending side can strike back.
- **Dive.** As a player I want to throw myself at a ball I cannot walk to, at the risk of ending up on the sand, so that long balls can be saved.
- **Landing marker.** As a player I want a ring on the sand where the ball will come down and shadows under everything, so that I can judge depth.
- **Bots.** As a player I want bots with their own names to fill both teams, so that I can play alone.
- **Points.** As a player I want both team scores, the time left, each side's touches and a call for every point on screen, so that I always know where the match stands.

## Controls

Layout `stick-aim`, read in `VolleyMatch.input`. The aim drag is ignored.

| Control         | Does                                      |
| --------------- | ----------------------------------------- |
| Stick           | Walks; aims the serve and each hit        |
| B               | Jumps                                     |
| A serving       | Serves                                    |
| A in the air    | Attacks                                   |
| A on the ground | Dives along the stick, or toward the ball |

## Architecture

| Part        | Modules                                                                                                                                                                                   |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rules, pure | `match.ts` (clock, serve, step order, score, events, input), `court.ts`, `ball.ts`, `player.ts` (walking, jumping, diving), `touch.ts`, `attack.ts` (spike, drop shot, block, dive reach) |
| Bots        | `bots.ts`, through the same input as players                                                                                                                                              |
| Drawing     | `render.ts`, `scene.ts` (beach, court, net), `playersView.ts` (players, ball, shadows, landing ring), `camera.ts`, `hud.ts`; `drawn.ts` blends the last two steps                         |
| Wiring      | `index.ts`                                                                                                                                                                                |

The rules run in fixed steps, so a match can be replayed in a test.

## Glossary

| Term             | Meaning                                                        |
| ---------------- | -------------------------------------------------------------- |
| **Bump**         | The touch a standing player makes by being under the ball.     |
| **Clean**        | A bump by a player who stood still before the ball arrived.    |
| **Touch**        | One play of the ball; a side has three before it must go over. |
| **Spike**        | A hard attack from the air.                                    |
| **Drop shot**    | A soft attack that falls just over the net.                    |
| **Block**        | The ball rebounding off a player in the air at the net.        |
| **Dive**         | A lunge across the sand that ends lying on it.                 |
| **Rally**        | From the serve until a point.                                  |
| **Landing ring** | The mark on the sand where the ball in flight will come down.  |
