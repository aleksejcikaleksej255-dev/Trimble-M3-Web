// E03 scoped fence and Focus optics quality v1
import {attachE03Finish,attachE03PrismEnvironment} from './e03-material-quality.mjs';
import {configureE03Day,markE03OpticalShadow,E03_DYNAMIC_SHADOW_IDS} from './e03-optical-light.mjs';
// GeoLab E03 ground quality scope
import {observeE03GroundMission,verifyE03GroundAsset,E03_GROUND_CONTEXT_ROWS,e03OpticalGroundKind,loadE03OpticsGround,e03GroundUV,applyE03OpticsGround} from '../quality/e03-ground-context.mjs';
// E02 scoped gallery and Nikon optical quality v1
import {attachE02Finish} from './e02-material-quality.mjs';
import {configureE02Day,markE02OpticalShadow} from './e02-optical-light.mjs';
import {usesFullCityRing,cityRingFile,cityRingRows} from './authored-city-ring.mjs';
// GeoLab E02 ground quality scope
import {observeE02GroundMission,verifyE02GroundAsset,E02_GROUND_CONTEXT_ROWS,e02OpticalGroundKind,loadE02OpticsGround,e02GroundUV,applyE02OpticsGround} from '../quality/e02-ground-context.mjs';
// E01 scoped material and contact quality v1
import {attachE01Finish} from './e01-material-quality.mjs';
import {configureE01Day,makeE01Sky,markE01OpticalShadow,attachE01CityPBR} from './e01-optical-light.mjs';
// GeoLab E01 ground quality scope
import {observeE01GroundMission,verifyE01GroundAsset,E01_GROUND_CONTEXT_ROWS,e01OpticalGroundKind,loadE01OpticsGround,e01GroundUV,applyE01OpticsGround} from '../quality/e01-ground-context.mjs';
/* Shared real 3D optical world adapter for GeoLab №3–5 (E01, E02, E03).
 *
 * Uses the EXACT same glTF/GLB assets, photographic sky, textured Field_clay ground,
 * Antigravity PBR city ring, and named measurement/distractor/occluder nodes as the
 * exterior WebGL2 viewer. Follows the design of F01's native-scene.mjs without
 * modifying any F01 files or src/.
 *
 * Coordinate convention (identical to renderer-final.mjs & Three.js camera YXZ):
 *   ENU (E, N, Z_up)  <->  Three.js / glTF (X = E, Y = Z_up, Z = -N)
 *   azDeg = 0 -> North (+N, Three -Z), azDeg = 90 -> East (+E, Three +X)
 *   elevDeg > 0 -> Up (+Z_up, Three +Y)
 */

const DEG = Math.PI / 180;

export function enuToThree(e, n, z = 0) {
  return [e, z, -n];
}

export function threeToEnu(x, y, z) {
  return [x, -z, y];
}

export function lookDirThree(azDeg, elevDeg) {
  const a = azDeg * DEG;
  const el = elevDeg * DEG;
  const ce = Math.cos(el);
  return [Math.sin(a) * ce, Math.sin(el), -Math.cos(a) * ce];
}

export function parseGLBMinimal(ab) {
  const dv = new DataView(ab);
  if (dv.getUint32(0, true) !== 0x46546C67) throw new Error('Invalid GLB magic');
  const total = dv.getUint32(8, true);
  let off = 12, json = null, bin = null;
  while (off < total) {
    const len = dv.getUint32(off, true);
    const type = dv.getUint32(off + 4, true);
    off += 8;
    if (type === 0x4E4F534A) {
      json = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, off, len)));
    } else if (type === 0x004E4942) {
      bin = new Uint8Array(ab, off, len);
    }
    off += len;
  }
  if (!json || !bin) throw new Error('GLB missing JSON or BIN chunk');
  return { json, bin };
}

