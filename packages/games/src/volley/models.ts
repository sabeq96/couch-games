import { modelSet } from "../stl.ts";
import ball from "../assets/ball/colors.json";
import beachPlayer from "../assets/beach_player/colors.json";
import coconut from "../assets/coconut/colors.json";
import crab from "../assets/crab/colors.json";
import netPost from "../assets/net_post/colors.json";
import palm from "../assets/palm/colors.json";
import palmIsland from "../assets/palm_island/colors.json";

/** The models of beach volley, from the STL files in `../assets/`. */
export const MODELS = modelSet({
  ball,
  beach_player: beachPlayer,
  coconut,
  crab,
  net_post: netPost,
  palm,
  palm_island: palmIsland,
});
