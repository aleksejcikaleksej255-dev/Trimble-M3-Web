// Reuse a private copy from the host. The optical renderer still verifies its digest.
export async function modelBuffer(url, file, hash) {
  if (parent !== window && typeof structuredClone === 'function') {
    try {
      const copy = parent.GeoCareerSite3D?.copyModelBytes?.(file, hash);
      if (copy) return structuredClone(copy, {transfer: [copy]});
    } catch { /* Standalone or isolated viewer. */ }
  }
  const response = await fetch(url, {credentials: 'same-origin'});
  if (!response.ok) throw Error('Нет бинарника сцены: ' + file);
  return response.arrayBuffer();
}
