# Beach Volley

Gummy bears play two against two in a child's sandbox, for 1–4 players. Bots take the free places. What every game shares: [games](../../README.md). Shared words: [glossary](../../../../GLOSSARY.md).

## Summary

- **Goal:** the first side to 10 points.
- **Teams:** by join order: left, right, left, right.
- **Serve:** the side that lost the point serves, team mates in turn. A serves, the stick aims. It serves itself after 3 s.
- **Reach:** a standing player plays a ball within an oval round them, longer toward and away from the camera than to the side. A ring shows where the ball will come down.
- **Whose ball:** it belongs to the nearer of the two who may play it, and the ring takes their colour; cream is nobody's, on its way out. It passes to the team mate only once they are clearly nearer.
- **Shuffle:** in the last second a bear walks under its own ball by itself, on top of the stick, unless the stick points clearly away. Not against a power or perfect spike or a block: those have to be read.
- **Bump:** a ball reaching a standing player is bumped up, and so is one that drops low onto a jumping player who has not attacked it. The first two touches go to the team mate, the third over the net.
- **Receive:** perfect from a player right under where the ball was coming down, walking or not: a high pass to the net, level with the team mate, and a ring flashes round them. The further off the player, the further past them the pass drifts and the lower it flies, but never out.
- **Attack:** jump and press A, at any time in the jump: the swing comes when the ball is there, held back to the top of the jump if it still will be then. Once A is pressed the stick only aims.
- **One button:** A on the sand under one's own ball jumps for it as soon as it can be met, and spikes. Pressed too early that is a plain spike, in time a strong one. If the ball is too low to jump for, it is bumped as usual.
- **Touches:** no one plays the ball twice in a row; it passes them by. A side may attack on any of its three touches.
- **Attack line:** drawn a third of the way from the net, only to judge distance by.
- **Time to answer:** however fast, a spike or a block takes at least 0.5 s to come down.
- **Block:** a player in the air at the net when the ball comes over sends it back. It counts as no one's touch.
- **Dive:** A on the sand when the ball is out of the bear's own reach, along the stick, or to where the ball lands if the stick is at rest or points roughly there. Whoever played the ball last does not dive: they may not play it again. It reaches further than standing: anywhere along the sliding body and its arms. A ball reached goes straight up (over the net on a third touch) and leaves the diver down for 0.9 s and dizzy, with stars over their head: they cannot jump until the ball crosses the net, so their team mate has to attack on the second touch or nobody does. A miss leaves them down for 1.1 s.
- **Point:** the ball in the sand, out of bounds, or a fourth touch. While a third touch is on its way over, that side's touches are ignored; if the net sends it back, touching it is a fourth.
- **Timed spike:** the ball hit within 0.2 s of the top of the jump. On the second touch it is a power spike, faster; on the third a perfect one, faster still and burning. On the first it is a plain spike.
- **Super spike:** a perfect spike after two perfect receives. It also knocks its receiver down for 1 s; the ball still pops up.
- **Hot ball:** shots over the net get faster each time the ball crosses it; passes keep their arc. From the 6th crossing it glows and the point is worth 2, never more.
- **Odd balls:** after every 4 to 6 points one rally is played with a balloon (floats, drifts) or a potato (heavy, drops fast), called before the serve. Aimed shots still land where aimed.
- **Crab:** a toy one. Walks up one half, then down the other. In a rally, from 2.5 s after the serve, it trips whoever on the sand it runs into, for 0.6 s; then it leaves them alone until 6 s after the trip.
- **Slow motion:** when a dive saves the ball, the match slows a little for a moment. Off with reduced motion.
- **Weather and time:** each match is played by day, in the evening or at night, in clear, overcast, rainy or snowy weather, picked at random. Only drawn: the rules do not change.

## Features

