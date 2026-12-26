import * as T from 'three';
import { assets } from './asset-manifest.js';

// Models are kept for the whole page, textures per WebGL context.
// Nothing waits here: callers draw with a placeholder until data arrives and
// keep the placeholder if it never does.
let worker, sequence = 0;
const jobs = new Map(), cache = new Map();
// Bytes that have arrived, per file. One job can hold a dozen files.
const arrived = new Map(), sizes = new Map(Object.values(assets).map(([size, url]) => [url, size]));
export class Progress {
  static open = new Set();
  static signs = 0;
  constructor() {
    this.files = new Set();
    this.shown = 0;
    Progress.open.add(this);
  }
  // More requests may follow, but the bar never runs backwards.
  get share() {
    let all = 0, here = 0;
    for (const url of this.files) {
      all += sizes.get(url) ?? 0;
      here += arrived.get(url) ?? 0;
    }
    return this.shown = Math.max(this.shown, all ? Math.min(1, here / all) : 0);
  }
  close() { Progress.open.delete(this); }
}

function ask(request) {
  if (typeof Worker === 'undefined') return Promise.reject(Error('No worker'));
  if (!worker) {
    worker = new Worker(new URL('./assets.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: { id, result, error, url, arrived: bytes } }) => {
      if (url) {
        arrived.set(url, bytes);
        Progress.signs++;
        return;
      }
      const job = jobs.get(id);
      jobs.delete(id);
      if (error) job.reject(Error(error)); else job.resolve(result);
    };
    worker.onerror = event => {
      event.preventDefault?.();
      for (const job of jobs.values()) job.reject(Error('Asset worker failed'));
      jobs.clear();
      // The next request gets a fresh worker.
      worker.terminate();
      worker = null;
    };
  }
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    jobs.set(id, { resolve, reject });
    if (request.kind !== 'warm') for (const { files } of Progress.open)
      for (const url of request.urls ?? [request.url]) files.add(url);
    worker.postMessage({ id, ...request });
  });
}

// Brings one file into the HTTP cache. Without a name it starts the worker and
// its transcoder, so both are there without a connection.
export const warm = key => ask({ kind: 'warm', url: assets[key]?.[1] });

function fetchOnce(key, request) {
  if (!cache.has(key)) {
    const job = ask(request).catch(error => {
      // A later race may try again, for example after a dropped connection.
      cache.delete(key);
      console.warn('Kept the placeholder of ' + key + ': ' + error.message);
      throw error;
    });
    cache.set(key, job);
  }
  return cache.get(key);
}

// Unpacked textures of a course take tens of megabytes. Those of the last two
// courses stay in memory for a rematch, older ones come from the HTTP cache.
const resting = [];
function rest(key) {
  const known = resting.indexOf(key);
  if (known >= 0) resting.splice(known, 1);
  resting.push(key);
  while (resting.length > 4) cache.delete(resting.shift());
}

export function loadModel(name) {
  const key = 'models/' + name;
  if (!assets[key]) return Promise.reject(Error('Unknown ' + key));
  return fetchOnce(key, { kind: 'model', url: assets[key][1] });
}

// Best block format this GPU can sample. Plain RGBA works everywhere.
function pickFormat(gl) {
  const has = name => gl.getExtension(name);
  if (has('WEBGL_compressed_texture_astc')) return [10, T.RGBA_ASTC_4x4_Format];
  if (has('EXT_texture_compression_bptc')) return [7, T.RGBA_BPTC_Format];
  if (has('WEBGL_compressed_texture_etc')) return [1, T.RGBA_ETC2_EAC_Format];
  if (has('WEBGL_compressed_texture_s3tc') && has('WEBGL_compressed_texture_s3tc_srgb')) return [3, T.RGBA_S3TC_DXT5_Format];
  return [13, T.RGBAFormat];
}

export class TextureStore {
  // `light` picks the half-size files for touch devices and VR headsets.
  constructor(renderer, light) {
    this.renderer = renderer;
    this.light = light;
    [this.code, this.format] = pickFormat(renderer.getContext());
    this.items = new Map();
    this.pending = new Set();
  }

  file(name) {
    const small = 'tex/' + name + '.m';
    return this.light && assets[small] ? small : 'tex/' + name;
  }