function readAccessor(glb, accIdx) {
  const acc = glb.json.accessors[accIdx];
  const bv = glb.json.bufferViews[acc.bufferView];
  const byteOff = glb.bin.byteOffset + (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const compCount = acc.type === 'VEC4' ? 4 : acc.type === 'VEC3' ? 3 : acc.type === 'VEC2' ? 2 : 1;
  const len = acc.count * compCount;
  const ct = acc.componentType;
  let arr;
  if (ct === 5126) arr = new Float32Array(glb.bin.buffer.slice(byteOff, byteOff + len * 4));
  else if (ct === 5123) arr = new Uint16Array(glb.bin.buffer.slice(byteOff, byteOff + len * 2));
  else if (ct === 5125) arr = new Uint32Array(glb.bin.buffer.slice(byteOff, byteOff + len * 4));
  else if (ct === 5121) arr = new Uint8Array(glb.bin.buffer.slice(byteOff, byteOff + len));
  else throw new Error(`Unsupported accessor componentType ${ct}`);
  return { values: arr, count: acc.count, itemSize: compCount };
}

function classifyNodeName(name) {
  if (!name) return 'world';
  if (name.startsWith('MEAS_')) return 'meas';
  if (name.startsWith('WRONG_')) return 'wrong';
  if (name.startsWith('OCCL_')) return 'occluder';
  return 'world';
}

export function createSharedOpticsWorld(T, { rootUrl, quality = 1 } = {}) {
  const base = new URL(rootUrl || '../', location.href);
  const scene = new T.Scene();
  scene.background = new T.Color(0x9cb9d2);
  scene.fog = new T.FogExp2(0xbfd0dc, 0.0028);

  const hemi = new T.HemisphereLight(0xdcebff, 0x8b7e68, 1.38);
  hemi.position.set(0, 1, 0);
  scene.add(hemi);

  const sun = new T.DirectionalLight(0xfff1d8, 2.05);
  sun.position.set(-55, 78, 46);
  sun.castShadow = false;
  scene.add(sun);

  const camera = new T.PerspectiveCamera(46, 1, 0.08, 950);
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = false;

  const glbCache = new Map();
  const dynamicGroups = new Map();
  const rayTargets = [];
  let skyDome = null;
  let isE01Quality = false;
  let isE02Quality = false;
  let isE03Quality = false;
  let totalTris = 0;
  let soilMap = null;
  let e01GroundMaps=null;
  let e02GroundMaps=null;
  let e03GroundMaps=null;
  let ready = false;
  let originENU = [0, 0, 0];

  async function loadImageTexture(relUrl, srgb = true, repeat = true) {
    const url = new URL(relUrl, base);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Texture HTTP ${res.status}: ${relUrl}`);
    const bmp = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none' });
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    c.getContext('2d').drawImage(bmp, 0, 0);
    bmp.close();
    const tx = new T.CanvasTexture(c);
    tx.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
    tx.flipY = false;
    tx.wrapS = tx.wrapT = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping;
    tx.anisotropy = 4;
    tx.needsUpdate = true;
    return tx;
  }

  async function buildSkyDome() {
    try {
      if(isE01Quality){scene.background=await makeE01Sky(T,base);return;}
      if(isE02Quality){scene.background=await makeE01Sky(T,base);return;}
      if(isE03Quality){scene.background=await makeE01Sky(T,base);return;}
      const tex = await loadImageTexture('geo/terrain/kloofendal_48d_partly_cloudy.jpg', true, true);
      tex.flipY = true;
      skyDome = new T.Mesh(
        new T.SphereGeometry(480, 32, 18),
        new T.MeshBasicMaterial({ map: tex, side: T.BackSide, depthWrite: false, fog: false })
      );
      skyDome.frustumCulled = false;
      skyDome.name = 'SKY_DOME';
      scene.add(skyDome);
    } catch (e) {
      console.warn('Shared optics sky fallback:', e.message);
    }
  }

  async function fetchGLB(relPath) {
    if (glbCache.has(relPath)) return glbCache.get(relPath);
    const res = await fetch(new URL(relPath, base));
    if (!res.ok) throw new Error(`GLB HTTP ${res.status}: ${relPath}`);
    const raw=await res.arrayBuffer();await verifyE01GroundAsset(relPath,raw);await verifyE02GroundAsset(relPath,raw);await verifyE03GroundAsset(relPath,raw);
    const parsed = parseGLBMinimal(raw);
    glbCache.set(relPath, parsed);
    return parsed;
  }

  async function decodeEmbeddedTex(glb, texIdx, cacheMap, srgb = true) {
    if (texIdx === undefined) return null;
    const texKey=srgb?texIdx:"linear:"+texIdx;if (cacheMap.has(texKey)) return cacheMap.get(texKey);
    const tdef = glb.json.textures?.[texIdx];
    const idef = glb.json.images?.[tdef?.source];
    const bv = glb.json.bufferViews?.[idef?.bufferView];
    if (!bv) return null;
    const raw = glb.bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
    const bmp = await createImageBitmap(new Blob([raw], { type: idef.mimeType || 'image/png' }), { colorSpaceConversion: 'none' });
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    c.getContext('2d').drawImage(bmp, 0, 0);
    bmp.close();
    const map = new T.CanvasTexture(c);
    map.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
    map.flipY = false;
    const smp = glb.json.samplers?.[tdef.sampler] || {};
    const wrap = (w) => w === 33071 ? T.ClampToEdgeWrapping : w === 33648 ? T.MirroredRepeatWrapping : T.RepeatWrapping;
    map.wrapS = wrap(smp.wrapS);
    map.wrapT = wrap(smp.wrapT);
    map.anisotropy = 4;
    map.needsUpdate = true;
    cacheMap.set(texKey, map);
    return map;
  }

  async function instantiateGLB(relPath, {
    id,
    positionENU = [0, 0, 0],
    rotationZ = 0,
    scale = [1, 1, 1],
    visible = true,
    raycastable = true,
    isCity = false,
  }) {
    const glb = await fetchGLB(relPath);
    const texCache = new Map();
    const matCache = new Map();
    const group = new T.Group();
    group.name = id;
    const [ex, ny, zu] = positionENU;
    group.position.set(ex, zu, -ny);
    group.rotation.set(0, rotationZ, 0);
    group.scale.set(scale[0], scale[2] ?? scale[1], scale[1]);
    group.visible = visible;

    const getMat = async (mIdx, hasVertColor) => {
      const key = `${mIdx}|${hasVertColor ? 1 : 0}`;
      if (matCache.has(key)) return matCache.get(key);
      const m = glb.json.materials?.[mIdx] || {};
      const pbr = m.pbrMetallicRoughness || {};
      const baseCol = pbr.baseColorFactor || [1, 1, 1, 1];
      const tex = await decodeEmbeddedTex(glb, pbr.baseColorTexture?.index, texCache);
      const isMask = m.alphaMode === 'MASK';
      const isBlend = m.alphaMode === 'BLEND' || baseCol[3] < 0.99;
      const isUnlit = Boolean(m.extensions?.KHR_materials_unlit);
      const opt = {
        color: new T.Color().setRGB(baseCol[0], baseCol[1], baseCol[2]),
        map: tex || null,
        side: m.doubleSided ? T.DoubleSide : T.FrontSide,
        transparent: isBlend,
        opacity: baseCol[3],
        alphaTest: isMask ? (m.alphaCutoff ?? 0.45) : 0,
        depthWrite: !isBlend,
        vertexColors: hasVertColor,
      };
      // Apply real textured Field_clay soil map for bare site ground!
      if (m.name === 'Field_clay' && soilMap) {
        opt.map = soilMap;
        opt.color.setRGB(0.88, 0.80, 0.68);
        opt.roughness = 0.94;
        opt.metalness = 0.0;
      }
      if (isCity && !opt.map) {
        opt.color.multiplyScalar(0.95);
      }
      const mat = isUnlit
        ? new T.MeshBasicMaterial(opt)
        : new T.MeshStandardMaterial({
            ...opt,
            roughness: m.name === 'Field_clay' ? 0.94 : (pbr.roughnessFactor ?? 0.72),
            metalness: m.name === 'Field_clay' ? 0.0 : (pbr.metallicFactor ?? 0.05),
            emissive: new T.Color(...(m.emissiveFactor || [0, 0, 0])),
          });
      applyE03OpticsGround(mat,e03OpticalGroundKind(relPath,m.name),e03GroundMaps);
      applyE02OpticsGround(mat,e02OpticalGroundKind(relPath,m.name),e02GroundMaps);
      applyE01OpticsGround(mat,e01OpticalGroundKind(relPath,m.name),e01GroundMaps);
      if(isE01Quality){
        mat.name=m.name||'';
        attachE01Finish(mat,relPath,m.name);
        if(isCity)await attachE01CityPBR(mat,m,index=>decodeEmbeddedTex(glb,index,texCache,false));
      }
      if(isE02Quality){
        mat.name=m.name||'';
        attachE02Finish(mat,relPath,m.name);
        if(isCity)await attachE01CityPBR(mat,m,index=>decodeEmbeddedTex(glb,index,texCache,false));
      }
      if(isE03Quality){
        mat.name=m.name||'';
        attachE03Finish(mat,relPath,m.name);
        if(quality!==0)attachE03PrismEnvironment(mat,relPath,m.name,scene.background);
        if(isCity)await attachE01CityPBR(mat,m,index=>decodeEmbeddedTex(glb,index,texCache,false));
      }
      matCache.set(key, mat);
      return mat;
    };

    const visitNode = async (nodeIdx, parentObj) => {
      const n = glb.json.nodes[nodeIdx];
      const nodeObj = new T.Group();
      nodeObj.name = n.name || id;
      if (n.matrix) {
        nodeObj.matrixAutoUpdate = false;
        nodeObj.matrix.fromArray(n.matrix);
      } else {
        if (n.translation) nodeObj.position.set(...n.translation);
        if (n.rotation) nodeObj.quaternion.set(...n.rotation);
        if (n.scale) nodeObj.scale.set(...n.scale);
      }
      parentObj.add(nodeObj);

      if (n.mesh !== undefined) {
        const meshDef = glb.json.meshes[n.mesh];
        for (const pr of meshDef.primitives) {
          if ((pr.mode ?? 4) !== 4) continue;
          const pos = readAccessor(glb, pr.attributes.POSITION);
          const geo = new T.BufferGeometry();
          geo.setAttribute('position', new T.BufferAttribute(pos.values, 3));
          if (pr.attributes.NORMAL !== undefined) {
            geo.setAttribute('normal', new T.BufferAttribute(readAccessor(glb, pr.attributes.NORMAL).values, 3));
          }
          const matDef = glb.json.materials?.[pr.material] || {};
          const uvInfo = matDef.pbrMetallicRoughness?.baseColorTexture;
          const tf = uvInfo?.extensions?.KHR_texture_transform || {};
          const uvAttr = pr.attributes['TEXCOORD_' + (tf.texCoord ?? uvInfo?.texCoord ?? 0)];
          const e01Kind=e01OpticalGroundKind(relPath,matDef.name);
          const e02Kind=e02OpticalGroundKind(relPath,matDef.name);
          const e03Kind=e03OpticalGroundKind(relPath,matDef.name);
          if(e03Kind&&e03GroundMaps){e03GroundUV(T,geo,pos.values,pos.count,e03Kind);}
          else if(e02Kind&&e02GroundMaps){e02GroundUV(T,geo,pos.values,pos.count,e02Kind);}
          else if(e01Kind&&e01GroundMaps){e01GroundUV(T,geo,pos.values,pos.count,e01Kind);}
          else if (matDef.name === 'Field_clay') {
            // World-space UV projection so clay loam texture never stretches!
            const uv = new Float32Array(pos.count * 2);
            for (let i = 0; i < pos.count; i++) {
              uv[i * 2] = pos.values[i * 3] / 4.0;
              uv[i * 2 + 1] = -pos.values[i * 3 + 2] / 4.0;
            }
            geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
          } else if (uvAttr !== undefined) {
            const uv = readAccessor(glb, uvAttr).values;
            if (tf.offset || tf.scale || tf.rotation) {
              const sn = Math.sin(tf.rotation || 0), cs = Math.cos(tf.rotation || 0);
              const ox = tf.offset?.[0] || 0, oy = tf.offset?.[1] || 0;
              const sx = tf.scale?.[0] ?? 1, sy = tf.scale?.[1] ?? 1;
              for (let i = 0; i < uv.length; i += 2) {
                const x = uv[i] * sx, y = uv[i + 1] * sy;
                uv[i] = ox + x * cs - y * sn;
                uv[i + 1] = oy + x * sn + y * cs;
              }
            }
            geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
          }
          if (pr.attributes.COLOR_0 !== undefined) {
            const c = readAccessor(glb, pr.attributes.COLOR_0);
            geo.setAttribute('color', new T.BufferAttribute(c.values, c.itemSize));
          }
          if (pr.indices !== undefined) {
            geo.setIndex(new T.BufferAttribute(readAccessor(glb, pr.indices).values, 1));
          }
          if (pr.attributes.NORMAL === undefined) geo.computeVertexNormals();
          geo.computeBoundingBox();
          geo.computeBoundingSphere();

          const mat = await getMat(pr.material, pr.attributes.COLOR_0 !== undefined);
          // Override dynamic stake node name per hammered slot so ST2 distinguishes W1 vs W2!
          // E03_GLASS_CALIBRATION_V1: only actual separated glass is a reflector.
          const e03Glass=n.extras?.e03Reflector===true&&(
            (id==='e03-playable'&&matDef.name==='PrismGlass'&&relPath.endsWith('kit-e03-playable-optical.glb'))||
            (id==='e03-prism'&&matDef.name==='PGls'&&relPath.endsWith('kit-e03-prism-optical.glb'))||
            (['e03-stake-w1','e03-stake-w2'].includes(id)&&matDef.name==='StakeGlass'&&relPath.endsWith('kit-e03-stake-optical.glb')));
          const effectiveName = e03Glass && n.name==='MEAS_WITNESS_STAKE' && id === 'e03-stake-w1' ? 'MEAS_STAKE_W1'
            : e03Glass && n.name==='MEAS_WITNESS_STAKE' && id === 'e03-stake-w2' ? 'MEAS_STAKE_W2'
            : (n.name || meshDef.name || id);
          // Make interactive measurement & distractor surfaces double-sided for reliable rays/glancing angles
          const kind = classifyNodeName(effectiveName);
          if (kind !== 'world' && mat.side !== T.DoubleSide) {
            mat.side = T.DoubleSide;
          }
          const mesh = new T.Mesh(geo, mat);
          mesh.name = effectiveName;
          mesh.userData = { nodeName: effectiveName, assetId: id, kind,...(e03Glass?{e03ReflectorMaterial:matDef.name}: {}) };
          mesh.castShadow = false;
          mesh.receiveShadow = false;
          if(isE01Quality)markE01OpticalShadow(mesh,id,relPath,mat.name||"");
          if(isE02Quality)markE02OpticalShadow(mesh,id,relPath,mat.name||"");
          if(isE03Quality)markE03OpticalShadow(mesh,id,relPath,mat.name||"");
          nodeObj.add(mesh);
          totalTris += (geo.index ? geo.index.count : pos.count) / 3;
          if (raycastable) rayTargets.push(mesh);
        }
      }
      for (const ci of n.children || []) await visitNode(ci, nodeObj);
    };

    const sceneDef = glb.json.scenes[glb.json.scene || 0];
    for (const ni of sceneDef.nodes) await visitNode(ni, group);
    scene.add(group);
    dynamicGroups.set(id, group);
    return group;
  }

  async function loadMission({ missionCode, origin, assets = [], cityLimit = 72 }) {
    originENU = origin.slice();
    isE01Quality=missionCode==="E01";
    if(isE01Quality)configureE01Day(T,renderer,scene,hemi,sun,originENU,quality);
    isE02Quality=missionCode==="E02";
    if(isE02Quality)configureE02Day(T,renderer,scene,hemi,sun,originENU,quality);
    isE03Quality=missionCode==="E03";
    if(isE03Quality)configureE03Day(T,renderer,scene,hemi,sun,originENU,quality);
    observeE01GroundMission(missionCode);
    observeE02GroundMission(missionCode);
    observeE03GroundMission(missionCode);
    e03GroundMaps=null;
    if(missionCode==='E03')try{e03GroundMaps=await loadE03OpticsGround(T,base);}catch(e){console.warn("E03 optical ground map fallback",e);}
    e02GroundMaps=null;
    if(missionCode==='E02')try{e02GroundMaps=await loadE02OpticsGround(T,base);}catch(e){console.warn("E02 optical ground map fallback",e);}
    e01GroundMaps=null;
    if(missionCode==='E01')try{e01GroundMaps=await loadE01OpticsGround(T,base);}catch(e){console.warn("E01 optical ground map fallback",e);}
    try {
      soilMap = e01GroundMaps?.clay_loam_basecolor || e02GroundMaps?.clay_loam_basecolor || e03GroundMaps?.clay_loam_basecolor || await loadImageTexture('tools/career-second-dot-visual-reference/05/textures/clay_loam_basecolor.png', true, true);
    } catch {}
    await buildSkyDome();
    await instantiateGLB('early-career/terrain-bare-stage5-material.glb', { id: 'ground-bare', raycastable: true });
    await instantiateGLB('early-career/native-stage5-water-grass-organic.glb', { id: 'ground-detail', raycastable: false });
    if(missionCode==='E01')for(const row of E01_GROUND_CONTEXT_ROWS)await instantiateGLB(row.file,{id:row.id,positionENU:row.position,raycastable:false});
    if(missionCode==='E02')for(const row of E02_GROUND_CONTEXT_ROWS)await instantiateGLB(row.file,{id:row.id,positionENU:row.position,raycastable:false});
    if(missionCode==='E03')for(const row of E03_GROUND_CONTEXT_ROWS)await instantiateGLB(row.file,{id:row.id,positionENU:row.position,raycastable:false});

    for (const a of assets) {
      await instantiateGLB(a.file, {
        id: a.id,
        positionENU: a.positionENU || [0, 0, 0],
        rotationZ: a.rotationZ || 0,
        scale: a.scale || [1, 1, 1],
        visible: a.visible !== false,
        raycastable: a.raycastable !== false,
      });
    }

    // Load Antigravity PBR city ring (exact same buildings as exterior view!)
    // E02_FULL_AUTHORED_CITY_V1: same world ring as native exterior, share immutable GLB data.
    // E01_FULL_AUTHORED_CITY v2 cache preserved. No city surfaces enter survey ray targets.
    try {
      const city = await (await fetch(new URL(cityRingFile(missionCode),base))).json();
      const slice = cityRingRows(city,missionCode,cityLimit);
      const templates = new Map();
      const loadCity = async cn => {
        const opts={id:cn.id,positionENU:cn.position,rotationZ:cn.rotation?.[2]||0,scale:cn.scale||[1,1,1],raycastable:false,isCity:true};
        if(!usesFullCityRing(missionCode))return instantiateGLB(cn.file,opts).catch(()=>{});
        if(!templates.has(cn.file)){
          const promise=instantiateGLB(cn.file,opts);
          templates.set(cn.file,promise);
          return promise;
        }
        const original=await templates.get(cn.file);
        const duplicate=original.clone(true);
        duplicate.name=cn.id;
        duplicate.position.set(opts.positionENU[0],opts.positionENU[2]??0,-opts.positionENU[1]);
        duplicate.rotation.set(0,opts.rotationZ,0);
        duplicate.scale.set(opts.scale[0],opts.scale[2]??opts.scale[1],opts.scale[1]);
        duplicate.traverse(obj=>{
          if(!obj.isMesh)return;
          obj.userData={...obj.userData,assetId:cn.id};
          totalTris+=(obj.geometry.index?obj.geometry.index.count:obj.geometry.attributes.position.count)/3;
        });
        scene.add(duplicate);
        dynamicGroups.set(cn.id,duplicate);
        return duplicate;
      };
      for(let i=0;i<slice.length;i+=6)await Promise.all(slice.slice(i,i+6).map(loadCity));
    } catch (e) {
      if(usesFullCityRing(missionCode))throw e;
      console.warn('Shared optics city ring optional skip:',e.message);
    }

    scene.updateMatrixWorld(true);
    if(isE01Quality&&renderer.shadowMap.enabled)renderer.shadowMap.needsUpdate=true;
    if(isE02Quality&&renderer.shadowMap.enabled)renderer.shadowMap.needsUpdate=true;
    if(isE03Quality&&renderer.shadowMap.enabled)renderer.shadowMap.needsUpdate=true;
    ready = true;
    return getDiagnostics();
  }

  function setDynamicObject(id, { visible, positionENU, rotationZ } = {}) {
    const g = dynamicGroups.get(id);
    if (!g) return false;
    const e02OccluderChange=isE02Quality&&id==="e02-occluder"&&((visible!==undefined&&g.visible!==Boolean(visible))||positionENU||rotationZ!==undefined);
    const e03MovingShadow=isE03Quality&&E03_DYNAMIC_SHADOW_IDS.includes(id)&&(
      (visible!==undefined&&g.visible!==Boolean(visible))||
      (positionENU&&(g.position.x!==positionENU[0]||g.position.y!==(positionENU[2]??0)||g.position.z!==-positionENU[1]))||
      (rotationZ!==undefined&&g.rotation.y!==rotationZ));
    if (visible !== undefined) g.visible = Boolean(visible);
    if (positionENU) g.position.set(positionENU[0], positionENU[2] ?? 0, -positionENU[1]);
    if (rotationZ !== undefined) g.rotation.set(0, rotationZ, 0);
    g.updateMatrixWorld(true);
    if(isE01Quality&&(id==="e01-playable"||id==="e01-after-playable")&&renderer.shadowMap.enabled&&(visible!==undefined||positionENU||rotationZ!==undefined))renderer.shadowMap.needsUpdate=true;
    if(e02OccluderChange&&renderer.shadowMap.enabled)renderer.shadowMap.needsUpdate=true;
    if(e03MovingShadow&&renderer.shadowMap.enabled)renderer.shadowMap.needsUpdate=true;
    return true;
  }

  function isObjectActuallyVisible(obj) {
    let cur = obj;
    while (cur) {
      if (!cur.visible) return false;
      cur = cur.parent;
    }
    return true;
  }

  function castOpticalRay(stationENU, azDeg, elevDeg, maxDist = 220) {
    if (!ready) return { hit: false, reason: 'not_ready' };
    scene.updateMatrixWorld(true);
    const oArr = enuToThree(stationENU[0], stationENU[1], stationENU[2]);
    const dArr = lookDirThree(azDeg, elevDeg);
    const origin = new T.Vector3(...oArr);
    const dir = new T.Vector3(...dArr).normalize();
    const ray = new T.Raycaster(origin, dir, 0.08, maxDist);
    const visibleMeshes = rayTargets.filter(isObjectActuallyVisible);
    const hits = ray.intersectObjects(visibleMeshes, false);
    if (!hits.length) return { hit: false, distance: null };
    const h = hits[0];
    const [e, n, z] = threeToEnu(h.point.x, h.point.y, h.point.z);
    const local = [e - originENU[0], n - originENU[1], z - originENU[2]];
    const nodeName = h.object.userData?.nodeName || h.object.name || '';
    const kind = h.object.userData?.kind || classifyNodeName(nodeName);
    // Actual first-hit mesh, not a target list or snapped aim. The optical reference
    // is computed from the glass-only geometry's own bound center in its actual world transform.
    let calibration=null;
    const material=h.object.userData?.e03ReflectorMaterial;
    if(material&&h.object.geometry?.boundingBox){
      const center=h.object.geometry.boundingBox.getCenter(new T.Vector3()).applyMatrix4(h.object.matrixWorld);
      const delta=center.clone().sub(origin),project=delta.dot(dir);
      const crossTrackM=delta.clone().addScaledVector(dir,-project).length();
      const centerENU=threeToEnu(center.x,center.y,center.z).map(x=>Number(x.toFixed(5)));
      const rawHitENU=[e,n,z].map(x=>Number(x.toFixed(5)));
      const ht=nodeName.startsWith('MEAS_STAKE_')?.94:1.5;
      calibration={kind:'physical-glass-centroid',material,nodeName,assetId:h.object.userData.assetId,
        centerENU,rawHitENU,rawDistance:Number(h.distance.toFixed(5)),correctionM:Number((delta.length()-h.distance).toFixed(5)),
        crossTrackM:Number(crossTrackM.toFixed(5)),targetFootENU:[centerENU[0],centerENU[1],Number((centerENU[2]-ht).toFixed(5))]};
    }
    return {
      hit: true,
      ...(calibration?{calibration}:{}),
      distance: Number(h.distance.toFixed(4)),
      enu: [Number(e.toFixed(4)), Number(n.toFixed(4)), Number(z.toFixed(4))],
      local: [Number(local[0].toFixed(4)), Number(local[1].toFixed(4)), Number(local[2].toFixed(4))],
      nodeName,
      assetId: h.object.userData?.assetId || '',
      kind,
    };
  }

  function renderView(ctx2d, w, h, stationENU, azDeg, elevDeg, fovDeg, maxRes = 960) {
    if (!ready) return false;
    const cap = Math.min(maxRes, quality === 0 ? 520 : quality === 2 ? 1200 : 880);
    const rw = Math.min(cap, Math.max(2, Math.round(w)));
    const rh = Math.max(2, Math.round(rw * h / Math.max(1, w)));
    if (renderer.domElement.width !== rw || renderer.domElement.height !== rh) {
      renderer.setSize(rw, rh, false);
    }
    const [x, y, z] = enuToThree(stationENU[0], stationENU[1], stationENU[2]);
    camera.position.set(x, y, z);
    camera.aspect = w / Math.max(1, h);
    camera.fov = fovDeg;
    camera.rotation.order = 'YXZ';
    camera.rotation.set(elevDeg * DEG, -azDeg * DEG, 0);
    camera.updateProjectionMatrix();
    if (skyDome) skyDome.position.copy(camera.position);
    renderer.render(scene, camera);
    ctx2d.drawImage(renderer.domElement, 0, 0, w, h);
    return true;
  }

  function getDiagnostics() {
    const gl = renderer.getContext();
    return {
      ready,
      triangles: Math.round(totalTris),
      drawCalls: renderer.info?.render?.calls || 0,
      glErrors: gl ? gl.getError() : 0,
      loadedModels: glbCache.size,
      rayMeshes: rayTargets.length,
    };
  }

  return {
    scene,
    camera,
    renderer,
    loadMission,
    setDynamicObject,
    castOpticalRay,
    renderView,
    getDiagnostics,
    isReady: () => ready,
  };
}
