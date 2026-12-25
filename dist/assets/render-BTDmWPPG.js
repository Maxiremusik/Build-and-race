import{$ as e,Bt as t,Gt as n,Ht as r,It as i,K as a,Lt as o,Pt as s,Rt as c,Tt as l,Vt as u,W as d,Wt as f,X as p,Y as m,Z as h,at as g,et as _,it as v,ot as y,qt as b,rt as x,sn as S,zt as C}from"./index-B4kr75LC.js";import{$ as w,A as T,At as E,B as D,C as ee,Ct as O,D as te,Dt as ne,E as re,Et as k,F as ie,G as ae,H as oe,I as A,J as se,K as j,L as ce,M as le,Mt as ue,N as de,O as M,Ot as fe,P as pe,Q as me,R as he,S as ge,St as _e,T as et,Tt as tt,U as nt,V as rt,W as N,X as it,Y as at,Z as ot,_ as st,_t as ct,a as lt,at as ut,b as dt,bt as ft,c as P,ct as pt,d as mt,dt as ht,et as gt,f as _t,ft as en,g as tn,gt as nn,h as rn,ht as an,i as on,it as sn,j as F,jt as cn,k as ln,kt as un,l as I,lt as dn,m as fn,mt as pn,n as mn,nt as hn,o as gn,ot as _n,p as L,pt as er,q as R,r as tr,rt as nr,s as rr,st as ir,t as ar,tt as or,u as sr,ut as cr,v as lr,vt as ur,w as dr,wt as fr,x as pr,xt as mr,y as hr,yt as gr,z as _r}from"./three-Byk1WUd8.js";var ei=Object.defineProperty,ti=(e,t)=>{let n=Object.setPrototypeOf({},null);for(var r in e)ei(n,r,{get:e[r],enumerable:!0});return t&1||ei(n,Symbol.toStringTag,{value:`Module`}),t&2?n:Object.preventExtensions(n)},z=e=>new Float32Array(e),B={sunRay:z(4),haze:z(4),hazeGlow:z(4),hazeShape:z(4),skyLight:z(18),skyMix:z(4),sunMatrix:z(32),sunShadow:z(4),shelter:z(16),tunnelLight:z(4),glowArea:z(4),climate:z(4),present:z(4),gradeLow:z(3),gradeHigh:z(3)};B.present.set([2,1,1,1]),B.gradeLow.fill(1),B.gradeHigh.fill(1),B.haze[3]=1e-4,B.hazeShape.set([.01,0,0,1]);var ni=new st(Array.from({length:6},()=>({data:new Uint8Array(4),width:1,height:1})));ni.isDataTexture=!0;for(let e of ni.images)e.isDataTexture=!0;var ri={0:null,1:null,length:2},ii={0:null,1:null,length:2},ai=new pr(new Uint8Array(4),1,1);ai.needsUpdate=!0;var oi={0:ai,length:1};function si(){ri[0]=ri[1]=null,ii[0]=ii[1]=null}var ci=()=>({...Object.fromEntries(Object.entries(B).map(([e,t])=>[e,{value:t}])),skyCube:{value:ri},sunDepth:{value:ii},glowMap:{value:oi}}),li=`
  #ifndef AIR_VALUES
  #define AIR_VALUES
  uniform vec4 sunRay, haze, hazeGlow, hazeShape, skyMix, sunShadow, climate, present;
  uniform vec3 skyLight[6], gradeLow, gradeHigh;
  uniform vec4 shelter[4], tunnelLight, glowArea;
  uniform mat4 sunMatrix[2];
  #endif
`,ui=`
  // Aerial perspective with an exponential height profile, integrated along the
  // ray. Blue light scatters first, so ridges turn blue before they turn pale.
  vec3 throughAir(vec3 colour, vec3 ray) {
    float far = length(ray);
    float drop = hazeShape.x * ray.y;
    float profile = abs(drop) > .001 ? (1. - exp(-drop)) / drop : 1. - .5 * drop;
    float height = exp(-hazeShape.x * max(cameraPosition.y - hazeShape.y, -30.));
    float depth = haze.w * far * mix(height * profile, 1., hazeShape.z);
    vec3 fade = exp(-depth * vec3(.80, 1., 1.24));
    float towards = max(0., dot(ray, sunRay.xyz) / max(far, .001));
    vec3 veil = haze.rgb + hazeGlow.rgb * (.22 * towards * towards + .78 * pow(towards, hazeGlow.w));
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
  }`,di=`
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
    vec3 sum = tunnelLight.rgb * inside * (.66 + .34 * n.y) * (.86 + .14 * cos(.5236 * (p.x + p.z)));
    if (glowArea.w > 0.) {
      vec4 g = textureLod(glowMap[0], (p.xz + n.xz * 2.2 - glowArea.xy) * glowArea.z, 0.);
      float all = g.r + g.g + g.b, rise = p.y - g.a / max(all, 1e-5);
      rise *= rise > 0. ? .085 : .16;
      sum += g.rgb * exp(-rise * rise) * (.72 + .28 * n.y) * glowArea.w * (1. - .85 * climate.w) * (1. - inside);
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
    float beyond = smoothstep(.86, .97, max(edge.x, edge.y));
    float lit = beyond < 1. ? shadowTent(sunDepth[0], a, float(textureSize(sunDepth[0], 0).x)) : 1.;
    if (beyond > 0.) {
      vec3 b = (sunMatrix[1] * vec4(p + n * sunShadow.z * (1.3 + 2.4 * slope), 1.)).xyz;
      vec3 rim = abs(b - .5) * 2.;
      float open = smoothstep(.88, .98, max(rim.x, rim.y));
      float wide = open < 1. ? mix(shadowQuad(sunDepth[1], b, float(textureSize(sunDepth[1], 0).x)), 1., open) : 1.;
      lit = mix(lit, wide, beyond);
    }
    return lit;
  }`,fi=!1;(function(){if(fi)return;fi=!0;let e=ar;e.common+=li,e.fog_pars_vertex=`varying vec3 vAirRay;`,e.fog_vertex=`vAirRay = (vec4(mvPosition.xyz, 0.) * viewMatrix).xyz;`,e.fog_pars_fragment=`varying vec3 vAirRay;
${li}
${ui}`,e.fog_fragment=``,e.tonemapping_fragment=``,e.colorspace_fragment=`gl_FragColor.rgb = presentColour(gl_FragColor.rgb);`,e.opaque_fragment+=`
    #ifdef USE_FOG
      gl_FragColor.rgb = throughAir(gl_FragColor.rgb, vAirRay);
    #endif`,e.shadowmap_pars_vertex=e.shadowmap_vertex=e.shadowmap_pars_fragment=``,e.shadowmask_pars_fragment=`float getShadowMask() { return 1.; }`;let t=e.lights_fragment_begin,n=t.indexOf(`#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )`),r=t.indexOf(`#if ( NUM_RECT_AREA_LIGHTS > 0 )`);e.lights_fragment_begin=t.slice(0,n)+`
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
      RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    }
    #endif
`+t.slice(r),e.lights_fragment_begin=e.lights_fragment_begin.replace(/irradiance \+= getHemisphereLightIrradiance\([^;]*;/,`
    #ifndef STANDARD
      irradiance += skyIrradiance(airNormal) * mix(1., .16, indoors) + lamplight(airPosition, airNormal, indoors);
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
      vec3 mirrored = reflect(airView, airNormal);
      // Reflections below the horizon see the darker ground under the object.
      radiance += skyReflection(normalize(mix(mirrored, airNormal, material.roughness * material.roughness)),
        material.roughness) * skyShare;
      radiance += lampShare * RECIPROCAL_PI * (.3 + .5 * material.roughness);
      if (indoors > .02) radiance += tunnelShine(airPosition, mirrored, material.roughness) * indoors;
      #ifdef USE_CLEARCOAT
        vec3 coatNormal = inverseTransformDirection(geometryClearcoatNormal, viewMatrix);
        clearcoatRadiance += skyReflection(reflect(airView, coatNormal), material.clearcoatRoughness) * skyShare + lampShare * .1;
        if (indoors > .02) clearcoatRadiance += tunnelShine(airPosition, reflect(airView, coatNormal), material.clearcoatRoughness) * indoors;
      #endif
    #endif`,e.lights_pars_begin+=di;let i=ci();for(let e of[`basic`,`lambert`,`phong`,`standard`,`toon`,`matcap`,`points`,`dashed`,`sprite`,`physical`,`shadow`])Object.assign(mn[e].uniforms,i)})();var pi=`varying vec3 vAirRay;
${li}
${ui}`,mi=di,hi;function gi(){ri[0]||=ri[1]=ni,ii[0]||=ii[1]=hi??=function(){let e=new ee(1,1,fe);return e.compareFunction=515,e.minFilter=e.magFilter=D,e.needsUpdate=!0,e}()}var _i={"tex/ash.c":[373207,new URL(new URL(`ash.c-BaDbscwd.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/ash.c.m":[103163,new URL(new URL(`ash.c.m-xmjOc6yS.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/ash.s":[330367,new URL(new URL(`ash.s-Bb2jslfi.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/ash.s.m":[80623,new URL(new URL(`ash.s.m-B1QsKsJS.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/asphalt.c":[374121,new URL(new URL(`asphalt.c-CS8cGLg6.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/asphalt.c.m":[100732,new URL(new URL(`asphalt.c.m-CRirErK9.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/asphalt.s":[0xfb87a,new URL(new URL(`asphalt.s-B3f6d5LH.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/asphalt.s.m":[234539,new URL(new URL(`asphalt.s.m-B79etTbT.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/basalt.c":[301074,new URL(new URL(`basalt.c-C5V07zOQ.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/basalt.c.m":[92424,new URL(new URL(`basalt.c.m-BCre8xZ4.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/basalt.s":[326184,new URL(new URL(`basalt.s-CjVQB0FR.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/basalt.s.m":[83006,new URL(new URL(`basalt.s.m-2njk2v8Y.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/brick.c":[377292,new URL(new URL(`brick.c-_RtPvT_A.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/brick.c.m":[105094,new URL(new URL(`brick.c.m-nKeaRhZq.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/brick.s":[311154,new URL(new URL(`brick.s-C2plB9tF.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/brick.s.m":[74434,new URL(new URL(`brick.s.m-CZYd5HWM.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/cliff.c":[361484,new URL(new URL(`cliff.c-33nGYNGP.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/cliff.c.m":[101377,new URL(new URL(`cliff.c.m-8udGCkeG.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/cliff.s":[332230,new URL(new URL(`cliff.s-f2K-lXX9.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/cliff.s.m":[83502,new URL(new URL(`cliff.s.m-DN2oCXhL.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/concrete.c":[341195,new URL(new URL(`concrete.c-Dp5NVdDu.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/concrete.c.m":[95992,new URL(new URL(`concrete.c.m-DG9QCSgX.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/concrete.s":[169290,new URL(new URL(`concrete.s-BPayxqos.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/concrete.s.m":[41876,new URL(new URL(`concrete.s.m-BBbR-k52.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/corrugated.c":[299270,new URL(new URL(`corrugated.c-Dz33jBdd.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/corrugated.c.m":[81954,new URL(new URL(`corrugated.c.m-C5r7gJmV.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/corrugated.s":[179883,new URL(new URL(`corrugated.s-7pVI-qm2.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/corrugated.s.m":[33442,new URL(new URL(`corrugated.s.m-BKFfBaQ8.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/cracked.c":[387114,new URL(new URL(`cracked.c-CWBOPQUB.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/cracked.c.m":[102244,new URL(new URL(`cracked.c.m-CirvN_l-.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/cracked.s":[1352368,new URL(new URL(`cracked.s-CdMt7UEj.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/cracked.s.m":[328215,new URL(new URL(`cracked.s.m-fQdPP_N0.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/drygrass.c":[404570,new URL(new URL(`drygrass.c-mbT27DaZ.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/drygrass.c.m":[105441,new URL(new URL(`drygrass.c.m-B4lsC72U.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/drygrass.s":[336210,new URL(new URL(`drygrass.s-D50FbYT2.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/drygrass.s.m":[82917,new URL(new URL(`drygrass.s.m-DopWKEPA.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/forest.c":[364065,new URL(new URL(`forest.c-DXF14s9L.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/forest.c.m":[99596,new URL(new URL(`forest.c.m-BO36i3Ib.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/forest.s":[340514,new URL(new URL(`forest.s-BC4ELMtq.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/forest.s.m":[84836,new URL(new URL(`forest.s.m-Bpr9iSNa.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/granite.c":[363710,new URL(new URL(`granite.c-DmIsDiAV.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/granite.c.m":[105004,new URL(new URL(`granite.c.m-BKyvPYlG.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/granite.s":[339614,new URL(new URL(`granite.s-EaRD4uMk.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/granite.s.m":[85280,new URL(new URL(`granite.s.m-CBV6joMQ.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/grass.c":[419892,new URL(new URL(`grass.c-CnK5TM1r.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/grass.c.m":[108352,new URL(new URL(`grass.c.m-govd-L9W.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/grass.s":[337244,new URL(new URL(`grass.s-BHYLAWGI.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/grass.s.m":[83692,new URL(new URL(`grass.s.m-BfzptkDa.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/gravel.c":[391572,new URL(new URL(`gravel.c-BI0MaXak.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/gravel.c.m":[104286,new URL(new URL(`gravel.c.m-C6V4Tdio.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/gravel.s":[319026,new URL(new URL(`gravel.s-AB2m6TAw.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/gravel.s.m":[72587,new URL(new URL(`gravel.s.m-DDjtij7l.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/moss.c":[379722,new URL(new URL(`moss.c-Dhhs1Miy.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/moss.c.m":[103345,new URL(new URL(`moss.c.m-BInZDdM5.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/moss.s":[336903,new URL(new URL(`moss.s-BC8IKcil.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/moss.s.m":[83461,new URL(new URL(`moss.s.m-CWEnouhb.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/paving.c":[313095,new URL(new URL(`paving.c-BXOImymB.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/paving.c.m":[86168,new URL(new URL(`paving.c.m-CdLOR_J2.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/paving.s":[186151,new URL(new URL(`paving.s-BVkbuwPQ.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/paving.s.m":[45702,new URL(new URL(`paving.s.m-BDLnP5Yv.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/planks.c":[354731,new URL(new URL(`planks.c-ByUZEzPq.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/planks.c.m":[95909,new URL(new URL(`planks.c.m-2zeM5lzE.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/planks.s":[275084,new URL(new URL(`planks.s-yvOZYim8.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/planks.s.m":[68465,new URL(new URL(`planks.s.m-DE3PMpiY.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plaster.c":[394908,new URL(new URL(`plaster.c-D60HtBXa.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plaster.c.m":[106564,new URL(new URL(`plaster.c.m-TGHKva7a.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plaster.s":[306414,new URL(new URL(`plaster.s-jnoo-n-7.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plaster.s.m":[76152,new URL(new URL(`plaster.s.m-B8BNqlY9.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/redearth.c":[413559,new URL(new URL(`redearth.c-Blzv0Ni2.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/redearth.c.m":[109159,new URL(new URL(`redearth.c.m-CYs1qOQ9.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/redearth.s":[341399,new URL(new URL(`redearth.s-D71FI8lW.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/redearth.s.m":[84644,new URL(new URL(`redearth.s.m-BCFxk8Yj.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/roadwear.s":[594757,new URL(new URL(`roadwear.s-DTTfcxbG.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/roadwear.s.m":[196757,new URL(new URL(`roadwear.s.m-cULB3H6D.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/sand.c":[351677,new URL(new URL(`sand.c-BL4YfcUH.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/sand.c.m":[97315,new URL(new URL(`sand.c.m-DWiOQNnq.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/sand.s":[293233,new URL(new URL(`sand.s-DG1tu-zD.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/sand.s.m":[77629,new URL(new URL(`sand.s.m-CaliMwH6.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/screed.c":[348082,new URL(new URL(`screed.c-CtBGJVV2.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/screed.c.m":[95238,new URL(new URL(`screed.c.m-L31OYjZa.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/screed.s":[227786,new URL(new URL(`screed.s-BP6-JddN.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/screed.s.m":[53310,new URL(new URL(`screed.s.m-dfbUvTDg.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/slate.c":[379959,new URL(new URL(`slate.c-BvWY-YrZ.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/slate.c.m":[106529,new URL(new URL(`slate.c.m-ngcifZo1.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/slate.s":[319330,new URL(new URL(`slate.s-C4rKAuWJ.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/slate.s.m":[80246,new URL(new URL(`slate.s.m-B-lP3hew.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/snow.c":[323155,new URL(new URL(`snow.c-Ecs187iv.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/snow.c.m":[91655,new URL(new URL(`snow.c.m-BV4wPmAV.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/snow.s":[310698,new URL(new URL(`snow.s-Bau0AzkM.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/snow.s.m":[74539,new URL(new URL(`snow.s.m-ChC8exIs.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/strata.c":[364343,new URL(new URL(`strata.c-DiuSvzVp.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/strata.c.m":[103222,new URL(new URL(`strata.c.m-DS9iJbot.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/strata.s":[314750,new URL(new URL(`strata.s-5Z_Elu4a.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/strata.s.m":[80439,new URL(new URL(`strata.s.m-DHVMd0zx.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/tiles.c":[397379,new URL(new URL(`tiles.c-DQIxJXXI.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/tiles.c.m":[110138,new URL(new URL(`tiles.c.m-6oh_qJ5w.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/tiles.s":[253177,new URL(new URL(`tiles.s-C_gR253j.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/tiles.s.m":[68655,new URL(new URL(`tiles.s.m-D6DIYHdg.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/canyon.d":[1257222,new URL(new URL(`canyon.d-BOvP3PTg.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/canyon.d.m":[333523,new URL(new URL(`canyon.d.m-BW6lkjDK.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/clouds":[804063,new URL(new URL(`clouds-C2Wk3FMG.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/clouds.m":[253280,new URL(new URL(`clouds.m-B0g4yEO3.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/land-alps.d":[1293191,new URL(new URL(`land-alps.d-DT9_Bckh.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/land-alps.d.m":[338283,new URL(new URL(`land-alps.d.m-Do1QoK12.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/land-coast.d":[1077189,new URL(new URL(`land-coast.d-DTvw2MAA.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/land-coast.d.m":[301417,new URL(new URL(`land-coast.d.m-qzA3l5tA.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/land-desert.d":[1236234,new URL(new URL(`land-desert.d-DNO1ORnE.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/land-desert.d.m":[330884,new URL(new URL(`land-desert.d.m-B8g6JIbg.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/land-volcano.d":[1253080,new URL(new URL(`land-volcano.d-BhE03U8_.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/land-volcano.d.m":[326234,new URL(new URL(`land-volcano.d.m-DYx7nw4e.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-bush":[156794,new URL(new URL(`plant-bush-DWtHAU03.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-bush.m":[63794,new URL(new URL(`plant-bush.m-D6vmIj6l.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-fir":[368574,new URL(new URL(`plant-fir-sIhpP8Hx.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-fir.m":[134862,new URL(new URL(`plant-fir.m-CThYcJEz.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-grass":[56985,new URL(new URL(`plant-grass-BfUVedfz.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-grass.m":[22427,new URL(new URL(`plant-grass.m-PONhwm_d.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-leaf":[577728,new URL(new URL(`plant-leaf-Cb-SNkIJ.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-leaf.m":[192434,new URL(new URL(`plant-leaf.m-CbeqUJYJ.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-palm":[131381,new URL(new URL(`plant-palm-DbFM9OdO.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-palm.m":[56597,new URL(new URL(`plant-palm.m-CeHdGK9D.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-quiver":[82506,new URL(new URL(`plant-quiver-CC4ie5XG.ktx2`,import.meta.url).href,``+import.meta.url).href],"tex/plant-quiver.m":[33656,new URL(new URL(`plant-quiver.m-C1bh9DFW.ktx2`,import.meta.url).href,``+import.meta.url).href],"models/canyon":[116112,new URL(new URL(`canyon-C3HEix0G.glb`,import.meta.url).href,``+import.meta.url).href],"models/car-buggy":[634532,new URL(new URL(`car-buggy-BEnBZ0hR.glb`,import.meta.url).href,``+import.meta.url).href],"models/car-kart":[491096,new URL(new URL(`car-kart-DSehCDHj.glb`,import.meta.url).href,``+import.meta.url).href],"models/car-muscle":[718980,new URL(new URL(`car-muscle-Jg5IZB8R.glb`,import.meta.url).href,``+import.meta.url).href],"models/car-rally":[843968,new URL(new URL(`car-rally-C_gjfKZS.glb`,import.meta.url).href,``+import.meta.url).href],"models/car-sport":[705100,new URL(new URL(`car-sport-C29XAn3l.glb`,import.meta.url).href,``+import.meta.url).href],"models/land-alps":[340264,new URL(new URL(`land-alps-Cc33XKVL.glb`,import.meta.url).href,``+import.meta.url).href],"models/land-coast":[336444,new URL(new URL(`land-coast-19s2kRpl.glb`,import.meta.url).href,``+import.meta.url).href],"models/land-desert":[278848,new URL(new URL(`land-desert-CQTqez56.glb`,import.meta.url).href,``+import.meta.url).href],"models/land-volcano":[262052,new URL(new URL(`land-volcano-CsBJo88B.glb`,import.meta.url).href,``+import.meta.url).href],"models/plant-bush":[13724,new URL(new URL(`plant-bush-C9SQBT5N.glb`,import.meta.url).href,``+import.meta.url).href],"models/plant-fir":[11212,new URL(new URL(`plant-fir-s9i_6xV2.glb`,import.meta.url).href,``+import.meta.url).href],"models/plant-leaf":[15372,new URL(new URL(`plant-leaf-L_yLOJI1.glb`,import.meta.url).href,``+import.meta.url).href],"models/plant-palm":[21088,new URL(new URL(`plant-palm-DpqWJnIh.glb`,import.meta.url).href,``+import.meta.url).href],"models/plant-quiver":[9072,new URL(new URL(`plant-quiver-v6DGYGQr.glb`,import.meta.url).href,``+import.meta.url).href],"models/rocks":[70456,new URL(new URL(`rocks-BnsW4TIl.glb`,import.meta.url).href,``+import.meta.url).href]},ea,ta=0,na=new Map,ra=new Map,ia={bytes:0,files:0,failed:[]};function aa(e){return typeof Worker>`u`?Promise.reject(Error(`No worker`)):(ea||(ea=new Worker(new URL(new URL(`assets.worker-3aRsLZF4.js`,import.meta.url).href,``+import.meta.url),{type:`module`}),ea.onmessage=({data:{id:e,result:t,error:n}})=>{let r=na.get(e);na.delete(e),n?r.reject(Error(n)):r.resolve(t)},ea.onerror=e=>{e.preventDefault?.();for(let e of na.values())e.reject(Error(`Asset worker failed`));na.clear()}),new Promise((t,n)=>{let r=++ta;na.set(r,{resolve:t,reject:n}),ea.postMessage({id:r,...e})}))}function oa(e,t,n){if(!ra.has(e)){let r=aa(n).then(e=>{for(let e of t)ia.bytes+=_i[e][0],ia.files++;return e},t=>{throw ra.delete(e),ia.failed.push(e+`: `+t.message),t});ra.set(e,r)}return ra.get(e)}function sa(e){let t=`models/`+e;return _i[t]?oa(t,[t],{kind:`model`,url:_i[t][1]}):Promise.reject(Error(`Unknown `+t))}function ca(e){let t=t=>e.getExtension(t);return t(`WEBGL_compressed_texture_astc`)?[10,dn]:t(`EXT_texture_compression_bptc`)?[7,cr]:t(`WEBGL_compressed_texture_etc`)?[1,ht]:t(`WEBGL_compressed_texture_s3tc`)&&t(`WEBGL_compressed_texture_s3tc_srgb`)?[3,en]:[13,pt]}var la=class{constructor(e,t){this.renderer=e,this.light=t,[this.code,this.format]=ca(e.getContext()),this.items=new Map,this.pending=new Set}file(e){let t=`tex/`+e+`.m`;return this.light&&_i[t]?t:`tex/`+e}array(e,t,{srgb:n=!1,fill:r=()=>[128,128,128,255],wrap:i=an,single:a=!1}={}){if(this.items.has(e)){let t=this.items.get(e);return t.users++,t.uniform}let o={value:ua(t,r,a,n)},s={uniform:o,users:1,placeholder:o.value};this.items.set(e,s);let c=t.map(e=>this.file(e));if(c.some(e=>!_i[e])||typeof Worker>`u`)return o;let l=oa(c.join(`+`)+`/`+this.code,c,{kind:`texture`,format:this.code,urls:c.map(e=>_i[e][1])}).then(({width:r,height:c,levels:l})=>{if(this.items.get(e)!==s)return;let u=this.format!==pt,d=a?new rn(l,r,c,this.format,ne):new fn(l,r,c,t.length,this.format,ne);u||(d.unpackAlignment=1),d.colorSpace=n?nn:``,d.wrapS=d.wrapT=i,d.minFilter=l.length>1?this.light?oe:rt:D,d.magFilter=D,d.anisotropy=Math.min(this.light?1:8,this.renderer.capabilities.getMaxAnisotropy()),d.needsUpdate=!0,this.renderer.initTexture(d),o.value=d,o.loaded=!0,s.placeholder.dispose(),s.placeholder=null}).catch(()=>{}).finally(()=>this.pending.delete(l));return this.pending.add(l),o}image(e,t){return this.array(`image/`+e,[e],{...t,single:!0})}release(e){let t=this.items.get(e);!t||--t.users||(this.items.delete(e),t.uniform.value.dispose())}track(e){let t=e.catch(()=>{}).finally(()=>this.pending.delete(t));this.pending.add(t)}async settled(){for(;this.pending.size;)await Promise.all(this.pending)}dispose(){for(let{uniform:e}of this.items.values())e.value.dispose();this.items.clear()}};function ua(e,t,n,r){let i=new Uint8Array(e.flatMap(e=>t(e))),a=n?new pr(i,1,1):new dt(i,1,1,e.length);return a.colorSpace=r?nn:``,a.wrapS=a.wrapT=an,a.magFilter=a.minFilter=D,a.needsUpdate=!0,a}function da(e){let t={POSITION:`position`,NORMAL:`normal`,TEXCOORD_0:`uv`,TEXCOORD_1:`uv1`,COLOR_0:`color`,COLOR_1:`tone`},n=new I;for(let[r,{array:i,size:a,normalized:o}]of Object.entries(e.attributes))n.setAttribute(t[r]??r.replace(/^_/,``).toLowerCase(),new P(i,a,o));e.index&&n.setIndex(new P(e.index.array,1));let{position:r,rotation:i,scale:a}=e,o=new j().compose(new E(...r),new ir(...i),new E(...a)),s=n.attributes.position,c=new Float32Array(s.count*3),l=new E;for(let e=0;e<s.count;e++)l.fromBufferAttribute(s,e).applyMatrix4(o).toArray(c,e*3);return n.setAttribute(`position`,new P(c,3)),n}function fa(e){let t=`tyre-shadow`;if(!e.materials.has(t)){let n=new Uint8Array(16384);for(let e=0,t=0;e<64;e++)for(let r=0;r<64;r++,t+=4){let i=Math.max(0,Math.abs((r+.5)/64*2-1)*1.68-.62),a=Math.max(0,Math.abs((e+.5)/64*2-1)*2.63-1.62);n.set([3,4,6,205*N.smoothstep(1-Math.hypot(i,a)/.95,0,1)],t)}let r=new pr(n,64,64);r.magFilter=r.minFilter=D,r.needsUpdate=!0,e.textures.set(t,r),e.materials.set(t,new se({map:r,transparent:!0,depthWrite:!1}))}return e.materials.get(t)}var pa=new L,ma=new E,ha=new E,ga=[new E,new E,new E];function _a(e,t,n,r=1){t.extractBasis(...ga);let[i,a,o]=[...ga].sort((e,t)=>e.lengthSq()-t.lengthSq()),s=o.length(),c=Math.max(a.length(),i.length())*s;if(c<.02)return;pa.set(n);let l=Math.min(60,Math.max(1,Math.ceil(s/4))),u=Math.min(c*.85*r,46*l)/l;ma.setFromMatrixPosition(t),ha.copy(o).divideScalar(l);for(let t=0;t<l;t++){let n=t-(l-1)/2;e.push([ma.x+ha.x*n,ma.y+ha.y*n,ma.z+ha.z*n,pa.r*u,pa.g*u,pa.b*u,0])}}var eo=class{area=[0,0,0,0];tunnels=[0,0,0,0];map=null;bake(e,t,n,r,i){if(this.dispose(),this.tunnels=r===`neon`?[.62,1,1.12,1]:r===`canyon`?[1.25,.72,.36,0]:[1.1,.95,.75,0],!e.length||!t.length)return;let a=1/0,o=1/0,s=-1/0,c=-1/0;for(let{x:e,z:n}of t)a=Math.min(a,e*12),s=Math.max(s,e*12),o=Math.min(o,n*12),c=Math.max(c,n*12);let l=Math.max(s-a,c-o)+130,u=Math.min(i?224:384,Math.ceil(l/1.4));a=(a+s-l)/2,o=(o+c-l)/2;let d=l/u,f=new Float32Array(u*u*4),p=(e,t,r)=>n.some(n=>Math.abs(e-n.x)<n.sizeX&&Math.abs(r-n.z)<n.sizeZ&&Math.abs(t-n.y)<3.4);for(let[t,n,r,i,s,c,l]of e){if(p(t,n,r))continue;let e=Math.min(38,l||5+5.2*Math.sqrt(Math.max(i,s,c))),m=(t-a)/d-.5,h=(r-o)/d-.5,g=e/d;for(let t=Math.max(0,Math.ceil(h-g));t<=Math.min(u-1,h+g);t++)for(let r=Math.max(0,Math.ceil(m-g));r<=Math.min(u-1,m+g);r++){let a=((r-m)**2+(t-h)**2)*d*d,o=1-a/(e*e);if(o<=0)continue;let l=o*o/(9+a),p=(t*u+r)*4;f[p]+=i*l,f[p+1]+=s*l,f[p+2]+=c*l,f[p+3]+=(i+s+c)*l*(n-1.5)}}e.length=0;let m=new Uint16Array(f.length);for(let e=0;e<f.length;e++)m[e]=ge.toHalfFloat(f[e]);let h=new pr(m,u,u,pt,le);h.minFilter=h.magFilter=D,h.needsUpdate=!0,this.map=h,this.area=[a,o,1/l,4.5]}use(){oi[0]=this.map??ai,B.glowArea.set(this.area),B.tunnelLight.set(this.tunnels)}dispose(){this.map?.dispose(),this.map=null,this.area=[0,0,0,0]}},to={clear:{cloud:0,rain:0,wet:0,mist:0},overcast:{cloud:.78,rain:0,wet:0,mist:.25},rain:{cloud:1,rain:1,wet:1,mist:.55},fog:{cloud:.68,rain:0,wet:.28,mist:1}},no={coast:0,canyon:74,neon:44},{smoothstep:ro}=N;function io(e,t,n){if(Object.hasOwn(to,e))return to[e];let r=(n+no[t])%108,i=(e,t,n,i)=>ro(r,e,t)*(1-ro(r,n,i)),a=i(23,36,52,64);return{cloud:i(4,29,59,92),rain:a,wet:i(23,39,62,100),mist:.48*a+.68*i(52,69,72,92)}}function ao(e){if(e.textures.has(`weather`))return e.textures.get(`weather`);let t=new Uint8Array(262144),n=ho(9741),r=Float32Array.from({length:65536},n);function i(e,t,n){let i=Math.floor(e),a=Math.floor(t),o=ro(e-i,0,1),s=ro(t-a,0,1),c=i%n,l=(i+1)%n,u=a%n*256,d=(a+1)%n*256;return(r[c+u]*(1-o)+r[l+u]*o)*(1-s)+(r[c+d]*(1-o)+r[l+d]*o)*s}for(let e=0;e<256;e++)for(let n=0;n<256;n++){let a=e*256+n,o=0;for(let t=8,r=.5;t<=256;t*=2,r*=.5)o+=i(n*t/256,e*t/256,t)*r;t[a*4]=Math.round(255*o),t[a*4+1]=Math.round(255*i(n/4,e/4,64)),t[a*4+2]=Math.round(255*r[a]),t[a*4+3]=255}let a=new pr(t,256,256);return a.wrapS=a.wrapT=an,a.magFilter=D,a.minFilter=rt,a.generateMipmaps=a.needsUpdate=!0,e.textures.set(`weather`,a),a}var oo={paint:{roughness:.46,metalness:0,dirt:.42},matte:{roughness:.86,metalness:0,dirt:.5},metal:{roughness:.3,metalness:.75,dirt:.3},rail:{roughness:.4,metalness:.82,dirt:.55},glass:{roughness:.06,metalness:0,dirt:.08},concrete:{roughness:.88,metalness:0,dirt:.8},decal:{roughness:.8,metalness:0,dirt:.5}};function so(e,t,n,r=!1){let{roughness:i,metalness:a,dirt:o}=oo[n]??oo.paint,s=new me({color:t,roughness:i,metalness:a,side:n===`rail`||n===`concrete`||r?0:2,polygonOffset:n===`decal`,polygonOffsetFactor:-1,polygonOffsetUnits:-1});return s.defines={STANDARD:``,DIRT:o.toFixed(2)},r&&(s.defines.BOXY=1),n===`concrete`&&(s.defines.CAST=1),s.customProgramCacheKey=()=>`prop`+n+r,s.onBeforeCompile=t=>{t.uniforms.grain={value:ao(e)},t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>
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
        #endif`)},s}function co(e){let t=[],n=[],r=[],i=e?[.19,.35]:[.3,.92];function a(e,a,o,s=!1){let c=e.map(([e,t])=>[e/i[0]-.5,t/i[1]-.5]);for(let e=0;e<c.length-+!s;e++){let[s,l]=c[e],[u,d]=c[(e+1)%c.length],f=t.length/3,p=(d-l)*i[1],m=-(u-s)*i[0],h=Math.hypot(p,m)||1;t.push(s,l,a,u,d,a,s,l,o,u,d,o);for(let e=0;e<4;e++)n.push(-p/h,-m/h,0);r.push(f,f+2,f+1,f+1,f+2,f+3)}}let o=(e,t,n)=>[[n,e],[0,e+t*.1],[0,e+t*.24],[n*.8,e+t*.42],[n*.8,e+t*.58],[0,e+t*.76],[0,e+t*.9],[n,e+t]],s=e?o(0,.35,.075):o(.56,.36,.085);a(s,-.5,.5),a([...s].reverse().map(([e,t])=>[e+.012,t]),-.5,.5),e||(a([[.055,.1],[.03,.14],[.03,.34],[.055,.38]],-.5,.5),a([[.066,.38],[.041,.34],[.041,.14],[.066,.1]],-.5,.5));for(let o=0;o<6;o++){let s=(o+.5)/6-.5,c=.07/12,l=i[0],u=e?.3:.88,d=e?.09:.1,f=e?.05:0,p=[[d,f],[d,u],[l,u],[l,f]];a(p,s-c,s+c,!0);for(let e of[-1,1]){let a=t.length/3;for(let[r,a]of p)t.push(r/i[0]-.5,a/i[1]-.5,s+e*c),n.push(0,0,e);r.push(...e>0?[a,a+2,a+1,a,a+3,a+2]:[a,a+1,a+2,a,a+2,a+3])}}let c=new I;return c.setAttribute(`position`,new M(t,3)),c.setAttribute(`normal`,new M(n,3)),c.setIndex(r),c}function lo(){let e=[[-.5,-.5],[-.5,-.36],[-.14,-.02],[-.02,.5],[.02,.5],[.14,-.02],[.5,-.36],[.5,-.5]],t=[],n=[],r=[];e.slice(0,-1).forEach(([i,a],o)=>{let[s,c]=e[o+1],l=-(c-a)*.92,u=(s-i)*.3,d=Math.hypot(l,u),f=t.length/3;t.push(i,a,-.5,s,c,-.5,i,a,.5,s,c,.5);for(let e=0;e<4;e++)n.push(l/d,u/d,0);r.push(f,f+2,f+1,f+1,f+2,f+3)});let i=new I;return i.setAttribute(`position`,new M(t,3)),i.setAttribute(`normal`,new M(n,3)),i.setIndex(r),i}var uo=class{constructor(e=null){this.store=e,this.airUniforms=ci,this.geometries=new Map,this.materials=new Map,this.textures=new Map,this.matrix=new gt,this.lamps=[],this.followers=new Map}follow(e,t){if(!this.followers.has(e))return;let{copies:n,part:r}=this.followers.get(e);r?fo(t,r):n.add(t)}scan(e,t=`rocks`){let n=new de(.5,1),r={copies:new Set([n]),part:null};n.computeBoundingBox();let i=n.boundingBox.getSize(new E);return n.scale(1/i.x,1/i.y,1/i.z),this.followers.set(e,r),this.store?.track(sa(t).then(({parts:t})=>{let n=this.store.light&&t.find(t=>t.name===e+`-lean`);r.part=da(n||t.find(t=>t.name===e));for(let e of r.copies)fo(e,r.part);r.copies.clear()})),n}geometry(e){if(typeof e!=`string`)return e;if(!this.geometries.has(e)){let t;switch(e){case`box`:t=new rr;break;case`plane`:t=new ut,t.rotateX(-Math.PI/2);break;case`rock`:t=new de(.5,0);break;case`crystal`:t=new or(.5,0);break;case`cone`:t=new tn(.5,1,14);break;case`taper`:t=new lr(.39,.5,1,12);break;case`pole`:t=new lr(.5,.5,1,12);break;case`disc`:t=new lr(.5,.5,1,28);break;case`leaf`:t=new I,t.setAttribute(`position`,new M([-.02,0,0,-.24,.18,.38,0,.28,.38,.24,.18,.38,0,-.17,1],3)),t.setIndex([0,2,1,0,3,2,1,2,4,2,3,4]),t.computeVertexNormals();break;case`rail`:t=co(!1);break;case`bridgeRail`:t=co(!0);break;case`barrier`:t=lo();break;case`boulder0-lean`:case`boulder1-lean`:case`boulder2-lean`:case`boulder3-lean`:case`boulder0`:case`boulder1`:case`boulder2`:case`boulder3`:case`crag0`:case`crag1`:t=this.scan(e);break;default:throw Error(`Unbekannte Geometrie `+e)}this.geometries.set(e,t)}return this.geometries.get(e)}mat(e,t=`paint`,n=!1){let r=e+`/`+t+(n?`/box`:``);if(!this.materials.has(r)){let i;if(t===`unlit`||t===`litDecal`||t===`soft`||t===`glassField`){let n=t===`soft`?.2:t===`glassField`?.35:1;i=new se({color:e,transparent:n<1,opacity:n,depthWrite:n===1,polygonOffset:t===`litDecal`,polygonOffsetFactor:-1,polygonOffsetUnits:-1,side:2}),i.onBeforeCompile=e=>{e.fragmentShader=e.fragmentShader.replace(`#include <opaque_fragment>`,`outgoingLight *= mix(2.1, 1.05, climate.w);
#include <opaque_fragment>`)}}else i=so(this,e,t,n);this.materials.set(r,i)}return this.materials.get(r)}transform(e,t,n,r=1,i=1,a=1,o=0,s=0,c=0){return this.matrix.position.set(e,t,n),this.matrix.rotation.set(o,s,c),this.matrix.scale.set(r,i,a),this.matrix.updateMatrix(),this.matrix.matrix.clone()}dispose(){for(let e of[this.geometries,this.materials,this.textures]){for(let t of e.values())t.dispose();e.clear()}}};function fo(e,t){for(let n of[`position`,`normal`,`uv`,`shade`])t.attributes[n]?e.setAttribute(n,t.attributes[n]):e.deleteAttribute(n);e.setIndex(t.index)}var po=class{constructor(e){this.p=e,this.buckets=new Map}add(e,t,n,r,i,a=1,o=1,s=1,c=0,l=0,u=0,d=`paint`){let f=this.p.geometry(e),p=d!==`glassField`&&d!==`soft`,m=this.p.mat(p?`#ffffff`:t,d,e===`box`),h=f.uuid+m.uuid;this.buckets.has(h)||this.buckets.set(h,{geo:f,mat:m,items:[],colors:p?[]:null});let g=this.buckets.get(h);g.items.push(this.p.transform(n,r,i,a,o,s,c,l,u)),g.colors?.push(t),d===`unlit`&&_a(this.p.lamps,g.items.at(-1),t)}beam(e,t,n,r,i=r,a=`box`,o=`paint`){let s=new E().addVectors(t,n).multiplyScalar(.5),c=new E().subVectors(n,t),l=c.length();if(l<1e-4)return;let u=new ir().setFromUnitVectors(new E(0,1,0),c.normalize()),d=new re().setFromQuaternion(u);this.add(a,e,s.x,s.y,s.z,r,l,i,d.x,d.y,d.z,o)}build(){let e=new F,t=new L;for(let{geo:n,mat:r,items:i,colors:a}of this.buckets.values()){let o=new A(n,r,i.length);for(let e=0;e<i.length;e++)o.setMatrixAt(e,i[e]),a&&o.setColorAt(e,t.set(a[e]));o.instanceMatrix.needsUpdate=!0,o.computeBoundingSphere(),e.add(o)}return e}};function mo(e){e?.traverse(e=>{(e.isInstancedMesh||e.isBatchedMesh)&&e.dispose(),e.userData.ownsGeo&&e.geometry?.dispose(),e.userData.ownsMat&&e.material?.dispose()}),e?.removeFromParent()}function ho(e){return()=>(e=Math.imul(e,1664525)+0x3c6ef35f>>>0)/4294967296}var go=class{constructor(){this.frame=new gt,this.item=new gt}site(e,t,n,r=0){this.frame.position.set(e,t,n),this.frame.rotation.set(0,r,0),this.frame.updateMatrix()}shape(e,t,n,r,i,a=1,o=1,s=1,c=0,l=0,u=0,d=!1){this.item.position.set(n,r,i),this.item.rotation.set(l,c,u,`YXZ`),this.item.scale.set(a,o,s),this.stamp(e,t,d)}beam(e,t,n,r,i=r,a=!1){let o=new E(...t),s=new E(...n);this.item.position.copy(o).lerp(s,.5);let c=s.sub(o);this.item.scale.set(r,c.length(),i),this.item.quaternion.setFromUnitVectors(new E(0,1,0),c.normalize()),this.stamp(`box`,e,a)}},_o={sport:[[-2.11,.85,.32,.73,.77],[-1.87,1.04,.31,.87,.88],[-1.34,1.09,.3,.96,.84],[-.84,1.03,.3,.88,.86],[-.28,.96,.3,.81,.85],[.57,.98,.29,.8,.84],[1.23,1.07,.28,.79,.72],[1.67,1.03,.28,.72,.72],[1.94,.95,.29,.65,.75],[2.12,.84,.3,.6,.71]],rally:[[-1.86,.91,.4,.9,.83],[-1.7,.99,.36,.97,.89],[-1.16,1.05,.35,1.01,.91],[-.64,.97,.36,.99,.89],[.49,.97,.36,.97,.88],[1.18,1.04,.35,.96,.9],[1.59,1,.36,.9,.86],[1.86,.9,.39,.83,.83]],muscle:[[-2.17,.95,.39,.83,.9],[-1.87,1.04,.34,.93,.98],[-1.41,1.07,.32,1,.97],[-.81,1.01,.32,.94,.93],[.39,.96,.33,.89,.89],[1.36,1.04,.33,.94,.93],[1.92,1.01,.34,.91,.95],[2.19,.94,.37,.82,.9]],buggy:[[-1.53,.56,.43,.71,.48],[-1.07,.67,.39,.78,.53],[-.72,.65,.36,.55,.55],[.45,.61,.34,.52,.49],[.86,.64,.39,.69,.52],[1.27,.57,.41,.73,.47],[1.56,.45,.46,.65,.41]],kart:[[-1.48,.55,.29,.47,.5],[-1.13,.54,.24,.43,.43],[-.65,.48,.23,.37,.42],[.43,.43,.22,.34,.38],[.88,.35,.23,.53,.28],[1.3,.29,.25,.47,.24],[1.56,.25,.29,.41,.2]]},es={sport:[[-1.41,.79,.8,.85,.73],[-1.08,.83,.82,1.08,.72],[-.61,.82,.82,1.39,.64],[-.3,.82,.81,1.44,.64],[.13,.8,.8,1.4,.61],[.71,.8,.78,.98,.71],[1.01,.78,.75,.8,.75]],rally:[[-1.65,.89,.93,1.03,.84],[-1.46,.87,.95,1.5,.75],[-1.25,.85,.97,1.65,.73],[-.51,.85,.97,1.69,.72],[.12,.84,.95,1.63,.68],[.88,.84,.91,.97,.79]],muscle:[[-1.59,.86,.9,.95,.82],[-1.26,.86,.92,1.08,.76],[-.69,.84,.92,1.41,.65],[-.46,.83,.91,1.45,.65],[.12,.82,.89,1.43,.65],[.94,.83,.86,.94,.8]]},ts=class{constructor(){this.position=[],this.color=[],this.tone=[],this.tint=new L}finish(e,t=0,n=.5,r=0,i=0){this.now=[...this.tint.set(e).toArray(),t],this.look=[n,r,i,1]}emit(...e){for(let t of e)this.position.push(...t),this.color.push(...this.now),this.tone.push(...this.look)}stations(e){let t;for(let[n,r,i,a,o]of e){let s=Math.max(i,a-.08),c=[[r,i,n],[r,s,n],[o,a,n],[-o,a,n],[-r,s,n],[-r,i,n]];if(t)for(let e=0;e<c.length;e++){let n=(e+1)%c.length;this.emit(t[e],t[n],c[n],t[e],c[n],c[e])}if(!t||n===e.at(-1)[0])for(let e=1;e<c.length-1;e++)this.emit(c[0],c[t?e:e+1],c[t?e+1:e]);t=c}}add(e,t){let{position:n}=e.attributes,r=new E,i=e.index;for(let e=0;e<(i?.count??n.count);e++)this.emit(r.fromBufferAttribute(n,i?i.getX(e):e).applyMatrix4(t).toArray())}build(){let e=new I;return e.setAttribute(`position`,new M(this.position,3)),e.setAttribute(`color`,new M(this.color,4)),e.setAttribute(`tone`,new M(this.tone,4)),e.computeVertexNormals(),e}};function ns(e,t,n,r,i){let a=new ts,[o,s,c]=r,l=es[t];(n===`body`||n===`far`)&&(a.finish(`#ffffff`,1,.4,0,1),a.stations(_o[t])),l&&(n===`glass`||n===`far`)&&(a.finish(`#16222a`,0,.1),a.stations(l));let u=e.transform(0,0,0,2*c,.3,2*c,0,0,Math.PI/2);if(n===`wheel`&&(a.finish(`#1b1d20`,0,.8),a.add(e.geometry(`pole`),u)),n===`far`){a.finish(`#1b1d20`,0,.8);for(let t of[-1,1])for(let n of[-o,o])a.add(e.geometry(`pole`),new j().makeTranslation(t*s,c,n).multiply(u))}if(n===`tail`||n===`far`){a.finish(`#aa2232`,.25,.3);for(let n of[-1,1])a.add(e.geometry(`box`),e.transform(n*i.x,i.rearY,i.rear-.06,t===`kart`||t===`buggy`?.22:.45,.09,.04))}return n===`driver`&&(a.finish(`#262b33`,0,.8),a.emit([0,.5,-.3],[.01,.5,-.3],[0,.51,-.3])),a.build()}var rs=new WeakMap;function is(e,t,n,r){rs.has(e)||rs.set(e,new Map);let i=rs.get(e);if(i.has(t))return i.get(t);let a={version:0,has:e=>!!a.parts?.some(t=>t.name===e),geometry(i,o=!1){let s=i===`body`?`lean`:i+`-lean`,c=o&&a.has(s)?s:i,l=`car/`+t+`/`+c+`/`+a.version;if(!e.geometries.has(l)){let o=a.parts?.find(e=>e.name===c),s=o?da(o):ns(e,t,i,n,r);s.computeBoundingSphere(),e.geometries.set(l,s)}return e.geometries.get(l)}};return i.set(t,a),e.store?.track(sa(`car-`+t).then(({parts:e})=>{a.parts=e,a.version++})),a}var as=`#include <common>
  attribute vec4 tone;
  varying vec4 vTone;
  varying vec3 vPanel;`,os=`#include <begin_vertex>
  vTone = tone;
  vPanel = position;`;function ss(e,t){let n=`car/`+t;if(e.materials.has(n))return e.materials.get(n);let r=!e.store||e.store.light,i=new(r?me:ot)({color:t,vertexColors:!0,roughness:1,metalness:1,...r?{}:{clearcoat:1,clearcoatRoughness:.035}});return e.carLamps??={value:1},i.customProgramCacheKey=()=>`car`+r,i.onBeforeCompile=t=>{t.uniforms.lampLevel=e.carLamps,t.uniforms.grain={value:ao(e)},t.vertexShader=t.vertexShader.replace(`#include <common>`,as).replace(`#include <begin_vertex>`,os),t.fragmentShader=t.fragmentShader.replace(`#include <common>`,`#include <common>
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
        if (code > .65 && code < .85) totalEmissiveRadiance += vColor.rgb * .6;`),r&&(t.fragmentShader=t.fragmentShader.replace(`float roughnessFactor = mix(painted ? .40`,`float roughnessFactor = mix(painted ? .20`))},e.materials.set(n,i),i}function cs(e){if(e.materials.has(`car-glass`))return e.materials.get(`car-glass`);let t=new me({vertexColors:!0,roughness:.05,metalness:0,transparent:!0,depthWrite:!1});return t.onBeforeCompile=t=>{t.uniforms.grain={value:ao(e)},t.vertexShader=t.vertexShader.replace(`#include <common>`,as).replace(`#include <begin_vertex>`,os),t.fragmentShader=t.fragmentShader.replace(`#include <common>`,`#include <common>
uniform sampler2D grain;
varying vec4 vTone;
varying vec3 vPanel;`).replace(`#include <color_fragment>`,`float cover = vColor.a > .5 ? .04 : .62;
diffuseColor = vec4(vColor.a > .5 ? vec3(0.) : vColor.rgb, 1.);`).replace(`#include <opaque_fragment>`,`
        vec3 shine = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
        if (climate.x > .02) shine *= 1. + climate.x * smoothstep(.72, .9, texture2D(grain, vec2(vPanel.x + vPanel.z * .3, vPanel.y - vPanel.z * .2) * .9).b);
        float veil = clamp(cover + max(shine.r, max(shine.g, shine.b)) * .55, 0., 1.);
        outgoingLight = (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse) * cover / veil + shine / veil;
        diffuseColor.a = veil;
        #include <opaque_fragment>`)},e.materials.set(`car-glass`,t),t}function ls(e){if(!e.materials.has(`car-ghost`)){e.materials.set(`car-ghost-depth`,new se({colorWrite:!1}));let t=new it({color:`#54e3e1`,transparent:!0,opacity:.24,depthWrite:!1,fog:!0});t.onBeforeCompile=e=>{e.fragmentShader=e.fragmentShader.replace(`#include <opaque_fragment>`,`
        float edge = pow(1. - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.);
        outgoingLight = diffuse * (.55 + 1.6 * edge) * mix(.8, 1.2, climate.w);
        diffuseColor.a = opacity + .5 * edge;
        #include <opaque_fragment>`)},e.materials.set(`car-ghost`,t)}return{depth:e.materials.get(`car-ghost-depth`),skin:e.materials.get(`car-ghost`)}}var us={sport:{pad:`#29313b`,insert:`#354654`,accent:`#75e3ed`,rim:`#191d24`,spoke:`#83929d`},rally:{pad:`#292c30`,insert:`#505861`,accent:`#ffb93f`,rim:`#292a2d`,spoke:`#b0bdc3`},muscle:{pad:`#332d2a`,insert:`#764934`,accent:`#ffe1a2`,rim:`#79422b`,spoke:`#c0bdaf`},buggy:{pad:`#343c3d`,insert:`#566451`,accent:`#faad58`,rim:`#24282a`,spoke:`#848f91`},kart:{pad:`#262a31`,insert:`#3e4852`,accent:`#ff6951`,rim:`#242830`,spoke:`#8b9aa2`}},ds=[[0,1,!0],[.5,.5,!1],[.5,-.5,!1],[0,-1,!0],[-.5,-.5,!1],[-.5,.5,!1],[0,0,!0]],fs=[`012345`,`12`,`01643`,`01623`,`5612`,`05623`,`056432`,`012`,`0123456`,`501623`];function ps(e,t,n,r,i,a,o){let s=String(t);for(let t=0;t<s.length;t++){let c=n+(s.length/2-t-.5)*a*1.55;for(let n of fs[Number(s[t])]){let[t,s,l]=ds[Number(n)];e.add(`box`,o,c-t*a,r+s*a,i,a*(l?.9:.2),a*(l?.2:.9),.001,0,0,0,`unlit`)}}}function ms(e,t,n,r,i,a,o){let s=`cockpit-binnacle/`+n;if(!e.geometries.has(s)){let t=new gr;t.moveTo(-.18,-.086),t.lineTo(.17,-.086),n===`sport`||n===`muscle`?(t.quadraticCurveTo(.185,-.084,.185,-.06),t.lineTo(.178,.018),t.quadraticCurveTo(.163,.101,.082,.103),t.quadraticCurveTo(.04,.106,-.017,.068),t.quadraticCurveTo(-.041,.056,-.066,.072),t.quadraticCurveTo(-.16,.1,-.177,.02)):(t.lineTo(.185,-.066),t.lineTo(.185,.058),t.lineTo(.154,.089),t.lineTo(-.135,.089),t.lineTo(-.18,.045)),t.closePath(),e.geometries.set(s,new te(t,{depth:.095,bevelEnabled:!0,bevelThickness:.006,bevelSize:.005,bevelSegments:2,curveSegments:12}))}let c=new R(e.geometry(s),e.mat(r.pad));c.position.set(i,a,o+.008),t.add(c)}function hs(e,t,n,r,i){let{driverEye:a,model:o}=r,s=a.y-.202,c=a.z+.72,l=o===`muscle`,u=l?`#f1dfb8`:`#17232b`,d=l?`#302c28`:`#c9dfdd`;if(ms(e,n,o,i,a.x,s,c),o===`rally`||o===`buggy`||o===`kart`)for(let e of[-1,1])t.add(`disc`,i.spoke,a.x+.16*e,s-.061,c,.012,.009,.012,Math.PI/2);let f=[];for(let r=0;r<2;r++){let o=r===0,l=a.x+(o?.08:-.091),p=o?.084:.062;t.add(`disc`,i.spoke,l,s,c,2*p,.02,2*p,Math.PI/2,0,0,`metal`),t.add(`disc`,u,l,s,c-.011,1.86*p,.006,1.86*p,Math.PI/2);let m=o?22:12;for(let e=0;e<=m;e++){let n=-2.04+e*4.08/m,r=p*(e%2?.08:.15),i=p*.86-r/2;t.add(`box`,e>m*.82?`#de6847`:d,l-i*Math.sin(n),s+i*Math.cos(n),c-.016,.002,r,.002,0,0,n,`unlit`),o&&[0,6,12,18,22].includes(e)&&ps(t,e*10,l-p*.54*Math.sin(n),s+p*.54*Math.cos(n),c-.017,.005,d)}let h=new F;h.position.set(l,s,c-.02);let g=new R(e.geometry(`box`),e.mat(`#ff764c`,`unlit`));g.position.y=p*.31,g.scale.set(.004,p*.92,.003),h.add(g),n.add(h),f.push(h),t.add(`disc`,i.spoke,l,s,c-.024,.016,.006,.016,Math.PI/2,0,0,`metal`)}r.needles=f}function gs(e,t,n){let r=e.userData;if(n&&!r.cockpit){let e=new F,n=new po(t);hs(t,n,e,r,us[r.model]),e.add(n.build()),r.chassis.add(e),r.cockpit=e}r.cockpit&&(r.cockpit.visible=n,r.kit.has(`cockpit`)&&!r.interior&&(r.interior=new R(r.kit.geometry(`cockpit`),r.parts.body.material),r.interior.receiveShadow=r.interior.userData.keepsShadow=!0,r.cockpit.add(r.interior))),tl(e)}var _s={sport:{x:.61,front:2.053,frontY:.545,rear:-2.11,rearY:.68},rally:{x:.63,front:1.8,frontY:.765,rear:-1.86,rearY:.81},muscle:{x:.67,front:2.163,frontY:.77,rear:-2.17,rearY:.75},buggy:{x:.46,front:1.56,frontY:.63,rear:-1.53,rearY:.68},kart:{x:.55,front:1.56,frontY:.45,rear:-1.48,rearY:.48}},ec=`#aa2232`,tc=`#ff6055`;function nc(e,t,n,r){let{x:i,front:a,frontY:o}=_s[r];t.material=n.mat(ec,`unlit`),t.receiveShadow=!1,e.userData.tailLenses=t,e.userData.runningLightMaterial=t.material,e.userData.stopLightMaterial=n.mat(tc,`unlit`),e.userData.headlightMounts=[-i,i].map(e=>new E(e,o,a+.13))}function rc(e){return!!(e.brakeLights||e.hardBraking||e.handbraking)}function ic(){let e=new O(`#ffefd3`,60,105,.36,.95,1);return e.target.position.set(0,-1.05,20),e.add(e.target),e}function ac(e,t){let{x:n,rear:r,rearY:i,front:a,frontY:o}=_s[t],s=new I;s.setAttribute(`position`,new M([-n,i,r-.11,n,i,r-.11,-n,o,a+.12,n,o,a+.12],3)),e.lensLight??={height:{value:1},glare:{value:0}};let c=new ur({depthWrite:!1,transparent:!0,blending:2,uniforms:{...ci(),...e.lensLight,braking:{value:!1}},vertexShader:`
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
      }`}),l=new _n(s,c);return l.renderOrder=3,l.userData.ownsMat=l.userData.ownsGeo=!0,l}var oc=new WeakMap,sc=new j,cc=new j().makeRotationY(Math.PI),lc={sport:[1.27,1.01,.39],rally:[1.17,.98,.41],buggy:[1.2,1.08,.48],muscle:[1.38,.98,.41],kart:[1,.97,.31]},uc=(e,t,n)=>new E(e,t,n);function dc(e){if(oc.has(e))return oc.get(e);let t=new Map,{position:n}=e.attributes;for(let e=0;e<n.count;e++){let r=uc(n.getX(e),n.getY(e),n.getZ(e)),i=Math.round(r.x*25)+`,`+Math.round(r.z*25),a=t.get(i);a?r.y>a.top.y?a.top=r:r.y<a.bottom.y&&(a.bottom=r):t.set(i,{top:r,bottom:r})}let r=[];for(let{top:e,bottom:n}of t.values())r.push(e),e.y-n.y>.001&&r.push(n);let i={profile:r,bounds:new gn().setFromBufferAttribute(n)};return oc.set(e,i),i}var fc={sport:[.28,1.2,-.15],rally:[.29,1.38,-.13],muscle:[.32,1.32,-.09],buggy:[0,1.32,-.3],kart:[0,1.035,.025]};function pc(e,t,[n,r,i],a){let o=a=>{let o=new A(e.userData.kit.geometry(`wheel`,!0),t,4);return o.instanceMatrix.setUsage(et),o.boundingSphere=new mr(uc(0,i,0),Math.hypot(r,n)+i+.5),e.userData[a]=o,e.add(o),o};o(`tyres`).castShadow=!a,a||(o(`brakes`).visible=!1);for(let t of[-1,1])for(let a of[-1,1]){let o=t*r,s=a*n,c=new F,l=new F;t<0&&(l.rotation.y=Math.PI),c.name=(a===1?`front`:`rear`)+(t<0?`-right`:`-left`),c.position.set(o,i,s),c.add(l),e.add(c),e.userData.wheels.push({knuckle:c,roller:l,radius:i,front:a>0})}e.userData.wheelbase=2*n,mc(e)}function mc(e){let{wheels:t,tyres:n,brakes:r}=e.userData;for(let e=0;e<t.length;e++){let{knuckle:i,roller:a}=t[e];i.updateMatrix(),a.updateMatrix(),n.setMatrixAt(e,sc.multiplyMatrices(i.matrix,a.matrix)),r&&r.setMatrixAt(e,a.rotation.y?sc.multiplyMatrices(i.matrix,cc):i.matrix)}n.instanceMatrix.needsUpdate=!0,r&&(r.instanceMatrix.needsUpdate=!0)}function hc(e,t){(function(e,t){let n=e.userData;n.tailLenses&&(n.tailLenses.material=rc(t)?n.stopLightMaterial:n.runningLightMaterial)})(e,t);let{chassis:n,wheels:r,wheelbase:i}=e.userData;n.position.y=t.spring||0,n.rotation.x=0;let a=t.steerAngle||0;if(e.userData.steeringWheel&&(e.userData.steeringWheel.rotation.z=-a*3.2),e.userData.needles&&e.userData.cockpit.visible){let n=Math.abs(t.speed||0)*3.6;e.userData.needles[0].rotation.z=-2.04+Math.min(n/220,1)*4.08;let r=t.yaw||0,i=(t.vx||0)*Math.cos(r)-(t.vz||0)*Math.sin(r),a=Math.atan2(i,Math.max(2,Math.abs(t.speed||0)));e.userData.needles[1].rotation.z=Math.max(-2.04,Math.min(2.04,a*4))}let o=Math.tan(a)/i;for(let{knuckle:e,roller:n,radius:a,front:s}of r)s&&(e.rotation.y=Math.atan(i*o/(1-e.position.x*o))),n.rotation.x=(t.wheelTravel||0)/a%(Math.PI*2);mc(e)}var gc=new se({colorWrite:!1,depthWrite:!1});function _c(e,t=`sport`,n=`#ff6830`,r=!1){l.includes(t)||(t=`sport`),s(n)||(n=`#ff6830`);let i=new F,a=new F,o=lc[t],c=is(e,t,o,_s[t]),u=uc(...fc[t]);Object.assign(a.userData,{chassis:i,model:t,color:n,kit:c,layout:o,driverEye:u,wheels:[],parts:{},ghost:r,near:null}),a.add(i);let d=r&&ls(e),f=r?d.skin:ss(e,n),p=(e,t)=>{let n=a.userData.parts[e]=new R(c.geometry(e,!0),t);return n.userData.keepsShadow=!0,n.receiveShadow=!r&&e!==`glass`,i.add(n),n};if(p(`body`,f),r){let e=p(`mask`,d.depth);e.renderOrder=-1,e.receiveShadow=!1}else{p(`driver`,f),p(`caster`,gc).castShadow=!0,t!==`buggy`&&t!==`kart`&&(i.userData.exteriorGlass=p(`glass`,cs(e)),i.userData.exteriorGlass.renderOrder=1);let n=new F;n.position.set(u.x,u.y-.345,u.z+.51),n.rotation.x=-.24,a.userData.steeringWheel=p(`steer`,f),n.add(a.userData.steeringWheel),i.add(n),nc(a,p(`tail`,null),e,t)}pc(a,f,o,r);for(let e of[`tyres`,`brakes`])a.userData[e]&&(a.userData[e].receiveShadow=!r,a.userData[e].userData.keepsShadow=!0);return el(a,!1),a}function el(e,t){let{kit:n,parts:r,tyres:i,brakes:a,version:o}=e.userData;if(e.userData.near===t&&o===n.version)return;e.userData.near=t,e.userData.version=n.version;let s=n.version>0;r.body.geometry=n.geometry(`body`,!t),i.geometry=n.geometry(`wheel`,!t);let{profile:c,bounds:l}=dc(n.geometry(`body`,!0));e.userData.rolloverProfile=c,e.userData.chassisBounds=r.glass?l.clone().union(dc(n.geometry(`glass`,!0)).bounds):l,r.mask?r.mask.geometry=r.body.geometry:(r.driver.geometry=n.geometry(`driver`,!t),r.tail.geometry=n.geometry(`tail`,!t),r.glass&&(r.glass.geometry=n.geometry(`glass`,!t)),r.caster.geometry=n.geometry(`body`,!0),r.steer.geometry=s?n.geometry(`steer`):n.geometry(`driver`,!0),a.geometry=s?n.geometry(`brake`):i.geometry,tl(e))}function tl(e){let{parts:t,brakes:n,near:r,version:i,cockpit:a}=e.userData,o=!!a?.visible;n.visible=r&&i>0,t.steer.visible=i>0&&(r||o),t.driver.visible=!o,t.glass&&(t.glass.visible=!o)}function nl(e,t,n){if(n){let n=new R(t.userData.kit.geometry(`far`),ls(e).skin);return n.userData.keepsShadow=!0,n.userData.rig=t,n}e.materials.has(`far-car`)||e.materials.set(`far-car`,new me({vertexColors:!0,roughness:.38,metalness:.1}));let r=new R(new I,e.materials.get(`far-car`));return r.castShadow=r.receiveShadow=!0,r.userData.ownsGeo=!0,Object.assign(r.userData,{rig:t,braking:!1,running:t.userData.runningLightMaterial.color,stop:t.userData.stopLightMaterial.color}),rl(r),r}function rl(e){let{rig:t,running:n,stop:r,braking:i}=e.userData,{kit:a,color:o}=t.userData;e.userData.version=a.version;let s=a.geometry(`far`),c=s.attributes.color,l=new L(o),u=new L,d=new Float32Array(c.count*3),f=[];for(let e=0;e<c.count;e++){let t=c.getW(e);t>.85?u.copy(l):u.setRGB(c.getX(e),c.getY(e),c.getZ(e)),t>.15&&t<.35&&(f.push(e),u.copy(i?r:n)),u.toArray(d,e*3)}let{geometry:p}=e;p.dispose(),p.setAttribute(`position`,s.attributes.position),p.setAttribute(`normal`,s.attributes.normal),p.setAttribute(`color`,new P(d,3)),p.setIndex(s.index),p.boundingSphere=s.boundingSphere,e.userData.tail=f}function il(e,t){let{rig:n,tail:r,running:i,stop:a}=e.userData;if(!r){e.geometry=n.userData.kit.geometry(`far`);return}let o=rc(t),s=e.userData.version!==n.userData.kit.version;if(o===e.userData.braking&&!s)return;e.userData.braking=o,s&&rl(e);let c=e.geometry.attributes.color,l=o?a:i;for(let t of e.userData.tail)c.setXYZ(t,l.r,l.g,l.b);c.needsUpdate=!0}var al=new hn(-1,1,1,-1,0,1),ol=class{constructor(){this.geometry=new I,this.geometry.setAttribute(`position`,new M([-1,-1,0,3,-1,0,-1,3,0],3)),this.mesh=new R(this.geometry),this.mesh.frustumCulled=!1,this.scene=new ct().add(this.mesh),this.scene.matrixWorldAutoUpdate=!1,this.materials=[]}material(e,t,n){let r=new ur({uniforms:e,fragmentShader:t,depthTest:!1,depthWrite:!1,toneMapped:!1,...n,vertexShader:`varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`});return this.materials.push(r),r}render(e,t,n,r=0,i=0){this.mesh.material=t,e.setRenderTarget(n,r,i),e.render(this.scene,al)}dispose(){this.geometry.dispose();for(let e of this.materials)e.dispose()}};function sl(e,t){let n=e.getRenderTarget(),r=e.getActiveCubeFace(),i=e.getActiveMipmapLevel(),{enabled:a}=e.xr,{autoUpdate:o}=e.shadowMap,{autoClear:s}=e;e.xr.enabled=!1,e.shadowMap.autoUpdate=!1,e.autoClear=!1;try{t()}finally{e.setRenderTarget(n,r,i),e.xr.enabled=a,e.shadowMap.autoUpdate=o,e.autoClear=s}}var cl=`vec3 open(vec3 c) { return c / max(1. - max(c.r, max(c.g, c.b)), .0006); }`,ll=class{constructor(e,{samples:t=4,shading:n=!1}={}){this.renderer=e,this.shading=n;let r={type:le,depthBuffer:!1,minFilter:D,magFilter:D};this.frame=new ue(4,4,{...r,depthBuffer:!0,samples:t}),n&&(this.frame.depthTexture=new ee(4,4,fe),this.contact=[0,1].map(()=>new ue(2,2,{...r,type:ne}))),this.levels=Array.from({length:5},()=>new ue(2,2,r)),this.pass=new ol;let i=e=>({value:e}),a=this.texel=i(new un),o=this.source=i(null);this.down=this.pass.material({source:o,texel:a,first:this.first=i(!0)},`
      uniform sampler2D source; uniform vec2 texel; uniform bool first; varying vec2 vUv;
      ${cl}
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
      }`,{blending:5,blendSrc:201,blendDst:201,blendEquation:100}),n&&this.makeContact(),this.finish=this.pass.material({...ci(),frame:i(this.frame.texture),glow:i(this.levels[0].texture),contact:i(this.contact?.[0].texture??null),texel:a,speed:this.speed=i(0),size:this.size=i(new un)},`
      ${pi}
      uniform sampler2D frame, glow, contact; uniform vec2 size; uniform float speed; varying vec2 vUv;
      ${cl}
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
      }`)}makeContact(){let e=e=>({value:e});this.lens=e(new cn);let t=`
      uniform highp sampler2D depth; uniform vec4 lens; uniform vec2 pixel; varying vec2 vUv;
      float viewZ(vec2 uv) { return lens.x * lens.y / (lens.y - texture(depth, uv).r * (lens.y - lens.x)); }`;this.pixel=e(new un),this.search=this.pass.material({depth:e(this.frame.depthTexture),lens:this.lens,pixel:this.pixel},`
      ${t}
      vec3 at(vec2 uv) { float z = viewZ(uv); return vec3((uv * 2. - 1.) * lens.zw * z, -z); }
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
      }`),this.smooth=this.pass.material({depth:e(this.frame.depthTexture),lens:this.lens,pixel:this.pixel,source:this.source,along:this.along=e(new un)},`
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
      }`)}resize(e,t){(this.frame.width!==e||this.frame.height!==t)&&(this.frame.setSize(e,t),this.contact?.forEach(n=>n.setSize(Math.ceil(e/2),Math.ceil(t/2))),this.levels.forEach((n,r)=>n.setSize(Math.max(1,e>>r+1),Math.max(1,t>>r+1))))}draw(e,t,n=0){let{renderer:r,pass:i,levels:a,frame:o}=this,{width:s,height:c}=r.domElement;this.resize(s,c),B.present[0]=1,r.setRenderTarget(o),r.render(e,t),B.present[0]=2,sl(r,()=>{if(this.shading){let e=Math.tan(t.fov*Math.PI/360);this.lens.value.set(t.near,t.far,e*t.aspect,e),this.pixel.value.set(1/this.contact[0].width,1/this.contact[0].height),i.render(r,this.search,this.contact[0]),this.source.value=this.contact[0].texture,this.along.value.set(1,0),i.render(r,this.smooth,this.contact[1]),this.source.value=this.contact[1].texture,this.along.value.set(0,1),i.render(r,this.smooth,this.contact[0])}let e=o;for(let[t,n]of a.entries())this.first.value=t===0,this.source.value=e.texture,this.texel.value.set(1/e.width,1/e.height),i.render(r,this.down,n),e=n;for(let e=a.length-1;e>0;e--)this.source.value=a[e].texture,this.texel.value.set(1/a[e].width,1/a[e].height),i.render(r,this.up,a[e-1]);this.speed.value=n,i.render(r,this.finish,null)}),r.setRenderTarget(null)}dispose(){this.frame.depthTexture?.dispose(),this.frame.dispose(),this.contact?.forEach(e=>e.dispose());for(let e of this.levels)e.dispose();this.pass.dispose()}},ul=6360,dl=6460,fl=[.005802,.013558,.0331],pl=.003996,ml=44e-5,hl=[65e-5,.001881,85e-6],gl=64,_l=24,eu=24,tu=8,nu=(e,t,n)=>Math.max(t,Math.min(n,e));function ru(e,t){t[0]=Math.exp(-e/8),t[1]=Math.exp(-e/1.2),t[2]=Math.max(0,1-Math.abs(e-25)/15)}function iu(e,t){let n=e*e*(t*t-1)+ul*ul;return t<0&&n>=0?{distance:-e*t-Math.sqrt(n),ground:!0}:{distance:-e*t+Math.sqrt(Math.max(0,e*e*(t*t-1)+dl*dl)),ground:!1}}var au=class{constructor(){this.turbidity=0,this.transmittance=new Float32Array(4608),this.multiple=new Float32Array(576),this.d=new Float32Array(3),this.a=new Float32Array(3),this.b=new Float32Array(3),this.setTurbidity(1)}setTurbidity(e){if(e===this.turbidity)return;this.turbidity=e;let{transmittance:t,d:n}=this;for(let r=0;r<_l;r++)for(let i=0;i<gl;i++){let a=6360.01+(r/23)**2*99.98,o=i/63*2-1,s=Math.sign(o)*o*o,{distance:c}=iu(a,s),l=[0,0,0];for(let t=0;t<24;t++){let r=c*((t+.5)/24)**2,i=c*(2*t+1)/576;ru(Math.max(0,Math.sqrt(a*a+r*r+2*a*s*r)-ul),n);let o=n[1]*.004436000000000001*e;for(let e=0;e<3;e++)l[e]+=i*(n[0]*fl[e]+o+n[2]*hl[e])}for(let e=0;e<3;e++)t[(r*gl+i)*3+e]=Math.exp(-l[e])}this.scatterAgain()}through(e,t,n){let r=(Math.sign(t)*Math.sqrt(Math.abs(t))+1)/2*63,i=Math.sqrt(nu((e-ul)/100,0,1))*23,a=Math.min(62,Math.floor(r)),o=Math.min(22,Math.floor(i)),s=r-a,c=i-o,l=nu((t- -Math.sqrt(Math.max(0,1-(ul/e)**2)))/.018+.5,0,1),u=(o*gl+a)*3,d=u+192;for(let e=0;e<3;e++){let t=this.transmittance;n[e]=l*((t[u+e]*(1-s)+t[u+3+e]*s)*(1-c)+(t[d+e]*(1-s)+t[d+3+e]*s)*c)}return n}scatterAgain(){let{multiple:e,turbidity:t}=this;for(let n=0;n<tu;n++)for(let r=0;r<eu;r++){let i=6360.02+(n/7)**2*99.9,a=r/23*2-1,o=Math.sign(a)*a*a,s=[0,0,0],c=[0,0,0];for(let e=0;e<32;e++){let n=1-(2*e+1)/32,r=e*2.399963,a=Math.sqrt(1-n*n),l=n*o+a*Math.cos(r)*Math.sqrt(1-o*o),{distance:u,ground:d}=iu(i,n),f=[1,1,1];for(let e=0;e<10;e++){let r=u*((e+.5)/10)**2,a=u*(2*e+1)/100,d=Math.sqrt(i*i+r*r+2*i*n*r);ru(Math.max(0,d-ul),this.d),this.through(d,nu((i*o+r*l)/d,-1,1),this.a);for(let e=0;e<3;e++){let n=this.d[0]*fl[e]+this.d[1]*pl*t,r=n+this.d[1]*ml*t+this.d[2]*hl[e],i=Math.exp(-r*a),o=f[e]*n*(1-i)/Math.max(r,1e-7);s[e]+=o*this.a[e]/(4*Math.PI),c[e]+=o,f[e]*=i}}if(d){this.through(6360.01,nu((i*o+u*l)/ul,-1,1),this.a);let e=nu((i*o+u*l)/ul,0,1)*.25/Math.PI;for(let t=0;t<3;t++)s[t]+=f[t]*this.a[t]*e}}for(let t=0;t<3;t++)e[(n*eu+r)*3+t]=s[t]/32/(1-Math.min(.92,c[t]/32))}}echo(e,t,n){let r=(Math.sign(t)*Math.sqrt(Math.abs(t))+1)/2*23,i=Math.sqrt(nu((e-ul)/100,0,1))*7,a=Math.min(22,Math.floor(r)),o=Math.min(6,Math.floor(i)),s=r-a,c=i-o,l=(o*eu+a)*3,u=l+72,d=this.multiple;for(let e=0;e<3;e++)n[e]=(d[l+e]*(1-s)+d[l+3+e]*s)*(1-c)+(d[u+e]*(1-s)+d[u+3+e]*s)*c;return n}sunlight(e,t=new Float32Array(3)){this.through(6360.1,e,t);for(let e=0;e<3;e++)t[e]*=4;return t}radiance(e,t,n,r,i){let{d:a,a:o,b:s,turbidity:c}=this,l=6360.1,u=Math.sqrt(1-e*e),d=Math.sqrt(1-n*n),{distance:f}=iu(l,e);i.fill(0);let p=[1,1,1],m=e*n+u*d*t,h=.76,g=[m,-m].map(e=>[.0596831*(1+e*e),.1193662*(1-h*h)*(1+e*e)/(2.5776*(1.5776-2*h*e)**1.5)]);for(let t=0;t<14;t++){let u=f*((t+.5)/14)**2,d=f*(2*t+1)/196,h=Math.sqrt(l*l+u*u+2*l*e*u);ru(Math.max(0,h-ul),a);let _=(l*n+u*m)/h;for(let e=0;e<2;e++){let t=e?r:1;if(!t)continue;let n=nu(e?-_:_,-1,1);this.through(h,n,o),this.echo(h,n,s);for(let n=0;n<3;n++){let r=a[0]*fl[n],l=a[1]*pl*c,u=r+l+a[1]*ml*c+a[2]*hl[n],f=o[n]*(r*g[e][0]+l*g[e][1])+s[n]*(r+l);i[n]+=4*t*p[n]*f*(1-Math.exp(-u*d))/Math.max(u,1e-7)}}for(let e=0;e<3;e++)p[e]*=Math.exp(-d*(a[0]*fl[e]+a[1]*.004436000000000001*c+a[2]*hl[e]))}return i}},ou={coast:{start:.36,turbidity:1.1,tint:[1,1,1],ground:[.1,.22,.24],skyline:.02,nightTop:[.009,.018,.044],nightLow:[.04,.066,.104],haze:52e-5,fall:.013,base:-11,hazeTint:[.94,1,1.04],clouds:.72,exposure:[1.7,4.8],low:[.95,1,1.07],high:[1.04,1,.95],saturation:1.12,contrast:1.06},canyon:{start:.2,turbidity:1.9,tint:[1.05,1,.92],ground:[.3,.17,.1],skyline:.06,nightTop:[.009,.015,.036],nightLow:[.05,.06,.092],haze:62e-5,fall:.01,base:-15,hazeTint:[1.12,1,.84],clouds:.5,exposure:[1.6,4.8],low:[1.02,.98,1.02],high:[1.06,1,.92],saturation:1.1,contrast:1.08},neon:{start:.5,turbidity:2.2,tint:[.96,.96,1.05],ground:[.1,.09,.11],skyline:.22,nightTop:[.011,.024,.078],nightLow:[.082,.064,.168],cityGlow:[.036,.031,.062],nightfall:.2,haze:85e-5,fall:.012,base:-33,hazeTint:[1,.96,1.05],clouds:.7,exposure:[3.3,2.6],low:[.96,.97,1.1],high:[1.03,1,1],saturation:1.14,contrast:1.08}},su={"summit-run":{start:.115,turbidity:.8,tint:[1,1,1],ground:[.1,.13,.06],skyline:.12,azimuth:0,nightTop:[.007,.014,.034],nightLow:[.03,.046,.076],haze:58e-5,fall:.0075,hazeTint:[.96,1,1.02],clouds:.85,exposure:[1.75,4.6],low:[.94,.99,1.08],high:[1.045,1,.945],saturation:1.1,contrast:1.07},"skyport-rush":{start:.18,azimuth:-.71,turbidity:1,ground:[.16,.22,.23],clouds:.6},"palm-sprint":{start:.335,azimuth:.505,turbidity:1.35,hazeTint:[1.04,1,.95],clouds:.65,low:[.95,1,1.05],high:[1.07,1,.91],saturation:1.16},"tidal-viaduct":{start:.405,turbidity:2,hazeTint:[1.08,1,.92],haze:7e-4,clouds:.8,exposure:[1.7,5.2],nightTop:[.012,.019,.044],nightLow:[.066,.078,.104],low:[.93,1,1.07],high:[1.1,1,.86],saturation:1.08},"neon-switchback":{start:.512},"midnight-express":{start:.585,tint:[.95,1,1.04],nightLow:[.058,.052,.07],cityGlow:[.034,.028,.04],low:[.93,1,1.08],high:[1.08,1,.89]},"redrock-rally":{start:.2,clouds:.35},"caldera-rift":{start:.425,turbidity:2.6,tint:[1.04,.97,.97],ground:[.07,.05,.05],hazeTint:[1.12,.97,.92],haze:8e-4,nightTop:[.022,.015,.026],nightLow:[.12,.066,.072],exposure:[1.6,5.2],low:[1,.96,1.06],high:[1.08,1,.9],clouds:.75}};function cu(e,t){return{azimuth:0,...ou[e]??ou.coast,...su[t]}}var lu=180,{smoothstep:uu,lerp:du,clamp:fu}=N,pu=40,mu=16,hu=26,gu=-.24,_u=new Map;function ed(e){let t=_u.get(e);if(t)return t;let n=new au,r=new Float32Array(3);n.setTurbidity(e);let i=new Float32Array(640*hu*3),a=new Uint16Array(640*hu*4);for(let e=0,t=0;e<hu;e++){let o=gu+(e/25)**2*1.24;for(let e=0;e<pu;e++)for(let s=0;s<mu;s++,t++){n.radiance((e/39)**2*.9999,Math.cos(s/15*Math.PI),o,0,r);for(let e=0;e<3;e++)i[t*3+e]=r[e],a[t*4+e]=ge.toHalfFloat(r[e]);a[t*4+3]=15360}}let o=new hr(a,mu,pu,hu);Object.assign(o,{type:le,format:pt,minFilter:D,magFilter:D}),o.needsUpdate=!0;let s=Float32Array.from({length:192},()=>0);for(let e=0;e<64;e++)s.set(n.sunlight((e/63)**2),e*3);return t={values:i,texture:o,sunlight:s},_u.set(e,t),t}function td({values:e},t,n,r,i){let a=Math.acos(fu(n,-1,1))/Math.PI*15,o=Math.sqrt(fu(t,0,1))*39,s=Math.sqrt(fu((r-gu)/1.24,0,1))*25,c=Math.min(14,a|0),l=Math.min(38,o|0),u=Math.min(24,s|0),d=a-c,f=o-l,p=s-u,m=1920,h=u*m+l*48+c*3;for(let t=0;t<3;t++){let n=t=>(e[t]*(1-d)+e[t+3]*d)*(1-f)+(e[t+48]*(1-d)+e[t+48+3]*d)*f;i[t]=n(h+t)*(1-p)+n(h+t+m)*p}return i}function nd({sunlight:e},t,n){let r=Math.sqrt(fu(t,0,1))*63,i=Math.min(62,r|0),a=r-i;for(let t=0;t<3;t++)n[t]=e[i*3+t]*(1-a)+e[i*3+3+t]*a;return n}var rd=Array.from({length:128},(e,t)=>{let n=1-(2*t+1)/128,r=Math.sqrt(1-n*n),i=t*2.399963;return[r*Math.cos(i),n,r*Math.sin(i)]}),id=[.72,.88,1.16],ad=.105,od=class{constructor(e,t){this.theme=e,this.elapsed=0,this.up=new Float32Array(3),this.setPalette(t)}setPalette(e={}){this.look=cu(this.theme,e.mapId),this.elapsed&&this.start!==void 0||(this.start=this.look.start),this.table=ed(this.look.turbidity)}update({scenery:e,scene:t,sun:n},r,i=io(`clear`),a=0){let{cloud:o,rain:s,mist:c,wet:l}=i,{look:u,table:d,up:f}=this;this.elapsed=(this.elapsed+r)%lu;let p=(this.elapsed/lu+this.start)*Math.PI*2,m=e.dome.material.uniforms,h=Math.cos(p),g=Math.sin(p),_=m.solarDirection.value.set(-.8*h+.24*g,.9165*g,.6*h+.32*g).normalize();if(u.azimuth){let e=Math.cos(u.azimuth),t=Math.sin(u.azimuth);_.set(_.x*e+_.z*t,_.y,_.z*e-_.x*t)}let v=uu(_.y,-.22,.28),y=1-uu(_.y,-.2,u.nightfall??.06),b=Math.max(1e-4,Math.hypot(_.x,_.z)),x=_.x/b,S=_.z/b,C=nd(d,Math.abs(_.y),new Float32Array(3)),w=1-.965*uu(o,.12,.95),T=_.y>=0;for(let e=0;e<3;e++)C[e]*=T?1:ad*id[e];let E=uu(Math.abs(_.y),0,.05),D=new Float32Array(3),ee=new Float32Array(3),O=new Float32Array(3),te=m.deck.value,ne=.55-.22*s,re=(e,t,n,r)=>{let i=Math.max(1e-4,Math.hypot(e,n)),a=(e*x+n*S)/i;td(d,t,a,_.y,D),td(d,t,-a,-_.y,ee);let o=(1-Math.max(0,t))**3;for(let e=0;e<3;e++)r[e]=u.tint[e]*(D[e]+ee[e]*ad*id[e])+y*du(u.nightTop[e],u.nightLow[e],o);return r},k=new Float32Array(3);f.fill(0);for(let[e,t,n]of rd)if(t>0){re(e,t,n,k);for(let e=0;e<3;e++)f[e]+=k[e]*t*4*Math.PI/rd.length}for(let e=0;e<3;e++)O[e]=f[e]+C[e]*E*Math.abs(_.y);let ie=.3*O[0]+.59*O[1]+.11*O[2];for(let e=0;e<3;e++)te[e]=du(ie,O[e],.35)*[.97,1,1.05][e]*ne/Math.PI+y*(u.cityGlow?.[e]??0);let{skyLight:ae}=B,oe=m.ground.value,A=uu(o,.05,.95),se=e=>du(O[e],te[e]*Math.PI*1.1,A);for(let e=0;e<3;e++)oe[e]=u.ground[e]*se(e)/Math.PI;ae.fill(0);for(let[e,t,n]of rd){if(t>0){re(e,t,n,k);for(let e=0;e<3;e++)k[e]=du(k[e]+O[e]*.045*u.clouds,te[e]*(.7+.6*t),A)}else k.set(oe);let r=4*Math.PI/rd.length*1.28;for(let i=0;i<3;i++)ae[(e>0?0:3)+i]+=k[i]*Math.abs(e)*r,ae[(t>0?6:9)+i]+=k[i]*Math.abs(t)*r,ae[(n>0?12:15)+i]+=k[i]*Math.abs(n)*r}let j=new Float32Array(3),ce=new Float32Array(3),{haze:le,hazeGlow:ue,hazeShape:de}=B;re(-x,.035,-S,j),re(S,.035,-x,k),re(x,.035,S,ce);let M=Math.max(A,c);for(let e=0;e<3;e++){let t=(j[e]+k[e])/2*u.hazeTint[e],n=du(t,te[e]*1.02,M);le[e]=n,ue[e]=Math.max(0,ce[e]*u.hazeTint[e]-t)*(1-M)}le[3]=u.haze*(1+.8*o+.9*y)+.0052*c+.0062*c**3,ue[3]=9,de[0]=u.fall*(1-.8*c),de[1]=u.base,de[2]=.28+.6*c,de[3]=1,t.fog.color.setRGB(le[0],le[1],le[2]),t.fog.density=le[3],t.background.copy(t.fog.color),n.position.copy(_).multiplyScalar(T?90:-90);let fe=Math.max(1e-4,...C);n.color.setRGB(C[0]/fe,C[1]/fe,C[2]/fe),n.intensity=fe*E*w,B.sunRay[0]=n.position.x/90,B.sunRay[1]=n.position.y/90,B.sunRay[2]=n.position.z/90,B.sunRay[3]=+!!T,B.climate[0]=l,B.climate[3]=v;let pe=du(u.exposure[0],u.exposure[1],y)*(1+.28*A*(1-y)+.1*s),me=1-uu(Math.abs(_.y-.02),.03,.3);B.present[1]=pe*(1+.32*me),B.present[2]=u.saturation*(1-.16*A-.1*y),B.present[3]=u.contrast*(1+.03*y-.05*c);for(let e=0;e<3;e++)B.gradeLow[e]=du(u.low[e],[.9,.98,1.13][e],.55*y),B.gradeHigh[e]=du(u.high[e],[.985,1,1.02][e],.6*Math.max(A,y));if(m.daylight.value=v,m.cloud.value.set(u.clouds*(1-.5*c),A,s,y),m.time.value=a,m.skyTable.value=d.texture,m.tint.value.fromArray(u.tint),m.nightTop.value.fromArray(u.nightTop),m.nightLow.value.fromArray(u.nightLow),m.keyColour.value.setRGB(C[0],C[1],C[2]).multiplyScalar(Math.max(.25,E)),m.upColour.value.setRGB(f[0],f[1],f[2]),m.skyline.value=u.skyline,e.water){let r=e.water.material.uniforms;r.far.value.copy(t.fog.color),r.time.value=a,r.lightDir.value.copy(n.position).normalize(),r.glint.value.copy(n.color).multiplyScalar(n.intensity)}}},sd=`
  uniform highp sampler3D skyTable;
  uniform sampler2D noiseMap, cloudMap;
  uniform vec3 solarDirection, tint, nightTop, nightLow, keyColour, upColour, deck, ground;
  uniform vec4 cloud;
  uniform float daylight, time, cloudReady, skyline;
  float hash(vec2 cell) { return fract(sin(dot(cell, vec2(42.2, 91.7))) * 43758.545); }
  vec3 table(float height, float facing, float sun) {
    vec3 at = vec3(acos(clamp(facing, -1., 1.)) / 3.14159, sqrt(clamp(height, 0., 1.)), sqrt(clamp((sun + .24) / 1.24, 0., 1.)));
    return texture(skyTable, at * vec3(15., 39., 25.) / vec3(${mu}., ${pu}., ${hu}.)
      + .5 / vec3(${mu}., ${pu}., ${hu}.)).rgb;
  }
  vec3 skyRadiance(vec3 ray, float detail) {
    float altitude = max(ray.y, 0.);
    vec2 side = normalize(ray.xz + vec2(1e-5));
    float facing = dot(side, normalize(solarDirection.xz + vec2(1e-5)));
    vec3 moonColour = vec3(.72, .88, 1.16) * ${ad};
    // The table is black for a light more than 14 degrees below the horizon.
    vec3 scattered = vec3(0.);
    if (solarDirection.y > -.24) scattered = table(altitude, facing, solarDirection.y);
    if (solarDirection.y < .24) scattered += table(altitude, -facing, -solarDirection.y) * moonColour;
    vec3 col = tint * scattered;
    float low = 1. - altitude;
    col += cloud.w * mix(nightTop, nightLow, low * low * low);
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
  }`;function cd(e){let t=()=>({value:new L}),n=()=>({value:new E});e.clouds??=e.store?.image(`clouds`,{srgb:!0,fill:()=>[128,128,128,0],wrap:1e3})??{value:null};let r=new ur({side:1,depthWrite:!1,depthTest:!1,fog:!1,uniforms:k.merge([]),vertexShader:`
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        gl_Position.z = gl_Position.w;
      }`,fragmentShader:`
      varying vec3 vDirection;
      #include <fog_pars_fragment>
      ${sd}
      void main() {
        vec3 ray = normalize(vDirection);
        vec3 col = skyRadiance(ray, 1.);
        // The same haze that covers distant ground, integrated to the edge of the air.
        float thick = haze.w / hazeShape.x * mix(1., 2.2, hazeShape.z) / max(ray.y + .012, .0025);
        vec3 fade = exp(-min(thick, 60.) * vec3(.80, 1., 1.24));
        float towards = max(0., dot(ray, sunRay.xyz));
        vec3 veil = haze.rgb + hazeGlow.rgb * (.22 * towards * towards + .78 * pow(towards, hazeGlow.w));
        col = mix(veil, col, ray.y > 0. ? fade : vec3(0.));
        // Half a grey level of noise hides the steps of a slow gradient.
        col *= 1. + (fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))) - .5) * .018;
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`});Object.assign(r.uniforms,{...e.airUniforms(),solarDirection:n(),tint:n(),nightTop:n(),nightLow:n(),keyColour:t(),upColour:t(),deck:{value:new Float32Array(3)},ground:{value:new Float32Array(3)},cloud:{value:new cn},daylight:{value:1},time:{value:0},skyline:{value:0},cloudReady:{value:0},skyTable:{value:null},noiseMap:{value:ao(e)},cloudMap:e.clouds});let i=new R(new _e(1350,28,16),r);return i.renderOrder=-100,i.frustumCulled=!1,i.onBeforeRender=()=>{r.uniforms.cloudReady.value=+!!e.clouds.loaded},i.userData.ownsGeo=i.userData.ownsMat=!0,i}function ld({sun:e,scene:t}){e.position.set(-34,74,38),e.color.setRGB(1,.93,.84),e.intensity=1.9,B.sunRay.set([-.38,.826,.424,1]),B.haze.set([.018,.022,.028,.004]),B.hazeGlow.fill(0),B.hazeShape.set([.01,0,1,1]),B.skyLight.set([.62,.7,.82,.72,.66,.6,1.05,1.06,1.1,.16,.15,.15,.8,.79,.8,.46,.5,.58]),B.climate.fill(0),B.climate[3]=.5,B.present.set([2,1.05,1.06,1.06]),B.gradeLow.set([.95,.98,1.06]),B.gradeHigh.set([1.02,1,.98]),t.background.setRGB(.018,.022,.028),t.fog.color.copy(t.background)}var ud=`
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
  }`,dd=64,fd=32,pd=6,md=[[[0,0,-1],[0,-1,0],[1,0,0]],[[0,0,1],[0,-1,0],[-1,0,0]],[[1,0,0],[0,0,1],[0,1,0]],[[1,0,0],[0,0,-1],[0,-1,0]],[[1,0,0],[0,-1,0],[0,0,1]],[[-1,0,0],[0,-1,0],[0,0,-1]]].map(([e,t,n])=>new ae().set(e[0],t[0],n[0],e[1],t[1],n[1],e[2],t[2],n[2])),hd=class{constructor(e,t){this.renderer=e;let n={type:le,minFilter:rt,magFilter:D,depthBuffer:!1};this.source=new tr(dd,{...n,generateMipmaps:!0}),this.blurred=[0,1].map(()=>{let e=new tr(fd,{...n,generateMipmaps:!1});return e.texture.mipmaps=Array.from({length:pd},()=>({})),e}),this.pass=new ol,this.face={value:new ae},this.indoor=!1,this.studio=this.pass.material({face:this.face},`
      uniform mat3 face; varying vec2 vUv;
      ${ud}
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
          float level = .5 * log2(1. / (28. * pdf) / (4. * 3.14159 / ${384*dd}.)) + 1.;
          sum += min(textureLod(sky, l, max(1., level)).rgb, vec3(24.)) * d;
          total += d;
        }
        gl_FragColor = vec4(sum / max(total, .001), 1.);
      }`),this.front=0,this.step=0,this.complete=!1,B.skyMix[2]=5}setSky(e){this.sky?.dispose(),this.sky=this.pass.material({...e.material.uniforms,face:this.face},`
      uniform mat3 face; varying vec2 vUv;
      #include <fog_pars_fragment>
      ${sd}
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
      }`),this.dome=e,this.complete=!1}work(e){let{pass:t,renderer:n}=this,r=this.blurred[1-this.front];if(e<6){this.face.value.copy(md[e]),this.source.texture.generateMipmaps=e===5,t.render(n,this.indoor?this.studio:this.sky,this.source,e);return}let i=Math.floor((e-6)/6),a=(e-6)%6;this.face.value.copy(md[a]),this.rough.value=i/5,t.render(n,this.blur,r,a,i)}update(e=2,t=!1){t!==this.indoor&&(this.complete=!1),this.indoor=t,this.dome.onBeforeRender(),sl(this.renderer,()=>{if(!this.complete){for(let e=0;e<42;e++)this.work(e);this.front=1-this.front,this.step=0,this.complete=!0,this.blend=1,this.old=this.front}else if(!t){if(this.step<42){for(let t=0;t<e&&this.step<42;t++)this.work(this.step++);this.step>=42&&(this.old=this.front,this.front=1-this.front,this.blend=0)}else this.blend+=1/14,this.blend>=1&&(this.blend=1,this.old=this.front,this.step=0)}}),ri[0]=this.blurred[this.old].texture,ri[1]=this.blurred[this.front].texture,B.skyMix[0]=this.blend,B.skyMix[3]=1}dispose(){this.pass.dispose(),this.source.dispose();for(let e of this.blurred)e.dispose()}},gd={half:27,depth:150,ahead:17},_d={half:150,depth:520,ahead:95},ef=new j().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),tf=class{constructor(e,t){this.sun=e,this.far=new dr(0xffffff,0),t.add(this.far,this.far.target),this.size=0,this.frame=0,this.matrix=new j,this.focus=new E,this.axes=[new E,new E,new E];for(let[t,{half:n,depth:r}]of[[e,gd],[this.far,_d]])Object.assign(t.shadow.camera,{left:-n,right:n,top:n,bottom:-n,near:1,far:r}),t.shadow.camera.updateProjectionMatrix(),t.shadow.autoUpdate=!1,t.castShadow=!0}resize(e){if(e===this.size)return!1;this.size=e;for(let t of[this.sun,this.far]){let{shadow:n}=t;if(n.map?.depthTexture?.dispose(),n.map?.dispose(),n.map=null,!e)continue;n.mapSize.set(e,e);let r=new ee(e,e,fe);r.compareFunction=515,r.minFilter=r.magFilter=D,n.map=new ue(e,e,{depthTexture:r,minFilter:w,magFilter:w}),n.map.texture.name=`sunShadow`}return this.frame=0,!0}place(e,{half:t,depth:n,ahead:r},i,a,o){let s=this.axes[2].set(B.sunRay[0],B.sunRay[1],B.sunRay[2]),c=this.axes[0].set(s.z,0,-s.x).normalize(),l=this.axes[1].crossVectors(s,c),u=this.focus.copy(i).addScaledVector(a,r),d=2*t/this.size,f=Math.round(u.dot(c)/d)*d,p=Math.round(u.dot(l)/d)*d,m=Math.round(u.dot(s)/4)*4;u.set(0,0,0).addScaledVector(c,f).addScaledVector(l,p).addScaledVector(s,m),e.target.position.copy(u),e.position.copy(u).addScaledVector(s,n*.55),e.target.updateMatrixWorld(),e.updateMatrixWorld(),e.shadow.needsUpdate=!0;let{camera:h}=e.shadow;h.position.copy(e.position),h.lookAt(u),h.updateMatrixWorld(),this.matrix.multiplyMatrices(ef,h.projectionMatrix).multiply(h.matrixWorldInverse).toArray(B.sunMatrix,o*16)}update(e,t,n){let r=this.resize(t&&this.sun.intensity>.014?e:0);B.sunShadow[0]=+!!this.size,this.size?(B.sunShadow[1]=2*gd.half/this.size,B.sunShadow[2]=2*_d.half/this.size,this.place(this.sun,gd,t,n,0),this.frame++%5==0&&this.place(this.far,_d,t,n,1),r?(ii[0]=ii[1]=null,gi()):this.bind()):(ii[0]=ii[1]=null,gi())}bind(){this.size&&(ii[0]=this.sun.shadow.map.depthTexture,ii[1]=this.far.shadow.map.depthTexture)}dispose(){this.resize(0),this.far.removeFromParent(),this.far.target.removeFromParent(),this.far.dispose()}},nf={low:900,medium:3200,high:7e3},rf=49,af=class{constructor(){let e=ho(6502),t=new Float32Array(nf.high*6);for(let n=0;n<t.length;n+=6){let r=e(),i=e(),a=e();t.set([r,i,a,r,i,a],n)}let n=new I;n.setAttribute(`position`,new P(t,3)),this.roofs=new pr(new Uint8Array(rf*rf),rf,rf,pn);let r=new ur({transparent:!0,depthWrite:!1,uniforms:{...ci(),roofs:{value:this.roofs},time:{value:0},amount:{value:0},tint:{value:new L}},vertexShader:`
        uniform sampler2D roofs;
        uniform float time, amount;
        varying float alpha;
        void main() {
          vec3 span = vec3(36., 16., 36.);
          vec3 velocity = vec3(2.3, -14. - 7. * position.x, 1.2);
          vec3 delta = mod(position * span + velocity * time - cameraPosition, span) - span * .5;
          vec3 p = cameraPosition + delta;
          vec2 tile = floor(p.xz / 12. + .5) + 24.;
          float roof = texture2D(roofs, (tile + .5) / ${rf}.).r * 255.;
          float dist = length(delta);
          float fade = smoothstep(2.4, 5., dist) * (1. - smoothstep(10., 18., dist));
          float tip = float(gl_VertexID % 2);
          alpha = amount * fade * mix(.045, .34, tip);
          if (roof > 0. && p.y < roof + .5 && all(equal(tile, clamp(tile, 0., ${rf-1}.)))) alpha = 0.;
          p += velocity * tip * (.009 + .012 * position.z);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }`,fragmentShader:`
        #include <fog_pars_fragment>
        uniform vec3 tint;
        varying float alpha;
        void main() {
          gl_FragColor = vec4(tint, alpha);
          #include <colorspace_fragment>
        }`});this.mesh=new _r(n,r),this.mesh.frustumCulled=!1,this.mesh.renderOrder=4}update(e,t,n,r,i){if(this.tiles!==e){let t=this.roofs.image.data;t.fill(0);for(let n of e){if(n.type!==`tunnel`)continue;let e=(n.z+24)*rf+n.x+24;t[e]=Math.max(t[e],n.h*3+4)}this.roofs.needsUpdate=!0,this.tiles=e}let a=this.mesh.material.uniforms;a.time.value=n,a.amount.value=Math.sqrt(r),a.tint.value.copy(i).addScalar(.28),this.mesh.geometry.setDrawRange(0,2*Math.ceil(nf[t]*Math.sqrt(r))),this.mesh.visible=!0}dispose(){this.mesh.removeFromParent(),this.mesh.geometry.dispose(),this.mesh.material.dispose(),this.roofs.dispose()}};function of(e){let t=ho(91827),n=new I;n.setAttribute(`position`,new M(Float32Array.from({length:336},t),3));let{x:r,z:i}=e[0].knuckle.position,a=new ur({transparent:!0,depthWrite:!1,uniforms:{...ci(),rear:{value:new un(Math.abs(r),i)},contact:{value:new un},time:{value:0},speed:{value:0},height:{value:0},tint:{value:new L}},vertexShader:`
      uniform vec2 rear, contact;
      uniform float time, speed, height;
      varying float alpha;
      void main() {
        bool left = gl_VertexID % 2 == 0;
        float side = left ? -1. : 1.;
        float age = fract(position.x + time * (2.8 + position.z));
        float t = age * .32;
        vec3 p = vec3(side * rear.x, .085, rear.y - .19);
        p.x += side * (position.y - .37) * (t * 3.7 + .17);
        p.y += t * (1.1 + position.z * 2.7 - 4.9 * t);
        p.z -= t * speed * (.6 + .3 * position.y);
        vec4 source = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * source;
        gl_PointSize = clamp(height * (.06 + age * .41) * (.45 + position.z) / max(1., -source.z), 1., 115.);
        alpha = (left ? contact.x : contact.y) * .15 * (1. - age) * smoothstep(2., 4., -source.z);
      }`,fragmentShader:`
      #include <fog_pars_fragment>
      varying float alpha;
      uniform vec3 tint;
      void main() {
        float r = length(gl_PointCoord - .5);
        gl_FragColor = vec4(tint, alpha * (1. - smoothstep(.035, .5, r)));
        #include <colorspace_fragment>
      }`}),o=new _n(n,a);return o.frustumCulled=!1,o.renderOrder=2,o.userData.ownsMat=o.userData.ownsGeo=!0,o}var sf=3;function cf({scenery:e,surroundings:t,sun:n}){for(let t of[e.dome,n])t.layers.enable(sf);t.group.traverse(e=>e.layers.enable(sf))}var lf=class{constructor(){this.camera=new nr,this.target=new ue(1,1,{type:le}),this.plane=new sn,this.clip=new cn,this.corner=new cn,this.look=new E}draw({renderer:e,camera:t,scene:n,scenery:r,course:i,tyreMarks:a},o,s){let{plane:c,look:l,corner:u,clip:d,target:f,camera:p}=this,m=s?i.surface:r.water,h=s?m.material.userData.weather:m.material.uniforms;c.normal.set(-(s?.sx??0),1,-(s?.sz??0)).normalize(),c.setFromNormalAndCoplanarPoint(c.normal,l.set(o.x,s?.y??m.position.y,o.z));let g=c.distanceToPoint(t.position);if(g<.1)return;p.layers.set(s?0:sf),p.position.copy(t.position).addScaledVector(c.normal,-2*g),p.up.set(0,1,0).applyQuaternion(t.quaternion).reflect(c.normal),t.getWorldDirection(l).reflect(c.normal).add(p.position),p.lookAt(l),p.updateMatrixWorld(),p.projectionMatrix.copy(t.projectionMatrix),h.mirrorMatrix.value.multiplyMatrices(p.projectionMatrix,p.matrixWorldInverse),s&&h.mirrorPlane.value.set(...c.normal,c.constant),s&&(c.constant-=.16),c.applyMatrix4(p.matrixWorldInverse),d.set(...c.normal,c.constant),u.set(Math.sign(d.x),Math.sign(d.y),1,1).applyMatrix4(t.projectionMatrixInverse);let _=d.dot(u);if(_<.001)return;d.multiplyScalar(2/_);let v=p.projectionMatrix.elements;v[2]=d.x,v[6]=d.y,v[10]=d.z+1,v[14]=d.w;let{width:y,height:b}=e.domElement,x=Math.min(.5,768/Math.max(y,b))*(s?1:.5);f.setSize(Math.max(1,Math.round(y*x)),Math.max(1,Math.round(b*x)));let S=e.getRenderTarget(),C=e.shadowMap.autoUpdate,w=a.mesh.visible;try{m.visible=a.mesh.visible=!1,r.dome.position.copy(p.position),e.shadowMap.enabled&&!e.shadowMap.needsUpdate&&(e.shadowMap.autoUpdate=!1),B.present[0]=0,e.setRenderTarget(f),e.render(n,p),h.mirror.value=f.texture,h.hasMirror.value=!0}finally{B.present[0]=2,e.setRenderTarget(S),e.shadowMap.autoUpdate=C,r.dome.position.copy(t.position),m.visible=!0,a.mesh.visible=w}}dispose(){this.target.dispose()}};function uf(e){if(e.textures.has(`waves`))return e.textures.get(`waves`);let t=2048,n=ho(611),r=Float32Array.from({length:t},(e,n)=>Math.sin(n/t*2*Math.PI)),i=new Float32Array(65536),a=new Float32Array(65536),o=new Float32Array(65536);for(let e=0;e<52;e++){let s=2.4*1.062**e,c=.5+(n()+n()+n()-1.5)*1.5,l=Math.round(s*Math.cos(c)),u=Math.round(s*Math.sin(c)),d=Math.hypot(l,u);if(!d)continue;let f=d**-1.55,p=Math.floor(n()*t);for(let e=0,n=0;e<256;e++)for(let s=0;s<256;s++,n++){let c=(l*s+u*e)*(t/256)+p,d=r[c&2047],m=r[c+t/4&2047]*f;o[n]+=d*f,i[n]+=m*l,a[n]+=m*u}}let s=e=>Math.sqrt(e.reduce((e,t)=>e+t*t,0)/e.length),c=40/Math.max(s(i),s(a)),l=40/s(o),u=new Uint8Array(262144),d=e=>Math.max(0,Math.min(255,Math.round(128+e)));for(let e=0;e<65536;e++)u.set([d(i[e]*c),d(a[e]*c),d(o[e]*l),255],e*4);let f=new pr(u,256,256);return f.wrapS=f.wrapT=an,f.magFilter=D,f.minFilter=rt,f.anisotropy=8,f.generateMipmaps=f.needsUpdate=!0,e.textures.set(`waves`,f),f}function df(e,t,n,r,i){let a=0;r[0]=0,i[0]=-1/0,i[1]=1/0;let o=(t,n)=>(e[t]+t*t-e[n]-n*n)/(2*t-2*n);for(let e=1;e<t;e++){let t=o(e,r[a]);for(;t<=i[a];)t=o(e,r[--a]);r[++a]=e,i[a]=t,i[a+1]=1/0}for(let a=0,o=0;a<t;a++){for(;i[o+1]<a;)o++;n[a]=(a-r[o])**2+e[r[o]]}}function ff(e,t,n){let r=Float32Array.from(e,e=>e?0:1e9),i=Math.max(t,n),a=new Float32Array(i),o=new Float32Array(i),s=new Int32Array(i),c=new Float32Array(i+1);for(let e=0;e<t;e++){for(let i=0;i<n;i++)a[i]=r[i*t+e];df(a,n,o,s,c);for(let i=0;i<n;i++)r[i*t+e]=o[i]}for(let e=0;e<n;e++)a.set(r.subarray(e*t,e*t+t)),df(a,t,o,s,c),r.set(o.subarray(0,t),e*t);return r.map(Math.sqrt)}var pf=2,mf=70,hf=90;function gf(e,t,n=[]){let r=y({tiles:e,theme:t},a(e));if(!r)return null;let i=r.x0-mf,o=r.z0-mf,s=Math.ceil((r.w*r.step+140)/pf),c=Math.ceil((r.h*r.step+140)/pf),l=new Uint8Array(s*c);for(let e=0;e<c;e++)for(let t=0;t<s;t++){let a=i+t*pf,c=o+e*pf;l[e*s+t]=+(g(r,a,c)>-11||n.some(({x:e,z:t,w:n,d:r,yaw:i=0})=>{let o=a-e,s=c-t,l=Math.cos(i),u=Math.sin(i);return Math.abs(o*l-s*u)<n/2&&Math.abs(o*u+s*l)<r/2}))}let u=ff(l,s,c),d=ff(l.map(e=>1-e),s,c),f=new Uint16Array(s*c),p=u.map((e,t)=>Math.min(hf,(e-d[t])*pf));for(let e=0;e<c;e++)for(let t=0;t<s;t++){let n=0;for(let r=-1;r<2;r++)for(let i=-1;i<2;i++)n+=p[Math.min(c-1,Math.max(0,e+r))*s+Math.min(s-1,Math.max(0,t+i))]*(2-Math.abs(r))*(2-Math.abs(i));f[e*s+t]=ge.toHalfFloat(n/16)}let m=new pr(f,s,c,pn,le);return m.magFilter=m.minFilter=D,m.needsUpdate=!0,{map:m,area:new cn(i-pf/2,o-pf/2,1/(s*pf),1/(c*pf))}}var _f={deep:[.012,.06,.078],murk:[.42,.075,.052],bed:[.62,.54,.4],swell:1,fall:.085};function ep(e){let t={...ci(),far:{value:new L},time:{value:0},lightDir:{value:new E},glint:{value:new L},coastalCourse:{value:0},mirror:{value:null},mirrorMatrix:{value:new j},hasMirror:{value:!1},waves:{value:uf(e)},grain:{value:ao(e)},shore:{value:null},shoreArea:{value:new cn},deep:{value:new E},murk:{value:new E},bed:{value:new E},swell:{value:1},fall:{value:.085}},n=new ur({uniforms:t,vertexShader:`varying vec3 vWorld, vAirRay;
      void main() {
        vec4 at = modelMatrix * vec4(position, 1.);
        vWorld = at.xyz;
        vAirRay = at.xyz - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * at;
      }`,fragmentShader:`
      #define RECIPROCAL_PI .31830988618
      ${pi}
      ${mi}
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
      }`});e.store?.light&&(n.defines.LEAN=1);let r=new ut(6400,6400).rotateX(-Math.PI/2),i=new R(r,n);return i.position.y=-11,i.userData.ownsGeo=i.userData.ownsMat=!0,n.addEventListener(`dispose`,()=>t.shore.value?.dispose()),i.userData.settle=(e,n,r,i={})=>{t.shore.value?.dispose();let a=gf(e,n,r),{deep:o,murk:s,bed:c,swell:l,fall:u}={..._f,...i};t.shore.value=a?.map??null,a?t.shoreArea.value.copy(a.area):t.shoreArea.value.set(0,0,0,0),t.deep.value.fromArray(o),t.murk.value.fromArray(s),t.bed.value.fromArray(c),t.swell.value=l,t.fall.value=u},i.userData.settle([],`coast`),i}var tp={grass:[.0931,.1248,.0284],moss:[.107,.1195,.0273],drygrass:[.3419,.2384,.0976],forest:[.0976,.0666,.0369],gravel:[.2307,.2086,.1714],granite:[.1812,.1746,.1384],cliff:[.2705,.1946,.1329],strata:[.3419,.0976,.0369],basalt:[.0319,.0273,.0284],snow:[.7606,.8148,.8797],sand:[.5974,.4452,.2462],redearth:[.3813,.1221,.0452],ash:[.0513,.0423,.0423],concrete:[.3135,.2999,.2703],screed:[.1746,.1752,.171],brick:[.1548,.0996,.0831],plaster:[.6104,.5776,.5149],planks:[.2086,.117,.0648],corrugated:[.3516,.361,.3612],tiles:[.3105,.0864,.0269],slate:[.1747,.1746,.1878],paving:[.2382,.227,.205],asphalt:[.0685,.0685,.0722],cracked:[.0802,.0823,.0865]},np=[`asphalt`,`cracked`,`gravel`,`concrete`,`plaster`,`planks`,`corrugated`,`paving`],rp={coast:[`grass`,`forest`,`sand`,`granite`,`redearth`,`tiles`],canyon:[`redearth`,`strata`,`sand`,`drygrass`,`cliff`,`slate`],neon:[`screed`,`brick`,`forest`,`granite`,`grass`,`slate`],"summit-run":[`grass`,`moss`,`forest`,`granite`,`cliff`,`snow`,`slate`,`redearth`],"palm-sprint":[`grass`,`forest`,`sand`,`cliff`,`redearth`,`tiles`,`drygrass`],"tidal-viaduct":[`grass`,`forest`,`sand`,`granite`,`redearth`,`tiles`,`brick`],"midnight-express":[`screed`,`brick`,`forest`,`granite`,`grass`,`slate`,`redearth`],"redrock-rally":[`redearth`,`strata`,`sand`,`drygrass`,`cliff`,`slate`],"caldera-rift":[`basalt`,`ash`,`cliff`,`redearth`,`slate`,`strata`]},ip=e=>Math.round(255*(e<=.0031308?12.92*e:1.055*e**(1/2.4)-.055));function ap(e,t,n){let r=rp[n]?n:t,i=`layers/`+r;if(e.stacks??=new Map,e.stacks.has(i))return e.stacks.get(i);let a=[...np,...rp[r]??rp.coast],o=new Float32Array(a.flatMap(e=>tp[e])),s=(t,n,r)=>e.store?.array(i+t,a.map(e=>e+t),{srgb:n,fill:r})??{value:null},c={key:r,names:a,count:a.length,layer:e=>Math.max(0,a.indexOf(e)),uniforms:{layerColour:s(`.c`,!0,e=>[...tp[e.slice(0,-2)].map(ip),128]),layerSurface:s(`.s`,!1,()=>[128,128,218,255]),layerMean:{value:o}}};return e.stacks.set(i,c),c}function op(e,t){for(let[n,r]of e.stacks??[])if(r!==t){for(let t of[`.c`,`.s`])e.store?.release(n+t);e.stacks.delete(n)}}var sp=e=>`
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
      vec4 c = textureGrad(layerColour, vec3(uv, float(layer)), dx, dy);
      vec4 s = textureGrad(layerSurface, vec3(uv, float(layer)), dx, dy);
    #endif
    vec2 tilt = (s.xy * 255. - 128.) / 127. * bump;
    return Skin(c.rgb, normalize(n + t * tilt.x + b * tilt.y), c.a, s.z, s.w);
  }
  // Metres in, projected along the strongest axis of the normal. Derivatives
  // come from the position, so the change of axis leaves no seam.
  Skin skinAt(int layer, vec3 p, vec3 dx, vec3 dy, vec3 n, float scale, float bump) {
    p *= scale; dx *= scale; dy *= scale;
    vec3 a = abs(n);
    if (a.y >= max(a.x, a.z)) return readSkin(layer, p.xz, dx.xz, dy.xz, n, vec3(1., 0., 0.), vec3(0., 0., 1.), bump);
    if (a.x > a.z) return readSkin(layer, p.zy, dx.zy, dy.zy, n, vec3(0., 0., 1.), vec3(0., 1., 0.), bump);
    return readSkin(layer, p.xy, dx.xy, dy.xy, n, vec3(1., 0., 0.), vec3(0., 1., 0.), bump);
  }
  Skin mixSkin(Skin a, Skin b, float w) {
    return Skin(mix(a.albedo, b.albedo, w), normalize(mix(a.normal, b.normal, w)), mix(a.height, b.height, w),
      mix(a.rough, b.rough, w), mix(a.cavity, b.cavity, w));
  }
  // Height decides who shows first, so gravel sinks into grass instead of fading.
  float heightMix(float w, float below, float above) {
    return clamp((w * 1.5 - .25 + (above - below) * .55 - .25) * 2.6 + .5 * w, 0., 1.) * step(.001, w);
  }`,cp=`
  vec3 strataAt(vec3 at, float wander) {
    float bed = at.y + 9.6 * (wander - .5) + at.x * .012 - at.z * .008;
    vec3 thick = texture(grain, vec2(bed * .0067, .31)).rgb, thin = texture(grain, vec2(bed * .031, .77)).rgb;
    vec3 rock = mix(vec3(.265, .078, .036), vec3(.46, .180, .078), smoothstep(.36, .58, thick.r * .65 + thin.g * .35));
    rock = mix(rock, vec3(.58, .355, .200), smoothstep(.57, .70, thick.g * .55 + thin.r * .45) * .75);
    return mix(rock, vec3(.155, .050, .034), smoothstep(.60, .70, thin.r) * .45);
  }`,lp=e=>`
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
  }`,up={patch:`forest`,foot:`grass`,slope:.82,tint:{grass:[.72,.98,.95],forest:[.62,1.22,.72],sand:[.8,.78,.76],cliff:[.86,.92,.98]}},dp={"summit-run":{flat:`grass`,patch:`moss`,verge:`gravel`,steep:`granite`,foot:`forest`,high:`snow`,highAt:21,slope:.55,tint:{grass:[.88,.95,.7],moss:[.9,.95,.8],forest:[1.1,1.15,1.2]}},coast:{flat:`grass`,patch:`forest`,verge:`sand`,steep:`granite`,foot:`sand`,low:`sand`,lowAt:-8.6,slope:.5,tint:{sand:[.8,.78,.76]},far:up},"palm-sprint":{flat:`grass`,patch:`drygrass`,verge:`sand`,steep:`cliff`,foot:`sand`,low:`sand`,lowAt:-7.8,slope:.56,tint:{sand:[.9,.88,.86],drygrass:[.55,.78,.52],grass:[.95,1.08,.9]},far:up},canyon:{flat:`redearth`,patch:`sand`,verge:`sand`,steep:`strata`,foot:`redearth`,slope:.46,tint:{sand:[.92,.72,.55]}},"redrock-rally":{flat:`redearth`,patch:`sand`,verge:`gravel`,steep:`strata`,foot:`redearth`,slope:.46,tint:{sand:[.78,.5,.4],redearth:[1,1.04,1.1],gravel:[1.75,1.08,.78]},code:cp,dress:lp},"caldera-rift":{flat:`ash`,patch:`basalt`,verge:`gravel`,steep:`basalt`,foot:`cliff`,slope:.42,tint:{gravel:[.35,.31,.31],cliff:[.36,.28,.27]}},neon:{flat:`screed`,patch:`forest`,verge:`gravel`,steep:`granite`,foot:`screed`,slope:.5}};function fp(e,t,n=!1){let r=dp[e.key]??dp[t]??dp.coast;return n?{...r,...r.far}:r}function pp(e,t,{molten:n=null,backdrop:r=null}={}){let i=e.stack??=ap(e,t),a=fp(i,t,!!r),o=new me({roughness:1});o.defines={STANDARD:``},e.store?.light&&(o.defines.LEAN=1),r&&(o.defines.BACKDROP=1),a.low&&(o.defines.SHORE=1),a.high&&(o.defines.SNOWLINE=1);let s=e=>i.layer(a[e]),c=e=>{let[t,n,r]=a.tint?.[a[e]]??[1,1,1];return`vec3(${t.toFixed(3)}, ${n.toFixed(3)}, ${r.toFixed(3)})`},l=[`ground`,i.key,t,n?`hot`:``,r?`far`:``].join(`/`);return o.customProgramCacheKey=()=>l,o.onBeforeCompile=t=>{Object.assign(t.uniforms,i.uniforms,{grain:{value:ao(e)},relief:r?.relief??{value:null},extent:{value:r?.extent??1},peak:{value:a.peak??170}}),t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>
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
        ${sp(i.count)}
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
        #define SKY_OCCLUSION cavity`),n?.(t)},o}function mp({w:e,h:t,step:n,x0:r,z0:i},a,o,s){let c=new Float32Array(e*t).fill(40);for(let l of a)for(let{points:a}of o(l)){let[o,u,d,f]=a.map(e=>s(l,e)),p=Math.max(1,Math.ceil(Math.hypot(u[0]-o[0],u[2]-o[2])/2.5));for(let a=0;a<=p;a++){let s=a/p,l=[o[0]+(u[0]-o[0])*s,o[2]+(u[2]-o[2])*s],m=[f[0]+(d[0]-f[0])*s,f[2]+(d[2]-f[2])*s],h=(l[0]+m[0])/2,g=(l[1]+m[1])/2,_=Math.hypot(l[0]-m[0],l[1]-m[1])/2;for(let a=Math.max(0,Math.floor((g-14-_-i)/n));a<=Math.min(t-1,Math.ceil((g+14+_-i)/n));a++)for(let t=Math.max(0,Math.floor((h-14-_-r)/n));t<=Math.min(e-1,Math.ceil((h+14+_-r)/n));t++){let o=Math.hypot(r+t*n-h,i+a*n-g)-_;c[a*e+t]=Math.min(c[a*e+t],o)}}}return c}var hp=8,gp=`
  attribute vec4 place, look;   // position + height, variant + yaw + brightness + warmth
  varying vec2 vLeafA, vLeafB;
  varying vec4 vLeaf;           // blend of both views, leaf or bark, fade, warmth
  varying vec3 vShade;
  uniform vec2 frameAt[32];
  uniform vec4 frameSize[4];
  uniform vec4 range;           // near model until, blend width, wind, last distance
  vec2 swayOf(vec3 at, float up) {
    float t = climate.z, phase = at.x * .13 + at.z * .11;
    return vec2(sin(t * 1.35 + phase) + .4 * sin(t * 3.1 + phase * 2.3), .6 * cos(t * 1.1 + phase * 1.4)) *
      range.z * place.w * up * up;
  }`,_p=`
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
    if (present.x > .5) fade = smoothstep(range.x - range.y, range.x, distance3);
    fade *= 1. - smoothstep(range.w * .93, range.w, distance3);
  #endif
  vLeaf = vec4(smoothstep(.25, .75, fract(turn)), 1., fade, look.w);
  vec3 side = vec3(dir.y, 0., -dir.x);
  vShade = vec3(look.z);
  objectNormal = vec3(position.x * 2.1, position.y * .5 + .1, 0.);
  objectNormal = normalize(side * objectNormal.x + vec3(0., objectNormal.y, 0.) + vec3(dir.x, 0., dir.y) * .65);
  vec3 leafAt = place.xyz + side * position.x * 2. * size.x / size.y * top + vec3(0., position.y * top, 0.);
  leafAt.xz += swayOf(place.xyz, position.y);
  if (fade <= .0) leafAt = vec3(0., -1e5, 0.);
`,em=`
  float yawSin = sin(look.y), yawCos = cos(look.y);
  mat3 turnTree = mat3(yawCos, 0., -yawSin, 0., 1., 0., yawSin, 0., yawCos);
  float grow = place.w / partHeight;
  objectNormal = turnTree * normal;
  vec3 leafAt = place.xyz + turnTree * (position * grow);
  float up = position.y / partHeight;
  leafAt.xz += swayOf(place.xyz, up);
  leafAt += leaf * objectNormal * .012 * place.w * sin(climate.z * 4.2 + position.x * 5. + position.z * 7.) * up * step(.001, range.z);
  vLeafA = vLeafB = uv;
  vLeaf = vec4(0., leaf, 1. - smoothstep(range.x - range.y, range.x, length(cameraPosition - place.xyz)), look.w);
  vShade = vec3(look.z);
  if (present.x < .5) leafAt = vec3(0., -1e5, 0.);
`,tm=`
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
  }`;function nm(e,t,n){let r=new it({side:2,alphaTest:.42});return r.alphaToCoverage=!0,r.forceSinglePass=!0,r.defines={[t?`FAR_VIEW`:`NEAR_VIEW`]:1},n&&(r.defines.LEAN=1),r.customProgramCacheKey=()=>`flora`+t+!!n,r.onBeforeCompile=n=>{Object.assign(n.uniforms,e),n.vertexShader=n.vertexShader.replace(`#include <common>`,`#include <common>
`+gp+(t?``:`
attribute float leaf; uniform float partHeight;`)).replace(`#include <beginnormal_vertex>`,`vec3 objectNormal;
`+(t?_p:em)).replace(`#include <begin_vertex>`,`vec3 transformed = leafAt;`),n.fragmentShader=n.fragmentShader.replace(`#include <common>`,`#include <common>
`+tm).replace(`#include <map_fragment>`,`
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
          // Light scatters between the twigs, so undersides are never black.
          irradiance = mix(irradiance, skyIrradiance(vec3(0., 1., 0.)) * mix(1., .16, indoors), .5);
        }`)},r}function rm(e,t){let n=new at({side:2});return n.defines={SUN_VIEW:1},n.customProgramCacheKey=()=>`flora-shadow`+t,n.onBeforeCompile=t=>{Object.assign(t.uniforms,e,{sunRay:e.sunRay,climate:e.climate,present:e.present}),t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>
`+gp).replace(`#include <begin_vertex>`,`vec3 objectNormal;
`+_p+`
vec3 transformed = leafAt;`),t.fragmentShader=t.fragmentShader.replace(`#include <common>`,`#include <common>
`+tm).replace(`#include <alphatest_fragment>`,`if (foliage().a < .4) discard;`)},n}var im=class{constructor(e,t,n,{light:r=!1,still:i=!1,near:a=r?26:62,last:o=900,shadows:s=!0}={}){this.plants=n,this.near=a,this.uniforms={...e.airUniforms(),leaves:e.store?e.store.image(`plant-`+t,{srgb:!0,fill:()=>[40,60,30,0],wrap:_t}):{value:null},frameAt:{value:new Float32Array(64)},frameSize:{value:Array.from({length:4},()=>new cn(1,1,1,1))},range:{value:new cn(a,9,i?0:.012,o)}},this.group=new F,this.group.name=`Plants `+t;let c=new Float32Array(n.length*4),l=new Float32Array(n.length*4);n.forEach((e,t)=>{c.set([e.x,e.y,e.z,e.height],t*4),l.set([e.variant,e.yaw,e.shade,e.warm],t*4)}),this.place=c,this.look=l;let u=new ie;u.setAttribute(`position`,new M([-.5,0,0,.5,0,0,-.5,1,0,.5,1,0],3)),u.setAttribute(`normal`,new M([0,0,1,0,0,1,0,0,1,0,0,1],3)),u.setIndex([0,1,2,1,3,2]),u.setAttribute(`place`,new pe(c,4)),u.setAttribute(`look`,new pe(l,4)),u.instanceCount=n.length,this.far=this.add(u,nm(this.uniforms,!0,r)),this.far.visible=!1,s&&(this.far.castShadow=!0,this.far.customDepthMaterial=rm(this.uniforms),this.far.addEventListener(`removed`,()=>this.far.customDepthMaterial.dispose())),this.models=[],this.light=r,this.eye=new E(1/0,0,0),e.store?.track(sa(`plant-`+t).then(({parts:e})=>this.fill(e)))}add(e,t){let n=new R(e,t);return n.userData.ownsGeo=n.userData.ownsMat=n.userData.keepsShadow=!0,n.frustumCulled=!1,n.matrixAutoUpdate=!1,n.receiveShadow=!0,n.renderOrder=1.2,n.raycast=()=>{},this.group.add(n),n}fill(e){if(this.group.parent){for(let t of e){if(t.name===`far`){t.extras.variants.forEach((e,t)=>{this.uniforms.frameSize.value[t].set(e.half,e.height,e.width,e.tall),e.at.forEach(([e,n],r)=>this.uniforms.frameAt.value.set([e,n],(t*hp+r)*2))});continue}let e=da(t),n=new ie;n.setIndex(e.index);for(let[t,r]of Object.entries(e.attributes))n.setAttribute(t,r);for(let e of[`place`,`look`])n.setAttribute(e,new pe(new Float32Array(560),4).setUsage(et));n.instanceCount=0;let r=this.add(n,nm({...this.uniforms,partHeight:{value:t.extras.height}},!1,this.light));r.visible=!1,this.models.push({variant:+t.name.slice(4),mesh:r,geometry:n,max:140})}this.far.visible=!0,this.eye.x=1/0}}update(e){if(!this.models.length||this.eye.distanceToSquared(e)<16)return;this.eye.copy(e);let t=(this.near+5)**2;for(let{variant:n,mesh:r,geometry:i,max:a}of this.models){let{place:o,look:s}=i.attributes,c=0;for(let r=0;r<this.plants.length&&c<a;r++){let i=this.plants[r];i.variant%this.models.length===n&&((i.x-e.x)**2+(i.y-e.y)**2+(i.z-e.z)**2>t||(o.array.set(this.place.subarray(r*4,r*4+4),c*4),s.array.set(this.look.subarray(r*4,r*4+4),c*4),c++))}i.instanceCount=c,r.visible=c>0,o.needsUpdate=s.needsUpdate=!0}}},am=class{constructor(e,t={}){this.p=e,this.options={light:!!e.store?.light,...t},this.group=new F,this.group.name=`Flora`,this.kinds=new Map,this.species=[]}plant(e,t,n,r,i,{variant:a=0,yaw:o=0,shade:s=1,warm:c=0}={}){this.kinds.has(e)||this.kinds.set(e,[]),this.kinds.get(e).push({x:t,y:n,z:r,height:i,variant:a,yaw:o,shade:s,warm:c})}build(){for(let[e,t]of this.kinds){let n=e===`bush`,r=new im(this.p,e,t,{...this.options,...n&&{near:this.options.light?14:34,last:this.options.light?90:210}});this.species.push(r),this.group.add(r.group)}return this.group}update(e){for(let t of this.species)t.update(e)}},om=3200,sm={"summit-run":`alps`,"redrock-rally":`desert`,"caldera-rift":`volcano`,canyon:`desert`,coast:`coast`},cm={alps:-15,desert:-15,volcano:-15.6,coast:null};function lm(e,t,n){let r=sm[n]??sm[t];if(!r)return null;let i=cm[r],a=new ut(i===null?0:om,i===null?0:om,1,1).rotateX(-Math.PI/2);i!==null&&a.translate(0,i,0);let o=pp(e,t,{backdrop:{relief:e.store?.image(`land-`+r+`.d`,{fill:()=>[128,128,60,255],wrap:1001})??{value:null},extent:om}}),s=new R(a,o);s.name=`Land `+r,s.userData.ownsMat=s.userData.ownsGeo=!0,s.matrixAutoUpdate=!1,s.receiveShadow=!0,s.renderOrder=1.5;let c=!0;return o.addEventListener(`dispose`,()=>{c=!1,e.store?.release(`image/land-`+r+`.d`)}),e.store?.track(sa(`land-`+r).then(({parts:t})=>{if(!c)return;let n=t.find(t=>t.name===(e.store.light?`lean`:`near`));s.geometry.dispose(),s.geometry=da(n);let i=t.find(e=>e.name===`forest`),a={alps:`fir`,coast:`leaf`}[r];if(!i)return;let{position:o,size:l}=da(i).attributes,u=new am(e,{still:!0,near:0,last:1900,shadows:!1}),d=e.store.light?Math.floor(o.count/4):o.count;for(let t=0;t<d;t++)u.plant(a,o.getX(t),o.getY(t),o.getZ(t),l.getX(t)*(e.store.light?1.25:1),{variant:t%3%(a===`fir`?3:2),yaw:t*2.4,shade:.62+.3*(t*.618%1)});s.add(u.build())})),s}var um={coast:{zenith:`#3487b0`,horizon:`#c5e6df`,sun:`#ffe2a3`,fog:`#a4ccc9`,ground:`#37b7b1`,ambient:`#d9f5fc`,bounce:`#8e8373`,key:`#ffdab4`,road:`#454a56`,stripe:`#ffd447`,edge:`#ede9cf`,trim:`#076e79`},neon:{zenith:`#0e152b`,horizon:`#565174`,sun:`#e8cfe8`,fog:`#41445d`,ground:`#29283b`,ambient:`#bac8ff`,bounce:`#574668`,key:`#d3c7ff`,road:`#343949`,stripe:`#6deee4`,edge:`#a3c6d7`,trim:`#3bb4c4`},canyon:{zenith:`#8e939e`,horizon:`#f2be90`,sun:`#fff0ba`,fog:`#d6ad92`,ground:`#c98057`,ambient:`#ffebd6`,bounce:`#956e6e`,key:`#ffcf92`,road:`#514b4d`,stripe:`#ffca68`,edge:`#f9e4c6`,trim:`#9c4d35`}};function dm(e,t,n,r,i,a){let o=Math.cos(a)*i*.14,s=Math.sin(a)*i*.14,c=new E(t,n,r),l=new E(t+o*.62,n+i*.54,r+s*.62),u=new E(t+o,n+i,r+s);e.beam(`#9b7151`,c,l,i*.068,i*.068,`taper`),e.beam(`#be8a60`,l,u,i*.048,i*.048,`taper`);for(let t=0;t<9;t++){let n=a+t*Math.PI*2/9,r=i*(t%2?.63:.5);e.add(`leaf`,t%2?`#427d56`:`#61945c`,u.x,u.y,u.z,r,r,r,.12,n,t%2?.1:-.1)}}function fm(e,t,n,r,i,a,o){e.add(`rock`,`#d6b981`,t,n-.1,r,i*2,3.7,i*1.12,.01,.21,.03),e.add(`rock`,`#7e9c69`,t,n+.58,r,i*1.56,3.3,i*.92,0,.29,.03);for(let a=0;a<Math.ceil(i*.5);a++){let s=t+(o()-.5)*i*1.5,c=r+(o()-.5)*i*.7;e.add(`rock`,a%2?`#798b81`:`#a4aa97`,s,n+.83,c,1+o()*2.9,1+o()*1.9,1+o()*2.5,o(),o(),o()*.4)}for(let s=0;s<(a?9:3);s++)dm(e,t+(o()-.5)*i,n+1.2,r+(o()-.5)*i*.7,a?9+o()*11:4+o()*2.3,o()*6.28)}function pm(e,t,n,r,i,a,o){let s=o()*2,c=i*(1.25+o()*.4),l=i*(.8+o()*.3),u=[`#9b5c49`,`#b06a4c`,`#cd8356`,`#a65f47`,`#c38358`,`#d09466`],d=n;for(let n=0;n<6;n++){let f=a*[.21,.22,.12,.09,.24,.12][n];e.add(`taper`,u[n],t,d+f*.5,r,c*(1-n*.085),f*1.02,l*(1-n*.085),0,s,0),d+=f,t+=(o()-.5)*i*.05}}function mm(e,t,n,r,i,a,o,s,c=!1){let l=[`#373b50`,`#3c4059`,`#4a4660`,`#39455a`][Math.floor(s()*4)];e.add(`box`,l,t,n+o*.5,r,i,o,a),e.add(`box`,`#494b64`,t,n+o+.4,r,i*.82,.8,a*.82);let u=s()>.55?`#6dced4`:`#ce80b2`,d=Math.min(16,Math.floor(o/4));for(let l=0;l<d;l++)for(let f=-1;f<=1;f+=2){let p=n+(l+.6)*o/d;s()>.21&&e.add(`box`,l%5==0?u:`#857f9c`,t,p,r+f*(a+.05)/2,i*.82,.26,.07,0,0,0,`unlit`),!c&&s()>.5&&e.add(`box`,`#888b9d`,t+f*(i+.05)/2,p,r,.06,.25,a*.7,0,0,0,`unlit`)}if(!c&&s()>.45){let c=s()>.5?1:-1;e.add(`box`,u,t+c*(i*.5-.35),n+o*.59,r-a*.5-.1,.68,o*.73,.17,0,0,0,`unlit`),e.add(`box`,u,t,n+o*.94,r-a*.5-.1,i*.93,.7,.17,0,0,0,`unlit`)}!c&&s()>.5&&(e.add(`pole`,`#857f91`,t,n+o+3,r,.45,6,.45),e.add(`rock`,`#f9959a`,t,n+o+6,r,.65,.65,.65,0,0,0,`unlit`))}function hm(e,t){let n=new F,r=cd(e);n.add(r);let i=t===`neon`?-33:t===`canyon`?-15:-11,a=t===`coast`?ep(e):null;a&&n.add(a);let o,s;return{group:n,dome:r,water:a,level:i,showBackdrop:function(s){r.material.depthTest=!s,r.renderOrder=s?-100:3,a&&(a.renderOrder=s?0:2),s&&!o&&(o=gm(e,t,i),n.add(o)),o&&(o.visible=s)},showLand:function(r){mo(s),(s=lm(e,t,r))&&n.add(s)}}}function gm(e,t,n){let r=um[t]??um.coast,i=t===`neon`,a=t===`canyon`,o=new po(e),s=ho(39527);t!==`coast`&&o.add(`plane`,r.ground,0,n,0,2400,1,2400);for(let e=0;e<52;e++){let t=e*2.399963,r=625+s()*170,c=Math.cos(t)*r,l=Math.sin(t)*r;i?mm(o,c,n,l,17+s()*26,16+s()*29,43+s()*110,s):a?pm(o,c,n,l,60+s()*130,27+s()*95,s):(o.add(`rock`,e%2?`#739a9b`:`#84a5a0`,c,n-4,l,130+s()*140,33+s()*80,100+s()*110,.04,s()*2,.06),e%3==0&&fm(o,c*.98,n+3,l*.98,32,!0,s))}if(i)for(let e=-6;e<=6;e++)for(let t=-6;t<=6;t++)(e+t)%3!=0&&mm(o,e*42+16,n,t*42+14,12+s()*15,8+s()*19,10+s()*20,s,!0);else if(a)for(let e=0;e<90;e++){let t=(s()-.5)*620,r=(s()-.5)*620;e%4==0?pm(o,t,n,r,8+s()*21,6+s()*7,s):o.add(`rock`,e%2?`#bc7957`:`#d89c72`,t,n,r,8+s()*18,2+s()*6,5+s()*14,.05,s()*5,.1)}else{for(let[e,t,r]of[[-25,26,14],[30,60,18],[-36,94,16],[44,-24,13]])fm(o,e,n+.2,t,r,!1,s);for(let e=0;e<55;e++)fm(o,(s()-.5)*620,n+.1,(s()-.5)*620,6+s()*14,!1,s);for(let e=0;e<930;e++){let t=(s()-.5)*725,r=(s()-.5)*725;o.add(`plane`,e%7==0?`#95d7cb`:e%3==0?`#53c3bc`:`#42b9b6`,t,n+.045,r,1.3+s()*8,1,.08+s()*.28,0,-.19,0)}for(let e=0;e<120;e++){let e=s()*6.28,t=360+s()*400;o.add(`plane`,`#93c9bd`,Math.cos(e)*t,n+.08,Math.sin(e)*t,4+s()*15,1,.35)}}return o.build()}function _m(e){let t=new F,n=new po(e);n.add(`plane`,`#30343d`,0,-.08,0,70,1,70),n.add(`disc`,`#424750`,0,-.09,0,6.1,.16,6.1);for(let e=0;e<48;e++){let t=e*Math.PI/24;n.add(`box`,e%4==0?`#f9a045`:`#676d75`,Math.sin(t)*2.9,.01,Math.cos(t)*2.9,.04,.015,e%4==0?.19:.09,0,t,0)}for(let e of[-1,1]){n.add(`box`,`#30363c`,0,5,e*11,26,10,.4),n.add(`box`,`#3c424b`,e*12,5,0,.4,10,23),n.add(`box`,`#50565c`,0,.6,e*10.75,26,.07,.1);for(let t=-5;t<=5;t++)n.add(`box`,`#373e43`,t*2.1,3.4,e*10.76,.04,7,.04),t%3==0&&n.add(`box`,`#adb8bb`,t*2.1,2.45,e*10.69,3.6,.1,.05,0,0,0,`unlit`)}return n.add(`box`,`#d7e2d5`,0,2.35,10.8,30,.08,.1,0,0,0,`unlit`),t.add(n.build()),t}function eh(e,t,n,r){let i=e.stack??=ap(e,`coast`),a=i.layer,o=new me({vertexColors:!0,side:2});t&&(o.defines.COURSE_SURFACES=1),e.store?.light&&(o.defines.LEAN=1),e.roadWear??=e.store?.array(`roadwear`,[`roadwear.s`],{fill:()=>[0,0,128,0],single:!0})??{value:null};let s=o.userData.weather={grain:{value:ao(e)},wear:e.roadWear,mirror:{value:null},hasMirror:{value:!1},mirrorPlane:{value:new cn},mirrorMatrix:{value:new j},tailLeft:{value:new E},tailRight:{value:new E},tailLight:{value:0},wetness:{get value(){return B.climate[0]}}};return o.customProgramCacheKey=()=>`road/`+i.key,o.onBeforeCompile=e=>{Object.assign(e.uniforms,s,i.uniforms,{roadColour:{value:new L(n.road)},gravelColour:{value:new L(`#a78a6c`)},dust:{value:new L(n.dust??`#8d8576`)},asphaltTone:{value:new L(n.asphalt??`#4b4b4d`)},edgePaint:{value:new L(`#e4e2d8`)},centrePaint:{value:new L(n.stripe).lerp(new L(`#e2b23a`),.35)},straightKerb:{value:new L(n.trim).lerp(new L(n.edge),.5)},bendKerb:{value:new L(r).lerp(new L(`#fff3d8`),.5)}}),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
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
        ${sp(i.count)}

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
          skin.rough = clamp(.80 + (skin.rough - .8) * .8 - .14 * polish - .34 * worn.g + .1 * shoulder, .3, 1.);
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
          vec3 local = vec3(0.);
          for (int i = 0; i < 8; i++) {
            float along = (float(i) + jitter) / 8. - .45;
            local += texture(mirror, uv + vec2(.05 * tilt.z * along, streak * along * (1. + abs(along)))).rgb / 8.;
          }
          float error = abs(dot(mirrorPlane, vec4(vRoad, 1.)));
          float weight = (1. - smoothstep(.07, .55, error)) * (1. - smoothstep(45., 105., distanceToEye));
          radiance = mix(radiance, local, weight * smoothstep(.0, .5, film));
        }`)},o}var th=(e,t,n)=>new E(e,t,n),nh=`#e8e5d6`,rh=`#30343b`,ih={ice:`#a9dae0`,gravel:`#a78a6c`,boost:`#344f57`,brake:`#643e40`,conveyor:`#526066`},ah={ice:.17,gravel:1,boost:.42,brake:.85,conveyor:.58},V=(e,t,n,r=0)=>[e[0]+(t[0]-e[0])*n,e[1]+(t[1]-e[1])*n+r,e[2]+(t[2]-e[2])*n],oh=(e,t)=>[e[0],e[1]+t,e[2]];function sh(e,t){let n=[1,0,-1,0][e.rot],r=[0,1,0,-1][e.rot];return[e.x*12+n*t[0]+r*t[2],e.h*3+t[1],e.z*12+n*t[2]-r*t[0]]}function ch(e,t,n,r,i,a,o,s,c=0,l=s){let u=Math.hypot(i[0]-t[0],i[2]-t[2]),d=Math.hypot(r[0]-n[0],r[2]-n[2]);u<.001||d<.001||e([V(t,i,c+a/u,s),V(n,r,c+a/d,s),V(n,r,c+o/d,l),V(t,i,c+o/u,l)])}function lh(e,t){let n=`arch-`+t;if(!e.materials.has(n)){let r=document.createElement(`canvas`);r.width=512,r.height=64;let i=r.getContext(`2d`);i.fillStyle=`#202932`,i.fillRect(0,0,512,64),i.fillStyle=`#f8f3e6`,i.font=`bold 48px sans-serif`,i.textAlign=`center`,i.textBaseline=`middle`,i.fillText(t,256,35);for(let e=0;e<5;e++)for(let t=0;t<3;t++)(e+t)%2==0&&(i.fillRect(10+e*13,12+t*13,13,13),i.fillRect(439+e*13,12+t*13,13,13));let a=new sr(r);a.colorSpace=nn,e.textures.set(n,a),e.materials.set(n,new se({map:a,side:2}))}return e.materials.get(n)}function uh(e,t,n,{preview:i,valid:o=!0,neighbours:s=t,official:c=!1}={}){let l=a(s),u=um[n]??um.coast,d=new F,f=new po(e),m=[],h=[],g=[],_=[],v=[],y=[],b=[],x=[],C=[],w=new Map;function T(e,t,n,r=.9,a=!1,o=0,s=0,l){w.has(n)||w.set(n,new L(n));let u=w.get(n),d=t.map(t=>sh(e,t)),f=Math.round(r*255),p=Math.round(o*255);for(let t of[0,1,2,0,2,3])if(m.push(...d[t]),y.push(d[t][0]*.22,d[t][2]*.22),h.push(u.r,u.g,u.b),c&&v.push(s),i||g.push(f,a&&t>=2?255:0,p,e.type===`tunnel`?0:255),!i){if(!l)_.push(0,0,0);else{let e=t===1||t===2,n=e?l.end:l.start;_.push(l.bend?1:t<2?-n:n,n,l.at+(e?l.length:0))}}b.push(e.id,e.id)}let E=n===`neon`?`#54dfed`:n===`canyon`?`#c14e2f`:`#e65a3d`;for(let a of t){if(!r[a.type])continue;let o=a.rot*Math.PI/2,s=(e,t,n,r,i,s,c,l,u=0,d=`paint`)=>{let[p,m,h]=sh(a,[n,r,i]);f.add(e,t,p,m,h,s,c,l,0,o+u,0,d)},m=(e,t,n,r,i)=>T(a,e,t,n,r,i),h=l(a),g=0,_=/^(?:curve|sweep|grand|uturn|esses|diagonal)/.test(a.type),v=[`cross`,`fork`,`merge`,`platform`].includes(a.type),y=ih[a.type]??u.road,b=ah[a.type]??(n===`neon`?.6:.86);if(h.forEach(({points:e},t)=>{let[r,o,s,c]=e,l=a.type===`gravel`?2:+!ih[a.type],d=Math.hypot(o[2]+s[2]-r[2]-c[2],o[0]+s[0]-r[0]-c[0])*.5,f=!v&&d>.01&&{start:.5*Math.hypot(c[0]-r[0],c[2]-r[2]),end:.5*Math.hypot(s[0]-o[0],s[2]-o[2]),at:g,length:d};T(a,e,y,b,!v&&!ih[a.type],0,l,f);let p=`#39424b`,x=-.38;if(m([r,o,oh(o,x),oh(r,x)],p),m([s,c,oh(c,x),oh(s,x)],p),t===0&&m([r,c,oh(c,x),oh(r,x)],p),t===h.length-1&&m([o,s,oh(s,x),oh(o,x)],p),f){let e=Math.max(1,Math.ceil(d/1.6));for(let t=0;t<e;t++){let i=V(r,o,t/e),l=V(r,o,(t+1)/e),f=V(c,s,t/e),p=V(c,s,(t+1)/e),m=Math.floor((g+d*(t+.5)/e)/1.4)%2==0?_?E:u.trim:_?`#fff3d8`:u.edge,h=_?.048:.012,v={start:0,end:0,bend:_,at:g+d*t/e,length:d/e},y=e=>T(a,e,m,.68,!1,n===`neon`?.16:.04,0,v);ch(y,i,l,p,f,0,.46,h),ch(y,i,l,p,f,-.46,0,h,1),_&&(ch(y,i,l,p,f,.46,.54,h,0,.012),ch(y,i,l,p,f,-.54,-.46,.012,1,h))}if(!i){g+=d;return}let t=e=>m(e,u.edge,.55,!1,.19);ch(t,r,o,s,c,.66,.78,.015),ch(t,r,o,s,c,-.78,-.66,.015,1);for(let e=Math.floor(g/7)*7;e<g+d;e+=7){let t=Math.max(0,(e-g)/d),n=Math.min(1,(e+2.65-g)/d);n<=t||ch(e=>m(e,u.stripe,.58,!1,.1),V(r,o,t),V(r,o,n),V(c,s,n),V(c,s,t),-.06,.06,.02,.5)}g+=d}}),i)continue;if(n===`neon`?ph(e,a,t,s,sh,`#d6e6ff`):e.stack?.key===`tidal-viaduct`&&ph(e,a,t,s,sh,`#ffc98a`),[`start`,`finish`,`checkpoint`].includes(a.type)){let t=a.type===`checkpoint`?`#81d3cb`:u.stripe;for(let e of[-1,1])s(`box`,rh,e*5.1,1.46,0,.3,2.92,.45),s(`box`,t,e*5.09,2.1,-.01,.31,1.18,.47),s(`box`,u.edge,e*5.1,.28,0,.68,.56,.78);s(`box`,rh,0,3.12,0,10.5,.61,.48),s(`box`,t,0,3.48,0,10.5,.11,.48);for(let e of[-1,1])for(let n of[3.15,3.72,4.29])s(`box`,t,e*n,3.12,0,.38,.1,.5,0,`unlit`);let n=a.type===`start`?`START`:a.type===`finish`?S(`Ziel`).toUpperCase():`CP `+String(a.order??1).padStart(2,`0`);for(let t of[-1,1]){let r=new R(e.geometry(`plane`),lh(e,n)),[i,s,c]=sh(a,[0,3.12,.247*t]);r.position.set(i,s,c),r.rotation.order=`YXZ`,r.rotation.y=o+(t===-1?Math.PI:0),r.rotation.x=Math.PI/2,r.scale.set(5.3,1,.57),d.add(r)}if(a.type===`finish`)for(let e=0;e<18;e++)for(let t=0;t<2;t++)s(`plane`,(e+t)%2==0?nh:rh,(e-8.5)*.5,.035,(t-.5)*.5,.5,1,.5);else if(a.type===`start`)for(let e of[-1.6,1.6])for(let t=0;t<4;t++){let n=5.2-t*2.7;s(`plane`,nh,e,.035,n,2.14,1,.12);for(let t of[-1,1])s(`plane`,nh,e+t,.035,n-.34,.14,1,.56)}else for(let e of[-.22,.22])s(`plane`,t,0,.035,e,8.3,1,.12,0,`unlit`)}if(a.h===0&&![`jumpSmall`,`jumpLarge`,`down`,`trapdoor`].includes(a.type)){let e=n===`neon`?-34:n===`canyon`?-16:-12;for(let t of[-3.6,3.6])s(`pole`,`#717e7c`,t,(e-.42)/2,-4,.68,-e-.42,.68);s(`box`,`#687674`,0,-.58,-4,8.8,.55,.9)}if([`jumpSmall`,`jumpLarge`,`boost`,`brake`,`conveyor`,`jumpPad`,`fan`].includes(a.type)){let e=a.type===`brake`?`#f2aa85`:a.type.startsWith(`jump`)?`#ffd66c`:`#83e5db`;for(let t of[-3,0,3]){let n=h.find(({points:[e,n]})=>e[2]<=t&&n[2]>=t)?.points,r=a.type.startsWith(`jump`)||a.type===`fan`,i=r?.13:.03;n&&(i+=V(n[0],n[1],(t-n[0][2])/(n[1][2]-n[0][2]||1))[1]);let o=(a.type===`fan`?Math.PI/2:0)+(a.type===`brake`?Math.PI:0);for(let n of[-1,1])s(`plane`,e,Math.cos(o)*n*.85,i,t-Math.sin(o)*n*.85,.46,1,2.34,o-n*1.14,r?`unlit`:`litDecal`)}}if(a.type===`gravel`){let e=ho(2161);for(let t=0;t<68;t++)s(`plane`,t%2?`#bb9f80`:`#8f7967`,(e()-.5)*8.9,.035,(e()-.5)*11,.12+e()*.15,1,.12,e()*3)}let w=p(a);if(a.type===`bridge`||a.type===`guardrail`||a.type===`tunnel`){let e=[];for(let t of w){let r=t.kind===`rail`?`rail`:`concrete`,i=t.kind===`rail`?a.type===`bridge`?`bridgeRail`:n===`neon`?`barrier`:`rail`:`box`;if(s(i,i===`barrier`?`#9aa3a8`:mh[t.kind],t.x,t.y,t.z,t.w,t.h,t.d,t.x<0?Math.PI:0,i===`barrier`?`concrete`:r),i===`bridgeRail`)for(let e=-5;e<6;e+=2)s(`box`,`#8d969c`,t.x,.2,e,.09,.68,.11,0,`rail`);let o=th(...sh(a,[t.x,t.y,t.z])),l=a.rot%2?th(t.d,t.h,t.w):th(t.w,t.h,t.d),u=new gn().setFromCenterAndSize(o,l);if(e.push(u),c&&t.kind===`tunnelRoof`){let t=u.clone();t.min.y=u.max.y,t.max.y+=12,e.push(t)}}if(C.push({tile:a,boxes:e}),a.type===`tunnel`){let e=n===`neon`,t=e?`#a1f8ff`:`#ffcd81`;for(let n of[-1,1]){let r=n*5.04;s(`box`,t,r,3.56,0,.05,.18,7.9,0,`unlit`),e&&s(`box`,`#65b3ff`,r,2.03,-5,.05,3.94,.23,0,`unlit`)}e&&s(`plane`,`#65b3ff`,0,4,-5,10.04,1,.23,0,`litDecal`)}}else if(w.length){let t=new F;t.position.set(a.x*12,a.h*3,a.z*12),t.rotation.y=o,d.add(t);let n=w.map(n=>{let r=new R(e.geometry(n.shape===`cylinder`?`disc`:`box`),e.mat(rh));if(t.add(r),[`wall`,`spinner`,`gate`,`bollards`,`bumper`].includes(n.kind)){let t=new R(e.geometry(n.shape===`cylinder`?`disc`:`box`),e.mat(`#f6dfaa`));t.scale.set(1.01,.15,1.01),t.position.y=.18,r.add(t)}return r});x.push({tile:a,meshes:n})}}let D=new I;D.setAttribute(`position`,new M(m,3)),D.setAttribute(`color`,new M(h,3)),D.setAttribute(`uv`,new M(y,2)),c&&D.setAttribute(`pavement`,new tt(v,1)),i||(D.setAttribute(`roadFinish`,new tt(g,4,!0)),D.setAttribute(`marking`,new M(_,3))),D.computeVertexNormals(),m.length&&D.computeBoundingSphere();let ee=i?new se({color:o?`#68f4ca`:`#ff544e`,transparent:!0,opacity:.55,depthWrite:!1,side:2,polygonOffset:!0,polygonOffsetFactor:-4}):eh(e,c,u,E),O=new R(D,ee);return O.userData.ownsGeo=!0,O.userData.ownsMat=!0,i&&(O.renderOrder=18),d.add(O,f.build()),{group:d,surface:O,triangleIds:b,obstacles:x,staticOccluders:C}}var dh=new Set([`straight`,`guardrail`,`boost`,`bridge`,`narrow`,`oil`]),fh=new L;function ph(e,t,n,r,i,a){if(!dh.has(t.type)||(t.x+t.z+64)%2||n.some(e=>e!==t&&e.h>t.h&&e.h<t.h+5&&Math.abs(e.x-t.x)<2&&Math.abs(e.z-t.z)<2))return;let o=t.x+t.z&2?1:-1,s=o*5.82;r(`pole`,`#3b4350`,s,3.05,0,.15,7.1,.15,0,`metal`),r(`box`,`#3b4350`,s-o*1.15,6.55,0,2.5,.1,.16,0,`metal`),r(`box`,`#2c323d`,s-o*2.1,6.5,0,1.5,.12,.34,0,`metal`),r(`box`,a,s-o*2.1,6.425,0,1.36,.035,.24,0,`unlit`);let[c,l,u]=i(t,[s-o*2.6,6.4,0]);fh.set(a),e.lamps.push([c,l,u,fh.r*26,fh.g*26,fh.b*26,17])}var mh={rail:`#c2cad0`,tunnelPillar:`#71808b`,tunnelRoof:`#52616f`,spinner:`#de603b`,hammer:`#e78b44`,hammerFrame:`#535f64`,hammerArm:`#36424a`,wall:`#cf6347`,gate:`#c56438`,bollards:`#d66937`,fan:`#6ee0da`,bumper:`#ef8044`,trapdoor:`#61757c`,jumpPad:`#e7bb5a`,hazard:`#ee5145`};function hh(e,t,n,r){for(let{tile:i,meshes:a}of t)p(i,n,r).forEach((t,n)=>{let r=a[n];if(!r)return;r.position.set(t.x,t.y,t.z),r.rotation.set(0,t.yaw??0,t.roll??0),r.scale.set(t.w,t.h,t.d);let i=t.warning?`#fff05b`:t.kind===`hazard`&&!t.active?`#797b80`:mh[t.kind];r.material=e.mat(i,[`fan`,`hazard`,`jumpPad`].includes(t.kind)?`glassField`:`paint`)})}function gh(e,t,i,a,o,s){let c=new po(e),l=t.filter(e=>i.has(e.id)).map(e=>({...n(e),color:`#4bf4d0`}));if(a)for(let e of f({tiles:t}))l.push({...e,color:`#eba548`});if(o&&r[o.type]){l.push({...n(o),color:s?`#4bf4d0`:`#ff6659`});for(let e of r[o.type].connectors){let[t,n,r]=sh(o,[e.x,e.y+.27,e.z]);c.add(`rock`,`#f7f6cb`,t,n,r,.61,.61,.61,0,.45,0,`unlit`)}}for(let e of l){let{minX:t,minZ:n,maxX:r,maxZ:i,color:a}=e,o=e.maxY+.08;for(let e of[t,r])c.add(`box`,a,e,o,(n+i)/2,.08,.08,i-n,0,0,0,`unlit`);for(let e of[n,i])c.add(`box`,a,(t+r)/2,o,e,r-t,.08,.08,0,0,0,`unlit`);for(let s of[t,r])for(let t of[n,i])c.add(`box`,a,s,(o+e.minY)/2,t,.07,o-e.minY,.07,0,0,0,`unlit`)}return c.build()}function _h(e,t){let{w:r,h:i,heights:a,step:o,x0:s,z0:c}=e,l=new Float32Array(r*i);for(let e=1;e<i-1;e++){let t=c+e*o,n=8*Math.sin(t*.054)+5*Math.sin(t*.103);for(let i=1;i<r-1;i++){let a=s+i*o,c=Math.sin(a*.051+1)*12+Math.sin(a*.095)*7,u=Math.min(Math.abs(a+288+.62*n)/17,Math.abs(a+144-n)/26,Math.abs(a+34+n)/17,Math.abs(a-93-n)/18,Math.abs(a-194+n)/23,Math.abs(t-94-c)/19,Math.abs(t+88+c)/21);l[e*r+i]=Math.max(0,1.26-u)}}for(let e of t){let t=n(e);for(let e=Math.floor((t.minZ-c)/o);e<=Math.ceil((t.maxZ-c)/o);e++)for(let n=Math.floor((t.minX-s)/o);n<=Math.ceil((t.maxX-s)/o);n++){let i=e*r+n;a[i]>t.minY-3&&(l[i]=0)}}return new P(l,1)}function eg(e){e.vertexShader=`attribute float heat; varying float vHeat;
`+e.vertexShader.replace(`#include <begin_vertex>`,`#include <begin_vertex>
 vHeat = heat;`),e.fragmentShader=`varying float vHeat;
`+e.fragmentShader.replace(`#include <emissivemap_fragment>`,`#include <emissivemap_fragment>
      if (vHeat > .001) {
        // Cooled plates drift on the melt. Only the cracks between them glow.
        vec2 at = vGround.xz * .036, stream = at * vec2(1.25, .6) - climate.z * vec2(.008, .042);
        vec3 drift = texture(grain, stream + broad.rg * .18).rgb;
        float crust = texture(grain, stream * 1.74 - drift.rg * .13).r, fine = texture(grain, at * 5.1 - climate.z * vec2(.01, .05)).r;
        float melt = smoothstep(.20, .80, vHeat + .77 * (middle.r - .5) + .42 * (fine - .5));
        float cracks = smoothstep(.34, .60, .6 * drift.r + .4 * crust);
        float heat = melt * (.05 + .95 * cracks * cracks);
        totalEmissiveRadiance += mix(vec3(1.1, .030, .002), vec3(5.2, 1.25, .05), heat) * heat + vec3(.20, .010, .001) * vHeat * vHeat;
        diffuseColor.rgb *= 1. - .8 * melt;
        roughnessFactor = mix(roughnessFactor, .55, melt);
      }`)}var tg=50,ng=.52;function rg(e,t,n,{tint:r=[1,1,1],steep:i=.34,low:a=-1e3,high:o=1e3,density:s=.5,share:c=1}={}){let{w:l,h:u,step:d,x0:f,z0:p,heights:m}=t,h=new Float32Array(l*u*4);for(let e=0;e<l*u;e++)h.set([m[e],n[e],0,0],e*4);let g=new pr(h,l,u,pt,ln);g.needsUpdate=!0;let _=new ie,v=[],y=[],b=[];for(let e of[.2,1.25,2.3]){let t=Math.cos(e)/2,n=Math.sin(e)/2,r=v.length/3;v.push(-t,0,-n,t,0,n,-t,1,-n,t,1,n),y.push(0,1,1,1,0,0,1,0),b.push(r,r+1,r+2,r+1,r+3,r+2)}_.setAttribute(`position`,new M(v,3)),_.setAttribute(`uv`,new M(y,2)),_.setAttribute(`normal`,new M(new Float32Array(v.length),3)),_.setIndex(b);let x=Math.floor(tg/ng),S=new Float32Array(36864),C=7,w=()=>(C=Math.imul(C,1664525)+0x3c6ef35f>>>0)/4294967296,T=Array.from({length:9216},(e,t)=>t);for(let e=T.length-1;e>0;e--){let t=Math.floor(w()*(e+1));[T[e],T[t]]=[T[t],T[e]]}T.forEach((e,t)=>S.set([(e%x+w())*ng,(Math.floor(e/x)+w())*ng,w(),w()],t*4)),_.setAttribute(`seat`,new pe(S,4)),_.instanceCount=Math.round(9216*c);let D=new it({side:2,alphaTest:.4});D.alphaToCoverage=!0,D.forceSinglePass=!0;let ee=e.store.image(`plant-grass`,{srgb:!0,fill:()=>[40,60,30,0],wrap:_t});D.onBeforeCompile=t=>{Object.assign(t.uniforms,e.airUniforms(),{leaves:ee,ground:{value:g},origin:{value:new cn(f,p,d,s)},tint:{value:new E(...r)},limits:{value:new E(i,a,o)}}),t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>
      attribute vec4 seat;
      uniform highp sampler2D ground;
      uniform vec4 origin;
      uniform vec3 limits;
      varying vec2 vBlade;
      varying vec3 vTuft;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`).replace(`#include <beginnormal_vertex>`,`
        vec2 at = seat.xy + ${tg.toFixed(1)} * floor((cameraPosition.xz - seat.xy) / ${tg.toFixed(1)} + .5);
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
          * step(seat.w, origin.w + .5 * patchy) * (1. - smoothstep(${(tg*.34).toFixed(1)}, ${(tg*.49).toFixed(1)}, away));
        float tall = grow * (.13 + .27 * seat.z * (.45 + patchy)) * smoothstep(1.7, 5.5, here.y + 2. * seat.z);
        float spin = seat.w * 40.;
        mat2 turn = mat2(cos(spin), sin(spin), -sin(spin), cos(spin));
        vBlade = vec2((floor(seat.z * 3.99) + uv.x * .96 + .02) / 4., uv.y);
        vTuft = vec3(uv.y, seat.z, patchy);`).replace(`#include <begin_vertex>`,`
        vec3 transformed = vec3(at.x, here.x - .02, at.y);
        transformed.xz += turn * position.xz * (tall * 1.7 + .05);
        transformed.y += position.y * tall;
        transformed.xz += position.y * position.y * tall * .22 * vec2(sin(climate.z * 2.1 + at.x * .4), cos(climate.z * 1.7 + at.y * .5));
        if (!inside || tall < .10 || present.x < .5) transformed = vec3(0., -1e5, 0.);`),t.fragmentShader=t.fragmentShader.replace(`#include <common>`,`#include <common>
      uniform sampler2D leaves;
      uniform vec3 tint;
      varying vec2 vBlade;
      varying vec3 vTuft;`).replace(`#include <map_fragment>`,`
        vec4 blade = texture2D(leaves, vBlade);
        vec2 texels = vBlade * vec2(textureSize(leaves, 0));
        blade.a *= 1. + max(0., .5 * log2(max(dot(dFdx(texels), dFdx(texels)), dot(dFdy(texels), dFdy(texels))))) * .3;
        // Blades take the colour of the meadow and only keep their own light and dark.
        float tone = mix(1.45, .72, vTuft.x) * clamp(.75 + dot(blade.rgb, vec3(.3, .6, .1)) * 3., .85, 1.25);
        diffuseColor = vec4(tint * tone * (.8 + .4 * vTuft.y) * (1. - .25 * climate.x), blade.a);`).replace(`#include <normal_fragment_begin>`,`vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;`).replace(`#include <lights_fragment_begin>`,`#include <lights_fragment_begin>
        reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * diffuseColor.rgb * (1. - vTuft.x) *
          (.25 + pow(max(0., dot(normalize(vAirRay), sunRay.xyz)), 4.) * vec3(1.1, 1.2, .5));`)},D.addEventListener(`dispose`,()=>{g.dispose(),e.store.release(`image/plant-grass`)});let O=new R(_,D);return O.name=`Turf`,O.userData.ownsGeo=O.userData.ownsMat=O.userData.keepsShadow=!0,O.frustumCulled=!1,O.matrixAutoUpdate=!1,O.receiveShadow=!0,O.renderOrder=1.3,O.raycast=()=>{},O}var ig=[[1,0],[0,1],[-1,0],[0,-1]],ag=(e,[t,n,r])=>{let[i,a]=ig[e.rot];return[e.x*12+i*t+a*r,e.h*3+n,e.z*12+i*r-a*t]},og={"summit-run":{tint:[1.15,1.25,1],density:.72,high:19},"redrock-rally":{tint:[.8,1.45,1.9],density:.22,share:.45},"caldera-rift":null,coast:{tint:[1.1,1.2,.95],density:.6,low:-8.2,share:.75}};function sg(e,t,n,r){let i=a(t),o=y({tiles:t,theme:n},i);if(!o)return null;let s=r===`caldera-rift`,{w:c,h:l,heights:u,step:d,base:f,x0:p,z0:m}=o,h=new Float32Array(c*l*3),g=[];for(let e=0;e<l;e++)for(let t=0;t<c;t++){let n=e*c+t,r=n+1,i=n+c+1,a=n+c;h.set([p+t*d,u[n],m+e*d],n*3),t>=c-1||e>=l-1||((s||Math.max(u[n],u[r],u[a])>f+.01)&&g.push(n,a,r),(s||Math.max(u[i],u[r],u[a])>f+.01)&&g.push(a,i,r))}let _=new I;_.setAttribute(`position`,new P(h,3));let v=mp(o,t,i,ag);_.setAttribute(`verge`,new P(v,1)),s&&_.setAttribute(`heat`,_h(o,t)),_.setIndex(g),_.computeVertexNormals();let b=new R(_,pp(e,n,{molten:s?eg:null}));b.name=`Cut-and-fill terrain`,b.userData.ownsGeo=b.userData.ownsMat=!0;let x=og[r]??og[n];if(x&&e.store&&!e.store.light){let t=fp(e.stack,n),r=3*e.stack.layer(t.flat),i=e.stack.uniforms.layerMean.value,a=[0,1,2].map(e=>i[r+e]*(t.tint?.[t.flat]?.[e]??1)*x.tint[e]);b.userData.turf=rg(e,o,v,{...x,tint:a}),b.add(b.userData.turf)}return b}var cg=(e,t,n)=>{let r=Math.imul(e,374761393)+Math.imul(t,668265263)+Math.imul(n,0x55dec49b)|0;return(((r=Math.imul(r^r>>>13,0x4bf19f61))^r>>>16)>>>0)/4294967296},lg=e=>e*e*(3-2*e),ug=(e,t,n)=>e+(t-e)*n;function dg(e,t,n){let r=Math.floor(e),i=Math.floor(t),a=Math.floor(n),o=lg(e-r),s=lg(t-i),c=lg(n-a),l=(e,t)=>ug(cg(r,i+e,a+t),cg(r+1,i+e,a+t),o);return ug(ug(l(0,0),l(1,0),s),ug(l(0,1),l(1,1),s),c)*2-1}var fg=5.45,pg=4.55,mg=[[-17,25],[-6,24.6],[-.5,24],[3.2,22.9],[4.6,20.6],[7.4,19.6],[8.3,17.4],[11.2,16.4],[12.2,13.8],[14.4,12.6],[15.4,9.6],[15.9,0]];function hg(e,t){let n=e*6-.45,r=Math.round(n*2/2.6),i=[],a=0,o=mg.slice(1).map(([e,t],n)=>Math.hypot(e-mg[n][0],t-mg[n][1])),s=o.reduce((e,t)=>e+t);for(let e=0,t=0;e<=26;e++){let n=s*e/26;for(;t<o.length-1&&n>a+o[t];)a+=o[t++];let r=Math.min(1,(n-a)/o[t]);i.push([ug(mg[t][1],mg[t+1][1],r),ug(mg[t][0],mg[t+1][0],r)])}let c=(e,n,r)=>{let i=dg(e*.11,n*.16,r*.11),a=dg(e*.37+9,n*.45,r*.37),o=Math.abs(dg(r*.16+40,n*.02,e*.1)),s=t?.8*Math.abs(((r/2.1+.8*i)%1+1)%1-.5):.5*dg(4,n*.9,7);return 1.5*i+.55*a+s-1.6*Math.max(0,.28-o)},l=(e,t,r)=>{let[a,o]=i[t],s=Math.min(1,a/6),l=n-Math.max(0,o-pg)*.34,u=ug(-l,l,r),d=c(e*a,o,u);return[t===26?0:e*Math.max(o<5.4?6.05:0,Math.min(25.4,a+(o>0?d*s:d*.3))),o>4.8?Math.max(5.2,o+d*.55*(1.2-s)):o,u]},u=[],d=(...e)=>{for(let t of e)u.push(...t)},f=(e,t,n,r)=>{d(e,t,n),d(e,n,r)};for(let e of[-1,1])for(let t=0;t<26;t++)for(let n=0;n<r;n++){let i=l(e,t,n/r),a=l(e,t,(n+1)/r),o=l(e,t+1,(n+1)/r),s=l(e,t+1,n/r);e>0?f(i,s,o,a):f(i,a,o,s)}for(let e of[0,1])for(let t of[-1,1])for(let r=0;r<26;r++)for(let a=0;a<9;a++){let o=(r,a)=>{let[o,s,u]=l(t,r,e),d=e?1:-1,f=s<pg?[t*fg,s]:[t*fg*Math.min(1,i[r][0]/20),pg],p=ug(f[0],o,a),m=ug(f[1],s,a),h=Math.sin(Math.PI*Math.min(1,a*1.15)),g=c(p*1.6,m*1.5,31*d),_=a&&a<1?h*(Math.min(0,1.1*g)-.9-.5*Math.max(0,dg(p*.21,Math.floor(m*.42)*3.7,d))):0;return[p,m,d*Math.min(n,ug(n,Math.abs(u),a)+_)]},s=o(r,a/9),u=o(r,(a+1)/9),d=o(r+1,(a+1)/9),p=o(r+1,a/9);t>0==e>0?f(s,u,d,p):f(s,p,d,u)}let p=new I;p.setAttribute(`position`,new M(u,3)),p.setAttribute(`normal`,new M(gg(u,.72),3));let m=new Float32Array(u.length/3);for(let e=0;e<m.length;e++){let[t,n,r]=u.slice(e*3,e*3+3);m[e]=Math.max(.35,Math.min(1,.8+.26*c(Math.abs(t)*1.6,n*1.5,r)))}return p.setAttribute(`shade`,new P(m,1)),p}function gg(e,t=.35){let n=[],r=new Map,i=new E,a=new E,o=new E,s=t=>e[t].toFixed(2)+`,`+e[t+1].toFixed(2)+`,`+e[t+2].toFixed(2);for(let t=0;t<e.length;t+=9){i.fromArray(e,t),a.fromArray(e,t+3).sub(i),o.fromArray(e,t+6).sub(i),n.push(a.clone().cross(o));for(let e=0;e<3;e++){let n=s(t+e*3);r.has(n)||r.set(n,[]),r.get(n).push(t/9)}}let c=n.map(e=>e.clone().normalize()),l=new Float32Array(e.length),u=new E;for(let i=0;i<e.length;i+=3){let e=Math.floor(i/9);u.set(0,0,0);for(let a of r.get(s(i)))c[a].dot(c[e])>t&&u.add(n[a]);u.normalize().toArray(l,i)}return l}var _g={sandstone:{code:cp,wall:`strata`,dust:`redearth`,fine:.16,wide:.038,dusty:.62,paint:`
      vec3 rock = strataAt(at, wander.r);
      paint = mix(skin.albedo * dot(rock, vec3(.4)) / dot(mean, vec3(.4)), rock * relative, .72);
      // Desert varnish runs down the open walls.
      float run = texture(grain, vec2((at.x + at.z) * .048, at.y * .0052 + .2)).g * .6 + texture(grain, vec2((at.x - at.z) * .13, at.y * .011)).r * .4;
      paint *= mix(vec3(1.), vec3(.42, .36, .40), smoothstep(.52, .68, run) * smoothstep(.45, .05, abs(up)) * .75);`},cactus:{wall:`plaster`,dust:`plaster`,fine:.9,wide:.4,dusty:3,paint:`
      paint = mix(vec3(.050, .092, .030), vec3(.235, .270, .125), smoothstep(.35, 1., vTone)) * mix(vec3(1.), relative, .5);
      paint = mix(paint, vec3(.24, .21, .11), smoothstep(.62, .72, blot.r) * .35);`},basalt:{wall:`basalt`,dust:`ash`,fine:.3,wide:.06,dusty:.8,paint:`
      vec3 rock = mix(vec3(.040, .036, .040), vec3(.105, .088, .084), smoothstep(.35, .70, wander.r * .5 + blot.g * .5));
      // Oxidised faces turn rusty, fresh breaks stay blue-black.
      rock = mix(rock, vec3(.115, .050, .032), smoothstep(.56, .74, blot.g * .6 + wander.r * .4) * .65);
      paint = rock * mix(vec3(1.), relative, .85);`}};function e_(e,t,n,{relief:r=null,tone:i=!1}={}){let a=e.stack??=ap(e,t),o=_g[n],s=e=>a.names.includes(e)?a.layer(e):a.layer(`concrete`),c=new me;c.defines={STANDARD:``},e.store?.light&&(c.defines.LEAN=1),r&&(c.defines.RELIEF=1),i&&(c.defines.TONED=1);let l=r?e.store?.image(r,{fill:()=>[128,255,128,255]})??{value:null}:{value:null},u=!!r;return c.addEventListener(`dispose`,()=>{u&&e.store?.release(`image/`+r),u=!1}),c.customProgramCacheKey=()=>[`rock`,n,!!r,i,a.key].join(`/`),c.onBeforeCompile=t=>{Object.assign(t.uniforms,a.uniforms,{grain:{value:ao(e)},relief:l}),t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>
        #ifdef RELIEF
          varying vec2 vRow;
        #endif
        #ifdef TONED
          attribute float shade;
        #endif
        varying float vTone;
        varying vec3 vSite, vFace;
        flat varying mat3 vFrame;
        flat varying vec3 vSpan;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
        mat3 pose = mat3(modelMatrix) * mat3(instanceMatrix);
        vSpan = vec3(length(pose[0]), length(pose[1]), length(pose[2]));
        vFrame = mat3(pose[0] / vSpan.x, pose[1] / vSpan.y, pose[2] / vSpan.z);
        vFace = normal / vSpan;
        vSite = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz;
        #ifdef RELIEF
          vRow = uv * vec2(2., 1.);
        #endif
        #ifdef TONED
          vTone = shade;
        #else
          vTone = 1.;
        #endif`),t.fragmentShader=t.fragmentShader.replace(`#include <common>`,`#include <common>
        #ifdef RELIEF
          varying vec2 vRow;
        #endif
        varying float vTone;
        varying vec3 vSite, vFace;
        flat varying mat3 vFrame;
        flat varying vec3 vSpan;
        uniform sampler2D grain, relief;
        ${sp(a.count)}
        ${o.code??``}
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
        Skin skin = rockSkin(${s(o.wall)}, at, dx, dy, plane, ${o.fine.toFixed(3)}, ${o.wide.toFixed(3)}, farther);
        vec3 mean = layerMean[${s(o.wall)}], relative = skin.albedo / mean, paint;
        ${o.paint}
        float level = smoothstep(${(o.dusty-.18).toFixed(2)}, ${(o.dusty+.16).toFixed(2)}, up + (blot.r - .5) * .5 + (skin.height - .5) * .25);
        if (level > .01) {
          Skin dust = rockSkin(${s(o.dust)}, at, dx, dy, vec3(0., 1., 0.), .40, .07, farther);
          skin.normal = mix(skin.normal, dust.normal + plane - vec3(0., 1., 0.), level);
          skin.rough = mix(skin.rough, dust.rough, level);
          skin.cavity = mix(skin.cavity, dust.cavity, level);
          paint = mix(paint, dust.albedo * (.75 + .5 * blot.g), level);
        }
        paint *= vColor.rgb * (.56 + .50 * hollow);
        vec3 bump = normalize(face + (skin.normal - plane) * 1.1);
        float soaked = climate.x * (.45 + .55 * max(0., up));
        diffuseColor.rgb = paint * (1. - .42 * soaked);
        float rough = mix(skin.rough, .30 + .3 * blot.r, soaked * .7);`).replace(`#include <color_fragment>`,``).replace(`#include <roughnessmap_fragment>`,`float roughnessFactor = clamp(rough, .25, 1.);`).replace(`#include <normal_fragment_maps>`,`
        normal = normalize((viewMatrix * vec4(bump, 0.)).xyz);
        float cavity = skin.cavity * hollow;
        #define SKY_OCCLUSION cavity`)},c}function t_(e,r){return C.filter(i=>{if(r!==i.theme)return!1;let a=t(i),o=new Set;for(let t of e){let e=u(i,t.x,t.z,t.h,t.rot);if(e>=0&&t.type===`tunnel`)o.add(e);else{let e=n(t);if(e.minX<a.maxX&&e.maxX>a.minX&&e.minZ<a.maxZ&&e.maxZ>a.minZ&&e.minY<i.h*3+i.top)return!1}}return o.size===i.count})}function n_(e,t){let n=`#48566b`,r=t/2;for(let r of[-1,1])e.shape(`box`,n,r*11.72,-14.35,0,12.5,37.3,t);e.shape(`box`,`#586275`,0,4.85,0,36,1.12,t);for(let t=0;t<6;t++){let n=-r+12+t*24;for(let r of[-1,1]){let i=r*12.7,a=3+(t*7+(r>0?1:3))%5,o=a*2.75;e.shape(`box`,t%2?`#384a60`:`#586174`,i,5.4+o/2,n,9.2,o,21.5),e.shape(`box`,`#73818a`,i,5.55+o,n,9.7,.45,21.9);for(let o=0;o<a;o++){let a=6.8+o*2.75;for(let s of[-1,1]){let c=(o+t+r+s)%4!=0;e.shape(`box`,c?`#9dd6dc`:`#405660`,i,a,n+s*10.78,7.4,.72,.08,0,0,0,c);for(let t=-1;t<=1;t++)e.shape(`box`,`#344458`,i+t*2.15,a,n+s*10.83,.16,.83,.09)}e.shape(`box`,o%3?`#8fa9a9`:`#4d6f7c`,i-r*4.63,a,n,.08,.62,17.3,0,0,0,o%3!=0)}e.shape(`box`,`#5e6a74`,i+1.2,o+6.25,n-3,4,1.4,5)}}for(let n of[-1,1]){let i=n*3.4;for(let n of[-.76,.76])e.shape(`box`,`#67727b`,i+n,5.5,0,.12,.16,t-3);e.shape(`box`,`#d4a05c`,i,5.93,-r+2.4,2.5,.8,.7);for(let t=0;t<3;t++){let a=-r+13+t*10+(n>0?8:0);e.shape(`box`,`#c2c6ba`,i,7.14,a,2.64,2.9,9.35),e.shape(`box`,n>0?`#459ca7`:`#c46c4f`,i,6.15,a,2.71,.54,9.4),e.shape(`box`,`#253c4c`,i,7.55,a-4.7,2.15,.87,.085);for(let t=-2;t<=2;t++)e.shape(`box`,`#a7d9d3`,i,7.52,a+t*1.67,2.7,.76,1.22,0,0,0,!0)}}e.shape(`box`,`#5d6e7b`,0,10.75,r-16,17.5,.7,31.8);for(let t of[-1,1])for(let i=0;i<4;i++)e.shape(`box`,n,t*7.5,7.94,r-2.3-i*9,.34,5.1,.34);for(let t of[-1,1]){let n=t*(r-.15);e.shape(`box`,`#283e50`,0,5.95,n,12.4,3.6,.25);for(let r of[-1,1])e.shape(`box`,`#74e5e2`,r*4.06,5.95,n+t*.135,5.2,.2,.024,0,0,0,!0);e.shape(`landmark-ring`,`#9aeded`,0,5.96,n+t*.13,2.22,2.22,.4,0,0,0,!0),e.shape(`box`,`#a6edec`,0,5.96,n+t*.14,1.54,.26,.018,0,0,0,!0)}}function r_(e,t){let n=`#8a6a4e`,r=`#634a37`,i=`#a38160`,a=`#3a3532`,o=(t,n,r,i,a,o,s,c=0)=>e.shape(`box`,t,n,r,i,a,o,s,0,0,c);for(let s of[-1,1]){let c=s*(t/2-.28);for(let t of[-1,1]){o(n,t*5.44,2.04,c,.52,4.7,.53),o(i,t*6.04,2.02,c-s*.04,.56,4.7,.45),o(r,t*6.56,1.9,c-s*.1,.4,4.6,.36),e.shape(`box`,`#8f7a68`,t*5.86,.02,c+s*.04,1.5,.62,.64),o(i,t*6.5,4,c+s*.16,.3,2.2,.24,t*.62);for(let n of[1.5,3.72])e.shape(`box`,a,t*5.76,n,c+s*.27,1.24,.13,.05);e.shape(`box`,a,t*5.62,3.04,c+s*.44,.5,.08,.4),e.shape(`box`,`#ffcb84`,t*5.62,2.8,c+s*.44,.24,.34,.24,0,0,0,!0)}o(n,0,4.36,c,13.4,.5,.58),o(i,0,4.9,c-s*.03,14.2,.54,.56);for(let t=-3;t<=3;t++)e.shape(`box`,a,t*2.1,4.62,c+s*.3,.16,.92,.05);for(let e=-10;e<=10;e++)o(e%3?i:r,e*.68,5.34+e%2*.05,c-s*.5,.58,.34,1.5+.16*(e*7%3),e%2*.02)}}function i_(e,t){let n=`#8d8784`,r=`#37343a`;for(let i of[-1,1]){let a=i*(t/2-.28);for(let t of[-1,1]){e.shape(`box`,n,t*5.85,2.1,a,1.5,5,.54),e.shape(`box`,r,t*6,.3,a+i*.02,1.9,.7,.56);for(let n=0;n<4;n++)e.shape(`box`,n%2?`#2b2a2c`:`#e8a53a`,t*5.3,.95+n*.5,a+i*.28,.34,.5,.03);e.shape(`box`,`#ffb25a`,t*5.95,3.5,a+i*.32,.5,.18,.12,0,0,0,!0)}e.shape(`box`,n,0,4.85,a,13.6,1.3,.56),e.shape(`box`,r,0,5.62,a-i*.2,14.6,.3,.95),e.shape(`box`,`#e8a53a`,0,4.36,a+i*.29,9.8,.12,.03);for(let t=-2;t<=2;t++)e.shape(`box`,`#ffb25a`,t*2.2,5.05,a+i*.31,.9,.16,.1,0,0,0,!0)}}function a_(e,n,r,i){let{x:a,z:o}=t(i),s=i.h*3,c=i.rot*Math.PI/2,l=i.count*12;if(n.site(a,s,o,c),i.design===`station`)n_(n,l);else{let t=function(e,t){let n=e.design===`basalt`,r=new A(hg(e.count,n),e_(t,e.theme,n?`basalt`:`sandstone`,{tone:!0}),1);return r.setMatrixAt(0,new j),r.setColorAt(0,new L(n?`#ffffff`:`#e2d2c6`)),r.frustumCulled=!1,r.userData.ownsGeo=r.userData.ownsMat=!0,r}(i,r);t.position.set(a,s,o),t.rotation.y=c,e.add(t),i.design===`basalt`?i_(n,l):r_(n,l)}let u=i.design===`station`;for(let e=0;e<i.count;e++){let t=(e+.5)*12-l/2;for(let e of[-1,1])n.shape(`box`,u?`#adf0e5`:`#ffd395`,e*5.018,2.65,t,.027,.13,u?8.75:1.8,0,0,0,!0),n.shape(`box`,u?`#63c9d8`:`#e6a261`,e*5.018,.53,t,.027,.085,u?11.9:4,0,0,0,!0)}}var o_=Math.PI,s_=-10.9,c_=`#435560`,l_=`#f4dfb6`,u_=`#f3ad45`,d_=class extends go{constructor(e){super(),this.p=e,this.buckets=new Map,e.geometries.has(`landmark-ring`)||e.geometries.set(`landmark-ring`,new fr(.47,.03,6,36))}stamp(e,t,n=!1){let r=e+(n?`/light`:`/matte`);this.buckets.has(r)||this.buckets.set(r,{type:e,finish:n,instances:[]}),this.item.updateMatrix(),n&&_a(this.p.lamps,new j().multiplyMatrices(this.frame.matrix,this.item.matrix),t),this.buckets.get(r).instances.push([new j().multiplyMatrices(this.frame.matrix,this.item.matrix),t])}assemble(e=!1){let t=new F;for(let{type:n,finish:r,instances:i}of this.buckets.values()){let a=new A(this.p.geometry(n),this.p.mat(`#ffffff`,r?`unlit`:e&&n===`box`?`concrete`:`paint`),i.length);i.forEach(([e,t],n)=>{a.setMatrixAt(n,e),a.setColorAt(n,new L(t))}),a.computeBoundingSphere(),t.add(a)}return t}};function f_(e,t,n,r){e.beam(`#aa8158`,[t,1,n],[t+.7,r*.61,n-.4],.4,.52),e.beam(`#b5946d`,[t+.7,r*.61,n-.4],[t+1,r,n+.35],.37);for(let i=0;i<8;i++)e.shape(`leaf`,i%2?`#478c69`:`#648e52`,t+1,r,n+.35,r*.52,r*.45,r*.57,i*o_/4+.37)}function p_(e){(function(e,t,n){e.shape(`rock`,`#d4b281`,0,-.6,0,t,5,n),e.shape(`rock`,`#baca82`,0,.1,0,t*.84,5,n*.86,.22)})(e,26,23),f_(e,-6,4,8),f_(e,-8,1,10),e.shape(`disc`,`#baaa87`,1,2,0,8,1.1,8);for(let t=0;t<5;t++){let n=5.2-t*.39;e.shape(`taper`,t%2?`#dd583b`:l_,1,4.2+t*3.6,0,n,3.8,n)}e.shape(`disc`,c_,1,20.6,0,4.8,.55,4.8),e.shape(`pole`,`#ffe2a1`,1,21.6,0,2.9,1.85,2.9,0,0,0,!0);for(let t=0;t<8;t++)e.shape(`pole`,c_,1+Math.sin(t*o_/4)*1.55,21.6,Math.cos(t*o_/4)*1.55,.17,2.1,.17);e.shape(`cone`,`#b24736`,1,23.65,0,4.5,2.7,4.5),e.shape(`box`,l_,-3,3,5,6,3,3.3),e.shape(`box`,`#be653c`,-3,4.7,5,7,.55,4.3)}function m_(e){e.shape(`pole`,`#dfa652`,0,1,0,2.6,4.5,2.6),e.shape(`taper`,`#e9e7d6`,0,12.5,0,1.65,23,1.65),e.shape(`box`,l_,0,24,0,1.4,1.1,2.4);for(let t=0;t<3;t++){let n=t*o_*2/3+.3,r=Math.sin(n),i=Math.cos(n);e.beam(l_,[0,24,1.28],[r*5,24+i*5,1.4],.93,.21),e.beam(`#f3ebd4`,[r*5,24+i*5,1.4],[r*11.5,24+i*11.5,1.4],.34,.16)}}function h_(e){let t=[0,12,23,34],n=[6,4,2.35,.7];for(let r=0;r<3;r++)for(let i of[-1,1])for(let a of[-1,1]){let o=n[r],s=n[r+1];e.beam(c_,[i*o,t[r],a*o],[i*s,t[r+1],a*s],.7),e.beam(`#ae764c`,[i*o,t[r],a*o],[-i*s,t[r+1],a*s],.27)}e.shape(`disc`,u_,0,23.3,0,9,1.1,9,0,0,0,!0),e.shape(`disc`,`#344757`,0,25,0,7,2.9,7),e.shape(`pole`,`#d2bd90`,0,37.6,0,.44,8,.44),e.shape(`rock`,`#ff786d`,0,41.5,0,.85,.85,.85,0,0,0,!0)}var g_={"skyport-rush":`#165378`,"palm-sprint":`#207a74`,"tidal-viaduct":`#b56539`,"neon-switchback":`#ad3e89`,"midnight-express":`#317a9b`,"redrock-rally":`#a45038`,"summit-run":`#476e68`,"caldera-rift":`#226c70`};function __(e,t){let r=[],i=0;for(let t=1;t<e.length;t++){let n=e[t-1],a=e[t],o=a[0]-n[0],s=a[1]-n[1],c=Math.hypot(o,s);c<1e-4||(r.push({x:n[0],z:n[1],dx:o/c,dz:s/c,start:i,length:c}),i+=c)}let a=t.map(e=>({tile:e,box:n(e)}));return{segments:r,length:i,bounds:a,section:function(e){let t=Math.max(0,Math.min(e,i)),n=0,o=r.length-1;for(;n<o;){let e=Math.ceil((n+o)/2);r[e].start>t?o=e-1:n=e}let s=r[n],c=t-s.start,l=t/i,u=s.x+s.dx*c,d=s.z+s.dz*c,f=1/0,p=0;for(let e=0;e<a.length;e++){let{tile:t,box:n}=a[e];if(u<n.minX-.01||u>n.maxX+.01||d<n.minZ-.01||d>n.maxZ+.01)continue;let r=Math.abs(e/(a.length-1)-l);r<f&&(f=r,p=t.h*3)}return{x:u,z:d,y:p,dx:s.dx,dz:s.dz}}}}function e1(e,t,n,r,i){let{x:a,y:o,z:s,angle:c}=n;if(t.site(a,o,s,c),t.shape(`box`,c_,0,.1,0,.24,4.2,.24),t.shape(`box`,`#242c31`,0,2.6,0,8.1,2.55,.2),typeof document>`u`)return;let l=document.createElement(`canvas`);l.width=512,l.height=160;let u=l.getContext(`2d`);u.fillStyle=i,u.fillRect(0,0,512,160),u.fillStyle=`#f1eee4`,u.fillRect(0,0,12,160),u.font=`bold 50px Barlow, sans-serif`,u.textAlign=`left`,u.textBaseline=`middle`,u.fillText(r.toUpperCase(),28,82,459);let d=new sr(l);d.colorSpace=nn;let f=new se({map:d});f.addEventListener(`dispose`,()=>d.dispose());let p=new R(new ut(7.94,2.4),f);p.userData.ownsMat=p.userData.ownsGeo=!0,p.position.set(a+Math.sin(c)*.16,o+2.6,s+Math.cos(c)*.16),p.rotation.y=c,e.add(p)}function t1(e){let t=[],n=null;for(let r=1;r<e.segments.length;r++){let i=e.segments[r],a=e.segments[r-1],o=a.dx*i.dz-a.dz*i.dx;Math.abs(o)>.012?(n||={start:i.start,end:i.start,sign:Math.sign(o)},n.end=i.start):n&&=(t.push(n),null)}return n&&t.push(n),t}function n1(e,t,n,r){e.site(n.x,t.y,n.z,Math.atan2(-t.dx,-t.dz)),e.shape(`box`,c_,0,.84,0,.14,2.14,.14),e.shape(`box`,`#ecede7`,0,1.9,0,2.35,1.7,.18),e.shape(`box`,`#f68a41`,0,2.65,.11,2.35,.2,.065,0,0,0,!0);let i={0:[[-.29,.44],[.29,.44],[.29,-.44],[-.29,-.44],[-.29,.44]],2:[[-.29,.44],[.29,.44],[.29,0],[-.29,0],[-.29,-.44],[.29,-.44]],5:[[.29,.44],[-.29,.44],[-.29,0],[.29,0],[.29,-.44],[-.29,-.44]]};[...String(r)].forEach((t,n)=>{let r=(n-.5)*.92,a=i[t].map(([e,t])=>[r+e,1.84+t,.125]);for(let t=1;t<a.length;t++)e.beam(`#202b32`,a[t-1],a[t],.14,.07,!0)})}function r1(e,n,r,i){let a=t_(n,i);if(!Object.hasOwn(g_,r)){let t=sg(e,n,i,null);if(!a.length)return t;let r=new F,o=new d_(e);t&&r.add(t);for(let t of a)a_(r,o,e,t);return r.add(o.assemble()),r}let s=o(r);if(!s.length||!n.length)return null;let l=__(s,n),u=new F,d=new d_(e),f=[];u.name=`Circuit scenery · `+r;let p=l.bounds.map(e=>e.box);for(let n of a)a_(u,d,e,n),p.push(t(n));function m(e,t,n){for(let r of p){let i=Math.max(r.minX-e,0,e-r.maxX),a=Math.max(r.minZ-t,0,t-r.maxZ);if(i*i+a*a<(n+1.5)**2)return!1}return f.every(r=>Math.hypot(r.x-e,r.z-t)>n+r.r+1)}function h(e,t,n,r){for(let i of r)for(let r of[n,-n]){let n=e.x+r*e.dz*(t+i),a=e.z-r*e.dx*(t+i);if(m(n,a,t))return f.push({x:n,z:a,r:t}),{x:n,z:a,sign:r}}return null}for(let[e,t]of c(r).entries()){let n=l.section(t.distance-19),a=h(n,4.35,e%2?1:-1,[8,12,17]);a&&i!==`neon`&&e1(u,d,{...a,y:t.y,angle:Math.atan2(-n.dx,-n.dz)},t.name,g_[r])}let g=t1(l);for(let[e,t]of g.entries()){let n=t.start-(g[e-1]?.end??0),r=(t.end-t.start)/(o_/2);if(r<10||r<22&&n>=135){let e=n>=56?50:25;if(n>=e+3){let n=l.section(t.start-e),r=h(n,1.6,t.sign,[8.5,12,15]);r&&n1(d,n,r,e)}}let i=l.section(t.start-9),a=h(i,2.3,t.sign,[7.5,11,18]);if(a){d.site(a.x,i.y,a.z,Math.atan2(-i.dx,-i.dz)),d.shape(`box`,c_,0,.55,0,.2,2.5,.22),d.shape(`box`,`#2e3741`,0,1.9,0,4.2,1.56,.22);for(let n of[-1,0,1]){let r=t.sign;d.beam(e%2?`#ffeab6`:`#fff1d0`,[n-.26*r,2.47,.14],[n+.26*r,1.9,.14],.17,.12,!0),d.beam(e%2?`#ffeab6`:`#fff1d0`,[n+.26*r,1.9,.14],[n-.26*r,1.33,.14],.17,.12,!0)}}}if(r===`tidal-viaduct`){let e=c(r).find(e=>e.name===`Hochbrücke`)?.distance??l.length*.4,t=Array.from({length:Math.floor(l.length/8)},(e,t)=>t*8).sort((t,n)=>Math.abs(t-e)-Math.abs(n-e));for(let e of t){let t=l.section(e),n=[-37,-28,-19,-10,0,10,19,28,37].map(t=>l.section(e+t));if(t.y<9||n.some(e=>e.y!==t.y||e.dx*t.dx+e.dz*t.dz<.999))continue;let r=n.flatMap(e=>[-1,1].map(t=>({x:e.x+t*e.dz*10.6,z:e.z-t*e.dx*10.6,r:1.7})));if(r.some(e=>!m(e.x,e.z,e.r)))continue;u.userData.cableBridgeAt=e,f.push(...r),d.site(t.x,t.y,t.z,Math.atan2(t.dx,t.dz));let i=s_-t.y;for(let e of[-1,1]){let t=e*10.6;d.shape(`disc`,`#949c96`,t,i+1,0,3.7,4.3,4.3),d.shape(`box`,`#ecddc2`,t,(i+23)/2,0,1.55,23-i,2.1),d.shape(`box`,`#f7a157`,t,22.4,0,1.66,2.2,2.2),d.shape(`box`,`#53616a`,t,-.43,0,1.1,1.04,78);for(let e of[-1,1])for(let n=0;n<4;n++)d.beam(`#e3dbc4`,[t,22.7-n*2,e*.9],[t,.18,e*(36-n*7)],.16,.17)}d.shape(`box`,`#e9c59d`,0,22.4,0,20.8,1.4,1.55);break}}if(r===`tidal-viaduct`){d.site(177,s_,-58,0),p_(d);for(let e of[-114,-72,-30,12])d.site(e,s_,-278,.4),m_(d)}else r===`midnight-express`&&(d.site(90,24,-144,0),d.shape(`box`,`#28455f`,0,-28.5,0,18,57,18),h_(d));let _=sg(e,n,i,r);return _&&u.add(_),u.add(d.assemble(!0)),u}function i1(e,t){return{...e,mapId:t}}var a1={ア:`M16 20H84Q78 42 58 52 M50 36Q50 68 28 88`,イ:`M78 14Q56 42 16 56 M52 38V90`,ウ:`M50 8V24 M18 46V24H82Q82 66 40 90`,エ:`M20 22H80 M50 22V80 M12 80H88`,オ:`M14 34H86 M60 12V80Q60 90 44 84 M58 36Q44 62 16 76`,カ:`M15 34H81L75 78Q75 90 52 82 M45 14Q42 66 16 84`,キ:`M20 34L76 26 M14 62L86 52 M44 10L58 92`,ク:`M44 10Q38 32 16 48 M40 26H80Q74 68 30 90`,ケ:`M34 10Q30 34 12 50 M30 32H88 M62 32Q62 70 34 90`,コ:`M20 24H78V82 M18 82H78`,サ:`M12 34H88 M32 12V58 M68 12V44Q68 76 38 90`,シ:`M21 16L42 27 M13 41L34 51 M23 84Q61 82 85 26`,ス:`M20 20H72Q58 64 12 83 M53 52L87 84`,セ:`M12 44L84 32Q80 50 64 60 M36 14V74Q36 84 50 84H84`,ソ:`M22 18L32 42 M80 16Q76 64 34 88`,タ:`M44 10Q38 32 16 48 M40 26H80Q74 68 30 90 M34 46L66 66`,チ:`M74 14Q50 24 22 26 M12 50H88 M50 22V50Q50 76 26 90`,ツ:`M16 22L26 44 M44 16L52 38 M84 18Q78 64 34 88`,テ:`M26 18H74 M12 42H88 M52 42Q52 72 28 90`,ト:`M38 10V90 M38 42L76 62`,ナ:`M12 38H88 M52 10V44Q52 74 26 90`,ニ:`M24 28H76 M12 78H88`,ネ:`M50 8V22 M20 30H78Q62 54 14 72 M50 52V92 M62 56L84 74`,ノ:`M78 14Q68 62 18 88`,ハ:`M36 24Q32 58 12 82 M62 22Q72 56 90 80`,ヒ:`M28 14V70Q28 84 44 84H82 M28 48Q56 44 76 32`,フ:`M16 23H82Q77 71 31 86`,ホ:`M12 32H88 M50 10V80Q50 90 38 84 M28 50Q24 66 12 76 M72 50Q78 66 90 76`,マ:`M14 24H86Q74 48 46 66 M34 50L64 84`,ミ:`M26 16L76 30 M30 42L72 54 M20 70L80 88`,ム:`M48 12Q36 52 18 78L80 70 M62 52L88 88`,メ:`M21 30L79 75 M72 14Q62 62 17 86`,モ:`M20 22H80 M12 48H88 M48 22V74Q48 84 62 84H82`,ヤ:`M12 40L84 28Q78 46 62 56 M32 14L54 92`,ヨ:`M20 20H78V84 M24 52H78 M18 84H78`,ラ:`M22 18H78 M13 42H86Q80 78 39 89`,リ:`M28 14V58 M72 12V48Q72 76 42 90`,ル:`M32 18V44Q32 70 12 84 M58 14V82Q78 70 90 50`,レ:`M28 12V84Q64 72 86 40`,ロ:`M20 24H80V82H20Z`,ワ:`M18 46V22H82Q82 66 40 90`,ン:`M17 21L41 36 M18 84Q66 78 85 23`,ー:`M12 50H88`,ェ:`M29 39H72 M50 40V77 M21 77H80`,ッ:`M26 42L33 58 M46 38L52 54 M76 40Q72 74 40 88`,ャ:`M24 54L76 45Q72 60 60 66 M38 36L54 92`,夜:`M50 4V16 M10 20H90 M34 24Q26 46 10 62 M24 46V92 M60 28Q54 48 38 64 M56 38H82Q74 74 36 92 M50 56L88 92`,市:`M50 6V22 M12 24H88 M24 42V80 M24 42H76V74Q76 82 64 80 M50 24V94`,光:`M50 8V44 M26 16L36 34 M74 16L64 34 M10 44H90 M38 44Q38 76 12 90 M60 44V78Q60 88 72 88H88V76`,酒:`M14 18L24 28 M10 42L22 52 M10 88Q20 76 26 62 M36 18H94 M42 34V90 M42 34H88V90 M42 88H88 M58 18V50Q56 58 46 62 M72 18V52Q72 60 86 60 M42 73H88`,茶:`M12 20H88 M34 10V30 M66 10V30 M50 28Q36 44 12 54 M50 28Q64 44 88 54 M28 60H72 M50 46V92 M34 70L22 84 M66 70L78 84`,食:`M50 6Q34 26 10 38 M50 6Q66 26 90 38 M50 22V34 M30 36H70V62 M30 36V88L52 78 M30 49H70 M30 62H70 M56 64L84 88`,月:`M30 14V58Q30 78 16 90 M30 14H74V84Q74 92 60 88 M30 36H74 M30 58H74`,星:`M30 10H70V40H30Z M30 25H70 M34 46L22 60 M30 56H76 M50 46V87 M28 71H72 M16 87H86`,火:`M50 10V44Q48 72 14 90 M50 44Q56 72 88 90 M24 34L32 54 M78 30L66 52`,東:`M12 22H88 M26 34H74V60H26Z M26 47H74 M50 8V94 M48 62Q34 78 12 86 M52 62Q66 78 90 86`,"♨":`M14 50H86Q82 84 62 86H38Q18 84 14 50 M34 40Q28 30 34 22Q40 14 34 6 M50 40Q44 30 50 22Q56 14 50 6 M66 40Q60 30 66 22Q72 14 66 6 M36 94H64`,"∝":`M12 50Q34 22 62 44L86 26Q78 50 86 74L62 56Q34 78 12 50Z M30 46V48 M48 38Q56 50 48 62`,"☕":`M18 38H72V66Q72 86 54 86H36Q18 86 18 66Z M72 46H84Q92 58 72 68 M36 28Q30 20 36 10 M54 28Q48 20 54 10`,"☻":`M18 86Q8 52 22 14L40 30H60L78 14Q92 52 82 86Q50 98 18 86Z M36 50V56 M64 50V56 M44 68L50 74L56 68 M8 62L26 66 M92 62L74 66`,"☾":`M66 12Q26 14 24 52Q26 88 66 88Q82 88 90 78Q50 80 48 50Q48 24 66 12Z`,"★":`M50 10L61 38L92 40L68 59L77 89L50 72L23 89L32 59L8 40L39 38Z`,"♪":`M40 76V18L80 10V66 M40 34L80 26 M40 76Q40 88 28 88Q16 88 18 78Q20 68 40 72 M80 66Q80 78 68 78Q56 78 58 68Q60 58 80 62`,"♣":`M50 60V34 M50 34Q38 34 38 22Q38 10 50 10Q62 10 62 22Q62 34 50 34Z M16 60H84V86H16Z M32 73H40 M66 73H68`};for(let[e,t]of Object.entries({ガ:`カ`,ギ:`キ`,グ:`ク`,ゲ:`ケ`,ゴ:`コ`,ジ:`シ`,ズ:`ス`,ダ:`タ`,デ:`テ`,ド:`ト`,バ:`ハ`,ビ:`ヒ`,ブ:`フ`,ボ:`ホ`}))a1[e]=a1[t]+` M78 2L84 14 M90 0L96 12`;for(let[e,t]of[[`パ`,`ハ`],[`ピ`,`ヒ`],[`プ`,`フ`],[`ポ`,`ホ`]])a1[e]=a1[t]+` M88 2A7 7 0 1 0 88.1 2`;var o1=(e,t)=>{let n=parseInt(e.slice(1),16);return`rgb(${[n>>16,n>>8&255,n&255].map(e=>Math.round(Math.min(255,e*t))).join()})`},s1=(e,t)=>{let n=parseInt(e.slice(1),16);return`rgba(${n>>16},${n>>8&255},${n&255},${t})`};function c1(e,t,n,r,i,a){let o=[...t],s=o.length,c=i?Math.min(n*.86,r*.94/s):Math.min(r*.8,n*.92/s);o.forEach((t,o)=>{let l=(o-(s-1)/2)*c*(i?1:1.02);e.save(),e.translate(n/2+(i?0:l),r/2+(i?l:0)),i&&t===`ー`&&e.rotate(Math.PI/2),a(t,c),e.restore()})}function l1(e,t,n,r,i,a,o=!1){let s=[...t].some(e=>a1[e]);if(!i&&!s){e.font=`900 ${r*.74}px Barlow, 'Arial Narrow', sans-serif`,e.save(),e.translate(n/2,r*.53);let i=e.measureText(t).width;i>n*.92&&e.scale(n*.92/i,1),o?e.strokeText(t,0,0):e.fillText(t,0,0),e.restore()}else c1(e,t,n,r,i,(t,n)=>{if(t!==` `){if(a1[t]){let r=n*.86/100,i=e.lineWidth;e.scale(r,r),e.translate(-50,-50),e.lineWidth=o?i/r:a,e.stroke(new Path2D(a1[t]))}else e.font=`900 ${n*.92}px Barlow, sans-serif`,o?e.strokeText(t,0,n*.04):e.fillText(t,0,n*.04)}})}var u1={plate(e,t,n,{text:r,ink:i,paper:a,vertical:o}){e.fillStyle=a,e.fillRect(0,0,t,n);let s=Math.min(t,n)*.07;e.strokeStyle=e.fillStyle=i,e.lineWidth=Math.max(1.5,s*.42),e.strokeRect(s,s,t-2*s,n-2*s),e.translate(s,s),l1(e,r,t-2*s,n-2*s,o,9)},box(e,t,n,{text:r,ink:i,paper:a,vertical:o}){let s=o?e.createLinearGradient(0,0,t,0):e.createLinearGradient(0,0,0,n);for(let[e,t]of[[0,.62],[.22,1],[.78,1],[1,.62]])s.addColorStop(e,o1(a,t));e.fillStyle=s,e.fillRect(0,0,t,n);let c=Math.min(t,n)*.055;e.strokeStyle=e.fillStyle=i,e.lineWidth=Math.max(1.5,c*.5),e.strokeRect(c,c,t-2*c,n-2*c),e.translate(c,c),l1(e,r,t-2*c,n-2*c,o,13)},tube(e,t,n,{text:r,ink:i,paper:a,vertical:o}){e.fillStyle=o1(a,.16),e.fillRect(0,0,t,n);let s=Math.min(t,n),c=s*.08,l=Math.max(1.6,s*.03),u=()=>{e.beginPath(),e.roundRect(c,c,t-2*c,n-2*c,s*.1),e.stroke(),e.save(),e.translate(c,c),l1(e,r,t-2*c,n-2*c,o,0,!0),e.restore()};for(let[t,n]of[[9,s1(i,.07)],[5.5,s1(i,.13)],[3,s1(i,.4)],[1.35,i]])e.lineWidth=l*t,e.strokeStyle=n,u();e.lineWidth=l*.55,e.strokeStyle=`rgba(255,255,255,.75)`,u()},menu(e,t,n,{ink:r,paper:i,seed:a}){e.fillStyle=i,e.fillRect(0,0,t,n),e.fillStyle=r,e.fillRect(0,0,t,n*.16);let o=[`#c4472d`,`#d8912f`,`#6d8a3a`,`#8a4a2c`];for(let r=0;r<7;r++){let i=n*(.24+r*.105);e.fillStyle=`#2c2622`,e.fillRect(t*.08,i,t*(.3+.18*((r*7+a)%5)/5),n*.035),e.fillRect(t*.78,i,t*.14,n*.035),r%3==0&&(e.fillStyle=o[(r+a)%4],e.beginPath(),e.arc(t*.64,i+n*.02,n*.045,0,7),e.fill())}},poster(e,t,n,{ink:r,paper:i,seed:a}){e.fillStyle=i,e.fillRect(0,0,t,n),e.fillStyle=e.strokeStyle=r;let o=a%4;if(o===0){e.beginPath(),e.arc(t/2,n*.42,t*.32,0,7),e.fill(),e.fillStyle=i;for(let r=0;r<5;r++)e.fillRect(0,n*(.42+r*.055),t,n*(.008+r*.005))}else if(o===1)for(let[a,o]of[[.38,r],[.3,i],[.26,r],[.1,i],[.03,r]])e.fillStyle=o,e.beginPath(),e.arc(t*.5,n*.4,t*a,0,7),e.fill();else if(o===2)e.save(),e.translate(t*.12,n*.14),e.scale(t*.0076,t*.0076),e.lineWidth=8,e.stroke(new Path2D(a1[`♨`])),e.restore();else{for(let r=0;r<5;r++)e.fillRect(t*(.1+r*.17),n*(.6-.13*((r*3+a)%4)),t*.12,n*.5);e.beginPath(),e.arc(t*.74,n*.16,t*.09,0,7),e.fill()}e.fillStyle=r,e.fillRect(t*.12,n*.84,t*.76,n*.045),e.fillRect(t*.12,n*.91,t*.46,n*.025)},board(e,t,n,{text:r,ink:i,paper:a}){e.fillStyle=`#07090c`,e.fillRect(0,0,t,n);let o=r.split(`
`),s=n/(o.length+.3);e.textAlign=`left`,o.forEach((n,r)=>{let o=s*(r+.65),c=n.split(`|`);e.font=`700 ${s*.62}px Barlow, sans-serif`,e.fillStyle=r?i:a,e.fillText(c[0],t*.03,o,t*.18),e.fillText(c[1]??``,t*.24,o,t*.52),e.fillText(c[2]??``,t*.84,o,t*.13)}),e.fillStyle=`rgba(0,0,0,.42)`;for(let r=0;r<n;r+=4)e.fillRect(0,r,t,1.4)},clock(e,t,n,{ink:r,paper:i}){e.fillStyle=`#0d1116`,e.fillRect(0,0,t,n),e.translate(t/2,n/2),e.fillStyle=i,e.beginPath(),e.arc(0,0,t*.48,0,7),e.fill(),e.fillStyle=r;for(let n=0;n<12;n++)e.rotate(Math.PI/6),e.fillRect(-t*.014,-t*.44,t*.028,t*(n%3==2?.11:.06));e.save(),e.rotate(.21),e.fillRect(-t*.022,-t*.27,t*.044,t*.32),e.restore(),e.rotate(2.6),e.fillRect(-t*.015,-t*.39,t*.03,t*.46)}};function d1(e,t,n,r){e.save(),e.beginPath(),e.rect(0,0,t,n),e.clip(),e.lineCap=e.lineJoin=`round`,e.textAlign=`center`,e.textBaseline=`middle`,u1[r.kind](e,t,n,r),e.restore()}function H(e,t,n,r,i,a,o,s,c,l=0,u=!1,{kind:d=`plate`,power:f=1.35,seed:p=0,tilt:m=0}={}){e.signs??=[];let h=new j().makeRotationFromEuler(new re(m,l,0,`YXZ`)).setPosition(i,a,o);e.signs.push({text:t,ink:n,paper:r,w:s,h:c,kind:d,power:f,seed:p,vertical:c>s,animated:u,matrix:h.premultiply(e.frame.matrix)})}function f1(e,t,n){let r=0,i=0,a=0;for(let r of e){let e=Math.min(1,t*.5/(Math.max(r.panel.w,r.panel.h)*n));r.w=Math.max(16,Math.round(r.panel.w*n*e)),r.h=Math.max(16,Math.round(r.panel.h*n*e))}for(let n of[...e].sort((e,t)=>t.h-e.h))r+n.w+4>t&&(r=0,i+=a,a=0),Object.assign(n,{x:r+2,y:i+2}),r+=n.w+4,a=Math.max(a,n.h+4);return i+a}function p1(e){if(!e.signs)return;let t=new Map,n=[],r=[],i=[];for(let n of e.signs){let{kind:e,text:r,ink:i,paper:a,w:o,h:s,seed:c}=n;n.key=[e,r,i,a,c,(o/s).toFixed(1)].join(`/`);let l=t.get(n.key);(!l||l.panel.w<o)&&t.set(n.key,{panel:n})}let a=e.p.store?.light?1024:2048,o=e.p.store?.light?40:84,s=f1([...t.values()],a,o);for(;s>a;)s=f1([...t.values()],a,o*=.88);s=Math.max(4,Math.ceil(s/4)*4),[...t.values()].forEach((e,t)=>{e.phase=t});for(let{key:o,w:c,h:l,animated:u,matrix:d,power:f}of e.signs){let e=t.get(o);for(let[t,o]of[[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){let p=new E((t-.5)*c,(o-.5)*l,0).applyMatrix4(d);n.push(p.x,p.y,p.z),r.push((e.x+t*e.w)/a,1-(e.y+(1-o)*e.h)/s),i.push(u?e.phase+t+.22*o:-1,f)}}let c=new I;c.setAttribute(`position`,new M(n,3)),c.setAttribute(`uv`,new M(r,2)),c.setAttribute(`scan`,new M(i,2)),c.computeVertexNormals();let l;if(typeof document<`u`){let e=document.createElement(`canvas`);e.width=a,e.height=s;let n=e.getContext(`2d`);for(let{panel:e,x:r,y:i,w:a,h:o}of t.values())n.save(),n.translate(r,i),d1(n,a,o,e),n.restore();l=new sr(e),l.colorSpace=nn,l.anisotropy=8}let u=new me({map:l??null,roughness:.42});u.onBeforeCompile=e=>{e.vertexShader=`attribute vec2 scan; varying vec2 vScan;
`+e.vertexShader.replace(`#include <begin_vertex>`,`#include <begin_vertex>
 vScan = scan;`),e.fragmentShader=`varying vec2 vScan;
`+e.fragmentShader.replace(`#include <emissivemap_fragment>`,`
        float backlight = vScan.y * mix(1., .12, climate.w);
        if (vScan.x >= 0.) backlight *= .8 + 1.1 * smoothstep(.73, .94, fract(vScan.x * .43 - climate.z * .28));
        totalEmissiveRadiance += diffuseColor.rgb * backlight;
        diffuseColor.rgb *= .8;`)},u.addEventListener(`dispose`,()=>l?.dispose());let d=new R(c,u);d.name=`Signs`,c.attributes.normal||c.computeVertexNormals(),d.userData.ownsMat=d.userData.ownsGeo=!0,e.group.add(d)}var m1={flats:20,shop:21,tower:22,brickwork:23,streets:24,screen:25,lantern:26,gadget:27,cloth:28,carriage:29,plaza:30},h1=`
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
    vec2 slope = s.ray.xy / max(s.ray.z, .05);
    vec2 reach = (mix(inLo, inHi, step(0., slope)) - q) / (sign(slope) * max(abs(slope), vec2(1e-4)));
    float first = min(reach.x, reach.y);
    Wall hole = w;
    if (first < deep && away < .3) {
      bool flank = reach.x < reach.y;
      hole.bump = flank ? -sign(slope.x) * s.t : vec3(0., -sign(slope.y), 0.);
      hole.paint = w.paint * (flank ? .62 : slope.y > 0. ? .40 : .95);
      hole.cavity = .42;
    } else {
      vec2 p = away < .3 ? q + slope * deep : q;
      float glass = frame(p, paneLo, paneHi, s.px);
      float pitch = (paneHi.x - paneLo.x) / leaves;
      glass *= 1. - lines(p.x - paneLo.x + .025, pitch, .05, s.px.x) * step(1.5, leaves);
      vec3 metalwork = mix(vec3(.035, .038, .042), vec3(.30, .29, .27), step(.62, fract(s.seed * .37)));
      vec3 backing = deep > .6 ? w.paint * .72 : metalwork;
      hole.paint = mix(backing, vec3(.018, .022, .027), glass);
      hole.rough = mix(.5, .05, glass);
      hole.cavity = deep > .6 ? .55 : .8;
      hole.bump = normalize(s.n + (r.x - .5) * .03 * s.t + vec3(0., (k.y - .5) * .02, 0.));
      float on = step(r.y, litShare);
      vec3 lamp = roomLamp(k.y, r.z), inside = vec3(.42, .38, .32);
      #ifndef LEAN
      if (away < .5 && glass > 0.)
        inside = mix(roomBehind(p / grid, s.ray, vec3(r.x, k.z, r.z), grid, 3.6), inside, smoothstep(.15, .5, away));
      #endif
      // Closed curtains glow, blinds cut the view into lines.
      float side = abs(p.x - .5 * (paneLo.x + paneHi.x)) / max(.1, .5 * (paneHi.x - paneLo.x));
      float cover = k.z > .70 ? 1. : k.z > .40 ? step(1. - k.x * .75, side) : 0.;
      vec3 cloth = vec3(.46, .42, .36) * (.80 + .20 * sin(p.x * 34.) * (1. - smoothstep(.02, .10, s.px.x)));
      if (k.x > .62 && k.z > .55) cloth *= .62 + .5 * lines(p.y, .09, .05, s.px.y);
      inside = mix(inside, cloth, cover);
      float power = (.22 + 1.45 * k.x * k.x) * on * strength;
      hole.light = inside * glass * (lamp * power * (.35 + .65 * s.night) + (1. - s.night) * .07);
      // A lit room also lights its balcony.
      if (deep > .6) hole.light += w.paint * lamp * power * .20 * (1. - glass);
    }
    float mean = smoothstep(.45, 1.3, away);
    w.paint = mix(w.paint, hole.paint, open);
    w.light += hole.light * open;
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
    }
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
    float seat = floor(along / .62);
    vec3 g = dice(vec2(seat, s.seed + 9.));
    float x = along - (seat + .5) * .62, foot = size.y * .10;
    float person = max(smoothstep(.13, .10, length(vec2(x, y - foot - 1.55))), smoothstep(.22, .20, abs(x)) * step(y, foot + 1.38)) * step(.5, g.x);
    vec3 col = mix(vec3(.62, .66, .66), vec3(.9), smoothstep(size.y * .74, size.y * .80, y));
    col = mix(col, mix(vec3(.05), g * .3, .6), person * (1. - smoothstep(.05, .2, px.x)));
    w.light = pane * col * vec3(.92, .97, 1.) * (.30 + .85 * s.night);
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
`,g1=e=>`
  if (kind >= ${e.flats} && kind <= ${e.plaza}) {
    Wall wall = Wall(diffuseColor.rgb, vec3(0.), bump, rough, 0., cavity);
    vec2 extent = 2. * vec2(abs(face.x) > .5 ? vHalf.z : vHalf.x, vHalf.y), at = facade + .5 * extent;
    Side side = Side(toFace, face, vec3(dot(viewLocal, toFace), viewLocal.y, max(.03, -dot(viewLocal, face))),
      max(fwidth(facade), vec2(.002)), seed, 1. - climate.w, vTag.w);
    if (kind == ${e.streets}) streetPlan(wall, vSite, max(.02, length(fwidth(vSite.xz)) * .7), side.night);
    else if (kind == ${e.plaza}) { if (face.y > .5) plazaTop(wall, vLocal, vHalf, max(.01, length(fwidth(vLocal.xz)) * .7), side.night, side.style); }
    else if (kind == ${e.lantern}) {
      // Paper around a lamp: brightest where it faces the eye, with wire ribs.
      float towards = max(0., dot(-normalize(vAirRay), normalize(vFrame * vFace)));
      float up = vLocal.y / vHalf.y * .5, rib = .82 + .18 * cos(up * 44.);
      float cap = smoothstep(.40, .43, abs(vLocal.y) / (2. * vHalf.y));
      wall.light = mix(vColor.rgb * (.35 + 1.75 * towards * towards) * rib * (.45 + .75 * side.night), vec3(0.), cap);
      wall.paint = mix(vColor.rgb * .5, vec3(.03), cap);
      wall.rough = .7;
    }
    else if (kind == ${e.gadget}) gadgetBox(wall, side, at, extent, face, vLocal, vHalf);
    else if (kind == ${e.cloth}) clothSheet(wall, side, vLocal, vHalf, face);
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
  }`,_1={matte:0,concrete:1,metal:2,glass:3,windows:4,light:5,marquee:6,stone:7,container:8,office:9,alpine:10,lake:11,falls:12,tinted:13,planks:14,roof:15,brick:16,paving:17,lawn:18,earth:19,...m1,sand:31,neon:32};function e0(e,t,n=!1){let r=e.stack??=ap(e,t),i=`course-scenery-`+t+`/`+r.key+(n?`/sculpted`:``);if(e.materials.has(i))return e.materials.get(i);let a=new me({side:t===`coast`&&!n?2:0});a.defines={STANDARD:``,[`WORLD_`+t.toUpperCase()]:1},e.store?.light&&(a.defines.LEAN=1),n&&(a.defines.SCULPTED=1);let o=_1,s=e=>r.names.includes(e)?r.layer(e):r.layer(`concrete`),c={[o.matte]:s(`plaster`),[o.concrete]:s(`concrete`),[o.stone]:s(r.names.includes(`cliff`)?`cliff`:`granite`),[o.alpine]:s(`cliff`),[o.planks]:s(`planks`),[o.roof]:s(t===`coast`?`tiles`:`slate`),[o.brick]:s(r.names.includes(`brick`)?`brick`:`plaster`),[o.paving]:s(`paving`),[o.lawn]:s(`grass`),[o.earth]:s(`redearth`),[o.sand]:s(`sand`),[o.container]:s(`plaster`),[o.metal]:s(`plaster`),[o.windows]:s(`plaster`),[o.office]:s(`concrete`)};t===`neon`&&Object.assign(c,{[o.flats]:s(`plaster`),[o.tower]:s(`concrete`),[o.brickwork]:s(`brick`),[o.streets]:s(`asphalt`)});let l=Array.from({length:33},(e,t)=>c[t]??s(`plaster`));return a.customProgramCacheKey=()=>i,a.onBeforeCompile=n=>{Object.assign(n.uniforms,r.uniforms,{grain:{value:ao(e)},skinOf:{value:l}}),n.vertexShader=n.vertexShader.replace(`#include <common>`,`#include <common>
        #ifdef SCULPTED
          attribute vec4 paint;
        #else
          attribute vec4 surface;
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
        #else
          vTag = ivec4(surface);
          mat4 siteMatrix = modelMatrix * instanceMatrix;
        #endif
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
        ${sp(r.count)}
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
        ${t===`neon`?h1:``}`).replace(`#include <map_fragment>`,`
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
            Skin wide = skinAt(id, vSite, dFdx(vSite), dFdy(vSite), normalize(vFrame * face), .045, 1.2);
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
        ${t===`neon`?g1(o):``}
        // Standing water on flat tops, a darker film on walls.
        float upwards = max(0., (vFrame * bump).y), film = climate.x * (.35 + .65 * upwards);
        if (textured) {
          diffuseColor.rgb *= 1. - .34 * film * (1. - metal);
          rough = mix(rough, .16 + .25 * blot.r, film * .75);
        }`).replace(`#include <roughnessmap_fragment>`,`float roughnessFactor = rough;`).replace(`#include <metalnessmap_fragment>`,`float metalnessFactor = metal;`).replace(`#include <normal_fragment_maps>`,`
        normal = normalize((viewMatrix * vec4(vFrame * bump, 0.)).xyz);
        #define SKY_OCCLUSION cavity`).replace(`#include <emissivemap_fragment>`,`totalEmissiveRadiance += light;`)},e.materials.set(i,a),a}function t0({mesh:e,surface:t},n,r){e.setMatrixAt(r,n.matrix),e.setColorAt(r,n.color),t.setXYZW(r,n.surface,n.roomSeed,+(n.shape===`box`),n.style),n.actor&&(n.index=r)}function n0(e,t){let{mesh:n}=e,r=t=>{e.drawn=n.count,n.count=Math.min(n.count,t)},i=()=>{n.count=e.drawn};n.onBeforeShadow=(n,i,a,o)=>r(t?0:o.right<50?e.near??1/0:e.wide??1/0),n.onBeforeRender=()=>r(B.present[0]?1/0:e.wet??1/0),n.onAfterShadow=n.onAfterRender=i}var r0=class extends go{constructor(e,t,r){super(),this.p=e,this.random=ho(r),this.roads=t.map(n),this.group=new F,this.buckets=new Map,this.skins=new Map,this.actors=[],this.effects=[],this.lastEye=new E(1/0,1/0,1/0),this.transform=new j,this.maxRange=1/0,this.quiet=new Set,this.style=0,this.grade=[0,1/0]}clear(e,t,n,r=n){let i=n/2+1,a=r/2+1;return!this.roads.some(n=>e+i>n.minX&&e-i<n.maxX&&t+a>n.minZ&&t-a<n.maxZ)}box(e,t,n,r,i,a,o,s,c=0){this.shape(`box`,e,t,n,r,i,a,o,c,0,0,s)}plant(e,t,n,r,i,{variants:a=1,warm:o=0}={}){this.flora??=new am(this.p),this.flora.plant(e,t,n,r,i,{variant:Math.floor(this.random()*a),yaw:this.random()*6.28,shade:.78+.4*this.random(),warm:o*this.random()})}lamp(e,t,n,r,i,a=0){let o=this.item.position.set(t,n,r).applyMatrix4(this.frame.matrix),s=new L(e);this.p.lamps.push([o.x,o.y,o.z,s.r*i,s.g*i,s.b*i,a])}skin(e,t,{shadow:n=!0}={}){for(let r of e)this.skins.set(r,{material:t,shadow:n})}detail(e,t=235){let n=this.maxRange;this.maxRange=Math.min(t,n),e(),this.maxRange=n}graded(e,t,n){let r=this.grade;this.grade=[0,e],t(),this.grade=[e,1/0],n(),this.grade=r}moving(e,t){let n={pose:e,origin:this.frame.matrix.clone(),node:new gt};this.actors.push(n),this.actor=n,t(),this.actor=null}stamp(e,t,n){this.buckets.has(e)||this.buckets.set(e,{main:[],details:[],moving:[]});let r=this.buckets.get(e);this.item.updateMatrix();let i=new j().multiplyMatrices(this.frame.matrix,this.item.matrix),a=n===!0?_1.light:_1[n]??_1.matte,o=i.elements,s=Math.floor(.73*o[12]+.37*o[14])&255,c={shape:e,matrix:i,color:new L(t),surface:a,roomSeed:s,style:this.style,half:.5*this.item.scale.length(),small:this.maxRange<1/0,rangeSq:this.maxRange**2,grade:this.grade};this.actor||a!==_1.light&&a!==_1.marquee||_a(this.p.lamps,i,t),this.actor&&(c.actor=this.actor,c.offset=this.item.matrix.clone()),(this.maxRange<1/0||this.grade[0]||this.grade[1]<1/0?r.details:r.main).push(c)}build(e){let t=e0(this.p,e);for(let[n,r]of this.buckets){if(r.forms)continue;let i=r.main.length+r.details.length,a=this.p.geometry(n).clone();this.p.follow(n,a);let o=new pe(new Uint8Array(i*4),4);a.setAttribute(`surface`,o);let s=this.skins.get(n),c=new A(a,s?.material??t,i);s&&(c.userData.ownsMat=!0,c.userData.keepsShadow=!s.shadow,c.receiveShadow=!0),c.renderOrder=1,c.name=n,c.userData.ownsGeo=!0,r.mesh=c,r.sort=n===`box`,r.surface=o,e===`neon`&&n0(r,this.quiet.has(n)),this.group.add(c);for(let[e,t]of[...r.main,...r.details].entries())t0(r,t,e),t.actor&&(c.frustumCulled=!1,e<r.main.length&&r.moving.push(t));r.permanent=r.moving.length,(r.details.length||r.moving.length||r.sort)&&c.instanceMatrix.setUsage(et),c.frustumCulled&&c.computeBoundingSphere()}return this.flora&&this.group.add(this.flora.build()),this.group}update(e,t,n){this.flora?.update(e);let r=t===`high`?235:t===`medium`?135:67,i=this.range!==r||this.lastEye.distanceToSquared(e)>=36;if(i){this.range=r,this.lastEye.copy(e);for(let n of this.effects)n(e,t)}for(let{pose:e,origin:t,node:r}of this.actors)e(r,n),r.updateMatrix(),r.matrix.premultiply(t);for(let t of this.buckets.values()){if(t.forms){this.updateForms(t,e,r,i);continue}let{main:n,details:a,mesh:o,surface:s,moving:c,permanent:l,sort:u}=t;if(i&&(a.length||u)){c.length=l;let i=n.slice();for(let t of a){let n=t.matrix.elements,a=(e.x-n[12])**2+(e.z-n[14])**2,[o,s]=t.grade,l=(r/235)**2;a<o*o*l||a>=s*s*l||t.rangeSq<1/0&&a>Math.min(r**2,t.rangeSq)||(i.push(t),t.actor&&c.push(t))}if(u){t.near=t.wide=t.wet=0;for(let n of i){let r=n.matrix.elements;n.distance=n.actor?0:Math.hypot(e.x-r[12],e.z-r[14])-n.half+(n.small?45:0),n.distance<80&&t.near++,n.distance<110&&t.wet++,n.distance<150&&t.wide++}i.sort((e,t)=>e.distance-t.distance)}for(let e=u?0:n.length;e<i.length;e++)t0(t,i[e],e);o.count=i.length,o.visible=i.length>0,s.needsUpdate=o.instanceColor.needsUpdate=o.instanceMatrix.needsUpdate=!0}for(let e of c)this.transform.multiplyMatrices(e.actor.node.matrix,e.offset),o.setMatrixAt(e.index,this.transform);c.length&&(o.instanceMatrix.needsUpdate=!0)}}},i0=/^(boulder|crag)\d$/,a0={boulder:[240,1300],crag:[1200,6700]},o0=class extends I{constructor(e){super(),this.arrived=e}setIndex(e){return super.setIndex(e),this.arrived?.(this),this}};function s0(e){let{position:t,normal:n}=e.attributes,r=new I,i=new Uint8Array(t.count*4),a=new Float32Array(t.count*3);for(let e=0;e<t.count;e++)i.set([255,255,255,_1.stone+128],e*4),a.set([n.getX(e),n.getY(e),n.getZ(e)],e*3);return r.setAttribute(`position`,t),r.setAttribute(`normal`,new P(a,3)),r.setAttribute(`paint`,new P(i,4,!0)),r.setIndex(e.index??[...Array(t.count).keys()]),r}var c0=class extends r0{levels(e,t,n){this.detail(t,e),this.beyond=!0,this.detail(n,e),this.beyond=!1}stamp(e,t,n){super.stamp(e,t,n),this.beyond&&(this.buckets.get(e).details.at(-1).beyond=!0)}build(e){let t=[...this.buckets].filter(([e])=>i0.test(e)||this.p.geometry(e).attributes.paint),n=0,r=0,i=0,a=t.map(([e,{main:t,details:a}])=>{let o=this.p.geometry(e),s=i0.test(e),c=s?s0(o):o,[l,u]=s?a0[e.slice(0,-1)]:[c.attributes.position.count,c.index.count];return n+=l,r+=u,i+=t.length+a.length,{geometry:c,rock:s,wide:l,long:u}});if(i){let o=this.forms=new lt(i,n,r,e0(this.p,e,!0));o.name=`Forms`,o.renderOrder=1,o.frustumCulled=!1;for(let[e,[n,r]]of t.entries()){let{geometry:t,rock:i,wide:s,long:c}=a[e],l=o.addGeometry(t,s,c),u=[...r.main,...r.details];for(let e of u)e.index=o.addInstance(l),o.setMatrixAt(e.index,e.matrix),o.setColorAt(e.index,e.color);Object.assign(r,{forms:o,mesh:{geometry:t,count:u.length},moving:u.filter(e=>e.actor)}),i&&this.p.follow(n,new o0(e=>o.geometry.index&&o.setGeometryAt(l,s0(e))))}this.group.add(o)}return super.build(e)}update(e,t,n){if(super.update(e,t,n),this.forms){this.forms.count=0;for(let{forms:e,mesh:t}of this.buckets.values())e&&(e.count+=t.count)}}updateForms({main:e,details:t,mesh:n,moving:r,forms:i},a,o,s){if(s){n.count=e.length;for(let e of t){let t=e.matrix.elements,r=(a.x-t[12])**2+(a.z-t[14])**2<=Math.min(o**2,e.rangeSq)!=!!e.beyond;i.setVisibleAt(e.index,r),n.count+=+r}}for(let{index:e,actor:t,offset:n}of r)i.setMatrixAt(e,this.transform.multiplyMatrices(t.node.matrix,n))}},U=-11;function l0(e){if(e.geometries.has(`hull`))return;let t=[],n=[],r=[[-.44,-.5],[-.5,-.38],[-.5,.19],[-.38,.33],[-.18,.45],[0,.5],[.18,.45],[.38,.33],[.5,.19],[.5,-.38],[.44,-.5]],i=r.length;for(let[e,n,i]of[[-.55,.64,.87],[0,.86,.94],[.5,1,1]])for(let[a,o]of r)t.push(a*n,e+(e===.5?Math.max(0,o)**2*.8:0),o*i);for(let e=0;e<i;e++){for(let t of[0,i]){let r=t+e,a=t+(e+1)%i;n.push(r,a,a+i,r,a+i,r+i)}e>0&&e<i-1&&n.push(2*i,2*i+e,2*i+e+1)}let a=new I;a.setAttribute(`position`,new M(t,3)),a.setIndex(n),a.computeVertexNormals(),e.geometries.set(`hull`,a)}function u0(e,t,n,r=1){e.moving((e,n)=>{let i=n*1.32+t;e.position.y=Math.sin(i)*.14*r,e.rotation.x=Math.cos(i*.83)*.021*r,e.rotation.z=Math.sin(i*.71)*.038*r},n)}var d0=128,f0=class{constructor(e=!1){this.lean=e,this.corners=[],this.pose=new j,this.skin(`#ffffff`)}skin(e,t=`matte`,n=!1){let r=new L(e).getHex();return this.paint=[r>>16&255,r>>8&255,r&255,_1[t]+(n?d0:0)],this}at([e,t,n],[r,i,a]=[0,0,0],o,s=1){let c=this.pose.clone(),l=new gt;return l.position.set(e,t,n),l.rotation.set(i??0,r??0,a??0,`YXZ`),Array.isArray(s)?l.scale.set(...s):l.scale.setScalar(s),l.updateMatrix(),this.pose.multiply(l.matrix),o(),this.pose=c,this}both(e){return e(1),this.at([0,0,0],void 0,()=>e(-1),[-1,1,1]),this}tri(e,t,n,r=.8){let i=[e,t,n].map(e=>new E(...e).applyMatrix4(this.pose));this.pose.determinant()<0&&i.reverse();let a=i[1].clone().sub(i[0]).cross(i[2].clone().sub(i[0]));if(!(a.lengthSq()<1e-12))for(let e of i)this.corners.push({at:e,n:a,crease:r,paint:this.paint})}face(e,t){for(let n=2;n<e.length;n++)this.tri(e[0],e[n-1],e[n],t);return this}skinOver(e,{closed:t=!0,caps:n=!0,crease:r=.6}={}){for(let n=1;n<e.length;n++){let i=e[n-1],a=e[n],o=i.length;for(let e=0;e<(t?o:o-1);e++){let t=(e+1)%o;this.tri(i[e],a[t],i[t],r),this.tri(i[e],a[e],a[t],r)}}return t&&n&&(this.face(e[0],r),this.face([...e.at(-1)].reverse(),r)),this}box(e,t,n,r,i,a,o=0){let s=t=>{let i=r/2-t,o=a/2-t;return[[e-i,n-o],[e-i,n+o],[e+i,n+o],[e+i,n-o]]};if(!o)return this.prism(s(0),t-i/2,t+i/2);let c=Math.min(o,r/3,i/3,a/3),l=r/2,u=a/2,d=[[-l,-u+c],[-l,u-c],[-l+c,u],[l-c,u],[l,u-c],[l,-u+c],[l-c,-u],[-l+c,-u]];return this.prism(d.map(([t,r])=>[e+t,n+r]),t-i/2,t+i/2,{bevel:c})}prism(e,t,n,{bevel:r=0,crease:i=.6}={}){ft.area(e.map(([e,t])=>({x:e,y:t})))<0&&(e=[...e].reverse());let a=(t,n)=>{if(!n)return e.map(([e,n])=>[e,t,n]);let r=e.length;return e.map(([i,a],o)=>{let[s,c]=e[(o+r-1)%r],[l,u]=e[(o+1)%r],d=new un(i-s,a-c).normalize(),f=new un(l-i,u-a).normalize(),p=new un(-d.y-f.y,d.x+f.x),m=n/Math.max(.35,p.length()/2);return p.normalize(),[i+p.x*m,t,a+p.y*m]})},o=r?[a(t,0),a(n-r,0),a(n,r)]:[a(t,0),a(n,0)];return this.skinOver(o,{crease:i})}lathe(e,t,n,r,i=16,{from:a=0,turn:o=2*Math.PI,crease:s=.5}={}){this.lean&&(i=Math.max(6,Math.ceil(i*.6)));let c=o>6.28,l=c?i:i+1,u=r.map(([r,s])=>Array.from({length:l},(c,l)=>{let u=a+o*l/i;return[e+r*Math.sin(u),t+s,n+r*Math.cos(u)]}));return this.skinOver(u.map(e=>e.reverse()),{closed:c,crease:s})}tube(e,t,n=6,{crease:r=.3}={}){this.lean&&(n=Math.max(4,n-2));let i=e.map(e=>new E(...e)),a=Array.isArray(t)?t:e.map(()=>t),o=new E,s=new E,c=new E,l=null,u=i.map((e,t)=>(c.subVectors(i[Math.min(t+1,i.length-1)],i[Math.max(t-1,0)]).normalize(),l??=Math.abs(c.y)>.9?new E(1,0,0):new E(0,1,0),o.crossVectors(l,c).normalize(),s.crossVectors(c,o).normalize(),l=s.clone(),Array.from({length:n},(r,i)=>{let c=-(i+.5)/n*2*Math.PI;return e.clone().addScaledVector(o,Math.cos(c)*a[t]).addScaledVector(s,Math.sin(c)*a[t]).toArray()})));return this.skinOver(u,{crease:r})}bar(e,t,n,r=n){let i=new E(...e),a=new E(...t).sub(i),o=a.length();if(o<1e-4)return this;a.divideScalar(o);let s=Math.abs(a.y)>.95?new E(0,0,1):new E(0,1,0),c=new E().crossVectors(s,a).normalize(),l=new E().crossVectors(a,c),u=e=>[[-1,-1],[-1,1],[1,1],[1,-1]].map(([t,o])=>i.clone().addScaledVector(a,e).addScaledVector(c,t*n/2).addScaledVector(l,o*r/2).toArray());return this.skinOver([u(0),u(o)],{crease:.99})}sheet(e,t){return this.skinOver([e,t],{closed:!1}),this.skinOver([t,e],{closed:!1})}lattice(e,t,n,r,i,a){let o=(e,t,n)=>e.map((e,r)=>e+(t[r]-e)*n);for(let s=0;s<i;s++){let c=s/i,l=(s+1)/i;s%2?this.bar(o(n,r,c),o(e,t,l),a):this.bar(o(e,t,c),o(n,r,l),a)}return this}build(){let e=new Map,t=e=>Math.round(e.x*500)+`/`+Math.round(e.y*500)+`/`+Math.round(e.z*500);for(let n of this.corners){let r=n.key=t(n.at);e.has(r)||e.set(r,[]),e.get(r).push(n)}let n=[],r=[],i=[],a=[],o=new Map,s=new E,c=new E;for(let t of this.corners){c.copy(t.n).normalize(),s.set(0,0,0);for(let n of e.get(t.key))n.n.dot(c)>t.crease*n.n.length()&&s.add(n.n);s.normalize();let l=t.key+`/`+Math.round(s.x*60)+`/`+Math.round(s.y*60)+`/`+Math.round(s.z*60)+`/`+t.paint;o.has(l)||(o.set(l,n.length/3),n.push(t.at.x,t.at.y,t.at.z),r.push(s.x,s.y,s.z),i.push(...t.paint)),a.push(o.get(l))}let l=new I;return l.setAttribute(`position`,new M(n,3)),l.setAttribute(`normal`,new M(r,3)),l.setAttribute(`paint`,new tt(i,4,!0)),l.setIndex(a),this.corners.length=0,l}};function p0(e,t,n){if(e.p.geometries.has(t))return;let r=new f0(!!e.p.store?.light);n(r),e.p.geometries.set(t,r.build())}var m0=(e,t,n,r,i=0,a=0)=>Array.from({length:r+1},(o,s)=>{let c=t+(n-t)*s/r;return[i+e*Math.cos(c),a+e*Math.sin(c)]});function h0(e,t,n,r=6,i=0,a=0){let o=Array.isArray(n)?n:[n,n,n,n],s=e/2,c=t/2,l=[];for(let[e,[t,n]]of[[-1,-1],[1,-1],[1,1],[-1,1]].entries()){let u=i+t*(s-o[e]),d=a+n*(c-o[e]),f=Math.PI+e*Math.PI/2;o[e]<.01?l.push([u,d]):l.push(...m0(o[e],f,f+Math.PI/2,r,u,d))}return l}var W=`#f6f0e2`,G=`#2b4a57`,g0=`#8d8577`,_0=`#aab1b3`,ev=`#8a5a3b`,tv=(e,t,n,r,i,a,o=0,s=0,c=5)=>e.prism(h0(t,n,r,c,o,s),i,i+a);function nv(e,t,n,r,i,a,o=0){for(let s=o;s<a;s++){let a=s*3,o=i>0?0:-Math.PI/2,c={from:o,turn:Math.PI/2,crease:.7};e.skin(`#ffffff`,`matte`,!0),e.lathe(t,a,n,[[r,0],[r,.92]],6,c),e.lathe(t,a,n,[[r,2.32],[r,3]],6,c),e.skin(W).lathe(t,a,n,[[r,.92],[r+.07,.92],[r+.07,1],[r-.14,1]],6,c),e.skin(G,`glass`).lathe(t,a,n,[[r-.14,1],[r-.14,2.32]],6,c),e.skin(W).lathe(t,a,n,[[r-.14,2.32],[r,2.32]],6,c);for(let i=1;i<4;i++){let s=o+i*Math.PI/8,c=Math.sin(s)*(r-.1),l=Math.cos(s)*(r-.1);e.bar([t+c,a+1,n+l],[t+c,a+2.32,n+l],.07)}}}function rv(e,t,n,r){e.skin(g0,`concrete`).box(0,r+.02,0,t-.5,.06,n-.5),e.skin(`#ffffff`,`matte`,!0).box(-t*.2,r+1.35,-n*.2,4.4,2.7,3.6),e.skin(W).box(-t*.2,r+2.76,-n*.2,4.8,.14,4),e.skin(_0,`metal`);for(let[i,a]of[[.12,-.28],[.22,-.28],[.32,-.12]])e.box(i*t,r+.62,a*n,1.5,1.1,1.1,.06);e.skin(_0,`planks`).lathe(t*.36,r,-n*.3,[[1.1,1],[1.1,3],[.05,3.7]],10),e.skin(g0,`metal`);for(let i of[.8,2.4,3.9,5.5])e.bar([t*.36+Math.sin(i)*.8,r,-n*.3+Math.cos(i)*.8],[t*.36+Math.sin(i)*.8,r+1,-n*.3+Math.cos(i)*.8],.12)}function iv(e,t,n,r){let i=r*3,a=-n/2;e.skin(W).box(t*.08,i/2+.6,a-.5,3.4,i+1.2,1.2,.06),e.skin(G,`glass`);for(let n=1.6;n<i;n+=1.5)for(let r of[-.8,0,.8])e.box(t*.08+r,n,a-1.1,.5,.9,.08);for(let n of[-t*.3,t*.34]){e.skin(`#ffffff`,`matte`,!0).box(n,i/2,a-.16,.5,i,.5).box(n+4.4*Math.sign(-n),i/2,a-.16,.5,i,.5);for(let t=1;t<r;t++)e.skin(W).box(n+2.2*Math.sign(-n),t*3,a-.75,4.4,.18,1.6),e.skin(`#7fa9ab`,`tinted`).box(n+2.2*Math.sign(-n),t*3+.6,a-1.5,4.4,.9,.06)}e.skin(W).box(0,3.1,a-1.1,t*.94,.22,2.4);for(let n=-t*.45;n<=t*.46;n+=t*.18)e.box(n,1.5,a-2.1,.3,3,.3)}function av(e,t,n,r,i){e.skin(`#d8c9ac`,`paving`).prism(h0(t,n,[.2,.2,1.6,1.6],4,0,r+n/2),-.6,.42,{bevel:.05}),e.skin(W),tv(e,t-.8,n-.3,[.2,.2,1.5,1.5],3.12,.26,0,r+n/2-.1),e.skin(i,`neon`).tube([[-t/2+1.2,3.25,r+n-.19],[t/2-1.2,3.25,r+n-.19]],.05,4),e.skin(W);for(let i=-t/2+1.7;i<=t/2-1.6;i+=(t-3.4)/5)e.lathe(i,.42,r+n-1,[[.26,0],[.2,.25],[.18,2.4],[.3,2.7]],8)}function ov(e,t){let n=22.55,r=2.9;e.skin(`#ffffff`,`windows`,!0).prism([[-11.275,-7],[n/2,-7],[n/2,4.1],[n/2-r,7],[-8.375,7],[-11.275,4.1]],0,12);for(let t of[-1,1])nv(e,t*(n/2-r),4.1,2.92,t,4,1);for(let i=1;i<4;i++)e.skin(W),tv(e,23.55,13,[.3,.3,3.3,3.3],i*3+2.44,.13,0,1),i%2&&e.skin(t,`neon`).tube([[-8.375,i*3+2.62,7.44],[-2.7,i*3+2.62,7.44]],.045,4).tube([[2.7,i*3+2.62,7.44],[n/2-r,i*3+2.62,7.44]],.045,4);e.skin(`#ffffff`,`matte`,!0),tv(e,22.650000000000002,14.1,[.1,.1,r,r],12,.85),e.skin(W),tv(e,22.95,14.4,[.1,.1,r,r],12.85,.14),e.skin(`#ffffff`,`matte`,!0).box(0,12.9,6,11,1.9,2.2,.1).box(0,13.5,6.1,7,3.2,2.2,.1),e.skin(W).box(0,13.92,6,11.2,.16,2.4).box(0,15.18,6.1,7.2,.16,2.4),e.skin(W).box(0,8.5,7.05,4.9,10.8,.5,.08),e.skin(`#ffffff`,`matte`,!0);for(let t of[-1.5,0,1.5])e.box(t,9.2+(t?0:.8),7.3,.62,12+(t?.2:1.8),1.2,.07);e.skin(G,`glass`);for(let t of[-.75,.75])e.box(t,8.3,7.16,.82,9.8,.5);e.skin(t,`neon`);for(let t of[-1.5,0,1.5])e.box(t,9.4+(t?0:.8),7.92,.1,10.6,.06);av(e,21.150000000000002,4.4,6.9,t),iv(e,n,14,4),rv(e,n,11,12)}function sv(e,t){let n=26.65,r=5.2,i=-8.125;e.skin(`#ffffff`,`windows`,!0).prism([[-13.325,-7],[n/2,-7],[n/2,4],[n/2-3,6.8],[-13.325,6.8]],0,18);for(let t=1;t<=6;t++){let n=h0(21.45+1.4,13.6,[.2,.2,4.4,.3],9,3.3,1.75),r=t*3-.22;if(e.skin(W).prism(n,r,r+.22),t===6)continue;let i=n.slice(1,-1).filter(([,e])=>e>-4),a=(e,t=0)=>i.map(([n,r])=>[n+t,e,r+t*.6]);e.skin(`#ffffff`,`matte`,!0).sheet(a(r+.22,-.05),a(r+.84,-.05)),e.skin(W).tube(a(r+.87,-.05),.06,4).tube(a(r+1.18,-.05),.035,4)}e.skin(`#ffffff`,`matte`,!0).box(i-r/2,10.9,4.8,r,21.8,7,.12),e.skin(W).box(i-r/2,21.86,4.8,5.7,.2,7.5,.05).box(i-r/2,21.1,4.8,5.44,.14,7.24);for(let t=1;t<7;t++)e.at([i-r/2-1.1,t*3+.9,8.32],[0,Math.PI/2,0],()=>{e.skin(W).lathe(0,0,0,[[.92,-.1],[.92,.1],[.7,.1],[.66,0]],14),e.skin(G,`glass`).lathe(0,0,0,[[.7,-.1],[.7,.02],[0,.02]],14)});e.skin(G,`glass`).box(-9.375,11.2,8.2,1.1,17.4,.3),e.skin(W);for(let t=3;t<19;t+=1.1)e.box(-9.375,t,8.32,1.2,.09,.16);e.skin(t,`neon`).box(-8.245,11.6,8.42,.1,19.2,.1),e.skin(`#ffffff`,`matte`,!0),tv(e,26.45,13.4,[.2,.2,3,.2],18,.7),e.skin(W),tv(e,n,13.6,[.2,.2,3,.2],18.7,.12),e.skin(G,`glass`).box(.875,1.45,6.9,17.5,2.5,.3),e.skin(W);for(let t=-7.325;t<n/2-2.4;t+=2.9)e.box(t,1.5,7.02,.22,3,.36);for(let t=0;t<18;t++){let n=-7.725+t*.98;e.skin(t%2?W:`#cf5a48`).sheet([[n,2.62,7.1],[n+.98,2.62,7.1]],[[n,1.98,10.2],[n+.98,1.98,10.2]]).sheet([[n,1.98,10.2],[n+.98,1.98,10.2]],[[n,1.68,10.2],[n+.98,1.68,10.2]])}e.skin(`#d8c9ac`,`paving`).box(0,-.25,9,n,.8,5.4,.05),iv(e,n,14,6),rv(e,22.65,12,18)}function cv(e,t){t===0?(e.skin(`#ffffff`,`office`,!0).prism(h0(22,17,4,3),0,72),e.skin(W,`concrete`).box(-11.2,40,0,1.8,82,10).box(0,73.4,0,16,3,12),e.skin(G,`glass`).box(0,77,0,11,5,8)):(e.skin(`#ffffff`,`windows`,!0).box(0,24,0,26,48,18).box(0,58,0,19,24,14).box(0,76,0,11,15,10),e.skin(W).box(0,48.4,0,27,1,19).box(0,70.4,0,20,1,15).box(0,84,0,12,1,11),e.skin(_0,`metal`).tube([[0,84,0],[0,99,0]],[.7,.1],5))}function lv(e,t){let n=13.65,r=n/2,i=5.775,a=t?6:12;e.skin(`#e4d6ba`,`paving`).box(0,-.16,0,n,.32,5.9),e.skin(W,`concrete`).box(0,-.5,0,n,.4,6.3,.06),e.skin(`#d9c8a6`,`concrete`);let o=Array.from({length:a+1},(e,t)=>{let n=Math.PI-t*Math.PI/a;return[Math.cos(n)*i,-7.2+Math.sin(n)*i]});for(let t of[2.7,-2.7]){let n=o.map(([e,n])=>[e,n,t]),r=o.map(([e])=>[e,-.7,t]);e.skinOver(t>0?[n,r]:[r,n],{closed:!1});for(let n of[-1,1])e.box(n*6.305,-10.35,t*.94,1.06,19.3,.34)}e.skinOver([o.map(([e,t])=>[e,t,-2.7]),o.map(([e,t])=>[e,t,2.7])],{closed:!1});for(let t of[-1,1])e.box(t*6.305,-10.35,0,1.06,19.3,5.2);e.skin(W,`concrete`);for(let t of[-1,1])e.box(t*r,-7.300000000000001,0,.9,.34,5.9,.06).box(t*r,-10.6,0,1.2,2.2,6.3,.1);e.skin(W);for(let n=0;n<9;n++)t?e.box(-6.075+n*1.52,.43,2.72,.2,.86,.2):e.lathe(-6.075+n*1.52,0,2.72,[[.15,0],[.08,.14],[.13,.42],[.06,.74],[.12,.86]],6);e.box(0,.93,2.72,n,.14,.34,.03).box(-6.825,.55,2.72,.46,1.1,.46,.04),e.skin(W,`concrete`).lathe(0,0,0,[[1.35,0],[1.6,.55],[1.6,.7],[1.32,.7],[1.32,.52],[0,.52]],t?7:16)}function uv(e,t,n,r,i,a){let o=r*3;e.skin(`#ffffff`,`windows`,!0).box(0,o/2,0,t,o,n),e.skin(W);for(let o=1;o<=r;o+=i)e.box(0,o*3-.1,.6,t+a,.24,n+a);e.skin(`#ffffff`,`matte`,!0).box(0,o+1.1,1,t*.4,2.6,n*.5),e.skin(W).box(t*.08,o/2+.6,-n/2-.6,3.4,o+1.2,1.2).box(0,3.1,-n/2-1.1,t*.94,.3,2.4),e.skin(G,`glass`).box(t*.08,o/2,-n/2-1.2,2,o-2,.1);for(let r of[-1,1])e.skin(`#ffffff`,`matte`,!0).box(r*t*.3,o/2,-n/2-.4,.5,o,.9).box(r*t*.3-4.4*r,o/2,-n/2-.4,.5,o,.9)}var dv={lido:e=>ov(e,`#ff5fa8`),marlin:e=>sv(e,`#46d6ff`),breaker:function(e){let t=24.6;e.skin(`#f4efe4`,`windows`).box(0,18,-.6,t,36,13.8);for(let t of[-1,1]){e.skin(`#ffffff`,`windows`,!0).box(t*12.4,18,-1,1.6,36,12),e.skin(`#ffffff`,`matte`,!0).box(t*12.4,37,-1,1.7,2,12.1,.1).box(t*12.5,19,5.1,1.8,38,.7,.08).box(t*12.5,19,-7.1,1.8,38,.7,.08),e.skin(W).box(t*12.8,19.2,-1,1.5,38.4,2.6,.08),e.skin(G,`glass`);for(let n=1;n<12;n++)e.box(t*13.56,n*3+1.4,-1,.06,1.7,1.5)}for(let t=1;t<=12;t++){let n=t*3-.2,r=Array.from({length:13},(e,n)=>{let r=n/12*2-1;return[r*13.200000000000001,8.2+1.15*Math.sin(r*4.2+t*.52)*(1-r**6)]});e.skin(W).prism([[-12.3-.9,-6.5],[13.200000000000001,-6.5],...[...r].reverse()],n,n+.2),t!==12&&(e.skin(`#7fa9ab`,`tinted`).sheet(r.map(([e,t])=>[e,n+.2,t-.08]),r.map(([e,t])=>[e,n+1.18,t-.08])),e.skin(W).tube(r.map(([e,t])=>[e,n+1.2,t-.08]),.045,4))}iv(e,t,15,12),e.skin(W).box(0,38.6,-1,t*.62,3.4,7.5,.1).box(0,40.5,-.4,t*.7,.3,9.9,.08),e.skin(G,`glass`).box(0,38.4,-.8,t*.56,2.4,15*.52),e.skin(`#d8c9ac`,`paving`).box(0,-.4,1.4,29.6,1.1,21,.05),e.skin(G,`glass`).box(0,1.3,.1,24,2.7,14.2)},villa:function(e){let t=(t,n,r,i,a,o)=>{let s=r/2+.7,c=i/2+.7,l=Math.max(.1,s-c);e.skin(`#b9654a`,`roof`),e.face([[t-s,a,n+c],[t+s,a,n+c],[t+l,a+o,n],[t-l,a+o,n]]),e.face([[t+s,a,n-c],[t-s,a,n-c],[t-l,a+o,n],[t+l,a+o,n]]),e.face([[t+s,a,n+c],[t+s,a,n-c],[t+l,a+o,n]]),e.face([[t-s,a,n-c],[t-s,a,n+c],[t-l,a+o,n]]),e.skin(W).box(t,a-.1,n,2*s-.2,.22,2*c-.2)};e.skin(`#ffffff`,`windows`,!0).box(0,3,-1,16.4,6,9),t(0,-1,16.4,9,6.1,2.6),e.skin(`#ffffff`,`matte`,!0).box(5.2,4.6,1.2,4.6,9.2,5,.08),t(5.2,1.2,4.6,5,9.3,1.5);for(let t of[4.1,5.2,6.3])e.skin(G,`glass`).box(t,7.7,3.72,.62,1.5,.1),e.skin(W).box(t,6.86,3.8,.84,.12,.3);let n=2.7,r=5.6;for(let t=0;t<4;t++){let i=-6.65+t*n,a=n/2-.28,o=[[],[]];for(let e=0;e<=8;e++){let t=Math.PI-e*Math.PI/8;o[0].push([i+Math.cos(t)*a,1.9+Math.sin(t)*a,r]),o[1].push([i+(e-4)/4*n/2,3.5,r])}e.skin(`#ffffff`,`matte`,!0),e.skinOver([o[0],o[1]],{closed:!1}),e.skinOver([o[0].map(([e,t])=>[e,t,5.1]),o[0]],{closed:!1});for(let t of[-1,1])e.skinOver([[[i+t*a,1.9,r],[i+t*n/2,1.9,r]],[[i+t*a,1.9,r],[i+t*n/2,3.5,r]]],{closed:!1})}for(let t=0;t<=4;t++)e.skin(`#ffffff`,`matte`,!0).box(-8+t*n,.95,5.359999999999999,.56,1.9,.5);e.skin(W).box(-2.5999999999999996,3.62,4.6,11.4,.26,2.8,.05),e.skin(G,`glass`).box(-2.5999999999999996,1.3,3.56,4*n-.8,2.3,.12),e.skin(`#cdbb99`,`paving`).box(0,-.5,3.2,21,1,14,.06)},seafront:function(e){e.skin(`#e4d6ba`,`paving`).box(0,-.28,0,7,.56,12),e.skin(W,`concrete`).box(3.32,.06,0,.5,.34,12,.04).box(-3.38,-.06,0,.3,.34,12,.03),e.skin(`#cbb793`,`concrete`).box(3.1,-6.2,0,.6,12,12),e.skin(W);for(let t of[-6,-3,0,3])e.lathe(3.32,.2,t+.02,[[.16,0],[.09,.16],[.075,.84],[.13,.92],[0,1.05]],6);for(let t of[.5,.8,1.06])e.tube([[3.32,t,-6],[3.32,t,6]],.035,4)},furniture:function(e){e.skin(`#e9e2d0`,`concrete`).lathe(0,0,0,[[1.25,0],[1.45,.5],[1.45,.62],[1.2,.62],[1.2,.5],[0,.5]],16),e.skin(`#27505a`,`metal`).lathe(-2.5,0,3.6,[[.24,0],[.2,.4],[.08,.6],[.06,3.9]],8),e.tube([[-2.5,3.7,2.9],[-2.5,3.95,3.15],[-2.5,3.8,3.6],[-2.5,3.95,4.05],[-2.5,3.7,4.3]],.045,5),e.skin(`#ffe6b4`,`light`);for(let t of[2.9,4.3])e.lathe(-2.5,3.72,t,[[.05,0],[.24,.16],[.24,.36],[.05,.5]],8);e.skin(ev,`planks`);for(let t of[-.18,0,.18])e.box(1.9+t,.46,-3.6,.13,.05,2.2);for(let t of[.68,.86])e.box(1.6,t,-3.6,.05,.13,2.2);e.skin(`#27505a`,`metal`);for(let t of[-4.5,-2.7])e.bar([2.1,0,t],[2.1,.44,t],.07).bar([1.68,0,t],[1.56,.95,t],.07)},parasol:function(e){e.skin(W).tube([[0,-.4,0],[0,2.5,0]],.04,5);for(let t=0;t<10;t++){let n=t*Math.PI/5,r=n+Math.PI/5,i=(e,t,n)=>[Math.sin(n)*e,t,Math.cos(n)*e];e.skin(t%2?`#fbf6ea`:`#ffffff`,`matte`,!(t%2)),e.tri(i(0,2.72,n),i(1.75,2.1,n),i(1.75,2.1,r)),e.tri(i(0,2.68,n),i(1.75,2.06,r),i(1.75,2.06,n)),e.sheet([i(1.75,2.1,n),i(1.75,2.1,r)],[i(1.77,1.92,n),i(1.77,1.92,r)])}for(let t of[-1,1]){e.skin(W).box(t*1.15,.26,.3,.7,.07,1.35).at([t*1.15,.43,-.66],[0,-.75,0],()=>e.box(0,0,0,.7,.07,.75));for(let n of[-.3,.85])e.box(t*1.15,.1,n,.6,.24,.06);e.skin(`#ffffff`,`matte`,!0).box(t*1.15,.33,.3,.6,.08,1.3,.03)}},walkway:e=>lv(e,!1),"walkway-far":e=>lv(e,!0),lantern:function(e){e.skin(`#27505a`,`metal`).lathe(0,0,0,[[.26,0],[.22,.45],[.09,.7],[.065,6]],8),e.tube([[0,5.7,-1],[0,6.05,-.6],[0,5.95,0],[0,6.05,.6],[0,5.7,1]],.05,5),e.skin(`#ffe6b4`,`light`);for(let t of[-1,1])e.lathe(0,5.12,t,[[.05,0],[.27,.18],[.27,.4],[.06,.58]],8);e.skin(`#ffffff`,`matte`,!0).sheet([[.1,4.9,0],[.95,4.8,.06]],[[.1,3.1,0],[.95,3.35,.1]]),e.skin(`#27505a`,`metal`).bar([0,4.94,0],[1,4.84,.06],.045)},strand:function(e){let t=[],n=(e,t)=>.22*Math.sin(e*.21+t*.4)+.12*Math.sin(e*.57-t*.3);for(let e=0;e<=7;e++){let r=-15+e*4.4,i=e/7,a=[];for(let e=0;e<=18;e++){let t=e/9-1,o=1-.28*t*t,s=Math.abs(t)**7;a.push([t*43,3.1-5*i**.8-2.6*s+n(t*43,r)*(1-s),r*o])}t.push(a)}e.skin(`#efdcb0`,`sand`).skinOver(t,{closed:!1})},lifeguard:function(e){e.skin(W,`planks`);for(let t of[-1.3,1.3])for(let n of[-1.2,1.2])e.bar([t*1.25,-1.2,n*1.25],[t,2.2,n],.16);e.bar([-1.6,0,1.45],[1.4,1.9,1.25],.09).bar([1.6,0,1.45],[-1.4,1.9,1.25],.09),e.box(0,2.28,.3,3.6,.14,4.2),e.skin(`#ffffff`,`planks`,!0).box(0,3.45,-.35,2.6,2.2,2.3),e.skin(G,`glass`).box(0,3.7,.82,1.9,.95,.06).box(1.32,3.7,-.35,.06,.95,1.4).box(-1.32,3.7,-.35,.06,.95,1.4),e.skin(`#e8604a`,`matte`).skinOver([[[-1.9,4.5,-1.9],[-1.9,4.5,1.8],[1.9,4.5,1.8],[1.9,4.5,-1.9]],[[-1.9,4.66,-1.9],[-1.9,4.66,1.8],[1.9,4.66,1.8],[1.9,4.66,-1.9]],[[-.3,5.35,-.4],[-.3,5.35,.3],[.3,5.35,.3],[.3,5.35,-.4]]]),e.skin(W);for(let t of[-1.7,1.7])e.bar([t,2.35,2.3],[t,3.2,2.3],.07);e.bar([-1.7,3.2,2.3],[1.7,3.2,2.3],.07).bar([-.9,-.9,4.2],[-.9,2.3,2.4],.1).bar([.1,-.9,4.2],[.1,2.3,2.4],.1);for(let t=1;t<6;t++)e.bar([-.9,-.9+t*.54,4.2-t*.3],[.1,-.9+t*.54,4.2-t*.3],.07);e.tube([[0,5.3,0],[0,7.4,0]],.03,4),e.skin(`#ffc93f`).sheet([[0,7.35,0],[1.1,7.25,.1]],[[0,6.7,0],[1.1,6.62,.18]])},lighthouse:function(e){let t=e=>3.05-e*.055;e.skin(`#cfc4ad`,`stone`).lathe(0,-4,0,[[6.2,0],[5.6,4.6],[5.4,5],[0,5]],20);for(let n=0;n<5;n++)e.skin(n%2?`#d5513a`:W,`concrete`).lathe(0,1,0,[[t(n*4.6),n*4.6],[t(n*4.6+4.6),n*4.6+4.6]],24);e.skin(W).lathe(0,24,0,[[t(23),0],[2.9,.9],[2.9,1.15],[0,1.15]],24),e.skin(`#30505a`,`metal`).lathe(0,25.1,0,[[1.55,0],[1.55,.9],[1.7,.9],[1.7,1.05],[0,1.05]],12),e.skin(`#cfe3df`,`glass`).lathe(0,26.1,0,[[1.45,0],[1.45,2.3]],12),e.skin(`#ffeebb`,`light`).lathe(0,26.3,0,[[.1,0],[.62,.4],[.62,1.4],[.1,1.8]],10),e.skin(`#30505a`,`metal`);for(let t=0;t<12;t++){let n=t*Math.PI/6,r=Math.sin(n),i=Math.cos(n);e.bar([r*1.5,26,i*1.5],[r*1.5,28.5,i*1.5],.09).bar([r*2.78,25.1,i*2.78],[r*2.78,26.2,i*2.78],.06)}for(let t of[25.65,26.2])e.tube(Array.from({length:17},(e,n)=>[Math.sin(n*Math.PI/8)*2.78,t,Math.cos(n*Math.PI/8)*2.78]),.04,4);e.skin(`#b23f2d`,`metal`).lathe(0,28.4,0,[[1.85,0],[1.75,.35],[.9,1.3],[.22,1.75],[.22,2.1],[0,2.2]],16),e.skin(G,`glass`);for(let[n,r]of[[7,.5],[13,1.9],[19,.2]])e.at([Math.sin(r)*(t(n)-.1),n,Math.cos(r)*(t(n)-.1)],[r,0,0],()=>e.box(0,0,0,.7,1.3,.4));e.at([-5.6,1,3.4],[.5,0,0],()=>{e.skin(W).box(0,1.7,0,7,3.4,4.6),e.skin(`#b9654a`,`roof`).skinOver([[[-3.9,3.3,-2.8],[-3.9,3.3,2.8],[3.9,3.3,2.8],[3.9,3.3,-2.8]],[[-3.9,5,0],[-3.9,5,.02],[3.9,5,.02],[3.9,5,0]]]),e.skin(G,`glass`).box(-1.8,1.9,2.32,1.1,1.3,.1).box(1.9,1.9,2.32,1.1,1.3,.1),e.skin(`#d5513a`,`planks`).box(0,1.2,2.34,1,2.2,.12)})},highrise0:e=>cv(e,0),highrise1:e=>cv(e,1),"lido-far":e=>{uv(e,22.6,14,4,1,1),e.skin(W).box(0,8.6,7.2,4.6,12,.8),e.skin(W).box(0,3.2,9.2,21,.3,4.2)},"marlin-far":e=>{uv(e,26,14,6,1,1.6),e.skin(`#ffffff`,`matte`,!0).box(-10.7,10.8,5,5.2,21.8,7)},"breaker-far":e=>uv(e,24.6,15,12,1,2.6)},fv=`#f7f5ee`,pv=`#9a6a42`,mv=`#15242e`,hv=`#c3c9cc`,gv=`#1c3446`;function _v(e,t,{beam:n,deck:r,keel:i,flare:a=.82,bulwark:o=0,skin:s,bottom:c,deckSkin:l,stations:u=13}){let d=[],f=u-1;for(let e=0;e<=f;e++){let s=e/f,c=n(s),l=r(s),u=i(s),p=(s-.5)*t,m=s**6*t*.045,h=[[c,l+o,m],[c*(a+.14),l*.45,m*.6],[c*a,.02,0],[c*a*.72,-u*.55,0],[0,-u,0]];d.push([...h.map(([e,t,n])=>[-e,t,p+n]),...h.slice(0,4).reverse().map(([e,t,n])=>[e,t,p+n])])}let p=(e,t)=>d.map(n=>n.slice(e,t+1)).reverse(),m=e=>d.map(e).reverse();s(),e.skinOver(p(0,2),{closed:!1,crease:.5}),e.skinOver(p(6,8),{closed:!1,crease:.5}),e.face([...d[0]].reverse()),c(),e.skinOver(p(2,6),{closed:!1,crease:.5}),l();let h=(e,t)=>[e[t?8:0][0]*.985,e[0][1]-o,e[0][2]];return e.skinOver(m(e=>[h(e,1),h(e,0)]),{closed:!1}),o&&(s(),e.skinOver(m(e=>[h(e,0),e[0]]),{closed:!1}),e.skinOver(m(e=>[e[8],h(e,1)]),{closed:!1})),d}function ey(e,{z0:t,z1:n,w:r,y:i,h:a=2.05,rake:o=1.5,over:s=.5}){let c=(e,a,o)=>h0(r-2*o,n-t-a,[.35,.35,1.3,1.3],3,0,(t+n-a)/2).map(([t,n])=>[t,i+e,n]).reverse(),l=a*.34,u=a*.84;e.skin(fv).skinOver([c(0,0,0),c(l,o*.22,.05)],{caps:!1}),e.skin(mv,`tinted`).skinOver([c(l,o*.22+.06,.09),c(u,o*.86,.16)],{caps:!1}),e.skin(fv).skinOver([c(u,o*.86,.1),c(a,o,.08)],{caps:!1}),e.prism(h0(r+.3,n-t-o*.4+s,[.4,.4,1.5,1.5],3,0,(t+n-o*.4-s)/2),i+a,i+a+.16);for(let s=t+1.6;s<n-o-1;s+=2.1)for(let t of[-1,1])e.box(t*(r/2-.1),i+a*.59,s,.1,a*.52,.16)}var ty={yacht:function(e){_v(e,31,{beam:e=>3.75*(1-Math.max(0,(e-.55)/.45)**2.3)**.72*(.93+.07*Math.min(1,e*5))+.02,deck:e=>1.9+1.25*e**1.8,keel:e=>.9-.6*e**4,bulwark:.32,skin:()=>e.skin(`#ffffff`,`glass`,!0),bottom:()=>e.skin(`#7c2f27`),deckSkin:()=>e.skin(pv,`planks`)}),e.skin(fv).box(0,.55,-16.4,6,.18,1.9,.05),e.skin(mv,`tinted`);for(let t of[-7,-4.4,-1.8,.8,3.4])for(let n of[-1,1])e.box(n*3.52,1.25,t,.16,.42,1.5,.06);ey(e,{z0:-9.6,z1:7.4,w:6.5,y:2.5,rake:2.4,over:1.6}),ey(e,{z0:-7.8,z1:3.4,w:5.6,y:4.72,rake:2,over:2.4}),e.skin(fv).skinOver([h0(4.8,7,[.3,.3,1.2,1.2],3,0,-1.6),h0(4.5,6.4,[.3,.3,1.2,1.2],3,0,-1.7)].map((e,t)=>e.map(([e,n])=>[e,6.94+t*.7,n]).reverse()),{caps:!1}),e.skin(pv,`planks`).box(0,6.98,-2,4.3,.06,6),e.skin(`#d8cdb6`).box(0,7.3,-3.9,3.4,.5,.9,.1),e.skin(fv),e.skinOver([[[-2.3,7,-4.2],[-2.3,7,-5.4]],[[-1.9,9,-4.9],[-1.9,9,-5.7]],[[1.9,9,-4.9],[1.9,9,-5.7]],[[2.3,7,-4.2],[2.3,7,-5.4]]],{closed:!1}),e.skinOver([[[-2.3,7,-5.4],[-2.3,7,-4.2]],[[-1.9,8.8,-5.7],[-1.9,8.8,-4.9]],[[1.9,8.8,-5.7],[1.9,8.8,-4.9]],[[2.3,7,-5.4],[2.3,7,-4.2]]],{closed:!1}),e.lathe(-1,9,-5.3,[[.42,0],[.42,.3],[0,.75]],8).lathe(1,9,-5.3,[[.42,0],[.42,.3],[0,.75]],8),e.skin(hv,`metal`).tube([[0,9,-5.3],[0,12.2,-5.9]],[.09,.03],5).box(0,10,-5.5,1.9,.1,.22);let t=e=>Array.from({length:7},(t,n)=>{let r=.66+n*.056;return[e*(3.75*(1-Math.max(0,(r-.55)/.45)**2.3)**.72)*.95,1.9+1.25*r**1.8+1.05,(r-.5)*31+r**6*31*.04]});for(let n of[-1,1]){let r=t(n);e.tube(r,.035,4);for(let[t,n,i]of r)e.bar([t,n-.8,i],[t,n,i],.035)}e.tube([[-3.1,3.6,-9.6],[-3.1,3.6,-14.6],[3.1,3.6,-14.6],[3.1,3.6,-9.6]],.035,4)},sloop:function(e){_v(e,11.4,{beam:e=>1.75*Math.sin(Math.PI*(.24+.76*e)**1.05)**.7+.02,deck:e=>.95+.3*e**2,keel:()=>.5,stations:9,skin:()=>e.skin(`#ffffff`,`glass`,!0),bottom:()=>e.skin(gv),deckSkin:()=>e.skin(`#d9cfb8`,`planks`)}),e.skin(fv).skinOver([[1.9,4.4,.95],[1.5,3.6,1.5]].map(([e,t,n])=>h0(e,t,.4,2,0,.9).map(([e,t])=>[e,n,t]).reverse())),e.skin(mv,`tinted`).box(0,1.3,.9,1.84,.2,2.6),e.skin(hv,`metal`).tube([[0,1,1.4],[0,14.4,1.2]],[.085,.05],5).bar([0,1.9,1.3],[0,1.8,-3.6],.1);for(let t of[-1,1])e.bar([0,8,1.3],[t*.8,8,1.2],.05).bar([t*1.6,1.1,1],[t*.8,8,1.2],.025).bar([t*.8,8,1.2],[0,14,1.2],.025);e.bar([0,14.2,1.2],[0,1.35,5.7],.03).bar([0,14.2,1.2],[0,1.1,-5.6],.025),e.skin(`#ffffff`,`matte`,!0).tube([[0,2.05,1.1],[0,2.08,-1.2],[0,1.98,-3.4]],[.2,.24,.1],6),e.tube([[0,13,1.6],[0,7,3.7],[0,1.6,5.55]],[.05,.11,.09],5)},runabout:function(e){_v(e,7.6,{beam:e=>1.25*(1-Math.max(0,(e-.5)/.5)**2.2)**.75+.02,deck:e=>.8+.35*e**1.6,keel:()=>.35,stations:9,bulwark:.12,skin:()=>e.skin(`#ffffff`,`glass`,!0),bottom:()=>e.skin(fv),deckSkin:()=>e.skin(pv,`planks`)}),e.skin(`#efe6d2`).box(0,1,-.6,1.7,.4,.6,.08).box(0,1.3,-.92,1.7,.5,.14,.05).box(0,1,-2.4,1.9,.4,.7,.08),e.skin(mv,`tinted`).sheet([[-1.05,1,.5],[0,1.05,1.05],[1.05,1,.5]],[[-.9,1.55,.1],[0,1.62,.6],[.9,1.55,.1]]),e.skin(gv,`metal`).box(0,.9,-3.95,.5,1.1,.5,.1)},jetty:function(e){e.skin(`#a07a58`,`planks`);for(let t=0;t<6;t++)e.box(0,.98,-5+t*2,2.7,.09,1.95);e.skin(`#6b4f3a`,`planks`);for(let t of[-1.2,1.2])e.box(t,.82,0,.16,.24,12);for(let t of[-5.4,.6])for(let n of[-1.5,1.5])e.lathe(n,-3,t,[[.17,0],[.17,4.75],[.02,4.95]],7);e.skin(fv,`matte`);for(let t of[-5.4,.6])for(let n of[-1.5,1.5])e.lathe(n,1.6,t,[[.18,0],[.18,.12]],7);e.skin(`#ffdf9e`,`light`).box(1.1,1.35,-2.4,.14,.3,.14),e.skin(hv,`metal`).box(1.1,1.16,-2.4,.12,.3,.12).box(-1.1,1.08,3,.12,.12,.4)}},ny=Math.PI,K=ny/2,q=`#f6ecd6`,ry=`#f3bd9c`,iy=`#bcdccb`,ay=`#eda9a4`,oy=`#b9d0dc`,sy=`#f2dc9d`,cy=`#1d3c52`,ly={lido:14,marlin:14,breaker:15};function uy(e,t,n,r,i,a,o=0){e.site(t,0,n,o);let s=U-3;e.box(`#cdbb99`,0,(a-.3+s)/2,0,r,a-.3-s,i,`concrete`),e.box(`#dfd0b2`,0,a-.16,0,r+.5,.32,i+.5,`paving`),e.box(`#8f866f`,0,U+.5,0,r+.9,2.4,i+.9,`stone`),(e.shores??=[]).push({x:t,z:n,w:r+1,d:i+1,yaw:o});let c=Math.cos(o),l=Math.sin(o),u=2*(r+i);for(let a=0;a<u;a+=4.6+2*e.random()){let[o,s]=a<r?[a-r/2,i/2]:a<r+i?[r/2,i/2-(a-r)]:a<2*r+i?[r/2-(a-r-i),-i/2]:[-r/2,-i/2+(a-2*r-i)],u=t+1.04*o*c+1.04*s*l,d=n-1.04*o*l+1.04*s*c,f=3+4.5*e.random();e.ground(u,d)>U+1||!e.clear(u,d,f+2)||(e.site(u,U+f*.1,d,e.random()*6.28),e.detail(()=>e.shape(`boulder`+Math.floor(e.random()*4),`#a08f7c`,0,0,0,f*1.2,f*.8,f,0,.2,.1,`stone`),190))}}function J(e,t,n,r,i,a,o,s,c=`#ffe9c9`,l=`#1b3743`){if(e.site(n,r,i,a),e.levels(150,()=>e.shape(t,o,0,0,0),()=>e.shape(t+`-far`,o,0,0,0)),!s)return;let u=ly[t]/2;if(t===`lido`)e.box(l,0,4.05,u+3.6,8.4,1.26,.16),H(e,s,c,l,0,4.05,u+3.7,8.2,1.1);else if(t===`marlin`){e.box(l,-13.1,13.4,u+2.6,.34,11.4,2.3);for(let t of[-1,1])H(e,s,c,l,-13.1+t*.19,13.4,u+2.6,2,11,t*K)}else e.box(l,0,38.6,3.2,12.4,2.3,.2),H(e,s,c,l,0,38.6,3.32,12,2)}function dy(e,t,n,r,i=8+5*e.random()){e.plant(`palm`,t,n,r,i,{variants:2})}function fy(e,t,n,r,i,a=0){for(let o=-r/2+6;o<r/2-3;o+=12)e.site(t,i,n+o,a),e.detail(()=>e.shape(`furniture`,q,0,0,0),150),e.lamp(`#ffd9a0`,-2.5,4,3.6,7,15),dy(e,t,i+.4,n+o)}function py(e,t,n,r,i,a=0){for(let o=-r/2+6;o<r/2;o+=12)e.site(t,i,n+o,a),e.shape(`seafront`,q,0,0,0);fy(e,t,n,r,i,a)}function my(e){uy(e,-139.5,-92.5,38,136,-.3),fy(e,-154.4,-92.5,136,-.3),J(e,`lido`,-138,-.3,-146.5,-K,iy,`AZURO`),J(e,`marlin`,-138,-.3,-119.5,-K,q,`CORALINA`,`#ffd7e6`,`#a83b5a`),J(e,`lido`,-138,-.3,-92.5,-K,ry,`SOLANA`,`#fff2cf`,`#b4552f`),J(e,`marlin`,-138,-.3,-65.5,-K,oy,`TIDEWAY`,`#d8fbff`,`#1c6272`),J(e,`lido`,-138,-.3,-38.5,-K,sy,`PELICAN`),uy(e,-246,-10,36,142,-.45),fy(e,-232.6,-10,142,-.45,ny),J(e,`breaker`,-250,-.45,-63,K,q,`MIRADOR`),J(e,`lido`,-250,-.45,-36,K,ay,`BELMAR`,`#fff2cf`,`#8d3447`),J(e,`marlin`,-250,-.45,-9,K,iy,`LAGUNA`,`#eafff4`,`#1f6b5b`),J(e,`breaker`,-250,-.45,19.5,K,ry,`ATLANTA BAY`),J(e,`lido`,-250,-.45,46.5,K,q,`CORSO`),uy(e,-199,-69,32,31,-.3),J(e,`marlin`,-197,-.3,-69,K,ay,`FLAMENCO`,`#ffe1ec`,`#99324f`),uy(e,-158,115,66,28,-.2),J(e,`marlin`,-175,-.2,115,ny,sy,`PARADISO`,`#fff2cf`,`#b4552f`),J(e,`lido`,-140,-.2,115,ny,oy,`SEABREEZE`),uy(e,-110,-244,66,32,-.3),J(e,`breaker`,-126,-.3,-246,0,oy,`HORIZON`),J(e,`lido`,-96,-.3,-246,0,ry,`RIVIERA`);for(let t=-140;t<-78;t+=9)dy(e,t,-.3,-230.5);uy(e,-14,-218,62,30,-.3,-.5),J(e,`marlin`,-28.5,-.3,-227,-.5,q,`LUMIERE`,`#ffd7e6`,`#a83b5a`),J(e,`breaker`,-1,-.3,-212,-.5,iy,`OCEANO`),uy(e,133.5,-177,106,25,2.4);for(let[t,n]of[q,ry,sy,ay].entries()){let r=96+t*25;e.site(r,2.4,-178,0),e.shape(`villa`,n,0,1,0),dy(e,r+11.8,2.3,-169),dy(e,r-7,2.3,-186.5,9)}}function hy(e,t,n,r,i,a=0){let o=Math.cos(r),s=Math.sin(r),c=U+1.55;e.site(t,c,n,r),e.shape(`strand`,q,0,0,0);for(let[i,a,c,l]of[[0,-4,62,26],[-31,-5,14,18],[31,-5,14,18]])(e.shores??=[]).push({x:t+i*o+a*s,z:n-i*s+a*o,w:c,d:l,yaw:r});let l=e=>.85-2.2*Math.max(0,(e+6)/22);e.shape(`lifeguard`,a?`#7cc4bd`:`#f0c25a`,a?-14:16,.1,2.6);for(let t=0;t<i;t++){let n=-31+t%8*8.6+e.random()*2.4,r=-3+Math.floor(t/8)*6+e.random()*1.6;Math.abs(n-(a?-14:16))<5||e.detail(()=>e.shape(`parasol`,[`#e0604a`,`#2c9aa0`,`#efb23f`,`#3f6fa3`][(t*7+a)%4],n,l(r),r,1,1,1,(e.random()-.5)*.5))}for(let r=0;r<9;r++){let i=-34+r*8.5+e.random()*3,a=-9+e.random()*2.5;dy(e,t+i*o+a*s,c+1.2,n-i*s+a*o)}}function gy(e){for(let t of[-1,1])for(let n=0;n<12;n++){let r=-57+n*13.65,i=r<-36?3:6;e.site(r,i,204+t*11.5,t>0?0:ny),e.levels(75,()=>e.shape(`walkway`,q,0,0,0),()=>e.shape(`walkway-far`,q,0,0,0)),e.detail(()=>e.shape(`lantern`,[`#e0604a`,`#2c9aa0`,`#efb23f`][n%3],5.6,0,1.2,1,1,1,K)),e.lamp(`#ffd9a0`,5.6,5.3,1.2,8,16),(t>0||r<-8||r>20)&&dy(e,r,i+.5,204+t*11.5,9+4*e.random())}py(e,-83,136,72,2.4),py(e,58,-66,60,2.2,ny)}function _y(e){for(let[t,[n,r,i,a]]of[[198,56,26,26],[199,38,37,34],[202,11,45,38],[198,-18,36,34],[201,-46,48,38],[197,-74,39,34],[185,-98,30,26]].entries()){e.site(n,i/2-7,r,K+(t%2?.12:-.1)),e.shape(t%2?`crag1`:`crag0`,`#b9977a`,0,0,0,a*1.16,i,19,0,0,0,`stone`),e.site(n-19,i*.42-9,r+5,-K+(t%2?.2:-.15)),e.shape(t%2?`crag0`:`crag1`,`#ad8d72`,0,0,0,a*1.2,i*.9,17,0,0,0,`stone`),e.site(0,0,0),e.shape(`boulder`+t%4,`#ad8d72`,n-9,i*.42-11,r,23,i*.98,a*1.02,t*1.3,0,0,`stone`);for(let i of[-1,0,1])e.shape(`boulder`+(t+i+5)%4,`#b08f74`,n+6+2*e.random(),1.6,r+i*11,10,9+5*e.random(),12,t+i,0,.1,`stone`);for(let t=0;t<4;t++)dy(e,n-7-4*e.random(),i*.84-11,r+(t-1.5)*5,7+5*e.random());for(let t=0;t<5;t++)e.plant(`bush`,n-6-6*e.random(),i*.8-11,r+(t-2)*4.4,2+1.4*e.random(),{variants:4})}for(let[t,n,r,i,a]of[[190,69,29,30,.05],[172,58,22,22,-.7],[176,-105,27,25,ny-.2]])e.site(t,r/2-8,n,a),e.shape(`crag1`,`#b9977a`,0,0,0,i,r,13,0,0,0,`stone`);for(let t=0;t<34;t++){let n=5+15*e.random()**1.6,r=262+e.random()*26,i=92-e.random()*262;e.site(r,U+n*.12,i,e.random()*6.28),e.shape(`boulder`+t%4,`#a98a70`,0,0,0,n*1.3,n*.8,n,0,.1,.1,`stone`)}for(let[t,n,r]of[[296,34,30],[306,14,19],[287,-96,24],[150,-243,13],[198,-226,12]]){e.site(t,U+r*.36,n,r),e.shape(`boulder`+r%4,`#ad8d72`,0,0,0,r*.9,r,r*.8,0,0,0,`stone`),e.shape(`boulder`+(r+1)%4,`#a98a70`,r*.5,-r*.28,r*.2,r*.7,r*.5,r*.7,1,0,0,`stone`);for(let i=0;i<3;i++)e.plant(`bush`,t+i*2-2,U+r*.82,n+i-1,2.6,{variants:4})}e.site(180,U+4.6,-214,.3),e.shape(`lighthouse`,q,0,0,0),e.site(0,0,0);for(let t=0;t<12;t++){let n=t*.523,r=6+t%2*3;e.shape(`boulder`+t%4,`#a98a70`,179+Math.sin(n)*r,U+.6,-213+Math.cos(n)*r,11,9,9,n*3,0,0,`stone`)}}function e2(e,t,n,r,i,a,o=1){e.site(n,U-.12,r,i);let s=()=>u0(e,n+r,()=>e.shape(t,a,0,0,0,o,o,o),t===`yacht`?.6:1);t===`yacht`?s():e.detail(s,190)}function t2(e){let t=[`#f6f4ec`,cy,`#f6f4ec`,`#8f2f2b`,`#f6f4ec`,`#2d6d74`];for(let[n,r,i,a]of[[-12,-167,12,[-1,1]],[-106,-160,7,[1]],[16,-80,5,[1]]])for(let o=0;o<i;o++){let i=r+o*12;if(e.site(n,U,i,0),e.shape(`jetty`,q,0,0,0),!(o%2)){for(let r of a)if(e.shape(`jetty`,q,r*7.4,0,0,1,1,1,K),!(n===-12&&r>0&&o<7))for(let a of[1,2]){let s=(o+a+r)%4?`sloop`:`runabout`;e2(e,s,n+r*7.9,i+a*4.1-.4,r*K,t[(o+a*2+r+1)%6],s===`sloop`?.95+.1*e.random():1)}}}for(let[t,n]of[-161,-137,-113].entries())e2(e,`yacht`,7.2,n,K,[`#f6f4ec`,cy,`#f6f4ec`][t],1);e2(e,`yacht`,-33,46,.74,`#f6f4ec`,1.15),e2(e,`yacht`,22,122,2.3,cy,1.1),e2(e,`yacht`,-290,-120,.5,`#f6f4ec`,1.2);for(let[n,[r,i]]of[[-44,92],[8,64],[58,112],[40,34],[150,20],[128,-40],[-120,30],[-10,262],[86,268],[270,170]].entries())e2(e,`sloop`,r,i,n*1.7,t[n%6],1.15)}function n2(e){for(let[t,n,r,i]of[[[-60,-640],[330,-470],20,1],[[610,-330],[735,30],11,.7],[[-740,180],[-735,-80],10,.8],[[-250,610],[60,625],13,.75]]){let a=Math.atan2(n[0]-t[0],n[1]-t[1])+K;for(let o=0;o<r;o++){let s=o/(r-1),c=[Math.sin(a),Math.cos(a)],l=e=>[t[0]+(n[0]-t[0])*s+c[0]*e,t[1]+(n[1]-t[1])*s+c[1]*e],[u,d]=l(-30-34*e.random());e.site(u,-7,d,a+.3*(e.random()-.5));let f=i*(.45+.75*e.random()*(1-(2*s-1)**2)+.15*e.random());e.shape(o%3?`highrise0`:`highrise1`,[`#7f9dab`,q,`#c8b7a4`,`#8fa6a8`][o%4],0,0,0,1+.3*e.random(),f,1.1),o%4!=1&&([u,d]=l(8+8*e.random()),e.site(u,-8,d,a+ny*(Math.hypot(u+c[0],d+c[1])>Math.hypot(u,d))),e.shape([`lido-far`,`marlin-far`,`breaker-far`][o%3],[q,ry,iy,ay,sy][o%5],0,0,0,1.1,1.1,1.1))}}}function r2(e){for(let t=0;t<620;t++){let n=e.random()*560-280,r=e.random()*530-270,i=e.ground(n,r);i<U+2.4||!e.clear(n,r,2.4)||e.shores.some(e=>!e.yaw&&Math.abs(n-e.x)<e.w/2+1&&Math.abs(r-e.z)<e.d/2+1)||(t%5?e.plant(`bush`,n,i-.05,r,.7+1.1*e.random(),{variants:4}):e.clear(n,r,7)&&dy(e,n,i-.1,r,7+6*e.random()))}}var i2=`#20506b`,a2=`#43586a`,o2=`#ffa536`,s2=`#eb5d2d`,c2=`#ded8ba`,l2=[`#c04f35`,`#297481`,`#e59e37`,`#496692`,`#a73d33`,`#c0b99d`];function u2(e,t,n,r,i){e.box(i,t,n,r,6,2.75,2.96,`container`),e.detail(()=>{for(let i of[-1,1])e.box(`#998d78`,t,n+i*1.28,r,6.04,.11,3.04,`metal`),e.box(a2,t-3,n,r+i*.57,.09,2.53,.09,`metal`)})}function d2(e,t,n,r,i){e.site(t,U,n,r),u0(e,n,()=>{e.shape(`hull`,i,0,.7,0,21,13,78,Math.PI/2,0,0,`metal`),e.shape(`hull`,`#953c2c`,0,-.2,0,22.7,5,81,Math.PI/2),e.box(c2,-3,7.3,0,61,.55,17.8);for(let t of[-1,1]){let n=t*10.21;e.box(c2,-6.5,6.67,n,43,.31,.42);for(let t of[0,3.3])e.beam(o2,[7+t,6.6,n],[10+t,3.3,n],1.16,.49),e.beam(o2,[10+t,3.3,n],[13+t,6.6,n],1.16,.49);e.shape(`pole`,r?`#008b9c`:s2,-29,15,t*4,3.7,17,3.7),e.shape(`pole`,a2,-29,23.3,t*4,3.82,3.3,3.82),e.shape(`pole`,c2,-29,20.5,t*4,3.83,1.15,3.83)}e.box(`#ede6d2`,-20,14,0,11,14,16),e.box(a2,-20,20,0,12.3,2.33,20),e.box(c2,-20,21.27,0,13.6,.55,21),e.box(`#eff7ea`,-20,25,0,.48,8,.48,`metal`),e.box(`#f98151`,-20,29,0,.72,.72,.72,`light`);for(let t of[10,13,16])e.box(i2,-20,t,0,11.1,1.34,16.1,`windows`),e.box(c2,-20,t-.94,0,11.87,.25,16.93);for(let t=0;t<6;t++)for(let n=0;n<4;n++){let r=2+(t+n)%3;for(let i=0;i<r;i++){let r=-10+t*6.26,a=9+i*2.82,o=(n-1.5)*3.21,s=l2[(t*3+n+i)%l2.length];n===0||n===3?u2(e,r,a,o,s):e.box(s,r,a,o,6,2.75,2.96,`metal`)}}},.21)}function f2(e,t,n,r){e.site(t,U+4,n,r);for(let t of[-6,6]){for(let n of[-5,5])e.box(a2,t,1.26,n,2.25,2.52,6.3,`metal`),e.beam(s2,[t,2,n],[t*.68,21,n],1.56,1.31,`metal`),e.beam(o2,[t,6,n],[t*.68,19,-n],.58);e.box(s2,t,21,0,1.63,2.05,14,`metal`),e.beam(s2,[t,21,0],[t*.45,42,-2],1.18);for(let n of[-18,19,36])e.beam(a2,[t*.45,41,-2],[t*.46,25,n],.22)}e.box(s2,0,41.7,-2,6.9,1.06,1.8),e.box(`#ff6e41`,0,42.56,-2,.72,.72,.72,`light`),e.box(s2,0,22.44,8,6.5,1.43,58,`metal`),e.box(o2,0,25,8,6.5,.38,58,`metal`),e.box(c2,0,25.5,-12,8,5,11,`concrete`),e.box(i2,1.8,20,15,3.4,3.7,5.4,`glass`);for(let t of[-1,1])e.box(a2,t*1.72,16.65,22,.135,11,.135,`metal`),e.detail(()=>{for(let n=0;n<19;n++)e.beam(s2,[t*3.14,n%2?23:25,-21+n*3],[t*3.14,n%2?25:23,-18+n*3],.33)});e.box(o2,0,11.4,22,5.9,.78,2.65,`metal`)}function p2(e,t,n,r){e.site(t,U,n,r),e.box(`#768287`,0,1.85,0,76,4.35,38,`concrete`),e.box(o2,0,3.72,19,76,.61,.29);for(let t=0;t<9;t++){let n=(t-4)*7.75;e.box(a2,n,2.6,19.22,1.34,4.88,.87,`metal`);for(let r of[-1,0,1]){let i=2+(t+r+3)%4;for(let a=0;a<i;a++){let o=l2[(t+r+3*a+3)%l2.length];a===i-1&&r===1?u2(e,n,5.39+a*2.79,-5.8,o):e.box(o,n,5.39+a*2.79,r*3.2-9,6,2.75,2.96,`container`)}}}for(let i of[-22,14]){let a=Math.cos(r),o=Math.sin(r);f2(e,t+i*a+9*o,n+9*a-i*o,r)}}function m2(e){for(let t of[-84,-52,-15,15,52,88,126,160]){e.site(-108,0,t,0),e.box(`#838d8d`,0,13.34,0,14.5,2.54,5.46,`concrete`);for(let t of[-1,1]){let n=t*3.56;e.box(`#d9c7a6`,n,1,0,3.88,23,4.67,`concrete`),e.box(s2,n,-1,0,3.97,1.42,4.78),e.box(`#878f8b`,n,U+1,0,6.36,4.16,7.49,`concrete`),e.beam(`#b8b6ac`,[n,7,0],[t*6.43,12,0],1.77,4.29,`concrete`),e.box(`#ffca72`,t*7.31,13.49,0,.21,.32,3.3,`light`)}}for(let t of[-68,-35,0])e.site(t,0,192,0),e.box(`#b1afa5`,0,1.5,0,4.25,26,7.38,`concrete`);for(let t of[24,58,94,113,144])e.site(t,0,108,0),e.box(`#a49a8a`,0,1,0,4.25,25.65,7.4,`concrete`),e.box(`#58616b`,0,13.59,0,5.3,2,10.3,`metal`)}function h2(e,t,n){e.site(t,U,n,0),e.box(a2,0,.72,0,66,2.3,29,`concrete`);for(let t=-2;t<=2;t++){let n=t*12.53,r=21+Math.abs(t)*4;e.shape(`pole`,c2,n,r/2,0,12,r,12,0,0,0,`metal`),e.shape(`pole`,`#bb5d3e`,n,r-3.8,0,12.1,2.08,12.1),e.shape(`cone`,a2,n,r+1.1,0,12.6,3.3,12.6),e.box(`#fbab66`,n,r+2.9,0,.48,.48,.48,`light`)}e.box(a2,0,18,5.75,60,.56,2.8,`metal`)}var g2=Math.PI/2;function _2(e){let{p:t}=e;for(let t of[`sag`,`lantern`,`hoop`,`plane`,`rock`,`eaves`,`cone`,`disc`])e.quiet.add(t);if(t.geometries.has(`sag`))return;let n=[],r=[],i=[];for(let e=0;e<=7;e++){let t=e/7-.5,a=4*t*t-1;for(let o=0;o<3;o++){let s=o*2.0944;if(n.push(t,a,0),r.push(0,Math.cos(s),Math.sin(s)),e<7){let t=e*3+o,n=e*3+(o+1)%3;i.push(t,n,t+3,n,n+3,t+3)}}}let a=new I,o=n.map((e,t)=>e+(t%3?r[t]*.022:0));a.setAttribute(`position`,new M(o,3)),a.setAttribute(`normal`,new M(r,3)),a.setIndex(i),t.geometries.set(`sag`,a);let s=new he([[.19,-.5],[.44,-.25],[.5,0],[.44,.25],[.19,.5]].map(([e,t])=>new un(e,t)),8);t.geometries.set(`lantern`,s),t.geometries.set(`hoop`,new fr(.5,.007,5,72)),t.geometries.set(`eaves`,e4())}function e4(){let e=[],t=[],n=(e,t,n)=>{let r=.5*(1-.62*n),i=.3*Math.abs(t)**3*(1-n)**2,a=n**1.55+i-.5,o=t*r,s=r;return[[o,a,s],[s,a,-o],[-o,a,-s],[-s,a,o]][e]};for(let r=0;r<4;r++){let i=e.length/3;for(let t=0;t<=5;t++)for(let i=0;i<=8;i++)e.push(...n(r,i/8*2-1,t/5));for(let e=0;e<5;e++)for(let n=0;n<8;n++){let r=i+e*9+n;t.push(r,r+1,r+8+1,r+1,r+8+2,r+8+1)}let a=e.length/3;for(let i=0;i<=8;i++){let o=i/8*2-1,[s,c,l]=n(r,o,0),u=n(r,o*.5,0);e.push(s,c-.06,l,u[0]*.55,c-.06-.3*Math.abs(o)**3+.02,u[2]*.55),i<8&&t.push(a+i*2,a+i*2+1,a+i*2+2,a+i*2+1,a+i*2+3,a+i*2+2)}}let r=new I;return r.setAttribute(`position`,new M(e,3)),r.setIndex(t),r.computeVertexNormals(),r}function t4(e,t,n,r,i){let a=e.frame.matrix.clone();e.frame.matrix.multiply(new j().makeTranslation(t,n,r)),i(),e.frame.matrix.copy(a)}function n4(e,t,n,r,i,a,o,s=.02){return!e.roads.some(e=>t+r/2+s>e.minX&&t-r/2-s<e.maxX&&n+i/2+s>e.minZ&&n-i/2-s<e.maxZ&&o>e.minY-.01&&a<e.maxY+5.05)}function r4(e,t,n,r,i=46){let a=1/0;for(let o of e.roads){let e=Math.max(o.minX-t,t-o.maxX,o.minZ-n,n-o.maxZ)-r/2;e<.6?a=Math.min(a,o.minY-7):e<i&&(a=Math.min(a,o.minY-2.4+e*.16))}return a}var i4=(e,t,n)=>Math.min(...e.roads.map(e=>Math.hypot(Math.max(0,e.minX-t,t-e.maxX),Math.max(0,e.minZ-n,n-e.maxZ)))),a4=class{constructor(){this.list=[]}take(e,t,n,r){this.list.push([e-n/2,e+n/2,t-r/2,t+r/2])}clear(e,t,n,r=n,i=.5){return!this.list.some(([a,o,s,c])=>e+n/2+i>a&&e-n/2-i<o&&t+r/2+i>s&&t-r/2-i<c)}};function o4(e,t,n,r,i=`#14161b`){let[a,o,s]=t,[c,l,u]=n,d=Math.hypot(c-a,u-s);e.shape(`sag`,i,(a+c)/2,(o+l)/2,(s+u)/2,Math.hypot(d,l-o),r,1,-Math.atan2(u-s,c-a),0,Math.atan2(l-o,d),`matte`)}function s4(e,t,n,r,i=0,a=1){e.style=0,e.box(`#b9b6aa`,t,n,r,.92*a,.66*a,.36*a,`gadget`,i)}function c4(e,t,n,{neon:r=null,rich:i=1}={}){let a=e.random,o=Math.floor(a()*5),s=a()<.5?-1:1;if(e.style=3,e.box(`#8d9296`,s*t*.22,.85,-n*.18,Math.min(4.4,t*.34),1.5,Math.min(2.4,n*.22),`gadget`),o<2)e.box(`#716f70`,-s*t*.22,1.4,n*.12,t*.26,2.8,n*.3,`concrete`),e.box(`#55595f`,-s*t*.22,2.88,n*.12,t*.26+.4,.16,n*.3+.4,`metal`),e.box(`#ffd9a0`,-s*t*.22,2.45,n*.27+.05,.5,.12,.08,`light`);else if(o<4){let r=Math.min(2.6,t*.2);for(let[i,a]of[[-1,-1],[1,-1],[-1,1],[1,1]])e.box(`#3c4046`,-s*t*.2+i*r*.36,.75,n*.16+a*r*.36,.12,1.5,.12,`metal`);e.shape(`pole`,o===2?`#8a6a4c`:`#a9b0b4`,-s*t*.2,1.5+r*.55,n*.16,r,r*1.1,r,0,0,0,o===2?`planks`:`metal`),e.shape(`cone`,`#4a4d52`,-s*t*.2,1.5+r*1.28,n*.16,r*1.12,r*.36,r*1.12,0,0,0,`metal`)}if(i>.5&&(e.style=3,e.box(`#777c80`,s*t*.1,.45,n*.3,1.4,.8,1.4,`gadget`),e.box(`#9a9d9f`,-s*t*.05,.3,-n*.05,t*.5,.34,.42,`metal`),e.box(`#4c5056`,s*t*.38,2.4,n*.36,.07,4.8,.07,`metal`),e.box(`#4c5056`,s*t*.38,3.9,n*.36,1.3,.05,.05,`metal`),e.box(`#4c5056`,s*t*.38,4.4,n*.36,.9,.05,.05,`metal`)),r){for(let r of[-1,1])e.box(`#2a2d33`,r*t*.3,1.4,n*.4,.14,2.8,.14,`metal`);e.box(r,0,2.6,n*.42,t*.74,.13,.13,`light`),e.box(r,0,.9,n*.42,t*.74,.13,.13,`light`)}}function l4(e,t,n,r,i,{glass:a,stone:o,accent:s,flats:c=.3}){let l=e.random,u=r,d=r*(.72+.3*l()),f=l()<.5?0:g2;e.site(t,-33,n,f);let p=l()<c,m=p?o[Math.floor(l()*o.length)]:a[Math.floor(l()*a.length)],h=p?`flats`:`tower`;e.style=Math.floor(p?l()*4:l()*5);let g=Math.floor(l()*4),_=i*(.62+.2*l());if(e.box(m,0,7,0,u+5,14,d+5,`flats`),g===0)e.box(m,0,i/2,0,u,i,d,h),e.box(m,0,i+2.6,0,u*.62,5.2,d*.62,`concrete`);else if(g===1)e.box(m,0,_/2,0,u,_,d,h),e.box(m,0,i/2,0,u*.72,i,d*.74,h);else if(g===2)e.box(m,-u*.24,i/2,0,u*.46,i,d,h),e.box(m,u*.24,_/2,d*.06,u*.46,_,d*.86,h),e.box(`#2b3038`,0,i*.51,0,u*.16,i*1.02,d*.6,`concrete`);else{e.box(m,0,i*.5,0,u*.78,i,d*.78,h);for(let t of[-1,1])e.box(m,t*u*.36,_*.46,t*d*.1,u*.28,_*.92,d*.92,h)}l()<.4&&e.box(s[Math.floor(l()*s.length)],0,i+.3,0,u*(g===1?.73:.8),.5,d*(g===1?.75:.8),`light`),l()<.5&&(e.box(`#4a4f58`,u*.1,i+9,0,.5,14,.5,`metal`),e.box(`#ff4530`,u*.1,i+16.2,0,.7,.7,.7,`light`))}function u4(e,t,n){e.site(0,0,0);for(let[r,i]of e.roads.entries())!p4[t[r].type]&&Math.min(i.maxX-i.minX,i.maxZ-i.minZ)<13&&e.box(n,(i.minX+i.maxX)/2,i.minY-.52,(i.minZ+i.maxZ)/2,i.maxX-i.minX-.02,1,i.maxZ-i.minZ-.02,`paving`)}var d4=[[1,0],[0,-1],[-1,0],[0,1]],f4=new Set([`straight`,`boost`,`guardrail`,`brake`,`checkpoint`,`start`,`finish`,`oil`,`narrow`,`cross`]),p4={curve90:[6,1],sweepLeft:[18,1],sweepRight:[18,-1],grandLeft:[30,1],grandRight:[30,-1]};function m4(e,t,n,r,i,a,o,s,c=0,l=12){let{rail:u,lamp:d,base:f}=s,p=o?l:2.5,m=o?2.5:l;if(!n4(e,n,i,p,m,r-1.4,r+3)||!t.clear(n,i,p,m,-.3)){if(l>4)for(let u of[-1,1])m4(e,t,n+u*o*l/4,r+u*c/4,i-u*a*l/4,a,o,s,c/2,l/2);return!1}return e.site(n,r,i,Math.atan2(a,o)),c&&e.frame.matrix.multiply(new j().makeRotationZ(Math.atan2(c,l))).scale(new E(Math.hypot(1,c/l),1,1)),e.box(f,0,-.62,0,l,1.3,2.5,`paving`),e.box(`#4b4e54`,0,-1.7,.2,l,1,1.5,`concrete`),e.box(u,0,1.12,1.1,l,.07,.09,`metal`),e.box(d,0,.06,1.1,l,.07,.05,`light`),e.detail(()=>{e.box(`#a7a5a0`,0,-.55,-1.12,l,1.22,.24,`concrete`);for(let t of[.38,.62,.86])e.box(u,0,t,1.1,l,.035,.035,`metal`);for(let t=0;t<l;t+=2.4)e.box(u,t+1.2-l/2,.56,1.1,.07,1.12,.09,`metal`)},120),!0}function h4(e,t,n=34,r=.1){e.shape(`pole`,`#3b4350`,0,4.25-r/2,.6,.2,8.5+r,.2,0,0,0,`metal`),e.box(`#3b4350`,0,8.35,-.9,.12,.12,3.2,`metal`),e.box(`#2c323d`,0,8.28,-2,.42,.14,1.5,`metal`),e.box(t,0,8.18,-2,.32,.05,1.36,`light`),e.lamp(t,0,7,-7,n,24)}function g4(e,t,n,i){for(let{type:a,x:o,z:s,h:c,rot:l}of n){let n=r[a].heightDelta;if(!f4.has(a)&&!n)continue;let[u,d]=d4[l],f=!n;for(let r of[-1,1]){let a=o*12+r*u*7.3,l=s*12+r*d*7.3,p=c*3+Math.max(0,n);m4(e,t,a,c*3+n/2,l,r*u,r*d,i,-r*n)&&!f&&n4(e,a,l,6,6,p+7.4,p+9)&&(e.site(a,p,l,Math.atan2(r*u,r*d)),h4(e,i.mast,34,1.7),f=!0)}}}function _4(e,t,n,{base:r,inner:i,outer:a,sight:o,colours:s,variant:c=0}){n.forEach(({type:n,x:l,z:u,h:d,rot:f},p)=>{if(!p4[n])return;let[m,h]=p4[n],[g,_]=d4[f],[v,y]=[-_,g],b=e.roads[p],x=d*3,S=l*12+h*m*g-6*v,C=u*12+h*m*_-6*y,w=(b.minX+b.maxX)/2,T=(b.minZ+b.maxZ)/2,E=b.maxX-b.minX;e.site(0,0,0),e.style=+(S>w)+(C>T?2:0)+4*c,e.box(r,w,b.minY-.52,T,E-.02,1,E-.02,`plaza`),e.style=0;let[D,ee]=[Math.sign(w-S),Math.sign(T-C)];for(let t=0;t<5;t++){let n=(t+.5)/5*g2,r=Math.cos(n),o=Math.sin(n);e.lamp(i,S+D*r*(m-6.2),x+.4,C+ee*o*(m-6.2),1+m*.1,8),e.lamp(a,S+D*r*(m+6.2),x+.4,C+ee*o*(m+6.2),3+m*.16,10)}let O=-h*(E/2-8);for(let[n,r]of d4)for(let i=-E/2+6;i<E/2;i+=12){let a=w+n*(E/2+1.3)+(r?i:0),o=T+r*(E/2+1.3)+(n?i:0);m4(e,t,a,x,o,n,r,s)&&n4(e,a,o,6,6,x+7.4,x+9)&&(n===v&&r===y&&Math.abs(i-O*(g+_))<11||Math.round((i+E/2)/12+ +!n)%2&&E>24||h4(e,s.mast))}let te=5+E/2,ne=w+v*te+O*g,re=T+y*te+O*_,k=v?3:14,ie=v?14:3;E>12&&t.clear(ne,re,k,ie)&&n4(e,ne,re,k,ie,x-4,x+14)&&(t.take(ne,re,k,ie),o(ne,x,re,Math.atan2(-v,-y),p))})}function e3(e,t,n){let{tiles:r}=i(t),a=r.filter(e=>e.type===`checkpoint`);c(t).forEach(({name:t,x:r,y:i,z:o},s)=>{let c=a.find(e=>e.x*12===r&&e.z*12===o&&e.h*3===i);if(!c||!n4(e,r,o,11,11,i+7.3,i+11))return;let[l,u]=d4[c.rot];e.site(r,i,o,Math.atan2(u,-l)),n(t.toUpperCase(),s)})}function t3(e,t,{near:n=52,reach:r=640,tall:i=[58,96],density:a=.5,...o}){let s=e.p.store?.light;for(let c=-15;c<=15;c++)for(let l=-15;l<=15;l++){let u=c*42+21,d=l*42+21,f=Math.hypot(u,d),p=e.random(),m=e.random(),h=20+8*e.random();f>r||p>(f<330?a:a*(s?.4:.62))||i4(e,u,d)<n||!t.clear(u,d,28)||(t.take(u,d,30,30),l4(e,u,d,h,i[0]+(i[1]-i[0])*m**1.6+Math.max(0,f-300)*.16*m,o))}}function n3(e,t,{walls:n,neon:r,reach:i=340,finish:a=`flats`}){let o=e.p.store?.light,s=e.random;e.site(0,0,0),e.style=0,e.shape(`plane`,`#23232a`,0,-33,0,2600,1,2600,0,0,0,`streets`);for(let c=-8;c<=8;c++)for(let l=-8;l<=8;l++)for(let[u,d]of[[-1,-1],[1,-1],[-1,1],[1,1]]){let f=12.6+s()*1.6,p=12.6+s()*1.6,m=s(),h=s(),g=Math.floor(s()*4),_=(c+.5)*42+u*7.3,v=(l+.5)*42+d*7.3;if(Math.hypot(_,v)>i||!t.clear(_,v,f,p))continue;let y=r4(e,_,v,14),b=Math.min(y-(y<1/0?s()*5:0),y<1/0?y:-10+h*26),x=Math.max(9,b- -33);-33+x>y||(e.site(_,-33+x,v,g2*Math.floor(m*4)),e.style=g,e.box(n[Math.floor(m*n.length*3.99)%n.length],0,-x/2,0,f,x,p,a),o&&m<.5)||e.detail(()=>c4(e,f,p,{neon:h>.84?r[Math.floor(m*97)%r.length]:null,rich:o?0:m}),120)}}function r3(e,t,n){if(!t.length)return;let r=n===`dust`,i=new se({color:r?`#edb177`:`#dfe9ed`,transparent:!0,depthWrite:!1,side:2});i.forceSinglePass=!0,i.onBeforeCompile=t=>{Object.assign(t.uniforms,{grain:{value:ao(e.p)},rise:{value:+!r}}),t.vertexShader=`varying vec3 cloud;
`+t.vertexShader.replace(`#include <project_vertex>`,`
        cloud = vec3(uv, float(gl_InstanceID));
        vec3 right = vec3(viewMatrix[0][0], 0., viewMatrix[2][0]);
        vec3 offset = right * instanceMatrix[0].x * position.x;
        offset.y = instanceMatrix[1].y * uv.y;
        vec4 mvPosition = modelViewMatrix * vec4(instanceMatrix[3].xyz + offset, 1.);
        gl_Position = projectionMatrix * mvPosition;`),t.fragmentShader=`
      varying vec3 cloud;
      uniform sampler2D grain;
      uniform float rise;
    `+t.fragmentShader.replace(`#include <opaque_fragment>`,`
      vec2 p = cloud.xy;
      vec2 wind = mix(vec2(-.21, .013), vec2(-.04, -.23), rise);
      vec2 drift = wind * climate.z + cloud.z * .173;
      vec3 curl = texture2D(grain, p * .24 + drift * .36).rgb;
      float billows = texture2D(grain, p * .6 + .15 * curl.rg + drift).r;
      float centre = .5 + rise * (.17 * p.y - .1) + .17 * (curl.r - .5);
      float radius = mix(.4, .13 + .33 * p.y, rise);
      float edge = 1. - smoothstep(.04, radius, abs(p.x - centre));
      float gradient = (1. - smoothstep(.14, 1., p.y)) * smoothstep(.0, .08, p.y);
      float density = smoothstep(.24, .72, .64 * curl.r + .36 * billows);
      diffuseColor.a *= edge * gradient * density * mix(.76 * (1. - climate.x), .87, rise);
      // Lit from all sides, a little more towards the sun.
      outgoingLight = diffuseColor.rgb * (skyLight[2] * .30 + skyLight[3] * .08);
      #include <opaque_fragment>`)};let a=new A(new ut,i,t.length);a.name=n,a.userData.ownsGeo=a.userData.ownsMat=!0,a.frustumCulled=!1;let o=new j;e.effects.push((e,n)=>{let r=n===`high`?340:n===`medium`?185:90;a.count=0;for(let[n,i,s,c,l]of t)(e.x-n)**2+(e.z-s)**2>r**2||a.setMatrixAt(a.count++,o.makeScale(c,l,c).setPosition(n,i,s));a.visible=a.count>0,a.instanceMatrix.needsUpdate=!0}),e.group.add(a)}var i3=`#46e6ff`,a3=`#ff4fa8`,o3=`#ff3b4e`,s3=`#ffb347`,c3=`#4dffb0`,l3=`#9a6bff`,u3=[[`ラーメン`,`RAMEN YORU`,`#ff4056`,`#5a1020`,`tube`,0],[`スシ∝`,`SUSHI KAI`,`#143a5c`,`#e9fbff`,`box`,1],[`カラオケ`,`KARAOKE 88`,`#ffffff`,`#c81e6a`,`box`,3],[`ホテル☾`,`HOTEL TSUKI`,`#4fe3ff`,`#0d3146`,`tube`,1],[`タコヤキ`,`TAKO TAKO`,`#b3170f`,`#ffd23c`,`box`,0],[`カフェ☕`,`KISSA AKARI`,`#ff9a4d`,`#3c1d10`,`tube`,0],[`ゲーム♣`,`ARCADE ZERO`,`#59ffb4`,`#0f3a33`,`tube`,2],[`クスリ`,`KUSURI 24`,`#ffffff`,`#11895a`,`box`,1],[`ネオンバー`,`NEON BAR`,`#ff5fc4`,`#3a1046`,`tube`,3],[`ヤキトリ`,`TORI HACHI`,`#fff2d8`,`#b8301c`,`box`,0],[`マンガ★`,`MANGA NEKO`,`#201430`,`#ffe14d`,`box`,2],[`夜市`,`NACHTMARKT`,`#ffb340`,`#3b1a08`,`tube`,0],[`ネコ☻`,`NEKO CAFE`,`#fff6ee`,`#e2577c`,`box`,3],[`酒`,`SAKE KURA`,`#ffcf70`,`#14251d`,`tube`,0],[`ソバ♨`,`SOBA NINE`,`#2b1a12`,`#f6e6c4`,`box`,0],[`レコード♪`,`VINYL ROOM`,`#a98bff`,`#1d1440`,`tube`,2],[`茶`,`HOSHI TEA`,`#f7ffe9`,`#2f7a46`,`box`,1],[`ランドリー`,`WASCHSALON`,`#0f3d63`,`#c9f1ff`,`box`,2]],d3=[`#8d8479`,`#6f7780`,`#94867f`,`#5f6a6c`,`#a39a8c`,`#7c6a64`,`#656077`,`#877d86`],f3=[`#3c5468`,`#4a4f68`,`#35505a`,`#53506a`],p3=(e,t)=>t[Math.floor(e.random()*t.length)];function m3(e,t,n,r,i,{lean:a,far:o}){let[s,c,l,u,d,f]=u3[i],p=e.random,m=r*3.1,h=d3[Math.floor(p()*d3.length)],g=Math.floor(p()*4),_=r>6&&p()<.5?2:0,v=_?Math.floor(r*.55)*3.1:m,y=d===`tube`?l:u;if(e.style=g,e.box(`#5c5a60`,t,-16.8,-1.2,n,32.4,15,`flats`),e.style=f,e.box(`#4b464a`,t,2.25,-.45,n-.1,4.5,13.3,`shop`),e.style=g,e.box(h,t,4.6+v/2,-.35,n-.12,v,13.7,`flats`),_&&(e.box(h,t,4.6+(v+m)/2,-1.6,n-.5,m-v,11,`flats`),e.box(`#4d5054`,t,5+v,6.1,n-.3,.8,.22,`concrete`)),n>7&&p()<.55){let r=n*(.3+.12*p()),i=t+(p()-.5)*(n-r)*.7,a=v-(p()<.4?3.1:0);e.style=1+Math.floor(p()*3),e.box(h,i,4.7+a/2,6.7,r,a,1.5,`flats`)}let b=4.6+m;e.box(`#575a5e`,t,b+.35,_?-1.6:-.35,n-(_?.3:-.08),.9,_?11.2:13.9,`concrete`),H(e,c,l,u,t,5.32,7.17,Math.min(n*.86,7.6),1.15,0,!1,{kind:d,power:d===`tube`?2.3:.8}),e.detail(()=>{e.box(`#33363c`,t,4.55,7.2,n-.16,.18,1.7,`metal`),e.box(y,t,4.43,7.98,n-.3,.06,.07,`light`),e.box(`#22252b`,t,5.32,7,Math.min(n*.86,7.6)+.16,1.31,.28,`metal`)},170);let x=p()<.5?-1:1,S=Math.min(v-1.5,5.2+5*p()),C=[...s].length===1?2.3:1.75,w=[[x,S,s,l,u,d,6.4]];if(n>7&&v>12&&p()<.7){let e=u3[Math.floor(p()*u3.length)],t=3.4+2.6*p();w.push([-x,t,e[0],e[2],e[3],e[4],6.6+p()*Math.max(0,v-t-5)])}for(let[r,i,a,o,s,c,l]of w){let u=t+r*(n/2-.42),d=l+i/2,f=7+C/2;for(let t of[-1,1])H(e,a,o,s,u+t*.165,d,f,C,i,t*Math.PI/2,p()<.25,{kind:c,power:c===`tube`?2.5:.85});e.lamp(c===`tube`?o:s,u,5,f+1.6,7+i*.8,15),e.detail(()=>{e.box(`#1d2026`,u,d,f,.3,i+.14,C+.14,`metal`);for(let t of[-.42,.42])e.box(`#3a3e45`,u,d+t*i,6.75,.07,.07,.8,`metal`)},170)}if(e.lamp(f===0?`#ffb070`:f===1?`#ffe9cc`:f===2?`#9fe6ff`:`#ff8fc4`,t,2.6,8.6,n*.8,12),p()<.16){let r=p3(e,[i3,a3,l3,s3]);for(let i of[-1,1])e.box(r,t+i*(n/2-.12),4.8+v/2,6.62,.09,v-.4,.09,`light`);e.box(r,t,4.75+v,6.62,n-.2,.09,.09,`light`)}return e.detail(()=>{let i=Math.max(2,Math.round(n/3.2));for(let o=0;o<r-1;o++)for(let r=0;r<i;r++){if(p()>.34||o*3.1>v-3)continue;let s=t+(r+.5-i/2)*(n-1.2)/i+.4,c=5.1+o*3.1;s4(e,s,c,6.75),a||e.box(`#2a2c30`,s+.3,c+1.4,6.55,.05,2.4,.05)}if(p()<.6){let r=t+(p()<.5?-1:1)*n*.28;e.box(`#8b9094`,r,4.8+v*.5,6.78,.52,v,.5,`metal`),e.box(`#8b9094`,r,4.9+v,6.2,.56,.56,1.7,`metal`)}},85),e.detail(()=>{t4(e,t,b+.8,_?-1.6:-.35,()=>c4(e,n-1,_?10:13,{neon:p()<.15?p3(e,[i3,a3,s3]):null,rich:+!a}))},125),b}var h3=[(e,t)=>{e.style=1,e.box(`#c9ccd0`,t-.62,.98,7.35,1.08,1.9,.78,`gadget`),e.box(`#b52b32`,t+.62,.98,7.35,1.08,1.9,.78,`gadget`),e.box(`#3f4a50`,t+1.62,.5,7.3,.5,.95,.5,`metal`),e.lamp(`#d8f2ff`,t,1.5,9,4,8)},(e,t,n)=>{e.style=4,e.box(`#6c4227`,t,.56,9.3,3.1,1.04,1.35,`planks`),e.box(`#b9b3a6`,t,1.12,9.3,3.4,.1,1.65,`metal`);for(let n of[-1,1])for(let r of[-1,1])e.box(`#51301d`,t+n*1.5,1.45,9.3+r*.72,.09,2.7,.09,`planks`);e.style=0,e.shape(`box`,n,t,2.78,9.3,3.9,.07,2.5,0,.16,0,`cloth`),e.style=2,e.box(n,t,2.36,10.42,3.7,.52,.05,`cloth`),e.box(`#ffd9a0`,t,2.55,9.2,2.7,.06,.1,`light`);for(let n of[-1,0,1])e.shape(`lantern`,n?`#ff5a3c`:`#ffd08a`,t+n*1.25,2.12,10.62,.46,.56,.46,0,0,0,`lantern`);for(let n of[-.8,.1])e.shape(`pole`,`#a9adb0`,t+n,1.34,9.15,.52,.36,.52,0,0,0,`metal`);for(let n of[.55,.9,1.25])e.shape(`pole`,`#dcd3c2`,t+n,1.24,9.6,.22,.14,.22,0,0,0);e.lamp(`#ffb468`,t,2.2,9.6,9,11),e.steam(t,1.3,9.2)},(e,t,n)=>{for(let r of[-1.3,1.3]){e.box(`#8f5c35`,t+r,.72,9.2,1.15,.06,.75,`planks`),e.box(`#3b3e43`,t+r,.36,9.2,.1,.7,.1,`metal`);for(let i of[-1,1])e.style=4,e.box(i>0?n:`#c9a13a`,t+r+i*.2,.22,9.2+i*.85,.42,.42,.42,`gadget`,.2*i);e.shape(`pole`,`#ffe2ae`,t+r,.86,9.2,.1,.22,.1,0,0,0,`light`)}},(e,t)=>{e.style=2,e.box(`#7f8a86`,t-.7,.72,7.35,1.3,1.42,.6,`gadget`),H(e,``,p3(e,[o3,s3,`#30d0c0`,`#ffe0a0`]),p3(e,[`#152040`,`#301040`,`#102a2c`]),t-.7,.95,7.66,.56,.82,0,!1,{kind:`poster`,power:.12,seed:Math.floor(e.random()*4)}),e.box(`#55504a`,t+.9,.3,7.6,1.5,.58,.6,`concrete`);for(let n=0;n<4;n++)e.shape(`rock`,n%2?`#2f5230`:`#3d6a3a`,t+.42+n*.32,.82,7.6,.55,.7+n%2*.2,.5,n,0,0)},(e,t,n)=>{e.shape(`box`,`#2b2622`,t-.8,.62,9.6,.74,1.2,.07,.3,-.16,0,`planks`),H(e,``,`#b02030`,`#f4ead0`,t-.8+.02,.66,9.67,.64,1,.3,!1,{kind:`menu`,power:.35,seed:Math.floor(e.random()*4),tilt:-.16}),e.style=4,e.box(`#a8743f`,t+.7,.24,7.4,.72,.46,.5,`gadget`),e.box(`#8d6a44`,t+.8,.7,7.38,.66,.44,.48,`gadget`,.14),e.box(`#4c7d8c`,t+1.5,.22,7.45,.62,.42,.46,`gadget`,-.1),e.style=0,e.shape(`box`,n,t,3.72,8,3.6,.06,1.9,0,.3,0,`cloth`)}];function g3(e,t,{lean:n}){let r=12.35;e.shape(`pole`,`#6f6a64`,t,5.4,r,.34,10.8,.34,0,0,0,`concrete`),e.box(`#3b3a3a`,t,10,r,.14,.14,2.4,`metal`),e.box(`#3b3a3a`,t,9.2,r,.14,.14,1.9,`metal`),e.shape(`pole`,`#83898c`,t,8,11.83,.66,1.25,.66,0,0,0,`metal`),n||(e.style=2,e.box(`#8f9593`,t,1.9,12.049999999999999,.42,.75,.28,`gadget`),e.box(`#d6d8d4`,t+.2,6.9,r,1,.1,.14,`metal`),e.box(`#ffdcaa`,t+.9,6.86,12.15,.5,.08,.62,`light`))}function _3(e,t){e.box(`#8f8c8a`,0,-.55,9.6,t,1.2,6.5,`paving`),e.box(`#a7a5a0`,0,-.5,12.78,t,1.24,.3,`concrete`),e.box(`#c39a35`,0,.055,11.75,t,.012,.36,`paving`),e.box(`#4a4a4f`,0,-2.6,9,t,3,5.2,`concrete`)}var e6=[`#ff5a3c`,`#ffd08a`,`#ff7a4a`];function t6(e,{base:t,seed:n=0}){let r=10.4+t,i=[0,r,6.7],a=[0,r,31.3],o=1.15;o4(e,i,a,o,`#1b1a1c`);for(let t=1;t<9;t++){let s=t/9,c=2*s-1;e.shape(`lantern`,e6[(t+n)%3],0,r-o*(1-c*c)-.48,i[2]+s*(a[2]-i[2]),.74,.86,.74,0,0,0,`lantern`)}}function n6(e,t,{x:n,y:r,z:i,yaw:a,count:o,start:s=0,open:c=[],low:l=4,high:u=10,deco:d=null}){let f=Math.round(Math.sin(a)),p=Math.round(Math.cos(a)),m=f!==0,h=e.p.store?.light,g=e.random,_=-9,v=[],y=()=>{let e=Math.floor(g()*u3.length);for(;v.includes(e);)e=(e+5)%u3.length;return v.push(e),v.length>7&&v.shift(),e};for(let s=0;s<o;s++){let o=n+s*16*p,v=i-s*16*f;if(c.includes(s)||!e.clear(o,v,20.6))continue;let b=m?26:16,x=m?16:26;if(!t.clear(o,v,b-7,x-7,-.6))continue;t.take(o,v,m?22:16,m?16:22),e.site(o,r,v,a),n4(e,o+f*9.6,v+p*9.6,m?6.6:16,m?16:6.6,r-1.2,r+3)&&_3(e,16),n4(e,o+f*13.9,v+p*13.9,m?2:16,m?16:2,r-1.28,r-.28)&&e.box(`#3b3c40`,0,-.78,13.9,16,1,2,`concrete`);let S={lean:h},C=g(),w=()=>l+Math.floor(g()*(u-l)),T=C<.34?[[0,16]]:C<.58?[[-3.4,9.2],[4.6,6.8]]:C<.82?[[-4.6,6.8],[3.4,9.2]]:[[-5.35,5.3],[0,5.4],[5.35,5.3]];for(let[t,n]of T)m3(e,t,n,w(),y(),S);if(e.detail(()=>{let t=p3(e,[`#b3202c`,`#1f5f7a`,`#c46a1e`,`#2d6a52`]),n=h?[-3]:[-5.4,0,5.2];for(let r of n)g()<.82&&h3[Math.floor(g()*h3.length)](e,r+(g()-.5),t);for(let t=-6.8;t<7;t+=2.3)g()<.5&&e.shape(`lantern`,e6[Math.floor(g()*3)],t,3.92,7.9,.4,.52,.4,0,0,0,`lantern`);g()<.7&&H(e,``,`#b02030`,`#f4ead0`,(g()-.5)*11,1.75,6.24,.9,1.2,0,!1,{kind:`menu`,power:.7,seed:Math.floor(g()*4)})},95),s%2==0){let t=o-7.7*p+f*12.35,n=v+7.7*f+p*12.35;n4(e,t,n,2.6,2.6,r,r+11)&&(e.detail(()=>g3(e,-7.7,S),200),_===s-2&&n4(e,t-16*p,n+16*f,m?2.4:32,m?32:2.4,r+6,r+11)&&e.detail(()=>{for(let[t,n,r]of h?[[10,.8,.9]]:[[10.05,1.1,.8],[10.05,-1.1,1],[9.25,.8,1.1],[9.25,-.8,.95],[7.6,.1,1.3]])o4(e,[-39.7,t,12.35+n*.9],[-7.7,t,12.35+n*.9],r)},170),_=s)}d===`lanterns`&&s%2==1&&n4(e,o+f*19,v+p*19,m?24:1,m?1:24,r+8.2,r+11)&&e.detail(()=>t6(e,{base:0,seed:s}),235)}}function r6(e,t,n){e.site(t,0,n,-Math.PI/2);for(let t of[-1,1])e.box(`#5d5a57`,t*7,.35,0,1.5,1.2,1.5,`stone`),e.shape(`pole`,`#a11d1f`,t*7,5.2,0,.82,9.6,.82,0,0,0,`metal`),e.box(`#d9a441`,t*7,9.3,0,1.05,.34,1.05,`metal`),e.shape(`lantern`,`#ff5a3c`,t*8.1,6.9,0,1.15,1.5,1.15,0,0,0,`lantern`),e.lamp(`#ff8050`,t*6,3,0,16,15);e.box(`#8f1a1c`,0,8.35,0,17.4,.62,.62,`metal`),e.box(`#8f1a1c`,0,10.5,0,16.4,.5,.56,`metal`),e.box(`#241a18`,0,9.42,0,11.6,1.62,.34,`metal`);for(let t of[-1,1])H(e,`NACHTMARKT`,`#ffb340`,`#3b1a08`,1.2,9.42,t*.19,8.4,1.42,t<0?Math.PI:0,!1,{kind:`tube`,power:2.6}),H(e,`夜市`,`#ff4056`,`#3b0a12`,t*-4.4,9.42,t*.19,2.6,1.42,t<0?Math.PI:0,!1,{kind:`tube`,power:2.8});e.shape(`eaves`,`#2f4a4a`,0,11.7,0,19.6,2.1,4.4,0,0,0,`roof`),e.box(`#d9a441`,0,12.75,0,7.6,.26,.4,`metal`);for(let t=-3;t<=3;t++)e.shape(`lantern`,t%2?`#ffd08a`:`#ff5a3c`,t*1.75,7.55,0,.62,.74,.62,0,0,0,`lantern`)}function i6(e,t,n){[`#35e8ff`,`#3fb4ff`,`#6b8bff`,`#a56bff`,`#e055f0`,`#ff4fb0`,`#ff4f6a`].forEach((r,i)=>{e.site(-6+i*18,t,n,Math.PI/2);for(let t of[-1,1]){e.box(`#23262d`,t*6.55,4.9,0,.42,9.9,.7,`metal`);for(let n of[-1,1])e.box(r,t*6.3,4.9,n*.28,.07,9.3,.1,`light`)}e.box(`#23262d`,0,9.95,0,13.5,.42,.7,`metal`);for(let t of[-1,1])e.box(r,0,9.7,t*.28,12.6,.07,.1,`light`);e.lamp(r,0,4,0,16,14)})}function a6(e,t,n,r,i,a,o,s,c=0){if(e.site(t,n,r,i),e.box(`#191b20`,0,o/2,0,a+.7,o+.7,.7,`metal`),e.style=s,e.box(`#ffffff`,0,o/2,.3,a,o,.3,`screen`),e.style=0,c)for(let t of[-1,1])e.box(`#2c2f35`,t*a*.3,-c/2,-.3,.5,c,.5,`metal`);e.lamp(s<4?`#c070ff`:`#ff9050`,0,0,8,a*o*.5,26)}function o6(e,t){t.take(42,-164,32,32),e.site(42,-1,-164),e.style=0,e.box(`#6a625c`,0,-16,0,28,32,28,`flats`),e.box(`#8d8a84`,0,.3,0,29,.9,29,`paving`);for(let t=0;t<20;t++)for(let n of[-1,1])t%2&&e.box(`#a11d1f`,-13.6+t*1.43,1.3,n*13.9,.16,1.2,.16);for(let t of[-1,1])e.box(`#a11d1f`,0,1.8,t*13.9,28,.14,.18);e.box(`#a7a097`,0,1.7,0,18,2.4,18,`stone`);let n=2.9;for(let t=0;t<5;t++){let r=12.4-t*1.55,i=4.5-t*.28;e.style=2,e.box(`#7b2320`,0,n+i/2,0,r,i,r,`flats`);for(let t of[-1,1])for(let a of[-1,1])e.box(`#8e1f1d`,t*r*.5,n+i/2,a*r*.5,.5,i,.5,`metal`);e.box(`#ffc36a`,0,n+i-.5,0,r+1.6,.1,r+1.6,`light`),e.shape(`eaves`,`#35524f`,0,n+i+.75,0,r*1.75,2.9,r*1.75,0,0,0,`roof`);for(let t of[-1,1])for(let a of[-1,1])e.shape(`lantern`,`#ff6a3c`,t*r*.84,n+i-.1,a*r*.84,.62,.86,.62,0,0,0,`lantern`);n+=i+1.15}e.shape(`pole`,`#d9a441`,0,n+3.2,0,.36,7,.36,0,0,0,`metal`);for(let t=0;t<5;t++)e.shape(`disc`,`#d9a441`,0,n+1.6+t*.8,0,1.7-t*.24,.14,1.7-t*.24,0,0,0,`metal`);e.shape(`lantern`,`#ffd27a`,0,n+6.9,0,.8,1,.8,0,0,0,`lantern`)}function s6(e,t){t.take(-181,35,48,16),e.site(-181,-2,35),e.style=1,e.box(`#5c5f66`,0,-16,0,46,31,15,`flats`),e.box(`#8f8c8a`,0,-.3,0,47,.6,16,`paving`);for(let t of[-3.4,3.4])for(let n of[-1,1])e.beam(`#c9d2da`,[n*11,0,t*1.5],[0,26,t*.55],.8,.8,`metal`);e.shape(`disc`,`#aab4bd`,0,26,0,2.6,5.2,2.6,0,Math.PI/2,0,`metal`);let n=e=>e*.06;e.moving((e,t)=>{e.position.set(0,26,0),e.rotation.z=n(t)},()=>{for(let t of[-1.5,1.5]){e.shape(`hoop`,t<0?a3:i3,0,0,t,42,42,12,0,0,0,`light`),e.shape(`hoop`,`#cfd6dc`,0,0,t,39.06,39.06,12,0,0,0,`metal`);for(let n=0;n<16;n++){let r=n*Math.PI*2/16;e.shape(`box`,`#c4ccd4`,Math.sin(r)*21*.5,Math.cos(r)*21*.5,t,.14,21,.14,0,0,-r,`metal`),n%2&&e.shape(`box`,n%4==1?l3:i3,Math.sin(r)*21*.62,Math.cos(r)*21*.62,t*1.08,.16,13.02,.1,0,0,-r,`light`)}}});for(let t=0;t<16;t++)e.moving((e,r)=>{let i=t*Math.PI*2/16-n(r);e.position.set(Math.sin(i)*21,26+Math.cos(i)*21,0)},()=>{e.box(t%2?`#d8dde2`:`#d23f58`,0,-1.35,0,2.3,1,2.5,`metal`),e.box(`#20303c`,0,-.5,0,2.15,.9,2.35,`glass`),e.box(`#ffe6b8`,0,-.08,0,1.9,.06,2.1,`light`),e.box(t%2?`#d8dde2`:`#d23f58`,0,.04,0,2.35,.16,2.55,`metal`)});e.site(-181,-2,43.2),H(e,`MONDRAD☾`,`#46e6ff`,`#0d2a3a`,0,3.4,.3,11,2.2,0,!0,{kind:`tube`,power:2.4}),e.box(`#1b1e24`,0,3.4,0,11.3,2.5,.4,`metal`)}function c6(e){e.site(-24,0,-97,Math.PI);for(let t of[-1,1]){let n=t*8.2;e.box(`#24354e`,n,1.6,0,.8,6.8,.8,`metal`),e.box(i3,n-t*.28,2.27,.43,.12,4.68,.08,`light`),e.box(`#144758`,n+t*1.45,4.98,0,4.4,1.33,.6,`metal`),H(e,`GASSE`,`#9bfff2`,`#0b5663`,n+t*1.45,4.98,.32,4.2,1.2,0,!1,{kind:`tube`,power:2.2})}}var l6=`#58c8ff`,u6=`#ff9a3c`,d6=`#253357`,f6=`#e5f0f5`,p6=(e,t)=>e-t*Math.floor(e/t+.5);function m6(e){if(e.geometries.has(`cab`))return;let t=new gr;t.moveTo(0,.41),t.lineTo(6.4,.54),t.quadraticCurveTo(6.9,1.6,4.7,1.96),t.lineTo(1.72,3.78),t.lineTo(0,3.82);let n=new te(t,{depth:3.28,bevelEnabled:!1,curveSegments:4});e.geometries.set(`cab`,n.translate(0,0,-1.64))}function h6(e){m6(e.p);for(let t of[31,350,670])e.moving((e,n)=>{e.position.x=p6(t-29*n,960)},()=>{for(let t of[-21,-7,7,21])e.box(`#25406e`,t,2.04,0,13.64,3.56,3.3,`carriage`),e.box(`#8f979d`,t,3.94,0,12.9,.3,2.7,`metal`),e.box(u6,t,.98,0,13.68,.1,3.36,`light`),e.box(d6,t,.34,0,14.1,.58,2.6);for(let t of[-1,1])e.shape(`cab`,f6,t*27.8,0,0,1,1,1,t<0?Math.PI:0,0,0,`metal`),e.shape(`box`,`#133054`,t*31.04,2.91,0,3.42,.25,3.31,0,0,-t*.54,`glass`),e.box(t<0?`#fff6bb`:`#ff4258`,t*34.15,1.17,0,.38,.33,2.82,`light`)})}function g6(e){e.site(0,18.85,232),e.box(`#3b4857`,0,-1.08,0,860,1.6,5.7,`concrete`);for(let t of[-1,1])e.box(`#7c929e`,0,-.21,t*1.14,857,.36,.25,`metal`),e.box(l6,0,-.69,t*2.88,850,.21,.12,`light`),e.box(`#6f4436`,t*386,7,0,124,20,24,`brickwork`),e.box(`#4a4e55`,t*386,17.4,0,125,.9,25,`concrete`),e.box(l6,t*324,6.45,0,.3,.28,22,`light`);for(let t=-306;t<=306;t+=36){e.box(`#31485f`,t,-26,0,3.5,51,3.3,`concrete`);for(let n of[-1,1])e.beam(`#5c7e90`,[t,-9,0],[t+n*8.5,-2,0],.91,2.4,`metal`);e.box(`#46525d`,t,3.2,-2.5,.26,7.2,.26,`metal`),e.box(`#46525d`,t,6.3,-1.1,.12,.12,2.9,`metal`),t<306&&(e.box(`#1b1e22`,t+18,5.1,0,36,.03,.03),o4(e,[t,6.3,0],[t+36,6.3,0],1))}h6(e)}function _6(e,t,n){let r=n?`#aa7dff`:`#259cd4`;e.box(`#2c3447`,0,-.73,0,t,1.4,11,`concrete`);for(let n=-t/2;n<=t/2;n+=32)e.box(`#36445b`,n,-16.8,0,2.3,32,4),e.box(r,n,.15,0,13,.18,.27,`light`);for(let i of[-1,1]){e.box(r,0,-.2,i*5.55,t,.21,.17,`light`);for(let r=0;r<16;r++){let a=(r+e.random()*.63)*t/16,o=r%2?`#464564`:`#6e849c`;e.moving((e,r)=>{e.position.set(p6(a+r*i*(15+n*6),t),0,i*2.53)},()=>{e.box(o,0,.71,0,4.5,1.38,1.99,`metal`),e.box(`#f4f8ff`,i*2.29,.71,0,.35,.42,1.91,`light`),e.box(`#ff4141`,-i*2.29,.74,0,.35,.39,1.89,`light`)})}}}var eb=[`NACHTPOST`,`DEPOT NORD`,`SIGNALWERK`,`FRACHT 12`,`UHRENHAUS`,`LAGER 7`,`STELLWERK`,`GLEISBAU`,`KAFFEERÖSTER`,`BAHNHOFSBAR`],tb=[`#7a4636`,`#6b4a3e`,`#5f4338`,`#80604c`,`#6d5a50`];function nb(e,t,n,r,i){let a=e.random,o=r*4.2,s=tb[Math.floor(a()*tb.length)],c=-n/2;e.box(`#54504e`,0,-16.7,c,t,32.6,n,`concrete`),e.style=0,e.box(s,0,o/2-.4,c,t-.2,o,n-.2,`brickwork`),e.box(`#8b8177`,0,o-.1,c,t+.5,.7,n+.5,`concrete`),e.box(`#3b4148`,0,4,.75,t*.86,.16,1.6,`metal`),e.box(u6,0,3.88,1.45,t*.84,.07,.1,`light`),e.lamp(u6,0,3.4,4,26,18);let l=eb[i%eb.length],u=Math.min(t*.7,1.1*l.length+1.4);e.box(`#20262e`,0,5.35,.12,u+.24,1.74,.3,`metal`),H(e,l,i%3?`#ffb45c`:`#7fd0ff`,i%3?`#26170d`:`#0f2231`,0,5.35,.29,u,1.5,0,!1,{kind:i%2?`tube`:`box`,power:i%2?2.2:1.1}),e.detail(()=>t4(e,0,o+.25,c,()=>c4(e,t-1,n-1,{rich:+!e.p.store?.light})),150)}function rb(e,t,n){let r=0;for(let{type:i,x:a,z:o,h:s,rot:c}of n){if(s>4||![`straight`,`boost`,`guardrail`,`bridge`,`checkpoint`,`start`,`finish`].includes(i))continue;let n=c%2==0,l=n?13:23.4,u=n?23.4:13;for(let i of[-1,1]){let c=a*12+(n?i*17:0),d=o*12+(n?0:i*17);e.clear(c,d,l,u)&&t.clear(c,d,l,u,-.2)&&(t.take(c,d,l,u),s>2&&e.random()<.55||(e.site(c-(n?i*6.5:0),s*3,d-(n?0:i*6.5),n?-i*Math.PI/2:i>0?Math.PI:0),nb(e,23.4,13,3+Math.floor(e.random()*3),r++)))}}}var ib=`ABFAHRT|ZIEL|GLEIS
00:04|NORDHAFEN|7
00:11|STERNWARTE|3
00:19|ALTE WERFT|12
00:26|GRENZBERG|5`;function ab(e,t,n,r,i){e.site(t,n,r,i),e.box(`#1a1e24`,0,6,0,13.4,6.8,.7,`metal`),H(e,ib,`#ffc46a`,`#0c1118`,0,6,.38,12.8,6.2,0,!1,{kind:`board`,power:1.2});for(let t of[-1,1])e.box(`#3b4148`,t*4,-15.2,-.1,.5,35.6,.5,`metal`);e.lamp(`#ffb060`,0,2,8,40,24)}var ob=(e,t,n)=>{e.geometries.has(t)||e.geometries.set(t,n())};function sb(e,t,n,r=5){let i=[],a=[],o=(a,o,s)=>{let c=.5-e*a,l=-.5+n*a,u=.5-t*a;for(let e=0;e<40;e++){let t=e/40*Math.PI*2,n=Math.cos(t),a=Math.sin(t),d=(Math.abs(n)**r+Math.abs(a)**r)**(-1/r),f=1-s*(.5+.5*Math.sin(t*7+o*9)*Math.cos(t*4-o*5));i.push(n*d*f*c,o,(l+u)/2+a*d*f*(u-l)/2)}};o(1,.5,0),o(1,.5,0),o(.74,.33,.04),o(.46,.06,.06),o(.18,-.26,.05),o(0,-.5,0);for(let e=1;e<39;e++)a.push(0,e+1,e);for(let e=1;e<5;e++)for(let t=0;t<40;t++){let n=e*40+t,r=e*40+(t+1)%40;a.push(n,r,n+40,r,r+40,n+40)}let s=new I;return s.setAttribute(`position`,new M(i,3)),s.setIndex(a),s.computeVertexNormals(),s}function cb(e){let t=[],n=[];for(let r=0;r<e;r++){let i=r/e*Math.PI*2,a=Math.PI/e*.82;for(let e of[1,-1]){let r=t.length/3;for(let[e,n]of[[.17,-a*.5],[.17,a*.5],[.5,-a],[.5,a]])t.push(Math.cos(i+n)*e,Math.sin(i+n)*e,Math.sign(n)*.035*e*2);e>0?n.push(r,r+2,r+1,r+1,r+2,r+3):n.push(r,r+1,r+2,r+1,r+3,r+2)}}let r=new I;return r.setAttribute(`position`,new M(t,3)),r.setIndex(n),r.computeVertexNormals(),r}function lb(e){ob(e,`mound`,()=>sb(.12,.07,.4)),ob(e,`heap`,()=>sb(.4,.4,.4,2.2)),ob(e,`wheel`,()=>new fr(.44,.06,6,22)),ob(e,`fan`,()=>cb(16))}function ub(e,t,n,r,i,a=`metal`){let o=new E(...n),s=new E(...r).sub(o),c=s.length();e.item.position.copy(o).addScaledVector(s,.5),e.item.scale.set(i,c,i),e.item.quaternion.setFromUnitVectors(new E(0,1,0),s.divideScalar(c)),e.stamp(`pole`,t,a)}function db(e,t,n,r,i,a,{posts:o=2,finish:s=`metal`}={}){let c=(n+r)/2,l=Math.abs(r-n);e.box(t,c,i+1.05,a,l,.07,.09,s),e.detail(()=>{e.box(t,c,i+.55,a,l,.045,.05,s),e.box(t,c,i+.14,a,l,.05,.05,s);let u=Math.max(1,Math.round(l/o));for(let o=0;o<=u;o++)e.box(t,n+(r-n)*o/u,i+.53,a,.06,1.06,.06,s)},130)}function fb(e,t,n,r,i=0,a=!1){e.detail(()=>{if(e.shape(`pole`,t,n,i+(a?.3:.45),r,.6,.9,.6,.4,0,a?Math.PI/2:0,`metal`),!a)for(let a of[.3,.6])e.shape(`pole`,t,n,i+a,r,.63,.035,.63,0,0,0,`metal`)},90)}function pb(e,t,n,r=1,i=0,a=.2){e.detail(()=>{e.box(`#8a6a49`,t,i+r*.36,n,r,r*.72,r*.8,`planks`,a),e.box(`#6d5138`,t,i+r*.72,n,r*1.05,r*.06,r*.86,`planks`,a)},90)}function mb(e,t,n=9.5){let r,i=t.map(([t,r])=>[t,e.ground(t,r)+n,r]);for(let[t,[a,o,s]]of i.entries()){let[c,,l]=i[Math.max(0,t-1)],[u,,d]=i[Math.min(i.length-1,t+1)],f=Math.atan2(u-c,d-l);e.site(a,o-n,s,f),e.shape(`pole`,`#5b4532`,0,n/2-.5,0,.3,n+1.4,.3,0,0,(t%3-1)*.015,`planks`),e.box(`#4f3b2a`,0,n-.62,0,2.5,.15,.13,`planks`),e.detail(()=>{for(let t of[-1,1])e.beam(`#4a4038`,[t*.85,n-.64,.03],[0,n-1.35,.03],.05),e.shape(`pole`,`#5d7a70`,t*1.12,n-.44,0,.11,.22,.11,0,0,0,`glass`);t%4==1&&e.shape(`pole`,`#77756f`,.42,n-1.9,0,.52,.95,.52,0,0,0,`metal`)},150);let p=[-1.12,1.12].map(e=>[a+e*Math.cos(f),o-.32,s-e*Math.sin(f)]);if(t)for(let t of[0,1]){let n=r[t],i=p[t],a=e=>[n[0]+(i[0]-n[0])*e,n[1]+(i[1]-n[1])*e-3.4*e*(1-e),n[2]+(i[2]-n[2])*e];e.site(0,0,0);for(let t=0;t<5;t++)e.beam(`#2c2622`,a(t/5),a((t+1)/5),.035)}r=p}}var hb=`#efdcb8`,gb=`#f6ead2`,_b=`#b8352a`,e8=`#3f9b8e`,t8=`#1d655e`,n8=`#8e4a35`,r8=`#8b9093`,i8=`#2d2f33`,a8=`#7a4630`,o8=`#ffce63`,s8=Math.PI/2;function c8(e,t,n,r,i=18){let[a,o,s=0,c=0]=r,l=n-o/2-2.6;e.shape(`mound`,`#ffffff`,0,-i/2,(o/2+2.6-l)/2,t,i,o/2+2.6+l),e.box(`#b8a58c`,s,-.1,c,a,.34,o,`concrete`),e.box(`#8f8272`,s,-.02,c+o/2-.1,a,.3,.24,`concrete`)}function l8(e,t,n){for(let[r,i,a=1]of n)e.box(`#9a9c98`,r,t+.55*a,i,1.7*a,1.1*a,1.3*a,`metal`),e.detail(()=>{e.shape(`pole`,`#3a3c3e`,r,t+1.13*a,i,+a,.08,+a,0,0,0,`metal`);for(let n of[-1,1])e.box(`#4b4d4e`,r+n*.6*a,t+.06,i,.1,.2,1.2*a);for(let n=0;n<4;n++)e.box(`#5f625f`,r,t+(.28+n*.2)*a,i+.66*a,1.4*a,.06,.03)},130)}function u8(e,t,n){e.box(`#e9e2d2`,t,.98,n,.92,1.56,.62,`metal`),e.box(_b,t,.46,n,.96,.56,.66,`metal`),e.box(_b,t,1.86,n,1,.24,.7,`metal`),e.shape(`pole`,`#ffeec4`,t,2.26,n,.56,.26,.56,0,s8,0,`light`),e.detail(()=>{for(let r of[-1,1])e.box(`#1c2a30`,t,1.42,n+r*.315,.66,.42,.03,`tinted`),e.box(`#d9b54a`,t,1.04,n+r*.32,.66,.16,.03),e.box(i8,t+r*.49,1.1,n,.08,.34,.16,`metal`),ub(e,`#1c1b1b`,[t+r*.52,1,n],[t+r*.74,.42,n+.1],.05,`matte`),ub(e,`#1c1b1b`,[t+r*.74,.42,n+.1],[t+r*.56,1.62,n+.16],.05,`matte`)},95)}function d8(e){e.site(-217,1.9,-153,-s8),c8(e,72,46,[38.5,23]),e.box(hb,0,2.1,-7.6,25,4.2,8.2),e.box(n8,0,.4,-7.55,25.15,.82,8.34,`brick`),e.box(`#38535a`,-4.6,0,-3.4,15.7,7.2,.3,`office`),e.box(hb,-4.6,5,-3.4,15.9,2.9,.36);for(let t of[-12.5,3.35])e.box(gb,t,1.9,-3.32,.34,3.7,.4);e.box(n8,-4.6,.22,-3.34,15.8,.44,.46,`brick`),e.box(`#c9c2ae`,8.2,1.72,-3.42,5.9,3.4,.18,`container`),e.box(_b,8.2,2.5,-3.36,5.92,.34,.18,`container`),e.box(gb,8.2,3.52,-3.38,6.5,.28,.34);for(let t of[5.05,11.35])e.box(gb,t,1.74,-3.38,.28,3.5,.34);e.box(`#b9ad97`,0,4.32,-7.5,25.9,.22,9.1,`concrete`),e.box(_b,0,5.05,-3.18,25.6,1.42,.4),e.box(gb,0,5.84,-3.14,25.8,.18,.56,`metal`),e.box(gb,0,4.28,-3.14,25.8,.14,.56,`metal`);for(let t of[-12.72,12.72])e.box(_b,t,4.85,-7.5,.3,1,8.7);e.box(_b,0,4.85,-11.7,25.6,1,.3),H(e,`COPPER GAS`,`#fff2d0`,`#b8352a`,-4.8,5.06,-2.96,9.8,1.24),H(e,`WERKSTATT`,`#fff2d0`,`#b8352a`,8.2,5.06,-2.96,5.6,.94),H(e,`KALTE GETRÄNKE`,`#1f3d45`,`#f0d9a4`,-12.92,2.6,-7.4,5.6,1.3,-s8),l8(e,4.45,[[-7,-8.4,1.25],[2,-9.2,1],[8.6,-8]]);for(let t of[-3.2,5.2])e.shape(`pole`,r8,t,5,-10.4,.22,1.5,.22,0,0,0,`metal`);ub(e,i8,[11.8,4.4,-11],[11.8,8.9,-11],.07),e.detail(()=>{for(let t=0;t<4;t++)e.box(i8,11.8,7.2+t*.42,-11,1.5-t*.24,.04,.04,`metal`)},140),e.box(`#efe6d2`,0,5.72,4.7,26,.34,11.4,`matte`),e.box(_b,0,6.12,4.7,26.6,.66,12),e.box(o8,0,5.8,4.7,26.72,.1,12.12,`light`),e.box(`#d7cbb4`,0,6.48,4.7,26.2,.1,11.6,`concrete`);for(let t of[-8.6,0,8.6])for(let n of[1.8,7.6])e.box(`#fff0c8`,t,5.53,n,1.7,.06,.62,`light`);for(let t of[-6.6,6.6]){e.box(`#b8ae9c`,t,.14,4.6,1.9,.28,8.4,`concrete`),e.box(`#d8a638`,t,.15,4.6,1.96,.12,8.46);for(let n of[-1,1])e.beam(gb,[t,.2,4.6+n*.5],[t+n*1.9,5.6,4.6+n*.5],.3,.34,`metal`),e.shape(`pole`,`#e0b23c`,t,.72,4.6+n*3.8,.2,.95,.2,0,0,0,`metal`),u8(e,t,4.6+n*2.2)}e.detail(()=>{e.box(`#dfe6e6`,1.6,.95,-2.7,1.5,1.8,.8,`metal`),e.box(`#2f6f9a`,1.6,1.5,-2.28,1.3,.5,.04),e.box(_b,2.9,.98,-2.75,.86,1.86,.74,`metal`),e.box(`#fbe3b2`,2.82,1.22,-2.37,.5,.95,.04,`light`);for(let[t,n]of[[12,4],[12.75,3],[12.4,2]])for(let r=0;r<n;r++)e.shape(`wheel`,`#201f1f`,t,.13+r*.23,-2.4+(t===12.4?.62:0),.72,.72,1.9,0,s8,0);e.box(`#4d5a45`,-15.2,.75,-8.5,2.3,1.4,1.3,`container`),e.box(`#3e4a38`,-15.2,1.5,-8.5,2.4,.1,1.4,`metal`)},120);for(let[t,n]of[[14.4,-3],[15.1,-3.4],[14.6,-4.1]])fb(e,t<14.5?`#3d6f7a`:a8,t,n);fb(e,_b,15.6,-5.4,0,!0),pb(e,14.8,-6.8,1.1),pb(e,-14.3,-6.1,.9,0,.5);for(let t of[3.4,7.8])e.box(gb,-16.6,5.1,t,.34,10.4,.34,`metal`);e.box(_b,-16.6,9,5.6,.8,3.5,6.6,`metal`),e.box(`#25343a`,-16.6,6.35,5.6,.6,1.25,5,`metal`);for(let t of[-1,1]){let n=t*s8;H(e,`COPPER`,`#fff2cf`,`#b8352a`,-16.6+t*.42,9.75,5.6,6.2,1.5,n),H(e,`GAS 24 H`,`#ffce63`,`#8d241c`,-16.6+t*.42,8.1,5.6,6.2,1.5,n),H(e,`OFFEN`,`#ffd980`,`#25343a`,-16.6+t*.32,6.35,5.6,4.7,1.05,n)}for(let t of[7.2,10.8])e.box(o8,-16.6,t,5.6,.9,.1,6.7,`light`);ub(e,o8,[-16.6,10.9,2.3],[-16.6,13.2,6.4],.16,`light`),ub(e,o8,[-16.6,13.2,6.4],[-16.6,10.9,8.9],.16,`light`)}function f8(e){e.site(-268,2.72,-108,s8),c8(e,104,50,[57,24.5]);let t=6.15,n=8*t/2;e.box(`#e5c39a`,0,3.1,-6.2,n*2,6,10.6,`windows`),e.box(n8,0,.32,-6.1,49.36,.66,10.7,`brick`),e.box(`#d8b48a`,0,6.4,-6.2,49.300000000000004,.7,10.7),e.box(`#cdbfa4`,0,6.92,-4.9,51.800000000000004,.34,15.2,`concrete`),e.box(e8,0,6.98,2.78,52,.62,.22,`metal`);for(let t of[-1,1])e.box(e8,t*25.96,6.98,-4.9,.22,.62,15.4,`metal`);e.box(o8,0,6.62,2.72,51.800000000000004,.07,.12,`light`),e.box(`#c6b596`,0,3.12,1,n*2,.24,3.6,`concrete`),e.box(e8,0,3.1,2.86,49.300000000000004,.34,.12,`metal`),db(e,gb,-24.6,n,3.24,2.74,{posts:1.03});for(let n=0;n<=8;n++)e.box(gb,-24.6+n*t,3.4,2.66,.17,6.8,.17,`metal`);for(let n=0;n<8;n++)for(let r of[.02,3.24]){let i=-24.6+(n+.5)*t;e.box(t8,i,r+1.1,-.86,1.62,2.24,.12,`planks`),e.box(gb,i,r+1.14,-.9,1.86,2.4,.1),e.box(`#ffd9a0`,i+1.15,r+2,-.8,.16,.3,.14,`light`),e.detail(()=>{e.box(o8,i-.62,r+1.08,-.78,.07,.07,.08,`metal`),e.box(`#e8dcc0`,i,r+1.72,-.79,.34,.2,.03),e.box(`#a9aaa5`,i+2.2,r+.42,-.7,.92,.46,.42,`metal`),e.box(`#4d4f4f`,i+2.2,r+.42,-.48,.78,.34,.03)},120)}e.box(`#b7835f`,27.1,4.3,-8.4,3.4,8.8,5.2,`stone`),e.box(`#8f8674`,27.1,8.8,-8.4,3.8,.3,5.6,`concrete`);for(let t of[25.1,26.5])e.beam(e8,[t,3.1,1.6],[t,.1,6.6],.14,.34,`metal`);for(let t=0;t<10;t++)e.box(`#a99c86`,25.8,.2+t*.3,6.4-t*.5,1.5,.07,.42,`concrete`);e.box(`#c6b596`,25.8,3.12,.5,2.5,.24,2.6,`concrete`),l8(e,7.1,[[-18,-8,1.2],[-8,-9,1.1],[3,-8,1.2],[14,-9,1.1]]),e.shape(`pole`,`#8c6a48`,-21,8.7,-8,2.6,2.7,2.6,0,0,0,`planks`),e.shape(`cone`,`#5e4632`,-21,10.5,-8,3,1,3,0,0,0,`planks`);for(let n=0;n<=16;n++)e.detail(()=>e.box(`#e8dfca`,-24.6+n*t/2,.08,6.6,.11,.02,4.6),150);for(let n=0;n<16;n++)e.detail(()=>e.box(`#aaa08e`,-24.6+(n+.5)*t/2,.17,4.35,1.7,.16,.2,`concrete`),120);e.detail(()=>{e.box(_b,23.8,.98,-.62,.9,1.86,.74,`metal`),e.box(`#fbe3b2`,23.76,1.2,-.24,.52,.96,.04,`light`),e.box(`#dfe6e6`,22.700000000000003,.8,-.62,1.1,1.5,.8,`metal`)},120);let r=9.4;for(let t of[-3.6,2.6])e.box(`#c56140`,28,6.2,r+t,.5,12.8,.5,`metal`);e.box(t8,28,9.7,r,.9,3.3,9.6,`metal`),e.box(`#a03a30`,28,6.95,9.8,.7,1.6,7.2,`metal`),e.box(`#e7c37e`,28,5.55,10.3,.6,.9,5,`metal`);for(let t of[-1,1])H(e,`MOTEL`,`#ffdf8c`,`#1d655e`,28+t*.47,9.7,r,9.2,2.9,t*s8),H(e,`ZIMMER FREI`,`#ffd8a3`,`#a03a30`,28+t*.37,6.95,9.8,6.9,1.36,t*s8),H(e,`POOL  TV`,`#5c2f22`,`#e7c37e`,28+t*.32,5.55,10.3,4.7,.72,t*s8);for(let t of[8,11.4])e.box(o8,28,t,r,1,.1,9.7,`light`);for(let t=0;t<8;t++){let n=t*Math.PI/8;e.shape(`box`,t%2?`#ffe8b0`:`#ff8a5c`,28,13.4,7,.1,t%2?2.2:3.3,.14,0,n,0,`light`)}ub(e,gb,[28,11.4,7],[28,13.4,7],.16)}var p8=`#7d5f45`,Y=`#6a5140`,m8=`#97795a`,h8=`#7f4227`,g8=`#94694e`,_8=`#4a4442`,ex=`#ffcf8a`,tx=Math.PI/2,nx=(e,t,n,r=.36,i=p8)=>e.beam(i,t,n,r,r,`planks`);function rx(e,t,n,r,i,a,o,s,{lean:c=.5,post:l=.42}={}){let u=(e,l,u)=>{let d=1-(1-c)*u/s;return[t+e*r/2*d,a+(o-a)*u/s,n+l*i/2*d]};for(let t of[-1,1])for(let n of[-1,1])nx(e,u(t,n,0),u(t,n,s),l);for(let t=0;t<s;t++)for(let n of[-1,1])nx(e,u(-1,n,t+1),u(1,n,t+1),l*.8,Y),nx(e,u(n,-1,t+1),u(n,1,t+1),l*.8,Y),nx(e,u(-1,n,t),u(1,n,t+1),l*.5,m8),nx(e,u(1,n,t),u(-1,n,t+1),l*.5,m8),nx(e,u(n,-1,t),u(n,1,t+1),l*.5,m8)}function ix(e,t,n,r,i){e.shape(`wheel`,_8,t,n,r,i,i,i*1.1,0,0,0,`metal`);for(let a=0;a<4;a++)e.shape(`box`,`#5d4a40`,t,n,r,i*.84,.11,.09,0,0,a*Math.PI/4,`metal`);e.shape(`pole`,`#2f2b2a`,t,n,r,.5,1.3,.5,0,tx,0,`metal`)}function ax(e,t,n,r,i,a,o,{color:s=g8,rise:c=1.7,foot:l=1,doors:u=1}={}){e.box(s,t,n+a/2,r,i,a,o,`container`),e.box(`#8b6a54`,t,n+l/2-.2,r,i+.3,l+.4,o+.3,`stone`);let d=Math.atan2(c,o/2),f=Math.hypot(c,o/2)+.55;for(let s of[-1,1])e.shape(`box`,`#6e4a38`,t,n+a+c/2-.06,r+s*(o/4+.16),i+1.1,.13,f,0,s*d,0,`container`);e.box(`#573a2d`,t,n+a+c+.04,r,i+1.1,.14,.5,`metal`);for(let l=0;l<4;l++){let u=o*(1-(l+.5)/4);for(let o of[-1,1])e.box(s,t+o*(i/2-.06),n+a+c*(l+.5)/4,r,.12,c/4+.02,u,`container`)}for(let s of[-1,1])for(let c of[-1,1])e.box(Y,t+s*i/2,n+a/2,r+c*o/2,.26,a,.26,`planks`);e.box(Y,t,n+a,r+o/2+.02,i+.2,.26,.2,`planks`);for(let a=0;a<u;a++){let s=t+(a-(u-1)/2)*i/u;e.box(`#4e3a2d`,s,n+1.6,r+o/2+.06,2.5,3.2,.12,`planks`),e.beam(m8,[s-1.1,n+.2,r+o/2+.15],[s+1.1,n+3,r+o/2+.15],.2,.07,`planks`),e.box(ex,s,n+3.75,r+o/2+.34,.3,.22,.3,`light`),e.box(_8,s,n+3.92,r+o/2+.3,.56,.07,.56,`metal`)}e.detail(()=>{for(let s=0;s<Math.floor(i/3.4);s++){let c=t-i/2+1.7+s*3.4;a>4.4&&(e.box(`#d3b26c`,c,n+a-.95,r+o/2+.02,1.3,.86,.07,`light`),e.box(Y,c,n+a-.95,r+o/2+.06,.09,.9,.07),e.box(Y,c,n+a-.5,r+o/2+.06,1.44,.09,.09))}},170)}function ox(e,t,n,r,i){for(let a of[-1,1])e.box(`#6b5448`,(t+n)/2,r+.19,i+a*.42,n-t,.14,.08,`metal`);e.detail(()=>{for(let a=t+.3;a<n;a+=.85)e.box(Y,a,r+.07,i,.22,.13,1.45,`planks`)},110)}function sx(e,t,n,r,i){e.box(h8,t,n+.95,r,1.9,.86,1.12,`metal`),e.box(_8,t,n+1.38,r,2,.08,1.22,`metal`),e.box(`#33302f`,t,n+.46,r,1.7,.14,.8,`metal`);for(let i of[-1,1]){for(let a of[-1,1])e.shape(`pole`,`#2b2928`,t+i*.56,n+.42,r+a*.46,.44,.09,.44,0,tx,0,`metal`);e.box(_8,t+i*.5,n+.95,r,.09,.9,1.2,`metal`)}if(i)for(let i=0;i<3;i++)e.shape(`block0`,`#e8c9a0`,t-.5+i*.5,n+1.42,r+(i%2-.5)*.3,.8,.55,.75,i)}function cx(e){e.site(-6,0,-39),e.shape(`mound`,`#ffffff`,3,-8.6,-4,76,17.2,46),rx(e,0,-2,9.4,8.2,0,22,4,{lean:.5}),e.box(Y,0,22.2,-2,6.6,.3,6.4,`planks`);for(let t of[-1,1]){nx(e,[2.2,21.6,-2+t*2.1],[14.2,0,-2+t*4.6],.46),nx(e,[6.2,14.4,-2-t*2.9],[10.2,7.2,-2+t*3.8],.24,m8),ix(e,.4,24.3,-2+t*1.25,3.7);for(let n of[-1.7,2.5])nx(e,[n,22.2,-2+t*2.4],[n*.7,25.6,-2+t*1.9],.28);ub(e,`#2b2726`,[1.9,25.2,-2+t*1.25],[20.2,3.4,-2+t*.8],.07)}nx(e,[10.2,7.2,-5.9],[10.2,7.2,1.9],.3,Y),e.shape(`box`,`#6e4a38`,-1,27,-2,4.6,.12,6.4,0,0,.3,`container`),e.shape(`box`,`#6e4a38`,2.5,27,-2,3.4,.12,6.4,0,0,-.42,`container`);for(let t of[5.6,11.1,16.5])e.detail(()=>e.box(ex,3.6-t*.05,t-.5,1.6-t*.04,.26,.26,.26,`light`),235);e.lamp(`#ffb866`,0,9,3,22,24),e.box(h8,0,2,-2,2.6,3.4,2.4,`metal`);for(let t of[-.9,-.3,.3,.9])e.box(`#2c2623`,t,1.9,-.76,.12,2.8,.06,`metal`);ax(e,24,0,-2,11,4.8,8.2,{rise:2.1,doors:2}),e.shape(`pole`,h8,27.4,9.4,-4,.8,6.6,.8,0,0,0,`metal`),e.shape(`pole`,_8,27.4,12.8,-4,1.1,.3,1.1,0,0,0,`metal`),rx(e,-14,5.5,6.4,6.4,0,4.6,1,{lean:1,post:.46}),e.box(p8,-14,7.2,5.5,7,5,7,`planks`);for(let t of[-17.4,-14,-10.6])for(let n of[1.94,9.06])e.box(Y,t,7.2,n,.34,5.4,.22,`planks`);e.shape(`box`,`#6e4a38`,-14,10.5,5.5,8,.14,8.4,0,0,.1,`container`),e.shape(`box`,_8,-14,4,9.4,1.8,.16,3.4,0,.62,0,`metal`);for(let t of[-.85,.85])e.shape(`box`,_8,-14+t,4.24,9.4,.1,.6,3.4,0,.62,0,`metal`);nx(e,[-4.2,12.2,-1],[-10.8,9.6,3.6],.5,Y),nx(e,[-4.2,12.2,-3],[-10.8,9.6,1.6],.5,Y),ox(e,-23,32,.02,11);for(let[t,n]of[[-14.2,!0],[-11.6,!0],[6.5,!1],[13,!0]])sx(e,t,.02,11,n);e.box(Y,-23.2,.7,11,.4,1.3,1.8,`planks`);for(let t of[-1,1])e.beam(Y,[31,-.1,11+t*.7],[52,-.1,11+t*.7],.4,.5,`planks`);ox(e,32,52,.02,11);for(let t of[36,43.5])rx(e,t,11,2.2,5.4,-16,-.35,3,{lean:.55,post:.36});for(let[t,[n,r]]of[[-2,7.2],[-7,8],[-11.4,8.4]].entries()){let i=55.5+1.2*t,a=9-9.4*t,o=14.5-1.6*t,s=n+r;ax(e,i,n-6,a,o,r+6,9.2,{color:[`#b08c70`,`#a9714f`,`#9c8272`][t],rise:2.2,foot:2,doors:0});for(let n of[-1,1])for(let r=0;r<4;r++){let c=a-3.3+r*2.2,l=(r*5+t+n)%4==0;e.box(`#5d4435`,i+n*(o/2+.02),s-1.7,c,.14,1.7,1.7,`planks`),e.box(l?`#a9704c`:`#5b6c70`,i+n*(o/2+.06),s-1.7,c,.12,1.4,1.4,l?`metal`:`glass`),l||e.detail(()=>{e.box(`#4b382c`,i+n*(o/2+.12),s-1.7,c,.06,1.4,.07),e.box(`#4b382c`,i+n*(o/2+.12),s-1.7,c,.06,.07,1.4)},150)}for(let t of[-3.4,1.8])e.shape(`pole`,`#8d8078`,i+t,s+2.4,a,.7,1.5,.7,0,0,0,`metal`),e.shape(`cone`,`#6e4a38`,i+t,s+3.35,a,1.2,.5,1.2,0,0,0,`metal`);e.box(Y,i-o/2-.5,n+1,a+1.4,.9,.16,3.4,`planks`),e.box(`#4a372b`,i-o/2-.05,n+2.2,a+1.4,.14,2.3,1.3,`planks`),e.box(ex,i-o/2-.3,n+3.7,a+1.4,.22,.26,.26,`light`)}e.shape(`pole`,h8,60,6.4,-9,1.1,21,1.1,0,0,0,`metal`);for(let t of[2,9,15.6])e.shape(`pole`,`#573325`,60,t,-9,1.2,.3,1.2,0,0,0,`metal`);ub(e,h8,[48,.5,4],[49,-6.4,-11],.7),rx(e,27.6,-13.4,4.6,4.6,0,6.6,2,{lean:.86}),e.shape(`pole`,`#8d6d4e`,27.6,8.5,-13.4,4.7,3.8,4.7,0,0,0,`planks`);for(let t of[7.2,8.6,9.9])e.shape(`pole`,_8,27.6,t,-13.4,4.78,.1,4.78,0,0,0,`metal`);e.shape(`cone`,`#5f4836`,27.6,11.1,-13.4,5.4,1.4,5.4,0,0,0,`planks`),e.shape(`heap`,`#e8c39b`,12,-9.5,-33,46,12,30,.3),e.shape(`heap`,`#d8a887`,-14,-11,-28,22,8,20,1);for(let t=0;t<46;t++){let t=-22+52*e.random(),n=e.random()<.5?-8-12*e.random():13.4+3*e.random(),r=.3+1.1*e.random()**2;e.detail(()=>e.shape(`block0`,`#f3d9bb`,t,r*.3,n,r*1.7,r,r*1.3,e.random()*6),110)}for(let[t,n]of[[17.4,5.4],[18.1,6.1],[17.2,6.4]])fb(e,t>18?`#365a61`:h8,t,n);pb(e,20.4,6.2,1.2),pb(e,21.8,5.6,.9,0,.8),e.detail(()=>{for(let t=0;t<7;t++)e.box(t%2?m8:p8,-5.5,.16+Math.floor(t/3)*.26,13+t%3*.4,5,.24,.3,`planks`,.03*t)},120);for(let t of[-4.4,4.4])e.box(p8,t,2.4,15.2,.46,5.4,.46,`planks`);e.box(Y,0,5.2,15.2,11,.42,.42,`planks`),e.box(`#5b3427`,0,4.1,15.2,7.8,1.5,.2,`planks`),H(e,`ALTE MINE 08`,`#f3cf97`,`#5b3427`,0,4.1,15.32,7.6,1.36);for(let t of[-4.4,4.4])e.box(ex,t,4.9,15.5,.3,.3,.22,`light`)}function lx(e,t,n,r,i){let a=e.ground(t,n)-.2;e.site(t,a,n,i);let o=(e,t,n)=>[e*(1.5-1.25*n),r*n,t*(1.5-1.25*n)];for(let t of[-1,1])for(let n of[-1,1])e.beam(`#8d8f8c`,o(t,n,0),o(t,n,1),.1,.1,`metal`);for(let t=0;t<4;t++)for(let n of[-1,1]){let r=t/4,i=(t+1)/4;e.beam(`#7b7d7a`,o(-1,n,i),o(1,n,i),.07,.07,`metal`),e.beam(`#7b7d7a`,o(n,-1,i),o(n,1,i),.07,.07,`metal`),e.beam(`#7b7d7a`,o(-n,n,r),o(n,n,i),.05,.05,`metal`),e.beam(`#7b7d7a`,o(n,n,r),o(n,-n,i),.05,.05,`metal`)}e.box(`#6f7270`,0,r+.3,0,.34,.5,1.1,`metal`),e.box(`#6f7270`,0,r+.35,-1.7,.08,.08,2.6,`metal`),e.box(`#b8432f`,0,r+.5,-3.1,.05,1.2,1.5,`metal`),e.shape(`pole`,`#8f6f52`,2.7,.75,.6,2.6,1.3,2.6,0,0,0,`planks`),e.moving((e,t)=>{e.position.set(0,r+.35,.72),e.rotation.z=-.9*t-.4*Math.sin(t*.31)},()=>{e.shape(`fan`,`#a9aeac`,0,0,0,4,4,4,0,0,0,`metal`),e.shape(`wheel`,`#868a88`,0,0,0,3.1,3.1,.5,0,0,0,`metal`)})}var ux={butte:[113.8,82.6,93.5],mesa:[189.9,55.7,122.2],needle:[49.3,75,44.6],ledge:[60.9,19.4,27.4],arch:[59.9,32.7,18.3]},dx=`boulder2-lean`,fx=[2.24,6.2,.75];function px(e){let{p:t}=e,n=Object.keys(ux),r=n.map(e=>e+`-lean`);for(let e of[...n,...r,`saguaro0`,`saguaro0-lean`,`yucca`,`block0`])t.geometries.has(e)||t.geometries.set(e,t.scan(e,`canyon`));let i=e_(t,`canyon`,`sandstone`,{relief:`canyon.d`}),a=e_(t,`canyon`,`sandstone`),o=e_(t,`canyon`,`cactus`,{tone:!0});e.skin(n,i),e.skin(r,i,{shadow:!1}),e.skin([dx,`mound`,`heap`],a),e.skin([`block0`],e_(t,`canyon`,`sandstone`,{tone:!0})),e.skin([`saguaro0`],o),e.skin([`saguaro0-lean`,`yucca`],o,{shadow:!1})}function mx([e,,t],n,r){let i=Math.abs(Math.cos(r)),a=Math.abs(Math.sin(r));return[n*(e*i+t*a),n*(e*a+t*i)]}function hx(e,t,n,r,i,a,o,{far:s=!1,tall:c=1,tint:l=`#ffffff`}={}){let[u,d,f]=ux[t];if(!e.clear(n,i,...mx(ux[t],a,o)))return!1;e.site(n,r,i,o);let p=t=>()=>e.shape(t,l,0,d*a*c/2,0,u*a,d*a*c,f*a);return s?p(t+`-lean`)():t===`arch`?p(t)():e.graded(t===`ledge`?90:200,p(t),p(t+`-lean`)),!0}function gx(e){for(let[t,n,r,i,a,o]of[[`mesa`,-34,97,1,.12],[`butte`,152,2,.98,1.75],[`butte`,14,-166,.98,.2,1.08],[`needle`,154,-84,.95,.6],[`arch`,-150,-28,1.5,.5],[`needle`,-108,28,.8,2.2,.9],[`needle`,-334,-168,1.25,.3],[`needle`,-352,-118,.95,1.9,.86],[`needle`,-322,-92,.75,1.1,.8],[`butte`,-352,18,1.02,2.5],[`mesa`,-262,188,.8,.8,1.2],[`butte`,-34,300,1,1.2],[`mesa`,212,268,.9,.4,1.25],[`butte`,330,118,1.05,.9,1.05],[`needle`,298,20,1,0],[`butte`,326,-96,.92,2.9],[`mesa`,208,-268,.9,2.8,1.2],[`needle`,34,-272,1.1,1.4],[`butte`,-70,-300,.9,.4]])hx(e,t,n,-17,r,i,a,{tall:o});for(let t=0;t<26;t++){let n=t*2.4+.3,r=455+270*e.random();hx(e,[`butte`,`mesa`,`butte`,`needle`][t%4],Math.cos(n)*r,-22,Math.sin(n)*r,.9+.75*e.random(),n*3.1,{far:!0,tall:1+.35*e.random()})}}function _x(e){for(let t=0;t<170;t++){let t=e.random()*590-300,n=e.random()*540-275,r=e.ground(t,n);if(r<-12)continue;let i=.28+.5*e.random(),a=e.random()*6.28;if(hx(e,`ledge`,t,r-5.5*i-1,n,i,a,{tall:.8+.6*e.random()}))for(let r=0;r<9;r++){let a=e.random()*6.28,o=i*(9+24*e.random());e5(e,t+Math.cos(a)*o,n+Math.sin(a)*o,.5+1.7*e.random()**2,r)}}for(let t=0;t<1500;t++)e5(e,...r5(e,1.5,34),.25+2.6*e.random()**4,t)}function e5(e,t,n,r,i){if(!e.clear(t,n,r*2.6))return;e.site(t,e.ground(t,n)+r*.12,n,e.random()*6.28);let a=r>1.3?dx:`block0`;e.detail(()=>e.shape(a,`#ffffff`,0,0,0,r*1.6,r*1.05,r*1.25,0,.1,.15),r>1.3?235:r>.7?120:60)}function t5(e,t,n,r){if(!e.clear(t,n,4))return;let[i,a,o]=fx,s=r/a;e.site(t,e.ground(t,n)-.1,n,e.random()*6.28);let c=t=>()=>e.shape(t,`#ffffff`,0,r/2,0,i*s*1.15,r,o*s*1.15);e.graded(60,c(`saguaro0`),c(`saguaro0-lean`))}function n5(e){for(let[t,n]of[[-253,-182],[-250,-163],[-227,-109],[-252,-53],[-226,-40],[-254,-13],[-229,24],[-138,87],[-155,132],[-80,190],[90,184],[205,90],[218,33],[243,12],[207,-86],[94,-137],[18,2],[-97,-116],[-132,-178]])t5(e,t,n,5+e.random()*2.7);let t=()=>[e.random()*580-290,e.random()*540-275],n=(e,t)=>e<-194&&t<-61||Math.abs(e)<85&&t>-84&&t<-20;for(let r=0;r<90;r++){let[r,i]=t();n(r,i)||e.detail(()=>t5(e,r,i,3+e.random()*4))}for(let r=0;r<130;r++){let[r,i]=t();!n(r,i)&&e.clear(r,i,5)&&e.plant(`quiver`,r,e.ground(r,i)-.1,i,3.4+3.6*e.random(),{variants:1})}for(let r=0;r<2600;r++){let[i,a]=r%4?r5(e,1.8,40):t(),o=e.ground(i,a);if(!n(i,a)&&e.clear(i,a,2.4)){if(r%5)e.plant(`bush`,i,o-.05,a,.5+e.random()**2,{variants:3,warm:.7});else{let t=.6+.9*e.random();e.site(i,o,a,e.random()*6.28),e.detail(()=>e.shape(`yucca`,`#ffffff`,0,.42*t,0,1.74*t,.95*t,1.54*t),80)}}}}function r5(e,t,n){let r=e.roads[Math.floor(e.random()*e.roads.length)],i=e.random()*6.28,a=t+(n-t)*e.random()**1.6,o=(r.minX+r.maxX)/2,s=(r.minZ+r.maxZ)/2;return[o+Math.sign(Math.cos(i))*((r.maxX-r.minX)/2+a)*(Math.abs(Math.cos(i))>.7?1:e.random()),s+Math.sign(Math.sin(i))*((r.maxZ-r.minZ)/2+a)*(Math.abs(Math.cos(i))>.7?e.random():1)]}var i5=`#d72830`,a5=`#545b65`,o5=`#e9f2f6`,s5=`#7d4c34`,c5=Math.PI/2;function l5(e){e.geometries.has(`tarn`)||(e.geometries.set(`tarn`,new mt(.5,40).rotateX(-c5)),e.geometries.set(`dome`,new _e(.5,20,9,0,Math.PI*2,0,c5)))}function u5(e,t,n,r){let i=e.ground(t,n);i<-6||i>12.4||!e.clear(t,n,r*.5)||e.plant(`fir`,t,i-.12,n,r*1.18,{variants:3})}function d5(e,t,n,r,i,a){let o=e.ground(t,n)+.5;e.site(t,o,n,r),e.box(`#d9cdb4`,0,-4.5,0,14,15.1,11,`plaster`),e.box(`#8d8a82`,0,-5.6,0,14.3,13.4,11.3,`stone`);let s=(i+1)*3;e.box(s5,0,3+1.5*i,0,14.4,i*3,11.4,`planks`);for(let t=0;t<=i;t++){for(let n of[-5,-1.67,1.67,5]){e.box(`#e6dcc6`,n,t*3+1.7,5.73,1.72,2,.16),e.box(`#5c8795`,n,t*3+1.7,5.79,1.44,1.72,.14,`glass`);for(let r of[-1,1])e.box(a,n+r*1.24,t*3+1.7,5.8,.7,1.84,.09,`planks`);e.detail(()=>{if(e.box(`#efe7d6`,n,t*3+1.7,5.88,.055,1.72,.05),e.box(`#efe7d6`,n,t*3+2,5.88,1.44,.055,.05),e.box(`#cfc4ab`,n,t*3+.66,5.9,1.95,.09,.36),t){e.box(`#5a3d2c`,n,t*3+1.02,7.36,2.1,.2,.26,`planks`);for(let r=0;r<5;r++)e.shape(`rock`,r%2?i5:`#d8646a`,n-.8+r*.4,t*3+1.23,7.38,.44,.34,.4,r,0,0);e.shape(`rock`,`#4c6a35`,n,t*3+1.1,7.42,2,.24,.42)}},98)}if(t){e.box(`#5f4130`,0,t*3+.1,6.5,15.28,.16,1.75,`planks`),e.box(`#6f4a33`,0,t*3+1.06,7.26,15.28,.1,.14,`planks`),e.box(`#6f4a33`,0,t*3+.3,7.26,15.28,.08,.1,`planks`);for(let n=-3;n<=3;n++)e.box(`#5a3d2c`,n*2.5,t*3-.1,6.5,.22,.26,1.7,`planks`);e.detail(()=>{for(let n=0;n<38;n++)e.box(n%2?`#7b5238`:`#6a4631`,-7.4+n*.4,t*3+.68,7.26,.19,.7,.05)},90)}}for(let t of[-1,1]){e.shape(`box`,a5,t*4.35,s+1.52,.4,10.1,.2,15.4,0,0,-t*.435,`roof`),e.shape(`box`,`#6b4a35`,t*4.35,s+1.36,.4,9.9,.16,15,0,0,-t*.435,`planks`);for(let n of[-7.2,8])e.shape(`box`,`#7a5439`,t*4.35,s+1.42,n,10.1,.34,.12,0,0,-t*.435,`planks`);e.detail(()=>{for(let n=0;n<6;n++)e.shape(`box`,`#5c3f2d`,t*4.35,s+1.18,-6.4+n*2.75,9.8,.2,.17,0,0,-t*.435)},130)}e.box(`#5a5a58`,0,s+3.55,.4,.5,.16,15.4),e.box(`#c9bfa9`,3.4,s+2.7,-2.4,.96,2.6,1,`stone`),e.box(`#6d6a64`,3.4,s+4.05,-2.4,1.2,.12,1.24);for(let t=0;t<6;t++)e.box(s5,0,s+.22+t*.5,0,11.6-t*2.1,.52,11.4,`planks`);e.box(`#5c8795`,0,s+1.2,5.75,1.1,1.1,.1,`glass`),e.detail(()=>{for(let t=0;t<=i;t++)for(let n of[-1,1])for(let r of[-3.2,0,3.2])e.box(`#e6dcc6`,n*7.23,t*3+1.8,r,.12,1.9,1.66),e.box(`#506785`,n*7.27,t*3+1.8,r,.12,1.62,1.38,`glass`),e.box(`#efe7d6`,n*7.35,t*3+1.8,r,.04,1.62,.05)})}function f5(e){for(let t=0;t<11;t++){let n=-209+t*22;d5(e,n,-262-e.random()*6,.21,t%3?2:1,t%3?`#477d59`:i5),t<4&&d5(e,n,-216+e.random()*6,Math.PI-.24,1,i5)}e.site(-73,-1,-215,-c5),e.box(`#eed8a4`,0,.5,0,9,13.4,22,`concrete`),e.box(`#f2deaf`,0,6.53,7,5.73,22.84,5.73),e.shape(`cone`,`#43665e`,0,24.18,7,8.8,12.8,8.8),e.shape(`disc`,`#ffeec7`,0,14.6,9.98,3.76,.16,3.76,0,c5),e.beam(a5,[0,14.6,10.1],[1.2,15.3,10.1],.17),e.beam(a5,[0,14.6,10.1],[-.35,15.49,10.1],.19),e.box(s5,0,2.54,11.17,2.62,5.32,.42),e.box(`#ecbf57`,0,30.66,7,.19,2.92,.19,`metal`),e.box(`#ecbf57`,0,31.12,7,1.83,.22,.22,`metal`);for(let t of[-1,1])e.shape(`box`,`#734036`,t*2.58,8.44,0,6.2,.47,23.5,0,0,-t*.55),e.box(`#394351`,0,11.53,7+t*2.91,2.27,1.78,.23);for(let t of[-8,-3,2,7])e.box(`#315775`,0,3.78,t,9.22,4.21,1.72,`glass`)}function p5(e){e.site(0,0,0),e.shape(`tarn`,`#16878d`,-10,-4.8,-167,322,1,127,0,0,0,`lake`);for(let[t,[n,r,i,a]]of[[-66,-96,44,34],[-43,-92,69,35],[-18,-90,56,43],[6,-88,34,31],[25,-89,22,28]].entries()){for(let o of[0,Math.PI])e.site(n,i/2-15,r,o),e.shape(t%2?`crag1`:`crag0`,`#8f938c`,0,0,5,a*1.18,i,22,0,0,0,`stone`);e.site(0,0,0),e.shape(`boulder`+t%4,`#878b84`,n,i*.42-15,r,a*.98,i*1.02,30,t*1.3,0,0,`stone`),e.shape(`boulder`+(t+2)%4,`#7f847c`,n,i-17,r,a*1.05,11,30,t*2.1,0,0,`stone`);for(let a of[-10,0,10])e.shape(`boulder`+(t+1)%4,`#858983`,n+a,i*.12-9,r-13,13.6,7+i*.3,13,a+t,0,.12,`stone`);for(let o=0;o<3;o++){let s=(o-1)*a*.3;e.plant(`fir`,n+s,i-13.5,r+3*Math.sin(o*2.4+t),5+e.random()*6,{variants:3})}}for(let[t,n,r,i]of[[-45,-106,59,9.6],[-38,-107,58,3.8],[-26,-105,46,5.9]])e.shape(`box`,`#d9ebf1`,t,-5+r/2,n-2,i,r+.45,4.2,.21,.08,0,`falls`),e.shape(`rock`,`#dcecf0`,t,-4.81,n-5,i*1.8,2.3,9,0,0,0,`falls`);r3(e,[[-43,-5,-114,23,9.6],[-28,-5,-112,17,7.6]],`mist`)}function m5(e){let t=e=>37-19*e-28*e*(1-e);e.site(0,0,-124);for(let n of[0,1]){let r=(n-.5)*246,i=t(n);e.box(`#737982`,r,i/2-9,0,12,i+12,12,`concrete`),e.box(`#5c6873`,r,i-1,0,16,8.32,13.8,`windows`),e.box(i5,r,i+3,0,17.1,1.25,14.21,`metal`)}for(let n of[-1,1]){let r=e=>[(e-.5)*246,t(e),n*3.28];for(let t=0;t<30;t++)e.beam(`#303940`,r(t/30),r((t+1)/30),.11)}for(let n=0;n<12;n++)e.moving((e,r)=>{let i=(n/6+r*.025)%2,a=i<1?i:2-i;e.position.set((a-.5)*246,t(a),i<1?3.28:-3.28),e.rotation.z=.031*Math.sin(r*1.53+n)},()=>{e.box(a5,0,-.82,0,.22,1.82,.25),e.box(i5,0,-3.66,0,4.42,3.43,3.45),e.box(`#145376`,0,-3.04,0,4.56,1.91,3.57,`glass`),e.box(`#423d40`,0,-3.06,0,.12,2,3.6),e.box(o5,0,-4.67,0,.32,.97,3.49),e.box(o5,0,-4.67,0,.99,.31,3.49),e.box(a5,0,-1.8,0,4.57,.23,3.54,`metal`)})}function h5(e){e.site(-28,20,190,2.35),e.shape(`taper`,`#7b8284`,0,-16,0,40,34,40,-2.35,0,0,`stone`),e.shape(`disc`,o5,0,6.4,0,24,11.4,24,0,0,0,`concrete`),e.shape(`disc`,`#174269`,0,9.63,0,24.35,2.15,24.35,0,0,0,`glass`),e.shape(`disc`,a5,0,12.33,0,26,.93,26,0,0,0,`metal`),e.shape(`dome`,o5,0,12.73,0,24.8,24.8,24.8);for(let t=0;t<11;t++){let n=t*.149;e.shape(`box`,`#283a4a`,0,12.73+Math.sin(n)*12.36,Math.cos(n)*12.36,4.8,2.03,.4,0,-n,0,`metal`)}e.shape(`disc`,`#afc4ce`,0,22.8,10.3,3.68,11,3.68,0,.82,0,`metal`),e.shape(`disc`,`#193344`,0,26.59,14.36,3.76,.65,3.76,0,.82,0,`glass`),e.box(`#dcd9c5`,-14,4.25,0,13,7,13,`concrete`),e.box(a5,-14,8.11,0,14,.81,14),e.box(`#2f6476`,-14,5.3,0,13.3,2.4,13.2,`windows`);for(let t=0;t<20;t++){let n=t*Math.PI/10;e.box(a5,Math.sin(n)*12.07,9.6,Math.cos(n)*12.07,.16,2.27,.29,`metal`,n)}}function g5(e,t,n){let r=ho(e),i=[],a=[],o=1/(2*t+1.25),s=(e,...t)=>{for(let n of t)i.push(...n),a.push(e(n))};for(let e=-t;e<=t;e++)for(let i=Math.max(-t,-e-t);i<=Math.min(t,-e+t);i++){let a=Math.max(Math.abs(e),Math.abs(i),Math.abs(e+i))/t,c=(e+i/2)*o,l=i*.866*o,u=o*(.5+.07*r()),d=.5-a*a*n*(.35+.65*r())-.1*r(),f=(r()-.5)*.05,p=[(r()-.5)*.9,(r()-.5)*.9],m=.72+.28*r(),h=(t,n)=>{let r=(t+.5)*Math.PI/3+.12*Math.sin(e*5+i*3),a=Math.cos(r)*u,o=Math.sin(r)*u;return[c+a+f*(n+.5),n+(n>-.5?(a*p[0]+o*p[1])*.35:0),l+o]},g=e=>m*Math.min(1,.34+.8*Math.max(0,e[1]+.5)**1.5);for(let e=0;e<6;e++){let t=h(e,-.5),n=h(e+1,-.5),r=h(e+1,d);s(g,t,h(e,d),r,t,r,n),e>0&&e<5&&s(()=>m,h(0,d),h(e+1,d),h(e,d))}}let c=new I;c.setAttribute(`position`,new M(i,3)),c.setAttribute(`shade`,new M(a,1)),c.computeBoundingBox();let{min:l,max:u}=c.boundingBox;return c.translate(-(l.x+u.x)/2,-(l.y+u.y)/2,-(l.z+u.z)/2),c.scale(1/(u.x-l.x),1/(u.y-l.y),1/(u.z-l.z)),c.computeVertexNormals(),c}var _5=`#555261`,e7=`#f39229`,t7=`#ff5d15`,n7=`#acaeae`,r7=`#393342`,i7=Math.PI/2;function a7(e){let{p:t}=e;for(let[e,...n]of[[`columns`,11,2,.62],[`cliff`,23,4,.55]])t.geometries.has(e)||t.geometries.set(e,g5(...n));let n=e_(t,`canyon`,`basalt`,{tone:!0});e.skin([`columns`],n),e.skin([`cliff`],n,{shadow:!1})}function o7(e,t,n,r){let i=5+e.random()*9;if(!e.clear(t,n,i*1.15))return;let a=[-i/2,i/2].flatMap(r=>[-i/2,i/2].map(i=>e.ground(t+r,n+i))),o=Math.min(...a)-1,s=e.ground(t,n)-o+4+r*(.6+e.random()*.5);e.site(t,o,n),e.shape(`columns`,`#ffffff`,0,s/2,0,i,s,i),e.detail(()=>{for(let r=0;r<4;r++){let r=e.random()*6.28,a=i*(.55+.5*e.random()),o=.6+1.5*e.random(),s=t+Math.cos(r)*a,c=n+Math.sin(r)*a;e.clear(s,c,o*3)&&(e.site(s,e.ground(s,c),c,r*3),e.shape(`boulder2-lean`,`#4c4555`,0,o*.2,0,o*1.5,o,o*1.2,0,0,0,`stone`))}},140)}function s7(e){a7(e);for(let t=0;t<30;t++){let n=t*2.4,r=430+e.random()*210,i=r*Math.sin(n),a=r*Math.cos(n),o=70+e.random()*80,s=110+e.random()*90,c=70+e.random()*40,l=Math.abs(Math.cos(n)),u=Math.abs(Math.sin(n));e.clear(i,a,s*l+c*u,s*u+c*l)&&(e.site(i,-22,a,n),e.shape(`cliff`,`#ffffff`,0,o/2,0,s,o,c))}for(let t=0;t<112;t++){let t=e.random()*657-330,n=e.random()*605-304;t<-202&&n<142&&n>-135||o7(e,t,n,5+e.random()*24)}for(let[t,n,r]of[[-282,-157,22],[-239,-180,14],[-295,132,28],[-222,111,11],[-134,7,32],[-127,81,35],[87,80,18],[206,-74,39]])o7(e,t,n,r)}function c7(e,t,n,r){if(!e.p.geometries.has(`cooler`)){let t=[[.5,-.5],[.37,-.34],[.29,-.12],[.24,.15],[.25,.31],[.28,.5]].map(([e,t])=>new un(e,t));e.p.geometries.set(`cooler`,new he(t,18))}e.site(t,0,n),e.shape(`disc`,_5,0,-6.75,0,32,18.5,32,0,0,0,`concrete`),e.shape(`cooler`,`#b0a59e`,0,20.2,0,29,36,29,0,0,0,`concrete`),e.shape(`pole`,`#bd5232`,0,37.55,0,16.84,2.3,16.84),e.shape(`pole`,r7,0,38.72,0,14.7,.24,14.7),r.push([t,37.5,n,32,60],[t+5,42,n,33,55])}function l7(e,t,n,r,i,a,o){e.site(t,n,r,i);for(let t of[-1.26,1.26]){e.shape(`pole`,n7,t,1.95,0,2.21,a,2.21,0,i7,0,`metal`);for(let n=0;n<=a;n+=6)e.shape(`pole`,n%24?_5:e7,t,1.95,n-a/2,2.43,.23,2.43,0,i7,0,`metal`)}for(let s=0;s<=a;s+=12){let c=s-a/2,l=t+c*Math.sin(i),u=r+c*Math.cos(i);if(e.clear(l,u,5)&&(e.box(_5,0,-.04,c,5.54,1.33,1.84,`concrete`),e.box(`#665963`,0,-n/2-8,c,1.81,16+n,1.52,`concrete`)),s%36==12){e.box(e7,0,3.15,c,1.41,3.47,1.41,`metal`),e.shape(`pole`,r7,0,4.91,c,1.34,.27,1.34);for(let t=0;t<8;t++){let n=t*Math.PI/4;e.box(`#d94724`,Math.cos(n)*1.54,4.38,c+Math.sin(n)*1.54,.24,.26,1.33,`metal`,-n)}e.clear(l,u,10)&&o.push([l,n+4.38,u,10,17])}}}function u7(e,t,n){e.site(t,0,n,i7),e.box(`#6b6262`,0,-6.32,0,16,17.8,16,`concrete`);for(let t of[-1,1])for(let n of[-1,1]){e.beam(e7,[t*5,2,n*5],[t*1.44,31,n*1.44],.62,.62,`metal`);for(let r=0;r<6;r++){let i=5-.59*r,a=2+4.72*r;e.beam(_5,[t*i,a,n*i],[-t*(i-.59),a+4.72,n*(i-.59)],.32,.32,`metal`)}}e.shape(`pole`,n7,0,16,0,1.24,32,1.24,0,0,0,`metal`),e.box(e7,0,31,0,5,2.11,5),e.box(t7,0,32.81,0,.71,1.44,.71,`light`),e.box(`#3d3747`,0,8,0,12,.68,12,`metal`),e.box(`#ffc568`,0,8.34,0,12.14,.18,12.14,`light`)}var X=`#fff4da`,Z=`#162e4b`,d7=`#286780`,f7=`#ff542f`,p7=`#58f8ff`,m7=`#ffb943`,h7=Math.PI/2;function g7(e,t){if(!e.p.geometries.has(`fuselage`)){let t=new he([[.1,-23],[1.3,-18],[2.55,-11],[2.55,15],[2.32,18],[1.55,20],[.8,21],[0,21.3]].map(([e,t])=>new un(e,t)),16);e.p.geometries.set(`fuselage`,t.rotateX(h7))}e.shape(`fuselage`,X,0,0,0,1,1,1,0,0,0,`metal`),e.shape(`box`,t,0,4.4,-18.7,.64,9,5,0,-.43),e.shape(`box`,X,0,6.8,-19.7,.68,.8,5.1,0,-.43);for(let n of[-1,1]){e.box(Z,n*1.12,.86,18.65,2.1,.94,1.4,`glass`,n*.55),e.box(t,n*2.43,-.62,2,.18,.49,26);for(let t=-9;t<=14;t++)e.box(Z,n*2.52,.24,t,.1,.52,.36,`glass`);e.shape(`box`,X,n*10,-.31,-3,21,.64,4.1,n*.47,0,n*.08,`metal`),e.shape(`box`,t,n*19.35,1.45,-7.9,.34,2.6,2.2,0,-.35,-n*.33),e.box(n>0?p7:f7,n*19.8,2.7,-8.3,.55,.32,.56,`light`),e.box(t,n*4.3,1,-18.4,10,.42,2.42,n*.45),e.box(Z,n*7.3,-1.4,-.9,.55,2.2,2.8);for(let[r,i,a,o]of[[0,3.3,4.7,t],[2.3,3.36,.42,X],[2.53,2.96,.1,Z],[-2.65,2.43,1.1,Z]])e.shape(`disc`,o,n*7.3,-2.54,r,i,a,i,0,h7,0,`metal`)}}function _7(e){e.site(0,0,-40,h7),e.moving((e,t)=>{let n=(t+8)%36*44-900;e.position.set(0,17+Math.max(0,n+230)*.155,n),e.rotation.x=-.155*N.smoothstep(n,-270,-190)},()=>g7(e,f7)),e.site(315,0,0,Math.PI),e.moving((e,t)=>{let n=(t+20)%42*44-924;e.position.set(0,9+Math.max(0,Math.abs(n)-125)*.12,n),e.rotation.x=-.12*Math.sign(n)*N.smoothstep(Math.abs(n),95,155),e.rotation.z=.12*Math.sin(t*.45)},()=>g7(e,d7))}function e9(e,t,n,r){e.site(t,0,n),e.shape(`taper`,X,0,(r-16)/2,0,12,r+16,12,0,0,0,`concrete`);for(let[t,n,i,a,o]of[[-4,13,2,f7],[-1,19,2,Z],[0,20,.44,p7,`light`],[3,18,5.8,d7,`windows`],[6,22,.88,X],[6.6,21,.44,m7,`light`],[8,8,3,Z],[11,1,6,X]])e.shape(`disc`,a,0,r+t,0,n,i,n,0,0,0,o);e.moving((e,t)=>{e.rotation.y=t*1.65},()=>{e.box(f7,0,r+14,0,14,2.4,.85,`container`),e.box(X,0,r+14,.47,13.7,.55,.12);for(let t of[-1,1])e.box(f7,t*7,r+15.3,0,.62,.62,.62,`light`)})}function t9(e,t,n,r){e.site(t,0,n,r),e.box(Z,0,-6,0,136,20,44,`concrete`),e.box(d7,0,10,0,132,12,42,`office`),e.box(p7,0,4.25,0,133,.38,43,`light`);for(let t=-5;t<=5;t++){let n=t*12,r=17+2*Math.cos(t*.84);e.shape(`box`,X,n,r,1,12.3,1.2,53,0,-.09,-.13*Math.sin(t*.84),`metal`),e.beam(X,[n,0,23],[n+5,r+2,26],.8),e.beam(X,[n,0,23],[n-5,r+2,26],.8),e.box(f7,n,r+1.95,27.45,12,.53,.6,`light`),e.detail(()=>{for(let t=-2;t<=2;t++)e.box(Z,n+t*2.4,10,21.1,.18,12,.4);e.box(m7,n,8.4,21.24,11.9,.17,.36,`light`)})}H(e,`SKYPORT`,X,Z,0,14,28,30,6,0,!0);for(let t of[-1,1])H(e,t<0?`A 01`:`A 02`,Z,m7,48*t,10,28,11,3)}function n9(e){e.site(-220,0,-86),e.box(Z,0,5,0,5,1.3,306,`metal`);for(let t=-144;t<=144;t+=18)e.box(X,0,-5.1,t,2,20,2,`concrete`),e.box(p7,-2.51,5,t,.12,.32,16,`light`);e.moving((e,t)=>{e.position.z=116*Math.sin((t-6)*.22)},()=>{for(let t=-2;t<=2;t++){let n=t*13;e.box(X,0,7.8,n,4,4.2,12.7,`metal`),e.box(d7,0,8.24,n,4.13,1.88,12.8,`windows`),e.box(f7,0,6.64,n,4.16,.59,12.83);for(let r of[-1,1])e.box(X,r*1.5,6.6,n+Math.sign(t)*6.43,.42,.42,.18,`light`)}})}function r9(e){e.site(36,6,240,h7);for(let t of[-1,1]){e.box(Z,t*8,-1.2,0,1.6,2.2,252,`metal`);for(let n of[-67,67]){e.box(X,t*10,-11,n,6,23,7,`concrete`),e.beam(f7,[t*10,0,n],[t*14,46,n],3,3,`metal`),e.beam(X,[t*12,0,n],[t*16,46,n],.68),e.box(m7,t*14,46,n,1,1,1,`light`);for(let r=1;r<=8;r++)for(let i of[-1,1])e.beam(X,[t*8,0,n+i*r*7],[t*(12+r*.25),19+r*3,n],.23)}for(let n=-120;n<=120;n+=8)e.box(X,t*7.8,1,n,.37,3.7,.4),e.box(p7,t*7.8,2.9,n,.39,.45,1.6,`light`)}}function i9(e){for(let t=0;t<8;t++){let n=-265+t*75,r=340+24*Math.sin(t);e.site(n,U,r,Math.PI+.38),e.shape(`taper`,X,0,32,0,4.6,64,4.6),e.shape(`pole`,f7,0,4,0,5,8,5),e.box(X,0,64,0,5,5,9),e.moving((e,n)=>{e.position.set(0,64,5),e.rotation.z=t*2.37+n*(.66+t*.014)},()=>{for(let t=0;t<3;t++){let n=t*Math.PI*2/3,r=(t,r,i,a)=>e.shape(`box`,t,-r*Math.sin(n),r*Math.cos(n),0,a,i,.65,0,0,n);r(X,15,30,2.3),r(f7,31,2,2.1)}})}}function a9(e){l0(e.p);for(let t=0;t<3;t++)e.site(0,U,288+12*t,h7),e.moving((e,n)=>{e.position.z=(n*(19+t)+250-31*t)%1600-800,e.position.y=.45+.21*Math.sin(n*3+t),e.rotation.x=-.09+.042*Math.cos(n*3+t)},()=>{e.shape(`hull`,[f7,m7,d7][t],0,0,0,5,2.6,16),e.box(X,0,1.2,-1,4,1.2,9),e.box(Z,0,2.2,-1,3.4,1.3,5,`glass`);for(let t of[-1,1])e.box(`#b6fff2`,5*t,-.03,-17,1.6,.18,25,`light`,-t*.27)})}function o9(e){e.site(-40,0,-164),e.box(`#71747f`,0,-6.6,0,58,18,56,`concrete`),e.box(m7,0,2.45,0,.34,.08,53);for(let t of[-1,1])e.box(X,t*23,2.45,0,.48,.08,49),e.box(Z,t*12,3.2,23,12,1.6,1.3),e.box(m7,t*12,4,23,12,.13,1.3,`light`);e.site(-40,7.8,-164),g7(e,d7);for(let t of[-1,1])e.box(Z,t*3,-3.7,-3,.54,3.4,.63),e.shape(`pole`,Z,t*3,-4.5,-3,1.8,1.4,1.8,0,0,h7);e.box(Z,0,-3.7,14,.45,3.4,.45),e.shape(`pole`,Z,0,-4.7,14,1.4,1,1.4,0,0,h7),e.site(-31,3,-99,h7),e.box(`#606574`,0,-8,0,12,16,190,`concrete`);for(let t=-90;t<=90;t+=9)e.box(X,0,.03,t,.2,.06,4),e.box(m7,-5.6,.34,t,.34,.74,.34,`light`);for(let t of[-1,1])e.moving((e,n)=>{e.position.set(2.6*t,0,86*Math.sin(n*.16+t))},()=>{e.box(X,0,2,0,3.2,3.1,11,`metal`),e.box(Z,0,2.4,0,3.3,1.5,11.1,`windows`),e.box(t>0?m7:f7,0,1.2,0,3.36,.62,11.2);for(let t of[-3.6,3.6])e.shape(`pole`,Z,0,.65,t,1.3,3.38,1.3,0,0,h7)})}function s9(e){e.site(315,0,0),e.box(`#454961`,0,-7,0,68,14,590,`concrete`);for(let t of[-1,1]){e.box(X,t*26,.04,0,.5,.08,580);for(let n=-280;n<=280;n+=14)e.box(n%28?p7:m7,t*28,.38,n,1,.76,.75,`light`),t>0&&e.box(X,0,.04,n,.6,.08,7)}for(let t of[-210,-124,-38,48,134,220])e.box(Z,-33,9,t,.85,18,.85),e.box(X,-33,18,t,1,2,6,`light`)}function c9(e){e.site(-12,18,48,h7);for(let t of[-1,1])e.box(Z,t*9.6,-.62,42,4,1.34,89,`metal`),e.box(p7,t*7.6,.12,42,.22,.28,89,`light`);for(let t=0;t<15;t++){let n=t*6,r=Math.sin(t*.42)*3,i=t%4==0?m7:p7;for(let t of[-1,1]){let a=[t*10,0,n],o=[t*10,12+t*r,n],s=[t*5+r,17+t*r,n];e.beam(Z,a,o,1.04,.86,`metal`),e.beam(Z,o,s,1.04,.86,`metal`),e.beam(i,[t*9.4,0,n],[t*9.4,o[1],n],.22,.36,`light`),e.beam(i,[t*9.4,o[1],n],[s[0],s[1]-.64,n],.24,.36,`light`)}e.beam(X,[r-5,17-r,n],[r+5,17+r,n],.8,.92)}}function l9(e,t,n,r,i,a){e.site(t,n,r,i);for(let t of[-1,1])e.box(Z,6.8*t,12.56,(a-1)*5,.48,.52,a*10);e.moving((e,t)=>{e.position.z=t*31%(a*10)-5},()=>{for(let t of[-1,1])e.box(X,6.8*t,12.12,0,.45,.45,3,`light`)});for(let t=0;t<a;t++){let n=t*10,r=t%3?p7:m7;for(let t of[-1,1])e.box(Z,t*10,-12,n,1.3,24,1.4,`concrete`),e.beam(X,[t*10,0,n],[t*7,13,n],.94,1,`metal`),e.beam(r,[t*9.4,0,n],[t*6.4,13,n],.18,.26,`light`);e.box(Z,0,13.2,n,15,.74,1.3),e.box(r,0,12.78,n,13,.16,1.24,`light`)}}var u9={"skyport-rush":function(e){t9(e,-287,-155,h7),t9(e,83,-278,0),e9(e,-194,64,38),e9(e,44,-171,53),n9(e),_7(e),s9(e),o9(e),r9(e),c9(e),i9(e),a9(e),l9(e,158,18,0,h7,6),l9(e,-84,15,-73,Math.PI,4),l9(e,-84,15,-136,Math.PI,5)},"palm-sprint":function(e){(function(e,t){for(let n of t)p0(e,n,dv[n])})(e,[`lido`,`marlin`,`breaker`,`villa`,`seafront`,`furniture`,`parasol`,`walkway`,`walkway-far`,`lantern`,`strand`,`lifeguard`,`lighthouse`,`highrise0`,`highrise1`,`lido-far`,`marlin-far`,`breaker-far`]),function(e,t){for(let n of t)p0(e,n,ty[n])}(e,[`yacht`,`sloop`,`runabout`,`jetty`]),n2(e),my(e),gy(e),hy(e,-148,47,ny,18),_y(e),t2(e),r2(e)},"tidal-viaduct":function(e){l0(e.p),m2(e),d2(e,-59,44,0,`#173952`),d2(e,69,143,Math.PI,`#b5412c`),p2(e,-56,87,Math.PI),p2(e,168,-60,-Math.PI/2),p2(e,-290,-64,Math.PI/2),p2(e,272,49,-Math.PI/2),p2(e,69,-194,0),p2(e,-43,257,Math.PI),h2(e,-212,83),h2(e,6,-53),h2(e,-168,-186),h2(e,161,-217),h2(e,156,248),h2(e,-165,250);for(let t=0;t<10;t++){let n=t*2.4,r=373*Math.cos(n),i=366*Math.sin(n);e.site(r,U,i,-n-1.57),e.box(`#666f78`,0,1.72,0,92,4.54,46,`concrete`),e.box(`#7c7674`,21,10.7,-6,23,13.4,24),f2(e,r,i,-n-1.57)}},"neon-switchback":function(e){_2(e);let t=new a4,n=Math.PI/2,{tiles:r}=i(`neon-switchback`),a=[];e.steam=(t,n,r)=>a.push([...new E(t,n,r).applyMatrix4(e.frame.matrix),2.4,4.2]),o6(e,t),s6(e,t),u4(e,r,`#6f6d70`);for(let r of[{x:-226,y:0,z:-223,yaw:0,count:12,deco:`lanterns`},{x:-60,y:0,z:-185,yaw:Math.PI,count:11},{x:-5,y:0,z:-188,yaw:-n,count:5},{x:-43,y:0,z:-130,yaw:n,count:3},{x:-128,y:0,z:-127,yaw:0,count:5},{x:-163,y:0,z:-92,yaw:n,count:6},{x:-163,y:0,z:-28,yaw:n,count:4},{x:-125,y:0,z:-86,yaw:-n,count:3},{x:-5,y:0,z:-84,yaw:-n,count:2},{x:-43,y:0,z:-68,yaw:n,count:2},{x:-115,y:3,z:-31,yaw:0,count:16,high:9},{x:110,y:3,z:7,yaw:Math.PI,count:15,high:9},{x:163,y:3,z:-121,yaw:-n,count:7},{x:125,y:3,z:-58,yaw:n,count:5},{x:150,y:6,z:-175,yaw:0,count:5},{x:247,y:9,z:-84,yaw:-n,count:15,high:8},{x:203,y:6,z:199,yaw:Math.PI,count:8,high:8},{x:65,y:3,z:157,yaw:n,count:3},{x:103,y:3,z:102,yaw:-n,count:4},{x:-40,y:3,z:65,yaw:0,count:8},{x:53,y:3,z:103,yaw:Math.PI,count:4},{x:-55,y:0,z:172,yaw:n,count:3},{x:-44,y:0,z:223,yaw:Math.PI,count:11,deco:`lanterns`},{x:-190,y:0,z:185,yaw:0,count:7,open:[2]},{x:-235,y:0,z:177,yaw:n,count:9},{x:-197,y:0,z:74,yaw:-n,count:6,open:[3]}])n6(e,t,r);r6(e,-186,-204),i6(e,3,-12),c6(e),e3(e,`neon-switchback`,(t,n)=>{let[r,i]=[[a3,`#2a0a20`],[i3,`#08222c`],[s3,`#2c1a08`],[c3,`#08281c`]][n%4];for(let t of[-1,1])e.box(`#262a31`,t*6.6,4.4,0,.34,9.6,.5,`metal`);e.box(`#262a31`,0,9.35,0,13.6,.22,.3,`metal`),e.box(`#14161b`,0,8.35,0,9.4,1.72,.3,`metal`);for(let n of[-1,1])H(e,t,r,i,0,8.35,n*.17,9.2,1.6,n<0?Math.PI:0,!1,{kind:`tube`,power:2.6});e.lamp(r,0,5,3,16,14)});let o={rail:`#7d858d`,lamp:`#2aa7c4`,base:`#77757a`,mast:`#d6e6ff`};_4(e,t,r,{base:`#8b8890`,inner:a3,outer:i3,colours:o,sight:(t,n,r,i,a)=>a6(e,t,n+2.2,r,i,13,7.6,a%7,36+n)}),g4(e,t,r,o),t3(e,t,{glass:f3,stone:d3,accent:[i3,a3,l3,s3],tall:[58,104],density:.5}),n3(e,t,{walls:d3,neon:[i3,a3,s3,c3,l3]}),e.p.store?.light||r3(e,a,`mist`)},"midnight-express":function(e){_2(e);let t=new a4,{tiles:n}=i(`midnight-express`);t.take(-90,-204,152,42),t.take(90,-144,24,24),u4(e,n,`#6a6866`);let r={rail:`#6f7a84`,lamp:`#d07a2c`,base:`#716c68`,mast:`#ffb265`};_4(e,t,n,{base:`#85807c`,inner:u6,outer:`#5aa8ff`,colours:r,variant:1,sight:(t,n,r,i)=>ab(e,t,n,r,i)}),g4(e,t,n,r),t.take(0,232,900,26),t.take(0,144,756,18),t.take(-148,110,18,560),rb(e,t,n),e3(e,`midnight-express`,t=>{for(let t of[-1,1])e.box(`#39434d`,t*6.6,4.4,0,.4,9.6,.6,`metal`);e.box(`#39434d`,0,9.4,0,13.6,.3,.5,`metal`),e.box(`#10161d`,0,8.35,0,9.4,1.72,.3,`metal`);for(let n of[-1,1])H(e,t,`#f4f8ff`,`#17427a`,0,8.35,n*.17,9.2,1.6,n<0?Math.PI:0,!1,{kind:`box`,power:1.3});e.lamp(`#ffc890`,0,5,3,14,14)}),g6(e),e.site(0,-7,144),_6(e,752,0),e.site(-148,3,110,-Math.PI/2),_6(e,540,1),t3(e,t,{glass:[`#34506a`,`#2f4a60`,`#46566a`,`#3a4a5c`],stone:tb,accent:[l6,u6],tall:[62,150],density:.5,flats:.2}),n3(e,t,{walls:tb,neon:[u6,l6],finish:`brickwork`});for(let t of[-1,1])e.site(-90+72.5*t,0,-204,t*Math.PI/2),e.box(d6,0,9.76,0,22.44,3.64,.49),H(e,`METRO  07`,`#e8fbff`,`#14406e`,0,9.76,.3,21.86,3.4,0,!1,{kind:`box`,power:1.3})},"redrock-rally":function(e){px(e),lb(e.p),gx(e),_x(e),d8(e),f8(e),cx(e),lx(e,-207,-66,11,.7),lx(e,142,132,12,2.6),mb(e,[-232,-196,-160,-124,-88].map(e=>[-206,e])),mb(e,[-96,-60,-24,12,48,84].map(e=>[e,232])),mb(e,[96,60,24,-12,-48,-84].map(e=>[252,e])),n5(e);let t=[];for(let[n,r]of[[-255,-165],[-221,-33],[-253,2],[-254,40],[-132,131],[-152,168],[185,94],[214,24],[246,-39],[215,-94],[128,-138],[36,-26],[-14,-1],[-225,-157],[-255,-118],[-153,-179]]){if(!e.clear(n,r,12))continue;let i=n===-225?1.84:n===-255?2.65:e.ground(n,r);t.push([n,i-.32,r,12,4.9])}r3(e,t,`dust`)},"summit-run":function(e){l5(e.p),p5(e),m5(e),f5(e),h5(e);for(let t=0;t<260;t++){let n=e.random()*520-262,r=e.random()*540-290,i=e.ground(n,r),a=.5+3.4*e.random()**3;if(i<-4.5||!e.clear(n,r,a*2.4))continue;e.site(n,i+a*.12,r,e.random()*6.28);let o=()=>e.shape(`boulder`+t%4,`#9a9a92`,0,0,0,a*1.6,a*.95,a*1.3,0,.1,.12,`stone`);a>1.5?o():e.detail(o,90)}for(let t=0;t<420;t++){let t=e.random()*520-262,n=e.random()*540-290,r=e.ground(t,n);r<-4||r>16||!e.clear(t,n,2.2)||e.plant(`bush`,t,r-.05,n,.7+e.random()*1.1,{variants:4})}for(let t=0;t<760;t++){let t=e.random()*540-272,n=e.random()*575-295;n>-142&&n<-74&&t>-145&&t<140||n<-248&&n>-280&&t<27||n<-196&&n>-228&&t<-50||u5(e,t,n,5+e.random()*10)}},"caldera-rift":function(e){let t=[];s7(e);for(let n of[-9,35,79])c7(e,-326,n,t);e.site(-304,0,49,i7),e.box(`#544954`,0,-2,0,72,28,18,`container`),e.box(`#82a497`,0,8,0,70,4,18.18,`windows`),e.box(`#efb452`,-4.5,11.21,0,63.2,.26,18.47,`light`),e.box(_5,31,7,0,10,17,19,`metal`),H(e,`GEO  07`,`#ffcb69`,`#373946`,36.1,11.92,0,15,4.13,i7),u7(e,-294,-27),u7(e,-239,27),u7(e,-235,79),l7(e,-283,0,36,0,144,t),l7(e,-245,0,52,0,120,t),l7(e,-119,24,65,i7,120,t),l7(e,147,9,-163,i7,48,t),r3(e,t,`steam`)}};function d9(e,t,n,r){if(!Object.hasOwn(u9,r)||b({theme:n,tiles:t})!==b(i(r)))return null;let o=new(n===`coast`?c0:r0)(e,t,39527);o.group.name=r;let s=y({tiles:t,theme:n},a(t));return s&&(o.ground=(e,t)=>v(s,e,t)?.y??(n===`canyon`?-15:-12)),u9[r](o),o.build(n),p1(o),o}function f9(e){let t=[];for(let{type:n,x:r,z:i,h:a,rot:o}of e){if(n!==`tunnel`)continue;let e=o%2?`x`:`z`,s=e===`x`?`z`:`x`,c={x:r,z:i},l=t.find(t=>t.along===e&&t.h===a&&t.line===c[s]&&c[e]>=t.from-1&&c[e]<=t.to+1);l?(l.from=Math.min(l.from,c[e]),l.to=Math.max(l.to,c[e])):t.push({along:e,h:a,line:c[s],from:c[e],to:c[e]})}return t.map(({along:e,h:t,line:n,from:r,to:i})=>{let a=(r+i)/2*12,o=(i-r+1)/2*12;return{x:e===`x`?a:n*12,y:t*3+2.4,z:e===`z`?a:n*12,sizeX:e===`x`?o:6.4,sizeZ:e===`z`?o:6.4,axis:+(e===`z`)}})}function p9(e,t){let{shelter:n}=B;if(n.fill(0),e.mode===`garage`||(e.shelters??=f9(e.tiles),!e.shelters.length))return;let{x:r,z:i}=t?.car.position??e.camera.position,a=e=>Math.hypot(Math.max(0,Math.abs(e.x-r)-e.sizeX),Math.max(0,Math.abs(e.z-i)-e.sizeZ)),[o,s]=[...e.shelters].sort((e,t)=>a(e)-a(t));for(let[e,t]of[o,s].entries())t&&n.set([t.x,t.y,t.z,t.axis,t.sizeX,3.6,t.sizeZ,1],e*8)}var m9=24,h9=.145,g9=.024,_9=e=>Math.max(0,Math.min(1,e));function eS(e){if(!e.grounded||!((e.wheelMask??15)&5)||e.ghost||e.finished||!(e.speed>3.2)||!Number.isFinite(e.vx)||!Number.isFinite(e.vz))return 0;let t=Math.sin(e.yaw),n=Math.cos(e.yaw),r=e.vx*t+e.vz*n,i=e.vx*n-e.vz*t;return _9((Math.abs(i-r*.5*Math.tan(e.steerAngle||0))-Math.max(1.8,e.speed*.085))/4)}function tS(e){if(!e.grounded||e.ghost||e.finished||e.speed<3.2)return 0;let t=e.handbraking?.88:e.hardBraking?.56:0;return Math.max(eS(e),t)*_9((e.speed-3.2)/3.5)}function nS(e,t,n,r,i,a,o,s){let c=_(e,t,r,n+.36,s);if(!c||Math.abs(c.y-n)>.36)return null;let l=c.tile.type;return l===`trapdoor`||l===`conveyor`||l===`ice`?null:{x:t,y:c.y,z:r,dx:i,dz:a,dy:i*c.sx+a*c.sz,strength:o*(l===`gravel`?.63:1),tick:s}}var rS=class{constructor(e=3072){this.capacity=e,this.anchors=new Map;let t=e*4;this.positions=new P(new Float32Array(t*3),3).setUsage(et),this.ink=new P(new Float32Array(t*2),2).setUsage(et);let n=new Float32Array(t),r=new Uint16Array(e*6);for(let t=0;t<e;t++){let e=t*4;n[e+1]=n[e+3]=1,r.set([e,e+2,e+1,e+2,e+3,e+1],t*6)}let i=new I;i.setAttribute(`position`,this.positions),i.setAttribute(`imprint`,this.ink),i.setAttribute(`across`,new P(n,1)),i.setIndex(new P(r,1));let a=new ur({transparent:!0,depthWrite:!1,side:2,forceSinglePass:!0,polygonOffset:!0,polygonOffsetFactor:-1,polygonOffsetUnits:-1,uniforms:{...ci(),now:{value:0}},vertexShader:`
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
        }`});this.mesh=new R(i,a),this.mesh.name=`Reifenspuren`,this.mesh.frustumCulled=!1,this.mesh.renderOrder=1,this.clear()}clear(){this.anchors.clear(),this.next=this.count=0,this.lastTick=this.lastMark=-1/0,this.mesh.geometry.setDrawRange(0,0),this.mesh.visible=!1}beginFrame(e){(e<this.lastTick-6||(e-this.lastMark)*.016666666666666666>m9&&this.count)&&this.clear(),this.lastTick=e,this.mesh.material.uniforms.now.value=e*d}forget(e){this.anchors.delete(e)}sampleCar(e,t,n,r,i){let a=tS(t);if(!r?.grid||!(a>.03)){this.forget(e);return}let o=this.anchors.get(e);o&&o.reset===t.resetTick&&o.respawns===t.respawns||(o={reset:t.resetTick,respawns:t.respawns,rear:[null,null]},this.anchors.set(e,o));let s=Math.cos(t.yaw)*h9,c=-Math.sin(t.yaw)*h9;for(let{knuckle:e,front:l}of n){if(l)continue;let n=Number(e.position.x>0),u=n?4:1;if((t.wheelMask&u)===0){o.rear[n]=null;continue}let d=x(t,e.position.x,e.position.z),f=nS(r,d.x,d.y,d.z,s,c,a,i),p=o.rear[n];if(p&&f){let e=i-p.tick,n=Math.hypot(f.x-p.x,f.z-p.z);if(e>=0&&e<14){if(n<.4)continue;n<=Math.min(12,1+t.speed*.016666666666666666*(e+1)*1.6)&&this.connect(r,p,f,a,i)}}o.rear[n]=f}return o.rear}connect(e,t,n,r,i){let a=Math.ceil(+Math.hypot(n.x-t.x,n.z-t.z)),o=t;for(let s=1;s<=a;s++){let c=s/a,l=s===a?n:nS(e,t.x+c*(n.x-t.x),t.y+c*(n.y-t.y),t.z+c*(n.z-t.z),t.dx+c*(n.dx-t.dx),t.dz+c*(n.dz-t.dz),r,i);l&&o&&this.write(o,l),o=l}}write(e,t){let n=this.next*4;for(let r=0;r<4;r++){let i=r<2?e:t,a=r%2*2-1;this.positions.setXYZ(n+r,i.x+a*i.dx,i.y+g9+a*i.dy,i.z+a*i.dz),this.ink.setXY(n+r,i.strength,i.tick*d)}this.positions.addUpdateRange(n*3,12),this.ink.addUpdateRange(n*2,8),this.positions.needsUpdate=this.ink.needsUpdate=!0,this.next=(this.next+1)%this.capacity,this.count=Math.min(this.capacity,this.count+1),this.lastMark=t.tick,this.mesh.geometry.setDrawRange(0,this.count*6),this.mesh.visible=!0}dispose(){this.clear(),this.mesh.removeFromParent(),this.mesh.geometry.dispose(),this.mesh.material.dispose()}},{clamp:iS,smoothstep:aS}=N;function oS(e,t){let{spec:n}=e,r=e.suspension;if(!r||r.respawns!==n.respawns||t<r.tick||t-r.tick>20)return e.suspension={respawns:n.respawns,tick:t,grounded:n.grounded,vy:n.vy},0;!r.grounded&&n.grounded&&(r.force=aS(Math.max(n.vy-r.vy,-(n.springVelocity||0)/.12),1.5,10),r.landed=t),r.tick=t,r.grounded=n.grounded,r.vy=n.vy;let i=(t-r.landed)*d;return!r.force||i>.65||!n.grounded?0:-.105*r.force*Math.exp(-6.2*i)*Math.sin(23*i)}function sS(e){let t=new I,n=new P(new Float32Array(576),3);for(let t=0;t<n.count;t+=3){let r=e()*2.35-1.2,i=e(),a=e();for(let e=0;e<3;e++)n.setXYZ(t+e,r,i,a)}t.setAttribute(`position`,n);let r=new ur({transparent:!0,depthWrite:!1,depthTest:!1,side:2,forceSinglePass:!0,uniforms:{...ci(),phase:{value:0},amount:{value:0}},vertexShader:`
      uniform float phase, amount;
      varying float alpha;
      void main() {
        float side = (gl_VertexID / 3) % 2 == 0 ? -1. : 1.;
        int vertex = gl_VertexID % 3;
        float age = fract(position.y + phase * (.82 + .36 * position.z));
        float head = .62 + age * age * .65;
        float r = vertex == 0 ? head - (.06 + .22 * position.z) * amount : head;
        vec2 p = vec2(side, position.x) * r;
        p.y += .13 + (vertex == 2 ? .004 + .005 * position.z : 0.);
        gl_Position = vec4(p, 0., 1.);
        alpha = vertex == 0 ? 0. : .45 * amount * smoothstep(.62, .88, head);
      }`,fragmentShader:`
      #include <fog_pars_fragment>
      varying float alpha;
      void main() {
        gl_FragColor = vec4(.83, .94, 1., alpha);
        #include <colorspace_fragment>
      }`});return new R(t,r)}var cS=class{constructor(e){this.vertices=e?2:1,this.capacity=e?256:160;let t=this.capacity*this.vertices,n=new I;this.origin=new P(new Float32Array(t*3),3).setUsage(et),this.motion=new P(new Float32Array(t*4),4).setUsage(et),n.setAttribute(`position`,this.origin),n.setAttribute(`motion`,this.motion);let r=new ur({transparent:!0,depthWrite:!1,defines:e?{SPARK:1}:{},uniforms:{...ci(),now:{value:0},height:{value:0}},vertexShader:`
        uniform float now, height;
        attribute vec4 motion;
        varying vec4 tint;
        void main() {
          float age = max(0., now - motion.w);
          #ifdef SPARK
            float tip = float(gl_VertexID % 2);
            float t = age + tip * .035;
            vec3 p = position + motion.xyz * t;
            p.y -= 9. * t * t;
            tint = vec4(1., .08 + .62 * tip, .09 * tip, (.62 + .38 * tip) * (1. - smoothstep(.06, .31, age)));
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
          #else
            vec3 p = position + motion.xyz * age;
            vec4 eye = viewMatrix * vec4(p, 1.);
            gl_Position = projectionMatrix * eye;
            gl_PointSize = clamp(height * (.44 + age * 3.3) / max(1., -eye.z), 1., 210.);
            float fade = (1. - smoothstep(.06, .66, age)) * smoothstep(1.3, 3.1, -eye.z);
            tint = vec4(.71, .74, .77, .39 * fade);
          #endif
          if (tint.a <= 0.) gl_Position = vec4(2., 2., 2., 1.);
        }`,fragmentShader:`
        #include <fog_pars_fragment>
        varying vec4 tint;
        void main() {
          gl_FragColor = tint;
          #ifndef SPARK
            vec2 d = gl_PointCoord - .5;
            float r = length(d) + .028 * sin(21. * d.x) * cos(14. * d.y);
            gl_FragColor.a *= 1. - smoothstep(.04, .5, r);
          #endif
          #include <colorspace_fragment>
        }`});this.mesh=e?new _r(n,r):new _n(n,r),this.clear()}clear(){this.count=this.next=0,this.mesh.visible=!1}emit(e,t,n,r,i,a,o,s){for(let c=0;c<this.vertices;c++){let l=this.next*this.vertices+c;this.origin.setXYZ(l,e.x-o*a,e.y+.09,e.z-s*a),this.motion.setXYZW(l,t,n,r,i-a)}this.next=(this.next+1)%this.capacity,this.count=Math.min(this.count+1,this.capacity),this.last=i}update(e,t){e-this.last>.66&&this.clear(),this.count&&(this.mesh.visible=!0,this.mesh.geometry.setDrawRange(0,this.count*this.vertices),this.last===e&&(this.motion.needsUpdate=this.origin.needsUpdate=!0),this.mesh.material.uniforms.now.value=e,this.mesh.material.uniforms.height.value=t)}},lS=class{constructor(e){this.random=ho(2381),this.lines=sS(this.random),this.smoke=new cS(!1),this.sparks=new cS(!0),this.meshes=[this.smoke.mesh,this.sparks.mesh,this.lines];for(let t of this.meshes)t.frustumCulled=!1,t.renderOrder=5,e.add(t);this.clear()}clear(){this.smoke.clear(),this.sparks.clear(),this.lines.visible=!1,this.tick=void 0}update(e,t,n,r,i){let a=r?.spec;(n<this.tick||n-this.tick>30||a?.respawns!==this.respawns||a?.id!==this.target)&&this.clear(),this.respawns=a?.respawns,this.target=a?.id;let o=iS(n-(this.tick??n-1),0,4),s=n*d,c={low:.42,medium:.75,high:1}[i],l=e.replayOrbit||a?.ghost?0:aS(a?.speed||0,18,43),u=this.lines.material.uniforms;this.lines.visible=l>0,u.phase.value+=o*d*(1.35+l*1.9),u.amount.value=l,this.lines.geometry.setDrawRange(0,Math.round(64*c)*3);let f=this.random;if(o)for(let{spec:n,car:r,rearPatches:i}of e.cars.values()){if(n.ghost||n.finished||!r.visible||!(n.speed>5)||e.eyeWorld.distanceToSquared(r.position)>3025)continue;let l=h(t,n);if(l){let e=Math.ceil(c*o*(2+Math.min(l.speed/8,5)));for(let t=0;t<e;t++){let e=f()*5.5,t=f()*.5-.42;this.sparks.emit(l,n.vx*t+l.nx*e,f()*5-.6,n.vz*t+l.nz*e,s,f()*o*d,l.nx?0:n.vx,l.nz?0:n.vz)}}let u=eS(n);if(!u||n.onTerrain)continue;let p=e.sheltered&&n===a?1:1-e.conditions.wet;for(let e of i??[]){if(!e)continue;let t=Math.floor(f()+c*o*p*u*1.65);for(let r=0;r<t;r++){let t=f()*.28;this.smoke.emit(e,n.vx*t+f()*2-1,1+f()*2.2,n.vz*t+f()*2-1,s,f()*o*d,n.vx,n.vz)}}}this.tick=n;let p=e.renderer.domElement.height;this.smoke.update(s,p),this.sparks.update(s,p)}dispose(){for(let e of this.meshes)e.removeFromParent(),e.material.dispose(),e.geometry.dispose()}},uS=new E(0,1,0),dS=new ir().setFromAxisAngle(uS,Math.PI),fS=(e,t,n)=>Math.max(t,Math.min(n,e)),pS=class extends F{constructor(){super(),this.origin=new F,this.head=new gt,this.camera=new nr(70,1,.045,1700),this.origin.add(this.head,this.camera),this.add(this.origin),this.comfort=!0,this.pitch=0,this.roll=0,this.needsCentre=!0,this.direction=new E,this.rotation.order=`YXZ`}follow(e,t,n,r){this.position.copy(t),e.localToWorld(this.position);let i=this.comfort?0:fS(e.rotation.x*.78,-.37,.37),a=this.comfort?0:fS(e.rotation.z*.55,-.27,.27),o=r?1:-Math.expm1(-Math.min(n,.15)*10);this.pitch+=(i-this.pitch)*o,this.roll+=(a-this.roll)*o,this.rotation.set(this.pitch,e.rotation.y,this.roll,`YXZ`),this.quaternion.multiply(dS)}track(e){if(this.head.position.copy(e.position),this.head.quaternion.copy(e.orientation),this.needsCentre){let e=this.direction.set(0,0,-1).applyQuaternion(this.head.quaternion),t=Math.atan2(-e.x,-e.z);if(e.x**2+e.z**2<.001){let e=this.direction.set(1,0,0).applyQuaternion(this.head.quaternion);t=Math.atan2(-e.z,e.x)}this.origin.quaternion.setFromAxisAngle(uS,-t),this.origin.position.copy(this.head.position).negate().applyQuaternion(this.origin.quaternion),this.needsCentre=!1}this.head.updateWorldMatrix(!0,!1)}},mS=[`index`,`middle`,`ring`,`pinky`].map(e=>[`proximal`,`intermediate`,`distal`,`tip`].map(t=>e+`-finger-`+(t===`tip`?t:`phalanx-`+t))),hS=[[`thumb-metacarpal`,`thumb-phalanx-proximal`,`thumb-phalanx-distal`,`thumb-tip`],...mS],gS=[`wrist`,...hS.flat()],_S=new L(`#394b55`),eC=new L(`#79909b`),tC=new L(`#66dec2`),nC=new L(`#ff995e`),rC=new E(0,1,0),iC=2+hS.length*3;function aC(e){let t=[],n=new Map;for(let r of gS){let i=e.hand.get(r);i&&(t.push(i),n.set(r,new E))}return{source:e,spaces:t,points:n,transforms:new Float32Array(t.length*16)}}function oC(e,t,n){let{spaces:r,transforms:i,points:a}=e;try{if(typeof t.fillPoses==`function`){t.fillPoses(r,n,i);let e=0;for(let t of a.values())t.fromArray(i,16*e+12),e++}else{let e=0;for(let i of a.values()){let a=t.getJointPose(r[e++],n)?.transform.position;a?i.copy(a):i.set(NaN,NaN,NaN)}}return!0}catch{return!1}}var sC=e=>e&&Number.isFinite(e.x+e.y+e.z),cC=class{constructor(e){let t=this.mesh=new A(new _e(1,10,6),new me({roughness:.82}),2*iC);t.name=`Rennhandschuhe`,t.frustumCulled=!1,t.visible=!1,t.count=0,t.instanceMatrix.setUsage(et),t.setColorAt(0,_S),t.instanceColor.setUsage(et),this.cache={},this.part=new gt,this.across=new E,this.ahead=new E,this.normal=new E,this.basis=new j,e.add(t)}stamp(e){let t=this.mesh.count++;this.part.updateMatrix(),this.mesh.setMatrixAt(t,this.part.matrix),this.mesh.setColorAt(t,e)}hand(e,t){let n=e.points.get(`wrist`);if(!sC(n))return;let r=this.part,i=e.points.get(mS[0][0]),a=e.points.get(mS[3][0]);if(sC(i)&&sC(a)){this.across.subVectors(i,a),this.ahead.copy(i).add(a).multiplyScalar(.5).sub(n);let e=this.across.length(),t=this.ahead.length();e>.012&&e<.13&&t>.02&&t<.18&&(this.across.normalize(),this.normal.crossVectors(this.across,this.ahead).normalize(),this.ahead.crossVectors(this.normal,this.across).normalize(),this.basis.makeBasis(this.across,this.ahead,this.normal),r.quaternion.setFromRotationMatrix(this.basis),r.position.copy(n).addScaledVector(this.ahead,t*.53),r.scale.set(e*.67,t*.58,e*.29),this.stamp(_S),r.position.copy(n).addScaledVector(this.ahead,t*.07),r.scale.set(e*.57,t*.2,e*.27),this.stamp(eC))}for(let n=0;n<hS.length;n++){let i=hS[n];for(let a=1;a<i.length;a++){let o=e.points.get(i[a-1]),s=e.points.get(i[a]);if(!sC(o)||!sC(s))continue;this.ahead.subVectors(s,o);let c=this.ahead.length();if(c<.001||c>.11)continue;let l=(n===0?.011:n===4?.008:.0095)*(1-.065*a);r.position.copy(o).lerp(s,.5),r.quaternion.setFromUnitVectors(rC,this.ahead.multiplyScalar(1/c)),r.scale.set(l,c*.52+l*.43,l),this.stamp(a===3&&n<=2?t:_S)}}}update(e,t,n){let r=this.mesh;r.count=0;for(let r of[`left`,`right`]){let i=n?.[r];if(!i?.hand){this.cache[r]=null;continue}this.cache[r]?.source!==i&&(this.cache[r]=aC(i));let a=this.cache[r];oC(a,e,t)&&this.hand(a,r===`right`?tC:nC)}r.visible=r.count>0,r.visible&&(r.instanceMatrix.needsUpdate=!0,r.instanceColor.needsUpdate=!0)}dispose(){this.cache={},this.mesh.removeFromParent(),this.mesh.dispose(),this.mesh.geometry.dispose(),this.mesh.material.dispose()}},lC=ti({WorldView:()=>mC}),Q=(e,t,n)=>Math.max(t,Math.min(n,e)),$=(e,t)=>Number.isFinite(e)?e:t,uC=e=>!e.ghost&&e.grounded!==!1&&(e.wheelMask??15)===15,dC=(e=0,t=0,n=0)=>new E(e,t,n);function fC(e){e.traverse(e=>{!e.isMesh||e.material.transparent||e.userData.keepsShadow||(e.castShadow=!0,e.receiveShadow=!0)})}function pC(){let e=new ut(588,588);e.rotateX(-Math.PI/2);let t=new ur({transparent:!0,depthWrite:!1,side:2,uniforms:{...ci(),line:{value:new L(`#d9fff4`)},ground:{value:new L(`#102f41`)},cell:{value:12}},vertexShader:`varying vec2 vGrid;uniform float cell;void main(){vGrid=position.xz/cell;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`varying vec2 vGrid;uniform vec3 line,ground;
    #define PLAIN_COLOUR
    #include <fog_pars_fragment>
    void main(){
    vec2 uv=abs(fract(vGrid)-.5)/max(fwidth(vGrid),vec2(.0001));
    float edge=1.-smoothstep(.30,1.45,min(uv.x,uv.y));
    gl_FragColor=vec4(mix(ground,line,edge),mix(.16,.65,edge));
    #include <colorspace_fragment>
    }`}),n=new R(e,t);return n.userData.ownsGeo=!0,n.userData.ownsMat=!0,n}var mC=class{constructor(e,{theme:t=`coast`,quality:n=`auto`,weather:r=`dynamic`}={}){this.container=e;let i=document.createElement(`canvas`),a=n!==`low`||!matchMedia(`(pointer:coarse)`).matches,o=i.getContext(`webgl2`,{alpha:!1,antialias:a,powerPreference:`high-performance`});if(!o)throw Error(S(`WebGL 2 ist auf diesem Gerät oder in diesem Browser nicht verfügbar. Bitte die Grafikbeschleunigung aktivieren.`));this.renderer=new on({canvas:i,context:o,antialias:a,alpha:!1}),i.style.cssText=`display:block;width:100%;height:100%;touch-action:var(--garage-touch,none);user-select:none;-webkit-user-select:none`,i.setAttribute(`aria-label`,S(`Dreidimensionale Spielansicht`)),e.append(i),this.renderer.outputColorSpace=nt,this.hdr=!!o.getExtension(`EXT_color_buffer_float`)||!!o.getExtension(`EXT_color_buffer_half_float`),this.scene=new ct,this.camera=new nr(52,1,.12,2600),this.xrMount=new pS,this.xrOrigin=this.xrMount.origin,this.xrHead=this.xrMount.head,this.xrCamera=this.xrMount.camera,this.xrHandWheelAngle=null,this.xrHandSources=null,this.xrGloves=null,this.xrMount.visible=!1,this.scene.add(this.xrMount),this.eyeWorld=dC(),this.onXRSpaceReset=()=>this.recenterXR(),this.onXREnd=()=>this.restoreFlatView(),this.renderer.info.autoReset=!1,this.p=new uo(new la(this.renderer,matchMedia(`(pointer:coarse)`).matches||n===`low`)),this.sun=new dr(0xffffff,2.4),this.sun.position.set(-40,77,24),this.renderer.shadowMap.type=1,this.renderer.shadowMap.enabled=!0,this.scene.add(this.sun,this.sun.target),this.lamplight=new eo,this.sunShadow=new tf(this.sun,this.scene),this.forward=dC(),this.weatherTime=0,this.grid=pC(),this.scene.add(this.grid),this.cars=new Map,this.viewerHeadlights=[ic(),ic()],this.tiles=[],this.selection=new Set,this.orbitState={x:0,y:0,z:36,radius:100,angle:2.36,elevation:.94,top:!1},this.garageAngle=.71,this.garageElevation=.27,this.garageRadius=7.2,this.mode=`editor`,this.target=``,this.cameraStyle=0,this.driverRig=null,this.obscuredCars=new Set,this.driverPitch=0,this.driverRoll=0,this.resetChase=!0,this.chaseYaw=0,this.chaseHeight=0,this.boomFraction=1,this.chaseRespawns=-1,this.ray=new er,this.ndc=new un,this.groundPlane=new sn(dC(0,1,0)),this.planePoint=dC(),this.tmp=dC(),this.aim=dC(),this.desired=dC(),this.level=0,this.firstTrack=!0,this.lastObstaclesTick=-1/0,this.setTheme(t),this.setWeather(r),this.setQuality(n),this.setLevel(0),this.resize=new ResizeObserver(()=>this.fit()),this.resize.observe(e),this.setMode(`editor`),this.fit(),this.editorCamera()}setTheme(e,t=!0){if(e=um[e]?e:`coast`,this.theme===e)return;this.theme=e;let n=um[e];mo(this.scenery?.group),this.scenery=hm(this.p,e),this.probe?this.probe.setSky(this.scenery.dome):this.probe=new hd(this.renderer,this.scenery.dome),this.scene.add(this.scenery.group),this.scenery.group.visible=this.mode!==`garage`,this.scene.fog=new T(n.fog,e===`neon`?.002:.00165),this.scene.background=new L(n.horizon),this.skyCycle=new od(e,n),this.course&&t&&this.setTrack(this.tiles)}setWeather(e=`dynamic`){this.weatherMode=e,this.conditions=io(e,this.theme,this.weatherTime)}setQuality(e=`auto`){this.quality=[`auto`,`low`,`medium`,`high`].includes(e)?e:`auto`;let t=matchMedia(`(pointer:coarse)`).matches,n={low:.75,medium:1.15,high:t?1.6:1.9,auto:t?1.1:1.45};this.cap=n[this.quality],this.autoDetail=t?`low`:`medium`,this.detail=this.quality===`auto`?this.autoDetail:this.quality;let r=t&&this.quality===`auto`?n.low:this.cap;this.drawScale=Math.min(devicePixelRatio||1,r),this.updateCarLOD(),this.fpsSum=0,this.fpsCount=0,this.fit()}updateShadows(e,t){this.shadowSize=e===`high`?2048:e===`medium`?1536:0,t&&this.forward.set(Math.sin(t.car.rotation.y),0,Math.cos(t.car.rotation.y)),this.sunShadow.update(this.shadowSize,t?.car.position,this.forward)}updateCarLOD(){let e=this.detail===`low`?25:55;this.carDetailDistance=Math.min(e,this.xrDetailDistance??1/0);for(let{car:e}of this.cars.values())e.levels[1].distance=this.carDetailDistance}fit(){if(this.xrSession||this.renderer.xr.isPresenting)return;let{clientWidth:e,clientHeight:t}=this.container;e&&t&&(this.renderer.setDrawingBufferSize(e,t,this.drawScale||1),this.needsRedraw=!0,this.camera.aspect=e/t,this.camera.updateProjectionMatrix())}setTrack(e,t=null){this.tyreMarks?.clear(),this.motion?.clear(),this.tiles=Array.isArray(e)?e:[],mo(this.course?.group),this.p.lamps.length=0;let n=i(t);this.p.stack=ap(this.p,this.theme,n?.theme===this.theme?t:null),this.surroundings=d9(this.p,this.tiles,this.theme,t);let r=this.surroundings?t:null;if(this.scenery.showLand(r),this.scenery.showBackdrop(!this.surroundings),this.scenery.water){let e=this.scenery.water.material.uniforms;e.coastalCourse.value=+!!this.surroundings,this.scenery.water.userData.settle(this.tiles,this.theme,this.surroundings?.shores,cu(this.theme,r).sea),this.surroundings&&cf(this)}this.course=uh(this.p,this.tiles,this.theme,{official:!!this.surroundings}),this.shelters=null,this.surroundings&&this.course.group.add(this.surroundings.group);let a=r1(this.p,this.tiles,r,this.theme);if(a&&this.course.group.add(a),this.lamplight.bake(this.p.lamps,this.tiles,this.shelters=f9(this.tiles),this.theme,this.p.store?.light),fC(this.course.group),this.course.surface.castShadow=!1,op(this.p,this.p.stack),this.skyCycle.setPalette(i1(um[this.theme],r)),this.scene.add(this.course.group),this.course.group.visible=this.mode!==`garage`,this.lastObstaclesTick=-1/0,this.previewTile?(this.previewKey=null,this.setPreview(this.previewTile,this.valid)):this.updateMarks(),this.firstTrack&&this.tiles.length){let e=this.tiles.map(e=>e.x*12),t=this.tiles.map(e=>e.z*12),n=Math.min(...e),r=Math.min(...t),i=Math.max(...e),a=Math.max(...t);Object.assign(this.orbitState,{x:(n+i)/2,z:(r+a)/2,radius:Q(Math.max(i-n,a-r)*1.04+22,36,410)}),this.firstTrack=!1}}setMode(e){this.leaveCockpit(),this.tyreMarks?.clear(),this.motion?.clear(),this.gridRemaining=this.finishElapsed=this.speedZoom=0,e===`drive`&&!this.tyreMarks&&(this.tyreMarks=new rS,this.scene.add(this.tyreMarks.mesh)),this.mode=e,this.resetChase=!0,this.scenery.group.visible=e!==`garage`,this.course&&(this.course.group.visible=e!==`garage`),this.grid.visible=e===`editor`,this.markGroup&&(this.markGroup.visible=e===`editor`),this.preview&&(this.preview.group.visible=e===`editor`),e===`garage`&&!this.garage&&(this.garage=_m(this.p),this.scene.add(this.garage)),this.garage&&(this.garage.visible=e===`garage`);for(let t of this.cars.values())t.suspension=null,t.travel=0,t.car.visible=e!==`editor`,t.shadow.visible=t.car.visible&&uC(t.spec);e===`garage`&&ld(this),this.camera.fov=e===`editor`?46:e===`garage`?38:61,this.camera.updateProjectionMatrix()}setCars(e){let t=new Set;for(let n of e??[]){if(!Number.isFinite(n.x)||!Number.isFinite(n.z))continue;let e=n.id??`local`,r=[n.model,n.color,n.ghost].join(`/`);t.add(e);let i=this.cars.get(e);if(i?.signature!==r){this.tyreMarks?.forget(e),i&&(mo(i.car),i.shadow.removeFromParent());let t=new ce,a=_c(this.p,n.model,n.color,!!n.ghost);t.addLevel(a,0),t.addLevel(nl(this.p,a,!!n.ghost),this.carDetailDistance,.1),n.ghost||fC(t),this.scene.add(t);let o=new R(this.p.geometry(`plane`),fa(this.p));o.scale.set(3.35,1,5.25).multiplyScalar(a.userData.model===`kart`?.72:1),o.renderOrder=1,this.scene.add(o);let s=n.ghost?null:ac(this.p,a.userData.model);s&&a.userData.chassis.add(s),i={car:t,shadow:o,halo:s,signature:r},this.cars.set(e,i)}let a=i.car;a.position.set(n.x,$(n.y,0),n.z),a.rotation.set($(n.pitch,0),$(n.yaw,0),$(n.roll,0),`YXZ`),hc(a.levels[0].object,n),il(a.levels[1].object,n),a.visible=this.mode!==`editor`,i.spec=n,i.halo&&(i.halo.material.uniforms.braking.value=rc(n)),i.shadow.visible=a.visible&&uC(n),i.shadow.position.set(n.x,$(n.y,0)+.045,n.z),i.shadow.rotation.set(a.rotation.x,a.rotation.y,0,`YXZ`)}for(let[e,n]of this.cars)t.has(e)||(this.tyreMarks?.forget(e),mo(n.car),n.shadow.removeFromParent(),this.cars.delete(e))}setTarget(e){e!==this.target&&(this.resetChase=!0),this.target=e}setGarage(e,t,n=!1){this.mode!==`garage`&&this.setMode(`garage`),this.setCars([{id:`display`,x:0,y:.015,z:0,yaw:.04,model:e,color:t}]),this.setTarget(`display`),n&&!this.garageCockpit?(this.garageLookYaw=0,this.garageLookPitch=-.15):!n&&this.garageCockpit&&(this.leaveCockpit(),this.camera.fov=38,this.camera.updateProjectionMatrix()),this.garageCockpit=n}setEffects(e,t){this.reduced=!!e,this.shake=!!t}async beginXR(e,{comfort:t=!0,quality:n=`balanced`}={}){if(this.disposed||this.xrSession)throw Error(S(`VR-Ansicht ist bereits geöffnet oder beendet.`));let r=this.renderer.xr;this.xrSession=e,this.xrDetailDistance=n===`quality`?45:n===`performance`?16:28,this.updateCarLOD(),this.setXRComfort(t),this.recenterXR(),this.resetChase=!0,this.xrMount.visible=!0,this.xrMount.position.copy(this.camera.position),this.xrMount.quaternion.copy(this.camera.quaternion),r.addEventListener(`sessionend`,this.onXREnd),r.enabled=!0,r.setReferenceSpaceType(`local`),r.setFramebufferScaleFactor(n===`quality`?1:n===`performance`?.72:.85),r.setFoveation(n===`quality`?.35:n===`performance`?.85:.65);try{if(await r.setSession(e),this.disposed||this.xrSession!==e)throw Error(S(`Die VR-Sitzung wurde beendet.`));if(this.xrSpace=r.getReferenceSpace(),this.xrSpace.addEventListener(`reset`,this.onXRSpaceReset),e.supportedFrameRates?.includes(72)&&e.updateTargetFrameRate)try{await e.updateTargetFrameRate(72)}catch{}}catch(t){if(r.getSession()===e)try{await e.end()}catch{}throw this.xrSession===e&&this.restoreFlatView(),t}}recenterXR(){this.xrMount.needsCentre=!0}setXRComfort(e){this.xrMount.comfort=e!==!1}restoreFlatView(){this.renderer.xr.removeEventListener(`sessionend`,this.onXREnd),this.xrSpace?.removeEventListener(`reset`,this.onXRSpaceReset),this.xrSpace=null,this.xrSession=null,this.xrDetailDistance=null,this.updateCarLOD(),this.xrTarget?.dispose(),this.xrTarget=null,this.xrMount.visible=!1,this.renderer.xr.enabled=!1,this.xrHandWheelAngle=null,this.xrHandSources=null,this.xrGloves?.dispose(),this.xrGloves=null,this.leaveCockpit(),this.resetChase=!0,this.disposed||this.fit()}cycleCamera(){return this.cameraStyle=[2,0,1][this.cameraStyle],this.resetChase=!0,[S(`Verfolgerkamera`),S(`Weite Verfolgerkamera`),S(`Fahrersicht`)][this.cameraStyle]}getCameraState(){return{...this.orbitState}}restoreCameraState(e){if(!e)return;let t=this.orbitState;t.x=Q($(e.x,t.x),-315,315),t.y=Q($(e.y,t.y),0,32),t.z=Q($(e.z,t.z),-315,315),t.radius=Q($(e.radius,t.radius),12,590),t.elevation=Q($(e.elevation,t.elevation),.19,1.53),t.angle=$(e.angle,t.angle),t.top=!!e.top}setTop(e){this.orbitState.top=!!e}resetReplayCamera(){this.replayOrbit={angle:0,elevation:.32,radius:7.2},this.resetChase=!0}orbit(e,t){if(this.replayOrbit){this.replayOrbit.angle-=e*.008,this.replayOrbit.elevation=Q(this.replayOrbit.elevation+t*.006,.08,1.35);return}if(this.mode===`garage`){if(this.garageCockpit){this.garageLookYaw=Q(this.garageLookYaw+e*.006,-1.5,1.5),this.garageLookPitch=Q(this.garageLookPitch+t*.006,-.6,.45);return}this.garageAngle-=e*.009,this.garageElevation=Q(this.garageElevation+t*.006,.04,1.25);return}let n=this.orbitState;n.angle-=e*.007,Math.abs(t)>0&&(n.top=!1,n.elevation=Q(n.elevation+t*.007,.19,1.53))}pan(e,t){let n=this.orbitState,r=n.radius*.96/Math.max(1,this.container.clientHeight),i=n.top?0:n.angle,a=Math.cos(i),o=Math.sin(i),s=n.top?1:1/Math.max(.42,Math.sin(n.elevation));n.x=Q(n.x-r*(e*a+t*o*s),-315,315),n.z=Q(n.z-r*(-e*o+t*a*s),-315,315)}zoom(e){!Number.isFinite(e)||e<=0||(this.replayOrbit?this.replayOrbit.radius=Q(this.replayOrbit.radius*e,3.4,14):this.mode===`garage`?this.garageRadius=Q(this.garageRadius*e,4.3,13):this.orbitState.radius=Q(this.orbitState.radius*e,12,590))}setLevel(e){this.level=Q($(e,0),0,8),this.grid.position.y=this.level*3+.055}setProtected(e){this.protected!==!!e&&(this.protected=!!e,this.updateMarks())}setSelection(e){let t=new Set(e??[]);this.selection.size===t.size&&[...t].every(e=>this.selection.has(e))||(this.selection=t,this.updateMarks())}setPreview(e,t=!0){let n=e?[e.type,e.x,e.z,e.h,e.rot,!!t].join(`.`):``;this.previewKey!==n&&(this.previewKey=n,mo(this.preview?.group),this.preview=null,this.previewTile=e,this.valid=t,e&&r[e.type]&&(this.preview=uh(this.p,[e],this.theme,{preview:!0,neighbours:this.tiles,valid:t}),this.scene.add(this.preview.group),this.preview.group.position.y=.048,this.preview.group.visible=this.mode===`editor`),this.updateMarks())}updateMarks(){mo(this.markGroup),this.markGroup=gh(this.p,this.tiles,this.selection,this.protected,this.previewTile,this.valid),this.scene.add(this.markGroup),this.markGroup.visible=this.mode===`editor`}pick(e,t,n=0){let r=this.renderer.domElement.getBoundingClientRect();if(this.ndc.set((e-r.left)/r.width*2-1,1-(t-r.top)/r.height*2),this.camera.updateMatrixWorld(!0),this.ray.setFromCamera(this.ndc,this.camera),this.groundPlane.constant=-n*3,!this.ray.ray.intersectPlane(this.groundPlane,this.planePoint))return null;let i=Math.round(this.planePoint.x/12),a=Math.round(this.planePoint.z/12),o=this.course?.surface.geometry.attributes.position.count?this.ray.intersectObject(this.course.surface,!1)[0]:null;return{x:i,z:a,id:o?this.course.triangleIds[o.faceIndex]:null}}editorCamera(){let e=this.orbitState,t=e.top,n=t?Math.PI/2-1e-4:e.elevation,r=t?0:e.angle;this.aim.set(e.x,e.y+this.level*3,e.z),this.camera.position.set(e.radius*Math.cos(n)*Math.sin(r),e.radius*Math.sin(n),e.radius*Math.cos(n)*Math.cos(r)).add(this.aim),this.camera.lookAt(this.aim)}leaveCockpit(){if(this.driverRig){gs(this.driverRig,this.p,!1),this.driverRig=null;for(let e of this.obscuredCars)e.car.visible=!0;this.obscuredCars.clear(),this.camera.up.set(0,1,0),this.camera.fov=61,this.camera.near=.12,this.camera.updateProjectionMatrix(),this.resetChase=!0}}driverCamera(t,n,r,i){let{car:a,spec:o}=t,s=a.levels[0].object;this.driverRig!==s&&(this.leaveCockpit(),this.resetChase=!0,this.driverRig=s,gs(s,this.p,!0),hc(s,o),this.camera.fov=67,this.camera.near=.065,this.camera.updateProjectionMatrix());let c=this.resetChase||(o.respawns??0)!==this.chaseRespawns;this.resetChase=!1,this.chaseRespawns=o.respawns??0;let l=this.camera.position.copy(s.userData.driverEye);this.shake&&!this.reduced&&(l.y+=t.travel||0),a.localToWorld(l);let u=a.rotation.y,d=Math.sin(u),f=Math.cos(u),p=a.rotation.x*.84;if(i?.grid){if(o.grounded!==!1){let t=e(i,a.position.x+d*5,a.position.z+f*5,a.position.y+2.1,r);t&&Math.abs(t.y-a.position.y)<2.1&&(p+=(-Math.atan2(t.y-a.position.y,5)-p)*.28)}let t=e(i,l.x,l.z,Math.max(l.y,a.position.y+.3),r);t&&(l.y=Math.max(l.y,t.y+.2))}p=Q(p+.05,-.48,.49);let m=Q(a.rotation.z*(this.reduced?.16:.43),-.23,.23),h=c?1:-Math.expm1(-n*12);this.driverPitch+=(p-this.driverPitch)*h,this.driverRoll+=(m-this.driverRoll)*h;let g=Math.sin(this.driverRoll);this.camera.up.set(-f*g,Math.cos(this.driverRoll),d*g),this.aim.set(d,-Math.tan(this.driverPitch),f).add(l),this.camera.lookAt(this.aim),this.hideOverlappingCars(t,l,this.camera.near)}hideOverlappingCars(e,t,n){for(let e of this.obscuredCars)e.car.visible=!0;this.obscuredCars.clear();for(let r of this.cars.values()){if(r===e||r.car.position.distanceToSquared(t)>10)continue;let i=r.car.worldToLocal(this.tmp.copy(t)),a=r.car.levels[0].object;i.y-=a.userData.chassis.position.y,a.userData.chassisBounds.distanceToPoint(i)<=n&&(r.car.visible=!1,this.obscuredCars.add(r))}}updateXRView(e,t){let n=this.renderer.xr.getReferenceSpace(),r=n&&t?.getViewerPose(n);if(!r)return!1;let i=this.cars.get(this.target)??this.cars.values().next().value;if(i&&this.mode===`drive`){let t=i.car.levels[0].object;this.driverRig!==t&&(this.leaveCockpit(),this.driverRig=t,gs(t,this.p,!0),hc(t,i.spec));let n=t.userData.steeringWheel;n&&(n.rotation.z=Number.isFinite(this.xrHandWheelAngle)?this.xrHandWheelAngle:-(i.spec.steerAngle||0)*3.2);let r=i.spec.respawns??0;this.xrMount.follow(i.car,t.userData.driverEye,e,this.resetChase||r!==this.chaseRespawns),this.resetChase=!1,this.chaseRespawns=r}return this.xrMount.track(r.transform),(this.xrHandSources?.left||this.xrHandSources?.right)&&(this.xrGloves??=new cC(this.xrOrigin)),this.xrGloves?.update(t,n,this.xrHandSources),this.eyeWorld.setFromMatrixPosition(this.xrHead.matrixWorld),i&&this.hideOverlappingCars(i,this.eyeWorld,.085),!0}speedFov(e,t,n,r){let i=N.smoothstep(e||0,16,48);this.reduced||this.replayOrbit||this.gridRemaining>0?this.speedZoom=0:r?this.speedZoom=i:this.speedZoom+=(i-this.speedZoom)*-Math.expm1(-4.5*t);let a=n?67+6*this.speedZoom:61+12*this.speedZoom;Math.abs(this.camera.fov-a)>.001&&(this.camera.fov=a,this.camera.updateProjectionMatrix())}driveCamera(t,n,r){let i=this.cars.get(this.target)??this.cars.values().next().value;if(!i){this.leaveCockpit();return}let a=this.reduced?0:N.smoothstep(this.gridRemaining,.55,3),o=i.spec,s=this.resetChase||(o.respawns??0)!==this.chaseRespawns;if(this.cameraStyle===2&&!a){this.driverCamera(i,t,n,r),this.speedFov(o.speed,t,!0,s);return}this.leaveCockpit(),this.speedFov(o.speed,t,!1,s);let c=$(o.yaw,0),l=this.cameraStyle===1,u=this.reduced?0:N.smoothstep(this.finishElapsed,0,2.1),d=Math.max(a,u);if(s)this.chaseYaw=c,this.chaseHeight=o.y,this.boomFraction=1;else{let e=c-this.chaseYaw,n=this.reduced||this.replayOrbit?14:l?16:20;this.chaseYaw+=Math.atan2(Math.sin(e),Math.cos(e))*-Math.expm1(-t*n);let r=this.chaseHeight-o.y;this.chaseHeight=o.y+Q(r*Math.exp(-t*12),-.45,.45)}this.resetChase=!1,this.chaseRespawns=o.respawns??0;let f=this.replayOrbit,p=o.slot%2?-1:1,m=this.chaseYaw+(f?.angle??p*(2.48*a-2.05*u)),h=Math.sin(m),g=Math.cos(m),_=Q(5/this.camera.aspect,5.15,11),v=f?f.radius*Math.cos(f.elevation):N.lerp(l?9.8:6.75,_,d),y=f?.68+f.radius*Math.sin(f.elevation):N.lerp(l?5.65:3.03,1.32,d)+Math.sin(a*Math.PI)*1.35,b=f?0:6*(1-N.smoothstep(d,0,.42));this.desired.set(o.x-h*v,this.chaseHeight+y,o.z-g*v),this.aim.set(o.x+h*b,this.chaseHeight+.68,o.z+g*b),!this.reduced&&this.shake&&(this.desired.y+=(i.travel||0)*2.7);let x=n-$(o.hitTick,-1e3);!this.reduced&&this.shake&&x>=0&&x<15&&(this.desired.y+=Math.sin(x*2)*.1*(1-x/15));{let i=this.tmp.set(o.x,o.y+1.2,o.z),a=dC().subVectors(this.desired,i),s=a.length();this.ray.set(i,a.normalize()),this.ray.far=s;let c=s;for(let{tile:e,boxes:t}of this.course?.staticOccluders??[])if(!(Math.abs(e.x*12-o.x)>25||Math.abs(e.z*12-o.z)>25))for(let e of t){let t=this.ray.ray.intersectBox(e,this.planePoint);t&&(c=Math.min(c,i.distanceTo(t)))}for(let{tile:e,meshes:t}of this.course?.obstacles??[])if(!(Math.abs(e.x*12-o.x)>25||Math.abs(e.z*12-o.z)>25)&&![`fan`,`jumpPad`,`hazard`].includes(e.type))for(let e of t){e.updateWorldMatrix(!0,!1);let t=this.ray.intersectObject(e,!1)[0];t&&(c=Math.min(c,t.distance))}if(r?.grid)for(let t=.4;t<c;t+=.35){let o=i.x+a.x*t,s=i.y+a.y*t,l=i.z+a.z*t,u=e(r,o,l,s+.42,n);if(u&&s<u.y+.08){c=t;break}}this.ray.far=1/0;let l=c<s?Math.max(.25,c-.28)/s:1;this.boomFraction=f&&t===0?l:Math.min(l,this.boomFraction+(l-this.boomFraction)*-Math.expm1(-t*6)),this.desired.copy(i).addScaledVector(a,s*this.boomFraction)}if(this.camera.position.copy(this.desired),this.camera.lookAt(this.aim),this.camera.fov>61){let e=Math.atan2(y-.7,v)-Math.atan2(y-.68,v+b),t=Math.tan(this.camera.fov*Math.PI/360)/Math.tan(61*Math.PI/360);this.camera.rotateX(Math.atan(Math.tan(e)*t)-e)}}alignOverturnedCars(e){if(e?.terrain||e?.sceneryGround)for(let{car:t,spec:n}of this.cars.values()){if(!t.visible||(t.position.y=$(n.y,0),Math.cos(n.roll||0)*Math.cos(n.pitch||0)>=.72))continue;let r=m(e,n.x,n.z);if(!r||t.position.y>r.y+3.5)continue;let i=t.levels[0].object,a=0;for(let r of i.userData.rolloverProfile){this.tmp.copy(r),this.tmp.y+=n.spring||0,this.tmp.applyQuaternion(t.quaternion).add(t.position);let i=m(e,this.tmp.x,this.tmp.z);i&&(a=Math.max(a,i.y-this.tmp.y))}t.position.y+=a}}alignTyres(t,n){if(!t?.grid)return;let r=this.renderer.xr.isPresenting?this.eyeWorld:this.camera.position,i=this.carDetailDistance**2;for(let{car:a,spec:o,travel:s}of this.cars.values()){if(!a.visible||r.distanceToSquared(a.position)>i)continue;let c=a.levels[0].object;this.tmp.set(0,1,0).applyQuaternion(a.quaternion);let l=this.tmp.x,u=this.tmp.y,d=this.tmp.z;for(let{knuckle:r,radius:i}of c.userData.wheels){let{x:s,z:c}=r.position,f=(s<0?1:4)*(c<0?1:2),p=o.grounded!==!1&&(o.wheelMask??15)&f,m=-.085;if(u>.35){let f=x(o,s,c),h=e(t,f.x,f.z,f.y+(p?.4:.08),n);if(h){let e=-h.sx,t=-h.sz,n=this.tmp.set(1,0,0).applyQuaternion(r.quaternion).applyQuaternion(a.quaternion),o=e*n.x+n.y+t*n.z,s=e*l+u+t*d,c=Math.sqrt(Math.max(0,1+e**2+t**2-o**2));if(s>.35){let e=i*c+.16*Math.abs(o);m=Q((h.y-f.y+e)/s-i,p?-.12:-.085,.21)}}}r.position.y=i+m}mc(c);let{chassis:f,chassisBounds:p}=c.userData;if(f.position.y=(o.spring||0)+(s||0),u>.35&&(s||Math.abs(a.rotation.x)>.08||o.onTerrain)){let r=Math.sin(f.rotation.x),i=Math.cos(f.rotation.x),a=0;for(let s of[p.min.x,0,p.max.x])for(let c of[p.min.z,0,p.max.z]){let m=p.min.y*i-c*r+f.position.y,h=p.min.y*r+c*i,g=x(o,s,h,void 0,m),_=e(t,g.x,g.z,g.y+.3,n);if(_){let e=u-l*_.sx-d*_.sz;e>.35&&(a=Math.max(a,(_.y-g.y)/e))}}f.position.y+=a}}}updateRoad(e,t,n,r){e!==`high`&&this.reflection&&(this.reflection.dispose(),this.reflection=null);let i=this.scenery.water?.material.uniforms;if(i&&(i.hasMirror.value=!1,i.mirror.value=null),!this.course)return;let a=this.course.surface.material.userData.weather;if(a.hasMirror.value=!1,a.mirror.value=null,a.tailLight.value=0,this.sheltered=!1,!t)return;let{car:o,spec:s}=t,{x:c,y:l,z:u}=o.position,d=n?.grid&&_(n,c,u,l+.45,r);if(this.sheltered=d?.tile.type===`tunnel`,!this.sheltered){if(!this.conditions.wet)e===`high`&&i?.coastalCourse.value&&(this.reflection??=new lf,this.reflection.draw(this,o.position));else{if(!s.ghost&&s.grounded!==!1){let e=_s[o.levels[0].object.userData.model];o.localToWorld(a.tailLeft.value.set(-e.x,.25,e.rear-.25)),o.localToWorld(a.tailRight.value.set(e.x,.25,e.rear-.25)),a.tailLight.value=rc(s)?.34:.095}e===`high`&&s.grounded!==!1&&d&&Math.abs(d.y-l)<.55&&(this.reflection??=new lf,this.reflection.draw(this,o.position,d))}}}updateSpray(e,t){for(let n of this.cars.values()){let{spec:r,car:i}=n,a=N.smoothstep(r.speed??0,6,30)*this.conditions.wet,o=r.wheelMask??15;if(!a||!(o&5)||r.ghost||r.grounded===!1||r.onTerrain||!i.visible||this.eyeWorld.distanceToSquared(i.position)>2025)continue;let{x:s,y:c,z:l}=i.position,u=_(e,s,l,c+.45,t);if(!u||u.tile.type===`tunnel`)continue;if(!n.spray){let e=i.levels[0].object;n.spray=of(e.userData.wheels),e.add(n.spray)}let d=n.spray.material.uniforms;d.contact.value.set(o&1?a:0,o&4?a:0),d.time.value=this.weatherTime,d.speed.value=Math.min(r.speed,60),d.height.value=this.renderer.domElement.height,d.tint.value.copy(this.scene.background).addScalar(.16),n.spray.visible=!0}}draw(e=0,t=0,n,r){if(this.disposed)return;this.renderer.info.reset(),si(),this.lamplight.use(),this.needsRedraw=!1,e=Q($(e,0),0,.15);let i=this.renderer.xr.isPresenting;if(!i&&this.quality===`auto`&&e>.001){this.fpsSum+=e,this.fpsCount++;let t=this.fpsSum>=.75&&this.fpsCount/this.fpsSum<30;if(t||this.fpsSum>=3){let e=this.fpsCount/this.fpsSum,n=this.drawScale;if(t)this.drawScale=Math.max(.65,n-.15),this.detail!==`low`&&(this.detail=`low`,this.updateCarLOD());else if(e>55){let e=Math.min(this.cap,devicePixelRatio||1);this.drawScale=n+.075>=e-1e-6?e:n+.075,n===this.drawScale&&this.detail!==this.autoDetail&&(this.detail=this.autoDetail,this.updateCarLOD())}n!==this.drawScale&&this.fit(),this.fpsSum=0,this.fpsCount=0}}let a=Math.round($(t,0)/d);if(this.course&&a!==this.lastObstaclesTick&&(hh(this.p,this.course.obstacles,a,n),this.lastObstaclesTick=a),this.mode===`drive`&&this.alignOverturnedCars(n),i){if(!this.updateXRView(e,r??this.renderer.xr.getFrame()))return;this.xrTarget=this.renderer.getRenderTarget()}else this.mode===`editor`&&this.editorCamera();if(this.mode===`drive`){for(let e of this.cars.values())e.travel=i||this.reduced||e.spec.ghost?0:oS(e,a);i||(this.driveCamera(e,a,n),this.eyeWorld.copy(this.camera.position)),this.alignTyres(n,a),this.tyreMarks.beginFrame(a);for(let[e,t]of this.cars){let{car:r,spec:i}=t;t.rearPatches=null,i.ghost||this.eyeWorld.distanceToSquared(r.position)>14400?this.tyreMarks.forget(e):t.rearPatches=this.tyreMarks.sampleCar(e,i,r.levels[0].object.userData.wheels,n,a)}}if(!i&&this.mode===`garage`&&this.garageCockpit)this.driverCamera(this.cars.get(`display`),e,a),this.camera.rotateY(this.garageLookYaw),this.camera.rotateX(this.garageLookPitch);else if(!i&&this.mode===`garage`){let e=this.garageElevation,t=this.garageRadius,n=this.garageAngle;this.camera.position.set(t*Math.cos(e)*Math.sin(n),.65+t*Math.sin(e),t*Math.cos(e)*Math.cos(n)),this.camera.lookAt(0,.7,0)}let o=this.cars.get(this.target)??this.cars.values().next().value,s=o?.car.levels[0].object.userData;for(let[e,t]of this.viewerHeadlights.entries())t.intensity=this.mode===`garage`?4:5+240*(1-B.climate[3]),this.mode!==`editor`&&s?.headlightMounts?t.parent!==s.chassis&&(t.position.copy(s.headlightMounts[e]),s.chassis.add(t)):t.removeFromParent();let c=i?this.eyeWorld:this.camera.position;for(let{car:e}of this.cars.values()){let t=e.levels[0].object;el(t,c.distanceTo(e.position)<(this.mode===`garage`?99:this.p.store.light||this.detail===`low`?0:t.userData.near?17:15)),t.userData.parts.caster&&(t.userData.parts.caster.visible=this.detail!==`low`),t===this.driverRig&&!t.userData.interior&&gs(t,this.p,!0)}this.drawScene(e,n,a,o,i)}drawScene(e,t,n,r,i){let a=this.mode===`drive`,o=i||!a?`low`:this.detail,s=this.reduced?0:this.replayTime==null?e:this.replayTime-this.weatherTime;if(a&&(this.weatherTime+=s),this.conditions=io(a?this.weatherMode:`clear`,this.theme,this.weatherTime),this.mode===`garage`?ld(this):(this.skyCycle.update(this,s,this.conditions,this.weatherTime),this.scenery.dome.position.copy(i?this.eyeWorld:this.camera.position)),B.climate[1]=this.reduced?0:this.conditions.rain,B.climate[2]=this.weatherTime,B.present[0]=2,p9(this,r),gi(),this.probe.update(i||o===`low`?1:2,this.mode===`garage`),this.p.carLamps&&(this.p.carLamps.value=a?2.2+7*(1-B.climate[3]):3),this.p.lensLight){this.p.lensLight.height.value=this.renderer.domElement.height,this.p.lensLight.glare.value=a?this.conditions.mist+(1-this.scenery.dome.material.uniforms.daylight.value)*.46:0;for(let{halo:e,spray:t}of this.cars.values())e&&(e.visible=o!==`low`),t&&(t.visible=!1)}this.surroundings&&this.mode!==`garage`&&this.surroundings.update(i?this.eyeWorld:this.camera.position,o,this.weatherTime),this.updateShadows(o,r),this.rain&&(this.rain.mesh.visible=!1),this.motion&&(this.motion.lines.visible=!1),this.updateRoad(o,r,t,n),a&&!i&&!this.reduced&&r&&t?.grid?(this.motion??=new lS(this.scene),this.motion.update(this,t,n,r,o)):this.motion?.clear(),o!==`low`&&this.conditions.wet&&t?.grid&&!this.reduced&&this.updateSpray(t,n),this.conditions.rain>0&&!this.reduced&&(this.rain||(this.rain=new af,this.scene.add(this.rain.mesh)),this.rain.update(this.tiles,o,this.weatherTime,this.conditions.rain,this.scene.background));let c=a&&!i&&o!==`low`&&this.hdr?o:``;c!==this.chainDetail&&(this.colourPass?.dispose(),this.colourPass=c?new ll(this.renderer,{samples:4,shading:c===`high`}):null,this.chainDetail=c),this.sunShadow.bind(),this.colourPass?this.colourPass.draw(this.scene,this.camera,this.reduced?0:this.speedZoom):this.renderer.render(this.scene,i?this.xrCamera:this.camera)}async ready(){await this.p.store.settled(),this.probe.complete=!1}prepareGrid(){for(let e of[this.tyreMarks.mesh,...this.motion?.meshes??[]])this.renderer.compile(e,this.camera,this.scene);let e=this.renderer.getContext();this.gridFence=e.fenceSync(e.SYNC_GPU_COMMANDS_COMPLETE,0),e.flush()}gridReady(){if(!this.gridFence)return!0;let e=this.renderer.getContext();return e.clientWaitSync(this.gridFence,0,0)!==e.TIMEOUT_EXPIRED&&(e.deleteSync(this.gridFence),this.gridFence=null,!0)}thumbnail(){this.draw(0,0);let e=this.renderer.domElement,t=document.createElement(`canvas`);return t.width=384,t.height=Q(Math.round(384*e.height/e.width),128,320),t.getContext(`2d`).drawImage(e,0,0,t.width,t.height),t.toDataURL(`image/jpeg`,.75)}dispose(){if(this.disposed)return;this.disposed=!0;let e=this.xrSession;this.renderer.setAnimationLoop(null),this.leaveCockpit(),this.resize.disconnect(),this.gridFence&&this.renderer.getContext().deleteSync(this.gridFence);for(let e of[this.scenery?.group,this.course?.group,this.markGroup,this.preview?.group,this.garage,this.grid])mo(e);for(let e of this.cars.values())mo(e.car),e.shadow.removeFromParent();this.cars.clear();for(let e of this.viewerHeadlights)e.removeFromParent(),e.dispose();this.colourPass?.dispose(),this.rain?.dispose(),this.reflection?.dispose(),this.probe.dispose(),this.sunShadow.dispose(),this.lamplight.dispose(),this.sun.dispose(),this.p.store.dispose(),this.tyreMarks?.dispose(),this.motion?.dispose(),this.p.dispose(),si(),this.scene.clear(),this.renderer.domElement.remove();let t=()=>{this.xrSession&&this.restoreFlatView(),this.renderer.dispose(),this.renderer.forceContextLoss()};e?e.end().catch(()=>{}).finally(t):t()}};export{mC as WorldView,eS as n,lC as t};