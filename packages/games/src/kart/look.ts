import { Color, Vector3 } from "three";
import type { Conditions, Weather } from "../home/conditions.ts";
import { lightOf } from "../home/light.ts";

/** Light and air of one race: the house's shared light, with the yard's haze. */
export interface Look {
  /** Toward the sun or the moon. */
  sunDir: Vector3;
  sun: { color: string; strength: number };
  /** Soft light from above and off the ground. */
  sky: { above: string; below: string; strength: number };
  /** The sky behind everything, also the colour of the haze. */
  horizon: Color;
  /** Haze on the side of the sun. */
  glow: Color;
  /** m from the camera over which things fade into the haze. */
  fog: readonly [number, number];
}

const FOG: Record<Weather, readonly [number, number]> = {
  clear: [220, 460],
  overcast: [180, 420],
  rain: [140, 360],
  snow: [120, 330],
};

export function lookOf(conditions: Conditions): Look {
  const light = lightOf(conditions);
  const [x, y, z] = light.sun.from;
  return {
    // Never low, so no shadow is long enough to be taken for a thing on the road.
    sunDir: new Vector3(x, Math.max(y, 0.75), z).normalize(),
    sun: light.sun,
    sky: light.sky,
    horizon: new Color(light.background),
    glow: new Color(light.sun.color),
    fog: FOG[conditions.weather],
  };
}
