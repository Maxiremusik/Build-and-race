import * as T from 'three';

// Sparks that rise from open melt, one draw. Every spark belongs to a fixed
// place and repeats its own path, so seeking and pausing need no history.
export function embers(b, places) {
  if (!places.length) return;
  const geometry = new T.InstancedBufferGeometry(), seat = new Float32Array(places.length * 4);
  geometry.setAttribute('position', new T.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [i, [x, y, z]] of places.entries()) seat.set([x, y, z, b.random()], i * 4);
  geometry.setAttribute('seat', new T.InstancedBufferAttribute(seat, 4));
  geometry.instanceCount = 0;
  const material = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false });
  material.customProgramCacheKey = () => 'embers';
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 seat; varying vec3 vSpark;')
      .replace('#include <project_vertex>', `
        float seed = fract(seat.w * 91.7), age = fract(climate.z * (.09 + .10 * seed) + seat.w * 17.), t = climate.z + seat.w * 60.;
        vec3 spot = seat.xyz + vec3(sin(t * .9) + .6 * sin(t * 2.3 + seed * 9.), 0., cos(t * .7) + .6 * cos(t * 1.9 + seed * 7.)) * (.3 + 1.6 * age);
        spot.y += age * (5. + 13. * seed);
        spot.x += 5. * age * age;
        vec4 mvPosition = viewMatrix * vec4(spot, 1.);
        float away = -mvPosition.z, size = (.12 + .16 * seed * seed) * (1. - age * .6);
        // Never thinner than a pixel, but fainter instead.
        float drawn = max(size, away * .0046);
        mvPosition.xy += mat2(.8, .6, -.6, .8) * (position.xy * vec2(1., 1.7)) * drawn;
        vSpark = vec3(position.xy * 2., smoothstep(0., .08, age) * (1. - age) * min(1., size / drawn) * smoothstep(2., 6., away) * (1. - smoothstep(110., 170., away))
          * (.55 + .45 * sin(t * 11. + seed * 40.)) * (1. - .8 * climate.y));
        gl_Position = projectionMatrix * mvPosition;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSpark;')
      .replace('#include <opaque_fragment>', `
        // The frame holds compressed light, so sparks cover instead of adding up.
        outgoingLight = vec3(3.4, .80, .10) * mix(.45, 1.6, climate.w);
        diffuseColor.a = min(1., 1.6 * max(0., 1. - dot(vSpark.xy, vSpark.xy)) * vSpark.z);
        #include <opaque_fragment>`);
  };
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'embers';
  mesh.userData.ownsGeo = mesh.userData.ownsMat = true;
  mesh.frustumCulled = false;
  const reach = { high: 1, medium: .6 };
  b.effects.push((eye, detail, calm) => {
    geometry.instanceCount = calm ? 0 : Math.round(places.length * (reach[detail] ?? 0));
    mesh.visible = geometry.instanceCount > 0;
  });
  b.group.add(mesh);
}
