# Design

How everything on the TV and the phones looks: **a cozy box of toys**. Clean-cut, saturated, sunny, chunky. Shared words: [glossary](GLOSSARY.md), boundaries: [architecture](ARCHITECTURE.md).

This is the target. What does not follow it yet is changed to follow it; new things follow it from the start. Numbers are starting points to tune by eye.

## Principles

1. **It is a toy.** Every world is toys in a home or its yard: a small stage with a visible edge, standing among things everybody knows. Never a realistic place, never a void.
2. **Cozy before cool.** Warm light, soft shapes, cheerful colours. No neon, no darkness for drama, no grit.
3. **Read it from the sofa.** What matters is bigger and brighter than what decorates. The players' things stand out most.
4. **Clean cuts.** One colour per part, flat faces with crisp edges, big simple patterns. No photographic texture or fine noise.

## Shape

- Chunky: clear bevels, thick parts, no needles or hairlines.
- Exaggerate what names the thing (a fat cork, a big sail, a huge tap); drop the rest.
- Faces and small jokes are welcome on scenery: eyes, cheeks, a rider on top.
- Few big flat-cut blocks with clear gaps between the parts. Models are drawn with flat faces; an edge that should look round needs enough sides.

## Colour

Saturated but warm: no pure black, no cold grey, and pure white only for foam and glints. Shadows are tinted, never grey.

| Role      | Colours                         | Used for                         |
| --------- | ------------------------------- | -------------------------------- |
| **Cream** | `#fdfaf2`, `#f4ead0`, `#fff3d6` | Edges, rims, cloth, text on dark |
| **Wood**  | `#d2a66b`, `#7a4a28`, `#3b2418` | Structures, panels, outlines     |
| **Gold**  | `#f2c230`, `#ffd66b`, `#d9a520` | Rewards, focus, brass            |
| **Brick** | `#a8432f`, `#e0803e`            | Accents, danger, warnings        |
| **Aqua**  | `#58bccb`, `#a5e6e4`, `#4a7fb0` | Water, sky, cool balance         |
| **Leaf**  | `#4f8a42`, `#80ad4a`, `#5f9c86` | Plants, ground                   |
| **Blush** | `#d9939b`                       | Soft props                       |

- **The ground is calm.** The surface the game is played on is lighter or quieter than what stands on it.
- **Player colours** (`colors.ts`) are the most saturated things on screen. They go on one large part of what the player controls (a sail, a body, a belt) and on their card. The palette above never imitates them for scenery next to players.

## Light and material

- One warm sun from above and a side (`#fff0d8`, about 2.6–3.2) and one strong sky fill (hemisphere, about 1.5). Shadows are short, soft and tinted.
- Neutral tone mapping, exposure 1.2. No bloom, no filmic crush, no heavy fog.
- Matte plastic and painted wood: roughness about 0.65, no metalness. Water, soap and glaze may go down to 0.2.
- **Night** is a nightlight, not darkness: the same colours, bluer, with warm lamps. Everything in play stays as readable as by day.

## Surfaces and shaders

- A surface is its flat colour plus at most one drawn pattern: ripples, tiles, planks, stripes. The pattern is soft, large and low in contrast.
- Edges get a clear band, like the foam round a shore.
- Motion is slow and rounded: drifting, bobbing, wobbling.
- Effects are puffy solid shapes or flat soft discs and rays. A glow is painted as a disc or a beam, not made by post-processing.
- A model is bright on top, darker on its sides and darkest in its corners, so that no part looks flat (`corners.ts`, for every model).
- Where usable things and scenery are hard to tell apart, the usable ones get a thin line in cream or their owner's colour, and the scenery is drawn paler and softer.
- Warnings grow and fill up in place before something happens.

## Camera

- Looks down at about 60° with a narrow lens (fov about 32), so the stage reads like a tabletop. Games seen from behind a player keep the same light, colours and lens feel.
- The whole stage and its edge are in the picture, with room above for the cards.
- Moves only for a reason; shaking is small and short, and off with reduced motion.

## Interface

One look for the launcher, the phones and what games draw over their picture.

### Tokens

| Token     | Value                                                             |
| --------- | ----------------------------------------------------------------- |
| Panel     | wood `#3b2418`, text cream `#fff3d6`                              |
| Highlight | gold `#f2c230`                                                    |
| A / B     | gold / brick, the same on the phone and on the TV                 |
| Page      | a calm deep teal or a cream, never black                          |
| Font      | one rounded, heavy font, bundled so every screen shows the same   |
| Corners   | large: about 1.4 units on cards, pill-shaped bars                 |
| Depth     | a hard shadow straight down (`0 0.6u 0`), like a block on a table |
| Borders   | thick (0.5 units) when they carry a colour                        |
| Unit      | `u = min(1vh, 0.62vw)`, so TV screens scale together              |

### Layout

- **Cards in a row at the top centre**, one per player: name, then what they hold, then their bar or points. Border or fill in the player's colour.
- **The top right is the launcher's**: keep 92 px clear on each side of the row for Quit.
- **The middle is for moments**: countdown, calls, the winner. Big, outlined in wood, gone quickly.
- **How to play** is on the menu, beside the game being picked. Games draw none over their picture.
- Split screen: each view carries its own card at its top left; shared cards stay top centre.
- Menus are few large things with room round them; the picked one stands out from the row with a gold ring.
- Keys are chunky: a darker edge below that shrinks when pushed.

### Motion

Things pop in with a small overshoot and pulse when they need attention. Under `prefers-reduced-motion` nothing pulses or shakes.

## Sound and words

Short friendly words ("Go!", "Play again"). Sound is described in each game; it should sound like the same toy box.

## Checklist for a new thing

1. Could it be a toy?
2. Is it readable from three metres away?
3. Are its colours from the table, apart from the players'?
4. Matte, chunky, cleanly cut, no bloom?
5. Is its interface made of the tokens and placed by the layout?
