// Geometry and material ownership is scoped to a single viewport.
import * as T from 'three';
import { glowingShape } from './lamplight.js';
import { airUniforms } from './atmosphere.js';
import { loadModel, partGeometry } from './assets.js';
import { barrierGeometry, propMaterial, railGeometry } from './prop-material.js';

// Lamps keep their power while the eye adapts, so they gain at night.
const lampGain = 'mix(2.1, 1.05, climate.w)';
// Without the HDR chain nothing blooms around the tail lights. They stay
// below the point where film turns red into white.
export const tailGain = `(present.x > 1.5 ? 1.5 / present.y : ${lampGain})`;

export class Palette {
  constructor(store = null) {
    this.store = store;
    this.airUniforms = airUniforms;
    this.geometries = new Map();
    this.materials = new Map();
    this.textures = new Map();
    this.matrix = new T.Object3D();
    this.lamps = [];
    this.followers = new Map();
  }
  // Scanned rocks arrive later. Until then an even polyhedron of the same
  // size stands in, also in every copy registered here.
  follow(shape, copy) {
    if (!this.followers.has(shape)) return;
    const { copies, part } = this.followers.get(shape);
    if (part) fillShape(copy, part);
    else copies.add(copy);
  }
  scan(shape, file = 'rocks') {
    const geo = new T.IcosahedronGeometry(.5, 1), entry = { copies: new Set([geo]), part: null };
    geo.computeBoundingBox();
    const size = geo.boundingBox.getSize(new T.Vector3());
    geo.scale(1 / size.x, 1 / size.y, 1 / size.z);
    this.followers.set(shape, entry);
    this.store?.track(loadModel(file).then(({ parts }) => {
      const lean = this.store.light && parts.find(part => part.name === shape + '-lean');
      entry.part = partGeometry(lean || parts.find(part => part.name === shape));
      for (const copy of entry.copies) fillShape(copy, entry.part);
      entry.copies.clear();
    }));
    return geo;
  }
  geometry(shape) {
    if (typeof shape !== 'string') return shape;
    if (!this.geometries.has(shape)) {
      let geo;
      switch (shape) {
        case 'box':
          geo = new T.BoxGeometry();
          break;
        case 'plane':
          geo = new T.PlaneGeometry();
          geo.rotateX(-Math.PI / 2);
          break;
        case 'rock':
          geo = new T.IcosahedronGeometry(0.5, 0);
          break;
        case 'cone':
          geo = new T.ConeGeometry(0.5, 1, 14);
          break;
        case 'taper':
          geo = new T.CylinderGeometry(0.39, 0.5, 1, 12);
          break;
        case 'pole':
          geo = new T.CylinderGeometry(0.5, 0.5, 1, 12);
          break;
        case 'disc':
          geo = new T.CylinderGeometry(0.5, 0.5, 1, 28);
          break;
        case 'leaf': {
          const pts = [
            -0.02, 0, 0, -0.24, 0.18, 0.38, 0, 0.28, 0.38, 0.24, 0.18, 0.38, 0,
            -0.17, 1,
          ];
          geo = new T.BufferGeometry();
          geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
          geo.setIndex([0, 2, 1, 0, 3, 2, 1, 2, 4, 2, 3, 4]);
          geo.computeVertexNormals();
          break;
        }
        case 'rail':
          geo = railGeometry(false);
          break;
        case 'bridgeRail':
          geo = railGeometry(true);
          break;
        case 'barrier':
          geo = barrierGeometry();
          break;
        case 'boulder0-lean': case 'boulder1-lean': case 'boulder2-lean': case 'boulder3-lean':
        case 'boulder0': case 'boulder1': case 'boulder2': case 'boulder3': case 'crag0': case 'crag1':
          geo = this.scan(shape);
          break;
        default:
          throw Error('Unbekannte Geometrie ' + shape);
      }
      this.geometries.set(shape, geo);
    }
    return this.geometries.get(shape);
  }
  // `boxy` is for unit boxes: their edges are rounded in the shader.
  mat(color, kind = 'paint', boxy = false) {
    const key = color + '/' + kind + (boxy ? '/box' : '');
    if (!this.materials.has(key)) {
      let mat;
      if (kind === 'guide') {
        // Frames of the editor keep their colour in every light.
        mat = new T.MeshBasicMaterial({ color });
        mat.defines = { PLAIN_COLOUR: '' };
      } else if (kind === 'unlit' || kind === 'carLamp' || kind === 'litDecal' || kind === 'soft' || kind === 'glassField') {
        const opacity =
          kind === 'soft' ? 0.2 : kind === 'glassField' ? 0.35 : 1;
        mat = new T.MeshBasicMaterial({
          color,
          transparent: opacity < 1,
          opacity,
          depthWrite: opacity === 1,
          polygonOffset: kind === 'litDecal',
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
          side: T.DoubleSide,
        });
        if (kind === 'carLamp') mat.customProgramCacheKey = () => kind;
        mat.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
            `outgoingLight *= ${kind === 'carLamp' ? tailGain : lampGain};\n#include <opaque_fragment>`);
        };
      } else mat = propMaterial(this, color, kind, boxy);
      this.materials.set(key, mat);
    }
    return this.materials.get(key);
  }
  transform(x, y, z, w = 1, h = 1, d = 1, rx = 0, ry = 0, rz = 0) {
    this.matrix.position.set(x, y, z);
    this.matrix.rotation.set(rx, ry, rz);
    this.matrix.scale.set(w, h, d);
    this.matrix.updateMatrix();
    return this.matrix.matrix.clone();
  }
  dispose() {
    for (const map of [this.geometries, this.materials, this.textures]) {
      for (const entry of map.values()) entry.dispose();
      map.clear();
    }
  }
}

