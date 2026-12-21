import { NO_COLOR } from "../colors.ts";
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

const STYLE = `
.kart-hud { position: absolute; inset: 0; pointer-events: none; overflow: hidden;
  font-family: system-ui, sans-serif; font-weight: 800; color: #fff;
  text-shadow: 0 0.08em 0.25em rgba(0,0,0,0.8), 0 0 0.1em #000; }
.kart-hud-view { position: absolute; box-sizing: border-box; border: 4px solid; }
.kart-hud-flash { position: absolute; inset: 0; opacity: 0; }
.kart-hud-label { position: absolute; transform: translate(-50%, -100%);
  font-style: italic; line-height: 1; }
.kart-hud-name { position: absolute; top: 0.5em; left: 0.7em; font-size: 1.2em; }
/* Starts below the launcher's Quit button (top-right, ~44 px tall), so it never hides place or lap. */
.kart-hud-standing { position: absolute; top: calc(0.3em + 48px); right: 0.7em; text-align: right; line-height: 1; }
.kart-hud-place { font-size: 2.8em; font-style: italic; }
.kart-hud-lap { font-size: 1.1em; margin-top: 0.3em; }
.kart-hud-item { position: absolute; bottom: 0.3em; left: 50%; transform: translateX(-50%);
  width: 1.6em; height: 1.6em; border-radius: 0.3em; font-size: 2.2em; line-height: 1; text-shadow: none;
  display: flex; align-items: center; justify-content: center;
  background: rgba(0,0,0,0.45); border: 0.08em solid rgba(255,255,255,0.85); }
.kart-hud-banner { position: absolute; top: 40%; left: 0; right: 0; transform: translateY(-50%);
  text-align: center; font-size: 3.6em; font-style: italic; letter-spacing: 0.04em; }
.kart-hud-overview { position: absolute; box-sizing: border-box; padding: 0.5em 0.7em; font-size: 1em; opacity: 0.85; }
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
  const hud = div(container, "kart-hud");
  const style = document.createElement("style");
  style.textContent = STYLE;
  hud.append(style);

  const views: Array<View> = race.players.map((k) => {
    const player = entrants.find((p) => p.id === k.id);
    const root = div(hud, "kart-hud-view");
    root.style.borderColor = player?.color ?? NO_COLOR;
    const flash = div(root, "kart-hud-flash");
    const labels = Array.from({ length: LABELS.count }, () => div(root, "kart-hud-label"));
    div(root, "kart-hud-name", player?.name ?? "");
    const standing = div(root, "kart-hud-standing");
    const place = div(standing, "kart-hud-place");
    const lap = div(standing, "kart-hud-lap");
    const item = div(root, "kart-hud-item");
    const banner = div(root, "kart-hud-banner");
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
  const overview = div(hud, "kart-hud-overview", "Overview");
  overview.style.display = "none";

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
        // Text scales with the view: ~35 px at full height on a 900 px screen.
        views[i].root.style.fontSize = `${Math.max(12, r.h / 26)}px`;
      });
      overview.style.display = overviewRect ? "" : "none";
      if (overviewRect) {
        cover(overview, overviewRect);
        overview.style.fontSize = `${Math.max(12, overviewRect.h / 26)}px`;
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
          const color = e.blocked ? "#3fa7ff" : "#ff2a2a";
          v.flash.style.background = `radial-gradient(ellipse at center, transparent 55%, ${color})`;
          v.flashLeft = FLASH_TIME;
        }
      }

      const order = race.standings();
      race.players.forEach((k, i) => {
        const v = views[i];
        v.shortLeft = Math.max(0, v.shortLeft - dt);
        v.flashLeft = Math.max(0, v.flashLeft - dt);

        setText(v.place, formatPlace(order.indexOf(k.id) + 1));
        setText(v.lap, `Lap ${Math.min(k.lap + 1, RACE.laps)}/${RACE.laps}`);
        setText(v.item, k.item ? ITEM_SYMBOL[k.item] : "");
        const flash = `${(FLASH_PEAK * v.flashLeft) / FLASH_TIME}`;
        if (v.flash.style.opacity !== flash) {
          v.flash.style.opacity = flash;
        }

        let banner = "";
        if (v.finish !== null) {
          banner = v.finish;
        } else if (race.phase === "countdown") {
          banner = `${Math.ceil(race.countdown)}`;
        } else if (v.shortLeft > 0) {
          banner = v.short;
        } else if (race.wrongWay(k.id)) {
          banner = "WRONG WAY";
        }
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
