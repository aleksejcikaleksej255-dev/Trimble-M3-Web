/** VIS-only micro-detail. No vertex, UV, GLB, transform, instrument, or ray data changes. */
const MANIFEST_SHA='dc819d322523e5b652616310167fe7aa6ff2c5e03321105664b2f513c0ed5429';
const TERRAIN='tools/career-amber-complex/terrain-ground-pit.glb',TERRAIN_SHA='ad110ccbd8325fd7e2430c4b4914809b6312629397a60eece1a8b9112f07e858';
const COURT='tools/career-f01-ground-contact-fix/courtyard-stylobate-f01-flush.glb',COURT_SHA='8b052bc57f7172036680a6e1e4d982cd46d37e9a2818e23fff989715a075f234';
// Reviewed author-supplied early stage removes decorative faces only, retained material names unchanged.
const EARLY_COURT='tools/career-early-construction-courtyard/courtyard-stage5-early-workface.glb',EARLY_COURT_SHA='1fd561bdc09591210742fbefbf5048e8e9e99afabbb16b33efaf355efcc449e6';
const params=(name,strength,rough,tone)=>({name,strength,rough,tone});
const terrain={TER_GroundBlend:params('earth',.93,.48,1.02),TER_SoilOchre:params('earth',.83,.48,.94),TER_CompactedGravel:params('earth',.86,.52,.98),TER_SoilLight:params('earth',.75,.48,.93),TER_SoilWet:params('mud',.72,.60,.91),TER_DarkSoil:params('mud',.78,.52,.97),TER_Concrete:params('concrete',.74,.65,.82),TER_ConcreteDark:params('concrete',.54,.48,.90)};
const courtyard={'ROAD / outer asphalt':params('asphalt',.92,.55,.92),'ROAD / compacted gray gravel':params('earth',.93,.55,.82),'STONE / sand paver':params('concrete',.95,.65,.76),'STONE / light limestone':params('concrete',.93,.65,.77),'STONE / pale warm paver':params('concrete',.94,.65,.75),'PODIUM / limestone edge':params('concrete',.80,.55,.84),'LANDSCAPE / mulched planter':params('earth',.70,.48,.94),'LANDSCAPE / lawn 0':params('earth',.22,.25,.84),'LANDSCAPE / lawn 1':params('earth',.22,.25,.84),'LANDSCAPE / lawn 2':params('earth',.22,.25,.84),'LANDSCAPE / lawn 3':params('earth',.22,.25,.84)};
// sourceSHA must already have been verified against actual bytes by caller. Unknown assets get no detail.
export function groundSelection(key,sourceSHA,matName,nodeName){
 if(key===TERRAIN&&sourceSHA===TERRAIN_SHA&&!nodeName?.startsWith('terrain.pit-guard'))return terrain[matName]??null;
 // Keep early F01 edge connector pads untouched (light limestone shares their material).
 if(key===EARLY_COURT&&matName==='STONE / light limestone')return null;
 if(((key===COURT&&sourceSHA===COURT_SHA)||(key===EARLY_COURT&&sourceSHA===EARLY_COURT_SHA))&&!nodeName?.startsWith('VIS_distant_neighbourhood'))return courtyard[matName]??null;
 return null;
}
function replaceOnce(s,a,b){const i=s.indexOf(a);if(i<0||s.indexOf(a,i+a.length)!==-1)throw Error('ground shader source contract changed');return s.slice(0,i)+b+s.slice(i+a.length)}
export const GROUND_UNIFORMS=['uGroundMap','uGroundMean','uGroundParams'];
export function groundDetailFragment(source,usingIbl){
 let s=replaceOnce(source,'vec3 encodeSRGB(vec3 c)',`uniform sampler2D uGroundMap;uniform vec3 uGroundMean;uniform vec4 uGroundParams; // tile metres, weight, rough weight, base tone
vec3 encodeSRGB(vec3 c)`);
 s=replaceOnce(s,'vec3 n=normalize(vNormal);if(!gl_FrontFacing)n=-n;float nd=',`vec3 n=normalize(vNormal);if(!gl_FrontFacing)n=-n;float groundRough=uRough;
// World projection: horizontal surfaces use E/N. Dominantly vertical faces use in-plane coordinates.
// This affects albedo and roughness only. Never displacement, alpha, normal, or depth.
if(uGroundParams.y>0.){
 vec3 an=abs(n);vec2 uv=an.z>=max(an.x,an.y)?vPos.xy:an.x>=an.y?vPos.yz:vPos.xz;
 vec4 t=texture(uGroundMap,uv/max(uGroundParams.x,.1));
 vec3 detail=clamp(t.rgb/max(uGroundMean,vec3(.001)),vec3(.36),vec3(1.95));
 float coarseness=.5+.5*sin(vPos.x*.51+vPos.y*.38+1.6*sin(vPos.y*.23-vPos.x*.14));
 float wear=.5+.5*cos(vPos.x*.16-vPos.y*.38+.8*sin(vPos.x*.22+vPos.y*.15));
 // Low frequency tone removes repeated clean pavement. No linear stripes/point symbols.
 float macroTone=1.+uGroundParams.y*(.14*(coarseness-.5)-.12*wear);
 base.rgb*=mix(vec3(1.),detail,uGroundParams.y)*macroTone*uGroundParams.w;
 groundRough=clamp(mix(uRough,t.a,uGroundParams.z),.56,1.);
}
float nd=`);
 return usingIbl?replaceOnce(s,'float r=clamp(uRough,0.,1.)','float r=clamp(groundRough,0.,1.)'):replaceOnce(s,'mix(128.,8.,uRough)','mix(128.,8.,groundRough)');
}
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
async function getBytes(url,signal){const r=await fetch(url,{signal});if(!r.ok)throw Error('ground detail HTTP '+r.status);return await r.arrayBuffer()}
async function checked(url,hash,signal){const b=await getBytes(url,signal);if(hex(await crypto.subtle.digest('SHA-256',b))!==hash)throw Error('ground detail pin mismatch');return b}
export async function loadGroundDetail(gl,url,{signal}={}){
 if(!crypto?.subtle||gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS)<8)throw Error('ground detail not supported');
 const manifestUrl=new URL(url,location.href);if(manifestUrl.origin!==location.origin)throw Error('ground detail local only');
 const bytes=await checked(manifestUrl,MANIFEST_SHA,signal),doc=JSON.parse(new TextDecoder().decode(bytes));
 if(doc.schema!=='geolab.unified-ground-detail/1'||doc.geometryBytes!==0||doc.drawDelta!==0||doc.networkBytesMaps>1500000||doc.maps.length!==4)throw Error('invalid detail manifest');
 const textures=new Map();let loadedBytes=bytes.byteLength,gpuBytes=0;
 function dispose(){for(const x of textures.values())gl.deleteTexture(x.texture);const deleted=[...textures.values()].every(x=>!gl.isTexture(x.texture));textures.clear();return deleted}
 try {
  for(const entry of doc.maps){
   if(!['earth','mud','concrete','asphalt'].includes(entry.key)||textures.has(entry.key)||!/^[-a-z]+-detail\.png$/.test(entry.file)||![256,512].includes(entry.size)||entry.size>gl.getParameter(gl.MAX_TEXTURE_SIZE)||!entry.meanLinear.every(x=>Number.isFinite(x)&&x>0&&x<=1))throw Error('invalid detail record');
   const b=await checked(new URL(entry.file,manifestUrl),entry.sha256,signal);if(b.byteLength!==entry.bytes)throw Error('ground detail size mismatch');
   const bitmap=await createImageBitmap(new Blob([b],{type:'image/png'}),{colorSpaceConversion:'none',premultiplyAlpha:'none'});
   const oldActive=gl.getParameter(gl.ACTIVE_TEXTURE),flip=gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL),premul=gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL),cs=gl.getParameter(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL);
   gl.activeTexture(gl.TEXTURE7);const old=gl.getParameter(gl.TEXTURE_BINDING_2D);const t=gl.createTexture();textures.set(entry.key,{texture:t,mean:entry.meanLinear,tileM:entry.tileM});
   try {
    if(bitmap.width!==entry.size||bitmap.height!==entry.size)throw Error('ground detail bitmap dimension mismatch');
    gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
    // sRGB conversion on RGB only; A remains linear roughness.
    gl.texImage2D(gl.TEXTURE_2D,0,gl.SRGB8_ALPHA8,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    const ext=gl.getExtension('EXT_texture_filter_anisotropic');if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    const err=gl.getError();if(err!==gl.NO_ERROR)throw Error('ground detail GL error '+err);
   }finally{bitmap.close();gl.bindTexture(gl.TEXTURE_2D,old);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,flip);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,premul);gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,cs);gl.activeTexture(oldActive)}
   loadedBytes+=b.byteLength;gpuBytes+=entry.textureGpuBytesRGBA8Mip;if(signal?.aborted)throw new DOMException('Aborted','AbortError');
  }
  return {textures,loadedBytes,gpuBytes,dispose};
 }catch(err){dispose();throw err}
}
