import * as T from 'three';
import { COAST_WATER_Y } from '../../shared/course-terrain.js';
import { randomSource } from './primitives.js';

export function studioReflection(p) {
  const width = 256,
    height = 128,
    rgba = new Uint16Array(width * height * 4);
  const panels = [
    [-2.1, 0.17, 0.57, 0.033, 6.8],
    [-2.1, 0.28, 0.57, 0.033, 4.9],
    [0.45, 0.38, 0.72, 0.075, 4.3],
    [2.05, 0.68, 0.39, 0.2, 3.5],
    [-0.55, -0.06, 0.24, 0.29, 1.2],
    [-1.35, 1.07, 0.26, 0.32, 3.8],
  ];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const lon = (x / width - 0.5) * 2 * Math.PI,
        lat = (y / height - 0.5) * Math.PI;
      const sky = Math.max(0, Math.sin(lat));
      let level = 0.14 + 0.32 * sky + 0.21 * Math.exp(-Math.abs(lat) * 7);
      for (const [cx, cy, w, h, brightness] of panels) {
        const dx = Math.abs(lon - cx) - w,
          dy = Math.abs(lat - cy) - h;
        level +=
          brightness * Math.exp(-Math.max(dx, 0) * 68 - Math.max(dy, 0) * 68);
      }
      const j = (y * width + x) * 4;
      rgba[j] = T.DataUtils.toHalfFloat(level * (1 - sky * 0.19));
      rgba[j + 1] = T.DataUtils.toHalfFloat(level);
      rgba[j + 2] = T.DataUtils.toHalfFloat(level * (1 + sky * 0.22));
      rgba[j + 3] = T.DataUtils.toHalfFloat(1);
    }
  const tex = new T.DataTexture(
    rgba,
    width,
    height,
    T.RGBAFormat,
    T.HalfFloatType
  );
  tex.mapping = T.EquirectangularReflectionMapping;
  tex.minFilter = T.LinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.needsUpdate = true;
  p.textures.set('studio-environment', tex);
  return tex;
}
export function roadTexture(p) {
  if (p.textures.has('asphalt')) return p.textures.get('asphalt');
  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d'),
    img = ctx.createImageData(size, size),
    rng = randomSource(5623);
  for (let i = 0; i < img.data.length; i += 4) {
    const a = rng(),
      v = Math.round(232 + 12 * rng() + (a > 0.94 ? 11 : a < 0.08 ? -27 : 0));
    img.data.set([v, v, v, 255], i);
  }
  ctx.putImageData(img, 0, 0);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.anisotropy = 4;
  p.textures.set('asphalt', tex);
  return tex;
}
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
export function waterSurface() {
  const uniforms = {
    far: { value: new T.Color() },
    time: { value: 0 },
    density: { value: 0.002 },
    ocean: { value: new T.Color('#249a9d') },
    shoal: { value: new T.Color('#76c8b5') },
    lightDir: { value: new T.Vector3() },
    glint: { value: new T.Color() },
    coastalCourse: { value: 0 },
    mirror: { value: null },
    mirrorMatrix: { value: new T.Matrix4() },
    hasMirror: { value: false },
  };
  const mat = new T.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec3 vWorld;void main(){vec4 p=modelMatrix*vec4(position,1.);
  vWorld=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `uniform vec3 far,ocean,shoal,lightDir,glint;uniform float time,density;varying vec3 vWorld;
  uniform sampler2D mirror;
  uniform mat4 mirrorMatrix;
  uniform bool hasMirror;
  uniform int coastalCourse;
  float hash(vec2 p){return fract(sin(dot(p,vec2(137.47,83.23)))*14323.4);}
  float noise(vec2 p){vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
  return mix(mix(hash(a),hash(a+vec2(1.,0.)),b.x),mix(hash(a+vec2(0.,1.)),hash(a+vec2(1.,1.)),b.x),b.y);}
  void main(){vec2 p=vWorld.xz;vec3 eye=normalize(cameraPosition-vWorld);
  float broad=noise(p*.034)*.65+noise(p*.067)*.35;
  vec3 col=mix(ocean,shoal,broad*.76);float horizon=1.-abs(eye.y);
  float swell=noise(p*.18+vec2(.1,-.18)*time);
  float ripple=noise(p*vec2(.55,2.4)+vec2(swell*3.,time*.72));
  col=mix(col,far,.48*pow(horizon,4.));
  col*=.84+swell*.25+ripple*.09;
  float shine=smoothstep(.65,.94,ripple)*(.18+.5*pow(horizon,3.));
  float atten=1.-smoothstep(45.,340.,distance(vWorld,cameraPosition));
  float reflection=max(0.,dot(reflect(-lightDir,vec3(0.,1.,0.)),eye));
  col+=glint*shine*atten*(.12+1.8*pow(reflection,12.));
  if(coastalCourse != 0) {
    if(coastalCourse == 2) col *= vec3(.78, .71, .82);
    vec2 waves=vec2(swell-.5,ripple-.5);
    if(hasMirror) {
      vec4 projected=mirrorMatrix*vec4(vWorld,1.);
      vec2 uv=.5+.5*projected.xy/max(.01,projected.w);
      vec2 bend=waves*vec2(.022,.083);
      vec3 image=texture2D(mirror,clamp(uv+bend,.001,.999)).rgb;
      col=mix(col,image,(.17+.44*pow(horizon,3.))*(1.-.37*shine));
    }
    float amber=1.-smoothstep(.025,.4,lightDir.y);
    float facing=pow(max(0.,dot(normalize(eye.xz),-normalize(lightDir.xz))),12.);
    vec3 glow=mix(glint,vec3(1.,.39,.078)*glint.r,amber);
    col+=glow*(.05+1.7*shine)*(.14+1.35*amber)*facing;
    if(coastalCourse == 1) {
      // The breakers run parallel to the outcrops east of Cliff View.
      float beach=smoothstep(235.,257.,p.x)*(1.-smoothstep(276.,310.,p.x))
        *smoothstep(-190.,-128.,p.y)*(1.-smoothstep(77.,106.,p.y));
      float crest=sin(p.x*.79 + time*1.47 + 7.*broad + swell*1.8);
      float foam=smoothstep(.52,.95,crest + ripple*.57-.13);
      col=mix(col,far*.7+shoal*.53,beach*foam*(.36+.42*ripple));
    }
  }
  float haze=distance(vWorld,cameraPosition)*density;
  col=mix(col,far,1.-exp(-haze*haze));
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
  }`,
  });
  const geo = new T.PlaneGeometry(2400, 2400);
  geo.rotateX(-Math.PI / 2);
  const water = new T.Mesh(geo, mat);
  water.position.y = COAST_WATER_Y;
  water.userData.ownsGeo = water.userData.ownsMat = true;
  return water;
}
