// Dedicated WebGL2 PBR shader library for GeoLab city exterior backdrop only.
// Material category codes live strictly in -59..-40 so all site, concrete, crew,
// fleet, M3, tripod, and F01 codes (>-35) remain 100% untouched.

export function cityCategory(key, name) {
  if (!name) return null;
  if (name === 'CITY_FACADE_BRICK') return -41;
  if (name === 'CITY_FACADE_PANEL') return -42;
  if (name === 'CITY_FACADE_PLASTER') return -43;
  if (name === 'CITY_GLASS_REAL') return -44;
  if (name === 'CITY_FRAME_METAL') return -45;
  if (name === 'CITY_ROOF_MEMBRANE') return -46;
  if (name === 'CITY_PLINTH_STONE') return -47;
  if (name === 'CITY_SHRUB_FOLIAGE') return -48;
  if (name === 'CITY_BENCH_WOOD') return -55;
  if (name === 'CITY_MULCH_SOIL') return -56;

  // Upgraded trees & hedges
  if (/_leaf_spray$/i.test(name)) return -48;
  if (/_cambium$/i.test(name)) return -49;

  // Upgraded GL towers (R11, S03, H01, D01)
  if (name === 'GL / минеральный фасад') return -42;
  if (name === 'GL / плотное стекло') return -44;
  if (name === 'GL / металл') return -45;

  // City ground, plazas, sidewalks, roads (strictly outside construction site)
  if (name === 'LANDSCAPE / lawn 0') return -50;
  if (/^(concrete sidewalk|pedestrian square|STONE \/ pale warm paver|STONE \/ sand paver|STONE \/ light limestone)$/i.test(name)) return -51;
  if (/^(avenue asphalt|ROAD \/ outer asphalt|city-asphalt-pavers-drainage)$/i.test(name)) return -52;

  // Authored near buildings (B04_near, O05_near, P09_near, M01_near)
  if (name.startsWith('GeoLab city exterior /')) return -53;
  if (name === 'Horizon elevation atlas') return -53;

  // Distant skyline GLB
  if (key && key.endsWith('city-far-existing-only.glb')) {
    if (/^CTX facade/i.test(name)) return -54;
    if (/^CTX roof|^Roof /i.test(name)) return -46;
    if (name === 'CTX city asphalt') return -52;
  }

  // Rooftop hardware & trim from city derivatives
  if (/^Roof (curb|cap|duct)$/i.test(name)) return -45;
  if (/^CITY_BRICK/i.test(name)) return -41;

  return null;
}

export const CITY_PBR_VARS_GLSL = `
  float glbRough = uRough, glbMetal = uMetal, glbAO = 1.;
  if (uHasMR == 1) { vec4 mr = texture(uMRMap, vUV); glbRough = clamp(uRough * mr.g, .04, 1.); glbMetal = clamp(uMetal * mr.b, 0., 1.); }
  if (uHasAO == 1) { glbAO = mix(1., texture(uAOMap, vUV).r, uAOStrength); }
  if (uHasNorm == 1) {
    vec3 dp1 = dFdx(vPos), dp2 = dFdy(vPos); vec2 duv1 = dFdx(vUV), duv2 = dFdy(vUV);
    float det = duv1.x * duv2.y - duv1.y * duv2.x;
    if (abs(det) > 1e-7) {
      vec3 T = normalize((dp1 * duv2.y - dp2 * duv1.y) / det);
      vec3 B = normalize((dp2 * duv1.x - dp1 * duv2.x) / det);
      vec3 mn = texture(uNormMap, vUV).xyz * 2. - 1.;
      mn.xy *= uNormScale;
      n = normalize(T * mn.x + B * mn.y + n * max(.1, mn.z));
    }
  }
  float cityMetal = glbMetal;
  float cityGlassMask = 0.;
  float cityFoliageMask = 0.;
  if (uHasMR == 1) groundRough = glbRough;
`;

