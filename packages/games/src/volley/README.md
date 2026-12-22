# Beach Volley

Gummy bears play two against two in a child's sandbox, for 1–4 players. Bots take the free places. What every game shares: [games](../../README.md). Shared words: [glossary](../../../../GLOSSARY.md).

## Summary

- **Goal:** most points in 4 minutes. The rally in play finishes; a tie plays one more point.
- **Teams:** by join order: left, right, left, right.
- **Serve:** the side that lost the point serves, team mates in turn. A serves, the stick aims. It serves itself after 3 s; the first one after 6 s, while how to play is up.
- **Bump:** a ball reaching a standing player is bumped up. The first two touches go to the team mate, the third over the net.
- **Attack:** jump and press A by the ball. The nearer the top of the jump, the faster. With the stick pulled back it is a drop shot.
- **Block:** a player in the air at the net when the ball comes over sends it back. It counts as no one's touch.
- **Dive:** A on the sand. A ball reached is lobbed high; a miss leaves the diver down for 0.8 s.
- **Point:** the ball in the sand, out of bounds, or a fourth touch. While a third touch is on its way over, that side's touches are ignored; if the net sends it back, touching it is a fourth.
- **Super spike:** two clean bumps, then a spike pressed within 0.1 s of the top of the jump. It flies much faster and knocks its receiver down for 1 s; the ball still pops up.
- **Hot ball:** shots over the net get faster each time the ball crosses it; passes keep their arc. From the 6th crossing it glows and the point is worth 2.
- **Final rush:** in the last 30 s every point is worth 2. A point is never worth more.
- **Odd balls:** after every 4 to 6 points one rally is played with a balloon (floats, drifts) or a potato (heavy, drops fast), called before the serve. Aimed shots still land where aimed.
- **Crab:** a toy one. Walks up one half, then down the other. In a rally, from 2.5 s after the serve, it trips whoever on the sand it runs into, for 0.8 s; then it leaves them alone until 2 s after the trip.
- **Slow motion:** as the ball comes down where nobody stands for it, if that point wins the match or ends a hot rally. Off with reduced motion.
- **Weather and time:** each match is played by day, in the evening or at night, in clear, overcast, rainy or snowy weather, picked at random. Only drawn: the rules do not change.

## Features

- **Match.** As a player I want a 4 minute match of two against two on one shared screen, so that the whole couch plays at once.
- **How to play.** As a player I want the controls on screen before the first serve, each with what it does, so that I can start without being told.
- **Serve.** As a player I want to serve with A and aim with the stick, the serve going by itself if I wait, so that the game never stalls.
- **Bump.** As a player I want to play the ball just by standing under it, steering it with the stick, so that I can rally from the first minute.
- **Move and jump.** As a player I want to walk with the stick and jump with B, so that I can get to the ball and meet it high.
- **Spike.** As a player I want to hit the ball hard with A at the top of my jump, so that good timing wins points.
- **Drop shot.** As a player I want to pull the stick back as I attack for a soft ball just over the net, so that I can catch out players who stand deep.
- **Block.** As a player I want to stop an attack just by jumping at the net, so that the defending side can strike back.
- **Dive.** As a player I want to throw myself at a ball I cannot walk to, at the risk of ending up on the sand, so that long balls can be saved.
- **Super spike.** As a player I want three clean touches in a row to end in a spike that floors its receiver, so that playing well as a pair pays off.
- **Hot ball.** As a player I want a long rally to make the ball faster, glowing and worth 2, so that it builds up to a finish.
- **Final rush.** As a player I want every point of the last 30 s to be worth 2, so that the match is open until the end.
- **Odd balls.** As a player I want a serve now and then to be a balloon or a potato, so that I have to read the ball again.
- **Crab.** As a player I want a crab on the sand that trips whoever runs into it, so that I have to watch my feet too.
- **Slow motion.** As a player I want the deciding moments to slow down, so that the couch can enjoy them.
- **Landing marker.** As a player I want a ring on the sand where the ball will come down and shadows under everything, so that I can judge depth.
- **Sandbox.** As a player I want the match to be played by gummy bears in a sandbox, by day or night and in any weather, so that it looks like one more toy in the house.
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

| Part        | Modules                                                                                                                                                                                                                                                                                                               |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rules, pure | `match.ts` (clock, serve, step order, score, events, input), `court.ts`, `ball.ts`, `player.ts` (walking, jumping, diving), `touch.ts`, `attack.ts` (spike, drop shot, block, dive reach), `hooks.ts` (hot ball, final rush, super spike and odd ball numbers), `crab.ts`, `pace.ts` (slow motion)                    |
| Bots        | `bots.ts`, through the same input as players                                                                                                                                                                                                                                                                          |
| Drawing     | `render.ts`, `scene.ts` (the sandbox: court, net, things round it, light and weather), `models.ts` (STL files), `playerModel.ts` (the gummy bear and its poses), `playersView.ts` (players, ball, shadows, landing ring, crab), `camera.ts`, `fx.ts` (glow and trail), `hud.ts`; `drawn.ts` blends the last two steps |
| Wiring      | `index.ts`; `preview.ts` (four bots for the dev app); `sound.ts` (song and effects, not played by the game yet)                                                                                                                                                                                                       |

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
| **Super spike**  | A perfectly timed spike after two clean bumps.                 |
| **Hot ball**     | A ball that has crossed the net 6 times; its point counts 2.   |
| **Odd ball**     | A balloon or a potato, played for one rally.                   |
| **Landing ring** | The mark on the sand where the ball in flight will come down.  |
