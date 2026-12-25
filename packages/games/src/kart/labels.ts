import { Vector3 } from "three";
import type { PerspectiveCamera } from "three";
import type { KartPose } from "./pose.ts";
import type { Race } from "./race.ts";
import { surfaceHeight } from "./terrain.ts";
import { inTheWay } from "./views.ts";

/**
 * Karts labelled per view, how far away (m) they may be, height (m) of a label over the road, and
 * the room a label needs as fractions of the view.
 */
export const LABELS = { count: 3, range: 60, height: 2, room: { x: 0.1, y: 0.07 } };

export interface Label {
  kartId: string;
  place: number;
  /** Position in the view, 0…1 from its top-left. */
  x: number;
  y: number;
  /** m from the viewer's kart. */
  distance: number;
}

const at = new Vector3();

/** Places to show above the nearest other karts `camera` sees, nearest first, none overlapping. */
export function placeLabels(
  camera: PerspectiveCamera,
  viewer: string,
  race: Race,
  poses: ReadonlyArray<KartPose>,
): Array<Label> {
  const me = race.karts.find((k) => k.id === viewer)!;
  const order = race.standings();
  camera.updateMatrixWorld();
  const seen = race.karts
    .flatMap((k, i) => {
      const distance = Math.hypot(k.pos.x - me.pos.x, k.pos.y - me.pos.y);
      if (k === me || k.fall > 0 || distance > LABELS.range) {
        return [];
      }
      at.set(k.pos.x, surfaceHeight(k.along, k.cut), k.pos.y);
      if (inTheWay(camera.position, at)) {
        return [];
      }
      at.y += poses[i].lift + LABELS.height;
      at.project(camera);
      if (Math.abs(at.x) > 1 || Math.abs(at.y) > 1 || Math.abs(at.z) > 1) {
        return [];
      }
      const place = order.indexOf(k.id) + 1;
      return [{ kartId: k.id, place, x: (at.x + 1) / 2, y: (1 - at.y) / 2, distance }];
    })
    .sort((a, b) => a.distance - b.distance);
  const shown: Array<Label> = [];
  for (const l of seen) {
    const { x, y } = LABELS.room;
    const free = shown.every((s) => Math.abs(s.x - l.x) > x || Math.abs(s.y - l.y) > y);
    if (free && shown.length < LABELS.count) {
      shown.push(l);
    }
  }
  return shown;
}
