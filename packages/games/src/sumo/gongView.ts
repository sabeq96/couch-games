import { Group, Mesh, MeshBasicMaterial, RingGeometry, Shape, ShapeGeometry } from "three";
import { PALETTE } from "@couch/theme";
import type { SumoMatch } from "./match.ts";
import { gongDiscGeometry, gongFrameGeometry } from "./props.ts";
import type { Look } from "./settings.ts";
import type { Part } from "./stage.ts";
import { sceneryMaterial } from "./stageShaders.ts";
import type { Shared } from "./stageShaders.ts";

const SWING = 1.2; // s the struck gong stays in sight, swinging
const ARROWS = 4;
const LIP = 0.9; // width of the glow inside the low edge, m
const SIZE = 1.25; // drawn a little larger than it stands, to be seen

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

/** The gong, and what shows which side of the platform is about to go down. */
export function createGong(group: Group, match: SumoMatch, look: Look, shared: Shared): Part {
  const gong = new Group();
  const frame = new Mesh(gongFrameGeometry(), sceneryMaterial(look, shared));
  const geometry = gongDiscGeometry();
  geometry.computeBoundingBox();
  // It swings about the top, where it hangs.
  const top = geometry.boundingBox!.max.y;
  const disc = new Mesh(geometry.translate(0, -top, 0), sceneryMaterial(look, shared));
  disc.position.y = top;
  frame.castShadow = disc.castShadow = true;
  gong.add(frame, disc);
  gong.visible = false;

  const paint = new MeshBasicMaterial({
    color: PALETTE.gold,
    transparent: true,
    depthWrite: false,
  });
  const marks = new Group();
  const shape = arrow();
  const arrows = Array.from({ length: ARROWS }, () => new Mesh(shape, paint));
  marks.add(...arrows);
  let lip: Mesh<RingGeometry, MeshBasicMaterial> | null = null;
  let lipRadius = 0;
  group.add(gong, marks);

  let struck = SWING;
  let grown = 0;
  let clock = 0;

  return {
    update(events, dt) {
      clock += dt;
      if (events.some((e) => e.type === "gong")) {
        struck = 0;
      }
      struck = Math.min(SWING, struck + dt);
      const { pos, tilt } = match.gong;
      if (pos) {
        gong.position.set(pos.x, 0, pos.y);
        // Between the centre and the camera: facing the centre alone it is seen edge on at the sides.
        const far = Math.hypot(pos.x, pos.y) || 1;
        gong.rotation.y = Math.atan2(-pos.x / far, 1.5 - pos.y / far);
      }
      gong.visible = pos !== null || struck < SWING;
      grown = gong.visible ? Math.min(1, grown + dt / 0.35) : 0;
      // Pops up, a little too far, and settles.
      gong.scale.setScalar(SIZE * Math.max(1e-3, grown + 0.25 * Math.sin(Math.PI * grown)));
      disc.rotation.x = 0.7 * Math.sin(struck * 14) * (1 - struck / SWING);

      marks.visible = tilt !== null;
      if (!tilt) {
        return;
      }
      if (lipRadius !== match.radius) {
        lipRadius = match.radius;
        if (lip) {
          marks.remove(lip);
          lip.geometry.dispose();
        }
        const ring = new RingGeometry(lipRadius - LIP, lipRadius, 48, 1, -0.6, 1.2);
        lip = new Mesh(ring.rotateX(-Math.PI / 2), paint);
        lip.position.y = 0.04;
        marks.add(lip);
      }
      // A turn about y goes the other way round from our angles.
      marks.rotation.y = -tilt.dir;
      arrows.forEach((a, i) => {
        // They march downhill, one after another.
        const t = (clock * 0.7 + i / ARROWS) % 1;
        a.position.set((t - 0.4) * match.radius, 0.05, 0);
        a.scale.setScalar(0.5 + 0.6 * Math.sin(Math.PI * t));
      });
      paint.opacity = tilt.warn > 0 ? 0.45 + 0.4 * Math.abs(Math.sin(clock * 7)) : 0.5;
    },
  };
}
