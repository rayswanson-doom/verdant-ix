/**
 * Pure backend choice (no three.js import) so it is unit-testable in Node.
 * Android WebView notes: many WebViews expose `navigator.gpu` as undefined (old Chromium) or expose it
 * but `requestAdapter()` resolves null / rejects / never resolves (blocklisted GPU). All of those must
 * land on THREE.WebGLRenderer instead of a half-initialised WebGPURenderer.
 */
export type RendererPref = 'auto' | 'webgpu' | 'webgl';

export interface GpuLike {
  requestAdapter?: () => Promise<unknown | null>;
}

export interface Choice {
  use: 'webgpu' | 'webgl';
  note?: string;
}

const withTimeout = <T>(p: Promise<T>, ms: number): Promise<T | 'timeout'> =>
  new Promise((resolve, reject) => {
    const t = setTimeout(() => resolve('timeout'), ms);
    p.then((v) => (clearTimeout(t), resolve(v)), (e) => (clearTimeout(t), reject(e)));
  });

export async function chooseBackend(pref: RendererPref, nav: { gpu?: GpuLike } | undefined, timeoutMs = 2500): Promise<Choice> {
  if (pref === 'webgl') return { use: 'webgl' };
  const gpu = nav?.gpu;
  if (!gpu || typeof gpu.requestAdapter !== 'function') {
    return { use: 'webgl', note: pref === 'webgpu' ? 'WebGPU is not available on this device; using WebGL.' : undefined };
  }
  try {
    const a = await withTimeout(gpu.requestAdapter(), timeoutMs);
    if (a === 'timeout') return { use: 'webgl', note: 'WebGPU did not respond; using WebGL.' };
    if (!a) return { use: 'webgl', note: 'No WebGPU adapter on this device; using WebGL.' };
    return { use: 'webgpu' };
  } catch {
    return { use: 'webgl', note: 'WebGPU failed to start; using WebGL.' };
  }
}
