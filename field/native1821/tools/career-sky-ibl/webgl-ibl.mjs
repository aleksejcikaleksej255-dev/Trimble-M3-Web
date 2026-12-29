/** Optional renderer-ready IBL texture upload. Does not enable IBL in GeoLab's scalar renderer.
 * GPU resources owned by result; caller binds texture units in its own draw function.
 */
const MAX_RAW_BYTES = 16 * 1024 * 1024;
const FACES = ['+X','-X','+Y','-Y','+Z','-Z'];
const hexDigest = (bytes) => Array.from(bytes, x => x.toString(16).padStart(2,'0')).join('');

function check(ok, msg) { if (!ok) throw new Error(msg); }
function finite(n) { return Number.isFinite(n); }

async function gunzipExact(packed, size) {
  check(Number.isSafeInteger(size) && size > 0 && size <= MAX_RAW_BYTES, 'IBL: invalid decoded byte count');
  check(typeof DecompressionStream !== 'undefined', 'IBL: browser lacks gzip stream decoder');
  const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'));
  const r = stream.getReader(), out = new Uint8Array(size);
  let off = 0;
  try {
    for (;;) {
      const { value, done } = await r.read();
      if (done) break;
      check(off + value.byteLength <= out.length, 'IBL: oversized uncompressed asset');
      out.set(value, off); off += value.byteLength;
    }
  } catch (e) { await r.cancel().catch(() => {}); throw e; }
  finally { r.releaseLock(); }
  check(off === out.length, 'IBL: incomplete uncompressed asset');
  return out;
}

async function fetchChecked(base, row, signal) {
  check(row && typeof row.file === 'string' && /^[a-z0-9._-]+$/.test(row.file), 'IBL: invalid file name');
  check(Number.isSafeInteger(row.bytes) && row.bytes > 0 && row.bytes <= MAX_RAW_BYTES, 'IBL: invalid packed byte count');
  const r = await fetch(new URL(row.file, base), { signal });
  check(r.ok, 'IBL: asset fetch failed: ' + row.file);
  const bytes = new Uint8Array(await r.arrayBuffer());
  check(bytes.byteLength === row.bytes, 'IBL: packed byte count differs: ' + row.file);
  if (globalThis.crypto?.subtle && row.sha256) {
    const actual = hexDigest(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
    check(actual === row.sha256, 'IBL: asset hash differs: ' + row.file);
  }
  return bytes;
}

export function decodeRgbE(raw) {
  check(raw instanceof Uint8Array && raw.byteLength % 4 === 0, 'IBL: invalid RGBE data');
  // Float32 upload converted by GL to RGBA16F; alpha unused=1.
  const v = new Float32Array(raw.length);
  for (let i=0; i<raw.length; i+=4) {
    const e=raw[i+3];
    // Our shipped data is far below the half-float maximum. Reject corrupted overflow.
    let f=e ? 2 ** (e-136) : 0;
    check(raw[i]*f <= 65504 && raw[i+1]*f <= 65504 && raw[i+2]*f <= 65504, 'IBL: RGBE value exceeds float16');
    v[i]=raw[i]*f; v[i+1]=raw[i+1]*f; v[i+2]=raw[i+2]*f; v[i+3]=1;
  }
  return v;
}

function unpackState(gl, target, binding) {
  const saved = {
    texture:gl.getParameter(binding),
    alignment:gl.getParameter(gl.UNPACK_ALIGNMENT),
    flip:gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL),
    pre:gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL),
    color:gl.getParameter(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL),
    row:gl.getParameter(gl.UNPACK_ROW_LENGTH),
    img:gl.getParameter(gl.UNPACK_IMAGE_HEIGHT),
    skipPixels:gl.getParameter(gl.UNPACK_SKIP_PIXELS),
    skipRows:gl.getParameter(gl.UNPACK_SKIP_ROWS),
    skipImages:gl.getParameter(gl.UNPACK_SKIP_IMAGES),
    pbo:gl.getParameter(gl.PIXEL_UNPACK_BUFFER_BINDING)
  };
  gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER,null);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,4);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
  gl.pixelStorei(gl.UNPACK_ROW_LENGTH,0);gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT,0);
  gl.pixelStorei(gl.UNPACK_SKIP_PIXELS,0);gl.pixelStorei(gl.UNPACK_SKIP_ROWS,0);gl.pixelStorei(gl.UNPACK_SKIP_IMAGES,0);
  return () => {
    gl.bindTexture(target,saved.texture);
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER,saved.pbo);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,saved.alignment);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,saved.flip);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,saved.pre);gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,saved.color);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH,saved.row);gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT,saved.img);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS,saved.skipPixels);gl.pixelStorei(gl.UNPACK_SKIP_ROWS,saved.skipRows);
    gl.pixelStorei(gl.UNPACK_SKIP_IMAGES,saved.skipImages);
  };
}

