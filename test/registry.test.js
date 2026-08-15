import assert from 'node:assert/strict';
import { B, block, item, itemName, isSolid, isOpaque } from '../registry.js';
import { section, check } from './harness.js';

section('registry.js');

check('isSolid：门关闭实心，门开启可穿过', () => {
  assert.equal(isSolid(B.AIR), false);
  assert.equal(isSolid(B.STONE), true);
  assert.equal(isSolid(B.DOOR), true);
  assert.equal(isSolid(B.DOOR_OPEN), false);
});

check('isOpaque：透明方块不遮挡', () => {
  assert.equal(isOpaque(B.AIR), false);
  assert.equal(isOpaque(B.GLASS), false);
  assert.equal(isOpaque(B.WATER), false);
  assert.equal(isOpaque(B.STONE), true);
});

check('block / item / itemName 查询', () => {
  assert.equal(block(B.STONE).name, '石头');
  assert.equal(itemName(B.STONE), '石头');
  assert.equal(itemName(1040), '腐肉'); // ITEM.ROTTEN_FLESH
  assert.ok(item(1040));
  assert.ok(item(B.STONE)); // 方块也是可持有的物品
});
