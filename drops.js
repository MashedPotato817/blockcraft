  // 掉落物实体：方块被挖掘后掉落的物品，受重力、可被拾取、超时消失。

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { B, item, isSolid } from './registry.js';
import { materials } from './textures.js';

const HALF = 0.14;
const GEOM = new THREE.BoxGeometry(HALF * 2, HALF * 2, HALF * 2);
const colorCache = new Map();

// 从 a 到 b 的体素视线检测（DDA），返回路径上是否被实心方块阻挡。
// 用于掉落物拾取：隔墙不拾取（对齐原版）。
function lineOfSightClear(world, ax, ay, az, bx, by, bz) {
  let dx = bx - ax, dy = by - ay, dz = bz - az;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-6) return true;
  const steps = Math.ceil(dist * 3); // 每 ~1/3 格采样一次
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const cx = Math.floor(ax + dx * t);
    const cy = Math.floor(ay + dy * t);
    const cz = Math.floor(az + dz * t);
    if (isSolid(world.getBlock(cx, cy, cz))) return false;
  }
  return true;
}

function dropMaterial(id) {
  const m = materials[id];
  if (m) return Array.isArray(m) ? m[2] : m;
  let mat = colorCache.get(id);
  if (!mat) {
    const it = item(id);
    mat = new THREE.MeshLambertMaterial({ color: (it && it.css) || '#aaaaaa' });
    colorCache.set(id, mat);
  }
  return mat;
}

export class DropManager {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.drops = []; // { mesh, itemId, count, vy, age }
  }

  spawn(x, y, z, itemId, count = 1) {
    const mesh = new THREE.Mesh(GEOM, dropMaterial(itemId));
    mesh.position.set(x + 0.5, y + 0.5, z + 0.5);
    mesh.castShadow = true;
    this.scene.add(mesh);
    this.drops.push({ mesh, itemId, count, vy: 0, age: 0 });
  }

  update(dt, playerPos, onPickup) {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.age += dt;

      // 重力与落地
      d.vy -= 20 * dt;
      let ny = d.mesh.position.y + d.vy * dt;
      const bottomY = ny - HALF;
      const below = this.world.getBlock(Math.floor(d.mesh.position.x), Math.floor(bottomY), Math.floor(d.mesh.position.z));
      if (below !== B.AIR) { ny = Math.floor(bottomY) + 1 + HALF; d.vy = 0; }
      d.mesh.position.y = ny;
      d.mesh.rotation.y += dt * 2;

      // 拾取：距离近 + 视线无阻挡（隔墙不拾取）
      if (d.age > 0.4) {
        const dx = d.mesh.position.x - playerPos.x;
        const dy = d.mesh.position.y - (playerPos.y + 0.9);
        const dz = d.mesh.position.z - playerPos.z;
        if (dx * dx + dy * dy + dz * dz < 1.5 * 1.5) {
          if (!lineOfSightClear(this.world, d.mesh.position.x, d.mesh.position.y, d.mesh.position.z, playerPos.x, playerPos.y + 0.9, playerPos.z)) continue;
          const left = onPickup(d.itemId, d.count);
          if (left <= 0) { this.scene.remove(d.mesh); this.drops.splice(i, 1); continue; }
          d.count = left;
        }
      }

      // 5 分钟后消失
      if (d.age > 300) { this.scene.remove(d.mesh); this.drops.splice(i, 1); }
    }
  }

  dispose() {
    for (const d of this.drops) this.scene.remove(d.mesh);
    this.drops = [];
  }
}
