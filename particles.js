// 粒子：方块破坏时的碎片飞溅。

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { block } from './registry.js';

const GEOM = new THREE.BoxGeometry(0.1, 0.1, 0.1);
const matCache = new Map();

function particleMaterial(color) {
  let m = matCache.get(color);
  if (!m) { m = new THREE.MeshBasicMaterial({ color }); matCache.set(color, m); }
  return m;
}

export class ParticleManager {
  constructor(scene) {
    this.scene = scene;
    this.particles = []; // { mesh, vx, vy, vz, life, maxLife }
  }

  spawn(x, y, z, blockId) {
    const b = block(blockId);
    const color = b ? b.css : '#888888';
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(GEOM, particleMaterial(color));
      mesh.position.set(
        x + 0.5 + (Math.random() - 0.5) * 0.6,
        y + 0.5 + (Math.random() - 0.5) * 0.6,
        z + 0.5 + (Math.random() - 0.5) * 0.6,
      );
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: (Math.random() - 0.5) * 3,
        vy: Math.random() * 3 + 1,
        vz: (Math.random() - 0.5) * 3,
        life: 0,
        maxLife: 0.6 + Math.random() * 0.5,
      });
    }
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife || p.mesh.position.y < 1) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 15 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
    }
  }

  clear() {
    for (const p of this.particles) this.scene.remove(p.mesh);
    this.particles = [];
  }
}
