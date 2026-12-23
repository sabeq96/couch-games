# Beach Volley

Gummy bears play two against two in a child's sandbox, for 1–4 players. Bots take the free places. What every game shares: [games](../../README.md). Shared words: [glossary](../../../../GLOSSARY.md).

## Summary

- **Goal:** the first side to 10 points.
- **Teams:** by join order: left, right, left, right.
- **Serve:** the side that lost the point serves, team mates in turn. A serves, the stick aims. It serves itself after 3 s.
- **Reach:** a standing player plays a ball within an oval round them, longer toward and away from the camera than to the side. A red ring shows where the ball will come down.
- **Bump:** a ball reaching a standing player is bumped up, and so is one that drops below the raised hand of a jumping player who has not attacked it (never a perfect receive). The first two touches go to the team mate, the third over the net.
- **Receive:** perfect from a player who stands still under where the ball was coming down: a high pass to the net, level with the team mate, and a ring flashes round them. Standing still is judged at the touch, walking is a plain pass, and the further off the player, the further past them the pass drifts and the lower it flies.
- **Attack:** jump and press A by the ball. The nearer the top of the jump, the faster. With the stick pulled back it is a drop shot.
- **Touches:** no one plays the ball twice in a row; it passes them by. A side may attack on any of its three touches.
- **Attack line:** drawn a third of the way from the net, only to judge distance by.
- **Time to answer:** however fast, a spike or a block takes at least 0.45 s to come down.
- **Block:** a player in the air at the net when the ball comes over sends it back. It counts as no one's touch.
- **Dive:** A on the sand. It reaches further than standing: anywhere along the sliding body and its arms. A ball reached goes straight up (over the net on a third touch) and leaves the diver down for 0.9 s and dizzy: with stars over their head: they cannot jump until the ball crosses the net, so their team mate has to attack on the second touch or nobody does. A miss leaves them down for 1.1 s.
- **Point:** the ball in the sand, out of bounds, or a fourth touch. While a third touch is on its way over, that side's touches are ignored; if the net sends it back, touching it is a fourth.
- **Timed spike:** pressed within 0.2 s of the top of the jump. On the second touch it is a power spike, faster; on the third a perfect one, faster still and burning. On the first it is a plain spike.
- **Super spike:** a perfect spike after two perfect receives. It also knocks its receiver down for 1 s; the ball still pops up.
- **Hot ball:** shots over the net get faster each time the ball crosses it; passes keep their arc. From the 6th crossing it glows and the point is worth 2, never more.
- **Odd balls:** after every 4 to 6 points one rally is played with a balloon (floats, drifts) or a potato (heavy, drops fast), called before the serve. Aimed shots still land where aimed.
- **Crab:** a toy one. Walks up one half, then down the other. In a rally, from 2.5 s after the serve, it trips whoever on the sand it runs into, for 0.8 s; then it leaves them alone until 2 s after the trip.
- **Slow motion:** when a dive saves the ball, the match slows a little for a moment. Off with reduced motion.
- **Weather and time:** each match is played by day, in the evening or at night, in clear, overcast, rainy or snowy weather, picked at random. Only drawn: the rules do not change.

## Features

