// One continuous band for distant scenery. ENU origin and projection match the
// baked district panorama. World-space depth keeps foreground geometry in front.
const vertex = `#version 300 es
uniform mat4 vp;
out vec2 uv;
void main(){
  float s=float(gl_VertexID/2)/96.;
  float t=float(gl_VertexID%2);
  float angle=(s-.5)*6.28318530718;
  vec2 xy=vec2(35.,55.)+460.*vec2(cos(angle),sin(angle));
  gl_Position=vp*vec4(xy,72.*t-6.,1.);
  uv=vec2(s,t);
}`;
const fragment = `#version 300 es
precision highp float;
uniform sampler2D horizon;
uniform bool evening;
in vec2 uv;
out vec4 color;
void main(){
  vec4 texel=texture(horizon,uv);
  if(texel.a<.5)discard;
  vec3 tint=evening?vec3(.59,.55,.63):vec3(1.);
  color=vec4(texel.rgb*tint,1.);
}`;

export async function makeSkyline(gl,program,{signal,strict=false}={}){
  const res=await fetch(new URL('./skyline.webp',import.meta.url),{signal});
  if(!res.ok)throw Error('skyline HTTP '+res.status);
  const width=Math.min(4096,gl.getParameter(gl.MAX_TEXTURE_SIZE));
  const image=await createImageBitmap(await res.blob(),{
    resizeWidth:width,resizeHeight:width/32,resizeQuality:'high',premultiplyAlpha:'none'
  });
  const texture=gl.createTexture();
  let shader;
  try{
    if(signal?.aborted)throw new DOMException('Skyline cancelled','AbortError');
    if(strict&&(!texture||gl.isContextLost()))throw Error('Skyline texture unavailable');
    shader=program(gl,vertex,fragment,'city:panorama');
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    if(strict&&(gl.isContextLost()||gl.getError()!==gl.NO_ERROR))throw Error('Skyline upload failed');
    const vpLoc=gl.getUniformLocation(shader,'vp');
    const eveningLoc=gl.getUniformLocation(shader,'evening');
    const draw=(vp,evening)=>{
      gl.useProgram(shader);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.uniformMatrix4fv(vpLoc,false,vp);
      gl.uniform1i(eveningLoc,evening);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,194);
    };
    draw.dispose=()=>{gl.deleteTexture(texture);gl.deleteProgram(shader);};
    return draw;
  }catch(error){
    gl.deleteTexture(texture);
    if(shader)gl.deleteProgram(shader);
    throw error;
  }finally{image.close()}
}

// Keep the near district, the road network, and all survey targets intact.
export function bakedRow(row){
  return !row.measurementTarget && Math.hypot(row.position[0]-35,row.position[1]-55)>320 &&
    /\/(?:[BPOM]\d\d_far|[RS]\d\d_LOD1|(?:spruce|poplar|birch|linden)-far)\.glb$/.test(row.assetKey);
}
