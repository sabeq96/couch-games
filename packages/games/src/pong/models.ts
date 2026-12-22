import { modelSet } from "../stl.ts";
import ball from "../assets/ball/colors.json";
import paddle from "../assets/paddle/colors.json";
import wall from "../assets/wall/colors.json";

/** The models of pong, from the STL files in `../assets/`. */
export const MODELS = modelSet({ ball, paddle, wall });
