import { HUD_STYLE } from "../hudKit.ts";
import { FLIPSIDE, KINDS } from "./config.ts";
import type { PlaceKind } from "./board.ts";
import { drawPortraits } from "./portraits.ts";
import type { FlipsideMatch, How, King } from "./match.ts";
import type { FlipsideRenderer } from "./render.ts";

const GO = 0.8; // s "Go!" stays
/** What a king reads where he stands. */
const PLACES: Partial<Record<PlaceKind, string>> = {
  gem_mine: "Digs gems",
  gold_mine: "Digs gold",
  tradecamp: "Faster caravan",
  barracks: "Heals units",
  elves: "Faster sieges",
  bank: "5 gems here win",
};
const WON: Record<How, string> = {
  collect: "Five gems in the bank!",
  conquer: "A castle has fallen!",
  capture: "The dragon's gold is taken!",
};

const STYLE = `${HUD_STYLE}
.flip-cards { position: absolute; top: calc(1.2 * var(--u)); left: 50%; transform: translateX(-50%); display: flex;
  justify-content: center; gap: calc(1 * var(--u)); width: calc(100% - 184px); }
.flip-card { flex: 0 1 calc(33 * var(--u)); min-width: 0; padding: calc(0.7 * var(--u)) calc(1.1 * var(--u)); }
.flip-row { display: flex; align-items: center; justify-content: space-between; gap: calc(0.8 * var(--u)); }
.flip-name { flex: 1; min-width: 0; font-size: calc(2.7 * var(--u)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.flip-gold { display: flex; align-items: center; gap: calc(0.4 * var(--u)); font-size: calc(2.5 * var(--u)); color: var(--gold); }
.flip-gold::before { content: ""; width: calc(1.9 * var(--u)); height: calc(1.9 * var(--u)); border-radius: 50%;
  background: var(--gold); box-shadow: inset 0 0 0 calc(0.35 * var(--u)) #d9a520; }
.flip-gold.full { color: var(--cream); }
.flip-gems, .flip-units { display: flex; gap: calc(0.45 * var(--u)); margin-top: calc(0.5 * var(--u)); }
.flip-gem { width: calc(2.1 * var(--u)); height: calc(2.4 * var(--u)); background: #1d110b; clip-path: polygon(50% 0, 100% 38%, 50% 100%, 0 38%); }
.flip-gem.on { background: linear-gradient(120deg, #a5f4ee 35%, #2fd9cf 36%); }
.flip-unit { width: calc(1.9 * var(--u)); height: calc(1.9 * var(--u)); border-radius: 50%; background: #1d110b; }
.flip-unit.on { background: var(--color); }
.flip-middle { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); text-align: center; white-space: nowrap; }
.flip-count { font-size: calc(17 * var(--u)); line-height: 0.95; }
.flip-count.won { font-size: calc(11 * var(--u)); color: var(--color); }
.flip-why { font-size: calc(5 * var(--u)); }
.flip-tip { position: absolute; left: 0; top: 0; display: flex; align-items: center; gap: calc(0.6 * var(--u)); padding: calc(0.35 * var(--u)) calc(1 * var(--u)) calc(0.35 * var(--u)) calc(0.45 * var(--u));
  border-radius: 9em; font-size: calc(2 * var(--u)); white-space: nowrap; }
.flip-b { display: grid; place-items: center; width: calc(2.6 * var(--u)); height: calc(2.6 * var(--u)); border-radius: 50%; background: var(--brick); }
.flip-tip.plain { padding-left: calc(1 * var(--u)); }
.flip-tip.plain .flip-b { display: none; }
.flip-menu { position: absolute; left: 0; top: 0; display: flex; gap: calc(0.3 * var(--u)); padding: calc(0.4 * var(--u)); }
.flip-price { position: absolute; left: 0; top: 0; transform: translate(-45%, -55%); padding: calc(0.2 * var(--u)) calc(0.8 * var(--u)) calc(0.2 * var(--u)) calc(0.4 * var(--u)); border-radius: 9em; background: #38241a; font-size: calc(2 * var(--u)); }
.flip-price::before { width: calc(1.6 * var(--u)); height: calc(1.6 * var(--u)); }
.flip-price.dear { color: #ff9d7a; }
.flip-choice { display: block; width: calc(4.8 * var(--u)); height: calc(4.8 * var(--u)); border-radius: calc(0.8 * var(--u)); }
.flip-choice.picked { background: #6b4528; box-shadow: inset 0 0 0 calc(0.35 * var(--u)) var(--gold); }
.flip-menu.dear .flip-choice { opacity: 0.45; }
`;

export interface FlipsideHud {
  update(): void;
  dispose(): void;
}

function add(parent: HTMLElement, tag: string, className: string, text = ""): HTMLElement {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  parent.append(el);
  return el;
}

const write = (el: HTMLElement, text: string) => {
  if (el.textContent !== text) {
    el.textContent = text;
  }
};

