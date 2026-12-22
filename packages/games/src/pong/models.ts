import { modelSet } from "../stl.ts";
import ball from "./models/ball/colors.json";
import paddle from "./models/paddle/colors.json";
import wall from "./models/wall/colors.json";

/** The models of pong, from the STL files in `models/`. */
export const MODELS = modelSet(
  { ball, paddle, wall },
  (asset, part) => new URL(`./models/${asset}/${part}.stl`, import.meta.url),
);
