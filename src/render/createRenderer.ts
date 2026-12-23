/**
 * Renderer factory: THREE.WebGPURenderer (three/webgpu) with THREE.WebGLRenderer fallback.
 * Scene/renderer wiring adapted from:
 *   https://github.com/ThanhNguyxnOrg/AFTERFRAME-THE-LAST-LOOP  (Three.js scene renderer)
 */
import * as THREE from 'three';
import type { RendererMode } from '../settings/settings';
import { chooseBackend } from './backend';

export type Backend = 'webgpu' | 'webgl2-fallback' | 'webgl';

export interface RendererHandle {
  backend: Backend;
  /** True when TSL node materials are usable (any WebGPURenderer, including its WebGL2 backend). */
  nodeMaterials: boolean;
  note?: string;
  domElement: HTMLCanvasElement;
  setSize(w: number, h: number, pixelRatio: number): void;
  render(scene: THREE.Scene, camera: THREE.Camera): void;
  dispose(): void;
}

const CLEAR = 0x0d141a;

export async function createRenderer(mode: RendererMode, mount: HTMLElement): Promise<RendererHandle> {
  // Probe the adapter first: Android WebViews often have navigator.gpu but no usable adapter.
  const choice = await chooseBackend(mode, typeof navigator === 'undefined' ? undefined : (navigator as unknown as { gpu?: never }));
  let note: string | undefined = choice.note;

  if (choice.use === 'webgpu') {
    try {
      const { WebGPURenderer } = await import('three/webgpu');
      const r = new WebGPURenderer({ antialias: true });
      await r.init();
      r.setClearColor(CLEAR, 1);
      mount.appendChild(r.domElement);
      const isGPU = Boolean((r as unknown as { backend?: { isWebGPUBackend?: boolean } }).backend?.isWebGPUBackend);
      return {
        backend: isGPU ? 'webgpu' : 'webgl2-fallback',
        nodeMaterials: true,
        note,
        domElement: r.domElement,
        setSize: (w, h, pr) => {
          r.setPixelRatio(pr);
          r.setSize(w, h, false);
        },
        render: (s, c) => r.render(s, c),
        dispose: () => r.dispose(),
      };
    } catch (err) {
      console.warn('WebGPU renderer failed, falling back to WebGL', err);
      note = 'WebGPU failed to start; using WebGL.';
    }
  }

  const gl = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  gl.setClearColor(CLEAR, 1);
  mount.appendChild(gl.domElement);
  return {
    backend: 'webgl',
    nodeMaterials: false,
    note,
    domElement: gl.domElement,
    setSize: (w, h, pr) => {
      gl.setPixelRatio(pr);
      gl.setSize(w, h, false);
    },
    render: (s, c) => gl.render(s, c),
    dispose: () => gl.dispose(),
  };
}
