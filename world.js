// 世界：程序化地形生成、区块渲染（InstancedMesh）、编辑与存档差异集。

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js';
import { B, isOpaque } from './registry.js';
import { materials } from './textures.js';
import { createTerrain, CH, HEIGHT, SEA } from './terrain.js';

export { CH, HEIGHT, SEA } from './terrain.js';

const GEOM = new THREE.BoxGeometry(1, 1, 1);
const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

function cellIndex(x, z, y) { return x + CH * (z + CH * y); }

export class World {
  constructor(scene, seed, mode = 'overworld') {
    this.scene = scene;
    this.seed = seed >>> 0;
    this.mode = mode;
    this.chunks = new Map();   // "cx,cz" -> { cx, cz, data: Uint16Array, group, meshes }
    this.edits = new Map();    // "x,y,z" -> blockId（相对种子地形的差异）
    this.terrain = createTerrain(this.seed, mode);
  }

  key(cx, cz) { return cx + ',' + cz; }

  heightAt(x, z) { return this.terrain.heightAt(x, z); }

  generate(cx, cz) { return this.terrain.generate(cx, cz); }

  ensureChunk(cx, cz) {
    const k = this.key(cx, cz);
    if (this.chunks.has(k)) return this.chunks.get(k);
    const data = this.generate(cx, cz);
    const c = { cx, cz, data, group: null, meshes: [] };
    this.chunks.set(k, c);
    // 重放落在本区块内的玩家编辑
    const minX = cx * CH, minZ = cz * CH, maxX = minX + CH - 1, maxZ = minZ + CH - 1;
    for (const [key, id] of this.edits) {
      const [x, y, z] = key.split(',').map(Number);
      if (x >= minX && x <= maxX && z >= minZ && z <= maxZ && y >= 0 && y < HEIGHT) {
        data[cellIndex(x - minX, z - minZ, y)] = id;
      }
    }
    return c;
  }

  getBlock(x, y, z) {
    if (y < 0) return B.BEDROCK;
    if (y >= HEIGHT) return B.AIR;
    const cx = Math.floor(x / CH), cz = Math.floor(z / CH);
    // 自动生成未加载区块的数据，消除「未加载」与「真实空气」的歧义
    const c = this.chunks.get(this.key(cx, cz)) || this.ensureChunk(cx, cz);
    const lx = ((x % CH) + CH) % CH, lz = ((z % CH) + CH) % CH;
    return c.data[cellIndex(lx, lz, y)];
  }

  setBlock(x, y, z, id) {
    if (y < 0 || y >= HEIGHT) return;
    const cx = Math.floor(x / CH), cz = Math.floor(z / CH);
    const c = this.ensureChunk(cx, cz);
    const lx = ((x % CH) + CH) % CH, lz = ((z % CH) + CH) % CH;
    c.data[cellIndex(lx, lz, y)] = id;
    this.edits.set(`${x},${y},${z}`, id);
  }

  clearMesh(c) {
    if (c.group) {
      this.scene.remove(c.group);
      c.meshes.forEach(m => m.dispose());
      c.group = null;
      c.meshes = [];
    }
  }

  meshChunk(cx, cz) {
    const c = this.ensureChunk(cx, cz);
    // 相邻区块数据用于正确剔除面
    this.ensureChunk(cx - 1, cz); this.ensureChunk(cx + 1, cz);
    this.ensureChunk(cx, cz - 1); this.ensureChunk(cx, cz + 1);
    this.clearMesh(c);

    const group = new THREE.Group();
    const collected = new Map(); // id -> [x,y,z, ...]
    for (let y = 0; y < HEIGHT; y++) for (let z = 0; z < CH; z++) for (let x = 0; x < CH; x++) {
      const id = c.data[cellIndex(x, z, y)];
      if (id === B.AIR) continue;
      const wx = cx * CH + x, wz = cz * CH + z;
      let vis = false;
      for (const [dx, dy, dz] of DIRS) {
        const nid = this.getBlock(wx + dx, y + dy, wz + dz);
        if (isOpaque(id)) { if (!isOpaque(nid)) { vis = true; break; } }
        else if (nid !== id) { vis = true; break; }
      }
      if (vis) {
        let arr = collected.get(id);
        if (!arr) collected.set(id, arr = []);
        arr.push(x, y, z);
      }
    }

    const meshes = [];
    const m4 = new THREE.Matrix4();
    for (const [id, arr] of collected) {
      const count = arr.length / 3;
      const mesh = new THREE.InstancedMesh(GEOM, materials[id], count);
      for (let n = 0; n < count; n++) {
        // 逻辑方块格为 [x,x+1)，Three.js 单位 BoxGeometry 以原点为中心，
        // 故渲染中心必须是整数坐标 + 0.5（消除半格错位）
        m4.makeTranslation(cx * CH + arr[n * 3] + 0.5, arr[n * 3 + 1] + 0.5, cz * CH + arr[n * 3 + 2] + 0.5);
        mesh.setMatrixAt(n, m4);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.frustumCulled = false;
      mesh.castShadow = isOpaque(id);
      mesh.receiveShadow = true;
      mesh.userData = {
        blocks: Array.from({ length: count }, (_, n) => [cx * CH + arr[n * 3], arr[n * 3 + 1], cz * CH + arr[n * 3 + 2]]),
        type: id,
      };
      group.add(mesh);
      meshes.push(mesh);
    }

    c.group = group;
    c.meshes = meshes;
    this.scene.add(group);
    return meshes;
  }

  // 编辑一个方块后，重建受影响区块（含边界相邻区块）
  rebuildAround(x, z) {
    const cx = Math.floor(x / CH), cz = Math.floor(z / CH);
    this.meshChunk(cx, cz);
    const lx = ((x % CH) + CH) % CH, lz = ((z % CH) + CH) % CH;
    if (lx === 0) this.meshChunk(cx - 1, cz);
    if (lx === CH - 1) this.meshChunk(cx + 1, cz);
    if (lz === 0) this.meshChunk(cx, cz - 1);
    if (lz === CH - 1) this.meshChunk(cx, cz + 1);
  }

  unloadChunk(cx, cz) {
    const c = this.chunks.get(this.key(cx, cz));
    if (!c) return;
    this.clearMesh(c);
    this.chunks.delete(this.key(cx, cz));
  }

  visibleMeshes() {
    const out = [];
    for (const c of this.chunks.values()) out.push(...c.meshes);
    return out;
  }

  getEdits() { return [...this.edits].map(([k, v]) => [k, v]); }

  applyEdits(list) { this.edits = new Map(list.map(([k, v]) => [k, v])); }

  dispose() {
    for (const k of [...this.chunks.keys()]) {
      const c = this.chunks.get(k);
      this.clearMesh(c);
    }
    this.chunks.clear();
  }
}
