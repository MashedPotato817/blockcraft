// 体素 DDA 射线（纯逻辑，无 THREE 依赖，可单元测试）。
// 从世界坐标 (ox,oy,oz) 沿单位方向 (dx,dy,dz) 前进，返回第一个命中的非空气方块格。
// 方块格坐标约定：整数格 [x,x+1)×[y,y+1)×[z,z+1)。
// 使用 Amanatides & Woo 体素遍历算法，只查询世界数据，不依赖渲染网格。

export function voxelRaycast(getBlock, ox, oy, oz, dx, dy, dz, maxDist = 8) {
  // 归一化方向
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-9) return null;
  dx /= len; dy /= len; dz /= len;

  let cx = Math.floor(ox), cy = Math.floor(oy), cz = Math.floor(oz);

  // 各轴步进方向 + 到下一个格边界的距离
  const stepX = dx > 0 ? 1 : -1;
  const stepY = dy > 0 ? 1 : -1;
  const stepZ = dz > 0 ? 1 : -1;

  const tDeltaX = Math.abs(1 / dx);
  const tDeltaY = Math.abs(1 / dy);
  const tDeltaZ = Math.abs(1 / dz);

  let tMaxX = dx !== 0 ? ((dx > 0 ? (cx + 1 - ox) : (ox - cx)) / Math.abs(dx)) : Infinity;
  let tMaxY = dy !== 0 ? ((dy > 0 ? (cy + 1 - oy) : (oy - cy)) / Math.abs(dy)) : Infinity;
  let tMaxZ = dz !== 0 ? ((dz > 0 ? (cz + 1 - oz) : (oz - cz)) / Math.abs(dz)) : Infinity;

  let t = 0;
  let lastX = cx, lastY = cy, lastZ = cz; // 上一个（进入前的）格子，用于面法线
  let nx = 0, ny = 0, nz = 0;

  // 限制步数，防止意外死循环
  const maxSteps = Math.ceil(maxDist * 3) + 8;
  for (let i = 0; i < maxSteps; i++) {
    // 检查当前格
    const id = getBlock(cx, cy, cz);
    if (id !== 0 && id !== undefined && id !== null) {
      // 返回命中格 + 上一格（面法线方向）
      return { x: cx, y: cy, z: cz, nx, ny, nz, id, t };
    }
    // 前进到下一个格
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      cx += stepX; t = tMaxX; tMaxX += tDeltaX;
      nx = -stepX; ny = 0; nz = 0;
    } else if (tMaxY < tMaxZ) {
      cy += stepY; t = tMaxY; tMaxY += tDeltaY;
      nx = 0; ny = -stepY; nz = 0;
    } else {
      cz += stepZ; t = tMaxZ; tMaxZ += tDeltaZ;
      nx = 0; ny = 0; nz = -stepZ;
    }
    if (t > maxDist) return null;
    lastX = cx; lastY = cy; lastZ = cz;
  }
  return null;
}
