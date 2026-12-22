import { PALETTE } from "@couch/theme";
import { NO_COLOR } from "../colors.ts";
import { HUD_STYLE } from "../hudKit.ts";
import type { Player } from "../types.ts";
import type { ItemKind } from "./kart.ts";
import type { Label } from "./labels.ts";
import { LABELS } from "./labels.ts";
import type { Race, RaceEvent } from "./race.ts";
import { RACE } from "./race.ts";
import type { Rect } from "./views.ts";

const BANNER_TIME = 1.2; // s a short banner (GO!, LAP 2, FELL!) stays
const FLASH_TIME = 0.35; // s a hit flash takes to fade
const FLASH_PEAK = 0.8; // opacity of the edge glow at the moment of a hit

const ITEM_SYMBOL: Record<ItemKind, string> = {
  banana: "🍌",
  bomb: "💣",
  rocket: "🚀",
  shield: "🛡️",
  speed: "⚡",
};

const HOW = [
  ["Tilt", "steer"],
  ["Hold A", "gas"],
  ["Hold B", "brake"],
  ["X", "use item"],
];

const STYLE = `${HUD_STYLE}
.kart-hud-view { position: absolute; box-sizing: border-box; border: calc(0.5 * var(--u)) solid var(--color); }
.kart-hud-flash { position: absolute; inset: 0; opacity: 0; }
.kart-hud-label { position: absolute; transform: translate(-50%, -100%); font-weight: 900; line-height: 1;
  -webkit-text-stroke: 0.22em var(--wood); paint-order: stroke fill; }
/* Top left: the top right is the launcher's. */
.kart-hud-card { position: absolute; top: calc(1.2 * var(--u)); left: calc(1.2 * var(--u));
  width: calc(27 * var(--u)); max-width: calc(100% - 92px); padding: calc(0.8 * var(--u)) calc(1.1 * var(--u)); }
.kart-hud-name { font-size: calc(2.7 * var(--u)); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kart-hud-row { display: flex; align-items: center; gap: calc(1.1 * var(--u)); margin-top: calc(0.6 * var(--u)); }
.kart-hud-item { flex: none; width: calc(6 * var(--u)); height: calc(6 * var(--u)); display: flex; align-items: center;
  justify-content: center; font-size: calc(4.2 * var(--u)); line-height: 1; border-radius: calc(1 * var(--u));
  background: rgb(255 243 214 / 0.18); }
.kart-hud-item.held { background: var(--cream); animation: kart-pop 0.3s ease-out; }
.kart-hud-place { font-size: calc(5 * var(--u)); font-weight: 900; color: var(--gold); line-height: 1; }
.kart-hud-lap { margin-left: auto; font-size: calc(2.4 * var(--u)); white-space: nowrap; }
.kart-hud-banner { position: absolute; top: 27%; left: 0; right: 0; transform: translateY(-50%);
  text-align: center; font-size: 3.6em; }
.kart-hud-banner:not(:empty) { animation: kart-pop 0.3s ease-out; }
.kart-hud-banner.count { font-size: 6em; }
.kart-hud-how { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); display: grid;
  grid-template-columns: auto auto; gap: calc(0.6 * var(--u)) calc(1.4 * var(--u));
  padding: calc(1.4 * var(--u)) calc(2.2 * var(--u)); font-size: calc(3 * var(--u)); white-space: nowrap; }
.kart-hud-how b { color: var(--gold); text-align: right; }
.kart-hud-overview { position: absolute; margin: calc(1.2 * var(--u)); padding: calc(0.8 * var(--u)) calc(1.4 * var(--u));
  font-size: calc(2.7 * var(--u)); }
@keyframes kart-pop { from { scale: 0.6; } 60% { scale: 1.12; } }
`;

/** Name and colour of a player or bot. */
type Entrant = Pick<Player, "id" | "name" | "color">;

interface View {
  root: HTMLElement;
  flash: HTMLElement;
  labels: Array<HTMLElement>;
  place: HTMLElement;
  lap: HTMLElement;
  item: HTMLElement;
  banner: HTMLElement;
  /** Short banner text and seconds left. */
  short: string;
  shortLeft: number;
  /** Set on finish; stays for the rest of the race. */
  finish: string | null;
  flashLeft: number;
}

/** 1 → "1st", 2 → "2nd", 3 → "3rd", 4 → "4th". */
export function formatPlace(place: number): string {
  const suffix = place === 1 ? "st" : place === 2 ? "nd" : place === 3 ? "rd" : "th";
  return `${place}${suffix}`;
}

function div(parent: HTMLElement, className: string, text = ""): HTMLElement {
  const el = document.createElement("div");
  el.className = className;
  el.textContent = text;
  parent.append(el);
  return el;
}

/** Sets text only when it changed, so per-frame updates don't touch the DOM needlessly. */
function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) {
    el.textContent = text;
  }
}

/** Positions and sizes `el` to cover `r`. */
function cover(el: HTMLElement, r: Rect): void {
  el.style.left = `${r.x}px`;
  el.style.top = `${r.y}px`;
  el.style.width = `${r.w}px`;
  el.style.height = `${r.h}px`;
}

/**
 * DOM overlay over the race canvas: one HUD per player's view, plus an "Overview" label.
 * `entrants` are the players and bots.
 */
