// What every game's HTML over its picture is made of: see DESIGN.md, "Interface".
import { FONT, PALETTE } from "@couch/theme";

/**
 * Put first in a game's HUD style. The root has `toy-hud`; sizes are in `--u`; a box is `toy-panel`,
 * coloured by `--color` when it is a player's; `toy-big` is a countdown or a call in the middle.
 */
export const HUD_STYLE = `
.toy-hud { --u: min(1vh, 0.62vw); --wood: ${PALETTE.wood}; --cream: ${PALETTE.cream}; --gold: ${PALETTE.gold};
  --brick: ${PALETTE.brick}; --shadow: 0 calc(0.6 * var(--u)) 0 rgb(0 0 0 / 0.3); position: absolute; inset: 0;
  pointer-events: none; overflow: hidden; color: var(--cream); font-family: ${FONT}; font-weight: 800; line-height: 1.1; }
.toy-panel { box-sizing: border-box; background: var(--wood); border: calc(0.5 * var(--u)) solid var(--color, var(--wood));
  border-radius: calc(1.4 * var(--u)); box-shadow: var(--shadow); }
.toy-big { font-weight: 900; -webkit-text-stroke: calc(1.6 * var(--u)) var(--wood); paint-order: stroke fill; }
@media (prefers-reduced-motion: reduce) { .toy-hud * { animation: none !important; transition: none !important; } }
`;