export const CITY_PBR_MATERIAL_GLSL = `
  if (uRepeatM <= -40.5 && uRepeatM >= -56.5) {
    vec3 cNormAbs = abs(n);
    vec2 cPosXY = vPos.xy;
    float cDist = distance(uEye, vPos);
    float cFade = 1. - smoothstep(28., 220., cDist);
    float cSeed = vInstSeed.x;
    float cArch = vInstSeed.y;
    float cWarm = vInstSeed.z;
    float cWear = vInstSeed.w;
    vec2 cWallUV = vec2(cNormAbs.x > cNormAbs.y ? vPos.y : vPos.x, vPos.z);
    float cNoiseA = texture(uSoil, cWallUV * .09 + vec2(cSeed * .71, cArch * .37)).r;
    float cNoiseB = texture(uMicro, cWallUV * .52 + vec2(cWarm * .29, cSeed * .43)).g;
    float cMacroG = texture(uSoil, cPosXY * .014 + vec2(cSeed * .19, cWarm * .23)).r;
    float cPlinthAO = smoothstep(0., 1.8, vPos.z);
    float cSplash = mix(.74, 1., cPlinthAO);

    if (uRepeatM > -41.5) {
      // -41 CITY_FACADE_BRICK: running-bond brick courses with mortar normal grooves & per-instance palette
      vec2 bkUV = cWallUV / vec2(0.26, 0.082);
      float row = floor(bkUV.y);
      bkUV.x += 0.5 * mod(row, 2.);
      vec2 bkCell = floor(bkUV);
      vec2 bkF = fract(bkUV);
      vec2 bkPx = max(fwidth(bkUV), vec2(.003));
      float mx = smoothstep(.06 + bkPx.x, .11 + bkPx.x, bkF.x) * smoothstep(.06 + bkPx.x, .11 + bkPx.x, 1. - bkF.x);
      float my = smoothstep(.11 + bkPx.y, .19 + bkPx.y, bkF.y) * smoothstep(.11 + bkPx.y, .19 + bkPx.y, 1. - bkF.y);
      float brickMask = mix(.82, mx * my, 1. - smoothstep(.22, .65, max(bkPx.x, bkPx.y)));
      float bHash = fract(sin(dot(bkCell + cSeed * 19., vec2(12.9898, 78.233))) * 43758.5453);
      float bVar = .80 + .34 * bHash + .12 * (cNoiseB - .5);
      // Varied masonry palette per instance (terracotta, deep clinker, ochre brick, weathered red-brown)
      vec3 bPal0 = vec3(.40, .155, .105);
      vec3 bPal1 = vec3(.31, .125, .092);
      vec3 bPal2 = vec3(.46, .235, .142);
      vec3 bPal3 = vec3(.37, .265, .180);
      vec3 brickTint = cWarm < .25 ? bPal0 : cWarm < .5 ? bPal1 : cWarm < .75 ? bPal2 : bPal3;
      brickTint = mix(brickTint, brickTint * vec3(1.14, .92, .82), bHash * .55);
      vec3 mortar = vec3(.36, .345, .32) * (.86 + .18 * cNoiseA);
      float streak = texture(uSoil, vec2(cWallUV.x * .31, cWallUV.y * .042) + cSeed * .5).r;
      float grime = (1. - smoothstep(.08, .28, streak)) * (.14 + .24 * cWear);
      base.rgb = mix(mortar, brickTint * bVar, brickMask) * (1. - grime) * cSplash;
      float bBump = (brickMask - .5) * .22 + (cNoiseB - .5) * .09;
      if (cNormAbs.z < .5) {
        n = normalize(n + (cNormAbs.x > cNormAbs.y ? vec3(0., bBump * .18, (bkF.y - .5) * (1. - brickMask) * .16) : vec3(bBump * .18, 0., (bkF.y - .5) * (1. - brickMask) * .16)));
      }
      groundRough = mix(.93, .76 + .14 * bHash, brickMask);
      cityMetal = 0.;
    } else if (uRepeatM > -42.5) {
      // -42 CITY_FACADE_PANEL: architectural precast concrete panels + rich per-instance tonal shift
      vec2 pGrid = cWallUV / vec2(3.6, 3.0);
      vec2 pAt = abs(fract(pGrid) - .5);
      vec2 pPx = max(fwidth(pGrid), vec2(.002));
      float pFade = 1. - smoothstep(.18, .75, max(pPx.x, pPx.y));
      float joint = max(smoothstep(.480 - pPx.x, .498, pAt.x), smoothstep(.476 - pPx.y, .498, pAt.y)) * pFade;
      float pHash = fract(sin(dot(floor(pGrid) + cSeed * 31., vec2(27.1, 91.7))) * 4123.7);
      // Warm sandstone / cool architectural grey / muted slate / pale terracotta
      vec3 pal = cWarm < .25 ? vec3(.78, .75, .69) : cWarm < .5 ? vec3(.63, .67, .71) : cWarm < .75 ? vec3(.80, .71, .62) : vec3(.58, .62, .59);
      vec3 baseTone = dot(base.rgb, vec3(.333)) > .02 ? base.rgb : vec3(.52, .51, .48);
      float streak = texture(uSoil, vec2(cWallUV.x * .26, cWallUV.y * .045) + cSeed * .3).r;
      float grime = (1. - smoothstep(.07, .26, streak)) * (.12 + .22 * cWear);
      base.rgb = baseTone * pal * (.85 + .18 * pHash + .12 * (cNoiseA - .5)) * (1. - .34 * joint - grime) * cSplash;
      vec2 micro = texture(uMicro, cWallUV * 1.15).rg - .5;
      n = normalize(n + vec3(micro * .09, micro.x * .04) * cFade);
      groundRough = clamp(.69 + .15 * cNoiseB + .12 * joint, .58, .92);
      cityMetal = 0.;
    } else if (uRepeatM > -43.5) {
      // -43 CITY_FACADE_PLASTER: modern mineral stucco / ventilated cassette facade
      vec2 stGrid = cWallUV / vec2(1.8, 1.2);
      vec2 stAt = abs(fract(stGrid) - .5);
      vec2 stPx = max(fwidth(stGrid), vec2(.002));
      float seamFade = 1. - smoothstep(.18, .65, max(stPx.x, stPx.y));
      float seam = max(smoothstep(.484, .5, stAt.x), smoothstep(.484, .5, stAt.y)) * seamFade * step(.35, cArch);
      vec3 hueA = vec3(.55, .52, .47);
      vec3 hueB = vec3(.41, .45, .49);
      vec3 hueC = vec3(.58, .48, .39);
      vec3 hueD = vec3(.42, .47, .43);
      vec3 stucco = cWarm < .25 ? hueA : cWarm < .5 ? hueB : cWarm < .75 ? hueC : hueD;
      float mott = .88 + .18 * cNoiseA + .10 * (cNoiseB - .5);
      base.rgb = stucco * mott * (1. - .26 * seam) * cSplash;
      vec2 micro = texture(uMicro, cWallUV * 2.1).rg - .5;
      n = normalize(n + vec3(micro * .075, 0.) * cFade);
      groundRough = clamp(.64 + .16 * cNoiseB, .52, .85);
      cityMetal = 0.;
    } else if (uRepeatM > -44.5) {
      // -44 CITY_GLASS_REAL: crisp architectural glazing with real IBL reflection & interior variation
      vec2 winUV = cWallUV / vec2(1.6, 2.8);
      vec2 wCell = floor(winUV);
      vec2 wF = abs(fract(winUV) - .5);
      float wHash = fract(sin(dot(wCell + cSeed * 17., vec2(17.13, 53.71))) * 2971.3);
      float curtain = smoothstep(.38, .85, wHash);
      float edgeSeal = smoothstep(.39, .50, max(wF.x, wF.y));
      float warmRoom = smoothstep(.86, .98, fract(wHash * 7.31 + cWarm * 3.1));
      vec3 darkInt = vec3(.018, .031, .044);
      vec3 blindInt = mix(vec3(.13, .145, .155), vec3(.24, .215, .175), wHash);
      vec3 warmGlow = vec3(.36, .28, .17) * warmRoom * .42;
      // Subtle horizon reflection tint in glass body; real Fresnel cubemap specular added in lighting stage!
      vec3 body = mix(darkInt, blindInt, curtain * .62) + warmGlow;
      base.rgb = mix(body, vec3(.02, .025, .03), edgeSeal * .65);
      vec2 wave = (texture(uMicro, cWallUV * .37).rg - .5) * .018;
      n = normalize(n + vec3(wave, wave.x * .5));
      groundRough = clamp(.09 + .05 * cNoiseB, .06, .16);
      cityMetal = .12;
      cityGlassMask = 1.;
    } else if (uRepeatM > -45.5) {
      // -45 CITY_FRAME_METAL: dark anodized aluminum / steel mullions, coping, flashing, poles
      vec2 br = texture(uMicro, cWallUV * 3.4).rg - .5;
      vec3 fCol = dot(base.rgb, vec3(.333)) > .04 ? base.rgb * (.84 + .20 * cNoiseB) : vec3(.14, .16, .18);
      base.rgb = fCol * (.92 + .12 * br.x);
      n = normalize(n + vec3(br * .045, 0.) * cFade);
      groundRough = clamp(.30 + .14 * cNoiseB, .22, .48);
      cityMetal = .72;
    } else if (uRepeatM > -46.5) {
      // -46 CITY_ROOF_MEMBRANE: weathered gravel ballast / bitumen rolls with damp patches & edge AO
      vec2 rUV = cPosXY;
      float roll = smoothstep(.465, .5, abs(fract(rUV.x / 1.15) - .5));
      float ballast = texture(uMicro, rUV * 1.45).r;
      float patchA = texture(uSoil, rUV * .075 + cSeed * .4).r;
      float patchB = texture(uSoil, mat2(.79, .61, -.61, .79) * rUV * .038).g;
      float damp = smoothstep(.16, .34, patchB);
      vec3 baseRoof = dot(base.rgb, vec3(.333)) > .04 ? base.rgb : vec3(.22, .225, .235);
      // Warm terracotta roof tint preserved where authored
      float isWarmRoof = smoothstep(.06, .16, baseRoof.r - baseRoof.b);
      vec3 memCol = mix(baseRoof * (.76 + .28 * patchA + .18 * ballast), baseRoof * (.85 + .22 * ballast), isWarmRoof);
      memCol *= 1. - .16 * roll * (1. - isWarmRoof);
      base.rgb = mix(memCol * .72, memCol, mix(1., damp, .45));
      vec2 rBump = (texture(uMicro, rUV * 2.2).rg - .5) * .16;
      n = normalize(n + vec3(rBump, 0.) * cFade);
      groundRough = clamp(mix(.52, .89, damp) + .08 * (ballast - .5), .42, .95);
      cityMetal = .04;
    } else if (uRepeatM > -47.5) {
      // -47 CITY_PLINTH_STONE: speckled granite/basalt base plinth & raised granite curbs
      vec2 sGrid = cWallUV / vec2(.9, .45);
      vec2 sAt = abs(fract(sGrid) - .5);
      vec2 sPx = max(fwidth(sGrid), vec2(.002));
      float sJoint = max(smoothstep(.472, .498, sAt.x), smoothstep(.468, .498, sAt.y)) * (1. - smoothstep(.18, .65, max(sPx.x, sPx.y)));
      float speck = texture(uMicro, cWallUV * 4.8).r;
      float sHash = fract(sin(dot(floor(sGrid), vec2(15.7, 63.3))) * 891.2);
      vec3 gran = mix(vec3(.24, .245, .25), vec3(.34, .33, .31), sHash) * (.82 + .34 * speck);
      base.rgb = gran * (1. - .34 * sJoint) * mix(.72, 1., smoothstep(0., .75, vPos.z));
      vec2 sBump = (texture(uMicro, cWallUV * 3.1).rg - .5) * .11;
      n = normalize(n + vec3(sBump, 0.) * cFade);
      groundRough = clamp(.66 + .16 * speck + .12 * sJoint, .52, .92);
      cityMetal = 0.;
    } else if (uRepeatM > -48.5) {
      // -48 CITY_FOLIAGE_CANOPY: volumetric spherical normal blending + per-instance tint + backlit translucency
      float crownH = clamp((vLocal.y - 1.2) / 9.5, 0., 1.);
      float radial = clamp(length(vLocal.xz) / 4.2, 0., 1.);
      n = normalize(mix(n, normalize(vCrownN), .58));
      // Per-instance species-safe colour shift (lush forest green / sunlit olive / cool pine)
      vec3 tintCool = vec3(.76, .89, .78);
      vec3 tintWarm = vec3(.98, .92, .68);
      vec3 instTint = mix(tintCool, tintWarm, cWarm * .65 + cSeed * .22);
      float leafAO = mix(.48, 1.02, crownH * .68 + radial * .32);
      base.rgb *= instTint * leafAO;
      float leafMicro = texture(uMicro, vUV * 6.5).r;
      groundRough = clamp(.44 + .18 * leafMicro, .36, .68);
      cityFoliageMask = 1.;
      cityMetal = 0.;
    } else if (uRepeatM > -49.5) {
      // -49 CITY_BARK: organic bark furrows with mossy base shading (preserves birch lenticels!)
      vec2 bk = texture(uMicro, vec2(vUV.x * 4., vUV.y * 1.4)).rg - .5;
      float moss = (1. - smoothstep(0., 1.15, vLocal.y)) * .22;
      base.rgb = mix(base.rgb * (.86 + .24 * cNoiseB), vec3(.16, .22, .09), moss);
      n = normalize(n + vec3(bk.x * .22, bk.y * .08, 0.));
      groundRough = .90;
      cityMetal = 0.;
    } else if (uRepeatM > -50.5) {
      // -50 CITY_LAWN_TURF: natural multi-scale urban grass outside construction site
      vec2 land = cPosXY;
      vec2 warp = texture(uMicro, land * .009).rg - .5;
      float macroA = texture(uSoil, land * .021 + warp * .18).r;
      float macroB = texture(uSoil, mat2(.81, .59, -.59, .81) * land * .067).g;
      float clump = texture(uMicro, land * .28 + warp * .05).r;
      float mow = .5 + .5 * cos(.38 * land.x + .14 * land.y + .4 * sin(land.y * .045));
      float dryPatch = smoothstep(.32, .62, macroB + .20 * warp.x);
      vec3 lush = vec3(.095, .175, .058);
      vec3 fresh = vec3(.165, .245, .078);
      vec3 dry = vec3(.225, .205, .102);
      vec3 turf = mix(lush, fresh, smoothstep(.08, .38, macroA + .18 * clump));
      turf = mix(turf, dry, dryPatch * .42);
      turf *= (.78 + .38 * clump) * (.92 + .10 * mow);
      base.rgb = mix(base.rgb * vec3(.58, .66, .46), turf, .84);
      vec2 gBump = (texture(uMicro, land * 1.15).rg - .5) * .24;
      n = normalize(n + vec3(gBump, 0.) * cFade);
      groundRough = clamp(.85 + .10 * dryPatch - .06 * clump, .76, .96);
      cityMetal = 0.;
    } else if (uRepeatM > -51.5) {
      // -51 CITY_SIDEWALK_PAVER: modular 0.6×0.3m interlocking pavers with joint AO & micro variation
      vec2 pv = cPosXY / vec2(.62, .32);
      pv.x += .5 * mod(floor(pv.y), 2.);
      vec2 pvCell = floor(pv);
      vec2 pvAt = abs(fract(pv) - .5);
      vec2 pvPx = max(fwidth(pv), vec2(.003));
      float pvFade = 1. - smoothstep(.18, .72, max(pvPx.x, pvPx.y));
      float pvJoint = max(smoothstep(.455, .498, pvAt.x), smoothstep(.445, .498, pvAt.y)) * pvFade;
      float pvHash = fract(sin(dot(pvCell, vec2(23.14, 71.93))) * 1952.7);
      float pvMacro = texture(uSoil, cPosXY * .045).r;
      float pvGrain = texture(uMicro, cPosXY * 1.8).r;
      vec3 slab = mix(base.rgb, vec3(.47, .45, .41), .28);
      slab *= (.84 + .22 * pvHash + .12 * (pvMacro - .5) + .12 * (pvGrain - .5));
      base.rgb = slab * (1. - .38 * pvJoint);
      vec2 pBump = (texture(uMicro, cPosXY * 2.5).rg - .5) * .12;
      n = normalize(n + vec3(pBump, 0.) * pvFade);
      groundRough = clamp(.68 + .16 * pvGrain + .12 * pvJoint, .55, .92);
      cityMetal = 0.;
    } else if (uRepeatM > -52.5) {
      // -52 CITY_ASPHALT_REAL: weathered dark charcoal asphalt, aggregate micro-bump & tar cracks
      vec2 aUV = cPosXY;
      float agg = texture(uMicro, aUV * 1.9).r;
      float aPatch = texture(uSoil, aUV * .048).r;
      float crack = smoothstep(.42, .56, texture(uOrm, aUV * .085).r);
      vec3 asp = mix(vec3(.048, .051, .057), vec3(.105, .108, .115), smoothstep(.10, .42, aPatch));
      asp *= .80 + .36 * agg;
      asp = mix(asp, vec3(.026, .028, .032), crack * .72);
      // Preserve painted markings inside asphalt atlases if bright
      float brightMark = smoothstep(.42, .62, dot(base.rgb, vec3(.333)));
      base.rgb = mix(asp, base.rgb, brightMark * .85);
      vec2 aBump = (texture(uMicro, aUV * 2.6).rg - .5) * .18;
      n = normalize(n + vec3(aBump, 0.) * cFade);
      groundRough = clamp(mix(.78, .54, crack) + .12 * (agg - .5) - .10 * aPatch, .44, .92);
      cityMetal = 0.;
    } else if (uRepeatM > -53.5) {
      // -53 CITY_NEAR_ARCH_PBR: preserve authored B04/O05/P09/M01 color atlas, add glass IBL & micro-masonry!
      float lum = dot(base.rgb, vec3(.299, .587, .114));
      float cool = clamp((base.b - base.r) * 3.8, 0., 1.);
      float glassLikely = smoothstep(.16, .42, cool) * (1. - smoothstep(.36, .64, lum)) * (1. - smoothstep(.25, .65, cNormAbs.z));
      // Subtle per-instance warmth/weathering shift without distorting authored facades
      vec3 toneShift = mix(vec3(.93, .95, .98), vec3(1.06, 1.01, .94), cWarm);
      float wallDirt = (1. - smoothstep(.08, .28, cNoiseA)) * (.07 + .12 * cWear) * (1. - glassLikely);
      base.rgb *= mix(toneShift * (1. - wallDirt) * cSplash, vec3(.92, .97, 1.04), glassLikely * .45);
      vec2 mBump = (texture(uMicro, cWallUV * 1.4).rg - .5) * .08 * (1. - glassLikely);
      n = normalize(n + vec3(mBump, 0.) * cFade);
      groundRough = mix(clamp(.74 + .14 * cNoiseB, .58, .92), .10, glassLikely);
      cityGlassMask = glassLikely;
      cityMetal = glassLikely * .12;
    } else if (uRepeatM > -54.5) {
      // -54 CITY_SKYLINE_PBR: multi-archetype distant facades with anti-aliased frames, blinds & Fresnel glass
      if (cNormAbs.z < .3) {
        float bSeed = fract(sin(floor((cNormAbs.x > cNormAbs.y ? vPos.x : vPos.y) * .25) * 1.13 + cArch * 7.1) * 437.5);
        vec2 grid = cWallUV / vec2(2.6 + 1.0 * bSeed, 3.05);
        vec2 at = abs(fract(grid) - .5);
        vec2 px = max(fwidth(grid), vec2(.003));
        float gFade = 1. - smoothstep(.28, 1.35, max(px.x, px.y));
        vec2 ap = 1. - smoothstep(vec2(.27, .30) - px * .5, vec2(.27, .30) + px * .5, at);
        float pane = ap.x * ap.y;
        float mullion = (1. - smoothstep(.014, .019 + px.x, at.x)) * pane;
        float frame = clamp((1. - smoothstep(vec2(.27, .30), vec2(.32, .35) + px * .4, at).x * smoothstep(vec2(.27, .30), vec2(.32, .35) + px * .4, at).y) * 0., 0., 1.);
        float floorBand = smoothstep(.43, .49, at.y);
        float blinds = fract(sin(dot(floor(grid), vec2(12.71, 78.83))) * 543.1);
        float warmW = smoothstep(.88, .99, fract(blinds * 5.7));
        vec3 wallCol = base.rgb * (.84 + .22 * bSeed - .18 * floorBand * gFade) * cSplash;
        vec3 winCol = mix(vec3(.024, .046, .062), vec3(.16, .20, .23), blinds * .65) + vec3(.32, .25, .15) * warmW * .25;
        winCol = mix(winCol, vec3(.13, .15, .17), mullion * .82 * gFade);
        base.rgb = mix(wallCol, winCol, mix(.32, pane, gFade));
        groundRough = mix(.82, .14, pane * gFade);
        cityGlassMask = pane * gFade;
      } else {
        base.rgb *= .72 + .34 * texture(uOrm, cPosXY * .055).g;
        groundRough = .76;
      }
      cityMetal = 0.;
    } else if (uRepeatM > -55.5) {
      // -55 CITY_BENCH_WOOD: warm weathered oak/larch slats
      float grain = sin(cPosXY.x * 48. + cNoiseB * 9.);
      base.rgb = vec3(.31, .195, .105) * (.85 + .18 * grain + .14 * cNoiseA);
      groundRough = .74;
      cityMetal = 0.;
    } else {
      // -56 CITY_MULCH_SOIL: dark bark mulch inside street tree pits
      float mTex = texture(uMicro, cPosXY * 2.8).r;
      base.rgb = vec3(.105, .072, .048) * (.72 + .54 * mTex);
      vec2 mb = (texture(uMicro, cPosXY * 3.8).rg - .5) * .22;
      n = normalize(n + vec3(mb, 0.));
      groundRough = .95;
      cityMetal = 0.;
    }
  } else
`;

export function cityLightGLSL(ibl) {
  const skyRef = ibl
    ? 'textureLod(uIblSpec, toIbl(cRefRay), min(uIblMaxLod, mix(.65, 2.2, clamp(groundRough, 0., 1.)))).rgb'
    : 'mix(uSkyGround, uSkyTop, clamp(cRefRay.z * .5 + .5, 0., 1.))';
  return `
      if (cityGlassMask > .001) {
        vec3 cRefRay = reflect(-view, n);
        float cNV = max(0., dot(n, view));
        float cFresnel = .05 + .92 * pow(1. - cNV, 5.);
        vec3 cEnv = ${skyRef};
        float cSpecGain = uIblGain > 0. ? uIblGain * 1.15 : 1.;
        lit = mix(lit, cEnv * cSpecGain, clamp(cFresnel * cityGlassMask * .92, 0., .88));
      }
      if (cityFoliageMask > .001) {
        float backLit = pow(clamp(dot(-view, uSun), 0., 1.), 3.0);
        float sunSide = .45 + .55 * max(0., dot(n, uSun));
        lit += base.rgb * vec3(.44, .56, .16) * backLit * uSunGain * (.38 + .62 * shade) * sunSide * .65;
      }
  `;
}
