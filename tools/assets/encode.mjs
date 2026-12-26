// Baut aus assets-src/ die Laufzeitdateien in client/assets/ und die Liste
// client/graphics/asset-manifest.js. Unveränderte Eingaben werden übersprungen.
//
//   npm ci --prefix tools/assets && node tools/assets/encode.mjs [filter]
//
// Texturen: KTX2, Farbe als ETC1S, Normale/Rauheit/Verdeckung als UASTC+Zstandard.
// Modelle:  GLB mit EXT_meshopt_compression und quantisierten Attributen.
import { createHash } from 'node:crypto';
import { fork } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const src = join(root, 'assets-src'), out = join(root, 'client/assets');
const cacheFile = join(src, 'build.json');

async function jobs() {
  const list = [];
  const add = (from, to, options) => list.push({ from, to, ...options });
  for (const file of (await readdir(join(src, 'textures'))).sort()) {
    const [name, kind] = file.split('.');
    // Layers of one array share their size. Only the wear map of the road stands alone.
    const road = name === 'roadwear';
    const from = 'textures/' + file, base = 'tex/' + name + '.' + kind[0];
    if (kind === 'color') {
      add(from, base + '.ktx2', { kind, size: 1024, quality: 160 });
      add(from, base + '.m.ktx2', { kind, size: 512, quality: 150 });
    } else {
      const open = road ? undefined : .93;
      add(from, base + '.ktx2', { kind, size: road ? 1024 : 512, rdo: road ? 1 : 1.5, open });
      add(from, base + '.m.ktx2', { kind, size: road ? 512 : 256, rdo: 1.5, open });
    }
  }
  // Atlanten bringen ihre Einstellungen in <name>.json mit (Grösse, Farbe oder Daten).
  if (existsSync(join(src, 'atlas')))
    for (const file of (await readdir(join(src, 'atlas'))).filter(f => f.endsWith('.webp') || f.endsWith('.png')).sort()) {
      const name = file.replace(/\.\w+$/, '');
      const data = /\.(n|d)$/.test(name);
      const settings = data ? { kind: 'data', rdo: 1.5 } : { kind: 'atlas', quality: 190 };
      add('atlas/' + file, 'tex/' + name + '.ktx2', { ...settings, scale: 1 });
      add('atlas/' + file, 'tex/' + name + '.m.ktx2', { ...settings, scale: .5 });
    }
  if (existsSync(join(src, 'models')))
    for (const file of (await readdir(join(src, 'models'))).filter(f => f.endsWith('.glb')).sort())
      add('models/' + file, 'models/' + file, { kind: 'model' });
  return list;
}

async function encode(job) {
  const input = await readFile(join(src, job.from));
  if (job.kind === 'model') return encodeModel(input);
  const { default: sharp } = await import('sharp');
  const { encodeToKTX2 } = await import('ktx2-encoder');
  const raw = async image => {
    const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { data: new Uint8Array(data), width: info.width, height: info.height };
  };
  let image;
  if (job.kind === 'surface') {
    // 2x2 Graustufenfelder zu RGBA: Normale x, Normale y, Rauheit, Verdeckung.
    const { data, info } = await sharp(input).grayscale().raw().toBuffer({ resolveWithObject: true });
    const n = info.width / 2, rgba = Buffer.alloc(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++)
      rgba[(y * n + x) * 4 + c] = data[((y + (c >> 1) * n) * info.width + x + (c & 1) * n) * info.channels];
    if (job.open) {
      // Die mittlere Verdeckung steckt schon in der Helligkeit der Farbfotos.
      // Ohne Ausgleich würden Erde, Moos und Schnee im Schatten fast schwarz.
      let sum = 0;
      for (let i = 3; i < rgba.length; i += 4) sum += rgba[i];
      const gain = job.open * 255 * n * n / sum;
      for (let i = 3; i < rgba.length; i += 4) rgba[i] = Math.min(255, Math.round(rgba[i] * Math.max(1, gain)));
    }
    // Alpha darf die anderen Kanäle beim Verkleinern nicht gewichten.
    const planes = await Promise.all([0, 1, 2, 3].map(c =>
      sharp(rgba, { raw: { width: n, height: n, channels: 4 } }).extractChannel(c).resize(job.size, job.size).raw().toBuffer()));
    const small = new Uint8Array(job.size * job.size * 4);
    for (let i = 0; i < job.size * job.size; i++) for (let c = 0; c < 4; c++) small[i * 4 + c] = planes[c][i];
    image = { data: small, width: job.size, height: job.size };
  } else {
    const meta = await sharp(input).metadata();
    const width = job.size ?? Math.round(meta.width * job.scale), height = job.size ?? Math.round(meta.height * job.scale);
    const [rgb, alpha] = await Promise.all([
      sharp(input).removeAlpha().resize(width, height).raw().toBuffer(),
      sharp(input).ensureAlpha().extractChannel(3).resize(width, height).raw().toBuffer(),
    ]);
    const data = new Uint8Array(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      data.set(rgb.subarray(i * 3, i * 3 + 3), i * 4);
      data[i * 4 + 3] = alpha[i];
    }
    image = { data, width, height };
  }
  const uastc = job.rdo !== undefined;
  return encodeToKTX2(input, {
    imageDecoder: async () => image, generateMipmap: true, isUASTC: uastc, enableDebug: false,
    isPerceptual: !uastc, isSetKTX2SRGBTransferFunc: !uastc,
    ...(uastc ? { needSupercompression: true, enableRDO: true, rdoQualityLevel: job.rdo }
      : { qualityLevel: job.quality, compressionLevel: 2 }),
  });
}

