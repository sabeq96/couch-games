import { PALETTE } from "@couch/theme";
import { HUD_STYLE } from "../hudKit.ts";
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

const HOW = [
  ["Stick", "walk"],
  ["Hold A", "dig in"],
  ["Let go", "roll"],
];

// The cards must stay within the height the camera leaves free for them.
const STYLE = `${HUD_STYLE}
.sumo-cards { position: absolute; top: calc(1 * var(--u)); left: 50%; transform: translateX(-50%); display: flex;
  justify-content: center; gap: calc(1 * var(--u)); width: calc(100% - 184px); }
.sumo-card { flex: 0 1 calc(25 * var(--u)); min-width: 0; height: calc(${(100 * CARDS - 1.6).toFixed(1)} * var(--u));
  padding: 0 calc(0.9 * var(--u)); display: flex; flex-direction: column; justify-content: center; text-align: center; }
.sumo-card > * { transition: opacity 0.35s; }
.sumo-card.out > * { opacity: 0.45; }
.sumo-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sumo-card .sumo-name { font-size: calc(2.9 * var(--u)); line-height: calc(3.4 * var(--u)); }
.sumo-points { font-size: calc(4.2 * var(--u)); line-height: calc(4.2 * var(--u)); color: var(--gold); }
.sumo-points.new { animation: sumo-pop 0.6s ease-out; }
@keyframes sumo-pop { 0% { transform: scale(3); } 60% { transform: scale(0.85); } 100% { transform: scale(1); } }

.sumo-call { position: absolute; top: calc(12.6 * var(--u)); left: 50%; transform: translateX(-50%); white-space: nowrap;
  padding: calc(0.8 * var(--u)) calc(2.4 * var(--u)); font-size: calc(3.8 * var(--u)); border-radius: 9em; overflow: hidden; }
.sumo-call.show { animation: sumo-in 0.3s cubic-bezier(0.3, 1.6, 0.5, 1); }
@keyframes sumo-in { from { transform: translateX(-50%) scale(0.4); } }
.sumo-fuse { position: absolute; left: 0; bottom: 0; height: calc(0.9 * var(--u)); width: 100%; background: var(--gold);
  transform-origin: left; }

/* The call sits above the wrestlers and how to play below them, so everyone can find themselves. */
.sumo-middle { position: absolute; inset: 0; white-space: nowrap; }
.sumo-middle > * { position: absolute; left: 50%; translate: -50% -50%; }
.sumo-big { top: 24%; font-size: calc(7 * var(--u)); color: var(--color, var(--cream)); }
.sumo-big.show { animation: sumo-grow 0.3s cubic-bezier(0.3, 1.6, 0.5, 1); }
@keyframes sumo-grow { from { transform: scale(0.4); } }
.sumo-count { top: 48%; font-size: calc(17 * var(--u)); line-height: 0.9; }
.sumo-how { top: 86%; display: grid; grid-template-columns: auto auto; gap: calc(0.7 * var(--u)) calc(1.4 * var(--u));
  padding: calc(1.4 * var(--u)) calc(2.2 * var(--u)); font-size: calc(3.2 * var(--u)); }
.sumo-how b { color: var(--gold); text-align: right; }

.sumo-news { position: absolute; left: calc(2.2 * var(--u)); bottom: calc(2.4 * var(--u)); display: flex; flex-direction: column;
  align-items: flex-start; gap: calc(0.9 * var(--u)); font-size: calc(2.8 * var(--u)); }
.sumo-line { display: flex; align-items: center; gap: calc(0.8 * var(--u)); padding: calc(0.4 * var(--u)) calc(1.2 * var(--u));
  border-radius: 9em; }
.sumo-line .dyed { background: var(--color); color: var(--on-color); border-radius: 9em; padding: 0 calc(1 * var(--u)); }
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

/** Fills an element with a player's colour; the writing on it is wood or cream, whichever reads better. */
function dye(el: HTMLElement, color: string): void {
  const [r, g, b] = [1, 3, 5].map((i) => (Number.parseInt(color.slice(i, i + 2), 16) / 255) ** 2.2);
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  el.classList.add("dyed");
  el.style.setProperty("--color", color);
  el.style.setProperty("--on-color", light > 0.2 ? PALETTE.wood : PALETTE.cream);
}

/** Drawn as HTML over the 3D picture. `people` = ids that are not bots, `calm` = nothing swells. */
export function createHud(
  container: HTMLElement,
  match: SumoMatch,
  entrants: ReadonlyArray<{ id: string; name: string; color: string }>,
  people: Array<string>,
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
    return { el, name, points: div(el, "sumo-points", "0"), won: 0 };
  });

  const news = div(root, "sumo-news");
  const lines: Array<{ el: HTMLElement; left: number }> = [];
  const call = div(root, "toy-panel sumo-call");
  // The middle of the screen: calls, the countdown and how to play.
  const middle = div(root, "sumo-middle");
  const big = div(middle, "toy-big sumo-big");
  const count = div(middle, "toy-big sumo-count");
  const how = div(middle, "toy-panel sumo-how");
  for (const [control, does] of HOW) {
    const key = document.createElement("b");
    key.textContent = control;
    const what = document.createElement("span");
    what.textContent = does;
    how.append(key, what);
  }
  big.style.display = count.style.display = how.style.display = "none";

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
    const el = div(news, "toy-panel sumo-line");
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

  /** Shows one warning under the cards until it changes. */
  let shownCall = "";
  let fuse: HTMLElement | null = null;
  const announce = (text: string, color?: string, burns = false) => {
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
    call.className = "toy-panel sumo-call";
    call.textContent = text;
    call.style.setProperty("--color", color ?? PALETTE.wood);
    fuse = burns ? div(call, "sumo-fuse") : null;
    void call.offsetWidth; // restarts the animation
    call.classList.add("show");
  };
  announce("");
  call.style.display = "none";

  /** The same, big in the middle: what starts and ends a round. */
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
    let banner = "";
    let title = "";
    let color: string | undefined;
    let burns = false;
    if (phase === "countdown") {
      crumbling = 0;
      title = match.round === 1 ? "Last one standing wins" : nearlyWon() || `Round ${match.round}`;
    } else if (phase === "fight" && cracking !== null) {
      const left = SUMO.platform.drops[cracking] - match.time;
      banner = `${RING_NAMES[cracking]} falls in ${Math.max(1, Math.ceil(left))}`;
      color = PALETTE.brick;
      burns = true;
    } else if (phase === "fight" && match.radius < CORE && crumbling < CRUMBLE_CALL) {
      crumbling += real;
      banner = "The floor is crumbling";
      color = PALETTE.brick;
    } else if (phase === "fight" && paceOf(match, people, Infinity) > 1) {
      banner = "Only bots left: speeding up";
    } else if (phase === "roundEnd" && sinceWin > WINNER_AFTER) {
      const winner = match.wrestlers.find((w) => w.mode !== "out");
      title = winner ? `${nameOf(winner.id)} wins the round` : "Nobody wins this round";
      shout(title, winner && who.get(winner.id)!.color);
      announce("");
      return;
    }
    shout(title);
    announce(banner, color, burns);
    if (burns) {
      const left = SUMO.platform.drops[cracking!] - match.time;
      fuse!.style.transform = `scaleX(${Math.max(0, left / SUMO.platform.warning).toFixed(3)})`;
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
    how.style.display = match.phase === "countdown" ? "" : "none";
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
