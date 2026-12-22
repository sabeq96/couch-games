// The models that stand in the yard. A game in it puts these into its own model set.
import bush from "../assets/bush/colors.json";
import fence from "../assets/fence/colors.json";
import flowers from "../assets/flowers/colors.json";
import house from "../assets/house/colors.json";
import paperLantern from "../assets/paper_lantern/colors.json";
import round from "../assets/round/colors.json";
import sneaker from "../assets/sneaker/colors.json";

export const YARD_MODELS = {
  bush,
  fence,
  flowers,
  house,
  paper_lantern: paperLantern,
  round,
  sneaker,
};
export type YardModel = keyof typeof YARD_MODELS;
