# CLAUDE.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:

- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:

- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:

- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:

- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:

```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

## Domain docs

Docs come in three levels, each with its features ("As a user I want to ..."; every feature has one), architecture and glossary:

- **Repo:** `FEATURES.md`, `ARCHITECTURE.md`, `GLOSSARY.md` at the root. Only what more than one workspace shares; never names a game.
- **Workspace:** `README.md` in `apps/*` and `packages/*`.
- **Game:** `README.md` in `packages/games/src/<game>`.

Before working in a folder, read its README and the ones above it. Use their words for names, domains and modules.
When a change makes a doc wrong, update it in the same change, at the lowest level that owns the fact. Link to other levels, don't repeat them. The full rule is in `ARCHITECTURE.md`, "Where things are written".

## 5. Development rules

### Packages

1. When adding new library - always go to official site for Readme or Get started to see how it should be done
2. Never add modules into package manager by hand - always use cli to install them
3. When some module is meant to be bootstraped - use cli

### Architecture

1. Identify modular features and keep them isolated. Adding a feature shouldn't be a cross application refactor it should be encapsulated files/functions without spreading.