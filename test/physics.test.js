import assert from 'node:assert/strict';
import {
  aabb, playerBox, boxIntersectsVoxels, moveHorizontal, moveVertical,
  hasGroundBelow, blockOverlapsPlayer, PLAYER_HALF_WIDTH, PLAYER_HEIGHT,
} from '../physics.js';
import { B, isSolid } from '../registry.js';
import { section, check } from './harness.js';

section('physics.js');

// 用一个简单的手写世界：一个地面 + 一面墙，通过 isSolid 注入
function makeSolid(blocks) {
  const set = new Set(blocks.map(([x, y, z]) => `${x},${y},${z}`));
  return (x, y, z) => set.has(`${x},${y},${z}`);
}

// 一个实心地面（y=0 一整层）+ 一面墙（x=0 的竖墙）
const ground = [];
for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) ground.push([x, 0, z]);
const groundSolid = makeSolid(ground);
// 墙：x = 5, y 从 1..4, z 从 -2..2
const wall = [];
for (let y = 1; y <= 4; y++) for (let z = -2; z <= 2; z++) wall.push([5, y, z]);
const wallSolid = makeSolid(wall);

check('playerBox 尺寸正确', () => {
  const b = playerBox(10, 20, 30);
  assert.equal(b.minX, 10 - PLAYER_HALF_WIDTH);
  assert.equal(b.maxX, 10 + PLAYER_HALF_WIDTH);
  assert.equal(b.minY, 20);
  assert.equal(b.maxY, 20 + PLAYER_HEIGHT);
});

check('站在地面（脚底 y=1）不误判为碰撞', () => {
  assert.equal(boxIntersectsVoxels(playerBox(0, 1, 0), groundSolid), false);
});

check('脚埋进地面（脚底 y=0.5）判定碰撞', () => {
  assert.equal(boxIntersectsVoxels(playerBox(0, 0.5, 0), groundSolid), true);
});

check('贴墙不碰撞（离墙 0.3 外）', () => {
  // 墙在 x=5，玩家右边缘 = x+0.3 需 < 5
  assert.equal(boxIntersectsVoxels(playerBox(4.6, 1, 0), wallSolid), false);
});

check('穿墙判定碰撞（与墙重叠）', () => {
  assert.equal(boxIntersectsVoxels(playerBox(4.9, 1, 0), wallSolid), true);
});

check('moveHorizontal 撞墙停在墙面（-1.3 处）', () => {
  // 从 x=0 向 +x 走 10 格，墙在 x=5（占据 [5,6)），玩家中心最多到 5-0.3=4.7
  const r = moveHorizontal(0, 0, 1, 10, 0, wallSolid);
  assert.ok(r.x <= 4.7 + 1e-6, `x=${r.x} 应被墙挡住`);
  assert.ok(r.x > 4.6, `x=${r.x} 应贴近墙面`);
});

check('moveHorizontal 不穿墙（大步长被拆解）', () => {
  // 一次性 dx=20 也不会穿过厚度 1 的墙
  const r = moveHorizontal(0, 0, 1, 20, 0, wallSolid);
  assert.ok(r.x <= 4.7 + 1e-6, `x=${r.x}`);
});

check('moveHorizontal 沿墙滑动（斜向贴墙）', () => {
  // 一面沿 z 无限延伸的墙（x=5），玩家斜向右上走，向右被墙挡，但 z 方向继续滑动
  const longWall = makeSolid((() => { const a = []; for (let y = 1; y <= 4; y++) for (let z = -20; z <= 20; z++) a.push([5, y, z]); return a; })());
  const r = moveHorizontal(4, 0, 1, 2, 10, longWall);
  assert.ok(r.x <= 4.7 + 1e-6, `x=${r.x} 不应穿过墙`);
  assert.ok(r.z > 1, `z=${r.z} 应沿墙滑动`);
});

check('moveVertical 下落落在地面', () => {
  // 从 y=3 下落 5 格，地面在 y=0（顶面 y=1）
  const r = moveVertical(0, 3, 0, -5, groundSolid);
  assert.equal(r.y, 1);
  assert.equal(r.grounded, true);
});

check('moveVertical 上升撞头顶', () => {
  // 在头顶 y=3 放一块天花板（脚底 y=2 时头顶 wall 高度）
  const ceil = makeSolid([[0, 3, 0]]);
  // 从 y=0 上升 dy=+4（脚底到 4，头顶 4+1.8=5.8，会撞到 y=3 那块）
  const r = moveVertical(0, 0, 0, 4, ceil);
  assert.ok(r.blocked, '应被天花板阻挡');
  assert.ok(r.y < 2, `y=${r.y} 应停在头顶方块下方`);
});

check('hasGroundBelow 检测脚下支撑', () => {
  assert.equal(hasGroundBelow(0, 0, 1, groundSolid), true);
  assert.equal(hasGroundBelow(100, 100, 1, groundSolid), false);
});

check('blockOverlapsPlayer 正确拒绝塞进体内', () => {
  // 玩家脚底 (0,1,0)，方块 [0,1)x[1,2)x[0,1) 正好在玩家脚底所在格 → 重叠
  assert.equal(blockOverlapsPlayer(0, 1, 0, 0, 1, 0), true);
  // 方块在玩家头顶上方一格（y=3，玩家高 1.8 到 y=2.8）→ 不重叠
  assert.equal(blockOverlapsPlayer(0, 3, 0, 0, 1, 0), false);
});
