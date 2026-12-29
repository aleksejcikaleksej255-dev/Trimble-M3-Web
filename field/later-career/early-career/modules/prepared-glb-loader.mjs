import {F03_MESH_SHA} from '../../ec/modules/f03-physical-data.mjs';
import { parseGLB } from '../../src/career-live-viewer/glb.mjs';

// One underlying fetch, parse and renderer preparation per file, including simultaneous arrivals.
// Share immutable prepared meshes only; instance transforms and visibility stay in the viewer.
export function createGlbLoader(root, renderer, fetchAsset = globalThis.fetch.bind(globalThis)) {
  const ready = new Map(), pending = new Map();
  async function load(path, options = {}) {
    const macro = Boolean(options.macroOnly), known = ready.get(path) || pending.get(path);
    if (known) {
      if (known.macro !== macro) throw new Error('GLB reused with incompatible preparation options: '+path);
      return known.value;
    }
    const value = (async () => {
      const res = await fetchAsset(new URL(path, root));
      if (!res.ok) throw new Error(`HTTP ${res.status} loading ${path}`);
      const raw = await res.arrayBuffer();
      if(path==='kits/kit-f03-playable-ground-repair.glb') {
        const pin=[...new Uint8Array(await crypto.subtle.digest('SHA-256',raw))].map(x=>x.toString(16).padStart(2,'0')).join('');
        if(pin!==F03_MESH_SHA)throw Error('F03 measured geometry SHA mismatch');
      }
      return renderer.prepare(path, parseGLB(raw), {transientMacro:macro});
    })();
    pending.set(path,{macro,value});
    try {
      const data = await value;
      ready.set(path,{macro,value:data});
      return data;
    } finally { pending.delete(path); }
  }
  return {load, get loadedCount(){return ready.size;}};
}
