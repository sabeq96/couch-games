# Kart worlds Implementation Plan

**Goal:** Stronger bombs, even item odds, hills, four settings and weather for the kart race.

**Architecture:** Rules change only in `race.ts`/`kart.ts`/`items.ts`. Placement and random choice are pure modules with tests; Three.js modules draw them.

**Spec:** docs/superpowers/specs/2026-12-21-kart-worlds-design.md

## Files (packages/games/src/kart)

- `items.ts` — `rollItem(random): ItemKind`, uniform.
- `kart.ts`, `race.ts`, `pose.ts` — `Kart.hop`, `BLAST`; bomb hit; hop lift.
- `terrain.ts` — `HILLS`, `roadHeight(along)`, `roadSlope(along)`; `heightAt` follows the road and blends smoothly between nearby stretches.
- `conditions.ts` (new) — `pickConditions(random): { setting, time, weather }`.
- `decor.ts` (new, moved out of `track.ts`) — `decorFor(setting)`.
- `decorParts.ts` (new, moved out of `world.ts`) — shapes and parts of each object.
- `weather.ts` (new) — sky and precipitation shaders.
- `blast.ts` (new) — explosion effect.
- `world.ts`, `actors.ts`, `views.ts`, `index.ts` — use the above.

## Tasks

- [x] 1. Bomb and odds. Tests: a bombed kart moves 4–6 m and keeps 25 % speed; a shield leaves it unmoved; a bomb beside a hole can drop it in; each item is 1/5 of rolls.
- [x] 2. Hills. Tests: flat at the grid, ramps, holes and landings; road height matches the ground across the whole corridor; slope under 0.16; no cliffs between neighbouring stretches.
- [x] 3. Settings. Tests: every setting keeps scenery outside the fence, big pieces clear by their own radius, and has its landmarks.
- [x] 4. Weather. Test: all combinations appear except a wet desert.
- [x] 5. Check every setting in the browser at 2, 3 and 4 views, by day and night; update FEATURES, GLOSSARY.
