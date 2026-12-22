import { modelSet } from "../stl.ts";
import chunk from "./models/chunk/colors.json";
import drum from "./models/drum/colors.json";
import islet from "./models/islet/colors.json";
import maple from "./models/maple/colors.json";
import pagoda from "./models/pagoda/colors.json";
import paperLantern from "./models/paper_lantern/colors.json";
import peak from "./models/peak/colors.json";
import pickupGiant from "./models/pickup_giant/colors.json";
import pickupIce from "./models/pickup_ice/colors.json";
import pickupShockwave from "./models/pickup_shockwave/colors.json";
import pickupSpikes from "./models/pickup_spikes/colors.json";
import pine from "./models/pine/colors.json";
import stoneLantern from "./models/stone_lantern/colors.json";
import torii from "./models/torii/colors.json";
import wrestler from "./models/wrestler/colors.json";

const colors = {
  chunk,
  drum,
  islet,
  maple,
  pagoda,
  paper_lantern: paperLantern,
  peak,
  pickup_giant: pickupGiant,
  pickup_ice: pickupIce,
  pickup_shockwave: pickupShockwave,
  pickup_spikes: pickupSpikes,
  pine,
  stone_lantern: stoneLantern,
  torii,
  wrestler,
};

/** The models of sumo, from the STL files in `models/`. */
export const MODELS = modelSet(
  colors,
  (asset, part) => new URL(`./models/${asset}/${part}.stl`, import.meta.url),
);
