/**
 * Stacked-tier castle blockout inspired by the concept art (courtyard ring, keep tiers,
 * crenellations, spire + relay dish, relay crystal). Scene structure adapted from:
 *   https://github.com/ThanhNguyxnOrg/AFTERFRAME-THE-LAST-LOOP  (Three.js scene renderer)
 */
import * as THREE from 'three';
import type { MaterialKit } from './materials';
import type { GameState } from '../game/types';

const TIER_W = [18, 12, 10, 8, 6, 4.4];
const TIER_H = [1.2, 2.2, 2.2, 2.2, 2.2, 1.6];
const TIER_COLOR = [0x6f777c, 0x646c72, 0x5d656b, 0x666e74, 0x5a6268, 0x7a6a58];
export const COURTYARD_Y = TIER_H[0]!;

export interface World {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  yaw: number;
  resize(aspect: number): void;
  frame(dt: number, state: GameState, playing: boolean, timeSec: number): void;
}

export function createWorld(kit: MaterialKit): World {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0d141a);
  scene.fog = new THREE.Fog(0x2a3a44, 40, 95);

  scene.add(new THREE.HemisphereLight(0xa9c4d4, 0x1a2218, 1.1));
  const sun = new THREE.DirectionalLight(0xffe6c0, 2.2);
  sun.position.set(-14, 26, 12);
  scene.add(sun);

  // Moat
  const water = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({
    color: 0x1d3a4a, roughness: 0.25, metalness: 0.1,
  }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.3;
  scene.add(water);

  // Tiers + crenellations
  const merlonGeo = new THREE.BoxGeometry(0.6, 0.55, 0.6);
  let y = 0;
  let topY = 0;
  TIER_W.forEach((w, i) => {
    const h = TIER_H[i]!;
    const mat = kit.stone(TIER_COLOR[i]!);
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), mat);
    box.position.y = y + h / 2;
    scene.add(box);
    y += h;
    topY = y;

    const per = Math.max(4, Math.floor((w * 4) / 1.2));
    const merlons = new THREE.InstancedMesh(merlonGeo, mat, per);
    const d = new THREE.Object3D();
    let n = 0;
    const half = w / 2 - 0.3;
    for (let s = 0; s < per; s++) {
      const t = (s / per) * 4;
      const side = Math.floor(t);
      const f = (t - side) * 2 * half - half;
      const [px, pz] = [[f, -half], [half, f], [-f, half], [-half, -f]][side]!;
      if (i === 0 && (Math.abs(px!) < 3 || Math.abs(pz!) < 3)) continue; // open gate lanes
      d.position.set(px!, y + 0.27, pz!);
      d.updateMatrix();
      merlons.setMatrixAt(n++, d.matrix);
    }
    merlons.count = n;
    merlons.instanceMatrix.needsUpdate = true;
    scene.add(merlons);
  });

  // Spire + relay dish
  const spire = new THREE.Mesh(new THREE.ConeGeometry(1.6, 3.6, 4), kit.copper());
  spire.position.set(-0.6, topY + 1.8, -0.6);
  spire.rotation.y = Math.PI / 4;
  scene.add(spire);

  const dish = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2.6),
    kit.copper(),
  );
  dish.position.set(1.2, topY + 1.2, 0.6);
  dish.rotation.set(Math.PI * 0.85, 0.4, 0);
  scene.add(dish);

  // Relay crystal in the courtyard
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.5), kit.glow());
  crystal.position.set(7.2, COURTYARD_Y + 1.1, -7.2);
  scene.add(crystal);
  const crystalLight = new THREE.PointLight(0x66f0ff, 18, 9);
  crystalLight.position.copy(crystal.position);
  scene.add(crystalLight);

  // Pipes (copper) along the keep wall
  for (let i = 0; i < 3; i++) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 5.5, 8), kit.copper());
    pipe.position.set(-5.9 + i * 0.35, COURTYARD_Y + 2.7, 6.1);
    scene.add(pipe);
  }

  // Player
  const player = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.3, 0.7, 4, 8),
    new THREE.MeshStandardMaterial({ color: 0x8aa0b8, roughness: 0.6, metalness: 0.4 }),
  );
  scene.add(player);
  const crown = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 6, 12), kit.copper());
  crown.rotation.x = Math.PI / 2;
  scene.add(crown);

  const camera = new THREE.PerspectiveCamera(30, 9 / 16, 0.5, 200);
  const target = new THREE.Vector3(0, 6, 0);
  const world: World = {
    scene,
    camera,
    yaw: Math.PI / 4,
    resize(aspect) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    },
    frame(dt, state, playing, timeSec) {
      if (!playing) world.yaw += dt * 0.12; // slow menu orbit
      const dist = 50;
      const pitch = 0.62;
      camera.position.set(
        target.x + Math.sin(world.yaw) * Math.cos(pitch) * dist,
        target.y + Math.sin(pitch) * dist,
        target.z + Math.cos(world.yaw) * Math.cos(pitch) * dist,
      );
      camera.lookAt(target);

      // Smooth visual follow of the simulated position
      const k = 1 - Math.exp(-14 * dt);
      player.position.x += (state.player.x - player.position.x) * k;
      player.position.z += (state.player.z - player.position.z) * k;
      player.position.y = COURTYARD_Y + 0.65;
      crown.position.set(player.position.x, player.position.y + 0.72, player.position.z);

      crystal.rotation.y = timeSec * 0.9;
      crystal.position.y = COURTYARD_Y + 1.1 + Math.sin(timeSec * 1.6) * 0.15;
    },
  };
  return world;
}
