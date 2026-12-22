import { PALETTE } from "@couch/theme";
import { HUD_STYLE } from "../hudKit.ts";
import { CARDS } from "./camera.ts";
import type { SumoEvent, SumoMatch } from "./match.ts";
import { SUMO } from "./sumo.ts";

const WINNER_AFTER = 0.7; // s: first the end, then the name

// The cards must stay within the height the camera leaves free for them.
const STYLE = `${HUD_STYLE}
.sumo-cards { position: absolute; top: calc(1 * var(--u)); left: 50%; transform: translateX(-50%); display: flex;
  justify-content: center; gap: calc(1 * var(--u)); width: calc(100% - 184px); }
.sumo-card { flex: 0 1 calc(25 * var(--u)); min-width: 0; height: calc(${(100 * CARDS - 1.6).toFixed(1)} * var(--u));
  padding: 0 calc(0.9 * var(--u)); display: flex; flex-direction: column; justify-content: center; text-align: center; }
.sumo-card > * { transition: opacity 0.35s; }
.sumo-card.out > * { opacity: 0.45; }
.sumo-clock { position: absolute; right: calc(2.2 * var(--u)); bottom: calc(2.4 * var(--u)); font-size: calc(5 * var(--u));
  padding: calc(0.4 * var(--u)) calc(1.6 * var(--u)); font-variant-numeric: tabular-nums; }
.sumo-clock.late { color: var(--gold); }
.sumo-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sumo-card .sumo-name { font-size: calc(2.9 * var(--u)); line-height: calc(3.4 * var(--u)); }
.sumo-points { font-size: calc(4.2 * var(--u)); line-height: calc(4.2 * var(--u)); color: var(--gold); }
.sumo-points.new { animation: sumo-pop 0.6s ease-out; }
@keyframes sumo-pop { 0% { transform: scale(3); } 60% { transform: scale(0.85); } 100% { transform: scale(1); } }

.sumo-middle { position: absolute; inset: 0; white-space: nowrap; }
.sumo-middle > * { position: absolute; left: 50%; translate: -50% -50%; }
.sumo-big { top: 24%; font-size: calc(7 * var(--u)); color: var(--color, var(--cream)); }
.sumo-big.show { animation: sumo-grow 0.3s cubic-bezier(0.3, 1.6, 0.5, 1); }
@keyframes sumo-grow { from { transform: scale(0.4); } }
.sumo-count { top: 48%; font-size: calc(17 * var(--u)); line-height: 0.9; }
`;

export interface SumoHud {
  /** `real` seconds, not match time. */
  update(events: Array<SumoEvent>, real: number): void;
  dispose(): void;
}

function div(parent: HTMLElement, className: string, text = ""): HTMLElement {
  const el = document.createElement("div");
  el.className = className;
  el.textContent = text;
  parent.append(el);
  return el;
}

/** Drawn as HTML over the 3D picture. `people` = ids that are not bots, `calm` = nothing swells. */
export function createHud(
  container: HTMLElement,
  match: SumoMatch,
  entrants: ReadonlyArray<{ id: string; name: string; color: string }>,
  calm: boolean,
): SumoHud {
  const root = div(container, "toy-hud sumo-hud");
  const style = document.createElement("style");
  style.textContent = STYLE;
  root.append(style);
  const who = new Map(entrants.map((e) => [e.id, e]));
  const nameOf = (id: string) => who.get(id)!.name;

  const cardRow = div(root, "sumo-cards");
  const cards = entrants.map((e) => {
    const el = div(cardRow, "toy-panel sumo-card");
    el.style.setProperty("--color", e.color);
    const name = div(el, "sumo-name", e.name);
    return { el, name, points: div(el, "sumo-points", "0"), shown: 0 };
  });

  const clock = div(root, "toy-panel sumo-clock");
  // The middle of the screen: the countdown and the winner.
  const middle = div(root, "sumo-middle");
  const big = div(middle, "toy-big sumo-big");
  const count = div(middle, "toy-big sumo-count");
  big.style.display = count.style.display = "none";

  // Sizes are read only when they may have changed, never in the middle of a frame.
  const measure = () => {
    // On a narrow screen a long name is written smaller rather than cut off.
    for (const { name } of cards) {
      name.style.fontSize = "";
      const fits = name.clientWidth / name.scrollWidth;
      if (fits < 1) {
        name.style.fontSize = `calc(${(3.15 * Math.max(0.6, fits)).toFixed(2)} * var(--u))`;
      }
    }
  };
  const observer = new ResizeObserver(measure);
  observer.observe(root);
  measure();

  /** Big in the middle: who won. */
  let shownBig = "";
  const shout = (text: string, color?: string) => {
    if (text === shownBig) {
      return;
    }
    shownBig = text;
    big.style.display = text === "" ? "none" : "";
    big.className = "toy-big sumo-big";
    big.textContent = text;
    big.style.setProperty("--color", color ?? PALETTE.cream);
    void big.offsetWidth; // restarts the animation
    big.classList.add("show");
  };

  let winner: string | null = null;
  const updateWinner = () => {
    const over = match.phase === "final" || match.phase === "over";
    if (!over) {
      shout("");
    } else if (sinceWin > WINNER_AFTER) {
      shout(
        winner ? `${nameOf(winner)} wins` : "A tie",
        winner ? who.get(winner)!.color : undefined,
      );
    }
  };

  let shownClock = "";
  const updateClock = () => {
    const left = Math.max(0, Math.ceil(SUMO.match.time - match.time));
    const text = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
    if (text !== shownClock) {
      shownClock = text;
      clock.textContent = text;
      clock.classList.toggle("late", left <= 30);
    }
  };

  let sinceWin = 0;
  let sinceFight = Infinity;
  let shownCount = "";
  const updateCount = () => {
    let text = "";
    let size = 1;
    let opacity = 1;
    if (match.phase === "countdown") {
      const left = SUMO.countdown - match.phaseTime;
      text = String(Math.max(1, Math.ceil(left)));
      // Each number lands a little too big.
      const t = Math.min(1, (1 - (left % 1 || 1)) / 0.18);
      size = 1 + 0.35 * (1 - t) ** 2;
    } else if (sinceFight < 0.7) {
      text = "Go!";
      const t = sinceFight / 0.7;
      size = 1 + 0.5 * t ** 2;
      opacity = Math.min(1, (1 - t) * 2);
    }
    if (text !== shownCount) {
      shownCount = text;
      count.textContent = text;
      count.style.display = text === "" ? "none" : "";
    }
    if (text !== "") {
      count.style.transform = calm ? "" : `scale(${size.toFixed(3)})`;
      count.style.opacity = opacity.toFixed(3);
    }
  };

  return {
    update(events, real) {
      sinceWin += real;
      sinceFight += real;
      for (const e of events) {
        if (e.type === "win") {
          sinceWin = 0;
          winner = e.id;
        } else if (e.type === "fight") {
          sinceFight = 0;
        }
      }
      match.wrestlers.forEach((w, i) => {
        const card = cards[i];
        card.el.classList.toggle("out", w.mode === "out");
        const points = match.points.get(w.id)!;
        if (points !== card.shown) {
          card.shown = points;
          card.points.textContent = String(points);
          card.points.classList.remove("new");
          void card.points.offsetWidth; // restarts the animation
          card.points.classList.add("new");
        }
      });
      updateWinner();
      updateClock();
      updateCount();
    },

    dispose() {
      observer.disconnect();
      root.remove();
    },
  };
}