export function uploadSpecularCube(gl, raw, spec) {
  check(gl && typeof gl.texStorage2D === 'function', 'IBL: WebGL2 required');
  check(raw instanceof Uint8Array && raw.length === spec.decodedRGBEBytes, 'IBL: cube length differs');
  const size=spec.baseSize, n=spec.levels.length;
  check(Number.isSafeInteger(size) && size>=1 && (size & (size-1))===0 && size<=gl.getParameter(gl.MAX_CUBE_MAP_TEXTURE_SIZE)
     && n===Math.log2(size)+1, 'IBL: invalid cube dimensions');
  let off=0;
  for(let i=0;i<n;i++) {
    const v=spec.levels[i], sz=size>>i;
    check(v.level===i && v.size===sz && v.faceBytes===sz*sz*4 && v.offset===off, 'IBL: invalid cube layout');
    off+=v.faceBytes*6;
  }
  check(off===raw.length, 'IBL: cube layout differs');
  const target=gl.TEXTURE_CUBE_MAP, restore=unpackState(gl,target,gl.TEXTURE_BINDING_CUBE_MAP);
  let texture;
  try {
    texture=gl.createTexture();check(texture, 'IBL: cube allocation failed');
    gl.bindTexture(target,texture);
    gl.texStorage2D(target,n,gl.RGBA16F,size,size);
    for(const level of spec.levels) {
      for(let f=0;f<6;f++) {
        const pos=level.offset+f*level.faceBytes;
        const decoded=decodeRgbE(raw.subarray(pos,pos+level.faceBytes));
        gl.texSubImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X+f,level.level,0,0,level.size,level.size,gl.RGBA,gl.FLOAT,decoded);
      }
    }
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(target,gl.TEXTURE_WRAP_R,gl.CLAMP_TO_EDGE);
    gl.texParameteri(target,gl.TEXTURE_MAX_LEVEL,n-1);
    check(!gl.isContextLost(),'IBL: context lost during cube upload');
    return { texture, maxLod:n-1, gpuBytes:raw.byteLength*2 };
  } catch(e) { if(texture)gl.deleteTexture(texture);throw e; }
  finally { restore(); }
}

export function uploadBrdfLut(gl,raw,spec) {
  const size=spec.size;
  check(raw instanceof Uint8Array && Number.isSafeInteger(size) && size>0 && size<=gl.getParameter(gl.MAX_TEXTURE_SIZE)
        && raw.length===size*size*4 && raw.length===spec.decodedBytes, 'IBL: invalid BRDF LUT');
  const view=new DataView(raw.buffer,raw.byteOffset,raw.byteLength), vals=new Float32Array(size*size*2);
  for(let i=0;i<vals.length;i++) vals[i]=view.getUint16(i*2,true)/65535;
  const target=gl.TEXTURE_2D,restore=unpackState(gl,target,gl.TEXTURE_BINDING_2D);let texture;
  try {
    texture=gl.createTexture();check(texture,'IBL: BRDF allocation failed');gl.bindTexture(target,texture);
    gl.texStorage2D(target,1,gl.RG16F,size,size);
    gl.texSubImage2D(target,0,0,0,size,size,gl.RG,gl.FLOAT,vals);
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(target,gl.TEXTURE_MAX_LEVEL,0);
    check(!gl.isContextLost(),'IBL: context lost during LUT upload');
    return {texture,gpuBytes:raw.length};
  } catch(e) { if(texture)gl.deleteTexture(texture);throw e; }
  finally { restore(); }
}

