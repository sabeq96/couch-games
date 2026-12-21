# Pong: split view, spin and smash

## Intent

Make Pong steering obvious and rallies more lively. Today tilting the phone left/right moves the paddle up/down on screen.

## Approaches

Camera:

- **Split screen, each player behind their own paddle (picked).** Tilt right moves your paddle right. Each view is half the screen.
- One shared view from one end: fixes steering for one player only.

Paddle:

- Spin only: no phone changes, less to do in a rally.
- **Spin and smash (picked).** Spin adds skill without buttons; smash adds timing.
- Also considered: dash, moving forward/back. Left out.

## Design

**View.** Two side-by-side halves. Left half is the first player, right half the second. Each camera sits behind that player's paddle and looks down the court. Each half shows both names and the score with "you" first, and its own banners. Point flash and camera shake show in both.

**Steering.** Tilt right moves your paddle right in your own view. The second player's tilt is mirrored in the rules to do this.

**Spin.** A paddle that is moving when it hits curves the ball in the direction of the movement. Faster paddle, stronger curve, up to a cap. A still paddle gives no curve. The next paddle hit replaces the spin. A wall bounce mirrors the curve and weakens it. The curve never turns the ball so sideways that it stops travelling toward a player. The existing rule (hit position sets the angle) stays.

**Smash.** A big Smash area on the phone, under the tilt bar. A tap arms the paddle for 0.25 s. Three levels: no smash (1×), smash for a hit while armed (1.35×, silver), perfect smash for contact within 0.1 s of the tap (1.7×, gold). The speed lasts until the next paddle hit. After a tap, another can't be made for 1 s. The armed paddle shows the level a hit would get now; a smash also colours the ball, trail and sparks, shakes the camera more and calls "SMASH" or "PERFECT!" in the hitter's half.

**Power-ups.** Removed completely: speed, big and small paddle, multiball and shield, with their drawing, badges, rules and tests. Events left: hit (now says whether it was a smash) and point.

**Unchanged.** First to 5, serve delay, ball speeding up during a rally, the neon look and the softened glow.

## Non-goals

- No changes to Kart, the launcher or the message protocol (the tap is ordinary input data).
- No dash, forward/back movement or more than two players.
- No sound or phone vibration.

## Constraints

- Rules stay pure TypeScript with unit tests; rendering only reads them.
- Phones stay usable without looking: the tap area is large.
- `FEATURES.md`, `GLOSSARY.md` and `ARCHITECTURE.md` are updated to match.

## Left to the builder

Camera height and field of view, spin strength and cap, how the two views are rendered, and the HUD layout inside each half. The numbers above (0.25 s, 1.5×, 1 s) are starting values to tune by playing.
