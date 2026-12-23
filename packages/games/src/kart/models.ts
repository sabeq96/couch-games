import { modelSet } from "../stl.ts";
import gummyBearColors from "../assets/gummy_bear/colors.json";
import ballColors from "../assets/ball/colors.json";
import bananaColors from "../assets/banana/colors.json";
import bucketColors from "../assets/bucket/colors.json";
import bushColors from "../assets/bush/colors.json";
import bushyColors from "../assets/bushy/colors.json";
import catColors from "../assets/cat/colors.json";
import daisyColors from "../assets/daisy/colors.json";
import dumpTruckColors from "../assets/dump_truck/colors.json";
import flagColors from "../assets/flag/colors.json";
import flipFlopColors from "../assets/flip_flop/colors.json";
import flowersColors from "../assets/flowers/colors.json";
import herbPotColors from "../assets/herb_pot/colors.json";
import lemonadeColors from "../assets/lemonade/colors.json";
import mugColors from "../assets/mug/colors.json";
import mushroomColors from "../assets/mushroom/colors.json";
import mysteryBoxColors from "../assets/mystery_box/colors.json";
import paperLanternColors from "../assets/paper_lantern/colors.json";
import picketFenceColors from "../assets/picket_fence/colors.json";
import potatoColors from "../assets/potato/colors.json";
import rcBuggyColors from "../assets/rc_buggy/colors.json";
import rcWheelColors from "../assets/rc_wheel/colors.json";
import roundColors from "../assets/round/colors.json";
import sandcastleColors from "../assets/sandcastle/colors.json";
import sneakerColors from "../assets/sneaker/colors.json";
import swingGateColors from "../assets/swing_gate/colors.json";
import tomatoColors from "../assets/tomato/colors.json";
import toySpadeColors from "../assets/toy_spade/colors.json";
import wateringCanColors from "../assets/watering_can/colors.json";

const colors = {
  ball: ballColors,
  banana: bananaColors,
  bucket: bucketColors,
  bush: bushColors,
  bushy: bushyColors,
  cat: catColors,
  daisy: daisyColors,
  dump_truck: dumpTruckColors,
  flag: flagColors,
  flip_flop: flipFlopColors,
  flowers: flowersColors,
  gummy_bear: gummyBearColors,
  herb_pot: herbPotColors,
  lemonade: lemonadeColors,
  mug: mugColors,
  mushroom: mushroomColors,
  mystery_box: mysteryBoxColors,
  paper_lantern: paperLanternColors,
  picket_fence: picketFenceColors,
  potato: potatoColors,
  rc_buggy: rcBuggyColors,
  rc_wheel: rcWheelColors,
  round: roundColors,
  sandcastle: sandcastleColors,
  sneaker: sneakerColors,
  swing_gate: swingGateColors,
  tomato: tomatoColors,
  toy_spade: toySpadeColors,
  watering_can: wateringCanColors,
};

/** The models of kart, from the STL files in `../assets/`. */
export const MODELS = modelSet(colors);
export type Model = keyof typeof colors;
