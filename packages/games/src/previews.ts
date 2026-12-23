import { games } from "./index.ts";
import { watchGame } from "./watch.ts";

export type { GamePreview, Picked, PreviewChoice, PreviewScene } from "./preview.ts";

export const previews = games.map(watchGame);
