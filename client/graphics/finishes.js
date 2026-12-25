import * as T from 'three';

export function carShadow(p) {
  const key = 'tyre-shadow';
  if (!p.materials.has(key)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d'),
      g = ctx.createRadialGradient(32, 32, 9, 32, 32, 31);
    g.addColorStop(0, 'rgba(12,17,25,.62)');
    g.addColorStop(0.52, 'rgba(12,17,25,.43)');
    g.addColorStop(1, 'rgba(12,17,25,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    p.textures.set(key, tex);
    p.materials.set(
      key,
      new T.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
      })
    );
  }
  return p.materials.get(key);
}
