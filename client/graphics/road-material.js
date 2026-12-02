import * as T from 'three';
import { roadTexture } from './finishes.js';

// Keep the standard lighting, fog and colour management on one batched road mesh.
// The three vertex channels carry roughness, cross-road position and paint glow.
export function roadMaterial(p) {
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    map: roadTexture(p),
    side: T.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 roadFinish;
        varying vec3 vRoadFinish;`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        vRoadFinish = roadFinish;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRoadFinish;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        // A second, metre-scale sample of the same aggregate breaks up the
        // fine texture. Two soft, polished bands follow the road around bends.
        float aggregate = texture2D(map, vMapUv / 48.0).g - 0.84;
        float lateral = abs(2.0 * vRoadFinish.y - 1.0);
        float wear = 1.0 - smoothstep(0.015, 0.22, abs(lateral - 0.37 + aggregate * 0.2));
        diffuseColor.rgb *= (1.0 + aggregate * 0.46) * (1.0 - 0.16 * wear);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(vRoadFinish.x + aggregate * 0.14 - wear * 0.19, 0.12, 1.0);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vRoadFinish.z;`);
  };
  return material;
}