function fillShape(target, source) {
  for (const name of ['position', 'normal', 'uv', 'shade'])
    if (source.attributes[name]) target.setAttribute(name, source.attributes[name]);
    else target.deleteAttribute(name);
  target.setIndex(source.index);
}

// Opaque decorations sharing a primitive and finish use one draw per eye.
// Transparent decorations retain their existing material and sort groups.
export class Batch {
  constructor(palette) {
    this.p = palette;
    this.buckets = new Map();
  }
  add(
    shape,
    color,
    x,
    y,
    z,
    w = 1,
    h = 1,
    d = 1,
    rx = 0,
    ry = 0,
    rz = 0,
    kind = 'paint'
  ) {
    const geo = this.p.geometry(shape);
    const tinted = kind !== 'glassField' && kind !== 'soft';
    const mat = this.p.mat(tinted ? '#ffffff' : color, kind, shape === 'box');
    const key = geo.uuid + mat.uuid;
    if (!this.buckets.has(key)) this.buckets.set(key, { geo, mat, items: [], colors: tinted ? [] : null });
    const bucket = this.buckets.get(key);
    bucket.items.push(this.p.transform(x, y, z, w, h, d, rx, ry, rz));
    bucket.colors?.push(color);
    // Lit paint on the road shines upwards and hardly lights what is around it.
    if (kind === 'unlit') glowingShape(this.p.lamps, bucket.items.at(-1), color, shape === 'plane' ? .2 : 1);
  }
  beam(color, a, b, width, depth = width, shape = 'box', kind = 'paint') {
    const mid = new T.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const axis = new T.Vector3().subVectors(b, a);
    const length = axis.length();
    if (length < 0.0001) return;
    const quaternion = new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      axis.normalize()
    );
    const euler = new T.Euler().setFromQuaternion(quaternion);
    this.add(
      shape,
      color,
      mid.x,
      mid.y,
      mid.z,
      width,
      length,
      depth,
      euler.x,
      euler.y,
      euler.z,
      kind
    );
  }
  build() {
    const group = new T.Group();
    const color = new T.Color();
    for (const { geo, mat, items, colors } of this.buckets.values()) {
      const inst = new T.InstancedMesh(geo, mat, items.length);
      for (let i = 0; i < items.length; i++) {
        inst.setMatrixAt(i, items[i]);
        if (colors) inst.setColorAt(i, color.set(colors[i]));
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      group.add(inst);
    }
    return group;
  }
}
export function litMeshes(group) {
  group.traverse((part) => {
    if (!part.isMesh || part.material.transparent || part.userData.keepsShadow) return;
    part.castShadow = true;
    part.receiveShadow = true;
  });
}
export function removeBatch(group) {
  group?.traverse((o) => {
    if (o.isInstancedMesh || o.isBatchedMesh) o.dispose();
    if (o.userData.ownsGeo) o.geometry?.dispose();
    if (o.userData.ownsMat) o.material?.dispose();
  });
  group?.removeFromParent();
}
export function randomSource(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Author a model in metres in a local frame. Both race signs and the animated
// surroundings use the same site rotation, beam alignment and primitive axes.
export class Site {
  constructor() {
    this.frame = new T.Object3D();
    this.item = new T.Object3D();
  }
  site(x, y, z, angle = 0) {
    this.frame.position.set(x, y, z);
    this.frame.rotation.set(0, angle, 0);
    this.frame.updateMatrix();
  }
  shape(type, c, x, y, z, w = 1, h = 1, d = 1, ry = 0, rx = 0, rz = 0, glow = false) {
    this.item.position.set(x, y, z);
    this.item.rotation.set(rx, ry, rz, 'YXZ');
    this.item.scale.set(w, h, d);
    this.stamp(type, c, glow);
  }
  beam(c, from, to, width, depth = width, glow = false) {
    const a = new T.Vector3(...from),
      b = new T.Vector3(...to);
    this.item.position.copy(a).lerp(b, 0.5);
    const direction = b.sub(a);
    this.item.scale.set(width, direction.length(), depth);
    this.item.quaternion.setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      direction.normalize(),
    );
    this.stamp('box', c, glow);
  }
}
