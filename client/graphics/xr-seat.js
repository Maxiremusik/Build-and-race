import { Group, PerspectiveCamera, Object3D, Quaternion, Vector3 } from 'three';

const up = new Vector3(0, 1, 0);
const faceBonnet = new Quaternion().setFromAxisAngle(up, Math.PI);
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// The mount follows the seated driver. Its child maps the physical tracking
// space to the seat; Three applies the native per-eye transforms to that child.
export class DriverSeat extends Group {
  constructor() {
    super();
    this.origin = new Group();
    this.head = new Object3D();
    this.camera = new PerspectiveCamera(70, 1, 0.045, 1700);
    this.origin.add(this.head, this.camera);
    this.add(this.origin);
    this.comfort = true;
    this.pitch = 0;
    this.roll = 0;
    this.needsCentre = true;
    this.direction = new Vector3();
    this.rotation.order = 'YXZ';
  }

  follow(car, eye, dt, reset) {
    this.position.copy(eye);
    car.localToWorld(this.position);
    // Natural head pitch and roll are always tracked. Comfort controls only
    // the artificial vehicle tilt, including when the vehicle rolls over.
    const pitch = this.comfort ? 0 : clamp(car.rotation.x * 0.78, -0.37, 0.37);
    const roll = this.comfort ? 0 : clamp(car.rotation.z * 0.55, -0.27, 0.27);
    const follow = reset ? 1 : -Math.expm1(-Math.min(dt, 0.15) * 10);
    this.pitch += (pitch - this.pitch) * follow;
    this.roll += (roll - this.roll) * follow;
    this.rotation.set(this.pitch, car.rotation.y, this.roll, 'YXZ');
    this.quaternion.multiply(faceBonnet);
  }

  track(transform) {
    this.head.position.copy(transform.position);
    this.head.quaternion.copy(transform.orientation);
    if (this.needsCentre) {
      // Align the user's current forward direction and eye height once. Head
      // rotation keeps gravity upright and room-scale lean stays metre for metre.
      const forward = this.direction.set(0, 0, -1).applyQuaternion(this.head.quaternion);
      let yaw = Math.atan2(-forward.x, -forward.z);
      if (forward.x ** 2 + forward.z ** 2 < 0.001) {
        const right = this.direction.set(1, 0, 0).applyQuaternion(this.head.quaternion);
        yaw = Math.atan2(-right.z, right.x);
      }
      this.origin.quaternion.setFromAxisAngle(up, -yaw);
      this.origin.position.copy(this.head.position).negate().applyQuaternion(this.origin.quaternion);
      this.needsCentre = false;
    }
    this.head.updateWorldMatrix(true, false);
  }
}
