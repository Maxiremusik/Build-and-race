import * as T from 'three';
import { brakeLightsOn } from './car-lights.js';
import { ghostMaterials } from './car-model.js';
import { tailGain } from './primitives.js';

// One distant silhouette with its own copy of the colours: paint and brake
// lamps are written into the vertices, so all far cars share a material.
export function makeFarCar(palette, rig, ghost) {
  if (ghost) {
    const mesh = new T.Mesh(rig.userData.kit.geometry('far'), ghostMaterials(palette).skin);
    mesh.userData.keepsShadow = true;
    mesh.userData.rig = rig;
    return mesh;
  }
  if (!palette.materials.has('far-car')) {
    const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: .38, metalness: .1 });
    // Tail lamps shine by themselves. The headlights behind must not bleach them.
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'attribute float lamp; varying float vLamp;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vLamp = lamp;');
      shader.fragmentShader = 'varying float vLamp;\n' + shader.fragmentShader
        .replace('#include <opaque_fragment>', `outgoingLight = mix(outgoingLight, vColor.rgb * ${tailGain}, vLamp);\n#include <opaque_fragment>`);
    };
    palette.materials.set('far-car', material);
  }
  const mesh = new T.Mesh(new T.BufferGeometry(), palette.materials.get('far-car'));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.userData.ownsGeo = true;
  Object.assign(mesh.userData, { rig, braking: false,
    running: rig.userData.runningLightMaterial.color, stop: rig.userData.stopLightMaterial.color });
  paintFarCar(mesh);
  return mesh;
}

function paintFarCar(mesh) {
  const { rig, running, stop, braking } = mesh.userData, { kit, color } = rig.userData;
  mesh.userData.version = kit.version;
  const source = kit.geometry('far'), codes = source.attributes.color, paint = new T.Color(color), c = new T.Color();
  const colors = new Float32Array(codes.count * 3), lamps = new Float32Array(codes.count), tail = [];
  for (let i = 0; i < codes.count; i++) {
    const code = codes.getW(i);
    if (code > .85) c.copy(paint);
    else c.setRGB(codes.getX(i), codes.getY(i), codes.getZ(i));
    if (code > .15 && code < .35) {
      tail.push(i);
      lamps[i] = 1;
      c.copy(braking ? stop : running);
    }
    c.toArray(colors, i * 3);
  }
  const { geometry } = mesh;
  geometry.dispose();
  geometry.setAttribute('position', source.attributes.position);
  geometry.setAttribute('normal', source.attributes.normal);
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
  geometry.setAttribute('lamp', new T.BufferAttribute(lamps, 1));
  geometry.setIndex(source.index);
  geometry.boundingSphere = source.boundingSphere;
  mesh.userData.tail = tail;
}

export function updateFarCarLights(mesh, spec) {
  const { rig, tail, running, stop } = mesh.userData;
  if (!tail) {
    mesh.geometry = rig.userData.kit.geometry('far');
    return;
  }
  const active = brakeLightsOn(spec), stale = mesh.userData.version !== rig.userData.kit.version;
  if (active === mesh.userData.braking && !stale) return;
  mesh.userData.braking = active;
  if (stale) paintFarCar(mesh);
  const colors = mesh.geometry.attributes.color, tint = active ? stop : running;
  for (const i of mesh.userData.tail) colors.setXYZ(i, tint.r, tint.g, tint.b);
  colors.needsUpdate = true;
}