export function flattenSH9(sh) {
  check(Array.isArray(sh) && sh.length===9 && sh.every(v=>Array.isArray(v)&&v.length===3&&v.every(finite)), 'IBL: invalid irradiance SH9');
  return new Float32Array(sh.flat());
}

export async function loadIbl(gl,manifestUrl,key,{signal}={}) {
  const url=new URL(manifestUrl,globalThis.location?.href);
  const resp=await fetch(url,{signal});check(resp.ok,'IBL: manifest fetch failed');const m=await resp.json();
  check(m.schema==='geolab.sky-ibl/1' && JSON.stringify(m.coordinates?.cubeFaceOrder)===JSON.stringify(FACES),'IBL: unsupported manifest');
  const e=m.environments?.[key],s=e?.specular,b=m.brdfLut;
  check(e && s && b,'IBL: unknown environment');
  const sh=flattenSH9(e.diffuseIrradianceSH9);
  const [cubePacked,lutPacked]=await Promise.all([fetchChecked(url,s,signal),fetchChecked(url,b,signal)]);
  const [cubeRaw,lutRaw]=await Promise.all([gunzipExact(cubePacked,s.decodedRGBEBytes),gunzipExact(lutPacked,b.decodedBytes)]);
  let cube,brdf;
  try {
    cube=uploadSpecularCube(gl,cubeRaw,s);
    brdf=uploadBrdfLut(gl,lutRaw,b);
    let disposed=false;
    return {specular:cube.texture,brdf:brdf.texture,irradianceSH:sh,maxLod:cube.maxLod,
      gpuBytes:cube.gpuBytes+brdf.gpuBytes,sun:e.sun,backgroundHdr:new URL(e.hdr.file,url).href,
      dispose(){if(disposed)return;disposed=true;gl.deleteTexture(cube.texture);gl.deleteTexture(brdf.texture);}};
  } catch(err) {if(cube)gl.deleteTexture(cube.texture);if(brdf)gl.deleteTexture(brdf.texture);throw err;}
}

/** GLSL ES 3.00 helpers. N, V and reflection direction must be in glTF world axes.
 * Apply AO only as an indirect light approximation. Keep direct sun separate.
 * This is a standard single GGX lobe; coat and full optical glass not implemented.
 */
export const IBL_GLSL = `
vec3 iblIrradiance(vec3 n, vec3 c[9]) {
  float x=n.x,y=n.y,z=n.z;
  return max(vec3(0.0),
    c[0]*0.2820947918+c[1]*(0.4886025119*y)+c[2]*(0.4886025119*z)+c[3]*(0.4886025119*x)
    +c[4]*(1.0925484306*x*y)+c[5]*(1.0925484306*y*z)+c[6]*(0.3153915653*(3.0*z*z-1.0))
    +c[7]*(1.0925484306*x*z)+c[8]*(0.5462742153*(x*x-y*y)));
}
vec3 iblSingleLobe(samplerCube specTex, sampler2D brdfTex, vec3 sh[9], vec3 N, vec3 V,
  vec3 baseLinear, float metallic, float roughness, float dielectricF0, float maxLod, float ao) {
  N=normalize(N); V=normalize(V);
  float NoV=clamp(dot(N,V),0.001,1.0);
  float r=clamp(roughness,0.0,1.0), m=clamp(metallic,0.0,1.0);
  vec3 F0=mix(vec3(clamp(dielectricF0,0.0,1.0)),baseLinear,m);
  vec3 F=F0+(max(vec3(1.0-r),F0)-F0)*pow(1.0-NoV,5.0);
  vec3 diffuse=iblIrradiance(N,sh)*baseLinear*(vec3(1.0)-F)*(1.0-m)/3.14159265359;
  vec3 pre=textureLod(specTex,reflect(-V,N),r*maxLod).rgb;
  vec2 ab=texture(brdfTex,vec2(NoV,r)).rg;
  return (diffuse+pre*(F0*ab.x+ab.y))*clamp(ao,0.0,1.0);
}
`;
