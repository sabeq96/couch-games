# Pong Split View, Spin and Smash Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Split-screen Pong with intuitive steering, spin and smash, and no power-ups.

**Architecture:** `rules.ts` stays the pure source of truth and gains mirrored tilt, spin and smash. `render.ts` draws one scene twice, once per player's camera, through one composer into scissored halves. `hud.ts` has one pane per half.

**Spec:** `docs/superpowers/specs/2026-12-21-pong-split-spin-smash-design.md`

## Global Constraints

- Rules stay pure TypeScript with unit tests.
- Smash: armed 0.25 s, ball 1.5× until the next paddle hit, 1 s between taps.
- No changes to Kart, launcher or message protocol. No commits unless asked.

## Review Focus

- Mashing the Smash button: only one tap per second counts.
- Tap while waiting for the serve: expires unused.
- Strong spin: the ball still travels toward a player.
- Fastest smashed ball at 30 fps: no tunnelling through the paddle.
- Paddle held against the wall: no spin from tilt it can't follow.

### Task 1: Rules

**Files:** `packages/games/src/pong/rules.ts`, `rules.test.ts`; delete `powerups.ts`.

**Produces:** `SMASH = { window: 0.25, cooldown: 1, factor: 1.5 }`; `SPIN = { perSpeed: 0.8, max: 600, still: 60, wallKeep: 0.5, maxAngle: 60° }`; `Ball = { x, y, vx, vy, hitter, curve, smashed }`; hit event `{ type, side, x, y, smash }`; `PongMatch.setTilt(side, tilt)` (right side mirrored), `smash(side)`, `armed(side): boolean`, `paddleVy`.

- [ ] Tests for each Review Focus line, mirrored tilt, spin direction, wall mirroring, smash speed and expiry; run, see them fail.
- [ ] Implement; `vp test` passes.

### Task 2: Phone Smash button

**Files:** `packages/games/src/types.ts` (`SmashInput { button: "smash" }`), `index.ts`, `apps/gamepad/src/session.ts`, `apps/gamepad/src/layouts/TiltLayout.vue`, `packages/games/src/pong/index.ts`.

- [ ] Large tap area under the tilt bar; pong calls `match.smash(side)`.

### Task 3: Split view and HUD

**Files:** `pong/render.ts`, `pong/hud.ts`, `pong/arena.ts`.

- [ ] Two cameras behind the paddles, halves side by side; armed outline; stronger smash effects; power-up drawing removed.
- [ ] HUD pane per half with "you : opponent" score and names; banners and flash in both.

### Task 4: Docs and verification

- [ ] `FEATURES.md`, `GLOSSARY.md`, `ARCHITECTURE.md`; version 0.7.0 with `npm version`.
- [ ] `npm run ready`; run Pong in the browser.
