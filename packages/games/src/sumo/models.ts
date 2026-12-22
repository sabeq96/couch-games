import { modelSet } from "../stl.ts";
import anchovy from "../assets/anchovy/colors.json";
import anchovyTin from "../assets/anchovy_tin/colors.json";
import cat from "../assets/cat/colors.json";
import herbPot from "../assets/herb_pot/colors.json";
import lemonade from "../assets/lemonade/colors.json";
import mushroom from "../assets/mushroom/colors.json";
import pineapple from "../assets/pineapple/colors.json";
import potLid from "../assets/pot_lid/colors.json";
import sauceBottle from "../assets/sauce_bottle/colors.json";
import { YARD_MODELS } from "../yard/models.ts";

const colors = {
  ...YARD_MODELS,
  anchovy,
  anchovy_tin: anchovyTin,
  cat,
  herb_pot: herbPot,
  lemonade,
  mushroom,
  pineapple,
  pot_lid: potLid,
  sauce_bottle: sauceBottle,
};

/** The models of sumo, from the STL files in `../assets/`. */
export const MODELS = modelSet(colors);
