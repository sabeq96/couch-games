import { Group, Mesh, MeshBasicMaterial, RingGeometry, Shape, ShapeGeometry } from "three";
import { toyMaterial } from "../look.ts";
import { mergeModel } from "../yard/model.ts";
import { RADIUS, onFloor } from "./floor.ts";
import { LID } from "./lid.ts";
import type { SumoMatch } from "./match.ts";
import { MODELS } from "./models.ts";
import type { Part, Pull } from "./stage.ts";

const WARNING = "#ff2a00";
const SWING = 1.2; // s the struck lid stays in sight, swinging
const ARROWS = 4;
const LIP = 0.9; // width of the glow inside the low edge, m
const SIZE = 1.6; // drawn larger than it stands, to be seen from the couch

/** A flat chevron on the floor, pointing along +x. */
function arrow(): ShapeGeometry {
  const shape = new Shape();
  shape.moveTo(1, 0);
  for (const [x, y] of [
    [-0.2, 1.2],
    [-0.8, 1.2],
    [0.4, 0],
    [-0.8, -1.2],
    [-0.2, -1.2],
  ]) {
    shape.lineTo(x, y);
  }
  return new ShapeGeometry(shape).rotateX(-Math.PI / 2);
}

/** The pot lid, and what shows which side of the pizza is about to go down. */
export function createLid(group: Group, match: SumoMatch, pull: Pull): Part {
  const lid = new Group();
  const parts = MODELS.get("pot_lid");
  const paintwork = toyMaterial({ vertexColors: true });
  // The spoons stand; the lid and the knob on it swing between them.
  const frame = new Mesh(mergeModel(parts, { disc: null, glow_boss: null }), paintwork);
  const geometry = mergeModel(parts, { frame: null });
  geometry.computeBoundingBox();
  // It swings about the top, where it hangs.
  const top = geometry.boundingBox!.max.y;
  const disc = new Mesh(geometry.translate(0, -top, 0), paintwork.clone());
  disc.position.y = top;
  frame.castShadow = disc.castShadow = true;
  lid.add(frame, disc);
  lid.visible = false;

  const paint = new MeshBasicMaterial({
    // Gold is lost on cheese, and brown looks like a crack.
    color: WARNING,
    transparent: true,
    depthWrite: false,
  });
  const marks = new Group();
  const shape = arrow();
  const arrows = Array.from({ length: ARROWS }, () => new Mesh(shape, paint));
  marks.add(...arrows);
  const ring = new RingGeometry(RADIUS - LIP, RADIUS, 48, 1, -0.6, 1.2);
  const lip = new Mesh(ring.rotateX(-Math.PI / 2), paint);
  lip.position.y = 0.2;
  marks.add(lip);
  group.add(lid, marks);
  /** It stood on the slice, and goes with it. */
  let taken = false;

  let struck = SWING;
  let grown = 0;
  let clock = 0;
  let lastPull = 0;

  return {
    update(events, dt) {
      clock += dt;
      if (events.some((e) => e.type === "lid")) {
        struck = 0;
      }
      struck = Math.min(SWING, struck + dt);
      const { pos, tilt } = match.lid;
      const at = lid.position;
      if (match.sliced && !taken && lid.visible && struck >= SWING) {
        taken = !onFloor({ x: at.x, y: at.z }, true, LID.radius);
      }
      if (taken && (pos || pull.gone)) {
        taken = false;
      }
      if (taken) {
        at.x += pull.x - lastPull;
        at.y = pull.y;
      }
      lastPull = pull.x;
      if (pos) {
        lid.position.set(pos.x, 0, pos.y);
        // Between the centre and the camera: facing the centre alone it is seen edge on at the sides.
        const far = Math.hypot(pos.x, pos.y) || 1;
        lid.rotation.y = Math.atan2(-pos.x / far, 1.5 - pos.y / far);
      }
      lid.visible = pos !== null || taken || struck < SWING;
      grown = lid.visible ? Math.min(1, grown + dt / 0.35) : 0;
      // Pops up, a little too far, and settles.
      lid.scale.setScalar(SIZE * Math.max(1e-3, grown + 0.25 * Math.sin(Math.PI * grown)));
      disc.rotation.x = 0.7 * Math.sin(struck * 14) * (1 - struck / SWING);

      marks.visible = tilt !== null;
      if (!tilt) {
        return;
      }
      // A turn about y goes the other way round from our angles.
      marks.rotation.y = -tilt.dir;
      arrows.forEach((a, i) => {
        // They march downhill, one after another.
        const t = (clock * 0.7 + i / ARROWS) % 1;
        a.position.set((t - 0.4) * RADIUS, 0.05, 0);
        a.scale.setScalar(1 + 0.8 * Math.sin(Math.PI * t));
      });
      paint.opacity = tilt.warn > 0 ? 0.6 + 0.4 * Math.abs(Math.sin(clock * 7)) : 0.75;
    },
  };
}
