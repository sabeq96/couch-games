import { modelSet } from "../stl.ts";
import chunk from "../assets/chunk/colors.json";
import drum from "../assets/drum/colors.json";
import islet from "../assets/islet/colors.json";
import maple from "../assets/maple/colors.json";
import pagoda from "../assets/pagoda/colors.json";
import paperLantern from "../assets/paper_lantern/colors.json";
import peak from "../assets/peak/colors.json";
import pickupGiant from "../assets/pickup_giant/colors.json";
import pickupIce from "../assets/pickup_ice/colors.json";
import pickupShockwave from "../assets/pickup_shockwave/colors.json";
import pickupSpikes from "../assets/pickup_spikes/colors.json";
import frostedPine from "../assets/frosted_pine/colors.json";
import stoneLantern from "../assets/stone_lantern/colors.json";
import torii from "../assets/torii/colors.json";
import wrestler from "../assets/wrestler/colors.json";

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
  frosted_pine: frostedPine,
  stone_lantern: stoneLantern,
  torii,
  wrestler,
};

/** The models of sumo, from the STL files in `../assets/`. */
export const MODELS = modelSet(colors);
