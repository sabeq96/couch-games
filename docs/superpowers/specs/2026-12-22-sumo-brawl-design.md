# Sumo: from shoving to brawling

Changes the game described in [Sumo's README](../../../packages/games/src/sumo/README.md).

## Intent

Today everyone bunches in the middle and nobody can push anyone off. A half-charged hit slides a wrestler under 2 m and even a full charge at point-blank about 7 m, on a platform 12 m in radius, so falls wait for the floor to drop away. In 200 matches between four bots it took about 12 hits per knockout.

## Goals

- A match lasts 3 to 5 minutes, and nobody sits out.
- Hits build up until wrestlers really fly.
- Every defence has an answer, and guarding is a risk.
- The platform and what stands on it make things happen, not pickups.

**Not goals:** new controller layouts (still the stick and one A button), new settings, changes to other games.

**Failure looks like:** players still waiting in a clump, or being stunned and thrown so often that they rarely steer.

## The match

- One match of 4 minutes, shown as a clock at the top with everyone's points.
- A knockout is 1 point for whoever touched the faller last, within 4 s, as now.
- A fallen wrestler comes back after 3 s, with no protection. The meter is emptied if someone knocked them off, and kept if they fell on their own, so jumping off is no way to recover.
- The most points wins. Ties for first go to sudden death: the next knockout between them wins.
- Platform radius goes from 12 m to 15 m. In the last minute one outer section, the rim down to 11 m, cracks and falls, once. Nothing else falls.

## Mechanics

Numbers are starting values, to be tuned by playtests and the bot measurements.

### 1. Dash, slap and guard

| Do                  | Get                                                        |
| ------------------- | ---------------------------------------------------------- |
| Tap A (under 0.2 s) | **Slap:** a short shove just in front                      |
| Hold A, release     | **Dash:** the roll, as now                                 |
| The first 0.4 s of a hold | **Guard:** a bright flash on the belt                |

- A roll that hits a guard from the front stuns the roller. After the 0.4 s the charging wrestler is open to hits like anyone else.
- A slap on a charging wrestler stuns them, guarding or not.
- A slap on anyone else is a small push and adds a little to their meter.

So slap beats charging, guard beats dash, and dash beats slap.

### 2. Meter

- Every hit taken fills the hit wrestler's meter, more for a harder hit. It shows on the belt.
- The fuller the meter, the further every hit sends them: an empty one is hard to get off the platform, a full one flies off from the middle.
- A full meter stuns, then drops to half.
- A knockout empties it; falling on your own does not.

### 3. Stun and grab

- One state, one look (stars over the head), from four causes: a full meter, a slap on a charge, a roll into a guard, a charge held too long. A fish (below) is a fifth.
- It lasts 2 s. A stunned wrestler can be shoved but not steered. Nothing protects them from being stunned again.
- Rolling into a stunned wrestler **grabs** them. The pair spins for about 1 s, the grabber steers the aim with the stick, and the throw goes off by itself.
- A throw goes further than any hit, and further still with a fuller meter. With a full meter it clears the platform from the middle.
- Hitting the grabber breaks the grab and frees the victim.

### 4. Gong and tilt

- One gong at a time stands at a random spot on the rim.
- Rolling into it tilts the platform: the side **across from the gong** goes down, so the hitter is on the high side.
- Arrows and a glow on the low side show the direction for 2.5 s, then the platform tips for 5 s and everyone slides.
- The gong then vanishes, and the next one appears elsewhere 15 s after the tilt ends.
- The random tilt discussed earlier is dropped: the gong is the only way to tilt.

### 5. Fish barrels

- Barrels of fish stand on the platform.
- Rolling into one fires a fish at a random other wrestler, toward where they are at that moment. It flies straight, so it can be dodged. Whoever it hits is slapped and stunned.
- The barrel is used up, and another appears later.

### Drums

They stay, and bounce harder: a roll leaves a drum faster than it arrived, and a wrestler who slides or walks into one is kicked back too.

## Removed

Pickups (giant, shockwave, spikes, ice) with their models and effects, rounds and "first to 3", the rings that fall one by one, the crumbling core, and the faster pace while only bots are left.

## Bots

Bots use the same stick and A as players, and learn to slap a guard, time their own guard, grab the stunned, and use the gong and barrels. They still fill up to 4.

## Approaches

**Match shape.** A: one timed match with respawns; fixed length and nobody waits, but no last-one-standing tension. B: rounds without respawn, first to 5; keeps the tension, early fallers wait and the length varies. **Picked: A**, as points are for knockouts.

**Grab.** A: spin, then throw; suspense, and others can break it up. B: carry to the edge and drop; funny but slow. C: instant throw; clean but nothing to see. **Picked: A, with an automatic throw.**

**Guard.** A: only the first moment of a charge guards; skill and risk. B: a fuller charge breaks it; hard to read on a TV. C: blocking fills your own meter; the first block stays free. **Picked: A.**

## Builder's calls

1. The one section falls in the last minute.
2. A full meter drops to half after the stun.
3. Guard does not block a fish.
4. A tie for first goes to sudden death.
5. Up to 2 barrels at once, a new one 10 s after one is used.
6. One drum layout per match, picked at random and scaled to the bigger platform.

## Constraints

- Rules stay pure, stepped and tested; drawing stays a thin layer ([games](../../../packages/games/README.md)).
- Each mechanic in its own module, so `match.ts` only wires them.
- Gong, barrel and fish are models under `models/<asset>/`, made as the other Sumo models were.
- Sumo's README changes with the code.

## Done when

- Tests cover each rule above.
- Over 200 bot matches, knockouts happen all through the match, not only once rings fall, and no temper dominates.
- A playtest by people confirms the clump is gone. Bots cannot show that.
