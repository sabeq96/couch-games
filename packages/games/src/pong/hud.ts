import { HUD_STYLE } from "../hudKit.ts";
import { SMASH_COLORS } from "./render.ts";
import type { MatchEvent, PongMatch, Side } from "./rules.ts";
import { WIN_SCORE } from "./rules.ts";

const BANNER_TIME = 1.2; // s
const CALL_TIME = 0.7; // s the smash call stays
const CALLS = ["", "SMASH", "PERFECT!"];

// Wooden cards in a row at the top centre, one over each player's half.
const STYLE = `${HUD_STYLE}
.pong-split { position: absolute; top: 0; bottom: 0; left: 50%; width: calc(1 * var(--u)); transform: translateX(-50%);
  background: var(--wood); }
.pong-cards { position: absolute; top: calc(1.4 * var(--u)); left: 50%; transform: translateX(-50%); display: flex;
  justify-content: center; gap: calc(3 * var(--u)); width: calc(100% - 184px); }
.pong-card { flex: 0 1 calc(34 * var(--u)); min-width: 0; padding: calc(1 * var(--u)) calc(1.4 * var(--u)); }
.pong-top { display: flex; align-items: center; gap: calc(1 * var(--u)); }
.pong-name { flex: 1; min-width: 0; font-size: calc(3.2 * var(--u)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pong-score { font-size: calc(6 * var(--u)); line-height: 1; font-weight: 900; font-variant-numeric: tabular-nums; }
.pong-pips { display: flex; gap: calc(0.7 * var(--u)); margin-top: calc(0.7 * var(--u)); }
.pong-pip { flex: 1; height: calc(1.9 * var(--u)); border-radius: 9em; background: #1d110b; }
.pong-pip.won { background: var(--color); }
.pong-card.bump { animation: pong-bump 0.5s ease-out; }
@keyframes pong-bump { 0% { transform: scale(1.18); } 60% { transform: scale(0.97); } 100% { transform: scale(1); } }
.pong-call { position: absolute; bottom: calc(11 * var(--u)); width: 50%; text-align: center; opacity: 0;
  font-size: calc(7 * var(--u)); }
.pong-banner { position: absolute; left: 0; right: 0; top: 44%; text-align: center; opacity: 0;
  font-size: calc(9 * var(--u)); }
`;

export interface PongHud {
  update(events: Array<MatchEvent>, dt: number): void;
  dispose(): void;
}

function div(parent: HTMLElement, className: string, text = ""): HTMLElement {
  const el = document.createElement("div");
  el.className = className;
  el.textContent = text;
  parent.append(el);
  return el;
}

// Drawn as HTML over the 3D views: a card per player, the smash call in the hitter's half and
// the winner in the middle.
export function createPongHud(
  container: HTMLElement,
  match: PongMatch,
  players: Record<Side, { name: string; color: string }>,
): PongHud {
  const root = div(container, "toy-hud pong-hud");
  const style = document.createElement("style");
  style.textContent = STYLE;
  root.append(style);
  div(root, "pong-split");

  const row = div(root, "pong-cards");
  const makeCard = (side: Side) => {
    const card = div(row, "toy-panel pong-card");
    card.style.setProperty("--color", players[side].color);
    const top = div(card, "pong-top");
    div(top, "pong-name", players[side].name);
    const score = div(top, "pong-score");
    const pips = div(card, "pong-pips");
    return { card, score, pips: Array.from({ length: WIN_SCORE }, () => div(pips, "pong-pip")) };
  };
  const cards = { left: makeCard("left"), right: makeCard("right") };

  // In left, right order, as the views are.
  const calls = (["0", "50%"] as const).map((left) => {
    const el = div(root, "toy-big pong-call");
    el.style.left = left;
    return { el, left: 0 };
  });
  const banner = div(root, "toy-big pong-banner");

  let bannerLeft = 0;
  const shown = { left: -1, right: -1 };

  return {
    update(events, dt) {
      for (const side of ["left", "right"] as const) {
        const points = match.score[side];
        if (shown[side] !== points) {
          const { card, score, pips } = cards[side];
          score.textContent = String(points);
          pips.forEach((pip, i) => pip.classList.toggle("won", i < points));
          if (shown[side] >= 0) {
            card.classList.remove("bump");
            void card.offsetWidth; // restart the animation
            card.classList.add("bump");
          }
          shown[side] = points;
        }
      }

      for (const event of events) {
        if (event.type === "hit" && event.smash) {
          const call = calls[event.side === "left" ? 0 : 1];
          call.el.textContent = CALLS[event.smash];
          call.el.style.color = SMASH_COLORS[event.smash];
          call.left = CALL_TIME;
        }
        const winner = event.type === "point" ? match.winner : null;
        if (winner) {
          banner.textContent = `${players[winner].name} wins!`;
          banner.style.color = players[winner].color;
          bannerLeft = BANNER_TIME;
        }
      }

      for (const call of calls) {
        call.left = Math.max(0, call.left - dt);
        call.el.style.opacity = String(Math.min(1, call.left / 0.3));
      }
      bannerLeft = Math.max(0, bannerLeft - dt);
      banner.style.opacity = String(Math.min(1, bannerLeft / 0.3)); // fade out over the last 0.3 s
    },
    dispose() {
      root.remove();
    },
  };
}
