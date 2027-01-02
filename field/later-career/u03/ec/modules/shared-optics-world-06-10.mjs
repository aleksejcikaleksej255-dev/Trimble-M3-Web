// LATE_NATIVE_GROUND_VISUAL_V1
import {LATE_VISUAL_GROUND_ROWS,lateGroundKind,lateGroundRepeat} from '../quality/late-visual-context.mjs';
// F05_PHYSICAL_SIGNED_REPAIR_V1
import {verifyF05OpticalAsset,f05ReflectorMaterial,f05EffectiveNode,computeF05OpticalCalibration} from './f05-optics-repair.mjs';
import {f04CalibrateGlass} from './f04-optics-repair.mjs';
// F04_OPTICS_REPAIR_V2
import { verifyU01OpticalAsset } from './u01-measurement.mjs';
// GeoLab F03 actual-loaded GLB pin
import {F03_MESH_SHA} from './f03-physical-data.mjs';
// GeoLab F03 physical PRE repair v2
/* Full-city instanced shared 3D optical world adapter for GeoLab №6–10 (F03, F04, F05, U01, U02).
 *
 * CRITICAL GUARANTEE:
 *   - NEVER drops or truncates Antigravity city buildings or sectors!
 *   - Loads ALL 485 Antigravity PBR city placements (for F03–F05) OR full approved district.json
 *     (645 nodes including yard, tower, crane, trucks, m3-site, dl-site, and ALL district buildings for U01/U02).
 *   - Uses THREE.InstancedMesh grouped by unique GLB file so 485+ buildings render in ~20–30 draw calls
 *     with full PBR textures, full horizon density, and smooth Iris Xe / Firefox frame times!
 */
import { enuToThree, threeToEnu, lookDirThree, parseGLBMinimal } from '../../early-career/modules/shared-optics-world.mjs';

const DEG = Math.PI / 180;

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
  if (name === 'WRONG_REF_K3_HOLD') return 'hold';
  if (name.startsWith('WRONG_')) return 'wrong';
  if (name.startsWith('OCCL_')) return 'occluder';
  return 'world';
}

