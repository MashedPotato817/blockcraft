import assert from 'node:assert/strict';
import { voxelRaycast } from '../raycast.js';
import { section, check } from './harness.js';

section('raycast.js');

// 简易世界：{(x,y,z): id}，未列出为空气
function makeWorld(blocks) {
  const m = new Map(blocks.map(([x,y,z,id]) => [`${x},${y},${z}`, id]));
  return (x, y, z) => m.get(`${x},${y},${z}`) ?? 0;
}

check('正前方命中方块且坐标正确', () => {
  const getBlock = makeWorld([[2, 1, 0, 1]]); // 方块在 (2,1,0)
  const hit = voxelRaycast(getBlock, 0.5, 1.5, 0.5, 1, 0, 0, 8);
  assert.ok(hit);
  assert.equal(hit.x, 2);
  assert.equal(hit.y, 1);
  assert.equal(hit.z, 0);
  assert.equal(hit.id, 1);
});

check('射线起点在方块上方朝下命中顶部面', () => {
  const getBlock = makeWorld([[2, 1, 2, 1]]);
  // 从 (2.5, 3, 2.5) 垂直向下
  const hit = voxelRaycast(getBlock, 2.5, 3.0, 2.5, 0, -1, 0, 8);
  assert.ok(hit);
  assert.equal(hit.x, 2);
  assert.equal(hit.y, 1);
  assert.equal(hit.z, 2);
  // 面法线：从上往下命中 → 上表面法线方向 +y
  assert.equal(hit.ny, 1);
});

check('斜向射线能命中并给出正确面法线', () => {
  const getBlock = makeWorld([[3, 0, 0, 5]]);
  const hit = voxelRaycast(getBlock, 0.5, 0.5, 0.5, 2, 0, 0, 8);
  assert.ok(hit);
  assert.equal(hit.x, 3);
  assert.equal(hit.nx, -1); // 命中的是 x=3 格的 -x 面
});

check('无方块命中返回 null', () => {
  const getBlock = makeWorld([]);
  const hit = voxelRaycast(getBlock, 0.5, 1, 0.5, 1, 0, 0, 8);
  assert.equal(hit, null);
});

check('超过最大距离返回 null', () => {
  const getBlock = makeWorld([[10, 1, 0, 1]]);
  const hit = voxelRaycast(getBlock, 0.5, 1.5, 0.5, 1, 0, 0, 5);
  assert.equal(hit, null);
});

check('方块格坐标约定 [x,x+1)：起点在格内 0.5 不立即命中该格自身', () => {
  // 起点 (0.5,1.5,0.5) 处于格 (0,1,0) 内，该格若是空气则继续前进
  const getBlock = makeWorld([[1, 1, 0, 1]]);
  const hit = voxelRaycast(getBlock, 0.5, 1.5, 0.5, 1, 0, 0, 8);
  assert.ok(hit);
  assert.equal(hit.x, 1); // 跳过起点格 (0)，命中 (1)
});
