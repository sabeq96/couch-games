// A line round what can be used, so that it stands out from the ground: drawn over the picture, from
// a second one that holds only those things, each in the colour of its line.
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  NoBlending,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
} from "three";
import type { Camera, Scene, WebGLRenderer } from "three";

const LAYER = 1;
const WIDE = 2.6 / 1080; // of the picture's height
/** Where two lines meet, those who walk are drawn over places. */
export const RANK = { place: 0.5, piece: 1 };
export type Rank = keyof typeof RANK;

const materials = new Map<string, MeshBasicMaterial>();
/** What a thing is drawn with in the second picture: the colour of its line, and its rank as alpha. */
export function lineMaterial(color: string, rank: Rank): MeshBasicMaterial {
  const key = color + rank;
  let m = materials.get(key);
  if (!m) {
    m = new MeshBasicMaterial({
      color,
      opacity: RANK[rank],
      transparent: true,
      blending: NoBlending,
      toneMapped: false,
      side: 2,
    });
    materials.set(key, m);
  }
  return m;
}

/** Puts a line round `mesh`, or round `shape` where it stands. */
export function outlined(mesh: Mesh, color: string, rank: Rank, shape = mesh.geometry): Mesh {
  const line = new Mesh(shape, lineMaterial(color, rank));
  line.layers.set(LAYER);
  mesh.add(line);
  return line;
}

export function createOutline(renderer: WebGLRenderer) {
  const target = new WebGLRenderTarget(1, 1);
  const step = new Vector2();
  const material = new ShaderMaterial({
    uniforms: { things: { value: target.texture }, step: { value: step } },
    vertexShader: `
      varying vec2 at;
      void main() {
        at = position.xy * 0.5 + 0.5;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D things;
      uniform vec2 step;
      varying vec2 at;
      void main() {
        float own = texture2D(things, at).a;
        vec4 best = vec4(0.0);
        float hits = 0.0;
        for (int i = 0; i < 8; i++) {
          float angle = float(i) * 0.7853982;
          vec4 c = texture2D(things, at + vec2(cos(angle), sin(angle)) * step);
          if (c.a > own + 0.2) {
            hits += 1.0;
            if (c.a > best.a) best = c;
          }
        }
        if (hits == 0.0) discard;
        gl_FragColor = vec4(best.rgb, min(1.0, hits / 2.0));
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  // One triangle that covers the picture.
  const cover = new BufferGeometry().setAttribute(
    "position",
    new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  const quad = new Mesh(cover, material);
  quad.frustumCulled = false;
  const clear = new Color();

  return {
    resize() {
      const { x, y } = renderer.getDrawingBufferSize(new Vector2());
      target.setSize(x, y);
      step.set((WIDE * y) / x, WIDE);
    },
    /** Draws the lines over the picture `scene` has just been drawn to. */
    render(scene: Scene, camera: Camera) {
      const { background } = scene;
      const { autoClear } = renderer;
      renderer.getClearColor(clear);
      const alpha = renderer.getClearAlpha();
      scene.background = null;
      renderer.shadowMap.autoUpdate = false;
      camera.layers.set(LAYER);
      renderer.setClearColor(0, 0);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      camera.layers.set(0);
      renderer.autoClear = false;
      renderer.render(quad, camera);
      renderer.autoClear = autoClear;
      renderer.shadowMap.autoUpdate = true;
      renderer.setClearColor(clear, alpha);
      scene.background = background;
    },
    dispose() {
      target.dispose();
      material.dispose();
      cover.dispose();
      materials.forEach((m) => m.dispose());
      materials.clear();
    },
  };
}
