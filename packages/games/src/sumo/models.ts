import { modelSet } from "../stl.ts";
import anchovy from "../assets/anchovy/colors.json";
import anchovyTin from "../assets/anchovy_tin/colors.json";
import breadBin from "../assets/bread_bin/colors.json";
import cat from "../assets/cat/colors.json";
import flourBag from "../assets/flour_bag/colors.json";
import herbPot from "../assets/herb_pot/colors.json";
import lemonade from "../assets/lemonade/colors.json";
import mushroom from "../assets/mushroom/colors.json";
import pineapple from "../assets/pineapple/colors.json";
import potLid from "../assets/pot_lid/colors.json";
import rollingPin from "../assets/rolling_pin/colors.json";
import sauceBottle from "../assets/sauce_bottle/colors.json";
import tomato from "../assets/tomato/colors.json";

const colors = {
  anchovy,
  anchovy_tin: anchovyTin,
  bread_bin: breadBin,
  cat,
  flour_bag: flourBag,
  herb_pot: herbPot,
  lemonade,
  mushroom,
  pineapple,
  pot_lid: potLid,
  rolling_pin: rollingPin,
  sauce_bottle: sauceBottle,
  tomato,
};

/** The models of sumo, from the STL files in `../assets/`. */
export const MODELS = modelSet(colors);
