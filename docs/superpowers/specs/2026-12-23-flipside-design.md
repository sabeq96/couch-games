# Flipside

A real-time strategy board game: toy kings on an island of face-down hexes. New game, 1–4 players on one shared screen, bots fill up to 4, about 10–12 minutes.

## Intent

A strategy game that feels like a board on the table, simple enough for the sofa. Exploring is flipping hexes. **Nothing is built: everything is captured.** The limit of five units is what stops anybody from running away or holding everything.

## Ways to win

The first to do one of these:

1. **Collect:** the caravan delivers 5 gems to the Dwarven Bank.
2. **Conquer:** take any rival's castle.
3. **Capture:** from minute 10 a dragon sits on its gold in the middle. Keep at least one unit there for 30 s with no enemy unit. The count starts again when the last unit leaves or dies. The dragon never fights.

There is no win by gold, by kills or by time.

## The king

Cannot fight or die. Walks with the stick; pushing against a face-down hex flips it.

| Control | Does                                                                                                        |
| ------- | ----------------------------------------------------------------------------------------------------------- |
| Stick   | Walks. In a boat, rides along the river. In the hiring menu, chooses                                        |
| A       | Hold and drag sends the units that way, within a range; a tap calls them back. In the hiring menu, picks    |
| B       | Uses what the king stands at: tavern menu (B again closes), wandering mercenary, tunnel, boat (in and out)  |
| X       | Leaves the nearest unit as a guard on this hex, or picks the guard up                                       |

Units follow again by themselves when the king goes too far away.

## Units

Up to 5, guards included. A match starts with one of each.

| Unit         | Beats     | Home ground                       | Goes for                                  |
| ------------ | --------- | --------------------------------- | ----------------------------------------- |
| **Spearman** | Cavalry   | Woods: arrows do less             | Closest unit                              |
| **Archer**   | Spearmen  | Hills: shoots further             | Closest unit, from range                  |
| **Cavalry**  | Archers   | Roads: faster                     | Archers, then the closest unit            |

- Ground tips an even fight; it does not turn round who beats whom.
- A caravan is always the last target: only for units that were sent, and only with no enemy unit in reach.
- **Tavern** (neutral): the only place that sells units, for gold, from a menu. With a full party the new unit takes the place of the most hurt one.
- **Wandering mercenaries:** two or three on the board, free, of a random kind, for a party with room. A new one comes about 20 s after one is taken.
- **Castle:** one free spearman for a king with no units at all.

## Gold, gems and the caravan

- A held **gold mine** pays by itself, up to a cap of about three units' worth. Gold only buys units. One gold mine is near each castle.
- A held **gem mine** digs up gems slowly and keeps a few. Mines in the desert dig faster.
- Each king has one **caravan**, free and outside the limit. By itself it visits the king's gem mines that have gems, then drives to the bank. It prefers roads, crosses the river only on bridges, and uses no tunnel or boat.
- A caravan beaten down **changes sides** and drives its gems to the bank for whoever beat it. The owner can win it back. The owner gets a new one at the castle after about 20 s.
- The **Dwarven Bank** is neutral. After each delivery its hex flips and the bank opens on another revealed hex about as far from every castle; caravans under way turn to it.

## Castles

1. **Outer wall**, with arbalests: costs an attacker about 3 units.
2. **Inner wall**, with arbalests: about 5.
3. **The castle:** stay 20 s with no enemy unit there.

Broken walls stay broken. A horn sounds for everybody when one falls. Anybody may walk in behind whoever broke them.

## The board

91 hexes, big enough to walk through, all face down but the ones round each castle. Sea round the island.

| Hex                   | Effect                                                  |
| --------------------- | ------------------------------------------------------- |
| **Grass**             | None                                                    |
| **Road**              | Cavalry and caravans are faster                         |
| **Hills**             | Archers shoot further                                   |
| **Woods**             | Spearmen take less from arrows                          |
| **Desert**            | Slows everybody                                         |
| **Mountain**          | Blocks the way                                          |
| **River**             | Blocks the way but for boats and bridges                |

| Place                          | Gives whoever holds it                                    |
| ------------------------------ | --------------------------------------------------------- |
| **Gem mine, gold mine**        | Gems, gold                                                |
| **Goblin tradecamp** (one)     | A faster caravan                                          |
| **Barracks** (one)             | Units heal out of combat, wherever they are               |
| **Elves' City** (one)          | Less loss at walls, faster capturing                      |
| Tavern, Dwarven Bank, tunnel   | Neutral                                                   |

- **Capturing** takes about 3 s with a unit there and no enemy unit. A place without a guard can be taken by anybody.
- **Tunnel:** two ends. B takes the king and the units beside them all the way, after 2 s in which the far end rumbles. A far end still face down flips.
- **River:** one long river. Units on a boat neither fight nor are safe from arrows. Roads cross it on bridges.
- Roads and the river run over several hexes, so they are found piece by piece.
- **Fair:** nothing important is sealed in; each castle has the same places near it; the single places are about as far from everybody.

## Look

A sunny low-poly island in the sea, after the reference picture the user gave: green hexes with rocky edges, foam, clusters of trees, tall purple-grey mountains, sand, small camps. More low-poly than the picture, as our other models. Several versions of each hex (about five of grass, three or more of the others) so that no two boards look alike. The user chose this over the home world the other games share; `DESIGN.md`'s light, colours, camera and interface still hold.

Events are things simply moving: a hex turns over, the dragon lands, the bank's hex turns.

## Approaches considered

- **What the player is:** a king who walks (picked), a cursor over the board, or everybody moving on a shared beat. The king keeps it clear where you are and that you cannot be everywhere.
- **Growing:** buildings and workers (dropped as too many menus and pieces), or capturing only (picked).

## Builder's calls

1. The name Flipside.
2. The island is wide, in rows of 9 to 11 hexes, not a round hexagon: it fills a TV, so each hex is bigger.
3. Starting numbers, to be tuned with bots.
4. Figures carry household things instead of weapons: the spearman a matchstick and shield, the rider a toothpick, the archer paper planes, which are also the shots. The player's colour is on one thing each (shield, saddle, cape) and the rim of the base; the rest is neutral. They are cut from few big flat-sided blocks and drawn with flat shading. The king is clearly bigger than the units.
5. The phone needs a new layout: a draggable A with B and X.

## Fallback

If 91 hexes read badly on a TV or matches drag, use about 61, with each match having either the river or the tunnel.

## Not goals

Building, workers, walls that stand up again, teams, more than four kings.

## Done when

- Bot matches: median 8–13 minutes, almost none over 18; each way to win happens in at least one match in ten; no castle position wins much more than its share.
- Four parties can be told apart, and the three kinds of unit, in a screenshot at TV size.
- Every event is seen; sound, README, manual, box and dev page are there.
- `npm run ready` passes.
- Not judged here: how it feels on a sofa and a real phone.

## Changed while building

- 91 hexes stay; at TV size they read well, so the smaller board is gone.
- The dragon's gold takes 20 s to win, not 30: with 30, bots almost never won that way.
- Figures carry household things, no weapons.
- All water is one river, crossed by two roads with bridges. One walks only on a bridge's planks.
- Standing on a place shows what it does.
- Hills are drawn twice as high as their models.
- What can be used has a thin line round it, cream or in its holder's colour, and plain ground is paler.
