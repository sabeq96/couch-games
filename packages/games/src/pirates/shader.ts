/** GLSL: smooth random values, 0…1. */
export const NOISE = /* glsl */ `
float hash(vec2 c) {
  return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5);
}
float noise(vec2 p) {
  vec2 c = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(c), hash(c + vec2(1.0, 0.0)), f.x),
    mix(hash(c + vec2(0.0, 1.0)), hash(c + vec2(1.0, 1.0)), f.x),
    f.y
  );
}`;