- **Match.** As a player I want a match of two against two to 10 points on one shared screen, so that the whole couch plays at once.
- **Serve.** As a player I want to serve with A and aim with the stick, the serve going by itself if I wait, so that the game never stalls.
- **Bump.** As a player I want to play the ball just by being near where it lands, the bear shuffling the last bit under it, steering it with the stick, so that I can rally from the first minute.
- **Perfect receive.** As a player I want a receive from right under the ball to set my team mate up at the net, so that getting there in time wins points.
- **Move and jump.** As a player I want to walk with the stick and jump with B, so that I can get to the ball and meet it high.
- **Spike.** As a player I want to spike with A alone, and to jump with B first when I want to time and aim it, so that everybody can attack and good timing still wins points.
- **Block.** As a player I want to stop an attack just by jumping at the net, so that the defending side can strike back.
- **Dive.** As a player I want to throw myself at a ball I cannot walk to, at the price of lying there and not jumping for a while, so that long balls can be saved but not for free.
- **Super spike.** As a player I want two perfect receives to end in a spike that floors its receiver, so that playing well as a pair pays off.
- **Hot ball.** As a player I want a long rally to make the ball faster, glowing and worth 2, so that it builds up to a finish.
- **Odd balls.** As a player I want a serve now and then to be a balloon or a potato, so that I have to read the ball again.
- **Crab.** As a player I want a crab on the sand that trips whoever runs into it, so that I have to watch my feet too.
- **Slow motion.** As a player I want a diving save to be slowed a little, so that the couch can enjoy it without losing sight of the court.
- **Landing ring.** As a player I want a ring where the ball will come down, in the colour of whose ball it is, so that I know where to stand and we do not both leave it.
- **Attack line.** As a player I want a line near the net on each half, so that I can judge how close I am.
- **Timed spike.** As a player I want a well timed spike to hit harder, and hardest off the third touch, so that building up a rally pays off.
- **Shadows.** As a player I want a shadow straight under the ball and every bear, so that I can judge depth and read where to stand.
- **Alive bears.** As a player I want a standing bear to make a short little bob now and then, so that the court does not look frozen.
- **Sandbox.** As a player I want the match to be played by gummy bears in a sandbox, by day or night and in any weather, so that it looks like one more toy in the house.
- **Bots.** As a player I want bots with their own names to fill both teams and get out of the way of a ball they may not touch, so that I can play alone.
- **Points.** As a player I want both team scores, what they play to, each side's touches and a call for every point on screen, so that I always know where the match stands.

## Controls

Layout `stick-aim`, read in `VolleyMatch.input`. The aim drag is ignored.

| Control         | Does                                                                                                     |
| --------------- | -------------------------------------------------------------------------------------------------------- |
| Stick           | Walks; aims the serve and each hit                                                                       |
| B               | Jumps, and the stick still walks a little                                                                |
| A serving       | Serves                                                                                                   |
| A in the air    | Attacks, whenever the ball gets there                                                                    |
| A on the ground | Jumps and spikes under your own ball; otherwise dives, toward the ball unless the stick points elsewhere |

## Architecture

| Part        | Modules                                                                                                                                                                                                                                                                                                                                        |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rules, pure | `match.ts` (clock, serve, step order, score, events, input), `court.ts`, `ball.ts`, `player.ts` (walking, jumping, diving), `touch.ts`, `assist.ts` (whose ball it is, the shuffle), `attack.ts` (spike, block, dive reach), `hooks.ts` (hot ball, super spike and odd ball numbers), `crab.ts`, `pace.ts` (slow motion)                       |
| Bots        | `bots.ts`, through the same input as players                                                                                                                                                                                                                                                                                                   |
| Drawing     | `render.ts`, `scene.ts` (the sandbox: court, net, things round it, light and weather), `models.ts` (STL files), `playerModel.ts` (the gummy bear and its poses), `playersView.ts` (players, ball, shadows, rings, crab), `camera.ts` (the frame), `fx.ts` (glow, fire trail, sand off a slide), `hud.ts`; `drawn.ts` blends the last two steps |
| Wiring      | `index.ts`, `menu.ts` (the manual and box on the menu); `config.ts` (the values to tune); `sound.ts` (song and effects) and `cues.ts` (which effect goes with which event)                                                                                                                                                                     |

The rules run in fixed steps, so a match can be replayed in a test.

`human.ts` plays through `VolleyMatch.input` as a person new to the game would: seeing late, pressing late, misjudging the ball and whose it is. `playtest.ts` plays whole matches with such people and bots and counts how it went; `playtest.test.ts` keeps the game easy enough for them. Its people are a model, not a measurement of real ones.

## Glossary

| Term              | Meaning                                                             |
| ----------------- | ------------------------------------------------------------------- |
| **Bump**          | The touch a player makes by being under the ball.                   |
| **Taker**         | Whose ball it is: the nearer of those who may play it.              |
| **Shuffle**       | The last steps a bear takes by itself to get under its ball.        |
| **Perfect**       | A receive from a player right under the ball; `clean` in code.      |
| **Touch**         | One play of the ball; a side has three before it must go over.      |
| **Spike**         | A hard attack from the air.                                         |
| **Block**         | The ball rebounding off a player in the air at the net.             |
| **Dive**          | A lunge across the sand that ends lying on it; also called a slide. |
| **Save**          | A ball reached by a dive.                                           |
| **Dizzy**         | After a save: unable to jump until the ball crosses the net.        |
| **Rally**         | From the serve until a point.                                       |
| **Power spike**   | A timed spike on the second touch.                                  |
| **Perfect spike** | A timed spike on the third touch.                                   |
| **Super spike**   | A perfect spike after two perfect receives.                         |
| **Hot ball**      | A ball that has crossed the net 6 times; its point counts 2.        |
| **Odd ball**      | A balloon or a potato, played for one rally.                        |
