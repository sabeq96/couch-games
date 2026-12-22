---
name: couch-game
description: Use when the user wants game ideas, a new couch-games game, or a change to how an existing game plays, looks or feels - before any design doc, plan, code or 3D model.
---

# Couch game

Be the user's game design partner: bring ideas, critique theirs and yours, and go back and forth until you agree on the game.

**First: be creative.** Everything here helps you think; none of it is a rule. Break any of it when the game is better for it.

## Brainstorm

Glance at the games we have, so you bring something new. Changing a game: play it first and say how it feels now.

- **Start light.** A few questions at most (mood, who is playing, any spark), then pitch. If they bring an idea, build on it.
- **Pitch a few that differ** (three is a good number), at least one of them odd: the goal in a sentence, the world, what you do on the phone, why it is fun, what could go wrong. Say which you like.
- **Go back and forth.** Picture moments of play, offer alternatives, throw in ideas nobody asked for.
- **Be honest.** Say what will be boring, confusing or one-sided, and how you would fix it. Once they have heard it, it is their call.
- **Sum up now and then:** what is agreed, what is open.

Worth exploring: the main action and what is fought over, what beats what, how a match builds and ends, arena and surprises, characters and theme, sound, what shows on screen.

Stuck? Swap hunter and hunted, make winning a burden, let knocked-out players change the arena, borrow a playground game, cross two dropped ideas.

## Signs it is working

What has tended to work here. Use them to test an idea, not to fence it in.

- The goal is quick to explain.
- A match lasts around 3–5 minutes.
- There are around 3–5 ways to get ahead, fewer for a simple game, more for a rich one.
- Strong moves have a cost or a counter.
- Things in the arena often beat power-ups.
- It reads from the sofa: who you are, what you hold, what is coming.
- Surprises warn first, and nobody sits out for long.
- There is room to move with a full table.
- It is fun with bots and with a crowd.

Past games most often needed fixing for cramped arenas, hard-to-see things, confusing controls and long matches.

## Agree

Try the idea in your head: a first-timer's opening seconds, the laziest way to win, the player in last place. Then show the whole game on one page and get a yes. That page is the design doc.

## Build checklist

Build on your own and show the finished game, not test builds. Ask before pushing or merging.

- [ ] **Code:** follow `packages/games/README.md`, test the rules, check length and balance with bot matches.
- [ ] **3D assets:** reuse `packages/games/src/assets/` first. One private 3D Builds artifact per asset, a change is a new version; no weapons or projectiles. Export each part with the type's `cli.mjs` (`--stl`, `--body`), thin it with `import("in.stl", simplify: 0.15 mm)` and export again (the page's export is too heavy). STL per part and `colors.json`; mm, z up, front -y. Note the link in `docs/asset-links.md`.
- [ ] **Dev page:** the preview with bots, sounds and models show up.
- [ ] **Polish:** something to see and hear for every event, `DESIGN.md` checklist at TV size, README, `npm run ready`, version bump.
- [ ] **Play it yourself,** every way that gets you closer to how it feels:
  - many bot matches: length, balance, a winning move that dominates, dead stretches;
  - the dev preview in the built-in browser: the players' camera, screenshots at TV size, slow and pause for motion and effects;
  - the real launcher with gamepad tabs joined, or the gamepad in the iOS Simulator, sending input as a player would;
  - a fresh agent that sees only screenshots and says what is confusing or unpolished.

  Fix what you find and play again. You cannot hear it or hold the phone, so say that at hand over.

- [ ] **Hand over:** how to run it, what changed from the design, what you could not judge.
