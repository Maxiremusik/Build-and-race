// Transcodes KTX2 textures and unpacks Meshopt models away from the main
// thread. The worker's own response carries no page policy, so WebAssembly
// needs no extra permission in the document.
import BASIS from 'three/examples/jsm/libs/basis/basis_transcoder.js';
import wasmUrl from 'three/examples/jsm/libs/basis/basis_transcoder.wasm?url';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

// A failed download of the transcoder is tried again with the next texture.
let basis;
const ready = () => basis ??= download(new URL(wasmUrl, import.meta.url).href).then(({ buffer }) => BASIS({ wasmBinary: buffer }))
  .then(module => { module.initializeBasis(); return module; }).catch(error => { basis = null; throw error; });

// The hub and the race may ask for the same file at the same time.
const running = new Map();
function download(url) {
  if (!running.has(url)) running.set(url, receive(url).finally(() => running.delete(url)));
  return running.get(url);
}
async function receive(url) {
  const response = await fetch(url);
  if (!response.ok) throw Error(response.status + ' ' + url);
  const reader = response.body.getReader(), chunks = [];
  let size = 0, reported = 0;
  for (let part; !(part = await reader.read()).done;) {
    chunks.push(part.value);
    size += part.value.length;
    // On a slow line even a single file takes long, so its parts count too.
    if (size - reported < 32768) continue;
    self.postMessage({ url, arrived: reported = size });
  }
  self.postMessage({ url, arrived: size });
  const bytes = new Uint8Array(size);
  size = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, size);
    size += chunk.length;
  }
  return bytes;
}

// Several images become the layers of one array, packed level by level.
async function texture({ urls, format }) {
  const [module, ...files] = await Promise.all([ready(), ...urls.map(download)]);
  let levels, width, height;
  files.forEach((bytes, layer) => {
    const file = new module.KTX2File(bytes);
    try {
      if (!file.isValid() || !file.startTranscoding()) throw Error('KTX2 ' + urls[layer]);
      if (!levels) {
        width = file.getWidth();
        height = file.getHeight();
        levels = Array.from({ length: file.getLevels() }, (_, level) => {
          const info = file.getImageLevelInfo(level, 0, 0);
          const size = file.getImageTranscodedSizeInBytes(level, 0, 0, format);
          return { width: info.origWidth, height: info.origHeight, size, data: new Uint8Array(size * files.length) };
        });
      }
      if (file.getWidth() !== width || file.getHeight() !== height) throw Error('Size of ' + urls[layer]);
      levels.forEach((level, i) => {
        const target = level.data.subarray(layer * level.size, (layer + 1) * level.size);
        if (!file.transcodeImage(target, i, 0, 0, format, 0, -1, -1)) throw Error('Transcoding ' + urls[layer]);
      });
    } finally {
      file.close();
      file.delete();
    }
  });
  return { width, height, levels: levels.map(({ width, height, data }) => ({ width, height, data })) };
}

const arrays = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const sizes = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

// Only what our own exporter writes: meshes with quantised attributes.
async function model({ url }) {
  const [bytes] = await Promise.all([download(url), MeshoptDecoder.ready]);
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  if (view.getUint32(0, true) !== 0x46546c67) throw Error('GLB ' + url);
  const jsonLength = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)));
  const binary = bytes.subarray(28 + jsonLength);
  const views = json.bufferViews.map(source => {
    const packed = source.extensions?.EXT_meshopt_compression;
    if (!packed) return binary.slice(source.byteOffset ?? 0, (source.byteOffset ?? 0) + source.byteLength);
    const target = new Uint8Array(packed.count * packed.byteStride);
    MeshoptDecoder.decodeGltfBuffer(target, packed.count, packed.byteStride,
      binary.subarray(packed.byteOffset ?? 0, (packed.byteOffset ?? 0) + packed.byteLength), packed.mode, packed.filter);
    return target;
  });
  function read(index) {
    const { bufferView, byteOffset = 0, componentType, count, type, normalized } = json.accessors[index];
    const Type = arrays[componentType], n = sizes[type], source = views[bufferView];
    const stride = (json.bufferViews[bufferView].byteStride ?? n * Type.BYTES_PER_ELEMENT) / Type.BYTES_PER_ELEMENT;
    const all = new Type(source.buffer, source.byteOffset + byteOffset);
    const array = new Type(count * n);
    for (let i = 0; i < count; i++) for (let c = 0; c < n; c++) array[i * n + c] = all[i * stride + c];
    return { array, size: n, normalized: !!normalized };
  }
  const parts = [];
  for (const node of json.nodes) {
    if (node.mesh === undefined) continue;
    for (const primitive of json.meshes[node.mesh].primitives) parts.push({
      name: node.name, extras: node.extras, material: json.materials?.[primitive.material]?.name,
      position: node.translation ?? [0, 0, 0], rotation: node.rotation ?? [0, 0, 0, 1], scale: node.scale ?? [1, 1, 1],
      attributes: Object.fromEntries(Object.entries(primitive.attributes).map(([name, index]) => [name, read(index)])),
      index: primitive.indices === undefined ? null : read(primitive.indices),
    });
  }
  return { parts };
}

self.onmessage = async ({ data: { id, kind, ...request } }) => {
  try {
    const result = await (kind === 'warm' ? (request.url ? download(request.url) : ready()).then(() => ({})) : kind === 'model' ? model(request) : texture(request));
    const buffers = new Set(result.levels?.map(level => level.data.buffer));
    for (const part of result.parts ?? []) {
      for (const { array } of Object.values(part.attributes)) buffers.add(array.buffer);
      if (part.index) buffers.add(part.index.array.buffer);
    }
    self.postMessage({ id, result }, [...buffers]);
  } catch (error) {
    self.postMessage({ id, error: String(error?.message ?? error) });
  }
};
