import { RINGS } from "./arena.ts";
import { CARDS } from "./camera.ts";
import type { SumoEvent, SumoMatch } from "./match.ts";
import { paceOf } from "./pace.ts";
import { SUMO } from "./sumo.ts";

const NEWS = { lines: 3, time: 3.2 }; // most at once, s each stays
const WINNER_AFTER = 0.7; // s: first the last fall, then the name
const CORE = RINGS[3];
const CRUMBLE_CALL = 3; // s
const RING_NAMES = ["Outer ring", "Next ring", "Next ring"];

// The rail above the cards takes 1.5 of the height the camera leaves free for them.
// Everything hangs like the split cloth curtains (noren) at a tournament: plain dyed cloth, ink,
// paper white. The big number on a card is its points: one for each round won.
const STYLE = `
.sumo-hud { --ink: #17131f; --indigo: #1d2447; --paper: #fff8e8; --red: #d5321f; --u: min(1vh, 0.75vw);
  position: absolute; inset: 0; pointer-events: none; overflow: hidden; color: var(--paper);
  font-family: "Arial Rounded MT Bold", ui-rounded, "Hiragino Maru Gothic ProN", "Nunito", system-ui, sans-serif;
  font-weight: 800; line-height: 1.1; }
.sumo-hud .cloth { background: var(--cloth); color: var(--on-cloth); }
.sumo-cards { position: absolute; top: 0; left: 50%; transform: translateX(-50%); display: flex;
  gap: calc(0.7 * var(--u)); padding: calc(1.5 * var(--u)) calc(1.4 * var(--u)) 0; max-width: calc(100% - 184px);
  box-sizing: border-box; }
.sumo-cards::before { content: ""; position: absolute; top: calc(0.7 * var(--u)); left: 0; right: 0;
  height: calc(1.1 * var(--u)); border-radius: 9em; background: #6b3f24; box-shadow: 0 0.2vh 0 #2f1a12; }
.sumo-card { position: relative; flex: 0 1 calc(25 * var(--u)); width: calc(25 * var(--u)); min-width: 0; box-sizing: border-box;
  height: calc(${(100 * CARDS - 1.5).toFixed(1)} * var(--u)); padding: calc(0.9 * var(--u)) calc(0.9 * var(--u)) 0; text-align: center;
  border-radius: 0 0 calc(0.7 * var(--u)) calc(0.7 * var(--u)); box-shadow: 0 calc(0.5 * var(--u)) 0 rgba(23,19,31,0.45);
  transform-origin: top; transition: background 0.35s; }
.sumo-card.out { background: color-mix(in srgb, var(--cloth) 30%, #3a3540);
  color: #e9e2ea; }
.sumo-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sumo-card .sumo-name { font-size: calc(3.2 * var(--u)); line-height: calc(3.6 * var(--u)); }
.sumo-points { font-size: calc(4.6 * var(--u)); line-height: calc(4.6 * var(--u)); }
.sumo-points.new { animation: sumo-pop 0.6s ease-out; }
@keyframes sumo-pop { 0% { transform: scale(3); } 60% { transform: scale(0.85); } 100% { transform: scale(1); } }

.sumo-call { position: absolute; top: calc(12.4 * var(--u)); left: 50%; transform: translateX(-50%); white-space: nowrap;
  padding: calc(0.9 * var(--u)) calc(2.6 * var(--u)); font-size: calc(4.4 * var(--u)); border-radius: calc(0.8 * var(--u));
  box-shadow: 0 calc(0.6 * var(--u)) 0 rgba(23,19,31,0.45); overflow: hidden; }
.sumo-call.big { font-size: calc(7 * var(--u)); }
.sumo-call.show { animation: sumo-unroll 0.28s ease-out; }
@keyframes sumo-unroll { from { clip-path: inset(0 50% 0 50%); } to { clip-path: inset(0 0 0 0); } }
.sumo-fuse { position: absolute; left: 0; bottom: 0; height: calc(0.7 * var(--u)); width: 100%; background: var(--paper);
  transform-origin: left; }

.sumo-count { position: absolute; left: 50%; top: 48%; width: calc(15 * var(--u)); height: calc(15 * var(--u));
  margin: calc(-7.5 * var(--u)); border-radius: 50%; background: var(--red); display: grid; place-items: center;
  font-size: calc(12 * var(--u)); line-height: 1; box-shadow: 0 0 0 calc(0.9 * var(--u)) var(--paper); }
.sumo-count.go { font-size: calc(7 * var(--u)); }

.sumo-news { position: absolute; left: calc(2.2 * var(--u)); bottom: calc(2.4 * var(--u)); display: flex; flex-direction: column;
  align-items: flex-start; gap: calc(0.9 * var(--u)); font-size: calc(3 * var(--u)); }
.sumo-line { background: var(--indigo); border-radius: calc(0.8 * var(--u)); padding: calc(0.7 * var(--u)) calc(1.1 * var(--u));
  white-space: nowrap; display: flex; align-items: center; gap: 0.4em; box-shadow: 0 calc(0.4 * var(--u)) 0 rgba(23,19,31,0.45); }
.sumo-line .cloth { padding: 0.1em 0.4em; border-radius: calc(0.5 * var(--u)); }

@media (prefers-reduced-motion: reduce) { .sumo-hud * { animation: none !important; transition: none !important; } }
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

/** Dyes an element; the writing on it is ink or paper, whichever reads better. */
function dye(el: HTMLElement, color: string): void {
  const [r, g, b] = [1, 3, 5].map((i) => (Number.parseInt(color.slice(i, i + 2), 16) / 255) ** 2.2);
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  el.classList.add("cloth");
  el.style.setProperty("--cloth", color);
  el.style.setProperty("--on-cloth", light > 0.2 ? "#17131f" : "#ffffff");
}

const RED = "#d5321f";
const INDIGO = "#1d2447";

/** Drawn as HTML over the 3D picture. `people` = ids that are not bots, `calm` = nothing swells. */
export function createHud(
  container: HTMLElement,
  match: SumoMatch,
  entrants: ReadonlyArray<{ id: string; name: string; color: string }>,
  people: Array<string>,
  calm: boolean,
): SumoHud {
  const root = div(container, "sumo-hud");
  const style = document.createElement("style");
  style.textContent = STYLE;
  root.append(style);
  const who = new Map(entrants.map((e) => [e.id, e]));
  const nameOf = (id: string) => who.get(id)!.name;

  const count = div(root, "sumo-count");

  const cardRow = div(root, "sumo-cards");
  const cards = entrants.map((e) => {
    const el = div(cardRow, "sumo-card");
    dye(el, e.color);
    const name = div(el, "sumo-name", e.name);
    return { el, name, points: div(el, "sumo-points", "0"), won: 0 };
  });

  const news = div(root, "sumo-news");
  const lines: Array<{ el: HTMLElement; left: number }> = [];
  const call = div(root, "sumo-call");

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

  const tell = (e: Extract<SumoEvent, { type: "out" }>) => {
    const el = div(news, "sumo-line");
    const name = (id: string) => dye(div(el, "", nameOf(id)), who.get(id)!.color);
    if (e.by === null) {
      name(e.id);
      div(el, "", "fell off");
    } else {
      name(e.by);
      div(el, "", "knocked out");
      name(e.id);
    }
    lines.push({ el, left: NEWS.time });
    while (lines.length > NEWS.lines) {
      lines.shift()!.el.remove();
    }
  };

  /** Shows one announcement until it changes. */
  let shownCall = "";
  let fuse: HTMLElement | null = null;
  const announce = (text: string, color = INDIGO, big = false, burns = false) => {
    if (text === shownCall) {
      return;
    }
    // A number counting down in the same sentence is not a new announcement.
    const same = text.replaceAll(/\d/g, "") === shownCall.replaceAll(/\d/g, "") && text !== "";
    shownCall = text;
    call.style.display = text === "" ? "none" : "";
    if (same && fuse) {
      call.firstChild!.textContent = text;
      return;
    }
    call.className = "sumo-call";
    call.textContent = text;
    dye(call, color);
    call.classList.toggle("big", big);
    fuse = burns ? div(call, "sumo-fuse") : null;
    void call.offsetWidth; // restarts the animation
    call.classList.add("show");
  };
  announce("");
  call.style.display = "none";

  const nearlyWon = () => {
    const close = entrants.filter((e) => match.wins.get(e.id) === SUMO.wins - 1);
    return close.length === 1
      ? `${close[0].name} needs one more win`
      : close.length > 1
        ? "The next win could take the match"
        : "";
  };

  let crumbling = 0;
  const updateCall = (real: number) => {
    const { phase, cracking } = match;
    if (phase === "countdown") {
      crumbling = 0;
      announce(
        match.round === 1 ? "Last one standing wins" : nearlyWon() || `Round ${match.round}`,
      );
    } else if (phase === "fight" && cracking !== null) {
      const left = SUMO.platform.drops[cracking] - match.time;
      announce(
        `${RING_NAMES[cracking]} falls in ${Math.max(1, Math.ceil(left))}`,
        RED,
        false,
        true,
      );
      fuse!.style.transform = `scaleX(${Math.max(0, left / SUMO.platform.warning).toFixed(3)})`;
    } else if (phase === "fight" && match.radius < CORE && crumbling < CRUMBLE_CALL) {
      crumbling += real;
      announce("The floor is crumbling", RED);
    } else if (phase === "fight" && paceOf(match, people, Infinity) > 1) {
      announce("Only bots left: speeding up");
    } else if (phase === "roundEnd" && sinceWin > WINNER_AFTER) {
      const winner = match.wrestlers.find((w) => w.mode !== "out");
      if (!winner) {
        announce("Nobody wins this round", INDIGO, true);
        return;
      }
      announce(`${nameOf(winner.id)} wins the round`, who.get(winner.id)!.color, true);
    } else {
      announce("");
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
      count.classList.toggle("go", text === "Go!");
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
        if (e.type === "out") {
          tell(e);
        } else if (e.type === "win") {
          sinceWin = 0;
        } else if (e.type === "fight") {
          sinceFight = 0;
        }
      }
      for (const line of lines) {
        line.left -= real;
        line.el.style.opacity = Math.max(0, Math.min(1, line.left / 0.4)).toFixed(2);
      }
      while (lines.length > 0 && lines[0].left <= 0) {
        lines.shift()!.el.remove();
      }

      match.wrestlers.forEach((w, i) => {
        const card = cards[i];
        card.el.classList.toggle("out", w.mode === "out");
        const won = match.wins.get(w.id)!;
        if (won !== card.won && sinceWin > WINNER_AFTER) {
          card.won = won;
          card.points.textContent = String(won);
          card.points.classList.remove("new");
          void card.points.offsetWidth; // restarts the animation
          card.points.classList.add("new");
        }
      });
      updateCall(real);
      updateCount();
    },

    dispose() {
      observer.disconnect();
      root.remove();
    },
  };
}
