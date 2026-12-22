import type { PirateEvent, PirateMatch } from "./match.ts";
import { PIRATES } from "./ship.ts";

const NEARLY = 0.8; // share of the bar from which a card pulses
const GO = 0.8; // s "Go!" stays
const HOW = [
  ["Stick", "sail"],
  ["Drag A", "aim and fire"],
  ["Hold B", "ram"],
];

// Painted planks: dark wood, brass and sailcloth. Sizes follow the smaller side of the screen.
const STYLE = `
.pirates-hud { --u: min(1vh, 0.62vw); --wood: #3b2418; --cloth: #fff3d6; --brass: #f2c230; position: absolute; inset: 0;
  pointer-events: none; overflow: hidden; color: var(--cloth); font-weight: 800; line-height: 1.1;
  font-family: "Arial Rounded MT Bold", ui-rounded, "Nunito", system-ui, sans-serif; }
.pirates-cards { position: absolute; top: calc(1.4 * var(--u)); left: 50%; transform: translateX(-50%); display: flex;
  justify-content: center; gap: calc(1 * var(--u)); width: calc(100% - 184px); }
.pirates-card { flex: 0 1 calc(27 * var(--u)); min-width: 0; box-sizing: border-box; padding: calc(0.9 * var(--u)) calc(1.1 * var(--u));
  border-radius: calc(1.4 * var(--u)); background: var(--wood); border: calc(0.5 * var(--u)) solid var(--color);
  box-shadow: 0 calc(0.6 * var(--u)) 0 rgb(0 0 0 / 0.3); }
.pirates-card.nearly { animation: pirates-pulse 0.8s ease-in-out infinite alternate; }
@keyframes pirates-pulse { to { box-shadow: 0 0 0 calc(0.8 * var(--u)) var(--brass); } }
.pirates-top { display: flex; align-items: flex-end; gap: calc(0.5 * var(--u)); height: calc(3.6 * var(--u)); }
.pirates-name { flex: 1; min-width: 0; font-size: calc(2.9 * var(--u)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pirates-chest { flex: none; display: none; box-sizing: border-box; border: calc(0.35 * var(--u)) solid var(--brass);
  background: linear-gradient(#a8432f 40%, var(--brass) 40% 52%, #a8432f 52%); border-radius: 30% 30% 10% 10%; }
.pirates-chest.small { width: calc(1.9 * var(--u)); height: calc(1.6 * var(--u)); }
.pirates-chest.medium { width: calc(2.8 * var(--u)); height: calc(2.4 * var(--u)); }
.pirates-chest.big { width: calc(3.9 * var(--u)); height: calc(3.4 * var(--u)); }
.pirates-chest.held { display: block; }
.pirates-bar { height: calc(1.9 * var(--u)); margin-top: calc(0.6 * var(--u)); border-radius: 9em; overflow: hidden; background: #1d110b; }
.pirates-fill { height: 100%; background: var(--color); transform-origin: left; transform: scaleX(0); }
.pirates-middle { position: absolute; left: 50%; top: 48%; transform: translate(-50%, -50%); display: grid; justify-items: center;
  gap: calc(1.5 * var(--u)); }
.pirates-count { font-size: calc(17 * var(--u)); line-height: 0.9; -webkit-text-stroke: calc(1.6 * var(--u)) var(--wood);
  paint-order: stroke fill; }
.pirates-how { display: grid; grid-template-columns: auto auto; gap: calc(0.7 * var(--u)) calc(1.4 * var(--u));
  padding: calc(1.4 * var(--u)) calc(2.2 * var(--u)); font-size: calc(3.2 * var(--u)); white-space: nowrap;
  background: var(--wood); border-radius: calc(1.6 * var(--u)); }
.pirates-how b { color: var(--brass); text-align: right; }
.pirates-calm * { animation: none !important; }
`;

export interface PirateHud {
  update(events: Array<PirateEvent>, dt: number): void;
  dispose(): void;
}

function add(parent: HTMLElement, tag: string, className: string, text = ""): HTMLElement {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  parent.append(el);
  return el;
}

/** Drawn as HTML over the 3D picture. `calm` = nothing pulses. */
export function createHud(
  container: HTMLElement,
  match: PirateMatch,
  entrants: ReadonlyArray<{ id: string; name: string; color: string }>,
  calm: boolean,
): PirateHud {
  const root = add(container, "div", "pirates-hud");
  root.classList.toggle("pirates-calm", calm);
  add(root, "style", "", STYLE);
  const row = add(root, "div", "pirates-cards");
  const cards = entrants.map(({ id, name, color }) => {
    const card = add(row, "div", "pirates-card");
    card.style.setProperty("--color", color);
    const top = add(card, "div", "pirates-top");
    add(top, "div", "pirates-name", name);
    const chests = match.chests.map((chest) => ({
      chest,
      el: add(top, "div", `pirates-chest ${chest.kind}`),
    }));
    const fill = add(add(card, "div", "pirates-bar"), "div", "pirates-fill");
    return { id, card, chests, fill };
  });
  // The middle of the sea is empty at the start, so this covers no ship.
  const middle = add(root, "div", "pirates-middle");
  const count = add(middle, "div", "pirates-count");
  const how = add(middle, "div", "pirates-how");
  for (const [control, does] of HOW) {
    add(how, "b", "", control);
    add(how, "span", "", does);
  }

  return {
    update() {
      for (const { id, card, chests, fill } of cards) {
        const share = Math.min(1, match.points.get(id)! / PIRATES.goal);
        fill.style.transform = `scaleX(${share.toFixed(4)})`;
        card.classList.toggle("nearly", share >= NEARLY);
        chests.forEach(({ chest, el }) => el.classList.toggle("held", chest.holder === id));
      }
      const counting = match.phase === "countdown";
      const left = Math.max(1, Math.ceil(PIRATES.countdown - match.phaseTime));
      const text = counting ? String(left) : match.time < GO ? "Go!" : "";
      if (count.textContent !== text) {
        count.textContent = text;
        how.style.display = counting ? "" : "none";
      }
    },
    dispose() {
      root.remove();
    },
  };
}
