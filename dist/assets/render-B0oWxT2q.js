import{$ as e,Bt as t,Gt as n,Ht as r,It as i,K as a,Lt as o,Pt as s,Rt as c,Tt as l,Vt as u,W as d,Wt as f,X as p,Y as m,Z as h,at as g,et as _,it as v,ot as y,qt as b,rt as x,sn as S,zt as C}from"./index-DbjWrTFx.js";import{$ as w,A as T,At as E,B as D,C as ee,Ct as te,D as ne,Dt as re,E as ie,Et as ae,F as oe,G as se,H as ce,I as O,J as le,K as k,L as ue,M as de,Mt as fe,N as pe,O as A,Ot as me,P as he,Q as ge,R as _e,S as ve,St as ye,T as be,Tt as xe,U as Se,V as Ce,W as we,X as Te,Y as Ee,Z as et,_ as tt,_t as nt,a as rt,at as it,b as at,bt as ot,c as j,ct as st,d as ct,dt as lt,et as ut,f as dt,ft,g as pt,gt as mt,h as ht,ht as gt,i as _t,it as vt,j as M,jt as yt,k as bt,kt as xt,l as N,lt as St,m as Ct,mt as wt,n as Tt,nt as Et,o as en,ot as tn,p as P,pt as nn,q as F,r as rn,rt as an,s as on,st as sn,t as cn,tt as ln,u as un,ut as dn,v as fn,vt as pn,w as mn,wt as hn,x as gn,xt as _n,y as vn,yt as yn,z as bn}from"./three-Lnpd3zCW.js";var xn=Object.defineProperty,Sn=(e,t)=>{let n=Object.setPrototypeOf({},null);for(var r in e)xn(n,r,{get:e[r],enumerable:!0});return t&1||xn(n,Symbol.toStringTag,{value:`Module`}),t&2?n:Object.preventExtensions(n)},Cn=e=>new Float32Array(e),I={sunRay:Cn(4),haze:Cn(4),hazeGlow:Cn(4),hazeShape:Cn(4),skyLight:Cn(18),skyMix:Cn(4),sunMatrix:Cn(32),sunShadow:Cn(4),shelter:Cn(16),tunnelLight:Cn(4),glowArea:Cn(4),climate:Cn(4),present:Cn(4),gradeLow:Cn(3),gradeHigh:Cn(3)};I.present.set([2,1,1,1]),I.gradeLow.fill(1),I.gradeHigh.fill(1),I.haze[3]=1e-4,I.hazeShape.set([.01,0,0,1]);var wn=new tt(Array.from({length:6},()=>({data:new Uint8Array(4),width:1,height:1})));wn.isDataTexture=!0;for(let e of wn.images)e.isDataTexture=!0;var Tn={0:null,1:null,length:2},En={0:null,1:null,length:2},er=new gn(new Uint8Array(4),1,1);er.needsUpdate=!0;var tr={0:er,length:1},nr;function rr(){Tn[0]=Tn[1]=null,En[0]=En[1]=null,tr[0]=er;for(let e of[wn,er,nr])e?.dispose()}var ir=()=>({...Object.fromEntries(Object.entries(I).map(([e,t])=>[e,{value:t}])),skyCube:{value:Tn},sunDepth:{value:En},glowMap:{value:tr}}),ar=`
  #ifndef AIR_VALUES
  #define AIR_VALUES
  uniform vec4 sunRay, haze, hazeGlow, hazeShape, skyMix, sunShadow, climate, present;
  uniform vec3 skyLight[6], gradeLow, gradeHigh;
  uniform vec4 shelter[4], tunnelLight, glowArea;
  uniform mat4 sunMatrix[2];
  #endif
`,or=`
  // Aerial perspective with an exponential height profile, integrated along the
  // ray. Blue light scatters first, so ridges turn blue before they turn pale.
  vec3 throughAir(vec3 colour, vec3 ray) {
    float far = length(ray);
    float drop = hazeShape.x * ray.y;
    float profile = abs(drop) > .001 ? (1. - exp(-drop)) / drop : 1. - .5 * drop;
    float height = exp(-hazeShape.x * max(cameraPosition.y - hazeShape.y, -30.));
    float depth = haze.w * far * mix(height * profile, 1., hazeShape.z);
    vec3 fade = exp(-depth * vec3(.80, 1., 1.24));
    float towards = max(0., dot(ray, sunRay.xyz) / max(far, .001)), wide = towards * towards, tight = wide * wide;
    vec3 veil = haze.rgb + hazeGlow.rgb * (.22 * wide + .78 * tight * tight * towards);
    return mix(veil, colour, max(fade, vec3(1. - hazeShape.w)));
  }
  // Filmic response fitted to the ACES reference curve (Stephen Hill).
  vec3 film(vec3 c) {
    c *= present.y;
    float grey = dot(c, vec3(.2126, .7152, .0722));
    c *= mix(gradeLow, gradeHigh, smoothstep(.02, .55, grey));
    grey = dot(c, vec3(.2126, .7152, .0722));
    c = max(mix(vec3(grey), c, present.z), 0.);
    c = .18 * pow(c / .18, vec3(present.w));
    c = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * c;
    c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .432951) + .238081);
    c = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c;
    return clamp(c, 0., 1.);
  }
  vec3 encodeSRGB(vec3 c) {
    #ifdef LEAN
      // Three roots instead of a power, within one step of eight bits.
      vec3 a = sqrt(c), b = sqrt(a);
      return max(.662002687 * a + .68412206 * b - .323583601 * sqrt(b) - .022541147 * c, 0.);
    #endif
    return mix(1.055 * pow(max(c, .0001), vec3(.41667)) - .055, c * 12.92, vec3(lessThanEqual(c, vec3(.0031308))));
  }
  // Direct views finish here. The HDR frame stores c / (1 + peak), which keeps
  // antialiased edges against the sky and lamps clean when samples resolve.
  vec3 presentColour(vec3 c) {
    #ifdef PLAIN_COLOUR
      return present.x > 1.5 ? encodeSRGB(clamp(c, 0., 1.)) : c / (1. + max(c.r, max(c.g, c.b)));
    #else
      if (present.x > 1.5) return encodeSRGB(film(c));
      if (present.x < .5) return c;
      c = max(c, 0.);
      return c / (1. + max(c.r, max(c.g, c.b)));
    #endif
  }`,sr=`
  uniform samplerCube skyCube[2];
  uniform highp sampler2DShadow sunDepth[2];
  uniform sampler2D glowMap[1];
  vec3 skyIrradiance(vec3 n) {
    vec3 square = n * n;
    return square.x * (n.x > 0. ? skyLight[0] : skyLight[1]) +
      square.y * (n.y > 0. ? skyLight[2] : skyLight[3]) + square.z * (n.z > 0. ? skyLight[4] : skyLight[5]);
  }
  vec3 skyReflection(vec3 ray, float rough) {
    float level = max(skyMix.y, rough * skyMix.z);
    #ifdef LEAN
      // Dull surfaces mirror nothing a phone screen would show.
      if (rough > .55) return skyIrradiance(ray) * .32;
      if (skyMix.x > .5) return textureLod(skyCube[1], ray, level).rgb * skyMix.w;
      return textureLod(skyCube[0], ray, level).rgb * skyMix.w;
    #endif
    return mix(textureLod(skyCube[0], ray, level).rgb, textureLod(skyCube[1], ray, level).rgb, skyMix.x) * skyMix.w;
  }
  // 0 in the open, 1 deep inside a tunnel. Both ends let the daylight in.
  float shelterAt(vec3 p) {
    float inside = 0.;
    if (shelter[1].w + shelter[3].w <= 0.) return inside;
    for (int i = 0; i < 4; i += 2) {
      vec3 q = shelter[i + 1].xyz - abs(p - shelter[i].xyz);
      float along = mix(q.x, q.z, shelter[i].w), across = mix(q.z, q.x, shelter[i].w);
      inside = max(inside, step(0., q.y) * step(-.4, across) * smoothstep(-1., 9., along) * shelter[i + 1].w);
    }
    return inside;
  }
  // Lamps, signs and lava near this point. Walls read the light in front of
  // them. Bridges above and streets below a lamp get little of it.
  vec3 lamplight(vec3 p, vec3 n, float inside) {
    vec3 sum = vec3(0.);
    if (inside > 0.) sum = tunnelLight.rgb * inside * (.66 + .34 * n.y) * (.86 + .14 * cos(.5236 * (p.x + p.z)));
    #ifdef LEAN
      float power = glowArea.w * (1. - climate.w);
    #else
      float power = glowArea.w * (1. - .85 * climate.w);
    #endif
    if (power > .001) {
      vec4 g = textureLod(glowMap[0], (p.xz + n.xz * 2.2 - glowArea.xy) * glowArea.z, 0.);
      float all = g.r + g.g + g.b, rise = p.y - g.a / max(all, 1e-5);
      rise *= rise > 0. ? .085 : .16;
      sum += g.rgb * exp(-rise * rise) * (.72 + .28 * n.y) * power * (1. - inside);
    }
    return sum;
  }
  // The strips mirrored in paint, glass and asphalt slide past with the car.
  vec3 tunnelShine(vec3 p, vec3 ray, float rough) {
    for (int i = 0; i < 4; i += 2) {
      vec3 q = p - shelter[i].xyz, box = shelter[i + 1].xyz;
      if (shelter[i + 1].w < .5 || any(greaterThan(abs(q), box))) continue;
      bool z = shelter[i].w > .5;
      vec2 at = z ? q.xz : q.zx, way = z ? ray.xz : ray.zx;
      float t = max(0., (5.05 - at.x * sign(way.x)) / max(abs(way.x), .02));
      float y = q.y + 2.4 + ray.y * t, along = fract((at.y + way.y * t) / 12. - (z ? shelter[i].z : shelter[i].x) / 12. + .5) - .5;
      float wide = .10 + rough * rough * t * .9, soft = .02 + wide / 12.;
      vec3 far = (y - vec3(3.56, 2.65, .53)) / wide, shine = exp(-far * far) * vec3(.18, .13, .09) / wide;
      vec3 lit = mix(vec3(.33, .075, .17), vec3(.33, .365, .5), tunnelLight.w);
      shine *= smoothstep(lit + soft, lit - soft, vec3(abs(along)));
      return tunnelLight.rgb * dot(shine, vec3(2.6)) * exp(-t * .02) * step(abs(at.y + way.y * t), z ? box.z : box.x);
    }
    return vec3(0.);
  }
  // Castano's 5x5 tent in nine bilinear depth comparisons.
  float shadowTent(highp sampler2DShadow map, vec3 p, float size) {
    vec2 uv = p.xy * size, base = floor(uv + .5), st = uv + .5 - base;
    base = (base - .5) / size;
    vec3 wu = vec3(4. - 3. * st.x, 7., 1. + 3. * st.x), wv = vec3(4. - 3. * st.y, 7., 1. + 3. * st.y);
    vec3 u = vec3((3. - 2. * st.x) / wu.x - 2., (3. + st.x) / wu.y, st.x / wu.z + 2.) / size;
    vec3 v = vec3((3. - 2. * st.y) / wv.x - 2., (3. + st.y) / wv.y, st.y / wv.z + 2.) / size;
    float sum = 0.;
    for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++)
      sum += wu[i] * wv[j] * texture(map, vec3(base + vec2(u[i], v[j]), p.z));
    return sum / 144.;
  }
  float shadowQuad(highp sampler2DShadow map, vec3 p, float size) {
    vec2 o = vec2(.75, .75) / size;
    return .25 * (texture(map, p + vec3(o, 0.)) + texture(map, p + vec3(-o, 0.)) +
      texture(map, p + vec3(o.x, -o.y, 0.)) + texture(map, p + vec3(-o.x, o.y, 0.)));
  }
  float sunVisibility(vec3 p, vec3 n) {
    if (sunShadow.x < .5) return 1.;
    float slope = 1. - max(0., dot(n, sunRay.xyz));
    vec3 a = (sunMatrix[0] * vec4(p + n * sunShadow.y * (1.2 + 2.6 * slope), 1.)).xyz;
    vec3 edge = abs(a - .5) * 2.;
    float beyond = smoothstep(.70, .97, max(edge.x, edge.y));
    float lit = beyond < 1. ? shadowTent(sunDepth[0], a, float(textureSize(sunDepth[0], 0).x)) : 1.;
    if (beyond > 0.) {
      vec3 b = (sunMatrix[1] * vec4(p + n * sunShadow.z * (1.3 + 2.4 * slope), 1.)).xyz;
      vec3 rim = abs(b - .5) * 2.;
      float open = smoothstep(.88, .98, max(rim.x, rim.y));
      float wide = open < 1. ? mix(shadowQuad(sunDepth[1], b, float(textureSize(sunDepth[1], 0).x)), 1., open) : 1.;
      lit = mix(lit, wide, beyond);
    }
    return lit;
  }`,cr=!1;(function(){if(cr)return;cr=!0;let e=cn;e.common+=ar,e.fog_pars_vertex=`varying vec3 vAirRay;`,e.fog_vertex=`vAirRay = (vec4(mvPosition.xyz, 0.) * viewMatrix).xyz;`,e.fog_pars_fragment=`varying vec3 vAirRay;
${ar}
${or}`,e.fog_fragment=``,e.tonemapping_fragment=``,e.colorspace_fragment=`gl_FragColor.rgb = presentColour(gl_FragColor.rgb);`,e.opaque_fragment+=`
    #ifdef USE_FOG
      gl_FragColor.rgb = throughAir(gl_FragColor.rgb, vAirRay);
    #endif`,e.shadowmap_pars_vertex=e.shadowmap_vertex=e.shadowmap_pars_fragment=``,e.shadowmask_pars_fragment=`float getShadowMask() { return 1.; }`;let t=e.lights_fragment_begin,n=t.indexOf(`#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )`),r=t.indexOf(`#if ( NUM_RECT_AREA_LIGHTS > 0 )`);e.lights_fragment_begin=t.slice(0,n).replace(`getSpotLightInfo( spotLight, geometryPosition, directLight );`,`getSpotLightInfo( spotLight, geometryPosition, directLight );
    #ifndef BEAM_SHARE
      #define BEAM_SHARE mix(.22, 1., smoothstep(.3, .8, dot(geometryNormal, viewMatrix[1].xyz)))
    #endif
    directLight.color *= BEAM_SHARE;`)+`
    vec3 airNormal = inverseTransformDirection(normal, viewMatrix);
    vec3 airPosition = cameraPosition + vAirRay;
    float indoors = shelterAt(airPosition);
    #if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
    {
      DirectionalLight directionalLight = directionalLights[0];
      getDirectionalLightInfo(directionalLight, directLight);
      #ifdef SUN_OCCLUSION
        directLight.color *= SUN_OCCLUSION;
      #endif
      directLight.color *= receiveShadow ? sunVisibility(airPosition, airNormal) * (1. - indoors) : 1. - indoors;
      #if defined(STANDARD) && !defined(LEAN_LIGHT)
        vec3 lampShine = reflectedLight.directSpecular;
      #endif
      RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
      #if defined(STANDARD) && !defined(LEAN_LIGHT)
        // Behind closed clouds the sun is no disc, so wet stone mirrors no spark.
        reflectedLight.directSpecular = mix(reflectedLight.directSpecular, lampShine, .85 * hazeGlow.w);
      #endif
    }
    #endif
`+t.slice(r),e.lights_fragment_begin=e.lights_fragment_begin.replace(/irradiance \+= getHemisphereLightIrradiance\([^;]*;/,`
    #ifndef STANDARD
      irradiance += skyIrradiance(airNormal) * mix(1., .16, indoors) + lamplight(airPosition, airNormal, indoors);
    #endif`),e.lights_fragment_begin=e.lights_fragment_begin.replace(/material\.dfg = texture2D\([^;]*;/,`
    #ifdef LEAN_LIGHT
      material.dfg = vec2(1., 0.);
    #else
      $&
    #endif`),e.lights_fragment_maps=`
    #if defined(RE_IndirectDiffuse) && defined(STANDARD)
      #ifndef SKY_OCCLUSION
        #define SKY_OCCLUSION 1.
      #endif
      float skyShare = mix(1., .16, indoors) * SKY_OCCLUSION;
      vec3 lampShare = lamplight(airPosition, airNormal, indoors) * mix(1., SKY_OCCLUSION, .6);
      iblIrradiance += skyIrradiance(airNormal) * skyShare + lampShare;
    #endif
    #if defined(RE_IndirectSpecular)
      vec3 airView = normalize(vAirRay);
      #ifdef LEAN_LIGHT
      if (material.roughness >= .6) radiance += iblIrradiance * RECIPROCAL_PI;
      else
      #endif
      {
        vec3 mirrored = reflect(airView, airNormal);
        // Reflections below the horizon see the darker ground under the object.
        vec3 shine = skyReflection(normalize(mix(mirrored, airNormal, material.roughness * material.roughness)),
          material.roughness) * skyShare + lampShare * RECIPROCAL_PI * (.3 + .5 * material.roughness);
        #ifdef LEAN_LIGHT
          shine = mix(shine, iblIrradiance * RECIPROCAL_PI, smoothstep(.45, .6, material.roughness));
        #endif
        radiance += shine;
        if (indoors > .02) radiance += tunnelShine(airPosition, mirrored, material.roughness) * indoors;
      }
      #ifdef USE_CLEARCOAT
        vec3 coatNormal = inverseTransformDirection(geometryClearcoatNormal, viewMatrix);
        clearcoatRadiance += skyReflection(reflect(airView, coatNormal), material.clearcoatRoughness) * skyShare + lampShare * .1;
        if (indoors > .02) clearcoatRadiance += tunnelShine(airPosition, reflect(airView, coatNormal), material.clearcoatRoughness) * indoors;
      #endif
    #endif`,e.lights_physical_pars_fragment+=`
    #if defined(LEAN) && !defined(USE_CLEARCOAT)
      #define LEAN_LIGHT
      void RE_Direct_Lean(const in IncidentLight light, const in vec3 at, const in vec3 n, const in vec3 eye, const in vec3 coat,
          const in PhysicalMaterial material, inout ReflectedLight result) {
        vec3 arriving = saturate(dot(n, light.direction)) * light.color;
        result.directDiffuse += arriving * RECIPROCAL_PI * .96 * material.diffuseContribution;
        if (material.roughness < .6) result.directSpecular += arriving * (1. - .85 * hazeGlow.w) *
          (1. - smoothstep(.45, .6, material.roughness)) * BRDF_GGX(light.direction, eye, n, material);
      }
      void RE_IndirectDiffuse_Lean(const in vec3 irradiance, const in vec3 at, const in vec3 n, const in vec3 eye, const in vec3 coat,
          const in PhysicalMaterial material, inout ReflectedLight result) {}
      void RE_IndirectSpecular_Lean(const in vec3 radiance, const in vec3 irradiance, const in vec3 coatRadiance, const in vec3 at,
          const in vec3 n, const in vec3 eye, const in vec3 coat, const in PhysicalMaterial material, inout ReflectedLight result) {
        result.indirectDiffuse += irradiance * RECIPROCAL_PI * .96 * material.diffuseContribution;
        float edge = 1. - saturate(dot(n, eye)), rim = edge * edge;
        vec3 f0 = material.specularColorBlended;
        result.indirectSpecular += radiance * (f0 + max(vec3(1. - material.roughness) - f0, 0.) * rim * rim * edge);
      }
      #undef RE_Direct
      #undef RE_IndirectDiffuse
      #undef RE_IndirectSpecular
      #define RE_Direct RE_Direct_Lean
      #define RE_IndirectDiffuse RE_IndirectDiffuse_Lean
      #define RE_IndirectSpecular RE_IndirectSpecular_Lean
    #endif`,e.lights_pars_begin=e.lights_pars_begin.replace(`light.color = spotLight.color * spotAttenuation;`,`
    float rise = dot(spotLight.direction - light.direction, viewMatrix[1].xyz);
    // The lens leaves the road before the bumper dim, and a car far ahead is
    // not washed out.
    light.color = spotLight.color * spotAttenuation * mix(1., .07, smoothstep(.04, .13, rise)) * min(1., .012 + pow(lightDistance / 11., 1.7))
      * mix(1., .22, smoothstep(22., 62., lightDistance));`)+sr;let i=ir();for(let e of[`basic`,`lambert`,`phong`,`standard`,`toon`,`matcap`,`points`,`dashed`,`sprite`,`physical`,`shadow`])Object.assign(Tt[e].uniforms,i)})();var lr=`varying vec3 vAirRay;
${ar}
${or}`,ur=sr;function dr(){Tn[0]||=Tn[1]=wn,En[0]||=En[1]=nr??=function(){let e=new ee(1,1,me);return e.compareFunction=515,e.minFilter=e.magFilter=D,e.needsUpdate=!0,e}()}var fr={"tex/ash.c":[373207,new URL(new URL(`ash.c-BaDbscwd.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/ash.c.m":[103163,new URL(new URL(`ash.c.m-xmjOc6yS.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/ash.s":[329568,new URL(new URL(`ash.s-CnBvikkc.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/ash.s.m":[80083,new URL(new URL(`ash.s.m-Csz7dwnr.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/asphalt.c":[374121,new URL(new URL(`asphalt.c-CS8cGLg6.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/asphalt.c.m":[100732,new URL(new URL(`asphalt.c.m-CRirErK9.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/asphalt.s":[234539,new URL(new URL(`asphalt.s-B79etTbT.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/asphalt.s.m":[52158,new URL(new URL(`asphalt.s.m-CKCotoGw.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/basalt.c":[301074,new URL(new URL(`basalt.c-C5V07zOQ.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/basalt.c.m":[92424,new URL(new URL(`basalt.c.m-BCre8xZ4.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/basalt.s":[326720,new URL(new URL(`basalt.s-BqHU425H.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/basalt.s.m":[82838,new URL(new URL(`basalt.s.m-CAVVgV99.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/brick.c":[377292,new URL(new URL(`brick.c-_RtPvT_A.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/brick.c.m":[105094,new URL(new URL(`brick.c.m-nKeaRhZq.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/brick.s":[302515,new URL(new URL(`brick.s-DPQLOUt_.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/brick.s.m":[72042,new URL(new URL(`brick.s.m-C9dPE2rN.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/cliff.c":[361484,new URL(new URL(`cliff.c-33nGYNGP.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/cliff.c.m":[101377,new URL(new URL(`cliff.c.m-8udGCkeG.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/cliff.s":[331543,new URL(new URL(`cliff.s-g2EowRkH.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/cliff.s.m":[83119,new URL(new URL(`cliff.s.m-CbO0KTMx.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/concrete.c":[341195,new URL(new URL(`concrete.c-Dp5NVdDu.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/concrete.c.m":[95992,new URL(new URL(`concrete.c.m-DG9QCSgX.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/concrete.s":[169290,new URL(new URL(`concrete.s-BPayxqos.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/concrete.s.m":[41876,new URL(new URL(`concrete.s.m-BBbR-k52.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/corrugated.c":[299270,new URL(new URL(`corrugated.c-Dz33jBdd.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/corrugated.c.m":[81954,new URL(new URL(`corrugated.c.m-C5r7gJmV.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/corrugated.s":[176632,new URL(new URL(`corrugated.s-3ghsVQP1.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/corrugated.s.m":[31622,new URL(new URL(`corrugated.s.m-C8t5p_Pf.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/cracked.c":[387114,new URL(new URL(`cracked.c-CWBOPQUB.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/cracked.c.m":[102244,new URL(new URL(`cracked.c.m-CirvN_l-.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/cracked.s":[328114,new URL(new URL(`cracked.s-6mjYfKrb.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/cracked.s.m":[75807,new URL(new URL(`cracked.s.m-pCsaD-VI.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/drygrass.c":[404570,new URL(new URL(`drygrass.c-mbT27DaZ.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/drygrass.c.m":[105441,new URL(new URL(`drygrass.c.m-B4lsC72U.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/drygrass.s":[337094,new URL(new URL(`drygrass.s-DlLUttEh.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/drygrass.s.m":[82705,new URL(new URL(`drygrass.s.m-BQSaEjNh.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/forest.c":[364065,new URL(new URL(`forest.c-DXF14s9L.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/forest.c.m":[99596,new URL(new URL(`forest.c.m-BO36i3Ib.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/forest.s":[338714,new URL(new URL(`forest.s-DvWXbmaA.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/forest.s.m":[84224,new URL(new URL(`forest.s.m-CopNikmq.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/granite.c":[363710,new URL(new URL(`granite.c-DmIsDiAV.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/granite.c.m":[105004,new URL(new URL(`granite.c.m-BKyvPYlG.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/granite.s":[341786,new URL(new URL(`granite.s-SVjGQNvX.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/granite.s.m":[85513,new URL(new URL(`granite.s.m-DI7zGPdF.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/grass.c":[419892,new URL(new URL(`grass.c-CnK5TM1r.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/grass.c.m":[108352,new URL(new URL(`grass.c.m-govd-L9W.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/grass.s":[337436,new URL(new URL(`grass.s-VVm-UUDQ.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/grass.s.m":[83756,new URL(new URL(`grass.s.m-CQ2fRPb9.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/gravel.c":[391572,new URL(new URL(`gravel.c-BI0MaXak.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/gravel.c.m":[104286,new URL(new URL(`gravel.c.m-C6V4Tdio.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/gravel.s":[322272,new URL(new URL(`gravel.s-BO06Lbls.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/gravel.s.m":[73524,new URL(new URL(`gravel.s.m-mwzcOluq.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/moss.c":[379722,new URL(new URL(`moss.c-Dhhs1Miy.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/moss.c.m":[103345,new URL(new URL(`moss.c.m-BInZDdM5.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/moss.s":[335570,new URL(new URL(`moss.s-CRjlzGCK.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/moss.s.m":[82533,new URL(new URL(`moss.s.m-BsLvyvQH.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/paving.c":[313095,new URL(new URL(`paving.c-BXOImymB.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/paving.c.m":[86168,new URL(new URL(`paving.c.m-CdLOR_J2.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/paving.s":[186151,new URL(new URL(`paving.s-BVkbuwPQ.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/paving.s.m":[45702,new URL(new URL(`paving.s.m-BDLnP5Yv.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/planks.c":[354731,new URL(new URL(`planks.c-ByUZEzPq.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/planks.c.m":[95909,new URL(new URL(`planks.c.m-2zeM5lzE.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/planks.s":[275084,new URL(new URL(`planks.s-yvOZYim8.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/planks.s.m":[68465,new URL(new URL(`planks.s.m-DE3PMpiY.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plaster.c":[394908,new URL(new URL(`plaster.c-D60HtBXa.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plaster.c.m":[106564,new URL(new URL(`plaster.c.m-TGHKva7a.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plaster.s":[306902,new URL(new URL(`plaster.s-CPGiHj14.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plaster.s.m":[76160,new URL(new URL(`plaster.s.m-Ddo_nbEy.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/redearth.c":[413559,new URL(new URL(`redearth.c-Blzv0Ni2.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/redearth.c.m":[109159,new URL(new URL(`redearth.c.m-CYs1qOQ9.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/redearth.s":[341692,new URL(new URL(`redearth.s-EySj00kL.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/redearth.s.m":[84428,new URL(new URL(`redearth.s.m-D5QuH_pi.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/roadwear.s":[594757,new URL(new URL(`roadwear.s-DTTfcxbG.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/roadwear.s.m":[196757,new URL(new URL(`roadwear.s.m-cULB3H6D.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/sand.c":[351677,new URL(new URL(`sand.c-BL4YfcUH.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/sand.c.m":[97315,new URL(new URL(`sand.c.m-DWiOQNnq.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/sand.s":[299199,new URL(new URL(`sand.s-Dsh27gXW.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/sand.s.m":[78432,new URL(new URL(`sand.s.m-BbB1RwNG.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/screed.c":[348082,new URL(new URL(`screed.c-CtBGJVV2.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/screed.c.m":[95238,new URL(new URL(`screed.c.m-L31OYjZa.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/screed.s":[227786,new URL(new URL(`screed.s-BP6-JddN.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/screed.s.m":[53310,new URL(new URL(`screed.s.m-dfbUvTDg.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/slate.c":[379959,new URL(new URL(`slate.c-BvWY-YrZ.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/slate.c.m":[106529,new URL(new URL(`slate.c.m-ngcifZo1.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/slate.s":[315857,new URL(new URL(`slate.s-vkefk6Ii.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/slate.s.m":[80617,new URL(new URL(`slate.s.m-6a0hmeDl.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/snow.c":[323155,new URL(new URL(`snow.c-Ecs187iv.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/snow.c.m":[91655,new URL(new URL(`snow.c.m-BV4wPmAV.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/snow.s":[322801,new URL(new URL(`snow.s-DS9bThkN.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/snow.s.m":[77069,new URL(new URL(`snow.s.m-BGh-nDZu.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/strata.c":[364343,new URL(new URL(`strata.c-DiuSvzVp.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/strata.c.m":[103222,new URL(new URL(`strata.c.m-DS9iJbot.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/strata.s":[314750,new URL(new URL(`strata.s-5Z_Elu4a.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/strata.s.m":[80439,new URL(new URL(`strata.s.m-DHVMd0zx.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/tiles.c":[397379,new URL(new URL(`tiles.c-DQIxJXXI.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/tiles.c.m":[110138,new URL(new URL(`tiles.c.m-6oh_qJ5w.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/tiles.s":[252161,new URL(new URL(`tiles.s-xu0c96pZ.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/tiles.s.m":[67155,new URL(new URL(`tiles.s.m-BPahqRdv.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/canyon.d":[1257222,new URL(new URL(`canyon.d-BOvP3PTg.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/canyon.d.m":[333523,new URL(new URL(`canyon.d.m-BW6lkjDK.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/clouds":[804063,new URL(new URL(`clouds-C2Wk3FMG.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/clouds.m":[253280,new URL(new URL(`clouds.m-B0g4yEO3.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/land-alps.d":[1293191,new URL(new URL(`land-alps.d-DT9_Bckh.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/land-alps.d.m":[338283,new URL(new URL(`land-alps.d.m-Do1QoK12.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/land-coast.d":[1077189,new URL(new URL(`land-coast.d-DTvw2MAA.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/land-coast.d.m":[301417,new URL(new URL(`land-coast.d.m-qzA3l5tA.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/land-desert.d":[1236234,new URL(new URL(`land-desert.d-DNO1ORnE.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/land-desert.d.m":[330884,new URL(new URL(`land-desert.d.m-B8g6JIbg.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/land-volcano.d":[1253080,new URL(new URL(`land-volcano.d-BhE03U8_.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/land-volcano.d.m":[326234,new URL(new URL(`land-volcano.d.m-DYx7nw4e.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/lava.d":[293895,new URL(new URL(`lava.d-_PfPrjdF.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/lava.d.m":[86078,new URL(new URL(`lava.d.m-ldeIc7at.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-bush":[161943,new URL(new URL(`plant-bush-CceZEvGY.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-bush.m":[65435,new URL(new URL(`plant-bush.m-DeNkvk4_.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-fir":[364934,new URL(new URL(`plant-fir-CgzjWTT8.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-fir.m":[132870,new URL(new URL(`plant-fir.m-DU1jtoM-.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-grass":[56985,new URL(new URL(`plant-grass-BfUVedfz.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-grass.m":[22427,new URL(new URL(`plant-grass.m-PONhwm_d.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-leaf":[577728,new URL(new URL(`plant-leaf-Cb-SNkIJ.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-leaf.m":[192434,new URL(new URL(`plant-leaf.m-CbeqUJYJ.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-palm":[131381,new URL(new URL(`plant-palm-DbFM9OdO.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-palm.m":[56597,new URL(new URL(`plant-palm.m-CeHdGK9D.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-quiver":[82506,new URL(new URL(`plant-quiver-CC4ie5XG.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-quiver.m":[33656,new URL(new URL(`plant-quiver.m-C1bh9DFW.ktx2`,import.meta.url).href,``+import.meta.url).href],"models/canyon":[116112,new URL(new URL(`canyon-C3HEix0G.glb`,import.meta.url).href,``+import.meta.url).href],"models/car-buggy":[751228,new URL(new URL(`car-buggy-CPRwgMcg.glb`,import.meta.url).href,``+import.meta.url).href],"models/car-kart":[576556,new URL(new URL(`car-kart-DZhR_dzE.glb`,import.meta.url).href,``+import.meta.url).href],"models/car-muscle":[0xfb4b8,new URL(new URL(`car-muscle-DRagPiLg.glb`,import.meta.url).href,``+import.meta.url).href],"models/car-rally":[1188768,new URL(new URL(`car-rally-CaAnNHTb.glb`,import.meta.url).href,``+import.meta.url).href],"models/car-sport":[968464,new URL(new URL(`car-sport-DGTiObni.glb`,import.meta.url).href,``+import.meta.url).href],"models/land-alps":[340264,new URL(new URL(`land-alps-Cc33XKVL.glb`,import.meta.url).href,``+import.meta.url).href],"models/land-coast":[336444,new URL(new URL(`land-coast-19s2kRpl.glb`,import.meta.url).href,``+import.meta.url).href],"models/land-desert":[278848,new URL(new URL(`land-desert-CQTqez56.glb`,import.meta.url).href,``+import.meta.url).href],"models/land-volcano":[262052,new URL(new URL(`land-volcano-CsBJo88B.glb`,import.meta.url).href,``+import.meta.url).href],"models/plant-bush":[13848,new URL(new URL(`plant-bush-BjwhHS2p.glb`,import.meta.url).href,``+import.meta.url).href],"models/plant-fir":[11228,new URL(new URL(`plant-fir-CJXVR017.glb`,import.meta.url).href,``+import.meta.url).href],"models/plant-leaf":[15372,new URL(new URL(`plant-leaf-L_yLOJI1.glb`,import.meta.url).href,``+import.meta.url).href],"models/plant-palm":[21088,new URL(new URL(`plant-palm-DpqWJnIh.glb`,import.meta.url).href,``+import.meta.url).href],"models/plant-quiver":[9072,new URL(new URL(`plant-quiver-v6DGYGQr.glb`,import.meta.url).href,``+import.meta.url).href],"models/rocks":[70456,new URL(new URL(`rocks-BnsW4TIl.glb`,import.meta.url).href,``+import.meta.url).href]},pr,mr=0,hr=new Map,gr=new Map,_r=new Map,vr=new Map(Object.values(fr).map(([e,t])=>[t,e])),yr=class e{static open=new Set;static signs=0;constructor(){this.files=new Set,this.shown=0,e.open.add(this)}get share(){let e=0,t=0;for(let n of this.files)e+=vr.get(n)??0,t+=_r.get(n)??0;return this.shown=Math.max(this.shown,e?Math.min(1,t/e):0)}close(){e.open.delete(this)}};function br(e){return typeof Worker>`u`?Promise.reject(Error(`No worker`)):(pr||(pr=new Worker(new URL(new URL(`assets.worker-v_Yx_Fn8.js`,import.meta.url).href,``+import.meta.url),{type:`module`}),pr.onmessage=({data:{id:e,result:t,error:n,url:r,arrived:i}})=>{if(r){_r.set(r,i),yr.signs++;return}let a=hr.get(e);hr.delete(e),n?a.reject(Error(n)):a.resolve(t)},pr.onerror=e=>{e.preventDefault?.();for(let e of hr.values())e.reject(Error(`Asset worker failed`));hr.clear(),pr.terminate(),pr=null}),new Promise((t,n)=>{let r=++mr;if(hr.set(r,{resolve:t,reject:n}),e.kind!==`warm`)for(let{files:t}of yr.open)for(let n of e.urls??[e.url])t.add(n);pr.postMessage({id:r,...e})}))}var xr=e=>br({kind:`warm`,url:fr[e]?.[1]});function Sr(e,t){if(!gr.has(e)){let n=br(t).catch(t=>{throw gr.delete(e),console.warn(`Kept the placeholder of `+e+`: `+t.message),t});gr.set(e,n)}return gr.get(e)}var Cr=[];function wr(e){let t=Cr.indexOf(e);for(t>=0&&Cr.splice(t,1),Cr.push(e);Cr.length>4;)gr.delete(Cr.shift())}function Tr(e){let t=`models/`+e;return fr[t]?Sr(t,{kind:`model`,url:fr[t][1]}):Promise.reject(Error(`Unknown `+t))}function Er(e){let t=t=>e.getExtension(t);return t(`WEBGL_compressed_texture_astc`)?[10,st]:t(`EXT_texture_compression_bptc`)?[7,St]:t(`WEBGL_compressed_texture_etc`)?[1,dn]:t(`WEBGL_compressed_texture_s3tc`)&&t(`WEBGL_compressed_texture_s3tc_srgb`)?[3,lt]:[13,sn]}var ei=class{constructor(e,t){this.renderer=e,this.light=t,[this.code,this.format]=Er(e.getContext()),this.items=new Map,this.pending=new Set}file(e){let t=`tex/`+e+`.m`;return this.light&&fr[t]?t:`tex/`+e}array(e,t,{srgb:n=!1,fill:r=()=>[128,128,128,255],wrap:i=gt,single:a=!1}={}){if(this.items.has(e)){let t=this.items.get(e);return t.users++,t.uniform}let o={value:ti(t,r,a,n)},s={uniform:o,users:1,placeholder:o.value};this.items.set(e,s);let c=t.map(e=>this.file(e));if(c.some(e=>!fr[e])||typeof Worker>`u`)return o;let l=Sr(s.source=c.join(`+`)+`/`+this.code,{kind:`texture`,format:this.code,urls:c.map(e=>fr[e][1])}).then(({width:r,height:c,levels:l})=>{if(this.items.get(e)!==s)return;let u=this.format!==sn,d=a?new ht(l,r,c,this.format,re):new Ct(l,r,c,t.length,this.format,re);u||(d.unpackAlignment=1),d.colorSpace=n?mt:``,d.wrapS=d.wrapT=i,d.minFilter=l.length>1?this.light?ce:Ce:D,d.magFilter=D,d.anisotropy=Math.min(this.light?1:8,this.renderer.capabilities.getMaxAnisotropy()),d.needsUpdate=!0,this.renderer.initTexture(d),o.value=d,o.loaded=!0,s.placeholder.dispose(),s.placeholder=null}).catch(()=>{}).finally(()=>this.pending.delete(l));return this.pending.add(l),o}image(e,t){return this.array(`image/`+e,[e],{...t,single:!0})}release(e){let t=this.items.get(e);!t||--t.users||(this.items.delete(e),t.uniform.value.dispose(),t.source&&wr(t.source))}track(e){let t=e.catch(()=>{}).finally(()=>this.pending.delete(t));this.pending.add(t)}async settled(){for(;this.pending.size;)await Promise.all(this.pending)}dispose(){for(let{uniform:e,source:t}of this.items.values())e.value.dispose(),t&&wr(t);this.items.clear()}};function ti(e,t,n,r){let i=new Uint8Array(e.flatMap(e=>t(e))),a=n?new gn(i,1,1):new at(i,1,1,e.length);return a.colorSpace=r?mt:``,a.wrapS=a.wrapT=gt,a.magFilter=a.minFilter=D,a.needsUpdate=!0,a}function ni(e){let t={POSITION:`position`,NORMAL:`normal`,TEXCOORD_0:`uv`,TEXCOORD_1:`uv1`,COLOR_0:`color`,COLOR_1:`tone`},n=new N;for(let[r,{array:i,size:a,normalized:o}]of Object.entries(e.attributes))n.setAttribute(t[r]??r.replace(/^_/,``).toLowerCase(),new j(i,a,o));e.index&&n.setIndex(new j(e.index.array,1));let{position:r,rotation:i,scale:a}=e,o=new k().compose(new E(...r),new tn(...i),new E(...a)),s=n.attributes.position,c=new Float32Array(s.count*3),l=new E;for(let e=0;e<s.count;e++)l.fromBufferAttribute(s,e).applyMatrix4(o).toArray(c,e*3);return n.setAttribute(`position`,new j(c,3)),n}function ri(e){let t=`tyre-shadow`;if(!e.materials.has(t)){let n=new Uint8Array(16384);for(let e=0,t=0;e<64;e++)for(let r=0;r<64;r++,t+=4){let i=Math.max(0,Math.abs((r+.5)/64*2-1)*1.68-.62),a=Math.max(0,Math.abs((e+.5)/64*2-1)*2.63-1.62);n.set([3,4,6,205*we.smoothstep(1-Math.hypot(i,a)/.95,0,1)],t)}let r=new gn(n,64,64);r.magFilter=r.minFilter=D,r.needsUpdate=!0,e.textures.set(t,r),e.materials.set(t,new le({map:r,transparent:!0,depthWrite:!1}))}return e.materials.get(t)}var ii=new P,ai=new E,oi=new E,si=[new E,new E,new E];function ci(e,t,n,r=1){t.extractBasis(...si);let[i,a,o]=[...si].sort((e,t)=>e.lengthSq()-t.lengthSq()),s=o.length(),c=Math.max(a.length(),i.length())*s;if(c<.02)return;ii.set(n);let l=Math.min(60,Math.max(1,Math.ceil(s/4))),u=Math.min(c*.85*r,46*l)/l;ai.setFromMatrixPosition(t),oi.copy(o).divideScalar(l);for(let t=0;t<l;t++){let n=t-(l-1)/2;e.push([ai.x+oi.x*n,ai.y+oi.y*n,ai.z+oi.z*n,ii.r*u,ii.g*u,ii.b*u,0])}}var li=class{area=[0,0,0,0];tunnels=[0,0,0,0];map=null;bake(e,t,n,r,i){if(this.dispose(),this.tunnels=r===`neon`?[.62,1,1.12,1]:r===`canyon`?[1.25,.72,.36,0]:[1.1,.95,.75,0],!e.length||!t.length)return;let a=1/0,o=1/0,s=-1/0,c=-1/0;for(let{x:e,z:n}of t)a=Math.min(a,e*12),s=Math.max(s,e*12),o=Math.min(o,n*12),c=Math.max(c,n*12);let l=Math.max(s-a,c-o)+130,u=Math.min(i?224:384,Math.ceil(l/1.4));a=(a+s-l)/2,o=(o+c-l)/2;let d=l/u,f=new Float32Array(u*u*4),p=(e,t,r)=>n.some(n=>Math.abs(e-n.x)<n.sizeX&&Math.abs(r-n.z)<n.sizeZ&&Math.abs(t-n.y)<3.4);for(let[t,n,r,i,s,c,l]of e){if(p(t,n,r))continue;let e=Math.min(38,l||5+5.2*Math.sqrt(Math.max(i,s,c))),m=(t-a)/d-.5,h=(r-o)/d-.5,g=e/d;for(let t=Math.max(0,Math.ceil(h-g));t<=Math.min(u-1,h+g);t++)for(let r=Math.max(0,Math.ceil(m-g));r<=Math.min(u-1,m+g);r++){let a=((r-m)**2+(t-h)**2)*d*d,o=1-a/(e*e);if(o<=0)continue;let l=o*o/(9+a),p=(t*u+r)*4;f[p]+=i*l,f[p+1]+=s*l,f[p+2]+=c*l,f[p+3]+=(i+s+c)*l*(n-1.5)}}e.length=0;let m=new Uint16Array(f.length);for(let e=0;e<f.length;e++)m[e]=ve.toHalfFloat(f[e]);let h=new gn(m,u,u,sn,de);h.minFilter=h.magFilter=D,h.needsUpdate=!0,this.map=h,this.area=[a,o,1/l,4.5]}use(){tr[0]=this.map??er,I.glowArea.set(this.area),I.tunnelLight.set(this.tunnels)}dispose(){this.map?.dispose(),this.map=null,this.area=[0,0,0,0]}},ui={clear:{cloud:0,rain:0,wet:0,mist:0},overcast:{cloud:.78,rain:0,wet:0,mist:.25},rain:{cloud:1,rain:1,wet:1,mist:.55},fog:{cloud:.68,rain:0,wet:.28,mist:1}},di={coast:0,canyon:74,neon:44},{smoothstep:fi}=we;function pi(e,t,n){if(Object.hasOwn(ui,e))return ui[e];let r=(n+di[t])%108,i=(e,t,n,i)=>fi(r,e,t)*(1-fi(r,n,i)),a=i(23,36,52,64);return{cloud:i(4,29,59,92),rain:a,wet:i(23,39,62,100),mist:.48*a+.68*i(52,69,72,92)}}function mi(e){if(e.textures.has(`weather`))return e.textures.get(`weather`);let t=new Uint8Array(262144),n=Ei(9741),r=Float32Array.from({length:65536},n);function i(e,t,n){let i=Math.floor(e),a=Math.floor(t),o=fi(e-i,0,1),s=fi(t-a,0,1),c=i%n,l=(i+1)%n,u=a%n*256,d=(a+1)%n*256;return(r[c+u]*(1-o)+r[l+u]*o)*(1-s)+(r[c+d]*(1-o)+r[l+d]*o)*s}for(let e=0;e<256;e++)for(let n=0;n<256;n++){let a=e*256+n,o=0;for(let t=8,r=.5;t<=256;t*=2,r*=.5)o+=i(n*t/256,e*t/256,t)*r;t[a*4]=Math.round(255*o),t[a*4+1]=Math.round(255*i(n/4,e/4,64)),t[a*4+2]=Math.round(255*r[a]),t[a*4+3]=255}let a=new gn(t,256,256);return a.wrapS=a.wrapT=gt,a.magFilter=D,a.minFilter=Ce,a.generateMipmaps=a.needsUpdate=!0,e.textures.set(`weather`,a),a}var hi={paint:{roughness:.46,metalness:0,dirt:.42},matte:{roughness:.86,metalness:0,dirt:.5},metal:{roughness:.3,metalness:.75,dirt:.3},rail:{roughness:.4,metalness:.82,dirt:.55},glass:{roughness:.06,metalness:0,dirt:.08},concrete:{roughness:.88,metalness:0,dirt:.8},decal:{roughness:.8,metalness:0,dirt:.5}};function gi(e,t,n,r=!1){let{roughness:i,metalness:a,dirt:o}=hi[n]??hi.paint,s=new ge({color:t,roughness:i,metalness:a,side:n===`rail`||n===`concrete`||r?0:2,polygonOffset:n===`decal`,polygonOffsetFactor:-1,polygonOffsetUnits:-1});return s.defines={STANDARD:``,DIRT:o.toFixed(2)},r&&(s.defines.BOXY=1),n===`concrete`&&(s.defines.CAST=1),s.customProgramCacheKey=()=>`prop`+n+r,s.onBeforeCompile=t=>{t.uniforms.grain={value:mi(e)},t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>
        varying vec3 vSite;
        #ifdef BOXY
          varying vec3 vLocal, vFace;
          flat varying vec3 vHalf;
          flat varying mat3 vFrame;
        #endif`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
        #ifdef USE_INSTANCING
          mat4 pose = modelMatrix * instanceMatrix;
        #else
          mat4 pose = modelMatrix;
        #endif
        vSite = (pose * vec4(position, 1.)).xyz;
        #ifdef BOXY
          vec3 span = vec3(length(pose[0].xyz), length(pose[1].xyz), length(pose[2].xyz));
          vFrame = mat3(pose[0].xyz / span.x, pose[1].xyz / span.y, pose[2].xyz / span.z);
          vHalf = span * .5;
          vLocal = position * span;
          vFace = normal;
        #endif`),t.fragmentShader=t.fragmentShader.replace(`#include <common>`,`#include <common>
        uniform sampler2D grain;
        varying vec3 vSite;
        #ifdef BOXY
          varying vec3 vLocal, vFace;
          flat varying vec3 vHalf;
          flat varying mat3 vFrame;
        #endif`).replace(`#include <color_fragment>`,`#include <color_fragment>
        vec3 streaks = texture2D(grain, vec2((vSite.x + vSite.z) * .19, vSite.y * .045)).rgb;
        vec3 spots = texture2D(grain, (vSite.xz + vSite.y * vec2(.61, .37)) * .21).rgb;
        float soil = clamp(streaks.r * .75 + spots.r * .45 - .22, 0., 1.);
        diffuseColor.rgb *= 1. - DIRT * soil * .85;
        #ifdef CAST
          vec3 pores = texture2D(grain, (vSite.xy + vSite.zz) * 1.7).rgb;
          diffuseColor.rgb *= .90 + .16 * pores.g - .16 * step(.90, pores.b);
        #endif`).replace(`#include <roughnessmap_fragment>`,`
        float roughnessFactor = clamp(roughness + (spots.g - .4) * .22 + DIRT * soil * .24, .04, 1.);
        roughnessFactor = mix(roughnessFactor, .14, climate.x * .7 * step(.05, DIRT));`).replace(`#include <normal_fragment_maps>`,`#include <normal_fragment_maps>
        #ifdef BOXY
        {
          vec3 rest = vHalf - abs(vLocal);
          float radius = min(.045, .2 * min(vHalf.x, min(vHalf.y, vHalf.z)));
          vec3 near = (1. - smoothstep(0., radius, rest)) * (1. - abs(vFace)) * (1. - smoothstep(.4, 1.6, length(dFdx(vLocal)) / radius));
          vec3 bent = normalize(vFace + sign(vLocal) * near * .8);
          normal = normalize((viewMatrix * vec4(vFrame * bent, 0.)).xyz);
          diffuseColor.rgb *= 1. + .22 * max(near.x, max(near.y, near.z));
        }
        #endif`)},s}function _i(e){let t=[],n=[],r=[],i=e?[.19,.35]:[.3,.92];function a(e,a,o,s=!1){let c=e.map(([e,t])=>[e/i[0]-.5,t/i[1]-.5]);for(let e=0;e<c.length-+!s;e++){let[s,l]=c[e],[u,d]=c[(e+1)%c.length],f=t.length/3,p=(d-l)*i[1],m=-(u-s)*i[0],h=Math.hypot(p,m)||1;t.push(s,l,a,u,d,a,s,l,o,u,d,o);for(let e=0;e<4;e++)n.push(-p/h,-m/h,0);r.push(f,f+2,f+1,f+1,f+2,f+3)}}let o=(e,t,n)=>[[n,e],[0,e+t*.1],[0,e+t*.24],[n*.8,e+t*.42],[n*.8,e+t*.58],[0,e+t*.76],[0,e+t*.9],[n,e+t]],s=e?o(0,.35,.075):o(.56,.36,.085);a(s,-.5,.5),a([...s].reverse().map(([e,t])=>[e+.012,t]),-.5,.5),e||(a([[.055,.1],[.03,.14],[.03,.34],[.055,.38]],-.5,.5),a([[.066,.38],[.041,.34],[.041,.14],[.066,.1]],-.5,.5));for(let o=0;o<6;o++){let s=(o+.5)/6-.5,c=.07/12,l=i[0],u=e?.3:.88,d=e?.09:.1,f=e?.05:0,p=[[d,f],[d,u],[l,u],[l,f]];a(p,s-c,s+c,!0);for(let e of[-1,1]){let a=t.length/3;for(let[r,a]of p)t.push(r/i[0]-.5,a/i[1]-.5,s+e*c),n.push(0,0,e);r.push(...e>0?[a,a+2,a+1,a,a+3,a+2]:[a,a+1,a+2,a,a+2,a+3])}}let c=new N;return c.setAttribute(`position`,new A(t,3)),c.setAttribute(`normal`,new A(n,3)),c.setIndex(r),c}function vi(){let e=[[-.5,-.5],[-.5,-.36],[-.14,-.02],[-.02,.5],[.02,.5],[.14,-.02],[.5,-.36],[.5,-.5]],t=[],n=[],r=[];e.slice(0,-1).forEach(([i,a],o)=>{let[s,c]=e[o+1],l=-(c-a)*.92,u=(s-i)*.3,d=Math.hypot(l,u),f=t.length/3;t.push(i,a,-.5,s,c,-.5,i,a,.5,s,c,.5);for(let e=0;e<4;e++)n.push(l/d,u/d,0);r.push(f,f+2,f+1,f+1,f+2,f+3)});for(let i of[-1,1]){let a=t.length/3;for(let[r,a]of e)t.push(r,a,i/2),n.push(0,0,i);for(let[e,t,n,o]of[[0,1,6,7],[1,2,5,6],[2,3,4,5]])r.push(...(i>0?[e,o,n,e,n,t]:[e,n,o,e,t,n]).map(e=>a+e))}let i=new N;return i.setAttribute(`position`,new A(t,3)),i.setAttribute(`normal`,new A(n,3)),i.setIndex(r),i}var yi=`mix(2.1, 1.05, climate.w)`,bi=`(present.x > 1.5 ? 1.5 / present.y : ${yi})`,xi=class{constructor(e=null){this.store=e,this.airUniforms=ir,this.geometries=new Map,this.materials=new Map,this.textures=new Map,this.matrix=new ut,this.lamps=[],this.followers=new Map}follow(e,t){if(!this.followers.has(e))return;let{copies:n,part:r}=this.followers.get(e);r?Si(t,r):n.add(t)}scan(e,t=`rocks`){let n=new pe(.5,1),r={copies:new Set([n]),part:null};n.computeBoundingBox();let i=n.boundingBox.getSize(new E);return n.scale(1/i.x,1/i.y,1/i.z),this.followers.set(e,r),this.store?.track(Tr(t).then(({parts:t})=>{let n=this.store.light&&t.find(t=>t.name===e+`-lean`);r.part=ni(n||t.find(t=>t.name===e));for(let e of r.copies)Si(e,r.part);r.copies.clear()})),n}geometry(e){if(typeof e!=`string`)return e;if(!this.geometries.has(e)){let t;switch(e){case`box`:t=new on;break;case`plane`:t=new vt,t.rotateX(-Math.PI/2);break;case`rock`:t=new pe(.5,0);break;case`cone`:t=new pt(.5,1,14);break;case`taper`:t=new fn(.39,.5,1,12);break;case`pole`:t=new fn(.5,.5,1,12);break;case`disc`:t=new fn(.5,.5,1,28);break;case`leaf`:t=new N,t.setAttribute(`position`,new A([-.02,0,0,-.24,.18,.38,0,.28,.38,.24,.18,.38,0,-.17,1],3)),t.setIndex([0,2,1,0,3,2,1,2,4,2,3,4]),t.computeVertexNormals();break;case`rail`:t=_i(!1);break;case`bridgeRail`:t=_i(!0);break;case`barrier`:t=vi();break;case`boulder0-lean`:case`boulder1-lean`:case`boulder2-lean`:case`boulder3-lean`:case`boulder0`:case`boulder1`:case`boulder2`:case`boulder3`:case`crag0`:case`crag1`:t=this.scan(e);break;default:throw Error(`Unbekannte Geometrie `+e)}this.geometries.set(e,t)}return this.geometries.get(e)}mat(e,t=`paint`,n=!1){let r=e+`/`+t+(n?`/box`:``);if(!this.materials.has(r)){let i;if(t===`guide`)i=new le({color:e}),i.defines={PLAIN_COLOUR:``};else if(t===`unlit`||t===`carLamp`||t===`litDecal`||t===`soft`||t===`glassField`){let n=t===`soft`?.2:t===`glassField`?.35:1;i=new le({color:e,transparent:n<1,opacity:n,depthWrite:n===1,polygonOffset:t===`litDecal`,polygonOffsetFactor:-1,polygonOffsetUnits:-1,side:2}),t===`carLamp`&&(i.customProgramCacheKey=()=>t),i.onBeforeCompile=e=>{e.fragmentShader=e.fragmentShader.replace(`#include <opaque_fragment>`,`outgoingLight *= ${t===`carLamp`?bi:yi};
#include <opaque_fragment>`)}}else i=gi(this,e,t,n);this.materials.set(r,i)}return this.materials.get(r)}transform(e,t,n,r=1,i=1,a=1,o=0,s=0,c=0){return this.matrix.position.set(e,t,n),this.matrix.rotation.set(o,s,c),this.matrix.scale.set(r,i,a),this.matrix.updateMatrix(),this.matrix.matrix.clone()}dispose(){for(let e of[this.geometries,this.materials,this.textures]){for(let t of e.values())t.dispose();e.clear()}}};function Si(e,t){for(let n of[`position`,`normal`,`uv`,`shade`])t.attributes[n]?e.setAttribute(n,t.attributes[n]):e.deleteAttribute(n);e.setIndex(t.index)}var Ci=class{constructor(e){this.p=e,this.buckets=new Map}add(e,t,n,r,i,a=1,o=1,s=1,c=0,l=0,u=0,d=`paint`){let f=this.p.geometry(e),p=d!==`glassField`&&d!==`soft`,m=this.p.mat(p?`#ffffff`:t,d,e===`box`),h=f.uuid+m.uuid;this.buckets.has(h)||this.buckets.set(h,{geo:f,mat:m,items:[],colors:p?[]:null});let g=this.buckets.get(h);g.items.push(this.p.transform(n,r,i,a,o,s,c,l,u)),g.colors?.push(t),d===`unlit`&&ci(this.p.lamps,g.items.at(-1),t,e===`plane`?.2:1)}beam(e,t,n,r,i=r,a=`box`,o=`paint`){let s=new E().addVectors(t,n).multiplyScalar(.5),c=new E().subVectors(n,t),l=c.length();if(l<1e-4)return;let u=new tn().setFromUnitVectors(new E(0,1,0),c.normalize()),d=new ie().setFromQuaternion(u);this.add(a,e,s.x,s.y,s.z,r,l,i,d.x,d.y,d.z,o)}build(){let e=new M,t=new P;for(let{geo:n,mat:r,items:i,colors:a}of this.buckets.values()){let o=new O(n,r,i.length);for(let e=0;e<i.length;e++)o.setMatrixAt(e,i[e]),a&&o.setColorAt(e,t.set(a[e]));o.instanceMatrix.needsUpdate=!0,o.computeBoundingSphere(),e.add(o)}return e}};function wi(e){e.traverse(e=>{!e.isMesh||e.material.transparent||e.userData.keepsShadow||(e.castShadow=!0,e.receiveShadow=!0)})}function Ti(e){e?.traverse(e=>{(e.isInstancedMesh||e.isBatchedMesh)&&e.dispose(),e.userData.ownsGeo&&e.geometry?.dispose(),e.userData.ownsMat&&e.material?.dispose()}),e?.removeFromParent()}function Ei(e){return()=>(e=Math.imul(e,1664525)+0x3c6ef35f>>>0)/4294967296}var ea=class{constructor(){this.frame=new ut,this.item=new ut}site(e,t,n,r=0){this.frame.position.set(e,t,n),this.frame.rotation.set(0,r,0),this.frame.updateMatrix()}shape(e,t,n,r,i,a=1,o=1,s=1,c=0,l=0,u=0,d=!1){this.item.position.set(n,r,i),this.item.rotation.set(l,c,u,`YXZ`),this.item.scale.set(a,o,s),this.stamp(e,t,d)}beam(e,t,n,r,i=r,a=!1){let o=new E(...t),s=new E(...n);this.item.position.copy(o).lerp(s,.5);let c=s.sub(o);this.item.scale.set(r,c.length(),i),this.item.quaternion.setFromUnitVectors(new E(0,1,0),c.normalize()),this.stamp(`box`,e,a)}},ta={sport:[[-2.11,.85,.32,.73,.77],[-1.87,1.04,.31,.87,.88],[-1.34,1.09,.3,.96,.84],[-.84,1.03,.3,.88,.86],[-.28,.96,.3,.81,.85],[.57,.98,.29,.8,.84],[1.23,1.07,.28,.79,.72],[1.67,1.03,.28,.72,.72],[1.94,.95,.29,.65,.75],[2.12,.84,.3,.6,.71]],rally:[[-1.86,.91,.4,.9,.83],[-1.7,.99,.36,.97,.89],[-1.16,1.05,.35,1.01,.91],[-.64,.97,.36,.99,.89],[.49,.97,.36,.97,.88],[1.18,1.04,.35,.96,.9],[1.59,1,.36,.9,.86],[1.86,.9,.39,.83,.83]],muscle:[[-2.17,.95,.39,.83,.9],[-1.87,1.04,.34,.93,.98],[-1.41,1.07,.32,1,.97],[-.81,1.01,.32,.94,.93],[.39,.96,.33,.89,.89],[1.36,1.04,.33,.94,.93],[1.92,1.01,.34,.91,.95],[2.19,.94,.37,.82,.9]],buggy:[[-1.53,.56,.43,.71,.48],[-1.07,.67,.39,.78,.53],[-.72,.65,.36,.55,.55],[.45,.61,.34,.52,.49],[.86,.64,.39,.69,.52],[1.27,.57,.41,.73,.47],[1.56,.45,.46,.65,.41]],kart:[[-1.48,.55,.29,.47,.5],[-1.13,.54,.24,.43,.43],[-.65,.48,.23,.37,.42],[.43,.43,.22,.34,.38],[.88,.35,.23,.53,.28],[1.3,.29,.25,.47,.24],[1.56,.25,.29,.41,.2]]},na={sport:[[-1.41,.79,.8,.85,.73],[-1.08,.83,.82,1.08,.72],[-.61,.82,.82,1.39,.64],[-.3,.82,.81,1.44,.64],[.13,.8,.8,1.4,.61],[.71,.8,.78,.98,.71],[1.01,.78,.75,.8,.75]],rally:[[-1.65,.89,.93,1.03,.84],[-1.46,.87,.95,1.5,.75],[-1.25,.85,.97,1.65,.73],[-.51,.85,.97,1.69,.72],[.12,.84,.95,1.63,.68],[.88,.84,.91,.97,.79]],muscle:[[-1.59,.86,.9,.95,.82],[-1.26,.86,.92,1.08,.76],[-.69,.84,.92,1.41,.65],[-.46,.83,.91,1.45,.65],[.12,.82,.89,1.43,.65],[.94,.83,.86,.94,.8]]},ra=class{constructor(){this.position=[],this.color=[],this.tone=[],this.tint=new P}finish(e,t=0,n=.5,r=0,i=0){this.now=[...this.tint.set(e).toArray(),t],this.look=[n,r,i,1]}emit(...e){for(let t of e)this.position.push(...t),this.color.push(...this.now),this.tone.push(...this.look)}stations(e){let t;for(let[n,r,i,a,o]of e){let s=Math.max(i,a-.08),c=[[r,i,n],[r,s,n],[o,a,n],[-o,a,n],[-r,s,n],[-r,i,n]];if(t)for(let e=0;e<c.length;e++){let n=(e+1)%c.length;this.emit(t[e],t[n],c[n],t[e],c[n],c[e])}if(!t||n===e.at(-1)[0])for(let e=1;e<c.length-1;e++)this.emit(c[0],c[t?e:e+1],c[t?e+1:e]);t=c}}add(e,t){let{position:n}=e.attributes,r=new E,i=e.index;for(let e=0;e<(i?.count??n.count);e++)this.emit(r.fromBufferAttribute(n,i?i.getX(e):e).applyMatrix4(t).toArray())}build(){let e=new N;return e.setAttribute(`position`,new A(this.position,3)),e.setAttribute(`color`,new A(this.color,4)),e.setAttribute(`tone`,new A(this.tone,4)),e.computeVertexNormals(),e}};function ia(e,t,n,r,i){let a=new ra,[o,s,c]=r,l=na[t];(n===`body`||n===`far`)&&(a.finish(`#ffffff`,1,.4,0,1),a.stations(ta[t])),l&&(n===`glass`||n===`far`)&&(a.finish(`#16222a`,0,.1),a.stations(l));let u=e.transform(0,0,0,2*c,.3,2*c,0,0,Math.PI/2);if(n===`wheel`&&(a.finish(`#1b1d20`,0,.8),a.add(e.geometry(`pole`),u)),n===`far`){a.finish(`#1b1d20`,0,.8);for(let t of[-1,1])for(let n of[-o,o])a.add(e.geometry(`pole`),new k().makeTranslation(t*s,c,n).multiply(u))}if(n===`tail`||n===`far`){a.finish(`#aa2232`,.25,.3);for(let n of[-1,1])a.add(e.geometry(`box`),e.transform(n*i.x,i.rearY,i.rear-.06,t===`kart`||t===`buggy`?.22:.45,.09,.04))}return n===`driver`&&(a.finish(`#262b33`,0,.8),a.emit([0,.5,-.3],[.01,.5,-.3],[0,.51,-.3])),a.build()}var aa=new WeakMap;function oa(e,t,n,r){aa.has(e)||aa.set(e,new Map);let i=aa.get(e);if(i.has(t))return i.get(t);let a={version:0,has:e=>!!a.parts?.some(t=>t.name===e),geometry(i,o=!1){let s=i===`body`?`lean`:i+`-lean`,c=o&&a.has(s)?s:i,l=`car/`+t+`/`+c+`/`+a.version;if(!e.geometries.has(l)){let o=a.parts?.find(e=>e.name===c),s=o?ni(o):ia(e,t,i,n,r);s.computeBoundingSphere(),e.geometries.set(l,s)}return e.geometries.get(l)}};return i.set(t,a),e.store?.track(Tr(`car-`+t).then(({parts:e})=>{a.parts=e,a.version++})),a}var sa=`#include <common>
  attribute vec4 tone;
  varying vec4 vTone;
  varying vec3 vPanel;`,ca=`#include <begin_vertex>
  vTone = tone;
  vPanel = position;`;function la(e,t){let n=`car/`+t;if(e.materials.has(n))return e.materials.get(n);let r=!e.store||e.store.light,i=new(r?ge:et)({color:t,vertexColors:!0,roughness:1,metalness:1,...r?{}:{clearcoat:1,clearcoatRoughness:.035}});return e.carLamps??={value:1},i.customProgramCacheKey=()=>`car`+r,i.onBeforeCompile=t=>{t.uniforms.lampLevel=e.carLamps,t.uniforms.grain={value:mi(e)},t.vertexShader=t.vertexShader.replace(`#include <common>`,sa).replace(`#include <begin_vertex>`,ca),t.fragmentShader=t.fragmentShader.replace(`#include <common>`,`#include <common>
        #define SKY_OCCLUSION mix(1., vTone.w, .92)
        uniform float lampLevel;
        uniform sampler2D grain;
        varying vec4 vTone;
        varying vec3 vPanel;`).replace(`#include <color_fragment>`,`
        float code = vColor.a;
        bool painted = code > .85;
        vec3 streaks = texture2D(grain, vec2(vPanel.z * .55 + vPanel.x * .3, vPanel.y * .8)).rgb;
        // Road film gathers low on the sides and behind the wheels.
        float film = smoothstep(.62, .16, vPanel.y + .28 * streaks.r) * .55 * (1. - climate.x * .6);
        vec3 flake = texture2D(grain, vec2(vPanel.z + vPanel.y * .37, vPanel.x + vPanel.y * .61) * 9.).rgb;
        diffuseColor = vec4(painted ? diffuse * (.93 + .14 * flake.b) : vColor.rgb, 1.);
        if (code < .2 || painted) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.105, .092, .078), film * .62);`).replace(`#include <roughnessmap_fragment>`,`float roughnessFactor = mix(painted ? .40 : vTone.x, .85, film);`).replace(`#include <metalnessmap_fragment>`,`float metalnessFactor = (painted ? .38 : vTone.y) * (1. - film);`).replace(`#include <clearcoat_normal_fragment_maps>`,`#include <clearcoat_normal_fragment_maps>
        #ifdef USE_CLEARCOAT
          // Rain beads on lacquer. The outline of each drop bends the reflection.
          if (climate.x > .02 && vTone.z > .5) {
            vec2 at = abs(airWay.y) > .6 ? vPanel.xz : abs(airWay.x) > .5 ? vPanel.zy : vPanel.xy;
            vec2 texel = vec2(1. / 256., 0.);
            float here = texture2D(grain, at * .42).b;
            vec2 slope = vec2(texture2D(grain, at * .42 + texel.xy).b, texture2D(grain, at * .42 + texel.yx).b) - here;
            clearcoatNormal = normalize(clearcoatNormal + (viewMatrix * vec4(slope.x, 0., slope.y, 0.)).xyz * climate.x * .35 * smoothstep(9., 3., length(vViewPosition)));
          }
        #endif`).replace(`#include <normal_fragment_maps>`,`#include <normal_fragment_maps>
vec3 airWay = inverseTransformDirection(normal, viewMatrix);`).replace(`#include <lights_physical_fragment>`,`#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat = vTone.z * (1. - film);
        #endif`).replace(`#include <emissivemap_fragment>`,`
        if (code > .4 && code < .6) totalEmissiveRadiance += vColor.rgb * lampLevel;
        if (code > .65 && code < .85) totalEmissiveRadiance += vColor.rgb * .6;`),r&&(t.fragmentShader=t.fragmentShader.replace(`float roughnessFactor = mix(painted ? .40`,`float roughnessFactor = mix(painted ? .20`))},e.materials.set(n,i),i}function ua(e){if(e.materials.has(`car-glass`))return e.materials.get(`car-glass`);let t=new ge({vertexColors:!0,roughness:.05,metalness:0,transparent:!0,depthWrite:!1});return t.onBeforeCompile=t=>{t.uniforms.grain={value:mi(e)},t.vertexShader=t.vertexShader.replace(`#include <common>`,sa).replace(`#include <begin_vertex>`,ca),t.fragmentShader=t.fragmentShader.replace(`#include <common>`,`#include <common>
uniform sampler2D grain;
varying vec4 vTone;
varying vec3 vPanel;`).replace(`#include <color_fragment>`,`float cover = vColor.a > .5 ? .04 : .62;
diffuseColor = vec4(vColor.a > .5 ? vec3(0.) : vColor.rgb, 1.);`).replace(`#include <opaque_fragment>`,`
        vec3 shine = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
        if (climate.x > .02) shine *= 1. + climate.x * smoothstep(.72, .9, texture2D(grain, vec2(vPanel.x + vPanel.z * .3, vPanel.y - vPanel.z * .2) * .9).b);
        float veil = clamp(cover + max(shine.r, max(shine.g, shine.b)) * .55, 0., 1.);
        outgoingLight = (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse) * cover / veil + shine / veil;
        diffuseColor.a = veil;
        #include <opaque_fragment>`)},e.materials.set(`car-glass`,t),t}function da(e){if(!e.materials.has(`car-ghost`)){e.materials.set(`car-ghost-depth`,new le({colorWrite:!1}));let t=new Te({color:`#54e3e1`,transparent:!0,opacity:.24,depthWrite:!1,fog:!0});t.onBeforeCompile=e=>{e.fragmentShader=e.fragmentShader.replace(`#include <opaque_fragment>`,`
        float edge = pow(1. - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.);
        outgoingLight = diffuse * (.55 + 1.6 * edge) * mix(.8, 1.2, climate.w);
        diffuseColor.a = opacity + .5 * edge;
        #include <opaque_fragment>`)},e.materials.set(`car-ghost`,t)}return{depth:e.materials.get(`car-ghost-depth`),skin:e.materials.get(`car-ghost`)}}var fa={sport:{pad:`#29313b`,insert:`#354654`,accent:`#75e3ed`,rim:`#191d24`,spoke:`#83929d`},rally:{pad:`#292c30`,insert:`#505861`,accent:`#ffb93f`,rim:`#292a2d`,spoke:`#b0bdc3`},muscle:{pad:`#332d2a`,insert:`#764934`,accent:`#ffe1a2`,rim:`#79422b`,spoke:`#c0bdaf`},buggy:{pad:`#343c3d`,insert:`#566451`,accent:`#faad58`,rim:`#24282a`,spoke:`#848f91`},kart:{pad:`#262a31`,insert:`#3e4852`,accent:`#ff6951`,rim:`#242830`,spoke:`#8b9aa2`}},pa=[[0,1,!0],[.5,.5,!1],[.5,-.5,!1],[0,-1,!0],[-.5,-.5,!1],[-.5,.5,!1],[0,0,!0]],ma=[`012345`,`12`,`01643`,`01623`,`5612`,`05623`,`056432`,`012`,`0123456`,`501623`];function ha(e,t,n,r,i,a,o){let s=String(t);for(let t=0;t<s.length;t++){let c=n+(s.length/2-t-.5)*a*1.55;for(let n of ma[Number(s[t])]){let[t,s,l]=pa[Number(n)];e.add(`box`,o,c-t*a,r+s*a,i,a*(l?.9:.2),a*(l?.2:.9),.001,0,0,0,`unlit`)}}}function ga(e,t,n,r,i,a,o){let s=`cockpit-binnacle/`+n;if(!e.geometries.has(s)){let t=new yn;t.moveTo(-.18,-.086),t.lineTo(.17,-.086),n===`sport`||n===`muscle`?(t.quadraticCurveTo(.185,-.084,.185,-.06),t.lineTo(.178,.018),t.quadraticCurveTo(.163,.101,.082,.103),t.quadraticCurveTo(.04,.106,-.017,.068),t.quadraticCurveTo(-.041,.056,-.066,.072),t.quadraticCurveTo(-.16,.1,-.177,.02)):(t.lineTo(.185,-.066),t.lineTo(.185,.058),t.lineTo(.154,.089),t.lineTo(-.135,.089),t.lineTo(-.18,.045)),t.closePath(),e.geometries.set(s,new ne(t,{depth:.095,bevelEnabled:!0,bevelThickness:.006,bevelSize:.005,bevelSegments:2,curveSegments:12}))}let c=new F(e.geometry(s),e.mat(r.pad));c.position.set(i,a,o+.008),t.add(c)}function _a(e,t,n,r,i){let{driverEye:a,model:o}=r,s=a.y-.202,c=a.z+.72,l=o===`muscle`,u=l?`#f1dfb8`:`#17232b`,d=l?`#302c28`:`#c9dfdd`;if(ga(e,n,o,i,a.x,s,c),o===`rally`||o===`buggy`||o===`kart`)for(let e of[-1,1])t.add(`disc`,i.spoke,a.x+.16*e,s-.061,c,.012,.009,.012,Math.PI/2);let f=[];for(let r=0;r<2;r++){let o=r===0,l=a.x+(o?.08:-.091),p=o?.084:.062;t.add(`disc`,i.spoke,l,s,c,2*p,.02,2*p,Math.PI/2,0,0,`metal`),t.add(`disc`,u,l,s,c-.011,1.86*p,.006,1.86*p,Math.PI/2);let m=o?22:12;for(let e=0;e<=m;e++){let n=-2.04+e*4.08/m,r=p*(e%2?.08:.15),i=p*.86-r/2;t.add(`box`,e>m*.82?`#de6847`:d,l-i*Math.sin(n),s+i*Math.cos(n),c-.016,.002,r,.002,0,0,n,`unlit`),o&&[0,6,12,18,22].includes(e)&&ha(t,e*10,l-p*.54*Math.sin(n),s+p*.54*Math.cos(n),c-.017,.005,d)}let h=new M;h.position.set(l,s,c-.02);let g=new F(e.geometry(`box`),e.mat(`#ff764c`,`unlit`));g.position.y=p*.31,g.scale.set(.004,p*.92,.003),h.add(g),n.add(h),f.push(h),t.add(`disc`,i.spoke,l,s,c-.024,.016,.006,.016,Math.PI/2,0,0,`metal`)}r.needles=f}function va(e,t,n){let r=e.userData;if(n&&!r.cockpit){let e=new M,n=new Ci(t);_a(t,n,e,r,fa[r.model]),e.add(n.build()),r.chassis.add(e),r.cockpit=e}r.cockpit&&(r.cockpit.visible=n,r.kit.has(`cockpit`)&&!r.interior&&(r.interior=new F(r.kit.geometry(`cockpit`),r.parts.body.material),r.interior.receiveShadow=r.interior.userData.keepsShadow=!0,r.cockpit.add(r.interior))),po(e)}var ya={sport:{x:.61,front:2.053,frontY:.545,rear:-2.11,rearY:.68},rally:{x:.63,front:1.8,frontY:.765,rear:-1.86,rearY:.81},muscle:{x:.67,front:2.163,frontY:.77,rear:-2.17,rearY:.75},buggy:{x:.46,front:1.56,frontY:.63,rear:-1.53,rearY:.68},kart:{x:.55,front:1.56,frontY:.45,rear:-1.48,rearY:.285}},ba=`#aa2232`,xa=`#ff6055`;function Sa(e,t,n,r){let{x:i,front:a,frontY:o}=ya[r];t.material=n.mat(ba,`carLamp`),t.receiveShadow=!1,e.userData.tailLenses=t,e.userData.runningLightMaterial=t.material,e.userData.stopLightMaterial=n.mat(xa,`carLamp`),e.userData.headlightMounts=[-i,i].map(e=>new E(e,o,a+.13))}function Ca(e){return!!(e.brakeLights||e.hardBraking||e.handbraking)}function wa(){let e=new te(`#ffefd3`,60,105,.36,.95,1);return e.target.position.set(0,-1.05,20),e.add(e.target),e}function Ta(e,t){let{x:n,rear:r,rearY:i,front:a,frontY:o}=ya[t],s=new N;s.setAttribute(`position`,new A([-n,i,r-.11,n,i,r-.11,-n,o,a+.12,n,o,a+.12],3)),e.lensLight??={height:{value:1},glare:{value:0}};let c=new pn({depthWrite:!1,transparent:!0,blending:2,uniforms:{...ir(),...e.lensLight,braking:{value:!1}},vertexShader:`
      uniform float height, glare;
      uniform bool braking;
      varying vec3 tint;
      varying float strength;
      void main() {
        vec4 source = modelViewMatrix * vec4(position, 1.);
        vec3 axis = normalize(modelViewMatrix[2].xyz) * sign(position.z);
        float angle = dot(normalize(-source.xyz), axis);
        bool tail = position.z < 0.;
        tint = tail ? vec3(1., .055, .018) : vec3(1., .92, .79);
        strength = smoothstep(.08, .7, angle) * (1. - smoothstep(45., 90., -source.z));
        strength *= (tail && braking ? 1.3 : .51) * (.55 + glare);
        gl_Position = projectionMatrix * source;
        gl_PointSize = clamp(height * projectionMatrix[1][1] * .55 / max(1., -source.z), 1., 180.);
      }`,fragmentShader:`
      #include <fog_pars_fragment>
      varying vec3 tint;
      varying float strength;
      void main() {
        vec2 d = 2. * gl_PointCoord - 1.;
        float bloom = pow(max(0., 1. - length(d)), 3.);
        float strip = exp(-dot(d * d, vec2(5., 240.)));
        gl_FragColor = vec4(tint, strength * (.62 * bloom + .5 * strip));
        #include <colorspace_fragment>
      }`}),l=new it(s,c);return l.renderOrder=3,l.userData.ownsMat=l.userData.ownsGeo=!0,l}var Ea=new WeakMap,eo=new k,to=new k().makeRotationY(Math.PI),no={sport:[1.27,1.01,.39],rally:[1.17,.98,.41],buggy:[1.2,1.08,.48],muscle:[1.38,.98,.41],kart:[1,.97,.31]},ro=(e,t,n)=>new E(e,t,n);function io(e,t=1/0){if(Ea.has(e))return Ea.get(e);let n=new Map,r=new en,{position:i}=e.attributes;for(let e=0;e<i.count;e++){let a=ro(i.getX(e),i.getY(e),i.getZ(e));if(a.y>t)continue;r.expandByPoint(a);let o=Math.round(a.x*25)+`,`+Math.round(a.z*25),s=n.get(o);s?a.y>s.top.y?s.top=a:a.y<s.bottom.y&&(s.bottom=a):n.set(o,{top:a,bottom:a})}let a=[];for(let{top:e,bottom:t}of n.values())a.push(e),e.y-t.y>.001&&a.push(t);let o={profile:a,bounds:r};return Ea.set(e,o),o}var ao={sport:[.28,1.2,-.15],rally:[.29,1.38,-.13],muscle:[.32,1.32,-.09],buggy:[0,1.32,-.3],kart:[0,1.035,.025]};function oo(e,t,[n,r,i],a){let o=a=>{let o=new O(e.userData.kit.geometry(`wheel`,!0),t,4);return o.instanceMatrix.setUsage(be),o.boundingSphere=new _n(ro(0,i,0),Math.hypot(r,n)+i+.5),e.userData[a]=o,e.add(o),o};o(`tyres`).castShadow=!a,a||(o(`brakes`).visible=!1);for(let t of[-1,1])for(let a of[-1,1]){let o=t*r,s=a*n,c=new M,l=new M;t<0&&(l.rotation.y=Math.PI),c.name=(a===1?`front`:`rear`)+(t<0?`-right`:`-left`),c.position.set(o,i,s),c.add(l),e.add(c),e.userData.wheels.push({knuckle:c,roller:l,radius:i,front:a>0})}e.userData.wheelbase=2*n,so(e)}function so(e){let{wheels:t,tyres:n,brakes:r}=e.userData;for(let e=0;e<t.length;e++){let{knuckle:i,roller:a}=t[e];i.updateMatrix(),a.updateMatrix(),n.setMatrixAt(e,eo.multiplyMatrices(i.matrix,a.matrix)),r&&r.setMatrixAt(e,a.rotation.y?eo.multiplyMatrices(i.matrix,to):i.matrix)}n.instanceMatrix.needsUpdate=!0,r&&(r.instanceMatrix.needsUpdate=!0)}function co(e,t){(function(e,t){let n=e.userData;n.tailLenses&&(n.tailLenses.material=Ca(t)?n.stopLightMaterial:n.runningLightMaterial)})(e,t);let{chassis:n,wheels:r,wheelbase:i}=e.userData;n.position.y=t.spring||0,n.rotation.x=0;let a=t.steerAngle||0;if(e.userData.steeringWheel&&(e.userData.steeringWheel.rotation.z=-a*3.2),e.userData.needles&&e.userData.cockpit.visible){let n=Math.abs(t.speed||0)*3.6;e.userData.needles[0].rotation.z=-2.04+Math.min(n/220,1)*4.08;let r=t.yaw||0,i=(t.vx||0)*Math.cos(r)-(t.vz||0)*Math.sin(r),a=Math.atan2(i,Math.max(2,Math.abs(t.speed||0)));e.userData.needles[1].rotation.z=Math.max(-2.04,Math.min(2.04,a*4))}let o=Math.tan(a)/i;for(let{knuckle:e,roller:n,radius:a,front:s}of r)s&&(e.rotation.y=Math.atan(i*o/(1-e.position.x*o))),n.rotation.x=(t.wheelTravel||0)/a%(Math.PI*2);so(e)}function lo(e,t=`sport`,n=`#ff6830`,r=!1){l.includes(t)||(t=`sport`),s(n)||(n=`#ff6830`);let i=new M,a=new M,o=no[t],c=oa(e,t,o,ya[t]),u=ro(...ao[t]);Object.assign(a.userData,{chassis:i,model:t,color:n,kit:c,layout:o,driverEye:u,wheels:[],parts:{},ghost:r,near:null}),a.add(i);let d=r&&da(e),f=r?d.skin:la(e,n),p=(e,t)=>{let n=a.userData.parts[e]=new F(c.geometry(e,!0),t);return n.userData.keepsShadow=!0,n.receiveShadow=!r&&e!==`glass`,i.add(n),n};if(p(`body`,f),r){let e=p(`mask`,d.depth);e.renderOrder=-1,e.receiveShadow=!1}else{p(`driver`,f),p(`caster`,function(e){return e.materials.has(`car-caster`)||e.materials.set(`car-caster`,new le({colorWrite:!1,depthWrite:!1})),e.materials.get(`car-caster`)}(e)).castShadow=!0,t!==`buggy`&&t!==`kart`&&(i.userData.exteriorGlass=p(`glass`,ua(e)),i.userData.exteriorGlass.renderOrder=1);let n=new M;n.position.set(u.x,u.y-.345,u.z+.51),n.rotation.x=-.24,a.userData.steeringWheel=p(`steer`,f),n.add(a.userData.steeringWheel),i.add(n),Sa(a,p(`tail`,null),e,t)}oo(a,f,o,r);for(let e of[`tyres`,`brakes`])a.userData[e]&&(a.userData[e].receiveShadow=!r,a.userData[e].userData.keepsShadow=!0);return uo(a,!1),a}function uo(e,t){let{kit:n,parts:r,tyres:i,brakes:a,version:o}=e.userData;if(e.userData.near===t&&o===n.version)return;e.userData.near=t,e.userData.version=n.version;let s=n.version>0;r.body.geometry=n.geometry(`body`,!t),i.geometry=n.geometry(`wheel`,!t),r.mask?(r.mask.geometry=r.body.geometry,fo(e)):(r.driver.geometry=n.geometry(`driver`,!t),r.tail.geometry=n.geometry(`tail`,!t),r.glass&&(r.glass.geometry=n.geometry(`glass`,!t)),r.caster.geometry=n.geometry(`body`,!0),r.steer.geometry=s?n.geometry(`steer`):n.geometry(`driver`,!0),a.geometry=s?n.geometry(`brake`):i.geometry,fo(e),po(e))}function fo(e){let{kit:t,parts:n}=e.userData,r=io(t.geometry(`body`,!0)).bounds.max.y+.02,i=[io(n.body.geometry,r)];if(!n.mask)for(let e of[n.driver,n.glass,n.tail])e&&i.push(io(e.geometry));e.userData.rolloverProfile=i.flatMap(({profile:e})=>e),e.userData.chassisBounds=i.reduce((e,{bounds:t})=>e.union(t),new en)}function po(e){let{parts:t,brakes:n,near:r,version:i,cockpit:a}=e.userData,o=!!a?.visible;n.visible=r&&i>0,t.steer.visible=i>0&&(r||o),t.driver.visible=!o,t.glass&&(t.glass.visible=!o)}function mo(e,t,n){if(n){let n=new F(t.userData.kit.geometry(`far`),da(e).skin);return n.userData.keepsShadow=!0,n.userData.rig=t,n}if(!e.materials.has(`far-car`)){let t=new ge({vertexColors:!0,roughness:.38,metalness:.1});t.onBeforeCompile=e=>{e.vertexShader=`attribute float lamp; varying float vLamp;
`+e.vertexShader.replace(`#include <begin_vertex>`,`#include <begin_vertex>
 vLamp = lamp;`),e.fragmentShader=`varying float vLamp;
`+e.fragmentShader.replace(`#include <opaque_fragment>`,`outgoingLight = mix(outgoingLight, vColor.rgb * ${bi}, vLamp);
#include <opaque_fragment>`)},e.materials.set(`far-car`,t)}let r=new F(new N,e.materials.get(`far-car`));return r.castShadow=r.receiveShadow=!0,r.userData.ownsGeo=!0,Object.assign(r.userData,{rig:t,braking:!1,running:t.userData.runningLightMaterial.color,stop:t.userData.stopLightMaterial.color}),ho(r),r}function ho(e){let{rig:t,running:n,stop:r,braking:i}=e.userData,{kit:a,color:o}=t.userData;e.userData.version=a.version;let s=a.geometry(`far`),c=s.attributes.color,l=new P(o),u=new P,d=new Float32Array(c.count*3),f=new Float32Array(c.count),p=[];for(let e=0;e<c.count;e++){let t=c.getW(e);t>.85?u.copy(l):u.setRGB(c.getX(e),c.getY(e),c.getZ(e)),t>.15&&t<.35&&(p.push(e),f[e]=1,u.copy(i?r:n)),u.toArray(d,e*3)}let{geometry:m}=e;m.dispose(),m.setAttribute(`position`,s.attributes.position),m.setAttribute(`normal`,s.attributes.normal),m.setAttribute(`color`,new j(d,3)),m.setAttribute(`lamp`,new j(f,1)),m.setIndex(s.index),m.boundingSphere=s.boundingSphere,e.userData.tail=p}function go(e,t){let{rig:n,tail:r,running:i,stop:a}=e.userData;if(!r){e.geometry=n.userData.kit.geometry(`far`);return}let o=Ca(t),s=e.userData.version!==n.userData.kit.version;if(o===e.userData.braking&&!s)return;e.userData.braking=o,s&&ho(e);let c=e.geometry.attributes.color,l=o?a:i;for(let t of e.userData.tail)c.setXYZ(t,l.r,l.g,l.b);c.needsUpdate=!0}var _o=10,vo=4,yo=class{constructor(e,t){this.view=e,this.waitForFiles=t,this.linked=this.drawn=this.shown=0,this.batch=2}share(e){let{programs:t}=this.view.renderer.info,n=t.length?this.linked/t.length:0,r=this.materials?this.drawn/this.materials.length:0;return this.shown=Math.max(this.shown,.3*e+.4*n+.3*r)}waiting(){let{renderer:e,scene:t,camera:n,probe:r,colourPass:i,linked:a,arriving:o}=this.view;if(this.fence){let t=e.getContext();if(t.clientWaitSync(this.fence,0,0)===t.TIMEOUT_EXPIRED)return!0;t.deleteSync(this.fence),this.fence=null;let n=performance.now()-this.sent;n>700?this.batch=Math.max(1,this.batch>>1):n<300&&(this.batch*=2)}(this.missing===void 0||this.missing&&!o)&&(this.missing=o,e.compile(t,n),r.compile(),i?.compile());let{programs:s}=e.info,c=performance.now()+_o;for(let e of s)a.has(e)||performance.now()>c||!e.isReady()||(e.getUniforms(),a.add(e),yr.signs++);return this.linked=s.filter(e=>a.has(e)).length,this.linked<s.length||this.waitForFiles&&o>0}draw(){let{renderer:e,scene:t,camera:n,colourPass:r}=this.view;if(!this.materials){let e=new Set;t.traverseVisible(({material:t})=>{for(let n of[t].flat())n?.visible&&e.add(n)}),this.materials=[...e]}let i=new Set(this.materials.slice(this.drawn,this.drawn+this.batch));if(!i.size)return!1;let a=this.materials.filter(e=>e.visible&&!i.has(e));for(let e of a)e.visible=!1;let o=e.getViewport(new yt);r?e.setRenderTarget(r.frame):(e.setViewport(0,0,vo,vo),e.setScissor(0,0,vo,vo),e.setScissorTest(!0));try{e.render(t,n)}finally{for(let e of a)e.visible=!0;r?e.setRenderTarget(null):(e.setScissorTest(!1),e.setViewport(o))}let s=e.getContext();return this.sent=performance.now(),this.fence=s.fenceSync(s.SYNC_GPU_COMMANDS_COMPLETE,0),s.flush(),this.drawn+=i.size,yr.signs++,!0}},bo=new ln(-1,1,1,-1,0,1),xo=class{constructor(){this.geometry=new N,this.geometry.setAttribute(`position`,new A([-1,-1,0,3,-1,0,-1,3,0],3)),this.mesh=new F(this.geometry),this.mesh.frustumCulled=!1,this.scene=new nt().add(this.mesh),this.scene.matrixWorldAutoUpdate=!1,this.materials=[]}material(e,t,n){let r=new pn({uniforms:e,fragmentShader:t,depthTest:!1,depthWrite:!1,toneMapped:!1,...n,vertexShader:`varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`});return this.materials.push(r),r}compile(e,t=this.materials){for(let n of t)this.mesh.material=n,e.compile(this.scene,bo)}render(e,t,n,r=0,i=0){this.mesh.material=t,e.setRenderTarget(n,r,i),e.render(this.scene,bo)}dispose(){this.geometry.dispose();for(let e of this.materials)e.dispose()}};function So(e,t){let n=e.getRenderTarget(),r=e.getActiveCubeFace(),i=e.getActiveMipmapLevel(),{enabled:a}=e.xr,{autoUpdate:o}=e.shadowMap,{autoClear:s}=e;e.xr.enabled=!1,e.shadowMap.autoUpdate=!1,e.autoClear=!1;try{t()}finally{e.setRenderTarget(n,r,i),e.xr.enabled=a,e.shadowMap.autoUpdate=o,e.autoClear=s}}var Co=`vec3 open(vec3 c) { return c / max(1. - max(c.r, max(c.g, c.b)), .0006); }`,wo=class{constructor(e,{samples:t=4,shading:n=!1}={}){this.renderer=e,this.shading=n;let r={type:de,depthBuffer:!1,minFilter:D,magFilter:D};this.frame=new fe(4,4,{...r,depthBuffer:!0,samples:t}),n&&(this.frame.depthTexture=new ee(4,4,me),this.contact=[0,1].map(()=>new fe(2,2,{...r,type:re}))),this.levels=Array.from({length:5},()=>new fe(2,2,r)),this.pass=new xo;let i=e=>({value:e}),a=this.texel=i(new xt),o=this.source=i(null);this.down=this.pass.material({source:o,texel:a,first:this.first=i(!0)},`
      uniform sampler2D source; uniform vec2 texel; uniform bool first; varying vec2 vUv;
      ${Co}
      vec3 take(vec2 o) {
        vec3 c = texture(source, vUv + o * texel).rgb;
        if (!first) return c;
        c = min(open(c), vec3(40.));
        float peak = max(c.r, max(c.g, c.b));
        return c * smoothstep(.75, 2.6, peak) / (1. + .12 * peak);
      }
      void main() {
        vec3 c = .25 * (take(vec2(-.5)) + take(vec2(.5)) + take(vec2(.5, -.5)) + take(vec2(-.5, .5))) * .5;
        c += .125 * (take(vec2(-1.5, 0.)) + take(vec2(1.5, 0.)) + take(vec2(0., 1.5)) + take(vec2(0., -1.5)));
        gl_FragColor = vec4(c, 1.);
      }`),this.up=this.pass.material({source:o,texel:a},`
      uniform sampler2D source; uniform vec2 texel; varying vec2 vUv;
      void main() {
        vec3 c = 4. * texture(source, vUv).rgb;
        for (int i = 0; i < 4; i++) {
          vec2 side = i < 2 ? vec2(float(i) * 2. - 1., 0.) : vec2(0., float(i) * 2. - 5.);
          vec2 corner = vec2(i % 2 == 0 ? -1. : 1., i < 2 ? -1. : 1.);
          c += 2. * texture(source, vUv + side * texel).rgb + texture(source, vUv + corner * texel).rgb;
        }
        gl_FragColor = vec4(c / 16. * .82, 1.);
      }`,{blending:5,blendSrc:201,blendDst:201,blendEquation:100}),n&&this.makeContact(),this.finish=this.pass.material({...ir(),frame:i(this.frame.texture),glow:i(this.levels[0].texture),contact:i(this.contact?.[0].texture??null),texel:a,speed:this.speed=i(0),size:this.size=i(new xt)},`
      ${lr}
      uniform sampler2D frame, glow, contact; uniform vec2 size; uniform float speed; varying vec2 vUv;
      ${Co}
      vec3 take(vec2 uv) {
        vec3 c = open(texture(frame, uv).rgb);
        ${n?`c *= texture(contact, uv).r;`:``}
        return c;
      }
      void main() {
        vec2 d = vUv - .5;
        vec3 c = take(vUv);
        ${n?`
        // Only the outer edge of a fast frame smears. The road stays sharp.
        float smear = speed * smoothstep(.30, 1.1, dot(d, d) * 2.4);
        if (smear > .003) {
          float jitter = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
          for (int i = 1; i < 6; i++) c += take(vUv - d * smear * (float(i) - jitter) * .006);
          c /= 6.;
        }`:``}
        c += texture(glow, vUv).rgb * .085;
        c *= 1. - .30 * smoothstep(.16, .95, dot(d, d) * 1.7);
        c = encodeSRGB(film(c));
        float grain = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
        gl_FragColor = vec4(c + (grain - .5) / 255., 1.);
      }`)}makeContact(){let e=e=>({value:e});this.lens=e(new yt);let t=`
      uniform highp sampler2D depth; uniform vec4 lens; uniform vec2 pixel; varying vec2 vUv;
      float viewZ(vec2 uv) { return lens.x * lens.y / (lens.y - texture(depth, uv).r * (lens.y - lens.x)); }`;this.pixel=e(new xt),this.search=this.pass.material({depth:e(this.frame.depthTexture),lens:this.lens,pixel:this.pixel},`
      ${t}
      // Read from the middle of a texel. On its border the depth of one row and
      // the place of the next would tilt a level road.
      vec3 at(vec2 uv) {
        vec2 full = vec2(textureSize(depth, 0));
        uv = (floor(uv * full - .25) + .5) / full;
        float z = viewZ(uv); return vec3((uv * 2. - 1.) * lens.zw * z, -z); }
      void main() {
        vec3 p = at(vUv);
        if (-p.z > 90.) { gl_FragColor = vec4(1.); return; }
        vec3 l = p - at(vUv - vec2(pixel.x, 0.)), r = at(vUv + vec2(pixel.x, 0.)) - p;
        vec3 b = p - at(vUv - vec2(0., pixel.y)), t = at(vUv + vec2(0., pixel.y)) - p;
        vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
        float turn = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
        float reach = .85 + .012 * -p.z, radius = min(.12, reach / (-p.z * lens.w * 2.)), sum = 0.;
        for (int i = 0; i < 8; i++) {
          float a = (float(i) + turn) * .7853982;
          vec2 dir = vec2(cos(a) * lens.w / lens.z, sin(a)) * radius;
          float top = .06;
          for (int k = 1; k <= 3; k++) {
            float f = (float(k) - .6 * fract(turn * 7.3 + float(i) * .37)) / 3.;
            vec3 v = at(vUv + dir * f * f) - p;
            float len = length(v);
            top = max(top, dot(v, n) / max(len, .001) * (1. - smoothstep(.55 * reach, reach, len)));
          }
          sum += top - .06;
        }
        float ao = clamp(1. - sum / 8. * 1.55, 0., 1.);
        gl_FragColor = vec4(mix(ao * ao * .35 + ao * .65, 1., smoothstep(45., 90., -p.z)));
      }`),this.smooth=this.pass.material({depth:e(this.frame.depthTexture),lens:this.lens,pixel:this.pixel,source:this.source,along:this.along=e(new xt)},`
      ${t} uniform sampler2D source; uniform vec2 along;
      void main() {
        float z = viewZ(vUv), sum = texture(source, vUv).r, total = 1.;
        for (int i = -3; i <= 3; i++) {
          if (i == 0) continue;
          vec2 uv = vUv + along * pixel * float(i);
          float w = exp(-abs(viewZ(uv) - z) * 9. / z) * (1. - abs(float(i)) * .2);
          sum += texture(source, uv).r * w;
          total += w;
        }
        gl_FragColor = vec4(sum / total);
      }`)}compile(){this.pass.compile(this.renderer)}resize(e,t){(this.frame.width!==e||this.frame.height!==t)&&(this.frame.setSize(e,t),this.contact?.forEach(n=>n.setSize(Math.ceil(e/2),Math.ceil(t/2))),this.levels.forEach((n,r)=>n.setSize(Math.max(1,e>>r+1),Math.max(1,t>>r+1))))}draw(e,t,n=0){let{renderer:r,pass:i,levels:a,frame:o}=this,{width:s,height:c}=r.domElement;this.resize(s,c),I.present[0]=1,r.setRenderTarget(o),r.render(e,t),I.present[0]=2,So(r,()=>{if(this.shading){let e=Math.tan(t.fov*Math.PI/360);this.lens.value.set(t.near,t.far,e*t.aspect,e),this.pixel.value.set(1/this.contact[0].width,1/this.contact[0].height),i.render(r,this.search,this.contact[0]),this.source.value=this.contact[0].texture,this.along.value.set(1,0),i.render(r,this.smooth,this.contact[1]),this.source.value=this.contact[1].texture,this.along.value.set(0,1),i.render(r,this.smooth,this.contact[0])}let e=o;for(let[t,n]of a.entries())this.first.value=t===0,this.source.value=e.texture,this.texel.value.set(1/e.width,1/e.height),i.render(r,this.down,n),e=n;for(let e=a.length-1;e>0;e--)this.source.value=a[e].texture,this.texel.value.set(1/a[e].width,1/a[e].height),i.render(r,this.up,a[e-1]);this.speed.value=n,i.render(r,this.finish,null)}),r.setRenderTarget(null)}dispose(){this.frame.depthTexture?.dispose(),this.frame.dispose(),this.contact?.forEach(e=>e.dispose());for(let e of this.levels)e.dispose();this.pass.dispose()}},To=6360,Eo=6460,es=[.005802,.013558,.0331],ts=.003996,ns=44e-5,rs=[65e-5,.001881,85e-6],is=64,as=24,os=24,ss=8,cs=(e,t,n)=>Math.max(t,Math.min(n,e));function ls(e,t){t[0]=Math.exp(-e/8),t[1]=Math.exp(-e/1.2),t[2]=Math.max(0,1-Math.abs(e-25)/15)}function us(e,t){let n=e*e*(t*t-1)+To*To;return t<0&&n>=0?{distance:-e*t-Math.sqrt(n),ground:!0}:{distance:-e*t+Math.sqrt(Math.max(0,e*e*(t*t-1)+Eo*Eo)),ground:!1}}var ds=class{constructor(){this.turbidity=0,this.transmittance=new Float32Array(4608),this.multiple=new Float32Array(576),this.d=new Float32Array(3),this.a=new Float32Array(3),this.b=new Float32Array(3),this.setTurbidity(1)}setTurbidity(e){if(e===this.turbidity)return;this.turbidity=e;let{transmittance:t,d:n}=this;for(let r=0;r<as;r++)for(let i=0;i<is;i++){let a=6360.01+(r/23)**2*99.98,o=i/63*2-1,s=Math.sign(o)*o*o,{distance:c}=us(a,s),l=[0,0,0];for(let t=0;t<24;t++){let r=c*((t+.5)/24)**2,i=c*(2*t+1)/576;ls(Math.max(0,Math.sqrt(a*a+r*r+2*a*s*r)-To),n);let o=n[1]*.004436000000000001*e;for(let e=0;e<3;e++)l[e]+=i*(n[0]*es[e]+o+n[2]*rs[e])}for(let e=0;e<3;e++)t[(r*is+i)*3+e]=Math.exp(-l[e])}this.scatterAgain()}through(e,t,n){let r=(Math.sign(t)*Math.sqrt(Math.abs(t))+1)/2*63,i=Math.sqrt(cs((e-To)/100,0,1))*23,a=Math.min(62,Math.floor(r)),o=Math.min(22,Math.floor(i)),s=r-a,c=i-o,l=cs((t- -Math.sqrt(Math.max(0,1-(To/e)**2)))/.018+.5,0,1),u=(o*is+a)*3,d=u+192;for(let e=0;e<3;e++){let t=this.transmittance;n[e]=l*((t[u+e]*(1-s)+t[u+3+e]*s)*(1-c)+(t[d+e]*(1-s)+t[d+3+e]*s)*c)}return n}scatterAgain(){let{multiple:e,turbidity:t}=this;for(let n=0;n<ss;n++)for(let r=0;r<os;r++){let i=6360.02+(n/7)**2*99.9,a=r/23*2-1,o=Math.sign(a)*a*a,s=[0,0,0],c=[0,0,0];for(let e=0;e<32;e++){let n=1-(2*e+1)/32,r=e*2.399963,a=Math.sqrt(1-n*n),l=n*o+a*Math.cos(r)*Math.sqrt(1-o*o),{distance:u,ground:d}=us(i,n),f=[1,1,1];for(let e=0;e<10;e++){let r=u*((e+.5)/10)**2,a=u*(2*e+1)/100,d=Math.sqrt(i*i+r*r+2*i*n*r);ls(Math.max(0,d-To),this.d),this.through(d,cs((i*o+r*l)/d,-1,1),this.a);for(let e=0;e<3;e++){let n=this.d[0]*es[e]+this.d[1]*ts*t,r=n+this.d[1]*ns*t+this.d[2]*rs[e],i=Math.exp(-r*a),o=f[e]*n*(1-i)/Math.max(r,1e-7);s[e]+=o*this.a[e]/(4*Math.PI),c[e]+=o,f[e]*=i}}if(d){this.through(6360.01,cs((i*o+u*l)/To,-1,1),this.a);let e=cs((i*o+u*l)/To,0,1)*.25/Math.PI;for(let t=0;t<3;t++)s[t]+=f[t]*this.a[t]*e}}for(let t=0;t<3;t++)e[(n*os+r)*3+t]=s[t]/32/(1-Math.min(.92,c[t]/32))}}echo(e,t,n){let r=(Math.sign(t)*Math.sqrt(Math.abs(t))+1)/2*23,i=Math.sqrt(cs((e-To)/100,0,1))*7,a=Math.min(22,Math.floor(r)),o=Math.min(6,Math.floor(i)),s=r-a,c=i-o,l=(o*os+a)*3,u=l+72,d=this.multiple;for(let e=0;e<3;e++)n[e]=(d[l+e]*(1-s)+d[l+3+e]*s)*(1-c)+(d[u+e]*(1-s)+d[u+3+e]*s)*c;return n}sunlight(e,t=new Float32Array(3)){this.through(6360.1,e,t);for(let e=0;e<3;e++)t[e]*=4;return t}radiance(e,t,n,r,i){let{d:a,a:o,b:s,turbidity:c}=this,l=6360.1,u=Math.sqrt(1-e*e),d=Math.sqrt(1-n*n),{distance:f}=us(l,e);i.fill(0);let p=[1,1,1],m=e*n+u*d*t,h=.76,g=[m,-m].map(e=>[.0596831*(1+e*e),.1193662*(1-h*h)*(1+e*e)/(2.5776*(1.5776-2*h*e)**1.5)]);for(let t=0;t<14;t++){let u=f*((t+.5)/14)**2,d=f*(2*t+1)/196,h=Math.sqrt(l*l+u*u+2*l*e*u);ls(Math.max(0,h-To),a);let _=(l*n+u*m)/h;for(let e=0;e<2;e++){let t=e?r:1;if(!t)continue;let n=cs(e?-_:_,-1,1);this.through(h,n,o),this.echo(h,n,s);for(let n=0;n<3;n++){let r=a[0]*es[n],l=a[1]*ts*c,u=r+l+a[1]*ns*c+a[2]*rs[n],f=o[n]*(r*g[e][0]+l*g[e][1])+s[n]*(r+l);i[n]+=4*t*p[n]*f*(1-Math.exp(-u*d))/Math.max(u,1e-7)}}for(let e=0;e<3;e++)p[e]*=Math.exp(-d*(a[0]*es[e]+a[1]*.004436000000000001*c+a[2]*rs[e]))}return i}},fs={coast:{start:.36,turbidity:1.1,tint:[1,1,1],ground:[.1,.22,.24],skyline:.02,nightTop:[.009,.018,.044],nightLow:[.04,.066,.104],haze:52e-5,fall:.013,base:-11,hazeTint:[.94,1,1.04],clouds:.72,exposure:[1.7,4.8],low:[.95,1,1.07],high:[1.04,1,.95],saturation:1.12,contrast:1.06},canyon:{start:.2,turbidity:1.9,tint:[1.05,1,.92],ground:[.3,.17,.1],skyline:.06,nightTop:[.009,.015,.036],nightLow:[.05,.06,.092],haze:62e-5,fall:.01,base:-15,hazeTint:[1.12,1,.84],clouds:.5,exposure:[1.6,4.8],low:[1.02,.98,1.02],high:[1.06,1,.92],saturation:1.1,contrast:1.08},neon:{start:.5,turbidity:2.2,tint:[.96,.96,1.05],ground:[.1,.09,.11],skyline:.22,nightTop:[.011,.024,.078],nightLow:[.082,.064,.168],cityGlow:[.036,.031,.062],nightfall:.2,haze:85e-5,fall:.012,base:-33,hazeTint:[1,.96,1.05],clouds:.7,exposure:[3.3,2.6],low:[.96,.97,1.1],high:[1.03,1,1],saturation:1.14,contrast:1.08}},ps={"summit-run":{start:.115,turbidity:.8,tint:[1,1,1],ground:[.1,.13,.06],skyline:.12,azimuth:0,nightTop:[.007,.014,.034],nightLow:[.03,.046,.076],haze:58e-5,fall:.0075,hazeTint:[.96,1,1.02],clouds:.85,exposure:[1.75,4.6],low:[.94,.99,1.08],high:[1.045,1,.945],saturation:1.1,contrast:1.07},"skyport-rush":{start:.18,azimuth:-.71,turbidity:1,ground:[.16,.22,.23],clouds:.6},"palm-sprint":{start:.335,azimuth:.505,turbidity:1.35,hazeTint:[1.04,1,.95],clouds:.65,low:[.95,1,1.05],high:[1.07,1,.91],saturation:1.16},"tidal-viaduct":{start:.405,turbidity:2,hazeTint:[1.08,1,.92],haze:7e-4,clouds:.8,exposure:[1.7,5.2],nightTop:[.012,.019,.044],nightLow:[.066,.078,.104],low:[.93,1,1.07],high:[1.1,1,.86],saturation:1.08,sea:{deep:[.012,.04,.046],murk:[.6,.22,.19],bed:[.36,.32,.24],swell:1.1,fall:.1}},"neon-switchback":{start:.512},"midnight-express":{start:.585,tint:[.95,1,1.04],nightLow:[.058,.052,.07],cityGlow:[.034,.028,.04],low:[.93,1,1.08],high:[1.08,1,.89]},"redrock-rally":{start:.2,clouds:.35},"caldera-rift":{start:.42,shade:[3.1,1],turbidity:3.1,tint:[1.04,.97,.97],ground:[.07,.05,.05],hazeTint:[1.12,.97,.92],haze:8e-4,moonSky:.45,nightTop:[.01,.013,.03],nightLow:[.074,.035,.022],nightfall:.2,exposure:[1.6,5.2],low:[1,.96,1.06],high:[1.08,1,.9],clouds:.75}};function ms(e,t){return{azimuth:0,shade:[2.1,.85],...fs[e]??fs.coast,...ps[t]}}var hs=180,{smoothstep:gs,lerp:_s,clamp:vs}=we,ys=40,bs=16,xs=26,Ss=-.24,Cs=new Map;function ws(e){let t=Cs.get(e);if(t)return t;let n=new ds,r=new Float32Array(3);n.setTurbidity(e);let i=new Float32Array(640*xs*3),a=new Uint16Array(640*xs*4);for(let e=0,t=0;e<xs;e++){let o=Ss+(e/25)**2*1.24;for(let e=0;e<ys;e++)for(let s=0;s<bs;s++,t++){n.radiance((e/39)**2*.9999,Math.cos(s/15*Math.PI),o,0,r);for(let e=0;e<3;e++)i[t*3+e]=r[e],a[t*4+e]=ve.toHalfFloat(r[e]);a[t*4+3]=15360}}let o=new vn(a,bs,ys,xs);Object.assign(o,{type:de,format:sn,minFilter:D,magFilter:D}),o.needsUpdate=!0;let s=Float32Array.from({length:192},()=>0);for(let e=0;e<64;e++)s.set(n.sunlight((e/63)**2),e*3);return t={values:i,texture:o,sunlight:s},Cs.set(e,t),t}function Ts({values:e},t,n,r,i){let a=Math.acos(vs(n,-1,1))/Math.PI*15,o=Math.sqrt(vs(t,0,1))*39,s=Math.sqrt(vs((r-Ss)/1.24,0,1))*25,c=Math.min(14,a|0),l=Math.min(38,o|0),u=Math.min(24,s|0),d=a-c,f=o-l,p=s-u,m=1920,h=u*m+l*48+c*3;for(let t=0;t<3;t++){let n=t=>(e[t]*(1-d)+e[t+3]*d)*(1-f)+(e[t+48]*(1-d)+e[t+48+3]*d)*f;i[t]=n(h+t)*(1-p)+n(h+t+m)*p}return i}function Es({sunlight:e},t,n){let r=Math.sqrt(vs(t,0,1))*63,i=Math.min(62,r|0),a=r-i;for(let t=0;t<3;t++)n[t]=e[i*3+t]*(1-a)+e[i*3+3+t]*a;return n}var ec=Array.from({length:128},(e,t)=>{let n=1-(2*t+1)/128,r=Math.sqrt(1-n*n),i=t*2.399963;return[r*Math.cos(i),n,r*Math.sin(i)]}),tc=[.72,.88,1.16],nc=.105,rc=[.018,.042,.112],ic=[.06,.062,.092],ac=class{constructor(e,t){this.theme=e,this.elapsed=0,this.up=new Float32Array(3),this.setPalette(t)}dispose(){for(let{texture:e}of Cs.values())e.dispose()}setPalette(e={}){this.look=ms(this.theme,e.mapId),this.elapsed&&this.start!==void 0||(this.start=this.look.start),this.table=ws(this.look.turbidity)}update({scenery:e,scene:t,sun:n},r,i=pi(`clear`),a=0){let{cloud:o,rain:s,mist:c,wet:l}=i,{look:u,table:d,up:f}=this;this.elapsed=(this.elapsed+r)%hs;let p=(this.elapsed/hs+this.start)*Math.PI*2,m=e.dome.material.uniforms,h=Math.cos(p),g=Math.sin(p),_=m.solarDirection.value.set(-.8*h+.24*g,.9165*g,.6*h+.32*g).normalize();if(u.azimuth){let e=Math.cos(u.azimuth),t=Math.sin(u.azimuth);_.set(_.x*e+_.z*t,_.y,_.z*e-_.x*t)}let v=gs(_.y,-.22,.28),y=1-gs(_.y,-.2,u.nightfall??.06),b=gs(-_.y,-.16,.03)*(1-gs(-_.y,.08,.26)),x=u.nightTop.map((e,t)=>e*y+rc[t]*b),S=u.nightLow.map((e,t)=>e*y+ic[t]*b),C=Math.max(1e-4,Math.hypot(_.x,_.z)),w=_.x/C,T=_.z/C,E=Es(d,Math.abs(_.y),new Float32Array(3)),D=1-.965*gs(o,.12,.95),ee=_.y>=0;for(let e=0;e<3;e++)E[e]*=ee?1:nc*tc[e];let te=gs(Math.abs(_.y),0,.05),ne=new Float32Array(3),re=new Float32Array(3),ie=new Float32Array(3),ae=m.deck.value,oe=.55-.22*s,se=nc*(u.moonSky??1),ce=(e,t,n,r)=>{let i=Math.max(1e-4,Math.hypot(e,n)),a=(e*w+n*T)/i;Ts(d,t,a,_.y,ne),Ts(d,t,-a,-_.y,re);let o=(1-Math.max(0,t))**3;for(let e=0;e<3;e++)r[e]=u.tint[e]*(ne[e]+re[e]*se*tc[e])+_s(x[e],S[e],o);return r},O=new Float32Array(3);f.fill(0);for(let[e,t,n]of ec)if(t>0){ce(e,t,n,O);for(let e=0;e<3;e++)f[e]+=O[e]*t*4*Math.PI/ec.length}for(let e=0;e<3;e++)ie[e]=f[e]+E[e]*te*Math.abs(_.y);let le=.3*ie[0]+.59*ie[1]+.11*ie[2];for(let e=0;e<3;e++)ae[e]=_s(le,ie[e],.35)*[.97,1,1.05][e]*oe/Math.PI+y*(u.cityGlow?.[e]??0);let{skyLight:k}=I,ue=m.ground.value,de=gs(o,.05,.95),fe=e=>_s(ie[e],ae[e]*Math.PI*1.1,de);for(let e=0;e<3;e++)ue[e]=u.ground[e]*fe(e)/Math.PI;k.fill(0);for(let[e,t,n]of ec){if(t>0){ce(e,t,n,O);for(let e=0;e<3;e++)O[e]=_s(O[e]+ie[e]*.045*u.clouds,ae[e]*(.7+.6*t),de)}else O.set(ue);let r=4*Math.PI/ec.length*1.28;for(let i=0;i<3;i++)k[(e>0?0:3)+i]+=O[i]*Math.abs(e)*r,k[(t>0?6:9)+i]+=O[i]*Math.abs(t)*r,k[(n>0?12:15)+i]+=O[i]*Math.abs(n)*r}let pe=_s(u.exposure[0],u.exposure[1],y)*(1+.28*de*(1-y)+.1*s),A=1-gs(Math.abs(_.y-.02),.03,.3);I.present[1]=pe*(1+.32*A);let me=.2126*k[6]+.7152*k[7]+.0722*k[8],he=_s(u.shade[0],u.shade[1],y)*(1+.7*b)/I.present[1],ge=Math.cbrt(me**3+he**3)-me;for(let e=0;e<6;e++){let t=e===2?1:e===3?.45:.8;for(let n=0;n<3;n++)k[e*3+n]+=ge*t*_s(1,k[6+n]/Math.max(me,1e-6),.6)}let _e=new Float32Array(3),ve=new Float32Array(3),{haze:ye,hazeGlow:be,hazeShape:xe}=I;ce(-w,.035,-T,_e),ce(T,.035,-w,O),ce(w,.035,T,ve);let Se=Math.max(de,c);for(let e=0;e<3;e++){let t=(_e[e]+O[e])/2*u.hazeTint[e],n=_s(t,ae[e]*1.02,Se);ye[e]=n,be[e]=Math.max(0,ve[e]*u.hazeTint[e]-t)*(1-Se)}be[3]=de,ye[3]=u.haze*(1+.8*o+.9*y)+.0052*c+.0062*c**3,xe[0]=u.fall*(1-.8*c),xe[1]=u.base,xe[2]=.28+.6*c,xe[3]=1,t.fog.color.setRGB(ye[0],ye[1],ye[2]),t.fog.density=ye[3],t.background.copy(t.fog.color),n.position.copy(_).multiplyScalar(ee?90:-90);let Ce=Math.max(1e-4,...E);n.color.setRGB(E[0]/Ce,E[1]/Ce,E[2]/Ce),n.intensity=Ce*te*D,I.sunRay[0]=n.position.x/90,I.sunRay[1]=n.position.y/90,I.sunRay[2]=n.position.z/90,I.sunRay[3]=+!!ee,I.climate[0]=l,I.climate[3]=v,I.present[2]=u.saturation*(1-.16*de-.1*y),I.present[3]=u.contrast*(1+.03*y-.05*c);for(let e=0;e<3;e++)I.gradeLow[e]=_s(u.low[e],[.9,.98,1.13][e],.55*y),I.gradeHigh[e]=_s(u.high[e],[.985,1,1.02][e],.6*Math.max(de,y));if(m.daylight.value=v,m.cloud.value.set(u.clouds*(1-.5*c),de,s,y),m.time.value=a,m.skyTable.value=d.texture,m.tint.value.fromArray(u.tint),m.nightTop.value.fromArray(x),m.nightLow.value.fromArray(S),m.keyColour.value.setRGB(E[0],E[1],E[2]).multiplyScalar(Math.max(.25,te)),m.upColour.value.setRGB(f[0],f[1],f[2]),m.skyline.value=u.skyline,m.moonSky.value=u.moonSky??1,e.water){let r=e.water.material.uniforms;r.far.value.copy(t.fog.color),r.time.value=a,r.lightDir.value.copy(n.position).normalize(),r.glint.value.copy(n.color).multiplyScalar(n.intensity)}}},oc=`
  uniform highp sampler3D skyTable;
  uniform sampler2D noiseMap, cloudMap;
  uniform vec3 solarDirection, tint, nightTop, nightLow, keyColour, upColour, deck, ground;
  uniform vec4 cloud;
  uniform float daylight, time, cloudReady, skyline, moonSky;
  float hash(vec2 cell) { return fract(sin(dot(cell, vec2(42.2, 91.7))) * 43758.545); }
  vec3 table(float height, float facing, float sun) {
    vec3 at = vec3(acos(clamp(facing, -1., 1.)) / 3.14159, sqrt(clamp(height, 0., 1.)), sqrt(clamp((sun + .24) / 1.24, 0., 1.)));
    return texture(skyTable, at * vec3(15., 39., 25.) / vec3(${bs}., ${ys}., ${xs}.)
      + .5 / vec3(${bs}., ${ys}., ${xs}.)).rgb;
  }
  vec3 skyRadiance(vec3 ray, float detail) {
    float altitude = max(ray.y, 0.);
    vec2 side = normalize(ray.xz + vec2(1e-5));
    float facing = dot(side, normalize(solarDirection.xz + vec2(1e-5)));
    vec3 moonColour = vec3(.72, .88, 1.16) * ${nc} * moonSky;
    // The table is black for a light more than 14 degrees below the horizon.
    vec3 scattered = vec3(0.);
    if (solarDirection.y > -.24) scattered = table(altitude, facing, solarDirection.y);
    if (solarDirection.y < .24) scattered += table(altitude, -facing, -solarDirection.y) * moonColour;
    vec3 col = tint * scattered;
    float low = 1. - altitude;
    col += mix(nightTop, nightLow, low * low * low);
    vec3 keyRay = solarDirection.y >= 0. ? solarDirection : -solarDirection;
    float align = dot(ray, keyRay), near = max(align, 0.);

    if (cloud.w > .01 && detail > 0.) {
      vec3 cell = ray * 170.;
      vec2 grid = abs(ray.y) > .6 ? cell.xz : vec2(atan(ray.z, ray.x) * 150., cell.y);
      vec2 id = floor(grid);
      float pick = hash(id), size = fwidth(grid.x) + fwidth(grid.y);
      vec2 offset = vec2(hash(id + 7.), hash(id + 19.)) * .6 + .2;
      float star = step(.968, pick) * smoothstep(.16 + size * .3, 0., length(fract(grid) - offset));
      col += vec3(.75, .86, 1.) * star * (.12 + 1.1 * fract(pick * 733.)) * cloud.w * smoothstep(.04, .4, altitude) * detail;
    }

    // Photographed cumulus cover, lit by the current sun or moon.
    vec2 uv = vec2(atan(ray.x, ray.z) / 6.28319 + time * .00035 + .31, sqrt(altitude));
    float lod = log2(max(1., length(fwidth(ray)) * 4096. / (6.28319 * max(.2, sqrt(1. - altitude * altitude)))));
    vec4 photo = textureLod(cloudMap, uv, min(lod, 7.));
    float bank = .5;
    if (cloud.y > .001 || cloudReady < 1.) {
      vec2 plane = ray.xz / (altitude + .11);
      bank = texture(noiseMap, plane * .11 + time * vec2(.0011, .0006)).r * .72 +
        texture(noiseMap, plane * .43 + time * vec2(.0017, .0004)).r * .28;
    }
    float cover = mix(smoothstep(.55, .66, bank), photo.a, cloudReady);
    float shade = mix(.35 + 1.1 * (bank - .5), photo.r, cloudReady);
    cover *= cloud.x * smoothstep(.0, .06, altitude) * (1. - .55 * smoothstep(.75, 1., altitude));
    float forward = .55 * pow(near, 5.) + 2.2 * pow(near, 60.);
    vec3 lit = keyColour * (.045 + .23 * shade * shade * (1. + forward)) + upColour * (.10 + .22 * shade);
    col = mix(col, lit, clamp(cover, 0., 1.));

    // The closed rain deck keeps slow structure instead of turning flat grey.
    vec3 closed = deck * (.66 + .62 * altitude) * (.70 + .62 * smoothstep(.30, .72, bank));
    float gate = smoothstep(.62 - .75 * cloud.y, .92 - .75 * cloud.y, bank + .15);
    col = mix(col, closed, gate * smoothstep(0., .2, cloud.y));

    float clearView = (1. - cloud.y) * (1. - .92 * clamp(cover, 0., 1.));
    float edge = max(fwidth(align), 1e-5);
    if (solarDirection.y >= -.03) {
      col += keyColour * (.10 * pow(near, 64.) + .9 * pow(near, 900.)) * clearView;
      col = mix(col, keyColour * 34., smoothstep(.99985 - edge, .99985 + edge, align) * clearView * detail);
    } else {
      col += keyColour * .28 * pow(near, 90.) * clearView;
      float moon = smoothstep(.99958 - edge, .99958 + edge, align) * clearView * detail;
      if (moon > 0.) col = mix(col, vec3(1.0, .97, .90) * (.55 + .9 * textureLod(noiseMap, (ray.xy - keyRay.xy) * 9. + .4, 2.).r), moon);
    }
    return col;
  }`;function sc(e){let t=()=>({value:new P}),n=()=>({value:new E});e.clouds??=e.store?.image(`clouds`,{srgb:!0,fill:()=>[128,128,128,0],wrap:1e3})??{value:null};let r=new pn({side:1,depthWrite:!1,depthTest:!1,fog:!1,uniforms:ae.merge([]),vertexShader:`
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        gl_Position.z = gl_Position.w;
      }`,fragmentShader:`
      varying vec3 vDirection;
      #include <fog_pars_fragment>
      ${oc}
      void main() {
        vec3 ray = normalize(vDirection);
        vec3 col = skyRadiance(ray, 1.);
        // The same haze that covers distant ground, integrated to the edge of the air.
        float thick = haze.w / hazeShape.x * mix(1., 2.2, hazeShape.z) / max(ray.y + .012, .0025);
        vec3 fade = exp(-min(thick, 60.) * vec3(.80, 1., 1.24));
        float towards = max(0., dot(ray, sunRay.xyz));
        vec3 veil = haze.rgb + hazeGlow.rgb * (.22 * towards * towards + .78 * pow(towards, 9.));
        col = mix(veil, col, ray.y > 0. ? fade : vec3(0.));
        // Half a grey level of noise hides the steps of a slow gradient.
        col *= 1. + (fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))) - .5) * .018;
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`});Object.assign(r.uniforms,{...e.airUniforms(),solarDirection:n(),tint:n(),nightTop:n(),nightLow:n(),keyColour:t(),upColour:t(),deck:{value:new Float32Array(3)},ground:{value:new Float32Array(3)},cloud:{value:new yt},daylight:{value:1},time:{value:0},skyline:{value:0},moonSky:{value:1},cloudReady:{value:0},skyTable:{value:null},noiseMap:{value:mi(e)},cloudMap:e.clouds});let i=new F(new ye(1350,28,16),r);return i.renderOrder=-100,i.frustumCulled=!1,i.onBeforeRender=()=>{r.uniforms.cloudReady.value=+!!e.clouds.loaded},i.userData.ownsGeo=i.userData.ownsMat=!0,i}function cc({sun:e,scene:t}){e.position.set(-34,74,38),e.color.setRGB(1,.93,.84),e.intensity=1.9,I.sunRay.set([-.38,.826,.424,1]),I.haze.set([.018,.022,.028,.004]),I.hazeGlow.fill(0),I.hazeShape.set([.01,0,1,1]),I.skyLight.set([.62,.7,.82,.72,.66,.6,1.05,1.06,1.1,.16,.15,.15,.8,.79,.8,.46,.5,.58]),I.climate.fill(0),I.climate[3]=.5,I.present.set([2,1.05,1.06,1.06]),I.gradeLow.set([.95,.98,1.06]),I.gradeHigh.set([1.02,1,.98]),t.background.setRGB(.018,.022,.028),t.fog.color.copy(t.background)}var lc=`
  float panel(vec3 ray, vec3 at, vec3 x, vec3 y, vec2 size) {
    vec3 n = normalize(cross(x, y));
    float t = dot(at, n) / dot(ray, n);
    if (t < 0.) return 0.;
    vec3 p = ray * t - at;
    vec2 d = abs(vec2(dot(p, x), dot(p, y))) - size;
    return smoothstep(.10, -.04, max(d.x, d.y));
  }
  vec3 studio(vec3 ray) {
    vec3 col = mix(vec3(.05, .055, .065), vec3(.16, .17, .19), smoothstep(-.2, .9, ray.y));
    col = mix(col, vec3(.045, .046, .05), smoothstep(.02, -.1, ray.y));
    // Two long ceiling strips, a tall side softbox and a warm back light.
    for (int i = 0; i < 2; i++)
      col += vec3(6.2, 6.0, 5.8) * panel(ray, vec3(float(i) * 3.4 - 1.7, 3.2, 0.), vec3(1., 0., 0.), vec3(0., 0., 1.), vec2(.42, 3.6));
    col += vec3(2.1, 2.3, 2.7) * panel(ray, vec3(5.2, 1.4, 1.), vec3(0., 0., 1.), vec3(0., 1., 0.), vec2(2.4, .7));
    col += vec3(2.9, 2.2, 1.5) * panel(ray, vec3(-1., 1.2, -6.), vec3(1., 0., 0.), vec3(0., 1., 0.), vec2(3.2, .22));
    col += vec3(1.5, 1.5, 1.6) * panel(ray, vec3(-5.4, 1.1, -.6), vec3(0., 0., 1.), vec3(0., 1., 0.), vec2(1.6, .35));
    return col;
  }`,uc=64,dc=32,fc=6,pc=[[[0,0,-1],[0,-1,0],[1,0,0]],[[0,0,1],[0,-1,0],[-1,0,0]],[[1,0,0],[0,0,1],[0,1,0]],[[1,0,0],[0,0,-1],[0,-1,0]],[[1,0,0],[0,-1,0],[0,0,1]],[[-1,0,0],[0,-1,0],[0,0,-1]]].map(([e,t,n])=>new se().set(e[0],t[0],n[0],e[1],t[1],n[1],e[2],t[2],n[2])),mc=({extensions:e})=>e.has(`EXT_color_buffer_float`)||e.has(`EXT_color_buffer_half_float`)?de:re,hc=class{constructor(e,t){this.renderer=e;let n={type:mc(e),minFilter:Ce,magFilter:D,depthBuffer:!1};this.source=new rn(uc,{...n,generateMipmaps:!0}),this.blurred=[0,1].map(()=>{let e=new rn(dc,{...n,generateMipmaps:!1});return e.texture.mipmaps=Array.from({length:fc},()=>({})),e}),this.pass=new xo,this.face={value:new se},this.indoor=!1,this.studio=this.pass.material({face:this.face},`
      uniform mat3 face; varying vec2 vUv;
      ${lc}
      void main() { gl_FragColor = vec4(studio(normalize(face * vec3(vUv * 2. - 1., 1.))), 1.); }`),this.setSky(t),this.rough={value:0},this.blur=this.pass.material({face:this.face,rough:this.rough,sky:{value:this.source.texture}},`
      uniform mat3 face; uniform float rough; uniform samplerCube sky; varying vec2 vUv;
      void main() {
        vec3 n = normalize(face * vec3(vUv * 2. - 1., 1.));
        if (rough < .01) { gl_FragColor = vec4(min(textureLod(sky, n, 1.).rgb, vec3(24.)), 1.); return; }
        vec3 x = normalize(cross(abs(n.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.), n)), y = cross(n, x);
        float a = rough * rough, a2 = a * a, total = 0.;
        vec3 sum = vec3(0.);
        for (int i = 0; i < 28; i++) {
          float u = (float(i) + .5) / 28., phi = float(i) * 2.399963;
          float c = sqrt((1. - u) / (1. + (a2 - 1.) * u)), s = sqrt(1. - c * c);
          vec3 h = x * (cos(phi) * s) + y * (sin(phi) * s) + n * c;
          vec3 l = reflect(-n, h);
          float d = dot(n, l);
          if (d <= 0.) continue;
          float q = c * c * (a2 - 1.) + 1., pdf = a2 / (3.14159 * q * q) * .25;
          float level = .5 * log2(1. / (28. * pdf) / (4. * 3.14159 / ${384*uc}.)) + 1.;
          sum += min(textureLod(sky, l, max(1., level)).rgb, vec3(24.)) * d;
          total += d;
        }
        gl_FragColor = vec4(sum / max(total, .001), 1.);
      }`),this.front=0,this.step=0,this.complete=!1,this.onRestored=()=>{this.complete=!1},e.domElement.addEventListener(`webglcontextrestored`,this.onRestored),I.skyMix[2]=5}setSky(e){this.sky?.dispose(),this.sky=this.pass.material({...e.material.uniforms,face:this.face},`
      uniform mat3 face; varying vec2 vUv;
      #include <fog_pars_fragment>
      ${oc}
      void main() {
        vec3 ray = normalize(face * vec3(vUv * 2. - 1., 1.));
        vec3 col = skyRadiance(ray, 0.);
        float thick = haze.w / hazeShape.x / max(ray.y + .02, .004);
        col = mix(haze.rgb, col, exp(-min(thick, 60.)));
        // Trees, hills or towers around the course put an edge into the paint.
        float a = atan(ray.x, ray.z);
        float edge = skyline * (.45 + .55 * texture(noiseMap, vec2(a * .6, .37)).r + .5 * (texture(noiseMap, vec2(a * 3.1, .81)).g - .5));
        vec3 land = mix(ground * .62, haze.rgb, .30);
        col = mix(land, col, smoothstep(-.012, .012, ray.y - edge));
        vec3 near = ground * mix(1.15, .55, smoothstep(0., .9, -ray.y));
        col = mix(col, near, smoothstep(.02, -.05, ray.y));
        gl_FragColor = vec4(col, 1.);
      }`),this.dome=e,this.complete=!1}compile(){this.pass.compile(this.renderer,[this.indoor?this.studio:this.sky,this.blur])}work(e){let{pass:t,renderer:n}=this,r=this.blurred[1-this.front];if(e<6){this.face.value.copy(pc[e]),this.source.texture.generateMipmaps=e===5,t.render(n,this.indoor?this.studio:this.sky,this.source,e);return}let i=Math.floor((e-6)/6),a=(e-6)%6;this.face.value.copy(pc[a]),this.rough.value=i/5,t.render(n,this.blur,r,a,i)}update(e=2,t=!1){t!==this.indoor&&(this.complete=!1),this.indoor=t,this.dome.onBeforeRender(),So(this.renderer,()=>{if(!this.complete){for(let e=0;e<42;e++)this.work(e);this.front=1-this.front,this.step=0,this.complete=!0,this.blend=1,this.old=this.front}else if(!t){if(this.step<42){for(let t=0;t<e&&this.step<42;t++)this.work(this.step++);this.step>=42&&(this.old=this.front,this.front=1-this.front,this.blend=0)}else this.blend+=1/14,this.blend>=1&&(this.blend=1,this.old=this.front,this.step=0)}}),Tn[0]=this.blurred[this.old].texture,Tn[1]=this.blurred[this.front].texture,I.skyMix[0]=this.blend,I.skyMix[3]=1}dispose(){this.renderer.domElement.removeEventListener(`webglcontextrestored`,this.onRestored),this.pass.dispose(),this.source.dispose();for(let e of this.blurred)e.dispose()}},gc={half:40,depth:520,ahead:27},_c={half:125,depth:520,ahead:88},vc=new k().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),yc=class{constructor(e,t){this.sun=e,this.far=new mn(0xffffff,0),t.add(this.far,this.far.target),this.size=0,this.frame=0,this.matrix=new k,this.focus=new E,this.axes=[new E,new E,new E];for(let[t,{half:n,depth:r}]of[[e,gc],[this.far,_c]])Object.assign(t.shadow.camera,{left:-n,right:n,top:n,bottom:-n,near:1,far:r}),t.shadow.camera.updateProjectionMatrix(),t.shadow.autoUpdate=!1,t.castShadow=!0}resize(e){if(e===this.size)return!1;this.size=e;for(let t of[this.sun,this.far]){let{shadow:n}=t;if(n.map?.depthTexture?.dispose(),n.map?.dispose(),n.map=null,!e)continue;n.mapSize.set(e,e);let r=new ee(e,e,me);r.compareFunction=515,r.minFilter=r.magFilter=D,n.map=new fe(e,e,{depthTexture:r,minFilter:w,magFilter:w}),n.map.texture.name=`sunShadow`}return this.frame=0,!0}place(e,{half:t,depth:n,ahead:r},i,a,o){let s=this.axes[2].set(I.sunRay[0],I.sunRay[1],I.sunRay[2]),c=this.axes[0].set(s.z,0,-s.x).normalize(),l=this.axes[1].crossVectors(s,c),u=this.focus.copy(i).addScaledVector(a,r),d=2*t/this.size,f=Math.round(u.dot(c)/d)*d,p=Math.round(u.dot(l)/d)*d,m=Math.round(u.dot(s)/4)*4;u.set(0,0,0).addScaledVector(c,f).addScaledVector(l,p).addScaledVector(s,m),e.target.position.copy(u),e.position.copy(u).addScaledVector(s,n*.55),e.target.updateMatrixWorld(),e.updateMatrixWorld(),e.shadow.needsUpdate=!0;let{camera:h}=e.shadow;h.position.copy(e.position),h.lookAt(u),h.updateMatrixWorld(),this.matrix.multiplyMatrices(vc,h.projectionMatrix).multiply(h.matrixWorldInverse).toArray(I.sunMatrix,o*16)}update(e,t,n,r=!1){let i=t&&this.sun.intensity>.014?e:0,a=!i&&r&&!!t&&this.size>0,o=!a&&this.resize(i)||this.resting&&!a;this.resting=a,I.sunShadow[0]=+!!i,i?(I.sunShadow[1]=2*gc.half/this.size,I.sunShadow[2]=2*_c.half/this.size,this.place(this.sun,gc,t,n,0),o&&(this.frame=0),this.frame++%5==0&&this.place(this.far,_c,t,n,1),o?(En[0]=En[1]=null,dr()):this.bind()):(this.sun.target.position.set(0,0,0),this.sun.target.updateMatrixWorld(),En[0]=En[1]=null,dr())}bind(){this.size&&!this.resting&&(En[0]=this.sun.shadow.map.depthTexture,En[1]=this.far.shadow.map.depthTexture)}dispose(){this.resize(0),this.far.removeFromParent(),this.far.target.removeFromParent(),this.far.dispose()}},bc={low:900,medium:3200,high:7e3},xc=49,Sc=class{constructor(){let e=Ei(6502),t=new Float32Array(bc.high*6);for(let n=0;n<t.length;n+=6){let r=e(),i=e(),a=e();t.set([r,i,a,r,i,a],n)}let n=new N;n.setAttribute(`position`,new j(t,3)),this.roofs=new gn(new Uint8Array(xc*xc),xc,xc,wt);let r=new pn({transparent:!0,depthWrite:!1,uniforms:{...ir(),roofs:{value:this.roofs},time:{value:0},amount:{value:0}},vertexShader:`
        #include <common>
        uniform sampler2D roofs;
        uniform float time, amount;
        varying vec4 drop;
        void main() {
          vec3 span = vec3(36., 16., 36.);
          vec3 velocity = vec3(2.3, -14. - 7. * position.x, 1.2);
          vec3 delta = mod(position * span + velocity * time - cameraPosition, span) - span * .5;
          vec3 p = cameraPosition + delta;
          vec2 tile = floor(p.xz / 12. + .5) + 24.;
          float roof = texture2D(roofs, (tile + .5) / ${xc}.).r * 255.;
          float dist = length(delta);
          float fade = smoothstep(2.4, 5., dist) * (1. - smoothstep(10., 18., dist));
          float tip = float(gl_VertexID % 2);
          float alpha = amount * fade * mix(.045, .34, tip);
          if (roof > 0. && p.y < roof + .5 && all(equal(tile, clamp(tile, 0., ${xc-1}.)))) alpha = 0.;
          // Drops mirror the sky, and more of it against the sun.
          float towards = max(0., dot(normalize(delta), sunRay.xyz));
          drop = vec4(skyLight[2] * .42 + hazeGlow.rgb * pow(towards, 6.) * .5 + .012, alpha);
          p += velocity * tip * (.009 + .012 * position.z);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }`,fragmentShader:`
        #include <fog_pars_fragment>
        varying vec4 drop;
        void main() {
          gl_FragColor = drop;
          #include <colorspace_fragment>
        }`});this.mesh=new bn(n,r),this.mesh.frustumCulled=!1,this.mesh.renderOrder=4}update(e,t,n,r){if(this.tiles!==e){let t=this.roofs.image.data;t.fill(0);for(let n of e){if(n.type!==`tunnel`)continue;let e=(n.z+24)*xc+n.x+24;t[e]=Math.max(t[e],n.h*3+4)}this.roofs.needsUpdate=!0,this.tiles=e}let i=this.mesh.material.uniforms;i.time.value=n,i.amount.value=Math.sqrt(r),this.mesh.geometry.setDrawRange(0,2*Math.ceil(bc[t]*Math.sqrt(r))),this.mesh.visible=!0}dispose(){this.mesh.removeFromParent(),this.mesh.geometry.dispose(),this.mesh.material.dispose(),this.roofs.dispose()}};function Cc(e,t){let n=Ei(91827),r=new N;r.setAttribute(`position`,new A(Float32Array.from({length:780},n),3));let{x:i,z:a}=t[0].knuckle.position,o=new pn({transparent:!0,depthWrite:!1,uniforms:{...ir(),grain:{value:mi(e)},rear:{value:new xt(Math.abs(i),a)},contact:{value:new xt},time:{value:0},speed:{value:0},height:{value:0}},vertexShader:`
      #include <common>
      uniform vec2 rear, contact;
      uniform float time, speed, height;
      varying vec4 tint;
      varying vec4 turn;
      varying float road;
      void main() {
        bool left = gl_VertexID % 2 == 0, mist = gl_VertexID % 5 < 3;
        float side = left ? -1. : 1., pace = mist ? 1.9 + .8 * position.z : 2.8 + position.z;
        float turnOver = position.x + time * pace, age = fract(turnOver), t = age / pace;
        // Another path on every pass, so no drop is seen to repeat itself.
        vec3 seed = fract(position + floor(turnOver) * vec3(.618, .414, .732));
        vec3 p = vec3(side * rear.x, .085, rear.y - .19);
        if (mist) {
          p.x += side * (seed.y - .35) * (.35 + t * 3.4);
          p.y += .06 + t * (1.2 + 1.7 * seed.z);
          // The wake pulls the mist along before it is left behind.
          p.z -= speed * t * (.22 + .9 * t) * (.8 + .4 * seed.y);
        } else {
          p.x += side * (seed.y - .37) * (t * 3.7 + .17);
          p.y += t * (1.4 + seed.z * 3.4 - 4.9 * t);
          p.z -= t * speed * (.42 + .3 * seed.y);
        }
        vec4 source = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * source;
        float wide = mist ? .40 + age * 1.8 : .012 + .030 * seed.z * seed.z;
        gl_PointSize = clamp(height * projectionMatrix[1][1] * .5 * wide / max(1., -source.z), 1., 240.);
        road = -p.y / wide;
        float force = left ? contact.x : contact.y;
        tint.a = force * (mist ? .155 * (1. - age) * smoothstep(0., .06, age) * smoothstep(1.8, 5., -source.z)
          : .55 * (1. - age) * smoothstep(1.2, 3., -source.z));
        tint.rgb = (skyLight[2] * .27 + (skyLight[0] + skyLight[1] + skyLight[4] + skyLight[5]) * .03) * (mist ? 1. : 1.35);
        turn = vec4(cos(seed.x * 6.28), sin(seed.x * 6.28), seed.y, mist ? 0. : 1.);
      }`,fragmentShader:`
      #include <fog_pars_fragment>
      uniform sampler2D grain;
      varying vec4 tint;
      varying vec4 turn;
      varying float road;
      void main() {
        vec2 d = gl_PointCoord - .5;
        float r = length(d) * 2., alpha = tint.a;
        if (turn.w > .5) alpha *= 1. - smoothstep(.3, 1., r);
        else {
          float n = texture2D(grain, mat2(turn.x, turn.y, -turn.y, turn.x) * d * .22 + turn.z).r;
          alpha *= smoothstep(1., .1, r + (n - .5) * .9) * smoothstep(road - .04, road + .3, -d.y);
        }
        gl_FragColor = vec4(tint.rgb, alpha);
        #include <colorspace_fragment>
      }`}),s=new it(r,o);return s.frustumCulled=!1,s.visible=!1,s.renderOrder=2,s.userData.ownsMat=s.userData.ownsGeo=!0,s}var wc=3;function Tc({scenery:e,surroundings:t,sun:n}){for(let t of[e.dome,n])t.layers.enable(wc);t.group.traverse(e=>e.layers.enable(wc))}var Ec=class{constructor(e){this.camera=new Et,this.target=new fe(1,1,{type:mc(e)}),this.plane=new an,this.clip=new yt,this.corner=new yt,this.look=new E}draw({renderer:e,camera:t,scene:n,scenery:r,course:i,tyreMarks:a},o,s){let{plane:c,look:l,corner:u,clip:d,target:f,camera:p}=this,m=s?i.surface:r.water,h=s?m.material.userData.weather:m.material.uniforms;c.normal.set(-(s?.sx??0),1,-(s?.sz??0)).normalize(),c.setFromNormalAndCoplanarPoint(c.normal,l.set(o.x,s?.y??m.position.y,o.z));let g=c.distanceToPoint(t.position);if(g<.1)return;p.layers.set(s?0:wc),p.position.copy(t.position).addScaledVector(c.normal,-2*g),p.up.set(0,1,0).applyQuaternion(t.quaternion).reflect(c.normal),t.getWorldDirection(l).reflect(c.normal).add(p.position),p.lookAt(l),p.updateMatrixWorld(),p.projectionMatrix.copy(t.projectionMatrix),h.mirrorMatrix.value.multiplyMatrices(p.projectionMatrix,p.matrixWorldInverse),s&&h.mirrorPlane.value.set(...c.normal,c.constant),s&&(c.constant-=.16),c.applyMatrix4(p.matrixWorldInverse),d.set(...c.normal,c.constant),u.set(Math.sign(d.x),Math.sign(d.y),1,1).applyMatrix4(t.projectionMatrixInverse);let _=d.dot(u);if(_<.001)return;d.multiplyScalar(2/_);let v=p.projectionMatrix.elements;v[2]=d.x,v[6]=d.y,v[10]=d.z+1,v[14]=d.w;let{width:y,height:b}=e.domElement,x=Math.min(.5,768/Math.max(y,b))*(s?1:.5);f.setSize(Math.max(1,Math.round(y*x)),Math.max(1,Math.round(b*x))),f.texture.generateMipmaps!==!!s&&(f.dispose(),f.texture.generateMipmaps=!!s,f.texture.minFilter=s?Ce:D);let S=e.getRenderTarget(),C=e.shadowMap.autoUpdate,w=a.mesh.visible;try{m.visible=a.mesh.visible=!1,r.dome.position.copy(p.position),e.shadowMap.enabled&&!e.shadowMap.needsUpdate&&(e.shadowMap.autoUpdate=!1),I.present[0]=0,e.setRenderTarget(f),e.render(n,p),h.mirror.value=f.texture,h.hasMirror.value=!0}finally{I.present[0]=2,e.setRenderTarget(S),e.shadowMap.autoUpdate=C,r.dome.position.copy(t.position),m.visible=!0,a.mesh.visible=w}}dispose(){this.target.dispose()}};function el(e){if(e.textures.has(`waves`))return e.textures.get(`waves`);let t=2048,n=Ei(611),r=Float32Array.from({length:t},(e,n)=>Math.sin(n/t*2*Math.PI)),i=new Float32Array(65536),a=new Float32Array(65536),o=new Float32Array(65536);for(let e=0;e<52;e++){let s=2.4*1.062**e,c=.5+(n()+n()+n()-1.5)*1.5,l=Math.round(s*Math.cos(c)),u=Math.round(s*Math.sin(c)),d=Math.hypot(l,u);if(!d)continue;let f=d**-1.55,p=Math.floor(n()*t);for(let e=0,n=0;e<256;e++)for(let s=0;s<256;s++,n++){let c=(l*s+u*e)*(t/256)+p,d=r[c&2047],m=r[c+t/4&2047]*f;o[n]+=d*f,i[n]+=m*l,a[n]+=m*u}}let s=e=>Math.sqrt(e.reduce((e,t)=>e+t*t,0)/e.length),c=40/Math.max(s(i),s(a)),l=40/s(o),u=new Uint8Array(262144),d=e=>Math.max(0,Math.min(255,Math.round(128+e)));for(let e=0;e<65536;e++)u.set([d(i[e]*c),d(a[e]*c),d(o[e]*l),255],e*4);let f=new gn(u,256,256);return f.wrapS=f.wrapT=gt,f.magFilter=D,f.minFilter=Ce,f.anisotropy=8,f.generateMipmaps=f.needsUpdate=!0,e.textures.set(`waves`,f),f}function tl(e,t,n,r,i){let a=0;r[0]=0,i[0]=-1/0,i[1]=1/0;let o=(t,n)=>(e[t]+t*t-e[n]-n*n)/(2*t-2*n);for(let e=1;e<t;e++){let t=o(e,r[a]);for(;t<=i[a];)t=o(e,r[--a]);r[++a]=e,i[a]=t,i[a+1]=1/0}for(let a=0,o=0;a<t;a++){for(;i[o+1]<a;)o++;n[a]=(a-r[o])**2+e[r[o]]}}function nl(e,t,n){let r=Float32Array.from(e,e=>e?0:1e9),i=Math.max(t,n),a=new Float32Array(i),o=new Float32Array(i),s=new Int32Array(i),c=new Float32Array(i+1);for(let e=0;e<t;e++){for(let i=0;i<n;i++)a[i]=r[i*t+e];tl(a,n,o,s,c);for(let i=0;i<n;i++)r[i*t+e]=o[i]}for(let e=0;e<n;e++)a.set(r.subarray(e*t,e*t+t)),tl(a,t,o,s,c),r.set(o.subarray(0,t),e*t);return r.map(Math.sqrt)}var rl=2,il=70,al=90;function ol(e,t,n=[]){let r=y({tiles:e,theme:t},a(e)),i=r??{x0:-300,z0:-300,w:600,h:600,step:1};if(!r&&!n.length)return null;let o=i.x0,s=i.z0,c=o+i.w*i.step,l=s+i.h*i.step;for(let{x:e,z:t,w:r,d:i,yaw:a=0}of n){let n=Math.abs(Math.cos(a)),u=Math.abs(Math.sin(a)),d=(r*n+i*u)/2,f=(r*u+i*n)/2;o=Math.min(o,e-d),c=Math.max(c,e+d),s=Math.min(s,t-f),l=Math.max(l,t+f)}o-=il,s-=il;let u=Math.ceil((c+il-o)/rl),d=Math.ceil((l+il-s)/rl),f=new Uint8Array(u*d);for(let e=0;e<d;e++)for(let t=0;t<u;t++){let i=o+t*rl,a=s+e*rl;f[e*u+t]=+(!!r&&g(r,i,a)>-11||n.some(({x:e,z:t,w:n,d:r,yaw:o=0})=>{let s=i-e,c=a-t,l=Math.cos(o),u=Math.sin(o);return Math.abs(s*l-c*u)<n/2&&Math.abs(s*u+c*l)<r/2}))}let p=nl(f,u,d),m=nl(f.map(e=>1-e),u,d),h=new Uint16Array(u*d),_=p.map((e,t)=>Math.min(al,(e-m[t])*rl));for(let e=0;e<d;e++)for(let t=0;t<u;t++){let n=0;for(let r=-1;r<2;r++)for(let i=-1;i<2;i++)n+=_[Math.min(d-1,Math.max(0,e+r))*u+Math.min(u-1,Math.max(0,t+i))]*(2-Math.abs(r))*(2-Math.abs(i));h[e*u+t]=ve.toHalfFloat(n/16)}let v=new gn(h,u,d,wt,de);return v.magFilter=v.minFilter=D,v.needsUpdate=!0,{map:v,area:new yt(o-rl/2,s-rl/2,1/(u*rl),1/(d*rl))}}var sl={deep:[.012,.06,.078],murk:[.42,.075,.052],bed:[.62,.54,.4],swell:1,fall:.085};function cl(e){let t={...ir(),far:{value:new P},time:{value:0},lightDir:{value:new E},glint:{value:new P},coastalCourse:{value:0},mirror:{value:null},mirrorMatrix:{value:new k},hasMirror:{value:!1},waves:{value:el(e)},grain:{value:mi(e)},shore:{value:null},shoreArea:{value:new yt},deep:{value:new E},murk:{value:new E},bed:{value:new E},swell:{value:1},fall:{value:.085}},n=new pn({uniforms:t,vertexShader:`varying vec3 vWorld, vAirRay;
      void main() {
        vec4 at = modelMatrix * vec4(position, 1.);
        vWorld = at.xyz;
        vAirRay = at.xyz - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * at;
      }`,fragmentShader:`
      #define RECIPROCAL_PI .31830988618
      ${lr}
      ${ur}
      varying vec3 vWorld;
      uniform vec3 deep, murk, bed, glint;
      uniform float swell, fall;
      uniform sampler2D waves, grain, shore, mirror;
      uniform vec4 shoreArea;
      uniform mat4 mirrorMatrix;
      uniform bool hasMirror;
      mat2 turn(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
      vec3 wave(vec2 p, float angle, float size, vec2 drift) {
        vec2 uv = (turn(angle) * p) / size + drift * climate.z;
        vec3 s = texture(waves, uv).rgb * 2. - 1.;
        return vec3(s.xy * turn(angle), s.z);
      }
      float shoreAt(vec2 p) {
        if (shoreArea.z <= 0.) return 90.;
        return textureLod(shore, (p - shoreArea.xy) * shoreArea.zw, 0.).r;
      }
      void main() {
        vec2 p = vWorld.xz;
        float farther = length(vAirRay);
        vec3 view = vAirRay / farther;
        float gust = texture(grain, p * .0013 + climate.z * .0004).r, calm = gust;
        #ifndef LEAN
          calm = texture(grain, p * .0061 - climate.z * .0011).r;
        #endif
        float state = swell * (.55 + 1.1 * smoothstep(.32, .68, gust * .6 + calm * .4)) * (1. + .5 * climate.x);

        // Four copies of the wave map. The long ones carry to the horizon.
        vec3 long1 = wave(p, .35, 97., vec2(.012, .004)), long2 = wave(p, -.62, 41., vec2(.021, .013));
        vec3 short1 = wave(p, 1.15, 14.3, vec2(.047, -.021));
        float near = 1. - smoothstep(25., 130., farther);
        vec3 short2 = near > .01 ? wave(p, -1.4, 4.7, vec2(-.061, .093)) * near : vec3(0.);
        vec2 slope = (long1.xy * .055 + long2.xy * .075 + short1.xy * .085 + short2.xy * .075) * state;
        float crest = long1.z * .45 + long2.z * .35 + short1.z * .2;

        // Surf runs towards the land and stands up as the ground rises.
        float d = shoreAt(p), foam = 0., wide = 1. - smoothstep(6., 34., d);
        if (wide > .001 && shoreArea.z > 0.) {
          vec2 e = vec2(3., 0.), away = vec2(shoreAt(p + e.xy) - shoreAt(p - e.xy), shoreAt(p + e.yx) - shoreAt(p - e.yx)) / 6.;
          float ragged = texture(grain, p * .021 + climate.z * .003).r * 9. + calm * 8.;
          float phase = d * .62 + ragged + climate.z * .95, lift = wide * swell * smoothstep(-1., 5., d);
          float back = sin(phase), ridge = smoothstep(.45, .98, back);
          slope += away * cos(phase) * lift * .20;
          vec2 q = p * .32 + long2.xy * .22;
          float lace = texture(waves, q + climate.z * .012).b * .55 + texture(grain, p * .19 - climate.z * .015).r * .75;
          foam = ridge * smoothstep(.60, .86, lace + .22 * ridge) * lift * (1. - smoothstep(7., 24., d));
          // The last sheet of water washes over the sand and thins out.
          float wash = 1.6 + 1.1 * sin(climate.z * .62 + ragged * .8);
          foam = max(foam, (1. - smoothstep(wash - .9, wash + 1.7, d)) * smoothstep(.42, .74, lace + .18) * .92);
        }
        // A few caps break in the gusts far out.
        #ifndef LEAN
          foam = max(foam, smoothstep(.80, 1.05, crest * .9 + gust * .35 + texture(grain, p * .083).g * .30) * .55 * smoothstep(12., 40., d) * swell);
        #endif

        if (climate.y > .01 && farther < 60.) {
          vec2 cell = floor(p * 2.6), at = fract(p * 2.6) - .5;
          float seed = textureLod(grain, (cell * 13. + .5) / 256., 0.).b, age = fract(climate.z * 1.4 + seed);
          float ring = (length(at) - age * .5) * 16.;
          slope += normalize(at + 1e-4) * ring * exp(-ring * ring) * (1. - age) * .30 * climate.y * (1. - smoothstep(20., 60., farther));
        }

        // Waves too small for a pixel widen the highlight instead.
        float footprint = farther * farther / max(1., abs(vAirRay.y)) * .0016;
        float lost = 1. - exp(-footprint * .35), spread = state * (.045 + .115 * lost);
        slope *= 1. - .72 * lost;
        vec3 n = normalize(vec3(-slope.x, 1., -slope.y));
        float facing = max(.02, dot(n, -view));
        // Mean Fresnel term over the hidden slopes (Bruneton 2010).
        float fresnel = .02 + .98 * pow(1. - facing, 5. * exp(-2.69 * spread)) / (1. + 22.7 * pow(spread, 1.5));

        vec3 sun = glint, up = vec3(0., 1., 0.);
        #ifndef LEAN
          if (farther < 260.) sun *= sunVisibility(vWorld, up);
        #endif
        vec3 light = skyIrradiance(up) + sun * max(0., sunRay.y) + lamplight(vWorld, up, 0.);

        // Light that comes back out of the water: sea bed below a filtering
        // column near the land, scattered light where it gets deep.
        float depth = max(.05, d * fall + d * d * .0016 + .25 * crest * swell);
        float path = depth * (1. + 1. / max(.35, sqrt(1. - .56 * (1. - facing * facing))));
        vec3 through = exp(-murk * path);
        vec3 ground = bed * .97;
        #ifndef LEAN
          ground = bed * (.72 + .5 * texture(grain, p * .047).g);
          float web = abs(texture(waves, p * .105 + slope * .6 + climate.z * vec2(.010, .013)).b - texture(waves, p.yx * .127 - climate.z * vec2(.012, .008)).b);
          ground *= .92 + .55 * exp(-web * 9.) * smoothstep(.1, .6, sunRay.y) * (1. - smoothstep(40., 120., farther)) * (1. - climate.x);
        #endif
        vec3 body = mix(deep, ground, through * (1. - climate.x * .3)) + deep * .30 * crest;
        // Thin crests glow against the light.
        body += deep * 1.6 * smoothstep(.1, .8, crest) * pow(max(0., dot(view, sunRay.xyz)), 3.) * swell;
        vec3 col = body * light * RECIPROCAL_PI;

        vec3 ray = reflect(view, n);
        ray.y = abs(ray.y) + .02;
        ray = normalize(ray);
        vec3 image = skyReflection(ray, .10 + .45 * spread);
        if (hasMirror) {
          vec4 projected = mirrorMatrix * vec4(vWorld, 1.);
          vec2 uv = .5 + .5 * projected.xy / max(.01, projected.w);
          float reach = 1. / (1. + farther * .010);
          uv += vec2(slope.x * .30, -abs(slope.y) * .9 - .01) * mix(.25, 1., reach);
          vec3 local = min(texture(mirror, clamp(uv, .002, .998)).rgb, vec3(12.));
          image = mix(image, local, .92);
        }
        col = mix(col, image, clamp(fresnel, 0., 1.));

        // Sun or moon on the facets.
        vec3 h = normalize(sunRay.xyz - view);
        float rough = .055 + spread * .75, a2 = rough * rough * rough * rough, nh = max(0., dot(n, h)), k = nh * nh * (a2 - 1.) + 1.;
        float shine = a2 * RECIPROCAL_PI / (k * k) * (.02 + .98 * pow(1. - max(0., dot(h, -view)), 5.)) * .25 / max(.06, facing);
        col += sun * min(shine, 40.) * step(0., dot(n, sunRay.xyz));

        col = mix(col, vec3(.74, .77, .77) * light * RECIPROCAL_PI, clamp(foam, 0., 1.));
        gl_FragColor = vec4(throughAir(col, vAirRay), 1.);
        #include <colorspace_fragment>
      }`});e.store?.light&&(n.defines.LEAN=1);let r=new vt(6400,6400).rotateX(-Math.PI/2),i=new F(r,n);i.position.y=-11,i.userData.ownsGeo=i.userData.ownsMat=!0,n.addEventListener(`dispose`,()=>t.shore.value?.dispose());let a;return i.userData.settle=(e,n,r,i={})=>{if(r&&r===a)return;a=r,t.shore.value?.dispose();let o=ol(e,n,r),{deep:s,murk:c,bed:l,swell:u,fall:d}={...sl,...i};t.shore.value=o?.map??null,o?t.shoreArea.value.copy(o.area):t.shoreArea.value.set(0,0,0,0),t.deep.value.fromArray(s),t.murk.value.fromArray(c),t.bed.value.fromArray(l),t.swell.value=u,t.fall.value=d},i.userData.settle([],`coast`),i}var L=-11;function ll(e,t,n,r=1){e.moving((e,n)=>{let i=n*1.32+t;e.position.y=Math.sin(i)*.14*r,e.rotation.x=Math.cos(i*.83)*.021*r,e.rotation.z=Math.sin(i*.71)*.038*r},n)}var ul={grass:[.0931,.1248,.0284],moss:[.107,.1195,.0273],drygrass:[.3419,.2384,.0976],forest:[.0976,.0666,.0369],gravel:[.2307,.2086,.1714],granite:[.1812,.1746,.1384],cliff:[.2705,.1946,.1329],strata:[.3419,.0976,.0369],basalt:[.0319,.0273,.0284],snow:[.7606,.8148,.8797],sand:[.5974,.4452,.2462],redearth:[.3813,.1221,.0452],ash:[.0513,.0423,.0423],concrete:[.3135,.2999,.2703],screed:[.1746,.1752,.171],brick:[.1548,.0996,.0831],plaster:[.6104,.5776,.5149],planks:[.2086,.117,.0648],corrugated:[.3516,.361,.3612],tiles:[.3105,.0864,.0269],slate:[.1747,.1746,.1878],paving:[.2382,.227,.205],asphalt:[.0685,.0685,.0722],cracked:[.0802,.0823,.0865]},dl=[`asphalt`,`cracked`,`gravel`,`concrete`,`plaster`,`planks`,`corrugated`,`paving`],fl={coast:[`grass`,`forest`,`sand`,`granite`,`redearth`,`tiles`],canyon:[`redearth`,`strata`,`sand`,`drygrass`,`cliff`,`slate`],neon:[`screed`,`brick`,`forest`,`granite`,`grass`,`slate`],"summit-run":[`grass`,`moss`,`forest`,`granite`,`cliff`,`snow`,`slate`,`redearth`],"palm-sprint":[`grass`,`forest`,`sand`,`cliff`,`redearth`,`tiles`,`drygrass`],"tidal-viaduct":[`grass`,`forest`,`sand`,`granite`,`redearth`,`tiles`,`brick`],"midnight-express":[`screed`,`brick`,`forest`,`granite`,`grass`,`slate`,`redearth`],"redrock-rally":[`redearth`,`strata`,`sand`,`drygrass`,`cliff`,`slate`],"caldera-rift":[`basalt`,`ash`,`cliff`,`redearth`,`slate`,`strata`]},pl=e=>Math.round(255*(e<=.0031308?12.92*e:1.055*e**(1/2.4)-.055)),ml=(e,t)=>[...dl,...fl[t]??fl[e]??fl.coast];function hl(e,t,n){let r=fl[n]?n:t,i=`layers/`+r;if(e.stacks??=new Map,e.stacks.has(i))return e.stacks.get(i);let a=ml(t,n),o=new Float32Array(a.flatMap(e=>ul[e])),s=(t,n,r)=>e.store?.array(i+t,a.map(e=>e+t),{srgb:n,fill:r})??{value:null},c={key:r,names:a,count:a.length,layer:e=>Math.max(0,a.indexOf(e)),uniforms:{layerColour:s(`.c`,!0,e=>[...ul[e.slice(0,-2)].map(pl),128]),layerSurface:s(`.s`,!1,()=>[128,128,218,255]),layerMean:{value:o}}};return e.stacks.set(i,c),c}function gl(e,t){for(let[n,r]of e.stacks??[])if(r!==t){for(let t of[`.c`,`.s`])e.store?.release(n+t);for(let[t,n]of e.materials)n.userData.stack===r&&(n.dispose(),e.materials.delete(t));e.stacks.delete(n)}}var _l=e=>`
  uniform highp sampler2DArray layerColour, layerSurface;
  uniform vec3 layerMean[${e}];
  struct Skin { vec3 albedo; vec3 normal; float height, rough, cavity; };
  Skin readSkin(int layer, vec2 uv, vec2 dx, vec2 dy, vec3 n, vec3 t, vec3 b, float bump) {
    #ifdef LEAN
      // One mip level between the long and the short side of the footprint.
      // Phones pay for explicit gradients several times over.
      float level = .25 * log2(max(dot(dx, dx) * dot(dy, dy), 1e-14)) + log2(float(textureSize(layerColour, 0).x));
      vec4 c = textureLod(layerColour, vec3(uv, float(layer)), level);
      if (level > 3.2) return Skin(c.rgb, n, c.a, .86, 1.);
      vec4 s = textureLod(layerSurface, vec3(uv, float(layer)), level);
    #else
      vec4 c = texture(layerColour, vec3(uv, float(layer)));
      vec4 s = texture(layerSurface, vec3(uv, float(layer)));
    #endif
    vec2 tilt = (s.xy * 255. - 128.) / 127. * bump;
    return Skin(c.rgb, normalize(n + t * tilt.x + b * tilt.y), c.a, s.z, s.w);
  }
  Skin mixSkin(Skin a, Skin b, float w) {
    return Skin(mix(a.albedo, b.albedo, w), normalize(mix(a.normal, b.normal, w)), mix(a.height, b.height, w),
      mix(a.rough, b.rough, w), mix(a.cavity, b.cavity, w));
  }
  // Metres in, projected along the strongest axis of the normal. All four pixels
  // of a block take the same axis, so the mip level holds where it changes.
  // Explicit gradients would do as well, but cost half of the whole frame.
  Skin skinAt(int layer, vec3 p, vec3 dx, vec3 dy, vec3 n, float scale, float bump) {
    p *= scale; dx *= scale; dy *= scale;
    #ifdef LEAN
      vec3 a = abs(n);
    #else
      vec2 odd = mod(floor(gl_FragCoord.xy), 2.) - .5;
      vec3 a = abs(n - dFdx(n) * odd.x - dFdy(n) * odd.y);
    #endif
    if (a.y >= max(a.x, a.z)) return readSkin(layer, p.xz, dx.xz, dy.xz, n, vec3(1., 0., 0.), vec3(0., 0., 1.), bump);
    #ifdef LEAN
      float side = step(a.z, a.x);
    #else
      // Both side views blend at the corners of a rock, or its layers would break off there.
      float side = smoothstep(-.12, .12, a.x - a.z);
    #endif
    Skin skin = Skin(vec3(0.), n, 0., 0., 0.);
    if (side < 1.) skin = readSkin(layer, p.xy, dx.xy, dy.xy, n, vec3(1., 0., 0.), vec3(0., 1., 0.), bump);
    if (side > 0.) {
      Skin other = readSkin(layer, p.zy, dx.zy, dy.zy, n, vec3(0., 0., 1.), vec3(0., 1., 0.), bump);
      if (side < 1.) return mixSkin(skin, other, side);
      return other;
    }
    return skin;
  }
  // Height decides who shows first, so gravel sinks into grass instead of fading.
  float heightMix(float w, float below, float above) {
    return clamp((w * 1.5 - .25 + (above - below) * .55 - .25) * 2.6 + .5 * w, 0., 1.) * step(.001, w);
  }`,vl=`
  {
    float away = distance(cameraPosition.xz, siteMatrix[3].xz);
    transformed *= 1. - smoothstep(.78 * reach, reach, away);
  }`,yl={flats:20,shop:21,tower:22,brickwork:23,streets:24,screen:25,lantern:26,gadget:27,cloth:28,carriage:29,plaza:30},bl=`
  vec3 dice(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
    q += dot(q, q.yxz + 33.33);
    return fract((q.xxy + q.yzz) * q.zyx);
  }
  // Share of a pixel of width px that lies between lo and hi.
  float band(float x, float lo, float hi, float px) {
    return clamp((min(x + .5 * px, hi) - max(x - .5 * px, lo)) / px, 0., 1.);
  }
  float frame(vec2 p, vec2 lo, vec2 hi, vec2 px) {
    return band(p.x, lo.x, hi.x, px.x) * band(p.y, lo.y, hi.y, px.y);
  }
  // Repeating line, averaged once it gets thinner than a pixel.
  float lines(float x, float pitch, float width, float px) {
    float at = mod(x, pitch);
    return mix(max(band(at, 0., width, px), band(at - pitch, 0., width, px)), width / pitch, smoothstep(.4, 1., px / pitch));
  }
  struct Wall { vec3 paint, light, bump; float rough, metal, cavity; };
  struct Side { vec3 t, n, ray; vec2 px; float seed, night; int style; };

  vec3 roomLamp(float pick, float odd) {
    vec3 warm = mix(vec3(1., .56, .24), vec3(1., .76, .48), odd);
    if (pick < .56) return warm;
    if (pick < .80) return vec3(1., .90, .74);
    if (pick < .93) return vec3(.66, .84, 1.);
    return odd < .5 ? vec3(1., .34, .62) : vec3(.36, .86, 1.);
  }

  // One opening in a wall: reveal, frame, pane, curtain and the room behind.
  // lo and hi bound the hole, the recess may be larger than the hole itself.
  void opening(inout Wall w, Side s, vec2 q, vec2 grid, vec2 lo, vec2 hi, vec2 inLo, vec2 inHi, float deep,
      vec2 paneLo, vec2 paneHi, float leaves, vec3 r, vec3 k, float litShare, float strength, float arch) {
    float open = frame(q, lo, hi, s.px);
    if (arch > 0.) {
      vec2 c = vec2(.5 * (lo.x + hi.x), hi.y - arch), d = (q - c) / vec2(.5 * (hi.x - lo.x), arch);
      if (d.y > 0.) open *= clamp((1. - length(d)) * arch / s.px.y + .5, 0., 1.);
    }
    if (open <= 0.) return;
    float away = max(s.px.x / grid.x, s.px.y / grid.y);
    deep *= 1. - smoothstep(.12, .30, away);
    vec2 slope = s.ray.xy / max(s.ray.z, .05);
    vec2 reach = (mix(inLo, inHi, step(0., slope)) - q) / (sign(slope) * max(abs(slope), vec2(1e-4)));
    bool flank = reach.x < reach.y;
    // Share of the pixel that sees the pane past the flank of the reveal.
    float past = (min(reach.x, reach.y) - deep) * (flank ? abs(slope.x) / s.px.x : abs(slope.y) / s.px.y);
    float back = deep < .01 ? 1. : clamp(past + .5, 0., 1.);
    Wall hole = Wall(w.paint * (flank ? .62 : slope.y > 0. ? .40 : .95), vec3(0.),
      flank ? -sign(slope.x) * s.t : vec3(0., -sign(slope.y), 0.), w.rough, w.metal, .42);
    if (back > 0.) {
      vec2 p = q + slope * deep;
      float glass = frame(p, paneLo, paneHi, s.px);
      float pitch = (paneHi.x - paneLo.x) / leaves;
      glass *= 1. - lines(p.x - paneLo.x + .025, pitch, .05, s.px.x) * step(1.5, leaves);
      vec3 metalwork = mix(vec3(.035, .038, .042), vec3(.30, .29, .27), step(.62, fract(s.seed * .37)));
      vec3 backing = deep > .6 ? w.paint * .72 : metalwork;
      hole.paint = mix(hole.paint, mix(backing, vec3(.018, .022, .027), glass), back);
      hole.rough = mix(hole.rough, mix(.5, .05, glass), back);
      hole.cavity = mix(hole.cavity, deep > .6 ? .55 : .8, back);
      hole.bump = mix(hole.bump, normalize(s.n + (r.x - .5) * .03 * s.t + vec3(0., (k.y - .5) * .02, 0.)), back);
      float on = step(r.y, litShare);
      vec3 lamp = roomLamp(k.y, r.z), inside = vec3(.42, .38, .32);
      #ifndef LEAN
      if (away < .5 && glass > 0.)
        inside = mix(roomBehind(p / grid, s.ray, vec3(r.x, k.z, r.z), grid, 3.6), inside, smoothstep(.15, .5, away));
      #endif
      // Closed curtains glow, blinds cut the view into lines.
      float wide = max(.1, .5 * (paneHi.x - paneLo.x)), side = abs(p.x - .5 * (paneLo.x + paneHi.x)) / wide;
      float cover = k.z > .70 ? 1. : k.z > .40 ? clamp((side - 1. + k.x * .75) * wide / s.px.x + .5, 0., 1.) : 0.;
      vec3 cloth = vec3(.46, .42, .36) * (.80 + .20 * sin(p.x * 34.) * (1. - smoothstep(.02, .10, s.px.x)));
      if (k.x > .62 && k.z > .55) cloth *= .62 + .5 * lines(p.y, .09, .05, s.px.y);
      inside = mix(inside, cloth, cover);
      // Windows of a few pixels melt into the average glow of the wall.
      float blur = smoothstep(.22, .75, away), power = mix((.22 + 1.45 * k.x * k.x) * on, .62 * litShare, blur) * strength;
      lamp = mix(lamp, vec3(1., .76, .50), blur);
      hole.light = back * inside * glass * glass * (lamp * power * (.35 + .65 * s.night) + (1. - s.night) * .07);
      // A lit room also lights its balcony.
      if (deep > .6) hole.light += w.paint * lamp * power * .20 * (1. - glass);
    }
    float mean = smoothstep(.45, 1.3, away);
    w.paint = mix(w.paint, hole.paint, open);
    w.light += hole.light * open * open;
    w.bump = normalize(mix(w.bump, hole.bump, open));
    w.rough = mix(w.rough, mix(hole.rough, .4, mean), open);
    w.cavity = mix(w.cavity, hole.cavity, open);
  }

  // Housing over the shops. 0 balconies, 1 single windows, 2 bands, 3 tall doors.
  void flatsWall(inout Wall w, Side s, vec2 at, vec2 size) {
    vec3 house = dice(vec2(s.seed, 3.));
    int style = s.style;
    float storey = size.y / max(1., floor(size.y / 3.1 + .5));
    float wide = style == 0 ? 3.9 : style == 1 ? 2.75 : style == 2 ? 2.0 : 3.1;
    float count = max(1., floor(size.x / wide + .5)), bay = size.x / count;
    vec2 grid = vec2(bay, storey), cell = floor(at / grid), q = at - cell * grid;
    vec3 r = dice(cell + s.seed * 17.), k = dice(cell.yx + s.seed * 7. + 40.);
    vec2 px = s.px;
    float fine = 1. - smoothstep(.02, .07, max(px.x, px.y));

    // Small glazed tiles on some houses, storey bands and streaks on all.
    if (style == 1 || style == 3) {
      float joint = max(lines(q.y, .12, .012, px.y), lines(at.x + step(1., mod(floor(q.y / .12), 2.)) * .12, .24, .012, px.x));
      w.paint *= 1. - .30 * joint;
      vec3 tile = dice(floor(vec2(at.x / .24, at.y / .12)));
      w.paint *= 1. + (tile.x - .5) * .22 * fine;
      w.rough = mix(w.rough, .30, .6);
    }
    float slab = band(q.y, storey - .16, storey, px.y);
    w.paint *= 1. + .22 * slab - .22 * band(q.y, storey - .26, storey - .16, px.y);
    float tears = textureLod(grain, vec2(at.x * .31 + s.seed * .13, at.y * .02), 0.).r;
    w.paint *= 1. - .42 * smoothstep(.46, .72, tears) * smoothstep(1.2, .1, q.y);

    float lit = mix(.60, .10, 1. - s.night);
    bool stairs = style != 2 && count > 2. && cell.x == floor(house.x * count);
    if (stairs) {
      // The stairwell stays lit all night and marks the height of the house.
      vec2 a = vec2(bay * .30, .12), b = vec2(bay * .70, storey - .22);
      opening(w, s, q, grid, a, b, a, b, .16, a + .05, b - .05, 1., vec3(.5, 0., .4), vec3(.62, .70, .0), 1., .95, 0.);
    } else if (style == 0) {
      vec2 a = vec2(.09, .14), b = vec2(bay - .09, storey - .26);
      opening(w, s, q, grid, a, b, a, b, 1.15, vec2(bay * .14, .16), vec2(bay * .86, 2.3), 3., r, k, lit, 1.15, 0.);
      vec2 slope = s.ray.xy / max(s.ray.z, .08);
      #ifndef LEAN
      // Washing on the line between rail and ceiling.
      vec2 m = q + slope * .38;
      if (r.z > .52 && fine > 0.) {
        float piece = floor(m.x / .52);
        vec3 c = dice(vec2(piece, cell.x * 3. + cell.y * 11. + s.seed));
        float wash = band(m.x - piece * .52, .05, .30 + .18 * c.z, px.x) * band(m.y, 2.35 - .5 - .6 * c.y, 2.35, px.y) *
          step(.35, c.x) * step(.3, m.x) * step(m.x, bay - .4) * band(q.y, 1.0, storey - .26, px.y);
        w.paint = mix(w.paint, mix(vec3(.55, .56, .58), c * c * .8, .55), wash * fine);
        w.light *= 1. - wash * fine * .8;
        w.rough = mix(w.rough, .9, wash);
      }
      #endif
      // Railing: slab, bars or frosted glass.
      float rail = band(q.y, .10, 1.08, px.y);
      if (house.y < .38) {
        w.paint = mix(w.paint, w.paint * 1.15 + .03, rail);
        w.light *= 1. - rail;
        w.bump = normalize(mix(w.bump, s.n, rail));
      } else if (house.y < .72) {
        float bars = max(lines(at.x, .13, .035, px.x) * rail, band(q.y, 1.0, 1.08, px.y));
        w.paint = mix(w.paint, vec3(.05, .055, .06), bars);
        w.light *= 1. - bars;
      } else {
        w.paint = mix(w.paint, mix(vec3(.20, .27, .29), vec3(.32, .22, .16), house.z), rail * .75);
        w.light *= 1. - rail * .45;
        w.rough = mix(w.rough, .12, rail);
        w.bump = normalize(mix(w.bump, s.n, rail));
      }
      w.paint = mix(w.paint, vec3(.24), band(q.y, 1.04, 1.10, px.y));
    } else if (style == 1) {
      vec2 a = vec2(bay * .19, .92), b = vec2(bay * .81, 2.38);
      opening(w, s, q, grid, a, b, a, b, .20, a + .05, b - .05, 2., r, k, lit, 1.05, 0.);
      float sill = frame(q, a - vec2(.09, .10), vec2(b.x + .09, a.y), px);
      w.paint = mix(w.paint, w.paint * 1.5 + .02, sill);
    } else if (style == 2) {
      vec2 a = vec2(.035, .95), b = vec2(bay - .035, 2.65);
      vec3 floorPick = dice(vec2(cell.y, s.seed));
      // Whole floors belong to one tenant: a gym, an office, a dark store.
      float share = mix(floorPick.x < .30 ? .06 : .86, .12, 1. - s.night);
      opening(w, s, q, grid, a, b, a, b, .12, a + .03, b - .04, 1., r, vec3(.35 + .3 * floorPick.z, floorPick.y, k.z * .75), share, 1.05, 0.);
      w.paint *= 1. - .35 * lines(at.x, bay, .03, px.x) * step(q.y, .95);
    } else {
      vec2 a = vec2(bay * .25, .22), b = vec2(bay * .75, 2.62);
      opening(w, s, q, grid, a, b, a, b, .26, a + .05, b - .05, 2., r, k, lit, 1.1, 0.);
      float guard = frame(q, vec2(a.x - .12, .24), vec2(b.x + .12, 1.12), px);
      float bars = max(lines(at.x, .12, .028, px.x), max(band(q.y, 1.06, 1.12, px.y), band(q.y, .24, .29, px.y))) * guard;
      w.paint = mix(w.paint, vec3(.03, .033, .036), bars);
      w.light *= 1. - bars;
    }
    // Rainwater pipe between two bays.
    float pipe = step(.60, dice(vec2(cell.x, s.seed + 9.)).x) * band(q.x, .03, .13, px.x) * step(.5, cell.x) * float(style != 0);
    w.paint = mix(w.paint, vec3(.17, .165, .16), pipe * .9);
    w.bump = normalize(w.bump + s.t * (q.x - .08) * 14. * pipe * fine);
  }

  // Offices and hotels. Five kinds of curtain wall, a plant floor now and then.
  void towerWall(inout Wall w, Side s, vec2 at, vec2 size, vec3 tint) {
    vec3 house = dice(vec2(s.seed, 29.));
    int style = s.style % 5;
    float storey = size.y / max(1., floor(size.y / 3.7 + .5));
    float wide = style == 0 ? 1.6 : style == 1 ? 3.0 : style == 2 ? 2.4 : style == 3 ? 3.3 : 3.8;
    float bay = size.x / max(1., floor(size.x / wide + .5));
    vec2 grid = vec2(bay, storey), cell = floor(at / grid), q = at - cell * grid, px = s.px;
    vec3 k = dice(cell.yx + s.seed * 7. + 40.);
    float floors = floor(size.y / storey + .5), plant = floor(11. + 6. * house.y);
    vec3 level = dice(vec2(cell.y, s.seed + 71.)), wing = dice(vec2(floor(cell.x / (3. + floor(level.z * 4.))) + 13., cell.y + s.seed * 5.));
    w.metal = .1;
    if (mod(cell.y + 1., plant) < .5 || cell.y > floors - 1.5) {
      float slats = lines(q.y, .22, .11, px.y);
      w.paint = mix(tint * .34, vec3(.012), slats * .8);
      w.rough = .5;
      w.cavity = .8;
    } else {
      vec2 a = vec2(.04, .85), b = vec2(bay - .04, storey - .30);
      float deep = .10, strength = .78;
      if (style == 1) { a = vec2(.42, .25); b = vec2(bay - .42, storey - .25); deep = .55; }
      if (style == 2) { a = vec2(0., 1.25); b = vec2(bay, storey - .25); deep = .22; }
      if (style == 3) { a = vec2(.34, .55); b = vec2(bay - .34, storey - .45); deep = .42; }
      if (style == 4) { a = vec2(.10, .16); b = vec2(bay - .10, storey - .26); deep = 1.2; strength = 1.; }
      // Cleaners and late workers light whole wings, hotels single rooms.
      bool hotel = style >= 3;
      float share = hotel ? .46 : level.x > .80 ? .92 : wing.x < .38 ? .80 : .05;
      vec3 r = vec3(k.x, hotel ? dice(cell + s.seed * 17.).x : fract(k.y * 3.7), k.z);
      vec3 mood = hotel ? k : vec3(.45 + .25 * wing.y, level.y < .45 ? .60 + .3 * level.y : .86, k.z * .66);
      opening(w, s, q, grid, a, b, a, b, deep, style == 4 ? vec2(bay * .15, .18) : a + .02, style == 4 ? vec2(bay * .85, 2.5) : b - .02,
        style == 0 ? 1. : 2., r, mood, mix(share * .25, share, s.night), strength, 0.);
      if (style == 4) {
        float rail = band(q.y, .12, 1.1, px.y);
        w.paint = mix(w.paint, tint * .5, rail * .8);
        w.light *= 1. - rail * .6;
        w.bump = normalize(mix(w.bump, s.n, rail));
      }
    }
    // Thin light lines on a few towers, and a glowing crown.
    vec3 glow = house.x < .34 ? vec3(.10, .75, 1.) : house.x < .62 ? vec3(1., .16, .55) : house.x < .8 ? vec3(1., .55, .16) : vec3(.55, .45, 1.);
    if (s.style >= 5) glow = house.x < .5 ? vec3(1., .50, .16) : vec3(.30, .58, 1.);
    float night = .25 + .75 * s.night;
    if (house.z > .72) w.light += glow * lines(at.y, storey * (style == 2 ? 1. : 3.), .10, px.y) * .9 * night;
    if (house.z < .20) w.light += glow * lines(at.x + .06, bay * 4., .12, px.x) * .9 * night;
    if (fract(house.z * 7.) > .55) w.light += glow * smoothstep(size.y - storey * 2.6, size.y, at.y) * .30 * night;
  }

  // Warehouse brick with piers and tall factory windows.
  void brickWall(inout Wall w, Side s, vec2 at, vec2 size) {
    float storey = size.y / max(1., floor(size.y / 4.4 + .5));
    float bay = size.x / max(1., floor(size.x / 3.6 + .5));
    vec2 grid = vec2(bay, storey), cell = floor(at / grid), q = at - cell * grid, px = s.px;
    vec3 r = dice(cell + s.seed * 17.), k = dice(cell.yx + s.seed * 7. + 40.);
    bool upper = at.y > size.y - storey;
    float pier = max(band(q.x, 0., .32, px.x), band(q.x, bay - .32, bay, px.x));
    float edge = band(q.x, .32, .40, px.x) + band(q.x, bay - .40, bay - .32, px.x);
    w.paint *= 1. + .10 * pier - .38 * edge;
    float ledge = band(q.y, 0., .20, px.y), shade = band(q.y, storey - .12, storey, px.y);
    w.paint = mix(w.paint, vec3(.24, .22, .20), ledge * .85) * (1. - .45 * shade);
    // Stepped brick courses below the eaves.
    if (at.y > size.y - .9) w.paint *= .72 + .5 * lines(at.x, .5, .26, px.x) * step(at.y, size.y - .3);
    vec2 a = vec2(.72, .95), b = vec2(bay - .72, storey - .62);
    float arch = s.style == 0 ? .75 : 0.;
    float ring = frame(q, a - vec2(.16), b + vec2(.16, .22), px);
    if (arch > 0.) {
      vec2 d = (q - vec2(.5 * bay, b.y - arch)) / vec2(.5 * bay - .72 + .18, arch + .20);
      if (d.y > 0.) ring *= step(length(d), 1.);
    }
    w.paint = mix(w.paint, s.style == 0 ? w.paint * 1.35 : vec3(.26, .24, .21), ring * .8);
    float lit = mix(.42, .06, 1. - s.night);
    opening(w, s, q, grid, a, b, a, b, .30, a + .04, b - .04, 4., r, vec3(k.x, k.y * .85, k.z * .5), lit, .95, arch);
    // Small steel panes.
    float bars = lines(q.y - a.y, .52, .045, px.y) * frame(q, a, b, px);
    w.light *= 1. - bars * .85;
  }

  // Shop windows at pavement level with goods, menus and customers inside.
  void shopWall(inout Wall w, Side s, vec2 at, vec2 size) {
    float count = max(1., floor(size.x / 2.7 + .5)), bay = size.x / count, id = floor(at.x / bay), top = size.y;
    vec2 q = vec2(at.x - id * bay, at.y), px = s.px;
    vec3 shop = dice(vec2(s.seed, 11.)), r = dice(vec2(id + 3., s.seed));
    vec3 lamp = s.style == 0 ? vec3(1., .66, .34) : s.style == 1 ? vec3(1., .92, .80) : s.style == 2 ? vec3(.58, .90, 1.) : vec3(1., .46, .74);
    float power = .30 + 1.05 * s.night, fine = 1. - smoothstep(.015, .06, max(px.x, px.y));
    w.paint = mix(w.paint, vec3(.045, .042, .045), .6);
    if (r.y > .90 && s.style != 0) {
      // Closed for tonight, the shutter carries old paint.
      float rib = at.y * 52.;
      vec3 spray = dice(vec2(floor(shop.x * 9.), s.seed));
      float tag = textureLod(grain, at * vec2(.10, .16) + s.seed * .1, 0.).r;
      w.paint = mix(vec3(.20, .20, .19), spray * .5, smoothstep(.50, .54, tag) * .8) * (.85 + .15 * sin(rib) * fine);
      w.bump = normalize(s.n + vec3(0., cos(rib) * .35 * fine, 0.));
      w.rough = .5;
      return;
    }
    bool door = r.x < .26;
    vec2 lo = vec2(.055, door ? .05 : .48), hi = vec2(bay - .055, top - .16);
    float open = frame(q, lo, hi, px) * (1. - .9 * band(q.y, 2.42, 2.49, px.y));
    if (door) open *= 1. - band(q.x, bay * .5 - .025, bay * .5 + .025, px.x);
    vec3 col = vec3(.42, .38, .33);
    #ifndef LEAN
    // Two or three panes share one room.
    float wide = bay * (count > 5. ? 3. : 2.), part = floor(at.x / wide), kind = floor(fract(shop.x * 7.3 + part * .37) * 4.);
    vec3 ray = s.ray, o = vec3(at.x - part * wide, at.y, 0.), room = vec3(wide, top - .10, 4.2);
    vec3 hit = (step(0., ray) * room - o) / (sign(ray) * max(abs(ray), 1e-4));
    float far = min(hit.x, min(hit.y, hit.z));
    vec3 e = o + ray * far;
    vec3 wall = mix(vec3(.42, .24, .13), vec3(.40, .37, .32), shop.y);
    float corner = min(min(e.y + .25, room.y + .3 - e.y), min(min(e.x, wide - e.x) + .3 + step(far, hit.z - .001), room.z + .3 - e.z + step(far, min(hit.x, hit.y) - .001)));
    if (far == hit.y) {
      col = ray.y > 0. ? vec3(.20) + 1.7 * lines(e.z + .4, 1.5, .22, px.y) * step(.1, fract(e.x / 1.6)) : vec3(.20, .16, .13) * (.7 + .4 * step(.5, fract(floor(e.x / .6) * .5 + floor(e.z / .6) * .5)));
    } else {
      vec2 p = far == hit.z ? e.xy : vec2(e.z + 9. * step(0., ray.x), e.y);
      float turn = s.seed + part * 3.1;
      if (kind < 2.) {
        // Stocked shelves.
        float shelf = floor(p.y / .44), item = floor(p.x / .17), group = floor(p.x / .85);
        vec3 g = dice(vec2(item, shelf + turn)), range = dice(vec2(group, shelf * 3. + turn));
        vec2 b = vec2(p.x - item * .17, p.y - shelf * .44);
        vec3 pack = mix(range * range * 1.1, g, .25);
        float near = 1. - smoothstep(.08, .24, max(px.x, px.y)), goods = band(b.x, .012, .158, px.x) * band(b.y, .04, .20 + .17 * range.y, px.y);
        col = mix(wall * .40, pack, mix(.55, goods, near)) * (1. - .55 * band(b.y, 0., .035, px.y));
        col *= .55 + .75 * smoothstep(.04, .42, b.y);
        col = mix(col, wall * .5, step(2.62, p.y));
      } else if (kind < 3.) {
        // Panelled dining room with pictures and small wall lamps.
        float slat = lines(p.x, .30, .022, px.x), piece = floor(p.x / 1.5);
        vec3 g = dice(vec2(piece, turn));
        vec2 b = vec2(p.x - piece * 1.5, p.y);
        col = wall * mix(1. - .5 * slat, .38, step(p.y, 1.05));
        float picture = frame(b, vec2(.30, 1.45), vec2(.72 + .4 * g.y, 2.10 + .3 * g.z), px);
        col = mix(col, mix(g * .8, vec3(.75, .68, .5), step(.5, fract(b.y * 3. + b.x * 2. * g.x))) * .8, picture);
        col += wall * 2.4 * exp(-7. * dot(b - vec2(1.32, 2.35), b - vec2(1.32, 2.35)));
      } else {
        // White tiles, steel shelves and a hatch into the bright kitchen.
        vec2 b = vec2(fract(p.x / 2.4) * 2.4, p.y);
        col = vec3(.46, .47, .45) * (1. - .25 * max(lines(p.x, .2, .012, px.x), lines(p.y, .2, .012, px.y)));
        col = mix(col, vec3(1.25, 1.10, .85) * (.7 + .3 * step(.5, dice(vec2(floor(p.x / .3), turn)).x * step(p.y, 1.75) + step(1.75, p.y))), frame(b, vec2(.35, 1.2), vec2(1.85, 2.15), px));
        col = mix(col, vec3(.12, .12, .13), lines(p.x, .37, .17, px.x) * band(p.y, 2.32, 2.62, px.y));
      }
      // Lit menu boards run below the ceiling.
      float board = floor(p.x / 1.1);
      vec3 h = dice(vec2(board, turn + 5.));
      float text = lines(p.y, .17, .07, px.y) * step(fract(p.x * 2.3 + h.x), .7);
      col = mix(col, mix(vec3(1.3, 1.1, .85), h * 1.4, .45) * (1. - .55 * text), band(p.x - board * 1.1, .05, 1.05, px.x) * band(p.y, 2.72, 3.22, px.y) * step(.35, h.z));
      col *= .50 + .85 * exp(-1.1 * (e.y - 2.3) * (e.y - 2.3));
    }
    col *= .35 + .65 * smoothstep(.0, .95, corner);
    // Counter and guests stand half way in.
    float mid = 1.9 / max(ray.z, .05);
    if (mid < far) {
      vec3 m = o + ray * mid;
      float seat = floor(m.x / .95);
      vec3 g = dice(vec2(seat + 7., s.seed + 3.));
      float x = m.x - (seat + .35 + .3 * g.y) * .95, y = m.y - .06 * g.z;
      float head = smoothstep(.13, .10, length(vec2(x, (y - 1.56) * .85)));
      float body = smoothstep(.02, 0., abs(x) - .23 + .12 * smoothstep(1.15, 1.42, y)) * step(y, 1.42);
      float guest = max(head, body) * step(.42, g.x);
      col = mix(col, mix(vec3(.035, .03, .035), g * .20, .5), guest);
      if (m.y < 1.0) col = mix(vec3(.16, .09, .055), vec3(.10, .10, .11), shop.z) * (.6 + .5 * step(.94, m.y));
    }
    // Lamps hang low over the counter.
    float near = 1.2 / max(ray.z, .05);
    if (near < far && s.style != 1) {
      vec3 m = o + ray * near;
      vec2 d = vec2(mod(m.x, 1.35) - .675, m.y - 2.5);
      col = mix(col, vec3(2.8), smoothstep(.17, .13, length(d * vec2(1., 1.25))));
    }
    #else
    // Flat shelves and a counter stand in for the traced room.
    vec2 item = floor(at / vec2(.20, .46)), spot = fract(at / vec2(.20, .46));
    vec3 g = dice(item + s.seed), range = dice(vec2(floor(item.x / 5.), item.y * 3. + s.seed));
    float stock = step(spot.y, .30 + .45 * range.y) * step(.10, spot.x) * step(at.y, 2.42) * step(.35, dice(vec2(floor(id * .5), s.seed)).y);
    col = mix(mix(vec3(.42, .25, .14), vec3(.40, .37, .32), shop.y), mix(range * range, g, .25), stock * .85);
    col *= .40 + .75 * exp(-1.1 * (at.y - 2.3) * (at.y - 2.3));
    #endif
    // Stickers, price lists and opening hours on the pane.
    vec3 sheet = dice(vec2(id * 3. + 1., s.seed + 31.));
    float note = step(.55, sheet.x) * frame(q, vec2(.20, 1.0), vec2(.20 + .4 + .3 * sheet.y, 1.55 + .5 * sheet.z), px);
    col = mix(col, mix(vec3(.8), sheet, .6) * (.35 + .5 * (1. - lines(q.y, .11, .05, px.y))), note * .9);
    w.light += col * lamp * open * power;
    w.paint = mix(w.paint, vec3(.02), open);
    w.rough = mix(.42, .06, open);
    w.bump = s.n;
  }

  // Large video wall. Four slow programmes, dots of light from close up.
  void screenWall(inout Wall w, Side s, vec2 at, vec2 size) {
    vec2 p = (at - .5 * size) / min(size.x, size.y), px = s.px;
    float t = climate.z, pick = mod(float(s.style), 4.);
    vec3 a = s.style < 4 ? vec3(.05, .80, 1.) : vec3(1., .62, .10), b = s.style < 4 ? vec3(1., .08, .52) : vec3(.92, .10, .20), c = vec3(.02, .015, .08);
    vec3 col = c;
    if (pick < .5) {
      float sun = length(p - vec2(0., .02)), cut = step(.0, sin((p.y - t * .05) * 62.) + 1.1 + p.y * 5.);
      col = mix(mix(c, b * .35, smoothstep(.6, -.5, p.y)), mix(b, vec3(1., .75, .25), p.y + .5), smoothstep(.335, .325, sun) * cut);
    } else if (pick < 1.5) {
      float wave = sin(length(p * vec2(1., 1.6)) * 15. - t * 2.2), ring = sin(p.x * 7. + t * .8) * .5 + .5;
      col = mix(a, b, ring) * smoothstep(.0, .5, wave) + c;
    } else if (pick < 2.5) {
      float column = floor(p.x * 16.), high = .5 + .42 * sin(t * (1.1 + .5 * dice(vec2(column, 1.)).x) + column * 1.7);
      col = mix(a, b, p.y + .5) * step(p.y + .5, high) * step(.18, fract(p.x * 16.)) + c;
    } else {
      float stripe = smoothstep(.45, .55, fract((p.x + p.y * .6) * 2.2 - t * .22));
      col = mix(b, a, stripe) * (.55 + .45 * sin(p.y * 6. + t));
    }
    float dots = 1. - .55 * max(lines(at.x, .11, .035, px.x), lines(at.y, .11, .035, px.y));
    w.light = col * dots * (.55 + .75 * s.night);
    w.paint = vec3(.012);
    w.rough = .35;
    w.bump = s.n;
  }

  // Machines on roofs and pavements. 0 condenser, 1 vending machine, 2 switch
  // box, 3 roof plant, 4 slatted crate.
  void gadgetBox(inout Wall w, Side s, vec2 at, vec2 size, vec3 face, vec3 local, vec3 halfSize) {
    vec2 px = s.px, mid = .5 * size;
    if (s.style == 0 && abs(face.y) < .5) {
      vec2 d = at - vec2(min(size.x * .40, size.x * .5), mid.y);
      float r = length(d), full = min(size.x * .36, size.y * .42), wide = max(px.x, px.y);
      float fan = band(r, 0., full, wide);
      float grill = lines(r, .055, .018, wide), blade = .5 + .5 * sin(atan(d.y, d.x) * 5. + r * 3.);
      w.paint = mix(w.paint, mix(vec3(.02) + .05 * blade, vec3(.30), grill), fan);
      w.paint *= 1. - .5 * band(r, full, full + .035, wide);
      w.paint *= 1. - .35 * lines(at.y, .07, .02, px.y) * step(size.x * .80, at.x);
      w.cavity *= 1. - .4 * fan;
    } else if (s.style == 1) {
      float front = step(.5, face.z), night = .35 + .65 * s.night;
      vec2 a = vec2(.10, size.y * .42), b = vec2(size.x - .10, size.y - .12);
      if (front > .5) {
        float window = frame(at, a, b, px);
        vec2 p = (at - a) / (b - a) * vec2(7., 3.), cell = floor(p), q = fract(p);
        vec3 g = dice(cell + s.seed);
        float can = band(q.x, .16, .84, px.x * 8.) * band(q.y, .16, .82, px.y * 3.);
        vec3 col = mix(vec3(.85, .95, 1.), mix(g * g * 1.3, vec3(.9, .15, .12), step(.7, g.z)), can * .9);
        col *= 1. - .5 * band(q.y, 0., .1, px.y * 3.);
        w.light = window * col * 1.5 * night;
        float slot = frame(at, vec2(.18, .22), vec2(size.x - .18, .50), px);
        w.paint = mix(w.paint, vec3(.01), max(window, slot));
        w.light += vec3(.2, 1., .5) * frame(at, vec2(size.x - .34, a.y - .20), vec2(size.x - .20, a.y - .10), px) * night;
        w.rough = mix(.35, .08, window);
      }
    } else if (s.style == 2 && abs(face.y) < .5) {
      float seam = lines(at.x + .01, size.x * .5, .02, px.x) + band(at.y, size.y - .12, size.y - .09, px.y) + band(at.y, .08, .11, px.y);
      float vent = lines(at.y, .06, .025, px.y) * frame(at, vec2(size.x * .1, size.y * .68), vec2(size.x * .4, size.y * .84), px);
      w.paint *= 1. - .65 * min(1., seam + vent);
      vec3 note = dice(vec2(s.seed, floor(at.x / size.x * 2.)));
      float sticker = frame(at, vec2(size.x * (.55 + .2 * note.x), size.y * .4), vec2(size.x * (.70 + .2 * note.x), size.y * .52), px);
      w.paint = mix(w.paint, note, sticker * .8);
    } else if (s.style == 3) {
      if (face.y > .5) {
        vec2 span = vec2(halfSize.x, halfSize.z) * 2., p = local.xz + .5 * span;
        float n = max(1., floor(max(span.x, span.y) / 1.7 + .5)), along = span.x > span.y ? p.x : p.y, across = span.x > span.y ? local.z : local.x;
        float pitch = max(span.x, span.y) / n, r = length(vec2(mod(along, pitch) - .5 * pitch, across)), full = min(pitch, min(span.x, span.y)) * .42;
        float fan = smoothstep(full, full - .04, r);
        w.paint = mix(w.paint, vec3(.02) + .16 * lines(r, .09, .03, .02), fan);
      } else w.paint *= 1. - .55 * lines(at.y, .16, .07, px.y) * frame(at, vec2(.12), size - vec2(.12, .18), px);
    } else if (s.style == 4) {
      float gap = lines(at.y, .16, .035, px.y);
      w.paint *= (1. - .75 * gap) * (.8 + .4 * dice(vec2(floor(at.y / .16), s.seed)).x);
    } else if (s.style == 5) {
      // Glazing of a station roof: warm from outside, dark sky from within.
      vec2 p = abs(face.y) > .5 ? local.xz + halfSize.xz : at, n = abs(face.y) > .5 ? vec2(1.2, 2.1) : vec2(.8, 1.55), cell = floor(p / n);
      px = abs(face.y) > .5 ? max(fwidth(local.xz) * 1.4, vec2(.002)) : px;
      vec3 g = dice(cell + s.seed);
      float bars = max(lines(p.x, n.x, .08, px.x), lines(p.y, n.y, .10, px.y)), pane = 1. - bars;
      float away = smoothstep(.25, .8, max(px.x / n.x, px.y / n.y)), tone = mix(.45 + .75 * g.x * g.x, .70, away);
      vec3 glow = mix(vec3(1., .62, .30), vec3(1., .78, .52), g.y * (1. - away)) * tone * (.10 + .62 * s.night);
      if (face.y < -.3) glow = mix(vec3(.05, .075, .12), vec3(.55, .62, .70), 1. - s.night) * tone;
      w.light = glow * pane;
      w.paint = mix(w.paint, vec3(.03, .035, .04), pane);
      w.rough = mix(w.rough, .12, pane);
      w.cavity *= 1. - .4 * bars;
    }
  }

  // Cab of a train. The windscreen lies on the sloping front, style 1 has
  // the red lamps of a tail.
  void trainNose(inout Wall w, Side s, vec3 local, vec3 face, vec3 tint) {
    vec3 px = max(fwidth(local) * 1.2, vec3(.004));
    float side = abs(local.z), front = smoothstep(.12, .30, face.x);
    float screen = front * band(local.y, 1.42, 2.78, px.y) * band(side, -1., 1.08, px.z) * (1. - band(side, -.03, .03, px.z));
    float door = (1. - front) * band(local.x, .55, 1.35, px.x) * band(local.y, 1.25, 2.25, px.y);
    float belt = band(local.y, .62, .74, px.y), skirt = band(local.y, -1., .34, px.y);
    w.paint = mix(tint, vec3(.03), max(max(screen, door), skirt * .85));
    w.paint = mix(w.paint, vec3(.75, .30, .06), belt);
    w.metal = .2 * (1. - screen);
    w.rough = mix(.28, .05, max(screen, door));
    vec2 lamp = vec2(side - .62, local.y - .98);
    float on = front * smoothstep(.17 + px.z, .13, length(lamp * vec2(.62, 1.)));
    w.light = on * (s.style == 1 ? vec3(1.5, .06, .03) : vec3(2.6, 2.4, 1.95));
    w.light += door * vec3(.9, .85, .7) * (.25 + .75 * smoothstep(1.2, 2.2, local.y)) * (.03 + .4 * s.night) + screen * vec3(.10, .12, .14) * s.night;
    w.bump = s.n;
  }

  // Ballast, sleepers and rails. The width of the slab sets the tracks.
  void trackField(inout Wall w, vec3 local, vec3 halfSize, float px, float night) {
    float n = max(1., floor(halfSize.z / 2.3 + .5)), pitch = 2. * halfSize.z / n, along = local.x + halfSize.x;
    float id = floor((local.z + halfSize.z) / pitch), t = local.z + halfSize.z - (id + .5) * pitch;
    float fine = 1. - smoothstep(.05, .22, px);
    vec3 g = mix(texture(grain, vec2(along, local.z) * .41).rgb, texture(grain, vec2(local.z, -along) * .93 + .37).gbr, .5), k = dice(vec2(floor(along / .62), id));
    vec3 wear = texture(grain, vec2(along * .013, local.z * .09)).rgb;
    w.paint *= (1. + (smoothstep(.30, .70, g.x) - .5) * 1.1 * fine) * (.70 + .6 * wear.g);
    float sleeper = band(abs(t), -1., 1.28, px) * lines(along, .62, .25, px);
    w.paint = mix(w.paint, vec3(.19, .178, .162) * (.75 + .4 * mix(.5, k.x, fine)), sleeper * .9);
    w.paint *= 1. - .45 * exp(-t * t * 9.) * wear.r;
    float foot = band(abs(abs(t) - .75), -1., .11, px), rail = band(abs(abs(t) - .75), -1., .036 + .25 * px, px);
    w.paint = mix(w.paint, vec3(.10, .055, .035), foot * .8);
    w.paint = mix(w.paint, vec3(.62, .64, .66), rail);
    w.rough = mix(.9, .22, rail);
    w.metal = .85 * rail;
    // Dwarf signals and pools of yard light between the tracks.
    float post = (fract(along / 21. + id * .37) - .5) * 21.;
    vec3 colour = mod(id, 3.) < 1. ? vec3(.35, .62, 1.) : mod(id, 3.) < 2. ? vec3(1., .85, .6) : vec3(1., .22, .10);
    vec2 d = vec2(post, abs(t) - .5 * pitch);
    if (n > 2.) w.light += colour * (2.2 * smoothstep(.13 + px, .08, length(d)) + .10 * exp(-2.2 * length(d))) * (.25 + .75 * night);
    w.bump = normalize(vec3((g.y - .5) * .5 * fine * (1. - rail), 1., (g.z - .5) * .5 * fine * (1. - rail)));
    w.cavity = mix(1., .6, foot * (1. - rail));
  }

  // Awnings: 0 broad stripes, 1 plain, 2 short curtain with slits.
  void clothSheet(inout Wall w, Side s, vec3 local, vec3 halfSize, vec3 face) {
    float px = max(s.px.x, .002), along = local.x + halfSize.x;
    if (s.style == 0) w.paint = mix(w.paint, vec3(.62, .58, .50), lines(along, .9, .45, px));
    if (s.style == 2) w.paint *= 1. - .85 * lines(along, .62, .03, px);
    w.paint *= .88 + .12 * sin(along * 7.);
    // Shop light shines through the cloth.
    w.light += w.paint * (face.y > .5 ? .10 : .55) * s.night;
    w.rough = .85;
  }

  // Train side: doors, a band of windows and passengers under white light.
  void carriageWall(inout Wall w, Side s, vec2 at, vec2 size, vec3 tint) {
    vec2 px = s.px;
    float n = max(1., floor(size.x / 4.6 + .5)), bay = size.x / n, id = floor(at.x / bay);
    vec2 q = vec2(at.x - id * bay, at.y);
    vec3 r = dice(vec2(id, s.seed));
    float half2 = bay * .5, door = band(abs(q.x - half2), 0., .68, px.x);
    float low = size.y * .42, high = size.y * .80;
    w.paint = mix(tint, vec3(.50, .52, .54), band(at.y, .22 * size.y, .34 * size.y, px.y));
    w.paint *= 1. - .5 * band(abs(q.x - half2), .66, .70, px.x) - .5 * band(abs(q.x - half2), 0., .015, px.x);
    float pane = max(door * band(abs(abs(q.x - half2) - .33), 0., .20, px.x) * band(at.y, size.y * .36, high, px.y),
      (1. - door) * band(at.y, low, high, px.y) * (1. - lines(q.x + .05, half2 * .5, .10, px.x)));
    float along = at.x + s.ray.x / max(s.ray.z, .08) * 1.1, y = at.y + s.ray.y / max(s.ray.z, .08) * 1.1;
    float seat = floor(along / .92);
    vec3 g = dice(vec2(seat, s.seed + 9.));
    // Rows of seats with some heads and shoulders, in front of the far wall
    // with its windows and a strip of light under the ceiling.
    float x = along - (seat + .5) * .92, foot = size.y * .10, sharp = 1. - smoothstep(.05, .25, px.x);
    float back = smoothstep(.30, .27, abs(x)) * smoothstep(foot + 1.30, foot + 1.24, y + 1.5 * x * x);
    float rest = max(back, smoothstep(foot + .84, foot + .80, y));
    vec2 at2 = vec2(x - .05 * (g.y - .5), y - foot - 1.46 - .07 * g.z);
    float person = max(smoothstep(1., .8, length(at2 / vec2(.105, .14))),
      smoothstep(1., .85, length((at2 + vec2(0., .40)) / vec2(.25, .27)))) * step(.52, g.x);
    vec3 col = mix(vec3(.40, .38, .34), vec3(.50, .47, .42), smoothstep(foot + .9, foot + 2., y));
    col *= 1. - .72 * smoothstep(.36, .32, abs(fract(along / 1.84) - .5)) * band(y, foot + 1.0, foot + 1.85, .03);
    col = mix(col, vec3(1.25, 1.2, 1.1), band(y, size.y * .72, size.y * .76, .03));
    col = mix(col, mix(vec3(.05, .045, .04), mix(vec3(g.y), g, .4) * .14, .6), person * sharp);
    col = mix(col, vec3(.045, .06, .10) * (.7 + .6 * smoothstep(foot + .5, foot + 1.2, y)), rest * sharp * .94);
    w.light = pane * col * vec3(1., .96, .88) * (.07 + .85 * s.night);
    w.paint = mix(w.paint, vec3(.02), pane);
    w.rough = mix(.28, .06, pane);
    w.metal = .25 * (1. - pane);
    w.bump = s.n;
  }

  // Streets of the lower city: lanes, lamps and traffic a long way down.
  void streetPlan(inout Wall w, vec3 site, float px, float night) {
    const float pitch = 42.;
    vec2 g = site.xz / pitch, cell = floor(g), q = (fract(g) - .5) * pitch;
    vec2 lane = pitch * .5 - abs(q);                      // metres from the middle of the nearest street
    float road = max(band(lane.x, -9., 4.2, px), band(lane.y, -9., 4.2, px));
    float walk = max(band(lane.x, -9., 6.6, px), band(lane.y, -9., 6.6, px));
    w.paint = mix(w.paint * .8, mix(vec3(.10, .095, .09), vec3(.022, .023, .026), road), walk);
    float dash = max(band(lane.x, 0., .12, px) * step(.5, fract(site.z / 6.)), band(lane.y, 0., .12, px) * step(.5, fract(site.x / 6.)));
    w.paint = mix(w.paint, vec3(.35), dash * .6 * road);
    // Pools under the lamps, warm in one direction and cool in the other.
    vec2 post = (fract(site.xz / 14.) - .5) * 14.;
    float pool = exp(-dot(post, post) * .045);
    vec3 glow = mix(vec3(1., .50, .20), vec3(.45, .55, 1.), step(lane.x, lane.y) * .55);
    w.light = walk * glow * (.05 + .30 * pool) * night;
    for (int i = 0; i < 2; i++) {
      float off = i == 0 ? lane.x : lane.y, along = i == 0 ? site.z : site.x, row = i == 0 ? q.x : q.y;
      float way = row > 0. ? 1. : -1., id = i == 0 ? cell.x : cell.y;
      float at = along / 17. - way * climate.z * .55 + dice(vec2(id, way + float(i) * 5.)).x * 9., car = fract(at) - .5;
      float beam = exp(-pow((off - 1.9) * 1.5, 2.)) * (exp(-pow(car * 34., 2.)) + .22 * smoothstep(.30, 0., car * way) * step(0., car * way));
      w.light += beam * (way > 0. ? vec3(1.5, 1.35, 1.1) : vec3(1.7, .10, .05)) * step(.35, dice(vec2(floor(at), id)).y) * night;
    }
    w.rough = mix(w.rough, .5, road);
  }

  // The square round a bend. The style names the corner the road turns about.
  void plazaTop(inout Wall w, vec3 local, vec3 halfSize, float px, float night, int style) {
    if (style >= 8) { trackField(w, local, halfSize, px, night); return; }
    vec2 corner = halfSize.xz * vec2((style & 1) == 1 ? 1. : -1., (style & 2) == 2 ? 1. : -1.), d = abs(local.xz - corner);
    float r = length(d), a = atan(d.y, d.x), bend = 2. * halfSize.x - 6., ring = floor(r / 1.1);
    float arc = max(1., floor((ring + .5) * 1.1 * 1.5708 / 1.5)), stone = floor(a / 1.5708 * arc);
    vec3 tone = dice(vec2(ring, stone + 7.));
    float joint = max(lines(r, 1.1, .035, px), lines(a / 1.5708 * arc, 1., .035 / 1.5, px / 1.5));
    w.paint *= (.78 + .34 * tone.x) * mix(1., .62, step(3., mod(ring, 5.))) * (1. - .5 * joint);
    vec3 inside = style < 4 ? vec3(1., .16, .55) : vec3(1., .50, .16), outside = style < 4 ? vec3(.10, .78, 1.) : vec3(.34, .60, 1.);
    float in1 = bend - 6.35, out1 = bend + 6.35, power = .3 + .9 * night;
    vec2 off = abs(vec2(r - in1, r - out1));
    w.light = (inside * band(off.x, -.09, .09, px) + outside * band(off.y, -.09, .09, px)) * 1.9 * power;
    w.light += w.paint * (inside * exp(-off.x * 1.9) + outside * exp(-off.y * 1.9)) * .8 * power;
    // Spots in the floor behind the line, and a still basin round the pivot.
    float beads = floor(out1 * 1.5708 / 1.6), bead = (fract(a / 1.5708 * beads) - .5) * 1.6;
    w.light += outside * smoothstep(.16 + px, .10, length(vec2(bead, r - out1 - 1.6))) * 1.6 * power;
    float rim = bend - 9.;
    if (rim > 2.) {
      float water = smoothstep(rim + px, rim - px, r);
      w.paint = mix(w.paint * (1. + .5 * band(r, rim, rim + .5, px)), vec3(.006, .012, .018), water);
      w.rough = mix(w.rough, .03, water);
      vec2 g = local.xz / 2.6, cell = floor(g);
      vec3 k = dice(cell + 3.);
      vec2 q = (g - cell - .3 - .4 * k.xy) * 2.6 + .12 * sin(climate.z * .5 + k.z * 40.);
      float bowl = step(.45, k.z) * water;
      w.light += bowl * mix(vec3(1., .55, .22), inside, step(.8, k.z)) * (1.8 * smoothstep(.17 + px, .11, length(q)) + .20 * exp(-2.4 * length(q))) * power;
      vec2 wave = texture(grain, local.xz * .06 + climate.z * vec2(.004, .003)).rg - .5;
      w.bump = normalize(mix(w.bump, vec3(wave.x * .10, 1., wave.y * .10), water));
      w.cavity = mix(w.cavity, 1., water);
    }
  }
`,xl=e=>`
  if (kind >= ${e.flats} && kind <= ${e.plaza}) {
    Wall wall = Wall(diffuseColor.rgb, vec3(0.), bump, rough, 0., cavity);
    vec2 extent = 2. * vec2(abs(face.x) > .5 ? vHalf.z : vHalf.x, vHalf.y), at = facade + .5 * extent;
    Side side = Side(toFace, face, vec3(dot(viewLocal, toFace), viewLocal.y, max(.03, -dot(viewLocal, face))),
      max(2. * fwidth(facade), vec2(.002)), seed, 1. - climate.w, vTag.w);
    if (kind == ${e.streets}) streetPlan(wall, vSite, max(.02, length(fwidth(vSite.xz)) * .7), side.night);
    else if (kind == ${e.plaza}) { if (face.y > .5) plazaTop(wall, vLocal, vHalf, max(.01, length(fwidth(vLocal.xz)) * .7), side.night, side.style); }
    else if (kind == ${e.lantern}) {
      // Paper around a lamp: brightest where it faces the eye, with wire ribs.
      float towards = max(0., dot(-normalize(vAirRay), normalize(vFrame * vFace)));
      float up = vLocal.y / vHalf.y * .5, rib = .82 + .18 * cos(up * 44.);
      towards = smoothstep(0., 1., towards);
      float cap = smoothstep(.40, .43, abs(vLocal.y) / (2. * vHalf.y));
      wall.light = mix(vColor.rgb * (.16 + 1.95 * towards * towards) * rib * (.45 + .62 * side.night), vec3(0.), cap);
      wall.paint = mix(vColor.rgb * .5, vec3(.03), cap);
      wall.rough = .7;
    }
    else if (kind == ${e.gadget}) gadgetBox(wall, side, at, extent, face, vLocal, vHalf);
    else if (kind == ${e.cloth}) clothSheet(wall, side, vLocal, vHalf, face);
    else if (kind == ${e.carriage} && !boxy) trainNose(wall, side, vLocal, face, vColor.rgb);
    else if (walls) {
      if (kind == ${e.flats}) flatsWall(wall, side, at, extent);
      else if (kind == ${e.shop}) shopWall(wall, side, at, extent);
      else if (kind == ${e.tower}) towerWall(wall, side, at, extent, vColor.rgb);
      else if (kind == ${e.brickwork}) brickWall(wall, side, at, extent);
      else if (kind == ${e.carriage}) carriageWall(wall, side, at, extent, vColor.rgb);
      else screenWall(wall, side, at, extent);
    }
    diffuseColor.rgb = wall.paint;
    light = wall.light;
    bump = wall.bump;
    rough = wall.rough;
    metal = wall.metal;
    cavity = wall.cavity;
  }`,Sl={matte:0,concrete:1,metal:2,glass:3,windows:4,light:5,marquee:6,stone:7,container:8,office:9,alpine:10,lake:11,falls:12,tinted:13,planks:14,roof:15,brick:16,paving:17,lawn:18,earth:19,...yl,sand:31,neon:32};function Cl(e,t,n=!1){let r=e.stack??=hl(e,t),i=`course-scenery-`+t+`/`+r.key+(n?`/sculpted`:``);if(e.materials.has(i))return e.materials.get(i);let a=new ge({side:t===`coast`&&!n?2:0});a.defines={STANDARD:``,[`WORLD_`+t.toUpperCase()]:1},e.store?.light&&(a.defines.LEAN=1),n&&(a.defines.SCULPTED=1);let o=Sl,s=e=>r.names.includes(e)?r.layer(e):r.layer(`concrete`),c={[o.matte]:s(`plaster`),[o.concrete]:s(`concrete`),[o.stone]:s(r.names.includes(`cliff`)?`cliff`:`granite`),[o.alpine]:s(`cliff`),[o.planks]:s(`planks`),[o.roof]:s(t===`coast`?`tiles`:`slate`),[o.brick]:s(r.names.includes(`brick`)?`brick`:`plaster`),[o.paving]:s(`paving`),[o.lawn]:s(`grass`),[o.earth]:s(`redearth`),[o.sand]:s(`sand`),[o.container]:s(`plaster`),[o.metal]:s(`plaster`),[o.windows]:s(`plaster`),[o.office]:s(`concrete`)};t===`neon`&&Object.assign(c,{[o.flats]:s(`plaster`),[o.tower]:s(`concrete`),[o.brickwork]:s(`brick`),[o.streets]:s(`asphalt`)});let l=Array.from({length:33},(e,t)=>c[t]??s(`plaster`));return a.customProgramCacheKey=()=>i,a.onBeforeCompile=n=>{Object.assign(n.uniforms,r.uniforms,{grain:{value:mi(e)},skinOf:{value:l}}),n.vertexShader=n.vertexShader.replace(`#include <common>`,`#include <common>
        #ifdef SCULPTED
          attribute vec4 paint;
        #else
          attribute vec4 surface;
          attribute float reach;
        #endif
        varying vec3 vSite, vLocal, vFace;
        flat varying vec3 vHalf;
        flat varying mat3 vFrame;
        flat varying ivec4 vTag;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
        #ifdef SCULPTED
          int skinCode = int(paint.a * 255. + .5);
          vTag = ivec4(skinCode & 127, int(getIndirectIndex(gl_DrawID)) * 37 & 255, 0, 0);
          vColor.rgb = mix(vec3(1.), vColor.rgb, float(skinCode > 127)) * pow(paint.rgb, vec3(2.2));
          mat4 siteMatrix = modelMatrix * batchingMatrix;
          float reach = vColor.a;
          vColor.a = 1.;
        #else
          vTag = ivec4(surface);
          mat4 siteMatrix = modelMatrix * instanceMatrix;
        #endif
        ${vl}
        mat3 pose = mat3(siteMatrix);
        // Metres along the object. Windows keep their size on long, rotated blocks.
        vec3 span = vec3(length(pose[0]), length(pose[1]), length(pose[2]));
        vFrame = mat3(pose[0] / span.x, pose[1] / span.y, pose[2] / span.z);
        vHalf = span * .5;
        vLocal = position * span;
        vFace = normal / span;
        vSite = (siteMatrix * vec4(position, 1.)).xyz;`),n.fragmentShader=n.fragmentShader.replace(`#include <common>`,`#include <common>
        varying vec3 vSite, vLocal, vFace;
        flat varying vec3 vHalf;
        flat varying mat3 vFrame;
        flat varying ivec4 vTag;
        uniform sampler2D grain;
        ${_l(r.count)}
        uniform int skinOf[33];

        // Box-filter a repeating pane over the pixel, including neighbouring
        // cells at grazing angles. The integral adds one pane per full cell.
        vec2 paneIntegral(vec2 p, vec2 size) {
          return floor(p) * size + clamp(fract(p) - .5 + .5 * size, vec2(0.), size);
        }
        float paneCoverage(vec2 p, vec2 size, vec2 span) {
          vec2 fill = (paneIntegral(p + .5 * span, size) - paneIntegral(p - .5 * span, size)) / span;
          return clamp(fill.x * fill.y, 0., 1.);
        }
        // A furnished room behind each pane, found by tracing the view ray
        // into a box. It moves correctly past the frame without any geometry.
        vec3 roomBehind(vec2 at, vec3 ray, vec3 seed, vec2 size, float depth) {
          vec3 p = vec3(fract(at) * size, 0.), room = vec3(size, depth);
          vec3 inverse = 1. / (sign(ray) * max(abs(ray), 1e-4));
          vec3 hit = (step(0., ray) * room - p) * inverse;
          float t = min(hit.x, min(hit.y, hit.z));
          vec3 q = p + ray * t, u = q / room;
          vec3 wall = mix(vec3(.52, .46, .38), vec3(.42, .47, .50), step(.5, seed.r));
          vec3 col = wall * (.55 + .45 * u.y);
          if (t == hit.y) col = ray.y > 0. ? vec3(.62) : vec3(.20, .14, .10);
          if (t == hit.z) {
            // Shelves, a picture or a doorway on the back wall.
            float shape = step(.18, u.x) * step(u.x, .30 + seed.g * .5) * step(u.y, .30 + .45 * seed.b);
            col = mix(col, vec3(.13, .10, .08) + .25 * seed.grb * seed.r, shape * .85);
          }
          vec3 lampAt = vec3(size.x * (.3 + .4 * seed.b), size.y * .86, depth * .5);
          float reach = length(q - lampAt);
          col *= 2.6 / (1. + reach * reach * .32);
          float curtain = step(fract(at.x), .06 + .20 * seed.g) + step(.94 - .20 * seed.r, fract(at.x));
          return mix(col, vec3(.55, .50, .43) * (.5 + .3 * sin(at.x * 90.)), min(curtain, 1.) * step(.35, seed.b));
        }
        ${t===`neon`?bl:``}`).replace(`#include <map_fragment>`,`
        int kind = vTag.x;
        bool boxy = vTag.z == 1;
        vec3 face = normalize(vFace), dx = dFdx(vLocal), dy = dFdy(vLocal);
        float seed = float(vTag.y);
        vec3 shift = vec3(seed * .731, seed * .317, seed * .523);
        float farther = length(vAirRay);
        vec3 paint = vColor.rgb, light = vec3(0.);
        float rough = .8, metal = 0., cavity = 1.;
        vec3 bump = face;
        #ifdef WORLD_COAST
          if (!gl_FrontFacing) { face = -face; bump = face; }
        #endif

        // Rain washes dust down: dirtier at the foot and below the eaves.
        vec3 grime = texture(grain, vec2((vSite.x + vSite.z) * .071, vSite.y * .018)).rgb;
        vec3 blot = texture(grain, (vSite.xz + vSite.y * .7) * .031).rgb;
        float dirt = .74 + .42 * grime.r * (.6 + .8 * blot.g);

        bool textured = kind != ${o.light} && kind != ${o.marquee} && kind != ${o.glass} && kind != ${o.lake} && kind != ${o.falls} && kind != ${o.tinted} && kind != ${o.neon};
        if (textured) {
          int id = skinOf[kind];
          ${t===`neon`?`if (kind >= ${o.flats} && abs(face.y) > .5) id = ${s(`screed`)};`:``}
          float scale = kind == ${o.stone} || kind == ${o.alpine} ? .16 : kind == ${o.roof} ? .34 : .42;
          vec3 at = vLocal + shift;
          // Smoothed scan normals would pick the wrong side and smear the rock.
          vec3 plane = kind == ${o.stone} ? normalize(cross(dx, dy) + face * 1e-6) : face;
          plane *= sign(dot(plane, face) + 1e-6);
          Skin skin = skinAt(id, at, dx, dy, plane, scale, kind == ${o.matte} || kind == ${o.metal} || kind == ${o.container} ? .45 : 1.1);
          vec3 relative = skin.albedo / layerMean[id];
          rough = skin.rough;
          cavity = skin.cavity;
          bump = skin.normal;
          if (kind == ${o.stone} || kind == ${o.alpine}) {
            // Rock keeps its photographed colour, only leaning towards the tint.
            #ifdef LEAN
              Skin wide = Skin(layerMean[id], face, .5, .8, 1.);
            #else
              Skin wide = skinAt(id, vSite, dFdx(vSite), dFdy(vSite), normalize(vFrame * face), .045, 1.2);
            #endif
            // Keep the relief of the scan, add the bump of the photograph.
            bump = normalize(face + (skin.normal - plane) * 1.1);
            #ifdef SCULPTED
              // Hill-sized boulders need folds that are larger than their stones.
              bump = normalize(bump + (wide.normal - normalize(vFrame * face)) * vFrame * .9 * smoothstep(3., 12., vHalf.x));
            #endif
            float tone = dot(vColor.rgb, vec3(.33)) / dot(layerMean[id], vec3(.33));
            paint = mix(skin.albedo * tone, vColor.rgb * relative, .55) * (.55 + .65 * wide.albedo / layerMean[id]);
            float up = (vFrame * bump).y;
            #ifdef WORLD_CANYON
              if (kind == ${o.alpine}) paint = mix(paint, vec3(.78, .83, .9), smoothstep(.35, .62, up + (blot.r - .5) * .5) * smoothstep(40., 80., vSite.y + blot.g * 40.));
            #else
              paint = mix(paint, vec3(.075, .095, .03) * (.5 + relative), smoothstep(.55, .85, up + (blot.r - .5) * .6) * .7);
            #endif
          } else if (kind == ${o.matte}) {
            paint = vColor.rgb * mix(vec3(1.), relative, .55) * mix(1., dirt, .55);
          } else if (kind == ${o.metal} || kind == ${o.container}) {
            float scratch = texture(grain, vec2(vLocal.x + vLocal.z, vLocal.y * 5.) * .13 + seed).g;
            paint = vColor.rgb * mix(1., dirt, .35);
            rough = kind == ${o.metal} ? .30 + .22 * scratch : .52 + .15 * scratch;
            metal = kind == ${o.metal} ? .72 : .05;
            if (kind == ${o.container}) {
              float along = abs(face.x) > .5 ? vLocal.z : vLocal.x, wave = along * 14.;
              float fade = 1. - smoothstep(.06, .29, fwidth(along));
              vec3 way = abs(face.x) > .5 ? vec3(0., 0., 1.) : vec3(1., 0., 0.);
              if (abs(face.y) < .5) bump = normalize(face + way * cos(wave) * .55 * fade);
              paint *= 1. - .22 * smoothstep(.2, -.8, sin(wave)) * fade * step(abs(face.y), .5);
              paint = mix(paint, vec3(.16, .055, .025), smoothstep(.62, .80, blot.r * .6 + grime.b * .5) * .8);
            }
          } else {
            float keep = kind == ${o.brick} || kind == ${o.planks} || kind == ${o.roof} ? .30 : .55;
            paint = mix(vColor.rgb * relative, skin.albedo * dot(vColor.rgb, vec3(.33)) / dot(layerMean[id], vec3(.33)), keep) * dirt;
            if (kind == ${o.concrete}) {
              // Formwork joints and tie holes at a believable size.
              vec2 slab = vec2(abs(face.x) > .5 ? vLocal.z : vLocal.x, abs(face.y) > .5 ? vLocal.z : vLocal.y) / vec2(3.6, 2.4);
              float joint = paneCoverage(slab, vec2(.985), max(fwidth(slab), vec2(.012)));
              paint *= .66 + .34 * joint;
            }
          }
        }
        float worn = 0.;
        if (boxy) {
          // Bend the normal round the last centimetres of every edge.
          vec3 rest = vHalf - abs(vLocal);
          float radius = min(.075, .22 * min(vHalf.x, min(vHalf.y, vHalf.z)));
          vec3 near = (1. - smoothstep(0., radius, rest)) * (1. - abs(face)) * (1. - smoothstep(.4, 1.6, length(dx) / radius));
          bump = normalize(bump + sign(vLocal) * near * .75);
          worn = max(near.x, max(near.y, near.z));
          if (textured) paint *= 1. + .28 * worn * blot.g;
        }
        diffuseColor.rgb = paint;`).replace(`#include <color_fragment>`,`
        vec3 toFace = abs(face.x) > .5 ? vec3(0., 0., -sign(face.x)) : vec3(sign(face.z) + step(abs(face.z), .01), 0., 0.);
        vec2 facade = vec2(abs(face.x) > .5 ? vLocal.z * -sign(face.x) : vLocal.x * sign(face.z), vLocal.y);
        vec3 viewLocal = normalize(vAirRay) * vFrame;
        bool walls = abs(face.y) < .55;
        if (kind == ${o.glass}) {
          diffuseColor.rgb = vColor.rgb * .30;
          rough = .06; metal = .0;
        } else if (kind == ${o.tinted}) {
          diffuseColor.rgb = vColor.rgb * .8; rough = .08;
        } else if ((kind == ${o.windows} || kind == ${o.office}) && walls) {
          bool office = kind == ${o.office};
          vec2 pitch = office ? vec2(2.65, 3.6) : vec2(2.05, 3.);
          vec2 fill = office ? vec2(.955, .80) : vec2(.62, .60);
          vec2 at = facade / pitch, cell = floor(at);
          vec2 span = max(fwidth(at), vec2(.012));
          float pane = paneCoverage(at, fill, span);
          float average = smoothstep(.22, .9, max(span.x, span.y));
          vec2 circuit = office ? floor(cell / vec2(3., 1.)) : cell;
          vec3 room = textureLod(grain, (circuit + seed + .5) / 256., 0.).rgb;
          vec3 room2 = textureLod(grain, (cell.yx + seed + 91.5) / 256., 0.).rgb;
          float threshold = office ? .58 : .36 + .56 * climate.w;
          float lit = smoothstep(threshold, threshold + .08, room.b) * (1. - (office ? .75 : .3) * climate.w);
          vec3 lamp = office ? mix(vec3(.95, .88, .76), vec3(.66, .82, 1.), step(.55, room.g))
            : mix(vec3(1., .66, .34), vec3(.98, .84, .64), step(.6, room.g));
          vec3 inside = vec3(0.);
          #ifndef LEAN
          if (average < .98) {
            vec3 ray = vec3(dot(viewLocal, toFace), viewLocal.y, max(.05, -dot(viewLocal, face)));
            inside = roomBehind(at, ray, vec3(room.r, room2.g, room2.r), pitch, office ? 6. : 4.2);
          }
          #endif
          #ifdef LEAN
            average = 1.;
          #endif
          inside = mix(inside, vec3(.46, .42, .36), average);
          float meanLit = office ? .40 * (1. - .75 * climate.w) : .55 * (1. - .85 * climate.w);
          float glow = mix(lit, meanLit, smoothstep(.4, 1.2, max(span.x, span.y)));
          float day = climate.w * .10;
          light = pane * inside * (lamp * glow * (office ? 1.15 : 1.5) + day);
          // Reveal and sill around the opening give the wall some thickness.
          vec2 local = abs(fract(at) - .5) - fill * .5;
          float rim = smoothstep(.0, .03, max(local.x, local.y)) * smoothstep(.09, .04, max(local.x, local.y)) * (1. - average);
          diffuseColor.rgb = mix(diffuseColor.rgb * (1. - .35 * rim), vec3(.020, .024, .028), pane);
          if (office) diffuseColor.rgb = mix(vColor.rgb * .55, vec3(.018, .024, .030), pane);
          rough = mix(office ? .45 : rough, .05, pane);
          // Panes never sit perfectly flat, so reflections break from window to window.
          vec3 lean = vec3(room.r - .5, room2.r - .5, room2.g - .5) * .028;
          bump = normalize(mix(bump, face + lean, pane));
        } else if (kind == ${o.light} || kind == ${o.marquee}) {
          float pulse = 1.;
          #ifdef WORLD_NEON
            if (kind == ${o.marquee}) pulse = .30 + 1.1 * smoothstep(.26, .42, fract(vLocal.y * .24 + facade.x * .17 - climate.z * .38));
          #endif
          #ifdef WORLD_NEON
            // A tube thinner than a pixel would break into bright dots.
            float bore = 2. * min(vHalf.x, min(vHalf.y, vHalf.z)) / max(length(fwidth(vLocal)), 1e-4);
            pulse *= boxy ? mix(.30, 1., smoothstep(.15, 1.6, bore)) : 1.;
          #endif
          light = vColor.rgb * mix(2.4, .9, climate.w) * pulse;
          diffuseColor.rgb = vColor.rgb * .4;
          rough = .4;
        } else if (kind == ${o.neon}) {
          // Frosted tubes by day, the light of the street after sunset.
          light = vColor.rgb * mix(3.4, .10, climate.w);
          diffuseColor.rgb = mix(vColor.rgb, vec3(.75), .55);
          rough = .25;
        } else if (kind == ${o.lake}) {
          vec2 q = vSite.xz * .11;
          vec3 a = texture(grain, q + climate.z * vec2(.006, .010)).rgb, b = texture(grain, q.yx * 2.7 - climate.z * vec2(.013, .004)).rgb;
          vec2 slope = (vec2(a.r + b.g, a.g + b.r) - 1.) * mix(.10, .02, smoothstep(30., 260., farther));
          bump = normalize(vec3(slope.x, 1., slope.y));
          float fresnel = pow(1. - max(0., dot(-normalize(vAirRay), bump)), 5.);
          diffuseColor.rgb = vec3(.006, .052, .060) * (1. - .6 * fresnel);
          rough = .04 + .05 * smoothstep(50., 400., farther);
        } else if (kind == ${o.falls}) {
          vec2 flow = vec2(vSite.x + vSite.z, vSite.y + climate.z * 10.) * vec2(.21, .038);
          float spray = texture(grain, flow).r * .6 + texture(grain, flow * vec2(2.3, 1.7)).g * .5;
          diffuseColor.rgb = mix(vec3(.16, .30, .36), vec3(.86, .92, .96), smoothstep(.40, .72, spray));
          rough = .55;
        }
        ${t===`neon`?xl(o):``}
        // Standing water on flat tops, a darker film on walls.
        float upwards = max(0., (vFrame * bump).y), film = climate.x * (.35 + .65 * upwards);
        if (textured) {
          diffuseColor.rgb *= 1. - .34 * film * (1. - metal);
          rough = mix(rough, .16 + .25 * blot.r, film * .75);
        }`).replace(`#include <roughnessmap_fragment>`,`float roughnessFactor = rough;`).replace(`#include <metalnessmap_fragment>`,`float metalnessFactor = metal;`).replace(`#include <normal_fragment_maps>`,`
        normal = normalize((viewMatrix * vec4(vFrame * bump, 0.)).xyz);
        #define SKY_OCCLUSION cavity`).replace(`#include <emissivemap_fragment>`,`totalEmissiveRadiance += light;`)},a.userData.stack=r,e.materials.set(i,a),a}var wl=128,Tl=class{constructor(e=!1){this.lean=e,this.corners=[],this.pose=new k,this.skin(`#ffffff`)}skin(e,t=`matte`,n=!1){let r=new P(e).getHex();return this.paint=[r>>16&255,r>>8&255,r&255,Sl[t]+(n?wl:0)],this}at([e,t,n],[r,i,a]=[0,0,0],o,s=1){let c=this.pose.clone(),l=new ut;return l.position.set(e,t,n),l.rotation.set(i??0,r??0,a??0,`YXZ`),Array.isArray(s)?l.scale.set(...s):l.scale.setScalar(s),l.updateMatrix(),this.pose.multiply(l.matrix),o(),this.pose=c,this}both(e){return e(1),this.at([0,0,0],void 0,()=>e(-1),[-1,1,1]),this}tri(e,t,n,r=.8){let i=[e,t,n].map(e=>new E(...e).applyMatrix4(this.pose));this.pose.determinant()<0&&i.reverse();let a=i[1].clone().sub(i[0]).cross(i[2].clone().sub(i[0]));if(!(a.lengthSq()<1e-12))for(let e of i)this.corners.push({at:e,n:a,crease:r,paint:this.paint})}face(e,t){for(let n=2;n<e.length;n++)this.tri(e[0],e[n-1],e[n],t);return this}skinOver(e,{closed:t=!0,caps:n=!0,crease:r=.6}={}){for(let n=1;n<e.length;n++){let i=e[n-1],a=e[n],o=i.length;for(let e=0;e<(t?o:o-1);e++){let t=(e+1)%o;this.tri(i[e],a[t],i[t],r),this.tri(i[e],a[e],a[t],r)}}return t&&n&&(this.face(e[0],r),this.face([...e.at(-1)].reverse(),r)),this}box(e,t,n,r,i,a,o=0){let s=t=>{let i=r/2-t,o=a/2-t;return[[e-i,n-o],[e-i,n+o],[e+i,n+o],[e+i,n-o]]};if(!o)return this.prism(s(0),t-i/2,t+i/2);let c=Math.min(o,r/3,i/3,a/3),l=r/2,u=a/2,d=[[-l,-u+c],[-l,u-c],[-l+c,u],[l-c,u],[l,u-c],[l,-u+c],[l-c,-u],[-l+c,-u]];return this.prism(d.map(([t,r])=>[e+t,n+r]),t-i/2,t+i/2,{bevel:c})}prism(e,t,n,{bevel:r=0,crease:i=.6}={}){ot.area(e.map(([e,t])=>({x:e,y:t})))<0&&(e=[...e].reverse());let a=(t,n)=>{if(!n)return e.map(([e,n])=>[e,t,n]);let r=e.length;return e.map(([i,a],o)=>{let[s,c]=e[(o+r-1)%r],[l,u]=e[(o+1)%r],d=new xt(i-s,a-c).normalize(),f=new xt(l-i,u-a).normalize(),p=new xt(-d.y-f.y,d.x+f.x),m=n/Math.max(.35,p.length()/2);return p.normalize(),[i+p.x*m,t,a+p.y*m]})},o=r?[a(t,0),a(n-r,0),a(n,r)]:[a(t,0),a(n,0)];return this.skinOver(o,{crease:i})}lathe(e,t,n,r,i=16,{from:a=0,turn:o=2*Math.PI,crease:s=.5,caps:c=!0}={}){this.lean&&(i=Math.max(6,Math.ceil(i*.6)));let l=o>6.28,u=l?i:i+1,d=r.map(([r,s])=>Array.from({length:u},(c,l)=>{let u=a+o*l/i;return[e+r*Math.sin(u),t+s,n+r*Math.cos(u)]}));return this.skinOver(d.map(e=>e.reverse()),{closed:l,crease:s,caps:c})}tube(e,t,n=6,{crease:r=.3}={}){this.lean&&(n=Math.max(4,n-2));let i=e.map(e=>new E(...e)),a=Array.isArray(t)?t:e.map(()=>t),o=new E,s=new E,c=new E,l=null,u=i.map((e,t)=>(c.subVectors(i[Math.min(t+1,i.length-1)],i[Math.max(t-1,0)]).normalize(),l??=Math.abs(c.y)>.9?new E(1,0,0):new E(0,1,0),o.crossVectors(l,c).normalize(),s.crossVectors(c,o).normalize(),l=s.clone(),Array.from({length:n},(r,i)=>{let c=-(i+.5)/n*2*Math.PI;return e.clone().addScaledVector(o,Math.cos(c)*a[t]).addScaledVector(s,Math.sin(c)*a[t]).toArray()})));return this.skinOver(u,{crease:r})}bar(e,t,n,r=n){let i=new E(...e),a=new E(...t).sub(i),o=a.length();if(o<1e-4)return this;a.divideScalar(o);let s=Math.abs(a.y)>.95?new E(0,0,1):new E(0,1,0),c=new E().crossVectors(s,a).normalize(),l=new E().crossVectors(a,c),u=e=>[[-1,-1],[-1,1],[1,1],[1,-1]].map(([t,o])=>i.clone().addScaledVector(a,e).addScaledVector(c,t*n/2).addScaledVector(l,o*r/2).toArray());return this.skinOver([u(0),u(o)],{crease:.99})}sheet(e,t){return this.skinOver([e,t],{closed:!1}),this.skinOver([t,e],{closed:!1})}lattice(e,t,n,r,i,a){let o=(e,t,n)=>e.map((e,r)=>e+(t[r]-e)*n);for(let s=0;s<i;s++){let c=s/i,l=(s+1)/i;s%2?this.bar(o(n,r,c),o(e,t,l),a):this.bar(o(e,t,c),o(n,r,l),a)}return this}build(){let e=new Map,t=e=>Math.round(e.x*500)+`/`+Math.round(e.y*500)+`/`+Math.round(e.z*500);for(let n of this.corners){let r=n.key=t(n.at);e.has(r)||e.set(r,[]),e.get(r).push(n)}let n=[],r=[],i=[],a=[],o=new Map,s=new E,c=new E;for(let t of this.corners){c.copy(t.n).normalize(),s.set(0,0,0);for(let n of e.get(t.key))n.n.dot(c)>t.crease*n.n.length()&&s.add(n.n);s.normalize();let l=t.key+`/`+Math.round(s.x*60)+`/`+Math.round(s.y*60)+`/`+Math.round(s.z*60)+`/`+t.paint;o.has(l)||(o.set(l,n.length/3),n.push(t.at.x,t.at.y,t.at.z),r.push(s.x,s.y,s.z),i.push(...t.paint)),a.push(o.get(l))}let l=new N;return l.setAttribute(`position`,new A(n,3)),l.setAttribute(`normal`,new A(r,3)),l.setAttribute(`paint`,new xe(i,4,!0)),l.setIndex(a),this.corners.length=0,l}};function El(e,t,n){if(e.p.geometries.has(t))return;let r=new Tl(!!e.p.store?.light);n(r),e.p.geometries.set(t,r.build())}var eu=(e,t,n,r,i=0,a=0)=>Array.from({length:r+1},(o,s)=>{let c=t+(n-t)*s/r;return[i+e*Math.cos(c),a+e*Math.sin(c)]});function tu(e,t,n,r=6,i=0,a=0){let o=Array.isArray(n)?n:[n,n,n,n],s=e/2,c=t/2,l=[];for(let[e,[t,n]]of[[-1,-1],[1,-1],[1,1],[-1,1]].entries()){let u=i+t*(s-o[e]),d=a+n*(c-o[e]),f=Math.PI+e*Math.PI/2;o[e]<.01?l.push([u,d]):l.push(...eu(o[e],f,f+Math.PI/2,r,u,d))}return l}var nu=`#f7f5ee`,ru=`#9a6a42`,iu=`#15242e`,au=`#c3c9cc`,ou=`#1c3446`;function su(e,t,{beam:n,deck:r,keel:i,flare:a=.82,bulwark:o=0,skin:s,bottom:c,deckSkin:l,stations:u=13}){let d=[],f=u-1;for(let e=0;e<=f;e++){let s=e/f,c=n(s),l=r(s),u=i(s),p=(s-.5)*t,m=s**6*t*.045,h=[[c,l+o,m],[c*(a+.14),l*.45,m*.6],[c*a,.02,0],[c*a*.72,-u*.55,0],[0,-u,0]];d.push([...h.map(([e,t,n])=>[-e,t,p+n]),...h.slice(0,4).reverse().map(([e,t,n])=>[e,t,p+n])])}let p=(e,t)=>d.map(n=>n.slice(e,t+1)).reverse(),m=e=>d.map(e).reverse();s(),e.skinOver(p(0,2),{closed:!1,crease:.5}),e.skinOver(p(6,8),{closed:!1,crease:.5}),e.face([...d[0]].reverse()),c(),e.skinOver(p(2,6),{closed:!1,crease:.5}),l();let h=(e,t)=>[e[t?8:0][0]*.985,e[0][1]-o,e[0][2]];return e.skinOver(m(e=>[h(e,1),h(e,0)]),{closed:!1}),o&&(s(),e.skinOver(m(e=>[h(e,0),e[0]]),{closed:!1}),e.skinOver(m(e=>[e[8],h(e,1)]),{closed:!1})),d}function cu(e,{z0:t,z1:n,w:r,y:i,h:a=2.05,rake:o=1.5,over:s=.5}){let c=(e,a,o)=>tu(r-2*o,n-t-a,[.35,.35,1.3,1.3],3,0,(t+n-a)/2).map(([t,n])=>[t,i+e,n]).reverse(),l=a*.34,u=a*.84;e.skin(nu).skinOver([c(0,0,0),c(l,o*.22,.05)],{caps:!1}),e.skin(iu,`tinted`).skinOver([c(l,o*.22+.06,.09),c(u,o*.86,.16)],{caps:!1}),e.skin(nu).skinOver([c(u,o*.86,.1),c(a,o,.08)],{caps:!1}),e.prism(tu(r+.3,n-t-o*.4+s,[.4,.4,1.5,1.5],3,0,(t+n-o*.4-s)/2),i+a,i+a+.16);for(let s=t+1.6;s<n-o-1;s+=2.1)for(let t of[-1,1])e.box(t*(r/2-.1),i+a*.59,s,.1,a*.52,.16)}var lu={yacht:function(e){su(e,31,{beam:e=>3.75*(1-Math.max(0,(e-.55)/.45)**2.3)**.72*(.93+.07*Math.min(1,e*5))+.02,deck:e=>1.9+1.25*e**1.8,keel:e=>.9-.6*e**4,bulwark:.32,skin:()=>e.skin(`#ffffff`,`glass`,!0),bottom:()=>e.skin(`#7c2f27`),deckSkin:()=>e.skin(ru,`planks`)}),e.skin(nu).box(0,.55,-16.4,6,.18,1.9,.05),e.skin(iu,`tinted`);for(let t of[-7,-4.4,-1.8,.8,3.4])for(let n of[-1,1])e.box(n*3.52,1.25,t,.16,.42,1.5,.06);cu(e,{z0:-9.6,z1:7.4,w:6.5,y:2.5,rake:2.4,over:1.6}),cu(e,{z0:-7.8,z1:3.4,w:5.6,y:4.72,rake:2,over:2.4}),e.skin(nu).skinOver([tu(4.8,7,[.3,.3,1.2,1.2],3,0,-1.6),tu(4.5,6.4,[.3,.3,1.2,1.2],3,0,-1.7)].map((e,t)=>e.map(([e,n])=>[e,6.94+t*.7,n]).reverse()),{caps:!1}),e.skin(ru,`planks`).box(0,6.98,-2,4.3,.06,6),e.skin(`#d8cdb6`).box(0,7.3,-3.9,3.4,.5,.9,.1),e.skin(nu),e.skinOver([[[-2.3,7,-4.2],[-2.3,7,-5.4]],[[-1.9,9,-4.9],[-1.9,9,-5.7]],[[1.9,9,-4.9],[1.9,9,-5.7]],[[2.3,7,-4.2],[2.3,7,-5.4]]],{closed:!1}),e.skinOver([[[-2.3,7,-5.4],[-2.3,7,-4.2]],[[-1.9,8.8,-5.7],[-1.9,8.8,-4.9]],[[1.9,8.8,-5.7],[1.9,8.8,-4.9]],[[2.3,7,-5.4],[2.3,7,-4.2]]],{closed:!1}),e.lathe(-1,9,-5.3,[[.42,0],[.42,.3],[0,.75]],8).lathe(1,9,-5.3,[[.42,0],[.42,.3],[0,.75]],8),e.skin(au,`metal`).tube([[0,9,-5.3],[0,12.2,-5.9]],[.09,.03],5).box(0,10,-5.5,1.9,.1,.22);let t=e=>Array.from({length:7},(t,n)=>{let r=.66+n*.056;return[e*(3.75*(1-Math.max(0,(r-.55)/.45)**2.3)**.72)*.95,1.9+1.25*r**1.8+1.05,(r-.5)*31+r**6*31*.04]});for(let n of[-1,1]){let r=t(n);e.tube(r,.035,4);for(let[t,n,i]of r)e.bar([t,n-.8,i],[t,n,i],.035)}e.tube([[-3.1,3.6,-9.6],[-3.1,3.6,-14.6],[3.1,3.6,-14.6],[3.1,3.6,-9.6]],.035,4)},sloop:function(e){su(e,11.4,{beam:e=>1.75*Math.sin(Math.PI*(.24+.76*e)**1.05)**.7+.02,deck:e=>.95+.3*e**2,keel:()=>.5,stations:9,skin:()=>e.skin(`#ffffff`,`glass`,!0),bottom:()=>e.skin(ou),deckSkin:()=>e.skin(`#d9cfb8`,`planks`)}),e.skin(nu).skinOver([[1.9,4.4,.95],[1.5,3.6,1.5]].map(([e,t,n])=>tu(e,t,.4,2,0,.9).map(([e,t])=>[e,n,t]))),e.skin(iu,`tinted`).box(0,1.3,.9,1.84,.2,2.6),e.skin(au,`metal`).tube([[0,1,1.4],[0,14.4,1.2]],[.085,.05],5).bar([0,1.9,1.3],[0,1.8,-3.6],.1);for(let t of[-1,1])e.bar([0,8,1.3],[t*.8,8,1.2],.05).bar([t*1.6,1.1,1],[t*.8,8,1.2],.025).bar([t*.8,8,1.2],[0,14,1.2],.025);e.bar([0,14.2,1.2],[0,1.35,5.7],.03).bar([0,14.2,1.2],[0,1.1,-5.6],.025),e.skin(`#ffffff`,`matte`,!0).tube([[0,2.05,1.1],[0,2.08,-1.2],[0,1.98,-3.4]],[.2,.24,.1],6),e.tube([[0,13,1.6],[0,7,3.7],[0,1.6,5.55]],[.05,.11,.09],5)},runabout:function(e){su(e,7.6,{beam:e=>1.25*(1-Math.max(0,(e-.5)/.5)**2.2)**.75+.02,deck:e=>.8+.35*e**1.6,keel:()=>.35,stations:9,bulwark:.12,skin:()=>e.skin(`#ffffff`,`glass`,!0),bottom:()=>e.skin(nu),deckSkin:()=>e.skin(ru,`planks`)}),e.skin(`#efe6d2`).box(0,1,-.6,1.7,.4,.6,.08).box(0,1.3,-.92,1.7,.5,.14,.05).box(0,1,-2.4,1.9,.4,.7,.08),e.skin(iu,`tinted`).sheet([[-1.05,1,.5],[0,1.05,1.05],[1.05,1,.5]],[[-.9,1.55,.1],[0,1.62,.6],[.9,1.55,.1]]),e.skin(ou,`metal`).box(0,.9,-3.95,.5,1.1,.5,.1)},jetty:function(e){e.skin(`#a07a58`,`planks`);for(let t=0;t<6;t++)e.box(0,.98,-5+t*2,2.7,.09,1.95);e.skin(`#6b4f3a`,`planks`);for(let t of[-1.2,1.2])e.box(t,.82,0,.16,.24,12);for(let t of[-5.4,.6])for(let n of[-1.5,1.5])e.lathe(n,-3,t,[[.17,0],[.17,4.75],[.02,4.95]],7);e.skin(nu,`matte`);for(let t of[-5.4,.6])for(let n of[-1.5,1.5])e.lathe(n,1.6,t,[[.18,0],[.18,.12]],7);e.skin(`#ffdf9e`,`light`).box(1.1,1.35,-2.4,.14,.3,.14),e.skin(au,`metal`).box(1.1,1.16,-2.4,.12,.3,.12).box(-1.1,1.08,3,.12,.12,.4)}};function uu(e,t){for(let n of t)El(e,n,lu[n])}var du=Math.PI/2;function fu(e){let{p:t}=e;for(let t of[`sag`,`lantern`,`hoop`,`plane`,`rock`,`eaves`,`cone`,`disc`])e.quiet.add(t);if(t.geometries.has(`sag`))return;let n=[],r=[],i=[];for(let e=0;e<=7;e++){let t=e/7-.5,a=4*t*t-1;for(let o=0;o<3;o++){let s=o*2.0944;if(n.push(t,a,0),r.push(0,Math.cos(s),Math.sin(s)),e<7){let t=e*3+o,n=e*3+(o+1)%3;i.push(t,n,t+3,n,n+3,t+3)}}}let a=new N,o=n.map((e,t)=>e+(t%3?r[t]*.022:0));a.setAttribute(`position`,new A(o,3)),a.setAttribute(`normal`,new A(r,3)),a.setIndex(i),t.geometries.set(`sag`,a);let s=new _e((t.store?.light?[[.19,-.5],[.48,-.18],[.48,.18],[.19,.5]]:[[.19,-.5],[.44,-.25],[.5,0],[.44,.25],[.19,.5]]).map(([e,t])=>new xt(e,t)),t.store?.light?6:8);t.geometries.set(`lantern`,s),t.geometries.set(`hoop`,new hn(.5,.007,5,72)),t.geometries.set(`eaves`,pu())}function pu(){let e=[],t=[],n=(e,t,n)=>{let r=.5*(1-.62*n),i=.3*Math.abs(t)**3*(1-n)**2,a=n**1.55+i-.5,o=t*r,s=r;return[[o,a,s],[s,a,-o],[-o,a,-s],[-s,a,o]][e]};for(let r=0;r<4;r++){let i=e.length/3;for(let t=0;t<=5;t++)for(let i=0;i<=8;i++)e.push(...n(r,i/8*2-1,t/5));for(let e=0;e<5;e++)for(let n=0;n<8;n++){let r=i+e*9+n;t.push(r,r+1,r+8+1,r+1,r+8+2,r+8+1)}let a=e.length/3;for(let i=0;i<=8;i++){let o=i/8*2-1,[s,c,l]=n(r,o,0),u=n(r,o*.5,0);e.push(s,c-.06,l,u[0]*.55,c-.06-.3*Math.abs(o)**3+.02,u[2]*.55),i<8&&t.push(a+i*2,a+i*2+1,a+i*2+2,a+i*2+1,a+i*2+3,a+i*2+2)}}let r=new N;return r.setAttribute(`position`,new A(e,3)),r.setIndex(t),r.computeVertexNormals(),r}function mu(e,t,n,r,i){let a=e.frame.matrix.clone();e.frame.matrix.multiply(new k().makeTranslation(t,n,r)),i(),e.frame.matrix.copy(a)}var hu=(e,t,n)=>e.graded(t,n);function gu(e,t,n,r,i,a,o,s=.02){return!e.roads.some(e=>t+r/2+s>e.minX&&t-r/2-s<e.maxX&&n+i/2+s>e.minZ&&n-i/2-s<e.maxZ&&o>e.minY-.01&&a<e.maxY+5.05)}function _u(e,t,n,r,i=46){let a=1/0;for(let o of e.roads){let e=Math.max(o.minX-t,t-o.maxX,o.minZ-n,n-o.maxZ)-r/2;e<.6?a=Math.min(a,o.minY-7):e<i&&(a=Math.min(a,o.minY-2.4+e*.16))}return a}var vu=(e,t,n)=>Math.min(...e.roads.map(e=>Math.hypot(Math.max(0,e.minX-t,t-e.maxX),Math.max(0,e.minZ-n,n-e.maxZ)))),yu=class{constructor(){this.list=[]}take(e,t,n,r){this.list.push([e-n/2,e+n/2,t-r/2,t+r/2])}clear(e,t,n,r=n,i=.5){return!this.list.some(([a,o,s,c])=>e+n/2+i>a&&e-n/2-i<o&&t+r/2+i>s&&t-r/2-i<c)}};function bu(e,t,n,r,i=`#14161b`){let[a,o,s]=t,[c,l,u]=n,d=Math.hypot(c-a,u-s);e.shape(`sag`,i,(a+c)/2,(o+l)/2,(s+u)/2,Math.hypot(d,l-o),r,1,-Math.atan2(u-s,c-a),0,Math.atan2(l-o,d),`matte`)}function xu(e,t,n,r,i=0,a=1){e.style=0,e.box(`#b9b6aa`,t,n,r,.92*a,.66*a,.36*a,`gadget`,i)}function Su(e,t,n,{neon:r=null,rich:i=1}={}){let a=e.random,o=Math.floor(a()*5),s=a()<.5?-1:1;if(e.style=3,e.box(`#8d9296`,s*t*.22,.85,-n*.18,Math.min(4.4,t*.34),1.5,Math.min(2.4,n*.22),`gadget`),o<2)e.box(`#716f70`,-s*t*.22,1.4,n*.12,t*.26,2.8,n*.3,`concrete`),e.box(`#55595f`,-s*t*.22,2.88,n*.12,t*.26+.4,.16,n*.3+.4,`metal`),e.box(`#ffd9a0`,-s*t*.22,2.45,n*.27+.05,.5,.12,.08,`light`);else if(o<4){let r=Math.min(2.6,t*.2);for(let[i,a]of[[-1,-1],[1,-1],[-1,1],[1,1]])e.box(`#3c4046`,-s*t*.2+i*r*.36,.75,n*.16+a*r*.36,.12,1.5,.12,`metal`);e.shape(`pole`,o===2?`#8a6a4c`:`#a9b0b4`,-s*t*.2,1.5+r*.55,n*.16,r,r*1.1,r,0,0,0,o===2?`planks`:`metal`),e.shape(`cone`,`#4a4d52`,-s*t*.2,1.5+r*1.28,n*.16,r*1.12,r*.36,r*1.12,0,0,0,`metal`)}if(i>.5&&(e.style=3,e.box(`#777c80`,s*t*.1,.45,n*.3,1.4,.8,1.4,`gadget`),e.box(`#9a9d9f`,-s*t*.05,.3,-n*.05,t*.5,.34,.42,`metal`),e.box(`#4c5056`,s*t*.38,2.4,n*.36,.07,4.8,.07,`metal`),e.box(`#4c5056`,s*t*.38,3.9,n*.36,1.3,.05,.05,`metal`),e.box(`#4c5056`,s*t*.38,4.4,n*.36,.9,.05,.05,`metal`)),r){for(let r of[-1,1])e.box(`#2a2d33`,r*t*.3,1.4,n*.4,.14,2.8,.14,`metal`);e.box(r,0,2.6,n*.42,t*.74,.13,.13,`light`),e.box(r,0,.9,n*.42,t*.74,.13,.13,`light`)}}function Cu(e,t,n,r,i,{glass:a,stone:o,accent:s,flats:c=.3,crown:l=0}){let u=e.random,d=r,f=r*(.72+.3*u()),p=u()<.5?0:du;e.site(t,-33,n,p);let m=u()<c,h=m?o[Math.floor(u()*o.length)]:a[Math.floor(u()*a.length)],g=m?`flats`:`tower`;e.style=m?Math.floor(u()*4):l*5+Math.floor(u()*5);let _=Math.floor(u()*4),v=i*(.62+.2*u());if(e.box(h,0,7,0,d+5,14,f+5,`flats`),_===0)e.box(h,0,i/2,0,d,i,f,g),e.box(h,0,i+2.6,0,d*.62,5.2,f*.62,`concrete`);else if(_===1)e.box(h,0,v/2,0,d,v,f,g),e.box(h,0,i/2,0,d*.72,i,f*.74,g);else if(_===2)e.box(h,-d*.24,i/2,0,d*.46,i,f,g),e.box(h,d*.24,v/2,f*.06,d*.46,v,f*.86,g),e.box(`#2b3038`,0,i*.51,0,d*.16,i*1.02,f*.6,`concrete`);else{e.box(h,0,i*.5,0,d*.78,i,f*.78,g);for(let t of[-1,1])e.box(h,t*d*.36,v*.46,t*f*.1,d*.28,v*.92,f*.92,g)}let[y,b,x]=[[0,.8,.8],[0,.73,.75],[-.24,.47,1.01],[0,.79,.79]][_];u()<.4&&e.box(s[Math.floor(u()*s.length)],d*y,i+.15,0,d*b,.5,f*x,`light`),u()<.5&&(e.box(`#4a4f58`,d*.1,i+9,0,.5,14,.5,`metal`),e.box(`#ff4530`,d*.1,i+16.2,0,.7,.7,.7,`light`))}function wu(e,t,n){e.site(0,0,0);for(let[r,i]of e.roads.entries())!ed[t[r].type]&&Math.min(i.maxX-i.minX,i.maxZ-i.minZ)<13&&e.box(n,(i.minX+i.maxX)/2,i.minY-.52,(i.minZ+i.maxZ)/2,i.maxX-i.minX-.02,1,i.maxZ-i.minZ-.02,`paving`)}var Tu=[[1,0],[0,-1],[-1,0],[0,1]],Eu=new Set([`straight`,`boost`,`guardrail`,`brake`,`checkpoint`,`start`,`finish`,`oil`,`narrow`,`cross`]),ed={curve90:[6,1],sweepLeft:[18,1],sweepRight:[18,-1],grandLeft:[30,1],grandRight:[30,-1]};function td(e,t,n,r,i,a,o,s,c=0,l=12){let{rail:u,lamp:d,base:f}=s,p=o?l:2.5,m=o?2.5:l;if(!gu(e,n,i,p,m,r-1.4,r+3)||!t.clear(n,i,p,m,-.3)){if(l>4)for(let u of[-1,1])td(e,t,n+u*o*l/4,r+u*c/4,i-u*a*l/4,a,o,s,c/2,l/2);return!1}return e.site(n,r,i,Math.atan2(a,o)),c&&e.frame.matrix.multiply(new k().makeRotationZ(Math.atan2(c,l))).scale(new E(Math.hypot(1,c/l),1,1)),e.box(f,0,-.62,0,l,1.3,2.5,`paving`),hu(e,480,()=>{e.box(`#4b4e54`,0,-1.7,.2,l,1,1.5,`concrete`),e.box(u,0,1.12,1.1,l,.07,.09,`metal`),e.box(d,0,.06,1.1,l,.07,.05,`light`)}),e.detail(()=>{e.box(`#a7a5a0`,0,-.55,-1.12,l,1.22,.24,`concrete`);for(let t of[.38,.62,.86])e.box(u,0,t,1.1,l,.035,.035,`metal`);for(let t=1.2;t<l-.05;t+=2.4)e.box(u,t-l/2,.56,1.1,.07,1.12,.09,`metal`)},120),!0}function nd(e,t,n=34,r=.1){e.shape(`pole`,`#3b4350`,0,4.25-r/2,.6,.2,8.5+r,.2,0,0,0,`metal`),e.box(`#3b4350`,0,8.35,-.9,.12,.12,3.2,`metal`),e.box(`#2c323d`,0,8.28,-2,.42,.14,1.5,`metal`),e.box(t,0,8.18,-2,.32,.05,1.36,`light`),e.lamp(t,0,7,-7,n,24)}function rd(e,t,n,i){for(let{type:a,x:o,z:s,h:c,rot:l}of n){let n=r[a].heightDelta;if(!Eu.has(a)&&!n)continue;let[u,d]=Tu[l],f=!n;for(let r of[-1,1]){let a=o*12+r*u*7.3,l=s*12+r*d*7.3,p=c*3+Math.max(0,n);td(e,t,a,c*3+n/2,l,r*u,r*d,i,-r*n)&&!f&&gu(e,a,l,6,6,p+7.4,p+9)&&(e.site(a,p,l,Math.atan2(r*u,r*d)),nd(e,i.mast,34,1.7),f=!0)}}}function id(e,t,n,{base:r,inner:i,outer:a,sight:o,colours:s,variant:c=0}){n.forEach(({type:n,x:l,z:u,h:d,rot:f},p)=>{if(!ed[n])return;let[m,h]=ed[n],[g,_]=Tu[f],[v,y]=[-_,g],b=e.roads[p],x=d*3,S=l*12+h*m*g-6*v,C=u*12+h*m*_-6*y,w=(b.minX+b.maxX)/2,T=(b.minZ+b.maxZ)/2,E=b.maxX-b.minX;e.site(0,0,0),e.style=+(S>w)+(C>T?2:0)+4*c,e.box(r,w,b.minY-.52,T,E-.02,1,E-.02,`plaza`),e.style=0;let[D,ee]=[Math.sign(w-S),Math.sign(T-C)];for(let t=0;t<5;t++){let n=(t+.5)/5*du,r=Math.cos(n),o=Math.sin(n);e.lamp(i,S+D*r*(m-6.2),x+.4,C+ee*o*(m-6.2),1+m*.1,8),e.lamp(a,S+D*r*(m+6.2),x+.4,C+ee*o*(m+6.2),3+m*.16,10)}let te=-h*(E/2-8);for(let[n,r]of Tu)for(let i=-E/2+6;i<E/2;i+=12){let a=w+n*(E/2+1.3)+(r?i:0),o=T+r*(E/2+1.3)+(n?i:0);td(e,t,a,x,o,n,r,s)&&gu(e,a,o,6,6,x+7.4,x+9)&&(n===v&&r===y&&Math.abs(i-te*(g+_))<11||Math.round((i+E/2)/12+ +!n)%2&&E>24||nd(e,s.mast))}let ne=5+E/2,re=w+v*ne+te*g,ie=T+y*ne+te*_,ae=v?3:14,oe=v?14:3;E>12&&t.clear(re,ie,ae,oe)&&gu(e,re,ie,ae,oe,x-4,x+14)&&(t.take(re,ie,ae,oe),o(re,x,ie,Math.atan2(-v,-y),p))})}function ad(e,t,n){let{tiles:r}=i(t),a=r.filter(e=>e.type===`checkpoint`);c(t).forEach(({name:t,x:r,y:i,z:o},s)=>{let c=a.find(e=>e.x*12===r&&e.z*12===o&&e.h*3===i);if(!c||!gu(e,r,o,11,11,i+7.3,i+11))return;let[l,u]=Tu[c.rot];e.site(r,i,o,Math.atan2(u,-l)),n(t.toUpperCase(),s)})}function od(e,t,{near:n=52,reach:r=640,tall:i=[58,96],density:a=.5,...o}){let s=e.p.store?.light;for(let c=-15;c<=15;c++)for(let l=-15;l<=15;l++){let u=c*42+21,d=l*42+21,f=Math.hypot(u,d),p=e.random(),m=e.random(),h=20+8*e.random();f>r||p>(f<330?a:a*(s?.4:.62))||vu(e,u,d)<n||!t.clear(u,d,28)||(t.take(u,d,30,30),Cu(e,u,d,h,i[0]+(i[1]-i[0])*m**1.6+Math.max(0,f-300)*.16*m,o))}}function sd(e,t,{walls:n,neon:r,reach:i=340,finish:a=`flats`}){let o=e.p.store?.light,s=e.random;e.site(0,0,0),e.style=0,e.shape(`plane`,`#23232a`,0,-33,0,2600,1,2600,0,0,0,`streets`);for(let c=-8;c<=8;c++)for(let l=-8;l<=8;l++)for(let[u,d]of[[-1,-1],[1,-1],[-1,1],[1,1]]){let f=12.6+s()*1.6,p=12.6+s()*1.6,m=s(),h=s(),g=Math.floor(s()*4),_=(c+.5)*42+u*7.3,v=(l+.5)*42+d*7.3;if(Math.hypot(_,v)>(o?i-60:i)||!t.clear(_,v,f,p))continue;let y=_u(e,_,v,14),b=Math.min(y-(y<1/0?s()*5:0),y<1/0?y:-10+h*26),x=Math.max(9,b- -33);-33+x>y||(e.site(_,-33+x,v,du*Math.floor(m*4)),e.style=g,e.box(n[Math.floor(m*n.length*3.99)%n.length],0,-x/2,0,f,x,p,a),o&&m<.5)||e.detail(()=>Su(e,f,p,{neon:h>.84?r[Math.floor(m*97)%r.length]:null,rich:o?0:m}),120)}}var cd=(e,t,n)=>{let r=Math.imul(e,374761393)+Math.imul(t,668265263)+Math.imul(n,0x55dec49b)|0;return(((r=Math.imul(r^r>>>13,0x4bf19f61))^r>>>16)>>>0)/4294967296},ld=e=>e*e*(3-2*e),ud=(e,t,n)=>e+(t-e)*n;function R(e,t,n){let r=Math.floor(e),i=Math.floor(t),a=Math.floor(n),o=ld(e-r),s=ld(t-i),c=ld(n-a),l=(e,t)=>ud(cd(r,i+e,a+t),cd(r+1,i+e,a+t),o);return ud(ud(l(0,0),l(1,0),s),ud(l(0,1),l(1,1),s),c)*2-1}var dd=5.45,fd=4.55,pd=[[-17,25],[-6,24.6],[-.5,24],[3.2,22.9],[4.6,20.6],[7.4,19.6],[8.3,17.4],[11.2,16.4],[12.2,13.8],[14.4,12.6],[15.4,9.6],[15.9,0]];function md(e,t){let n=e*6-.45,r=Math.round(n*2/2.6),i=[],a=0,o=pd.slice(1).map(([e,t],n)=>Math.hypot(e-pd[n][0],t-pd[n][1])),s=o.reduce((e,t)=>e+t);for(let e=0,t=0;e<=26;e++){let n=s*e/26;for(;t<o.length-1&&n>a+o[t];)a+=o[t++];let r=Math.min(1,(n-a)/o[t]);i.push([ud(pd[t][1],pd[t+1][1],r),ud(pd[t][0],pd[t+1][0],r)])}let c=(e,n,r)=>{let i=R(e*.11,n*.16,r*.11),a=R(e*.37+9,n*.45,r*.37),o=Math.abs(R(r*.16+40,n*.02,e*.1)),s=t?.8*Math.abs(((r/2.1+.8*i)%1+1)%1-.5):.5*R(4,n*.9,7);return 1.5*i+.55*a+s-1.6*Math.max(0,.28-o)},l=(e,t,r)=>{let[a,o]=i[t],s=Math.min(1,a/6),l=n-Math.max(0,o-fd)*.34,u=ud(-l,l,r),d=c(e*a,o,u);return[t===26?0:e*Math.max(o<5.4?6.05:0,Math.min(25.4,a+(o>0?d*s:d*.3))),o>4.8?Math.max(5.2,o+d*.55*(1.2-s)):o,u]},u=[],d=(...e)=>{for(let t of e)u.push(...t)},f=(e,t,n,r)=>{d(e,t,n),d(e,n,r)};for(let e of[-1,1])for(let t=0;t<26;t++)for(let n=0;n<r;n++){let i=l(e,t,n/r),a=l(e,t,(n+1)/r),o=l(e,t+1,(n+1)/r),s=l(e,t+1,n/r);e>0?f(i,s,o,a):f(i,a,o,s)}for(let e of[0,1])for(let t of[-1,1])for(let r=0;r<26;r++)for(let a=0;a<9;a++){let o=(r,a)=>{let[o,s,u]=l(t,r,e),d=e?1:-1,f=s<fd?[t*dd,s]:[t*dd*Math.min(1,i[r][0]/20),fd],p=ud(f[0],o,a),m=ud(f[1],s,a),h=Math.sin(Math.PI*Math.min(1,a*1.15)),g=c(p*1.6,m*1.5,31*d),_=a&&a<1?h*(Math.min(0,1.1*g)-.9-.5*Math.max(0,R(p*.21,Math.floor(m*.42)*3.7,d))):0;return[p,m,d*Math.min(n,ud(n,Math.abs(u),a)+_)]},s=o(r,a/9),u=o(r,(a+1)/9),d=o(r+1,(a+1)/9),p=o(r+1,a/9);t>0==e>0?f(s,u,d,p):f(s,p,d,u)}let p=new N;p.setAttribute(`position`,new A(u,3)),p.setAttribute(`normal`,new A(hd(u,.72),3));let m=new Float32Array(u.length/3);for(let e=0;e<m.length;e++){let[t,n,r]=u.slice(e*3,e*3+3);m[e]=Math.max(.35,Math.min(1,.8+.26*c(Math.abs(t)*1.6,n*1.5,r)))}return p.setAttribute(`shade`,new j(m,1)),p}function hd(e,t=.35){let n=[],r=new Map,i=new E,a=new E,o=new E,s=t=>e[t].toFixed(2)+`,`+e[t+1].toFixed(2)+`,`+e[t+2].toFixed(2);for(let t=0;t<e.length;t+=9){i.fromArray(e,t),a.fromArray(e,t+3).sub(i),o.fromArray(e,t+6).sub(i),n.push(a.clone().cross(o));for(let e=0;e<3;e++){let n=s(t+e*3);r.has(n)||r.set(n,[]),r.get(n).push(t/9)}}let c=n.map(e=>e.clone().normalize()),l=new Float32Array(e.length),u=new E;for(let i=0;i<e.length;i+=3){let e=Math.floor(i/9);u.set(0,0,0);for(let a of r.get(s(i)))c[a].dot(c[e])>t&&u.add(n[a]);u.normalize().toArray(l,i)}return l}var gd=(e,t,n)=>{e.geometries.has(t)||e.geometries.set(t,n())};function _d(e,t,n,r=5){let i=[],a=[],o=(a,o,s)=>{let c=.5-e*a,l=-.5+n*a,u=.5-t*a;for(let e=0;e<40;e++){let t=e/40*Math.PI*2,n=Math.cos(t),a=Math.sin(t),d=(Math.abs(n)**r+Math.abs(a)**r)**(-1/r),f=1-s*(.5+.5*Math.sin(t*7+o*9)*Math.cos(t*4-o*5));i.push(n*d*f*c,o,(l+u)/2+a*d*f*(u-l)/2)}};o(1,.5,0),o(1,.5,0),o(.74,.33,.04),o(.46,.06,.06),o(.18,-.26,.05),o(0,-.5,0);for(let e=1;e<39;e++)a.push(0,e+1,e);for(let e=1;e<5;e++)for(let t=0;t<40;t++){let n=e*40+t,r=e*40+(t+1)%40;a.push(n,r,n+40,r,r+40,n+40)}let s=new N;return s.setAttribute(`position`,new A(i,3)),s.setIndex(a),s.computeVertexNormals(),s}function vd(e){let t=[],n=[];for(let r=0;r<e;r++){let i=r/e*Math.PI*2,a=Math.PI/e*.82;for(let e of[1,-1]){let r=t.length/3;for(let[e,n]of[[.17,-a*.5],[.17,a*.5],[.5,-a],[.5,a]])t.push(Math.cos(i+n)*e,Math.sin(i+n)*e,Math.sign(n)*.035*e*2);e>0?n.push(r,r+2,r+1,r+1,r+2,r+3):n.push(r,r+1,r+2,r+1,r+3,r+2)}}let r=new N;return r.setAttribute(`position`,new A(t,3)),r.setIndex(n),r.computeVertexNormals(),r}function yd(){let e=new hn(1,.5,8,4,Math.PI/2);e.applyMatrix4(new k().makeScale(-1,1,1)).translate(1,0,0);let{array:t}=e.index;for(let e=0;e<t.length;e+=3)[t[e],t[e+1]]=[t[e+1],t[e]];return e}var bd=(e,t,n,r)=>gd(e,t,()=>new _e(n.map(([e,t])=>new xt(e,t)),r));function xd(e,t,n,r,{finish:i=`metal`,flange:a=`#5a5862`}={}){let o=n.map(e=>new E(...e)),s=new k;for(let n=0;n<o.length-1;n++){let c=o[n+1].clone().sub(o[n]),l=c.length(),u=c.divideScalar(l),d=o[n].clone().addScaledVector(u,n?r:0),f=o[n+1].clone().addScaledVector(u,n<o.length-2?-r:0);if(d.distanceTo(f)>.05&&d.distanceTo(o[n])<l&&z(e,t,d.toArray(),f.toArray(),r,i),e.detail(()=>{for(let[t,n]of[[d,1],[f,-1]])z(e,a,t.clone().addScaledVector(u,n*.04).toArray(),t.clone().addScaledVector(u,n*.22).toArray(),r*1.34,`metal`)},150),n===o.length-2)break;let p=o[n+2].clone().sub(o[n+1]).normalize();s.makeBasis(p,u,new E().crossVectors(p,u)),e.item.position.copy(f),e.item.quaternion.setFromRotationMatrix(s),e.item.scale.setScalar(r),e.stamp(`elbow`,t,i)}}function Sd(e){gd(e,`mound`,()=>_d(.12,.07,.4)),gd(e,`heap`,()=>_d(.4,.4,.4,2.2)),gd(e,`wheel`,()=>new hn(.44,.06,5,18)),gd(e,`fan`,()=>vd(16))}function z(e,t,n,r,i,a=`metal`){let o=new E(...n),s=new E(...r).sub(o),c=s.length();e.item.position.copy(o).addScaledVector(s,.5),e.item.scale.set(i,c,i),e.item.quaternion.setFromUnitVectors(new E(0,1,0),s.divideScalar(c)),e.stamp(`pole`,t,a)}function Cd(e,t,n,r,i,a,{posts:o=2,finish:s=`metal`}={}){let c=(n+r)/2,l=Math.abs(r-n);e.box(t,c,i+1.05,a,l,.07,.09,s),e.detail(()=>{e.box(t,c,i+.55,a,l,.045,.05,s),e.box(t,c,i+.14,a,l,.05,.05,s);let u=Math.max(1,Math.round(l/o));for(let o=0;o<=u;o++)e.box(t,n+(r-n)*o/u,i+.53,a,.06,1.06,.06,s)},130)}function wd(e,t,n,r,i=0,a=!1){e.detail(()=>{if(e.shape(`pole`,t,n,i+(a?.3:.45),r,.6,.9,.6,.4,0,a?Math.PI/2:0,`metal`),!a)for(let a of[.3,.6])e.shape(`pole`,t,n,i+a,r,.63,.035,.63,0,0,0,`metal`)},90)}function Td(e,t,n,r=1,i=0,a=.2){e.detail(()=>{e.box(`#8a6a49`,t,i+r*.36,n,r,r*.72,r*.8,`planks`,a),e.box(`#6d5138`,t,i+r*.72,n,r*1.05,r*.06,r*.86,`planks`,a)},90)}function Ed(e,t,n=9.5){let r,i=t.map(([t,r])=>[t,e.ground(t,r)+n,r]);for(let[t,[a,o,s]]of i.entries()){let[c,,l]=i[Math.max(0,t-1)],[u,,d]=i[Math.min(i.length-1,t+1)],f=Math.atan2(u-c,d-l);e.site(a,o-n,s,f),e.shape(`pole`,`#5b4532`,0,n/2-.5,0,.3,n+1.4,.3,0,0,(t%3-1)*.015,`planks`),e.box(`#4f3b2a`,0,n-.62,0,2.5,.15,.13,`planks`),e.detail(()=>{for(let t of[-1,1])e.beam(`#4a4038`,[t*.85,n-.64,.03],[0,n-1.35,.03],.05),e.shape(`pole`,`#5d7a70`,t*1.12,n-.44,0,.11,.22,.11,0,0,0,`glass`);t%4==1&&e.shape(`pole`,`#77756f`,.42,n-1.9,0,.52,.95,.52,0,0,0,`metal`)},150);let p=[-1.12,1.12].map(e=>[a+e*Math.cos(f),o-.32,s-e*Math.sin(f)]);if(t)for(let t of[0,1]){let n=r[t],i=p[t],a=e=>[n[0]+(i[0]-n[0])*e,n[1]+(i[1]-n[1])*e-3.4*e*(1-e),n[2]+(i[2]-n[2])*e];e.site(0,0,0);for(let t=0;t<5;t++)e.beam(`#2c2622`,a(t/5),a((t+1)/5),.035)}r=p}}var ef={ア:`M16 20H84Q78 42 58 52 M50 36Q50 68 28 88`,イ:`M78 14Q56 42 16 56 M52 38V90`,ウ:`M50 8V24 M18 46V24H82Q82 66 40 90`,エ:`M20 22H80 M50 22V80 M12 80H88`,オ:`M14 34H86 M60 12V80Q60 90 44 84 M58 36Q44 62 16 76`,カ:`M15 34H81L75 78Q75 90 52 82 M45 14Q42 66 16 84`,キ:`M20 34L76 26 M14 62L86 52 M44 10L58 92`,ク:`M44 10Q38 32 16 48 M40 26H80Q74 68 30 90`,ケ:`M34 10Q30 34 12 50 M30 32H88 M62 32Q62 70 34 90`,コ:`M20 24H78V82 M18 82H78`,サ:`M12 34H88 M32 12V58 M68 12V44Q68 76 38 90`,シ:`M21 16L42 27 M13 41L34 51 M23 84Q61 82 85 26`,ス:`M20 20H72Q58 64 12 83 M53 52L87 84`,セ:`M12 44L84 32Q80 50 64 60 M36 14V74Q36 84 50 84H84`,ソ:`M22 18L32 42 M80 16Q76 64 34 88`,タ:`M44 10Q38 32 16 48 M40 26H80Q74 68 30 90 M34 46L66 66`,チ:`M74 14Q50 24 22 26 M12 50H88 M50 22V50Q50 76 26 90`,ツ:`M16 22L26 44 M44 16L52 38 M84 18Q78 64 34 88`,テ:`M26 18H74 M12 42H88 M52 42Q52 72 28 90`,ト:`M38 10V90 M38 42L76 62`,ナ:`M12 38H88 M52 10V44Q52 74 26 90`,ニ:`M24 28H76 M12 78H88`,ネ:`M50 8V22 M20 30H78Q62 54 14 72 M50 52V92 M62 56L84 74`,ノ:`M78 14Q68 62 18 88`,ハ:`M36 24Q32 58 12 82 M62 22Q72 56 90 80`,ヒ:`M28 14V70Q28 84 44 84H82 M28 48Q56 44 76 32`,フ:`M16 23H82Q77 71 31 86`,ホ:`M12 32H88 M50 10V80Q50 90 38 84 M28 50Q24 66 12 76 M72 50Q78 66 90 76`,マ:`M14 24H86Q74 48 46 66 M34 50L64 84`,ミ:`M26 16L76 30 M30 42L72 54 M20 70L80 88`,ム:`M48 12Q36 52 18 78L80 70 M62 52L88 88`,メ:`M21 30L79 75 M72 14Q62 62 17 86`,モ:`M20 22H80 M12 48H88 M48 22V74Q48 84 62 84H82`,ヤ:`M12 40L84 28Q78 46 62 56 M32 14L54 92`,ヨ:`M20 20H78V84 M24 52H78 M18 84H78`,ラ:`M22 18H78 M13 42H86Q80 78 39 89`,リ:`M28 14V58 M72 12V48Q72 76 42 90`,ル:`M32 18V44Q32 70 12 84 M58 14V82Q78 70 90 50`,レ:`M28 12V84Q64 72 86 40`,ロ:`M20 24H80V82H20Z`,ワ:`M18 46V22H82Q82 66 40 90`,ン:`M17 21L41 36 M18 84Q66 78 85 23`,ー:`M12 50H88`,ェ:`M29 39H72 M50 40V77 M21 77H80`,ッ:`M26 42L33 58 M46 38L52 54 M76 40Q72 74 40 88`,ャ:`M24 54L76 45Q72 60 60 66 M38 36L54 92`,夜:`M50 4V16 M10 20H90 M34 24Q26 46 10 62 M24 46V92 M60 28Q54 48 38 64 M56 38H82Q74 74 36 92 M50 56L88 92`,市:`M50 6V22 M12 24H88 M24 42V80 M24 42H76V74Q76 82 64 80 M50 24V94`,光:`M50 8V44 M26 16L36 34 M74 16L64 34 M10 44H90 M38 44Q38 76 12 90 M60 44V78Q60 88 72 88H88V76`,酒:`M14 18L24 28 M10 42L22 52 M10 88Q20 76 26 62 M36 18H94 M42 34V90 M42 34H88V90 M42 88H88 M58 18V50Q56 58 46 62 M72 18V52Q72 60 86 60 M42 73H88`,茶:`M12 20H88 M34 10V30 M66 10V30 M50 28Q36 44 12 54 M50 28Q64 44 88 54 M28 60H72 M50 46V92 M34 70L22 84 M66 70L78 84`,食:`M50 6Q34 26 10 38 M50 6Q66 26 90 38 M50 22V34 M30 36H70V62 M30 36V88L52 78 M30 49H70 M30 62H70 M56 64L84 88`,月:`M30 14V58Q30 78 16 90 M30 14H74V84Q74 92 60 88 M30 36H74 M30 58H74`,星:`M30 10H70V40H30Z M30 25H70 M34 46L22 60 M30 56H76 M50 46V87 M28 71H72 M16 87H86`,火:`M50 10V44Q48 72 14 90 M50 44Q56 72 88 90 M24 34L32 54 M78 30L66 52`,東:`M12 22H88 M26 34H74V60H26Z M26 47H74 M50 8V94 M48 62Q34 78 12 86 M52 62Q66 78 90 86`,"♨":`M14 50H86Q82 84 62 86H38Q18 84 14 50 M34 40Q28 30 34 22Q40 14 34 6 M50 40Q44 30 50 22Q56 14 50 6 M66 40Q60 30 66 22Q72 14 66 6 M36 94H64`,"∝":`M12 50Q34 22 62 44L86 26Q78 50 86 74L62 56Q34 78 12 50Z M30 46V48 M48 38Q56 50 48 62`,"☕":`M18 38H72V66Q72 86 54 86H36Q18 86 18 66Z M72 46H84Q92 58 72 68 M36 28Q30 20 36 10 M54 28Q48 20 54 10`,"☻":`M18 86Q8 52 22 14L40 30H60L78 14Q92 52 82 86Q50 98 18 86Z M36 50V56 M64 50V56 M44 68L50 74L56 68 M8 62L26 66 M92 62L74 66`,"☾":`M66 12Q26 14 24 52Q26 88 66 88Q82 88 90 78Q50 80 48 50Q48 24 66 12Z`,"★":`M50 10L61 38L92 40L68 59L77 89L50 72L23 89L32 59L8 40L39 38Z`,"♪":`M40 76V18L80 10V66 M40 34L80 26 M40 76Q40 88 28 88Q16 88 18 78Q20 68 40 72 M80 66Q80 78 68 78Q56 78 58 68Q60 58 80 62`,"♣":`M50 60V34 M50 34Q38 34 38 22Q38 10 50 10Q62 10 62 22Q62 34 50 34Z M16 60H84V86H16Z M32 73H40 M66 73H68`};for(let[e,t]of Object.entries({ガ:`カ`,ギ:`キ`,グ:`ク`,ゲ:`ケ`,ゴ:`コ`,ジ:`シ`,ズ:`ス`,ダ:`タ`,デ:`テ`,ド:`ト`,バ:`ハ`,ビ:`ヒ`,ブ:`フ`,ボ:`ホ`}))ef[e]=ef[t]+` M78 2L84 14 M90 0L96 12`;for(let[e,t]of[[`パ`,`ハ`],[`ピ`,`ヒ`],[`プ`,`フ`],[`ポ`,`ホ`]])ef[e]=ef[t]+` M88 2A7 7 0 1 0 88.1 2`;var tf=(e,t)=>{let n=parseInt(e.slice(1),16);return`rgb(${[n>>16,n>>8&255,n&255].map(e=>Math.round(Math.min(255,e*t))).join()})`},nf=(e,t)=>{let n=parseInt(e.slice(1),16);return`rgba(${n>>16},${n>>8&255},${n&255},${t})`};function rf(e,t,n,r,i,a){let o=[...t],s=o.length,c=i?Math.min(n*.86,r*.94/s):Math.min(r*.8,n*.92/s);o.forEach((t,o)=>{let l=(o-(s-1)/2)*c*(i?1:1.02);e.save(),e.translate(n/2+(i?0:l),r/2+(i?l:0)),i&&t===`ー`&&e.rotate(Math.PI/2),a(t,c),e.restore()})}function af(e,t,n,r,i,a,o=!1){let s=[...t].some(e=>ef[e]);if(!i&&!s){e.font=`900 ${r*.74}px Barlow, 'Arial Narrow', sans-serif`,e.save(),e.translate(n/2,r*.53);let i=e.measureText(t).width;i>n*.92&&e.scale(n*.92/i,1),o?e.strokeText(t,0,0):e.fillText(t,0,0),e.restore()}else rf(e,t,n,r,i,(t,n)=>{if(t!==` `){if(ef[t]){let r=n*.86/100,i=e.lineWidth;e.scale(r,r),e.translate(-50,-50),e.lineWidth=o?i/r:a,e.stroke(new Path2D(ef[t]))}else e.font=`900 ${n*.92}px Barlow, sans-serif`,o?e.strokeText(t,0,n*.04):e.fillText(t,0,n*.04)}})}var of={letters(e,t,n,{text:r,ink:i,vertical:a}){e.strokeStyle=e.fillStyle=i,af(e,r,t,n,a,13)},plate(e,t,n,{text:r,ink:i,paper:a,vertical:o}){e.fillStyle=a,e.fillRect(0,0,t,n);let s=Math.min(t,n)*.07;e.strokeStyle=e.fillStyle=i,e.lineWidth=Math.max(1.5,s*.42),e.strokeRect(s,s,t-2*s,n-2*s),e.translate(s,s),af(e,r,t-2*s,n-2*s,o,9)},box(e,t,n,{text:r,ink:i,paper:a,vertical:o}){let s=o?e.createLinearGradient(0,0,t,0):e.createLinearGradient(0,0,0,n);for(let[e,t]of[[0,.62],[.22,1],[.78,1],[1,.62]])s.addColorStop(e,tf(a,t));e.fillStyle=s,e.fillRect(0,0,t,n);let c=Math.min(t,n)*.055;e.strokeStyle=e.fillStyle=i,e.lineWidth=Math.max(1.5,c*.5),e.strokeRect(c,c,t-2*c,n-2*c),e.translate(c,c),af(e,r,t-2*c,n-2*c,o,13)},tube(e,t,n,{text:r,ink:i,paper:a,vertical:o}){e.fillStyle=tf(a,.16),e.fillRect(0,0,t,n);let s=Math.min(t,n),c=s*.08,l=Math.max(1.6,s*.03),u=()=>{e.beginPath(),e.roundRect(c,c,t-2*c,n-2*c,s*.1),e.stroke(),e.save(),e.translate(c,c),af(e,r,t-2*c,n-2*c,o,0,!0),e.restore()};for(let[t,n]of[[9,nf(i,.07)],[5.5,nf(i,.13)],[3,nf(i,.4)],[1.35,i]])e.lineWidth=l*t,e.strokeStyle=n,u();e.lineWidth=l*.55,e.strokeStyle=`rgba(255,255,255,.75)`,u()},menu(e,t,n,{ink:r,paper:i,seed:a}){e.fillStyle=i,e.fillRect(0,0,t,n),e.fillStyle=r,e.fillRect(0,0,t,n*.16);let o=[`#c4472d`,`#d8912f`,`#6d8a3a`,`#8a4a2c`];for(let r=0;r<7;r++){let i=n*(.24+r*.105);e.fillStyle=`#2c2622`,e.fillRect(t*.08,i,t*(.3+.18*((r*7+a)%5)/5),n*.035),e.fillRect(t*.78,i,t*.14,n*.035),r%3==0&&(e.fillStyle=o[(r+a)%4],e.beginPath(),e.arc(t*.64,i+n*.02,n*.045,0,7),e.fill())}},poster(e,t,n,{ink:r,paper:i,seed:a}){e.fillStyle=i,e.fillRect(0,0,t,n),e.fillStyle=e.strokeStyle=r;let o=a%4;if(o===0){e.beginPath(),e.arc(t/2,n*.42,t*.32,0,7),e.fill(),e.fillStyle=i;for(let r=0;r<5;r++)e.fillRect(0,n*(.42+r*.055),t,n*(.008+r*.005))}else if(o===1)for(let[a,o]of[[.38,r],[.3,i],[.26,r],[.1,i],[.03,r]])e.fillStyle=o,e.beginPath(),e.arc(t*.5,n*.4,t*a,0,7),e.fill();else if(o===2)e.save(),e.translate(t*.12,n*.14),e.scale(t*.0076,t*.0076),e.lineWidth=8,e.stroke(new Path2D(ef[`♨`])),e.restore();else{for(let r=0;r<5;r++)e.fillRect(t*(.1+r*.17),n*(.6-.13*((r*3+a)%4)),t*.12,n*.5);e.beginPath(),e.arc(t*.74,n*.16,t*.09,0,7),e.fill()}e.fillStyle=r,e.fillRect(t*.12,n*.84,t*.76,n*.045),e.fillRect(t*.12,n*.91,t*.46,n*.025)},board(e,t,n,{text:r,ink:i,paper:a}){e.fillStyle=`#07090c`,e.fillRect(0,0,t,n);let o=r.split(`
`),s=n/(o.length+.3);e.textAlign=`left`,o.forEach((n,r)=>{let o=s*(r+.65),c=n.split(`|`);e.font=`700 ${s*.62}px Barlow, sans-serif`,e.fillStyle=r?i:a,e.fillText(c[0],t*.03,o,t*.18),e.fillText(c[1]??``,t*.24,o,t*.52),e.fillText(c[2]??``,t*.84,o,t*.13)}),e.fillStyle=`rgba(0,0,0,.42)`;for(let r=0;r<n;r+=4)e.fillRect(0,r,t,1.4)},clock(e,t,n,{ink:r,paper:i}){e.fillStyle=`#0d1116`,e.fillRect(0,0,t,n),e.translate(t/2,n/2),e.fillStyle=i,e.beginPath(),e.arc(0,0,t*.48,0,7),e.fill(),e.fillStyle=r;for(let n=0;n<12;n++)e.rotate(Math.PI/6),e.fillRect(-t*.014,-t*.44,t*.028,t*(n%3==2?.11:.06));e.save(),e.rotate(.21),e.fillRect(-t*.022,-t*.27,t*.044,t*.32),e.restore(),e.rotate(2.6),e.fillRect(-t*.015,-t*.39,t*.03,t*.46)}};function sf(e,t,n,r){e.save(),e.beginPath(),e.rect(0,0,t,n),e.clip(),e.lineCap=e.lineJoin=`round`,e.textAlign=`center`,e.textBaseline=`middle`,of[r.kind](e,t,n,r),e.restore()}function B(e,t,n,r,i,a,o,s,c,l=0,u=!1,{kind:d=`plate`,power:f=1.35,seed:p=0,tilt:m=0}={}){e.signs??=[];let h=new k().makeRotationFromEuler(new ie(m,l,0,`YXZ`)).setPosition(i,a,o);e.signs.push({text:t,ink:n,paper:r,w:s,h:c,kind:d,power:f,seed:p,vertical:c>s,animated:u,matrix:h.premultiply(e.frame.matrix)})}function cf(e,t,n){let r=0,i=0,a=0;for(let r of e){let e=Math.min(1,t*.5/(Math.max(r.panel.w,r.panel.h)*n));r.w=Math.max(16,Math.round(r.panel.w*n*e)),r.h=Math.max(16,Math.round(r.panel.h*n*e))}for(let n of[...e].sort((e,t)=>t.h-e.h))r+n.w+4>t&&(r=0,i+=a,a=0),Object.assign(n,{x:r+2,y:i+2}),r+=n.w+4,a=Math.max(a,n.h+4);return i+a}function lf(e){if(!e.signs)return;let t=new Map,n=[],r=[],i=[];for(let n of e.signs){let{kind:e,text:r,ink:i,paper:a,w:o,h:s,seed:c}=n;n.key=[e,r,i,a,c,(o/s).toFixed(1)].join(`/`);let l=t.get(n.key);(!l||l.panel.w<o)&&t.set(n.key,{panel:n})}let a=e.p.store?.light?1024:2048,o=e.p.store?.light?40:84,s=cf([...t.values()],a,o);for(;s>a;)s=cf([...t.values()],a,o*=.88);s=Math.max(4,Math.ceil(s/4)*4),[...t.values()].forEach((e,t)=>{e.phase=t});for(let{key:o,w:c,h:l,animated:u,matrix:d,power:f}of e.signs){let e=t.get(o);for(let[t,o]of[[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){let p=new E((t-.5)*c,(o-.5)*l,0).applyMatrix4(d);n.push(p.x,p.y,p.z),r.push((e.x+t*e.w)/a,1-(e.y+(1-o)*e.h)/s),i.push(u?e.phase+t+.22*o:-1,f,t,o)}}let c=new N;c.setAttribute(`position`,new A(n,3)),c.setAttribute(`uv`,new A(r,2)),c.setAttribute(`scan`,new A(i,4)),c.computeVertexNormals();let l;if(typeof document<`u`){let e=document.createElement(`canvas`);e.width=a,e.height=s;let n=e.getContext(`2d`);for(let{panel:e,x:r,y:i,w:a,h:o}of t.values())n.save(),n.translate(r,i),sf(n,a,o,e),n.restore();l=new un(e),l.colorSpace=mt,l.anisotropy=8,l.premultiplyAlpha=!0}let u=e.signs.some(({kind:e})=>e===`letters`),d=new ge({map:l??null,roughness:.42,transparent:u,alphaTest:u?.04:0});d.onBeforeCompile=e=>{e.vertexShader=`attribute vec4 scan; varying vec4 vScan;
`+e.vertexShader.replace(`#include <begin_vertex>`,`#include <begin_vertex>
 vScan = scan;`),e.fragmentShader=`varying vec4 vScan;
`+e.fragmentShader.replace(`#include <map_fragment>`,`
        #ifdef USE_MAP
          vec2 texel = fwidth(vMapUv) * vec2(textureSize(map, 0));
          float tiny = max(texel.x, texel.y);
          diffuseColor *= texture2D(map, vMapUv, .5 * smoothstep(1., 2.5, tiny));
          // Letters painted on a hull have nothing behind them.
          diffuseColor.rgb /= pow(max(diffuseColor.a, .01), 2.2);
        #else
          float tiny = 1.;
        #endif`).replace(`#include <aomap_fragment>`,`#include <aomap_fragment>
 reflectedLight.directSpecular *= .15;`).replace(`#include <emissivemap_fragment>`,`
        float backlight = vScan.y * mix(1., .12, climate.w);
        if (vScan.x >= 0.) backlight *= .8 + 1.1 * smoothstep(.73, .94, fract(vScan.x * .43 - climate.z * .28));
        // A board fades into its dark housing over the last two pixels, so a bright
        // edge glides across the screen instead of jumping.
        vec2 rim = min(vScan.zw, 1. - vScan.zw) / max(fwidth(vScan.zw), vec2(1e-5));
        // Squared, because the tone curve lifts the dim half of the ramp.
        float edge = clamp(.4 * min(rim.x, rim.y), 0., 1.);
        diffuseColor.rgb *= edge * edge;
        backlight *= mix(1., .55, smoothstep(1.2, 4., tiny));
        totalEmissiveRadiance += diffuseColor.rgb * backlight;
        diffuseColor.rgb *= .8;`)},d.addEventListener(`dispose`,()=>l?.dispose());let f=new F(c,d);f.name=`Signs`,f.userData.ownsMat=f.userData.ownsGeo=!0,e.group.add(f)}var uf=`#efdcb8`,df=`#f6ead2`,ff=`#b8352a`,pf=`#3f9b8e`,mf=`#1d655e`,hf=`#8e4a35`,gf=`#8b9093`,_f=`#2d2f33`,vf=`#7a4630`,yf=`#ffce63`,bf=Math.PI/2;function xf(e,t,n,r,i=18){let[a,o,s=0,c=0]=r,l=n-o/2-2.6;e.shape(`mound`,`#ffffff`,0,-i/2,(o/2+2.6-l)/2,t,i,o/2+2.6+l),e.box(`#b8a58c`,s,-.1,c,a,.34,o,`concrete`),e.box(`#8f8272`,s,-.02,c+o/2-.1,a,.3,.24,`concrete`)}function Sf(e,t,n){for(let[r,i,a=1]of n)e.box(`#9a9c98`,r,t+.55*a,i,1.7*a,1.1*a,1.3*a,`metal`),e.detail(()=>{e.shape(`pole`,`#3a3c3e`,r,t+1.13*a,i,+a,.08,+a,0,0,0,`metal`);for(let n of[-1,1])e.box(`#4b4d4e`,r+n*.6*a,t+.06,i,.1,.2,1.2*a);for(let n=0;n<4;n++)e.box(`#5f625f`,r,t+(.28+n*.2)*a,i+.66*a,1.4*a,.06,.03)},130)}function Cf(e,t,n){e.box(`#e9e2d2`,t,.98,n,.92,1.56,.62,`metal`),e.box(ff,t,.46,n,.96,.56,.66,`metal`),e.box(ff,t,1.86,n,1,.24,.7,`metal`),e.shape(`pole`,`#ffeec4`,t,2.26,n,.56,.26,.56,0,bf,0,`light`),e.detail(()=>{for(let r of[-1,1])e.box(`#1c2a30`,t,1.42,n+r*.315,.66,.42,.03,`tinted`),e.box(`#d9b54a`,t,1.04,n+r*.32,.66,.16,.03),e.box(_f,t+r*.49,1.1,n,.08,.34,.16,`metal`),z(e,`#1c1b1b`,[t+r*.52,1,n],[t+r*.74,.42,n+.1],.05,`matte`),z(e,`#1c1b1b`,[t+r*.74,.42,n+.1],[t+r*.56,1.62,n+.16],.05,`matte`)},95)}function wf(e){e.site(-217,1.9,-153,-bf),xf(e,72,46,[38.5,23]),e.box(uf,0,2.1,-7.6,25,4.2,8.2),e.box(hf,0,.4,-7.55,25.15,.82,8.34,`brick`),e.box(`#38535a`,-4.6,0,-3.4,15.7,7.2,.3,`office`),e.box(uf,-4.6,5,-3.4,15.9,2.9,.36);for(let t of[-12.5,3.35])e.box(df,t,1.9,-3.32,.34,3.7,.4);e.box(hf,-4.6,.22,-3.34,15.8,.44,.46,`brick`),e.box(`#c9c2ae`,8.2,1.72,-3.42,5.9,3.4,.18,`container`),e.box(ff,8.2,2.5,-3.36,5.92,.34,.18,`container`),e.box(df,8.2,3.52,-3.38,6.5,.28,.34);for(let t of[5.05,11.35])e.box(df,t,1.74,-3.38,.28,3.5,.34);e.box(`#b9ad97`,0,4.32,-7.5,25.9,.22,9.1,`concrete`),e.box(ff,0,5.05,-3.18,25.6,1.42,.4),e.box(df,0,5.84,-3.14,25.8,.18,.56,`metal`),e.box(df,0,4.28,-3.14,25.8,.14,.56,`metal`);for(let t of[-12.72,12.72])e.box(ff,t,4.85,-7.5,.3,1,8.7);e.box(ff,0,4.85,-11.7,25.6,1,.3),B(e,`COPPER GAS`,`#fff2d0`,`#b8352a`,-4.8,5.06,-2.96,9.8,1.24),B(e,`WERKSTATT`,`#fff2d0`,`#b8352a`,8.2,5.06,-2.96,5.6,.94),B(e,`KALTE GETRÄNKE`,`#1f3d45`,`#f0d9a4`,-12.92,2.6,-7.4,5.6,1.3,-bf),Sf(e,4.45,[[-7,-8.4,1.25],[2,-9.2,1],[8.6,-8]]);for(let t of[-3.2,5.2])e.shape(`pole`,gf,t,5,-10.4,.22,1.5,.22,0,0,0,`metal`);z(e,_f,[11.8,4.4,-11],[11.8,8.9,-11],.07),e.detail(()=>{for(let t=0;t<4;t++)e.box(_f,11.8,7.2+t*.42,-11,1.5-t*.24,.04,.04,`metal`)},140),e.box(`#efe6d2`,0,5.72,4.7,26,.34,11.4,`matte`),e.box(ff,0,6.12,4.7,26.6,.66,12),e.box(yf,0,5.8,4.7,26.72,.1,12.12,`light`),e.box(`#d7cbb4`,0,6.48,4.7,26.2,.1,11.6,`concrete`);for(let t of[-8.6,0,8.6])for(let n of[1.8,7.6])e.box(`#fff0c8`,t,5.53,n,1.7,.06,.62,`light`);for(let t of[-6.6,6.6]){e.box(`#b8ae9c`,t,.14,4.6,1.9,.28,8.4,`concrete`),e.box(`#d8a638`,t,.15,4.6,1.96,.12,8.46);for(let n of[-1,1])e.beam(df,[t,.2,4.6+n*.5],[t+n*1.9,5.6,4.6+n*.5],.3,.34,`metal`),e.shape(`pole`,`#e0b23c`,t,.72,4.6+n*3.8,.2,.95,.2,0,0,0,`metal`),Cf(e,t,4.6+n*2.2)}e.detail(()=>{e.box(`#dfe6e6`,1.6,.95,-2.7,1.5,1.8,.8,`metal`),e.box(`#2f6f9a`,1.6,1.5,-2.28,1.3,.5,.04),e.box(ff,2.9,.98,-2.75,.86,1.86,.74,`metal`),e.box(`#fbe3b2`,2.82,1.22,-2.37,.5,.95,.04,`light`);for(let[t,n]of[[12,4],[12.75,3],[12.4,2]])for(let r=0;r<n;r++)e.shape(`wheel`,`#201f1f`,t,.13+r*.23,-2.4+(t===12.4?.62:0),.72,.72,1.9,0,bf,0);e.box(`#4d5a45`,-15.2,.75,-8.5,2.3,1.4,1.3,`container`),e.box(`#3e4a38`,-15.2,1.5,-8.5,2.4,.1,1.4,`metal`)},120);for(let[t,n]of[[14.4,-3],[15.1,-3.4],[14.6,-4.1]])wd(e,t<14.5?`#3d6f7a`:vf,t,n);wd(e,ff,15.6,-5.4,0,!0),Td(e,14.8,-6.8,1.1),Td(e,-14.3,-6.1,.9,0,.5);for(let t of[3.4,7.8])e.box(df,-16.6,5.1,t,.34,10.4,.34,`metal`);e.box(ff,-16.6,9,5.6,.8,3.5,6.6,`metal`),e.box(`#25343a`,-16.6,6.35,5.6,.6,1.25,5,`metal`);for(let t of[-1,1]){let n=t*bf;B(e,`COPPER`,`#fff2cf`,`#b8352a`,-16.6+t*.42,9.75,5.6,6.2,1.5,n),B(e,`GAS 24 H`,`#ffce63`,`#8d241c`,-16.6+t*.42,8.1,5.6,6.2,1.5,n),B(e,`OFFEN`,`#ffd980`,`#25343a`,-16.6+t*.32,6.35,5.6,4.7,1.05,n)}for(let t of[7.2,10.8])e.box(yf,-16.6,t,5.6,.9,.1,6.7,`light`);z(e,yf,[-16.6,10.9,2.3],[-16.6,13.2,6.4],.16,`light`),z(e,yf,[-16.6,13.2,6.4],[-16.6,10.9,8.9],.16,`light`)}function Tf(e){e.site(-268,2.72,-108,bf),xf(e,104,50,[57,24.5]);let t=6.15,n=8*t/2;e.box(`#e5c39a`,0,3.1,-6.2,n*2,6,10.6,`windows`),e.box(hf,0,.32,-6.1,49.36,.66,10.7,`brick`),e.box(`#d8b48a`,0,6.4,-6.2,49.300000000000004,.7,10.7),e.box(`#cdbfa4`,0,6.92,-4.9,51.800000000000004,.34,15.2,`concrete`),e.box(pf,0,6.98,2.78,52,.62,.22,`metal`);for(let t of[-1,1])e.box(pf,t*25.96,6.98,-4.9,.22,.62,15.4,`metal`);e.box(yf,0,6.62,2.72,51.800000000000004,.07,.12,`light`),e.box(`#c6b596`,0,3.12,1,n*2,.24,3.6,`concrete`),e.box(pf,0,3.1,2.86,49.300000000000004,.34,.12,`metal`),Cd(e,df,-24.6,n,3.24,2.74,{posts:1.03});for(let n=0;n<=8;n++)e.box(df,-24.6+n*t,3.4,2.66,.17,6.8,.17,`metal`);for(let n=0;n<8;n++)for(let r of[.02,3.24]){let i=-24.6+(n+.5)*t;e.box(mf,i,r+1.1,-.86,1.62,2.24,.12,`planks`),e.box(df,i,r+1.14,-.9,1.86,2.4,.1),e.box(`#ffd9a0`,i+1.15,r+2,-.8,.16,.3,.14,`light`),e.detail(()=>{e.box(yf,i-.62,r+1.08,-.78,.07,.07,.08,`metal`),e.box(`#e8dcc0`,i,r+1.72,-.79,.34,.2,.03),e.box(`#a9aaa5`,i+2.2,r+.42,-.7,.92,.46,.42,`metal`),e.box(`#4d4f4f`,i+2.2,r+.42,-.48,.78,.34,.03)},120)}e.box(`#b7835f`,27.1,4.3,-8.4,3.4,8.8,5.2,`stone`),e.box(`#8f8674`,27.1,8.8,-8.4,3.8,.3,5.6,`concrete`);for(let t of[25.1,26.5])e.beam(pf,[t,3.1,1.6],[t,.1,6.6],.14,.34,`metal`);for(let t=0;t<10;t++)e.box(`#a99c86`,25.8,.2+t*.3,6.4-t*.5,1.5,.07,.42,`concrete`);e.box(`#c6b596`,25.8,3.12,.5,2.5,.24,2.6,`concrete`),Sf(e,7.1,[[-18,-8,1.2],[-8,-9,1.1],[3,-8,1.2],[14,-9,1.1]]),e.shape(`pole`,`#8c6a48`,-21,8.7,-8,2.6,2.7,2.6,0,0,0,`planks`),e.shape(`cone`,`#5e4632`,-21,10.5,-8,3,1,3,0,0,0,`planks`);for(let n=0;n<=16;n++)e.detail(()=>e.box(`#e8dfca`,-24.6+n*t/2,.08,6.6,.11,.02,4.6),150);for(let n=0;n<16;n++)e.detail(()=>e.box(`#aaa08e`,-24.6+(n+.5)*t/2,.17,4.35,1.7,.16,.2,`concrete`),120);e.detail(()=>{e.box(ff,23.8,.98,-.62,.9,1.86,.74,`metal`),e.box(`#fbe3b2`,23.76,1.2,-.24,.52,.96,.04,`light`),e.box(`#dfe6e6`,22.700000000000003,.8,-.62,1.1,1.5,.8,`metal`)},120);let r=9.4;for(let t of[-3.6,2.6])e.box(`#c56140`,28,6.2,r+t,.5,12.8,.5,`metal`);e.box(mf,28,9.7,r,.9,3.3,9.6,`metal`),e.box(`#a03a30`,28,6.95,9.8,.7,1.6,7.2,`metal`),e.box(`#e7c37e`,28,5.55,10.3,.6,.9,5,`metal`);for(let t of[-1,1])B(e,`MOTEL`,`#ffdf8c`,`#1d655e`,28+t*.47,9.7,r,9.2,2.9,t*bf),B(e,`ZIMMER FREI`,`#ffd8a3`,`#a03a30`,28+t*.37,6.95,9.8,6.9,1.36,t*bf),B(e,`POOL  TV`,`#5c2f22`,`#e7c37e`,28+t*.32,5.55,10.3,4.7,.72,t*bf);for(let t of[8,11.4])e.box(yf,28,t,r,1,.1,9.7,`light`);for(let t=0;t<8;t++){let n=t*Math.PI/8;e.shape(`box`,t%2?`#ffe8b0`:`#ff8a5c`,28,13.4,7,.1,t%2?2.2:3.3,.14,0,n,0,`light`)}z(e,df,[28,11.4,7],[28,13.4,7],.16)}var Ef=`#7d5f45`,ep=`#6a5140`,tp=`#97795a`,np=`#7f4227`,rp=`#94694e`,ip=`#4a4442`,ap=`#ffcf8a`,op=Math.PI/2,sp=(e,t,n,r=.36,i=Ef)=>e.beam(i,t,n,r,r,`planks`);function cp(e,t,n,r,i,a,o,s,{lean:c=.5,post:l=.42}={}){let u=(e,l,u)=>{let d=1-(1-c)*u/s;return[t+e*r/2*d,a+(o-a)*u/s,n+l*i/2*d]};for(let t of[-1,1])for(let n of[-1,1])sp(e,u(t,n,0),u(t,n,s),l);for(let t=0;t<s;t++)for(let n of[-1,1])sp(e,u(-1,n,t+1),u(1,n,t+1),l*.8,ep),sp(e,u(n,-1,t+1),u(n,1,t+1),l*.8,ep),sp(e,u(-1,n,t),u(1,n,t+1),l*.5,tp),sp(e,u(1,n,t),u(-1,n,t+1),l*.5,tp),sp(e,u(n,-1,t),u(n,1,t+1),l*.5,tp)}function lp(e,t,n,r,i){e.shape(`wheel`,ip,t,n,r,i,i,i*1.1,0,0,0,`metal`);for(let a=0;a<4;a++)e.shape(`box`,`#5d4a40`,t,n,r,i*.84,.11,.09,0,0,a*Math.PI/4,`metal`);e.shape(`pole`,`#2f2b2a`,t,n,r,.5,1.3,.5,0,op,0,`metal`)}function up(e,t,n,r,i,a,o,{color:s=rp,rise:c=1.7,foot:l=1,doors:u=1}={}){e.box(s,t,n+a/2,r,i,a,o,`container`),e.box(`#8b6a54`,t,n+l/2-.2,r,i+.3,l+.4,o+.3,`stone`);let d=Math.atan2(c,o/2),f=Math.hypot(c,o/2)+.55;for(let s of[-1,1])e.shape(`box`,`#6e4a38`,t,n+a+c/2-.06,r+s*(o/4+.16),i+1.1,.13,f,0,s*d,0,`container`);e.box(`#573a2d`,t,n+a+c+.04,r,i+1.1,.14,.5,`metal`);for(let l=0;l<4;l++){let u=o*(1-(l+.5)/4);for(let o of[-1,1])e.box(s,t+o*(i/2-.06),n+a+c*(l+.5)/4,r,.12,c/4+.02,u,`container`)}for(let s of[-1,1])for(let c of[-1,1])e.box(ep,t+s*i/2,n+a/2,r+c*o/2,.26,a,.26,`planks`);e.box(ep,t,n+a,r+o/2+.02,i+.2,.26,.2,`planks`);for(let a=0;a<u;a++){let s=t+(a-(u-1)/2)*i/u;e.box(`#4e3a2d`,s,n+1.6,r+o/2+.06,2.5,3.2,.12,`planks`),e.beam(tp,[s-1.1,n+.2,r+o/2+.15],[s+1.1,n+3,r+o/2+.15],.2,.07,`planks`),e.box(ap,s,n+3.75,r+o/2+.34,.3,.22,.3,`light`),e.box(ip,s,n+3.92,r+o/2+.3,.56,.07,.56,`metal`)}e.detail(()=>{for(let s=0;s<Math.floor(i/3.4);s++){let c=t-i/2+1.7+s*3.4;a>4.4&&(e.box(`#d3b26c`,c,n+a-.95,r+o/2+.02,1.3,.86,.07,`light`),e.box(ep,c,n+a-.95,r+o/2+.06,.09,.9,.07),e.box(ep,c,n+a-.5,r+o/2+.06,1.44,.09,.09))}},170)}function dp(e,t,n,r,i){for(let a of[-1,1])e.box(`#6b5448`,(t+n)/2,r+.19,i+a*.42,n-t,.14,.08,`metal`);e.detail(()=>{for(let a=t+.3;a<n;a+=.85)e.box(ep,a,r+.07,i,.22,.13,1.45,`planks`)},110)}function fp(e,t,n,r,i){e.box(np,t,n+.95,r,1.9,.86,1.12,`metal`),e.box(ip,t,n+1.38,r,2,.08,1.22,`metal`),e.box(`#33302f`,t,n+.46,r,1.7,.14,.8,`metal`);for(let i of[-1,1]){for(let a of[-1,1])e.shape(`pole`,`#2b2928`,t+i*.56,n+.42,r+a*.46,.44,.09,.44,0,op,0,`metal`);e.box(ip,t+i*.5,n+.95,r,.09,.9,1.2,`metal`)}if(i)for(let i=0;i<3;i++)e.shape(`block0`,`#e8c9a0`,t-.5+i*.5,n+1.42,r+(i%2-.5)*.3,.8,.55,.75,i)}function pp(e){e.site(-6,0,-39),e.shape(`mound`,`#ffffff`,3,-8.6,-4,76,17.2,46),cp(e,0,-2,9.4,8.2,0,22,4,{lean:.5}),e.box(ep,0,22.2,-2,6.6,.3,6.4,`planks`);for(let t of[-1,1]){sp(e,[2.2,21.6,-2+t*2.1],[14.2,0,-2+t*4.6],.46),sp(e,[6.2,14.4,-2-t*2.9],[10.2,7.2,-2+t*3.8],.24,tp),lp(e,.4,24.3,-2+t*1.25,3.7);for(let n of[-1.7,2.5])sp(e,[n,22.2,-2+t*2.4],[n*.7,25.6,-2+t*1.9],.28);z(e,`#2b2726`,[1.9,25.2,-2+t*1.25],[20.2,3.4,-2+t*.8],.07)}sp(e,[10.2,7.2,-5.9],[10.2,7.2,1.9],.3,ep),e.shape(`box`,`#6e4a38`,-1,27,-2,4.6,.12,6.4,0,0,.3,`container`),e.shape(`box`,`#6e4a38`,2.5,27,-2,3.4,.12,6.4,0,0,-.42,`container`);for(let t of[5.6,11.1,16.5])e.detail(()=>e.box(ap,3.6-t*.05,t-.5,1.6-t*.04,.26,.26,.26,`light`),235);e.lamp(`#ffb866`,0,9,3,22,24),e.box(np,0,2,-2,2.6,3.4,2.4,`metal`);for(let t of[-.9,-.3,.3,.9])e.box(`#2c2623`,t,1.9,-.76,.12,2.8,.06,`metal`);up(e,24,0,-2,11,4.8,8.2,{rise:2.1,doors:2}),e.shape(`pole`,np,27.4,9.4,-4,.8,6.6,.8,0,0,0,`metal`),e.shape(`pole`,ip,27.4,12.8,-4,1.1,.3,1.1,0,0,0,`metal`),cp(e,-14,5.5,6.4,6.4,0,4.6,1,{lean:1,post:.46}),e.box(Ef,-14,7.2,5.5,7,5,7,`planks`);for(let t of[-17.4,-14,-10.6])for(let n of[1.94,9.06])e.box(ep,t,7.2,n,.34,5.4,.22,`planks`);e.shape(`box`,`#6e4a38`,-14,10.5,5.5,8,.14,8.4,0,0,.1,`container`),e.shape(`box`,ip,-14,4,9.4,1.8,.16,3.4,0,.62,0,`metal`);for(let t of[-.85,.85])e.shape(`box`,ip,-14+t,4.24,9.4,.1,.6,3.4,0,.62,0,`metal`);sp(e,[-4.2,12.2,-1],[-10.8,9.6,3.6],.5,ep),sp(e,[-4.2,12.2,-3],[-10.8,9.6,1.6],.5,ep),dp(e,-23,32,.02,11);for(let[t,n]of[[-14.2,!0],[-11.6,!0],[6.5,!1],[13,!0]])fp(e,t,.02,11,n);e.box(ep,-23.2,.7,11,.4,1.3,1.8,`planks`);for(let t of[-1,1])e.beam(ep,[31,-.1,11+t*.7],[52,-.1,11+t*.7],.4,.5,`planks`);dp(e,32,52,.02,11);for(let t of[36,43.5])cp(e,t,11,2.2,5.4,-16,-.35,3,{lean:.55,post:.36});for(let[t,[n,r]]of[[-2,7.2],[-7,8],[-11.4,8.4]].entries()){let i=55.5+1.2*t,a=9-9.4*t,o=14.5-1.6*t,s=n+r;up(e,i,n-6,a,o,r+6,9.2,{color:[`#b08c70`,`#a9714f`,`#9c8272`][t],rise:2.2,foot:2,doors:0});for(let n of[-1,1])for(let r=0;r<4;r++){let c=a-3.3+r*2.2,l=(r*5+t+n)%4==0;e.box(`#5d4435`,i+n*(o/2+.02),s-1.7,c,.14,1.7,1.7,`planks`),e.box(l?`#a9704c`:`#5b6c70`,i+n*(o/2+.06),s-1.7,c,.12,1.4,1.4,l?`metal`:`glass`),l||e.detail(()=>{e.box(`#4b382c`,i+n*(o/2+.12),s-1.7,c,.06,1.4,.07),e.box(`#4b382c`,i+n*(o/2+.12),s-1.7,c,.06,.07,1.4)},150)}for(let t of[-3.4,1.8])e.shape(`pole`,`#8d8078`,i+t,s+2.4,a,.7,1.5,.7,0,0,0,`metal`),e.shape(`cone`,`#6e4a38`,i+t,s+3.35,a,1.2,.5,1.2,0,0,0,`metal`);e.box(ep,i-o/2-.5,n+1,a+1.4,.9,.16,3.4,`planks`),e.box(`#4a372b`,i-o/2-.05,n+2.2,a+1.4,.14,2.3,1.3,`planks`),e.box(ap,i-o/2-.3,n+3.7,a+1.4,.22,.26,.26,`light`)}e.shape(`pole`,np,60,6.4,-9,1.1,21,1.1,0,0,0,`metal`);for(let t of[2,9,15.6])e.shape(`pole`,`#573325`,60,t,-9,1.2,.3,1.2,0,0,0,`metal`);z(e,np,[48,.5,4],[49,-6.4,-11],.7),cp(e,27.6,-13.4,4.6,4.6,0,6.6,2,{lean:.86}),e.shape(`pole`,`#8d6d4e`,27.6,8.5,-13.4,4.7,3.8,4.7,0,0,0,`planks`);for(let t of[7.2,8.6,9.9])e.shape(`pole`,ip,27.6,t,-13.4,4.78,.1,4.78,0,0,0,`metal`);e.shape(`cone`,`#5f4836`,27.6,11.1,-13.4,5.4,1.4,5.4,0,0,0,`planks`),e.shape(`heap`,`#e8c39b`,12,-9.5,-33,46,12,30,.3),e.shape(`heap`,`#d8a887`,-14,-11,-28,22,8,20,1);for(let t=0;t<46;t++){let t=-22+52*e.random(),n=e.random()<.5?-8-12*e.random():13.4+3*e.random(),r=.3+1.1*e.random()**2;e.detail(()=>e.shape(`block0`,`#f3d9bb`,t,r*.3,n,r*1.7,r,r*1.3,e.random()*6),110)}for(let[t,n]of[[17.4,5.4],[18.1,6.1],[17.2,6.4]])wd(e,t>18?`#365a61`:np,t,n);Td(e,20.4,6.2,1.2),Td(e,21.8,5.6,.9,0,.8),e.detail(()=>{for(let t=0;t<7;t++)e.box(t%2?tp:Ef,-5.5,.16+Math.floor(t/3)*.26,13+t%3*.4,5,.24,.3,`planks`,.03*t)},120);for(let t of[-4.4,4.4])e.box(Ef,t,2.4,15.2,.46,5.4,.46,`planks`);e.box(ep,0,5.2,15.2,11,.42,.42,`planks`),e.box(`#5b3427`,0,4.1,15.2,7.8,1.5,.2,`planks`),B(e,`ALTE MINE 08`,`#f3cf97`,`#5b3427`,0,4.1,15.32,7.6,1.36);for(let t of[-4.4,4.4])e.box(ap,t,4.9,15.5,.3,.3,.22,`light`)}function mp(e,t,n,r,i){let a=e.ground(t,n)-.2;e.site(t,a,n,i);let o=(e,t,n)=>[e*(1.5-1.25*n),r*n,t*(1.5-1.25*n)];for(let t of[-1,1])for(let n of[-1,1])e.beam(`#8d8f8c`,o(t,n,0),o(t,n,1),.1,.1,`metal`);for(let t=0;t<4;t++)for(let n of[-1,1]){let r=t/4,i=(t+1)/4;e.beam(`#7b7d7a`,o(-1,n,i),o(1,n,i),.07,.07,`metal`),e.beam(`#7b7d7a`,o(n,-1,i),o(n,1,i),.07,.07,`metal`),e.beam(`#7b7d7a`,o(-n,n,r),o(n,n,i),.05,.05,`metal`),e.beam(`#7b7d7a`,o(n,n,r),o(n,-n,i),.05,.05,`metal`)}e.box(`#6f7270`,0,r+.3,0,.34,.5,1.1,`metal`),e.box(`#6f7270`,0,r+.35,-1.7,.08,.08,2.6,`metal`),e.box(`#b8432f`,0,r+.5,-3.1,.05,1.2,1.5,`metal`),e.shape(`pole`,`#8f6f52`,2.7,.75,.6,2.6,1.3,2.6,0,0,0,`planks`),e.moving((e,t)=>{e.position.set(0,r+.35,.72),e.rotation.z=-.9*t-.4*Math.sin(t*.31)},()=>{e.shape(`fan`,`#a9aeac`,0,0,0,4,4,4,0,0,0,`metal`),e.shape(`wheel`,`#868a88`,0,0,0,3.1,3.1,.5,0,0,0,`metal`)})}var hp=8,gp={palm:{crown:[2.1,0,.3,.15],tint:[.91,.91,1.03],lean:[.78,.76,.99]},fir:{crown:[2.1,0,.9,.25],tint:[.91,.92,.96],lean:[.74,.69,.77]},bush:{crown:[2.1,0,.2,.15],tint:[.92,.97,1.03],lean:[.73,.76,.72]},quiver:{crown:[2.1,0,.2,.15],tint:[.69,.77,.9],lean:[.6,.64,.73]}},_p={crown:[2.1,.5,.1,.65],tint:[1,1,1],lean:[1,1,1]},vp=`
  attribute vec4 place, look;   // position + height, variant + yaw + brightness + warmth
  varying vec2 vLeafA, vLeafB;
  varying vec4 vLeaf;           // blend of both views, leaf or bark, fade, warmth
  varying vec3 vShade;
  uniform vec2 frameAt[32];
  uniform vec4 frameSize[4];
  uniform vec4 range;           // near model until, blend width, wind, last distance
  uniform vec4 crown;           // normal of a card: to its sides, with its height, up, to the eye
  uniform vec3 cardTint;
  vec2 swayOf(vec3 at, float up) {
    float t = climate.z, phase = at.x * .13 + at.z * .11;
    return vec2(sin(t * 1.35 + phase) + .4 * sin(t * 3.1 + phase * 2.3), .6 * cos(t * 1.1 + phase * 1.4)) *
      range.z * place.w * up * up;
  }`,yp=`
  #ifdef SUN_VIEW
    vec3 toEye = sunRay.xyz;
  #else
    vec3 toEye = cameraPosition - place.xyz;
  #endif
  float away = length(toEye.xz), top = place.w;
  vec2 dir = toEye.xz / max(away, .001);
  int kind = int(look.x);
  vec4 size = frameSize[kind];
  float turn = fract((atan(dir.x, dir.y) - look.y) / 6.2831853) * ${hp}.;
  int first = int(floor(turn));
  vec2 corner = vec2(position.x + .5, 1. - position.y) * size.zw;
  vLeafA = frameAt[kind * ${hp} + first % ${hp}] + corner;
  vLeafB = frameAt[kind * ${hp} + (first + 1) % ${hp}] + corner;
  float distance3 = length(toEye), fade = 1.;
  #ifndef SUN_VIEW
    // The mirror pass has no near models, so there the cards stay complete.
    // They are complete halfway through the blend. Only then the card goes, so
    // no plant is ever seen through.
    if (present.x > .5) fade = smoothstep(range.x - range.y, range.x - range.y * .5, distance3);
    fade *= 1. - smoothstep(range.w * .93, range.w, distance3);
  #endif
  vLeaf = vec4(smoothstep(.25, .75, fract(turn)), 1., fade, look.w);
  vec3 side = vec3(dir.y, 0., -dir.x);
  vShade = look.z * cardTint;
  objectNormal = normalize(side * position.x * crown.x + vec3(0., position.y * crown.y + crown.z, 0.) + vec3(dir.x, 0., dir.y) * crown.w);
  vec3 leafAt = place.xyz + side * position.x * 2. * size.x / size.y * top + vec3(0., position.y * top, 0.);
  leafAt.xz += swayOf(place.xyz, position.y);
  if (fade <= .0) leafAt = vec3(0., -1e5, 0.);
`,bp=`
  float yawSin = sin(look.y), yawCos = cos(look.y);
  mat3 turnTree = mat3(yawCos, 0., -yawSin, 0., 1., 0., yawSin, 0., yawCos);
  float grow = place.w / partHeight;
  objectNormal = turnTree * normal;
  vec3 leafAt = place.xyz + turnTree * (position * grow);
  float up = position.y / partHeight;
  leafAt.xz += swayOf(place.xyz, up);
  leafAt += leaf * objectNormal * .012 * place.w * sin(climate.z * 4.2 + position.x * 5. + position.z * 7.) * up * step(.001, range.z);
  vLeafA = vLeafB = uv;
  vLeaf = vec4(0., leaf, 1. - smoothstep(range.x - range.y * .5, range.x, length(cameraPosition - place.xyz)), look.w);
  vShade = vec3(look.z);
  if (present.x < .5) leafAt = vec3(0., -1e5, 0.);
`,xp=`
  uniform sampler2D leaves;
  varying vec2 vLeafA, vLeafB;
  varying vec4 vLeaf;
  varying vec3 vShade;
  vec4 foliage() {
    vec4 a = texture2D(leaves, vLeafA);
    if (vLeaf.x > .004) a = mix(a, texture2D(leaves, vLeafB), vLeaf.x);
    // Small mip levels average thin twigs away. Give that coverage back.
    vec2 texels = vLeafA * vec2(textureSize(leaves, 0));
    float level = .5 * log2(max(dot(dFdx(texels), dFdx(texels)), dot(dFdy(texels), dFdy(texels))));
    a.a *= 1. + max(0., level) * .28;
    return a;
  }`;function Sp(e,t,n){let r=new Te({side:2,alphaTest:.42});return r.alphaToCoverage=!0,r.forceSinglePass=!0,r.defines={[t?`FAR_VIEW`:`NEAR_VIEW`]:1,BEAM_SHARE:.16},n&&(r.defines.LEAN=1),r.customProgramCacheKey=()=>`flora`+t+!!n,r.onBeforeCompile=n=>{Object.assign(n.uniforms,e),n.vertexShader=n.vertexShader.replace(`#include <common>`,`#include <common>
`+vp+(t?``:`
attribute float leaf; uniform float partHeight;`)).replace(`#include <beginnormal_vertex>`,`vec3 objectNormal;
`+(t?yp:bp)).replace(`#include <begin_vertex>`,`vec3 transformed = leafAt;`),n.fragmentShader=n.fragmentShader.replace(`#include <common>`,`#include <common>
`+xp).replace(`#include <map_fragment>`,`
        vec4 leafColour = foliage();
        // Dither the short overlap between near model and card.
        float grid = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
        if (vLeaf.z < .999 && grid > vLeaf.z) discard;
        leafColour.rgb = leafColour.rgb * 1.25 + vec3(.010, .016, .006);
        diffuseColor = vec4(leafColour.rgb * vShade * mix(vec3(1.), vec3(1.32, 1.02, .55), vLeaf.w), leafColour.a);
        diffuseColor.rgb *= 1. - .22 * climate.x;`).replace(`#include <normal_fragment_begin>`,`vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;`).replace(`#include <lights_fragment_begin>`,`#include <lights_fragment_begin>
        // Sunlight wraps around soft crowns and shines through from behind.
        {
          float facing = dot(airNormal, sunRay.xyz);
          float wrap = max(0., (facing + .45) / 1.45) * .75 - max(0., facing) * .55;
          float through = pow(max(0., dot(normalize(vAirRay), sunRay.xyz)), 5.) * .9;
          reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * diffuseColor.rgb *
            vLeaf.y * (wrap + through * vec3(1.15, 1.25, .5));
          // Lambert gets neither sky nor lamps from the scene, which has no
          // hemisphere light. It scatters between the twigs, so undersides are
          // never black, and the crown hides a part of the sky from itself.
          irradiance += (skyIrradiance(airNormal) + skyIrradiance(vec3(0., 1., 0.))) * mix(.40, .07, indoors) +
            .8 * lamplight(airPosition, airNormal, indoors);
        }`)},r}function Cp(e,t){let n=new Ee({side:2});return n.defines={SUN_VIEW:1},n.customProgramCacheKey=()=>`flora-shadow`+t,n.onBeforeCompile=t=>{Object.assign(t.uniforms,e,{sunRay:e.sunRay,climate:e.climate,present:e.present}),t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>
`+vp).replace(`#include <begin_vertex>`,`vec3 objectNormal;
`+yp+`
vec3 transformed = leafAt;`),t.fragmentShader=t.fragmentShader.replace(`#include <common>`,`#include <common>
`+xp).replace(`#include <alphatest_fragment>`,`if (foliage().a < .4) discard;`)},n}var wp=class{constructor(e,t,n,{light:r=!1,still:i=!1,near:a=r?45:90,last:o=900,shadows:s=!0}={}){this.plants=n,this.near=a;let{crown:c,tint:l,lean:u}=gp[t]??_p;this.uniforms={...e.airUniforms(),leaves:e.store?e.store.image(`plant-`+t,{srgb:!0,fill:()=>[40,60,30,0],wrap:dt}):{value:null},frameAt:{value:new Float32Array(64)},frameSize:{value:Array.from({length:4},()=>new yt(1,1,1,1))},range:{value:new yt(a,Math.max(9,a*.22),i?0:.012,o)},crown:{value:new yt(...c)},cardTint:{value:new E(...r?u:l)}},this.group=new M,this.group.name=`Plants `+t;let d=new Float32Array(n.length*4),f=new Float32Array(n.length*4);n.forEach((e,t)=>{d.set([e.x,e.y,e.z,e.height],t*4),f.set([e.variant,e.yaw,e.shade,e.warm],t*4)}),this.place=d,this.look=f;let p=new oe;p.setAttribute(`position`,new A([-.5,0,0,.5,0,0,-.5,1,0,.5,1,0],3)),p.setAttribute(`normal`,new A([0,0,1,0,0,1,0,0,1,0,0,1],3)),p.setIndex([0,1,2,1,3,2]),p.setAttribute(`place`,new he(d,4)),p.setAttribute(`look`,new he(f,4)),p.instanceCount=n.length,this.far=this.add(p,Sp(this.uniforms,!0,r)),this.far.visible=!1,s&&(this.far.castShadow=!0,this.far.customDepthMaterial=Cp(this.uniforms),this.far.addEventListener(`removed`,()=>this.far.customDepthMaterial.dispose())),this.models=[],this.light=r,this.eye=new E(1/0,0,0),e.store?.track(Tr(`plant-`+t).then(({parts:e})=>this.fill(e)))}add(e,t){let n=new F(e,t);return n.userData.ownsGeo=n.userData.ownsMat=n.userData.keepsShadow=!0,n.frustumCulled=!1,n.matrixAutoUpdate=!1,n.receiveShadow=!0,n.renderOrder=1.2,n.raycast=()=>{},this.group.add(n),n}fill(e){if(this.group.parent){for(let t of e){if(t.name===`far`){t.extras.variants.forEach((e,t)=>{this.uniforms.frameSize.value[t].set(e.half,e.height,e.width,e.tall),e.at.forEach(([e,n],r)=>this.uniforms.frameAt.value.set([e,n],(t*hp+r)*2))});continue}let n=+t.name.slice(4),r=e.length-1,i=Math.max(1,this.plants.filter(e=>e.variant%r===n).length),a=ni(t),o=new oe;o.setIndex(a.index);for(let[e,t]of Object.entries(a.attributes))o.setAttribute(e,t);for(let e of[`place`,`look`])o.setAttribute(e,new he(new Float32Array(i*4),4).setUsage(be));o.instanceCount=0;let s=this.add(o,Sp({...this.uniforms,partHeight:{value:t.extras.height}},!1,this.light));s.visible=!1,this.models.push({variant:n,mesh:s,geometry:o})}this.far.visible=!0,this.eye.x=1/0}}update(e){if(!this.models.length||this.eye.distanceToSquared(e)<16)return;this.eye.copy(e);let t=(this.near+5)**2;for(let{variant:n,mesh:r,geometry:i}of this.models){let{place:a,look:o}=i.attributes,s=0;for(let r=0;r<this.plants.length;r++){let i=this.plants[r];i.variant%this.models.length===n&&((i.x-e.x)**2+(i.y-e.y)**2+(i.z-e.z)**2>t||(a.array.set(this.place.subarray(r*4,r*4+4),s*4),o.array.set(this.look.subarray(r*4,r*4+4),s*4),s++))}i.instanceCount=s,r.visible=s>0,a.needsUpdate=o.needsUpdate=!0}}},Tp=class{constructor(e,t={}){this.p=e,this.options={light:!!e.store?.light,...t},this.group=new M,this.group.name=`Flora`,this.kinds=new Map,this.species=[]}plant(e,t,n,r,i,{variant:a=0,yaw:o=0,shade:s=1,warm:c=0}={}){this.kinds.has(e)||this.kinds.set(e,[]),this.kinds.get(e).push({x:t,y:n,z:r,height:i,variant:a,yaw:o,shade:s,warm:c})}build(){for(let[e,t]of this.kinds){let n=e===`bush`,r=new wp(this.p,e,t,{...this.options,...n&&{near:this.options.light?40:60,last:this.options.light?180:340}});this.species.push(r),this.group.add(r.group)}return this.group}update(e){for(let t of this.species)t.update(e)}},Ep={high:{details:235,large:170,swap:1.5,pair:1.5,latest:350,lattice:1},medium:{details:170,large:130,swap:1.2,pair:1.35,latest:300,lattice:.75},low:{details:80,large:75,swap:.6,pair:1,latest:90,lattice:.4}},em=1e6;function tm(...e){let[t,n]=e.map(Math.abs).sort((e,t)=>t-e);return .5*Math.sqrt(t*n)}function nm(e,{details:t,large:n,swap:r,pair:i,latest:a,lattice:o}){let{range:s,grade:[c,l],fades:u}=e;e.shown=e.paired||s===1/0?em:Math.max(Math.min(s,t),Math.min(300,e.bulk*n)),u&&(e.shown=Math.min(e.shown,l*o)),e.from=c*r,e.to=u?1/0:l*r,e.paired&&(e.to=Math.min(s*i,a))}function rm({mesh:e,surface:t,reach:n},r,i){e.setMatrixAt(i,r.matrix),e.setColorAt(i,r.color),t.setXYZW(i,r.surface,r.roomSeed,+(r.shape===`box`),r.style),n.setX(i,r.shown),r.actor&&(r.index=i)}function im(e,t,n){let{itemSize:r,updateRanges:i}=e,a=i[0],o=t*r,s=n*r;a&&(o=Math.min(o,a.start),s=Math.max(s,a.start+a.count),i.length=0),e.addUpdateRange(o,s-o),e.needsUpdate=!0}function am(e,t){let{mesh:n}=e,r=t=>{e.drawn=n.count,n.count=Math.min(n.count,t)},i=()=>{n.count=e.drawn};n.onBeforeShadow=(n,i,a,o)=>r(t?0:o.right<50?e.near??1/0:e.wide??1/0),n.onBeforeRender=()=>r(I.present[0]?1/0:e.wet??1/0),n.onAfterShadow=n.onAfterRender=i}var om=class extends ea{constructor(e,t,r){super(),this.p=e,this.random=Ei(r),this.roads=t.map(n),this.group=new M,this.buckets=new Map,this.skins=new Map,this.actors=[],this.effects=[],this.lastEye=new E(1/0,1/0,1/0),this.transform=new k,this.maxRange=1/0,this.paired=!1,this.quiet=new Set,this.style=0,this.grade=[0,1/0],this.fades=!1,this.sparing=!1}clear(e,t,n,r=n){let i=n/2+1,a=r/2+1;return!this.roads.some(n=>e+i>n.minX&&e-i<n.maxX&&t+a>n.minZ&&t-a<n.maxZ)}box(e,t,n,r,i,a,o,s,c=0){this.shape(`box`,e,t,n,r,i,a,o,c,0,0,s)}plant(e,t,n,r,i,{variants:a=1,warm:o=0}={}){this.flora??=new Tp(this.p),this.flora.plant(e,t,n,r,i,{variant:Math.floor(this.random()*a),yaw:this.random()*6.28,shade:.78+.4*this.random(),warm:o*this.random()})}lamp(e,t,n,r,i,a=0){let o=this.item.position.set(t,n,r).applyMatrix4(this.frame.matrix),s=new P(e);this.p.lamps.push([o.x,o.y,o.z,s.r*i,s.g*i,s.b*i,a])}skin(e,t,{shadow:n=!0}={}){t.defines.GROWS=1;for(let r of e)this.skins.set(r,{material:t,shadow:n})}detail(e,t=235){let n=this.maxRange;this.maxRange=Math.min(t,n),e(),this.maxRange=n}graded(e,t,n){let r=this.grade,i=this.fades;this.grade=[0,e],this.fades=!n,t(),this.fades=i,this.grade=[e,1/0],n?.(),this.grade=r}moving(e,t){let n={pose:e,origin:this.frame.matrix.clone(),node:new ut};this.actors.push(n),this.actor=n,t(),this.actor=null}stamp(e,t,n){this.buckets.has(e)||this.buckets.set(e,{main:[],details:[],moving:[]});let r=this.buckets.get(e);this.item.updateMatrix();let i=new k().multiplyMatrices(this.frame.matrix,this.item.matrix),a=n===!0?Sl.light:Sl[n]??Sl.matte,o=i.elements,s=Math.floor(.73*o[12]+.37*o[14])&255,{x:c,y:l,z:u}=this.item.scale,d={shape:e,matrix:i,color:new P(t),surface:a,roomSeed:s,style:this.style,half:.5*this.item.scale.length(),bulk:tm(c,l,u),small:this.maxRange<1/0,range:this.maxRange,grade:this.grade,fades:this.fades,paired:this.paired};nm(d,Ep.high),this.actor||a!==Sl.light&&a!==Sl.marquee||ci(this.p.lamps,i,t),this.actor&&(d.actor=this.actor,d.offset=this.item.matrix.clone()),(this.maxRange<1/0||this.grade[0]||this.grade[1]<1/0?r.details:r.main).push(d)}build(e){let t=Cl(this.p,e);for(let[n,r]of this.buckets){if(r.forms)continue;let i=r.main.length+r.details.length,a=this.p.geometry(n).clone();this.p.follow(n,a);let o=new he(new Uint8Array(i*4),4);a.setAttribute(`surface`,o);let s=new he(new Float32Array(i),1);a.setAttribute(`reach`,s);let c=this.skins.get(n),l=new O(a,c?.material??t,i);c&&(l.userData.ownsMat=!0,l.userData.keepsShadow=!c.shadow,l.receiveShadow=!0),l.renderOrder=1,l.name=n,l.userData.ownsGeo=!0,r.mesh=l,r.sort=n===`box`||this.sparing&&!c,r.surface=o,r.reach=s,(e===`neon`||this.sparing&&!c)&&am(r,this.quiet.has(n)),this.group.add(l);for(let[e,t]of[...r.main,...r.details].entries())rm(r,t,e),t.actor&&(l.frustumCulled=!1,e<r.main.length&&r.moving.push(t));r.permanent=r.moving.length,(r.details.length||r.moving.length||r.sort)&&l.instanceMatrix.setUsage(be),l.frustumCulled&&l.computeBoundingSphere()}return this.flora&&this.group.add(this.flora.build()),this.group}update(e,t,n,r=!1){this.flora?.update(e);let i=this.quality!==t,a=i||this.calm!==r||this.lastEye.distanceToSquared(e)>=36;if(i)for(let{details:e}of this.buckets.values())for(let n of e)nm(n,Ep[t]??Ep.low);if(a){this.calm=r,this.quality=t,this.lastEye.copy(e);for(let n of this.effects)n(e,t,r)}for(let{pose:e,origin:t,node:r}of this.actors)e(r,n),r.updateMatrix(),r.matrix.premultiply(t);for(let t of this.buckets.values()){if(t.forms){this.updateForms(t,e,a,i);continue}let{main:n,details:r,mesh:o,surface:s,reach:c,moving:l,permanent:u,sort:d}=t;if(a&&(r.length||d)){l.length=u;let i=n.slice();for(let t of r){let n=t.matrix.elements,r=Math.hypot(e.x-n[12],e.z-n[14]);r<t.from||r>=t.to||r>t.shown+6||(i.push(t),t.actor&&l.push(t))}if(d){t.near=t.wide=t.wet=0;for(let n of i){let r=n.matrix.elements;n.distance=n.actor?0:Math.hypot(e.x-r[12],e.z-r[14])-n.half+(n.small?45:0),n.distance<115&&t.near++,n.distance<110&&t.wet++,n.distance<190&&t.wide++}i.sort((e,t)=>e.distance-t.distance)}let a=d?0:n.length;for(let e=a;e<i.length;e++)rm(t,i[e],e);if(o.count=i.length,o.visible=i.length>0,i.length>a)for(let e of[s,c,o.instanceColor,o.instanceMatrix])im(e,a,i.length)}let f=1/0,p=0;for(let e of l)this.transform.multiplyMatrices(e.actor.node.matrix,e.offset),o.setMatrixAt(e.index,this.transform),f=Math.min(f,e.index),p=Math.max(p,e.index+1);p&&im(o.instanceMatrix,f,p)}}},sm={dust:{color:`#edb177`,rise:0,dense:.76},steam:{color:`#dfe9ed`,rise:1,dense:.87,pale:1},mist:{color:`#dfe9ed`,rise:1,dense:.87},smoke:{color:`#5b5458`,rise:1,dense:1.5,pale:1,glow:1,last:2600}};function cm(e,t,n){if(!t.length)return;let{color:r,rise:i,dense:a,pale:o=0,glow:s=0,last:c=340}=sm[n],l=n===`dust`,u=new le({color:r,transparent:!0,depthWrite:!1,side:2});u.forceSinglePass=!0;let d={value:c};u.onBeforeCompile=t=>{Object.assign(t.uniforms,{grain:{value:mi(e.p)},rise:{value:i},last:d}),t.defines={...t.defines,...s&&{GLOWING:1}},t.vertexShader=`varying vec3 cloud; varying float thin; uniform float last;
`+t.vertexShader.replace(`#include <project_vertex>`,`
        cloud = vec3(uv, float(gl_InstanceID));
        thin = 1. - smoothstep(.75 * last, last, distance(cameraPosition.xz, instanceMatrix[3].xz));
        vec3 right = vec3(viewMatrix[0][0], 0., viewMatrix[2][0]);
        vec3 offset = right * instanceMatrix[0].x * position.x;
        offset.y = instanceMatrix[1].y * uv.y;
        vec4 mvPosition = modelViewMatrix * vec4(instanceMatrix[3].xyz + offset, 1.);
        gl_Position = projectionMatrix * mvPosition;`),t.fragmentShader=`
      varying vec3 cloud;
      varying float thin;
      uniform sampler2D grain;
      uniform float rise;
    `+t.fragmentShader.replace(`#include <opaque_fragment>`,`
      vec2 p = cloud.xy;
      vec2 wind = mix(vec2(-.21, .013), vec2(-.04, -.23), rise);
      vec2 drift = wind * ${s?`.10 * `:``}climate.z + cloud.z * .173;
      vec3 curl = texture2D(grain, p * .24 + drift * .36).rgb;
      float billows = texture2D(grain, p * .6 + .15 * curl.rg + drift).r;
      float centre = .5 + rise * (.17 * p.y - .1) + .17 * (curl.r - .5);
      float radius = mix(.4, .13 + .33 * p.y, rise);
      float edge = 1. - smoothstep(.04, radius, abs(p.x - centre));
      ${s?`// Heavy ash leans with the wind and rolls at its borders.
      centre = .34 + .30 * p.y * p.y + .10 * (curl.r - .5);
      radius = .045 + .30 * sqrt(p.y) * (.5 + .5 * p.y);
      billows = texture2D(grain, p * vec2(1.1, 1.7) + .22 * curl.rg + drift * 2.6).r;
      edge = smoothstep(.0, .55, 1. - abs(p.x - centre) / radius + 1.5 * (billows - .56));`:``}
      float gradient = (1. - smoothstep(${s?.45:.14}, 1., p.y)) * smoothstep(.0, .08, p.y);
      float density = smoothstep(${s?.12:.24}, .72, .64 * curl.r + .36 * billows);
      diffuseColor.a = min(.96, diffuseColor.a * thin * edge * gradient * density * ${l?`(1. - climate.x) * `:``}${a.toFixed(2)});
      // Lit from all sides, a little more towards the sun.
      outgoingLight = diffuseColor.rgb * (skyLight[2] * ${o?`.44`:`.30`} + skyLight[3] * ${o?`.14`:`.08`});
      // Dense clouds scatter every colour alike and never turn as blue as the sky.
      ${o?`outgoingLight = mix(outgoingLight, vec3(dot(outgoingLight, vec3(.3, .6, .1))), .7);`:``}
      #ifdef GLOWING
        // Kilometre-high columns turn slowly and thin out where the wind bends them.
        outgoingLight = outgoingLight * (.55 + .75 * billows) + vec3(1., .13, .015) * pow(1. - p.y, 9.) * (.4 + curl.g) * mix(.05, .07, climate.w);
      #endif
      #include <opaque_fragment>`)},u.customProgramCacheKey=()=>`plume-`+n;let f=new O(new vt,u,t.length);f.name=n,f.userData.ownsGeo=f.userData.ownsMat=!0,f.frustumCulled=!1;let p=new k;e.effects.push((e,n)=>{let r=d.value=c>340?c:n===`high`?340:n===`medium`?240:130;f.count=0;for(let[n,i,a,o,s]of t)Math.hypot(e.x-n,e.z-a)>r+6||f.setMatrixAt(f.count++,p.makeScale(o,s,o).setPosition(n,i,a));f.visible=f.count>0,f.instanceMatrix.needsUpdate=!0}),e.group.add(f)}var lm=`
  vec3 strataAt(vec3 at, float wander) {
    float bed = at.y + 9.6 * (wander - .5) + at.x * .012 - at.z * .008;
    vec3 thick = texture(grain, vec2(bed * .0067, .31)).rgb, thin = texture(grain, vec2(bed * .031, .77)).rgb;
    vec3 rock = mix(vec3(.265, .078, .036), vec3(.46, .180, .078), smoothstep(.36, .58, thick.r * .65 + thin.g * .35));
    rock = mix(rock, vec3(.58, .355, .200), smoothstep(.57, .70, thick.g * .55 + thin.r * .45) * .75);
    return mix(rock, vec3(.155, .050, .034), smoothstep(.60, .70, thin.r) * .45);
  }`,um=e=>`
  {
    float grade = length(up.xz) / max(up.y, .05), wild = smoothstep(1.2, 5., vVerge);
    vec3 rock = strataAt(vGround, broad.r);
    // Scattered sage, too far away for single plants.
    float sage = smoothstep(.60, .74, .62 * texture(grain, vGround.xz * .058).g + .38 * middle.r) * smoothstep(60., 170., farther) * smoothstep(.40, .14, grade) * wild;
    #ifdef BACKDROP
      // The far walls show their joints as dark, uneven columns.
      float column = texture(grain, vec2((vGround.x + vGround.z) * .0061, vGround.y * .0009)).r * .6 + texture(grain, vec2((vGround.x - vGround.z) * .021, vGround.y * .002)).g * .4;
      vec3 wall = rock * mix(.62, 1.12, smoothstep(.36, .60, column)) * (.7 + .5 * skin.albedo.g / layerMean[${e(`strata`)}].g * .8);
      skin.albedo = mix(skin.albedo, wall, steep * .85);
    #else
      // Slopes cut through the beds and take their colours.
      skin.albedo = mix(skin.albedo, skin.albedo * rock / layerMean[${e(`redearth`)}] * 1.15, .75 * wild * smoothstep(.12, .40, grade));
      float tuft = smoothstep(.50, .62, .55 * texture(grain, vGround.xz * .019 + .37).r + .45 * middle.g) * wild * smoothstep(.55, .25, grade);
      if (tuft > .01) {
        Skin s = cover(${e(`drygrass`)}, vGround, dx, dy, up, .5, farther, 1.);
        s.albedo *= vec3(.80, .74, .62);
        skin = mixSkin(skin, s, heightMix(tuft * .8, skin.height, s.height));
      }
    #endif
    skin.albedo = mix(skin.albedo, vec3(.115, .110, .052), sage * .62);
  }`,dm={sandstone:{code:lm,wall:`strata`,dust:`redearth`,fine:.16,wide:.038,dusty:.62,paint:`
      vec3 rock = strataAt(at, wander.r);
      paint = mix(skin.albedo * dot(rock, vec3(.4)) / dot(mean, vec3(.4)), rock * relative, .72);
      // Desert varnish runs down the open walls.
      float run = texture(grain, vec2((at.x + at.z) * .048, at.y * .0052 + .2)).g * .6 + texture(grain, vec2((at.x - at.z) * .13, at.y * .011)).r * .4;
      paint *= mix(vec3(1.), vec3(.42, .36, .40), smoothstep(.52, .68, run) * smoothstep(.45, .05, abs(up)) * .75);`},cactus:{wall:`plaster`,dust:`plaster`,fine:.9,wide:.4,dusty:3,paint:`
      paint = mix(vec3(.050, .092, .030), vec3(.235, .270, .125), smoothstep(.35, 1., vTone)) * mix(vec3(1.), relative, .5);
      paint = mix(paint, vec3(.24, .21, .11), smoothstep(.62, .72, blot.r) * .35);`},basalt:{wall:`basalt`,dust:`ash`,fine:.3,wide:.06,dusty:.74,paint:`
      vec3 rock = mix(vec3(.062, .056, .062), vec3(.165, .142, .132), smoothstep(.35, .70, wander.r * .5 + blot.g * .5));
      // Oxidised faces turn rusty, fresh breaks stay blue-black.
      rock = mix(rock, vec3(.190, .082, .048), smoothstep(.55, .74, blot.g * .6 + wander.r * .4) * .60);
      paint = rock * min(mix(vec3(1.), relative, .80), 1.45);
      // The eye opens at night. Dark stone must not turn pale in a beam then.
      paint *= mix(.52, 1., climate.w);
      // Rain draws pale and dark curtains down the walls.
      float run = texture(grain, vec2((at.x + at.z) * .061, at.y * .0071 + .3)).g;
      paint *= mix(1., mix(.62, 1.42, smoothstep(.30, .72, run)), smoothstep(.5, .1, abs(up)));`}};function fm(e,t,n,{relief:r=null,tone:i=!1,jointed:a=!1,cleft:o=!1}={}){let s=e.stack??=hl(e,t),c=dm[n],l=e=>s.names.includes(e)?s.layer(e):s.layer(`concrete`),u=new ge;u.defines={STANDARD:``},e.store?.light&&(u.defines.LEAN=1),r&&(u.defines.RELIEF=1),i&&(u.defines.TONED=1),(a||o&&n===`basalt`)&&(u.defines.JOINTED=1),o&&(u.defines.CLEFT=1);let d=r?e.store?.image(r,{fill:()=>[128,255,128,255]})??{value:null}:{value:null},f=!!r;return u.addEventListener(`dispose`,()=>{f&&e.store?.release(`image/`+r),f=!1}),u.customProgramCacheKey=()=>[`rock`,n,!!r,i,a,o,s.key].join(`/`),u.onBeforeCompile=t=>{Object.assign(t.uniforms,s.uniforms,{grain:{value:mi(e)},relief:d}),t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>
        #ifdef RELIEF
          varying vec2 vRow;
        #endif
        #ifdef TONED
          attribute float shade;
        #endif
        #if defined(JOINTED) && !defined(CLEFT)
          varying vec2 vColumn;
        #endif
        #ifdef GROWS
          attribute float reach;
        #endif
        varying float vTone;
        varying vec3 vSite, vFace;
        flat varying mat3 vFrame;
        flat varying vec3 vSpan;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
        mat4 siteMatrix = modelMatrix * instanceMatrix;
        #ifdef GROWS
          ${vl}
        #endif
        mat3 pose = mat3(siteMatrix);
        vSpan = vec3(length(pose[0]), length(pose[1]), length(pose[2]));
        vFrame = mat3(pose[0] / vSpan.x, pose[1] / vSpan.y, pose[2] / vSpan.z);
        vFace = normal / vSpan;
        vSite = (siteMatrix * vec4(position, 1.)).xyz;
        #ifdef RELIEF
          vRow = uv * vec2(2., 1.);
        #endif
        #if defined(JOINTED) && !defined(CLEFT)
          vColumn = uv;
        #endif
        #ifdef TONED
          vTone = shade;
        #else
          vTone = 1.;
        #endif`),t.fragmentShader=t.fragmentShader.replace(`#include <common>`,`#include <common>
        #ifdef RELIEF
          varying vec2 vRow;
        #endif
        #if defined(JOINTED) && !defined(CLEFT)
          varying vec2 vColumn;
        #endif
        varying float vTone;
        varying vec3 vSite, vFace;
        flat varying mat3 vFrame;
        flat varying vec3 vSpan;
        uniform sampler2D grain, relief;
        ${_l(s.count)}
        ${c.code??``}
        // Near copies show the grain of the stone, far copies hide the repeat.
        Skin rockSkin(int id, vec3 at, vec3 dx, vec3 dy, vec3 n, float fine, float wide, float farther) {
          Skin far = skinAt(id, at.zyx * vec3(1., 1., -1.), dx.zyx * vec3(1., 1., -1.), dy.zyx * vec3(1., 1., -1.), n.zyx * vec3(1., 1., -1.), wide, 1.);
          far.normal = far.normal.zyx * vec3(-1., 1., 1.);
          float near = 1. - smoothstep(30., 110., farther);
          if (near < .01) return far;
          Skin close = skinAt(id, at, dx, dy, n, fine, 1.);
          close.albedo *= mix(vec3(1.), far.albedo / layerMean[id], .6);
          return mixSkin(far, close, near);
        }`).replace(`#include <map_fragment>`,`
        vec3 at = vSite, dx = dFdx(at), dy = dFdy(at);
        float farther = length(vAirRay), hollow = vTone;
        vec3 plane = normalize(vFrame * vFace), face = plane;
        #ifdef RELIEF
          vec4 carved = texture(relief, vRow);
          face = normalize(vFrame * normalize((carved.rgb * 255. - 128.) / 127. / vSpan));
          hollow = carved.a;
        #endif
        vec3 wander = texture(grain, at.xz * .0043).rgb, blot = texture(grain, (at.xz + at.y * vec2(.7, -.4)) * .037).rgb;
        float up = face.y;
        Skin skin = rockSkin(${l(c.wall)}, at, dx, dy, plane, ${c.fine.toFixed(3)}, ${c.wide.toFixed(3)}, farther);
        vec3 mean = layerMean[${l(c.wall)}], relative = skin.albedo / mean, paint;
        ${c.paint}
        #ifdef CLEFT
          bool across = abs(plane.z) > abs(plane.x);
          float along = across ? at.x : at.z, sway = texture(grain, vec2(along * .013, at.y * .021)).r - .5, facet = 0.;
        #endif
        #if defined(CLEFT) && !defined(JOINTED)
          // Beds of uneven height, undercut at the foot and split by upright joints.
          float beds = at.y * .62 + .9 * sway + .35 * sin(at.y * .9 + 2.), bed = floor(beds), lift = beds - bed;
          vec2 deal = textureLod(grain, (vec2(bed, across ? 9. : 40.) + .5) / 256., 0.).rg;
          float reach = 1. - smoothstep(60., 150., farther), pieces = along * mix(.22, .55, deal.r) + deal.g * 13. + .5 * sway + .10 * blot.r, piece = fract(pieces);
          float split = smoothstep(.045, .0, min(piece, 1. - piece) + (skin.height - .5) * .05) * step(.35, textureLod(grain, (vec2(floor(pieces + .5), bed) + .5) / 256., 0.).b);
          float under = smoothstep(.20, .0, lift + (skin.height - .5) * .16 + (blot.g - .5) * .14);
          float wall = reach * smoothstep(.75, .5, abs(up));
          paint *= mix(1., (.80 + .40 * deal.g) * (1. - .62 * under) * (1. - .66 * split) * (1. + .28 * smoothstep(.72, .95, lift)), wall);
          hollow *= 1. - .55 * wall * max(under, split);
          facet = wall * (piece - .5) * .35;
          float ledge = wall * (smoothstep(.70, 1., lift) * .75 - under * .55);
        #endif
        #ifdef JOINTED
          float drumTilt = 0.;
          #ifdef CLEFT
            float pace = along * .72 + 1.1 * texture(grain, vec2(along * .009, at.y * .0035)).r, post = floor(pace), share = pace - post;
            vec2 column = vec2(share, textureLod(grain, (vec2(post, across ? 9. : 40.) + .5) / 256., 0.).g);
            facet = (smoothstep(.62, .74, share) - smoothstep(.38, .26, share)) * .62 * (1. - smoothstep(60., 170., farther));
          #else
            vec2 column = vColumn;
          #endif
          if (column.y >= 0. && abs(up) < .6) {
            // Taller walls have thicker columns with longer drums.
            float tall = clamp(vSpan.x * .34, 3.2, 10.), seed = column.y * 61.7;
            float run = at.y / tall + seed + .35 * sin(at.y / tall * 1.7 + seed), cell = floor(run), part = fract(run);
            vec2 dice = textureLod(grain, (vec2(cell, floor(seed * 4.)) + .5) / 256., 0.).bg;
            float sharp = (1. - smoothstep(.12, .5, fwidth(run))) * (1. - smoothstep(70., 210., farther)), ragged = (blot.r - .5) * .10 + (skin.height - .5) * .10;
            float cut = smoothstep(.030, .0, min(part, 1. - part) + ragged * .4) * step(.55, dice.x) * sharp;
            float rim = min(column.x, 1. - column.x), worn = smoothstep(.16, .02, rim + ragged) * (1. - smoothstep(60., 190., farther));
            paint *= mix(1., .90 + .20 * dice.y, sharp) * (.80 + .42 * fract(seed));
            // Fine ribs run up each face.
            paint *= mix(1., .80 + .40 * texture(grain, vec2(column.x * .11 + column.y, at.y * .006)).g, 1. - smoothstep(50., 140., farther));
            // Chipped arrises show pale stone, the seams between columns stay black.
            paint *= 1. + .75 * worn * smoothstep(.45, .62, blot.g + ragged);
            paint *= (1. - .78 * cut) * (1. - .55 * smoothstep(.035, .0, rim));
            hollow *= 1. - .5 * cut;
            drumTilt = (part - .5) * smoothstep(.36, .5, abs(part - .5)) * 1.5 * sharp;
          }
        #endif
        float level = smoothstep(${(c.dusty-.18).toFixed(2)}, ${(c.dusty+.16).toFixed(2)}, up + (blot.r - .5) * .5 + (skin.height - .5) * .25);
        if (level > .01) {
          Skin dust = rockSkin(${l(c.dust)}, at, dx, dy, vec3(0., 1., 0.), .40, .07, farther);
          skin.normal = mix(skin.normal, dust.normal + plane - vec3(0., 1., 0.), level);
          skin.rough = mix(skin.rough, dust.rough, level);
          skin.cavity = mix(skin.cavity, dust.cavity, level);
          paint = mix(paint, dust.albedo * (.75 + .5 * blot.g), level);
        }
        #ifdef JOINTED
          // Broken heads between taller columns lie in shade, ash or not.
          paint *= mix(1., hollow * hollow, smoothstep(.4, .7, up));
        #endif
        paint *= vColor.rgb * (.56 + .50 * hollow);
        vec3 bump = normalize(face + (skin.normal - plane) * 1.1);
        #ifdef JOINTED
          bump = normalize(bump + vec3(0., drumTilt, 0.));
        #elif defined(CLEFT)
          bump = normalize(bump + vec3(0., ledge, 0.));
        #endif
        #ifdef CLEFT
          bump = normalize(bump + (across ? vec3(facet, 0., 0.) : vec3(0., 0., facet)));
        #endif
        float soaked = climate.x * (.45 + .55 * max(0., up));
        diffuseColor.rgb = paint * (1. - .42 * soaked);
        float rough = mix(skin.rough, .30 + .3 * blot.r, soaked * .7);`).replace(`#include <color_fragment>`,``).replace(`#include <roughnessmap_fragment>`,`float roughnessFactor = clamp(rough, .25, 1.);`).replace(`#include <normal_fragment_maps>`,`
        normal = normalize((viewMatrix * vec4(bump, 0.)).xyz);
        float cavity = skin.cavity * hollow;
        #define SKY_OCCLUSION cavity`)},u}var pm={butte:[113.8,82.6,93.5],mesa:[189.9,55.7,122.2],needle:[49.3,75,44.6],ledge:[60.9,19.4,27.4],arch:[59.9,32.7,18.3]},mm=`boulder2-lean`,hm=[2.24,6.2,.75];function gm(e){let{p:t}=e,n=Object.keys(pm),r=n.map(e=>e+`-lean`);for(let e of[...n,...r,`saguaro0`,`saguaro0-lean`,`yucca`,`block0`])t.geometries.has(e)||t.geometries.set(e,t.scan(e,`canyon`));let i=fm(t,`canyon`,`sandstone`,{relief:`canyon.d`}),a=fm(t,`canyon`,`sandstone`),o=fm(t,`canyon`,`cactus`,{tone:!0});e.skin(n,i),e.skin(r,i,{shadow:!1}),e.skin([mm,`mound`,`heap`],a),e.skin([`block0`],fm(t,`canyon`,`sandstone`,{tone:!0})),e.skin([`saguaro0`],o),e.skin([`saguaro0-lean`,`yucca`],o,{shadow:!1})}function _m([e,,t],n,r){let i=Math.abs(Math.cos(r)),a=Math.abs(Math.sin(r));return[n*(e*i+t*a),n*(e*a+t*i)]}function vm(e,t,n,r,i,a,o,{far:s=!1,tall:c=1,tint:l=`#ffffff`}={}){let[u,d,f]=pm[t];if(!e.clear(n,i,..._m(pm[t],a,o)))return!1;e.site(n,r,i,o);let p=t=>()=>e.shape(t,l,0,d*a*c/2,0,u*a,d*a*c,f*a);return s?p(t+`-lean`)():t===`arch`?p(t)():e.graded(t===`ledge`?90:200,p(t),p(t+`-lean`)),!0}function ym(e){for(let[t,n,r,i,a,o]of[[`mesa`,-34,97,1,.12],[`butte`,152,2,.98,1.75],[`butte`,14,-166,.98,.2,1.08],[`needle`,154,-84,.95,.6],[`arch`,-150,-28,1.5,.5],[`needle`,-108,28,.8,2.2,.9],[`needle`,-334,-168,1.25,.3],[`needle`,-352,-118,.95,1.9,.86],[`needle`,-322,-92,.75,1.1,.8],[`butte`,-352,18,1.02,2.5],[`mesa`,-262,188,.8,.8,1.2],[`butte`,-34,300,1,1.2],[`mesa`,212,268,.9,.4,1.25],[`butte`,330,118,1.05,.9,1.05],[`needle`,298,20,1,0],[`butte`,326,-96,.92,2.9],[`mesa`,208,-268,.9,2.8,1.2],[`needle`,34,-272,1.1,1.4],[`butte`,-70,-300,.9,.4]])vm(e,t,n,-17,r,i,a,{tall:o});for(let t=0;t<26;t++){let n=t*2.4+.3,r=455+270*e.random();vm(e,[`butte`,`mesa`,`butte`,`needle`][t%4],Math.cos(n)*r,-22,Math.sin(n)*r,.9+.75*e.random(),n*3.1,{far:!0,tall:1+.35*e.random()})}}function bm(e){for(let t=0;t<170;t++){let t=e.random()*590-300,n=e.random()*540-275,r=e.ground(t,n);if(r<-12)continue;let i=.28+.5*e.random(),a=e.random()*6.28;if(vm(e,`ledge`,t,r-5.5*i-1,n,i,a,{tall:.8+.6*e.random()}))for(let r=0;r<9;r++){let a=e.random()*6.28,o=i*(9+24*e.random());xm(e,t+Math.cos(a)*o,n+Math.sin(a)*o,.5+1.7*e.random()**2,r)}}for(let t=0;t<1500;t++)xm(e,...wm(e,1.5,34),.25+2.6*e.random()**4,t)}function xm(e,t,n,r,i){if(!e.clear(t,n,r*2.6))return;e.site(t,e.ground(t,n)+r*.12,n,e.random()*6.28);let a=r>1.3?mm:`block0`;e.detail(()=>e.shape(a,`#ffffff`,0,0,0,r*1.6,r*1.05,r*1.25,0,.1,.15),r>1.3?235:r>.7?120:60)}function Sm(e,t,n,r){if(!e.clear(t,n,4))return;let[i,a,o]=hm,s=r/a;e.site(t,e.ground(t,n)-.1,n,e.random()*6.28);let c=t=>()=>e.shape(t,`#ffffff`,0,r/2,0,i*s*1.15,r,o*s*1.15);e.graded(60,c(`saguaro0`),c(`saguaro0-lean`))}function Cm(e){for(let[t,n]of[[-253,-182],[-250,-163],[-227,-109],[-252,-53],[-226,-40],[-254,-13],[-229,24],[-138,87],[-155,132],[-80,190],[90,184],[205,90],[218,33],[243,12],[207,-86],[94,-137],[18,2],[-97,-116],[-132,-178]])Sm(e,t,n,5+e.random()*2.7);let t=()=>[e.random()*580-290,e.random()*540-275],n=(e,t)=>e<-194&&t<-61||Math.abs(e)<85&&t>-84&&t<-20;for(let r=0;r<90;r++){let[r,i]=t();n(r,i)||e.detail(()=>Sm(e,r,i,3+e.random()*4))}for(let r=0;r<130;r++){let[r,i]=t();!n(r,i)&&e.clear(r,i,5)&&e.plant(`quiver`,r,e.ground(r,i)-.1,i,3.4+3.6*e.random(),{variants:1})}for(let r=0;r<2600;r++){let[i,a]=r%4?wm(e,1.8,40):t(),o=e.ground(i,a);if(!n(i,a)&&e.clear(i,a,2.4)){if(r%5)e.plant(`bush`,i,o-.05,a,.5+e.random()**2,{variants:2,warm:.7});else{let t=.6+.9*e.random();e.site(i,o,a,e.random()*6.28),e.detail(()=>e.shape(`yucca`,`#ffffff`,0,.42*t,0,1.74*t,.95*t,1.54*t),80)}}}}function wm(e,t,n){let r=e.roads[Math.floor(e.random()*e.roads.length)],i=e.random()*6.28,a=t+(n-t)*e.random()**1.6,o=(r.minX+r.maxX)/2,s=(r.minZ+r.maxZ)/2;return[o+Math.sign(Math.cos(i))*((r.maxX-r.minX)/2+a)*(Math.abs(Math.cos(i))>.7?1:e.random()),s+Math.sign(Math.sin(i))*((r.maxZ-r.minZ)/2+a)*(Math.abs(Math.cos(i))>.7?e.random():1)]}var Tm=/^(boulder|crag)\d$/,Em={boulder:[240,1300],crag:[1200,6700]},eh=class extends N{constructor(e){super(),this.arrived=e}setIndex(e){return super.setIndex(e),this.arrived?.(this),this}};function th(e){let{position:t,normal:n}=e.attributes,r=new N,i=new Uint8Array(t.count*4),a=new Float32Array(t.count*3);for(let e=0;e<t.count;e++)i.set([255,255,255,Sl.stone+128],e*4),a.set([n.getX(e),n.getY(e),n.getZ(e)],e*3);return r.setAttribute(`position`,t),r.setAttribute(`normal`,new j(a,3)),r.setAttribute(`paint`,new j(i,4,!0)),r.setIndex(e.index??[...Array(t.count).keys()]),r}var nh=new yt,rh=({color:e,shown:t})=>nh.set(e.r,e.g,e.b,t),ih=class extends om{levels(e,t,n){this.paired=!0,this.detail(t,e),this.beyond=!0,this.detail(n,e),this.paired=this.beyond=!1}stamp(e,t,n){super.stamp(e,t,n),this.beyond&&(this.buckets.get(e).details.at(-1).beyond=!0)}build(e){let t=[...this.buckets].filter(([e])=>Tm.test(e)||this.p.geometry(e).attributes.paint),n=0,r=0,i=0,a=t.map(([e,{main:t,details:a}])=>{let o=this.p.geometry(e),s=Tm.test(e),c=s?th(o):o,[l,u]=s?Em[e.slice(0,-1)]:[c.attributes.position.count,c.index.count];return n+=l,r+=u,i+=t.length+a.length,{geometry:c,rock:s,wide:l,long:u}});if(i){let o=this.forms=new rt(i,n,r,Cl(this.p,e,!0));o.name=`Forms`,o.renderOrder=1,o.frustumCulled=!1;for(let[e,[n,r]]of t.entries()){let{geometry:t,rock:i,wide:s,long:c}=a[e],l=o.addGeometry(t,s,c),u=[...r.main,...r.details],d=new E,f=new E;t.computeBoundingBox(),t.boundingBox.getSize(d);for(let e of u)e.index=o.addInstance(l),o.setMatrixAt(e.index,e.matrix),f.setFromMatrixScale(e.matrix).multiply(d),e.bulk=tm(f.x,f.y,f.z),o.setColorAt(e.index,rh(e));Object.assign(r,{forms:o,mesh:{geometry:t,count:u.length},moving:u.filter(e=>e.actor)}),i&&this.p.follow(n,new eh(e=>o.geometry.index&&o.setGeometryAt(l,th(e))))}this.group.add(o)}return super.build(e)}update(e,t,n,r){if(super.update(e,t,n,r),this.forms){this.forms.count=0;for(let{forms:e,mesh:t}of this.buckets.values())e&&(e.count+=t.count)}}updateForms({main:e,details:t,mesh:n,moving:r,forms:i},a,o,s){if(s)for(let e of t)i.setColorAt(e.index,rh(e));if(o){n.count=e.length;for(let e of t){let t=e.matrix.elements,r=Math.hypot(a.x-t[12],a.z-t[14]),o=e.paired?r<=e.to!=!!e.beyond:r<=e.shown+6;i.setVisibleAt(e.index,o),n.count+=+o}}for(let{index:e,actor:t,offset:n}of r)i.setMatrixAt(e,this.transform.multiplyMatrices(t.node.matrix,n))}},ah=330,oh=-11,sh=-15;function ch(e,t){let n=e.lean?22:44,r=(e,r)=>{let i=-r/n*2*Math.PI,a=Math.cos(i),o=Math.sin(i),s=10*(1+.3*R(a*1.3+t,.5,o*1.3)+.1*R(a*4+t,2.5,o*4)),c=a*s*e,l=o*s*e*.72,u=1-e*e;return[c,-1.5+1.75*Math.min(1,u*2.2)+1.7*u*u+.22*R(c*.5,t,l*.5),l]},i=[1.22,1,.9,.8,.7,.62,.5,.34,.17].map(e=>Array.from({length:n},(t,n)=>r(e,n))),a=[[`#dcc393`,`sand`],[`#d9bf8d`,`sand`],[`#d3b984`,`sand`],[`#c9b57c`,`sand`],[`#a9a862`,`lawn`],[`#8fa256`,`lawn`],[`#84994f`,`lawn`],[`#7c944b`,`lawn`]];for(let t=0;t<i.length-1;t++)e.skin(...a[t]).skinOver([i[t+1],i[t]],{caps:!1,crease:.2});let o=r(0,0),s=i.at(-1);e.skin(`#7c944b`,`lawn`);for(let t=0;t<n;t++)e.tri(s[t],s[(t+1)%n],o,.2)}function lh(e){let t=e.random;for(let t=0;t<4;t++)El(e,`islet`+t,e=>ch(e,t*7.3+1));uu(e,[`yacht`,`sloop`,`runabout`]),e.shores=[];let n=[[-25,26,1.1],[30,60,1.4],[-36,94,1.3],[44,-24,1]];for(let e=0;e<46;e++)n.push([(t()-.5)*2*ah,(t()-.5)*2*ah,.5+1.1*t()**1.5]);let r=[];for(let[i,[a,o,s]]of n.entries()){if(r.some(([e,t,n])=>Math.hypot(a-e,o-t)<13*(n+s)))continue;r.push([a,o,s]);let n=t()*6.28;e.site(a,oh,o,n),e.shape(`islet`+i%4,`#ffffff`,0,0,0,s,.8+.3*s,s),e.shores.push({x:a,z:o,w:19*s,d:13.5*s,yaw:n});let c=(e,t)=>[a+Math.cos(t)*e*9*s,o+Math.sin(t)*e*6.5*s];for(let n=0;n<2+s*4;n++){let[n,r]=c(.55*t(),t()*6.28);e.plant(`palm`,n,-9.9,r,4.6+3.6*t(),{variants:2})}for(let n=0;n<5+s*9;n++){let[n,r]=c(.62*Math.sqrt(t()),t()*6.28);e.plant(`bush`,n,-10,r,.6+1.1*t(),{variants:3})}for(let n=0;n<3+s*3;n++){let[r,i]=c(.85+.3*t(),t()*6.28),a=.8+2.6*t()**2;e.site(r,-11.15,i,t()*6.28),e.shape(`boulder`+n%4,`#b7a894`,0,0,0,a*1.3,a*.8,a,0,.2,.1,`stone`)}}for(let n=0;n<16;n++){let i=(t()-.5)*2*ah,a=(t()-.5)*2*ah,o=[`sloop`,`runabout`,`yacht`][n%3];Math.max(Math.abs(i),Math.abs(a))<(o===`runabout`?0:ah*.82)||r.some(([e,t,n])=>Math.hypot(i-e,a-t)<14*n+12)||(e.site(i,oh,a,t()*6.28),ll(e,n,()=>e.shape(o,[`#ffffff`,`#f1e7d2`,`#dfe9ee`][n%3],0,0,0)))}}function uh(e){gm(e);let t=e.random,n=(e=ah)=>[(t()-.5)*2*e,(t()-.5)*2*e];e.ground=()=>sh;for(let n=0;n<18;n++){let r=n*2.4+.4,i=425+60*t();vm(e,[`butte`,`needle`,`mesa`,`arch`,`butte`][n%5],Math.cos(r)*i,-17,Math.sin(r)*i,.8+.4*t(),r*2.7,{tall:1+.3*t()})}for(let n=0;n<24;n++){let r=n*2.4,i=560+240*t();vm(e,[`butte`,`mesa`,`needle`][n%3],Math.cos(r)*i,-22,Math.sin(r)*i,.95+.7*t(),r*3.1,{far:!0,tall:1+.35*t()})}for(let r=0;r<90;r++){let[r,i]=n(),a=.22+.22*t();vm(e,`ledge`,r,sh-5.5*a,i,a,t()*6.28,{tall:.8+.4*t()});for(let n=0;n<6;n++)xm(e,r+(t()-.5)*60*a,i+(t()-.5)*60*a,.5+1.5*t()**2,n)}for(let r=0;r<80;r++){let[r,i]=n();e.detail(()=>Sm(e,r,i,3+3.4*t()))}for(let r=0;r<70;r++){let[r,i]=n();e.plant(`quiver`,r,-15.1,i,3.4+3*t())}for(let r=0;r<1500;r++){let[r,i]=n();e.plant(`bush`,r,-15.05,i,.5+1.2*t()**2,{variants:3,warm:.7})}}function dh(e){fu(e),e.roads=[{minX:-330,maxX:ah,minZ:-330,maxZ:ah,minY:0,maxY:40}];let t=new yu,n=[`#33e0ff`,`#ff5fb4`,`#ffb45c`,`#63e6b0`,`#a988ff`];od(e,t,{near:34,reach:660,glass:[`#34506a`,`#2f4a60`,`#46566a`,`#3a4a5c`],stone:[`#8c8078`,`#9b8f86`,`#7b7680`],accent:n,tall:[46,118],density:.8}),sd(e,t,{walls:[`#8c8078`,`#9b8f86`,`#7b7680`,`#6f7480`,`#a0907e`],neon:n,reach:480})}function fh(e,t){let n=8*Math.sin(t*.054)+5*Math.sin(t*.103),r=Math.sin(e*.051+1)*12+Math.sin(e*.095)*7;return Math.max(0,1.26-Math.min(Math.abs(e+288+.62*n)/17,Math.abs(e+144-n)/26,Math.abs(e+34+n)/17,Math.abs(e-93-n)/18,Math.abs(e-194+n)/23,Math.abs(t-94-r)/19,Math.abs(t+88+r)/21))}function ph(e,t){let{w:r,h:i,heights:a,step:o,x0:s,z0:c}=e,l=new Float32Array(r*i);for(let e=1;e<i-1;e++)for(let t=1;t<r-1;t++)l[e*r+t]=fh(s+t*o,c+e*o);for(let e of t){let t=n(e);for(let e=Math.max(0,Math.floor((t.minZ-10-c)/o));e<=Math.min(i-1,Math.ceil((t.maxZ+10-c)/o));e++)for(let n=Math.max(0,Math.floor((t.minX-10-s)/o));n<=Math.min(r-1,Math.ceil((t.maxX+10-s)/o));n++){let i=e*r+n,u=s+n*o,d=c+e*o;if(a[i]<t.minY-10)continue;let f=Math.hypot(Math.max(0,t.minX-u,u-t.maxX),Math.max(0,t.minZ-d,d-t.maxZ));l[i]=Math.min(l[i],Math.max(0,(f-3)/7)*1.26)}}return new j(l,1)}function mh(e,{w:t,h:n,heights:r,step:i,x0:a,z0:o},s){for(let c=1;c<n;c+=3)for(let n=1;n<t;n+=3){let l=c*t+n,u=15*Math.max(0,s.array[l]-.3);u&&e.push([a+n*i,r[l]+3,o+c*i,u,u*.2,u*.025,30])}}var hh=`
  vec3 lavaGlow(float heat) {
    float h2 = heat * heat;
    return (vec3(1.05, .055, .004) * heat + vec3(2.1, .52, .035) * h2 + vec3(1.5, 1.05, .34) * h2 * h2 * heat) * mix(.20, 1., climate.w);
  }`,gh=[[-560,270,210],[240,-760,250],[60,800,230],[850,120,190]],_h=()=>`
  #ifdef BACKDROP
  {
    float cone = 0., mouth = 0.;
    vec3 peakAt;
    ${gh.map(([e,t,n])=>`peakAt = vec3(${e.toFixed(1)}, ${t.toFixed(1)}, ${n.toFixed(1)});
    { float d = distance(vGround.xz, peakAt.xy); cone = max(cone, 1. - d / (peakAt.z * 1.35)); mouth = max(mouth, 1. - d / 72.); }`).join(`
    `)}
    float stain = smoothstep(.42, .66, broad.g * .6 + streaks * .4);
    skin.albedo *= mix(vec3(.80, .78, .84), vec3(1.65, 1.02, .78), stain * smoothstep(.05, .5, slope));
    // Streams split around islands of crust and glow through their cracks.
    vec3 clots = texture(grain, vGround.xz * vec2(.027, .021) + vGround.y * .006).rgb, chips = texture(grain, vGround.xz * .083 - vGround.y * .011).rgb;
    float crack = 1. - smoothstep(.0, .11, abs(clots.r + .35 * (chips.g - .5) - .5));
    float stream = smoothstep(.84, .99, flow + .30 * (clots.g - .5) + .12 * (chips.r - .5)) * smoothstep(.02, .55, cone + .35 * (broad.r - .5)) * smoothstep(.36, .60, broad.b + .3 * cone);
    float heat = max(stream * (.34 + .34 * cone), smoothstep(.05, .9, mouth) * .7) * (.34 + .80 * crack) * (.86 + .14 * sin(climate.z * .7 + vGround.y * .05));
    totalEmissiveRadiance += (vec3(1.3, .10, .008) * heat + vec3(1.6, .50, .06) * heat * heat * heat) * mix(.16, .85, climate.w);
    skin.albedo *= 1. - .7 * stream;
  }
  #endif`,vh={patch:`forest`,foot:`grass`,slope:.82,tint:{grass:[.72,.98,.95],forest:[.62,1.22,.72],sand:[.8,.78,.76],cliff:[.86,.92,.98]}},yh={"summit-run":{flat:`grass`,patch:`moss`,verge:`gravel`,steep:`granite`,foot:`forest`,high:`snow`,highAt:21,slope:.55,tint:{grass:[.88,.95,.7],moss:[.9,.95,.8],forest:[1.1,1.15,1.2]}},coast:{flat:`grass`,patch:`forest`,verge:`sand`,steep:`granite`,foot:`sand`,low:`sand`,lowAt:-8.6,slope:.5,tint:{sand:[.8,.78,.76]},far:vh},"palm-sprint":{flat:`grass`,patch:`drygrass`,verge:`sand`,steep:`cliff`,foot:`sand`,low:`sand`,lowAt:-7.8,slope:.56,tint:{sand:[.9,.88,.86],drygrass:[.55,.78,.52],grass:[.95,1.08,.9]},far:vh},canyon:{flat:`redearth`,patch:`sand`,verge:`sand`,steep:`strata`,foot:`redearth`,slope:.46,tint:{sand:[.92,.72,.55]}},"redrock-rally":{flat:`redearth`,patch:`sand`,verge:`gravel`,steep:`strata`,foot:`redearth`,slope:.46,tint:{sand:[.78,.5,.4],redearth:[1,1.04,1.1],gravel:[1.75,1.08,.78]},code:lm,dress:um},"caldera-rift":{flat:`ash`,patch:`basalt`,verge:`gravel`,steep:`basalt`,foot:`cliff`,slope:.42,tint:{gravel:[.35,.31,.31],cliff:[.36,.28,.27]},dress:_h},neon:{flat:`screed`,patch:`forest`,verge:`gravel`,steep:`granite`,foot:`screed`,slope:.5}};function bh(e,t,n=!1){let r=yh[e.key]??yh[t]??yh.coast;return n?{...r,...r.far}:r}function xh(e,t,{molten:n=null,backdrop:r=null}={}){let i=e.stack??=hl(e,t),a=bh(i,t,!!r),o=new ge({roughness:1});o.defines={STANDARD:``},e.store?.light&&(o.defines.LEAN=1),r&&(o.defines.BACKDROP=1),a.low&&(o.defines.SHORE=1),a.high&&(o.defines.SNOWLINE=1);let s=e=>i.layer(a[e]),c=e=>{let[t,n,r]=a.tint?.[a[e]]??[1,1,1];return`vec3(${t.toFixed(3)}, ${n.toFixed(3)}, ${r.toFixed(3)})`},l=[`ground`,i.key,t,n?`hot`:``,r?`far`:``].join(`/`);return o.customProgramCacheKey=()=>l,o.onBeforeCompile=t=>{Object.assign(t.uniforms,i.uniforms,{grain:{value:mi(e)},relief:r?.relief??{value:null},extent:{value:r?.extent??1},peak:{value:a.peak??170}}),t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>
        #ifndef BACKDROP
          attribute float verge;
        #endif
        varying float vVerge;
        varying vec3 vGround, vUp;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
        #ifdef BACKDROP
          vVerge = 60.;
        #else
          vVerge = verge;
        #endif
        vGround = (modelMatrix * vec4(position, 1.)).xyz;
        vUp = normal;`),t.fragmentShader=t.fragmentShader.replace(`#include <common>`,`#include <common>
        varying float vVerge;
        varying vec3 vGround, vUp;
        uniform sampler2D grain, relief;
        uniform float extent, peak;
        ${_l(i.count)}
        float streaks = .5;
        ${a.code??``}
        // Near copies show grain, far copies hide the repeat.
        Skin cover(int id, vec3 p, vec3 dx, vec3 dy, vec3 n, float size, float farther, float bump) {
          float near = 1. - smoothstep(9., 42., farther);
          #ifdef BACKDROP
            // Kilometres away a photograph turns into speckles. Its mean
            // colour and the baked relief describe the slope better.
            float blend = smoothstep(90., 480., farther);
            vec3 plain = layerMean[id] * (.80 + .4 * streaks);
            if (blend > .995) return Skin(plain, n, .5, .88, 1.);
            Skin far = skinAt(id, p, dx, dy, n, size * .12, bump);
            far.albedo = mix(far.albedo, plain, blend);
            far.normal = normalize(mix(far.normal, n, blend));
            return far;
          #elif defined(LEAN)
            return skinAt(id, p, dx, dy, n, farther > 26. ? size * .22 : size, bump);
          #else
            Skin wide = skinAt(id, p.zyx * vec3(1., 1., -1.), dx.zyx * vec3(1., 1., -1.), dy.zyx * vec3(1., 1., -1.),
              n.zyx * vec3(1., 1., -1.), size * .19, bump);
            wide.normal = wide.normal.zyx * vec3(-1., 1., 1.);
            if (near < .01) return wide;
            Skin fine = skinAt(id, p, dx, dy, n, size, bump);
            vec3 mean = layerMean[id];
            fine.albedo *= mix(vec3(1.), wide.albedo / mean, .55);
            return mixSkin(wide, fine, near);
          #endif
        }`).replace(`#include <map_fragment>`,`
        vec3 dx = dFdx(vGround), dy = dFdy(vGround), up = normalize(vUp);
        float farther = length(vAirRay);
        vec3 broad = texture(grain, vGround.xz * .0061).rgb, middle = texture(grain, vGround.xz * .041).rgb;
        #ifdef BACKDROP
          streaks = texture(grain, vec2(vGround.x + vGround.z, vGround.y * 2.6) * .0042).g;
          // Baked relief carries the ridges that the coarse mesh leaves out.
          vec4 carved = texture(relief, vGround.xz / extent + .5);
          vec2 lean = (carved.rg * 255. - 128.) / 127.;
          up = normalize(vec3(lean.x, sqrt(max(.02, 1. - dot(lean, lean))), lean.y));
          float flow = carved.b, shaded = carved.a;
        #else
          float flow = .5, shaded = 1.;
        #endif
        float slope = 1. - up.y, ragged = (middle.r - .5) * .22 + (broad.g - .5) * .16;
        float steep = smoothstep(${(a.slope*.32).toFixed(3)}, ${(a.slope*.62).toFixed(3)}, slope + ragged * .55);
        float foot = smoothstep(${(a.slope*.16).toFixed(3)}, ${(a.slope*.4).toFixed(3)}, slope + ragged) * (1. - steep);
        float mottled = smoothstep(.44, .60, broad.r * .65 + middle.g * .35);
        #ifdef BACKDROP
          foot = max(foot * .6, smoothstep(.62, .85, flow));
          mottled = smoothstep(.38, .66, broad.r);
        #endif
        Skin skin = cover(${s(`flat`)}, vGround, dx, dy, up, .46, farther, 1.);
        skin.albedo *= ${c(`flat`)};
        if (mottled > .03) {
          Skin s = cover(${s(`patch`)}, vGround, dx, dy, up, .36, farther, 1.);
          s.albedo *= ${c(`patch`)};
          skin = mixSkin(skin, s, heightMix(mottled, skin.height, s.height));
        }
        if (foot > .03) {
          Skin s = cover(${s(`foot`)}, vGround, dx, dy, up, .40, farther, 1.1);
          s.albedo *= ${c(`foot`)};
          skin = mixSkin(skin, s, heightMix(foot * .85, skin.height, s.height));
        }
        if (steep > .03) {
          Skin s = cover(${s(`steep`)}, vGround, dx, dy, up, .17, farther, 1.5);
          s.albedo *= ${c(`steep`)} * (.72 + .5 * middle.b);
          skin = mixSkin(skin, s, heightMix(steep, skin.height, s.height));
        }
        #ifdef SHORE
        {
          float low = 1. - smoothstep(${(a.lowAt??0).toFixed(1)}, ${((a.lowAt??0)+2.2).toFixed(1)}, vGround.y + ragged * 6.);
          if (low > .01) {
            Skin s = cover(${a.low?s(`low`):0}, vGround, dx, dy, up, .30, farther, .9);
            skin = mixSkin(skin, s, heightMix(low * (1. - steep * .8), skin.height, s.height));
            // The tide line stays dark and wet.
            float tide = 1. - smoothstep(-10.9, -10.0, vGround.y + ragged);
            skin.albedo *= 1. - .48 * tide;
            skin.rough *= 1. - .6 * tide;
          }
        }
        #endif
        #ifndef BACKDROP
        {
          // Loose stones spread from the asphalt in an uneven strip.
          float strip = 1. - smoothstep(1.1, 3.6, vVerge + (middle.r - .5) * 3.4 + (broad.b - .5) * 2.);
          if (strip > .01) {
            Skin s = cover(${s(`verge`)}, vGround, dx, dy, up, .52, farther, 1.2);
            s.albedo *= ${c(`verge`)} * mix(.72, 1., smoothstep(.2, 1.6, vVerge));
            skin = mixSkin(skin, s, heightMix(strip, skin.height, s.height));
          }
        }
        #endif
        #ifdef SNOWLINE
        {
          #ifdef BACKDROP
            float line = smoothstep(peak * .42, peak * .86, vGround.y + (broad.r - .5) * 60. + (middle.r - .5) * 26. + flow * 22.);
            float white = line * smoothstep(.56, .27, slope + (middle.g - .5) * .22);
          #else
            float white = smoothstep(${(a.highAt??0).toFixed(1)}, ${((a.highAt??0)+3).toFixed(1)}, vGround.y + (broad.r - .5) * 14. + ragged * 12.) * smoothstep(.55, .25, slope);
          #endif
          if (white > .01) {
            Skin s = cover(${a.high?s(`high`):0}, vGround, dx, dy, up, .22, farther, .8);
            skin = mixSkin(skin, s, heightMix(white, skin.height, s.height));
          }
        }
        #endif
        ${a.dress?.(e=>i.layer(e))??``}
        float soaked = climate.x * (.55 + .45 * smoothstep(.45, .65, middle.r)) * up.y;
        diffuseColor.rgb = skin.albedo * (.82 + .36 * broad.b) * (1. - .42 * soaked);
        #ifdef BACKDROP
          diffuseColor.rgb *= mix(1., .82 + .4 * flow, .5);
        #endif`).replace(`#include <roughnessmap_fragment>`,`float roughnessFactor = clamp(skin.rough - .42 * soaked, .25, 1.);`).replace(`#include <normal_fragment_maps>`,`
        normal = normalize((viewMatrix * vec4(skin.normal, 0.)).xyz);
        float cavity = skin.cavity * shaded;
        #define SKY_OCCLUSION cavity`),n?.(t)},o}function Sh({w:e,h:t,step:n,x0:r,z0:i},a,o,s){let c=new Float32Array(e*t).fill(40);for(let l of a)for(let{points:a}of o(l)){let[o,u,d,f]=a.map(e=>s(l,e)),p=Math.max(1,Math.ceil(Math.hypot(u[0]-o[0],u[2]-o[2])/2.5));for(let a=0;a<=p;a++){let s=a/p,l=[o[0]+(u[0]-o[0])*s,o[2]+(u[2]-o[2])*s],m=[f[0]+(d[0]-f[0])*s,f[2]+(d[2]-f[2])*s],h=(l[0]+m[0])/2,g=(l[1]+m[1])/2,_=Math.hypot(l[0]-m[0],l[1]-m[1])/2;for(let a=Math.max(0,Math.floor((g-14-_-i)/n));a<=Math.min(t-1,Math.ceil((g+14+_-i)/n));a++)for(let t=Math.max(0,Math.floor((h-14-_-r)/n));t<=Math.min(e-1,Math.ceil((h+14+_-r)/n));t++){let o=Math.hypot(r+t*n-h,i+a*n-g)-_;c[a*e+t]=Math.min(c[a*e+t],o)}}}return c}var Ch=3200,wh={"summit-run":`alps`,"redrock-rally":`desert`,"caldera-rift":`volcano`,canyon:`desert`,coast:`coast`},Th={alps:-15,desert:-15,volcano:-15.6,coast:null};function Eh(e,t,n){let r=wh[n]??wh[t];if(!r)return null;let i=Th[r],a=new vt(i===null?0:Ch,i===null?0:Ch,1,1).rotateX(-Math.PI/2);i!==null&&a.translate(0,i,0);let o=xh(e,t,{backdrop:{relief:e.store?.image(`land-`+r+`.d`,{fill:()=>[128,128,60,255],wrap:1001})??{value:null},extent:Ch}}),s=new F(a,o);s.name=`Land `+r,s.userData.ownsMat=s.userData.ownsGeo=!0,s.matrixAutoUpdate=!1,s.receiveShadow=!0,s.renderOrder=1.5;let c=!0;return o.addEventListener(`dispose`,()=>{c=!1,e.store?.release(`image/land-`+r+`.d`)}),e.store?.track(Tr(`land-`+r).then(({parts:t})=>{if(!c)return;let n=t.find(t=>t.name===(e.store.light?`lean`:`near`));s.geometry.dispose(),s.geometry=ni(n);let i=t.find(e=>e.name===`forest`),a={alps:`fir`,coast:`leaf`}[r];if(!i)return;let{position:o,size:l}=ni(i).attributes,u=new Tp(e,{still:!0,near:0,last:1900,shadows:!1}),d=e.store.light?Math.floor(o.count/4):o.count;for(let t=0;t<d;t++)u.plant(a,o.getX(t),o.getY(t),o.getZ(t),l.getX(t)*(e.store.light?1.25:1),{variant:t%3%(a===`fir`?3:2),yaw:t*2.4,shade:.62+.3*(t*.618%1)});s.add(u.build())})),s}var eg={coast:{zenith:`#3487b0`,horizon:`#c5e6df`,sun:`#ffe2a3`,fog:`#a4ccc9`,ground:`#37b7b1`,ambient:`#d9f5fc`,bounce:`#8e8373`,key:`#ffdab4`,road:`#454a56`,stripe:`#ffd447`,edge:`#ede9cf`,trim:`#076e79`},neon:{zenith:`#0e152b`,horizon:`#565174`,sun:`#e8cfe8`,fog:`#41445d`,ground:`#29283b`,ambient:`#bac8ff`,bounce:`#574668`,key:`#d3c7ff`,road:`#343949`,stripe:`#6deee4`,edge:`#a3c6d7`,trim:`#3bb4c4`},canyon:{zenith:`#8e939e`,horizon:`#f2be90`,sun:`#fff0ba`,fog:`#d6ad92`,ground:`#c98057`,ambient:`#ffebd6`,bounce:`#956e6e`,key:`#ffcf92`,road:`#514b4d`,stripe:`#ffca68`,edge:`#f9e4c6`,trim:`#9c4d35`}};function tg(e,t){let n=new M,r=sc(e);n.add(r);let i=t===`coast`?cl(e):null;i&&n.add(i);let a,o;return{group:n,dome:r,water:i,showBackdrop:function(o){r.material.depthTest=!o,r.renderOrder=o?-100:3,i&&(i.renderOrder=o?0:2),a&&(!o||a.stack!==e.stack)&&(Ti(a.group),a=null),o&&(a?e.lamps.push(...a.lamps):(a=function(e,t){let n=new(t===`coast`?ih:om)(e,[],39527),r=e.lamps.length;return n.group.name=`free-build`,(t===`neon`?dh:t===`canyon`?uh:lh)(n),n.build(t),n.lamps=e.lamps.slice(r),n}(e,t),a.stack=e.stack,wi(a.group),n.add(a.group)))},showLand:function(r){o&&o.userData.id===r&&o.userData.stack===e.stack||(Ti(o),(o=Eh(e,t,r))&&(Object.assign(o.userData,{id:r,stack:e.stack}),n.add(o)))},update:(...e)=>a?.update(...e),get shores(){return a?.shores}}}var ng={plain:0,metal:1,glow:2,rubber:3,stripes:4,concrete:5,beacon:6,fan:7,jump:8,heat:9,plate:10,vinyl:11},rg=class extends Tl{constructor(e,t){super(e),this.finish=t,this.skin(`#ffffff`)}skin(e,t=`plain`){let n=new P(e).getHex();return this.paint=[n>>16&255,n>>8&255,n&255,this.finish?.[t]??0],this}ring(...e){let t=this.skinOver;return this.skinOver=(e,n)=>t.call(this,e,{...n,caps:!1}),this.lathe(...e),delete this.skinOver,this}};function ig(e,t=0,n=!1){let r=`part-`+t+n;if(e.materials.has(r))return e.materials.get(r);let i=new ge({polygonOffset:n,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),a=ng;return i.defines={STANDARD:``},e.store?.light&&(i.defines.LEAN=1),i.customProgramCacheKey=()=>`part`,i.onBeforeCompile=n=>{Object.assign(n.uniforms,{grain:{value:mi(e)},alert:{value:t}}),n.vertexShader=n.vertexShader.replace(`#include <common>`,`#include <common>
        attribute vec4 paint;
        varying vec3 vPart, vPaint, vSide;
        flat varying int vKind;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
        // Sliding walls are stretched. Their pattern stays in metres.
        vPart = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
        vSide = normal;
        vPaint = pow(paint.rgb, vec3(2.2));
        vKind = int(paint.a * 255. + .5);`),n.fragmentShader=n.fragmentShader.replace(`#include <common>`,`#include <common>
        uniform sampler2D grain;
        uniform float alert;
        varying vec3 vPart, vPaint, vSide;
        flat varying int vKind;
        vec3 glowing = vec3(0.);
        float line(float at, float half_) { float w = fwidth(at) + .0005; return smoothstep(half_ + w, half_ - w, abs(at)) * min(1., 2. * half_ / w); }
        float bars(float at, float share) { float w = fwidth(at) + .0005, q = abs(fract(at) - .5) * 2.; return mix(share, smoothstep(1. - share + w * 2., 1. - share - w * 2., 1. - q), smoothstep(.7, .25, w)); }
        // Painted chevron pointing along +y, two metres wide per arm.
        float chevron(vec2 at, float arm, float thick) { return line(at.y + abs(at.x) * .55, thick) * step(abs(at.x), arm); }`).replace(`#include <color_fragment>`,`#include <color_fragment>
        vec3 streaks = texture2D(grain, vec2((vPart.x + vPart.z) * .23, vPart.y * .07)).rgb;
        vec3 spots = texture2D(grain, (vPart.xz + vPart.y * vec2(.61, .37)) * .31).rgb;
        float soil = clamp(streaks.r * .7 + spots.r * .5 - .25, 0., 1.), clock = climate.z;
        vec3 tone = vPaint;
        float gloss = .42, steel = 0., dirt = .38;
        if (vKind == ${a.metal}) { gloss = .30; steel = .85; dirt = .30; }
        else if (vKind == ${a.rubber}) { gloss = .84; dirt = .22; }
        else if (vKind == ${a.concrete}) { gloss = .90; dirt = .75; tone *= .86 + .28 * spots.g; }
        else if (vKind == ${a.vinyl}) { gloss = .36 + .1 * spots.g; dirt = .30; }
        else if (vKind == ${a.glow}) { glowing = tone * mix(3.4, 1.5, climate.w); tone *= .3; dirt = 0.; }
        else if (vKind == ${a.beacon}) {
          float beat = alert > 1.5 ? 1. : alert > .5 ? step(.5, fract(clock * 4. + .5)) : .05;
          glowing = mix(vec3(1., .42, .04), vec3(1., .07, .03), step(1.5, alert)) * beat * mix(5., 3.2, climate.w);
          tone = mix(vec3(.16, .06, .02), tone, .3); gloss = .12; dirt = .1;
        } else if (vKind == ${a.stripes}) {
          float way = (vPart.x + (abs(vSide.y) > .6 ? vPart.z : abs(vSide.x) > .6 ? vPart.y + vPart.z : vPart.y)) / .78;
          tone = mix(vec3(.016, .017, .02), tone, bars(way, .5));
          gloss = .38;
        } else if (vKind == ${a.plate}) {
          // Raised lozenges of a checker plate.
          vec2 q = vPart.xz * 9., w = fwidth(q);
          vec2 cell = floor(q); q = fract(q) - .5;
          if (mod(cell.x + cell.y, 2.) > .5) q = q.yx;
          float lozenge = smoothstep(.16, .08, length(q * vec2(.36, 1.4))) * smoothstep(.6, .15, max(w.x, w.y));
          tone *= .82 + .55 * lozenge;
          steel = .7; gloss = .46 - .14 * lozenge; dirt = .5;
        } else if (vKind == ${a.fan}) {
          // Three pairs of rotors under a grille push the air towards +x.
          vec2 q = vec2(mod(vPart.x + 4.68, 3.12) - 1.56, mod(vPart.z + 3.12, 3.12) - 1.56);
          float r = length(q), a = atan(q.y, q.x) + r * .55 - clock * 9., shaft = smoothstep(1.46, 1.40, r);
          float blade = bars(a * .7958, .52) * shaft * step(.24, r);
          vec3 deep = mix(vec3(.006, .012, .014), vec3(.09, .13, .14), blade);
          deep += vec3(.02, .24, .28) * smoothstep(1.1, 1.46, r) * shaft;
          float mesh = max(max(bars(vPart.x * 7., .16), line(r - .24, .05)), max(line(r - .82, .02), line(r - 1.43, .05)));
          tone = mix(deep, vec3(.20, .23, .25), max(mesh, 1. - shaft));
          steel = .5 * max(mesh, 1. - shaft); gloss = .44;
          float flow = fract(clock * .9 + .5), mark = 0.;
          for (int i = -1; i < 2; i++) mark = max(mark, chevron(vec2(vPart.z, vPart.x - float(i) * 3.12 - .3 - .9 * flow), 1.15, .10));
          glowing = vec3(.10, .95, .92) * (mark * mix(1.9, 1.15, climate.w) * smoothstep(0., .2, flow) * smoothstep(1., .7, flow) + .22 * smoothstep(1.32, 1.46, r) * shaft);
        } else if (vKind == ${a.jump}) {
          float wave = fract(clock * 1.4), mark = 0., ring = 0.;
          for (int i = 0; i < 3; i++) {
            float m = chevron(vec2(vPart.x, vPart.z - 1.05 + float(i) * .98 - .55), 2.4, .15);
            mark = max(mark, m); ring += m * smoothstep(.45, 0., abs(fract(wave + float(i) * .28) - .5));
          }
          tone = mix(vec3(.045, .05, .055), vec3(.75, .46, .05), mark) * (.85 + .25 * spots.g);
          float seam = max(line(abs(vPart.x) - 2.66, .012), line(vPart.z, .008));
          tone *= 1. - .7 * seam; gloss = .36; steel = .35 * (1. - mark);
          glowing = vec3(1., .56, .07) * (mark * .35 + ring * 1.5) * mix(2., 1.1, climate.w);
        } else if (vKind == ${a.heat}) {
          // Heating coils in a steel tray.
          float turn = vPart.z + .055 * sin(vPart.x * 5.2), coil = bars(turn / .37, .34), core = bars(turn / .37, .16);
          float ember = .72 + .5 * texture2D(grain, vPart.xz * .22 + clock * vec2(.03, .05)).r;
          tone = mix(vec3(.022, .023, .026), vec3(.17, .15, .14), coil) * (.8 + .4 * spots.g);
          gloss = mix(.7, .42, coil); steel = .4;
          // Yellow warns, red resets the car. Both read without the blinking.
          if (alert > 1.5) glowing = (vec3(.95, .03, .01) * coil + vec3(.55, .10, .02) * core + vec3(.12, .002, .001)) * ember * mix(.75, .42, climate.w);
          else if (alert > .5) glowing = (vec3(.85, .60, .02) * coil + vec3(.20, .14, 0.)) * (.55 + .45 * step(.5, fract(clock * 4. + .5))) * mix(.8, .45, climate.w);
        }
        if (alert > .5 && alert < 1.5 && (vKind == ${a.plate} || vKind == ${a.stripes})) {
          tone = mix(tone, vec3(1., .72, .02), .85);
          dirt = .1; steel = 0.;
          glowing += vec3(.62, .40, 0.) * mix(.55, .30, climate.w);
        }
        diffuseColor.rgb = tone * (1. - dirt * soil * .8);`).replace(`#include <lights_fragment_end>`,`#include <lights_fragment_end>
        // Headlights a few metres away shall not burn out the white paint.
        reflectedLight.directDiffuse /= 1. + .9 * max(0., max(reflectedLight.directDiffuse.r, reflectedLight.directDiffuse.b) - .5);`).replace(`#include <roughnessmap_fragment>`,`
        #ifdef LEAN
          // Without fine bumps this noise would show as pale mottling.
          spots.g = .4;
        #endif
        float roughnessFactor = clamp(gloss + (spots.g - .4) * .2 + dirt * soil * .2, .06, 1.);
        roughnessFactor = mix(roughnessFactor, .14, climate.x * .7);`).replace(`#include <metalnessmap_fragment>`,`float metalnessFactor = steel;`).replace(`#include <emissivemap_fragment>`,`totalEmissiveRadiance = glowing;`)},e.materials.set(r,i),i}function ag(e,t,n){let r=`part/`+t;if(!e.geometries.has(r)){let t=new rg(!!e.store?.light,ng);n(t);let i=t.build();i.computeBoundingBox(),i.computeBoundingSphere(),e.geometries.set(r,i)}return e.geometries.get(r)}var og=4.44;function sg(e,t,n){let r=`#b4bbc1`;e.both(()=>{e.skin(`#6f767c`,`concrete`).box(5.24,.2,0,.86,.4,1.16,.05),e.skin(t,`stripes`).box(5.24,.435,0,.8,.07,1.1,.02),e.skin(r,`metal`);for(let t of[5.02,5.42])for(let n of[-.2,.2])e.tube([[t,.46,n],[t,4.82,n]],.034,6);for(let t of[5.02,5.42])e.lattice([t,.5,-.2],[t,4.06,-.2],[t,.5,.2],[t,4.06,.2],8,.022);for(let t of[-.2,.2])e.lattice([5.02,.5,t],[5.02,4.06,t],[5.42,.5,t],[5.42,4.06,t],8,.022);e.skin(t,`vinyl`).box(5.5,2.22,0,.05,3.05,.52,.012),e.skin(n,`vinyl`).box(5.53,3.42,0,.02,.34,.5).box(5.53,1.02,0,.02,.16,.5),e.skin(t,`glow`).box(5,2.34,-.225,.035,3.4,.02).box(5,2.34,.225,.035,3.4,.02)}),e.skin(`#1a1d22`).box(0,4.44,0,11,.7,.4,.03),e.skin(r,`metal`);for(let t of[-.23,.23])e.box(0,4.805,t,11,.05,.05).box(0,4.075,t,11,.05,.05);e.skin(t,`glow`).box(0,4.062,0,10,.02,.1);for(let r of[-1,1])for(let i of[-1,1]){e.skin(t,`vinyl`).box(i*4.52,4.44,r*.215,1.72,.62,.03,.008);for(let t=0;t<8;t++)for(let a=0;a<3;a++)(t+a)%2&&e.skin(n,`vinyl`).box(i*(3.8+t*.205),4.235+a*.205,r*.234,.205,.205,.01)}for(let t=0;t<6;t++){let n=(t-2.5)*1.72;e.skin(`#22262b`).box(n,4.94,0,.34,.2,.34,.03).skin(`#fff3dc`,`glow`).box(n,4.945,-.18,.27,.13,.012).box(n,4.945,.18,.27,.13,.012)}}var cg={spinner(e){e.skin(`#5d646b`,`metal`).lathe(0,-.76,0,[[.3,0],[.3,.08],[.2,.14],[.2,.54]],18),e.both(()=>{e.skin(`#d8481f`,`stripes`).box(2.55,0,0,3.3,.55,.62,.1),e.skin(`#e9e5da`,`vinyl`).box(.62,0,0,.56,.53,.6,.09),e.skin(`#1c1e21`,`rubber`).box(4.4,0,0,.4,.55,.62,.12),e.skin(`#ffb04a`,`beacon`).box(4.18,.278,0,.1,.02,.34),e.skin(`#aeb5bb`,`metal`);for(let t of[.32,.92,4.21])e.box(t,0,0,.05,.555,.625,.09)}),e.skin(`#8d959c`,`metal`).lathe(0,.2,0,[[.31,0],[.31,.1],[.26,.15],[.1,.17]],20).skin(`#ffb04a`,`glow`).lathe(0,.37,0,[[.1,0],[.1,.05],[.04,.08]],12)},hammerPost(e){e.skin(`#66707a`).box(0,0,.175,.28,5.24,.07,.01).box(0,0,-.175,.28,5.24,.07,.01).box(0,0,0,.09,5.24,.3);for(let t=0;t<6;t++)e.box(0,-2.2+t*.88,0,.27,.03,.3);e.skin(`#e8a51f`,`stripes`).box(0,-1.92,0,.28,1.4,.42,.02),e.skin(`#6f767c`,`concrete`).box(0,-2.55,0,.52,.14,.74,.02)},hammerBeam(e){e.skin(`#66707a`).box(0,.125,0,10.56,.07,.42,.01).box(0,-.125,0,10.56,.07,.42,.01).box(0,0,0,10.56,.2,.1);for(let t=0;t<13;t++)e.box(-4.8+t*.8,0,0,.03,.2,.4);e.skin(`#d8481f`).box(0,.12,0,1,.52,.56,.05).skin(`#aeb5bb`,`metal`),e.at([0,0,0],[0,Math.PI/2],()=>e.lathe(0,-.34,0,[[.16,0],[.16,.68],[.08,.72]],16)),e.skin(`#ffb04a`,`glow`).box(-.7,.22,0,.12,.1,.2).box(.7,.22,0,.12,.1,.2)},hammerArm(e){e.skin(`#b6bdc3`,`metal`).tube([[0,-2.25,0],[0,2.25,0]],.085,12),e.skin(`#d8481f`,`stripes`).box(0,-1.2,0,.23,1.1,.23,.03),e.skin(`#5d646b`,`metal`).box(0,2.1,0,.23,.3,.23,.03).box(0,-2,0,.23,.4,.23,.03)},hammer(e){e.skin(`#d8481f`,`vinyl`).lathe(0,0,0,[[.8,-.75],[.93,-.7],[.975,-.58],[.975,-.26]],30),e.skin(`#efeadd`,`vinyl`).lathe(0,0,0,[[.975,-.26],[.975,.26]],30),e.skin(`#d8481f`,`vinyl`).lathe(0,0,0,[[.975,.26],[.975,.58],[.93,.7],[.8,.75]],30),e.skin(`#1c1e21`,`rubber`).ring(0,0,0,[[.976,-.31],[.985,-.29],[.985,-.23],[.976,-.21]],30).ring(0,0,0,[[.976,.21],[.985,.23],[.985,.29],[.976,.31]],30),e.skin(`#aeb5bb`,`metal`).lathe(0,.75,0,[[.42,0],[.4,.05],[.16,.09],[.16,.2]],18).lathe(0,-.752,0,[[.4,0],[.4,.004]],18);for(let t=0;t<8;t++)e.lathe(.6*Math.sin(t*Math.PI/4),.748,.6*Math.cos(t*Math.PI/4),[[.04,0],[.04,.025],[.02,.03]],6)},wall(e){e.skin(`#d8481f`,`stripes`).box(0,0,0,1,1.52/1.8,.84),e.skin(`#4a525a`).box(0,.46,0,1,.08,1).box(0,-.46,0,1,.08,1),e.skin(`#efeadd`,`vinyl`).box(0,.16,0,1,.13,.87)},wallEnd(e){e.skin(`#1c1e21`,`rubber`).box(0,0,0,.16,1.8,.7,.04),e.skin(`#ffb04a`,`glow`).box(0,.42,.352,.07,.62,.006).box(0,.42,-.352,.07,.62,.006)},gate(e){e.skin(`#e8a51f`,`stripes`).box(0,-.02,0,9.7,.74,.56,.04),e.skin(`#4a525a`).box(0,.46,0,10,.18,.7,.03).box(0,-.47,0,10,.16,.7,.03);for(let t=0;t<7;t++)e.box(-4.5+t*1.5,0,0,.09,.86,.62,.01);e.both(()=>e.skin(`#1c1e21`,`rubber`).box(4.93,0,0,.14,1,.68,.03));for(let t of[-1,1])for(let n of[-3.75,0,3.75])e.skin(`#17191c`).box(n,0,t*.29,.5,.3,.06,.02).skin(`#ffb04a`,`beacon`).box(n,0,t*.325,.4,.2,.015)},gateFrame(e){e.both(()=>{e.skin(`#66707a`).box(5.3,2.5,.27,.34,5,.1,.01).box(5.3,2.5,-.27,.34,5,.1,.01).box(5.43,2.5,0,.08,5,.5),e.skin(`#e8a51f`,`stripes`).box(5.32,.62,0,.4,1.2,.68,.02),e.skin(`#6f767c`,`concrete`).box(5.32,.1,0,.74,.2,1,.03),e.skin(`#aeb5bb`,`metal`).tube([[5.3,.3,0],[5.3,4.9,0]],.05,8)}),e.skin(`#66707a`).box(0,5.02,0,11.2,.26,.5,.02).skin(`#d8481f`).box(4.7,5.2,0,.7,.3,.44,.04)},bollard(e){e.skin(`#c8ced3`,`metal`).lathe(0,0,0,[[.43,0],[.45,.02],[.45,1.17],[.41,1.25]],24),e.skin(`#d8481f`,`vinyl`).ring(0,0,0,[[.452,.52],[.452,.92]],24),e.skin(`#efeadd`,`vinyl`).ring(0,0,0,[[.453,.66],[.453,.78]],24),e.skin(`#ffb04a`,`beacon`).lathe(0,0,0,[[.41,1.25],[.4,1.31],[.3,1.35]],24),e.skin(`#2b2f35`,`metal`).lathe(0,1.349,0,[[.29,0],[.29,.001]],16)},bollardWell(e){e.skin(`#30353b`,`metal`).ring(0,0,0,[[.46,.004],[.47,.016],[.7,.016],[.72,.003]],24);for(let t=0;t<8;t++)e.skin(`#e8a51f`).at([0,.018,0],[t*Math.PI/4],()=>e.box(.585,0,0,.17,.004,.12))},bumper(e){for(let t=0;t<4;t++){let n=-.7+t*.35;e.skin(`#191a1c`,`rubber`).ring(0,n,0,[[.86,0],[.95,.02],[.995,.08],[1,.17],[.995,.27],[.95,.33],[.86,.35]],34,{crease:.6})}e.skin(`#d8481f`,`vinyl`).ring(0,0,0,[[1,-.36],[1,.36]],34);for(let t=0;t<8;t++)e.skin(`#efeadd`,`vinyl`).ring(0,0,0,[[1.0004,-.34],[1.0004,.34]],5,{from:t*Math.PI/4,turn:Math.PI/8});e.skin(`#2b2f35`).lathe(0,.66,0,[[.9,0],[.86,.035]],30).skin(`#d8481f`,`vinyl`).lathe(0,.69,0,[[.55,0],[.5,.008]],24).skin(`#ffb04a`,`glow`).ring(0,.695,0,[[.62,0],[.7,.004]],28)},trapdoor(e){e.skin(`#6d757c`,`plate`).box(-2.48,0,0,4.88,.32,7.4).box(2.48,0,0,4.88,.32,7.4),e.skin(`#e8a51f`,`stripes`).box(0,.002,3.62,9.96,.318,.36).box(0,.002,-3.62,9.96,.318,.36),e.skin(`#2b2f35`,`metal`).box(0,-.02,0,.1,.28,7.4),e.both(()=>{for(let t=0;t<5;t++)e.skin(`#9aa2a9`,`metal`).box(4.8,.165,-2.8+t*1.4,.3,.01,.5);for(let t of[-3.62,3.62])e.skin(`#ffb04a`,`beacon`).box(4.6,.166,t,.34,.014,.22)})}},lg=(e,t,n,r)=>i=>{i.skin(n,r).box(0,-.0325,0,e-.5,.005,t-.5),i.skin(`#e8a51f`,`stripes`);for(let n of[-1,1])i.box(0,-.032,n*(t-.25)/2,e,.006,.25).box(n*(e-.25)/2,-.032,0,.25,.006,t-.5)};cg.fan=lg(9.7,6.8,`#4a5a5e`,`fan`),cg.jumpPad=lg(8,4.5,`#50565c`,`jump`),cg.hazard=lg(9.6,5.6,`#40444a`,`heat`);var ug=new Set([`fan`,`jumpPad`,`hazard`]),dg={bollards:1.35},fg=new ft,pg=new k,mg=new E;function hg(e,t){if(fg.copy(e.ray).applyMatrix4(pg.copy(this.matrixWorld).invert()),!fg.intersectBox(this.geometry.boundingBox,mg))return;mg.applyMatrix4(this.matrixWorld);let n=e.ray.origin.distanceTo(mg);n>=e.near&&n<=e.far&&t.push({distance:n,point:mg.clone(),object:this})}function gg(e,t,n){let r=(n,r,i=t)=>{let a=new F(ag(e,n,cg[n]),r);return i.add(a),a},i=n.map((t,n)=>{let i=t.kind;i===`hammerFrame`&&(i=n<2?`hammerPost`:`hammerBeam`),i===`bollards`&&(i=`bollard`);let a=r(i,ig(e,0,ug.has(t.kind)));return a.raycast=hg,i===`wall`&&(a.userData.end=r(`wallEnd`,ig(e))),i===`bollard`&&r(`bollardWell`,ig(e)).position.set(t.x,0,t.z),a});return n[0].kind===`gate`&&r(`gateFrame`,ig(e)),i}function _g(e,t,n){if(t.position.set(n.x,n.y,n.z),t.rotation.set(0,n.yaw??0,n.roll??0),dg[n.kind]&&(t.position.y=n.h-dg[n.kind]),n.kind===`wall`){let e=Math.sign(n.x)||1,r=t.userData.end;t.scale.set(n.w,n.h,n.d),r.position.set(n.x-e*(n.w/2-.08),n.y,n.z)}t.material=ig(e,n.warning?1:n.active&&n.kind!==`gate`&&n.kind!==`trapdoor`?2:0,ug.has(n.kind))}function vg(e,t,n,r){let i=ag(e,`arch/`+t+n,e=>sg(e,t,n)),a=new O(i,ig(e),r.length),o=new E;return r.forEach((t,n)=>{a.setMatrixAt(n,t);for(let n of[-2.6,2.6])e.lamps.push([...o.set(n,4.9,0).applyMatrix4(t),1.6,1.45,1.25,16])}),a.instanceMatrix.needsUpdate=!0,a.computeBoundingSphere(),a}function yg(e,t){let n=[...new Set(t.map(e=>e.label))],r=[],i=[],a=new E;for(let{label:e,pose:o}of t){let t=1-n.indexOf(e)/n.length,s=t-1/n.length;for(let e of[-1,1])for(let[n,c]of[[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]])a.set((n-.5)*7.2*e,og+(c-.5)*.6,.236*e).applyMatrix4(o),r.push(a.x,a.y,a.z),i.push(n,c?t:s)}let o=new N;o.setAttribute(`position`,new A(r,3)),o.setAttribute(`uv`,new A(i,2));let s=new F(o,bg(e,n));return s.userData.ownsGeo=!0,s}function bg(e,t){let n=e.materials.get(`gate-boards`);n||(n=new le,n.onBeforeCompile=e=>{e.fragmentShader=e.fragmentShader.replace(`#include <opaque_fragment>`,`outgoingLight *= mix(3.2, 1.7, climate.w);
#include <opaque_fragment>`)},e.materials.set(`gate-boards`,n));let r=t.join(`|`);if(n.userData.names===r)return n;n.userData.names=r;let i=1024,a=Math.min(96,Math.floor(4096/t.length)),o=document.createElement(`canvas`);o.width=i,o.height=a*t.length;let s=o.getContext(`2d`);s.fillStyle=`#0b0d10`,s.fillRect(0,0,i,o.height),s.textAlign=`center`,s.textBaseline=`middle`,s.font=`900 ${Math.round(a*.854)}px Barlow, 'Arial Narrow', sans-serif`,s.letterSpacing=`14px`,s.fillStyle=`#fff6e2`,t.forEach((e,t)=>s.fillText(e,519,(t+.5)*a+5)),s.fillStyle=`rgba(0,0,0,.34)`;for(let e=0;e<i;e+=6)s.fillRect(e,0,2,o.height);for(let e=0;e<o.height;e+=6)s.fillRect(0,e,i,2);let c=new un(o);return c.colorSpace=mt,c.anisotropy=4,e.textures.get(`gate-boards`)?.dispose(),e.textures.set(`gate-boards`,c),n.map=c,n}var xg=14.5,Sg=14,Cg=5.6,wg=[{at:[-2.87,5.32,0],u:[.71,0,0],v:[0,0,6.1],n:[0,-1,0],glow:[6.2,6,5.8]},{at:[2.87,5.32,0],u:[.71,0,0],v:[0,0,6.1],n:[0,-1,0],glow:[6.2,6,5.8]},{at:[14.42,2.55,1.4],u:[0,0,6],v:[0,1.95,0],n:[-1,0,0],glow:[1.75,2,2.45]},{at:[-1.6,2.36,-13.55],u:[7.6,0,0],v:[0,0,.11],n:[0,-1,0],glow:[34,23,14]},{at:[-14.4,3.2,-1.2],u:[0,0,4.6],v:[0,.5,0],n:[1,0,0],glow:[3.1,3.1,3.3]}],Tg={plain:0,floor:1,metal:2,glow:3,rubber:4,ribbed:5,wall:6};function Eg(e,t){let n=(e,n,r,i,a,o)=>t.push([e-i/2,n-a/2,r-o/2,e+i/2,n+a/2,r+o/2]);e.skin(`#8b9198`,`metal`).ring(0,0,0,[[3.02,.004],[3.03,.016],[3.13,.016],[3.14,.004]],72);for(let t=0;t<48;t++){let n=t%4==0;e.skin(n?`#ff9a3c`:`#7d848c`,n?`glow`:`metal`).at([Math.sin(t*Math.PI/24)*2.9,.011,Math.cos(t*Math.PI/24)*2.9],[t*Math.PI/24],()=>e.box(0,0,0,.035,.012,n?.17:.08))}for(let t=0;t<9;t++){let n=-9.2+t*1.9;if(t!==3&&t!==6){e.skin(`#23272d`).box(n,.5,-13.05,1.84,.8,.86,.015);for(let r=0;r<4;r++){let i=.22+r*.19;e.skin(t%3==1?`#c2521f`:`#363c44`).box(n,i,-12.61,1.74,.17,.03,.008),e.skin(`#b9bfc5`,`metal`).box(n,i+.05,-12.575,1.1,.018,.035)}}else for(let t of[-1,1])e.skin(`#4a5058`,`metal`).box(n+t*.86,.5,-13.05,.06,.8,.8);e.skin(`#17191d`).box(n,.06,-13,1.84,.1,.74)}n(-1.6,.5,-13.05,17,.9,.86),e.skin(`#8a5a34`).box(-1.6,.945,-13.02,17.2,.07,.98,.015),e.skin(`#9aa1a8`,`metal`).box(-1.6,.945,-12.525,17.2,.075,.012),e.skin(`#2d3238`).box(-1.6,1.58,-13.93,17.1,1.16,.05),e.skin(`#14161a`).box(-1.6,2.45,-13.68,15.6,.1,.5),e.skin(`#ffd9b0`,`glow`).box(-1.6,2.385,-13.62,15.2,.03,.2);for(let t=0;t<26;t++){let n=-9.6+t*.63,r=t*7%5;if(!(Math.abs(n+1.6)<.3)){if(e.skin(r===3?`#c2521f`:`#c3c9ce`,r===3?`plain`:`metal`),r===0)e.tube([[n,1.32,-13.86],[n,1.84,-13.86]],.014).ring(n,1.86,-13.875,[[.022,0],[.05,0],[.05,.02],[.022,.02]],10);else if(r===1)for(let t=0;t<5;t++)e.box(n-.16+t*.08,1.7200000000000002-t*.035,-13.87,.022,.42-t*.06,.014);else r===2?e.box(n,1.82,-13.85,.26,.085,.07,.012).box(n,1.56,-13.86,.035,.46,.03):r===3?e.lathe(n,1.34,-13.86,[[.02,0],[.026,.02],[.026,.22],[.012,.25]],8).skin(`#c3c9ce`,`metal`).tube([[n,1.58,-13.86],[n,1.8800000000000001,-13.86]],.009):e.tube(Array.from({length:13},(e,t)=>[n+Math.sin(t*Math.PI/6)*.15,1.62+Math.cos(t*Math.PI/6)*.15,-13.86]),.02)}}for(let t=0;t<6;t++){let n=-8.1+t*2.6;e.skin(t%2?`#30363d`:`#3b424a`).box(n,3.02,-13.68,2.52,.98,.5,.015),e.skin(`#16181b`).box(n,3.02,-13.425,.012,.94,.008),e.skin(`#b9bfc5`,`metal`).box(n-.12,2.72,-13.41,.02,.22,.03).box(n+.12,2.72,-13.41,.02,.22,.03)}n(-1.6,2.75,-13.68,15.6,1.5,.5),e.skin(`#3b6ea5`).box(-7.3,1.08,-12.75,.2,.2,.3,.02).box(-7.3,1.24,-12.62,.3,.13,.08,.015).box(-7.3,1.24,-12.8,.3,.13,.08,.015),e.skin(`#b9bfc5`,`metal`).tube([[-7.3,1.12,-12.5],[-7.3,1.12,-12.3]],.022).tube([[-7.48,1.12,-12.3],[-7.12,1.12,-12.3]],.012),e.skin(`#8f969d`,`metal`).box(-3.4,1.2,-13.05,.74,.36,.52,.03);for(let t=0;t<4;t++)e.skin(`#c2521f`).box(-3.66+t*.175,1.43,-13.05,.15,.11,.4,.02),e.skin(`#d8dde1`,`metal`).tube([[-3.66+t*.175,1.24,-12.8],[-3.66+t*.175,1.2,-12.66],[-3.66+t*.175,1.06,-12.6]],.035,8);e.skin(`#101215`).box(2.7,1.42,-13.3,1,.58,.04,.01).box(2.7,1.06,-13.32,.08,.2,.05).box(2.7,.99,-13.28,.36,.02,.22),e.skin(`#3d6f8c`,`glow`).box(2.7,1.42,-13.275,.95,.53,.005),e.skin(`#e8b13a`).box(4.9,1.1,-13,.44,.24,.34,.02).skin(`#d6dade`).box(5.5,1.08,-13.05,.34,.2,.3,.02).box(5.52,1.25,-13.05,.28,.14,.26,.02);let r=(t,n,r,i,a)=>e.at([t,n,r],i,()=>{if(e.skin(`#1b1c1e`,`rubber`).ring(0,0,0,[[.21,-.1],[.25,-.125],[.31,-.125],[.335,-.1],[.337,-.03],[.322,-.025],[.322,.025],[.337,.03],[.335,.1],[.31,.125],[.25,.125],[.21,.1]],26,{crease:.7}),a){e.skin(a,`metal`).ring(0,0,0,[[.212,-.1],[.195,-.08],[.19,.06],[.2,.1],[.212,.1]],26);for(let t=0;t<5;t++)e.at([0,.05,0],[t*Math.PI*.4],()=>e.box(0,0,.11,.055,.035,.18,.01));e.lathe(0,.03,0,[[.05,0],[.05,.045],[0,.05]],12)}});for(let e of[0,1])for(let t=0;t<9;t++)e*9+t!==13&&r(-13.86,.52+e*.92,-5.1+t*.84,[0,0,-Math.PI/2],[`#c9ced3`,``,`#c98a3a`,``,`#3c4148`][(t+e*2)%5]);for(let t of[-5.6,-3.1,-.6,1.9,2.3])e.skin(`#c2521f`).box(-14.2,1,t,.06,2,.06).box(-13.5,1,t,.06,2,.06);for(let t of[.2,1.12])for(let n of[-14.05,-13.66])e.skin(`#8f969d`,`metal`).tube([[n,t,-5.65],[n,t,2.35]],.024);n(-13.86,.52,-1.65,.7,.7,7.6),n(-13.86,1.44,-1.65,.7,.7,7.6),e.at([-10.6,0,6.2],[.5],()=>{e.skin(`#c2521f`).box(0,.52,0,.92,.72,.5,.025);for(let t=0;t<5;t++)e.skin(`#a64318`).box(0,.25+t*.135,.255,.84,.12,.02,.006).skin(`#d0d5da`,`metal`).box(0,.29+t*.135,.275,.6,.014,.02);e.skin(`#17191c`,`rubber`).box(0,.9,0,.94,.04,.52,.012);for(let[t,n]of[[-.36,-.18],[.36,-.18],[-.36,.18],[.36,.18]])e.at([t,.08,n],[0,0,Math.PI/2],()=>e.lathe(0,-.02,0,[[.03,0],[.08,0],[.08,.04],[.03,.04]],12));e.skin(`#b9bfc5`,`metal`).tube([[-.5,.78,-.18],[-.58,.82,-.18],[-.58,.82,.18],[-.5,.78,.18]],.014)}),n(-10.6,.5,6.2,.95,.95,.75);for(let e=0;e<4;e++)r(-12.4,.125+e*.252,11.6,[e*.7],``);for(let e=0;e<3;e++)r(-11.5,.125+e*.252,12.2,[e*.4],``);n(-12.4,.5,11.6,.62,1,.62),n(-11.5,.38,12.2,.62,.75,.62),e.skin(`#b5261e`).lathe(-13.9,.72,7.9,[[.085,0],[.09,.02],[.09,.42],[.03,.5]],14).skin(`#17191c`).tube([[-13.9,1.24,7.9],[-13.82,1.26,7.96],[-13.78,1,8.02]],.014).box(-13.9,1.24,7.9,.08,.05,.05),e.skin(`#4b525a`,`ribbed`).box(1,2.1,13.92,7.4,4.2,.06),e.skin(`#2a2e34`).box(1,4.42,13.72,8,.5,.5,.03);for(let t of[-2.8,4.8])e.skin(`#e3a13a`).box(t,2.1,13.84,.16,4.2,.2,.02);for(let t=0;t<3;t++)e.skin([`#3b424a`,`#30363d`,`#c2521f`][t]).box(8.2+t*1.12,1.05,13.55,1.06,2.1,.7,.02).skin(`#b9bfc5`,`metal`).box(8.55+t*1.12,1.1,13.19,.025,.3,.03);n(9.3,1.05,13.55,3.3,2.1,.7),e.skin(`#c6e0ff`,`glow`).box(14.47,2.55,1.4,.02,3.9,12);for(let t=0;t<=8;t++)e.skin(`#59616a`,`metal`).box(14.42,2.55,-4.6+t*1.5,.14,4,.075,.012);for(let t=0;t<=5;t++)e.box(14.43,.6+t*.78,1.4,.12,.07,12.1,.012);e.skin(`#22262b`).box(14.4,.3,1.4,.2,.56,12.2,.015),e.skin(`#e9efff`,`glow`).box(-14.44,3.2,-1.2,.02,1,9.2),e.skin(`#59616a`,`metal`).box(-14.42,3.73,-1.2,.12,.06,9.32).box(-14.42,2.67,-1.2,.12,.06,9.32).box(-14.42,3.2,-5.83,.12,1.1,.06).box(-14.42,3.2,3.43,.12,1.1,.06);for(let[t,r]of[[-14.2,-13.7],[14.2,-13.7],[-14.2,13.7],[14.2,13.7],[14.2,-6.3],[-14.2,5.2]])e.skin(`#3a4047`).box(t,2.8,r,.5,5.6,.5,.03),e.skin(`#e3a13a`).box(t,.55,r,.52,1.1,.52,.03),n(t,2.8,r,.5,5.6,.5);e.skin(`#8f969d`,`metal`);for(let t=0;t<3;t++)e.tube([[-14,4.7+t*.14,-13.85+t*.02],[14,4.7+t*.14,-13.85+t*.02]],.045,8)}function e_(e){for(let t of[-2.87,2.87]){e.skin(`#fff8ee`,`glow`).face([[t-.71,5.32,-6.1],[t+.71,5.32,-6.1],[t+.71,5.32,6.1],[t-.71,5.32,6.1]]),e.skin(`#2b2f35`);for(let n of[-1,1])e.box(t+n*.75,5.35,0,.08,.16,12.36,.01).box(t,5.35,n*6.14,1.58,.16,.08,.01)}e.skin(`#22262b`);for(let t=-2;t<=2;t++)e.box(0,5.48,t*5.4+1.35,29,.22,.16);e.skin(`#6d757d`,`metal`).tube([[-9,5,-14],[-9,5,14]],.3,16)}var t_=(e,t)=>[e[1]*t[2]-e[2]*t[1],e[2]*t[0]-e[0]*t[2],e[0]*t[1]-e[1]*t[0]],n_=(e,t)=>e[0]*t[0]+e[1]*t[1]+e[2]*t[2];function r_(e,t,n,r){for(let{at:i,u:a,v:o,n:s,glow:c}of wg){let l=[i[0]-e[0],i[1]-e[1],i[2]-e[2]];if(n_(l,s)>-.001)continue;let u=0,d=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([e,t])=>{let n=[0,1,2].map(n=>l[n]+a[n]*e+o[n]*t),r=Math.hypot(...n);return n.map(e=>e/r)});for(let e=0;e<4;e++){let n=d[e],r=d[(e+1)%4],i=t_(n,r),a=Math.hypot(...i);a>1e-6&&(u+=Math.acos(Math.max(-1,Math.min(1,n_(n,r))))*n_(i,t)/a)}u=Math.abs(u)/(2*Math.PI);let f=[-1,-.5,0,.5,1].reduce((e,n)=>e+Math.max(0,Math.sign(n_([0,1,2].map(e=>l[e]+(Math.hypot(...a)>Math.hypot(...o)?a:o)[e]*n),t))),0)/5;if(u*f<5e-4)continue;let p=0,m=Math.hypot(...a)>Math.hypot(...o),h=m?a:o,g=m?o:a;for(let t=0;t<10;t++){let r=(t+.5)/5-1,i=t%2?.5:-.5,a=[0,1,2].map(e=>l[e]+h[e]*r+g[e]*i);p+=+!n.some(t=>i_(e,a,t))}for(let e=0;e<3;e++)r[e]+=c[e]*u*f*p/10}}function i_(e,t,n){let r=.004,i=.98;for(let a=0;a<3;a++){if(Math.abs(t[a])<1e-6){if(e[a]<=n[a]||e[a]>=n[a+3])return!1;continue}let o=(n[a]-e[a])/t[a],s=(n[a+3]-e[a])/t[a];if(r=Math.max(r,Math.min(o,s)),i=Math.min(i,Math.max(o,s)),r>=i)return!1}return!0}function a_(e,t){let{position:n,normal:r}=e.attributes,i=new Float32Array(n.count*3),a=new Map;for(let e=0;e<n.count;e++){let o=[r.getX(e),r.getY(e),r.getZ(e)],s=[n.getX(e)+o[0]*.02,n.getY(e)+o[1]*.02,n.getZ(e)+o[2]*.02],c=s.map(e=>Math.round(e*14)).join()+o.map(e=>Math.round(e*3)).join(),l=a.get(c);if(!l){l=[0,0,0],r_(s,o,t,l);let e=.55+.45*Math.min(1,s[1]/.9+Math.max(0,o[1]));for(let t of[xg-Math.abs(s[0]),Sg-Math.abs(s[2])])e*=1-.4*Math.exp(-Math.max(0,t)/.7);for(let n of t){let t=Math.hypot(...[0,1,2].map(e=>Math.max(n[e]-s[e],0,s[e]-n[e+3])));t>0&&(e*=1-.5*Math.exp(-t/.22))}let n=.5+.5*o[1];for(let t=0;t<3;t++)l[t]+=e*(.26+.14*n)*[1,.99,1.02][t];a.set(c,l)}i.set(l,e*3)}return e.setAttribute(`light`,new j(i,3)),e}function o_(e){let t=[],n=[],r=[],i=[],a=e?.75:.42,o=(e,o,s,c,l,u)=>{let d=Math.hypot(...o),f=Math.hypot(...s),p=Math.ceil(d/a),m=Math.ceil(f/a),h=t.length/3,g=new P(l).getHex();for(let i=0;i<=m;i++)for(let a=0;a<=p;a++)t.push(...[0,1,2].map(t=>e[t]+o[t]*a/p+s[t]*i/m)),n.push(...c),r.push(g>>16&255,g>>8&255,g&255,Tg[u]);for(let e=0;e<m;e++)for(let t=0;t<p;t++){let n=h+e*(p+1)+t;i.push(n,n+1,n+p+2,n,n+p+2,n+p+1)}},s=()=>{let e=new N;return e.setAttribute(`position`,new A(t.splice(0),3)),e.setAttribute(`normal`,new A(n.splice(0),3)),e.setAttribute(`paint`,new xe(r.splice(0),4,!0)),e.setIndex(i.splice(0)),e};o([-14.5,0,Sg],[2*xg,0,0],[0,0,-28],[0,1,0],`#5a5f66`,`floor`);let c=s();o([-14.5,0,-14],[2*xg,0,0],[0,Cg,0],[0,0,1],`#8a9097`,`wall`),o([xg,0,Sg],[-2*xg,0,0],[0,Cg,0],[0,0,-1],`#8a9097`,`wall`),o([-14.5,0,Sg],[0,0,-28],[0,Cg,0],[1,0,0],`#8a9097`,`wall`),o([xg,0,-14],[0,0,28],[0,Cg,0],[-1,0,0],`#8a9097`,`wall`);let l=s();return o([-14.5,Cg,-14],[2*xg,0,0],[0,0,28],[0,-1,0],`#2b2f34`,`ribbed`),{floor:c,walls:l,roof:s()}}var s_=`
  attribute vec4 paint;
  attribute vec3 light;
  varying vec3 vSpot, vWay, vFace, vPaint, vGlow;
  flat varying int vKind;
  void main() {
    vSpot = position;
    vWay = position - cameraPosition;
    vFace = normal;
    vPaint = pow(paint.rgb, vec3(2.2));
    vGlow = light;
    vKind = int(paint.a * 255. + .5);
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
  }`,c_=`
  #include <common>
  #define USE_FOG
  #include <fog_pars_fragment>
  uniform sampler2D grain, lettering;
  uniform vec3 panelAt[5], panelU[5], panelV[5], panelN[5], panelGlow[5];
  varying vec3 vSpot, vWay, vFace, vPaint, vGlow;
  flat varying int vKind;
  #ifdef FLOOR
    uniform sampler2D mirror;
    uniform bool hasMirror;
    uniform mat4 mirrorMatrix;
  #endif
  // What a ray meets in this room: walls in soft light and the five panels,
  // blurred by the roughness of the surface that mirrors them.
  vec3 roomAt(vec3 from, vec3 ray, float rough) {
    vec3 t3 = (sign(ray) * vec3(${xg}, ${(Cg/2).toFixed(2)}, ${Sg}.) - (from - vec3(0., ${(Cg/2).toFixed(2)}, 0.))) / ray;
    float t = min(t3.x, min(t3.y, t3.z));
    vec3 hit = from + ray * t;
    vec3 seen = mix(vec3(.030, .032, .036), vec3(.13, .135, .145), smoothstep(1., 1.5, hit.y)) * (1. - .55 * smoothstep(4.6, 5.6, hit.y));
    for (int i = 0; i < 5; i++) {
      float along = dot(ray, panelN[i]);
      if (along > -.001) continue;
      float s = dot(panelAt[i] - from, panelN[i]) / along;
      if (s < 0.) continue;
      vec3 q = from + ray * s - panelAt[i];
      vec2 size = vec2(length(panelU[i]), length(panelV[i])), at = abs(vec2(dot(q, panelU[i]), dot(q, panelV[i])) / size);
      vec2 soft = vec2(.02 + rough * s * .9), low = clamp((at + size) / soft * .5 + .5, 0., 1.), high = clamp((at - size) / soft * .5 + .5, 0., 1.);
      vec2 cover = low - high;
      seen += panelGlow[i] * cover.x * cover.y * min(vec2(1.), size / soft).x * min(1., size.y / soft.y);
    }
    return seen;
  }
  void main() {
    vec3 ray = normalize(vWay), n = normalize(vFace), colour = vPaint;
    vec3 streak = texture2D(grain, vec2((vSpot.x + vSpot.z) * .11, vSpot.y * .05)).rgb;
    vec3 spots = texture2D(grain, (vSpot.xz + vSpot.y * vec2(.61, .37)) * .13).rgb;
    float rough = .55, shine = .04;
    vec3 light = vGlow;
    if (vKind == ${Tg.glow}) {
      // The large front is frosted glass: brighter in the middle of each pane.
      colour *= vSpot.x > 14. ? 1.55 + .5 * smoothstep(.2, 4., vSpot.y) : vSpot.y < .1 ? 1.5 : vSpot.y > 5. ? 4.5 : 2.6;
      gl_FragColor = vec4(presentColour(colour), 1.);
      return;
    }
    if (vKind == ${Tg.metal}) { rough = .28 + .16 * spots.g; shine = .62; colour *= .55; }
    else if (vKind == ${Tg.rubber}) { rough = .7; shine = .03; }
    else if (vKind == ${Tg.ribbed}) {
      float way = abs(n.y) > .5 ? vSpot.z * 3.4 : vSpot.y * 8.2, wide = fwidth(way), wave = cos(way * 6.2832);
      n = normalize(n + (abs(n.y) > .5 ? vec3(0., 0., 1.) : vec3(0., 1., 0.)) * sin(way * 6.2832) * .35 * smoothstep(.8, .2, wide));
      light *= 1. + .28 * wave * smoothstep(.7, .2, wide);
      rough = .42;
    }
    #ifdef FLOOR
      // Ground and sealed concrete with joints, a walkway and a dark table.
      float far = length(vSpot.xz), joint = 1e3;
      vec2 cell = vSpot.xz / 4.6 + .5, line = abs(fract(cell) - .5) * 4.6, edge = fwidth(vSpot.xz);
      line = 2.3 - line;
      float cut = max(smoothstep(.012 + edge.x, .0, line.x) / (1. + edge.x * 40.), smoothstep(.012 + edge.y, .0, line.y) / (1. + edge.y * 40.));
      vec3 fine = texture2D(grain, vSpot.xz * 1.9).rgb, cloud = texture2D(grain, vSpot.xz * .035).rgb;
      colour *= .72 + .34 * cloud.r + .22 * (spots.r - .5) + .20 * (fine.g - .5) * smoothstep(.03, .005, edge.x);
      float table = smoothstep(3.02 + edge.x, 3.02, far);
      colour = mix(colour, vec3(.030, .033, .038) * (.85 + .3 * fine.g), table);
      cut *= 1. - table;
      vec2 box = abs(vSpot.xz - vec2(0., 0.)) - vec2(5.9, 6.6);
      float lane = max(box.x, box.y), stripe = smoothstep(.055 + edge.x, .055, abs(lane)) * (1. - table);
      stripe *= smoothstep(.16, .34, spots.b * .6 + fine.r * .5);
      colour = mix(colour, vec3(.62, .30, .06), stripe * .85);
      colour *= 1. - .6 * cut;
      rough = mix(.13 + .13 * spots.g + .06 * cloud.g, .34 + .10 * fine.g, table);
      shine = mix(.075, .05, table) * (1. - .7 * cut);
      if (!hasMirror) rough = mix(.30, .42, table);
      if (hasMirror) n = normalize(n + vec3(fine.r - .5, 0., fine.b - .5) * .012);
      light *= mix(1., sunVisible(), .30);
    #else
      if (vKind == ${Tg.plain}) colour *= .84 + .24 * streak.r + .10 * spots.g;
      if (vKind == ${Tg.wall}) {
        // Gloss paint up to the elbow, a line, then rendered wall.
        float rise = fwidth(vSpot.y) + .003, low = smoothstep(1.22 + rise, 1.22, vSpot.y);
        colour *= .80 + .28 * streak.r + .12 * spots.g;
        colour = mix(colour, vec3(.034, .038, .045), low);
        colour = mix(colour, vec3(.60, .25, .05), smoothstep(.045 + rise, .045, abs(vSpot.y - 1.26)));
        rough = mix(.75, .30, low);
        light *= mix(1., .72 + .28 * smoothstep(0., .35, vSpot.y), low);
      }
      // Lettering above the cupboards, cut from sheet metal and lit from behind.
      if (vSpot.z < -13.985 && vSpot.y > 3.72 && vSpot.y < 4.62 && abs(vSpot.x + 1.6) < 3.6) {
        vec4 sign = texture2D(lettering, vec2((vSpot.x + 1.6) / 7.2 + .5, (vSpot.y - 3.72) / .9));
        light += vec3(2.4, 1.5, .8) * sign.g * .8;
        colour = mix(colour, vec3(1.), sign.r);
        light = mix(light, vec3(2.3, 2.1, 1.9), sign.r);
      }
    #endif
    vec3 bounce = reflect(ray, n);
    float grazing = pow(1. - max(0., -dot(ray, n)), 5.), f = shine + (1. - shine) * grazing * (1. - rough);
    vec3 seen = roomAt(vSpot + n * .01, bounce, rough);
    #ifdef FLOOR
      if (hasMirror) {
        vec4 at = mirrorMatrix * vec4(vSpot, 1.);
        vec2 uv = at.xy / at.w * .5 + .5, texel = 1. / vec2(textureSize(mirror, 0));
        // Wider the further the mirrored thing stands above the floor. The
        // height is unknown, so the blur follows the grazing angle.
        float blur = rough * 24.;
        vec3 sum = vec3(0.);
        float turn = 6.2832 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))));
        for (int i = 0; i < 14; i++) {
          float r = sqrt((float(i) + .5) / 14.), a = float(i) * 2.399 + turn;
          vec3 s = texture2D(mirror, uv + vec2(cos(a), sin(a) * 1.6) * r * blur * texel).rgb;
          sum += min(s, vec3(6.));
        }
        seen = sum / 14.;
      }
    #endif
    vec3 tint = vKind == ${Tg.metal} ? mix(vPaint * 1.2, vec3(1.), .25) : vec3(1.);
    gl_FragColor = vec4(presentColour(colour * light + seen * f * tint * mix(1., min(1., dot(vGlow, vec3(1.2))), .5)), 1.);
  }`,l_=`
  uniform highp sampler2DShadow sunDepth[2];
  float sunVisible() {
    if (sunShadow.x < .5) return 1.;
    vec3 at = (sunMatrix[0] * vec4(vSpot, 1.)).xyz;
    vec2 texel = 1. / vec2(textureSize(sunDepth[0], 0));
    float lit = 0.;
    for (int i = 0; i < 9; i++) {
      float r = sqrt((float(i) + .5) / 9.), a = float(i) * 2.399;
      lit += texture(sunDepth[0], at + vec3(vec2(cos(a), sin(a)) * r * 9. * texel, -.0004));
    }
    return lit / 9.;
  }`;function u_(){let e=document.createElement(`canvas`);e.width=1024,e.height=128;let t=e.getContext(`2d`);t.fillRect(0,0,1024,128),t.textAlign=`center`,t.textBaseline=`middle`,t.font=`900 92px Barlow, 'Arial Narrow', sans-serif`,t.globalCompositeOperation=`lighter`,t.fillStyle=`#0f0`;for(let e of[26,12])t.filter=`blur(${e}px)`,t.fillText(`BUILD & RACE`,512,66);t.filter=`none`,t.fillStyle=`#f00`,t.fillText(`BUILD & RACE`,512,66);let n=new un(e);return n.anisotropy=4,n}function d_(e){let t=!!e.store?.light,n=new M,r=[],i=new rg(t,Tg),a=new rg(t,Tg);Eg(i,r),e_(a);let{floor:o,walls:s,roof:c}=o_(t),l=u_();e.textures.set(`garage-lettering`,l);let u=e=>({value:wg.map(t=>new E(...t[e]))}),d={...ir(),grain:{value:mi(e)},lettering:{value:l},panelAt:u(`at`),panelU:u(`u`),panelV:u(`v`),panelN:u(`n`),panelGlow:u(`glow`)},f={mirror:{value:null},hasMirror:{value:!1},mirrorMatrix:{value:new k},mirrorPlane:{value:new yt}},p=new pn({uniforms:d,vertexShader:s_,fragmentShader:c_}),m=new pn({uniforms:{...d,...f},vertexShader:s_,defines:{FLOOR:1},fragmentShader:c_.replace(`  void main() {`,l_+`
  void main() {`)});m.userData.weather=f;let h=(e,t,i=r)=>{let a=new F(a_(e,i),t);return a.matrixAutoUpdate=!1,a.userData.ownsGeo=a.userData.ownsMat=!0,n.add(a),a},g=h(o,m);h(s,p),h(i.build(),p);let _=[h(c,p),h(a.build(),p)];return n.userData={floor:g,look(e){for(let t of _)t.visible=e.position.y<4.6}},n}function f_(e,t,n,r){let i=e.stack??=hl(e,`coast`),a=i.layer,o=new ge({vertexColors:!0,side:2});t&&(o.defines.COURSE_SURFACES=1),e.store?.light&&(o.defines.LEAN=1),e.roadWear??=e.store?.array(`roadwear`,[`roadwear.s`],{fill:()=>[0,0,128,0],single:!0})??{value:null};let s=o.userData.weather={grain:{value:mi(e)},wear:e.roadWear,mirror:{value:null},hasMirror:{value:!1},mirrorPlane:{value:new yt},mirrorMatrix:{value:new k},tailLeft:{value:new E},tailRight:{value:new E},tailLight:{value:0},wetness:{get value(){return I.climate[0]}}};return o.customProgramCacheKey=()=>`road/`+i.key,o.onBeforeCompile=e=>{Object.assign(e.uniforms,s,i.uniforms,{roadColour:{value:new P(n.road)},gravelColour:{value:new P(`#a78a6c`)},dust:{value:new P(n.dust??`#8d8576`)},asphaltTone:{value:new P(n.asphalt??`#4b4b4d`)},edgePaint:{value:new P(`#e4e2d8`)},centrePaint:{value:new P(n.stripe).lerp(new P(`#e2b23a`),.35)},straightKerb:{value:new P(n.trim).lerp(new P(n.edge),.5)},bendKerb:{value:new P(r).lerp(new P(`#fff3d8`),.5)}}),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
        #ifdef COURSE_SURFACES
          attribute float pavement;
        #endif
        attribute vec4 roadFinish;
        attribute vec3 marking;
        varying vec3 vMarking;
        varying vec4 vRoadFinish;
        varying vec3 vRoad;`).replace(`#include <color_vertex>`,`#include <color_vertex>
        vRoad = position;
        #ifdef COURSE_SURFACES
          vRoad.y += pavement * 0.;
        #endif
        vMarking = marking;
        vRoadFinish = roadFinish;`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>
        varying vec4 vRoadFinish;
        varying vec3 vRoad;
        varying vec3 vMarking;
        uniform vec3 roadColour, gravelColour, dust, asphaltTone, edgePaint, centrePaint, straightKerb, bendKerb;
        uniform sampler2D grain, wear, mirror;
        uniform bool hasMirror;
        uniform vec4 mirrorPlane;
        uniform mat4 mirrorMatrix;
        uniform vec3 tailLeft, tailRight;
        uniform float tailLight;
        ${_l(i.count)}

        // Fraction of a pixel covered by a stripe. A subpixel stripe keeps
        // its energy instead of switching between full brightness and zero.
        float stripe(float offset, float width, float span) {
          return clamp((.5 * (width + span) - abs(offset)) / span, 0., min(1., width / span));
        }
        // Expanding ring where a drop hits the film: slope along the radius.
        vec2 splash(vec2 uv) {
          vec2 cell = floor(uv);
          vec3 seed = textureLod(grain, (cell * 13. + .5) / 256., 0.).rgb;
          float age = fract(climate.z * 1.7 + seed.b);
          vec2 away = fract(uv) - .2 - .6 * fract(seed.rg * 6.);
          float radius = length(away), ring = (radius - .24 * age) * 34.;
          return away / max(radius, .01) * ring * exp(-ring * ring) * (1. - age) * step(.42, seed.g);
        }
        float lamp(vec3 source) {
          vec3 delta = (vRoad - source) * vec3(1.6, 2., 1.6);
          return 1. / (1. + dot(delta, delta));
        }`).replace(`#include <map_fragment>`,`
        vec3 dx = dFdx(vRoad), dy = dFdy(vRoad);
        vec3 flatNormal = normalize(cross(dx, dy));
        flatNormal *= sign(dot(flatNormal, cameraPosition - vRoad) + 1e-6);
        float distanceToEye = length(vAirRay);
        vec3 noise = texture(grain, vRoad.xz * .0173).rgb, fine = texture(grain, vRoad.xz * .13).rgb;
        bool upward = flatNormal.y > .55;
        bool tarmac = upward && distance(vColor.rgb, roadColour) < .004;
        bool loose = upward && distance(vColor.rgb, gravelColour) < .004;
        bool kerb = vRoadFinish.z > 0. && vMarking.y == 0. && upward;
        float lateral = abs(2. * vRoadFinish.y - 1.);
        // Red: cracks, green: tar seams, blue: repaired patches, alpha: dips.
        vec4 worn = texture(wear, vRoad.xz / 24.);
        #ifndef LEAN
          vec2 turned = mat2(.8, .6, -.6, .8) * vRoad.xz / 37.;
          vec4 broad = texture(wear, turned);
          worn.a = mix(worn.a, broad.a, .5);
          worn.r = max(worn.r * smoothstep(.40, .62, noise.r), broad.r * .5 * smoothstep(.55, .7, noise.g));
          worn.g *= smoothstep(.45, .5, noise.g + .1);
        #else
          worn.r *= smoothstep(.40, .62, noise.r);
        #endif
        // Boost, brake and conveyor strips are a coloured coat on the same asphalt.
        bool coated = upward && !tarmac && !loose && vMarking.y > 0. && dot(vColor.rgb, vec3(.333)) < .4;
        // Smooth tar would mirror the low sun as a pale blot.
        const float tarShine = .8;
        float lane = 0., polish = 0.;
        Skin skin;
        if (tarmac || coated) {
          skin = skinAt(${a(`asphalt`)}, vRoad, dx, dy, vec3(0., 1., 0.), .42, .9);
          #ifndef LEAN
            // A second, turned copy breaks up the repeat of the photograph.
            vec3 q = vec3(dot(vRoad.xz, vec2(.77, .64)), 0., dot(vRoad.xz, vec2(-.64, .77)));
            vec3 qx = vec3(dot(dx.xz, vec2(.77, .64)), 0., dot(dx.xz, vec2(-.64, .77)));
            vec3 qy = vec3(dot(dy.xz, vec2(.77, .64)), 0., dot(dy.xz, vec2(-.64, .77)));
            Skin other = skinAt(${a(`cracked`)}, q, qx, qy, vec3(0., 1., 0.), .21, .8);
            skin = mixSkin(skin, other, smoothstep(.38, .66, noise.g + (fine.r - .5) * .4) * .75);
          #endif
          vec3 stone = skin.albedo / layerMean[${a(`asphalt`)}];
          float grey = dot(stone, vec3(.333));
          stone = mix(vec3(grey), stone, .5);
          // Bright chips stand out up close and average out with distance.
          stone = mix(stone, stone * stone, .55 * (1. - smoothstep(6., 40., distanceToEye)));
          float patched = (worn.b - .5) * 2.;
          float tone = (.80 + .44 * noise.r) * (1. + .20 * (fine.g - .5));
          tone *= 1. + .30 * patched * smoothstep(.02, .1, abs(patched));
          lane = 1. - smoothstep(.05, .21, abs(lateral - .37 + (noise.b - .5) * .06));
          polish = lane * (.55 + .45 * noise.g);
          tone *= 1. - .30 * polish;
          // Dust and washed-out grit collect outside the racing line.
          float shoulder = smoothstep(.72, .99, lateral + (fine.r - .5) * .22 + (noise.g - .5) * .2);
          skin.albedo = asphaltTone * stone * tone;
          skin.albedo = mix(skin.albedo, dust * (.45 + .4 * grey), shoulder * .62);
          skin.albedo *= (1. - .62 * worn.r) * (1. - .70 * worn.g);
          skin.rough = clamp(.80 + (skin.rough - .8) * .8 - .14 * polish - .34 * worn.g + .1 * shoulder, tarShine, 1.);
          skin.cavity *= 1. - .5 * worn.r;
          if (coated) {
            // Rubbed through on the stones and in the wheel tracks.
            float film = .90 - .55 * smoothstep(.50, .78, fine.r * .45 + skin.height * .40 + .30 * polish) - .5 * worn.r - .35 * shoulder;
            skin.albedo = mix(skin.albedo, vColor.rgb * (.85 + .55 * grey) * (.8 + .4 * noise.g), clamp(film, 0., 1.));
            skin.rough = mix(skin.rough, .62, .6 * film);
          }
        } else if (loose) {
          skin = skinAt(${a(`gravel`)}, vRoad, dx, dy, vec3(0., 1., 0.), .5, 1.25);
          skin.albedo *= vColor.rgb / layerMean[${a(`gravel`)}] * (.7 + .5 * noise.r);
        } else if (kerb) {
          skin = skinAt(${a(`concrete`)}, vRoad, dx, dy, vec3(0., 1., 0.), .55, .8);
          skin.albedo = skin.albedo / layerMean[${a(`concrete`)}];
        } else {
          skin = skinAt(${a(`concrete`)}, vRoad, dx, dy, flatNormal, .38, 1.);
          // Drip stains run down the side of the deck.
          float drip = texture(grain, vec2((vRoad.x + vRoad.z) * .09, vRoad.y * .02)).r;
          skin.albedo = upward ? vColor.rgb * (.75 + .5 * skin.albedo / layerMean[${a(`concrete`)}])
            : skin.albedo * (.52 + .55 * drip);
        }
        float puddle = smoothstep(.44, .60, worn.a + .10 * (noise.r - .5) + .05 * lane) * float(tarmac || coated || kerb);
        float wet = climate.x * vRoadFinish.w * float(upward);
        float film = wet * (loose ? .15 : smoothstep(0., .8, wet * .55 + puddle));
        diffuseColor.rgb = skin.albedo;`).replace(`#include <color_fragment>`,`
        vec3 span = max(fwidth(vMarking), vec3(.0001));
        float edge = 0., centre = 0.;
        // Paint survives in the valleys and wears off on the stones the tyres touch.
        float chipped = 1. - smoothstep(.46, .70, fine.r * .55 + skin.height * .45 + .34 * polish + .25 * worn.r - .06);
        if (vMarking.y > 0.) {
          float inset = vMarking.y - abs(vMarking.x);
          edge = stripe(inset - .72, .12, span.x + span.y);
          float phase = mod(vMarking.z - 1.325 + 3.5, 7.) - 3.5;
          float dash = mix(stripe(phase, 2.65, span.z), 2.65 / 7., smoothstep(2., 7., span.z));
          centre = stripe(vMarking.x, .12, span.x) * dash;
          float cover = mix(chipped, .82, smoothstep(14., 60., distanceToEye));
          edge *= .30 + .70 * cover;
          centre *= .30 + .70 * cover;
          diffuseColor.rgb = mix(diffuseColor.rgb, edgePaint * (.62 + .25 * skin.height), edge);
          diffuseColor.rgb = mix(diffuseColor.rgb, centrePaint * (.62 + .25 * skin.height), centre);
        } else if (kerb) {
          // Average alternating kerb blocks only when they get too small.
          vec3 paint = mix(vColor.rgb, mix(straightKerb, bendKerb, vMarking.x), smoothstep(.55, 2.1, span.z));
          float joint = 1. - smoothstep(.0, .028 + span.z, abs(mod(vMarking.z + .7, 1.4) - .7) - .0);
          float scuff = smoothstep(.40, .74, fine.g * .5 + noise.g * .35 + skin.height * .2);
          vec3 block = mix(paint * (.70 + .25 * skin.albedo), vec3(.16, .155, .15) * skin.albedo, .12 + .42 * scuff);
          diffuseColor.rgb = block * (1. - .35 * joint * (1. - smoothstep(.2, .8, span.z)));
        }
        diffuseColor.rgb *= mix(1., mix(.58, .36, film), wet);`).replace(`#include <roughnessmap_fragment>`,`
        float roughnessFactor = kerb ? .62 + .2 * skin.rough : tarmac || loose || coated ? skin.rough : max(.12, vRoadFinish.x * (.6 + .5 * skin.rough));
        roughnessFactor = mix(roughnessFactor, .56, max(edge, centre) * .8);
        roughnessFactor = mix(roughnessFactor, mix(.34, .045, film), wet * (loose ? .3 : 1.));`).replace(`#include <normal_fragment_maps>`,`
        {
          vec3 bump = skin.normal - (upward ? vec3(0., 1., 0.) : flatNormal);
          bump *= (1. - .92 * film) * (1. - .75 * smoothstep(20., 110., distanceToEye)) * (1. - .5 * max(edge, centre));
          if (kerb && vMarking.x > .5) {
            // Serrated profile of a racing kerb, felt as well as seen.
            float tooth = fract(vMarking.z / .35);
            vec2 along = normalize(vec2(dFdx(vMarking.z), dFdy(vMarking.z)) + 1e-6);
            vec3 way = normalize(dx * along.x + dy * along.y);
            bump += way * (tooth < .78 ? .16 : -.5) * (1. - smoothstep(.1, .3, span.z)) * (1. - film);
          }
          if (climate.y > .01 && film > .05 && distanceToEye < 26.) {
            vec2 rings = splash(vRoad.xz * 3.1) + splash(vRoad.zx * 4.3 + 17.);
            bump.xz += rings * .5 * climate.y * film * (1. - smoothstep(12., 26., distanceToEye)) * vRoadFinish.w;
          }
          vec3 worldNormal = inverseTransformDirection(normal, viewMatrix);
          normal = normalize((viewMatrix * vec4(worldNormal + bump, 0.)).xyz);
        }
        #define SKY_OCCLUSION skin.cavity`).replace(`#include <emissivemap_fragment>`,`
        // Retroreflective paint and a trace of glow keep the line readable at night.
        totalEmissiveRadiance += (edgePaint * edge * .030 + centrePaint * centre * .024 + vColor.rgb * vRoadFinish.z * .10) * (1. - climate.w * .9);
        totalEmissiveRadiance += vec3(1., .035, .010) * (lamp(tailLeft) + lamp(tailRight)) * tailLight * (.02 + .11 * film) * (.7 + fine.g);`).replace(`#include <lights_fragment_maps>`,`#include <lights_fragment_maps>
        if (hasMirror && wet > .001) {
          vec4 projected = mirrorMatrix * vec4(vRoad, 1.);
          vec2 uv = .5 + .5 * projected.xy / max(projected.w, .01);
          vec3 tilt = inverseTransformDirection(normal, viewMatrix) - vec3(0., 1., 0.);
          // Water in the pores of the asphalt draws lights out into long
          // streaks. Only a puddle shows a clean picture.
          uv += tilt.xz * vec2(.05, .16);
          float streak = mix(.075, .004, smoothstep(.80, .99, film)), jitter = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))));
          // Each tap reads the level that fills the gap to the next one, so
          // the jitter only has to hide the steps between them.
          float level = log2(max(1., streak * float(textureSize(mirror, 0).y) * .16));
          vec3 local = vec3(0.);
          for (int i = 0; i < 8; i++) {
            float along = (float(i) + .3 + .4 * jitter) / 8. - .45;
            local += min(textureLod(mirror, uv + vec2(.05 * tilt.z * along, streak * along * (1. + abs(along))), level).rgb, vec3(6.)) / 8.;
          }
          float error = abs(dot(mirrorPlane, vec4(vRoad, 1.)));
          float weight = (1. - smoothstep(.07, .55, error)) * (1. - smoothstep(45., 105., distanceToEye));
          radiance = mix(radiance, local, weight * smoothstep(.0, .5, film));
        }`)},o}var p_=(e,t,n)=>new E(e,t,n),m_=`#e8e5d6`,h_=`#30343b`,g_={ice:`#a9dae0`,gravel:`#a78a6c`,boost:`#344f57`,brake:`#643e40`,conveyor:`#526066`},__={ice:.17,gravel:1,boost:.42,brake:.85,conveyor:.58},v_=(e,t,n,r=0)=>[e[0]+(t[0]-e[0])*n,e[1]+(t[1]-e[1])*n+r,e[2]+(t[2]-e[2])*n],y_=(e,t)=>[e[0],e[1]+t,e[2]];function b_(e,t){let n=[1,0,-1,0][e.rot],r=[0,1,0,-1][e.rot];return[e.x*12+n*t[0]+r*t[2],e.h*3+t[1],e.z*12+n*t[2]-r*t[0]]}function x_(e,t,n,r,i,a,o,s,c=0,l=s){let u=Math.hypot(i[0]-t[0],i[2]-t[2]),d=Math.hypot(r[0]-n[0],r[2]-n[2]);u<.001||d<.001||e([v_(t,i,c+a/u,s),v_(n,r,c+a/d,s),v_(n,r,c+o/d,l),v_(t,i,c+o/u,l)])}function S_(e,t,n,{preview:i,valid:o=!0,neighbours:s=t,official:c=!1}={}){let l=a(s),u=eg[n]??eg.coast,d=new M,f=new Ci(e),m=[],h=[],g=[],_=[],v=[],y=[],b=[],x=[],C=[],w=new Map,T=[],E=new Map;function D(e,t,n,r=.9,a=!1,o=0,s=0,l){E.has(n)||E.set(n,new P(n));let u=E.get(n),d=t.map(t=>b_(e,t)),f=Math.round(r*255),p=Math.round(o*255);for(let t of[0,1,2,0,2,3])if(m.push(...d[t]),y.push(d[t][0]*.22,d[t][2]*.22),h.push(u.r,u.g,u.b),c&&v.push(s),i||g.push(f,a&&t>=2?255:0,p,e.type===`tunnel`?0:255),!i){if(!l)_.push(0,0,0);else{let e=t===1||t===2,n=e?l.end:l.start;_.push(l.bend?1:t<2?-n:n,n,l.at+(e?l.length:0))}}b.push(e.id,e.id)}let ee=n===`neon`?`#54dfed`:n===`canyon`?`#c14e2f`:`#e65a3d`;for(let a of t){if(!r[a.type])continue;let o=a.rot*Math.PI/2,s=(e,t,n,r,i,s,c,l,u=0,d=`paint`)=>{let[p,m,h]=b_(a,[n,r,i]);f.add(e,t,p,m,h,s,c,l,0,o+u,0,d)},m=(e,t,n,r,i)=>D(a,e,t,n,r,i),h=l(a),g=0,_=/^(?:curve|sweep|grand|uturn|esses|diagonal)/.test(a.type),v=[`cross`,`fork`,`merge`,`platform`].includes(a.type),y=g_[a.type]??u.road,b=__[a.type]??(n===`neon`?.6:.86);if(h.forEach(({points:e},t)=>{let[r,o,s,c]=e,l=a.type===`gravel`?2:+!g_[a.type],d=Math.hypot(o[2]+s[2]-r[2]-c[2],o[0]+s[0]-r[0]-c[0])*.5,f=!v&&d>.01&&{start:.5*Math.hypot(c[0]-r[0],c[2]-r[2]),end:.5*Math.hypot(s[0]-o[0],s[2]-o[2]),at:g,length:d};D(a,e,y,b,!v&&!g_[a.type],0,l,f);let p=`#39424b`,x=-.38;if(m([r,o,y_(o,x),y_(r,x)],p),m([s,c,y_(c,x),y_(s,x)],p),t===0&&m([r,c,y_(c,x),y_(r,x)],p),t===h.length-1&&m([o,s,y_(s,x),y_(o,x)],p),f){let e=Math.max(1,Math.ceil(d/1.6));for(let t=0;t<e;t++){let i=v_(r,o,t/e),l=v_(r,o,(t+1)/e),f=v_(c,s,t/e),p=v_(c,s,(t+1)/e),m=Math.floor((g+d*(t+.5)/e)/1.4)%2==0?_?ee:u.trim:_?`#fff3d8`:u.edge,h=_?.048:.012,v={start:0,end:0,bend:_,at:g+d*t/e,length:d/e},y=e=>D(a,e,m,.68,!1,n===`neon`?.16:.04,0,v);x_(y,i,l,p,f,0,.46,h),x_(y,i,l,p,f,-.46,0,h,1),_&&(x_(y,i,l,p,f,.46,.54,h,0,.012),x_(y,i,l,p,f,-.54,-.46,.012,1,h))}if(!i){g+=d;return}let t=e=>m(e,u.edge,.55,!1,.19);x_(t,r,o,s,c,.66,.78,.015),x_(t,r,o,s,c,-.78,-.66,.015,1);for(let e=Math.floor(g/7)*7;e<g+d;e+=7){let t=Math.max(0,(e-g)/d),n=Math.min(1,(e+2.65-g)/d);n<=t||x_(e=>m(e,u.stripe,.58,!1,.1),v_(r,o,t),v_(r,o,n),v_(c,s,n),v_(c,s,t),-.06,.06,.02,.5)}g+=d}}),i)continue;if(n===`neon`?T_(e,a,t,s,b_,`#d6e6ff`):e.stack?.key===`tidal-viaduct`&&T_(e,a,t,s,b_,`#ffc98a`),[`start`,`finish`,`checkpoint`].includes(a.type)){let e=a.type===`checkpoint`?`#81d3cb`:u.stripe,[t,n,r]=b_(a,[0,0,0]);w.has(e)||w.set(e,[]);let i=new k().makeRotationY(o).setPosition(t,n,r);w.get(e).push(i);let c=a.type===`start`?`START`:a.type===`finish`?S(`Ziel`).toUpperCase():`CP `+String(a.order??1).padStart(2,`0`);if(T.push({label:c,pose:i}),a.type===`finish`)for(let e=0;e<18;e++)for(let t=0;t<2;t++)s(`plane`,(e+t)%2==0?m_:h_,(e-8.5)*.5,.035,(t-.5)*.5,.5,1,.5);else if(a.type===`start`)for(let e of[-1.6,1.6])for(let t=0;t<4;t++){let n=5.2-t*2.7;s(`plane`,m_,e,.035,n,2.14,1,.12);for(let t of[-1,1])s(`plane`,m_,e+t,.035,n-.34,.14,1,.56)}else for(let t of[-.22,.22])s(`plane`,e,0,.035,t,8.3,1,.12,0,`unlit`)}if(a.h===0&&![`jumpSmall`,`jumpLarge`,`down`,`trapdoor`].includes(a.type)){let e=n===`neon`?-34:n===`canyon`?-16:-12;for(let t of[-3.6,3.6])s(`pole`,`#8f8d86`,t,(e-.42)/2,-4,.68,-e-.42,.68,0,`concrete`);s(`box`,`#8a8881`,0,-.58,-4,8.8,.55,.9,0,`concrete`)}if([`jumpSmall`,`jumpLarge`,`boost`,`brake`,`conveyor`].includes(a.type)){let e=a.type===`brake`?`#f2aa85`:a.type.startsWith(`jump`)?`#ffd66c`:`#83e5db`;for(let t of[-3,0,3]){let n=h.find(({points:[e,n]})=>e[2]<=t&&n[2]>=t)?.points,r=a.type.startsWith(`jump`),i=r?.13:.03;n&&(i+=v_(n[0],n[1],(t-n[0][2])/(n[1][2]-n[0][2]||1))[1]);let o=a.type===`brake`?Math.PI:0;for(let n of[-1,1])s(`plane`,e,Math.cos(o)*n*.85,i,t-Math.sin(o)*n*.85,.46,1,2.34,o-n*1.14,r?`unlit`:`litDecal`)}}if(a.type===`gravel`){let e=Ei(2161);for(let t=0;t<68;t++)s(`plane`,t%2?`#bb9f80`:`#8f7967`,(e()-.5)*8.9,.035,(e()-.5)*11,.12+e()*.15,1,.12,e()*3)}let E=p(a);if(a.type===`bridge`||a.type===`guardrail`||a.type===`tunnel`){let e=[];for(let t of E){let r=t.kind===`rail`?`rail`:`concrete`,i=t.kind===`rail`?a.type===`bridge`?`bridgeRail`:n===`neon`?`barrier`:`rail`:`box`;if(s(i,i===`barrier`?`#9aa3a8`:E_[t.kind],t.x,t.y,t.z,t.w,t.h,t.d,t.x<0?Math.PI:0,i===`barrier`?`concrete`:r),i===`bridgeRail`)for(let e=-5;e<6;e+=2)s(`box`,`#8d969c`,t.x,.2,e,.09,.68,.11,0,`rail`);let o=p_(...b_(a,[t.x,t.y,t.z])),l=a.rot%2?p_(t.d,t.h,t.w):p_(t.w,t.h,t.d),u=new en().setFromCenterAndSize(o,l);if(e.push(u),c&&t.kind===`tunnelRoof`){let t=u.clone();t.min.y=u.max.y,t.max.y+=12,e.push(t)}}if(C.push({tile:a,boxes:e}),a.type===`tunnel`){let e=n===`neon`,t=e?`#a1f8ff`:`#ffcd81`;for(let n of[-1,1]){let r=n*5.04;s(`box`,t,r,3.56,0,.05,.18,7.9,0,`unlit`),e&&s(`box`,`#1b4f8c`,r,2.03,-5,.05,3.94,.23,0,`unlit`)}e&&s(`plane`,`#1b4f8c`,0,4,-5,10.04,1,.23,0,`litDecal`)}}else if(E.length){let t=new M;t.position.set(a.x*12,a.h*3,a.z*12),t.rotation.y=o,d.add(t);let n=gg(e,t,E);x.push({tile:a,meshes:n})}}let te=new N;te.setAttribute(`position`,new A(m,3)),te.setAttribute(`color`,new A(h,3)),te.setAttribute(`uv`,new A(y,2)),c&&te.setAttribute(`pavement`,new xe(v,1)),i||(te.setAttribute(`roadFinish`,new xe(g,4,!0)),te.setAttribute(`marking`,new A(_,3))),te.computeVertexNormals(),m.length&&te.computeBoundingSphere();let ne=i?new le({color:o?`#68f4ca`:`#ff544e`,transparent:!0,opacity:.55,depthWrite:!1,side:2,polygonOffset:!0,polygonOffsetFactor:-4}):f_(e,c,u,ee);i&&(ne.defines={PLAIN_COLOUR:``});let re=new F(te,ne);re.userData.ownsGeo=!0,re.userData.ownsMat=!0,i&&(re.renderOrder=18),d.add(re,f.build());for(let[t,n]of w)d.add(vg(e,t,`#f2eee2`,n));return T.length&&d.add(yg(e,T)),{group:d,surface:re,triangleIds:b,obstacles:x,staticOccluders:C}}var C_=new Set([`straight`,`guardrail`,`boost`,`bridge`,`brake`,`ice`,`gravel`,`conveyor`,`landing`,`spinner`,`wall`,`bollards`,`fan`,`bumper`,`trapdoor`,`jumpPad`,`hazard`]),w_=new P;function T_(e,t,r,i,a,o){if(!C_.has(t.type)||(t.x+t.z+64)%2)return;let s=t.x*12,c=t.z*12;if(r.some(e=>{if(e===t||e.h<=t.h||e.h>=t.h+5)return!1;if(Math.abs(e.x-t.x)<2&&Math.abs(e.z-t.z)<2)return!0;let{minX:r,maxX:i,minZ:a,maxZ:o}=n(e);return r<s+6&&i>s-6&&a<c+6&&o>c-6}))return;let l=t.x+t.z&2?1:-1,u=l*5.82;i(`pole`,`#3b4350`,u,3.05,0,.15,7.1,.15,0,`metal`),i(`box`,`#3b4350`,l*5.42,-.27,0,.95,.16,.22,0,`metal`),i(`box`,`#3b4350`,u-l*1.15,6.55,0,2.5,.1,.16,0,`metal`),i(`box`,`#2c323d`,u-l*2.1,6.5,0,1.5,.12,.34,0,`metal`),i(`box`,o,u-l*2.1,6.425,0,1.36,.035,.24,0,`unlit`);let[d,f,p]=a(t,[u-l*2.6,6.4,0]);w_.set(o),e.lamps.push([d,f,p,w_.r*26,w_.g*26,w_.b*26,17])}var E_={rail:`#c2cad0`,tunnelPillar:`#71808b`,tunnelRoof:`#52616f`};function e1(e,t,n,r){for(let{tile:i,meshes:a}of t)p(i,n,r).forEach((t,n)=>{a[n]&&_g(e,a[n],t)})}function t1(e,t,i,a,o,s){let c=new Ci(e),l=t.filter(e=>i.has(e.id)).map(e=>({...n(e),color:`#4bf4d0`}));if(a)for(let e of f({tiles:t}))l.push({...e,color:`#eba548`});if(o&&r[o.type]){l.push({...n(o),color:s?`#4bf4d0`:`#ff6659`});for(let e of r[o.type].connectors){let[t,n,r]=b_(o,[e.x,e.y+.27,e.z]);c.add(`rock`,`#f7f6cb`,t,n,r,.61,.61,.61,0,.45,0,`guide`)}}for(let e of l){let{minX:t,minZ:n,maxX:r,maxZ:i,color:a}=e,o=e.maxY+.08;for(let e of[t,r])c.add(`box`,a,e,o,(n+i)/2,.08,.08,i-n,0,0,0,`guide`);for(let e of[n,i])c.add(`box`,a,(t+r)/2,o,e,r-t,.08,.08,0,0,0,`guide`);for(let s of[t,r])for(let t of[n,i])c.add(`box`,a,s,(o+e.minY)/2,t,.07,o-e.minY,.07,0,0,0,`guide`)}return c.build()}var n1=[[56,.58],[100,.98]],r1=[[170,1.75],[260,3]];function i1(e,t,n,{tint:r=[1,1,1],steep:i=.34,low:a=-1e3,high:o=1e3,density:s=.5,share:c=1}={}){let{w:l,h:u,step:d,x0:f,z0:p,heights:m}=t,h=new Float32Array(l*u*4);for(let e=0;e<l*u;e++)h.set([m[e],n[e],0,0],e*4);let g=new gn(h,l,u,sn,bt);g.needsUpdate=!0;let _=7,v=()=>(_=Math.imul(_,1664525)+0x3c6ef35f>>>0)/4294967296;function y(e,t){let n=new oe,r=[],i=[],a=[],o=[],s=[];for(let e of t){let t=Math.cos(e)/2,n=Math.sin(e)/2,o=r.length/3;r.push(-t,0,-n,t,0,n,-t,1,-n,t,1,n),i.push(0,1,1,1,0,0,1,0),a.push(o,o+1,o+2,o+1,o+3,o+2)}n.setAttribute(`position`,new A(r,3)),n.setAttribute(`uv`,new A(i,2)),n.setAttribute(`normal`,new A(new Float32Array(r.length),3)),n.setIndex(a);for(let[t,n]of e){let e=Math.floor(t/n);for(let n=0;n<e*e;n++){let[r,i,a,l,u,d]=[v(),v(),v(),v(),v(),v()];u>c||(o.push((n%e+r)*t/e,(Math.floor(n/e)+i)*t/e,a,l),s.push(t,t*(.17+.32*d)))}}return n.setAttribute(`seat`,new he(new Float32Array(o),4)),n.setAttribute(`field`,new he(new Float32Array(s),2)),n.instanceCount=o.length/4,n}let b=new Te({side:2,alphaTest:.4});b.alphaToCoverage=!0,b.forceSinglePass=!0;let x=e.store.image(`plant-grass`,{srgb:!0,fill:()=>[40,60,30,0],wrap:dt});b.onBeforeCompile=t=>{Object.assign(t.uniforms,e.airUniforms(),{leaves:x,ground:{value:g},origin:{value:new yt(f,p,d,s)},tint:{value:new E(...r)},limits:{value:new E(i,a,o)}}),t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>
      attribute vec4 seat;
      attribute vec2 field;       // side of its square, last distance
      uniform highp sampler2D ground;
      uniform vec4 origin;
      uniform vec3 limits;
      varying vec2 vBlade;
      varying vec3 vTuft;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`).replace(`#include <beginnormal_vertex>`,`
        vec2 at = seat.xy + field.x * floor((cameraPosition.xz - seat.xy) / field.x + .5);
        vec2 grid = (at - origin.xy) / origin.z, cell = floor(grid), f = grid - cell;
        ivec2 c = ivec2(cell), size = textureSize(ground, 0);
        bool inside = all(greaterThanEqual(c, ivec2(0))) && all(lessThan(c, size - 1));
        vec4 a = texelFetch(ground, c, 0), b = texelFetch(ground, c + ivec2(1, 0), 0);
        vec4 d = texelFetch(ground, c + ivec2(0, 1), 0), e = texelFetch(ground, c + ivec2(1, 1), 0);
        bool lower = f.x + f.y <= 1.;
        vec4 here = lower ? a + (b - a) * f.x + (d - a) * f.y : e + (d - e) * (1. - f.x) + (b - e) * (1. - f.y);
        vec2 fall = (lower ? vec2(b.x - a.x, d.x - a.x) : vec2(e.x - d.x, e.x - b.x)) / origin.z;
        vec3 objectNormal = normalize(vec3(-fall.x, 1., -fall.y));
        float away = distance(cameraPosition.xz, at);
        // Patches: denser in hollows of a slow pattern, never on the shoulder.
        float patchy = .5 + .5 * sin(at.x * .19 + 2. * sin(at.y * .13)) * cos(at.y * .17 + 1.4 * sin(at.x * .11));
        float grow = step(1. - objectNormal.y, limits.x) * step(1.7 + 1.6 * seat.z, here.y) * step(limits.y, here.x) * step(here.x, limits.z)
          * step(seat.w, origin.w + .5 * patchy) * (1. - smoothstep(field.y * .62, field.y, away));
        float tall = grow * (.13 + .27 * seat.z * (.45 + patchy)) * smoothstep(1.7, 5.5, here.y + 2. * seat.z);
        // The fewer tufts are left, the wider they stand.
        float wide = 1. + smoothstep(12., 120., away) * 5.;
        float spin = field.x > ${n1.at(-1)[0].toFixed(1)} ? atan(cameraPosition.x - at.x, cameraPosition.z - at.y) * -1. : seat.w * 40.;
        mat2 turn = mat2(cos(spin), sin(spin), -sin(spin), cos(spin));
        vBlade = vec2((floor(seat.z * 3.99) + uv.x * .96 + .02) / 4., uv.y);
        vTuft = vec3(uv.y, seat.z, 1. - .16 * smoothstep(12., 80., away));`).replace(`#include <begin_vertex>`,`
        vec3 transformed = vec3(at.x, here.x - .02, at.y);
        transformed.xz += turn * position.xz * (tall * 1.7 + .05) * wide;
        transformed.y += position.y * tall;
        transformed.xz += position.y * position.y * tall * .22 * vec2(sin(climate.z * 2.1 + at.x * .4), cos(climate.z * 1.7 + at.y * .5));
        if (!inside || tall < .02 || present.x < .5) transformed = vec3(0., -1e5, 0.);`),t.fragmentShader=t.fragmentShader.replace(`#include <common>`,`#include <common>
      uniform sampler2D leaves;
      uniform vec3 tint;
      varying vec2 vBlade;
      varying vec3 vTuft;`).replace(`#include <map_fragment>`,`
        vec4 blade = texture2D(leaves, vBlade);
        vec2 texels = vBlade * vec2(textureSize(leaves, 0));
        blade.a *= 1. + max(0., .5 * log2(max(dot(dFdx(texels), dFdx(texels)), dot(dFdy(texels), dFdy(texels))))) * .3;
        // Blades take the colour of the meadow and only keep their own light and dark.
        float tone = mix(1.45, .72, vTuft.x) * clamp(.75 + dot(blade.rgb, vec3(.3, .6, .1)) * 3., .85, 1.25);
        // Far tufts sink into the colour of the ground they stand on.
        diffuseColor = vec4(tint * vTuft.z * tone * (.8 + .4 * vTuft.y) * (1. - .25 * climate.x), blade.a);`).replace(`#include <normal_fragment_begin>`,`vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;`).replace(`#include <lights_fragment_begin>`,`#include <lights_fragment_begin>
        // The scene has no hemisphere light, so Lambert gets sky and lamps here. Blades hide half the sky from each other.
        irradiance += skyIrradiance(airNormal) * mix(.5, .08, indoors) + lamplight(airPosition, airNormal, indoors);
        reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * diffuseColor.rgb * (1. - vTuft.x) *
          (.25 + pow(max(0., dot(normalize(vAirRay), sunRay.xyz)), 4.) * vec3(1.1, 1.2, .5));`)},b.addEventListener(`dispose`,()=>{g.dispose(),e.store.release(`image/plant-grass`)});let[S,C]=[y(n1,[.2,1.25,2.3]),y(r1,[0])].map(e=>{let t=new F(e,b);return t.name=`Turf`,t.userData.ownsGeo=t.userData.keepsShadow=!0,t.frustumCulled=!1,t.matrixAutoUpdate=!1,t.receiveShadow=!0,t.renderOrder=1.3,t.raycast=()=>{},t});return S.userData.ownsMat=!0,S.add(C),S}var a1=[[1,0],[0,1],[-1,0],[0,-1]],o1=(e,[t,n,r])=>{let[i,a]=a1[e.rot];return[e.x*12+i*t+a*r,e.h*3+n,e.z*12+i*r-a*t]},s1={"summit-run":{tint:[1.15,1.25,1],density:.72,high:19},"redrock-rally":{tint:[.8,1.45,1.9],density:.22,share:.45},"caldera-rift":null,coast:{tint:[1.1,1.2,.95],density:.6,low:-8.2,share:.75}};function c1({attributes:e},t){let n=new N,r=new en,i=new E;Object.assign(n.attributes,e),n.setIndex(t);for(let n of t)r.expandByPoint(i.fromBufferAttribute(e.position,n));return n.boundingBox=r,n.boundingSphere=r.getBoundingSphere(new _n),n}function l1(e,t,n,r){let i=a(t),o=y({tiles:t,theme:n},i);if(!o)return null;let s=r===`caldera-rift`,{w:c,h:l,heights:u,step:d,base:f,x0:p,z0:m}=o,h=new Float32Array(c*l*3),g=s?ph(o,t):null,_=g?.array,v=Sh(o,t,i,o1),b=e.store?.light?4:1,x=Array.from({length:b**2},()=>[]);for(let e=0;e<l;e++)for(let t=0;t<c;t++){let n=e*c+t,r=n+1,i=n+c+1,a=n+c;if(h.set([p+t*d,u[n],m+e*d],n*3),t>=c-1||e>=l-1)continue;let o=x[Math.floor(e/l*b)*b+Math.floor(t/c*b)],s=_&&Math.max(_[n],_[r],_[a],_[i])>0;(s||Math.max(u[n],u[r],u[a])>f+.01)&&o.push(n,a,r),(s||Math.max(u[i],u[r],u[a])>f+.01)&&o.push(a,i,r)}let S=new N;S.setAttribute(`position`,new j(h,3)),S.setAttribute(`verge`,new j(v,1)),s&&(S.setAttribute(`heat`,g),mh(e.lamps,o,g)),S.setIndex(x.flat()),S.computeVertexNormals();let C=s?function(e){let t=e.store?.image(`lava.d`,{fill:()=>[128,128,200,200]})??{value:null};return{shade:e=>{e.uniforms.crust=t,e.vertexShader=`attribute float heat; varying float vHeat;
`+e.vertexShader.replace(`#include <begin_vertex>`,`#include <begin_vertex>
 vHeat = heat;`),e.fragmentShader=`varying float vHeat; uniform sampler2D crust;
`+e.fragmentShader.replace(`void main() {`,hh+`
void main() {`).replace(`#include <emissivemap_fragment>`,`#include <emissivemap_fragment>
        // Old crust reaches a little beyond the melt and is broken the same way.
        float flowing = vHeat + .34 * (middle.r - .5) + .30 * (broad.g - .5), old = smoothstep(.02, .22, flowing);
        if (old > .003) {
          // Plates ride on the melt. A slow bend in the stream keeps them from marching in rows.
          vec2 way = vec2(.28, 1.), at = vGround.xz + 5. * (broad.rg - .5) * vec2(1., .6);
          float core = smoothstep(.50, 1.05, flowing), pace = climate.z * .22 * smoothstep(.25, .6, flowing);
          vec4 plates = texture(crust, (at - way * pace) / 31.);
          #ifdef LEAN
            vec4 small = plates.garb;
          #else
            vec4 small = texture(crust, (at.yx * vec2(1., -1.) - way.yx * vec2(1., -1.) * pace * 1.12) / 11.3 + .37);
          #endif
          float melt = smoothstep(.20, .52, flowing) * (1. - .75 * smoothstep(.16, .42, slope + .2 * (middle.g - .5)) * (1. - core));
          // Seams open towards the middle of the stream until only islands are left.
          float open = mix(.02, .30, core * core) * melt, edge = plates.b + .16 * (small.b - .5) + .07 * (small.a - .5);
          float seam = 1. - smoothstep(open - .10, open + .07, edge), rim = exp(-max(0., edge - open) * 9.) * melt;
          float breath = .82 + .18 * sin(climate.z * .9 + 21. * broad.r + 9. * middle.g) + .06 * sin(climate.z * 3.1 + 40. * middle.r);
          float depth = clamp((open - edge) / max(open, .08), 0., 1.);
          float hair = (1. - smoothstep(.04, .26, min(plates.a, small.a))) * smoothstep(.42, .62, middle.g * .6 + broad.b * .4) * melt;
          float heat = melt * max(seam * (.40 + .24 * depth + .30 * core * small.b), max(rim * .26, hair * .28)) * breath;
          totalEmissiveRadiance += lavaGlow(heat);
          vec2 tilt = ((plates.rg * 255. - 128.) + (small.rg * 255. - 128.) * .7) / 127. * old * (1. - .75 * seam) * (1. - smoothstep(90., 260., farther));
          normal = normalize(normal + (viewMatrix * vec4(tilt.x, 0., tilt.y, 0.)).xyz * 1.25);
          vec3 skinned = vec3(.034, .030, .032) * (.55 + .9 * small.b) * (.7 + .6 * middle.r);
          diffuseColor.rgb = mix(diffuseColor.rgb, skinned, old * .92) * (1. - .8 * seam);
          cavity *= mix(1., .45 + .55 * smoothstep(.0, .22, plates.b), old);
          // Fresh crust shines, but never like metal.
          roughnessFactor = mix(roughnessFactor, .66 + .2 * small.a, old);
        }`)},release:()=>e.store?.release(`image/lava.d`)}}(e):null,w=xh(e,n,{molten:C?.shade});w.addEventListener(`dispose`,()=>C?.release());let T=new F(S,w);if(T.name=`Cut-and-fill terrain`,T.userData.ownsGeo=T.userData.ownsMat=!0,b>1){let[e,...t]=x.filter(e=>e.length).map(e=>c1(S,e));T.geometry=e;for(let e of t){let t=new F(e,w);t.userData.ownsGeo=!0,T.add(t)}}let E=s1[r]??s1[n];if(E&&e.store&&!e.store.light){let t=bh(e.stack,n),r=3*e.stack.layer(t.flat),i=e.stack.uniforms.layerMean.value,a=[0,1,2].map(e=>i[r+e]*(t.tint?.[t.flat]?.[e]??1)*E.tint[e]);T.userData.turf=i1(e,o,v,{...E,tint:a}),T.add(T.userData.turf)}return T}function u1(e,r){return C.filter(i=>{if(r!==i.theme)return!1;let a=t(i),o=new Set;for(let t of e){let e=u(i,t.x,t.z,t.h,t.rot);if(e>=0&&t.type===`tunnel`)o.add(e);else{let e=n(t);if(e.minX<a.maxX&&e.maxX>a.minX&&e.minZ<a.maxZ&&e.maxZ>a.minZ&&e.minY<i.h*3+i.top)return!1}}return o.size===i.count})}function d1(e,t){let n=`#827a70`,r=`#4f5359`,i=`#8fd0ff`,a=t/2;for(let n of[-1,1])e.shape(`box`,r,n*10.65,-14.35,0,10.36,47.2,t-1);e.shape(`box`,r,0,6.9,0,12,5.2,t-.4);for(let t of[-1,1]){let r=t*a,o=e=>r+t*e;for(let t of[-1,1]){for(let r=0;r<5;r++)e.shape(`box`,r%2?n:`#756d64`,t*5.72,1+r*.82,o(.04),1.36,.78,.5+r%2*.08);e.shape(`box`,`#3c3f43`,t*5.74,.26,o(.08),1.42,.66,.7),e.shape(`box`,i,t*5.1,2.1,o(.24),.07,3.7,.1,0,0,0,!0),e.shape(`box`,n,t*5.72,5.2,o(.08),1.7,.5,.8)}e.shape(`box`,n,0,4.62,o(.04),12.8,1,.5),e.shape(`box`,i,0,4.08,o(.24),10.27,.07,.1,0,0,0,!0),e.shape(`box`,n,0,5.62,o(.1),13,.3,.9);for(let t=-2;t<=2;t++)e.shape(`box`,`#33383e`,t*2.3,6.68,o(-.12),1.9,1.5,.3),e.shape(`box`,`#ffc98a`,t*2.3,6.75,o(.06),.34,.62,.14,0,0,0,!0),e.shape(`box`,n,(t+.5)*2.3,6.68,o(.02),.3,1.8,.44)}}function f1(e,t){let n=`#8a6a4e`,r=`#634a37`,i=`#a38160`,a=`#3a3532`,o=(t,n,r,i,a,o,s,c=0)=>e.shape(`box`,t,n,r,i,a,o,s,0,0,c);for(let s of[-1,1]){let c=s*(t/2-.28);for(let t of[-1,1]){o(n,t*5.44,2.04,c,.52,4.7,.53),o(i,t*6.04,2.02,c-s*.04,.56,4.7,.45),o(r,t*6.56,1.9,c-s*.1,.4,4.6,.36),e.shape(`box`,`#8f7a68`,t*5.86,.02,c+s*.04,1.5,.62,.64),o(i,t*6.5,4,c+s*.16,.3,2.2,.24,t*.62);for(let n of[1.5,3.72])e.shape(`box`,a,t*5.76,n,c+s*.27,1.24,.13,.05);e.shape(`box`,a,t*5.62,3.04,c+s*.44,.5,.08,.4),e.shape(`box`,`#ffcb84`,t*5.62,2.8,c+s*.44,.24,.34,.24,0,0,0,!0)}o(n,0,4.36,c,13.4,.5,.58),o(i,0,4.9,c-s*.03,14.2,.54,.56);for(let t=-3;t<=3;t++)e.shape(`box`,a,t*2.1,4.62,c+s*.3,.16,.92,.05);for(let e=-10;e<=10;e++)o(e%3?i:r,e*.68,5.34+e%2*.05,c-s*.5,.58,.34,1.5+.16*(e*7%3),e%2*.02)}}function p1(e,t){let n=`#8d8784`,r=`#37343a`;for(let i of[-1,1]){let a=i*(t/2-.28);for(let t of[-1,1]){e.shape(`box`,n,t*5.85,2.1,a,1.5,5,.54),e.shape(`box`,r,t*6,.3,a+i*.02,1.9,.7,.56);for(let n=0;n<4;n++)e.shape(`box`,n%2?`#2b2a2c`:`#e8a53a`,t*5.3,.95+n*.5,a+i*.28,.34,.5,.03);e.shape(`box`,`#ffb25a`,t*5.95,3.5,a+i*.32,.5,.18,.12,0,0,0,!0)}e.shape(`box`,n,0,4.85,a,13.6,1.3,.56),e.shape(`box`,r,0,5.62,a-i*.2,14.6,.3,.95),e.shape(`box`,`#e8a53a`,0,4.36,a+i*.29,9.8,.12,.03);for(let t=-2;t<=2;t++)e.shape(`box`,`#ffb25a`,t*2.2,5.05,a+i*.31,.9,.16,.1,0,0,0,!0)}}function m1(e,n,r,i){let{x:a,z:o}=t(i),s=i.h*3,c=i.rot*Math.PI/2,l=i.count*12;if(n.site(a,s,o,c),i.design===`station`)d1(n,l);else{let t=function(e,t){let n=e.design===`basalt`,r=new O(md(e.count,n),fm(t,e.theme,n?`basalt`:`sandstone`,{tone:!0,cleft:!0}),1);return r.setMatrixAt(0,new k),r.setColorAt(0,new P(n?`#ffffff`:`#e2d2c6`)),r.frustumCulled=!1,r.userData.ownsGeo=r.userData.ownsMat=!0,r}(i,r);t.position.set(a,s,o),t.rotation.y=c,e.add(t),i.design===`basalt`?p1(n,l):f1(n,l)}let u=i.design===`station`;for(let e=0;e<i.count;e++){let t=(e+.5)*12-l/2;for(let e of[-1,1])n.shape(`box`,u?`#adf0e5`:`#ffd395`,e*5.018,2.65,t,.027,.13,u?8.75:1.8,0,0,0,!0),n.shape(`box`,u?`#2f93ab`:`#e6a261`,e*5.018,.53,t,.027,.085,u?11.9:4,0,0,0,!0)}}var h1=`#ff9a3c`,g1=`#3d4c5c`,_1=`#23282f`,v1=`#8d8479`,y1=Math.PI/2,b1=13.8;function x1(e){let{p:t}=e;for(let t of[`vault`,`cab`])e.quiet.add(t);if(t.geometries.has(`cab`))return;let n=[];for(let e=0;e<=6;e++){let t=Math.PI*e/6,r=Math.cos(t),i=Math.sin(t);n.push([Math.sign(r)*Math.abs(r)**.7,i**.8])}t.geometries.set(`vault`,S1([-.5,.5].map(e=>n.map(([t,n])=>[e,n,t*.5]))));let r=[];for(let e of[0,.22,.42,.6,.75,.88,.97,1]){let t=1.525*(1-.4*e**3.2),i=2.75-1.72*e**2.1,a=.62-.2*e,o=.28*e**4;r.push([[1,o],[1,.5*(o+i)],...n.map(([e,t])=>[e,i+a*t]),[-1,.5*(o+i)],[-1,o]].map(([n,r])=>[5.2*(1-(1-e)**1.35),r,n*t*(r<.4?1-.12*e:1)]))}t.geometries.set(`cab`,S1(r))}function S1(e){let t=e.flat(2),n=[],r=e[0].length;for(let t=0;t+1<e.length;t++)for(let e=0;e+1<r;e++){let i=t*r+e;n.push(i,i+r,i+1,i+1,i+r,i+r+1)}for(let[i,a]of[[e[0],1],[e.at(-1),0]]){let e=t.length/3;t.push(...i.flat());for(let t=1;t+1<r;t++)n.push(e,e+t+ +!a,e+t+ +!!a)}let i=new N;return i.setAttribute(`position`,new A(t,3)),i.setIndex(n),i.computeVertexNormals(),i}function C1(e,t,n,r){for(let r of[-1,1])e.box(`#2c3138`,t+r*n,.56,0,3,.3,2.36,`metal`);let i=()=>{for(let i of[-1,1])for(let a of[-r,r])e.shape(`pole`,`#4a4e54`,t+i*n+a,.44,0,.86,1.9,.86,0,y1,0,`metal`)};e.actor?e.p.store?.light||i():hu(e,190,i)}function w1(e,t,n,r){e.box(n,t,2.28,0,13.3,2.75,3.05,`carriage`),e.shape(`vault`,`#8d969c`,t,3.65,0,13.3,.62,3.05,0,0,0,`metal`),e.box(`#1a1d22`,t,.8,0,12.4,.34,2.6,`metal`),e.actor?e.box(_1,t,.5,0,4.8,.52,2.3,`metal`):hu(e,300,()=>e.box(_1,t,.5,0,4.8,.52,2.3,`metal`)),C1(e,t,4.6,.95),e.actor&&e.p.store?.light||(e.style=3,e.box(`#767f86`,t-2.4,4.32,0,3,.32,1.7,`gadget`),e.style=0,r&&(e.beam(_1,[t+2.6,4.3,0],[t+3.8,4.8,0],.08,.08,`metal`),e.beam(_1,[t+3.8,4.8,0],[t+2.8,5.34,0],.08,.08,`metal`),e.box(_1,t+2.8,5.36,0,.22,.05,1.7,`metal`)))}function T1(e,t,n,r,{way:i=1,stripe:a=h1}={}){for(let i=0;i<n;i++){let o=t+(i-(n-1)/2)*b1;w1(e,o,r,i%3==1),e.box(a,o,1,0,13.32,.09,3.09,e.actor?`light`:`matte`),i&&e.box(`#14171b`,o-b1/2,2.2,0,.52,2.5,2.3)}for(let a of[-1,1])e.style=a===i?0:1,e.shape(`cab`,r,t+a*(n*b1/2-.25),.905,0,1,1,1,a<0?Math.PI:0,0,0,`carriage`);e.style=0}function E1(e,t,n,r,i,a,o=`#5b5550`){e.style=8,e.box(o,t,n-.25,r,i,.5,a,`plaza`),e.style=0}function e0(e,t,n,r=0){let[i,a]=[t[0],t.at(-1)];e.box(`#1b1e22`,(i+a)/2,r+5.42,n,a-i,.035,.035);for(let i=0;i+1<t.length;i++){let a=t[i],o=t[i+1];hu(e,420,()=>bu(e,[a,r+6.75,n],[o,r+6.75,n],.95)),e.detail(()=>{for(let t of[.17,.34,.5,.66,.83]){let i=1.33-.95*(1-(2*t-1)**2);e.box(`#1b1e22`,a+(o-a)*t,r+5.42+i/2,n,.025,i,.025)}},90)}}function t0(e,...t){hu(e,480,()=>n0(e,...t))}function n0(e,t,n,r,i){e.box(g1,t,3.6,n,.3,7.4,.3,`metal`),e.box(`#6c6a66`,t,.15,n,.7,.5,.7,`concrete`);let a=r.at(-1),o=Math.sign(a-n);e.box(g1,t,6.95,(n+a+o*.5)/2,.14,.16,Math.abs(a-n)+.5,`metal`),e.beam(g1,[t,5.6,n],[t,6.9,n+o*1.5],.09,.09,`metal`);for(let n of r)e.box(`#6d3b2a`,t,6.62,n,.12,.42,.12,`metal`);i&&(e.box(_1,t,5.9,n-o*.75,.16,.1,1.4,`metal`),e.box(i,t,5.83,n-+o,.24,.05,.8,`light`))}var r0=(e,t,n,r)=>Array.from({length:e+1},(i,a)=>{let o=Math.PI*a/e;return[n+r*Math.sin(o),-t*Math.cos(o)]});function i0(e,t,n,r,i){for(let a=0;a+1<n.length;a++)e.beam(i,[t,...r[a]],[t,...r[a+1]],.34,.26,`metal`),e.beam(i,[t,...n[a]],[t,...r[a+1]],.16,.16,`metal`),a&&e.beam(i,[t,...n[a]],[t,...r[a]],.16,.16,`metal`)}var a0=11.9,o0=12;function s0(e,t,{through:n=!1}={}){let r=t/2,i=`#6f4738`;for(let n of[-1,1]){e.box(i,0,-9.2,n*16.95,t-2.6,47.6,2,`brickwork`),e.box(v1,0,14.95,n*16.9,t-2,.8,2.7,`concrete`),e.box(`#4a5158`,0,15.6,n*17.6,t-2,.5,.5,`metal`);for(let t=-r+6;t<r;t+=12)e.box(`#7b5546`,t,-9,n*18.1,1.5,47,.5,`brick`)}e.box(`#57524d`,0,10.4,0,t-1,1.9,31.8,`concrete`);for(let n of[-12.2,-2.4,2.4,12.2])E1(e,0,a0,n,t-.6,4.6);for(let n of[-1,1]){e.box(`#77706a`,0,12.38,n*7.3,t-5,.96,5.4,`paving`);for(let r of[-1,1])e.box(`#e8b04a`,0,12.885,n*7.3+r*2.35,t-5,.03,.12,`light`);for(let t=-r+12;t<r;t+=24)e.box(g1,t,15.100000000000001,n*7.3,.34,4.6,.34,`metal`),e.box(g1,t,17.2,n*7.3,.2,.24,4.6,`metal`),e.box(`#dfe7ea`,t+6,15.8,n*7.3,2.6,.7,.16,`metal`),e.box(`#1b4b86`,t+6,15.8,n*7.3,2.3,.46,.19,`light`);for(let t=-r+6;t<r;t+=12)e.box(h1,t,19.1,n*7.3,1.8,.16,.5,`light`),e.box(_1,t,19.26,n*7.3,2,.16,.7,`metal`),e.box(_1,t,22.5,n*7.3,.04,6.4,.04),Math.round((t+r)/12)%2&&e.lamp(`#ffb070`,t,18.5,n*7.3,60,26)}let a=r0(o0,16.6,15.2,12.6),o=r0(o0,15.4,14.6,11.6);for(let n=0;n<o0;n++){let[r,i]=a[n],[o,s]=a[n+1],c=n>1&&n<10;e.style=5,e.shape(`box`,c?`#5a6a74`:`#59666c`,0,(r+o)/2,(i+s)/2,t-1.6,.2,Math.hypot(o-r,s-i)+.06,0,-Math.atan2(o-r,s-i),0,c?`gadget`:`metal`),e.style=0,n&&e.box(g1,0,r-.16,i,t-1.6,.3,.3,`metal`)}e.style=3,e.box(`#5a646b`,0,28.5,0,t-8,1.5,3.4,`gadget`),e.style=0,e.box(`#4a545c`,0,29.4,0,t-7,.22,4.4,`metal`);for(let n=0;n<=t/12;n++)hu(e,n%2?260:420,()=>i0(e,-r+1.4+n*(t-2.8)/(t/12),a,o,`#586b7d`));for(let t of[-1,1])c0(e,t,r,i);for(let n of[-12.2,-2.4,2.4,12.2])e0(e,Array.from({length:5},(e,n)=>(n-2)*(t-6)/4),n,a0);mu(e,0,a0,-2.4,()=>T1(e,-r+46,5,`#27456f`,{way:-1})),mu(e,0,a0,2.4,()=>T1(e,-r+52,4,`#7c3429`,{way:-1,stripe:`#ffd9a0`})),mu(e,0,a0,2.4,()=>T1(e,r-38,4,`#2d5648`,{stripe:`#ffd9a0`})),mu(e,0,a0,12.2,()=>T1(e,-r+60,6,`#b9b4a4`,{way:-1,stripe:`#4aa3ff`})),n||mu(e,0,a0,-12.2,()=>T1(e,8,7,`#27456f`,{way:-1}))}function c0(e,t,n,r){let i=t*n,a=e=>i+t*e,o=t*y1;for(let t of[-1,1]){e.box(r,a(-.75),-10.8,t*12.1,1.5,44.4,11.9,`brickwork`),e.style=1,e.box(`#4a4038`,a(.15),2.2,t*12.05,.7,4.6,10.2,`shop`),e.style=0,e.box(v1,a(.2),4.85,t*12.05,1.3,.7,11.6,`concrete`),e.box(_1,a(1.3),4.45,t*12.05,2.2,.14,10.4,`metal`),e.box(h1,a(2.3),4.33,t*12.05,.1,.07,10.2,`light`),e.lamp(`#ffb873`,a(2.5),3.6,t*11,34,20);for(let n of[6.55,17.5])e.box(v1,a(.1),5.2,t*n,1.1,13.2,.9,`concrete`);e.box(r,a(-1.9),6,t*16.15,3.7,39,3.6,`brickwork`);for(let n of[12.2,19.4,25.5])e.box(v1,a(-1.9),n,t*16.15,4.3,.6,4.2,`concrete`);e.shape(`cone`,`#4d7d72`,a(-1.9),28.4,t*16.15,4.6,5.2,4.6,0,0,0,`metal`),e.box(_1,a(-1.9),31.8,t*16.15,.1,2.4,.1,`metal`),e.box(`#ffb060`,a(.02),22.6,t*16.15,.1,3,.7,`light`)}e.box(`#5f4a40`,a(-.6),10.55,0,1.2,2.3,12.4,`concrete`),e.box(v1,a(-.3),11.5,0,2,.7,28.2,`concrete`);let s=r0(o0,14,14.2,13),c=r0(o0,13.1,14.2,12.1);for(let t=0;t<o0;t++)e.beam(v1,[a(-.9),...s[t]],[a(-.9),...s[t+1]],1.7,1.5,`concrete`),e.beam(`#ffc27a`,[a(-.2),...c[t]],[a(-.2),...c[t+1]],.14,.12,`light`);let l=20.4,u=23.6/9;e.box(g1,a(-.9),l,0,.8,.7,25.4,`metal`),e.style=5;for(let t=0;t<9;t++){let n=(t-4)*u,r=14.2+12.6*Math.sqrt(1-(n/13.6)**2);e.box(`#4a545e`,a(-.95),(l+r)/2,n,.24,r-l,2.462222222222222,`gadget`),e.style=0,t&&e.box(g1,a(-.85),(l+r)/2,n-u/2,.5,r-l,.24,`metal`),e.style=5}e.style=0;for(let t of[-1,1])e.box(g1,a(-.9),16.2,t*7.3,.5,8.2,.5,`metal`);e.shape(`disc`,_1,a(-.55),23.8,0,5.6,.7,5.6,0,0,y1,`metal`),B(e,`10`,`#1b2430`,`#fff3d6`,a(-.16),23.8,0,5,5,o,!1,{kind:`clock`,power:1});for(let t of[-1,1])e.box(`#a33426`,a(-3.4),12.8,t*2.4,.7,.7,2.6,`metal`),e.box(`#ff4a30`,a(-3),13.4,t*2.4,.2,.22,.3,`light`);e.box(`#233a5c`,a(.5),9.76,0,.49,3.64,22.44,`metal`),B(e,`METRO  07`,`#e8fbff`,`#14406e`,a(.8),9.76,0,21.86,3.4,o,!1,{kind:`box`,power:1.1}),e.lamp(`#bfe0ff`,a(5),6.5,0,14,20)}function l0(e,t){let n=t+1.2,r=t+50,i=`#c8ccc8`;e.box(`#6b4a3e`,0,(t-33)/2,0,21,t+33,21,`brickwork`),e.box(v1,0,t+.1,0,22,.9,22,`concrete`),e.box(`#55595d`,0,t+2.1,0,13,3.4,13,`concrete`),e.box(v1,0,t+3.9,0,13.8,.4,13.8,`concrete`);let a=e=>.55+5.2*(1-(e-n)/(r-n))**1.35,o=Array.from({length:8},(e,t)=>n+3+(r-n-3)*(1-(1-t/7)**1.25));for(let t=0;t<7;t++){let[n,r]=[o[t],o[t+1]],[s,c]=[a(n),a(r)],l=t%2?i:`#a8452f`;for(let[i,a]of[[1,1],[-1,1],[-1,-1],[1,-1]]){let[o,u]=[-a,i];e.beam(l,[i*s,n,a*s],[i*c,r,a*c],.46-t*.035,.46-t*.035,`metal`),e.beam(l,[i*s,n,a*s],[o*c,r,u*c],.17,.17,`metal`),e.beam(l,[o*s,n,u*s],[i*c,r,a*c],.17,.17,`metal`),e.beam(l,[i*c,r,a*c],[o*c,r,u*c],.2,.2,`metal`)}}let s=o[3]+.4;e.shape(`disc`,`#39464f`,0,s,0,9.6,.7,9.6,0,0,0,`metal`),e.shape(`disc`,`#ffb45c`,0,s+1.25,0,8.4,1.5,8.4,0,0,0,`light`),e.shape(`disc`,`#39464f`,0,s+2.4,0,9.9,.9,9.9,0,0,0,`metal`);for(let t=0;t<12;t++)e.box(_1,4.22*Math.cos(t*.5236),s+1.25,4.22*Math.sin(t*.5236),.16,1.5,.3,`metal`,-t*.5236);for(let[t,n]of[.4,1.9,3.3,4.6,5.5].entries()){let r=o[2]-3+t*5.2,c=a(r)+.9;Math.abs(r-s)<2.6||e.shape(`disc`,i,c*Math.cos(n),r,c*Math.sin(n),2.3,.8,2.3,-n,0,y1,`metal`)}e.shape(`pole`,i,0,r+5,0,.5,10.5,.5,0,0,0,`metal`);for(let t of[r+10.6,o[5],o[2]]){let n=t>r?0:a(t)+.2;for(let r of n?[-1,1]:[0])e.box(`#ff4530`,r*n,t,r*n,.6,.7,.6,`light`)}for(let n of[-1,1])e.box(_1,n*5.4,t+4.4,5.4,.8,.6,.8,`metal`),e.box(`#ffc78a`,n*5.4,t+4.76,5.4,.6,.1,.6,`light`)}var u0=Math.PI,d0=`#435560`,f0=class extends ea{constructor(e){super(),this.p=e,this.buckets=new Map,e.geometries.has(`landmark-ring`)||e.geometries.set(`landmark-ring`,new hn(.47,.03,6,36))}stamp(e,t,n=!1){let r=e+(n?`/light`:`/matte`);this.buckets.has(r)||this.buckets.set(r,{type:e,finish:n,instances:[]}),this.item.updateMatrix(),n&&ci(this.p.lamps,new k().multiplyMatrices(this.frame.matrix,this.item.matrix),t),this.buckets.get(r).instances.push([new k().multiplyMatrices(this.frame.matrix,this.item.matrix),t])}assemble(e=!1){let t=new M;for(let{type:n,finish:r,instances:i}of this.buckets.values()){let a=new O(this.p.geometry(n),this.p.mat(`#ffffff`,r?`unlit`:e&&n===`box`?`concrete`:`paint`),i.length);i.forEach(([e,t],n)=>{a.setMatrixAt(n,e),a.setColorAt(n,new P(t))}),a.computeBoundingSphere(),t.add(a)}return t}},p0={"skyport-rush":`#165378`,"palm-sprint":`#207a74`,"tidal-viaduct":`#b56539`,"neon-switchback":`#ad3e89`,"midnight-express":`#317a9b`,"redrock-rally":`#a45038`,"summit-run":`#476e68`,"caldera-rift":`#226c70`};function m0(e,t){let r=[],i=0;for(let t=1;t<e.length;t++){let n=e[t-1],a=e[t],o=a[0]-n[0],s=a[1]-n[1],c=Math.hypot(o,s);c<1e-4||(r.push({x:n[0],z:n[1],dx:o/c,dz:s/c,start:i,length:c}),i+=c)}let a=t.map(e=>({tile:e,box:n(e)}));return{segments:r,length:i,bounds:a,section:function(e){let t=Math.max(0,Math.min(e,i)),n=0,o=r.length-1;for(;n<o;){let e=Math.ceil((n+o)/2);r[e].start>t?o=e-1:n=e}let s=r[n],c=t-s.start,l=t/i,u=s.x+s.dx*c,d=s.z+s.dz*c,f=1/0,p=0;for(let e=0;e<a.length;e++){let{tile:t,box:n}=a[e];if(u<n.minX-.01||u>n.maxX+.01||d<n.minZ-.01||d>n.maxZ+.01)continue;let r=Math.abs(e/(a.length-1)-l);r<f&&(f=r,p=t.h*3)}return{x:u,z:d,y:p,dx:s.dx,dz:s.dz}}}}function h0(e,t,n,r,i){let{x:a,y:o,z:s,angle:c}=n;if(t.site(a,o,s,c),t.shape(`box`,d0,0,.1,0,.24,4.2,.24),t.shape(`box`,`#242c31`,0,2.6,0,8.1,2.55,.2),typeof document>`u`)return;let l=document.createElement(`canvas`);l.width=512,l.height=160;let u=l.getContext(`2d`);u.fillStyle=i,u.fillRect(0,0,512,160),u.fillStyle=`#f1eee4`,u.fillRect(0,0,12,160),u.font=`bold 50px Barlow, sans-serif`,u.textAlign=`left`,u.textBaseline=`middle`,u.fillText(r.toUpperCase(),28,82,459);let d=new un(l);d.colorSpace=mt;let f=new le({map:d});f.addEventListener(`dispose`,()=>d.dispose());let p=new F(new vt(7.94,2.4),f);p.userData.ownsMat=p.userData.ownsGeo=!0,p.position.set(a+Math.sin(c)*.16,o+2.6,s+Math.cos(c)*.16),p.rotation.y=c,e.add(p)}function g0(e){let t=[],n=null;for(let r=1;r<e.segments.length;r++){let i=e.segments[r],a=e.segments[r-1],o=a.dx*i.dz-a.dz*i.dx;Math.abs(o)>.012?(n||={start:i.start,end:i.start,sign:Math.sign(o)},n.end=i.start):n&&=(t.push(n),null)}return n&&t.push(n),t}function _0(e,t,n,r){e.site(n.x,t.y,n.z,Math.atan2(-t.dx,-t.dz)),e.shape(`box`,d0,0,.84,0,.14,2.14,.14),e.shape(`box`,`#ecede7`,0,1.9,0,2.35,1.7,.18),e.shape(`box`,`#f68a41`,0,2.65,.11,2.35,.2,.065,0,0,0,!0);let i={0:[[-.29,.44],[.29,.44],[.29,-.44],[-.29,-.44],[-.29,.44]],2:[[-.29,.44],[.29,.44],[.29,0],[-.29,0],[-.29,-.44],[.29,-.44]],5:[[.29,.44],[-.29,.44],[-.29,0],[.29,0],[.29,-.44],[-.29,-.44]]};[...String(r)].forEach((t,n)=>{let r=(n-.5)*.92,a=i[t].map(([e,t])=>[r+e,1.84+t,.125]);for(let t=1;t<a.length;t++)e.beam(`#202b32`,a[t-1],a[t],.14,.07,!0)})}function v0(e,n){let{x:r,z:i}=t(n),a=new om(e,[],39527);return fu(a),x1(a),a.site(r,n.h*3,i,(n.rot-1)*u0/2),s0(a,n.count*12),a.build(`neon`),lf(a),a.group}function y0(e,n,r,i){let a=u1(n,i);if(!Object.hasOwn(p0,r)){let t=l1(e,n,i,null);if(!a.length)return t;let r=new M,o=new f0(e);t&&r.add(t);for(let t of a)m1(r,o,e,t),t.design===`station`&&r.add(v0(e,t));return r.add(o.assemble()),r}let s=o(r);if(!s.length||!n.length)return null;let l=m0(s,n),u=new M,d=new f0(e),f=[];u.name=`Circuit scenery · `+r;let p=l.bounds.map(e=>e.box);for(let n of a)m1(u,d,e,n),p.push(t(n));function m(e,t,n){for(let r of p){let i=Math.max(r.minX-e,0,e-r.maxX),a=Math.max(r.minZ-t,0,t-r.maxZ);if(i*i+a*a<(n+1.5)**2)return!1}return f.every(r=>Math.hypot(r.x-e,r.z-t)>n+r.r+1)}function h(e,t,n,r){for(let i of r)for(let r of[n,-n]){let n=e.x+r*e.dz*(t+i),a=e.z-r*e.dx*(t+i);if(m(n,a,t))return f.push({x:n,z:a,r:t}),{x:n,z:a,sign:r}}return null}for(let[e,t]of c(r).entries()){let n=l.section(t.distance-19),a=h(n,4.35,e%2?1:-1,[8,12,17]);a&&i!==`neon`&&h0(u,d,{...a,y:t.y,angle:Math.atan2(-n.dx,-n.dz)},t.name,p0[r])}let g=g0(l);for(let[e,t]of g.entries()){let n=t.start-(g[e-1]?.end??0),r=(t.end-t.start)/(u0/2);if(r<10||r<22&&n>=135){let e=n>=56?50:25;if(n>=e+3){let n=l.section(t.start-e),r=i===`neon`&&h(n,0,t.sign,[7.65])||h(n,1.6,t.sign,[8.5,12,15]);r&&_0(d,n,r,e)}}let a=l.section(t.start-9),o=h(a,2.3,t.sign,[7.5,11,18]);if(o){d.site(o.x,a.y,o.z,Math.atan2(-a.dx,-a.dz)),d.shape(`box`,d0,0,.55,0,.2,2.5,.22),d.shape(`box`,`#2e3741`,0,1.9,0,4.2,1.56,.22);for(let n of[-1,0,1]){let r=t.sign;d.beam(e%2?`#ffeab6`:`#fff1d0`,[n-.26*r,2.47,.14],[n+.26*r,1.9,.14],.17,.12,!0),d.beam(e%2?`#ffeab6`:`#fff1d0`,[n+.26*r,1.9,.14],[n-.26*r,1.33,.14],.17,.12,!0)}}}let _=l1(e,n,i,r);return _&&u.add(_),u.add(d.assemble(!0)),u}function b0(e,t){return{...e,mapId:t}}var V=`#f6f0e2`,x0=`#2b4a57`,S0=`#8d8577`,C0=`#aab1b3`,w0=`#8a5a3b`,T0=(e,t,n,r,i,a,o=0,s=0,c=5)=>e.prism(tu(t,n,r,c,o,s),i,i+a);function E0(e,t,n,r,i,a,o=0){for(let s=o;s<a;s++){let a=s*3,o=i>0?0:-Math.PI/2,c={from:o,turn:Math.PI/2,crease:.7};e.skin(`#ffffff`,`matte`,!0),e.lathe(t,a,n,[[r,0],[r,.92]],6,c),e.lathe(t,a,n,[[r,2.32],[r,3]],6,c),e.skin(V).lathe(t,a,n,[[r,.92],[r+.07,.92],[r+.07,1],[r-.14,1]],6,c),e.skin(x0,`glass`).lathe(t,a,n,[[r-.14,1],[r-.14,2.32]],6,c),e.skin(V).lathe(t,a,n,[[r-.14,2.32],[r,2.32]],6,c);for(let i=1;i<4;i++){let s=o+i*Math.PI/8,c=Math.sin(s)*(r-.1),l=Math.cos(s)*(r-.1);e.bar([t+c,a+1,n+l],[t+c,a+2.32,n+l],.07)}}}function ev(e,t,n,r){e.skin(S0,`concrete`).box(0,r+.02,0,t-.5,.06,n-.5),e.skin(`#ffffff`,`matte`,!0).box(-t*.2,r+1.35,-n*.2,4.4,2.7,3.6),e.skin(V).box(-t*.2,r+2.76,-n*.2,4.8,.14,4),e.skin(C0,`metal`);for(let[i,a]of[[.12,-.28],[.22,-.28],[.32,-.12]])e.box(i*t,r+.62,a*n,1.5,1.1,1.1,.06);e.skin(C0,`planks`).lathe(t*.36,r,-n*.3,[[1.1,1],[1.1,3],[.05,3.7]],10),e.skin(S0,`metal`);for(let i of[.8,2.4,3.9,5.5])e.bar([t*.36+Math.sin(i)*.8,r,-n*.3+Math.cos(i)*.8],[t*.36+Math.sin(i)*.8,r+1,-n*.3+Math.cos(i)*.8],.12)}function tv(e,t,n,r){let i=r*3,a=-n/2;e.skin(V).box(t*.08,i/2+.6,a-.5,3.4,i+1.2,1.2,.06),e.skin(x0,`glass`);for(let n=1.6;n<i;n+=1.5)for(let r of[-.8,0,.8])e.box(t*.08+r,n,a-1.1,.5,.9,.08);for(let n of[-t*.3,t*.34]){e.skin(`#ffffff`,`matte`,!0).box(n,i/2,a-.16,.5,i,.5).box(n+4.4*Math.sign(-n),i/2,a-.16,.5,i,.5);for(let t=1;t<r;t++)e.skin(V).box(n+2.2*Math.sign(-n),t*3,a-.75,4.4,.18,1.6),e.skin(`#7fa9ab`,`tinted`).box(n+2.2*Math.sign(-n),t*3+.6,a-1.5,4.4,.9,.06)}e.skin(V).box(0,3.1,a-1.1,t*.94,.22,2.4);for(let n=-t*.45;n<=t*.46;n+=t*.18)e.box(n,1.5,a-2.1,.3,3,.3)}function nv(e,t,n,r,i){e.skin(`#d8c9ac`,`paving`).prism(tu(t,n,[.2,.2,1.6,1.6],4,0,r+n/2),-.6,.42,{bevel:.05}),e.skin(V),T0(e,t-.8,n-.3,[.2,.2,1.5,1.5],3.12,.26,0,r+n/2-.1),e.skin(i,`neon`).tube([[-t/2+1.2,3.25,r+n-.19],[t/2-1.2,3.25,r+n-.19]],.05,4),e.skin(V);for(let i=-t/2+1.7;i<=t/2-1.6;i+=(t-3.4)/5)e.lathe(i,.42,r+n-1,[[.26,0],[.2,.25],[.18,2.4],[.3,2.7]],8)}function rv(e,t){let n=22.55,r=2.9;e.skin(`#ffffff`,`windows`,!0).prism([[-11.275,-7],[n/2,-7],[n/2,4.1],[n/2-r,7],[-8.375,7],[-11.275,4.1]],0,12);for(let t of[-1,1])E0(e,t*(n/2-r),4.1,2.92,t,4,1);for(let i=1;i<4;i++)e.skin(V),T0(e,23.55,13,[.3,.3,3.3,3.3],i*3+2.44,.13,0,1),i%2&&e.skin(t,`neon`).tube([[-8.375,i*3+2.62,7.44],[-2.7,i*3+2.62,7.44]],.045,4).tube([[2.7,i*3+2.62,7.44],[n/2-r,i*3+2.62,7.44]],.045,4);e.skin(`#ffffff`,`matte`,!0),T0(e,22.650000000000002,14.1,[.1,.1,r,r],12,.85),e.skin(V),T0(e,22.95,14.4,[.1,.1,r,r],12.85,.14),e.skin(`#ffffff`,`matte`,!0).box(0,12.9,6,11,1.9,2.2,.1).box(0,13.5,6.1,7,3.2,2.2,.1),e.skin(V).box(0,13.92,6,11.2,.16,2.4).box(0,15.18,6.1,7.2,.16,2.4),e.skin(V).box(0,8.5,7.05,4.9,10.8,.5,.08),e.skin(`#ffffff`,`matte`,!0);for(let t of[-1.5,0,1.5])e.box(t,9.2+(t?0:.8),7.3,.62,12+(t?.2:1.8),1.2,.07);e.skin(x0,`glass`);for(let t of[-.75,.75])e.box(t,8.3,7.16,.82,9.8,.5);e.skin(t,`neon`);for(let t of[-1.5,0,1.5])e.box(t,9.4+(t?0:.8),7.92,.1,10.6,.06);nv(e,21.150000000000002,4.4,6.9,t),tv(e,n,14,4),ev(e,n,11,12)}function iv(e,t){let n=26.65,r=5.2,i=-8.125;e.skin(`#ffffff`,`windows`,!0).prism([[-13.325,-7],[n/2,-7],[n/2,4],[n/2-3,6.8],[-13.325,6.8]],0,18);for(let t=1;t<=6;t++){let n=tu(21.45+1.4,13.6,[.2,.2,4.4,.3],9,3.3,1.75),r=t*3-.22;if(e.skin(V).prism(n,r,r+.22),t===6)continue;let i=n.slice(1,-1).filter(([,e])=>e>-4),a=(e,t=0)=>i.map(([n,r])=>[n+t,e,r+t*.6]);e.skin(`#ffffff`,`matte`,!0).sheet(a(r+.22,-.05),a(r+.84,-.05)),e.skin(V).tube(a(r+.87,-.05),.06,4).tube(a(r+1.18,-.05),.035,4)}e.skin(`#ffffff`,`matte`,!0).box(i-r/2-.06,10.9,4.8,5.32,21.8,7,.12),e.skin(V).box(i-r/2,21.86,4.8,5.7,.2,7.5,.05).box(i-r/2,21.1,4.8,5.44,.14,7.24);for(let t=1;t<7;t++)e.at([i-r/2-1.1,t*3+.9,8.32],[0,Math.PI/2,0],()=>{e.skin(V).lathe(0,0,0,[[.92,-.1],[.92,.1],[.7,.1],[.66,0]],14),e.skin(x0,`glass`).lathe(0,0,0,[[.7,-.1],[.7,.02],[0,.02]],14)});e.skin(x0,`glass`).box(-9.375,11.2,8.2,1.1,17.4,.3),e.skin(V);for(let t=3;t<19;t+=1.1)e.box(-9.375,t,8.32,1.2,.09,.16);e.skin(t,`neon`).box(-8.245,11.6,8.42,.1,19.2,.1),e.skin(`#ffffff`,`matte`,!0),T0(e,26.45,13.4,[.2,.2,3,.2],18,.7),e.skin(V),T0(e,n,13.6,[.2,.2,3,.2],18.7,.12),e.skin(x0,`glass`).box(.875,1.45,6.9,17.5,2.5,.3),e.skin(V);for(let t=-7.325;t<n/2-2.4;t+=2.9)e.box(t,1.5,7.02,.22,3,.36);for(let t=0;t<18;t++){let n=-7.725+t*.98;e.skin(t%2?V:`#cf5a48`).sheet([[n,2.62,7.1],[n+.98,2.62,7.1]],[[n,1.98,10.2],[n+.98,1.98,10.2]]).sheet([[n,1.98,10.2],[n+.98,1.98,10.2]],[[n,1.68,10.2],[n+.98,1.68,10.2]])}e.skin(`#d8c9ac`,`paving`).box(0,-.25,9,n,.8,5.4,.05),tv(e,n,14,6),ev(e,22.65,12,18)}function av(e,t){t===0?(e.skin(`#ffffff`,`office`,!0).prism(tu(22,17,4,3),0,72),e.skin(V,`concrete`).box(-11.2,40,0,1.8,82,10).box(0,73.4,0,16,3,12),e.skin(x0,`glass`).box(0,77,0,11,5,8)):(e.skin(`#ffffff`,`windows`,!0).box(0,24,0,26,48,18).box(0,58,0,19,24,14).box(0,76,0,11,15,10),e.skin(V).box(0,48.4,0,27,1,19).box(0,70.4,0,20,1,15).box(0,84,0,12,1,11),e.skin(C0,`metal`).tube([[0,84,0],[0,99,0]],[.7,.1],5))}function ov(e,t){let n=13.65,r=n/2,i=5.775,a=t?6:12;e.skin(`#c6b693`,`paving`).box(0,-.16,0,n,.32,5.9),e.skin(V,`concrete`).box(0,-.5,0,n,.4,6.3,.06),e.skin(`#d9c8a6`,`concrete`);let o=Array.from({length:a+1},(e,t)=>{let n=Math.PI-t*Math.PI/a;return[Math.cos(n)*i,-7.2+Math.sin(n)*i]});for(let t of[2.7,-2.7]){let n=o.map(([e,n])=>[e,n,t]),r=o.map(([e])=>[e,-.7,t]);e.skinOver(t>0?[n,r]:[r,n],{closed:!1});for(let n of[-1,1])e.box(n*6.305,-10.35,t*.94,1.06,19.3,.34)}e.skinOver([o.map(([e,t])=>[e,t,-2.7]),o.map(([e,t])=>[e,t,2.7])],{closed:!1});for(let t of[-1,1])e.box(t*6.305,-10.35,0,1.06,19.3,5.2);e.skin(V,`concrete`);for(let t of[-1,1])e.box(t*r,-7.300000000000001,0,.9,.34,5.9,.06).box(t*r,-10.6,0,1.2,2.2,6.3,.1);e.skin(V);for(let n=0;n<9;n++)t?e.box(-6.075+n*1.52,.43,2.72,.2,.86,.2):e.lathe(-6.075+n*1.52,0,2.72,[[.15,0],[.08,.14],[.13,.42],[.06,.74],[.12,.86]],6);e.box(0,.93,2.72,n,.14,.34,.03).box(-6.825,.55,2.72,.46,1.1,.46,.04),e.skin(V,`concrete`).lathe(0,0,0,[[1.35,0],[1.6,.55],[1.6,.7],[1.32,.7],[1.32,.52],[0,.52]],t?7:16)}function sv(e,t,n,r,i,a){let o=r*3;e.skin(`#ffffff`,`windows`,!0).box(0,o/2,0,t,o,n),e.skin(V);for(let o=1;o<=r;o+=i)e.box(0,o*3-.1,.6,t+a,.24,n+a);e.skin(`#ffffff`,`matte`,!0).box(0,o+1.1,1,t*.4,2.6,n*.5),e.skin(V).box(t*.08,o/2+.6,-n/2-.6,3.4,o+1.2,1.2).box(0,3.1,-n/2-1.1,t*.94,.3,2.4),e.skin(x0,`glass`).box(t*.08,o/2,-n/2-1.2,2,o-2,.1);for(let r of[-1,1])e.skin(`#ffffff`,`matte`,!0).box(r*t*.3,o/2,-n/2-.4,.5,o,.9).box(r*t*.3-4.4*r,o/2,-n/2-.4,.5,o,.9)}var cv={lido:e=>rv(e,`#ff5fa8`),marlin:e=>iv(e,`#46d6ff`),breaker:function(e){let t=24.6;e.skin(`#f4efe4`,`windows`).box(0,18,-.6,t,36,13.8);for(let t of[-1,1]){e.skin(`#ffffff`,`windows`,!0).box(t*12.4,18,-1,1.6,36,12),e.skin(`#ffffff`,`matte`,!0).box(t*12.4,37,-1,1.7,2,12.1,.1).box(t*12.5,19,5.1,1.8,38,.7,.08).box(t*12.5,19,-7.1,1.8,38,.7,.08),e.skin(V).box(t*12.8,19.2,-1,1.5,38.4,2.6,.08),e.skin(x0,`glass`);for(let n=1;n<12;n++)e.box(t*13.56,n*3+1.4,-1,.06,1.7,1.5)}for(let t=1;t<=12;t++){let n=t*3-.2,r=Array.from({length:13},(e,n)=>{let r=n/12*2-1;return[r*13.3,8.2+1.15*Math.sin(r*4.2+t*.52)*(1-r**6)]});e.skin(V).prism([[-13.3,-6.5],[13.3,-6.5],...[...r].reverse()],n,n+.2),t!==12&&(e.skin(`#7fa9ab`,`tinted`).sheet(r.map(([e,t])=>[e,n+.2,t-.08]),r.map(([e,t])=>[e,n+1.18,t-.08])),e.skin(V).tube(r.map(([e,t])=>[e,n+1.2,t-.08]),.045,4))}tv(e,t,15,12),e.skin(V).box(0,38.6,-1,t*.62,3.4,7.5,.1).box(0,40.5,-.4,t*.7,.3,9.9,.08),e.skin(x0,`glass`).box(0,38.4,-.8,t*.56,2.4,15*.52),e.skin(`#d8c9ac`,`paving`).box(0,-.4,1.4,29.6,1.1,21,.05),e.skin(x0,`glass`).box(0,1.3,.1,24,2.7,14.2)},villa:function(e){let t=(t,n,r,i,a,o)=>{let s=r/2+.7,c=i/2+.7,l=Math.max(.1,s-c);e.skin(`#b9654a`,`roof`),e.face([[t-s,a,n+c],[t+s,a,n+c],[t+l,a+o,n],[t-l,a+o,n]]),e.face([[t+s,a,n-c],[t-s,a,n-c],[t-l,a+o,n],[t+l,a+o,n]]),e.face([[t+s,a,n+c],[t+s,a,n-c],[t+l,a+o,n]]),e.face([[t-s,a,n-c],[t-s,a,n+c],[t-l,a+o,n]]),e.skin(V).box(t,a-.1,n,2*s-.2,.22,2*c-.2)};e.skin(`#ffffff`,`windows`,!0).box(0,3,-1,16.4,6,9),t(0,-1,16.4,9,6.1,2.6),e.skin(`#ffffff`,`matte`,!0).box(5.2,4.6,1.2,4.6,9.2,5,.08),t(5.2,1.2,4.6,5,9.3,1.5);for(let t of[4.1,5.2,6.3])e.skin(x0,`glass`).box(t,7.7,3.72,.62,1.5,.1),e.skin(V).box(t,6.86,3.8,.84,.12,.3);let n=2.7,r=5.6;for(let t=0;t<4;t++){let i=-6.65+t*n,a=n/2-.28,o=[[],[]];for(let e=0;e<=8;e++){let t=Math.PI-e*Math.PI/8;o[0].push([i+Math.cos(t)*a,1.9+Math.sin(t)*a,r]),o[1].push([i+(e-4)/4*n/2,3.5,r])}e.skin(`#ffffff`,`matte`,!0),e.skinOver([o[0],o[1]],{closed:!1}),e.skinOver([o[0].map(([e,t])=>[e,t,5.1]),o[0]],{closed:!1});for(let t of[-1,1])e.skinOver([[[i+t*a,1.9,r],[i+t*n/2,1.9,r]],[[i+t*a,1.9,r],[i+t*n/2,3.5,r]]],{closed:!1})}for(let t=0;t<=4;t++)e.skin(`#ffffff`,`matte`,!0).box(-8+t*n,.95,5.359999999999999,.56,1.9,.5);e.skin(V).box(-2.5999999999999996,3.62,4.6,11.4,.26,2.8,.05),e.skin(x0,`glass`).box(-2.5999999999999996,1.3,3.56,4*n-.8,2.3,.12),e.skin(`#cdbb99`,`paving`).box(0,-.5,3.2,21,1,14,.06)},seafront:function(e){e.skin(`#e4d6ba`,`paving`).box(0,-.28,0,7,.56,12),e.skin(V,`concrete`).box(3.32,.06,0,.5,.34,12,.04).box(-3.38,-.06,0,.3,.34,12,.03),e.skin(`#cbb793`,`concrete`).box(3.1,-6.2,0,.6,12,12),e.skin(V);for(let t of[-6,-3,0,3])e.lathe(3.32,.2,t+.02,[[.16,0],[.09,.16],[.075,.84],[.13,.92],[0,1.05]],6);for(let t of[.5,.8,1.06])e.tube([[3.32,t,-6],[3.32,t,6]],.035,4)},furniture:function(e){e.skin(`#e9e2d0`,`concrete`).lathe(0,0,0,[[1.25,0],[1.45,.5],[1.45,.62],[1.2,.62],[1.2,.5],[0,.5]],16),e.skin(`#27505a`,`metal`).lathe(-2.5,0,3.6,[[.24,0],[.2,.4],[.08,.6],[.06,3.9]],8),e.tube([[-2.5,3.7,2.9],[-2.5,3.95,3.15],[-2.5,3.8,3.6],[-2.5,3.95,4.05],[-2.5,3.7,4.3]],.045,5),e.skin(`#ffe6b4`,`light`);for(let t of[2.9,4.3])e.lathe(-2.5,3.72,t,[[.05,0],[.24,.16],[.24,.36],[.05,.5]],8);e.skin(w0,`planks`);for(let t of[-.18,0,.18])e.box(1.9+t,.46,-3.6,.13,.05,2.2);for(let t of[.68,.86])e.box(1.6,t,-3.6,.05,.13,2.2);e.skin(`#27505a`,`metal`);for(let t of[-4.5,-2.7])e.bar([2.1,0,t],[2.1,.44,t],.07).bar([1.68,0,t],[1.56,.95,t],.07)},parasol:function(e){e.skin(V).tube([[0,-.4,0],[0,2.5,0]],.04,5);for(let t=0;t<10;t++){let n=t*Math.PI/5,r=n+Math.PI/5,i=(e,t,n)=>[Math.sin(n)*e,t,Math.cos(n)*e];e.skin(t%2?`#fbf6ea`:`#ffffff`,`matte`,!(t%2)),e.tri(i(0,2.72,n),i(1.75,2.1,n),i(1.75,2.1,r)),e.tri(i(0,2.68,n),i(1.75,2.06,r),i(1.75,2.06,n)),e.sheet([i(1.75,2.1,n),i(1.75,2.1,r)],[i(1.77,1.92,n),i(1.77,1.92,r)])}for(let t of[-1,1]){e.skin(V).box(t*1.15,.26,.3,.7,.07,1.35).at([t*1.15,.43,-.66],[0,-.75,0],()=>e.box(0,0,0,.7,.07,.75));for(let n of[-.3,.85])e.box(t*1.15,.1,n,.6,.24,.06);e.skin(`#ffffff`,`matte`,!0).box(t*1.15,.33,.3,.6,.08,1.3,.03)}},walkway:e=>ov(e,!1),"walkway-far":e=>ov(e,!0),lantern:function(e){e.skin(`#27505a`,`metal`).lathe(0,0,0,[[.26,0],[.22,.45],[.09,.7],[.065,6]],8),e.tube([[0,5.7,-1],[0,6.05,-.6],[0,5.95,0],[0,6.05,.6],[0,5.7,1]],.05,5),e.skin(`#c4965a`,`light`);for(let t of[-1,1])e.lathe(0,5.12,t,[[.05,0],[.27,.18],[.27,.4],[.06,.58]],8);e.skin(`#ffffff`,`matte`,!0).sheet([[.1,4.9,0],[.95,4.8,.06]],[[.1,3.1,0],[.95,3.35,.1]]),e.skin(`#27505a`,`metal`).bar([0,4.94,0],[1,4.84,.06],.045)},strand:function(e){let t=[],n=(e,t)=>.22*Math.sin(e*.21+t*.4)+.12*Math.sin(e*.57-t*.3);for(let e=0;e<=7;e++){let r=-15+e*4.4,i=e/7,a=[];for(let e=0;e<=18;e++){let t=e/9-1,o=1-.28*t*t,s=Math.abs(t)**7;a.push([t*43,3.1-5*i**.8-2.6*s+n(t*43,r)*(1-s),r*o])}t.push(a)}e.skin(`#efdcb0`,`sand`).skinOver(t,{closed:!1})},lifeguard:function(e){e.skin(V,`planks`);for(let t of[-1.3,1.3])for(let n of[-1.2,1.2])e.bar([t*1.25,-1.2,n*1.25],[t,2.2,n],.16);e.bar([-1.6,0,1.45],[1.4,1.9,1.25],.09).bar([1.6,0,1.45],[-1.4,1.9,1.25],.09),e.box(0,2.28,.3,3.6,.14,4.2),e.skin(`#ffffff`,`planks`,!0).box(0,3.45,-.35,2.6,2.2,2.3),e.skin(x0,`glass`).box(0,3.7,.82,1.9,.95,.06).box(1.32,3.7,-.35,.06,.95,1.4).box(-1.32,3.7,-.35,.06,.95,1.4),e.skin(`#e8604a`,`matte`).skinOver([[[-1.9,4.5,-1.9],[-1.9,4.5,1.8],[1.9,4.5,1.8],[1.9,4.5,-1.9]],[[-1.9,4.66,-1.9],[-1.9,4.66,1.8],[1.9,4.66,1.8],[1.9,4.66,-1.9]],[[-.3,5.35,-.4],[-.3,5.35,.3],[.3,5.35,.3],[.3,5.35,-.4]]]),e.skin(V);for(let t of[-1.7,1.7])e.bar([t,2.35,2.3],[t,3.2,2.3],.07);e.bar([-1.7,3.2,2.3],[1.7,3.2,2.3],.07).bar([-.9,-.9,4.2],[-.9,2.3,2.4],.1).bar([.1,-.9,4.2],[.1,2.3,2.4],.1);for(let t=1;t<6;t++)e.bar([-.9,-.9+t*.54,4.2-t*.3],[.1,-.9+t*.54,4.2-t*.3],.07);e.tube([[0,5.3,0],[0,7.4,0]],.03,4),e.skin(`#ffc93f`).sheet([[0,7.35,0],[1.1,7.25,.1]],[[0,6.7,0],[1.1,6.62,.18]])},lighthouse:function(e){let t=e=>3.05-e*.055;e.skin(`#cfc4ad`,`stone`).lathe(0,-4,0,[[6.2,0],[5.6,4.6],[5.4,5],[0,5]],20);for(let n=0;n<5;n++)e.skin(n%2?`#d5513a`:V,`concrete`).lathe(0,1,0,[[t(n*4.6),n*4.6],[t(n*4.6+4.6),n*4.6+4.6]],24);e.skin(V).lathe(0,24,0,[[t(23),0],[2.9,.9],[2.9,1.15],[0,1.15]],24),e.skin(`#30505a`,`metal`).lathe(0,25.1,0,[[1.55,0],[1.55,.9],[1.7,.9],[1.7,1.05],[0,1.05]],12),e.skin(`#cfe3df`,`glass`).lathe(0,26.1,0,[[1.45,0],[1.45,2.3]],12),e.skin(`#ffeebb`,`light`).lathe(0,26.3,0,[[.1,0],[.62,.4],[.62,1.4],[.1,1.8]],10),e.skin(`#30505a`,`metal`);for(let t=0;t<12;t++){let n=t*Math.PI/6,r=Math.sin(n),i=Math.cos(n);e.bar([r*1.5,26,i*1.5],[r*1.5,28.5,i*1.5],.09).bar([r*2.78,25.1,i*2.78],[r*2.78,26.2,i*2.78],.06)}for(let t of[25.65,26.2])e.tube(Array.from({length:17},(e,n)=>[Math.sin(n*Math.PI/8)*2.78,t,Math.cos(n*Math.PI/8)*2.78]),.04,4);e.skin(`#b23f2d`,`metal`).lathe(0,28.4,0,[[1.85,0],[1.75,.35],[.9,1.3],[.22,1.75],[.22,2.1],[0,2.2]],16),e.skin(x0,`glass`);for(let[n,r]of[[7,.5],[13,1.9],[19,.2]])e.at([Math.sin(r)*(t(n)-.1),n,Math.cos(r)*(t(n)-.1)],[r,0,0],()=>e.box(0,0,0,.7,1.3,.4));e.at([-5.6,1,3.4],[.5,0,0],()=>{e.skin(V).box(0,1.7,0,7,3.4,4.6),e.skin(`#b9654a`,`roof`).skinOver([[[-3.9,3.3,-2.8],[-3.9,3.3,2.8],[3.9,3.3,2.8],[3.9,3.3,-2.8]],[[-3.9,5,0],[-3.9,5,.02],[3.9,5,.02],[3.9,5,0]]]),e.skin(x0,`glass`).box(-1.8,1.9,2.32,1.1,1.3,.1).box(1.9,1.9,2.32,1.1,1.3,.1),e.skin(`#d5513a`,`planks`).box(0,1.2,2.34,1,2.2,.12)})},highrise0:e=>av(e,0),highrise1:e=>av(e,1),"lido-far":e=>{sv(e,22.6,14,4,1,1),e.skin(V).box(0,8.6,7.2,4.6,12,.8),e.skin(V).box(0,3.2,9.2,21,.3,4.2)},"marlin-far":e=>{sv(e,26,14,6,1,1.6),e.skin(`#ffffff`,`matte`,!0).box(-10.7,10.8,5,5.2,21.8,7)},"breaker-far":e=>sv(e,24.6,15,12,1,2.6)};function lv(e,t){for(let n of t)El(e,n,cv[n])}function H(e,t,n,r,i,a,o=0,{wall:s=`#cdbb99`,floor:c=`#dfd0b2`,foot:l=`#8f866f`,rock:u=`#a08f7c`,finish:d=`paving`,rubble:f=1,seen:p=190}={}){e.site(t,0,n,o);let m=L-3;if(e.box(s,0,(a-.3+m)/2,0,r,a-.3-m,i,`concrete`),e.box(c,0,a-.16,0,r+.5,.32,i+.5,d),e.box(l,0,L+.5,0,r+.9,2.4,i+.9,`stone`),(e.shores??=[]).push({x:t,z:n,w:r+1,d:i+1,yaw:o}),!f)return;let h=Math.cos(o),g=Math.sin(o),_=2*(r+i);for(let a=0;a<_;a+=(4.6+2*e.random())/f){let[o,s]=a<r?[a-r/2,i/2]:a<r+i?[r/2,i/2-(a-r)]:a<2*r+i?[r/2-(a-r-i),-i/2]:[-r/2,-i/2+(a-2*r-i)],c=t+1.04*o*h+1.04*s*g,l=n-1.04*o*g+1.04*s*h,d=(3+4.5*e.random())/Math.sqrt(f);e.ground(c,l)>L+1||!e.clear(c,l,d+2)||(e.site(c,L+d*.1,l,e.random()*6.28),e.detail(()=>e.shape(`boulder`+Math.floor(e.random()*4),u,0,0,0,d*1.2,d*.8,d,0,.2,.1,`stone`),e.p.store?.light?p*.6:p))}}var uv=Math.PI,U=uv/2,dv=`#f6ecd6`,fv=`#f3bd9c`,pv=`#bcdccb`,mv=`#eda9a4`,hv=`#b9d0dc`,gv=`#f2dc9d`,_v=`#1d3c52`,vv={lido:14,marlin:14,breaker:15};function yv(e,t,n,r,i,a,o,s,c=`#ffe9c9`,l=`#1b3743`){if(e.site(n,r,i,a),e.levels(150,()=>e.shape(t,o,0,0,0),()=>e.shape(t+`-far`,o,0,0,0)),!s)return;let u=vv[t]/2;if(t===`lido`)e.box(l,0,4.05,u+3.6,8.4,1.26,.16),B(e,s,c,l,0,4.05,u+3.7,8.2,1.1);else if(t===`marlin`){e.box(l,-13.1,13.4,u+2.6,.34,11.4,2.3);for(let t of[-1,1])B(e,s,c,l,-13.1+t*.19,13.4,u+2.6,2,11,t*U)}else e.box(l,0,38.6,3.2,12.4,2.3,.2),B(e,s,c,l,0,38.6,3.32,12,2)}function bv(e,t,n,r,i=8+5*e.random()){e.plant(`palm`,t,n,r,i,{variants:2})}function xv(e,t,n,r,i,a=0){for(let o=-r/2+6;o<r/2-3;o+=12)e.site(t,i,n+o,a),e.detail(()=>e.shape(`furniture`,dv,0,0,0),150),e.lamp(`#ffd9a0`,-2.5,4,3.6,3.6,15),bv(e,t,i+.4,n+o)}function Sv(e,t,n,r,i,a=0){for(let o=-r/2+6;o<r/2;o+=12)e.site(t,i,n+o,a),e.shape(`seafront`,dv,0,0,0);xv(e,t,n,r,i,a)}function Cv(e){H(e,-139.5,-92.5,38,136,-.3),xv(e,-154.4,-92.5,136,-.3),yv(e,`lido`,-138,-.3,-146.5,-U,pv,`AZURO`),yv(e,`marlin`,-138,-.3,-119.5,-U,dv,`CORALINA`,`#ffd7e6`,`#a83b5a`),yv(e,`lido`,-138,-.3,-92.5,-U,fv,`SOLANA`,`#fff2cf`,`#b4552f`),yv(e,`marlin`,-138,-.3,-65.5,-U,hv,`TIDEWAY`,`#d8fbff`,`#1c6272`),yv(e,`lido`,-138,-.3,-38.5,-U,gv,`PELICAN`),H(e,-246,-10,36,142,-.45),xv(e,-232.6,-10,142,-.45,uv),yv(e,`breaker`,-250,-.45,-63,U,dv,`MIRADOR`),yv(e,`lido`,-250,-.45,-36,U,mv,`BELMAR`,`#fff2cf`,`#8d3447`),yv(e,`marlin`,-250,-.45,-9,U,pv,`LAGUNA`,`#eafff4`,`#1f6b5b`),yv(e,`breaker`,-250,-.45,19.5,U,fv,`ATLANTA BAY`),yv(e,`lido`,-250,-.45,46.5,U,dv,`CORSO`),H(e,-199,-69,32,31,-.3),yv(e,`marlin`,-197,-.3,-69,U,mv,`FLAMENCO`,`#ffe1ec`,`#99324f`),H(e,-158,115,66,28,-.2),yv(e,`marlin`,-175,-.2,115,uv,gv,`PARADISO`,`#fff2cf`,`#b4552f`),yv(e,`lido`,-140,-.2,115,uv,hv,`SEABREEZE`),H(e,-110,-244,66,32,-.3),yv(e,`breaker`,-126,-.3,-246,0,hv,`HORIZON`),yv(e,`lido`,-96,-.3,-246,0,fv,`RIVIERA`);for(let t=-140;t<-78;t+=9)bv(e,t,-.3,-230.5);H(e,-14,-218,62,30,-.3,-.5),yv(e,`marlin`,-28.5,-.3,-227,-.5,dv,`LUMIERE`,`#ffd7e6`,`#a83b5a`),yv(e,`breaker`,-1,-.3,-212,-.5,pv,`OCEANO`),H(e,133.5,-177,106,25,2.4);for(let[t,n]of[dv,fv,gv,mv].entries()){let r=96+t*25;e.site(r,2.4,-178,0),e.shape(`villa`,n,0,1,0),bv(e,r+11.8,2.3,-169),bv(e,r-7,2.3,-186.5,9)}}function wv(e,t,n,r,i,a=0){let o=Math.cos(r),s=Math.sin(r),c=L+1.55;e.site(t,c,n,r),e.shape(`strand`,dv,0,0,0);for(let[i,a,c,l]of[[0,-4,62,26],[-31,-5,14,18],[31,-5,14,18]])(e.shores??=[]).push({x:t+i*o+a*s,z:n-i*s+a*o,w:c,d:l,yaw:r});let l=e=>.85-2.2*Math.max(0,(e+6)/22);e.shape(`lifeguard`,a?`#7cc4bd`:`#f0c25a`,a?-14:16,.1,2.6);for(let t=0;t<i;t++){let n=-31+t%8*8.6+e.random()*2.4,r=-3+Math.floor(t/8)*6+e.random()*1.6;Math.abs(n-(a?-14:16))<5||e.detail(()=>e.shape(`parasol`,[`#e0604a`,`#2c9aa0`,`#efb23f`,`#3f6fa3`][(t*7+a)%4],n,l(r),r,1,1,1,(e.random()-.5)*.5))}for(let r=0;r<9;r++){let i=-34+r*8.5+e.random()*3,a=-9+e.random()*2.5;bv(e,t+i*o+a*s,c+1.2,n-i*s+a*o)}}function Tv(e){for(let t of[-1,1])for(let n=0;n<12;n++){let r=-57+n*13.65,i=r<-36?3:6;e.site(r,i,204+t*11.5,t>0?0:uv),e.levels(75,()=>e.shape(`walkway`,dv,0,0,0),()=>e.shape(`walkway-far`,dv,0,0,0)),e.detail(()=>e.shape(`lantern`,[`#e0604a`,`#2c9aa0`,`#efb23f`][n%3],5.6,0,1.2,1,1,1,U)),e.lamp(`#ffd9a0`,5.6,5.3,1.2,3.6,16),(t>0||r<-8||r>20)&&bv(e,r,i+.5,204+t*11.5,9+4*e.random())}Sv(e,-83,136,72,2.4),Sv(e,58,-66,60,2.2,uv)}function Ev(e){for(let[t,[n,r,i,a]]of[[198,56,26,26],[199,38,37,34],[202,11,45,38],[198,-18,36,34],[201,-46,48,38],[197,-74,39,34],[185,-98,30,26]].entries()){e.site(n,i/2-7,r,U+(t%2?.12:-.1)),e.shape(t%2?`crag1`:`crag0`,`#b9977a`,0,0,0,a*1.16,i,19,0,0,0,`stone`),e.site(n-19,i*.42-9,r+5,-U+(t%2?.2:-.15)),e.shape(t%2?`crag0`:`crag1`,`#ad8d72`,0,0,0,a*1.2,i*.9,17,0,0,0,`stone`),e.site(0,0,0),e.shape(`boulder`+t%4,`#ad8d72`,n-9,i*.42-11,r,23,i*.98,a*1.02,t*1.3,0,0,`stone`);for(let i of[-1,0,1])e.shape(`boulder`+(t+i+5)%4,`#b08f74`,n+6+2*e.random(),1.6,r+i*11,10,9+5*e.random(),12,t+i,0,.1,`stone`);for(let t=0;t<4;t++)bv(e,n-7-4*e.random(),i*.84-11,r+(t-1.5)*5,7+5*e.random());for(let t=0;t<5;t++)e.plant(`bush`,n-6-6*e.random(),i*.8-11,r+(t-2)*4.4,2+1.4*e.random(),{variants:4})}for(let[t,n,r,i,a]of[[190,69,29,30,.05],[172,58,22,22,-.7],[176,-105,27,25,uv-.2]])e.site(t,r/2-8,n,a),e.shape(`crag1`,`#b9977a`,0,0,0,i,r,13,0,0,0,`stone`);for(let t=0;t<34;t++){let n=5+15*e.random()**1.6,r=262+e.random()*26,i=92-e.random()*262;e.site(r,L+n*.12,i,e.random()*6.28),e.shape(`boulder`+t%4,`#a98a70`,0,0,0,n*1.3,n*.8,n,0,.1,.1,`stone`)}for(let[t,n,r]of[[296,34,30],[306,14,19],[287,-96,24],[150,-243,13],[198,-226,12]]){e.site(t,L+r*.36,n,r),e.shape(`boulder`+r%4,`#ad8d72`,0,0,0,r*.9,r,r*.8,0,0,0,`stone`),e.shape(`boulder`+(r+1)%4,`#a98a70`,r*.5,-r*.28,r*.2,r*.7,r*.5,r*.7,1,0,0,`stone`);for(let i=0;i<3;i++)e.plant(`bush`,t+i*2-2,L+r*.82,n+i-1,2.6,{variants:4})}e.site(180,L+4.6,-214,.3),e.shape(`lighthouse`,dv,0,0,0),e.site(0,0,0);for(let t=0;t<12;t++){let n=t*.523,r=6+t%2*3;e.shape(`boulder`+t%4,`#a98a70`,179+Math.sin(n)*r,L+.6,-213+Math.cos(n)*r,11,9,9,n*3,0,0,`stone`)}}function ey(e,t,n,r,i,a,o=1){e.site(n,L-.12,r,i);let s=()=>ll(e,n+r,()=>e.shape(t,a,0,0,0,o,o,o),t===`yacht`?.6:1);t===`yacht`?s():e.detail(s,190)}function ty(e){let t=[`#f6f4ec`,_v,`#f6f4ec`,`#8f2f2b`,`#f6f4ec`,`#2d6d74`];for(let[n,r,i,a]of[[-12,-167,12,[-1,1]],[-106,-160,7,[1]],[16,-80,5,[1]]])for(let o=0;o<i;o++){let i=r+o*12;if(e.site(n,L,i,0),e.shape(`jetty`,dv,0,0,0),!(o%2)){for(let r of a)if(e.shape(`jetty`,dv,r*7.4,0,0,1,1,1,U),!(n===-12&&r>0&&o<7))for(let a of[1,2]){let s=(o+a+r)%4?`sloop`:`runabout`;ey(e,s,n+r*7.9,i+a*4.1-.4,r*U,t[(o+a*2+r+1)%6],s===`sloop`?.95+.1*e.random():1)}}}for(let[t,n]of[-161,-137,-113].entries())ey(e,`yacht`,7.2,n,U,[`#f6f4ec`,_v,`#f6f4ec`][t],1);ey(e,`yacht`,-33,46,.74,`#f6f4ec`,1.15),ey(e,`yacht`,22,122,2.3,_v,1.1),ey(e,`yacht`,-290,-120,.5,`#f6f4ec`,1.2);for(let[n,[r,i]]of[[-44,92],[8,64],[58,112],[40,34],[150,20],[128,-40],[-120,30],[-10,262],[86,268],[270,170]].entries())ey(e,`sloop`,r,i,n*1.7,t[n%6],1.15)}function ny(e){for(let[t,n,r,i]of[[[-60,-640],[330,-470],20,1],[[610,-330],[735,30],11,.7],[[-740,180],[-735,-80],10,.8],[[-250,610],[60,625],13,.75]]){let a=Math.atan2(n[0]-t[0],n[1]-t[1])+U;for(let o=0;o<r;o++){let s=o/(r-1),c=[Math.sin(a),Math.cos(a)],l=e=>[t[0]+(n[0]-t[0])*s+c[0]*e,t[1]+(n[1]-t[1])*s+c[1]*e],[u,d]=l(-30-34*e.random());e.site(u,-7,d,a+.3*(e.random()-.5));let f=i*(.45+.75*e.random()*(1-(2*s-1)**2)+.15*e.random());e.shape(o%3?`highrise0`:`highrise1`,[`#7f9dab`,dv,`#c8b7a4`,`#8fa6a8`][o%4],0,0,0,1+.3*e.random(),f,1.1),o%4!=1&&([u,d]=l(8+8*e.random()),e.site(u,-8,d,a+uv*(Math.hypot(u+c[0],d+c[1])>Math.hypot(u,d))),e.shape([`lido-far`,`marlin-far`,`breaker-far`][o%3],[dv,fv,pv,mv,gv][o%5],0,0,0,1.1,1.1,1.1))}}}function ry(e){for(let t=0;t<620;t++){let n=e.random()*560-280,r=e.random()*530-270,i=e.ground(n,r);i<L+2.4||!e.clear(n,r,2.4)||e.shores.some(e=>!e.yaw&&Math.abs(n-e.x)<e.w/2+1&&Math.abs(r-e.z)<e.d/2+1)||(t%5?e.plant(`bush`,n,i-.05,r,.7+1.1*e.random(),{variants:4}):e.clear(n,r,7)&&bv(e,n,i-.1,r,7+6*e.random()))}}var iy=`#cfcabd`,W=`#2a3036`,ay=`#6b767d`,oy=`#aaa79b`,sy=`#7d4527`,cy=`#22414e`,ly=`#b9bfc1`,uy=`#e5a42b`,dy=`#ffc27a`,fy=`#ff3b30`,G=`#efece2`,py=`#17191b`,my=(e,t,n)=>[[-e,-t+n],[-e,t-n],[-e+n,t],[e-n,t],[e,t-n],[e,-t+n],[e-n,-t],[-e+n,-t]];function hy(e,t,n,r,i,a,o,s){let c=e=>r+(i-r)*e;for(let l of[-1,1]){e.bar([l*t,n,r],[l*t,n,i],s*1.5).bar([l*t,n+a,r],[l*t,n+a,i],s*1.5);for(let r=0;r<=o;r++)e.bar([l*t,n,c(r/o)],[l*t,n+a,c(r/o)],s);for(let r=0;r<o;r++)e.bar([l*t,r%2?n:n+a,c(r/o)],[l*t,r%2?n+a:n,c((r+1)/o)],s)}for(let r=0;r<=o;r+=2)e.bar([-t,n+a,c(r/o)],[t,n+a,c(r/o)],s).bar([-t,n,c(r/o)],[t,n,c(r/o)],s)}var gy=e=>e.skin(`#ffffff`,`container`,!0).box(0,0,0,6,2.72,2.96),_y={deck:6.5,from:-13,rows:7,step:6.3};function vy(e,t){let n=e.skin(`#ffffff`,`matte`,!0),r=t?0:.08;for(let e of[-3.4,3.4]){for(let t of[-8,8])n.box(e,7.6,t,.7,13,.7,r);n.box(e,14.6,0,.9,1.4,18.4,r)}for(let i of[-8,8]){if(n.box(0,1.6,i,9.4,.8,.9,r),e.skin(py),t)e.box(-3.2,.8,i,3,1.4,.6).box(3.2,.8,i,3,1.4,.6);else for(let t of[-4,-2.4,2.4,4])e.at([t,.8,i],[0,Math.PI/2,0],()=>e.lathe(0,0,0,[[.6,-.34],[.8,-.22],[.8,.22],[.6,.34]],10));e.skin(`#ffffff`,`matte`,!0)}e.skin(uy).box(0,15,2.4,5.6,.7,2.8,r),e.skin(cy,`tinted`).box(-2.4,13,4.6,1.6,1.7,1.9,r),e.skin(G).box(-2.4,14,4.6,1.8,.2,2.1).box(4.4,2.8,-7.4,1.2,1.8,3,r),e.skin(W,`metal`);for(let t of[-1.7,1.7])for(let n of[1.6,3.2])e.bar([t,14.6,n],[t,10.6,n],.07);e.skin(uy,`metal`).box(0,10.4,2.4,6,.3,2.4),e.skin(`#fff0cf`,`light`).box(-3.4,13.8,-5,.5,.1,.5).box(3.4,13.8,5,.5,.1,.5),e.skin(fy,`light`).box(0,15.7,-8.6,.3,.3,.3)}function yy(e,t){for(let n of[-1,1])e.skin(`#c9c1ae`,`concrete`).prism(my(1.7,2.1,.5).map(([e,t])=>[n*3.4+e,t]),-t,-3),e.skin(`#d5682f`).prism(my(1.74,2.14,.5).map(([e,t])=>[n*3.4+e,t]),-9.4,-8.2);e.skin(`#cdc5b2`,`concrete`).skinOver([-7,-4.8,4.8,7].map(e=>{let t=Math.abs(e)>5?-1.9:-3.7;return[[e,-.44,-2.5],[e,-.44,2.5],[e,t,2.3],[e,t,-2.3]].reverse()}),{crease:.8}),e.skin(`#8d897c`,`concrete`).box(0,1-t,0,13.2,4,7.8)}function by(e,t){let n=-t;for(let t of[-1,1])e.skin(`#c9c1ae`,`concrete`).skinOver([[n-1,1.9,2.3],[-7.4,1.65,2.05],[-3.6,1.65,2.05]].map(([e,n,r])=>my(n,r,.5).map(([n,r])=>[t*3.4+n,e,r]).reverse()),{crease:.8}),e.skin(`#4a4f3e`,`concrete`).prism(my(1.96,2.36,.5).map(([e,n])=>[t*3.4+e,n]),n,n+2.6),e.skin(`#d5682f`).prism(my(1.74,2.14,.5).map(([e,n])=>[t*3.4+e,n]),-9.4,-8.2),e.skin(ay,`metal`).tube([[t*5.3,n+2,1.2],[t*5.2,-4,1.2],[t*6.2,-1.4,1.2]],.13,6),e.skin(`#9b8264`,`concrete`).box(t*3.4+.8,-5.4,2.06,.22,3.4,.02).box(t*3.4-.9,-6,-2.06,.26,4.2,.02),e.skin(W,`metal`).box(t*4.6,-.28,0,1.4,.3,2.6),e.skin(dy,`light`).box(t*7.03,-1.25,0,.1,.16,1.3);e.skin(`#cdc5b2`,`concrete`).skinOver([-7,-4.8,4.8,7].map(e=>{let t=Math.abs(e)>5?-1.9:-3.7;return[[e,-.44,-2.5],[e,-.44,2.5],[e,t+.4,2.5],[e,t,2.1],[e,t,-2.1],[e,t+.4,-2.5]].reverse()}),{crease:.8}),e.skin(`#8d897c`,`concrete`).prism(my(6.6,3.9,1).map(([e,t])=>[e,t]),n-3,n+1.1,{bevel:.2}),e.skin(`#3a4136`,`concrete`).prism(my(6.66,3.96,1),n-2,n+.5),e.skin(py);for(let t of[-4.4,0,4.4])for(let r of[-1,1])e.box(t,n+.3,r*4.1,.7,2,.4,.08)}var xy=[`#b5482f`,`#2c6f80`,`#c99236`,`#41608c`,`#8f3a30`,`#b8b09a`,`#3f7a58`,`#a34f63`];function Sy(e,t,n,r,i,a,o){let s=(e,r)=>e<0||r<0||e>=t||r>=n?0:o-(e*5+r*3+i*7)%3;for(let o=0;o<t;o++)for(let c=0;c<n;c++){let l=s(o,c);for(let u=0;u<l;u++){if(u<l-1&&Math.min(s(o-1,c),s(o+1,c),s(o,c-1),s(o,c+1))>u)continue;e.skin(xy[(o*3+c*5+u*2+i)%xy.length],`container`);let d=(o-(t-1)/2)*r,f=(c-(n-1)/2)*3.05,p=1.36+u*2.76;a?e.box(f,p,d,2.96,2.72,6):e.box(d,p,f,6,2.72,2.96)}}}var Cy={cargo0:e=>Sy(e,_y.rows,5,_y.step,0,!0,4),cargo1:e=>Sy(e,_y.rows,5,_y.step,3,!0,5),pile0:e=>Sy(e,3,4,6.4,1,!1,4),pile1:e=>Sy(e,3,4,6.4,4,!1,5),crane:function(e){let t=t=>e.skin(`#ffffff`,t??`matte`,!0),n=6.4,r=7.2;for(let i of[-7.2,r]){e.skin(ay,`metal`).box(0,.06,i,20,.1,.22),t().box(0,2.7,i,15.200000000000001,1.3,1.1,.12);for(let t of[-1,1]){e.skin(ay,`metal`).box(t*n,1.5,i,3.8,.8,.8,.1),e.skin(py);for(let r of[-1.3,-.45,.45,1.3])e.at([t*n+r,.5,i],[0,Math.PI/2,0],()=>e.lathe(0,0,0,[[.4,-.2],[.4,.2]],8));e.skin(uy).box(t*8.7,1.2,i,.5,1,.7,.06)}}for(let i of[-1,1]){let a=i*n,o=i*4.1;t();for(let t of[-7.2,r])e.skinOver([[3.2,a,.72,.78],[13,a*.87,.62,.68],[23.4,o,.5,.56]].map(([e,n,r,i])=>my(r,i,.14).map(([r,i])=>[n+r,e,t+i]).reverse()),{crease:.8});e.box(a*.87,13,0,.9,1.1,2*r,.1).box(o,23.2,0,.9,1.2,15.4,.1),e.tube([[a*.86,13.4,-6.7],[o,22.6,6.7]],.22,6).tube([[a*.97,3.4,6.8],[a*.88,12.5,-7.2+.6]],.2,6),e.skinOver([[23.6,o,r,.5],[41.6,i*1.3,1.6,.34]].map(([e,t,n,r])=>my(r,r,.1).map(([r,i])=>[t+r,e,n+i]).reverse()),{crease:.8}),e.tube([[o,23.8,-7.2],[i*1.35,41,1]],.24,6),e.skin(W,`metal`);for(let[t,n]of[[19,25.6],[35,25.6],[-19,25.6]])e.tube([[i*1.3,41.4,1.5],[i*2.5,n,t]],.09,4,{crease:-1})}t().box(0,41.8,1.5,3.8,.7,1.1,.1).box(0,32.6,4.432000000000001,5.4,.5,.5).box(0,13,-7.2,2*n*.87,.8,.7,.1).box(0,23.3,-7.2,8.2,1,.9,.1).box(0,23.3,r,8.2,1,.9,.1),hy(t(`metal`),2.6,23.3,-21,37,2.2,20,.16),e.skin(ay,`metal`).box(0,23.2,8,.5,.3,57).box(3.3,23.3,8,1.1,.08,57),e.tube([[3.85,24.4,-20],[3.85,24.4,36.5]],.04,4);for(let t=-20;t<37;t+=4)e.bar([3.85,23.3,t],[3.85,24.4,t],.05);e.skin(G,`container`).box(0,28,-13.6,6.4,4.4,10.4),t().box(0,30.35,-13.6,6.9,.3,10.9,.06).box(0,25.7,-13.6,6.8,.3,10.8),e.skin(ay,`metal`).box(-1,31,-15,1.6,1.2,2.4,.08).lathe(1.4,30.4,-11,[[.5,0],[.5,.8],[.7,.9],[.7,1.1]],8);for(let t of[-1,1])for(let n of[-16.6,-13.6,-10.6])e.box(t*3.24,28.4,n,.08,1.3,1.9);e.skin(dy,`light`).box(3.25,29.7,-11.4,.1,.3,.5).box(-3.25,29.7,-11.4,.1,.3,.5),e.skin(ay,`metal`);for(let t=0;t<7;t++){let n=2.8+t*2.95,r=t%2?1.6:-1.6,i=7.800000000000001-t*.34;e.bar([i,n,-6.2-r],[i,n+2.95,-6.2+r],.8,.12).box(i,n+2.95,-6.2+r*1.25,1.1,.08,1),e.bar([i+.45,n+1,-6.2-r],[i+.45,n+3.95,-6.2+r],.05)}for(let t of[-6,3,13,23,33])e.skin(W,`metal`).box(-2.9,23,t,.6,.3,.7),e.skin(`#fff0cf`,`light`).box(-2.9,22.83,t,.5,.06,.56);e.skin(fy,`light`).box(0,42.5,1.5,.5,.7,.5).box(0,25.9,37,.4,.4,.4)},"crane-far":function(e){let t=e.skin(`#ffffff`,`matte`,!0);for(let e of[-1,1]){for(let n of[-7.2,7.2])t.bar([e*6.4,0,n],[e*4.1,23.6,n],1.3);t.box(e*5.6,13,0,.9,1.1,14.4).bar([e*5.6,13,-7],[e*4.1,23,7],.4),t.bar([e*4.1,23.6,7.2],[e*1.3,42,1.6],.8).bar([e*4.1,23.8,-7.2],[e*1.3,41,1],.5)}for(let e of[-7.2,7.2])t.box(0,2.7,e,15.4,1.6,1.4);for(let n of[-1,1]){t.box(n*2.6,23.3,8,.4,.4,58).box(n*2.6,25.5,8,.4,.4,58);let r=e.lean?6:10,i=58/r;for(let e=0;e<r;e++)t.bar([n*2.6,e%2?23.4:25.4,-21+e*i],[n*2.6,e%2?25.4:23.4,-21+(e+1)*i],.26)}t.box(0,41.8,1.5,3.8,.7,1.1),e.skin(W,`metal`);for(let[t,n]of[[35,25.6],[-19,25.6]])e.bar([0,41.4,1.5],[0,n,t],.2);e.skin(G,`container`).box(0,28,-13.6,6.4,4.4,10.4),e.skin(`#ffffff`,`matte`,!0).box(0,30.35,-13.6,6.9,.4,10.9).box(0,25.7,-13.6,6.8,.4,10.8),e.skin(`#fff0cf`,`light`).box(-2.9,22.9,13,.5,.14,40),e.skin(fy,`light`).box(0,42.6,1.5,.7,.9,.7)},hoist:function(e){e.skin(uy).box(0,22.9,0,4.6,.6,4,.08),e.skin(G).box(-1.3,20.9,3.4,2,.24,2.6,.05).box(-1.3,22.5,3.4,2,.2,2.6,.05),e.skin(cy,`tinted`).box(-1.3,21.7,3.4,1.84,1.5,2.4),e.skin(G);for(let t of[-2.26,-.34])for(let n of[2.2,4.6])e.box(t,21.7,n,.12,1.7,.12);e.skin(dy,`light`).box(-1.3,22.34,3.4,1.2,.05,1.2),e.skin(W,`metal`);for(let t of[-1.9,1.9])for(let n of[-.9,.9])e.tube([[t*.8,22.7,n],[t,11.2,n]],.045,4,{crease:-1});e.skin(uy,`metal`).box(0,10.9,0,6.1,.34,.5).box(0,11.1,0,3.6,.5,1.6,.06);for(let t of[-2.9,2.9])e.box(t,10.85,0,.34,.4,2.5)},"hoist-far":function(e){e.skin(uy).box(0,22.9,0,4.6,.6,4).box(0,11,0,6.1,.5,2.2),e.skin(G).box(-1.3,21.7,3.4,2,1.8,2.6),e.skin(cy,`tinted`).box(-1.3,21.7,3.4,2.04,1.2,2.2),e.skin(W,`metal`).box(-1.7,17,0,.1,11.6,.1).box(1.7,17,0,.1,11.6,.1)},container:function(e){e.skin(`#ffffff`,`container`,!0).box(0,0,0,5.92,2.6,2.86),e.skin(`#ffffff`,`matte`,!0);for(let t of[-2.96,2.96])for(let n of[-1.42,1.42])e.box(t,0,n,.17,2.74,.17);for(let t of[-1.3,1.3])for(let n of[-1,1])e.box(0,t,n*1.42,5.8,.14,.13).box(n*2.96,t,0,.13,.14,2.7);e.skin(ly,`metal`);for(let t of[-.95,-.45,.45,.95])e.box(3,0,t,.05,2.3,.06);e.skin(W).box(3,0,0,.03,2.4,.04),e.skin(G).box(3,.7,.7,.03,.3,.3)},"container-far":gy,berth:function(e){e.skin(`#8d8a7e`,`concrete`).box(0,-.35,-.2,12,.9,1,.08),e.skin(uy).box(0,.12,-.05,12,.06,.5),e.skin(`#3a4136`,`concrete`).box(0,-4.2,.12,12,2.6,.5),e.skin(sy).box(-1.6,-2,.32,.5,2.6,.05).box(4.6,-1.9,.32,.3,2.4,.05);for(let t of[-4,2]){e.skin(W,`metal`).box(t,-1.7,.4,1.5,3.2,.3,.06),e.skin(py);for(let n of[-.8,-2.6])e.at([t,n,.55],[0,Math.PI/2,0],()=>e.lathe(0,0,0,[[.5,0],[.62,.2],[.5,.5],[.2,.52]],10))}e.skin(ay,`metal`);for(let t of[4.9,5.5])e.box(t,-2.2,.46,.07,4.4,.07);for(let t=-4;t<0;t+=.45)e.box(5.2,t,.46,.6,.05,.05);e.skin(W,`metal`).lathe(-1,.1,-.9,[[.42,0],[.3,.15],[.26,.5],[.44,.62],[.4,.82],[0,.88]],10)},freighter:function(e){su(e,78,{beam:e=>8.4*(1-Math.max(0,(e-.72)/.28)**2.2)**.8*(.9+.1*Math.min(1,e*7))+.05,deck:e=>5.4+2.4*Math.max(0,e-.8)**1.3*6,keel:e=>3.2-1.6*e**8,bulwark:1,stations:17,flare:.86,skin:()=>e.skin(`#ffffff`,`matte`,!0),bottom:()=>e.skin(`#7f3327`),deckSkin:()=>e.skin(`#6f4a3a`,`metal`)}),e.skin(G);for(let t of[-1,1])for(let n=0;n<6;n++)e.box(t*7.5,1+n*.5,-33,.08,.2,.5);e.skin(sy);for(let t of[-1,1])e.box(t*5.5,4.1,32.4,.5,2.4,.5);e.skin(W,`metal`);for(let t of[-1,1])e.box(t*6,4.8,31.6,.9,1.1,.9,.2);e.skin(ay,`metal`).box(0,5.7,9,14,1.1,46,.1),e.skin(`#8a9298`,`metal`);for(let t=0;t<=7;t++){let n=_y.from+(t-.5)*_y.step;for(let t of[-7,-2.4,2.4,7])e.box(t,7.8,n,.22,4,.22);e.box(0,9.8,n,14.4,.18,.4).box(0,7.6,n,14.4,.12,.3)}for(let[t,n,r]of[[0,15.4,9.6],[2.9,15,9.4],[5.8,13.6,9.2],[8.7,13.2,9],[11.6,12.8,8.6]]){e.skin(G,`windows`).box(0,5.6+t+1.45,-24,n,2.9,r),e.skin(G).box(0,5.6+t+2.9,-24,n+1,.16,r+1.4),e.skin(ly,`metal`);for(let i of[-1,1])e.box(i*(n/2+.45),5.6+t+3.6,-24,.05,.06,r+1.3);e.box(0,5.6+t+3.6,-24+r/2+.65,n+.9,.06,.05)}e.skin(G).box(0,21.2,-21.6,18.4,.3,5,.08).box(0,21.8,-21.4,17.6,1,4.2,.06),e.skin(cy,`tinted`).skinOver([[22.3,0],[23.9,.5]].map(([e,t])=>[[-8.7,e,-23.4],[8.7,e,-23.4],[8.7,e,-19.4+t],[-8.7,e,-19.4+t]]),{caps:!1}),e.skin(G).box(0,24.05,-21.3,18,.3,5.4,.08);for(let t=-8.7;t<=8.8;t+=1.74)e.box(t,23.1,-19.12,.12,1.6,.16);e.skin(`#ffffff`,`matte`,!0).box(0,24.6,-28.4,4.4,6.4,4,.3).box(0,19,-29.6,5.4,5,3,.2),e.skin(W,`metal`).box(0,28.2,-28.4,4.5,1,4.1,.2);for(let t of[-1,0,1])e.lathe(t,28.4,-28.4,[[.34,0],[.34,1.5]],7);e.skin(G).box(0,25.6,-28.4,4.5,1,4.1),e.skin(ly,`metal`).tube([[0,24,-21],[0,31.5,-21]],[.2,.1],6).box(0,28.6,-21,3.6,.14,.2).box(0,30,-20.7,2.4,.3,.2).tube([[0,7.6,34],[0,15,34]],[.2,.1],6),e.skin(`#e4632c`).box(-8,14.4,-25,2,1.6,5.4,.6).box(8,14.4,-25,2,1.6,5.4,.6),e.skin(`#ffeec4`,`light`).box(0,31.7,-21,.3,.4,.3).box(0,15.2,34,.3,.4,.3),e.skin(dy,`light`);for(let t of[-6,0,6])e.box(t,21,-18.9,.7,.1,.2);for(let t of[-1,1])for(let n of[8.2,11.1,14])e.box(t*7.6,n,-18.9,.3,.12,.3);e.skin(`#ff4030`,`light`).box(9.1,22.4,-21,.2,.4,.5),e.skin(`#3dff8a`,`light`).box(-9.1,22.4,-21,.2,.4,.5)},"freighter-far":function(e){su(e,78,{beam:e=>8.4*(1-Math.max(0,(e-.72)/.28)**2.2)**.8*(.9+.1*Math.min(1,e*7))+.05,deck:e=>5.4+2.4*Math.max(0,e-.8)**1.3*6,keel:e=>3.2-1.6*e**8,bulwark:1,stations:8,flare:.86,skin:()=>e.skin(`#ffffff`,`matte`,!0),bottom:()=>e.skin(`#7f3327`),deckSkin:()=>e.skin(`#6f4a3a`,`metal`)}),e.skin(ay,`metal`).box(0,5.7,9,14,1.1,46),e.skin(G,`windows`).box(0,9.95,-24,15.2,8.7,9.5).box(0,17.2,-24,13.2,5.8,9),e.skin(G).box(0,21.4,-21.6,18.4,1.7,5).box(0,24.05,-21.3,18,.3,5.4);for(let t of[8.5,11.4,14.3,17.2])e.box(0,t,-24,16,.16,10.8);e.skin(cy,`tinted`).box(0,23.1,-21.3,17.6,1.7,4.6),e.skin(`#ffffff`,`matte`,!0).box(0,23,-28.6,4.6,10,4.2),e.skin(W,`metal`).box(0,28.4,-28.4,4.5,1.2,4.1),e.skin(ly,`metal`).box(0,27.7,-21,.3,7.4,.3).box(0,11.3,34,.3,7.4,.3),e.skin(`#ffeec4`,`light`).box(0,31.7,-21,.4,.5,.4).box(0,15.2,34,.4,.5,.4),e.skin(dy,`light`).box(0,21,-18.9,13,.1,.2)},tug:function(e){su(e,21,{beam:e=>3.6*(1-Math.max(0,(e-.62)/.38)**2.4)**.7*(.86+.14*Math.min(1,e*6))+.04,deck:e=>1.5+1.5*e**2.4,keel:()=>1.4,bulwark:.8,stations:12,skin:()=>e.skin(`#ffffff`,`matte`,!0),bottom:()=>e.skin(`#7f3327`),deckSkin:()=>e.skin(`#5d6a5e`,`metal`)}),e.skin(py);for(let t of[-1,1])for(let n=0;n<6;n++)e.at([t*3.75,1.7+n*.07,-7+n*2.6],[Math.PI/2,Math.PI/2,0],()=>e.lathe(0,0,0,[[.34,-.18],[.58,-.1],[.58,.1],[.34,.18]],9));e.tube([[-2,3.3,9.3],[0,3.6,10.7],[2,3.3,9.3]],.4,7),e.skin(G).box(0,3.4,.8,4.6,2.6,7.4,.16).box(0,4.8,.8,5,.16,7.9),e.skin(cy,`tinted`).skinOver([[5.5,0],[7,.35]].map(([e,t])=>[[-1.9-t*.4,e,-1.4],[1.9+t*.4,e,-1.4],[1.9+t*.4,e,3+t],[-1.9-t*.4,e,3+t]]),{caps:!1}),e.skin(G).box(0,5.2,.8,3.8,.7,4.4,.06).box(0,7.1,1,4.5,.24,5.4,.06);for(let t of[-1.95,-.65,.65,1.95])e.box(t,6.2,3.15,.14,1.6,.16);e.skin(`#ffffff`,`matte`,!0).box(-1.2,6.2,-2.6,.9,3.2,1.1,.2).box(1.2,6.2,-2.6,.9,3.2,1.1,.2),e.skin(W).box(-1.2,7.7,-2.6,.94,.5,1.14).box(1.2,7.7,-2.6,.94,.5,1.14),e.skin(ly,`metal`).tube([[0,7.2,0],[0,12,-.4]],[.14,.06],5).box(0,9.6,-.2,1.8,.1,.12).lathe(0,2.1,-7.4,[[.7,0],[.7,.5],[1.1,.6],[1.1,.8]],9),e.skin(`#ffeec4`,`light`).box(0,12.1,-.4,.2,.3,.2).box(0,7.3,3.4,.8,.2,.2),e.skin(dy,`light`).box(0,4.55,-3.05,1.6,.16,.1)},"tug-far":function(e){su(e,21,{beam:e=>3.6*(1-Math.max(0,(e-.62)/.38)**2.4)**.7*(.86+.14*Math.min(1,e*6))+.04,deck:e=>1.5+1.5*e**2.4,keel:()=>1.4,bulwark:.8,stations:6,skin:()=>e.skin(`#ffffff`,`matte`,!0),bottom:()=>e.skin(`#7f3327`),deckSkin:()=>e.skin(`#5d6a5e`,`metal`)}),e.skin(G).box(0,3.5,.8,4.6,2.7,7.4).box(0,7.1,1,4.5,.24,5.4).box(0,5.2,.8,3.8,.7,4.4),e.skin(cy,`tinted`).box(0,6.2,1,4,1.5,4.6),e.skin(`#ffffff`,`matte`,!0).box(-1.2,6.2,-2.6,.9,3.2,1.1).box(1.2,6.2,-2.6,.9,3.2,1.1),e.skin(ly,`metal`).box(0,9.6,-.2,.2,4.8,.2),e.skin(`#ffeec4`,`light`).box(0,12.1,-.4,.2,.3,.2)},silo:function(e){e.skin(oy,`concrete`).box(0,.9,0,64,1.8,15,.1);for(let t=-2;t<=2;t++){let n=t*11.6-3,r=5.4;e.skin(`#ffffff`,`metal`,!0).lathe(n,5,0,[[r,0],[r,17]],22,{caps:!1}),e.skin(`#cfd2cd`,`metal`);for(let t of[7.6,12,16.4])e.lathe(n,t,0,[[5.41,-.1],[5.54,0],[5.41,.1]],22,{caps:!1});e.skin(`#ffffff`,`metal`,!0).lathe(n,22,0,[[5.5,0],[5.5,.3],[1.2,3.1],[1.2,3.7],[0,3.9]],22),e.skin(oy,`concrete`).lathe(n,1.6,0,[[4.9,0],[4.9,3.5]],14),e.skin(sy).lathe(n,20.6,0,[[5.430000000000001,0],[5.430000000000001,.9]],22,{caps:!1}),e.skin(W).box(n,2.8,4.8,1.6,2.4,.5,.05),e.skin(ay,`metal`);for(let t of[-.25,.25])e.box(n+3.4+t,13,4.2,.06,17,.06);for(let t=5;t<22;t+=2.2)e.box(n+3.4,t,4.2,1,.06,.5);e.skin(dy,`light`).box(n,4.4,5.2,.6,.14,.3)}e.skin(`#a9aaa2`,`container`).box(-1,28.2,0,60,2.6,2.8),e.skin(ay,`metal`).box(-1,29.6,0,60.4,.16,3.4).box(-1,26.8,0,60.4,.2,3.6);for(let t=-26.2;t<24;t+=11.6)e.bar([t,25.6,-1],[t,26.8,-1.4],.2).bar([t,25.6,1],[t,26.8,1.4],.2),e.tube([[t+2.4,26.8,0],[t+.6,25.4,0]],.35,7);e.skin(iy,`concrete`).box(28.4,17,0,6.6,34,7.4,.12),e.skin(ay,`metal`).box(28.4,34.3,0,7.4,.5,8.2),e.skin(iy,`windows`).box(28.4,31,0,6.8,6,7.6),e.skin(sy).box(26.4,27,3.74,.5,6,.03).box(29.8,25,3.74,.3,9,.03),e.skin(fy,`light`).box(28.4,35,0,.4,.8,.4)},"silo-far":function(e){for(let t=-2;t<=2;t++){let n=t*11.6-3;e.skin(`#ffffff`,`metal`,!0).lathe(n,0,0,[[5.4,0],[5.4,22],[1.2,25],[0,25.6]],12),e.skin(sy).lathe(n,20.6,0,[[5.45,0],[5.45,.9]],12)}e.skin(`#a9aaa2`,`container`).box(-1,28.2,0,60,2.8,3.2),e.skin(iy,`concrete`).box(28.4,17,0,6.6,35,7.4),e.skin(dy,`light`).box(-3,4.4,5.3,48,.12,.1)},tank:function(e){e.skin(oy,`concrete`).lathe(0,0,0,[[9.6,-.4],[9.6,.3],[9,.3]],28),e.skin(`#ffffff`,`metal`,!0).lathe(0,.3,0,[[9,0],[9,12],[4.5,13.1],[0,13.4]],28),e.skin(`#ffffff`,`matte`,!0);for(let t of e.lean?[5.1,9.9]:[2.7,5.1,7.5,9.9])e.lathe(0,t,0,[[9.01,0],[9.09,.06],[9.01,.12]],28,{caps:!1});e.skin(sy);for(let t of[.4,1.9,2.3,4.4,5.6])e.at([Math.sin(t)*9.02,9.4,Math.cos(t)*9.02],[t,0,0],()=>e.box(0,0,0,.3+t%1*.3,4.6,.04));e.skin(ay,`metal`);let t=e.lean?11:22,n=Array.from({length:t+1},(e,n)=>[n/t*2.6-.6,.6+n/t*12]);for(let[r,i]of n)e.at([Math.sin(r)*9.5,i,Math.cos(r)*9.5],[r,0,0],()=>e.box(0,0,0,22/t,.07,.9));for(let t of e.lean?[1.1]:[.6,1.1])e.tube(n.map(([e,n])=>[Math.sin(e)*9.92,n+t,Math.cos(e)*9.92]),.035,4);e.tube(Array.from({length:29},(e,t)=>[Math.sin(t/28*6.2832)*8.9,13.4,Math.cos(t/28*6.2832)*8.9]),.04,4),e.tube([[9.4,.9,-2],[12,.9,-2],[12,.9,8],[15,.9,8]],.24,8).tube([[9.4,.9,-3],[13,.9,-3],[13,.9,7],[15,.9,7]],.16,7),e.skin(dy,`light`).box(Math.sin(2)*9.5,14,Math.cos(2)*9.5,.4,.2,.4)},"tank-far":function(e){e.skin(`#ffffff`,`metal`,!0).lathe(0,0,0,[[9,0],[9,12.3],[4.5,13.4],[0,13.7]],20),e.skin(`#ffffff`,`matte`,!0).lathe(0,7.5,0,[[9.02,0],[9.02,.3]],20,{caps:!1}),e.skin(ay,`metal`).bar([7.4,.4,6],[9.2,6.6,-2.4],.2,.9).bar([9.2,6.6,-2.4],[3.6,12.8,-8.8],.2,.9)},shed:function(e){let t=11.4;e.skin(oy,`concrete`).box(0,.5,.8,36.8,1.2,22.4,.06),e.skin(`#ffffff`,`brick`,!0).box(0,4.2,0,36,7.4,20);for(let n=-1;n<=1;n++){let r=n*12,i=7.9;e.skin(`#ffffff`,`brick`,!0).face([[r-6,i,10],[r+6,i,10],[r,t,10]]).face([[r+6,i,-10],[r-6,i,-10],[r,t,-10]]),e.skin(`#8a4a35`,`roof`),e.face([[r-6-.1,7.800000000000001,10.5],[r,11.5,10.5],[r,11.5,-10.5],[r-6-.1,7.800000000000001,-10.5]]),e.face([[r+6+.1,7.800000000000001,-10.5],[r,11.5,-10.5],[r,11.5,10.5],[r+6+.1,7.800000000000001,10.5]]),e.skin(iy);for(let t of[-1,1])e.bar([r+t*6.1,7.800000000000001,10.3],[r,11.6,10.3],.5,.22);e.skin(cy,`glass`);for(let t of[-5,0,5])e.face([[r+4.32,9.05,t-1.6],[r+6*.3,10.52,t-1.6],[r+6*.3,10.52,t+1.6],[r+4.32,9.05,t+1.6]]);e.at([r,9.6,10.06],[0,Math.PI/2,0],()=>{e.skin(iy).lathe(0,0,0,[[1,-.1],[1,.1],[.74,.1]],14),e.skin(`#ffd08a`,`neon`).lathe(0,0,0,[[.74,0],[.74,.04]],14)}),e.skin(ay,`metal`).box(r,5.7,10.3,9.6,.16,.3),e.skin(`#ffffff`,`planks`,!0).box(r-2.2,3.4,10.22,4.2,4.6,.16),e.skin(`#2b2320`).box(r+2.2,3.3,10.03,4,4.4,.08),e.skin(`#ffcf8e`,`neon`).box(r+2.2,3.1,10.06,3.6,3.8,.06),e.skin(W).box(r+1.6,2.3,10.1,1.4,2.2,.06).box(r+3.2,2,10.1,1,1.6,.06),e.skin(ay,`metal`).tube([[r,6.8,10.1],[r,7.1,10.9],[r,6.8,11.2]],.06,5),e.lathe(r,6.4,11.2,[[.5,0],[.16,.4]],8),e.skin(dy,`light`).box(r,6.42,11.2,.34,.08,.34),e.skin(py).box(r-2.2,.9,12.02,3.4,.5,.16).box(r+2.2,.9,12.02,3.4,.5,.16)}for(let t of[-1,1])for(let n=-7.5;n<=7.6;n+=5)e.skin(`#ffffff`,`brick`,!0).box(t*18.12,4.2,n+2.5,.4,7.2,.7),e.skin(iy).box(t*18.1,3,n,.3,.2,2.4),e.skin(`#39454c`,`windows`).box(t*18.05,4.6,n,.2,3,2.05);e.skin(ay,`metal`).lathe(-6,7.800000000000001,-4,[[.45,0],[.45,3],[.7,3.2],[.1,3.7]],8).lathe(6,7.800000000000001,4,[[.45,0],[.45,3],[.7,3.2],[.1,3.7]],8)},"shed-far":function(e){e.skin(`#ffffff`,`brick`,!0).box(0,3.9,0,35.9,7.8,19.9);for(let t=-1;t<=1;t++)e.skin(`#ffffff`,`brick`,!0).face([[t*12-6,7.9,10.02],[t*12+6,7.9,10.02],[t*12,11.4,10.02]]),e.skin(`#8a4a35`,`roof`).prism([[-6,-10.4],[6,-10.4],[6,10],[-6,10]].map(([e,n])=>[t*12+e,n]),7.8,7.9),e.face([[t*12-6.1,7.8,10.4],[t*12,11.5,10.4],[t*12,11.5,-10.4],[t*12-6.1,7.8,-10.4]]).face([[t*12+6.1,7.8,-10.4],[t*12,11.5,-10.4],[t*12,11.5,10.4],[t*12+6.1,7.8,10.4]]),e.skin(`#ffcf8e`,`neon`).box(t*12+2,3.2,10.05,3.6,3.8,.08);e.skin(`#39454c`,`windows`).box(0,4.5,0,36.2,3,15)},stacker:e=>vy(e,e.lean),"stacker-far":e=>vy(e,!0),"bent-high":e=>by(e,25.6),"bent-low":e=>by(e,19.6),"bent-high-far":e=>yy(e,25.6),"bent-low-far":e=>yy(e,19.6),"mast-far":function(e){e.skin(`#8b9599`,`metal`).box(0,9.5,0,.36,19,.36).box(0,18.3,.1,3.6,.9,.3),e.skin(`#fff0cf`,`light`).box(0,18.95,.3,3.4,.36,.06).box(0,18.05,.3,2.4,.36,.06)},pylon:function(e){let t=[[-28,1.9,2.5],[-15,1.5,2.1],[0,1.15,1.6],[12,.92,1.3],[24,.78,1.1]],n=([e,t,n])=>my(t,n,.32).map(([t,n])=>[10.6+t,e,n]).reverse();e.skin(`#c9c1ae`,`concrete`).skinOver(t.slice(0,3).map(n),{crease:.8}),e.skin(`#e4dcc6`,`concrete`).skinOver(t.slice(2).map(n),{crease:.8}),e.skin(`#d5682f`).prism(my(.86,1.18,.32).map(([e,t])=>[10.6+e,t]),20.6,24.1).prism(my(1.2,1.66,.32).map(([e,t])=>[10.6+e,t]),.2,1),e.skin(`#8d897c`,`concrete`).prism(my(3.4,4,.8).map(([e,t])=>[10.6+e,t]),-30,-25,{bevel:.2}),e.skin(W,`metal`);for(let t=0;t<5;t++)e.box(10.6,21.6-t*1.8,0,.5,.5,2.7,.06);e.skin(`#ded8c8`);for(let t=0;t<5;t++)for(let n of[-1,1])e.tube([[10.6,21.6-t*1.8,n*1.1],[10.6,.3,n*(36-t*6.4)]],.09,5,{crease:-1});e.skin(`#d5682f`);for(let t=0;t<5;t++)for(let n of[-1,1])e.box(10.6,.15,n*(36.1-t*6.4),.5,.6,.8);e.skin(fy,`light`).box(10.6,24.5,0,.4,.6,.4),e.skin(dy,`neon`).box(9.7,9,0,.08,14,.2)},pylonbeam:function(e){e.skin(`#e4dcc6`,`concrete`).skinOver([-9.9,-5,0,5,9.9].map(e=>{let t=1.3+.012*e*e;return[[e,22.9,-.8],[e,22.9,.8],[e,22.9-t,.7],[e,22.9-t,-.7]].reverse()}),{crease:.7}),e.skin(dy,`neon`).box(0,21.52,0,9,.06,.3)},girderbeam:function(e){let t=[[-.7,-.1],[.7,-.1],[.95,-.7],[.6,-1.7],[-.6,-1.7],[-.7,-.7]],n=e=>t.map(([t,n])=>[t,n,e]);e.skin(`#a7b0b1`,`metal`).skinOver([n(-6.5),n(6.5)],{crease:.9}),e.skin(`#7d6f4e`,`planks`).box(0,-.07,0,1.3,.06,13),e.skin(`#d5682f`).box(-.97,-.62,0,.05,.16,13).box(.97,-.62,0,.05,.16,13),e.skin(`#8b9598`,`metal`);for(let n of e.lean?[-6.4]:[-6.4,-3.2,0,3.2])e.skinOver([-.06,.06].map(e=>t.map(([t,r])=>[t*1.08,(r+.9)*1.05-.9,n+e])),{crease:.9});for(let t=-5.7;t<6.5;t+=e.lean?3.24:1.62)e.bar([.3,-.1,t],[.3,1,t],.07,.1);if(e.tube([[.3,1.02,-6.5],[.3,1.02,6.5]],.06,5),!e.lean)for(let t of[.3,.66])e.tube([[.3,t,-6.5],[.3,t,6.5]],.025,3)},dolosse:function(e){let t=[[0,0,0,0,0],[2.7,-.5,1.2,1.1,.7],[-2.4,-.4,1.5,2.3,-.6],[.6,-.6,3.1,.4,1.2],[.4,1.9,1.3,1.8,.5]];e.skin(`#a5a294`,`concrete`);for(let[n,r,i,a,o]of t)e.at([n,r,i],[a,o,o*.6],()=>{for(let t=0;t<4;t++){let n=t*2.0944,r=t<3?[Math.sin(n)*.943,-.333,Math.cos(n)*.943]:[0,1,0];e.tube([[0,0,0],r.map(e=>e*1.85)],[.78,.5],6)}})},molelight:function(e){e.skin(oy,`concrete`).lathe(0,0,0,[[2.4,-2],[2.4,.8],[2,1]],14),e.skin(`#ffffff`,`matte`,!0).lathe(0,1,0,[[1.1,0],[.8,6.4]],14),e.skin(G).lathe(0,3,0,[[1.03,0],[.94,1.8]],14).lathe(0,7.4,0,[[.8,0],[1.4,.2],[1.4,.4],[.6,.42]],14),e.skin(`#ffffff`,`light`,!0).lathe(0,7.8,0,[[.42,0],[.42,.9]],10),e.skin(W,`metal`).lathe(0,8.7,0,[[.6,0],[.1,.5],[0,1]],10);for(let t=0;t<8;t++)e.bar([Math.sin(t*.785)*1.3,7.8,Math.cos(t*.785)*1.3],[Math.sin(t*.785)*1.3,8.7,Math.cos(t*.785)*1.3],.05);e.tube(Array.from({length:13},(e,t)=>[Math.sin(t*.5236)*1.3,8.7,Math.cos(t*.5236)*1.3]),.04,4)},pilots:function(e){e.skin(`#e9e2d0`).box(0,3,0,13,6,9,.1),e.skin(`#e9e2d0`,`windows`).box(0,3,0,12.3,6,9.12).box(0,3,0,13.12,6,8.2),e.skin(`#d5682f`).box(0,6.1,0,13.6,.3,9.6,.06),e.skin(`#e9e2d0`,`concrete`).box(3.4,9,0,5,6,5,.1),e.skin(G).box(3.4,12.1,0,8,.3,8,.06),e.skin(cy,`tinted`).skinOver([[13,0],[15.4,.7]].map(([e,t])=>[[-2.8-t,e,-2.8-t],[2.8+t,e,-2.8-t],[2.8+t,e,2.8+t],[-2.8-t,e,2.8+t]].map(([e,t,n])=>[e+3.4,t,n])),{caps:!1}),e.skin(G).box(3.4,12.7,0,5.8,.8,5.8,.06).box(3.4,15.6,0,8,.36,8,.1);for(let t of[-1,1])for(let n of[-1,1])e.bar([3.4+t*2.8,13,n*2.8],[3.4+t*3.5,15.5,n*3.5],.2);e.skin(ly,`metal`);for(let t of[12.8,13.3])for(let n of[-1,1])e.box(3.4,t,n*3.9,7.8,.05,.05).box(3.4+n*3.9,t,0,.05,.05,7.8);e.tube([[3.4,15.7,0],[3.4,22,0]],[.16,.07],5).box(3.4,18,0,3,.2,.4).box(3.4,20,0,1.6,.1,.1),e.skin(fy,`light`).box(3.4,22.1,0,.3,.4,.3),e.skin(dy,`light`).box(-2,5.4,4.7,2,.12,.2).box(3.4,15.36,0,4,.06,4),e.skin(W).box(-2,1.4,4.56,1.4,2.6,.12)}};function wy(e,t=Object.keys(Cy)){for(let n of t)El(e,n,Cy[n])}var K=10.6,Ty=K/4,q=`#f2f1ea`,Ey=`#d3d5d1`,e2=`#66717a`,t2=`#262d33`,n2=`#c9c4b8`,r2=`#b98a5c`,i2=`#24404e`,a2=`#c3c9cc`,o2=`#ffdca6`,s2=`#58f8ff`,c2=`#e2533a`,l2=[[-23,12.6],[-17,14.6],[-9,16.5],[0,17.8],[8,18.3],[15,18],[21,17],[25,15.8],[28,14.5]],u2=e=>{let t=1;for(;t<l2.length-1&&l2[t][0]<e;)t++;let[n,r]=[l2[t-1],l2[t]],i=(e-n[0])/(r[0]-n[0]);return n[1]+(r[1]-n[1])*i},d2=e=>1.15*Math.cos(Math.PI*e/K)-.5;function f2(e,t,n,r){let i=(e,n)=>Array.from({length:t+1},(r,i)=>{let a=(i/t-.5)*K;return[a,u2(e)+d2(a)-n,e]}),a=e=>.42+.5*Math.max(0,1-Math.abs(e-4)/26),o=n.map(e=>i(e,0)),s=n.map(e=>i(e,a(e)));if(e.skin(q,`metal`).skinOver(o,{closed:!1}),e.skin(r2,`planks`).skinOver([...s].reverse(),{closed:!1}),e.skin(q).skinOver([o.at(-1),s.at(-1)],{closed:!1}).skinOver([s[0],o[0]],{closed:!1}),r){e.skin(Ey,`metal`).tube(n.map(e=>[-5.3,u2(e)-.42,e]),.2,5),e.skin(o2,`neon`);for(let t of[-2.6,2.6]){let n=e=>[t,u2(e)+d2(t)-a(e)-.06,e];e.face([n(20.8),[t+.22,n(20.8)[1],20.8],[t+.22,n(26.6)[1],26.6],n(26.6)].reverse())}e.skin(c2,`neon`).skinOver([i(28.03,.12),i(28.03,.3)],{closed:!1})}}var p2=(e,t)=>{for(let n of[-1,1])e.skin(q).tube([[0,-.5,23.2],[n*2.6,7.8,24.4],[n*K/2,u2(25.4)-1,25.4]],[.24,.42,.2],t)};function m2(e,t){let n=[-21,-16,-11,-6,-1,4,9,14,19];e.at([0,0,0],void 0,()=>{e.skin(`#6d7a84`,`office`);for(let t=1;t<n.length;t++){let[r,i]=[n[t-1],n[t]];e.face([[.05,0,i],[.05,0,r],[.05,u2(r)-.9,r],[.05,u2(i)-.9,i]])}e.skin(q,`metal`);for(let t of n)e.box(.2,(u2(t)-.8)/2,t,.4,u2(t)-.8,.18);for(let t of[3.6,7.2,10.8])e.box(.16,t,-1,.22,.18,40);e.skin(n2,`concrete`).box(.2,.5,-1,.7,1,41),e.skin(o2,`neon`).box(.34,3.3,-1,.06,.12,38)},[t,1,1])}var h2=(e,t,n)=>[[-e,-t+n],[-e,t-n],[-e+n,t],[e-n,t],[e,t-n],[e,-t+n],[e-n,-t],[-e+n,-t]];function g2(e,t,n){let[r,i]={left:[0,3],crown:[3,15],right:[15,18]}[n];for(let a=t;a<t+5;a++){let o=(a-t)*6,s=Math.sin(a*.42)*3,c=a%4==0?`#ffb943`:s2,l=[],u=[],d=[];for(let e=r;e<=i;e++){let t=Math.PI*e/18,n=Math.max(0,Math.sin(t)),r=.62-.3*n,i=Math.cos(t)*-10.2+s*n**1.5,a=n**.62*(15.6+s*.5*Math.cos(t));l.push([i,a,o]),d.push(r),u.push([i+Math.cos(t)*(r+.02),a-n*(r+.02),o])}e.skin(q).tube(l,d,9),e.skin(c,`neon`).tube(u,.075,4),n!==`crown`&&e.skin(n2,`concrete`).box(n===`left`?-10.2:10.2,-.3,o,2,1.2,1.9,.2)}if(n===`crown`)return;let a=n===`left`?-1:1;e.skin(Ey,`metal`).prism([[a*8,-3],[a*11.5,-3],[a*11.5,27],[a*8,27]],-1.5,-.12,{bevel:.3}),e.skin(s2,`neon`).box(a*7.9,-.3,12,.12,.14,30)}function _2(e,t){let n=[[-24,10.3,.95,.95],[-1,10.1,.8,.85],[6,8.6,.55,.7],[13.1,7.05,.42,.62]],r=([e,t,n,r])=>h2(n,r,.2).map(([n,r])=>[t+n,e,r]).reverse();e.skin(n2,`concrete`).skinOver(n.slice(0,2).map(r),{crease:.8}),e.skin(q).skinOver(n.slice(1).map(r),{crease:.8}),e.skin(t,`neon`).tube([[9.26,0,0],[8,6,0],[6.6,12.6,0]],.08,4),e.skin(e2,`metal`).prism(h2(.95,1,.24).map(([e,t])=>[10.1+e,t]),-1.3,-.8)}function v2(e,t){e.skin(q).skinOver([-7.5,-4,0,4,7.5].map(e=>{let t=.36+.012*e*e;return[[e,13.7,-.75],[e,13.95,0],[e,13.7,.75],[e,13.7-t,.5],[e,13.7-t,-.5]].reverse()}),{crease:.7}),e.skin(t,`neon`).box(0,13.27,0,7.6,.06,.3)}function y2(e,t){let n=12.6,r=[[-1.75,.5],[-2.02,1.1],[-2.06,2.05],[-1.98,4],[-1.7,4.75],[-1.1,5.05],[1.1,5.05],[1.7,4.75],[1.98,4],[2.06,2.05],[2.02,1.1],[1.75,.5]],i=(e,t=1,n=0)=>r.map(([r,i])=>[r*t,.5+(i-.5)*(1-n),e]);e.skin(q,`metal`).skinOver(t?[i(-6.3),i(n/2-2.6),i(n/2-.8,.93,.1),i(7,.74,.36),i(7.3,.6,.5)]:[i(-6.3),i(n/2)],{crease:.75}),e.skin(`#ffffff`,`matte`,!0);for(let r of[-1,1])e.box(r*2.05,1.5,t?-1.2:0,.08,.6,t?10:n);for(let n of t?[-3.2]:[-3.2,3.2])for(let t of[-1,1])e.skin(q,`metal`).box(t*2.08,2.55,n-.75,.06,3.4,.1).box(t*2.08,2.55,n+.75,.06,3.4,.1).box(t*2.08,2.55,n,.06,3.4,.08),e.skin(`#ffe9c4`,`neon`).box(t*2.07,4.3,n,.06,.12,1.5);e.skin(t2,`metal`).box(0,.4,0,2.6,.5,11.6).box(0,5.12,0,1.4,.22,8.6,.08),e.skin(t2).box(0,2.6,-6.5,2.6,3,.5),t&&(e.skin(i2,`tinted`).skinOver([[[-1.72,3.05,6.3999999999999995],[1.72,3.05,6.3999999999999995]],[[-1.62,4.3,n/2-1.05],[1.62,4.3,n/2-1.05]]].reverse(),{closed:!1}),e.skin(q,`light`).box(-1.05,1.2,7.279999999999999,.5,.16,.1).box(1.05,1.2,7.279999999999999,.5,.16,.1))}var b2={track:function(e){e.skin(Ey,`metal`).skinOver([-9,9].map(e=>[[-1.3,0,e],[1.3,0,e],[1.3,-.5,e],[.8,-1.5,e],[-.8,-1.5,e],[-1.3,-.5,e]]).map(e=>[...e].reverse()).reverse(),{crease:.9}),e.skin(t2,`metal`).box(-.95,.12,0,.3,.24,18).box(.95,.12,0,.3,.24,18),e.skin(s2,`neon`).box(-1.32,-.3,0,.06,.12,17.4).box(1.32,-.3,0,.06,.12,17.4),e.skin(e2,`metal`).box(0,-.75,8.9,2.7,1.2,.2)},trackpost:function(e){let t=(e,t,n)=>h2(t,n,.28).map(([t,n])=>[t,e,n]).reverse();e.skin(n2,`concrete`).skinOver([t(-16,1.15,1.35),t(-5,.85,1),t(-2.6,.85,1),t(-1.55,1.7,1.15),t(-1.5,1.7,1.15)],{crease:.85})},"traincar-end":e=>y2(e,!0),traincar:e=>y2(e,!1),hall:function(e){let t=K/2,n=[4.6,18.5],r=[14.3,20.3],i=e=>n[1]+(e-n[0])/(r[0]-n[0])*(r[1]-n[1]);e.skin(Ey,`office`).prism([[-5.3,-21],[t,-21],[t,11.5],[-5.3,11.5]],0,12.4),e.skin(`#b9b2a4`,`paving`).box(0,.06,17.6,K,.12,12.4),e.skin(`#d9c8a8`,`matte`).box(0,2.2,11.7,K,4.4,.3),e.skin(t2).box(-2.9,1.6,11.92,3.6,3,.2).box(2.7,1.6,11.92,4.2,3,.2),e.skin(`#ffe7c2`,`neon`).box(-2.9,1.55,12,3.3,2.5,.12).box(2.7,1.55,12,3.9,2.5,.12),e.skin(c2,`neon`).box(-2.9,3.4,12,3.6,.5,.2),e.skin(`#2f7f96`,`neon`).box(2.7,3.4,12,4.2,.5,.2),e.skin(e2,`metal`);for(let t of[-4.1,-2.9,-1.7,1.3,2.7,4.1])e.box(t,1.55,12.1,.09,2.6,.1);e.skin(`#54483c`).box(-3.4,.5,14.4,2.4,.12,.6).box(-3.4,.8,14.1,2.4,.5,.08).box(3.6,.55,14.9,.5,.9,.5,.06),e.skin(q).lathe(0,0,17.4,[[.42,0],[.36,.2],[.36,3.9],[.7,4.3]],10),e.skin(r2,`planks`).box(0,4.36,16.4,K,.12,10),e.skin(o2,`neon`).box(-2.6,4.27,16,.24,.08,7).box(2.6,4.27,16,.24,.08,7),e.skin(q,`metal`).box(0,4.62,21.2,K,.5,.7,.08),e.skin(q).box(0,4.56,16.4,K,.3,9.6);let a=([e,n])=>[[-5.3,e,n],[t,e,n]];e.skin(`#6d7a84`,`office`).skinOver([a(r),a(n)],{closed:!1}),e.skin(i2,`glass`).skinOver([[[-5.3,u2(20.5)+.2,20.6],[t,u2(20.5)+.2,20.6]],a(r)],{closed:!1}),e.skin(q,`metal`);for(let t=-2;t<2;t++)e.bar([t*Ty,n[0],n[1]+.22],[t*Ty,u2(21)-.5,21],.13,.5);for(let t of[7.2,10.8,14.3])e.box(0,t,i(t)+.16,K,.14,.34);f2(e,6,l2.map(e=>e[0]),!0),p2(e,8),e.skin(a2,`metal`).tube([[-5.3,u2(25.4)-.95,25.4],[t,u2(25.4)-.95,25.4]],.17,6),e.skin(n2,`concrete`).box(0,-.15,23.2,1.5,.7,1.5,.1)},"hall-far":function(e){let t=K/2;e.skin(Ey,`office`).prism([[-5.3,-21],[t,-21],[t,14],[-5.3,14]],0,12.4),e.skin(`#6d7a84`,`office`).skinOver([[[-5.3,16.4,20.6],[t,16.4,20.6]],[[-5.3,4.4,18.5],[t,4.4,18.5]]],{closed:!1}),e.skin(o2,`neon`).box(0,1.8,14.05,9.2,2.8,.1),e.skin(q).box(0,4.5,17.4,K,.4,8),e.skin(q,`metal`);for(let t=-2;t<2;t++)e.bar([t*Ty,4.6,18.8],[t*Ty,16.4,21],.22,.5);f2(e,2,[-23,-9,8,21,28],!1),p2(e,4)},"gable-a":e=>m2(e,1),"gable-b":e=>m2(e,-1),arrivals:function(e){let t=10.8;e.skin(Ey,`office`).box(0,t/2,-3,K,t,36),e.skin(n2,`concrete`);for(let n of[-4.8,0])e.box(n,t/2,21.6,.9,t,1.3,.16);e.skin(q);for(let t of[3.4,7,10.6])e.box(0,t,19,K,.42,8.2);e.skin(a2,`metal`);for(let t of[4.3,4.7,7.9,8.3])e.box(0,t,22.8,K,.06,.06);e.skin(o2,`neon`);for(let t of[3.12,6.72,10.32])e.box(0,t,18.8,8.6,.08,.2)},concourse:function(e){let t=K/2;e.skin(n2,`concrete`).box(0,1.9,0,K,3.8,12.6),e.skin(q).box(0,3.95,0,K,.5,14.8,.08),e.at([0,0,0],void 0,()=>{for(let n of[-1,1])e.at([0,0,0],[n>0?0:Math.PI,0,0],()=>{e.skin(t2).box(-2.4,1.5,6.32,3.6,2.8,.16),e.skin(`#e0a33a`).box(2.3,1.2,6.34,1.3,2.4,.1),e.skin(e2,`container`).box(-2.4,1.45,6.4,3.3,2.6,.1),e.skin(`#6d7a84`,`office`).skinOver([[[-5.3,9,6.5],[t,9,6.5]],[[-5.3,4.2,7],[t,4.2,7]]],{closed:!1}),e.skin(q,`metal`);for(let t=-2;t<2;t++)e.bar([t*Ty,4.2,7.1],[t*Ty,9.2,6.6],.12,.34);e.box(0,7.2,6.86,K,.12,.22),e.skin(o2,`neon`).box(0,3.62,6.9,7.6,.08,.16)})});let n=(e,t)=>[-1,-.62,0,.62,1].map(n=>[9.15+e+1.5*(1-n*n),n*t]),r=n(.25,8.1).map(([e,n])=>[[-5.3,e,n],[t,e,n]]),i=n(-.1,8.1).map(([e,n])=>[[-5.3,e,n],[t,e,n]]);e.skin(q,`metal`).skinOver(r,{closed:!1}).skinOver([r.at(-1),i.at(-1)],{closed:!1}).skinOver([i[0],r[0]],{closed:!1}),e.skin(r2,`planks`).skinOver([...i].reverse(),{closed:!1}),e.skin(e2,`metal`).box(2,10.9,.8,2.6,1,1.8,.08).lathe(-2.6,10.6,-.6,[[.5,0],[.5,.9],[.7,1],[.7,1.2]],10)},"concourse-far":function(e){let t=K/2;e.skin(n2,`concrete`).box(0,1.9,0,K,3.8,12.6),e.skin(`#6d7a84`,`office`).box(0,6.6,0,K,5.2,13.5);for(let t of[-1,1])e.skin(t2).box(-2.4*t,1.5,t*6.32,3.6,2.8,.16),e.skin(q).box(0,3.95,t*7,K,.5,.5);e.skin(q,`metal`).skinOver([[9,8.1],[10.2,4.5],[10.65,0],[10.2,-4.5],[9,-8.1]].reverse().map(([e,n])=>[[-5.3,e,n],[t,e,n]]),{closed:!1})},bridge:function(e){let t=[-12.5,2.6],n=[-4.3,10.4],r=Math.atan2(n[0]-t[0],n[1]-t[1]),i=Math.hypot(n[0]-t[0],n[1]-t[1]);e.skin(q).lathe(t[0],3.7,t[1],[[2.3,0],[2.3,.5]],14).lathe(t[0],6.9,t[1],[[2.45,0],[2.45,.3],[0,.75]],14),e.skin(`#6d7a84`,`tinted`).lathe(t[0],4.2,t[1],[[2.15,0],[2.15,2.7]],14),e.skin(n2,`metal`).lathe(t[0],0,t[1],[[.9,0],[.55,.4],[.55,3.7]],10),e.skin(q).box(t[0],5.4,.6,2.6,2.8,2.4),e.at([t[0],0,t[1]],[r,0,0],()=>{let t=(t,n,r,i,a)=>{let o=(t+n)/2,s=n-t;e.skin(a,`matte`).box(0,4.1,o,r,.36,s,.05).box(0,4.1+i,o,r,.22,s,.06),e.skin(i2,`office`).box(0,4.1+i/2,o,r-.16,i,s-.1),e.skin(a,`metal`);for(let a=t;a<=n+.01;a+=s/Math.round(s/1.7))for(let t of[-1,1])e.box(t*r/2,4.1+i/2,a,.12,i,.16);for(let t of[-1,1])e.box(t*(r/2-.02),4.62,o,.08,.7,s)};t(1.6,i*.62,2.5,2.7,q),t(i*.5,i-1.2,2.9,3,q),e.skin(`#d9a021`,`metal`);for(let t of[-1,1])e.box(t*1.75,2.6,i*.74,.34,4.4,.4,.05);e.box(0,3.6,i*.74,3.6,.3,.4).box(0,.75,i*.74,3.8,.34,.6),e.skin(`#17191b`);for(let t of[-1,1])e.at([t*1.2,.5,i*.74],[0,0,Math.PI/2],()=>e.lathe(0,0,0,[[.5,-.22],[.5,.22]],9));e.skin(a2,`metal`),e.bar([-2.2,4,i-2.4],[-2.2,.2,i-6.4],.12,.3).bar([-3.1,4,i-2.4],[-3.1,.2,i-6.4],.12,.3);for(let t=0;t<9;t++)e.box(-2.65,.5+t*.42,i-6.1+t*.44,.9,.05,.3);e.box(-2.3,4,i-1.8,1.8,.08,1.3)}),e.at([n[0],0,n[1]],[Math.PI/2,0,0],()=>{e.skin(q).box(0,5.5,-.6,3.4,3.4,2,.16),e.skin(t2);for(let t=0;t<3;t++)e.box(0,5.5,.5+t*.24,3.3-t*.1,3.3-t*.1,.16,.05);e.skin(o2,`light`).box(1.76,6.2,-.6,.06,.5,1)})},hangar:function(e){let t=(e,t)=>Array.from({length:11},(n,r)=>{let i=(r/10-.5)*e;return[i,t+5.6*Math.max(0,Math.cos(Math.PI*i/e))**.8]}),n=(e,n,r,i)=>[t(e,n).map(([e,t])=>[e,t,r]),t(e,n).map(([e,t])=>[e,t,i])];e.skin(`#a9b4b8`,`matte`,!0).skinOver(n(48.6,11.3,-19.6,20.6),{closed:!1});let r=t(48.6,11.3);e.skin(`#8d999e`,`matte`,!0);for(let t=-19.4;t<20.7;t+=3.2)e.skinOver([r.map(([e,n])=>[e,n+.16,t-.12]),r.map(([e,n])=>[e,n+.16,t+.12])],{closed:!1}).skinOver([r.map(([e,n])=>[e,n,t+.13]),r.map(([e,n])=>[e,n+.16,t+.12])].reverse(),{closed:!1}).skinOver([r.map(([e,n])=>[e,n,t-.13]),r.map(([e,n])=>[e,n+.16,t-.12])],{closed:!1});for(let t of[3,6])for(let n=-16.2;n<17;n+=6.4){let i=(e,n,i)=>r[t].map((n,i)=>n+(r[t+1][i]-n)*e).map((e,t)=>t?e+i:e).concat(n);e.skin(q).face([i(.14,n-.18,.2),i(.14,n+2.78,.2),i(.86,n+2.78,.2),i(.86,n-.18,.2)]),e.skin(i2,`glass`).face([i(.2,n+.06,.26),i(.2,n+2.54,.26),i(.8,n+2.54,.26),i(.8,n+.06,.26)])}e.skin(Ey,`metal`);for(let t of[-12,0,12])e.lathe(0,16.6,t,[[.9,0],[.9,.7],[1.3,.8],[1.3,1.1],[.2,1.5]],10);e.skin(Ey,`container`).skinOver(n(48,10.9,-19,20.6).reverse(),{closed:!1});let i=n(48.6,11.3,0,20.6)[1],a=n(48,10.9,0,20.6)[1];e.skin(`#ffffff`,`matte`,!0).skinOver([i,a],{closed:!1}),e.skin(Ey,`container`);for(let t of[-1,1])e.box(t*47/2,5.5,0,.5,11.4,38);e.box(0,5.5,-19,47,11.4,.5);let o=t(47,11).map(([e,t])=>[e,t,-18.8]);e.face([...o].reverse()).face([...o].map(([e,t,n])=>[e,t,n-.4])),e.skin(`#8b8d8a`,`concrete`).box(0,.05,0,47,.1,38),e.skin(`#d9a021`).box(0,.12,2,.3,.04,32);let s=t(47,11).map(([e,t])=>[e,t,19]);e.skin(`#ffffff`,`matte`,!0).face([[-23.5,10.4,19],[23.5,10.4,19],...[...s].reverse()]),e.face([[-23.5,10.4,19],[23.5,10.4,19],...[...s].reverse()].map(([e,t])=>[e,t,18.7]).reverse()),e.skin(e2,`metal`).box(0,10.5,19.5,47,.5,1).box(0,.1,19.5,47,.12,1);for(let t of[-1,1])for(let n=0;n<3;n++){let r=t*(20.9-n*1.9),i=19.16+n*.3;e.skin(`#ffffff`,`container`,!0).box(r,5.2,i,4.6,10.2,.2),e.skin(i2,`windows`).box(r,7.92,i+.06,4,2,.16)}for(let n=0;n<4;n++){let r=-15+n*10,i=t(46.4,10);e.skin(e2,`metal`);for(let t=1;t<i.length;t++)e.bar([...i[t-1],r],[...i[t],r],.18);e.bar([-23.2,10.1,r],[23.2,10.1,r],.2);for(let t=1;t<10;t++)e.bar([i[t][0],10.1,r],[...i[t],r],.1);e.skin(`#fff1d6`,`neon`);for(let t of[-15,-5,5,15])e.box(t,9.9,r+2.6,5,.12,.5)}e.skin(Ey,`office`).box(-27.5,3.6,-4,7.6,7.2,26),e.skin(q).box(-27.5,7.3,-4,8.2,.3,26.6,.06),e.skin(e2,`metal`).box(-27.5,8,-10,2.6,1.2,2,.08).box(-27.5,7.9,2,1.6,1,1.6,.08)},"hangar-far":function(e){let t=Array.from({length:7},(e,t)=>{let n=(t/6-.5)*47;return[n,11+5.6*Math.max(0,Math.cos(Math.PI*n/47))**.8]});e.skin(`#a9b4b8`,`matte`,!0).skinOver([t.map(([e,t])=>[e,t,-19]),t.map(([e,t])=>[e,t,20])],{closed:!1}),e.skin(Ey,`container`).prism([[-23.5,-19],[23.5,-19],[23.5,11],[-23.5,11]],0,11);for(let t of[-1,1])e.skin(`#ffffff`,`container`,!0).box(t*19,5.5,19,9,11,.5);e.skin(`#ffffff`,`matte`,!0).face([[-23.5,10.4,19],[23.5,10.4,19],...t.map(([e,t])=>[e,t,19]).reverse()]),e.skin(`#fff1d6`,`neon`).box(0,9.7,11.2,27,.8,.2),e.skin(Ey,`office`).box(-27.5,3.6,-4,7.6,7.2,26)},shaft:function(e){e.skin(q,`concrete`).lathe(0,0,0,[[5.6,0],[4.5,.8],[3.7,3],[3.4,6],[3.6,8.6],[4.8,10]],20,{crease:.4});let t=e=>e<.8?5.6-e*1.4:e<3?4.5-(e-.8)*.364:e<6?3.7-(e-3)*.1:e<8.6?3.4+(e-6)*.077:3.6+(e-8.6)*.857;for(let n=0;n<4;n++){let r=n*Math.PI/2+Math.PI/4,i=(e,n,i)=>[Math.sin(r+i)*(t(e)+n),e,Math.cos(r+i)*(t(e)+n)],a=[0,.8,3,6,8.6];e.skin(i2,`tinted`);for(let t=1;t<5;t++)e.face([i(a[t-1],.02,-.12),i(a[t-1],.02,.12),i(a[t],.02,.12),i(a[t],.02,-.12)]);e.skin(q);for(let t of[-.15,.15])e.tube(a.map(e=>i(e,.05,t)),.16,4);e.skin(s2,`neon`).tube(a.map(e=>i(e,.06,0)),.05,4)}},control:function(e,t=16){let n=(n,r)=>e.lathe(0,0,0,n,t,{crease:.4,caps:!1,...r});e.skin(q),n([[4.8,0],[8.2,1],[8.4,1.3],[7.4,1.32]]),e.skin(`#6d7a84`,`office`),n([[7.4,1.3],[7.4,3.7]]),e.skin(q),n([[7.4,3.7],[9.8,3.8],[9.9,4.2],[7,4.22]]),e.skin(c2),n([[9.92,3.86],[9.98,4.02],[9.92,4.16]]),e.skin(s2,`neon`),n([[8.42,1.06],[8.5,1.14],[8.42,1.24]]),e.skin(a2,`metal`);for(let n of[4.75,5.25])e.tube(Array.from({length:t+1},(e,r)=>[Math.sin(r/t*6.2832)*9.6,n,Math.cos(r/t*6.2832)*9.6]),.045,4);for(let n=0;n<t;n++)e.bar([Math.sin(n/t*6.2832)*9.6,4.2,Math.cos(n/t*6.2832)*9.6],[Math.sin(n/t*6.2832)*9.6,5.25,Math.cos(n/t*6.2832)*9.6],.07);e.skin(q),n([[6.5,4.2],[6.6,5.2]]),e.skin(`#2f5262`,`glass`),n([[6.6,5.2],[7.9,8.6]],{crease:.99}),e.skin(q,`metal`);for(let n=0;n<t;n++){let r=n/t*6.2832;e.bar([Math.sin(r)*6.62,5.2,Math.cos(r)*6.62],[Math.sin(r)*7.94,8.6,Math.cos(r)*7.94],.13,.2)}e.skin(q),n([[7.9,8.6],[8.9,8.7],[9,9.1],[8.4,9.5],[3,10],[0,10.05]]),e.skin(`#ffce73`,`neon`),n([[8.3,8.62],[8.5,8.58],[8.7,8.66]]),e.skin(q).lathe(3.6,9.8,-2.6,[[.9,0],[.9,.5],[1.5,1.3],[1.55,2.1],[1.1,3],[0,3.4]],12).lathe(-3.4,9.8,2.4,[[.6,0],[.6,.9],[1,1.5],[.9,2.3],[0,2.8]],10),e.skin(a2,`metal`).lathe(0,10,0,[[1.1,0],[.8,.4],[.55,3.4]],8);for(let[t,n,r]of[[-5,-4,6],[5.6,3,5],[-1,6,4.4],[-6,1,4]])e.tube([[t,9.6,n],[t,9.6+r,n]],[.07,.025],4);e.skin(`#ff3b30`,`light`).box(-5,15.7,-4,.3,.36,.3).box(5.6,14.7,3,.3,.36,.3)},radar:function(e){e.skin(q,`metal`).lathe(0,0,0,[[.5,0],[.5,.5],[.2,.7]],8);let t=(e,t)=>[-1,-.5,0,.5,1].map(n=>[e,1.4+n*1.05,t+.5*n*n]);e.skin(c2,`matte`).sheet(t(-5.6,.7),t(0,.1)).sheet(t(0,.1),t(5.6,.7)),e.skin(q,`metal`).bar([-5.6,1.4,.5],[0,1.4,-.3],.16).bar([0,1.4,-.3],[5.6,1.4,.5],.16).bar([0,.6,0],[0,1.9,-.1],.3).bar([0,1,0],[0,1,1.7],.1).box(0,1.2,1.7,.7,.4,.3)},mast:function(e){e.skin(a2,`metal`).lathe(0,0,0,[[.42,0],[.42,.3],[.27,.5],[.13,19]],8),e.skin(e2,`metal`).box(0,18.6,0,3.6,.14,.5).box(0,17.7,0,3,.14,.5);for(let[t,n]of[[18.95,[-1.5,-.5,.5,1.5]],[18.05,[-1,0,1]]])for(let r of n)e.at([r,t,.3],[0,.75,0],()=>{e.skin(t2,`metal`).box(0,0,-.1,.66,.5,.22,.04),e.skin(`#fff3dc`,`light`).box(0,0,.03,.56,.4,.04)});e.skin(`#ff3b30`,`light`).box(0,19.4,0,.2,.3,.2)},pylon:function(e){let t=[[-17,10.6,3.1,4.2],[-6,11,2.5,3.6],[0,11.2,1.9,2.9],[14,12.2,1.6,2.4],[30,13.6,1.3,2],[46,15.2,.95,1.5]],n=([e,t,n,r])=>h2(n,r,.5).map(([n,r])=>[t+n,e,r]).reverse();e.skin(n2,`concrete`).skinOver(t.slice(0,3).map(n),{crease:.8}),e.skin(`#d9482f`).skinOver(t.slice(2,5).map(n),{crease:.8,caps:!1}),e.skin(q).skinOver(t.slice(4).map(n),{crease:.8}),e.skin(`#a93422`);for(let[t,n,r,i]of[[4,11.5,1.86,2.8],[18,12.55,1.56,2.35],[30,13.6,1.36,2.08]])e.prism(h2(r,i,.5).map(([e,t])=>[n+e,t]),t-.12,t+.12);e.skin(s2,`neon`).tube([[9.75,3,0],[10.6,14,0],[12.3,30,0],[14.24,46,0]],.09,4),e.skin(t2,`metal`);for(let t=1;t<=8;t++)e.box(12.55+t*.32-.9,19+t*3,0,.7,.7,3.6-t*.12,.08);e.skin(a2,`metal`).box(15.2,46.4,0,1.2,.8,1.6,.1),e.skin(`#ff3b30`,`light`).box(15.2,47.1,0,.44,.6,.44),e.skin(q,`matte`);for(let t=1;t<=8;t++)for(let n of[-1,1])e.tube([[8.25,.5,n*t*7],[11.75+t*.3,19+t*3,n*1.6]],.085,4,{crease:-1})},edgebeam:function(e){let t=[[-.75,-.35],[-.75,-.05],[.95,-.05],[1.7,-.9],[1.1,-1.9],[-.55,-2.3],[-.75,-1.6]],n=e=>t.map(([t,n])=>[t,n,e]);e.skin(Ey,`metal`).skinOver([n(-7),n(7)],{crease:.9,caps:!1}),e.skin(e2,`metal`);for(let n of e.lean?[-6.9]:[-6.9,-3.5,0,3.5])e.skinOver([t,t].map((e,t)=>e.map(([e,r])=>[e*1.02+(e>0?.03:0),r-.03,n-.07+t*.14])),{crease:.9});e.skin(q,`metal`);for(let t=-6.3;t<7;t+=e.lean?3.5:1.75)e.bar([.3,-.05,t],[.42,1.12,t],.07,.12);if(e.tube([[.42,1.14,-7],[.42,1.14,7]],.06,5),!e.lean)for(let t of[.35,.72])e.tube([[.36,t,-7],[.36,t,7]],.025,3);e.skin(s2,`neon`).box(-.6,.02,0,.14,.1,13.9),e.skin(e2,`metal`).skinOver([[.32,-.05],[.42,.46]].map(([e,t],n)=>[[e,t,-.5+n*.2],[e+.4-n*.1,t,-.5+n*.2],[e+.4-n*.1,t,.5-n*.2],[e,t,.5-n*.2]]))},beacon:function(e){e.skin(q,`metal`).box(0,.3,0,.4,.6,.4,.06).tube([[0,.2,0],[.02,3,0],[-.05,4.7,0],[-.5,5.6,0],[-1.35,5.95,0]],[.11,.085,.07,.06,.05],6),e.box(-1.1,5.95,0,.95,.09,.26,.03),e.skin(`#ffe9c4`,`light`).box(-1.15,5.89,0,.7,.04,.18)},...Object.fromEntries([0,1,2].flatMap(e=>[`left`,`crown`,`right`].map(t=>[`ribs-${t}${e}`,n=>g2(n,e*5,t)]))),"leg-aqua":e=>_2(e,s2),"leg-gold":e=>_2(e,`#ffb943`),"beam-aqua":e=>v2(e,s2),"beam-gold":e=>v2(e,`#ffb943`)};function x2(e,t=Object.keys(b2)){for(let n of t)El(e,n,b2[n])}var S2=`#f1f2ee`,C2=`#e2a72a`,w2=`#8f999e`,T2=`#d5402c`,E2={turbine:function(e){if(e.skin(S2).lathe(0,0,0,[[2.05,9],[1.75,30],[1.35,62.4]],18),e.skin(C2).lathe(0,0,0,[[2.35,-4],[2.35,9],[1.9,9.1]],18),e.skin(w2,`metal`).lathe(0,0,0,[[2.35,8.6],[3.9,8.7],[3.9,8.95],[2,9]],18),e.skin(C2,`metal`),!e.lean)for(let t of[9.6,10.15])e.tube(Array.from({length:19},(e,n)=>[Math.sin(n/9*Math.PI)*3.8,t,Math.cos(n/9*Math.PI)*3.8]),.05,4);if(!e.lean)for(let t=0;t<12;t++)e.bar([Math.sin(t/6*Math.PI)*3.8,8.9,Math.cos(t/6*Math.PI)*3.8],[Math.sin(t/6*Math.PI)*3.8,10.2,Math.cos(t/6*Math.PI)*3.8],.07);for(let t of[-.55,.55])e.tube([[t,-3,3.1],[t,8.8,3.1]],.12,5);if(!e.lean)for(let t=-1;t<8.6;t+=.8)e.box(0,t,3.1,1.1,.07,.07);e.skin(`#6d7378`).box(0,10.6,1.98,1,2.1,.16,.05);let t=(e,t,n)=>[[-t,-n+.5],[-t+.5,-n],[t-.5,-n],[t,-n+.5],[t,n-.6],[t-.6,n],[-t+.6,n],[-t,n-.6]].map(([t,n])=>[t,64+n,e]);e.skin(S2).skinOver([t(-6.4,1.5,1.4),t(-5.6,1.9,1.9),t(2.4,1.9,1.9),t(3.6,1.5,1.5)].map(e=>[...e].reverse()),{crease:.75}),e.lathe(0,61.6,0,[[1.5,0],[1.5,.9]],14),e.skin(w2,`metal`).box(0,66.4,-4.4,3.2,1.2,.5),e.skin(T2,`light`).box(0,66.3,-1,.44,.5,.44)},rotor:function(e){e.skin(S2).at([0,0,0],[0,Math.PI/2,0],()=>e.lathe(0,0,0,[[1.4,-1.5],[1.55,-.4],[1.3,.7],[.7,1.6],[0,1.9]],14));let t=[[1,.62,.62,1.4],[3.4,.8,.5,1.1],[7,1.45,.3,.5],[16,1.05,.18,.22],[25,.7,.11,.08],[29.4,.52,.08,.03],[32.4,.16,.03,0]];for(let n=0;n<3;n++)e.at([0,0,0],[0,0,n*2*Math.PI/3],()=>{let n=t.map(([e,t,n,r])=>Array.from({length:6},(i,a)=>{let o=-a/6*2*Math.PI,s=Math.cos(o)*t-t*.35,c=Math.sin(o)*n;return[c*Math.sin(r)-s*Math.cos(r),e,s*Math.sin(r)+c*Math.cos(r)]}));e.skin(S2).skinOver(n.slice(0,6),{crease:.3}),e.skin(T2).skinOver(n.slice(5),{crease:.3})})},buoy:function(e){e.skin(`#ffffff`,`matte`,!0).lathe(0,0,0,[[.7,-.6],[1.15,-.3],[1.15,.45],[.8,.7],[.4,.75]],12),e.skin(w2,`metal`);for(let t=0;t<4;t++)e.bar([Math.sin(t*1.571)*.8,.7,Math.cos(t*1.571)*.8],[Math.sin(t*1.571)*.22,3.3,Math.cos(t*1.571)*.22],.08);e.skin(`#ffffff`,`matte`,!0).lathe(0,1.5,0,[[.62,0],[.45,.9]],8).lathe(0,3.3,0,[[.4,0],[.4,.12]],8),e.skin(`#fff1c4`,`light`).lathe(0,3.42,0,[[.15,0],[.15,.3],[0,.36]],6)},racer:function(e){let t=(e,t,n,r)=>[[0,n,e],[-t*.8,n+(r-n)*.35,e],[-t,r,e],[t,r,e],[t*.8,n+(r-n)*.35,e]];e.skin(`#ffffff`,`matte`,!0).skinOver([t(-7.4,1.9,-.5,1),t(-2,2.1,-.5,1.15),t(3,1.8,-.35,1.35),t(6.4,.95,.2,1.6),t(8.4,.06,1.2,1.8)],{crease:.8}),e.skin(S2).skinOver([t(-6.9,1.3,.9,1.45),t(-2.4,1.35,.9,2.1),t(1,1.05,1,2.05),t(4.8,.3,1.2,1.7)],{crease:.6}),e.skin(`#142530`,`tinted`).skinOver([t(-2.2,1,1.6,2.75),t(-.4,.95,1.6,2.7),t(2.2,.5,1.6,2.02)],{crease:.6}),e.skin(`#20262a`,`metal`);for(let t of[-.75,.75])e.box(t,.8,-7.7,.5,1.3,.8,.12);e.skin(`#ffffff`,`matte`,!0).box(0,3.1,-6.3,3.6,.1,.8).box(-1.7,2.1,-6.3,.1,2,.7).box(1.7,2.1,-6.3,.1,2,.7)},wake:function(e){e.skin(`#eef6f4`);let t=(t,n,r)=>e.skinOver([r.map(([e,n])=>[n,t,e]),r.map(([e,,t])=>[t,n,e])],{closed:!1});for(let e of[-1,1])t(.05,.02,[[-6,1.4,2.3],[-12,2,3.6],[-20,3.4,5.4],[-30,5.4,7.1],[-42,8.4,8.8]].map(([t,n,r])=>e>0?[t,n,r]:[t,-r,-n]));t(.05,.05,[[-7,-1.1,1.1],[-13,-1.5,1.5],[-24,-1,1],[-34,-.1,.1]])}};function e4(e,t){for(let n of t)El(e,n,E2[n])}var J=`#f1ede2`,t4=`#d9582b`,n4=`#2f6a86`,r4=`#d79a2e`,i4=`#1f3340`,a4=`#ffc27a`,o4=[`#b5482f`,`#2c6f80`,`#c99236`,`#41608c`,`#8f3a30`,`#b8b09a`,`#3f7a58`],s4=Math.PI/2,c4=L+4,l4={wall:`#989486`,floor:`#8f8c80`,foot:`#6d6757`,rock:`#8a8172`,finish:`concrete`,rubble:.5,seen:95},u4=(e,t,n,r,...i)=>e.levels(t,()=>e.shape(n,r,...i),()=>e.shape(n+`-far`,r,...i)),d4=(e,t,n,r)=>u4(e,105,`crane`,r,t,0,n);function f4(e,t,n,r,i){u4(e,60,`mast`,J,t,n,r,1,1,1,i),e.lamp(a4,t+7*Math.sin(i),n+7,r+7*Math.cos(i),26,26)}function p4(e,t,n,r,i,a){H(e,t,n,76,38,c4,r,l4),e.site(t,c4,n,r),e.detail(()=>{for(let t=0;t<6;t++)e.shape(`berth`,J,(t-2.5)*12.6,0,19.2)},105);for(let[t,n]of[-22,14].entries()){d4(e,n,9,i);for(let t of[-1,1])B(e,`TIDAL PORT`,`#ffffff`,i4,n+t*3.3,28.6,-4.6,9,1.7,t*s4);let r=14+9*((a+t)%3);e.moving((e,n)=>{e.position.z=r+8*Math.sin(n*.21+a+t*2)},()=>{u4(e,90,`hoist`,J,n,0,9),e.shape(`container`,o4[(a+t*3)%7],n,9.3,9)})}let o=(e,t)=>e<0||e>10||t<0||t>3?0:(e*7+t*5+a*3)%5;for(let t=0;t<4;t++)for(let n=0;n<11;n++){let r=o(n,t),i=(n-5)*6.5+(n>5?1.2:-1.2);for(let s=0;s<r;s++)s<r-1&&Math.min(o(n-1,t),o(n+1,t),o(n,t-1),o(n,t+1))>s||u4(e,42,`container`,o4[(n*3+t*2+s*5+a)%7],i,1.38+s*2.76,-16.6+t*3.1)}u4(e,60,`stacker`,a%2?r4:t4,a%2?7:-13,0,-11.9);for(let t of[-1,1])f4(e,t*35,0,-1,t<0?.5:-.5)}function m4(e,t,n,r,i,a,o,s=!1){e.site(t,L,n,r);let c=()=>{u4(e,125,`freighter`,i,0,0,0),e.shape(`cargo`+o,J,0,_y.deck,_y.from+(_y.rows-1)/2*_y.step)};if(s)return ll(e,n,c,.21);c();for(let t of[-1,1])B(e,a,J,i,t*8.52,3.95,5,25,2.5,t*s4,!1,{kind:`letters`,power:.06})}function h4(e,t,n,r,i=`#c9c7bb`){H(e,t,n,68,24,c4,r,l4),e.site(t,c4,n,r),u4(e,110,`silo`,i,0,0,0),e.detail(()=>{for(let t=0;t<5;t++)e.shape(`berth`,J,(t-2)*12.6,0,12.2)},105);for(let t of[-20,6])e.lamp(a4,t,4,8,14,18)}function g4(e,t,n,r){H(e,t,n,72,28,c4,r,l4),e.site(t,c4,n,r);for(let[t,n]of[-23,0,23].entries())u4(e,90,`tank`,[`#d8d5c8`,`#c7d0cf`,`#d8d5c8`][t],n,0,-2,1,1+t%2*.12,1,t*1.3);e.box(`#a19d90`,0,.5,12.6,71,1,.4,`concrete`),f4(e,-11.5,0,9,.2),f4(e,11.5,0,9,-.2)}function _4(e,t,n,r,i,a,o){e.site(t,n,r,i),u4(e,120,`shed`,a,0,0,0),B(e,o,J,i4,0,7.3,10.42,9.6,1.3);for(let t of[-12,0,12])e.lamp(a4,t,5,14,9,14)}function v4(e){p4(e,-290,-64,s4,t4,0),p4(e,-56,87,Math.PI,t4,1),p4(e,168,-60,-s4,n4,2),p4(e,272,49,-s4,t4,3),p4(e,69,-194,0,n4,4),p4(e,-43,257,Math.PI,r4,5),m4(e,-58,57.4,-s4,`#1d4257`,`ORCA LINE`,0),m4(e,138.6,-64,0,`#a8402c`,`NORDSTRAND`,1),m4(e,242.6,49,Math.PI,`#24573f`,`KELP CARRIERS`,0),m4(e,69,-164.6,s4,`#1d4257`,`ORCA LINE`,1),m4(e,-43,227.6,-s4,`#7d3340`,`MERIDIAN BAY`,1),m4(e,69,143,-s4,`#a8402c`,`NORDSTRAND`,0,!0),h4(e,-212,83,Math.PI),h4(e,6,-53,0,`#cfc6ae`),h4(e,-165,250,Math.PI,`#cfc6ae`),h4(e,150,-236,0),g4(e,-168,-186,-s4),g4(e,156,252,Math.PI),H(e,-60,-60,46,30,c4,0,l4),_4(e,-60,c4,-63,0,`#a8674c`,`SPEICHER 3`),H(e,-160,46,44,26,c4,Math.PI,l4),_4(e,-160,c4,47,Math.PI,`#8f5a48`,`ZOLLHOF`),H(e,172,172,46,30,c4,-s4,l4),_4(e,175,c4,172,-s4,`#a8674c`,`KAI 7`)}function y4(e){for(let[t,n,r,i,a,o,s]of[[0,-20,-352,0,300,t4,`#24573f`],[1,392,-50,-s4,250,n4,`#a8402c`],[2,30,372,Math.PI,290,r4,`#1d4257`],[3,-404,90,s4,240,t4,`#7d3340`]]){H(e,n,r,a,62,c4,i,{...l4,rubble:0}),e.site(n,c4,r,i);let c=Math.round(a/80);for(let t=0;t<c;t++){let n=(t-(c-1)/2)*74;e.shape(`crane-far`,t%2?o:J,n,0,21),e.shape(`shed-far`,t%2?`#a8674c`:`#8f5a48`,n+30,0,-18);for(let r of e.p.store?.light?[0,2]:[0,1,2])e.shape(`pile`+(t+r)%2,J,n-22+r*20.6,0,1-r%2*15);e.shape(`mast-far`,J,n+37,0,8,1,1.2,1)}e.shape(`silo-far`,`#c9c7bb`,-a/2+38,0,-20,1,1.15,1),e.site(n+40.4*Math.sin(i),L,r+40.4*Math.cos(i),i+s4),e.shape(`freighter-far`,s,0,0,t%2?30:-44),e.shape(`cargo`+t%2,J,0,_y.deck,(t%2?30:-44)+_y.from+(_y.rows-1)/2*_y.step)}}function b4(e){let t=(t,n,r,i)=>{e.site(t,r,n,i?s4:0);let a=r>11?`bent-high`:`bent-low`,o=a===`bent-high`?25.6:19.6;u4(e,85,a,J,0,0,0,1,(r-L)/o,1)};for(let e of[-84,-52,-15,15,50,84,146])t(-108,e,14.6);for(let e of[-68,-35,0,30])t(e,192,14.6,!0);for(let e of[24,58,94,113,144])t(e,108,14.6,!0);for(let e of[-24,12,48,84,120,156,184])t(e,-120,8.6,!0);for(let e of[-76,-40,-4,32,68])t(216,e,8.6);for(let e of[84,138])t(132,e,5.6);t(0,60,11.6),t(-72,-120,14.6,!0),e.site(-108,15,115.6,0),e.shape(`pylonbeam`,J,0,0,0);for(let t of[-1,1]){e.shape(`pylon`,J,0,0,0,1,1,1,t>0?0:Math.PI);for(let n=0;n<6;n++)e.shape(`girderbeam`,J,t*10.6,0,(n-2.5)*13,1,1,1,t>0?0:Math.PI);for(let n of[-26,0,26])e.lamp(a4,t*7.4,4,n,7,14)}}function x4(e){H(e,128,-149,30,17,c4,0,{...l4,finish:`paving`}),e.site(128,c4,-150),e.shape(`pilots`,J,0,0,0);for(let t=-1;t<2;t++)e.shape(`berth`,J,t*9.4,0,9.9,.78);e.lamp(a4,-2,4,7,16,18),e.site(174,L+3.4,-158,.8),e.shape(`lighthouse`,J,0,0,0),e.lamp(`#ffe7b0`,0,12,0,10,20),e.site(0,0,0);for(let t=0;t<11;t++){let n=t*.571,r=7+t%2*2.5;e.shape(`boulder`+t%4,`#8a8172`,174+Math.sin(n)*r,L+.5,-158+Math.cos(n)*r,10,8,9,n*3,0,0,`stone`)}for(let[t,n,r,i,a]of[[288,-158,84,.42,`#ff4a3a`],[252,196,70,-.5,`#46ff8c`],[-300,34,60,.2,`#46ff8c`],[-262,-262,60,-.7,`#ff4a3a`]]){H(e,t,n,r,6.4,L+2.6,i,{...l4,rubble:0}),e.site(t,L+2.6,n,i),e.shape(`molelight`,a,r/2-2.6,0,0);for(let t=-r/2;t<r/2;t+=6)for(let n of[-1,1])e.detail(()=>e.shape(`dolosse`,J,t,-2.4,n*5,1.15,1.15,1.15,t*1.7+n),130)}}function S4(e){let t=(t,n,r,i)=>{e.site(t,L,n,r),ll(e,t+n,()=>u4(e,70,`tug`,i,0,0,0))};t(-262,-128,0,t4),t(-262,-8,.1,n4),t(96,62,1.2,t4),t(112,-139,s4,r4),t(34,-88,-1.2,n4),t(180,16,.4,t4),t(-10,146,2.5,n4),t(-150,160,.8,r4),e.site(-40,L,-262),e.moving((e,t)=>{let n=t*.075;e.position.set(Math.sin(n)*120,.1*Math.sin(t*1.4),Math.cos(n)*24),e.rotation.y=Math.atan2(Math.cos(n)*120,-Math.sin(n)*24)},()=>{u4(e,70,`tug`,t4,0,0,0),e.shape(`wake`,J,0,.06,-5,.9,1,.8)});for(let[t,[n,r]]of[[-200,48],[-186,140],[20,128],[62,72],[190,-20],[240,140],[116,-100],[30,-84],[-60,-100],[260,-110],[-60,150],[-150,-120]].entries())e.site(n,L,r),ll(e,t,()=>e.shape(`buoy`,t%2?`#c8402b`:`#2f8a57`,0,0,0),1.6)}function C4(e){let t=(t,n)=>e.shores.some(e=>{let r=Math.cos(e.yaw),i=Math.sin(e.yaw);return Math.abs((t-e.x)*r-(n-e.z)*i)<e.w/2+2&&Math.abs((t-e.x)*i+(n-e.z)*r)<e.d/2+2});for(let n=-262;n<170;n+=6)for(let r=-240;r<90;r+=6){let i=n+3*e.random(),a=r+3*e.random(),o=e.ground(i,a);o<L-.6||o>L+2||!e.clear(i,a,7)||t(i,a)||(e.site(i,L,a,e.random()*6.28),e.random()<.5?e.detail(()=>e.shape(`dolosse`,J,0,.3,0,1,1,1,0,.1),90):e.detail(()=>e.shape(`boulder`+Math.floor(e.random()*4),`#8a8172`,0,.4,0,5+2*e.random(),3.4,4.6,0,.1,.1,`stone`),80))}for(let n=0;n<900;n++){let n=e.random()*430-262,r=e.random()*330-240,i=e.ground(n,r);i<L+3.2||!e.clear(n,r,2.4)||t(n,r)||e.plant(`bush`,n,i-.05,r,.5+1.1*e.random()**2,{variants:4,warm:.5})}}var w4=`#46e6ff`,T4=`#ff4fa8`,E4=`#ff3b4e`,e3=`#ffb347`,t3=`#4dffb0`,n3=`#9a6bff`,r3=[[`ラーメン`,`RAMEN YORU`,`#ff4056`,`#5a1020`,`tube`,0],[`スシ∝`,`SUSHI KAI`,`#143a5c`,`#e9fbff`,`box`,1],[`カラオケ`,`KARAOKE 88`,`#ffffff`,`#c81e6a`,`box`,3],[`ホテル☾`,`HOTEL TSUKI`,`#4fe3ff`,`#0d3146`,`tube`,1],[`タコヤキ`,`TAKO TAKO`,`#b3170f`,`#ffd23c`,`box`,0],[`カフェ☕`,`KISSA AKARI`,`#ff9a4d`,`#3c1d10`,`tube`,0],[`ゲーム♣`,`ARCADE ZERO`,`#59ffb4`,`#0f3a33`,`tube`,2],[`クスリ`,`KUSURI 24`,`#ffffff`,`#11895a`,`box`,1],[`ネオンバー`,`NEON BAR`,`#ff5fc4`,`#3a1046`,`tube`,3],[`ヤキトリ`,`TORI HACHI`,`#fff2d8`,`#b8301c`,`box`,0],[`マンガ★`,`MANGA NEKO`,`#201430`,`#ffe14d`,`box`,2],[`夜市`,`NACHTMARKT`,`#ffb340`,`#3b1a08`,`tube`,0],[`ネコ☻`,`NEKO CAFE`,`#fff6ee`,`#e2577c`,`box`,3],[`酒`,`SAKE KURA`,`#ffcf70`,`#14251d`,`tube`,0],[`ソバ♨`,`SOBA NINE`,`#2b1a12`,`#f6e6c4`,`box`,0],[`レコード♪`,`VINYL ROOM`,`#a98bff`,`#1d1440`,`tube`,2],[`茶`,`HOSHI TEA`,`#f7ffe9`,`#2f7a46`,`box`,1],[`ランドリー`,`WASCHSALON`,`#0f3d63`,`#c9f1ff`,`box`,2]],i3=[`#8d8479`,`#6f7780`,`#94867f`,`#5f6a6c`,`#a39a8c`,`#7c6a64`,`#656077`,`#877d86`],a3=[`#3c5468`,`#4a4f68`,`#35505a`,`#53506a`],o3=(e,t)=>t[Math.floor(e.random()*t.length)];function s3(e,t,n,r,i,{lean:a,far:o}){let[s,c,l,u,d,f]=r3[i],p=e.random,m=r*3.1,h=i3[Math.floor(p()*i3.length)],g=Math.floor(p()*4),_=r>6&&p()<.5?2:0,v=_?Math.floor(r*.55)*3.1:m,y=d===`tube`?l:u;if(e.style=g,e.box(`#5c5a60`,t,-16.8,-1.2,n,32.4,15,`flats`),e.style=f,e.box(`#4b464a`,t,2.25,-.45,n-.1,4.5,13.3,`shop`),e.style=g,e.box(h,t,4.6+v/2,-.35,n-.12,v,13.7,`flats`),_&&(e.box(h,t,4.6+(v+m)/2,-1.6,n-.5,m-v,11,`flats`),e.box(`#4d5054`,t,5+v,6.1,n-.3,.8,.22,`concrete`)),n>7&&p()<.55){let r=n*(.3+.12*p()),i=t+(p()-.5)*(n-r)*.7,a=v-(p()<.4?3.1:0);e.style=1+Math.floor(p()*3),e.box(h,i,4.7+a/2,6.7,r,a,1.5,`flats`)}let b=4.6+m;e.box(`#575a5e`,t,b+.35,_?-1.6:-.35,n-(_?.3:-.08),.9,_?11.2:13.9,`concrete`),B(e,c,l,u,t,5.32,7.17,Math.min(n*.86,7.6),1.15,0,!1,{kind:d,power:d===`tube`?1.55:.48}),e.detail(()=>{e.box(`#33363c`,t,4.55,7.2,n-.16,.18,1.7,`metal`),e.box(y,t,4.43,7.98,n-.3,.06,.07,`light`),e.box(`#22252b`,t,5.32,7,Math.min(n*.86,7.6)+.16,1.31,.28,`metal`)},170);let x=p()<.5?-1:1,S=Math.min(v-1.5,5.2+5*p()),C=[...s].length===1?2.3:1.75,w=[[x,S,s,l,u,d,6.4]];if(n>7&&v>12&&p()<.7){let e=r3[Math.floor(p()*r3.length)],t=3.4+2.6*p();w.push([-x,t,e[0],e[2],e[3],e[4],6.6+p()*Math.max(0,v-t-5)])}for(let[r,i,a,o,s,c,l]of w){let u=t+r*(n/2-.42),d=l+i/2,f=7+C/2;for(let t of[-1,1])B(e,a,o,s,u+t*.165,d,f,C,i,t*Math.PI/2,p()<.25,{kind:c,power:c===`tube`?1.55:.48});e.lamp(c===`tube`?o:s,u,5,f+1.6,7+i*.8,15),e.detail(()=>{e.box(`#1d2026`,u,d,f,.3,i+.14,C+.14,`metal`);for(let t of[-.42,.42])e.box(`#3a3e45`,u,d+t*i,6.75,.07,.07,.8,`metal`)},170)}if(e.lamp(f===0?`#ffb070`:f===1?`#ffe9cc`:f===2?`#9fe6ff`:`#ff8fc4`,t,2.6,8.6,n*.8,12),p()<.16){let r=o3(e,[w4,T4,n3,e3]);for(let i of[-1,1])e.box(r,t+i*(n/2-.12),4.8+v/2,6.62,.09,v-.4,.09,`light`);e.box(r,t,4.75+v,6.62,n-.2,.09,.09,`light`)}return e.detail(()=>{let i=Math.max(2,Math.round(n/3.2));for(let o=0;o<r-1;o++)for(let r=0;r<i;r++){if(p()>.34||o*3.1>v-3)continue;let s=t+(r+.5-i/2)*(n-1.2)/i+.4,c=5.1+o*3.1;xu(e,s,c,6.75),a||e.box(`#2a2c30`,s+.3,c+1.4,6.55,.05,2.4,.05)}if(p()<.6){let r=t+(p()<.5?-1:1)*n*.28;e.box(`#8b9094`,r,4.8+v*.5,6.78,.52,v,.5,`metal`),e.box(`#8b9094`,r,4.9+v,6.2,.56,.56,1.7,`metal`)}},85),e.detail(()=>{mu(e,t,b+.8,_?-1.6:-.35,()=>Su(e,n-1,_?10:13,{neon:p()<.15?o3(e,[w4,T4,e3]):null,rich:+!a}))},125),b}var c3=[(e,t)=>{e.style=1,e.box(`#c9ccd0`,t-.62,.98,7.35,1.08,1.9,.78,`gadget`),e.box(`#b52b32`,t+.62,.98,7.35,1.08,1.9,.78,`gadget`),e.box(`#3f4a50`,t+1.62,.5,7.3,.5,.95,.5,`metal`),e.lamp(`#d8f2ff`,t,1.5,9,4,8)},(e,t,n)=>{e.style=4,e.box(`#6c4227`,t,.56,9.3,3.1,1.04,1.35,`planks`),e.box(`#b9b3a6`,t,1.12,9.3,3.4,.1,1.65,`metal`);for(let n of[-1,1])for(let r of[-1,1])e.box(`#51301d`,t+n*1.5,1.45,9.3+r*.72,.09,2.7,.09,`planks`);e.style=0,e.shape(`box`,n,t,2.78,9.3,3.9,.07,2.5,0,.16,0,`cloth`),e.style=2,e.box(n,t,2.36,10.42,3.7,.52,.05,`cloth`),e.box(`#ffd9a0`,t,2.55,9.2,2.7,.06,.1,`light`);for(let n of[-1,0,1])e.shape(`lantern`,n?`#ff5a3c`:`#ffd08a`,t+n*1.25,2.12,10.62,.46,.56,.46,0,0,0,`lantern`);for(let n of[-.8,.1])e.shape(`pole`,`#a9adb0`,t+n,1.34,9.15,.52,.36,.52,0,0,0,`metal`);for(let n of[.55,.9,1.25])e.shape(`pole`,`#dcd3c2`,t+n,1.24,9.6,.22,.14,.22,0,0,0);e.lamp(`#ffb468`,t,2.2,9.6,9,11),e.steam(t,1.3,9.2)},(e,t,n)=>{for(let r of[-1.3,1.3]){e.box(`#8f5c35`,t+r,.72,9.2,1.15,.06,.75,`planks`),e.box(`#3b3e43`,t+r,.36,9.2,.1,.7,.1,`metal`);for(let i of[-1,1])e.style=4,e.box(i>0?n:`#c9a13a`,t+r+i*.2,.22,9.2+i*.85,.42,.42,.42,`gadget`,.2*i);e.shape(`pole`,`#ffe2ae`,t+r,.86,9.2,.1,.22,.1,0,0,0,`light`)}},(e,t)=>{e.style=2,e.box(`#7f8a86`,t-.7,.72,7.35,1.3,1.42,.6,`gadget`),B(e,``,o3(e,[E4,e3,`#30d0c0`,`#ffe0a0`]),o3(e,[`#152040`,`#301040`,`#102a2c`]),t-.7,.95,7.66,.56,.82,0,!1,{kind:`poster`,power:.12,seed:Math.floor(e.random()*4)}),e.box(`#55504a`,t+.9,.3,7.6,1.5,.58,.6,`concrete`);for(let n=0;n<4;n++)e.shape(`rock`,n%2?`#2f5230`:`#3d6a3a`,t+.42+n*.32,.82,7.6,.55,.7+n%2*.2,.5,n,0,0)},(e,t,n)=>{e.shape(`box`,`#2b2622`,t-.8,.62,9.6,.74,1.2,.07,.3,-.16,0,`planks`),B(e,``,`#b02030`,`#f4ead0`,t-.8+.02,.66,9.67,.64,1,.3,!1,{kind:`menu`,power:.35,seed:Math.floor(e.random()*4),tilt:-.16}),e.style=4,e.box(`#a8743f`,t+.7,.24,7.4,.72,.46,.5,`gadget`),e.box(`#8d6a44`,t+.8,.7,7.38,.66,.44,.48,`gadget`,.14),e.box(`#4c7d8c`,t+1.5,.22,7.45,.62,.42,.46,`gadget`,-.1),e.style=0,e.shape(`box`,n,t,3.72,8,3.6,.06,1.9,0,.3,0,`cloth`)}];function l3(e,t,{lean:n}){let r=12.35;e.shape(`pole`,`#6f6a64`,t,5.4,r,.34,10.8,.34,0,0,0,`concrete`),e.box(`#3b3a3a`,t,10,r,.14,.14,2.4,`metal`),e.box(`#3b3a3a`,t,9.2,r,.14,.14,1.9,`metal`),e.shape(`pole`,`#83898c`,t,8,11.83,.66,1.25,.66,0,0,0,`metal`),n||(e.style=2,e.box(`#8f9593`,t,1.9,12.049999999999999,.42,.75,.28,`gadget`),e.box(`#d6d8d4`,t+.2,6.9,r,1,.1,.14,`metal`),e.box(`#ffdcaa`,t+.9,6.86,12.15,.5,.08,.62,`light`))}function u3(e,t){e.box(`#8f8c8a`,0,-.55,9.6,t,1.2,6.5,`paving`),e.box(`#a7a5a0`,0,-.5,12.78,t,1.24,.3,`concrete`),e.box(`#c39a35`,0,.055,11.75,t,.012,.36,`paving`),e.box(`#4a4a4f`,0,-2.6,9,t,3,5.2,`concrete`)}var d3=[`#ff5a3c`,`#ffd08a`,`#ff7a4a`];function f3(e,{base:t,seed:n=0}){let r=10.4+t,i=[0,r,6.7],a=[0,r,31.3],o=1.15;bu(e,i,a,o,`#1b1a1c`);for(let t=1;t<9;t++){let s=t/9,c=2*s-1;e.shape(`lantern`,d3[(t+n)%3],0,r-o*(1-c*c)-.48,i[2]+s*(a[2]-i[2]),.74,.86,.74,0,0,0,`lantern`)}}function p3(e,t,{x:n,y:r,z:i,yaw:a,count:o,start:s=0,open:c=[],low:l=4,high:u=10,deco:d=null}){let f=Math.round(Math.sin(a)),p=Math.round(Math.cos(a)),m=f!==0,h=e.p.store?.light,g=e.random,_=-9,v=[],y=()=>{let e=Math.floor(g()*r3.length);for(;v.includes(e);)e=(e+5)%r3.length;return v.push(e),v.length>7&&v.shift(),e};for(let s=0;s<o;s++){let o=n+s*16*p,v=i-s*16*f;if(c.includes(s)||!e.clear(o,v,20.6))continue;let b=m?26:16,x=m?16:26;if(!t.clear(o,v,b-7,x-7,-.6))continue;t.take(o,v,m?22:16,m?16:22),e.site(o,r,v,a),gu(e,o+f*9.6,v+p*9.6,m?6.6:16,m?16:6.6,r-1.2,r+3)&&u3(e,16),gu(e,o+f*13.9,v+p*13.9,m?2:16,m?16:2,r-1.28,r-.28)&&e.box(`#3b3c40`,0,-.78,13.9,16,1,2,`concrete`);let S={lean:h},C=g(),w=()=>l+Math.floor(g()*(u-l)),T=C<.34?[[0,16]]:C<.58?[[-3.4,9.2],[4.6,6.8]]:C<.82?[[-4.6,6.8],[3.4,9.2]]:[[-5.35,5.3],[0,5.4],[5.35,5.3]];for(let[t,n]of T)s3(e,t,n,w(),y(),S);if(e.detail(()=>{let t=o3(e,[`#b3202c`,`#1f5f7a`,`#c46a1e`,`#2d6a52`]),n=h?[-3]:[-5.4,0,5.2];for(let r of n)g()<.82&&c3[Math.floor(g()*c3.length)](e,r+(g()-.5),t);for(let t=-6.8;t<7;t+=2.3)g()<.5&&e.shape(`lantern`,d3[Math.floor(g()*3)],t,3.92,7.9,.4,.52,.4,0,0,0,`lantern`);g()<.7&&B(e,``,`#b02030`,`#f4ead0`,(g()-.5)*11,1.75,6.24,.9,1.2,0,!1,{kind:`menu`,power:.7,seed:Math.floor(g()*4)})},95),s%2==0){let t=o-7.7*p+f*12.35,n=v+7.7*f+p*12.35;gu(e,t,n,2.6,2.6,r,r+11)&&(e.detail(()=>l3(e,-7.7,S),200),_===s-2&&gu(e,t-16*p,n+16*f,m?2.4:32,m?32:2.4,r+6,r+11)&&e.detail(()=>{for(let[t,n,r]of h?[[10,.8,.9]]:[[10.05,1.1,.8],[10.05,-1.1,1],[9.25,.8,1.1],[9.25,-.8,.95],[7.6,.1,1.3]])bu(e,[-39.7,t,12.35+n*.9],[-7.7,t,12.35+n*.9],r)},170),_=s)}d===`lanterns`&&s%2==1&&gu(e,o+f*19,v+p*19,m?24:1,m?1:24,r+8.2,r+11)&&e.detail(()=>f3(e,{base:0,seed:s}),235)}}function m3(e,t,n){e.site(t,0,n,-Math.PI/2);for(let t of[-1,1])e.box(`#5d5a57`,t*7,.35,0,1.5,1.2,1.5,`stone`),e.shape(`pole`,`#a11d1f`,t*7,5.2,0,.82,9.6,.82,0,0,0,`metal`),e.box(`#d9a441`,t*7,9.3,0,1.05,.34,1.05,`metal`),e.shape(`lantern`,`#ff5a3c`,t*8.1,6.9,0,1.15,1.5,1.15,0,0,0,`lantern`),e.lamp(`#ff8050`,t*6,3,0,16,15);e.box(`#8f1a1c`,0,8.35,0,17.4,.62,.62,`metal`),e.box(`#8f1a1c`,0,10.5,0,16.4,.5,.56,`metal`),e.box(`#241a18`,0,9.42,0,11.6,1.62,.34,`metal`);for(let t of[-1,1])B(e,`NACHTMARKT`,`#ffb340`,`#3b1a08`,1.2,9.42,t*.19,8.4,1.42,t<0?Math.PI:0,!1,{kind:`tube`,power:1.8}),B(e,`夜市`,`#ff4056`,`#3b0a12`,t*-4.4,9.42,t*.19,2.6,1.42,t<0?Math.PI:0,!1,{kind:`tube`,power:1.9});e.shape(`eaves`,`#2f4a4a`,0,11.7,0,19.6,2.1,4.4,0,0,0,`roof`),e.box(`#d9a441`,0,12.75,0,7.6,.26,.4,`metal`);for(let t=-3;t<=3;t++)e.shape(`lantern`,t%2?`#ffd08a`:`#ff5a3c`,t*1.75,7.55,0,.62,.74,.62,0,0,0,`lantern`)}function h3(e,t,n){[`#35e8ff`,`#3fb4ff`,`#6b8bff`,`#a56bff`,`#e055f0`,`#ff4fb0`,`#ff4f6a`].forEach((r,i)=>{e.site(-6+i*18,t,n,Math.PI/2);for(let t of[-1,1]){e.box(`#23262d`,t*6.55,4.9,0,.42,9.9,.7,`metal`);for(let n of[-1,1])e.box(r,t*6.3,4.9,n*.28,.07,9.3,.1,`light`)}e.box(`#23262d`,0,9.95,0,13.5,.42,.7,`metal`);for(let t of[-1,1])e.box(r,0,9.7,t*.28,12.6,.07,.1,`light`);e.lamp(r,0,4,0,16,14)})}function g3(e,t,n,r,i,a,o,s,c=0){if(e.site(t,n,r,i),e.box(`#191b20`,0,o/2,0,a+.7,o+.7,.7,`metal`),e.style=s,e.box(`#ffffff`,0,o/2,.3,a,o,.3,`screen`),e.style=0,c)for(let t of[-1,1])e.box(`#2c2f35`,t*a*.3,-c/2,-.3,.5,c,.5,`metal`);e.lamp(s<4?`#c070ff`:`#ff9050`,0,0,8,a*o*.5,26)}function _3(e,t){t.take(42,-164,32,32),e.site(42,-1,-164),e.style=0,e.box(`#6a625c`,0,-16,0,28,32,28,`flats`),e.box(`#8d8a84`,0,.3,0,29,.9,29,`paving`);for(let t=0;t<20;t++)for(let n of[-1,1])t%2&&e.box(`#a11d1f`,-13.6+t*1.43,1.3,n*13.9,.16,1.2,.16);for(let t of[-1,1])e.box(`#a11d1f`,0,1.8,t*13.9,28,.14,.18);e.box(`#a7a097`,0,1.7,0,18,2.4,18,`stone`);let n=2.9;for(let t=0;t<5;t++){let r=12.4-t*1.55,i=4.5-t*.28;e.style=2,e.box(`#7b2320`,0,n+i/2,0,r,i,r,`flats`);for(let t of[-1,1])for(let a of[-1,1])e.box(`#8e1f1d`,t*r*.5,n+i/2,a*r*.5,.5,i,.5,`metal`);e.box(`#ffc36a`,0,n+i-.5,0,r+1.6,.1,r+1.6,`light`),e.shape(`eaves`,`#35524f`,0,n+i+.75,0,r*1.75,2.9,r*1.75,0,0,0,`roof`);for(let t of[-1,1])for(let a of[-1,1])e.shape(`lantern`,`#ff6a3c`,t*r*.84,n+i-.1,a*r*.84,.62,.86,.62,0,0,0,`lantern`);n+=i+1.15}e.shape(`pole`,`#d9a441`,0,n+3.2,0,.36,7,.36,0,0,0,`metal`);for(let t=0;t<5;t++)e.shape(`disc`,`#d9a441`,0,n+1.6+t*.8,0,1.7-t*.24,.14,1.7-t*.24,0,0,0,`metal`);e.shape(`lantern`,`#ffd27a`,0,n+6.9,0,.8,1,.8,0,0,0,`lantern`)}function v3(e,t){t.take(-181,35,48,16),e.site(-181,-2,35),e.style=1,e.box(`#5c5f66`,0,-16,0,46,31,15,`flats`),e.box(`#8f8c8a`,0,-.3,0,47,.6,16,`paving`);for(let t of[-3.4,3.4])for(let n of[-1,1])e.beam(`#c9d2da`,[n*11,0,t*1.5],[0,26,t*.55],.8,.8,`metal`);e.shape(`disc`,`#aab4bd`,0,26,0,2.6,5.2,2.6,0,Math.PI/2,0,`metal`);let n=e=>e*.06;e.moving((e,t)=>{e.position.set(0,26,0),e.rotation.z=n(t)},()=>{for(let t of[-1.5,1.5]){e.shape(`hoop`,t<0?T4:w4,0,0,t,42,42,12,0,0,0,`light`),e.shape(`hoop`,`#cfd6dc`,0,0,t,39.06,39.06,12,0,0,0,`metal`);for(let n=0;n<16;n++){let r=n*Math.PI*2/16;e.shape(`box`,`#c4ccd4`,Math.sin(r)*21*.5,Math.cos(r)*21*.5,t,.14,21,.14,0,0,-r,`metal`),n%2&&e.shape(`box`,n%4==1?n3:w4,Math.sin(r)*21*.62,Math.cos(r)*21*.62,t*1.08,.16,13.02,.1,0,0,-r,`light`)}}});for(let t=0;t<16;t++)e.moving((e,r)=>{let i=t*Math.PI*2/16-n(r);e.position.set(Math.sin(i)*21,26+Math.cos(i)*21,0)},()=>{e.box(t%2?`#d8dde2`:`#d23f58`,0,-1.35,0,2.3,1,2.5,`metal`),e.box(`#20303c`,0,-.5,0,2.15,.9,2.35,`glass`),e.box(`#ffe6b8`,0,-.08,0,1.9,.06,2.1,`light`),e.box(t%2?`#d8dde2`:`#d23f58`,0,.04,0,2.35,.16,2.55,`metal`)});e.site(-181,-2,43.2),B(e,`MONDRAD☾`,`#46e6ff`,`#0d2a3a`,0,3.4,.3,11,2.2,0,!0,{kind:`tube`,power:2.4}),e.box(`#1b1e24`,0,3.4,0,11.3,2.5,.4,`metal`)}function y3(e){e.site(-24,0,-97,Math.PI);for(let t of[-1,1]){let n=t*8.2;e.box(`#24354e`,n,1.6,0,.8,6.8,.8,`metal`),e.box(w4,n-t*.28,2.27,.43,.12,4.68,.08,`light`),e.box(`#144758`,n+t*1.45,4.98,0,4.4,1.33,.6,`metal`),B(e,`GASSE`,`#9bfff2`,`#0b5663`,n+t*1.45,4.98,.32,4.2,1.2,0,!1,{kind:`tube`,power:2.2})}}var b3=`#58c8ff`,x3=`#8d8479`,S3=`#3a4c60`,C3=(e,t)=>e-t*Math.floor(e/t+.5),w3=(e,t,n)=>Array.from({length:Math.round((t-e)/n)+1},(t,r)=>e+r*n);function T3(e,t,n,r,i,a,o){for(let s of i)e.moving((e,t)=>{e.position.x=r*C3(s+27*t,960)},()=>mu(e,0,t,n,()=>T1(e,0,a,o,{way:r})))}function E3(e){e.site(0,18.85,232),E1(e,0,-.25,0,860,9.2),e.box(`#333d48`,0,-.95,0,860,.9,8.6,`concrete`);for(let t of[-1,1]){e.box(S3,0,-1.55,t*3.9,860,.42,.55,`metal`),e.box(S3,0,-4.7,t*3.9,860,.42,.55,`metal`),hu(e,420,()=>{for(let n=-324;n<324;n+=6)e.beam(`#4b6075`,[n,n/6&1?-1.6:-4.7,t*3.9],[n+6,n/6&1?-4.7:-1.6,t*3.9],.26,.3,`metal`)}),e.box(`#4a545f`,0,-.35,t*5,860,.5,1.1,`metal`),e.box(h1,0,-.68,t*5.4,780,.09,.1,`light`);for(let n of[.35,.8])e.box(`#6f7f8c`,0,n,t*5.45,700,.06,.06,`metal`);e.detail(()=>{for(let n=-330;n<=330;n+=3)e.box(`#6f7f8c`,n,.3,t*5.45,.07,1.05,.07,`metal`)},110),e.box(`#6f4738`,t*386,4,0,124,26,26,`brickwork`),e.box(x3,t*386,17.2,0,125,.9,27,`concrete`),e.box(x3,t*323.8,6.9,0,1.2,.9,15,`concrete`)}let t=w3(-306,306,36);for(let n of t){e.box(`#575c62`,n,-27.6,0,3.2,41,4.4,`concrete`),e.box(`#62676c`,n,-6.1,0,3,2.2,10.2,`concrete`);for(let t of[-1,1])e.beam(`#575c62`,[n,-11.6,t*1.6],[n,-6.6,t*4.4],2.6,1.3,`concrete`),e.box(h1,n+t*1.66,-8.2,0,.1,.16,2.6,`light`);e.box(`#4b4f54`,n,-50,0,6.4,5,8,`concrete`);for(let t of[-1,1])t0(e,n,t*4.9,[t*2.3],n/36%2?null:h1);(n/36%2==.5||n/36%2==-1.5)&&e.lamp(`#ffb06a`,n,6,0,40,26)}for(let n of[-2.3,2.3])e0(e,t,n);T3(e,0,-2.3,-1,[31,511],4,`#27456f`),T3(e,0,2.3,1,[250,700],4,`#b9b4a4`)}var e6=[`BAHNHOFSBAR`,`KIOSK 7`,`KAFFEERÖSTER`,`UHREN`,`NACHTKÜCHE`,`BLUMEN`,`FUNDBÜRO`,`PLATTENLADEN`];function t6(e,t,n){let r=(t+n)/2,i=n-t,a=e.random;e.box(`#6b4639`,r,-11.7,-3.5,i,42.6,7,`brickwork`),e.box(x3,r,9.75,-3.4,i,.55,7.6,`concrete`);for(let t of[-6.4,-.1]){e.box(S3,r,11,t,i,2.1,.34,`metal`),e.box(`#55697e`,r,12.1,t,i,.16,.62,`metal`),e.box(`#55697e`,r,10.08,t,i,.16,.62,`metal`);for(let n of[12.7,13.15])e.box(`#6f7f8c`,r,n,t,i,.06,.06,`metal`)}E1(e,r,a0,-3,i,5.4);for(let r of w3(t+6,n-6,12)){if(Math.abs(r-24)>290)continue;e.box(`#7d6a5c`,r-6,4.4,.22,1.15,11.4,.62,`concrete`);let t=Math.floor(a()*5),n=e6[Math.floor(a()*e6.length)];if(t<4?(e.style=Math.floor(a()*2),e.box(`#4a4038`,r,2.2,.14,10.6,4.6,.56,`shop`),e.box(h1,r,4.42,1.72,9.6,.07,.09,`light`),e.lamp(`#ffb873`,r,3.4,2.6,26,17)):(e.style=4,e.box(`#4b5660`,r,2.2,.1,7.4,4.4,.5,`gadget`),e.box(`#ffc98a`,r,5,.7,.9,.2,.5,`light`),e.lamp(`#ffb873`,r,4.4,2,16,13)),e.style=0,e.box(`#333a42`,r,4.62,.95,10.6,.16,1.7,`metal`),t<3){let i=Math.min(7.6,1+n.length*.72),o=t===1;e.box(`#20262e`,r,5.62,.32,i+.2,1.42,.28,`metal`),B(e,n,o?`#ffb45c`:`#f3ead6`,o?`#26170d`:[`#2b4a6b`,`#6b2f26`,`#2f4a40`][Math.floor(a()*3)],r,5.62,.48,i,1.2,0,!1,{kind:o?`tube`:`box`,power:o?1.6:.7})}e.detail(()=>{for(let t of[-4.5,-1.5,1.5,4.5])e.box(`#4c6076`,r+t,11.05,.16,.12,1.9,.22,`metal`),e.box(`#6f7f8c`,r+t,12.6,-.1,.07,1.1,.07,`metal`)},120)}let o=w3(t+6,n-6,24).filter(e=>Math.abs(e)<330);o.length<2||mu(e,0,a0,0,()=>{for(let t of o)t0(e,t,-6,[-3]);e0(e,o,-3)})}function n6(e){e.site(-90,0,-204),s0(e,144,{through:!0}),e.site(0,0,-213.2),t6(e,-430,-162.4),t6(e,-17.6,430),e.site(0,a0,-216.2),T3(e,0,0,1,[60,380,700],5,`#27456f`)}function r6(e,t){for(let{type:n,x:r,z:i,h:a,rot:o}of t){if(n!==`bridge`||a<2)continue;e.site(r*12,a*3,i*12,o*Math.PI/2);let[t,s]=o%2?[0,1]:[1,0],c=a*3,l=n=>gu(e,r*12+n*t*6.45,i*12+n*s*6.45,o%2?11.9:.6,o%2?.6:11.9,c-2.4,c+.2);for(let t of[-1,1])l(t)&&(e.box(S3,t*6.42,-1.25,0,.5,1.9,11.98,`metal`),hu(e,360,()=>{e.box(`#55697e`,t*6.45,-.24,0,.7,.14,11.98,`metal`),e.box(h1,t*6.72,-.42,0,.06,.08,11.98,`light`)}),e.detail(()=>{for(let n of[-4.5,-1.5,1.5,4.5])e.box(`#55697e`,t*6.7,-1.25,n,.12,1.7,.16,`metal`)},120));if((r+i+64)%4==1&&l(1)&&l(-1)&&gu(e,r*12,i*12,13.8,13.8,c+7.3,c+9.4)){for(let t of[-1,1])e.box(S3,t*6.45,3.5,0,.42,12.2,.62,`metal`),e.box(`#d8a13a`,t*6.45,1.1,0,.46,.34,.66,`metal`),e.beam(S3,[t*6.4,7.4,0],[t*5,8.8,0],.26,.4,`metal`),e.box(`#2c323d`,t*2.4,7.56,0,1.9,.16,.5,`metal`),e.box(h1,t*2.4,7.45,0,1.7,.06,.32,`light`);for(let t of[7.8,9.2])e.box(S3,0,t,0,13.3,.22,.5,`metal`);hu(e,380,()=>{for(let t=0;t<10;t++)e.beam(`#4b6075`,[t*1.29-6.45,t%2?9.2:7.8,0],[t*1.29-5.16,t%2?7.8:9.2,0],.14,.16,`metal`)}),e.lamp(`#ffb06a`,0,7,0,60,24)}}}var i6=[`#7a3b2a`,`#2f4f68`,`#6d6a60`,`#2f5a4a`,`#8a6326`];function a6(e,t,n){let r=e.random;for(let i=0;i<n;i++){let a=t+(i-(n-1)/2)*13.4;if(e.box(`#2a2e34`,a,1,0,12.6,.36,2.7,`metal`),C1(e,a,4.4,.85),r()<.3)e.shape(`pole`,`#a9adac`,a,2.65,0,2.7,11.6,2.7,0,0,Math.PI/2,`metal`);else if(r()<.5)e.box(i6[Math.floor(r()*5)],a,2.5,0,12.2,2.6,2.45,`container`);else for(let t of[-1,1])r()<.85&&e.box(i6[Math.floor(r()*5)],a+t*3.1,2.5,0,6,2.6,2.45,`container`)}}function o6(e,t){let n=-119,r=11.72;t.take(60,-83,256,76),e.site(0,0,0),E1(e,60,r,-83,252,72,`#4b4744`),e.box(`#4c5259`,60,10.32,-83,251.6,1.8,71.6,`concrete`);for(let t of[n,-47]){e.box(x3,60,11.020000000000001,t,252.4,1.7,.7,`concrete`);for(let n of[.5,1])e.box(`#6f7f8c`,60,r+n,t,252,.07,.07,`metal`);e.detail(()=>{for(let n=-66;n<=186;n+=3)e.box(`#6f7f8c`,n,12.270000000000001,t,.08,1.1,.08,`metal`)},120);for(let n=-57;n<186;n+=26)e.box(`#575c62`,n,-11.64,t-Math.sign(t+83)*3,2.6,42.72,2.6,`concrete`),n>-56&&n<176&&e.box(`#575c62`,n,-11.64,-83,2.6,42.72,2.6,`concrete`)}for(let t of[-66,186])e.box(x3,t,10.120000000000001,-83,.7,1.6,72,`concrete`);let i=Array.from({length:16},(e,t)=>n+(t+.5)*4.5),a=(t,n)=>mu(e,0,r,i[t],n);a(0,()=>{T1(e,-6,5,`#7c3429`,{stripe:`#ffd9a0`}),a6(e,128,7)}),a(15,()=>{a6(e,-12,7),T1(e,128,6,`#b9b4a4`,{way:-1,stripe:`#4aa3ff`})}),a(14,()=>T1(e,66,2,`#2d5648`,{stripe:`#ffd9a0`})),a(4,()=>a6(e,66,4)),a(6,()=>T1(e,66,4,`#27456f`)),a(9,()=>T1(e,64,4,`#b9b4a4`,{stripe:`#4aa3ff`})),a(11,()=>a6(e,68,4));for(let t of[-30,6,114,162])s6(e,t,-119.2,-46.8,r);c6(e,36.5,r,-60.5)}function s6(e,t,n,r,i){let a=20.4;for(let a of[n,r])e.box(S3,t,-5.5,a,.8,55,.8,`metal`),e.box(`#d8a13a`,t,i+1.2,a,.9,.5,.9,`metal`);for(let i of[a,22])for(let a of[-1,1])e.box(S3,t+a*.5,i,(n+r)/2,.16,.2,r-n,`metal`);let o=(r-n)/24;hu(e,500,()=>{for(let r=0;r<24;r++)for(let i of[-1,1])e.beam(`#4b6075`,[t+i*.5,r%2?a:22,n+r*o],[t+i*.5,r%2?22:a,n+(r+1)*o],.1,.1,`metal`)});for(let i=1;i<6;i++){let a=n+i*(r-n)/6;e.box(`#2c323d`,t,20.099999999999998,a,.7,.2,2,`metal`),e.box(h1,t,19.97,a,.5,.07,1.8,`light`),e.lamp(`#ffb06a`,t,19.4,a,74,34)}}function c6(e,t,n,r){mu(e,t,n,r,()=>{e.box(`#6f4738`,0,2.6,0,4.6,5.2,7,`brickwork`),e.box(x3,0,5.3,0,5.6,.35,8,`concrete`),e.style=1,e.box(`#3a3f45`,0,6.7,0,5.2,2.6,7.6,`shop`),e.style=0,e.box(`#3f4a52`,0,8.2,0,6.6,.4,9,`metal`),e.box(`#c9d2d6`,-2.42,4.3,0,.14,.8,4.2,`metal`),B(e,`STELLWERK 3`,`#1b2430`,`#e9e3d2`,-2.51,4.3,0,4,.66,-Math.PI/2,!1,{kind:`box`,power:.5})})}function l6(e,t,n){let r=n?`#aa7dff`:`#259cd4`;e.box(`#454b55`,0,-.73,0,t,1.4,11,`concrete`);for(let n of[-1,1])e.box(`#6d737a`,0,.42,n*5.3,t,.9,.3,`concrete`);for(let n=-t/2;n<=t/2;n+=32)e.box(`#4a525c`,n,-16.8,0,2.3,32,4,`concrete`),e.box(`#565e68`,n,-2.1,0,2.6,1.4,9.6,`concrete`),e.box(r,n,.15,0,13,.18,.27,`light`);let i=e.p.store?.light?7:16;for(let a of[-1,1]){e.box(r,0,-.2,a*5.55,t,.21,.17,`light`);for(let r=0;r<i;r++){let o=(r+e.random()*.63)*t/i,s=r%2?`#464564`:`#6e849c`;e.moving((e,r)=>{e.position.set(C3(o+r*a*(15+n*6),t),0,a*2.53)},()=>{e.box(s,0,.71,0,4.5,1.38,1.99,`metal`),e.box(`#f4f8ff`,a*2.29,.71,0,.35,.42,1.91,`light`),e.box(`#ff4141`,-a*2.29,.74,0,.35,.39,1.89,`light`)})}}}var u6=[`NACHTPOST`,`DEPOT NORD`,`SIGNALWERK`,`FRACHT 12`,`UHRENHAUS`,`LAGER 7`,`STELLWERK`,`GLEISBAU`,`KAFFEERÖSTER`,`BAHNHOFSBAR`],d6=[`#7a4636`,`#6b4a3e`,`#5f4338`,`#80604c`,`#6d5a50`];function f6(e,t,n,r,i){let a=e.random,o=r*4.2,s=d6[Math.floor(a()*d6.length)],c=-n/2;e.box(`#54504e`,0,-16.7,c,t,32.6,n,`concrete`),e.style=0,e.box(s,0,o/2-.4,c,t-.2,o,n-.2,`brickwork`),e.box(`#8b8177`,0,o-.1,c,t+.5,.7,n+.5,`concrete`),e.box(`#3b4148`,0,4,.75,t*.86,.16,1.6,`metal`),e.box(h1,0,3.88,1.45,t*.84,.07,.1,`light`),e.lamp(h1,0,3.4,4,26,18);let l=u6[i%u6.length],u=Math.min(t*.7,1.1*l.length+1.4);e.box(`#20262e`,0,5.35,.12,u+.24,1.74,.3,`metal`),B(e,l,i%3?`#ffb45c`:`#7fd0ff`,i%3?`#26170d`:`#0f2231`,0,5.35,.29,u,1.5,0,!1,{kind:i%2?`tube`:`box`,power:i%2?2.2:1.1}),e.detail(()=>mu(e,0,o+.25,c,()=>Su(e,t-1,n-1,{rich:+!e.p.store?.light})),150)}function p6(e,t,n){let r=0;for(let{type:i,x:a,z:o,h:s,rot:c}of n){if(s>4||![`straight`,`boost`,`guardrail`,`bridge`,`checkpoint`,`start`,`finish`].includes(i))continue;let n=c%2==0,l=n?13:23.4,u=n?23.4:13;for(let i of[-1,1]){let c=a*12+(n?i*17:0),d=o*12+(n?0:i*17);e.clear(c,d,l,u)&&t.clear(c,d,l,u,-.2)&&(t.take(c,d,l,u),s>2&&e.random()<.55||(e.site(c-(n?i*6.5:0),s*3,d-(n?0:i*6.5),n?-i*Math.PI/2:i>0?Math.PI:0),f6(e,23.4,13,3+Math.floor(e.random()*3),r++)))}}}var m6=`ABFAHRT|ZIEL|GLEIS
00:04|NORDHAFEN|7
00:11|STERNWARTE|3
00:19|ALTE WERFT|12
00:26|GRENZBERG|5`;function h6(e,t,n,r,i){e.site(t,n,r,i),e.box(`#1a1e24`,0,6,0,13.4,6.8,.7,`metal`),B(e,m6,`#ffc46a`,`#f2ead8`,0,6,.38,12.8,6.2,0,!1,{kind:`board`,power:1.2});for(let t of[-1,1])e.box(`#3b4148`,t*4,-15.2,-.1,.5,35.6,.5,`metal`);e.lamp(`#ffb060`,0,2,8,40,24)}var g6=`#d72830`,_6=`#545b65`,v6=`#e9f2f6`,y6=`#7d4c34`,b6=Math.PI/2;function x6(e){e.geometries.has(`tarn`)||(e.geometries.set(`tarn`,new ct(.5,40).rotateX(-b6)),e.geometries.set(`dome`,new ye(.5,20,9,0,Math.PI*2,0,b6)))}function S6(e,t,n,r){let i=e.ground(t,n);i<-6||i>12.4||!e.clear(t,n,r*.5)||e.plant(`fir`,t,i-.12,n,r*1.18,{variants:3})}function C6(e,t,n,r,i,a){let o=e.ground(t,n)+.5;e.site(t,o,n,r),e.box(`#d9cdb4`,0,-4.5,0,14,15.1,11,`plaster`),e.box(`#8d8a82`,0,-5.6,0,14.3,13.4,11.3,`stone`);let s=(i+1)*3;e.box(y6,0,3+1.5*i,0,14.4,i*3,11.4,`planks`);for(let t=0;t<=i;t++){for(let n of[-5,-1.67,1.67,5]){e.box(`#e6dcc6`,n,t*3+1.7,5.73,1.72,2,.16),e.box(`#5c8795`,n,t*3+1.7,5.79,1.44,1.72,.14,`glass`);for(let r of[-1,1])e.box(a,n+r*1.24,t*3+1.7,5.8,.7,1.84,.09,`planks`);e.detail(()=>{if(e.box(`#efe7d6`,n,t*3+1.7,5.88,.055,1.72,.05),e.box(`#efe7d6`,n,t*3+2,5.88,1.44,.055,.05),e.box(`#cfc4ab`,n,t*3+.66,5.9,1.95,.09,.36),t){e.box(`#5a3d2c`,n,t*3+1.02,7.36,2.1,.2,.26,`planks`);for(let r=0;r<5;r++)e.shape(`rock`,r%2?g6:`#d8646a`,n-.8+r*.4,t*3+1.23,7.38,.44,.34,.4,r,0,0);e.shape(`rock`,`#4c6a35`,n,t*3+1.1,7.42,2,.24,.42)}},98)}if(t){e.box(`#5f4130`,0,t*3+.1,6.5,15.28,.16,1.75,`planks`),e.box(`#6f4a33`,0,t*3+1.06,7.26,15.28,.1,.14,`planks`),e.box(`#6f4a33`,0,t*3+.3,7.26,15.28,.08,.1,`planks`);for(let n=-3;n<=3;n++)e.box(`#5a3d2c`,n*2.5,t*3-.1,6.5,.22,.26,1.7,`planks`);e.detail(()=>{for(let n=0;n<38;n++)e.box(n%2?`#7b5238`:`#6a4631`,-7.4+n*.4,t*3+.68,7.26,.19,.7,.05)},90)}}for(let t of[-1,1]){e.shape(`box`,_6,t*4.35,s+1.52,.4,10.1,.2,15.4,0,0,-t*.435,`roof`),e.shape(`box`,`#6b4a35`,t*4.35,s+1.36,.4,9.9,.16,15,0,0,-t*.435,`planks`);for(let n of[-7.2,8])e.shape(`box`,`#7a5439`,t*4.35,s+1.42,n,10.1,.34,.12,0,0,-t*.435,`planks`);e.detail(()=>{for(let n=0;n<6;n++)e.shape(`box`,`#5c3f2d`,t*4.35,s+1.18,-6.4+n*2.75,9.8,.2,.17,0,0,-t*.435)},130)}e.box(`#5a5a58`,0,s+3.55,.4,.5,.16,15.4),e.box(`#c9bfa9`,3.4,s+2.7,-2.4,.96,2.6,1,`stone`),e.box(`#6d6a64`,3.4,s+4.05,-2.4,1.2,.12,1.24);for(let t=0;t<6;t++)e.box(y6,0,s+.22+t*.5,0,11.6-t*2.1,.52,11.4,`planks`);e.box(`#5c8795`,0,s+1.2,5.75,1.1,1.1,.1,`glass`),e.detail(()=>{for(let t=0;t<=i;t++)for(let n of[-1,1])for(let r of[-3.2,0,3.2])e.box(`#e6dcc6`,n*7.23,t*3+1.8,r,.12,1.9,1.66),e.box(`#506785`,n*7.27,t*3+1.8,r,.12,1.62,1.38,`glass`),e.box(`#efe7d6`,n*7.35,t*3+1.8,r,.04,1.62,.05)})}function w6(e){for(let t=0;t<11;t++){let n=-209+t*22;C6(e,n,-262-e.random()*6,.21,t%3?2:1,t%3?`#477d59`:g6),t<4&&C6(e,n,-216+e.random()*6,Math.PI-.24,1,g6)}e.site(-73,-1,-215,-b6),e.box(`#eed8a4`,0,.5,0,9,13.4,22,`concrete`),e.box(`#f2deaf`,0,6.53,7,5.73,22.84,5.73),e.shape(`cone`,`#43665e`,0,24.18,7,8.8,12.8,8.8),e.shape(`disc`,`#ffeec7`,0,14.6,9.98,3.76,.16,3.76,0,b6),e.beam(_6,[0,14.6,10.1],[1.2,15.3,10.1],.17),e.beam(_6,[0,14.6,10.1],[-.35,15.49,10.1],.19),e.box(y6,0,2.54,11.17,2.62,5.32,.42),e.box(`#ecbf57`,0,30.66,7,.19,2.92,.19,`metal`),e.box(`#ecbf57`,0,31.12,7,1.83,.22,.22,`metal`);for(let t of[-1,1])e.shape(`box`,`#734036`,t*2.58,8.44,0,6.2,.47,23.5,0,0,-t*.55),e.box(`#394351`,0,11.53,7+t*2.91,2.27,1.78,.23);for(let t of[-8,-3,2,7])e.box(`#315775`,0,3.78,t,9.22,4.21,1.72,`glass`)}function T6(e){e.site(0,0,0),e.shape(`tarn`,`#16878d`,-10,-4.8,-167,322,1,127,0,0,0,`lake`);for(let[t,[n,r,i,a]]of[[-66,-96,44,34],[-43,-92,69,35],[-18,-90,56,43],[6,-88,34,31],[25,-89,22,28]].entries()){for(let o of[0,Math.PI])e.site(n,i/2-15,r,o),e.shape(t%2?`crag1`:`crag0`,`#8f938c`,0,0,5,a*1.18,i,22,0,0,0,`stone`);e.site(0,0,0),e.shape(`boulder`+t%4,`#878b84`,n,i*.42-15,r,a*.98,i*1.02,30,t*1.3,0,0,`stone`),e.shape(`boulder`+(t+2)%4,`#7f847c`,n,i-17,r,a*1.05,11,30,t*2.1,0,0,`stone`);for(let a of[-10,0,10])e.shape(`boulder`+(t+1)%4,`#858983`,n+a,i*.12-9,r-13,13.6,7+i*.3,13,a+t,0,.12,`stone`);for(let o=0;o<3;o++){let s=(o-1)*a*.3;e.plant(`fir`,n+s,i-13.5,r+3*Math.sin(o*2.4+t),5+e.random()*6,{variants:3})}}for(let[t,n,r,i]of[[-45,-106,59,9.6],[-38,-107,58,3.8],[-26,-105,46,5.9]])e.shape(`box`,`#d9ebf1`,t,-5+r/2,n-2,i,r+.45,4.2,.21,.08,0,`falls`),e.shape(`rock`,`#dcecf0`,t,-4.81,n-5,i*1.8,2.3,9,0,0,0,`falls`);cm(e,[[-43,-5,-114,23,9.6],[-28,-5,-112,17,7.6]],`mist`)}function E6(e){let t=e=>37-19*e-28*e*(1-e);e.site(0,0,-124);for(let n of[0,1]){let r=(n-.5)*246,i=t(n);e.box(`#737982`,r,i/2-9,0,12,i+12,12,`concrete`),e.box(`#5c6873`,r,i-1,0,16,8.32,13.8,`windows`),e.box(g6,r,i+3,0,17.1,1.25,14.21,`metal`)}for(let n of[-1,1]){let r=e=>[(e-.5)*246,t(e),n*3.28];for(let t=0;t<30;t++)e.beam(`#303940`,r(t/30),r((t+1)/30),.11)}for(let n=0;n<12;n++)e.moving((e,r)=>{let i=(n/6+r*.025)%2,a=i<1?i:2-i;e.position.set((a-.5)*246,t(a),i<1?3.28:-3.28),e.rotation.z=.031*Math.sin(r*1.53+n)},()=>{e.box(_6,0,-.82,0,.22,1.82,.25),e.box(g6,0,-3.66,0,4.42,3.43,3.45),e.box(`#145376`,0,-3.04,0,4.56,1.91,3.57,`glass`),e.box(`#423d40`,0,-3.06,0,.12,2,3.6),e.box(v6,0,-4.67,0,.32,.97,3.49),e.box(v6,0,-4.67,0,.99,.31,3.49),e.box(_6,0,-1.8,0,4.57,.23,3.54,`metal`)})}function eb(e){e.site(-28,20,190,2.35),e.shape(`taper`,`#7b8284`,0,-16,0,40,34,40,-2.35,0,0,`stone`),e.shape(`disc`,v6,0,6.4,0,24,11.4,24,0,0,0,`concrete`),e.shape(`disc`,`#174269`,0,9.63,0,24.35,2.15,24.35,0,0,0,`glass`),e.shape(`disc`,_6,0,12.33,0,26,.93,26,0,0,0,`metal`),e.shape(`dome`,v6,0,12.73,0,24.8,24.8,24.8);for(let t=0;t<11;t++){let n=t*.149;e.shape(`box`,`#283a4a`,0,12.73+Math.sin(n)*12.36,Math.cos(n)*12.36,4.8,2.03,.4,0,-n,0,`metal`)}e.shape(`disc`,`#afc4ce`,0,22.8,10.3,3.68,11,3.68,0,.82,0,`metal`),e.shape(`disc`,`#193344`,0,26.59,14.36,3.76,.65,3.76,0,.82,0,`glass`),e.box(`#dcd9c5`,-14,4.25,0,13,7,13,`concrete`),e.box(_6,-14,8.11,0,14,.81,14),e.box(`#2f6476`,-14,5.3,0,13.3,2.4,13.2,`windows`);for(let t=0;t<20;t++){let n=t*Math.PI/10;e.box(_6,Math.sin(n)*12.07,9.6,Math.cos(n)*12.07,.16,2.27,.29,`metal`,n)}}var tb=[[0,1],[-1,1],[-1,0],[0,-1],[1,-1],[1,0]],nb=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)};function rb(e,{pitch:t,foot:n,drums:r,random:i}){let a=r===1,o=[],s=[],c=[],l=([e,t,n],r,i,a)=>{o.push(e,t,n),s.push(r),c.push(i,a)},u=[...e].map(([e,n])=>{let[r,a]=e.split(`,`).map(Number);return{q:r,r:a,top:n,x:(r+a/2)*t,z:a*.866*t,id:i(),tint:.74+.26*i(),slope:[i()-.5,i()-.5],chips:Array.from({length:6},()=>i()**2)}});for(let o of u){let{q:s,r:c,top:u,x:d,z:f,id:p,tint:m,slope:h,chips:g}=o,_=[n],v=m*(Math.max(...tb.map(([t,n])=>(e.get(s+t+`,`+(c+n))??-9)-u))>t*1.2?.22:1);for(let e=1;e<r;e++)_.push(n+(u-n)*Math.min(.97,(e+.7*(i()-.5))/r+.12));_.push(u);let y=_.map(()=>[(i()-.5)*.035*t,(i()-.5)*.035*t,.594+.012*i()]),b=(e,n,r)=>{let i=(e+.5)*Math.PI/3,a=Math.cos(i),o=Math.sin(i),[s,c,l]=y[r],p=n===u;return[d+a*l*t+s,p?n+t*((a*h[0]+o*h[1])*.26-.14*g[e%6]):n,f+o*l*t+c]};for(let i=0;i<6;i++){let o=e.get(s+tb[i][0]+`,`+(c+tb[i][1]))??-1/0;if(o>=u+t*.3)continue;for(let e=0;e<r;e++){if(_[e+1]<o-t*.3)continue;let r=Math.max(_[e],Math.min(o-t*.3,_[e+1])),a=e=>m*(.46+.54*nb(0,t*5,e-Math.max(o,n))),s=b(i,r,e),c=b(i+1,r,e),u=b(i+1,_[e+1],e),d=b(i,_[e+1],e);for(let[e,t]of[[s,0],[d,0],[u,1],[s,0],[u,1],[c,1]])l(e,a(e[1]),t,p)}if(a)continue;let h=[d+y[r-1][0],u+t*.06,f+y[r-1][1]];for(let[e,t]of[[h,.5],[b(i+1,u,r-1),.5],[b(i,u,r-1),.5]])l(e,v,t,p)}if(a)for(let e=1;e<5;e++)for(let t of[b(0,u,0),b(e+1,u,0),b(e,u,0)])l(t,v,.5,p);else for(let n=0;n<6;n++){let i=e.get(s+tb[n][0]+`,`+(c+tb[n][1]))??-1/0;if(i<u+t*.3||i>u+t*9)continue;let a=[d+y[r-1][0],u+t*.06,f+y[r-1][1]];for(let e of[a,b(n+1,u,r-1),b(n,u,r-1)])l(e,v*.8,.5,p)}}return{position:o,shade:s,uv:c}}function ib({position:e,shade:t,uv:n}){let r=new N;r.setAttribute(`position`,new A(e,3)),r.setAttribute(`shade`,new A(t,1)),r.setAttribute(`uv`,new A(n,2)),r.computeBoundingBox();let{min:i,max:a}=r.boundingBox;return r.translate(-(i.x+a.x)/2,-(i.y+a.y)/2,-(i.z+a.z)/2),r.scale(1/(a.x-i.x),1/(a.y-i.y),1/(a.z-i.z)),r.computeVertexNormals(),r.computeBoundingBox(),r}function ab(e,t,n){let r=Ei(e),i=new Map;for(let n=-t;n<=t;n++)for(let a=Math.max(-t,-n-t);a<=Math.min(t,-n+t);a++){let o=n+a/2-.5,s=a*.866+.3,c=Math.hypot(o,s)/(t+.6);c>.86&&r()<.45||i.set(n+`,`+a,17*(1-.78*c**1.5)*(.8+.2*r())+1.5*R(n*.9,e,a*.9))}return ib(rb(i,{pitch:1.9,foot:-1,drums:n,random:r}))}function ob(e,{long:t,deep:n,high:r,drums:i=1}){let a=Ei(e),o=new Map,s=-.5;for(let i=0;i<n;i++)for(let s=-Math.ceil(t/2)-(i>>1);s<=t/2-(i>>1);s++){let c=s+i/2,l=nb(0,t*.2,t/2-Math.abs(c)+1.5*R(i*.7,e,3)),u=(1-i/(n-1))*n-1.5-1.5*R(c*.16,e,1)-.8*R(c*.5,e,2),d=nb(.1,.34,Math.abs(R(c*.11+7,e,5))),f=r*(.9+.12*R(c*.08,e,9)+.03*R(c*.4,e,11))*(.84+.16*d)*(u>.2?1:u>-.8?.66+.14*a():u>-1.8?.3+.2*a():.12*a())*(.1+.9*l)*(.965+.05*a());f>.7&&o.set(s+`,`+i,f)}let c=rb(o,{pitch:1,foot:s,drums:i,random:a}),l=Math.round(t/(i>1?1.3:2.6)),u=(n-1)*.866,d=(n,a)=>{let o=i>1?n:n*2,c=(n/l-.5)*t*1.02,d=nb(0,.16,.5-Math.abs(n/l-.5)),f=r*.34*(.55+.75*Math.max(0,.5+R(c*.22,e,21)))*(.25+.75*d);return[c+.35*R(o*1.7,a,e),Math.max(s,s+f*(1-a/3)**1.4+(a<3?.22*R(o*.9,a*2,4):0)),u-2.4+a*2.1*(.7+.3*d)+.3*R(c,a,8)]};for(let e=0;e<l;e++)for(let t=0;t<3;t++){let n=d(e,t),r=d(e+1,t),i=d(e+1,t+1),a=d(e,t+1);for(let e of[n,a,i,n,i,r])c.position.push(...e),c.shade.push(.62+.3*t/3),c.uv.push(.5,-1)}for(let e=0;e<c.position.length;e+=3){let r=c.position[e]/t;c.position[e+2]-=(r*r*1.6+.1*Math.sin(r*9))*n*.9}return ib(c)}function sb(e,t){if(!t.length)return;let n=new oe,r=new Float32Array(t.length*4);n.setAttribute(`position`,new A([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0],3)),n.setIndex([0,1,2,0,2,3]);for(let[n,[i,a,o]]of t.entries())r.set([i,a,o,e.random()],n*4);n.setAttribute(`seat`,new he(r,4)),n.instanceCount=0;let i=new le({transparent:!0,depthWrite:!1,fog:!1});i.customProgramCacheKey=()=>`embers`,i.onBeforeCompile=e=>{e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
attribute vec4 seat; varying vec3 vSpark;`).replace(`#include <project_vertex>`,`
        float seed = fract(seat.w * 91.7), age = fract(climate.z * (.09 + .10 * seed) + seat.w * 17.), t = climate.z + seat.w * 60.;
        vec3 spot = seat.xyz + vec3(sin(t * .9) + .6 * sin(t * 2.3 + seed * 9.), 0., cos(t * .7) + .6 * cos(t * 1.9 + seed * 7.)) * (.3 + 1.6 * age);
        spot.y += age * (5. + 13. * seed);
        spot.x += 5. * age * age;
        vec4 mvPosition = viewMatrix * vec4(spot, 1.);
        float away = -mvPosition.z, size = (.12 + .16 * seed * seed) * (1. - age * .6);
        // Never thinner than a pixel, but fainter instead.
        float drawn = max(size, away * .0046);
        mvPosition.xy += mat2(.8, .6, -.6, .8) * (position.xy * vec2(1., 1.7)) * drawn;
        vSpark = vec3(position.xy * 2., smoothstep(0., .08, age) * (1. - age) * min(1., size / drawn) * smoothstep(2., 6., away) * (1. - smoothstep(110., 170., away))
          * (.55 + .45 * sin(t * 11. + seed * 40.)) * (1. - .8 * climate.y));
        gl_Position = projectionMatrix * mvPosition;`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>
varying vec3 vSpark;`).replace(`#include <opaque_fragment>`,`
        // The frame holds compressed light, so sparks cover instead of adding up.
        outgoingLight = vec3(3.4, .80, .10) * mix(.45, 1.6, climate.w);
        diffuseColor.a = min(1., 1.6 * max(0., 1. - dot(vSpark.xy, vSpark.xy)) * vSpark.z);
        #include <opaque_fragment>`)};let a=new F(n,i);a.name=`embers`,a.userData.ownsGeo=a.userData.ownsMat=!0,a.frustumCulled=!1;let o={high:1,medium:.6};e.effects.push((e,r,i)=>{n.instanceCount=i?0:Math.round(t.length*(o[r]??0)),a.visible=n.instanceCount>0}),e.group.add(a)}var cb=`#a3a5a6`,Y=`#55535c`,lb=`#2f2d35`,X=`#d98a2b`,ub=`#b4392a`,db=`#c9c2b4`,fb=`#9b928b`,pb=`#6f7a80`,mb=`#46525a`,hb=`#b9bcbc`,gb=`#ffc27a`,_b=`#ff4a2a`,vb=Math.PI/2,Z=(e,t,n,r=.2,i=Y)=>e.beam(i,t,n,r,r,`metal`);function yb(e,t,n,r,i){for(let a of[-.3,.3])e.box(X,t+a,(n+r)/2,i,.07,r-n,.07,`metal`);e.detail(()=>{for(let a=n+.4;a<r;a+=.45)e.box(X,t,a,i,.6,.04,.05,`metal`)},70)}function bb(e,t,n,r,i=1,a=ub){e.shape(`pole`,X,t,n,r,1.7*i,1.1*i,1.7*i,0,0,0,`metal`),e.shape(`dome`,X,t,n+.85*i,r,1.5*i,.7*i,1.5*i,0,0,0,`metal`),e.shape(`pole`,cb,t,n+1.7*i,r,.22*i,1.5*i,.22*i,0,0,0,`metal`),e.detail(()=>{e.shape(`wheel`,a,t,n+2.35*i,r,2.1*i,2.1*i,1.5*i,0,vb,0,`metal`);for(let o of[0,vb])e.box(a,t,n+2.35*i,r,1.8*i,.09,.1,`metal`,o);for(let a of[-1,1])e.box(Y,t+a*.5*i,n+1.45*i,r,.16*i,1.1*i,.3*i,`metal`)},140)}function xb(e,t,n,r,i=0){z(e,cb,[t,-.2,n],[t,r,n],.26),e.box(Y,t,r,n,2.4,.16,.3,`metal`,i);for(let a of[-.8,0,.8])e.box(`#ffe2b0`,t+a*Math.cos(i),r-.22,n-a*Math.sin(i),.6,.26,.42,`light`,i);e.lamp(`#ffcf94`,t,r-1,n,16,24)}function Sb(e,t,n,r,i){bd(e.p,`cooler`,[[.5,-.4],[.445,-.28],[.385,-.12],[.335,.06],[.312,.22],[.318,.36],[.338,.49],[.338,.5],[.322,.5],[.3,.34],[.294,.2]],30),e.shape(`pole`,fb,t,-.2,n,34.5,1.6,34.5,0,0,0,`concrete`),e.shape(`pole`,`#3a4549`,t,.62,n,33.3,.1,33.3,0,0,0,`tinted`),e.shape(`cooler`,`#b6aca3`,t,23.6,n,33,46,33,0,0,0,`concrete`),e.shape(`pole`,`#26242a`,t,40.5,n,19.6,.2,19.6),e.shape(`pole`,`#1d1c21`,t,5,n,27,8.4,27);for(let r=0;r<18;r++){let i=r*Math.PI/9,a=i+Math.PI/18,o=i-Math.PI/18,s=(e,r,i)=>[t+e*Math.cos(r),i,n+e*Math.sin(r)];e.beam(`#a59b92`,s(16.6,i,.4),s(15.9,a,5.4),.5,.6,`concrete`),e.beam(`#a59b92`,s(16.6,i,.4),s(15.9,o,5.4),.5,.6,`concrete`)}for(let r of[.4,2.5,4.6])e.box(_b,t+11.2*Math.cos(r),46.9,n+11.2*Math.sin(r),.5,.7,.5,`light`);let[a,o]=i(t,n);r.push([a,43,o,34,62],[a+4,47,o+2,36,70])}function Cb(e){e.box(fb,-12,1.1,-10,58.5,2.8,20.5,`concrete`),e.box(pb,-12,8.2,-10,58,14.6,20,`container`),e.box(`#5c7078`,-12,6.1,-10,52,7.2,20.5,`office`),e.box(mb,-12,14.4,-10,58.4,2.4,20.4,`container`),e.box(X,-12,13.1,-10,58.5,.28,20.55,`metal`),e.box(Y,-12,15.75,-10,59.1,.36,21.1,`metal`);for(let t=0;t<=11;t++)for(let n of[-1,1])e.box(mb,-38+t*52/11,7.6,-10+n*10.3,.5,11,.42,`metal`);e.box(pb,-12,17,-10,44,2.3,6,`container`),e.box(`#ffcf8c`,-12,17.1,-10,42,.9,6.1,`light`),e.box(Y,-12,18.3,-10,45,.3,7,`metal`);for(let t=0;t<4;t++){let n=-33+t*14;e.shape(`pole`,cb,n,17,-3,1.9,2.4,1.9,0,0,0,`metal`),e.shape(`dome`,cb,n,18.6,-3,2.5,.9,2.5,0,0,0,`metal`)}e.detail(()=>Cd(e,X,-41,17,15.9,.3,{posts:3}),200),e.box(`#8f9594`,17.12,3.6,-7,.3,7,6.2,`container`),e.box(X,17.16,7.3,-7,.4,.4,7,`metal`),e.box(X,20.2,12.2,-7,7,.7,.5,`metal`),e.box(ub,22,11.3,-7,.8,.9,.8,`metal`),e.box(lb,17.3,11.4,-14.2,.5,4.6,10.6,`metal`),B(e,`GEO 07`,`#ffcb69`,`#373946`,17.57,11.4,-14.2,10,4,vb),e.box(lb,-28,14.4,.32,24,2.2,.3,`metal`),B(e,`CALDERA GEOTHERMIE`,`#ffcb69`,`#373946`,-28,14.4,.49,23.4,1.9);for(let t of[-26,-6,12])e.box(lb,t,1.5,.3,1.5,2.7,.2,`metal`),e.box(gb,t,3.2,.5,1.1,.2,.4,`light`),e.lamp(`#ffb765`,t,3.4,2.5,9,15)}function wb(e,t,n){for(let t=0;t<3;t++){let n=27+t*7.5;for(let[t,r]of[[-1.1,-1.1],[1.1,-1.1],[-1.1,1.1],[1.1,1.1]])e.box(Y,n+t,1.4,-9+r,.3,3,.3,`metal`);e.shape(`pole`,hb,n,7.6,-9,3.5,9.6,3.5,0,0,0,`metal`),e.shape(`dome`,hb,n,13.1,-9,3.5,1.5,3.5,0,0,0,`metal`),e.shape(`cone`,hb,n,2.3,-9,3.5,1.6,3.5,0,Math.PI,0,`metal`);for(let t of[4.4,7.4,10.4])e.shape(`pole`,`#8b8e8f`,n,t,-9,3.62,.16,3.62,0,0,0,`metal`);e.shape(`pole`,Y,n,9.1,-9,5.6,.14,5.6,0,0,0,`metal`),e.detail(()=>{for(let t of[9.7,10.2])e.shape(`wheel`,X,n,t,-9,5.7,5.7,.8,0,vb,0,`metal`);for(let t=0;t<10;t++)e.box(X,n+2.68*Math.cos(t*.628),9.7,-9+2.68*Math.sin(t*.628),.06,1.1,.06,`metal`)},170),yb(e,n,.2,9.2,-6.1),xd(e,cb,[[n,13.6,-9],[n,15.6,-9],[n,15.6,-16.5],[17,15.6,-16.5]],1),xd(e,hb,[[n,5.6,-7.4],[n,5.6,3],[n,1.7,3],[n,1.7,9]],1.1),bb(e,n,1.9,8.2,.8)}for(let t of[9,11.4])z(e,hb,[21,1.7,t],[52,1.7,t],1.3),e.detail(()=>{for(let n=23;n<52;n+=4.8)e.shape(`pole`,X,n,1.7,t,1.44,.14,1.44,0,0,vb,`metal`)},170);for(let t=22;t<=52;t+=6)e.box(fb,t,.5,10.2,.8,1.2,4.6,`concrete`);for(let r of[57,64]){e.shape(`pole`,fb,r,3.4,-13,5.6,7.2,5.6,0,0,0,`concrete`),e.shape(`pole`,lb,r,7.03,-13,4.8,.1,4.8),e.shape(`pole`,Y,r,5.9,-13,5.8,.3,5.8,0,0,0,`metal`);let[i,a]=n(r,-13);t.push([i,6.4,a,15,30])}xd(e,hb,[[52,1.7,9],[60.5,1.7,9],[60.5,1.7,-8.4]],1.3);for(let[t,n]of[[20.5,-21],[24.5,-21]]){z(e,cb,[t,0,n],[t,37,n],1.5);for(let r of[28,31.4,34.8])z(e,ub,[t,r,n],[t,r+1.7,n],1.56);e.box(_b,t,37.4,n,.4,.5,.4,`light`)}Z(e,[20.5,20,-21],[24.5,20,-21],.3),Z(e,[20.5,30,-21],[24.5,30,-21],.3)}function Tb(e){e.box(fb,-55,.06,3,21,.3,16,`concrete`);for(let t of[-61,-54,-47]){e.box(`#6b7a74`,t,2.1,0,3.6,3.2,2.6,`metal`),e.box(`#5c6a65`,t,1.9,2,3.2,2.4,1.3,`container`),e.shape(`pole`,`#7b8a84`,t,4.7,-.4,.9,3,.9,0,0,vb,`metal`);for(let n of[-1,0,1])e.shape(`pole`,`#7c4b38`,t+n,4.3,.5,.28,1.5,.28,0,0,0,`glass`),e.detail(()=>{for(let r=0;r<4;r++)e.shape(`pole`,`#8d5a45`,t+n,3.9+r*.32,.5,.46,.07,.46)},90),Z(e,[t+n,5.05,.5],[t+n,9.6,7],.05,lb)}for(let t of[-64.5,-43.5])for(let n of[-.6,.6])Z(e,[t+n,0,7+n],[t,10.6,7],.26,cb);for(let t of[9.7,10.5])e.box(cb,-54,t,7,21.4,.22,.3,`metal`);e.detail(()=>{for(let t=0;t<12;t++)Z(e,[-64.5+t*1.75,9.7+t%2*.8,7],[-62.75+t*1.75,10.5-t%2*.8,7],.1,cb);for(let t of[-5,11])for(let n=-65.5;n<=-44.5;n+=3)e.box(cb,n,1.1,t,.09,2.2,.09,`metal`);for(let t of[.5,1.2,2.1])for(let n of[-5,11])e.box(cb,-55,t,n,21,.04,.04,`metal`)},170),e.detail(()=>e.box(`#f0c63f`,-55,1.5,11.06,.9,.8,.05),120)}function Eb(e){for(let[t,n,r]of[[45,-23,11],[58,-27,9]]){e.shape(`pole`,db,t,3.6,n,r,7.4,r,0,0,0,`metal`),e.shape(`dome`,db,t,8,n,r*1.02,1.5,r*1.02,0,0,0,`metal`);for(let i of[2,4.4,7.2])e.shape(`pole`,`#a59f93`,t,i,n,r*1.012,.14,r*1.012,0,0,0,`metal`);yb(e,t,0,7.6,n+r/2+.12)}e.box(`#a8532f`,3,1.5,9.5,12.2,2.7,2.6,`container`),e.box(`#3f6d72`,3.4,4.25,9.5,12.2,2.7,2.6,`container`),e.box(`#ffdba0`,3.4,4.5,10.84,7.4,1.1,.06,`light`);for(let t=0;t<6;t++)e.box(lb,.3+t*1.25,4.5,10.88,.1,1.2,.06);e.detail(()=>{for(let[t,n]of[[-14,5],[-13,5.6],[-13.2,4.4],[16.4,8],[17.3,8.4]])wd(e,t<0?`#3d6f7a`:ub,t,n);for(let t=0;t<9;t++)z(e,t%2?cb:`#8d6b52`,[-34,.3+.42*Math.floor(t/4),5+t%4*.5],[-22,.3+.42*Math.floor(t/4),5+t%4*.5],.4);Td(e,-17,6,1.4),Td(e,-18.7,6.4,1.1,0,.7),Td(e,13.6,9.4,1.3)},130);for(let[t,n]of[[-39,10],[-8,12],[21,13],[54,3]])xb(e,t,n,11)}function e8(e,t){let n=-324,r=(e,t)=>[n+t,30-e];e.site(n,0,30,vb),e.shape(`mound`,`#ffffff`,0,-9.05,-13,176,18,92),e.box(`#6f6a69`,0,-.12,-9,134,.34,46,`concrete`);for(let[n,i]of[[-46,-34],[-8,-40],[30,-36]])Sb(e,n,i,t,r);Cb(e),wb(e,t,r),e.detail(()=>{Tb(e),Eb(e)},235)}function t8(e,t,n,r,i,a,o,{loops:s=!0}={}){e.site(t,n,r,i);let c=Math.round(a/36);for(let[t,n]of[-1.3,1.3].entries()){let r=[[n,1.95,-a/2]];for(let e=0;e<c&&s;e++){let i=-a/2+(e+.5)*a/c+(t-.5)*3.2,o=6.15+t*1.3;r.push([n,1.95,i-2.7],[n,o,i-2.7],[n,o,i+2.7],[n,1.95,i+2.7])}r.push([n,1.95,a/2]),xd(e,hb,r,1.75),e.detail(()=>{for(let t=3;t<a;t+=6)e.shape(`pole`,`#8c8f90`,n,1.95,t-a/2,1.83,.12,1.83,0,vb,0,`metal`)},170);for(let t of[-1,1])e.shape(`pole`,X,n,1.95,t*a/2,2.4,.3,2.4,0,vb,0,`metal`)}let l=Math.cos(i),u=Math.sin(i);for(let i=0;i<=a;i+=12){let s=i-a/2,c=t+s*u,d=r+s*l;if(e.clear(c,d,6)){let t=Math.min(e.ground(c-2,d-2),e.ground(c+2,d+2),e.ground(c,d))-1-n;e.box(Y,0,.86,s,5.2,.34,.7,`metal`);for(let n of[-1,1])e.beam(Y,[n*2.1,.8,s],[n*2.7,Math.max(t,-9),s],.42,.42,`metal`),t<-9&&e.beam(Y,[n*2.7,-8.8,s],[n*3.3,t,s],.5,.5,`metal`),e.box(fb,n*(t<-9?3.3:2.7),t+.5,s,1.5,2.2,1.5,`concrete`),e.box(cb,n*1.3,1.1,s,1.5,.3,.9,`metal`);Z(e,[-2.3,-1.6,s],[2.6,Math.max(t,-7.5),s],.2),Z(e,[2.3,-1.6,s],[-2.6,Math.max(t,-7.5),s],.2),e.box(Y,0,-1.5,s,4.8,.26,.3,`metal`)}if(!(i%36!=0||!i||i>=a)){for(let t of[-1.3,1.3])bb(e,t,2.5,s+t*.8,.8);e.clear(c,d,10)&&o.push([c,n+3.4,d,7,13])}}}function n8(e,t,n,r){let i=Math.max(0,...[-7,7].flatMap(r=>[-7,7].map(i=>e.ground(t+r,n+i))))+.25;e.site(t,i,n,r),e.shape(`mound`,`#ffffff`,0,-10.05,-2,31,20,34),e.box(`#6f6a69`,0,-.06,0,21,.3,20,`concrete`);let a=5.4;for(let t of[-1,1]){for(let n of[-1,1])e.box(X,t*4.1,a/2,n*4.1,.55,a,.55,`metal`);e.box(X,0,5.1000000000000005,t*4.1,8.8,.6,.5,`metal`),e.box(X,t*4.1,5.1000000000000005,0,.5,.6,8.8,`metal`),Z(e,[-4.1,.2,t*4.1],[4.1,4.9,t*4.1],.26),Z(e,[4.1,.2,t*4.1],[-4.1,4.9,t*4.1],.26),Z(e,[t*4.1,.2,-4.1],[t*4.1,4.9,4.1],.26)}e.box(Y,0,5.5200000000000005,0,9.6,.24,9.6,`metal`),e.box(`#26252b`,0,2.2,0,2.6,4.4,2.6,`metal`),e.detail(()=>{for(let t of[-1,1])Cd(e,X,-4.7,4.7,5.640000000000001,t*4.7,{posts:1.9});for(let t of[-1,1])for(let n of[.55,1.05])e.box(X,t*4.7,5.640000000000001+n,0,.06,.06,9.4,`metal`)},170);let o=(e,t,n)=>{let r=3-2.1*n/7;return[e*r,5.6000000000000005+30*n/7,t*r]};for(let t of[-1,1])for(let n of[-1,1])Z(e,o(t,n,0),o(t,n,7),.4,X);for(let t=0;t<7;t++)for(let n of[-1,1]){Z(e,o(-1,n,t+1),o(1,n,t+1),.22,X),Z(e,o(n,-1,t+1),o(n,1,t+1),.22,X);let r=(t+(n>0))%2?1:-1;Z(e,o(-r,n,t),o(r,n,t+1),.17,X),Z(e,o(n,r,t),o(n,-r,t+1),.17,X),t<3&&(Z(e,o(r,n,t),o(-r,n,t+1),.17,X),Z(e,o(n,-r,t),o(n,r,t+1),.17,X))}e.box(Y,0,35.9,0,3,.7,3,`metal`);for(let t of[-.5,.5])e.shape(`wheel`,lb,t,36.9,0,1.7,1.7,1.2,vb,0,0,`metal`);e.box(_b,0,38.3,0,.5,.8,.5,`light`),Z(e,[0,36.3,0],[0,38,0],.16),e.box(Y,0,24.799999999999997,1.1,5,.2,3.4,`metal`),e.box(ub,0,18,0,1.4,2.2,.9,`metal`);for(let t of[-.3,.3])Z(e,[t,19,0],[t,35.4,0],.06,lb);z(e,cb,[0,0,0],[0,16.8,0],.34);for(let t=1;t<7;t+=2)for(let n of[-1,1])e.box(`#ffe0a8`,o(n,1,t)[0],o(n,1,t)[1],o(n,1,t)[2]+.25,.5,.26,.2,`light`);e.lamp(`#ffc88a`,0,8.4,0,24,26),e.box(`#c9cbc6`,-3.2,6.9,-3.1,2.8,2.6,2.8,`container`),e.box(`#ffd694`,-1.77,7.1000000000000005,-3.1,.06,1.1,1.8,`light`),e.box(Y,-3.2,8.3,-3.1,3.2,.16,3.2,`metal`);for(let t of[-.6,.6])e.beam(X,[-4.8,a,3.2+t],[-9.6,.1,3.2+t],.14,.34,`metal`);e.detail(()=>{for(let t=0;t<12;t++)e.box(Y,-5-t*.4,5.1000000000000005-t*.43,3.2,.34,.06,1.2,`metal`)},120),e.shape(`box`,cb,0,2.85,7.7,1.9,.2,8,0,.74,0,`metal`);for(let t=0;t<9;t++)z(e,t%3?`#8d8f90`:`#7c5a45`,[-2.9+t*.42,1,11.6],[-2.9+t*.42,1,13.4],.3);for(let[t,n]of[`#5d6d6a`,`#6a6460`,`#5d6d6a`].entries())e.box(n,8,1.35,-5.6+t*5,2.6,2.4,4.6,`container`),e.box(Y,8,2.62,-5.6+t*5,2.8,.12,4.8,`metal`);e.detail(()=>{for(let t of[6.7,9.3])for(let n=0;n<8;n++)e.box(X,t,3.15,-7.8+n*2,.06,1,.06,`metal`);for(let t of[6.7,9.3])e.box(X,t,3.65,-.8,.07,.07,14.2,`metal`)},120),e.box(`#b5622c`,-8.2,1.5,-6,3,2.7,6,`container`);for(let t of[-1,1])z(e,lb,[-8.2,2.7,-6+t*1.6],[-8.2,5,-6+t*1.6],.34);xd(e,cb,[[8,2.2,-8.4],[8,2.2,-9.4],[1.6,2.2,-9.4],[1.6,13.4,-9.4],[1.6,13.4,-3.4]],.42)}var r8=Math.PI/2,i8={long:30,deep:4,high:10};function a8(e){let{p:t}=e,n=(e,n)=>{t.geometries.has(e)||t.geometries.set(e,n())};Sd(t),function(e){gd(e,`elbow`,yd),bd(e,`dome`,[[.5,-.5],[.47,-.2],[.38,.1],[.22,.36],[0,.5]],18)}(t);let r=t.store?.light;n(`stand`,()=>ab(11,3,2)),n(`stand-lean`,()=>ab(11,r?2:3,1)),n(`cliff`,()=>ob(23,{...i8,drums:2})),n(`cliff-lean`,()=>ob(23,r?{long:18,deep:3,high:6}:i8));let i=fm(t,`canyon`,`basalt`,{tone:!0,jointed:!0});e.skin([`stand`,`cliff`],i),e.skin([`stand-lean`,`cliff-lean`],i,{shadow:!1}),e.skin([`mound`,`boulder2-lean`],fm(t,`canyon`,`basalt`))}var o8=(e,t,n,r,i)=>Math.min(...[-r/2,0,r/2].flatMap(r=>[-i/2,0,i/2].map(i=>e.ground(t+r,n+i))))-1;function s8(e,t,n,r,i){for(let a=0;a<i;a++){let i=e.random()*6.28,a=r*(.6+.7*e.random()),o=.5+1.6*e.random()**2,s=t+Math.cos(i)*a,c=n+Math.sin(i)*a;e.clear(s,c,o*3)&&(e.site(s,e.ground(s,c),c,i*3),e.detail(()=>e.shape(`boulder2-lean`,`#ffffff`,0,o*.2,0,o*1.5,o,o*1.2),o>1.2?170:90))}}function c8(e,t,n,r){let i=7+e.random()*8,a=e.random()*6.28;if(!e.clear(t,n,i*1.42))return;let o=o8(e,t,n,i,i),s=e.ground(t,n)-o+3+r*(.6+e.random()*.5);e.site(t,o,n,a);let c=t=>()=>e.shape(t,`#ffffff`,0,s/2,0,i,s,i);e.graded(100,c(`stand`),c(`stand-lean`)),s8(e,t,n,i*.8,5)}function l8(e,t,n,r,i,a,o,s){let c=Math.abs(Math.cos(o)),l=Math.abs(Math.sin(o));if(!e.clear(t,n,r*c+a*l,r*l+a*c))return!1;e.site(t,s,n,o);let u=t=>()=>e.shape(t,`#ffffff`,0,i/2,0,r,i,a);return Math.hypot(t,n)>390?u(`cliff-lean`)():e.graded(130,u(`cliff`),u(`cliff-lean`)),!0}function u8(e){for(let t=0;t<13;t++){let n=t*.483+.2,r=455+90*e.random(),i=170+e.random()*110,a=46+50*e.random();l8(e,r*Math.sin(n),r*Math.cos(n),i,a,i*.34,n+Math.PI+.5*(e.random()-.5),-20)}let t=[];for(let n=0;n<260&&t.length<15;n++){let n=e.roads[Math.floor(e.random()*e.roads.length)],r=Math.floor(e.random()*4),i=r*r8,a=38+26*e.random(),o=a*.36,s=17+22*e.random()+o/2,c=(n.minX+n.maxX)/2-Math.sin(i)*(s+(n.maxX-n.minX)/2),l=(n.minZ+n.maxZ)/2-Math.cos(i)*(s+(n.maxZ-n.minZ)/2);if(c<-200&&l<150&&l>-140||t.some(([e,t])=>Math.hypot(c-e,l-t)<72))continue;let u=o8(e,c,l,r%2?o:a,r%2?a:o);l8(e,c,l,a,Math.max(13,n.minY-u+5+9*e.random()),o,i,u)&&t.push([c,l])}for(let n=0;n<62;n++){let n=e.random()*657-330,r=e.random()*605-304;n<-202&&r<142&&r>-135||t.some(([e,t])=>Math.hypot(n-e,r-t)<30)||c8(e,n,r,5+e.random()*17)}for(let[t,n,r]of[[-282,-157,15],[-239,-180,10],[-222,111,9],[-134,7,22],[-127,81,20],[87,80,13],[206,-74,22]])c8(e,t,n,r)}var d8=`#f1f1ec`,f8=`#ccd1d3`,p8=`#1d2327`,m8=`#d3d7d9`,h8=`#17191b`,g8=`#1b2f3a`,_8=[[-23,.14,.16,1.32],[-20.6,.72,.78,1.08],[-17,1.42,1.5,.74,.8],[-13,2.1,2.14,.34,1.9],[-9.4,2.47,2.48,.06,1.9],[-5,2.55,2.55,0],[13.2,2.55,2.55,0],[15.6,2.47,2.48,-.05],[17.4,2.22,2.2,-.2],[18.8,1.83,1.78,-.4],[20,1.3,1.26,-.6],[20.9,.72,.7,-.76],[21.3,.1,.1,-.84]];function v8(e,t,n=0){let r=1;for(;r<_8.length-1&&_8[r][0]<e;)r++;let i=_8[r-1],a=_8[r],o=Math.min(1,Math.max(0,(e-i[0])/(a[0]-i[0]))),s=e=>i[e]+(a[e]-i[e])*o;return[Math.cos(t)*(s(1)+n),s(3)+Math.sin(t)*(s(2)+n),e]}function y8(e,t,n,r,i=.045){for(let a=1;a<r.length;a++)e.face([v8(r[a],t,i),v8(r[a-1],t,i),v8(r[a-1],n,i),v8(r[a],n,i)])}function b8(e,t){let n=_8.map(([e,n,r,i,a=0])=>Array.from({length:t},(o,s)=>{let c=-s/t*2*Math.PI+Math.PI/2;return[n*Math.cos(c),i+r*Math.sin(c),e-a*Math.sin(c)]}));for(let r=1;r<n.length;r++)for(let i=0;i<t;i++){let a=(i+1)%t,o=Math.sin(-(i+.5)/t*2*Math.PI+Math.PI/2)<-.62;r<5?e.skin(`#ffffff`,`matte`,!0):e.skin(o?f8:d8),e.skinOver([[n[r-1][i],n[r-1][a]],[n[r][i],n[r][a]]],{closed:!1})}}function x8(e,t,n=6){let r=t.map(([e,t,r,i,a])=>n===6?[[e,t,r-i],[e,t-a*.35,r-i*.55],[e,t-a*.42,r-i*.16],[e,t,r],[e,t+a*.5,r-i*.18],[e,t+a*.5,r-i*.5]]:[[e,t,r-i],[e,t-a*.4,r-i*.3],[e,t,r],[e,t+a*.5,r-i*.3]]);return e.skinOver(r,{crease:.35})}function S8(e,t){e.at([6.3,-2.4,1.6],[0,Math.PI/2,0],()=>{e.skin(`#ffffff`,`matte`,!0).lathe(0,0,0,[[.98,-1.9],[1.26,-.9],[1.44,.5],[1.45,1.6],[1.34,2.3]],t),e.skin(m8,`metal`).lathe(0,0,0,[[1.34,2.3],[1.25,2.52],[1.14,2.42]],t),e.skin(f8,`metal`).lathe(0,0,0,[[1.14,2.42],[1.08,1.7]],t),e.skin(p8,`metal`).lathe(0,0,0,[[1.08,1.7],[.3,1.72]],t),e.skin(f8,`metal`);for(let t=0;t<12;t++){let n=t*Math.PI/6,r=(e,t,r)=>[Math.sin(n+t)*e,r,Math.cos(n+t)*e];e.face([r(.3,0,1.76),r(1.06,.02,1.84),r(1.06,.22,1.76),r(.3,.3,1.74)])}e.skin(d8).lathe(0,0,0,[[.32,1.74],[.2,2.05],[0,2.22]],8),e.skin(p8,`metal`).lathe(0,0,0,[[0,-2.9],[.36,-2.3],[.62,-1.9],[.98,-1.9]],10)}),e.skin(f8,`matte`).skinOver([[-1.3,.3,3.2,-2.6],[-.75,.34,3.9,-3.2]].map(([e,t,n,r])=>[[6.3,e,n],[6.3-t/2,e,n-1],[6.3-t/2,e,r+1],[6.3,e,r],[6.3+t/2,e,r+1],[6.3+t/2,e,n-1]].reverse()),{caps:!1})}var C8=(e,t,n,r,i,a,o=9)=>e.at([t,n,r],[0,0,Math.PI/2],()=>{e.skin(h8).lathe(0,0,0,[[i,-a/2],[i,a/2]],o),e.skin(m8,`metal`);for(let t of[-1,1])e.face(Array.from({length:6},(e,n)=>[Math.sin(t*n*1.047)*i*.55,t*(a/2+.01),Math.cos(t*n*1.047)*i*.55]))});function w8(e,t,n,r,i,a,o=.5){let s=(e,n)=>[[-t/2,e,i],[t/2,e,i],[t/2,e,n],[-t/2,e,n]],c=n+r*.46,l=n+r*.92;e.skin(`#ffffff`,`matte`,!0).skinOver([s(n,a),s(c,a-.06)],{caps:!1}),e.skin(g8,`tinted`).skinOver([s(c,a-.06),s(l,a-o)],{caps:!1}),e.skin(`#ffffff`,`matte`,!0).skinOver([s(l,a-o),s(n+r,a-o-.1)]);for(let n of[-t/2,t/2])e.box(n,(c+l)/2,i+(a-i)*.38,.05,l-c,.14);e.skin(d8,`light`).box(-t*.36,n+.24,a,.3,.18,.08).box(t*.36,n+.24,a,.3,.18,.08)}var T8={jet:function(e){b8(e,20),e.skin(f8,`matte`).box(0,-2.25,1.2,3.9,1.3,11.5,.5),e.both(t=>{e.skin(d8,`metal`),x8(e,[[1.2,-1.5,6.4,10.2,1.35],[6.6,-1.08,2.7,5.9,.74],[18.4,.02,-4.3,2,.24]]),e.skin(`#ffffff`,`matte`,!0),x8(e,[[18.4,.02,-4.3,2,.24],[19.3,.55,-5,1.7,.18],[19.8,2.7,-6.7,.8,.09]]),e.skin(f8,`metal`);for(let[t,n]of[[4.4,-4.2],[8.8,-4],[13.2,-5]])e.tube([[t,-1.25,n+2.2],[t,-1.45,n+.5],[t,-1.05,n-1.4]],[.05,.2,.03],5);S8(e,14),e.skin(d8,`matte`),x8(e,[[.7,1.2,-15.2,4.2,.42],[7.6,1.65,-19.4,1.7,.16]]),e.skin(`#26333b`,`office`);for(let t=-9.6;t<14.2;t+=.92)Math.abs(t-2.3)>.5&&y8(e,.16,.34,[t,t+.4]);e.skin(`#d7d9d5`,`matte`);for(let t of[-11.2,14.3])y8(e,-.36,.42,[t,t+.95],.03);e.skin(`#ffffff`,`matte`,!0),y8(e,-.17,-.02,[-13,-9.4,-5,13.2,15.6,17.4]),e.skin(g8,`tinted`),y8(e,.44,.8,[17.2,17.75]),y8(e,.42,.84,[17.85,18.55]),y8(e,.56,1.5,[18.75,19.5]),e.at([.26,6.2,-17.6],[0,0,0],()=>{e.skin(d8).face(Array.from({length:14},(e,t)=>[.02,Math.cos(t/7*Math.PI)*1.25,Math.sin(t/7*Math.PI)*-1.25]).reverse()),e.skin(`#ffffff`,`matte`,!0).face(Array.from({length:14},(e,t)=>[.05,.25+Math.cos(t/7*Math.PI)*.98,.42+Math.sin(t/7*Math.PI)*-.98]).reverse())}),e.skin(t>0?`#3dff8a`:`#ff4030`,`light`).box(19.3,.6,-4.95,.3,.16,.3)}),e.skin(`#ffffff`,`matte`,!0),e.at([0,1.6,0],[0,0,Math.PI/2],()=>x8(e,[[0,0,-11.6,8.6,.62],[1.7,0,-14.6,5.6,.56],[8.3,0,-19.6,2.9,.3]])),e.skin(d8).box(0,2.72,-3,.12,.5,.9).box(0,-3,6.2,.1,.5,.8),e.skin(`#ff3b30`,`light`).box(0,2.66,1,.22,.24,.36),e.skin(d8,`light`).box(0,1.32,-23.1,.16,.16,.16)},"jet-far":function(e){b8(e,8),e.both(()=>{e.skin(d8,`metal`),x8(e,[[1.2,-1.4,6.4,10.2,1.2],[6.6,-1.05,2.7,5.9,.7],[18.4,.02,-4.3,2,.24]],4),e.skin(`#ffffff`,`matte`,!0),x8(e,[[18.4,.02,-4.3,2,.24],[19.8,2.7,-6.7,.8,.09]],4),e.at([6.3,-2.4,1.6],[0,Math.PI/2,0],()=>e.lathe(0,0,0,[[.7,-2.4],[1.44,.5],[1.34,2.4]],8)),e.skin(d8,`matte`),x8(e,[[.7,1.2,-15.2,4.2,.42],[7.6,1.65,-19.4,1.7,.16]],4),e.skin(`#26333b`,`office`),y8(e,.16,.34,[-9.4,-5,13.2,14.4],.09),e.skin(g8,`tinted`),y8(e,.4,1.2,[17.5,18.8,19.5],.09)}),e.skin(`#ffffff`,`matte`,!0),e.at([0,1.6,0],[0,0,Math.PI/2],()=>x8(e,[[0,0,-11.6,8.6,.62],[8.3,0,-19.6,2.9,.3]],4))},gear:function(e){e.skin(m8,`metal`).tube([[0,-2.2,14.6],[0,-4.1,14.9]],.11,6);for(let t of[-.32,.32])C8(e,t,-4.17,14.9,.43,.26);e.both(()=>{e.skin(m8,`metal`).tube([[3.6,-1.6,-1.2],[3.6,-4,-1.2]],.16,6).bar([3.6,-2.8,-1.2],[2,-2.2,-1.2],.13),e.skin(d8).box(3.95,-2.55,-1.2,.06,1.5,1.2);for(let t of[3.22,3.98])for(let n of[-1.75,-.65])C8(e,t,-4.05,n,.55,.36)}),e.skin(`#e5a52c`).box(0,-4.5,15.5,1.3,.2,.24).box(0,-4.5,14.3,1.3,.2,.24),e.skin(`#e8562a`);for(let[t,n]of[[19.6,-6],[-19.6,-6],[6.3,5.6],[-6.3,5.6],[0,-22]])e.lathe(t,-4.6,n,[[.26,0],[.26,.05],[.16,.06],[.04,.72]],6)},fueller:function(e){e.skin(p8,`metal`).box(0,.82,-.6,1.6,.3,9.4),w8(e,2.4,.7,2.1,2.9,5),e.skin(d8,`metal`).at([0,2.05,-1.2],[0,Math.PI/2,0],()=>e.lathe(0,0,0,[[.2,-3.9],[1.14,-3.6],[1.2,0],[1.14,3.6],[.2,3.9]],12)),e.skin(`#ffffff`,`matte`,!0).box(0,1.42,-1.2,2.5,.34,7.6,.06).box(0,3.2,-1.2,.6,.12,6),e.skin(`#d9a021`).box(-1.22,.72,-1.4,.16,.7,2.4,.04).box(1.22,.72,-1.4,.16,.7,2.4,.04),e.skin(`#ffb52e`,`light`).box(0,2.96,3.6,.7,.14,.24);for(let t of[3.8,-2.9,-4.2])for(let n of[-1.04,1.04])C8(e,n,.5,t,.5,.36,9)},baggage:function(e){e.skin(`#ffffff`,`matte`,!0).box(0,.72,0,1.5,.7,2.9,.12).box(0,1.2,-.9,1.4,.5,.5,.08),e.skin(p8).box(0,1.35,.3,.5,.06,.5).box(0,1.2,-.3,1,.14,.6,.04),e.skin(d8).box(0,2.02,-.3,1.4,.07,1.7,.03);for(let t of[-.62,.62])for(let n of[-1.05,.45])e.bar([t,1,n],[t,2,n],.05);for(let t of[-.7,.7])for(let n of[-.95,.95])C8(e,t,.36,n,.36,.24,8);let t=[`#7d3b34`,`#2d4a63`,`#46505a`,`#a27a3c`,`#3c5b4c`,`#1f2429`];for(let n=0;n<4;n++){let r=-3.6-n*3.1;e.skin(f8,`metal`).box(0,.58,r,1.6,.1,2.5).box(0,.5,r+1.55,.07,.07,.7),e.skin(`#ffffff`,`matte`,!0).box(0,2.05,r,1.7,.08,2.6,.03).box(0,1.3,r-1.25,1.6,1.45,.05);for(let t of[-.8,.8])e.bar([t,.6,r+1.22],[t,2,r+1.22],.05);for(let i=0;i<5;i++)e.skin(t[(n*3+i)%6]).box((i%2-.5)*.72,.92+Math.floor(i/4)*.5,r-.8+(i>>1)*.72,.66,.55+i%3*.1,.6);for(let t of[-.72,.72])C8(e,t,.3,r,.3,.2,7)}},shuttlebus:function(e){let t=2.9;e.skin(`#ffffff`,`matte`,!0).box(0,.82,0,t,.9,13,.12),e.skin(g8,`tinted`).box(0,1.94,0,2.82,1.4,12.9,.1),e.skin(d8).box(0,2.82,0,t,.4,13,.16).box(0,3.06,-1,1.9,.24,5,.08);for(let n=-5.3;n<=5.4;n+=2.65)for(let r of[-1,1])e.box(r*t/2,1.94,n,.05,1.4,.16);e.skin(`#cfd9d6`,`neon`);for(let n of[-1,1])e.box(n*(t/2-.02),2.46,0,.05,.12,11.6);e.skin(`#ffb52e`,`neon`).box(0,2.52,6.48,1.5,.26,.06),e.skin(d8,`light`).box(-1.05,.78,6.5,.34,.2,.06).box(1.05,.78,6.5,.34,.2,.06),e.skin(`#ff3524`,`light`).box(-1.15,.92,-6.5,.2,.4,.05).box(1.15,.92,-6.5,.2,.4,.05);for(let t of[-3.9,4.1])for(let n of[-1.24,1.24])C8(e,n,.48,t,.48,.3,10)},stairs:function(e){w8(e,2.2,.6,1.7,2.1,3.9),e.skin(p8,`metal`).box(0,.7,-.4,1.7,.26,7.4),e.skin(f8,`metal`);for(let t=0;t<11;t++)e.box(0,.95+t*.3,2-t*.5,1.7,.08,.5);e.box(0,4,-4.2,2.1,.1,1.9);for(let t of[-.95,.95])e.skin(`#ffffff`,`matte`,!0).skinOver([[[t,.7,2.3],[t,3.95,-3.3],[t,3.95,-5.1]],[[t,2,2.3],[t,5.1,-3.3],[t,5.1,-5.1]]].map(e=>t>0?e:[...e].reverse()),{closed:!1}),e.skinOver([[[t*.97,.7,2.3],[t*.97,3.95,-3.3],[t*.97,3.95,-5.1]],[[t*.97,2,2.3],[t*.97,5.1,-3.3],[t*.97,5.1,-5.1]]].map(e=>t<0?e:[...e].reverse()),{closed:!1}),e.skin(m8,`metal`).bar([t,.9,-3.2],[t,3.9,-3.6],.12);for(let t of[2.7,-2.9])for(let n of[-.95,.95])C8(e,n,.42,t,.42,.3,9)},pushback:function(e){e.skin(`#ffffff`,`matte`,!0).box(0,.82,0,2.7,.8,6.6,.16).box(0,1.34,-1.9,2.4,.3,2.4,.1),e.skin(p8).box(0,1.52,-1.9,1.5,.06,1.7),w8(e,1.9,1.2,1.35,.7,2.6,.3),e.skin(`#d9a021`).box(0,.7,3.34,2.7,.4,.1).box(0,.7,-3.34,2.7,.4,.1),e.skin(`#ffb52e`,`light`).box(0,2.66,1.4,.26,.2,.26);for(let t of[-2.1,2.1])for(let n of[-1.2,1.2])C8(e,n,.58,t,.58,.42,10)}},Q=`#f4f1e8`,E8=`#17304a`,ex=`#ffb943`,tx=`#d9a62c`,nx=Math.PI/2,rx=`#d64a30`,ix=`#1b7f8b`,ax=[rx,ix,`#27406e`],ox=(e,t,n,r,i,a)=>e.levels(140,()=>e.shape(`jet`,t,n,r,i,1,1,1,a),()=>e.shape(`jet-far`,t,n,r,i,1,1,1,a)),sx=(e,t,n,r,i,a,o=tx,s=0)=>e.box(o,t,n+.02,r,i,.06,a,`matte`,s);function cx(e,t,n,r,i,a){e.site(t,n,r,i);for(let t=0;t<a;t++){let n=(t-(a-1)/2)*K;e.levels(90,()=>e.shape(`hall`,Q,n,0,0),()=>e.shape(`hall-far`,Q,n,0,0)),t%2&&e.lamp(`#ffdca6`,n,3.4,20,9,18)}for(let t of[-1,1])e.shape(t>0?`gable-a`:`gable-b`,Q,t*a*K/2,0,0);e.box(E8,0,20.4,23.8,33,4.6,.4,`metal`);for(let t=-3;t<=3;t++)e.beam(`#8c969b`,[t*4.8,17.6,21.4],[t*4.8,21.4,23.5],.22,.22,`metal`);B(e,`SKYPORT`,`#ffffff`,E8,0,20.4,24.05,32,4.1,0,!0)}function lx(e,t,{bridged:n=!0}={}){let r=ax[t%3];n&&e.shape(`bridge`,Q,0,0,0),ox(e,r,0,4.6,25.2,Math.PI),e.detail(()=>e.shape(`gear`,Q,0,4.6,25.2,1,1,1,Math.PI),200),sx(e,0,0,27,.26,44),sx(e,0,0,9.4,3,.3);for(let t of[-1,1])for(let n=0;n<5;n++)sx(e,t*22.6,0,8+n*9,.2,6,`#e9e6dc`);e.detail(()=>{e.shape(`fueller`,`#e8e4d8`,12.6,0,26,1,1,1,.15),e.shape(`baggage`,r,-9,0,38,1,1,1,t),e.shape(`stairs`,t%2?Q:`#e0b13a`,-4.4,0,37.4,1,1,1,-nx),e.shape(`pushback`,`#e0b13a`,8.6,0,9,1,1,1,2.6)})}function ux(e,t,n,r,i,a){e.site(t,n,r,i);for(let t=0;t<a;t++){let n=(t-(a-1)/2)*K;e.levels(110,()=>e.shape(`concourse`,Q,n,0,0),()=>e.shape(`concourse-far`,Q,n,0,0))}}function dx(e,t,n,r,i,a=26){e.site(t,n,r,i),e.shape(`mast`,Q,0,0,0),e.lamp(`#fff0d2`,0,9,8,24,a)}function fx(e,t,n,r,i){H(e,t,n,27,27,i,0,{wall:`#bdb8aa`,floor:`#c9c3b4`,rubble:.55,seen:135}),e.site(t,i,n),e.box(`#6d7a84`,0,3.6,-1,19,7.2,15,`office`),e.box(Q,0,7.4,-1,20,.5,16,`concrete`),e.box(`#ffdca6`,0,3.2,6.64,6,.14,.1,`light`),e.box(Q,0,3.5,7.6,8,.3,2.6,`concrete`),e.shape(`shaft`,Q,0,0,0,1,(r-i)/10,1),e.site(t,r,n),e.shape(`control`,Q,0,0,0),e.moving((e,t)=>{e.rotation.y=t*1.65},()=>e.shape(`radar`,Q,0,13.4,0))}function px(e){e.site(-220,5.6,-86);for(let t=-144;t<=144;t+=18)e.shape(`track`,Q,0,0,t),e.shape(`trackpost`,Q,0,0,t);e.moving((e,t)=>{e.position.z=112*Math.sin((t-6)*.22)},()=>{for(let t=-2;t<=2;t++){let n=Math.abs(t)===2,r=t*13;e.shape(n?`traincar-end`:`traincar`,rx,0,.1,r,1,1,1,t<0?Math.PI:0),e.box(`#eceae2`,0,1.7,r-Math.sign(t)*(n?1.2:0),4.04,4.4,n?10:12.6,`windows`)}})}function mx(e){H(e,-286,-156,140,50,-.2,nx,{finish:`concrete`,rubble:.55,seen:135}),cx(e,-287,-.2,-155,nx,13),H(e,-306,-12,148,80,-.3,nx,{wall:`#bdb8aa`,floor:`#a8a8a2`,finish:`concrete`,rubble:.55,seen:135}),ux(e,-335,-.3,-12,nx,13);for(let[t,n]of[-59,-12,35].entries())e.site(-328,-.3,n,nx),lx(e,t);for(let t of[-83,-35.5,11.5,59])dx(e,-268.5,-.3,t,-nx);e.site(-272,-.3,-12);for(let t of[-1,1])sx(e,t*3,0,0,.2,146,`#e9e6dc`);e.moving((e,t)=>{e.position.z=62*Math.sin(t*.13)},()=>e.shape(`shuttlebus`,ix,0,0,0)),fx(e,-194,64,38,-1.4)}function hx(e){H(e,83,-279,142,54,1.2,0,{wall:`#bdb8aa`,finish:`concrete`,rubble:.55,seen:135}),e.site(83,1.2,-278);for(let t=0;t<13;t++)e.shape(`arrivals`,Q,(t-6)*K,0,0);cx(e,83,12,-278,0,13),H(e,217,-310,122,72,1.2,0,{wall:`#bdb8aa`,floor:`#a8a8a2`,finish:`concrete`,rubble:.55,seen:135}),ux(e,213,1.2,-336,0,10);for(let[t,n]of[188,236].entries())e.site(n,1.2,-329),lx(e,t+1);for(let t of[162,212,262])dx(e,t,1.2,-277,Math.PI);fx(e,60,-171,53,-1.4)}function gx(e){H(e,-40,-164,58,56,2.4,0,{floor:`#a8a8a2`,finish:`concrete`,rubble:.55,seen:135}),H(e,-43,-215,64,46,2.3,0,{floor:`#a8a8a2`,finish:`concrete`,rubble:.55,seen:135}),e.site(-40,2.4,-216),e.levels(200,()=>e.shape(`hangar`,Q,0,0,0),()=>e.shape(`hangar-far`,Q,0,0,0)),B(e,`HANGAR 3`,`#f4f1e8`,E8,0,13.4,20.8,13,2);for(let t of[-12,0,12])e.lamp(`#ffeccc`,t,8,12,22,24);e.site(-40,2.4,-165),ox(e,rx,0,4.6,0,0),e.detail(()=>{e.shape(`gear`,Q,0,4.6,0),e.shape(`stairs`,`#e0b13a`,4.4,0,12.3,1,1,1,nx),e.shape(`fueller`,`#e8e4d8`,12.4,0,1,1,1,1,Math.PI-.12),e.shape(`baggage`,ix,-9,0,15,1,1,1,-.5),e.shape(`pushback`,`#e0b13a`,-5,0,25,1,1,1,2.4)},200),sx(e,0,0,1,.26,53);for(let t of[-1,1])sx(e,t*21.6,0,0,.3,50,`#e9e6dc`);for(let t of[-1,1])dx(e,-40+t*18,2.4,-139,Math.PI+t*.5);e.site(-31,3,-99,nx),e.box(`#7e8286`,0,-8,0,12,16,190,`concrete`),e.box(`#55595e`,0,-.02,0,10.6,.12,189,`paving`);for(let t=-90;t<=90;t+=9)sx(e,0,.05,t,.2,4,`#e9e6dc`);for(let t of[-1,1]){sx(e,t*5,.05,0,.16,189),e.box(`#c9c6bb`,t*5.75,.36,0,.34,.72,190,`concrete`);for(let n=-84;n<=84;n+=14)e.box(`#3f7bff`,t*5.75,.84,n,.16,.22,.16,`light`);e.moving((e,n)=>{e.position.set(2.6*t,.1,84*Math.sin(n*.16+t)),e.rotation.y=Math.cos(n*.16+t)<0?Math.PI:0},()=>e.shape(t>0?`shuttlebus`:`baggage`,t>0?ix:rx,0,0,t>0?0:5))}}function _x(e){e.site(0,0,-40,nx),e.moving((e,t)=>{let n=(t+8)%36*44-900;e.position.set(0,17+Math.max(0,n+230)*.155,n),e.rotation.x=-.155*we.smoothstep(n,-270,-190)},()=>e.shape(`jet`,rx,0,0,0)),e.site(315,0,0,Math.PI),e.moving((e,t)=>{let n=(t+20)%42*44-924;e.position.set(0,9+Math.max(0,Math.abs(n)-125)*.12,n),e.rotation.x=-.12*Math.sign(n)*we.smoothstep(Math.abs(n),95,155),e.rotation.z=.12*Math.sin(t*.45)},()=>e.shape(`jet`,ix,0,0,0))}function vx(e){H(e,315,0,68,590,0,0,{wall:`#a9a59a`,floor:`#8d8f8d`,finish:`concrete`,rubble:.55,seen:135}),e.site(315,0,0),e.box(`#44484d`,0,-.02,0,46,.1,584,`paving`);for(let t of[-1,1]){sx(e,t*21.6,.04,0,.9,580,`#e9e6dc`);for(let n=-280;n<=280;n+=28)e.box(n%56?`#fff2d6`:ex,t*25,.24,n,.3,.42,.3,`light`);for(let n=0;n<6;n++)for(let r of[-1,1])sx(e,t*(3+n*3.2),.04,r*268,1.7,26,`#e9e6dc`);for(let n of[-1,1])for(let[r,i]of[[190,3],[150,2],[110,1]])for(let a=0;a<i;a++)sx(e,t*(6+a*2.4),.04,n*r,1.5,18,`#e9e6dc`);for(let n of[-1,1])sx(e,t*8,.04,n*215,5,40,`#e9e6dc`)}for(let t=-170;t<=170;t+=34)sx(e,0,.04,t,.9,20,`#e9e6dc`);for(let t of[-1,1])for(let n=0;n<7;n++){let r=t*(312+n*24);e.box(`#8a8f90`,0,L+5,r,1.1,12,1.1,`concrete`),e.box(`#b9bcb8`,0,-.2,r,11-n,.3,.6,`metal`);for(let t of[-4,-2,0,2,4])Math.abs(t)<5.4-n*.5&&e.box(`#fff2d6`,t,.1,r,.4,.3,.4,`light`)}H(e,398,-62,94,288,.1,0,{wall:`#a9a59a`,floor:`#a8a8a2`,finish:`concrete`,rubble:.55,seen:135});for(let[t,n]of[-166,-100,-34,32].entries())e.site(418,.1,n,-nx),e.levels(200,()=>e.shape(`hangar`,[Q,`#c6d3d6`,Q,`#e3cfb4`][t],0,0,0),()=>e.shape(`hangar-far`,[Q,`#c6d3d6`,Q,`#e3cfb4`][t],0,0,0)),t%2&&ox(e,ax[t%3],0,4.6,8,0),e.lamp(`#ffeccc`,0,8,14,30,30);for(let[t,n]of[-133,-67,-1].entries())e.site(372,.1,n,0),ox(e,ax[(t+1)%3],0,4.6,0,0),e.detail(()=>e.shape(`gear`,Q,0,4.6,0),200);e.site(362,.1,-60),sx(e,10,0,0,.3,280)}function yx(e){e.site(36,6,240,nx);for(let t of[-67,67]){for(let n of[-1,1])e.shape(`pylon`,Q,0,0,t,1,1,1,n>0?0:Math.PI);e.box(`#c9c4b8`,0,-4.6,t,20,2,3.4,`concrete`)}for(let t=-9;t<9;t++)for(let n of[-1,1])e.shape(`edgebeam`,Q,n*8,0,t*14+7,1,1,1,n>0?0:Math.PI);for(let t=-112;t<=112;t+=28)for(let n of[-1,1])Math.abs(Math.abs(t)-67)<6||(e.shape(`beacon`,Q,n*8.9,-.1,t,1,1,1,n>0?0:Math.PI),e.lamp(`#ffe3b8`,n*7.2,5.4,t,8,16))}function bx(e){e.site(-12,18,48,nx);for(let t of[0,1,2])for(let n of[`left`,`crown`,`right`])e.shape(`ribs-${n}${t}`,Q,0,0,t*30);for(let t=0;t<15;t+=2)for(let n of[-1,1])e.lamp(t%4?`#58f8ff`:ex,n*7.6,3,t*6,5,12)}function xx(e,t,n,r,i,a){e.site(t,n,r,i),e.moving((e,t)=>{e.position.z=t*31%(a*10-3)-3.5},()=>{for(let t of[-1,1])e.box(Q,6.8*t,12.36,0,.3,.3,2.4,`light`)});for(let t of[-1,1])e.box(`#d3d5d1`,6.8*t,12.7,(a-1)*5,.36,.4,a*10,`metal`);for(let t=0;t<a;t++){let n=t%3?`aqua`:`gold`;e.shape(`beam-`+n,Q,0,0,t*10);for(let r of[-1,1])e.shape(`leg-`+n,Q,0,0,t*10,1,1,1,r>0?0:Math.PI),e.lamp(t%3?`#58f8ff`:ex,r*7.4,4,t*10,5,12)}}function Sx(e){for(let t=0;t<8;t++)e.site(-265+t*75,L,340+24*Math.sin(t),Math.PI+.38),e.shape(`turbine`,Q,0,0,0),e.moving((e,n)=>{e.position.set(0,64,5),e.rotation.z=t*2.37+n*(.66+t*.014)},()=>e.shape(`rotor`,Q,0,0,0));for(let t=0;t<3;t++)e.site(0,L,288+12*t,nx),e.moving((e,n)=>{e.position.z=(n*(19+t)+250-31*t)%1600-800,e.position.y=.45+.21*Math.sin(n*3+t),e.rotation.x=-.06+.042*Math.cos(n*3+t)},()=>e.shape(`racer`,[rx,ex,ix][t],0,0,0)),e.moving((e,n)=>{e.position.set(0,.06,(n*(19+t)+250-31*t)%1600-800)},()=>e.shape(`wake`,Q,0,0,0));let t=(t,n,r,i,a)=>{e.site(n,L-.12,r,i),ll(e,n+r,()=>e.shape(t,a,0,0,0,1.1,1.1,1.1),t===`yacht`?.6:1)};for(let[e,[n,r]]of[[-60,96],[22,150],[96,128],[-20,196],[150,178]].entries())t(e%2?`sloop`:`yacht`,n,r,e*1.9+.4,e%3?`#f6f4ec`:E8);for(let[e,[n,r]]of[[-172,220],[-60,300],[130,300],[270,262],[-250,180],[160,-60],[128,-150]].entries())t(`sloop`,n,r,e*1.3,e%2?`#f6f4ec`:ix);for(let t=0;t<9;t++)e.site(-150+t*52,L,276+t%2*34),ll(e,t,()=>e.shape(`buoy`,t%2?`#d5402c`:`#2f8a57`,0,0,0),1.6)}function Cx(e){for(let[t,n,r]of[[-292,118,17],[-276,150,11],[-168,232,13],[-150,268,9],[252,214,19],[268,180,11],[246,256,14],[146,10,8],[130,-30,12],[152,-96,10],[-118,72,10],[-96,86,7],[120,-188,13],[196,-92,9],[34,-8,7]])if(e.clear(t,n,r*1.3)&&(e.site(t,L+r*.3,n,r),e.shape(`boulder`+Math.round(r)%4,`#9c8f80`,0,0,0,r*1.1,r,r*.9,0,0,0,`stone`),e.shape(`boulder`+(Math.round(r)+1)%4,`#94887a`,r*.55,-r*.24,r*.2,r*.8,r*.6,r*.8,1,0,0,`stone`),e.shape(`boulder`+(Math.round(r)+2)%4,`#94887a`,-r*.5,-r*.3,-r*.3,r*.7,r*.4,r*.6,2,0,0,`stone`),r>10))for(let i=0;i<3;i++)e.plant(`bush`,t+i*2-2,L+r*.74,n+i-1,2.2,{variants:4});for(let t=0;t<260;t++){let n=e.random()*580-300,r=e.random()*560-280,i=e.ground(n,r),a=1.6+5.2*e.random()**2;i>L+1.6||i<L-1||!e.clear(n,r,a+3)||(e.site(n,L+a*.12,r,e.random()*6.28),e.detail(()=>e.shape(`boulder`+t%4,`#9c8f80`,0,0,0,a*1.3,a*.8,a,0,.1,.1,`stone`),135))}}function wx(e){let t=(t,n)=>e.shores.some(e=>{let r=Math.cos(e.yaw),i=Math.sin(e.yaw),a=(t-e.x)*r-(n-e.z)*i,o=(t-e.x)*i+(n-e.z)*r;return Math.abs(a)<e.w/2+.6&&Math.abs(o)<e.d/2+.6});for(let n=0;n<900;n++){let r=e.random()*580-300,i=e.random()*560-290,a=e.ground(r,i);a<L+2.4||!e.clear(r,i,2.4)||t(r,i)||Math.abs(r+220)<4&&i<74||(n%6?e.plant(`bush`,r,a-.05,i,.7+1.2*e.random(),{variants:4}):e.clear(r,i,8)&&Math.abs(r+220)>7&&e.plant(`palm`,r,a-.1,i,7+5*e.random(),{variants:2}))}for(let t=-218;t<-88;t+=10.6)e.plant(`palm`,-256.6,e.ground(-256.6,t)-.1,t,7.6+2*e.random(),{variants:2})}var Tx={"skyport-rush":function(e){x2(e),function(e,t){for(let n of t)El(e,n,T8[n])}(e,[`jet`,`jet-far`,`gear`,`fueller`,`baggage`,`shuttlebus`,`stairs`,`pushback`]),e4(e,[`turbine`,`rotor`,`buoy`,`racer`,`wake`]),uu(e,[`yacht`,`sloop`]),mx(e),hx(e),gx(e),px(e),_x(e),vx(e),yx(e),bx(e),xx(e,158,18,0,nx,6),xx(e,-84,15,-73,Math.PI,4),xx(e,-84,15,-136,Math.PI,5),Sx(e),Cx(e),wx(e)},"palm-sprint":function(e){lv(e,[`lido`,`marlin`,`breaker`,`villa`,`seafront`,`furniture`,`parasol`,`walkway`,`walkway-far`,`lantern`,`strand`,`lifeguard`,`lighthouse`,`highrise0`,`highrise1`,`lido-far`,`marlin-far`,`breaker-far`]),uu(e,[`yacht`,`sloop`,`runabout`,`jetty`]),ny(e),Cv(e),Tv(e),wv(e,-148,47,uv,18),Ev(e),ty(e),ry(e)},"tidal-viaduct":function(e){wy(e),x2(e,[`mast`]),lv(e,[`lighthouse`]),e4(e,[`buoy`,`wake`]),b4(e),v4(e),y4(e),x4(e),S4(e),C4(e)},"neon-switchback":function(e){fu(e);let t=new yu,n=Math.PI/2,{tiles:r}=i(`neon-switchback`),a=[];e.steam=(t,n,r)=>a.push([...new E(t,n,r).applyMatrix4(e.frame.matrix),2.4,4.2]),_3(e,t),v3(e,t),wu(e,r,`#6f6d70`);for(let r of[{x:-226,y:0,z:-223,yaw:0,count:12,deco:`lanterns`},{x:-60,y:0,z:-185,yaw:Math.PI,count:11},{x:-5,y:0,z:-188,yaw:-n,count:5},{x:-43,y:0,z:-130,yaw:n,count:3},{x:-128,y:0,z:-127,yaw:0,count:5},{x:-163,y:0,z:-92,yaw:n,count:6},{x:-163,y:0,z:-28,yaw:n,count:4},{x:-125,y:0,z:-86,yaw:-n,count:3},{x:-5,y:0,z:-84,yaw:-n,count:2},{x:-43,y:0,z:-68,yaw:n,count:2},{x:-115,y:3,z:-31,yaw:0,count:16,high:9},{x:110,y:3,z:7,yaw:Math.PI,count:15,high:9},{x:163,y:3,z:-121,yaw:-n,count:7},{x:125,y:3,z:-58,yaw:n,count:5},{x:150,y:6,z:-175,yaw:0,count:5},{x:247,y:9,z:-84,yaw:-n,count:15,high:8},{x:203,y:6,z:199,yaw:Math.PI,count:8,high:8},{x:65,y:3,z:157,yaw:n,count:3},{x:103,y:3,z:102,yaw:-n,count:4},{x:-40,y:3,z:65,yaw:0,count:8},{x:53,y:3,z:103,yaw:Math.PI,count:4},{x:-55,y:0,z:172,yaw:n,count:3},{x:-44,y:0,z:223,yaw:Math.PI,count:11,deco:`lanterns`},{x:-190,y:0,z:185,yaw:0,count:7,open:[2]},{x:-235,y:0,z:177,yaw:n,count:9},{x:-197,y:0,z:74,yaw:-n,count:6,open:[3]}])p3(e,t,r);m3(e,-186,-204),h3(e,3,-12),y3(e),ad(e,`neon-switchback`,(t,n)=>{let[r,i]=[[T4,`#2a0a20`],[w4,`#08222c`],[e3,`#2c1a08`],[t3,`#08281c`]][n%4];for(let t of[-1,1])e.box(`#262a31`,t*6.6,4.4,0,.34,9.6,.5,`metal`);e.box(`#262a31`,0,9.35,0,13.6,.22,.3,`metal`),e.box(`#14161b`,0,8.35,0,9.4,1.72,.3,`metal`);for(let n of[-1,1])B(e,t,r,i,0,8.35,n*.17,9.2,1.6,n<0?Math.PI:0,!1,{kind:`tube`,power:1.8});e.lamp(r,0,5,3,16,14)});let o={rail:`#7d858d`,lamp:`#2aa7c4`,base:`#77757a`,mast:`#d6e6ff`};id(e,t,r,{base:`#8b8890`,inner:T4,outer:w4,colours:o,sight:(t,n,r,i,a)=>g3(e,t,n+2.2,r,i,13,7.6,a%7,36+n)}),rd(e,t,r,o),od(e,t,{glass:a3,stone:i3,accent:[w4,T4,n3,e3],tall:[58,104],density:.5}),sd(e,t,{walls:i3,neon:[w4,T4,e3,t3,n3]}),e.p.store?.light||cm(e,a,`mist`)},"midnight-express":function(e){fu(e);let t=new yu,{tiles:n}=i(`midnight-express`);x1(e),t.take(-90,-204,152,42),t.take(0,-216.9,900,8.4),t.take(90,-144,24,24),o6(e,t),wu(e,n,`#6a6866`);let r={rail:`#6f7a84`,lamp:`#d07a2c`,base:`#716c68`,mast:`#ffb265`};id(e,t,n,{base:`#85807c`,inner:h1,outer:`#5aa8ff`,colours:r,variant:1,sight:(t,n,r,i)=>h6(e,t,n,r,i)}),rd(e,t,n,r),r6(e,n),t.take(0,232,900,26),t.take(0,144,756,18),t.take(-148,110,18,560),p6(e,t,n),ad(e,`midnight-express`,t=>{for(let t of[-1,1])e.box(`#39434d`,t*6.6,4.4,0,.4,9.6,.6,`metal`);e.box(`#39434d`,0,9.4,0,13.6,.3,.5,`metal`),e.box(`#10161d`,0,8.35,0,9.4,1.72,.3,`metal`);for(let n of[-1,1])B(e,t,`#f4f8ff`,`#17427a`,0,8.35,n*.17,9.2,1.6,n<0?Math.PI:0,!1,{kind:`box`,power:1.3});e.lamp(`#ffc890`,0,5,3,14,14)}),E3(e),n6(e),e.site(90,0,-144),l0(e,21),e.site(0,-7,144),l6(e,752,0),e.site(-148,3,110,-Math.PI/2),l6(e,540,1),od(e,t,{glass:[`#34506a`,`#2f4a60`,`#46566a`,`#3a4a5c`],stone:d6,accent:[b3,h1],tall:[62,150],density:.5,flats:.2,crown:1}),sd(e,t,{walls:d6,neon:[h1,b3],finish:`brickwork`})},"redrock-rally":function(e){e.sparing=!0;for(let t of[`wheel`,`fan`,`cone`])e.quiet.add(t);gm(e),Sd(e.p),ym(e),bm(e),wf(e),Tf(e),pp(e),mp(e,-207,-66,11,.7),mp(e,142,132,12,2.6),Ed(e,[-232,-196,-160,-124,-88].map(e=>[-206,e])),Ed(e,[-96,-60,-24,12,48,84].map(e=>[e,232])),Ed(e,[96,60,24,-12,-48,-84].map(e=>[252,e])),Cm(e);let t=[];for(let[n,r]of[[-255,-165],[-221,-33],[-253,2],[-254,40],[-132,131],[-152,168],[185,94],[214,24],[246,-39],[215,-94],[128,-138],[36,-26],[-14,-1],[-225,-157],[-255,-118],[-153,-179]]){if(!e.clear(n,r,12))continue;let i=n===-225?1.84:n===-255?2.65:e.ground(n,r);t.push([n,i-.32,r,12,4.9])}cm(e,t,`dust`)},"summit-run":function(e){x6(e.p),T6(e),E6(e),w6(e),eb(e);for(let t=0;t<260;t++){let n=e.random()*520-262,r=e.random()*540-290,i=e.ground(n,r),a=.5+3.4*e.random()**3;if(i<-4.5||!e.clear(n,r,a*2.4))continue;e.site(n,i+a*.12,r,e.random()*6.28);let o=()=>e.shape(`boulder`+t%4,`#9a9a92`,0,0,0,a*1.6,a*.95,a*1.3,0,.1,.12,`stone`);a>1.5?o():e.detail(o,90)}for(let t=0;t<420;t++){let t=e.random()*520-262,n=e.random()*540-290,r=e.ground(t,n);r<-4||r>16||!e.clear(t,n,2.2)||e.plant(`bush`,t,r-.05,n,.7+e.random()*1.1,{variants:4})}for(let t=0;t<760;t++){let t=e.random()*540-272,n=e.random()*575-295;n>-142&&n<-74&&t>-145&&t<140||n<-248&&n>-280&&t<27||n<-196&&n>-228&&t<-50||S6(e,t,n,5+e.random()*10)}},"caldera-rift":function(e){e.sparing=!0;for(let t of[`wheel`,`fan`,`cone`])e.quiet.add(t);let t=[];a8(e),u8(e),e8(e,t),n8(e,-306,-62,r8),n8(e,-236,22,-r8),n8(e,-233,82,-r8),t8(e,-283,0,36,0,144,t),t8(e,-119,24,65,r8,120,t),t8(e,147,9,-163,r8,48,t);let n=[];for(let r=0;r<9e3&&n.length<1700;r++){let i=e.roads[Math.floor(e.random()*e.roads.length)],a=i.minX+6+130*(e.random()-.5),o=i.minZ+6+130*(e.random()-.5),s=fh(a,o);e.clear(a,o,14)&&(s>.7?n.push([a,e.ground(a,o),o]):s>.05&&s<.3&&r%9==0&&t.length<40&&t.push([a,e.ground(a,o)-.4,o,8,13]))}sb(e,n),cm(e,t,`steam`),cm(e,gh.map(([e,t,n],r)=>[e,[205,250,210,150][r],t,n*1.9,n*2.9]),`smoke`)}};function Ex(e,t,n,r){if(!Object.hasOwn(Tx,r)||b({theme:n,tiles:t})!==b(i(r)))return null;let o=new(n===`coast`?ih:om)(e,t,39527);o.group.name=r;let s=y({tiles:t,theme:n},a(t));return s&&(o.ground=(e,t)=>v(s,e,t)?.y??(n===`canyon`?-15:-12)),Tx[r](o),o.build(n),lf(o),o}function e5(e){let t=[];for(let{type:n,x:r,z:i,h:a,rot:o}of e){if(n!==`tunnel`)continue;let e=o%2?`x`:`z`,s=e===`x`?`z`:`x`,c={x:r,z:i},l=t.find(t=>t.along===e&&t.h===a&&t.line===c[s]&&c[e]>=t.from-1&&c[e]<=t.to+1);l?(l.from=Math.min(l.from,c[e]),l.to=Math.max(l.to,c[e])):t.push({along:e,h:a,line:c[s],from:c[e],to:c[e]})}return t.map(({along:e,h:t,line:n,from:r,to:i})=>{let a=(r+i)/2*12,o=(i-r+1)/2*12;return{x:e===`x`?a:n*12,y:t*3+2.4,z:e===`z`?a:n*12,sizeX:e===`x`?o:6.4,sizeZ:e===`z`?o:6.4,axis:+(e===`z`)}})}function t5(e,t){let{shelter:n}=I;if(n.fill(0),e.mode===`garage`||(e.shelters??=e5(e.tiles),!e.shelters.length))return;let{x:r,z:i}=t?.car.position??e.camera.position,a=e=>Math.hypot(Math.max(0,Math.abs(e.x-r)-e.sizeX),Math.max(0,Math.abs(e.z-i)-e.sizeZ)),[o,s]=[...e.shelters].sort((e,t)=>a(e)-a(t));for(let[e,t]of[o,s].entries())t&&n.set([t.x,t.y,t.z,t.axis,t.sizeX,3.6,t.sizeZ,1],e*8)}var n5=24,r5=.145,i5=.024,a5=e=>Math.max(0,Math.min(1,e));function o5(e){if(!e.grounded||!((e.wheelMask??15)&5)||e.ghost||e.finished||!(e.speed>3.2)||!Number.isFinite(e.vx)||!Number.isFinite(e.vz))return 0;let t=Math.sin(e.yaw),n=Math.cos(e.yaw),r=e.vx*t+e.vz*n,i=e.vx*n-e.vz*t;return a5((Math.abs(i-r*.5*Math.tan(e.steerAngle||0))-Math.max(1.8,e.speed*.085))/4)}function s5(e){if(!e.grounded||e.ghost||e.finished||e.speed<3.2)return 0;let t=e.handbraking?.88:e.hardBraking?.56:0;return Math.max(o5(e),t)*a5((e.speed-3.2)/3.5)}function c5(e,t,n,r,i,a,o,s){let c=_(e,t,r,n+.36,s);if(!c||Math.abs(c.y-n)>.36)return null;let l=c.tile.type;return l===`trapdoor`||l===`conveyor`||l===`ice`?null:{x:t,y:c.y,z:r,dx:i,dz:a,dy:i*c.sx+a*c.sz,strength:o*(l===`gravel`?.63:1),tick:s}}var l5=class{constructor(e=3072){this.capacity=e,this.anchors=new Map;let t=e*4;this.positions=new j(new Float32Array(t*3),3).setUsage(be),this.ink=new j(new Float32Array(t*2),2).setUsage(be);let n=new Float32Array(t),r=new Uint16Array(e*6);for(let t=0;t<e;t++){let e=t*4;n[e+1]=n[e+3]=1,r.set([e,e+2,e+1,e+2,e+3,e+1],t*6)}let i=new N;i.setAttribute(`position`,this.positions),i.setAttribute(`imprint`,this.ink),i.setAttribute(`across`,new j(n,1)),i.setIndex(new j(r,1));let a=new pn({transparent:!0,depthWrite:!1,side:2,forceSinglePass:!0,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-1,uniforms:{...ir(),now:{value:0}},vertexShader:`
        attribute vec2 imprint;
        attribute float across;
        uniform float now;
        varying float alpha;
        varying float widthFraction;
        void main() {
          alpha = imprint.x * (1. - smoothstep(12., 24., now - imprint.y));
          widthFraction = across;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,fragmentShader:`
        #include <fog_pars_fragment>
        varying float alpha;
        varying float widthFraction;
        void main() {
          float edge = smoothstep(0., .15, min(widthFraction, 1. - widthFraction));
          float groove = abs(abs(widthFraction - .5) - .18);
          float tread = mix(.58, 1., smoothstep(.01, .055, groove));
          gl_FragColor = vec4(.007, .008, .009, alpha * edge * tread);
          #include <colorspace_fragment>
        }`});this.mesh=new F(i,a),this.mesh.name=`Reifenspuren`,this.mesh.frustumCulled=!1,this.mesh.renderOrder=1,this.clear()}clear(){this.anchors.clear(),this.next=this.count=0,this.lastTick=this.lastMark=-1/0,this.mesh.geometry.setDrawRange(0,0),this.mesh.visible=!1}beginFrame(e){(e<this.lastTick-6||(e-this.lastMark)*.016666666666666666>n5&&this.count)&&this.clear(),this.lastTick=e,this.mesh.material.uniforms.now.value=e*d}forget(e){this.anchors.delete(e)}sampleCar(e,t,n,r,i){let a=s5(t);if(!r?.grid||!(a>.03)){this.forget(e);return}let o=this.anchors.get(e);o&&o.reset===t.resetTick&&o.respawns===t.respawns||(o={reset:t.resetTick,respawns:t.respawns,rear:[null,null]},this.anchors.set(e,o));let s=Math.cos(t.yaw)*r5,c=-Math.sin(t.yaw)*r5;for(let{knuckle:e,front:l}of n){if(l)continue;let n=Number(e.position.x>0),u=n?4:1;if((t.wheelMask&u)===0){o.rear[n]=null;continue}let d=x(t,e.position.x,e.position.z),f=c5(r,d.x,d.y,d.z,s,c,a,i),p=o.rear[n];if(p&&f){let e=i-p.tick,n=Math.hypot(f.x-p.x,f.z-p.z);if(e>=0&&e<14){if(n<.4)continue;n<=Math.min(12,1+t.speed*.016666666666666666*(e+1)*1.6)&&this.connect(r,p,f,a,i)}}o.rear[n]=f}return o.rear}connect(e,t,n,r,i){let a=Math.ceil(+Math.hypot(n.x-t.x,n.z-t.z)),o=t;for(let s=1;s<=a;s++){let c=s/a,l=s===a?n:c5(e,t.x+c*(n.x-t.x),t.y+c*(n.y-t.y),t.z+c*(n.z-t.z),t.dx+c*(n.dx-t.dx),t.dz+c*(n.dz-t.dz),r,i);l&&o&&this.write(o,l),o=l}}write(e,t){let n=this.next*4;for(let r=0;r<4;r++){let i=r<2?e:t,a=r%2*2-1;this.positions.setXYZ(n+r,i.x+a*i.dx,i.y+i5+a*i.dy,i.z+a*i.dz),this.ink.setXY(n+r,i.strength,i.tick*d)}this.positions.addUpdateRange(n*3,12),this.ink.addUpdateRange(n*2,8),this.positions.needsUpdate=this.ink.needsUpdate=!0,this.next=(this.next+1)%this.capacity,this.count=Math.min(this.capacity,this.count+1),this.lastMark=t.tick,this.mesh.geometry.setDrawRange(0,this.count*6),this.mesh.visible=!0}dispose(){this.clear(),this.mesh.removeFromParent(),this.mesh.geometry.dispose(),this.mesh.material.dispose()}},{clamp:u5,smoothstep:d5}=we;function f5(e,t){let{spec:n}=e,r=e.suspension;if(!r||r.respawns!==n.respawns||t<r.tick||t-r.tick>20)return e.suspension={respawns:n.respawns,tick:t,grounded:n.grounded,vy:n.vy},0;!r.grounded&&n.grounded&&(r.force=d5(Math.max(n.vy-r.vy,-(n.springVelocity||0)/.12),1.5,10),r.landed=t),r.tick=t,r.grounded=n.grounded,r.vy=n.vy;let i=(t-r.landed)*d;return!r.force||i>.65||!n.grounded?0:-.105*r.force*Math.exp(-6.2*i)*Math.sin(23*i)}function p5(e){let t=new N,n=new j(new Float32Array(576),3);for(let t=0;t<n.count;t+=3){let r=e()*2.35-1.2,i=e(),a=e();for(let e=0;e<3;e++)n.setXYZ(t+e,r,i,a)}t.setAttribute(`position`,n);let r=new pn({transparent:!0,depthWrite:!1,depthTest:!1,side:2,forceSinglePass:!0,uniforms:{...ir(),phase:{value:0},amount:{value:0}},vertexShader:`
      #include <common>
      uniform float phase, amount;
      varying vec4 streak;
      void main() {
        float side = (gl_VertexID / 3) % 2 == 0 ? -1. : 1.;
        int vertex = gl_VertexID % 3;
        float age = fract(position.y + phase * (.82 + .36 * position.z));
        float head = .62 + age * age * .65;
        float r = vertex == 0 ? head - (.08 + .30 * position.z) * amount : head;
        vec2 p = vec2(side, position.x) * r;
        p.y += .13 + (vertex == 2 ? .003 + .003 * position.z : 0.);
        gl_Position = vec4(p, 0., 1.);
        // Air catches the light of the sky, so the streaks fade into the night.
        streak.rgb = skyLight[2] * .34 + .03;
        streak.a = vertex == 0 ? 0. : .30 * amount * smoothstep(.62, .92, head);
      }`,fragmentShader:`
      #include <fog_pars_fragment>
      varying vec4 streak;
      void main() {
        gl_FragColor = streak;
        #include <colorspace_fragment>
      }`});return new F(t,r)}var m5=class{constructor({capacity:e,vertices:t,life:n,uniforms:r,vertex:i,fragment:a,points:o}){Object.assign(this,{capacity:e,vertices:t,life:n});let s=e*t,c=new N,l=e=>new j(new Float32Array(s*e),e).setUsage(be);if(this.origin=l(3),this.motion=l(4),this.look=l(4),c.setAttribute(`position`,this.origin),c.setAttribute(`motion`,this.motion),c.setAttribute(`look`,this.look),this.step=t,!o){let t=new Uint16Array(e*6);for(let n=0;n<e;n++)t.set([0,1,2,2,1,3].map(e=>e+n*4),n*6);c.setIndex(new j(t,1)),this.step=6}let u=new pn({transparent:!0,depthWrite:!1,side:2,forceSinglePass:!0,uniforms:{...ir(),now:{value:0},height:{value:0},...r},vertexShader:i,fragmentShader:a});this.mesh=o?new it(c,u):new F(c,u),this.clear()}clear(){this.count=this.next=0,this.mesh.visible=!1}emit(e,t,n,r,i,a,o,s,c=0,l=0,u=0,d=1){for(let f=0;f<this.vertices;f++){let p=this.next*this.vertices+f;this.origin.setXYZ(p,e.x-o*a,e.y+.09,e.z-s*a),this.motion.setXYZW(p,t,n,r,i-a),this.look.setXYZW(p,c,l,u,d)}this.next=(this.next+1)%this.capacity,this.count=Math.min(this.count+1,this.capacity),this.last=i}update(e,t){e-this.last>this.life&&this.clear(),this.count&&(this.mesh.visible=!0,this.mesh.geometry.setDrawRange(0,this.count*this.step),this.last===e&&(this.motion.needsUpdate=this.origin.needsUpdate=this.look.needsUpdate=!0),this.mesh.material.uniforms.now.value=e,this.mesh.material.uniforms.height.value=t)}},h5=(e,t)=>new m5({capacity:224,vertices:1,life:1.05,points:!0,uniforms:{grain:{value:e},...t},vertex:`
    #include <common>
    uniform float now, height, indoors;
    uniform vec3 sunColour;
    attribute vec4 motion, look;
    varying vec4 tint;
    varying vec3 glow;
    varying vec4 turn;
    varying vec3 sunSide;
    void main() {
      float age = max(0., now - motion.w), seed = fract(motion.w * 61.7 + position.x * 7.3);
      bool grit = look.w < 0.;
      // Air slows the smoke down, while grains keep flying and fall back.
      float t = grit ? age : (1. - exp(-2.6 * age)) / 2.6;
      vec3 p = position + motion.xyz * t;
      p.y += grit ? -4.9 * age * age : .35 * age * age;
      vec4 eye = viewMatrix * vec4(p, 1.);
      gl_Position = projectionMatrix * eye;
      float wide = grit ? -look.w : (.42 + 2.7 * (1. - exp(-1.9 * age))) * look.w;
      gl_PointSize = clamp(height * projectionMatrix[1][1] * .5 * wide / max(1., -eye.z), 1., 300.);
      float fade = grit ? step(age, .7) * step(position.y - .05, p.y)
        : smoothstep(0., .05, age) * pow(max(0., 1. - age / 1.05), 1.6) * smoothstep(1.3, 3.4, -eye.z);
      tint = vec4(look.rgb, grit ? fade : fade * .62);
      glow = (skyLight[2] * .26 + (skyLight[0] + skyLight[1] + skyLight[4] + skyLight[5]) * .025) * mix(1., .16, indoors) + tunnelLight.rgb * indoors * .3;
      float a = seed * 6.28 + age * (seed - .5) * 1.7;
      turn = vec4(cos(a), sin(a), seed, grit ? 1. : 0.);
      sunSide.xy = normalize((viewMatrix * vec4(sunRay.xyz, 0.)).xy + 1e-4);
      // Height of the road inside the sprite, where the puff has to end softly.
      sunSide.z = (position.y - .09 - p.y) / wide;
      if (tint.a <= 0.) gl_Position = vec4(2., 2., 2., 1.);
    }`,fragment:`
    #include <fog_pars_fragment>
    uniform sampler2D grain;
    uniform vec3 sunColour;
    varying vec4 tint;
    varying vec3 glow;
    varying vec4 turn;
    varying vec3 sunSide;
    void main() {
      vec2 d = vec2(gl_PointCoord.x - .5, .5 - gl_PointCoord.y);
      float r = length(d) * 2.;
      float alpha = tint.a, lit = .5 + .5 * dot(d * 2., sunSide.xy);
      if (turn.w > .5) alpha *= step(r, .9);
      else {
        vec2 q = mat2(turn.x, turn.y, -turn.y, turn.x) * d;
        vec2 n = texture2D(grain, q * .21 + turn.z).rg;
        float billow = n.r * .7 + n.g * .3;
        alpha *= smoothstep(1., .22, r + (billow - .5) * 1.15) * (.55 + .9 * n.r) * smoothstep(sunSide.z - .04, sunSide.z + .3, d.y);
        lit = clamp(lit + (billow - .5) * 1.1, 0., 1.);
      }
      gl_FragColor = vec4(tint.rgb * (glow + sunColour * (.10 + .34 * lit * lit)), min(alpha, 1.));
      #include <colorspace_fragment>
    }`}),g5=()=>new m5({capacity:256,vertices:4,life:.66,vertex:`
    uniform float now, height;
    attribute vec4 motion;
    varying vec4 tint;
    varying float across;
    vec3 at(float t) {
      vec3 p = position + motion.xyz * t;
      float fall = motion.y * t - 4.9 * t * t + .07;
      p.y = position.y - .07 + (fall < 0. ? -fall * .38 : fall);
      return p;
    }
    void main() {
      float age = max(0., now - motion.w), seed = fract(motion.w * 47.3 + motion.x * 3.1);
      float life = .22 + .40 * seed;
      int corner = gl_VertexID % 4;
      float tip = float(corner / 2);
      vec4 tail = viewMatrix * vec4(at(age), 1.), head = viewMatrix * vec4(at(age + .018 + .034 * seed), 1.);
      vec4 eye = mix(tail, head, tip);
      vec2 way = head.xy / min(head.z, -.1) - tail.xy / min(tail.z, -.1);
      vec2 side = normalize(vec2(-way.y, way.x) + 1e-5);
      across = float(corner % 2) * 2. - 1.;
      // Never thinner than about a pixel and a half on screen.
      float pixel = 2. * max(1., -eye.z) / (height * projectionMatrix[1][1]);
      eye.xy += side * across * max(.008, .8 * pixel);
      gl_Position = projectionMatrix * eye;
      float left = 1. - age / life;
      tint = vec4(mix(vec3(5., .55, .06), vec3(11., 6.2, 2.2), left * (.4 + .6 * tip)), smoothstep(0., .35, left) * (.25 + .75 * tip));
      if (left <= 0.) gl_Position = vec4(2., 2., 2., 1.);
    }`,fragment:`
    #include <fog_pars_fragment>
    varying vec4 tint;
    varying float across;
    void main() {
      gl_FragColor = vec4(tint.rgb, tint.a * (1. - across * across * .8));
      #include <colorspace_fragment>
    }`}),_5={coast:[.36,.3,.19],canyon:[.62,.33,.17],neon:[.3,.28,.26],"summit-run":[.33,.28,.19],"palm-sprint":[.52,.42,.26],"tidal-viaduct":[.42,.37,.26],"caldera-rift":[.13,.115,.11],"redrock-rally":[.62,.31,.15]},v5=[.46,.37,.27],y5=class{constructor(e,t=new xi){this.random=Ei(2381),this.light={sunColour:{value:new P},indoors:{value:0}},this.lines=p5(this.random),this.smoke=h5(mi(t),this.light),this.sparks=g5(),this.meshes=[this.smoke.mesh,this.sparks.mesh,this.lines];for(let t of this.meshes)t.frustumCulled=!1,t.renderOrder=5,e.add(t);this.clear()}clear(){this.smoke.clear(),this.sparks.clear(),this.lines.visible=!1,this.tick=void 0}update(e,t,n,r,i){let a=r?.spec;(n<this.tick||n-this.tick>30||a?.respawns!==this.respawns||a?.id!==this.target)&&this.clear(),this.respawns=a?.respawns,this.target=a?.id;let o=u5(n-(this.tick??n-1),0,4),s=n*d,c={low:.42,medium:.75,high:1}[i],l=e.replayOrbit||a?.ghost?0:d5(a?.speed||0,18,43),u=this.lines.material.uniforms;this.lines.visible=l>0,u.phase.value+=o*d*(1.35+l*1.9),u.amount.value=l,this.lines.geometry.setDrawRange(0,Math.round(64*c)*3);let f=this.random;if(o)for(let{spec:r,car:i,rearPatches:l}of e.cars.values()){if(r.ghost||r.finished||!i.visible||!(r.speed>5)||e.eyeWorld.distanceToSquared(i.position)>3025)continue;let u=h(t,r);if(u){let e=Math.ceil(c*o*(2+Math.min(u.speed/8,5)));for(let t=0;t<e;t++){let e=f()*5.5,t=f()*.5-.42;this.sparks.emit(u,r.vx*t+u.nx*e,f()*5-.6,r.vz*t+u.nz*e,s,f()*o*d,u.nx?0:r.vx,u.nz?0:r.vz)}}let p=e.sheltered&&r===a?1:1-e.conditions.wet,m=this.looseGround(e,t,r,n);m&&this.dust(r,i,m,c*o,o,s,p);let g=o5(r);if(g&&!m)for(let e of l??[]){if(!e)continue;let t=Math.floor(f()+c*o*p*g*1.65);for(let n=0;n<t;n++){let t=f()*.5,n=.74+.12*f();this.smoke.emit(e,r.vx*t+f()*2.4-1.2,.5+f()*1.9,r.vz*t+f()*2.4-1.2,s,f()*o*d,r.vx,r.vz,n,n,n*1.02,.8+.5*f())}}}this.tick=n;let p=e.renderer.domElement.height;e.sun&&this.light.sunColour.value.copy(e.sun.color).multiplyScalar(e.sun.intensity*(e.sheltered?0:.32)),this.light.indoors.value=+!!e.sheltered,this.smoke.update(s,p),this.sparks.update(s,p)}looseGround(e,t,n,r){return!((n.wheelMask??15)&5)||n.grounded===!1?null:n.onTerrain?_5[e.p?.stack?.key]??_5.coast:_(t,n.x,n.z,n.y+.4,r)?.tile.type===`gravel`?v5:null}dust(e,t,n,r,i,a,o){let s=this.random,c=d5(e.speed,4,26);for(let{knuckle:l,front:u}of t.levels?.[0].object.userData.wheels??[]){let{x:t,z:f}=l.position;if(u||!((e.wheelMask??15)&(t>0?4:1)))continue;let p=x(e,t,f);for(let t=Math.floor(s()+r*c*1.1*o);t>0;t--){let t=.15+s()*.35,r=.85+.3*s();this.smoke.emit(p,e.vx*t+s()*2-1,.5+1.5*s(),e.vz*t+s()*2-1,a,s()*i*d,e.vx,e.vz,...n.map(e=>e*r),1+.7*s())}for(let t=Math.floor(s()+r*c*.55);t>0;t--){let t=.35+s()*.4;this.smoke.emit(p,e.vx*t+s()*3-1.5,1.2+3*s(),e.vz*t+s()*3-1.5,a,s()*i*d,e.vx,e.vz,...n.map(e=>e*.42),-(.03+.05*s()))}}}dispose(){for(let e of this.meshes)e.removeFromParent(),e.material.dispose(),e.geometry.dispose()}},b5=new E(0,1,0),x5=new tn().setFromAxisAngle(b5,Math.PI),S5=(e,t,n)=>Math.max(t,Math.min(n,e)),C5=class extends M{constructor(){super(),this.origin=new M,this.head=new ut,this.camera=new Et(70,1,.045,1700),this.origin.add(this.head,this.camera),this.add(this.origin),this.comfort=!0,this.pitch=0,this.roll=0,this.needsCentre=!0,this.direction=new E,this.rotation.order=`YXZ`}follow(e,t,n,r){this.position.copy(t),e.localToWorld(this.position);let i=this.comfort?0:S5(e.rotation.x*.78,-.37,.37),a=this.comfort?0:S5(e.rotation.z*.55,-.27,.27),o=r?1:-Math.expm1(-Math.min(n,.15)*10);this.pitch+=(i-this.pitch)*o,this.roll+=(a-this.roll)*o,this.rotation.set(this.pitch,e.rotation.y,this.roll,`YXZ`),this.quaternion.multiply(x5)}track(e){if(this.head.position.copy(e.position),this.head.quaternion.copy(e.orientation),this.needsCentre){let e=this.direction.set(0,0,-1).applyQuaternion(this.head.quaternion),t=Math.atan2(-e.x,-e.z);if(e.x**2+e.z**2<.001){let e=this.direction.set(1,0,0).applyQuaternion(this.head.quaternion);t=Math.atan2(-e.z,e.x)}this.origin.quaternion.setFromAxisAngle(b5,-t),this.origin.position.copy(this.head.position).negate().applyQuaternion(this.origin.quaternion),this.needsCentre=!1}this.head.updateWorldMatrix(!0,!1)}},w5=[`index`,`middle`,`ring`,`pinky`].map(e=>[`proximal`,`intermediate`,`distal`,`tip`].map(t=>e+`-finger-`+(t===`tip`?t:`phalanx-`+t))),T5=[[`thumb-metacarpal`,`thumb-phalanx-proximal`,`thumb-phalanx-distal`,`thumb-tip`],...w5],E5=[`wrist`,...T5.flat()],e7=new P(`#394b55`),t7=new P(`#79909b`),n7=new P(`#66dec2`),r7=new P(`#ff995e`),i7=new E(0,1,0),a7=2+T5.length*3;function o7(e){let t=[],n=new Map;for(let r of E5){let i=e.hand.get(r);i&&(t.push(i),n.set(r,new E))}return{source:e,spaces:t,points:n,transforms:new Float32Array(t.length*16)}}function s7(e,t,n){let{spaces:r,transforms:i,points:a}=e;try{if(typeof t.fillPoses==`function`){t.fillPoses(r,n,i);let e=0;for(let t of a.values())t.fromArray(i,16*e+12),e++}else{let e=0;for(let i of a.values()){let a=t.getJointPose(r[e++],n)?.transform.position;a?i.copy(a):i.set(NaN,NaN,NaN)}}return!0}catch{return!1}}var c7=e=>e&&Number.isFinite(e.x+e.y+e.z),l7=class{constructor(e){let t=this.mesh=new O(new ye(1,10,6),new ge({roughness:.82}),2*a7);t.name=`Rennhandschuhe`,t.frustumCulled=!1,t.visible=!1,t.count=0,t.instanceMatrix.setUsage(be),t.setColorAt(0,e7),t.instanceColor.setUsage(be),this.cache={},this.part=new ut,this.across=new E,this.ahead=new E,this.normal=new E,this.basis=new k,e.add(t)}stamp(e){let t=this.mesh.count++;this.part.updateMatrix(),this.mesh.setMatrixAt(t,this.part.matrix),this.mesh.setColorAt(t,e)}hand(e,t){let n=e.points.get(`wrist`);if(!c7(n))return;let r=this.part,i=e.points.get(w5[0][0]),a=e.points.get(w5[3][0]);if(c7(i)&&c7(a)){this.across.subVectors(i,a),this.ahead.copy(i).add(a).multiplyScalar(.5).sub(n);let e=this.across.length(),t=this.ahead.length();e>.012&&e<.13&&t>.02&&t<.18&&(this.across.normalize(),this.normal.crossVectors(this.across,this.ahead).normalize(),this.ahead.crossVectors(this.normal,this.across).normalize(),this.basis.makeBasis(this.across,this.ahead,this.normal),r.quaternion.setFromRotationMatrix(this.basis),r.position.copy(n).addScaledVector(this.ahead,t*.53),r.scale.set(e*.67,t*.58,e*.29),this.stamp(e7),r.position.copy(n).addScaledVector(this.ahead,t*.07),r.scale.set(e*.57,t*.2,e*.27),this.stamp(t7))}for(let n=0;n<T5.length;n++){let i=T5[n];for(let a=1;a<i.length;a++){let o=e.points.get(i[a-1]),s=e.points.get(i[a]);if(!c7(o)||!c7(s))continue;this.ahead.subVectors(s,o);let c=this.ahead.length();if(c<.001||c>.11)continue;let l=(n===0?.011:n===4?.008:.0095)*(1-.065*a);r.position.copy(o).lerp(s,.5),r.quaternion.setFromUnitVectors(i7,this.ahead.multiplyScalar(1/c)),r.scale.set(l,c*.52+l*.43,l),this.stamp(a===3&&n<=2?t:e7)}}}update(e,t,n){let r=this.mesh;r.count=0;for(let r of[`left`,`right`]){let i=n?.[r];if(!i?.hand){this.cache[r]=null;continue}this.cache[r]?.source!==i&&(this.cache[r]=o7(i));let a=this.cache[r];s7(a,e,t)&&this.hand(a,r===`right`?n7:r7)}r.visible=r.count>0,r.visible&&(r.instanceMatrix.needsUpdate=!0,r.instanceColor.needsUpdate=!0)}dispose(){this.cache={},this.mesh.removeFromParent(),this.mesh.dispose(),this.mesh.geometry.dispose(),this.mesh.material.dispose()}},u7=[`plant-palm`,`plant-bush`,`plant-leaf`,`plant-grass`,`rocks`],d7={coast:u7,canyon:[`plant-quiver`,`plant-bush`,`plant-grass`,`rocks`,`canyon`,`canyon.d`],neon:[],"tidal-viaduct":u7.slice(1),"summit-run":[`plant-fir`,`plant-bush`,`plant-grass`,`rocks`],"caldera-rift":[`rocks`,`lava.d`],"midnight-express":[]};function f7(e,t,n,r){let i=wh[t]??wh[e];return[`clouds`,`roadwear.s`,`car-`+n,...ml(e,t).flatMap(e=>[e+`.c`,e+`.s`]),...i?[`land-`+i,`land-`+i+`.d`]:[],...d7[t]??d7[e]??u7].flatMap(e=>{if(r&&e===`plant-grass`)return[];let t=`tex/`+e,n=t+`.m`;return[r&&fr[n]?n:t,`models/`+e].filter(e=>fr[e])})}var p7=new Set,m7=(...e)=>f7(...e).every(e=>p7.has(e));async function h7(...e){navigator.connection?.saveData||(await xr().catch(()=>{}),await Promise.allSettled(f7(...e).filter(e=>!p7.has(e)).map(async e=>{await xr(e),p7.add(e)})))}var g7=Sn({WorldView:()=>w7,isWarm:()=>m7,portable:()=>x7,startQuality:()=>C7,warmCourse:()=>h7}),$=(e,t,n)=>Math.max(t,Math.min(n,e)),_7=(e,t)=>Number.isFinite(e)?e:t,v7=e=>!e.ghost&&e.grounded!==!1&&(e.wheelMask??15)===15,y7=(e=0,t=0,n=0)=>new E(e,t,n);function b7(){let e=new vt(588,588);e.rotateX(-Math.PI/2);let t=new pn({transparent:!0,depthWrite:!1,side:2,uniforms:{...ir(),line:{value:new P(`#d9fff4`)},ground:{value:new P(`#102f41`)},cell:{value:12}},vertexShader:`varying vec2 vGrid;uniform float cell;void main(){vGrid=position.xz/cell;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`varying vec2 vGrid;uniform vec3 line,ground;
    #define PLAIN_COLOUR
    #include <fog_pars_fragment>
    void main(){
    vec2 uv=abs(fract(vGrid)-.5)/max(fwidth(vGrid),vec2(.0001));
    float edge=1.-smoothstep(.30,1.45,min(uv.x,uv.y));
    gl_FragColor=vec4(mix(ground,line,edge),mix(.16,.65,edge));
    #include <colorspace_fragment>
    }`}),n=new F(e,t);return n.userData.ownsGeo=!0,n.userData.ownsMat=!0,n}var x7=()=>matchMedia(`(pointer:coarse)`).matches||/OculusBrowser|PicoBrowser/i.test(navigator.userAgent),S7;function C7(e=`auto`){if(e!==`auto`||x7())return e;if(S7===void 0){let e=document.createElement(`canvas`).getContext(`webgl2`),t=e?.getParameter(e.RENDERER)??``;if(/^WebKit/.test(t)){let n=e.getExtension(`WEBGL_debug_renderer_info`);n&&(t=e.getParameter(n.UNMASKED_RENDERER_WEBGL))}S7=/swiftshader|llvmpipe|softpipe|basic render/i.test(t),e?.getExtension(`WEBGL_lose_context`)?.loseContext()}return S7?`low`:e}var w7=class{constructor(e,{theme:t=`coast`,quality:n=`auto`,weather:r=`dynamic`}={}){this.container=e;let i=document.createElement(`canvas`),a=n!==`low`||!matchMedia(`(pointer:coarse)`).matches,o=i.getContext(`webgl2`,{alpha:!1,antialias:a,powerPreference:`high-performance`});if(!o)throw Error(S(`WebGL 2 ist auf diesem Gerät oder in diesem Browser nicht verfügbar. Bitte die Grafikbeschleunigung aktivieren.`));this.renderer=new _t({canvas:i,context:o,antialias:a,alpha:!1}),i.style.cssText=`display:block;width:100%;height:100%;touch-action:var(--garage-touch,none);user-select:none;-webkit-user-select:none`,i.setAttribute(`aria-label`,S(`Dreidimensionale Spielansicht`)),e.append(i),this.renderer.outputColorSpace=Se,this.hdr=!!o.getExtension(`EXT_color_buffer_float`)||!!o.getExtension(`EXT_color_buffer_half_float`),this.scene=new nt,this.camera=new Et(52,1,.12,2600),this.xrMount=new C5,this.xrOrigin=this.xrMount.origin,this.xrHead=this.xrMount.head,this.xrCamera=this.xrMount.camera,this.xrHandWheelAngle=null,this.xrHandSources=null,this.xrGloves=null,this.xrMount.visible=!1,this.scene.add(this.xrMount),this.eyeWorld=y7(),this.onXRSpaceReset=()=>this.recenterXR(),this.onXREnd=()=>this.restoreFlatView(),this.renderer.info.autoReset=!1,this.downloads=new yr,this.p=new xi(new ei(this.renderer,x7()||n===`low`)),this.sun=new mn(0xffffff,2.4),this.sun.position.set(-40,77,24),this.renderer.shadowMap.type=1,this.renderer.shadowMap.enabled=!0,this.scene.add(this.sun,this.sun.target),this.lamplight=new li,this.sunShadow=new yc(this.sun,this.scene),this.forward=y7(),this.weatherTime=this.completeFrames=0,this.grid=b7(),this.scene.add(this.grid),this.cars=new Map,this.viewerHeadlights=[wa(),wa()],this.tiles=[],this.selection=new Set,this.orbitState={x:0,y:0,z:36,radius:100,angle:2.36,elevation:.94,top:!1},this.garageAngle=.71,this.garageElevation=.27,this.garageRadius=7.2,this.mode=`editor`,this.target=``,this.cameraStyle=0,this.driverRig=null,this.obscuredCars=new Set,this.driverPitch=0,this.driverRoll=0,this.resetChase=!0,this.chaseYaw=0,this.chaseHeight=0,this.boomFraction=1,this.chaseRespawns=-1,this.ray=new nn,this.ndc=new xt,this.groundPlane=new an(y7(0,1,0)),this.planePoint=y7(),this.tmp=y7(),this.aim=y7(),this.desired=y7(),this.level=0,this.firstTrack=!0,this.lastObstaclesTick=-1/0,this.setTheme(t),this.setWeather(r),this.setQuality(n),this.setLevel(0),this.linked=new WeakSet,this.resize=new ResizeObserver(()=>this.fit()),this.resize.observe(e),this.setMode(`editor`),this.fit(),this.editorCamera()}setTheme(e,t=!0){if(e=eg[e]?e:`coast`,this.theme===e)return;this.theme=e;let n=eg[e];Ti(this.scenery?.group),this.scenery=tg(this.p,e),this.probe?this.probe.setSky(this.scenery.dome):this.probe=new hc(this.renderer,this.scenery.dome),this.scene.add(this.scenery.group),this.scenery.group.visible=this.mode!==`garage`,this.scene.fog=new T(n.fog,e===`neon`?.002:.00165),this.scene.background=new P(n.horizon),this.skyCycle=new ac(e,n),this.course&&t&&this.setTrack(this.tiles)}setWeather(e=`dynamic`){this.weatherMode=e,this.conditions=pi(e,this.theme,this.weatherTime)}setQuality(e=`auto`){this.quality=[`auto`,`low`,`medium`,`high`].includes(e)?e:`auto`;let t=x7(),n={low:.75,medium:1.15,high:t?1.6:1.9,auto:t?1.1:1.45};this.cap=n[this.quality],this.autoDetail=t?`low`:`medium`,this.detail=this.quality===`auto`?this.autoDetail:this.quality;let r=t&&this.quality===`auto`?n.low:this.cap;this.drawScale=Math.min(devicePixelRatio||1,r),this.comfortScale=1/0,this.updateCarLOD(),this.fpsSum=0,this.fpsCount=0,this.fit()}updateShadows(e,t){this.shadowSize=e===`high`?2560:e===`medium`?2048:0,t&&this.forward.set(Math.sin(t.car.rotation.y),0,Math.cos(t.car.rotation.y)),this.sunShadow.update(this.shadowSize,t?.car.position,this.forward,this.quality!==`low`)}updateCarLOD(){let e=this.detail===`low`?25:55;this.carDetailDistance=Math.min(e,this.xrDetailDistance??1/0);for(let{car:e}of this.cars.values())e.levels[1].distance=this.carDetailDistance}fit(){if(this.xrSession||this.renderer.xr.isPresenting)return;let{clientWidth:e,clientHeight:t}=this.container;if(!e||!t)return;let{domElement:n}=this.renderer,{width:r,height:i}=n;this.renderer.setDrawingBufferSize(e,t,this.drawScale||1),(n.width!==r||n.height!==i)&&(this.held=0),this.needsRedraw=!0,this.camera.aspect=e/t,this.camera.updateProjectionMatrix()}setTrack(e,t=null){this.tyreMarks?.clear(),this.motion?.clear(),this.tiles=Array.isArray(e)?e:[],Ti(this.course?.group),this.p.lamps.length=0,this.completeFrames=0;let n=i(t);this.p.stack=hl(this.p,this.theme,n?.theme===this.theme?t:null),this.surroundings=Ex(this.p,this.tiles,this.theme,t);let r=this.surroundings?t:null;if(this.scenery.showLand(r),this.scenery.showBackdrop(!this.surroundings),this.scenery.water){let e=this.scenery.water.material.uniforms;e.coastalCourse.value=+!!this.surroundings,this.scenery.water.userData.settle(this.tiles,this.theme,this.surroundings?.shores??this.scenery.shores,ms(this.theme,r).sea),this.surroundings&&Tc(this)}this.course=S_(this.p,this.tiles,this.theme,{official:!!this.surroundings}),this.shelters=null,this.surroundings&&this.course.group.add(this.surroundings.group);let a=y0(this.p,this.tiles,r,this.theme);if(a&&this.course.group.add(a),this.lamplight.bake(this.p.lamps,this.tiles,this.shelters=e5(this.tiles),this.theme,this.p.store?.light),wi(this.course.group),this.course.surface.material.shadowSide=2,gl(this.p,this.p.stack),this.skyCycle.setPalette(b0(eg[this.theme],r)),this.scene.add(this.course.group),this.course.group.visible=this.mode!==`garage`,this.lastObstaclesTick=-1/0,this.previewTile?(this.previewKey=null,this.setPreview(this.previewTile,this.valid)):this.updateMarks(),this.firstTrack&&this.tiles.length){let e=this.tiles.map(e=>e.x*12),t=this.tiles.map(e=>e.z*12),n=Math.min(...e),r=Math.min(...t),i=Math.max(...e),a=Math.max(...t);Object.assign(this.orbitState,{x:(n+i)/2,z:(r+a)/2,radius:$(Math.max(i-n,a-r)*1.04+22,36,410)}),this.firstTrack=!1}}setMode(e){this.leaveCockpit(),this.tyreMarks?.clear(),this.motion?.clear(),this.gridRemaining=this.finishElapsed=this.speedZoom=0,e===`drive`&&!this.tyreMarks&&(this.tyreMarks=new l5,this.scene.add(this.tyreMarks.mesh)),this.mode=e,this.held=0,this.resetChase=!0,this.scenery.group.visible=e!==`garage`,this.course&&(this.course.group.visible=e!==`garage`),this.grid.visible=e===`editor`,this.markGroup&&(this.markGroup.visible=e===`editor`),this.preview&&(this.preview.group.visible=e===`editor`),e===`garage`&&!this.garage&&(this.garage=d_(this.p),this.scene.add(this.garage)),this.garage&&(this.garage.visible=e===`garage`);for(let t of this.cars.values())t.suspension=null,t.travel=0,t.car.visible=e!==`editor`,t.shadow.visible=t.car.visible&&v7(t.spec);e===`garage`&&cc(this),this.camera.fov=e===`editor`?46:e===`garage`?38:61,this.camera.updateProjectionMatrix()}setCars(e){let t=new Set;for(let n of e??[]){if(!Number.isFinite(n.x)||!Number.isFinite(n.z))continue;let e=n.id??`local`,r=[n.model,n.color,n.ghost].join(`/`);t.add(e);let i=this.cars.get(e);if(i?.signature!==r){this.tyreMarks?.forget(e),i&&(Ti(i.car),i.shadow.removeFromParent());let t=new ue,a=lo(this.p,n.model,n.color,!!n.ghost);t.addLevel(a,0),t.addLevel(mo(this.p,a,!!n.ghost),this.carDetailDistance,.1),n.ghost||wi(t),this.scene.add(t);let o=new F(this.p.geometry(`plane`),ri(this.p));o.scale.set(3.35,1,5.25).multiplyScalar(a.userData.model===`kart`?.72:1),o.renderOrder=1,this.scene.add(o);let s=n.ghost?null:Ta(this.p,a.userData.model);s&&a.userData.chassis.add(s),i={car:t,shadow:o,halo:s,signature:r},this.cars.set(e,i)}let a=i.car;a.position.set(n.x,_7(n.y,0),n.z),a.rotation.set(_7(n.pitch,0),_7(n.yaw,0),_7(n.roll,0),`YXZ`),co(a.levels[0].object,n),go(a.levels[1].object,n),a.visible=this.mode!==`editor`,i.spec=n,i.halo&&(i.halo.material.uniforms.braking.value=Ca(n)),i.shadow.visible=a.visible&&v7(n),i.shadow.position.set(n.x,_7(n.y,0)+.045,n.z),i.shadow.rotation.set(a.rotation.x,a.rotation.y,0,`YXZ`)}for(let[e,n]of this.cars)t.has(e)||(this.tyreMarks?.forget(e),Ti(n.car),n.shadow.removeFromParent(),this.cars.delete(e))}setTarget(e){e!==this.target&&(this.resetChase=!0),this.target=e}setGarage(e,t,n=!1){this.mode!==`garage`&&this.setMode(`garage`),this.setCars([{id:`display`,x:0,y:.015,z:0,yaw:.04,model:e,color:t}]),this.setTarget(`display`),n&&!this.garageCockpit?(this.garageLookYaw=0,this.garageLookPitch=-.15):!n&&this.garageCockpit&&(this.leaveCockpit(),this.camera.fov=38,this.camera.updateProjectionMatrix()),this.garageCockpit=n}setEffects(e,t){this.reduced=!!e,this.shake=!!t}async beginXR(e,{comfort:t=!0,quality:n=`balanced`}={}){if(this.disposed||this.xrSession)throw Error(S(`VR-Ansicht ist bereits geöffnet oder beendet.`));let r=this.renderer.xr;this.xrSession=e,this.xrDetailDistance=n===`quality`?45:n===`performance`?16:28,this.updateCarLOD(),this.setXRComfort(t),this.recenterXR(),this.resetChase=!0,this.xrMount.visible=!0,this.xrMount.position.copy(this.camera.position),this.xrMount.quaternion.copy(this.camera.quaternion),r.addEventListener(`sessionend`,this.onXREnd),r.enabled=!0,r.setReferenceSpaceType(`local`),r.setFramebufferScaleFactor(n===`quality`?1:n===`performance`?.72:.85),r.setFoveation(n===`quality`?.35:n===`performance`?.85:.65);try{if(await r.setSession(e),this.disposed||this.xrSession!==e)throw Error(S(`Die VR-Sitzung wurde beendet.`));if(this.xrSpace=r.getReferenceSpace(),this.xrSpace.addEventListener(`reset`,this.onXRSpaceReset),e.supportedFrameRates?.includes(72)&&e.updateTargetFrameRate)try{await e.updateTargetFrameRate(72)}catch{}}catch(t){if(r.getSession()===e)try{await e.end()}catch{}throw this.xrSession===e&&this.restoreFlatView(),t}}recenterXR(){this.xrMount.needsCentre=!0}setXRComfort(e){this.xrMount.comfort=e!==!1}restoreFlatView(){this.renderer.xr.removeEventListener(`sessionend`,this.onXREnd),this.xrSpace?.removeEventListener(`reset`,this.onXRSpaceReset),this.xrSpace=null,this.xrSession=null,this.xrDetailDistance=null,this.updateCarLOD(),this.xrTarget?.dispose(),this.xrTarget=null,this.xrMount.visible=!1,this.renderer.xr.enabled=!1,this.xrHandWheelAngle=null,this.xrHandSources=null,this.xrGloves?.dispose(),this.xrGloves=null,this.leaveCockpit(),this.resetChase=!0,this.disposed||this.fit()}cycleCamera(){return this.cameraStyle=[2,0,1][this.cameraStyle],this.resetChase=!0,[S(`Verfolgerkamera`),S(`Weite Verfolgerkamera`),S(`Fahrersicht`)][this.cameraStyle]}getCameraState(){return{...this.orbitState}}restoreCameraState(e){if(!e)return;let t=this.orbitState;t.x=$(_7(e.x,t.x),-315,315),t.y=$(_7(e.y,t.y),0,32),t.z=$(_7(e.z,t.z),-315,315),t.radius=$(_7(e.radius,t.radius),12,590),t.elevation=$(_7(e.elevation,t.elevation),.19,1.53),t.angle=_7(e.angle,t.angle),t.top=!!e.top}setTop(e){this.orbitState.top=!!e}resetReplayCamera(){this.replayOrbit={angle:0,elevation:.32,radius:7.2},this.resetChase=!0}orbit(e,t){if(this.replayOrbit){this.replayOrbit.angle-=e*.008,this.replayOrbit.elevation=$(this.replayOrbit.elevation+t*.006,.08,1.35);return}if(this.mode===`garage`){if(this.garageCockpit){this.garageLookYaw=$(this.garageLookYaw+e*.006,-1.5,1.5),this.garageLookPitch=$(this.garageLookPitch+t*.006,-.6,.45);return}this.garageAngle-=e*.009,this.garageElevation=$(this.garageElevation+t*.006,.04,1.25);return}let n=this.orbitState;n.angle-=e*.007,Math.abs(t)>0&&(n.top=!1,n.elevation=$(n.elevation+t*.007,.19,1.53))}pan(e,t){let n=this.orbitState,r=n.radius*.96/Math.max(1,this.container.clientHeight),i=n.top?0:n.angle,a=Math.cos(i),o=Math.sin(i),s=n.top?1:1/Math.max(.42,Math.sin(n.elevation));n.x=$(n.x-r*(e*a+t*o*s),-315,315),n.z=$(n.z-r*(-e*o+t*a*s),-315,315)}zoom(e){!Number.isFinite(e)||e<=0||(this.replayOrbit?this.replayOrbit.radius=$(this.replayOrbit.radius*e,3.4,14):this.mode===`garage`?this.garageRadius=$(this.garageRadius*e,4.3,13):this.orbitState.radius=$(this.orbitState.radius*e,12,590))}setLevel(e){this.level=$(_7(e,0),0,8),this.grid.position.y=this.level*3+.055}setProtected(e){this.protected!==!!e&&(this.protected=!!e,this.updateMarks())}setSelection(e){let t=new Set(e??[]);this.selection.size===t.size&&[...t].every(e=>this.selection.has(e))||(this.selection=t,this.updateMarks())}setPreview(e,t=!0){let n=e?[e.type,e.x,e.z,e.h,e.rot,!!t].join(`.`):``;this.previewKey!==n&&(this.previewKey=n,Ti(this.preview?.group),this.preview=null,this.previewTile=e,this.valid=t,e&&r[e.type]&&(this.preview=S_(this.p,[e],this.theme,{preview:!0,neighbours:this.tiles,valid:t}),this.scene.add(this.preview.group),this.preview.group.position.y=.048,this.preview.group.visible=this.mode===`editor`),this.updateMarks())}updateMarks(){Ti(this.markGroup),this.markGroup=t1(this.p,this.tiles,this.selection,this.protected,this.previewTile,this.valid),this.scene.add(this.markGroup),this.markGroup.visible=this.mode===`editor`}pick(e,t,n=0){let r=this.renderer.domElement.getBoundingClientRect();if(this.ndc.set((e-r.left)/r.width*2-1,1-(t-r.top)/r.height*2),this.camera.updateMatrixWorld(!0),this.ray.setFromCamera(this.ndc,this.camera),this.groundPlane.constant=-n*3,!this.ray.ray.intersectPlane(this.groundPlane,this.planePoint))return null;let i=Math.round(this.planePoint.x/12),a=Math.round(this.planePoint.z/12),o=this.course?.surface.geometry.attributes.position.count?this.ray.intersectObject(this.course.surface,!1)[0]:null;return{x:i,z:a,id:o?this.course.triangleIds[o.faceIndex]:null}}editorCamera(){let e=this.orbitState,t=e.top,n=t?Math.PI/2-1e-4:e.elevation,r=t?0:e.angle;this.aim.set(e.x,e.y+this.level*3,e.z),this.camera.position.set(e.radius*Math.cos(n)*Math.sin(r),e.radius*Math.sin(n),e.radius*Math.cos(n)*Math.cos(r)).add(this.aim),this.camera.lookAt(this.aim)}leaveCockpit(){if(this.driverRig){va(this.driverRig,this.p,!1),this.driverRig=null;for(let e of this.obscuredCars)e.car.visible=!0;this.obscuredCars.clear(),this.camera.up.set(0,1,0),this.camera.fov=61,this.camera.near=.12,this.camera.updateProjectionMatrix(),this.resetChase=!0}}driverCamera(t,n,r,i){let{car:a,spec:o}=t,s=a.levels[0].object;this.driverRig!==s&&(this.leaveCockpit(),this.resetChase=!0,this.driverRig=s,va(s,this.p,!0),co(s,o),this.camera.fov=67,this.camera.near=.065,this.camera.updateProjectionMatrix());let c=this.resetChase||(o.respawns??0)!==this.chaseRespawns;this.resetChase=!1,this.chaseRespawns=o.respawns??0;let l=this.camera.position.copy(s.userData.driverEye);this.shake&&!this.reduced&&(l.y+=t.travel||0),a.localToWorld(l);let u=a.rotation.y,d=Math.sin(u),f=Math.cos(u),p=a.rotation.x*.84;if(i?.grid){if(o.grounded!==!1){let t=e(i,a.position.x+d*5,a.position.z+f*5,a.position.y+2.1,r);t&&Math.abs(t.y-a.position.y)<2.1&&(p+=(-Math.atan2(t.y-a.position.y,5)-p)*.28)}let t=e(i,l.x,l.z,Math.max(l.y,a.position.y+.3),r);t&&(l.y=Math.max(l.y,t.y+.2))}p=$(p+.05,-.48,.49);let m=$(a.rotation.z*(this.reduced?.16:.43),-.23,.23),h=c?1:-Math.expm1(-n*12);this.driverPitch+=(p-this.driverPitch)*h,this.driverRoll+=(m-this.driverRoll)*h;let g=Math.sin(this.driverRoll);this.camera.up.set(-f*g,Math.cos(this.driverRoll),d*g),this.aim.set(d,-Math.tan(this.driverPitch),f).add(l),this.camera.lookAt(this.aim),this.hideOverlappingCars(t,l,this.camera.near)}hideOverlappingCars(e,t,n){for(let e of this.obscuredCars)e.car.visible=!0;this.obscuredCars.clear();for(let r of this.cars.values()){if(r===e||r.car.position.distanceToSquared(t)>10)continue;let i=r.car.worldToLocal(this.tmp.copy(t)),a=r.car.levels[0].object;i.y-=a.userData.chassis.position.y,a.userData.chassisBounds.distanceToPoint(i)<=n&&(r.car.visible=!1,this.obscuredCars.add(r))}}updateXRView(e,t){let n=this.renderer.xr.getReferenceSpace(),r=n&&t?.getViewerPose(n);if(!r)return!1;let i=this.cars.get(this.target)??this.cars.values().next().value;if(i&&this.mode===`drive`){let t=i.car.levels[0].object;this.driverRig!==t&&(this.leaveCockpit(),this.driverRig=t,va(t,this.p,!0),co(t,i.spec));let n=t.userData.steeringWheel;n&&(n.rotation.z=Number.isFinite(this.xrHandWheelAngle)?this.xrHandWheelAngle:-(i.spec.steerAngle||0)*3.2);let r=i.spec.respawns??0;this.xrMount.follow(i.car,t.userData.driverEye,e,this.resetChase||r!==this.chaseRespawns),this.resetChase=!1,this.chaseRespawns=r}return this.xrMount.track(r.transform),(this.xrHandSources?.left||this.xrHandSources?.right)&&(this.xrGloves??=new l7(this.xrOrigin)),this.xrGloves?.update(t,n,this.xrHandSources),this.eyeWorld.setFromMatrixPosition(this.xrHead.matrixWorld),i&&this.hideOverlappingCars(i,this.eyeWorld,.085),!0}speedFov(e,t,n,r){let i=we.smoothstep(e||0,16,48);this.reduced||this.replayOrbit||this.gridRemaining>0?this.speedZoom=0:r?this.speedZoom=i:this.speedZoom+=(i-this.speedZoom)*-Math.expm1(-4.5*t);let a=n?67+6*this.speedZoom:61+12*this.speedZoom;Math.abs(this.camera.fov-a)>.001&&(this.camera.fov=a,this.camera.updateProjectionMatrix())}driveCamera(t,n,r){let i=this.cars.get(this.target)??this.cars.values().next().value;if(!i){this.leaveCockpit();return}let a=this.reduced?0:we.smoothstep(this.gridRemaining,.55,3),o=i.spec,s=this.resetChase||(o.respawns??0)!==this.chaseRespawns;if(this.cameraStyle===2&&!a){this.driverCamera(i,t,n,r),this.speedFov(o.speed,t,!0,s);return}this.leaveCockpit(),this.speedFov(o.speed,t,!1,s);let c=_7(o.yaw,0),l=this.cameraStyle===1,u=this.reduced?0:we.smoothstep(this.finishElapsed,0,2.1),d=Math.max(a,u);if(s)this.chaseYaw=c,this.chaseHeight=o.y,this.boomFraction=1;else{let e=c-this.chaseYaw,n=this.reduced||this.replayOrbit?14:l?16:20;this.chaseYaw+=Math.atan2(Math.sin(e),Math.cos(e))*-Math.expm1(-t*n);let r=this.chaseHeight-o.y;this.chaseHeight=o.y+$(r*Math.exp(-t*12),-.45,.45)}this.resetChase=!1,this.chaseRespawns=o.respawns??0;let f=this.replayOrbit,p=o.slot%2?-1:1,m=this.chaseYaw+(f?.angle??p*(2.48*a-2.05*u)),h=Math.sin(m),g=Math.cos(m),_=$(5/this.camera.aspect,5.15,11),v=f?f.radius*Math.cos(f.elevation):we.lerp(l?9.8:6.75,_,d),y=f?.68+f.radius*Math.sin(f.elevation):we.lerp(l?5.65:3.03,1.32,d)+Math.sin(a*Math.PI)*1.35,b=f?0:6*(1-we.smoothstep(d,0,.42));this.desired.set(o.x-h*v,this.chaseHeight+y,o.z-g*v),this.aim.set(o.x+h*b,this.chaseHeight+.68,o.z+g*b),!this.reduced&&this.shake&&(this.desired.y+=(i.travel||0)*2.7);let x=n-_7(o.hitTick,-1e3);!this.reduced&&this.shake&&x>=0&&x<15&&(this.desired.y+=Math.sin(x*2)*.1*(1-x/15));{let i=this.tmp.set(o.x,o.y+1.2,o.z),a=y7().subVectors(this.desired,i),s=a.length();this.ray.set(i,a.normalize()),this.ray.far=s;let c=s;for(let{tile:e,boxes:t}of this.course?.staticOccluders??[])if(!(Math.abs(e.x*12-o.x)>25||Math.abs(e.z*12-o.z)>25))for(let e of t){let t=this.ray.ray.intersectBox(e,this.planePoint);t&&(c=Math.min(c,i.distanceTo(t)))}for(let{tile:e,meshes:t}of this.course?.obstacles??[])if(!(Math.abs(e.x*12-o.x)>25||Math.abs(e.z*12-o.z)>25)&&![`fan`,`jumpPad`,`hazard`].includes(e.type))for(let e of t){e.updateWorldMatrix(!0,!1);let t=this.ray.intersectObject(e,!1)[0];t&&(c=Math.min(c,t.distance))}if(r?.grid)for(let t=.4;t<c;t+=.35){let o=i.x+a.x*t,s=i.y+a.y*t,l=i.z+a.z*t,u=e(r,o,l,s+.42,n);if(u&&s<u.y+.08){c=t;break}}this.ray.far=1/0;let l=c<s?Math.max(.25,c-.28)/s:1;this.boomFraction=f&&t===0?l:Math.min(l,this.boomFraction+(l-this.boomFraction)*-Math.expm1(-t*6)),this.desired.copy(i).addScaledVector(a,s*this.boomFraction)}if(this.camera.position.copy(this.desired),this.camera.lookAt(this.aim),this.camera.fov>61){let e=Math.atan2(y-.7,v)-Math.atan2(y-.68,v+b),t=Math.tan(this.camera.fov*Math.PI/360)/Math.tan(61*Math.PI/360);this.camera.rotateX(Math.atan(Math.tan(e)*t)-e)}}alignOverturnedCars(e){if(e?.terrain||e?.sceneryGround)for(let{car:t,spec:n}of this.cars.values()){if(!t.visible||(t.position.y=_7(n.y,0),Math.cos(n.roll||0)*Math.cos(n.pitch||0)>=.72))continue;let r=m(e,n.x,n.z);if(!r||t.position.y>r.y+3.5)continue;let i=t.levels[0].object,a=0;for(let r of i.userData.rolloverProfile){this.tmp.copy(r),this.tmp.y+=n.spring||0,this.tmp.applyQuaternion(t.quaternion).add(t.position);let i=m(e,this.tmp.x,this.tmp.z);i&&(a=Math.max(a,i.y-this.tmp.y))}t.position.y+=a}}alignTyres(t,n){if(!t?.grid)return;let r=this.renderer.xr.isPresenting?this.eyeWorld:this.camera.position,i=this.carDetailDistance**2;for(let{car:a,spec:o,travel:s}of this.cars.values()){if(!a.visible||r.distanceToSquared(a.position)>i)continue;let c=a.levels[0].object;this.tmp.set(0,1,0).applyQuaternion(a.quaternion);let l=this.tmp.x,u=this.tmp.y,d=this.tmp.z;for(let{knuckle:r,radius:i}of c.userData.wheels){let{x:s,z:c}=r.position,f=(s<0?1:4)*(c<0?1:2),p=o.grounded!==!1&&(o.wheelMask??15)&f,m=-.085;if(u>.35){let f=x(o,s,c),h=e(t,f.x,f.z,f.y+(p?.4:.08),n);if(h){let e=-h.sx,t=-h.sz,n=this.tmp.set(1,0,0).applyQuaternion(r.quaternion).applyQuaternion(a.quaternion),o=e*n.x+n.y+t*n.z,s=e*l+u+t*d,c=Math.sqrt(Math.max(0,1+e**2+t**2-o**2));if(s>.35){let e=i*c+.16*Math.abs(o);m=$((h.y-f.y+e)/s-i,p?-.12:-.085,.21)}}}r.position.y=i+m}so(c);let{chassis:f,chassisBounds:p}=c.userData;if(f.position.y=(o.spring||0)+(s||0),u>.35&&(s||Math.abs(a.rotation.x)>.08||o.onTerrain)){let r=Math.sin(f.rotation.x),i=Math.cos(f.rotation.x),a=0;for(let s of[p.min.x,0,p.max.x])for(let c of[p.min.z,0,p.max.z]){let m=p.min.y*i-c*r+f.position.y,h=p.min.y*r+c*i,g=x(o,s,h,void 0,m),_=e(t,g.x,g.z,g.y+.3,n);if(_){let e=u-l*_.sx-d*_.sz;e>.35&&(a=Math.max(a,(_.y-g.y)/e))}}f.position.y+=a}}}updateRoad(e,t,n,r){if(this.mode===`garage`){let e=this.garage.userData.floor;if(this.garage.userData.look(this.camera),e.material.userData.weather.hasMirror.value=!1,this.p.store.light||this.garageCockpit||this.renderer.xr.isPresenting)return;this.reflection??=new Ec(this.renderer),this.reflection.draw({...this,course:{surface:e},tyreMarks:{mesh:{}}},e.position,{y:0,sx:0,sz:0});return}e!==`high`&&this.reflection&&(this.reflection.dispose(),this.reflection=null);let i=this.scenery.water?.material.uniforms;if(i&&(i.hasMirror.value=!1,i.mirror.value=null),!this.course)return;let a=this.course.surface.material.userData.weather;if(a.hasMirror.value=!1,a.mirror.value=null,a.tailLight.value=0,this.sheltered=!1,!t)return;let{car:o,spec:s}=t,{x:c,y:l,z:u}=o.position,d=n?.grid&&_(n,c,u,l+.45,r);if(this.sheltered=d?.tile.type===`tunnel`,!this.sheltered){if(!this.conditions.wet)e===`high`&&i?.coastalCourse.value&&(this.reflection??=new Ec(this.renderer),this.reflection.draw(this,o.position));else{if(!s.ghost&&s.grounded!==!1){let e=ya[o.levels[0].object.userData.model];o.localToWorld(a.tailLeft.value.set(-e.x,.25,e.rear-.25)),o.localToWorld(a.tailRight.value.set(e.x,.25,e.rear-.25)),a.tailLight.value=Ca(s)?.34:.095}e===`high`&&s.grounded!==!1&&d&&Math.abs(d.y-l)<.55&&(this.reflection??=new Ec(this.renderer),this.reflection.draw(this,o.position,d))}}}sprayOf(e){if(!e.spray){let t=e.car.levels[0].object;t.add(e.spray=Cc(this.p,t.userData.wheels))}return e.spray}updateSpray(e,t){for(let n of this.cars.values()){let{spec:r,car:i}=n,a=we.smoothstep(r.speed??0,6,30)*this.conditions.wet,o=r.wheelMask??15;if(!a||!(o&5)||r.ghost||r.grounded===!1||r.onTerrain||!i.visible||this.eyeWorld.distanceToSquared(i.position)>2025)continue;let{x:s,y:c,z:l}=i.position,u=_(e,s,l,c+.45,t);if(!u||u.tile.type===`tunnel`)continue;let{uniforms:d}=this.sprayOf(n).material;d.contact.value.set(o&1?a:0,o&4?a:0),d.time.value=this.weatherTime,d.speed.value=Math.min(r.speed,60),d.height.value=this.renderer.domElement.height,n.spray.visible=!0}}draw(e=0,t=0,n,r){if(this.disposed)return;this.renderer.info.reset(),rr(),this.lamplight.use(),this.needsRedraw=!1,this.completeFrames=this.opening||this.p.store.pending.size?0:this.completeFrames+1,this.completeFrames===1&&(this.probe.complete=!1,this.sunShadow.frame=0),e=$(_7(e,0),0,.15);let i=this.renderer.xr.isPresenting,{arriving:a}=this;if((this.opening||a!==this.lastArriving||this.completeFrames===1||this.completeFrames===2)&&(this.lastArriving=a,this.fpsSum=this.fpsCount=0),!i&&this.quality===`auto`&&e>.001){this.fpsSum+=e,this.fpsCount++;let t=this.fpsSum>=.75&&this.fpsCount/this.fpsSum<30;if(t||this.fpsSum>=3){let e=this.fpsCount/this.fpsSum,n=this.drawScale,r=devicePixelRatio>1?1:.85;if(t)this.drawScale=Math.max(.65,n-.15),this.detail!==`low`&&(this.detail=`low`,this.updateCarLOD());else if(e<48&&this.detail!==`low`&&n>r)this.drawScale=this.comfortScale=Math.max(r,n-.15);else if(e>55){let e=Math.min(this.cap,this.comfortScale,devicePixelRatio||1);this.drawScale=n+.075>=e-1e-6?e:n+.075,n===this.drawScale&&this.detail!==this.autoDetail&&(this.detail=this.autoDetail,this.updateCarLOD())}n!==this.drawScale&&this.fit(),this.fpsSum=0,this.fpsCount=0}}let o=Math.round(_7(t,0)/d);if(this.course&&o!==this.lastObstaclesTick&&(e1(this.p,this.course.obstacles,o,n),this.lastObstaclesTick=o),this.mode===`drive`&&this.alignOverturnedCars(n),i){if(!this.updateXRView(e,r??this.renderer.xr.getFrame()))return;this.xrTarget=this.renderer.getRenderTarget()}else this.mode===`editor`&&this.editorCamera();if(this.mode===`drive`){for(let e of this.cars.values())e.travel=i||this.reduced||e.spec.ghost?0:f5(e,o);i||(this.driveCamera(e,o,n),this.eyeWorld.copy(this.camera.position)),this.alignTyres(n,o),this.tyreMarks.beginFrame(o);for(let[e,t]of this.cars){let{car:r,spec:i}=t;t.rearPatches=null,i.ghost||this.eyeWorld.distanceToSquared(r.position)>14400?this.tyreMarks.forget(e):t.rearPatches=this.tyreMarks.sampleCar(e,i,r.levels[0].object.userData.wheels,n,o)}}if(!i&&this.mode===`garage`&&this.garageCockpit)this.driverCamera(this.cars.get(`display`),e,o),this.camera.rotateY(this.garageLookYaw),this.camera.rotateX(this.garageLookPitch);else if(!i&&this.mode===`garage`){let e=this.garageElevation,t=this.garageRadius,n=this.garageAngle;this.camera.position.set(t*Math.cos(e)*Math.sin(n),.65+t*Math.sin(e),t*Math.cos(e)*Math.cos(n)),this.camera.lookAt(0,.7,0)}let s=this.cars.get(this.target)??this.cars.values().next().value,c=s?.car.levels[0].object.userData;for(let[e,t]of this.viewerHeadlights.entries())this.mode!==`editor`&&c?.headlightMounts?t.parent!==c.chassis&&(t.position.copy(c.headlightMounts[e]),c.chassis.add(t)):t.removeFromParent();let l=i?this.eyeWorld:this.camera.position;for(let{car:e}of this.cars.values()){let t=e.levels[0].object;uo(t,l.distanceTo(e.position)<(this.mode===`garage`?99:i||this.p.store.light||this.detail===`low`?0:t.userData.near?17:15)),t.userData.parts.caster&&(t.userData.parts.caster.visible=this.detail!==`low`),t===this.driverRig&&!t.userData.interior&&va(t,this.p,!0)}this.drawScene(e,n,o,s,i)}drawScene(e,t,n,r,i){let a=this.mode===`drive`,o=i||!a?`low`:this.detail,s=this.reduced?0:this.replayTime==null?e:this.replayTime-this.weatherTime;a&&(this.weatherTime+=s),Math.abs(s)>1&&(this.probe.complete=!1),this.conditions=pi(a?this.weatherMode:`clear`,this.theme,this.weatherTime),this.mode===`garage`?cc(this):(this.skyCycle.update(this,s,this.conditions,this.weatherTime),this.scenery.dome.position.copy(i?this.eyeWorld:this.camera.position)),I.climate[1]=this.reduced?0:this.conditions.rain,I.climate[2]=this.reduced?0:this.weatherTime,I.present[0]=2,t5(this,r),dr();let c=a&&!i&&o!==`low`&&this.hdr?o:``;if(c!==this.chainDetail&&(c||this.quality!==`auto`||!a||i)&&(this.colourPass?.dispose(),this.colourPass=c?new wo(this.renderer,{samples:4,shading:c===`high`}):null,this.chainDetail=c),i&&(this.opening=null),this.opening?.waiting())this.needsRedraw=!0;else{this.opening&&this.probe.complete||this.probe.update(i||o===`low`?1:2,this.mode===`garage`);for(let e of this.viewerHeadlights)e.intensity=this.mode===`garage`?4:5+240*(1-I.climate[3]);if(this.p.carLamps&&(this.p.carLamps.value=a?2.2+7*(1-I.climate[3]):3),this.p.lensLight){this.p.lensLight.height.value=this.renderer.domElement.height,this.p.lensLight.glare.value=a?this.conditions.mist+(1-this.scenery.dome.material.uniforms.daylight.value)*.46:0;for(let{halo:e,spray:t}of this.cars.values())e&&(e.visible=o!==`low`),t&&(t.visible=!1)}this.surroundings&&this.mode!==`garage`?this.surroundings.update(i?this.eyeWorld:this.camera.position,o,this.weatherTime,this.reduced):this.mode!==`garage`&&this.scenery.update(i?this.eyeWorld:this.camera.position,o,this.weatherTime,this.reduced),this.updateShadows(o,r),this.rain&&(this.rain.mesh.visible=!1),this.motion&&(this.motion.lines.visible=!1),this.opening||this.updateRoad(o,r,t,n),a&&!i&&!this.reduced&&r&&t?.grid?(this.motion??=new y5(this.scene,this.p),this.motion.update(this,t,n,r,o)):this.motion?.clear(),o!==`low`&&this.conditions.wet&&t?.grid&&!this.reduced&&this.updateSpray(t,n),this.conditions.rain>0&&!this.reduced&&this.prepareRain().update(this.tiles,o,this.weatherTime,this.conditions.rain),this.sunShadow.bind(),this.held&&this.compiling()||(this.opening?.draw()?(this.sunShadow.frame=0,this.needsRedraw=!0):(this.opening=null,c?this.colourPass.draw(this.scene,this.camera,this.reduced?0:this.speedZoom):this.renderer.render(this.scene,i?this.xrCamera:this.camera)))}}async ready(){await this.p.store.settled(),this.probe.complete=!1}get loaded(){return this.completeFrames>1}get arriving(){return this.p.store.pending.size}get arrived(){return yr.signs}get progress(){let e=this.arriving?this.downloads.share:1;return this.opening?this.opening.share(e):e}open(e=!0){this.opening=new yo(this,e)}prepareRain(){return this.rain||(this.rain=new Sc,this.rain.mesh.visible=!1,this.scene.add(this.rain.mesh)),this.rain}warm(){if(!this.reduced&&[`dynamic`,`rain`].includes(this.weatherMode)&&(this.prepareRain(),this.detail!==`low`))for(let e of this.cars.values())e.spec.ghost||this.sprayOf(e);let e=this.cars.get(this.target)?.car.levels[0].object;e&&!this.driverRig&&(va(e,this.p,!0),va(e,this.p,!1)),this.renderer.compile(this.scene,this.camera)}hold(){this.held=1/0}compiling(){let{programs:e}=this.renderer.info;this.held===1/0&&(this.renderer.compile(this.scene,this.camera),this.held=performance.now()+4e3);let t=!1;if(performance.now()<this.held){if(this.renderer.extensions.has(`KHR_parallel_shader_compile`))t=e.some(e=>!e.isReady());else{let n=e.find(e=>!this.linked.has(e));n&&(n.getUniforms(),this.linked.add(n)),t=!!n}}return t||(this.held=0),this.needsRedraw=t}prepareGrid(){this.warm();let e=this.renderer.getContext();this.gridFence=e.fenceSync(e.SYNC_GPU_COMMANDS_COMPLETE,0),e.flush()}gridReady(){if(!this.gridFence)return!0;let e=this.renderer.getContext();return e.clientWaitSync(this.gridFence,0,0)===e.TIMEOUT_EXPIRED||this.renderer.info.programs.some(e=>!e.isReady())?!1:(e.deleteSync(this.gridFence),this.gridFence=null,!0)}thumbnail(){this.held=0,this.draw(0,0);let e=this.renderer.domElement,t=document.createElement(`canvas`);return t.width=384,t.height=$(Math.round(384*e.height/e.width),128,320),t.getContext(`2d`).drawImage(e,0,0,t.width,t.height),t.toDataURL(`image/jpeg`,.75)}dispose(){if(this.disposed)return;this.disposed=!0;let e=this.xrSession;this.renderer.setAnimationLoop(null),this.leaveCockpit(),this.resize.disconnect(),this.gridFence&&this.renderer.getContext().deleteSync(this.gridFence);for(let e of[this.scenery?.group,this.course?.group,this.markGroup,this.preview?.group,this.garage,this.grid])Ti(e);for(let e of this.cars.values())Ti(e.car),e.shadow.removeFromParent();this.cars.clear();for(let e of this.viewerHeadlights)e.removeFromParent(),e.dispose();this.colourPass?.dispose(),this.rain?.dispose(),this.reflection?.dispose(),this.probe.dispose(),this.sunShadow.dispose(),this.lamplight.dispose(),this.sun.dispose(),this.skyCycle.dispose(),this.downloads.close(),this.p.store.dispose(),this.tyreMarks?.dispose(),this.motion?.dispose(),this.p.dispose(),rr(),this.scene.clear(),this.renderer.domElement.remove();let t=()=>{this.xrSession&&this.restoreFlatView(),this.renderer.dispose(),this.renderer.forceContextLoss()};e?e.end().catch(()=>{}).finally(t):t()}};export{w7 as WorldView,m7 as isWarm,o5 as n,x7 as portable,C7 as startQuality,g7 as t,h7 as warmCourse};