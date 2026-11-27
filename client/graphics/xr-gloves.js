import {
  Color, DynamicDrawUsage, InstancedMesh, Matrix4, MeshStandardMaterial,
  Object3D, SphereGeometry, Vector3,
} from 'three';

const fingers = ['index', 'middle', 'ring', 'pinky'];
const fingerJoints = fingers.map(f => ['proximal', 'intermediate', 'distal', 'tip'].map(
  segment => f + '-finger-' + (segment === 'tip' ? segment : 'phalanx-' + segment),
));
const chains = [['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'], ...fingerJoints];
const joints = ['wrist', ...chains.flat()];
const glove = new Color('#394b55'), cuff = new Color('#79909b');
const gas = new Color('#66dec2'), brake = new Color('#ff995e');
const up = new Vector3(0, 1, 0);
const maxPiecesPerHand = 2 + chains.length * 3;

function jointCache(source) {
  const spaces = [], points = new Map();
  for (const name of joints) {
    const joint = source.hand.get(name);
    if (!joint) continue;
    spaces.push(joint);
    points.set(name, new Vector3());
  }
  return { source, spaces, points, transforms: new Float32Array(spaces.length * 16) };
}

function locate(cache, frame, reference) {
  const { spaces, transforms, points } = cache;
  try {
    if (typeof frame.fillPoses === 'function') {
      // Invalid joint transforms are filled with NaNs by WebXR. Other fingers
      // remain visible even if one joint temporarily has no pose.
      frame.fillPoses(spaces, reference, transforms);
      let i = 0;
      for (const point of points.values()) {
        point.fromArray(transforms, 16 * i + 12);
        i++;
      }
    } else {
      let i = 0;
      for (const point of points.values()) {
        const pos = frame.getJointPose(spaces[i++], reference)?.transform.position;
        if (pos) point.copy(pos);
        else point.set(NaN, NaN, NaN);
      }
    }
    return true;
  } catch {
    return false;
  }
}

const valid = point => point && Number.isFinite(point.x + point.y + point.z);

// Locally modelled racing gloves. Both articulated hands share one small mesh
// and one material. Its parent is the same recentered reference as the eyes.
export class XRGloves {
  constructor(origin) {
    const mesh = this.mesh = new InstancedMesh(new SphereGeometry(1, 10, 6),
      new MeshStandardMaterial({ roughness: 0.82 }), 2 * maxPiecesPerHand);
    mesh.name = 'Rennhandschuhe';
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.setColorAt(0, glove);
    mesh.instanceColor.setUsage(DynamicDrawUsage);
    this.cache = {};
    this.part = new Object3D();
    this.across = new Vector3();
    this.ahead = new Vector3();
    this.normal = new Vector3();
    this.basis = new Matrix4();
    origin.add(mesh);
  }
  stamp(color) {
    const i = this.mesh.count++;
    this.part.updateMatrix();
    this.mesh.setMatrixAt(i, this.part.matrix);
    this.mesh.setColorAt(i, color);
  }
  hand(cache, accent) {
    const wrist = cache.points.get('wrist');
    if (!valid(wrist)) return;
    const p = this.part;
    const index = cache.points.get(fingerJoints[0][0]);
    const pinky = cache.points.get(fingerJoints[3][0]);
    if (valid(index) && valid(pinky)) {
      this.across.subVectors(index, pinky);
      this.ahead.copy(index).add(pinky).multiplyScalar(0.5).sub(wrist);
      const width = this.across.length(), length = this.ahead.length();
      if (width > .012 && width < .13 && length > .02 && length < .18) {
        this.across.normalize();
        this.normal.crossVectors(this.across, this.ahead).normalize();
        this.ahead.crossVectors(this.normal, this.across).normalize();
        this.basis.makeBasis(this.across, this.ahead, this.normal);
        p.quaternion.setFromRotationMatrix(this.basis);
        p.position.copy(wrist).addScaledVector(this.ahead, length * .53);
        p.scale.set(width * .67, length * .58, width * .29);
        this.stamp(glove);
        p.position.copy(wrist).addScaledVector(this.ahead, length * .07);
        p.scale.set(width * .57, length * .2, width * .27);
        this.stamp(cuff);
      }
    }
    for (let f = 0; f < chains.length; f++) {
      const chain = chains[f];
      for (let j = 1; j < chain.length; j++) {
        const a = cache.points.get(chain[j - 1]), b = cache.points.get(chain[j]);
        if (!valid(a) || !valid(b)) continue;
        this.ahead.subVectors(b, a);
        const length = this.ahead.length();
        if (length < .001 || length > .11) continue;
        const radius = (f === 0 ? .011 : f === 4 ? .008 : .0095) * (1 - .065 * j);
        p.position.copy(a).lerp(b, .5);
        p.quaternion.setFromUnitVectors(up, this.ahead.multiplyScalar(1 / length));
        p.scale.set(radius, length * .52 + radius * .43, radius);
        this.stamp(j === 3 && f <= 2 ? accent : glove);
      }
    }
  }
  update(frame, space, sources) {
    const mesh = this.mesh;
    mesh.count = 0;
    for (const side of ['left', 'right']) {
      const source = sources?.[side];
      if (!source?.hand) {
        this.cache[side] = null;
        continue;
      }
      if (this.cache[side]?.source !== source) this.cache[side] = jointCache(source);
      const cache = this.cache[side];
      if (locate(cache, frame, space)) this.hand(cache, side === 'right' ? gas : brake);
    }
    mesh.visible = mesh.count > 0;
    if (mesh.visible) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    }
  }
  dispose() {
    this.cache = {};
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