export function createHud(container: HTMLElement, entrants: Array<Entrant>, race: Race) {
  const hud = div(container, "toy-hud kart-hud");
  const style = document.createElement("style");
  style.textContent = STYLE;
  hud.append(style);

  const views: Array<View> = race.players.map((k) => {
    const player = entrants.find((p) => p.id === k.id);
    const root = div(hud, "kart-hud-view");
    root.style.setProperty("--color", player?.color ?? NO_COLOR);
    const flash = div(root, "kart-hud-flash");
    const labels = Array.from({ length: LABELS.count }, () => div(root, "kart-hud-label"));
    const card = div(root, "toy-panel kart-hud-card");
    div(card, "kart-hud-name", player?.name ?? "");
    const row = div(card, "kart-hud-row");
    const item = div(row, "kart-hud-item");
    const place = div(row, "kart-hud-place");
    const lap = div(row, "kart-hud-lap");
    const banner = div(root, "toy-big kart-hud-banner");
    return {
      root,
      flash,
      labels,
      place,
      lap,
      item,
      banner,
      short: "",
      shortLeft: 0,
      finish: null,
      flashLeft: 0,
    };
  });
  const overview = div(hud, "toy-panel kart-hud-overview", "Overview");
  overview.style.display = "none";
  // Once for the whole screen, where the views meet.
  const how = div(hud, "toy-panel kart-hud-how");
  for (const [control, does] of HOW) {
    div(how, "", control).style.cssText = "color: var(--gold); text-align: right";
    div(how, "", does);
  }

  /** The view of a player's kart; none for a bot. */
  const viewOf = (kartId: string): View | undefined =>
    views[race.players.findIndex((k) => k.id === kartId)];
  const showShort = (v: View | undefined, text: string) => {
    if (!v) {
      return;
    }
    v.short = text;
    v.shortLeft = BANNER_TIME;
  };

  return {
    /** Positions each kart's HUD over its view rect and the label over the overview rect. */
    layout(rects: Array<Rect>, overviewRect: Rect | null = null): void {
      rects.forEach((r, i) => {
        cover(views[i].root, r);
        // Labels and banners scale with the view: ~35 px at full screen 900 px high.
        views[i].root.style.fontSize = `${Math.max(12, Math.min(r.h, r.w) / 26)}px`;
      });
      overview.style.display = overviewRect ? "" : "none";
      if (overviewRect) {
        overview.style.left = `${overviewRect.x}px`;
        overview.style.top = `${overviewRect.y}px`;
      }
    },

    update(events: Array<RaceEvent>, dt: number): void {
      for (const e of events) {
        if (e.type === "go") {
          views.forEach((v) => showShort(v, "GO!"));
        } else if (e.type === "lap" && e.lap < RACE.laps) {
          showShort(viewOf(e.kartId), e.lap === RACE.laps - 1 ? "FINAL LAP" : `LAP ${e.lap + 1}`);
        } else if (e.type === "finish") {
          const v = viewOf(e.kartId);
          if (v) {
            v.finish = `FINISH — ${formatPlace(e.place)}`;
          }
        } else if (e.type === "fall") {
          showShort(viewOf(e.kartId), "FELL!");
        } else if (e.type === "hit") {
          const v = viewOf(e.kartId);
          if (!v) {
            continue;
          }
          // Glow at the view's edges only, so the road ahead stays visible.
          const color = e.blocked ? PALETTE.aqua : PALETTE.brick;
          v.flash.style.background = `radial-gradient(ellipse at center, transparent 55%, ${color})`;
          v.flashLeft = FLASH_TIME;
        }
      }

      const counting = race.phase === "countdown";
      how.style.display = counting ? "" : "none";

      const order = race.standings();
      race.players.forEach((k, i) => {
        const v = views[i];
        v.shortLeft = Math.max(0, v.shortLeft - dt);
        v.flashLeft = Math.max(0, v.flashLeft - dt);

        setText(v.place, formatPlace(order.indexOf(k.id) + 1));
        setText(v.lap, `Lap ${Math.min(k.lap + 1, RACE.laps)}/${RACE.laps}`);
        setText(v.item, k.item ? ITEM_SYMBOL[k.item] : "");
        v.item.classList.toggle("held", !!k.item);
        const flash = `${(FLASH_PEAK * v.flashLeft) / FLASH_TIME}`;
        if (v.flash.style.opacity !== flash) {
          v.flash.style.opacity = flash;
        }

        let banner = "";
        if (v.finish !== null) {
          banner = v.finish;
        } else if (counting) {
          banner = `${Math.ceil(race.countdown)}`;
        } else if (v.shortLeft > 0) {
          banner = v.short;
        } else if (race.wrongWay(k.id)) {
          banner = "WRONG WAY";
        }
        v.banner.classList.toggle("count", counting);
        setText(v.banner, banner);
      });
    },

    /** Shows `labels` in player `index`'s view, smaller the further away. */
    label(index: number, labels: Array<Label>): void {
      views[index].labels.forEach((el, i) => {
        const l = labels[i];
        setText(el, l ? formatPlace(l.place) : "");
        if (l) {
          el.style.color = entrants.find((p) => p.id === l.kartId)?.color ?? NO_COLOR;
          el.style.left = `${l.x * 100}%`;
          el.style.top = `${l.y * 100}%`;
          el.style.fontSize = `${1.8 - (0.9 * l.distance) / LABELS.range}em`;
        }
      });
    },

    dispose(): void {
      hud.remove();
    },
  };
}
