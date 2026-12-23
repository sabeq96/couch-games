---
name: asset-create
description: Use when creating or changing a 3D game asset or model (vehicle, building, tree, rock, animal, character, spaceship, prop), or when the user asks for low-poly art or a model artifact.
---

# Asset create

Low-poly, pastel, chunky toys with real detail. A model is one JavaScript file; `asset.mjs` (beside this file, needs only Node) checks it, draws it, and makes the artifact and game files. **Do not load the 3D Builds kernel, `partdown.md`, or write Partdown**: it is slower, costs far more and gives nothing here.

Never model weapons, or vehicles and figures that carry them: sci-fi craft are unarmed (haulers, explorers, shuttles).

## 1. Brief (no tools but one look-up)

Decide, in a few lines: name (`snake_case`), size in mm at the project's scale (**if it sets none, 100 mm = 1 m**, so a 4 m car is 400 mm), 4–8 colours, and **5–10 details that make it that thing** (a house: framed windows, door knob, chimney with bricks, roof tiles, path, mailbox, bush). Ask the user only if the subject itself is unclear.

Is it a change? Search your artifacts for the subject: `list_artifacts` with `query` (e.g. `fox`). A match for this asset → this is a **change**, never a second artifact; several possible matches → ask which.

1. One ToolSearch: `list_artifacts`, `read_file`, `publish_files` (claude-artifacts).
2. `read_file` with `paths: ["project/model.mjs.txt"]` (saves it to disk; copy it to `<scratchpad>/<name>/model.mjs`, don't retype). The same result gives the `version`.
3. Edit, check, look, then publish (step 5). No `list_files`: it returns hundreds of lines.

No `model.mjs.txt` (an older asset): write a new model and publish into that same artifact; here `list_files` is needed, to `remove` its old `project/` files. Never follow the `SKILL.md` or manual these tools point to.

## 2. Model

Write `<scratchpad>/<name>/model.mjs`. mm, z up, **front faces -y**, standing on z=0, centred on x and y.

```js
export const spec = { name: "mail_box", title: "Mail box", size: [50, 60, 110], budget: 1500 };
export const colors = { post: "#8a5a3b", body: "#f2c230", trim: "#d9534f" }; // one STL per colour
export default ({ box, cyl, ball, hull, prism, limb, lathe }) => ({
  post: [cyl(5, 80, { sides: 6 })],
  body: [box([40, 60, 34], { at: [0, 0, 95], bevel: 8 })],
  trim: [box([4, 3, 18], { at: [21, 8, 100] })],
});
```

`spec.size` is the whole bounding box [w, d, h], garden and all; the check allows ±15%. `budget` in triangles: prop 1500, animal or vehicle 3000, building 5000, scene 8000. A part's list may nest shape results to any depth, so push loops straight in.

Every shape takes `at: [x,y,z]`, `rot: [x,y,z]` (degrees, right-handed, about x then y then z, before `at`), `mirror: true` (also a copy across x=0: wheels, eyes, wings, legs).

| Shape                                                       | Origin                | Good for                                                                                          |
| ----------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------- |
| `box([w,d,h], {bevel, taper:[x,y]})` (12 tris, bevelled 44) | centre                | walls, cabins, frames                                                                             |
| `cyl(r, h, {sides, r2})`                                    | base centre, grows +z | trunks, wheels (`rot:[0,90,0]`), cones (`r2:0`)                                                   |
| `ball(r \| [rx,ry,rz], {detail:0\|1\|2, jitter, seed})`     | centre                | foliage, rocks, heads; `jitter:0.12` = facets, and grows past r                                   |
| `hull([[x,y,z],…])`                                         | points                | anything convex. A dent is filled in, so use one hull per convex section                          |
| `prism(outline, thickness, {plane})`                        | mid-thickness         | may be concave. `"xz"`: points [x,z], thick along y. `"yz"`: [y,z] along x. `"xy"`: [x,y] along z |
| `limb([[x,y,z],…], r \| [r,…], {sides})`                    | points                | legs, tails, necks, pipes, rails                                                                  |
| `lathe([[r,z],…], {sides, jag})`                            | axis z                | tree tiers, domes, engines, pots; `jag:0.1` = leaf edge                                           |

A wheel (`cyl` turned on its side) rests on a flat: put its centre at z = r·cos(180°/sides).

**Geometry rules** (the check enforces the first two):

- Pieces sink ≥1 mm into what holds them. Flush is not attached.
- Two colours never share a visible face: a detail stands ≥0.6 mm proud. A window is a frame proud of the wall, glass proud of the frame. In rows of tiles, bricks or planks, vary the offset.
- Nothing thinner than 2% of the longest side (1% in a scene); it vanishes in game.
- Every face is drawn flat, so every edge shows. Build from few big blocks with crisp cuts and clear gaps; what should look round needs 12 or more `sides`, or `detail: 2`.

**Look:** chunky, oversized features (big wheels, big head, thick frames). Warm pastels, no black (darkest about `#3a3f4a`), neighbours differ clearly in lightness. One main colour, one or two support, small bright accents. Detail in three sizes: the mass, then parts (doors, wheels), then trinkets (knob, lamp, grass tuft). Every side gets something, the back too.

**Recipes:**

- Animal: head and body from jittered balls; muzzle and ears from `hull` (a few points to a tip); eyes dark balls well proud, with a small white glint; tail a `limb`.
- Building: walls `box`, gable `prism`, roof two thin boxes turned with `rot`, then tile rows on them.
- Hollow things (boat, crate, cup): a floor and separate walls, never one hull.
- Scene: a flat `lathe` base (water or grass), a second on top for land, then props. Write a `ground(x, y)` height function if the land slopes, and place every prop with it.

## 3. Check until PASS

```bash
node <skill dir>/asset.mjs check <scratchpad>/<name>/model.mjs
```

Fix every `FAIL`. Read each `warn` and fix it unless you meant it. Don't open the picture before PASS.

## 4. Look, and judge honestly

Read `sheet.png`: big three-quarter view; right column right side, left side; bottom row front, back, top. Answer each with yes or fix:

1. Would a stranger name it from the front or side view alone?
2. Are all the brief's details visible, and does each small prop read as what it is?
3. Facets and light give shape: no big blank flat face, no smooth blob?
4. Chunky proportions, nothing spindly, floating-looking or swallowed?
5. Colours separate the parts and stay cheerful?
6. Front faces -y, and no side is bare?

Fix all the noes in one edit, check again, look again. **At most 3 looks.** A flaw first seen on the third: fix it, run the check, do not look again, and say so.

## 5. Publish

```bash
node <skill dir>/asset.mjs stage <scratchpad>/<name>/model.mjs <scratchpad>/<name>/out
```

The last line is the `files` list for `publish_files`; pass it as printed. Load the tools you need in one ToolSearch call.

- **New:** `create_from_type` (slug `8cb0ad20-41d2-4cbc-a6e0-5db7842d7614`, title = `spec.title`), once per asset. Then at once `publish_files` with `mode: "patch"` and `base_version` = the version it returned. **Do not follow the long manual it returns** (no kernel, `guide`, `list_files`, Try it, forks or safety check): these files are complete.
- **Change:** `publish_files` to the same slug with `mode: "patch"` and the `version` from step 1; put a removed colour's two files in `remove`.
- Creation limit reached: keep the `model.mjs`, say where it is.

## 6. Game files (only when a project uses them)

```bash
node <skill dir>/asset.mjs export <scratchpad>/<name>/model.mjs <assets folder>
```

Writes `<assets folder>/<name>/`: a binary STL per colour and `colors.json`; mm, z up, front -y. Put them where the project keeps its models and follow its own instructions for loading them.

Report per asset: link, triangles, what is weak.

**Cost:** the manual from `create_from_type` is the dearest step. Make assets in a cheap background agent (Sonnet), one asset each, so it never fills the main conversation.
