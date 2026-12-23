import { modelSet } from "../stl.ts";
import archerPiece from "../assets/archer_piece/colors.json";
import barracks from "../assets/barracks/colors.json";
import caravanWagon from "../assets/caravan_wagon/colors.json";
import innerWall from "../assets/castle_inner_wall/colors.json";
import outerWall from "../assets/castle_outer_wall/colors.json";
import cavalryPiece from "../assets/cavalry_piece/colors.json";
import dwarfBank from "../assets/dwarf_bank/colors.json";
import elfCity from "../assets/elf_city/colors.json";
import gemMine from "../assets/gem_mine/colors.json";
import tradecamp from "../assets/goblin_tradecamp/colors.json";
import goldMine from "../assets/gold_mine/colors.json";
import hoardDragon from "../assets/hoard_dragon/colors.json";
import kingPiece from "../assets/king_piece/colors.json";
import rowingBoat from "../assets/rowing_boat/colors.json";
import spearmanPiece from "../assets/spearman_piece/colors.json";
import tavern from "../assets/tavern/colors.json";
import cactus from "../assets/tile_desert_cactus/colors.json";
import dunes from "../assets/tile_desert_dunes/colors.json";
import desertRocks from "../assets/tile_desert_rocks/colors.json";
import circle from "../assets/tile_grass_circle/colors.json";
import flowers from "../assets/tile_grass_flowers/colors.json";
import meadow from "../assets/tile_grass_meadow/colors.json";
import stones from "../assets/tile_grass_stones/colors.json";
import stump from "../assets/tile_grass_stump/colors.json";
import rockyHill from "../assets/tile_hills_rocky/colors.json";
import roundHill from "../assets/tile_hills_round/colors.json";
import terracedHill from "../assets/tile_hills_terraced/colors.json";
import peaks from "../assets/tile_mountain_peaks/colors.json";
import twin from "../assets/tile_mountain_twin/colors.json";
import waterfall from "../assets/tile_mountain_waterfall/colors.json";
import firs from "../assets/tile_woods_firs/colors.json";
import mixed from "../assets/tile_woods_mixed/colors.json";
import oaks from "../assets/tile_woods_oaks/colors.json";
import toyCastle from "../assets/toy_castle/colors.json";
import tunnelCave from "../assets/tunnel_cave/colors.json";
import woodenBridge from "../assets/wooden_bridge/colors.json";

const colors = {
  archer_piece: archerPiece,
  barracks,
  caravan_wagon: caravanWagon,
  castle_inner_wall: innerWall,
  castle_outer_wall: outerWall,
  cavalry_piece: cavalryPiece,
  dwarf_bank: dwarfBank,
  elf_city: elfCity,
  gem_mine: gemMine,
  goblin_tradecamp: tradecamp,
  gold_mine: goldMine,
  hoard_dragon: hoardDragon,
  king_piece: kingPiece,
  rowing_boat: rowingBoat,
  spearman_piece: spearmanPiece,
  tavern,
  tile_desert_cactus: cactus,
  tile_desert_dunes: dunes,
  tile_desert_rocks: desertRocks,
  tile_grass_circle: circle,
  tile_grass_flowers: flowers,
  tile_grass_meadow: meadow,
  tile_grass_stones: stones,
  tile_grass_stump: stump,
  tile_hills_rocky: rockyHill,
  tile_hills_round: roundHill,
  tile_hills_terraced: terracedHill,
  tile_mountain_peaks: peaks,
  tile_mountain_twin: twin,
  tile_mountain_waterfall: waterfall,
  tile_woods_firs: firs,
  tile_woods_mixed: mixed,
  tile_woods_oaks: oaks,
  toy_castle: toyCastle,
  tunnel_cave: tunnelCave,
  wooden_bridge: woodenBridge,
};
export type Asset = keyof typeof colors;

/** The models of the game, from the STL files in `../assets/`. */
export const MODELS = modelSet(colors);