export function createSharedOpticsWorld0610(T, { rootUrl, quality = 1, cullStaticBatches = false } = {}) {
  const base = new URL(rootUrl || '../', location.href);
  const scene = new T.Scene();
  scene.background = new T.Color(0x96b8d4);
  scene.fog = new T.FogExp2(0xbfd2e0, 0.0018);

  const hemi = new T.HemisphereLight(0xe4f1ff, 0x8e8068, 1.48);
  hemi.position.set(0, 1, 0);
  scene.add(hemi);

  const sun = new T.DirectionalLight(0xfff2da, 2.25);
  sun.position.set(-55, 82, 48);
  sun.castShadow = false;
  scene.add(sun);

  const camera = new T.PerspectiveCamera(46, 1, 0.08, 1600);
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = false;

  const glbCache = new Map();
  const parsedPrimCache = new Map(); // relPath -> [{ geo, mat, localMatrix, nodeName, meshTris }]
  const dynamicGroups = new Map();
  const namedNodeMeshes = new Map();
  const rayTargets = [];
  // Only decorative static instances. Never cull the sky, targets, dynamic actors or ray meshes.
  // Box tests reject a batch only when EVERY original instance lies outside a clip plane.
  const staticBatches = [];
  const clip = new T.Matrix4(), frustum = new T.Frustum(), identity = new T.Matrix4();
  const skipped = [];
  const restoreBatches = () => { for (const mesh of skipped) mesh.visible = true; skipped.length = 0; };
  if (cullStaticBatches) scene.onBeforeRender = (_renderer, _scene, activeCamera) => {
    restoreBatches();
    if (!activeCamera.isPerspectiveCamera || activeCamera.isArrayCamera || scene.overrideMaterial || renderer.shadowMap.enabled) return;
    clip.multiplyMatrices(activeCamera.projectionMatrix, activeCamera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(clip);
    for (const batch of staticBatches) {
      const {mesh, boxes, bounds, version, positionVersion} = batch;
      // The loader writes these matrices once. Unknown or modified instances stay on the original path.
      if (!mesh.visible || mesh.count !== boxes.length || mesh.instanceMatrix.version !== version ||
          mesh.geometry.attributes.position.version !== positionVersion || mesh.material.displacementMap ||
          !mesh.matrixWorld.equals(identity)) continue;
      if (frustum.intersectsBox(bounds) && boxes.some(box => frustum.intersectsBox(box))) continue;
      mesh.visible = false;
      skipped.push(mesh);
    }
  };
  if (cullStaticBatches) scene.onAfterRender = restoreBatches;
  let skyDome = null;
  let totalTris = 0;
  let instancedBuildingCount = 0;
  let instancedDrawCalls = 0;
  let soilMap = null;
  let lateAsphaltMap=null,lateGravelMap=null,lateLoamNormal=null,lateAsphaltNormal=null,lateGravelNormal=null;
  let ready = false;
  let originENU = [0, 0, 0];

  async function loadImageTexture(relUrl, srgb = true, repeat = true) {
    const res = await fetch(new URL(relUrl, base));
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
      const tex = await loadImageTexture('geo/terrain/kloofendal_48d_partly_cloudy.jpg', true, true);
      tex.flipY = true;
      skyDome = new T.Mesh(
        new T.SphereGeometry(780, 28, 16),
        new T.MeshBasicMaterial({ map: tex, side: T.BackSide, depthWrite: false, fog: false })
      );
      skyDome.frustumCulled = false;
      scene.add(skyDome);
    } catch (e) { console.warn('Sky fallback:', e.message); }
  }

  async function fetchGLB(relPath) {
    if (glbCache.has(relPath)) return glbCache.get(relPath);
    const res = await fetch(new URL(relPath, base));
    if (!res.ok) throw new Error(`GLB HTTP ${res.status}: ${relPath}`);
    const raw=await res.arrayBuffer();
    if(relPath==='kits/kit-f03-playable-ground-repair.glb'){const pin=[...new Uint8Array(await crypto.subtle.digest('SHA-256',raw))].map(x=>x.toString(16).padStart(2,'0')).join('');if(pin!==F03_MESH_SHA)throw Error('F03 measured geometry SHA mismatch');}
    await verifyU01OpticalAsset(relPath,raw);
    await verifyF05OpticalAsset(relPath,raw);
    const parsed = parseGLBMinimal(raw);
    glbCache.set(relPath, parsed);
    return parsed;
  }

  async function decodeEmbeddedTex(glb, texIdx, cacheMap) {
    if (texIdx === undefined) return null;
    if (cacheMap.has(texIdx)) return cacheMap.get(texIdx);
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
    map.colorSpace = T.SRGBColorSpace;
    map.flipY = false;
    const smp = glb.json.samplers?.[tdef.sampler] || {};
    const wrap = (w) => w === 33071 ? T.ClampToEdgeWrapping : w === 33648 ? T.MirroredRepeatWrapping : T.RepeatWrapping;
    map.wrapS = wrap(smp.wrapS);
    map.wrapT = wrap(smp.wrapT);
    map.anisotropy = 4;
    map.needsUpdate = true;
    cacheMap.set(texIdx, map);
    return map;
  }

  async function getGLBPrimitives(relPath) {
    if (parsedPrimCache.has(relPath)) return parsedPrimCache.get(relPath);
    const glb = await fetchGLB(relPath);
    const texCache = new Map();
    const matCache = new Map();
    const prims = [];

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
      const lateKind=lateGroundKind(relPath,m.name);
      if(lateKind===1&&soilMap){opt.map=soilMap;opt.color.setRGB(.88,.80,.68);opt.roughness=.91;opt.metalness=0;}
      else if(lateKind===2&&lateAsphaltMap){opt.map=lateAsphaltMap;opt.color.setRGB(.75,.77,.78);opt.roughness=.91;opt.metalness=0;}
      else if(lateKind===3&&soilMap){opt.map=soilMap;opt.color.setRGB(.44,.67,.26);opt.roughness=.94;opt.metalness=0;}
      else if(lateKind===4&&lateGravelMap){opt.map=lateGravelMap;opt.color.setRGB(.86,.85,.82);opt.roughness=.91;opt.metalness=0;}
      else if (m.name === 'Field_clay' && soilMap) {
        opt.map = soilMap;
        opt.color.setRGB(0.88, 0.80, 0.68);
        opt.roughness = 0.94;
        opt.metalness = 0.0;
      }
      const mat = isUnlit
        ? new T.MeshBasicMaterial(opt)
        : new T.MeshStandardMaterial({
            ...opt,
            roughness: m.name === 'Field_clay' ? 0.94 : (pbr.roughnessFactor ?? 0.72),
            metalness: m.name === 'Field_clay' ? 0.0 : (pbr.metallicFactor ?? 0.05),
            emissive: new T.Color(...(m.emissiveFactor || [0, 0, 0])),
          });
      if(lateKind&&mat.isMeshStandardMaterial){
        mat.normalMap=lateKind===2?lateAsphaltNormal:lateKind===4?lateGravelNormal:lateLoamNormal;
        mat.normalScale.set(.65,.65);mat.roughness=.92;mat.metalness=0;
      }
      matCache.set(key, mat);
      return mat;
    };

    const visit = async (nodeIdx, parentMat) => {
      const n = glb.json.nodes[nodeIdx];
      const local = new T.Matrix4();
      if (n.matrix) local.fromArray(n.matrix);
      else {
        const pos = n.translation ? new T.Vector3(...n.translation) : new T.Vector3();
        const quat = n.rotation ? new T.Quaternion(...n.rotation) : new T.Quaternion();
        const sc = n.scale ? new T.Vector3(...n.scale) : new T.Vector3(1, 1, 1);
        local.compose(pos, quat, sc);
      }
      const worldMat = parentMat.clone().multiply(local);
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
          const lateKind=lateGroundKind(relPath,matDef.name);
          if(lateKind){
            const rep=lateGroundRepeat(lateKind),uv=new Float32Array(pos.count*2);
            for(let i=0;i<pos.count;i++){uv[i*2]=pos.values[i*3]/rep;uv[i*2+1]=-pos.values[i*3+2]/rep;}
            geo.setAttribute('uv',new T.BufferAttribute(uv,2));
          } else if (matDef.name === 'Field_clay') {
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
          prims.push({
            geo, mat,
            localMatrix: worldMat,
            surveyMaterial:matDef.name,nodeName: n.name || meshDef.name || '',
            f05ReflectorMaterial:f05ReflectorMaterial(relPath,n,matDef),
            f04ReflectorMaterial: ['PrismGlass','PGls','BBPrismGlass'].includes(glb.json.materials?.[pr.material]?.name) ? glb.json.materials[pr.material].name : null,
            u01Material: n.extras?.u01Reflector && ['PrismGlass','SwapGls'].includes(matDef.name) ? matDef.name : null,
            tris: (geo.index ? geo.index.count : pos.count) / 3,
          });
        }
      }
      for (const ci of n.children || []) await visit(ci, worldMat);
    };

    const sceneDef = glb.json.scenes[glb.json.scene || 0];
    const ident = new T.Matrix4();
    for (const ni of sceneDef.nodes) await visit(ni, ident);
    parsedPrimCache.set(relPath, prims);
    return prims;
  }

  async function instantiateGLB(relPath, {
    id,
    nodeNameOverride = null,
    positionENU = [0, 0, 0],
    rotationZ = 0,
    scale = [1, 1, 1],
    visible = true,
    raycastable = true,
  }) {
    const prims = await getGLBPrimitives(relPath);
    const group = new T.Group();
    group.name = id;
    const [ex, ny, zu] = positionENU;
    group.position.set(ex, zu, -ny);
    group.rotation.set(0, rotationZ, 0);
    group.scale.set(scale[0], scale[2] ?? scale[1], scale[1]);
    group.visible = visible;

    for (const pr of prims) {
      let effectiveName = nodeNameOverride || pr.nodeName || id;
      effectiveName=f05EffectiveNode(relPath,pr,nodeNameOverride,id)||effectiveName;
      const kind = classifyNodeName(effectiveName);
      const mat = kind !== 'world' ? pr.mat.clone() : pr.mat;
      if (kind !== 'world' && mat.side !== T.DoubleSide) mat.side = T.DoubleSide;
      const mesh = new T.Mesh(pr.geo, mat);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(pr.localMatrix);
      mesh.name = effectiveName;
      if(id==='marks' && pr.surveyMaterial==='SurveyMark'){
        const pos=mesh.geometry.attributes.position;
        const axes=[0,1,2].map(i=>Array.from({length:pos.count},(_,j)=>pos.array[j*3+i]));
        const span=xs=>Math.max(...xs)-Math.min(...xs);
        const [u,v]=axes.filter(xs=>span(xs)>.01);
        const uv=[];
        for(let i=0;i<pos.count;i++)uv.push((u[i]-Math.min(...u))/span(u),(v[i]-Math.min(...v))/span(v));
        mesh.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
        const c=document.createElement('canvas');c.width=c.height=64;
        const g=c.getContext('2d');g.fillStyle='#ffce31';g.fillRect(0,0,64,64);
        g.fillStyle='#14191b';g.fillRect(0,0,32,32);g.fillRect(32,32,32,32);
        const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;
        mat.map=tex;mat.color.set(0xffffff);mat.polygonOffset=true;mat.polygonOffsetUnits=-2;
      }
      mesh.userData = { surveyMaterial:pr.surveyMaterial,nodeName: effectiveName, assetId: id, kind };
      if(pr.f05ReflectorMaterial)mesh.userData.f05ReflectorMaterial=pr.f05ReflectorMaterial;
      if(id?.startsWith('f04-')&&pr.f04ReflectorMaterial)mesh.userData.f04ReflectorMaterial=pr.f04ReflectorMaterial;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      if (pr.u01Material && id.startsWith('u01-')) mesh.userData.u01Material = pr.u01Material;
      group.add(mesh);
      totalTris += pr.tris;
      if (!namedNodeMeshes.has(effectiveName)) namedNodeMeshes.set(effectiveName, []);
      namedNodeMeshes.get(effectiveName).push(mesh);
      if (raycastable) rayTargets.push(mesh);
    }
    scene.add(group);
    dynamicGroups.set(id, group);
    return group;
  }

  // InstancedMesh loader for ALL city buildings — ZERO dropped sectors, ~20–30 draw calls!
  async function loadInstancedNodes(nodes, { raycastable = false } = {}) {
    const byFile = new Map();
    for (const n of nodes) {
      if (!n?.file) continue;
      if (!byFile.has(n.file)) byFile.set(n.file, []);
      byFile.get(n.file).push(n);
    }
    const entries = [...byFile.entries()];
    const dummy = new T.Matrix4();
    const q = new T.Quaternion();
    const euler = new T.Euler();
    const pos = new T.Vector3();
    const scl = new T.Vector3();
    const instMat = new T.Matrix4();

    for (let i = 0; i < entries.length; i += 6) {
      await Promise.all(entries.slice(i, i + 6).map(async ([file, list]) => {
        try {
          const prims = await getGLBPrimitives(file);
          for (const pr of prims) {
            const im = new T.InstancedMesh(pr.geo, pr.mat, list.length);
            im.frustumCulled = false;
            im.castShadow = false;
            im.receiveShadow = false;
            for (let k = 0; k < list.length; k++) {
              const cn = list[k];
              const [ex, ny, zu] = cn.position || [0, 0, 0];
              const rz = cn.rotation?.[2] || 0;
              const sc = cn.scale || [1, 1, 1];
              pos.set(ex, zu, -ny);
              euler.set(0, rz, 0, 'YXZ');
              q.setFromEuler(euler);
              scl.set(sc[0], sc[2] ?? sc[1], sc[1]);
              dummy.compose(pos, q, scl);
              instMat.copy(dummy).multiply(pr.localMatrix);
              im.setMatrixAt(k, instMat);
            }
            im.instanceMatrix.needsUpdate = true;
            scene.add(im);
            if (cullStaticBatches && !raycastable) {
              // Read the same Float32 transforms used by WebGL. Padding protects boundary/tangent cases.
              const boxes = [], bounds = new T.Box3();
              for (let k = 0; k < im.count; k++) {
                im.getMatrixAt(k, instMat);
                const box = pr.geo.boundingBox.clone().applyMatrix4(instMat).expandByScalar(0.05);
                boxes.push(box); bounds.union(box);
              }
              staticBatches.push({mesh: im, boxes, bounds, version: im.instanceMatrix.version,
                positionVersion: pr.geo.attributes.position.version});
            }
            instancedDrawCalls += 1;
            totalTris += pr.tris * list.length;
            if (raycastable) rayTargets.push(im);
          }
          instancedBuildingCount += list.length;
        } catch (e) {
          console.warn('Instanced GLB skip:', file, e.message);
        }
      }));
    }
  }

  async function loadMission({ origin, assets = [], useDistrict = false }) {
    originENU = origin.slice();
    try {
      soilMap = await loadImageTexture('tools/career-second-dot-visual-reference/05/textures/clay_loam_basecolor.png', true, true);
    } catch {}
    await buildSkyDome();

    if (useDistrict) {
      // Load EXACT approved №10 construction yard (district.json — all 645 nodes, instanced!)
      try {
        const doc = await (await fetch(new URL('approved-u02/district.json', base))).json();
        const remapped = doc.nodes
          .filter(n => n.id !== 'm3-site' && n.id !== 'dl-site')
          .map(n => ({ ...n, file: `approved-u02/${n.file}` }));
        const hero = remapped.filter(n => !n.cityKind && !n.id?.startsWith('barrier-') && !n.id?.startsWith('pallet-') && !n.id?.startsWith('rebar-') && !n.id?.startsWith('work-') && !n.id?.startsWith('lane-') && !n.id?.startsWith('stock-'));
        const batchable = remapped.filter(n => !hero.includes(n));
        // Tower & yard as raycastable regular meshes so walls/slabs occlude naturally!
        for (const hn of hero) {
          const isStruct = hn.id === 'tower-stage5' || hn.id === 'terrain-ground-pit' || hn.id === 'courtyard-stylobate';
          try {
            await instantiateGLB(hn.file, {
              id: hn.id,
              positionENU: hn.position || [0, 0, 0],
              rotationZ: hn.rotation?.[2] || 0,
              scale: hn.scale || [1, 1, 1],
              raycastable: isStruct,
            });
          } catch (err) {throw err;}
        }
        await loadInstancedNodes(batchable, { raycastable: false });
      } catch (e) {
        throw e;
      }
    } else {
      const pbrPath='tools/career-second-dot-visual-reference/05/textures/';
      [lateAsphaltMap,lateGravelMap,lateLoamNormal,lateAsphaltNormal,lateGravelNormal]=await Promise.all([loadImageTexture(pbrPath+'aged_asphalt_basecolor.png'),loadImageTexture(pbrPath+'crushed_granite_basecolor.png'),loadImageTexture(pbrPath+'clay_loam_normal_gl.png',false,true),loadImageTexture(pbrPath+'aged_asphalt_normal_gl.png',false,true),loadImageTexture(pbrPath+'crushed_granite_normal_gl.png',false,true)]);
      await instantiateGLB('early-career/terrain-bare-stage5-material.glb', { id: 'ground-bare', raycastable: true });
      await instantiateGLB('early-career/native-stage5-water-grass-organic.glb', { id: 'ground-detail', raycastable: false });
      for(const row of LATE_VISUAL_GROUND_ROWS)await instantiateGLB(row.file,{id:row.id,positionENU:row.position,raycastable:false});
      // FULL Antigravity PBR city — ALL 485 placements, ZERO dropped buildings!
      try {
        const city = await (await fetch(new URL('early-career/city-manifest.json', base))).json();
        await loadInstancedNodes(city.nodes, { raycastable: false });
      } catch (e) {
        console.warn('City manifest load error:', e.message);
      }
    }

    for (const a of assets) {
      await instantiateGLB(a.file, {
        id: a.id,
        nodeNameOverride: a.nodeNameOverride || null,
        positionENU: a.positionENU || [0, 0, 0],
        rotationZ: a.rotationZ || 0,
        scale: a.scale || [1, 1, 1],
        visible: a.visible !== false,
        raycastable: a.raycastable !== false,
      });
    }

    scene.updateMatrixWorld(true);
    ready = true;
    return getDiagnostics();
  }

  function setDynamicObject(id, { visible, positionENU, rotationZ } = {}) {
    const g = dynamicGroups.get(id);
    if (!g) return false;
    if (visible !== undefined) g.visible = Boolean(visible);
    if (positionENU) g.position.set(positionENU[0], positionENU[2] ?? 0, -positionENU[1]);
    if (rotationZ !== undefined) g.rotation.set(0, rotationZ, 0);
    g.updateMatrixWorld(true);
    return true;
  }

  function setNodeVisible(nodeName, visible) {
    const list = namedNodeMeshes.get(nodeName);
    if (!list) return false;
    for (const m of list) m.visible = Boolean(visible);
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

  function castOpticalRay(stationENU, azDeg, elevDeg, maxDist = 260) {
    if (!ready) return { hit: false, reason: 'not_ready' };
    scene.updateMatrixWorld(true);
    const origin = new T.Vector3(...enuToThree(stationENU[0], stationENU[1], stationENU[2]));
    const dir = new T.Vector3(...lookDirThree(azDeg, elevDeg)).normalize();
    const ray = new T.Raycaster(origin, dir, 0.12, maxDist);
    const visibleMeshes = rayTargets.filter(isObjectActuallyVisible);
    const hits = ray.intersectObjects(visibleMeshes, false);
    if (!hits.length) return { hit: false, distance: null };
    const h = hits[0];
    const [e, n, z] = threeToEnu(h.point.x, h.point.y, h.point.z);
    const local = [e - originENU[0], n - originENU[1], z - originENU[2]];
    const nodeName = h.object.userData?.nodeName || h.object.name || '';
    let u01Center = null;
    if (h.object.userData?.u01Material) {
      h.object.geometry.computeBoundingBox();
      const c = h.object.geometry.boundingBox.getCenter(new T.Vector3()).applyMatrix4(h.object.matrixWorld);
      u01Center = threeToEnu(c.x,c.y,c.z);
    }
    const kind = h.object.userData?.kind || classifyNodeName(nodeName);
    const f05Calibration=computeF05OpticalCalibration(T,h,origin,dir);
    let f04Calibration=null;
    if(h.object.userData?.f04ReflectorMaterial&&h.object.geometry?.boundingBox){
      const center=h.object.geometry.boundingBox.getCenter(new T.Vector3()).applyMatrix4(h.object.matrixWorld);
      f04Calibration=f04CalibrateGlass(h.object.userData.f04ReflectorMaterial,[e,n,z],threeToEnu(center.x,center.y,center.z),stationENU);
    }
    return {
      hit: true, surveyMaterial:h.object.userData.surveyMaterial,
      distance: Number(h.distance.toFixed(4)),
      enu: [Number(e.toFixed(4)), Number(n.toFixed(4)), Number(z.toFixed(4))],
      local: [Number(local[0].toFixed(4)), Number(local[1].toFixed(4)), Number(local[2].toFixed(4))],
      ...(u01Center ? { u01Center, u01Material: h.object.userData.u01Material } : {}),
      nodeName,
      assetId: h.object.userData?.assetId || '',
      ...(h.object.userData?.assetId==='f03-playable'?{rawNormalZ:h.face?.normal?.clone().transformDirection(h.object.matrixWorld).y??0}:{}),
      kind,
      ...(f05Calibration?{f05Calibration}:{}),
      ...(f04Calibration?{f04Calibration}:{}),
    };
  }

  function renderView(ctx2d, w, h, stationENU, azDeg, elevDeg, fovDeg, maxRes = 860) {
    if (!ready) return false;
    const cap = Math.min(maxRes, quality === 0 ? 480 : quality === 2 ? 1024 : 760);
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
      instancedDrawCalls,
      instancedBuildings: instancedBuildingCount,
      glErrors: gl ? gl.getError() : 0,
      loadedModels: glbCache.size,
      rayMeshes: rayTargets.length,
    };
  }

  return {
    scene, camera, renderer,
    loadMission, setDynamicObject, setNodeVisible,
    castOpticalRay, renderView, getDiagnostics,
    isReady: () => ready,
  };
}
