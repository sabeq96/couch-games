import { modelSet } from "../stl.ts";
import gummyBearColors from "../assets/gummy_bear/colors.json";
import ballColors from "../assets/ball/colors.json";
import bananaColors from "../assets/banana/colors.json";
import bucketColors from "../assets/bucket/colors.json";
import bushColors from "../assets/bush/colors.json";
import bushyColors from "../assets/bushy/colors.json";
import pineappleColors from "../assets/pineapple/colors.json";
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
import catLeapColors from "../assets/cat_leap/colors.json";
import tyreTunnelColors from "../assets/tyre_tunnel/colors.json";
import mouseShedColors from "../assets/mouse_shed/colors.json";
import gardenBenchColors from "../assets/garden_bench/colors.json";
import clayPotColors from "../assets/clay_pot/colors.json";
import gardenGnomeColors from "../assets/garden_gnome/colors.json";
import bigTreeColors from "../assets/big_tree/colors.json";
import tyreSwingColors from "../assets/tyre_swing/colors.json";
import wheelbarrowColors from "../assets/wheelbarrow/colors.json";
import lawnmowerColors from "../assets/lawnmower/colors.json";
import barbecueColors from "../assets/barbecue/colors.json";
import houseWallColors from "../assets/house_wall/colors.json";
import washingLineColors from "../assets/washing_line/colors.json";

const colors = {
  cat_leap: catLeapColors,
  tyre_tunnel: tyreTunnelColors,
  mouse_shed: mouseShedColors,
  garden_bench: gardenBenchColors,
  clay_pot: clayPotColors,
  garden_gnome: gardenGnomeColors,
  big_tree: bigTreeColors,
  tyre_swing: tyreSwingColors,
  wheelbarrow: wheelbarrowColors,
  lawnmower: lawnmowerColors,
  barbecue: barbecueColors,
  house_wall: houseWallColors,
  washing_line: washingLineColors,
  ball: ballColors,
  banana: bananaColors,
  bucket: bucketColors,
  bush: bushColors,
  bushy: bushyColors,
  cat: catColors,
  pineapple: pineappleColors,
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
