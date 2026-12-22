import { PALETTE } from "@couch/theme";
import { HUD_STYLE } from "../hudKit.ts";
import { CARDS } from "./camera.ts";
import type { Team } from "./court.ts";
import { HOOKS } from "./hooks.ts";
import { MATCH } from "./match.ts";
import type { How, VolleyEvent, VolleyMatch } from "./match.ts";

const CALL = 1.4; // s a call stays
const TEAMS: ReadonlyArray<Team> = ["left", "right"];
/** Control → what it does, shown until the first serve. */
const HOW_TO_PLAY = [
  ["Stick", "move and aim"],
  ["B", "jump"],
  ["A in the air", "attack"],
  ["Stick back + A", "drop shot"],
  ["A on the sand", "dive"],
  ["Jump at the net", "block"],
];
const HOW: Record<How, string> = {
  spike: "Spike!",
  drop: "Drop shot!",
  block: "Block!",
  super: "Super!",
  serve: "Ace!",
  error: "Point!",
};

// The cards must stay within the height the camera leaves free for them.
const STYLE = `${HUD_STYLE}
.volley-cards { position: absolute; top: calc(1 * var(--u)); left: 50%; transform: translateX(-50%); display: flex;
  justify-content: center; gap: calc(1 * var(--u)); width: calc(100% - 184px); }
.volley-cards > * { height: calc(${(100 * CARDS - 1.6).toFixed(1)} * var(--u)); display: flex; align-items: center;
  justify-content: center; min-width: 0; }
.volley-team { flex: 0 1 calc(46 * var(--u)); gap: calc(1.6 * var(--u)); padding: 0 calc(1.2 * var(--u)); }
.volley-team.right { flex-direction: row-reverse; }
.volley-score { font-size: calc(8 * var(--u)); color: var(--gold); font-variant-numeric: tabular-nums; }
.volley-side { min-width: 0; display: flex; flex-direction: column; align-items: center; gap: calc(0.5 * var(--u));
  font-size: calc(2.6 * var(--u)); }
.volley-name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; border-radius: 9em;
  padding: 0 calc(1 * var(--u)); background: var(--color); color: var(--on-color); }
.volley-touches { display: flex; gap: calc(0.7 * var(--u)); }
.volley-touches i { width: calc(1.6 * var(--u)); height: calc(1.6 * var(--u)); border-radius: 50%;
  border: calc(0.3 * var(--u)) solid var(--cream); }
.volley-touches i.on { background: var(--cream); }
.volley-clock { flex: 0 0 auto; padding: 0 calc(1.6 * var(--u)); font-size: calc(4.4 * var(--u));
  font-variant-numeric: tabular-nums; }
.volley-clock.late { color: var(--gold); }
.volley-call { position: absolute; top: 24%; left: 50%; translate: -50% -50%; white-space: nowrap;
  font-size: calc(7 * var(--u)); text-align: center; }
.volley-call small { display: block; font-size: calc(3.6 * var(--u)); }
.volley-call.show { animation: volley-grow 0.3s cubic-bezier(0.3, 1.6, 0.5, 1); }
@keyframes volley-grow { from { scale: 0.4; } }
.volley-how { position: absolute; bottom: calc(1.4 * var(--u)); left: 50%; translate: -50%; white-space: nowrap;
  display: grid; grid-template-columns: repeat(3, auto auto); gap: calc(0.5 * var(--u)) calc(1.2 * var(--u));
  padding: calc(1 * var(--u)) calc(2 * var(--u)); font-size: calc(2.6 * var(--u)); }
.volley-how b { color: var(--gold); text-align: right; }
.volley-how span { margin-right: calc(1.2 * var(--u)); }
`;

export interface VolleyHud {
  /** `dt` = real seconds. */
  update(events: Array<VolleyEvent>, dt: number): void;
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
  el.style.setProperty("--color", color);
  el.style.setProperty("--on-color", light > 0.2 ? PALETTE.wood : PALETTE.cream);
}

