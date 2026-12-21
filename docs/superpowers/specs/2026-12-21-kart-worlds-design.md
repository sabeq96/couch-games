# Kart worlds — design

## Intent

More chaos and less sameness: bombs that really throw a kart, and races that look different each time.

## Decided with the user

- **Hills are looks only.** Rules stay on the 2D plane; speeds and jumps are unchanged.
- **Item odds are even.** Every mystery box gives each of the five items with the same chance, whatever the place. (Playtest: the leader kept rolling bombs; the old table gave the front 35 % bomb.)
- **Bomb:** throws the kart ~5 m with a hop, a tumble and a blast; it keeps a quarter of its speed. A shield still blocks it; it can knock a kart into a hole. Kart and fence bumps are unchanged.
- **Settings**, one at random per race on the same track: meadow (stone circle, village), desert (cacti, mesas, pyramids, obelisk), snow (snowy pines, cabins, snowmen, ice monument), city (tower blocks with lit windows, parks, statue, fountain).
- **Weather**, random: clear, overcast or wet, under drifting clouds. Wet is rain on a darker, shinier road, or snowfall in snow. Never wet in the desert. No effect on grip.
- **Road:** four smooth hills up to 6 m, clear of the jumps and the start line. Everything on the road follows them.
- Day and night apply to every setting.

## Non-goals

More tracks, setting selection, weather or slope physics, sound.

## Approaches

- **Height as a function of the lap position, drawn only (chosen).** Rules untouched; ground, fences, karts and camera read one function.
- **Full 3D track in the rules.** Needed only if slopes changed driving. Rejected with "looks only".
- **Clouds and rain as shaders (chosen)** over meshes or CPU particles: one draw call each per view, so four views stay cheap.

## Builder's calls

- A thrown kart ignores its controls for the 0.7 s of the hop.
- With even odds the leader can get a rocket; it flies straight ahead, as before when there is no target.
- Clouds and rain are left out of the 3-player overview, where they would hide the track.

## Added during the build (user's request)

- **Catch-up speed:** the leader keeps today's top speed; each place further back gets 4 % more on the road (my number), so 4th gets 12 %. Grass and the speed item keep their own limits.
- **Free view:** a development-only page (`?kart-preview`) flies a camera around the track without players.
- **Surfaces:** road, ground, ramp and cliffs are drawn by shaders patched into three's standard material (`surface.ts`), so lights, shadows and fog keep working. No image files.
- **One spectacular jump** replaces the two small ones: a 3.5 m curved ramp and a 24 m gorge on the back straight. Clearing it still needs about 70 % of top speed; at top speed the flight is about 2 s and 48 m.
