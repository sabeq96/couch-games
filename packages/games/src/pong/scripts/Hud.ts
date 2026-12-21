import { Script } from "@couch/engine";
import { couch } from "../../couch/index.ts";
import { KIND_STYLE, sideColor } from "../look.ts";
import { KINDS, POWERUP } from "../powerups.ts";
import { isMatchEvent } from "../rules.ts";
import type { Side } from "../rules.ts";
import { Match } from "./Match.ts";

const BANNER_TIME = 1.2; // s
const FLASH = { opacity: 0.35, duration: 0.4 }; // point tint, s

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

function div(parent: HTMLElement, className: string, text = ""): HTMLElement {
  const el = document.createElement("div");
  el.className = className;
  el.textContent = text;
  parent.append(el);
  return el;
}

interface View {
  root: HTMLElement;
  flash: HTMLElement;
  banner: HTMLElement;
  digits: Record<Side, HTMLElement>;
  badges: Record<Side, HTMLElement>;
}

/**
 * Score, names, active power-ups and banners, drawn as HTML over the 3D court. Play only, and only
 * with a page (`world.container`) to draw on.
 */
export class Hud extends Script {
  #view: View | undefined;
  #bannerLeft = 0;
  #flashLeft = 0;
  #shown: Record<Side, number> = { left: -1, right: -1 };
  #badgeKeys: Record<Side, string> = { left: "", right: "" };

  ready() {
    const { container } = this.world;
    if (container === undefined) {
      return;
    }
    const root = div(container, "pong-hud");
    const style = document.createElement("style");
    style.textContent = STYLE;
    root.append(style);
    const flash = div(root, "pong-hud-flash");
    const top = div(root, "pong-hud-top");

    const makeSide = (side: Side) => {
      const box = div(top, `pong-hud-side ${side}`);
      const player = this.#player(side);
      const name = div(box, "pong-hud-name", player.name);
      name.style.color = player.color;
      return { box, badges: div(box, "pong-hud-badges") };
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
    digits.left.style.color = this.#player("left").color;
    digits.right.style.color = this.#player("right").color;
    score.append(digits.left, sep, digits.right);
    const banner = div(root, "pong-hud-banner");
    this.#view = {
      root,
      flash,
      banner,
      digits,
      badges: { left: left.badges, right: right.badges },
    };
  }

  update(dt: number) {
    const view = this.#view;
    if (view === undefined) {
      return;
    }
    const match = this.world.first(Match);
    for (const side of ["left", "right"] as const) {
      if (this.#shown[side] !== match.score[side]) {
        this.#shown[side] = match.score[side];
        const digit = view.digits[side];
        digit.textContent = String(match.score[side]);
        digit.classList.remove("bump");
        void digit.offsetWidth; // restart the animation
        digit.classList.add("bump");
      }
      this.#renderBadges(side, match, view.badges[side]);
    }

    for (const event of this.world.events().filter(isMatchEvent)) {
      if (event.type === "pickup") {
        const player = this.#player(event.side);
        this.#showBanner(view, `${KIND_STYLE[event.kind].label} → ${player.name}`, player.color);
      } else if (event.type === "point") {
        view.flash.style.background = this.#player(event.side).color;
        this.#flashLeft = FLASH.duration;
        const winner = match.winner;
        if (winner) {
          const player = this.#player(winner);
          this.#showBanner(view, `${player.name} WINS!`, player.color);
        }
      }
    }

    this.#flashLeft = Math.max(0, this.#flashLeft - dt);
    view.flash.style.opacity = String(FLASH.opacity * (this.#flashLeft / FLASH.duration));
    this.#bannerLeft = Math.max(0, this.#bannerLeft - dt);
    view.banner.style.opacity = String(Math.min(1, this.#bannerLeft / 0.3)); // fade out over the last 0.3 s
  }

  destroy() {
    this.#view?.root.remove();
  }

  #player(side: Side) {
    const player = couch(this.world).players[side === "left" ? 0 : 1];
    return { name: player?.name ?? "", color: sideColor(this.world, side) };
  }

  #showBanner(view: View, text: string, color: string): void {
    view.banner.textContent = text;
    view.banner.style.color = color;
    this.#bannerLeft = BANNER_TIME;
  }

  // One badge per active effect: the kind's symbol, then a dot per hit, lit while unused.
  #renderBadges(side: Side, match: Match, badges: HTMLElement): void {
    const effects = match.effects[side];
    const key = KINDS.map((k) => `${k}${effects[k] ?? ""}`).join();
    if (key === this.#badgeKeys[side]) {
      return;
    }
    this.#badgeKeys[side] = key;
    badges.replaceChildren();
    const { color } = this.#player(side);
    for (const kind of KINDS) {
      const left = effects[kind];
      if (left === undefined) {
        continue;
      }
      const badge = div(badges, "pong-hud-badge", KIND_STYLE[kind].symbol);
      for (let i = 0; i < POWERUP.hits; i++) {
        const dot = div(badge, "pong-hud-dot");
        if (i < left) {
          dot.style.background = color;
          dot.style.boxShadow = `0 0 0.4em ${color}`;
        }
      }
    }
  }
}
