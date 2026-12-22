import { modelSet } from "../stl.ts";
import adobeColors from "./models/adobe/colors.json";
import balloonColors from "./models/balloon/colors.json";
import bananaColors from "./models/banana/colors.json";
import barnColors from "./models/barn/colors.json";
import barrierColors from "./models/barrier/colors.json";
import birchColors from "./models/birch/colors.json";
import boulderColors from "./models/boulder/colors.json";
import bushColors from "./models/bush/colors.json";
import bushyColors from "./models/bushy/colors.json";
import cabinColors from "./models/cabin/colors.json";
import cactusColors from "./models/cactus/colors.json";
import carColors from "./models/car/colors.json";
import chevronColors from "./models/chevron/colors.json";
import churchColors from "./models/church/colors.json";
import fansColors from "./models/fans/colors.json";
import fenceColors from "./models/fence/colors.json";
import flagColors from "./models/flag/colors.json";
import flowersColors from "./models/flowers/colors.json";
import fountainColors from "./models/fountain/colors.json";
import gantryColors from "./models/gantry/colors.json";
import grandstandColors from "./models/grandstand/colors.json";
import haystackColors from "./models/haystack/colors.json";
import houseColors from "./models/house/colors.json";
import iceColors from "./models/ice/colors.json";
import jumpArchColors from "./models/jump_arch/colors.json";
import kartColors from "./models/kart/colors.json";
import kartWheelColors from "./models/kart_wheel/colors.json";
import lampPostColors from "./models/lamp_post/colors.json";
import mesaColors from "./models/mesa/colors.json";
import mysteryBoxColors from "./models/mystery_box/colors.json";
import obeliskColors from "./models/obelisk/colors.json";
import palmColors from "./models/palm/colors.json";
import pineColors from "./models/pine/colors.json";
import poplarColors from "./models/poplar/colors.json";
import pyramidColors from "./models/pyramid/colors.json";
import rockColors from "./models/rock/colors.json";
import roundColors from "./models/round/colors.json";
import scrubColors from "./models/scrub/colors.json";
import shopColors from "./models/shop/colors.json";
import snowmanColors from "./models/snowman/colors.json";
import snowpineColors from "./models/snowpine/colors.json";
import snowrockColors from "./models/snowrock/colors.json";
import stallColors from "./models/stall/colors.json";
import statueColors from "./models/statue/colors.json";
import stonesColors from "./models/stones/colors.json";
import towerColors from "./models/tower/colors.json";
import tyresColors from "./models/tyres/colors.json";
import windmillColors from "./models/windmill/colors.json";

const colors = {
  adobe: adobeColors,
  balloon: balloonColors,
  banana: bananaColors,
  barn: barnColors,
  barrier: barrierColors,
  birch: birchColors,
  boulder: boulderColors,
  bush: bushColors,
  bushy: bushyColors,
  cabin: cabinColors,
  cactus: cactusColors,
  car: carColors,
  chevron: chevronColors,
  church: churchColors,
  fans: fansColors,
  fence: fenceColors,
  flag: flagColors,
  flowers: flowersColors,
  fountain: fountainColors,
  gantry: gantryColors,
  grandstand: grandstandColors,
  haystack: haystackColors,
  house: houseColors,
  ice: iceColors,
  jump_arch: jumpArchColors,
  kart: kartColors,
  kart_wheel: kartWheelColors,
  lamp_post: lampPostColors,
  mesa: mesaColors,
  mystery_box: mysteryBoxColors,
  obelisk: obeliskColors,
  palm: palmColors,
  pine: pineColors,
  poplar: poplarColors,
  pyramid: pyramidColors,
  rock: rockColors,
  round: roundColors,
  scrub: scrubColors,
  shop: shopColors,
  snowman: snowmanColors,
  snowpine: snowpineColors,
  snowrock: snowrockColors,
  stall: stallColors,
  statue: statueColors,
  stones: stonesColors,
  tower: towerColors,
  tyres: tyresColors,
  windmill: windmillColors,
};

/** The models of kart, from the STL files in `models/`. */
export const MODELS = modelSet(
  colors,
  (asset, part) => new URL(`./models/${asset}/${part}.stl`, import.meta.url),
);
export type Model = keyof typeof colors;
