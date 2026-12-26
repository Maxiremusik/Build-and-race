import * as T from 'three';
import { WorldBatch, bulkOf, stride } from './batch.js';
import { finishes, sceneryMaterial } from './surfaces.js';

const scanned = /^(boulder|crag)\d$/, room = { boulder: [240, 1300], crag: [1200, 6700] };

// Scanned rocks load later and replace their stand-in by filling a geometry.
class Arrival extends T.BufferGeometry {
  constructor(arrived) {
    super();
    this.arrived = arrived;
  }
  setIndex(index) {
    super.setIndex(index);
    this.arrived?.(this);
    return this;
  }
}

function asStone(source) {
  const { position, normal } = source.attributes, stone = new T.BufferGeometry(), skin = new Uint8Array(position.count * 4);
  const plain = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    skin.set([255, 255, 255, finishes.stone + 128], i * 4);
    plain.set([normal.getX(i), normal.getY(i), normal.getZ(i)], i * 3);
  }
  stone.setAttribute('position', position);
  stone.setAttribute('normal', new T.BufferAttribute(plain, 3));
  stone.setAttribute('paint', new T.BufferAttribute(skin, 4, true));
  stone.setIndex(source.index ?? [...Array(position.count).keys()]);
  return stone;
}

// The batch has no attributes of its own, so the last metre travels as alpha.
const code = new T.Vector4(), paint = ({ color, shown }) => code.set(color.r, color.g, color.b, shown);

// A course built from sculpted forms. They and the scanned rocks share a single
// draw, and unlike instances every copy is culled on its own against the view,
// both sun shadows and the sea mirror: a jet behind the car costs nothing.
export class FormBatch extends WorldBatch {
  // A detailed form up close, a plain one of the same outline further away.
  levels(metres, near, far) {
    this.paired = true;
    this.detail(near, metres);
    this.beyond = true;
    this.detail(far, metres);
    this.paired = this.beyond = false;
  }

  stamp(shape, color, finish) {
    super.stamp(shape, color, finish);
    if (this.beyond) this.buckets.get(shape).details.at(-1).beyond = true;
  }

  build(theme) {
    const chosen = [...this.buckets].filter(([shape]) => scanned.test(shape) || this.p.geometry(shape).attributes.paint);
    let vertices = 0, indices = 0, copies = 0;
    const models = chosen.map(([shape, { main, details }]) => {
      const source = this.p.geometry(shape), rock = scanned.test(shape), geometry = rock ? asStone(source) : source;
      const [wide, long] = rock ? room[shape.slice(0, -1)] : [geometry.attributes.position.count, geometry.index.count];
      vertices += wide;
      indices += long;
      copies += main.length + details.length;
      return { geometry, rock, wide, long };
    });
    if (copies) {
      const forms = this.forms = new T.BatchedMesh(copies, vertices, indices, sceneryMaterial(this.p, theme, true));
      forms.name = 'Forms';
      forms.renderOrder = 1;
      forms.frustumCulled = false;
      for (const [i, [shape, bucket]] of chosen.entries()) {
        const { geometry, rock, wide, long } = models[i], id = forms.addGeometry(geometry, wide, long), parts = [...bucket.main, ...bucket.details];
        const size = new T.Vector3(), scale = new T.Vector3();
        geometry.computeBoundingBox();
        geometry.boundingBox.getSize(size);
        for (const part of parts) {
          part.index = forms.addInstance(id);
          forms.setMatrixAt(part.index, part.matrix);
          scale.setFromMatrixScale(part.matrix).multiply(size);
          part.bulk = bulkOf(scale.x, scale.y, scale.z);
          forms.setColorAt(part.index, paint(part));
        }
        Object.assign(bucket, { forms, mesh: { geometry, count: parts.length }, moving: parts.filter(part => part.actor) });
        if (rock) this.p.follow(shape, new Arrival(scan => forms.geometry.index && forms.setGeometryAt(id, asStone(scan))));
      }
      this.group.add(forms);
    }
    return super.build(theme);
  }

  update(eye, detail, time, calm) {
    super.update(eye, detail, time, calm);
    if (!this.forms) return;
    // Copies in reach at this quality, as an instanced mesh would report them.
    this.forms.count = 0;
    for (const { forms, mesh } of this.buckets.values()) if (forms) forms.count += mesh.count;
  }

  updateForms({ main, details, mesh, moving, forms }, eye, refresh, turned) {
    if (turned) for (const part of details) forms.setColorAt(part.index, paint(part));
    if (refresh) {
      mesh.count = main.length;
      for (const part of details) {
        const m = part.matrix.elements, away = Math.hypot(eye.x - m[12], eye.z - m[14]);
        const shown = part.paired ? away <= part.to !== !!part.beyond : away <= part.shown + stride;
        forms.setVisibleAt(part.index, shown);
        mesh.count += +shown;
      }
    }
    for (const { index, actor, offset } of moving) forms.setMatrixAt(index, this.transform.multiplyMatrices(actor.node.matrix, offset));
  }
}
