import { modelSet } from "../stl.ts";
import adobeColors from "../assets/adobe/colors.json";
import balloonColors from "../assets/balloon/colors.json";
import bananaColors from "../assets/banana/colors.json";
import barnColors from "../assets/barn/colors.json";
import barrierColors from "../assets/barrier/colors.json";
import birchColors from "../assets/birch/colors.json";
import boulderColors from "../assets/boulder/colors.json";
import bushColors from "../assets/bush/colors.json";
import bushyColors from "../assets/bushy/colors.json";
import cabinColors from "../assets/cabin/colors.json";
import cactusColors from "../assets/cactus/colors.json";
import carColors from "../assets/car/colors.json";
import chevronColors from "../assets/chevron/colors.json";
import churchColors from "../assets/church/colors.json";
import fansColors from "../assets/fans/colors.json";
import fenceColors from "../assets/fence/colors.json";
import flagColors from "../assets/flag/colors.json";
import flowersColors from "../assets/flowers/colors.json";
import fountainColors from "../assets/fountain/colors.json";
import gantryColors from "../assets/gantry/colors.json";
import grandstandColors from "../assets/grandstand/colors.json";
import haystackColors from "../assets/haystack/colors.json";
import houseColors from "../assets/house/colors.json";
import iceColors from "../assets/ice/colors.json";
import jumpArchColors from "../assets/jump_arch/colors.json";
import kartColors from "../assets/kart/colors.json";
import kartWheelColors from "../assets/kart_wheel/colors.json";
import lampPostColors from "../assets/lamp_post/colors.json";
import mesaColors from "../assets/mesa/colors.json";
import mysteryBoxColors from "../assets/mystery_box/colors.json";
import obeliskColors from "../assets/obelisk/colors.json";
import palmColors from "../assets/palm/colors.json";
import pineColors from "../assets/pine/colors.json";
import poplarColors from "../assets/poplar/colors.json";
import pyramidColors from "../assets/pyramid/colors.json";
import rockColors from "../assets/rock/colors.json";
import roundColors from "../assets/round/colors.json";
import scrubColors from "../assets/scrub/colors.json";
import shopColors from "../assets/shop/colors.json";
import snowmanColors from "../assets/snowman/colors.json";
import snowpineColors from "../assets/snowpine/colors.json";
import snowrockColors from "../assets/snowrock/colors.json";
import stallColors from "../assets/stall/colors.json";
import statueColors from "../assets/statue/colors.json";
import stonesColors from "../assets/stones/colors.json";
import towerColors from "../assets/tower/colors.json";
import tyresColors from "../assets/tyres/colors.json";
import windmillColors from "../assets/windmill/colors.json";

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

/** The models of kart, from the STL files in `../assets/`. */
export const MODELS = modelSet(colors);
export type Model = keyof typeof colors;