- **Match.** As a player I want a match of two against two to 10 points on one shared screen, so that the whole couch plays at once.
- **Serve.** As a player I want to serve with A and aim with the stick, the serve going by itself if I wait, so that the game never stalls.
- **Bump.** As a player I want to play the ball just by being under it, standing or jumping, steering it with the stick, so that I can rally from the first minute.
- **Perfect receive.** As a player I want a well placed receive to set my team mate up at the net, so that mastering where to stand wins points.
- **Move and jump.** As a player I want to walk with the stick and jump with B, so that I can get to the ball and meet it high.
- **Spike.** As a player I want to hit the ball hard with A at the top of my jump, so that good timing wins points.
- **Drop shot.** As a player I want to pull the stick back as I attack for a soft ball just over the net, so that I can catch out players who stand deep.
- **Block.** As a player I want to stop an attack just by jumping at the net, so that the defending side can strike back.
- **Dive.** As a player I want to throw myself at a ball I cannot walk to, at the price of lying there and not jumping for a while, so that long balls can be saved but not for free.
- **Super spike.** As a player I want two perfect receives to end in a spike that floors its receiver, so that playing well as a pair pays off.
- **Hot ball.** As a player I want a long rally to make the ball faster, glowing and worth 2, so that it builds up to a finish.
- **Odd balls.** As a player I want a serve now and then to be a balloon or a potato, so that I have to read the ball again.
- **Crab.** As a player I want a crab on the sand that trips whoever runs into it, so that I have to watch my feet too.
- **Slow motion.** As a player I want a diving save to be slowed a little, so that the couch can enjoy it without losing sight of the court.
- **Landing ring.** As a player I want a ring where the ball will come down, so that I know where to stand.
- **Attack line.** As a player I want a line near the net on each half, so that I can judge how close I am.
- **Timed spike.** As a player I want a well timed spike to hit harder, and hardest off the third touch, so that building up a rally pays off.
- **Shadows.** As a player I want a shadow straight under the ball and every bear, so that I can judge depth and read where to stand.
- **Alive bears.** As a player I want a standing bear to make a short little bob now and then, so that the court does not look frozen.
- **Sandbox.** As a player I want the match to be played by gummy bears in a sandbox, by day or night and in any weather, so that it looks like one more toy in the house.
- **Bots.** As a player I want bots with their own names to fill both teams and get out of the way of a ball they may not touch, so that I can play alone.
- **Points.** As a player I want both team scores, what they play to, each side's touches and a call for every point on screen, so that I always know where the match stands.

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

| Part        | Modules                                                                                                                                                                                                                                                                                                                                        |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rules, pure | `match.ts` (clock, serve, step order, score, events, input), `court.ts`, `ball.ts`, `player.ts` (walking, jumping, diving), `touch.ts`, `attack.ts` (spike, drop shot, block, dive reach), `hooks.ts` (hot ball, super spike and odd ball numbers), `crab.ts`, `pace.ts` (slow motion)                                                         |
| Bots        | `bots.ts`, through the same input as players                                                                                                                                                                                                                                                                                                   |
| Drawing     | `render.ts`, `scene.ts` (the sandbox: court, net, things round it, light and weather), `models.ts` (STL files), `playerModel.ts` (the gummy bear and its poses), `playersView.ts` (players, ball, shadows, rings, crab), `camera.ts` (the frame), `fx.ts` (glow, fire trail, sand off a slide), `hud.ts`; `drawn.ts` blends the last two steps |
| Wiring      | `index.ts`, `menu.ts` (the manual and box on the menu); `config.ts` (the values to tune); `sound.ts` (song and effects, not played by the game yet)                                                                                                                                                                                            |

The rules run in fixed steps, so a match can be replayed in a test.

## Glossary

| Term              | Meaning                                                                  |
| ----------------- | ------------------------------------------------------------------------ |
| **Bump**          | The touch a player makes by being under the ball.                        |
| **Perfect**       | A receive from a player still and right under the ball; `clean` in code. |
| **Touch**         | One play of the ball; a side has three before it must go over.           |
| **Spike**         | A hard attack from the air.                                              |
| **Drop shot**     | A soft attack that falls just over the net.                              |
| **Block**         | The ball rebounding off a player in the air at the net.                  |
| **Dive**          | A lunge across the sand that ends lying on it; also called a slide.      |
| **Save**          | A ball reached by a dive.                                                |
| **Dizzy**         | After a save: unable to jump until the ball crosses the net.             |
| **Rally**         | From the serve until a point.                                            |
| **Power spike**   | A timed spike on the second touch.                                       |
| **Perfect spike** | A timed spike on the third touch.                                        |
| **Super spike**   | A perfect spike after two perfect receives.                              |
| **Hot ball**      | A ball that has crossed the net 6 times; its point counts 2.             |
| **Odd ball**      | A balloon or a potato, played for one rally.                             |
