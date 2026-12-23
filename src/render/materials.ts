import * as THREE from 'three';

export interface MaterialKit {
  stone(color: number): THREE.Material;
  copper(): THREE.Material;
  /** Pulsing relay-crystal glow. TSL node material on WebGPURenderer, plain emissive on WebGLRenderer. */
  glow(): THREE.Material;
}

export async function createMaterialKit(nodeMaterials: boolean): Promise<MaterialKit> {
  const stone = (color: number): THREE.Material =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0.02, flatShading: true });
  const copper = (): THREE.Material =>
    new THREE.MeshStandardMaterial({ color: 0x9a5a34, roughness: 0.55, metalness: 0.6, flatShading: true });

  if (!nodeMaterials) {
    return {
      stone,
      copper,
      glow: () => new THREE.MeshBasicMaterial({ color: 0x66f0ff }),
    };
  }

  // WebGPU path: three/tsl node graph (animated pulse driven by `time`).
  const { MeshBasicNodeMaterial } = await import('three/webgpu');
  const { color, mix, sin, time } = await import('three/tsl');
  return {
    stone,
    copper,
    glow: () => {
      const m = new MeshBasicNodeMaterial();
      m.colorNode = mix(color(0x1b6a7a), color(0x7af4ff), sin(time.mul(2.2)).mul(0.5).add(0.5));
      return m;
    },
  };
}
