import type { PowerUpKind } from "./powerups.ts";
import { POWERUP } from "./powerups.ts";
import { KIND_STYLE } from "./render.ts";
import type { MatchEvent, PongMatch, Side } from "./rules.ts";

const BANNER_TIME = 1.2; // s
const FLASH = { opacity: 0.35, duration: 0.4 }; // point tint, s
const KINDS: Array<PowerUpKind> = ["speed", "big", "small", "multiball", "shield"];

const STYLE = `
.pong-hud { position: absolute; inset: 0; pointer-events: none; overflow: hidden; color: #fff;
  font-family: system-ui, sans-serif; font-weight: 800; }
.pong-hud-flash { position: absolute; inset: 0; opacity: 0; }
.pong-hud-top { position: absolute; top: 2vh; left: 0; right: 0; display: grid;
  grid-template-columns: 1fr auto 1fr; align-items: center; column-gap: 2.2vw; }
.pong-hud-score { font-size: 9vh; line-height: 1; font-weight: 900; font-variant-numeric: tabular-nums;
  letter-spacing: 0.04em; display: flex; gap: 0.35em; }
.pong-hud-score span { display: inline-block; text-shadow: 0 0 0.12em currentColor, 0 0 0.45em currentColor; }
.pong-hud-score .sep { color: rgba(255,255,255,0.35); text-shadow: none; }
.pong-hud-score .bump { animation: pong-bump 0.5s ease-out; }
@keyframes pong-bump { 0% { transform: scale(1.6); } 100% { transform: scale(1); } }
.pong-hud-side { display: flex; flex-direction: column; gap: 0.6vh; }
.pong-hud-side.left { align-items: flex-end; }
.pong-hud-side.right { align-items: flex-start; }
.pong-hud-name { font-size: 3vh; letter-spacing: 0.08em; text-transform: uppercase;
  text-shadow: 0 0 0.3em currentColor; }
.pong-hud-badges { display: flex; gap: 0.6vw; min-height: 3.2vh; }
.pong-hud-side.left .pong-hud-badges { flex-direction: row-reverse; }
.pong-hud-badge { display: flex; align-items: center; gap: 0.35em; font-size: 1.7vh; padding: 0.25em 0.6em;
  border-radius: 999px; border: 2px solid #fff; background: rgba(20,20,31,0.75);
  box-shadow: 0 0 0.6em rgba(255,255,255,0.45); }
.pong-hud-dot { width: 0.6em; height: 0.6em; border-radius: 50%; background: rgba(255,255,255,0.15); }
.pong-hud-banner { position: absolute; bottom: 4vh; left: 0; right: 0; text-align: center;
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

// Score, names, active power-ups and banners, drawn as HTML over the 3D court.
export function createPongHud(
  container: HTMLElement,
  match: PongMatch,
  players: Record<Side, { name: string; color: string }>,
): PongHud {
  const root = div(container, "pong-hud");
  const style = document.createElement("style");
  style.textContent = STYLE;
  root.append(style);
  const flash = div(root, "pong-hud-flash");
  const top = div(root, "pong-hud-top");

  const makeSide = (side: Side) => {
    const box = div(top, `pong-hud-side ${side}`);
    const name = div(box, "pong-hud-name", players[side].name);
    name.style.color = players[side].color;
    return { box, badges: div(box, "pong-hud-badges"), key: "" };
  };
  const left = makeSide("left");
  const score = div(top, "pong-hud-score");
  const right = makeSide("right");
  top.append(left.box, score, right.box); // grid order: left, score, right
  const digits = {
    left: document.createElement("span"),
    right: document.createElement("span"),
  };
  const sep = document.createElement("span");
  sep.className = "sep";
  sep.textContent = ":";
  digits.left.style.color = players.left.color;
  digits.right.style.color = players.right.color;
  score.append(digits.left, sep, digits.right);
  const banner = div(root, "pong-hud-banner");

  let bannerLeft = 0;
  let flashLeft = 0;
  const shown = { left: -1, right: -1 };

  const showBanner = (text: string, color: string) => {
    banner.textContent = text;
    banner.style.color = color;
    bannerLeft = BANNER_TIME;
  };

  // One badge per active effect: the kind's symbol, then a dot per hit, lit while unused.
  const renderBadges = (side: Side, view: { badges: HTMLElement; key: string }) => {
    const effects = match.effects[side];
    const key = KINDS.map((k) => `${k}${effects[k] ?? ""}`).join();
    if (key === view.key) {
      return;
    }
    view.key = key;
    view.badges.replaceChildren();
    for (const kind of KINDS) {
      const left = effects[kind];
      if (left === undefined) {
        continue;
      }
      const badge = div(view.badges, "pong-hud-badge", KIND_STYLE[kind].symbol);
      for (let i = 0; i < POWERUP.hits; i++) {
        const dot = div(badge, "pong-hud-dot");
        if (i < left) {
          dot.style.background = players[side].color;
          dot.style.boxShadow = `0 0 0.4em ${players[side].color}`;
        }
      }
    }
  };

  return {
    update(events, dt) {
      for (const side of ["left", "right"] as const) {
        if (shown[side] !== match.score[side]) {
          shown[side] = match.score[side];
          digits[side].textContent = String(match.score[side]);
          digits[side].classList.remove("bump");
          void digits[side].offsetWidth; // restart the animation
          digits[side].classList.add("bump");
        }
      }
      renderBadges("left", left);
      renderBadges("right", right);

      for (const event of events) {
        if (event.type === "pickup") {
          const player = players[event.side];
          showBanner(`${KIND_STYLE[event.kind].label} → ${player.name}`, player.color);
        } else if (event.type === "point") {
          flash.style.background = players[event.side].color;
          flashLeft = FLASH.duration;
          const winner = match.winner;
          if (winner) {
            showBanner(`${players[winner].name} WINS!`, players[winner].color);
          }
        }
      }

      flashLeft = Math.max(0, flashLeft - dt);
      flash.style.opacity = String(FLASH.opacity * (flashLeft / FLASH.duration));
      bannerLeft = Math.max(0, bannerLeft - dt);
      banner.style.opacity = String(Math.min(1, bannerLeft / 0.3)); // fade out over the last 0.3 s
    },
    dispose() {
      root.remove();
    },
  };
}
