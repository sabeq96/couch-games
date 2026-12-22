import { Color, MeshBasicMaterial } from "three";
import { PALETTE } from "@couch/theme";
import type { WorldMesh } from "./mesh.ts";
import { OVER_GROUND, Tris, side } from "./mesh.ts";
import { PAD, PADS } from "./track.ts";

const BASE = new Color(PALETTE.brick);
const GLOW = new Color(PALETTE.honey);
const ARROW = { step: 2, reach: 1, thick: 0.7, inset: 0.25 }; // m

/** Boost pads: gold arrows pointing forward on a brick plate, unlit so they stay bright at night. */
export function buildPads(): WorldMesh {
  const t = new Tris();
  for (const { along, lateral } of PADS) {
    const start = along - PAD.length / 2;
    const half = PAD.width / 2;
    const at = (ahead: number, right: number, y: number) => side(start + ahead, lateral + right, y);
    // In 1 m pieces, so the plate follows a hill.
    for (let a = 0; a < PAD.length; a++) {
      t.quad(
        at(a, -half, 0.06),
        at(a, half, 0.06),
        at(a + 1, half, 0.06),
        at(a + 1, -half, 0.06),
        BASE,
      );
    }
    const { step, reach, thick, inset } = ARROW;
    const w = half - inset;
    for (let a = inset; a + reach + thick <= PAD.length; a += step) {
      const tip = at(a + reach, 0, 0.08);
      const top = at(a + reach + thick, 0, 0.08);
      t.quad(at(a, -w, 0.08), tip, top, at(a + thick, -w, 0.08), GLOW);
      t.quad(tip, at(a, w, 0.08), at(a + thick, w, 0.08), top, GLOW);
    }
  }
  return t.mesh(new MeshBasicMaterial({ vertexColors: true, ...OVER_GROUND }));
}
