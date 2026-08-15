// 物理与碰撞（纯逻辑，无 THREE 依赖，可在 Node 中单元测试）。
// 对齐原版 Minecraft 的工程思维：
//   - 玩家/实体是一个轴对齐碰撞箱 AxisAlignedBB = [minX,minY,minZ] x [maxX,maxY,maxZ]，脚底为 minY。
//   - 移动按「X → Y → Z」三个轴依次做，每轴独立解碰撞（MC 的 Entity.move 正是如此）。
//   - 世界只通过一个「方块查询函数」注入：isSolid(x, y, z) => boolean，做到数据源单一、可测试。
// 本模块不依赖 world / THREE，只依赖传入的 isSolid 与方块常量（可选）。

// 玩家碰撞箱尺寸（对齐原版：宽 0.6、高 1.8）
export const PLAYER_HALF_WIDTH = 0.3;
export const PLAYER_HEIGHT = 1.8;
const FOOT_EPS = 0.01; // 脚底向上最小采样，避免把脚下地面误判为碰撞

// 一个轴对齐碰撞箱
export function aabb(minX, minY, minZ, maxX, maxY, maxZ) {
  return { minX, minY, minZ, maxX, maxY, maxZ };
}

// 以脚底坐标 (x, y, z) 构造玩家碰撞箱
export function playerBox(x, y, z, hw = PLAYER_HALF_WIDTH, h = PLAYER_HEIGHT) {
  return aabb(x - hw, y, z - hw, x + hw, y + h, z + hw);
}

// 判定碰撞箱是否与任何一个实心方块重叠（逐格 AABB 相交，杜绝采样盲区）。
// isSolid(x,y,z) 必须是注入的方块查询函数；方块是单位格 [x,x+1)×[y,y+1)×[z,z+1)。
export function boxIntersectsVoxels(box, isSolid) {
  const x0 = Math.floor(box.minX), x1 = Math.floor(box.maxX - 1e-9);
  const y0 = Math.floor(box.minY + FOOT_EPS), y1 = Math.floor(box.maxY - 1e-9);
  const z0 = Math.floor(box.minZ), z1 = Math.floor(box.maxZ - 1e-9);
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
    if (!isSolid(x, y, z)) continue;
    if (x + 1 > box.minX && x < box.maxX &&
        y + 1 > box.minY && y < box.maxY &&
        z + 1 > box.minZ && z < box.maxZ) return true;
  }
  return false;
}

// 位移步进：把一步水平位移拆成若干 ≤ 半宽的微步，逐微步按 X 再 Z 解碰撞。
// 返回新位置 { x, z }；不做垂直移动。逐步推进天然实现沿表面滑动、且防高速穿墙。
export function moveHorizontal(x, z, y, dx, dz, isSolid, hw = PLAYER_HALF_WIDTH) {
  const total = Math.hypot(dx, dz);
  if (total === 0) return { x, z };
  const steps = Math.max(1, Math.ceil(total / (hw * 0.5)));
  const sx = dx / steps, sz = dz / steps;
  let nx = x, nz = z;
  for (let i = 0; i < steps; i++) {
    const tryX = nx + sx;
    if (!boxIntersectsVoxels(playerBox(tryX, y, nz, hw), isSolid)) nx = tryX;
    const tryZ = nz + sz;
    if (!boxIntersectsVoxels(playerBox(nx, y, tryZ, hw), isSolid)) nz = tryZ;
  }
  return { x: nx, z: nz };
}

// 垂直移动（重力/跳跃后解碰撞）。返回新 y、是否落回地面、是否被阻挡。
// 采用与水平一致的「小步推进」策略：把整段位移拆成 ≤ 半格的小步逐格试探，
// 命中障碍即停，杜绝一次性穿透薄层。下落命中 = 落地（grounded）。
export function moveVertical(x, y, z, dy, isSolid, hw = PLAYER_HALF_WIDTH, h = PLAYER_HEIGHT) {
  if (dy === 0) return { y, grounded: false, blocked: false };
  const halfH = h * 0.5;
  const total = Math.abs(dy);
  let steps = 1;
  if (total > halfH) steps = Math.ceil(total / halfH);
  const inc = dy / steps;
  let cy = y;
  let blocked = false;
  for (let i = 1; i <= steps; i++) {
    const ny = y + inc * i;
    if (boxIntersectsVoxels(playerBox(x, ny, z, hw, h), isSolid)) {
      blocked = true;
      break; // cy 停留在上一步（已通过）的位置
    }
    cy = ny;
  }
  if (blocked && dy < 0) {
    // 下落命中：把脚底精确贴合到正下方最近实心格的顶面，消除缝隙
    let cellY = Math.floor(cy);
    while (cellY >= Math.floor(y + dy) - 1) {
      if (isSolid(Math.floor(x - hw), cellY, Math.floor(z - hw)) ||
          isSolid(Math.floor(x + hw), cellY, Math.floor(z + hw)) ||
          isSolid(Math.floor(x), cellY, Math.floor(z))) {
        cy = cellY + 1;
        break;
      }
      cellY--;
    }
  }
  return { y: cy, grounded: blocked && dy < 0, blocked };
}

// 潜行边缘防护：指定水平位置 (px, pz) 的脚下是否有支撑方块。
export function hasGroundBelow(px, pz, footY, isSolid, hw = PLAYER_HALF_WIDTH) {
  const by = Math.floor(footY - 1e-7);
  for (const offx of [-hw, 0, hw]) for (const offz of [-hw, 0, hw]) {
    if (isSolid(Math.floor(px + offx), by, Math.floor(pz + offz))) return true;
  }
  return false;
}

// 判定一个单位方块 [bx,bx+1)×[by,by+1)×[bz,bz+1) 是否与脚底坐标 (x,y,z) 的玩家箱重叠（用于禁止放置进自己体内）。
export function blockOverlapsPlayer(bx, by, bz, x, y, z, hw = PLAYER_HALF_WIDTH, h = PLAYER_HEIGHT) {
  return bx + 1 > x - hw && bx < x + hw &&
         bz + 1 > z - hw && bz < z + hw &&
         by + 1 > y && by < y + h;
}
