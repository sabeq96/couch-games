import type { IUniform, WebGLProgramParametersWithUniforms } from "three";

/**
 * Adds a bright edge, as if lit from behind, to a standard material: call from `onBeforeCompile`.
 * It takes the colour of the sky light, so it fits every setting, but never goes out, so shapes
 * stay readable in the dark.
 */
export function addRimLight(
  shader: WebGLProgramParametersWithUniforms,
  strength: IUniform<number>,
): void {
  shader.uniforms.uRim = strength;
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nuniform float uRim;")
    .replace(
      "#include <opaque_fragment>",
      /* glsl */ `
      float rimEdge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
      // More on what faces up: that is where the sky is.
      float rimUp = 0.55 + 0.45 * dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
      outgoingLight += rimEdge * rimUp * uRim * (irradiance * 0.45 + vec3(0.16, 0.17, 0.2));
      #include <opaque_fragment>`,
    );
}
