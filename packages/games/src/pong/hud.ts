import { SMASH_COLORS } from "./render.ts";
import type { MatchEvent, PongMatch, Side } from "./rules.ts";

const BANNER_TIME = 1.2; // s
const CALL_TIME = 0.7; // s the smash call stays
const CALLS = ["", "SMASH", "PERFECT!"];
const FLASH = { opacity: 0.35, duration: 0.4 }; // point tint, s

const STYLE = `
.pong-hud { position: absolute; inset: 0; pointer-events: none; overflow: hidden; color: #fff;
  font-family: system-ui, sans-serif; font-weight: 800; display: grid; grid-template-columns: 1fr 1fr; }
.pong-hud-flash { position: absolute; inset: 0; opacity: 0; }
.pong-hud-pane { position: relative; }
.pong-hud-pane + .pong-hud-pane { border-left: 2px solid rgba(255,255,255,0.2); }
.pong-hud-top { position: absolute; top: 2vh; left: 0; right: 0; display: grid;
  grid-template-columns: 1fr auto 1fr; align-items: center; column-gap: 1.2vw; }
.pong-hud-score { font-size: 9vh; line-height: 1; font-weight: 900; font-variant-numeric: tabular-nums;
  letter-spacing: 0.04em; display: flex; gap: 0.35em; }
.pong-hud-score span { display: inline-block; text-shadow: 0 0 0.12em currentColor, 0 0 0.45em currentColor; }
.pong-hud-score .sep { color: rgba(255,255,255,0.35); text-shadow: none; }
.pong-hud-score .bump { animation: pong-bump 0.5s ease-out; }
@keyframes pong-bump { 0% { transform: scale(1.6); } 100% { transform: scale(1); } }
.pong-hud-name { font-size: 3vh; letter-spacing: 0.08em; text-transform: uppercase;
  text-shadow: 0 0 0.3em currentColor; }
.pong-hud-name:first-child { text-align: right; }
.pong-hud-call { position: absolute; bottom: 14vh; left: 0; right: 0; text-align: center; opacity: 0;
  font-size: 5vh; font-style: italic; letter-spacing: 0.08em; text-shadow: 0 0 0.5em currentColor; }
.pong-hud-banner { position: absolute; top: 14vh; left: 0; right: 0; text-align: center;
  font-size: 4.2vh; font-style: italic; letter-spacing: 0.06em; text-shadow: 0 0 0.4em currentColor; }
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

// Drawn as HTML over the 3D views: one pane per half with that player's score first, and banners.
export function createPongHud(
  container: HTMLElement,
  match: PongMatch,
  players: Record<Side, { name: string; color: string }>,
): PongHud {
  const root = div(container, "pong-hud");
  const style = document.createElement("style");
  style.textContent = STYLE;
  root.append(style);

  const makePane = (own: Side, other: Side) => {
    const pane = div(root, "pong-hud-pane");
    const top = div(pane, "pong-hud-top");
    const name = (side: Side) => {
      div(top, "pong-hud-name", players[side].name).style.color = players[side].color;
    };
    name(own);
    const score = div(top, "pong-hud-score");
    name(other);
    const digits = { left: document.createElement("span"), right: document.createElement("span") };
    digits.left.style.color = players.left.color;
    digits.right.style.color = players.right.color;
    const sep = document.createElement("span");
    sep.className = "sep";
    sep.textContent = ":";
    score.append(digits[own], sep, digits[other]);
    return {
      digits,
      banner: div(pane, "pong-hud-banner"),
      call: div(pane, "pong-hud-call"),
      callLeft: 0,
    };
  };
  const panes = [makePane("left", "right"), makePane("right", "left")];
  const flash = div(root, "pong-hud-flash");

  let bannerLeft = 0;
  let flashLeft = 0;
  const shown = { left: -1, right: -1 };

  const showBanner = (text: string, color: string) => {
    for (const { banner } of panes) {
      banner.textContent = text;
      banner.style.color = color;
    }
    bannerLeft = BANNER_TIME;
  };

  return {
    update(events, dt) {
      for (const side of ["left", "right"] as const) {
        if (shown[side] !== match.score[side]) {
          shown[side] = match.score[side];
          for (const { digits } of panes) {
            const digit = digits[side];
            digit.textContent = String(match.score[side]);
            digit.classList.remove("bump");
            void digit.offsetWidth; // restart the animation
            digit.classList.add("bump");
          }
        }
      }

      for (const event of events) {
        // The smash call shows in the hitter's own half; panes are in left, right order.
        if (event.type === "hit" && event.smash) {
          const pane = panes[event.side === "left" ? 0 : 1];
          pane.call.textContent = CALLS[event.smash];
          pane.call.style.color = SMASH_COLORS[event.smash];
          pane.callLeft = CALL_TIME;
        }
        if (event.type === "point") {
          flash.style.background = players[event.side].color;
          flashLeft = FLASH.duration;
          const winner = match.winner;
          if (winner) {
            showBanner(`${players[winner].name} WINS!`, players[winner].color);
          }
        }
      }

      for (const pane of panes) {
        pane.callLeft = Math.max(0, pane.callLeft - dt);
        pane.call.style.opacity = String(Math.min(1, pane.callLeft / 0.3));
      }
      flashLeft = Math.max(0, flashLeft - dt);
      flash.style.opacity = String(FLASH.opacity * (flashLeft / FLASH.duration));
      bannerLeft = Math.max(0, bannerLeft - dt);
      const opacity = String(Math.min(1, bannerLeft / 0.3)); // fade out over the last 0.3 s
      for (const { banner } of panes) {
        banner.style.opacity = opacity;
      }
    },
    dispose() {
      root.remove();
    },
  };
}
