import { kartPreview } from "./kart/preview.ts";
import { piratesPreview } from "./pirates/preview.ts";
import { pongPreview } from "./pong/preview.ts";
import type { GamePreview } from "./preview.ts";
import { sumoPreview } from "./sumo/preview.ts";

export type { GamePreview, Picked, PreviewChoice, PreviewScene } from "./preview.ts";

export const previews: Array<GamePreview> = [kartPreview, sumoPreview, piratesPreview, pongPreview];