/** Drawn as HTML over the 3D picture. */
export function createHud(
  container: HTMLElement,
  match: FlipsideMatch,
  entrants: ReadonlyArray<{ id: string; name: string; color: string }>,
  /** The bots: nothing is explained to them. */
  botIds: ReadonlyArray<string>,
  renderer: FlipsideRenderer,
): FlipsideHud {
  const root = add(container, "div", "toy-hud flip-hud");
  add(root, "style", "", STYLE);
  const who = new Map(entrants.map((e) => [e.id, e]));
  const portraits = drawPortraits(
    entrants.flatMap((e) => (botIds.includes(e.id) ? [] : [e.color])),
  );
  const row = add(root, "div", "flip-cards");
  const cards = entrants.map(({ id, name, color }) => {
    const card = add(row, "div", "toy-panel flip-card");
    card.style.setProperty("--color", color);
    const top = add(card, "div", "flip-row");
    add(top, "div", "flip-name", name);
    const gold = add(top, "div", "flip-gold");
    const low = add(card, "div", "flip-row");
    const gems = add(low, "div", "flip-gems");
    const units = add(low, "div", "flip-units");
    const tip = add(root, "div", "toy-panel flip-tip");
    tip.style.setProperty("--color", color);
    add(tip, "span", "flip-b", "B");
    const word = add(tip, "span", "");
    const menu = add(root, "div", "toy-panel flip-menu");
    menu.style.setProperty("--color", color);
    const price = add(menu, "div", "flip-gold flip-price");
    return {
      king: match.king(id)!,
      gold,
      pips: Array.from({ length: FLIPSIDE.goal }, () => add(gems, "div", "flip-gem")),
      units: Array.from({ length: FLIPSIDE.party }, () => add(units, "div", "flip-unit")),
      tip,
      word,
      menu,
      price,
      choices: KINDS.map((kind) => {
        const el = document.createElement("img");
        el.className = "flip-choice";
        el.alt = kind;
        el.src = portraits.get(color)?.[kind] ?? "";
        menu.append(el);
        return el;
      }),
    };
  });
  const middle = add(root, "div", "flip-middle");
  const count = add(middle, "div", "toy-big flip-count");
  const why = add(middle, "div", "toy-big flip-why");

  const name = (id: string) => who.get(id)!.name;
  /** What B would do where a king stands. */
  const offer = (king: King): string => {
    if (botIds.includes(king.id) || match.phase !== "play" || king.menu || king.tunnel > 0) {
      return "";
    }
    if (king.boat) {
      return "Get out";
    }
    if (match.wandererNear(king) && match.party(king.id).length < FLIPSIDE.party) {
      return "Join me!";
    }
    const place = match.board.at(king.pos)?.place;
    return place === "tavern"
      ? "Hire"
      : place === "tunnel"
        ? "Tunnel"
        : match.shoreNear(king)
          ? "Boat"
          : "";
  };
  /** Puts `el` over a king, inside the picture. */
  const over = (el: HTMLElement, king: King, high: number) => {
    const { x, y } = renderer.project(king.pos, high);
    const { clientWidth: w, clientHeight: h } = root;
    const half = el.offsetWidth / 2 + 8;
    const left = Math.min(w - half, Math.max(half, x * w));
    const top = Math.max(el.offsetHeight + 8, y * h);
    el.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px) translate(-50%, -100%)`;
  };

  return {
    update() {
      for (const { king, gold, pips, units, tip, word, menu, price, choices } of cards) {
        write(gold, String(Math.floor(king.gold)));
        gold.classList.toggle("full", king.gold >= FLIPSIDE.gold.most);
        pips.forEach((el, i) => el.classList.toggle("on", i < king.gems));
        const { length } = match.party(king.id);
        units.forEach((el, i) => el.classList.toggle("on", i < length));
        const place = match.board.at(king.pos)?.place;
        const use = offer(king);
        const about =
          match.phase === "play" && place && !king.menu && !botIds.includes(king.id)
            ? PLACES[place]
            : "";
        const text = use || about;
        tip.classList.toggle("plain", !use);
        tip.style.display = text ? "" : "none";
        if (text) {
          write(word, text);
          over(tip, king, 3.4);
        }
        const hiring = king.menu && !botIds.includes(king.id);
        menu.style.display = hiring ? "" : "none";
        if (king.menu && hiring) {
          const { pick } = king.menu;
          const cost = FLIPSIDE.price[KINDS[pick]];
          write(price, String(cost));
          price.classList.toggle("dear", king.gold < cost);
          menu.classList.toggle("dear", king.gold < cost);
          choices.forEach((el, i) => el.classList.toggle("picked", i === pick));
          over(menu, king, 3.4);
        }
      }
      const { winner } = match;
      const left = Math.max(1, Math.ceil(FLIPSIDE.countdown - match.phaseTime));
      write(
        count,
        winner
          ? `${name(winner.id)} wins!`
          : match.phase === "countdown"
            ? String(left)
            : match.time < GO
              ? "Go!"
              : "",
      );
      write(why, winner ? WON[winner.how] : "");
      count.classList.toggle("won", winner !== null);
      if (winner) {
        count.style.setProperty("--color", who.get(winner.id)!.color);
      }
    },
    dispose() {
      root.remove();
    },
  };
}