async function encodeModel(input) {
  const { NodeIO } = await import('@gltf-transform/core');
  const { EXTMeshoptCompression, KHRMeshQuantization } = await import('@gltf-transform/extensions');
  const { dedup, prune, quantize, reorder } = await import('@gltf-transform/functions');
  const { MeshoptEncoder } = await import('meshoptimizer');
  await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  const doc = await io.readBinary(new Uint8Array(input));
  await doc.transform(dedup(), prune({ keepAttributes: true, keepLeaves: true }), reorder({ encoder: MeshoptEncoder }),
    quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14, quantizeColor: 8, quantizeGeneric: 12 }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  return io.writeBinary(doc);
}

if (process.argv[2] === '--worker') {
  // Der Basis-Encoder schreibt direkt auf stdout. Der Elternprozess verwirft es.
  process.on('message', async job => {
    try {
      const data = await encode(job);
      await mkdir(dirname(join(out, job.to)), { recursive: true });
      await writeFile(join(out, job.to), data);
      process.send({ to: job.to, bytes: data.length });
    } catch (error) {
      process.send({ to: job.to, error: String(error.stack ?? error) });
    }
  });
} else {
  const filter = process.argv[2];
  const cache = existsSync(cacheFile) ? JSON.parse(await readFile(cacheFile, 'utf8')) : {};
  const all = await jobs(), pending = [];
  const tool = createHash('sha256').update(encode.toString() + encodeModel.toString()).digest('hex');
  for (const job of all) {
    const key = createHash('sha256').update(await readFile(join(src, job.from))).update(JSON.stringify(job))
      .update(tool).digest('hex').slice(0, 20);
    job.key = key;
    if ((cache[job.to] !== key || !existsSync(join(out, job.to))) && (!filter || job.to.includes(filter))) pending.push(job);
  }
  let failed = 0;
  // Zuerst die grossen Texturen, damit am Ende kein Prozess allein weiterrechnet.
  pending.sort((a, b) => (b.size ?? 2048) * (b.rdo ? 2 : 1) - (a.size ?? 2048) * (a.rdo ? 2 : 1));
  await Promise.all(Array.from({ length: Math.min(availableParallelism(), pending.length) }, () => new Promise(done => {
    const child = fork(fileURLToPath(import.meta.url), ['--worker'], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
    const next = () => {
      const job = pending.shift();
      if (!job) { child.kill(); done(); return; }
      child.once('message', async result => {
        if (result.error) { failed++; console.error(result.to, result.error); }
        else { cache[job.to] = job.key; console.log(result.to, (result.bytes / 1024).toFixed(0) + ' KB'); }
        next();
      });
      child.send(job);
    };
    next();
  })));
  const known = new Set(all.map(job => job.to));
  for (const to of Object.keys(cache)) if (!known.has(to)) {
    delete cache[to];
    await rm(join(out, to), { force: true });
  }
  await writeFile(cacheFile, JSON.stringify(cache, Object.keys(cache).sort(), 1) + '\n');
  const lines = [];
  let total = 0;
  for (const { to } of all) {
    if (!existsSync(join(out, to))) continue;
    const { size } = await stat(join(out, to));
    total += size;
    lines.push(`  '${to.replace(/\.(ktx2|glb)$/, '')}': [${size}, new URL('${relative(join(root, 'client/graphics'), join(out, to))}', import.meta.url).href],`);
  }
  await writeFile(join(root, 'client/graphics/asset-manifest.js'),
    `// Erzeugt von tools/assets/encode.mjs. Nicht von Hand ändern.\n// Name: [Bytes, Adresse]. Vite versieht jede Datei im Build mit einem Inhalts-Hash.\nexport const assets = {\n${lines.join('\n')}\n};\n`);
  console.log(`${lines.length} Dateien, ${(total / 1e6).toFixed(1)} MB${failed ? ', ' + failed + ' Fehler' : ''}`);
  process.exitCode = failed ? 1 : 0;
}
