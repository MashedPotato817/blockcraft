// 地形生成（纯逻辑，无 THREE 依赖，可单元测试）：高度场、生物群系、洞穴、矿石、树木。

import { B } from './registry.js';
import { makeNoise } from './noise.js';

export const CH = 16;
export const HEIGHT = 80;
export const SEA = 20;

function cellIndex(x, z, y) { return x + CH * (z + CH * y); }

export function createTerrain(seed, mode = 'overworld') {
  const noise = makeNoise(seed);
  const nether = mode === 'nether';
  const end = mode === 'end';

  function heightAt(x, z) {
    const cont = noise.fbm2(x * 0.005, z * 0.005, 4);
    const hills = noise.fbm2(x * 0.04 + 100, z * 0.04 + 100, 3);
    let h;
    if (cont < 0.46) {
      h = SEA - 6 - (0.46 - cont) * 40;             // 海洋
    } else {
      const t = (cont - 0.46) / 0.54;
      h = SEA + 1 + Math.pow(t, 1.5) * 45 + (hills - 0.5) * 12;
    }
    return Math.max(2, Math.min(HEIGHT - 6, Math.floor(h)));
  }

  function biomeAt(x, z) {
    const t = noise.fbm2(x * 0.003, z * 0.003, 3);                // 温度
    const m = noise.fbm2(x * 0.003 + 1000, z * 0.003 + 1000, 3);   // 湿度
    if (t > 0.62) return 'desert';
    if (t < 0.34) return 'snow';
    if (m > 0.58) return 'forest';
    return 'plains';
  }

  function surfaceAt(h, biome) {
    if (h <= SEA + 1) return B.SAND;   // 海床 + 沙滩
    if (h >= 50) return B.SNOW;        // 高山雪顶
    if (biome === 'desert') return B.SAND;
    if (biome === 'snow') return B.SNOW;
    return B.GRASS;
  }

  function treeDensity(biome) {
    if (biome === 'forest') return 0.06;
    if (biome === 'plains') return 0.015;
    if (biome === 'snow') return 0.004;
    return 0;
  }

  function isCave(x, y, z) {
    return noise.fbm3(x * 0.07, y * 0.09, z * 0.07, 3) < 0.46;
  }

  function oreAt(x, y, z) {
    if (y >= 58 || y < 2) return 0;
    const r = noise.hash3(x, y, z);
    if (y <= 14 && r < 0.004) return B.DIAMOND_ORE;
    if (y <= 18 && r < 0.009) return B.EMERALD_ORE;
    if (y <= 20 && r < 0.016) return B.REDSTONE_ORE;
    if (y <= 22 && r < 0.026) return B.LAPIS_ORE;
    if (y <= 28 && r < 0.036) return B.GOLD_ORE;
    if (y <= 40 && r < 0.06) return B.IRON_ORE;
    if (r < 0.09) return B.COAL_ORE;
    return 0;
  }

  // 在 (x,z) 于高度 h 处生成一棵树；按生物群系 + 哈希选择树形。
  // oak = 圆球形冠（橡树），spruce = 锥形冠（云杉，寒冷/森林偏高）。
  // 注：x/z 为区块内局部坐标（0..15），配合 seed 噪声即可保证跨区块可复现。
  function placeTree(data, x, z, h, biome) {
    const rng = noise.hash2(x + 991, z + 531);
    // 云杉概率：雪地生物群系高，森林次之，平原/沙漠低
    let spruceChance = 0;
    if (biome === 'snow') spruceChance = 0.8;
    else if (biome === 'forest') spruceChance = 0.35;
    else if (biome === 'plains') spruceChance = 0.1;
    const isSpruce = noise.hash2(x, z) < spruceChance;

    if (isSpruce) {
      // 云杉：较高树干 + 锥形针叶冠
      const th = 6 + Math.floor(noise.hash2(x + 17, z + 29) * 3); // 6..8
      for (let ty = 1; ty <= th; ty++) if (h + ty < HEIGHT) data[cellIndex(x, z, h + ty)] = B.LOG;
      // 正锥形冠：靠顶部窄、靠底部宽
      const top = h + th;
      for (let layer = 0; layer < 5; layer++) {
        const ly = top - layer;
        const r = layer <= 1 ? 0 : (layer === 2 ? 1 : 2); // 顶 0、第二 0、第三 1、四/五 2
        for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
          const lx = x + dx, lz = z + dz;
          if (lx < 0 || lx >= CH || lz < 0 || lz >= CH || ly < 0 || ly >= HEIGHT) continue;
          if (data[cellIndex(lx, lz, ly)] === B.AIR) data[cellIndex(lx, lz, ly)] = B.LEAVES;
        }
      }
      if (top + 1 < HEIGHT) data[cellIndex(x, z, top + 1)] = B.LEAVES;
    } else {
      // 橡树：矮树干 + 圆球形冠（现有形态）
      const th = 4 + Math.floor(rng * 3); // 4..6
      for (let ty = 1; ty <= th; ty++) if (h + ty < HEIGHT) data[cellIndex(x, z, h + ty)] = B.LOG;
      const top = h + th;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
        if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 3) continue;
        const lx = x + dx, lz = z + dz, ly = top + dy;
        if (lx < 0 || lx >= CH || lz < 0 || lz >= CH || ly < 0 || ly >= HEIGHT) continue;
        if (data[cellIndex(lx, lz, ly)] === B.AIR) data[cellIndex(lx, lz, ly)] = B.LEAVES;
      }
      if (top + 1 < HEIGHT) data[cellIndex(x, z, top + 1)] = B.LEAVES;
    }
  }

  function generate(cx, cz) {
    const data = new Uint16Array(CH * CH * HEIGHT);

    // 1) 地形柱 + 树木
    for (let z = 0; z < CH; z++) for (let x = 0; x < CH; x++) {
      const wx = cx * CH + x, wz = cz * CH + z;
      const h = heightAt(wx, wz);
      const biome = biomeAt(wx, wz);
      const surf = surfaceAt(h, biome);
      for (let y = 0; y <= h; y++) {
        let id;
        if (y <= 1) id = B.BEDROCK;
        else if (y === h) id = surf;
        else if (y >= h - 3) id = (surf === B.SAND) ? B.SAND : B.DIRT;
        else id = B.STONE;
        data[cellIndex(x, z, y)] = id;
      }
      if (h < SEA) for (let y = h + 1; y <= SEA; y++) data[cellIndex(x, z, y)] = B.WATER;

      if (surf === B.GRASS && h > SEA + 2 && h < 48 && x >= 2 && x <= 13 && z >= 2 && z <= 13) {
        if (noise.hash2(wx, wz) < treeDensity(biome)) {
          placeTree(data, x, z, h, biome);
        }
      }
    }

    // 2) 洞穴与矿石（只作用于石头）
    for (let y = 2; y < HEIGHT - 1; y++) for (let z = 0; z < CH; z++) for (let x = 0; x < CH; x++) {
      const i = cellIndex(x, z, y);
      if (data[i] !== B.STONE) continue;
      const wx = cx * CH + x, wz = cz * CH + z;
      if (isCave(wx, y, wz)) { data[i] = B.AIR; continue; }
      const ore = oreAt(wx, y, wz);
      if (ore) data[i] = ore;
    }

    return data;
  }

  // 下界：复用主世界高度场，但地表为下界岩、海洋为熔岩、撒灵魂沙与石英矿
  function generateNether(cx, cz) {
    const data = new Uint16Array(CH * CH * HEIGHT);
    for (let z = 0; z < CH; z++) for (let x = 0; x < CH; x++) {
      const wx = cx * CH + x, wz = cz * CH + z;
      const h = heightAt(wx, wz);
      for (let y = 0; y <= h; y++) {
        let id;
        if (y <= 1) id = B.BEDROCK;
        else if (y === h) id = (noise.hash2(wx, wz) < 0.04) ? B.SOUL_SAND : B.NETHERRACK;
        else id = B.NETHERRACK;
        data[cellIndex(x, z, y)] = id;
      }
      if (h < SEA) for (let y = h + 1; y <= SEA; y++) data[cellIndex(x, z, y)] = B.LAVA;
    }
    for (let y = 2; y < HEIGHT - 2; y++) for (let z = 0; z < CH; z++) for (let x = 0; x < CH; x++) {
      const i = cellIndex(x, z, y);
      if (data[i] !== B.NETHERRACK) continue;
      if (noise.hash3(cx * CH + x, y, cz * CH + z) < 0.015) data[i] = B.NETHER_QUARTZ_ORE;
    }
    return data;
  }

  // 末地：浮空小岛，地表末地石，无洞穴/矿石/树木；中心岛平坦、边缘陡降
  function generateEnd(cx, cz) {
    const data = new Uint16Array(CH * CH * HEIGHT);
    const centerY = 40; // 末地岛中心高度
    for (let z = 0; z < CH; z++) for (let x = 0; x < CH; x++) {
      const wx = cx * CH + x, wz = cz * CH + z;
      // 距世界原点越远，岛越低（形成浮空岛的下降边缘）
      const dist = Math.sqrt(wx * wx + wz * wz);
      const h = Math.floor(centerY - Math.max(0, dist - 24) * 1.5 + (noise.fbm2(wx * 0.05, wz * 0.05, 3) - 0.5) * 8);
      const top = Math.max(3, Math.min(HEIGHT - 2, h));
      for (let y = 0; y <= top; y++) {
        data[cellIndex(x, z, y)] = (y === top) ? B.END_STONE : (y === 0 ? B.BEDROCK : B.END_STONE);
      }
    }
    return data;
  }

  return { noise, heightAt, biomeAt, surfaceAt, generate: end ? generateEnd : (nether ? generateNether : generate), isCave, oreAt };
}