/** Drawn as HTML over the 3D picture: each team's card, the clock and the calls. */
export function createHud(
  container: HTMLElement,
  match: VolleyMatch,
  entrants: ReadonlyArray<{ id: string; name: string; color: string }>,
  calm: boolean,
): VolleyHud {
  const root = div(container, "toy-hud volley-hud");
  const style = document.createElement("style");
  style.textContent = STYLE;
  root.append(style);
  const who = new Map(entrants.map((e) => [e.id, e]));
  const mates = (team: Team) =>
    match.players.filter((p) => p.team === team).map((p) => who.get(p.id)!);

  const row = div(root, "volley-cards");
  const card = (team: Team) => {
    const el = div(row, `toy-panel volley-team ${team}`);
    const score = div(el, "volley-score", "0");
    const side = div(el, "volley-side");
    for (const { name, color } of mates(team)) {
      dye(div(side, "volley-name", name), color);
    }
    const dots = div(side, "volley-touches");
    const touches = Array.from({ length: MATCH.touches }, () => {
      const dot = document.createElement("i");
      dots.append(dot);
      return dot;
    });
    return { score, touches };
  };
  const left = card("left");
  const clock = div(row, "toy-panel volley-clock");
  const cards = { left, right: card("right") };

  const call = div(root, "toy-big volley-call");
  let callFor = 0;
  const shout = (text: string, under: string, stays = CALL) => {
    call.textContent = text;
    const small = document.createElement("small");
    small.textContent = under;
    call.append(small);
    call.className = "toy-big volley-call";
    if (!calm) {
      void call.offsetWidth; // restarts the animation
      call.classList.add("show");
    }
    callFor = stays;
    call.style.display = "";
  };
  call.style.display = "none";

  const how = div(root, "toy-panel volley-how");
  for (const [control, does] of HOW_TO_PLAY) {
    const key = document.createElement("b");
    key.textContent = control;
    const what = document.createElement("span");
    what.textContent = does;
    how.append(key, what);
  }

  const names = (team: Team) =>
    mates(team)
      .map((e) => e.name)
      .join(" & ");

  /** The ball that has just come down, if that is what ended the rally. */
  let sand: "in" | "out" | null = null;
  const hear = (e: VolleyEvent) => {
    if (e.type === "serve") {
      how.style.display = "none";
      sand = null;
    } else if (e.type === "spike" && !e.drop) {
      shout("SPIKE!", "");
    } else if (e.type === "block") {
      shout("BLOCK!", "");
    } else if (e.type === "super") {
      shout("SUPER!", "");
    } else if (e.type === "hot") {
      shout("HOT BALL", "x2");
    } else if (e.type === "odd") {
      const balloon = e.kind === "balloon";
      shout(balloon ? "BALLOON!" : "COCONUT!", balloon ? "It floats and drifts" : "It drops fast");
    } else if (e.type === "rush") {
      shout("x2", "Every point counts double");
    } else if (e.type === "sand") {
      sand = e.in ? "in" : "out";
    } else if (e.type === "point") {
      // Only a fourth touch ends a rally with the ball still up.
      const what = sand === null ? "Four touches!" : sand === "out" ? "Out!" : HOW[e.how];
      shout(e.worth > 1 ? `${what} x${e.worth}` : what, `${names(e.team)} score`);
    } else if (e.type === "win") {
      shout("Winners!", names(e.team), Infinity);
    }
  };

  let shownClock = "";
  const updateClock = () => {
    const rest = Math.max(0, Math.ceil(MATCH.length - match.time));
    const level = rest === 0 && match.score.left === match.score.right;
    const text = level
      ? "Next point wins"
      : `${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, "0")}`;
    if (text !== shownClock) {
      shownClock = text;
      clock.textContent = text;
      clock.classList.toggle("late", rest <= HOOKS.rush);
    }
  };

  return {
    update(events, dt) {
      callFor -= dt;
      if (callFor <= 0) {
        call.style.display = "none";
      }
      events.forEach(hear);
      // Turning hot is the bigger news than the block that did it.
      const hot = events.find((e) => e.type === "hot");
      if (hot) {
        hear(hot);
      }
      for (const team of TEAMS) {
        const { score, touches } = cards[team];
        const text = String(match.score[team]);
        if (score.textContent !== text) {
          score.textContent = text;
        }
        const count = match.touches.team === team ? match.touches.count : 0;
        touches.forEach((dot, i) => dot.classList.toggle("on", i < count));
      }
      updateClock();
    },
    dispose() {
      root.remove();
    },
  };
}
