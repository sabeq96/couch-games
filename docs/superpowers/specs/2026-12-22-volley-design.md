# Beach Volley design

## Intent

Pong is boring. Replace it with a 2v2 beach volleyball game on a 3D court: simple enough to pick up from the couch, with several different ways to win a point, and hooks that keep a 3–5 minute match exciting.

## Goals

- Stick to move, B to jump, A to attack. A dash for long balls.
- A match of about 4 minutes.
- Five ways to win a point, each learnable in one match.
- 1–4 players; a match is always 2v2, bots take the free places.

## Non-goals and anti-goals

- No new controller layout and no change to the gamepad, launcher or `net`.
- No online play, player progression, character picking or settings menu.
- No setting variants: one beach.
- Failure even if it works: players miss the ball because they cannot judge where it is in depth, or one move beats all others.

## Constraints

- Follows the [games rules](../../../packages/games/README.md): own folder `packages/games/src/volley/`, pure tested rules that report events, Three.js drawing on top, `sound.ts`, `preview.ts`, a README, models as STL in `src/assets/`.
- Toy look of `DESIGN.md`. Own name, characters and art.
- Layout `stick-aim` (stick, B above A). Its aim drag is ignored.

## Approaches

| Approach | Trade-off |
|---|---|
| **3D court seen from the side (picked)** | Teammates, blocks and corner shots matter; depth needs a landing marker. |
| 2D side view | Very easy; little to aim at, repetitive over 4 minutes. |

## The game

### Court and camera
One shared screen. The net crosses the middle, teams left and right, a fixed raised camera from the side. Stick right is right on screen, stick down is toward the camera. A marker on the sand shows where the ball will land, and every player and the ball cast a shadow.

### Teams and match
- Join order alternates: 1st left, 2nd right, 3rd left, 4th right.
- Rally scoring. 4 minutes; the rally in play finishes. A tie plays one more point.
- The side that lost the point serves; team mates take turns. A serves, the stick aims. It serves itself after 3 s.
- At most three touches a side, never the same player twice in a row. A block counts as neither.
- Out of bounds, into the sand, or a fourth touch loses the point.
- Every player's score in the Summary is their team's points.

### Controls
| Control | Does |
|---|---|
| Stick | Move; aim a hit |
| B | Jump |
| A in the air | Attack |
| A on the ground | Dive toward the stick (toward the ball if the stick is at rest) |
| no button | A ball reaching a standing player is bumped up |

- **Bump:** the first two touches lob to the team mate, nudged by the stick. The third goes over the net.
- **Aim of an attack:** stick toward the opponents is deep, at rest is the middle, pulled back is a drop shot; up and down pick the side of the court.
- Reach is generous: a near miss on screen counts as a hit.

### Ways to win
1. **Spike:** jump and press A near the ball. The closer to the top of the jump, the faster.
2. **Block:** be in the air at the net when the ball comes over; it rebounds. No button.
3. **Drop shot:** attack with the stick pulled back; a soft ball just over the net.
4. **Dive:** saves a ball out of reach. A miss leaves you on the sand for 0.8 s.
5. **Super spike:** three clean touches in a row. A bump is clean if the player stood still under the ball for 0.25 s before it arrived; a spike is clean if pressed within 0.1 s of the best moment. It is much faster and knocks its receiver down for 1 s (the ball still pops up).

### Hooks
- **Hot ball:** the ball gets faster each time it crosses the net. From the 6th crossing it glows and the point is worth 2.
- **Final rush:** in the last 30 s every point is worth 2. A point is never worth more than 2.
- **Odd balls:** every 4th to 6th serve is a balloon (floaty, drifts) or a coconut (heavy, drops fast), announced before the serve.
- **Crab:** walks the sand, one side at a time, and trips whoever runs into it for 0.8 s.
- **Slow motion:** on the winning point, and on the last touch of a hot rally. Off with reduced motion.

### Screen
Team scores, time left, a touch counter per side, player names and colours over their heads, and call-outs (SPIKE, BLOCK, SUPER, HOT BALL, x2).

### Bots
They use the same input as players, have their own names, go for the landing spot, set and attack, sometimes block, and make mistakes (late jumps, poor aim) so that a new player can beat them.

## Replacing Pong

Remove `src/pong/`, its entries in the game, preview, sound and asset lists, its README link, the dev app's Pong colour, and models only Pong used. The `ball` model stays and volleyball uses it.

## Left to the builder

Court size, speeds, gravity, jump height, hit radius and all timings (the numbers above are starting values to tune by playing), character shapes, sound, and how the rules are split into modules.

## How we know it works

- Rule tests for scoring, touches, each of the five ways to win, and each hook.
- A bots-only match runs to the end in a test, and no single way to win takes most of the points.
- Played in the dev preview and on phones.
