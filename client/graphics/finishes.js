import * as T from 'three';
import { COAST_WATER_Y } from '../../shared/course-terrain.js';
import { airUniforms } from './atmosphere.js';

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
    ...airUniforms(),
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
    fragmentShader: `#include <fog_pars_fragment>
  uniform vec3 far,ocean,shoal,lightDir,glint;uniform float time,density;varying vec3 vWorld;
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
