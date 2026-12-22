import { modelSet } from "../stl.ts";
import ball from "../assets/ball/colors.json";
import bucket from "../assets/bucket/colors.json";
import cat from "../assets/cat/colors.json";
import crab from "../assets/crab/colors.json";
import daisy from "../assets/daisy/colors.json";
import dumpTruck from "../assets/dump_truck/colors.json";
import flipFlop from "../assets/flip_flop/colors.json";
import gummyBear from "../assets/gummy_bear/colors.json";
import paperLantern from "../assets/paper_lantern/colors.json";
import potato from "../assets/potato/colors.json";
import sandcastle from "../assets/sandcastle/colors.json";
import toySpade from "../assets/toy_spade/colors.json";

/** The models of beach volley, from the STL files in `../assets/`. */
export const MODELS = modelSet({
  ball,
  bucket,
  cat,
  crab,
  daisy,
  dump_truck: dumpTruck,
  flip_flop: flipFlop,
  gummy_bear: gummyBear,
  paper_lantern: paperLantern,
  potato,
  sandcastle,
  toy_spade: toySpade,
});