  // Returns { value } at once. `value` turns from the placeholder into the
  // texture when it is ready, so it can sit in any material's uniforms.
  array(key, names, { srgb = false, fill = () => [128, 128, 128, 255], wrap = T.RepeatWrapping, single = false } = {}) {
    if (this.items.has(key)) {
      const item = this.items.get(key);
      item.users++;
      return item.uniform;
    }
    const uniform = { value: placeholder(names, fill, single, srgb) };
    const item = { uniform, users: 1, placeholder: uniform.value };
    this.items.set(key, item);
    const files = names.map(name => this.file(name));
    if (files.some(file => !assets[file]) || typeof Worker === 'undefined') return uniform;
    const cacheKey = item.source = files.join('+') + '/' + this.code;
    const job = fetchOnce(cacheKey, { kind: 'texture', format: this.code, urls: files.map(file => assets[file][1]) })
      .then(({ width, height, levels }) => {
        if (this.items.get(key) !== item) return;
        const compressed = this.format !== T.RGBAFormat;
        const texture = single
          ? new T.CompressedTexture(levels, width, height, this.format, T.UnsignedByteType)
          : new T.CompressedArrayTexture(levels, width, height, names.length, this.format, T.UnsignedByteType);
        if (!compressed) texture.unpackAlignment = 1;
        texture.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
        texture.wrapS = texture.wrapT = wrap;
        texture.minFilter = levels.length > 1 ? this.light ? T.LinearMipmapNearestFilter : T.LinearMipmapLinearFilter : T.LinearFilter;
        texture.magFilter = T.LinearFilter;
        texture.anisotropy = Math.min(this.light ? 1 : 8, this.renderer.capabilities.getMaxAnisotropy());
        texture.needsUpdate = true;
        this.renderer.initTexture(texture);
        uniform.value = texture;
        uniform.loaded = true;
        item.placeholder.dispose();
        item.placeholder = null;
      }).catch(() => {}).finally(() => this.pending.delete(job));
    this.pending.add(job);
    return uniform;
  }

  image(name, options) {
    return this.array('image/' + name, [name], { ...options, single: true });
  }

  release(key) {
    const item = this.items.get(key);
    if (!item || --item.users) return;
    this.items.delete(key);
    item.uniform.value.dispose();
    if (item.source) rest(item.source);
  }

  // Lets `settled` wait for a model as well. A failed download is not an error.
  track(job) {
    const tracked = job.catch(() => {}).finally(() => this.pending.delete(tracked));
    this.pending.add(tracked);
  }

  async settled() {
    while (this.pending.size) await Promise.all(this.pending);
  }

  dispose() {
    for (const { uniform, source } of this.items.values()) {
      uniform.value.dispose();
      if (source) rest(source);
    }
    this.items.clear();
  }
}

function placeholder(names, fill, single, srgb) {
  const data = new Uint8Array(names.flatMap(name => fill(name)));
  const texture = single ? new T.DataTexture(data, 1, 1) : new T.DataArrayTexture(data, 1, 1, names.length);
  texture.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = texture.minFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function partGeometry(part) {
  const names = { POSITION: 'position', NORMAL: 'normal', TEXCOORD_0: 'uv', TEXCOORD_1: 'uv1', COLOR_0: 'color', COLOR_1: 'tone' };
  const geometry = new T.BufferGeometry();
  for (const [name, { array, size, normalized }] of Object.entries(part.attributes))
    geometry.setAttribute(names[name] ?? name.replace(/^_/, '').toLowerCase(), new T.BufferAttribute(array, size, normalized));
  if (part.index) geometry.setIndex(new T.BufferAttribute(part.index.array, 1));
  // Undo the quantisation grid once, so all code can rely on plain metres.
  const { position, rotation, scale } = part;
  const matrix = new T.Matrix4().compose(new T.Vector3(...position), new T.Quaternion(...rotation), new T.Vector3(...scale));
  const source = geometry.attributes.position, metres = new Float32Array(source.count * 3), v = new T.Vector3();
  for (let i = 0; i < source.count; i++) v.fromBufferAttribute(source, i).applyMatrix4(matrix).toArray(metres, i * 3);
  geometry.setAttribute('position', new T.BufferAttribute(metres, 3));
  return geometry;
}
