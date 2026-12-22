import type { PirateEvent, PirateMatch } from "./match.ts";
import { PIRATES } from "./ship.ts";

const STYLE = `
.pirates-hud { --u: min(1vh, 0.75vw); position: absolute; inset: 0; pointer-events: none; overflow: hidden;
  color: #fff8e6; font-family: "Arial Rounded MT Bold", ui-rounded, "Nunito", system-ui, sans-serif; font-weight: 800; line-height: 1.1; }
.pirates-cards { position: absolute; top: calc(1.4 * var(--u)); left: 50%; transform: translateX(-50%); display: flex;
  gap: calc(1 * var(--u)); max-width: calc(100% - 184px); }
.pirates-card { flex: 0 1 calc(26 * var(--u)); width: calc(26 * var(--u)); min-width: 0; box-sizing: border-box;
  padding: calc(0.8 * var(--u)) calc(1.2 * var(--u)); border-radius: calc(1.2 * var(--u)); background: #3b2418;
  border: calc(0.5 * var(--u)) solid var(--color); }
.pirates-name { font-size: calc(3 * var(--u)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pirates-count { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); font-size: calc(22 * var(--u));
  text-shadow: 0 calc(1 * var(--u)) 0 #3b2418; }
`;

export interface PirateHud {
  update(events: Array<PirateEvent>, dt: number): void;
  dispose(): void;
}

function div(parent: HTMLElement, className: string, text = ""): HTMLElement {
  const el = document.createElement("div");
  el.className = className;
  el.textContent = text;
  parent.append(el);
  return el;
}

/** Drawn as HTML over the 3D picture. */
export function createHud(
  container: HTMLElement,
  match: PirateMatch,
  entrants: ReadonlyArray<{ id: string; name: string; color: string }>,
  _calm: boolean,
): PirateHud {
  const root = div(container, "pirates-hud");
  const style = document.createElement("style");
  style.textContent = STYLE;
  root.append(style);
  const row = div(root, "pirates-cards");
  for (const { name, color } of entrants) {
    const card = div(row, "pirates-card");
    card.style.setProperty("--color", color);
    div(card, "pirates-name", name);
  }
  const count = div(root, "pirates-count");
  return {
    update() {
      const left = PIRATES.countdown - match.phaseTime;
      const text = match.phase === "countdown" ? String(Math.max(1, Math.ceil(left))) : "";
      if (count.textContent !== text) {
        count.textContent = text;
      }
    },
    dispose() {
      root.remove();
    },
  };
}
